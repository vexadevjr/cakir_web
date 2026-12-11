'use strict';

const express = require('express');
const mongoose = require('mongoose');
const { Announcement, TYPES } = require('../models/Announcement');
const multer = require('multer');
const config = require('../config');
const { requireAuth, readSession } = require('../middleware/auth');
const { detectImageType, toWebp } = require('../utils/image');

const router = express.Router();
const PUBLIC_LIMIT = 12;
const CALENDAR_UPCOMING_LIMIT = 30;
const CALENDAR_PAST_LIMIT = 6;
const EVENT_GRACE_MS = 3 * 60 * 60 * 1000;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes, files: 1, fields: 0 } });
const COVER_HEADERS = { 'Content-Disposition': 'inline', 'Content-Security-Policy': "default-src 'none'; sandbox" };

function cleanText(value, max, multiline = false) {
  if (typeof value !== 'string') return '';
  const pattern = multiline ? /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g;
  return value.replace(pattern, ' ').trim().slice(0, max);
}

function validId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Geçersiz kayıt kimliği.' });
  next();
}

// Yalnızca http(s) bağlantılarına izin verilir (javascript: vb. şemalar engellenir)
function parseLink(value, httpsOnly) {
  const raw = cleanText(value, 300);
  if (!raw) return { value: '' };
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && (httpsOnly || url.protocol !== 'http:')) throw new Error('scheme');
    return { value: url.toString() };
  } catch {
    return { error: httpsOnly ? 'Etkinlik bağlantısı geçerli bir https adresi olmalıdır.' : 'Bağlantı geçerli bir http(s) adresi olmalıdır.' };
  }
}

function parseDate(value) {
  if (value === null || value === '' || value === undefined) return { value: null };
  const date = new Date(value);
  if (typeof value !== 'string' || Number.isNaN(date.getTime())) return { error: 'Tarih geçersiz.' };
  return { value: date };
}

// Gövdeyi doğrular; kısmi güncellemede yalnızca gelen alanlar işlenir
function buildPayload(body, partial) {
  const data = {};
  const has = (k) => !partial || k in body;

  if (has('type')) {
    if (!TYPES.includes(body.type)) return { error: 'Geçersiz tür.' };
    data.type = body.type;
  }
  if (has('title')) {
    data.title = cleanText(body.title, 100);
    if (!data.title) return { error: 'Başlık boş bırakılamaz.' };
  }
  if (has('body')) data.body = cleanText(body.body, 1000, true);
  if (has('location')) data.location = cleanText(body.location, 80);
  if (has('eventDate')) {
    const d = parseDate(body.eventDate);
    if (d.error) return d;
    data.eventDate = d.value;
  }
  if (has('link')) {
    const l = parseLink(body.link, body.type === 'etkinlik');
    if (l.error) return l;
    data.link = l.value;
  }
  if (!partial && data.type === 'etkinlik' && !data.eventDate) return { error: 'Konvoy için tarih ve saat zorunludur.' };
  for (const key of ['pinned', 'published']) {
    if (key in body) {
      if (typeof body[key] !== 'boolean') return { error: 'Geçersiz değer.' };
      data[key] = body[key];
    }
  }
  return { data };
}

// Genel: duyurular (sabitler önce) ve konvoy takvimi (yaklaşanlar tarihe göre artan, geçmiş azalan)
router.get('/', async (req, res, next) => {
  try {
    const cutoff = new Date(Date.now() - EVENT_GRACE_MS);
    const live = { type: 'etkinlik', published: { $ne: false } };
    const [duyuru, upcoming, past] = await Promise.all([
      Announcement.find({ type: 'duyuru', published: { $ne: false } }).sort({ pinned: -1, createdAt: -1 }).limit(PUBLIC_LIMIT),
      Announcement.find({ ...live, eventDate: { $gte: cutoff } }).sort({ eventDate: 1 }).limit(CALENDAR_UPCOMING_LIMIT),
      Announcement.find({ ...live, $or: [{ eventDate: { $lt: cutoff } }, { eventDate: null }] })
        .sort({ eventDate: -1, createdAt: -1 })
        .limit(CALENDAR_PAST_LIMIT),
    ]);
    res.set('Cache-Control', 'no-cache');
    res.json({ duyuru: duyuru.map((a) => a.toPublic()), etkinlik: upcoming.map((a) => a.toPublic()), gecmis: past.map((a) => a.toPublic()) });
  } catch (err) {
    next(err);
  }
});

router.get('/admin', requireAuth, async (req, res, next) => {
  try {
    const items = await Announcement.find({}).sort({ createdAt: -1 }).limit(500);
    res.json(items.map((a) => a.toAdmin()));
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { data, error } = buildPayload(req.body || {}, false);
    if (error) return res.status(400).json({ error });
    const item = await Announcement.create(data);
    res.status(201).json(item.toAdmin());
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, validId, async (req, res, next) => {
  try {
    const { data, error } = buildPayload(req.body || {}, true);
    if (error) return res.status(400).json({ error });
    const item = await Announcement.findByIdAndUpdate(req.params.id, { $set: data }, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ error: 'Kayıt bulunamadı.' });
    res.json(item.toAdmin());
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, validId, async (req, res, next) => {
  try {
    const item = await Announcement.findByIdAndDelete(req.params.id).select('_id');
    if (!item) return res.status(404).json({ error: 'Kayıt bulunamadı.' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Kapak görseli: yayındaki kayıtlar herkese, taslaklar yalnızca yöneticiye açıktır
router.get('/:id/cover', validId, async (req, res, next) => {
  try {
    const item = await Announcement.findById(req.params.id).select('+cover.data cover.contentType published');
    if (!item || !item.cover || !item.cover.data) return res.status(404).end();
    if (!item.published && !(await readSession(req))) return res.status(404).end();
    res.set({
      ...COVER_HEADERS,
      'Cache-Control': item.published ? 'public, max-age=604800, immutable' : 'private, no-store',
      'Content-Type': item.cover.contentType,
      'Content-Length': item.cover.data.length,
    });
    res.end(item.cover.data);
  } catch (err) {
    next(err);
  }
});

// Yönetici: kapak görseli yükle (JPG/PNG/WEBP kabul edilir, WebP'ye çevrilir)
router.put('/:id/cover', requireAuth, validId, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Görsel dosyası seçilmedi.' });
    if (!detectImageType(req.file.buffer)) return res.status(415).json({ error: 'Yalnızca JPG, PNG ve WEBP dosyaları yüklenebilir.' });
    const cover = await toWebp(req.file.buffer);
    const item = await Announcement.findByIdAndUpdate(req.params.id, { $set: { cover, coverVersion: new Date() } }, { new: true });
    if (!item) return res.status(404).json({ error: 'Kayıt bulunamadı.' });
    res.json(item.toAdmin());
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.delete('/:id/cover', requireAuth, validId, async (req, res, next) => {
  try {
    const item = await Announcement.findByIdAndUpdate(req.params.id, { $unset: { cover: 1 }, $set: { coverVersion: null } }, { new: true });
    if (!item) return res.status(404).json({ error: 'Kayıt bulunamadı.' });
    res.json(item.toAdmin());
  } catch (err) {
    next(err);
  }
});

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Dosya boyutu en fazla 8 MB olabilir.' : 'Dosya yüklenemedi.' });
  }
  next(err);
});

module.exports = router;
