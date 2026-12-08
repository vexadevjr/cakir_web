'use strict';

const { logError } = require('./redact');

let sharp = null;
try {
  sharp = require('sharp');
} catch {
  console.warn('[Görsel] sharp yüklenemedi; kapak görselleri dönüştürülemeyecek.');
}

const MAX_PIXELS = 50 * 1000 * 1000; // Aşırı büyük çözünürlüklü (decompression bomb) dosyalara karşı sınır

// Dosya içeriğinin gerçekten izin verilen bir görsel olduğunu imzasından doğrular
function detectImageType(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

// Görseli WebP'ye çevirir (EXIF yönü uygulanır, metaveri atılır, en fazla `width` px genişlik)
async function toWebp(buffer, width = 1280) {
  if (!sharp) throw Object.assign(new Error('Görsel işleme kullanılamıyor.'), { status: 503 });
  try {
    const data = await sharp(buffer, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    return { data, contentType: 'image/webp' };
  } catch (err) {
    logError('[Görsel] WebP dönüşümü başarısız:', err);
    throw Object.assign(new Error('Görsel işlenemedi.'), { status: 422 });
  }
}

module.exports = { detectImageType, toWebp };
