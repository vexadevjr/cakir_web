'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const { connectDB } = require('./config/db');
const { logError } = require('./utils/redact');
const { realIp } = require('./utils/ip');
const stats = require('./services/stats');
const { track, pageLimiter, PAGE_PATHS } = require('./middleware/tracker');
const { COOKIE_NAME } = require('./middleware/auth');
const { seedDefaults, seedTeam } = require('./scripts/seed');

const app = express();
const publicDir = path.join(__dirname, 'public');

app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', config.trustProxy);
app.use(realIp);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://cdn.discordapp.com'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: config.isProd ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);
// Tarayıcı özelliklerini kapatır; kullanılmayan API'ler kötüye kullanılamaz
app.use((req, res, next) => {
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  next();
});
app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: '20kb' }));

// Genel API hız sınırı
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/media', require('./routes/media'));
app.use('/api/team', require('./routes/team'));
app.use('/api/announcements', require('./routes/announcements'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Kaynak bulunamadı.' }));

// Sayfa ziyaretleri kaydedilir (yönetici ve API istekleri hariç)
app.get(PAGE_PATHS, pageLimiter, track(COOKIE_NAME));

// Yönetim sayfası arama motorlarından gizlenir
app.use('/pages/admin.html', (req, res, next) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});

// Sitenin tam adresi: SITE_URL tanımlıysa o, değilse (doğrulanmış) istek adresi
const HOST_PATTERN = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/i;
function baseUrl(req) {
  if (config.siteUrl) return config.siteUrl;
  const host = req.get('host') || '';
  return HOST_PATTERN.test(host) ? `${req.protocol}://${host}` : '';
}

// Ana sayfa: paylaşım önizlemesi (Open Graph) ve canonical için adres yerleştirilir
const indexPath = path.join(publicDir, 'index.html');
let indexTemplate = fs.readFileSync(indexPath, 'utf8');
app.get(['/', '/index.html'], (req, res) => {
  res.set('Cache-Control', 'no-cache');
  if (!config.isProd) indexTemplate = fs.readFileSync(indexPath, 'utf8');
  res.type('html').send(indexTemplate.split('__SITE_URL__').join(baseUrl(req)));
});

// Arama motorları için robots.txt ve sitemap.xml
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(
    ['User-agent: *', 'Allow: /', 'Disallow: /admin', 'Disallow: /pages/admin.html', 'Disallow: /api/', '', `Sitemap: ${baseUrl(req)}/sitemap.xml`, ''].join('\n')
  );
});

app.get('/sitemap.xml', (req, res) => {
  const base = baseUrl(req);
  const urls = ['/', '/galeri', '/pages/gizlilik.html', '/pages/kullanim-kosullari.html'];
  const body = urls.map((u) => `  <url><loc>${base}${u}</loc></url>`).join('\n');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
});

// Kısa adresler
app.get('/galeri', (req, res) => res.sendFile(path.join(publicDir, 'pages', 'galeri.html')));
app.get('/admin', (req, res) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(publicDir, 'pages', 'admin.html'));
});

// Yalnızca public klasörü servis edilir; proje kökü (.env vb.) dışarı açılmaz
app.use(
  express.static(publicDir, {
    dotfiles: 'deny',
    index: 'index.html',
    maxAge: config.isProd ? '1h' : 0,
    // HTML her seferinde doğrulanır; böylece her sayfa açılışı sunucuya ulaşır ve ziyaret olarak sayılır
    setHeaders: (res, filePath) => {
      // HTML/JS/CSS her seferinde (ETag ile) doğrulanır; güncellemeler eski önbellekte takılı kalmaz
      if (/\.(html|js|css)$/.test(filePath)) res.set('Cache-Control', 'no-cache');
    },
  })
);

// Bulunamayan adresler: tarayıcılara özel 404 sayfası (arama motorlarına gerçek 404 kodu) döner
app.use((req, res) => {
  res.status(404).set('X-Robots-Tag', 'noindex');
  if (req.accepts(['html', 'text']) === 'html') return res.sendFile(path.join(publicDir, 'pages', '404.html'));
  res.type('text/plain').send('Sayfa bulunamadı.');
});

// Hata ayrıntıları istemciye sızdırılmaz
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  logError('[Hata]', err);
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Geçersiz istek verisi.' });
  res.status(500).json({ error: 'Sunucuda bir hata oluştu.' });
});

async function start() {
  await connectDB();
  await seedDefaults().catch((err) => logError('[Seed] Atlandı:', err));
  await seedTeam().catch((err) => logError('[Seed] Kadro atlandı:', err));
  // Kaldırılan "konvoy" türündeki eski kayıtlar etkinliğe çevrilir
  await require('./models/Announcement').Announcement.updateMany({ type: 'konvoy' }, { $set: { type: 'etkinlik' } }).catch((err) => logError('[Geçiş] Atlandı:', err));
  stats.init();
  app.listen(config.port, () => console.log(`[Sunucu] http://localhost:${config.port} adresinde çalışıyor.`));
}

if (require.main === module) {
  start().catch((err) => {
    logError('[Başlatma hatası]', err);
    process.exit(1);
  });
}

module.exports = app;
