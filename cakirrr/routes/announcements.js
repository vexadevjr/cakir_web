'use strict';

const express = require('express');
const mongoose = require('mongoose');
const { Announcement, TYPES } = require('../models/Announcement');
const { Media } = require('../models/Media');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const PUBLIC_LIMIT = 12;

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
function parseLink(value) {
  const raw = cleanText(value, 300);
  if (!raw) return { value: '' };
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('scheme');
    return { value: url.toString() };
  } catch {
    return { error: 'Bağlantı geçerli bir http(s) adresi olmalıdır.' };
  }
}

function parseDate(value) {
  if (value === null || value === '' || value === undefined) return { value: null };
  const date = new Date(value);
  if (typeof value !== 'string' || Number.isNaN(date.getTime())) return { error: 'Tarih geçersiz.' };
  return { value: date };
}

// Gövdeyi doğrular; kısmi güncellemede yalnızca gelen alanlar işlenir
async function buildPayload(body, partial) {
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
    const l = parseLink(body.link);
    if (l.error) return l;
    data.link = l.value;
  }
  if (has('coverId')) {
    const id = body.coverId;
    if (id === '' || id === null) data.cover = null;
    else if (typeof id === 'string' && mongoose.isValidObjectId(id) && (await Media.exists({ _id: id }))) data.cover = id;
    else return { error: 'Kapak görseli bulunamadı.' };
  }
  for (const key of ['pinned', 'published']) {
    if (key in body) {
      if (typeof body[key] !== 'boolean') return { error: 'Geçersiz değer.' };
      data[key] = body[key];
    }
  }
  return { data };
}

// Genel: yayındaki kayıtlar, türe göre gruplanır
router.get('/', async (req, res, next) => {
  try {
    const groups = await Promise.all(
      TYPES.map((type) =>
        Announcement.find({ type, published: true }).sort({ pinned: -1, createdAt: -1 }).limit(PUBLIC_LIMIT)
      )
    );
    res.set('Cache-Control', 'public, max-age=30');
    res.json(Object.fromEntries(TYPES.map((type, i) => [type, groups[i].map((a) => a.toPublic())])));
  } catch (err) {
    next(err);
  }
});

router.get('/admin', requireAuth, async (req, res, next) => {
  try {
    const items = await Announcement.find({ type: { $in: TYPES } }).sort({ createdAt: -1 }).limit(500);
    res.json(items.map((a) => a.toAdmin()));
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { data, error } = await buildPayload(req.body || {}, false);
    if (error) return res.status(400).json({ error });
    const item = await Announcement.create(data);
    res.status(201).json(item.toAdmin());
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, validId, async (req, res, next) => {
  try {
    const { data, error } = await buildPayload(req.body || {}, true);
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

module.exports = router;
