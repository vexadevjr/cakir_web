'use strict';

const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const config = require('../config');
const { Media, CATEGORIES } = require('../models/Media');
const { requireAuth } = require('../middleware/auth');
const { logError } = require('../utils/redact');

// sharp yüklenemezse (platform uyumsuzluğu vb.) yükleme eskisi gibi, dönüştürmeden çalışır
let sharp = null;
try {
  sharp = require('sharp');
} catch (err) {
  console.warn('[Medya] sharp yüklenemedi; görseller WebP\'ye dönüştürülmeyecek.');
}
const MAX_PIXELS = 50 * 1000 * 1000; // Aşırı büyük çözünürlüklü (decompression bomb) dosyalara karşı sınır
const THUMB_WIDTH = 640;

const router = express.Router();
const MAX_THUMB_BYTES = 400 * 1024;
const IMAGE_HEADERS = { 'Cache-Control': 'public, max-age=604800, immutable', 'Content-Disposition': 'inline', 'Content-Security-Policy': "default-src 'none'; sandbox" };

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 2, fields: 6 },
});

// Dosya içeriğinin gerçekten izin verilen bir görsel olduğunu imzasından doğrular
function detectImageType(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (['GIF87a', 'GIF89a'].includes(buf.subarray(0, 6).toString('ascii'))) return 'image/gif';
  return null;
}

// JPG/PNG görselleri WebP'ye çevirir (EXIF yönü uygulanır, konum vb. metaveri atılır). Başarısız olursa veya daha küçük çıkmazsa özgün dosya korunur
async function optimizeImage(buffer, contentType) {
  if (!sharp || (contentType !== 'image/jpeg' && contentType !== 'image/png')) return { data: buffer, contentType };
  try {
    const out = await sharp(buffer, { limitInputPixels: MAX_PIXELS }).rotate().webp({ quality: 82 }).toBuffer();
    if (out.length < buffer.length) return { data: out, contentType: 'image/webp' };
  } catch (err) {
    logError('[Medya] WebP dönüşümü atlandı:', err);
  }
  return { data: buffer, contentType };
}

// Küçük önizleme: istemci önizlemesi varsa WebP'ye çevrilir, yoksa asıl görselden üretilir
async function buildThumb(thumbBuffer, thumbType, sourceBuffer, sourceType) {
  if (!sharp) return thumbBuffer ? { data: thumbBuffer, contentType: thumbType } : null;
  const input = thumbBuffer || (sourceType === 'image/gif' ? null : sourceBuffer);
  if (!input) return null;
  try {
    const out = await sharp(input, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    return { data: out, contentType: 'image/webp' };
  } catch (err) {
    logError('[Medya] Önizleme üretilemedi:', err);
    return thumbBuffer ? { data: thumbBuffer, contentType: thumbType } : null;
  }
}

function cleanText(value, max) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
}

function validId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Geçersiz kayıt kimliği.' });
  }
  next();
}

// Genel: galeri listesi
router.get('/', async (req, res, next) => {
  try {
    const items = await Media.find().sort({ order: 1, createdAt: 1 });
    res.json(items.map((item) => item.toPublic()));
  } catch (err) {
    next(err);
  }
});

// Genel: asıl görsel
router.get('/:id/image', validId, async (req, res, next) => {
  try {
    const item = await Media.findById(req.params.id).select('+image.data image.contentType');
    if (!item) return res.status(404).end();
    res.set({ ...IMAGE_HEADERS, 'Content-Type': item.image.contentType, 'Content-Length': item.image.data.length });
    res.end(item.image.data);
  } catch (err) {
    next(err);
  }
});

// Genel: küçük önizleme (yoksa asıl görsele döner)
router.get('/:id/thumb', validId, async (req, res, next) => {
  try {
    const item = await Media.findById(req.params.id).select('+image.data +thumb.data image.contentType thumb.contentType');
    if (!item) return res.status(404).end();
    const source = item.thumb && item.thumb.data ? item.thumb : item.image;
    res.set({ ...IMAGE_HEADERS, 'Content-Type': source.contentType, 'Content-Length': source.data.length });
    res.end(source.data);
  } catch (err) {
    next(err);
  }
});

// Yönetici: yeni medya yükle
router.post('/', requireAuth, upload.fields([{ name: 'image', maxCount: 1 }, { name: 'thumb', maxCount: 1 }]), async (req, res, next) => {
  try {
    const file = req.files && req.files.image && req.files.image[0];
    if (!file) return res.status(400).json({ error: 'Görsel dosyası seçilmedi.' });

    const contentType = detectImageType(file.buffer);
    if (!contentType) {
      return res.status(415).json({ error: 'Yalnızca JPG, PNG, WEBP ve GIF dosyaları yüklenebilir.' });
    }

    const title = cleanText(req.body.title, 80);
    if (!title) return res.status(400).json({ error: 'Medya başlığı zorunludur.' });

    // Önizleme geçersizse sessizce atlanır; asıl görsel yine de yüklenir
    let clientThumb = null;
    const thumbFile = req.files.thumb && req.files.thumb[0];
    if (thumbFile && thumbFile.size <= MAX_THUMB_BYTES) {
      const thumbType = detectImageType(thumbFile.buffer);
      if (thumbType) clientThumb = { data: thumbFile.buffer, contentType: thumbType };
    }

    // Görsel ve önizleme WebP olarak saklanır (sayfa daha hızlı açılır)
    const image = await optimizeImage(file.buffer, contentType);
    const thumb = await buildThumb(clientThumb && clientThumb.data, clientThumb && clientThumb.contentType, file.buffer, contentType);

    const category = CATEGORIES.includes(req.body.category) ? req.body.category : 'genel';
    const last = await Media.findOne().sort({ order: -1 }).select('order');

    const item = await Media.create({
      title,
      description: cleanText(req.body.description, 300),
      category,
      order: last ? last.order + 1 : 0,
      size: image.data.length,
      image: { data: image.data, contentType: image.contentType },
      ...(thumb && { thumb }),
    });
    res.status(201).json(item.toPublic());
  } catch (err) {
    next(err);
  }
});

// Yönetici: sıralamayı kaydet (diğer rotalardan önce tanımlanmalı)
router.put('/order', requireAuth, async (req, res, next) => {
  try {
    const ids = req.body && req.body.ids;
    if (!Array.isArray(ids) || ids.length > 500 || !ids.every((id) => typeof id === 'string' && mongoose.isValidObjectId(id))) {
      return res.status(400).json({ error: 'Geçersiz sıralama verisi.' });
    }
    await Media.bulkWrite(ids.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: index } } } })));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Yönetici: başlık, açıklama ve kategori güncelle
router.patch('/:id', requireAuth, validId, async (req, res, next) => {
  try {
    const update = {};
    if ('title' in req.body) {
      const title = cleanText(req.body.title, 80);
      if (!title) return res.status(400).json({ error: 'Başlık boş bırakılamaz.' });
      update.title = title;
    }
    if ('description' in req.body) update.description = cleanText(req.body.description, 300);
    if ('category' in req.body) {
      if (!CATEGORIES.includes(req.body.category)) return res.status(400).json({ error: 'Geçersiz kategori.' });
      update.category = req.body.category;
    }

    const item = await Media.findByIdAndUpdate(req.params.id, { $set: update }, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ error: 'Kayıt bulunamadı.' });
    res.json(item.toPublic());
  } catch (err) {
    next(err);
  }
});

// Yönetici: sil
router.delete('/:id', requireAuth, validId, async (req, res, next) => {
  try {
    const item = await Media.findByIdAndDelete(req.params.id).select('_id');
    if (!item) return res.status(404).json({ error: 'Kayıt bulunamadı.' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Multer hatalarını anlaşılır mesajlara çevirir
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Dosya boyutu en fazla 8 MB olabilir.' : 'Dosya yüklenemedi.';
    return res.status(400).json({ error: message });
  }
  next(err);
});

module.exports = router;
