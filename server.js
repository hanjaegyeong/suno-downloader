'use strict';

const express = require('express');
const fs      = require('fs');
const path    = require('path');

const app    = express();
const PORT   = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Production serves the built copy; development serves public/ directly.
const siteDir = path.join(__dirname, isProd ? 'dist' : 'public');

app.disable('x-powered-by');

// ─── Redirect non-canonical hosts → apex domain ───
const REDIRECT_HOSTS = new Set([
  'suno-dl-kr.fly.dev',
  'suno-down.kro.kr',
  'www.suno-down.com',
]);
if (isProd) {
  app.use((req, res, next) => {
    if (REDIRECT_HOSTS.has(req.hostname)) {
      return res.redirect(301, `https://suno-down.com${req.originalUrl}`);
    }
    next();
  });
}

app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ─── Retired API (Suno downloader, removed December 2026) ───
app.use('/api', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex');
  res.status(410).json({ error: 'gone', message: 'The Suno downloader and its API were retired in December 2026.' });
});

// ─── 301 redirects for removed pages ───
// Registered before the content pages so leftover build output can never shadow them.
const REDIRECTS = { '/privacy-policy': '/privacy' };
for (const lang of ['', '/ko', '/ja']) {
  REDIRECTS[`${lang}/tools`] = `${lang || '/'}#tools`;
  REDIRECTS[`${lang}/tools/audio-compare`] = `${lang}/tools/audio-analyzer`;
  REDIRECTS[`${lang}/tools/playlist-exporter`] = lang || '/';
  REDIRECTS[`${lang}/guide/suno-pro-cookie-setup`] = `${lang}/guide/how-to-download-suno-playlist`;
}
for (const lang of ['', '/ko']) { // the blog has no Japanese edition
  REDIRECTS[`${lang}/blog/suno-vs-udio-comparison`] = `${lang}/blog/suno-pro-value-analysis`;
  REDIRECTS[`${lang}/blog/ai-music-copyright-guide`] = `${lang}/blog/youtube-content-with-ai-music`;
  REDIRECTS[`${lang}/blog/ai-music-genre-catalog`] = `${lang}/blog/suno-lyrics-prompt-tips`;
}
for (const [from, to] of Object.entries(REDIRECTS)) {
  app.get(from, (_req, res) => res.redirect(301, to)); // also matches a trailing slash
}

// ─── Clean URLs for content pages ───
// Must precede express.static, which would add a trailing-slash redirect for directories.
const LANGS = ['', 'ko/', 'ja/'];
const PER_LANGUAGE_PAGES = [
  'about',
  'privacy',
  'terms',
  'faq',
  'contact',
  'tools/audio-analyzer',
  'tools/metadata-editor',
  'tools/audio-trimmer',
  'guide',
  'guide/how-to-download-suno-playlist',
  'guide/suno-mp3-vs-wav',
  'guide/mp3-bitrate-test',
  'guide/audio-metadata-guide',
  'guide/audio-file-troubleshooting',
];
const CONTENT_PAGES = [
  '', 'ko', 'ja', // home
  ...LANGS.flatMap((lang) => PER_LANGUAGE_PAGES.map((page) => lang + page)),
  'blog', 'ko/blog',
  ...blogArticles('blog'), ...blogArticles('ko/blog'),
];

// Article directories are whatever the blog build produced (other folders hold images).
function blogArticles(prefix) {
  const dir = path.join(siteDir, prefix);
  if (!fs.existsSync(dir)) {
    console.warn(`[server] ${prefix} is not built — run "npm run build"`);
    return [];
  }
  return fs.readdirSync(dir)
    .filter((name) => fs.existsSync(path.join(dir, name, 'index.html')))
    .map((name) => `${prefix}/${name}`);
}

for (const slug of CONTENT_PAGES) {
  app.get(`/${slug}`, (_req, res, next) => {
    res.set('Cache-Control', 'no-cache');
    res.set('X-Robots-Tag', 'index, follow');
    // cacheControl: false keeps the no-cache header set above.
    res.sendFile(path.join(siteDir, slug, 'index.html'), { cacheControl: false }, (err) => {
      if (!err || res.headersSent) return;
      if (err.code === 'ENOENT') return next(); // registered but not built → 404 page
      next(err);
    });
  });
}

function notFound(_req, res) {
  res.status(404);
  res.set('Cache-Control', 'no-cache');
  res.set('X-Robots-Tag', 'noindex');
  res.sendFile(path.join(siteDir, '404.html'), { cacheControl: false });
}

// Directory pages have one address each.
app.get(/^((?:\/[\w-]+)*)\/index\.html$/, (req, res) => res.redirect(301, req.params[0] || '/'));

// The error page itself must not be served as an indexable 200.
app.get('/404.html', notFound);

app.use(express.static(siteDir, {
  maxAge: '7d', // images, icons, fonts
  // No automatic index.html: directory requests fall through to the 404 handler (no soft 404s).
  index: false,
  redirect: false,
  // File names carry no content hash, so HTML and CSS/JS always revalidate (ETag → 304)
  // and a deploy is visible immediately.
  setHeaders(res, filePath) {
    if (/\.(html|css|js|mjs|json|txt|xml)$/.test(filePath)) res.set('Cache-Control', 'no-cache');
  },
}));

app.use(notFound);

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT} (serving ${path.basename(siteDir)}/)`);
});
