'use strict';

// 301s for removed pages. server.js uses them locally; build-dist.mjs writes them to dist/_redirects for Cloudflare.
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

module.exports = REDIRECTS;
