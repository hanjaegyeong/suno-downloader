#!/usr/bin/env node
// Copies public/ (static pages plus the generated blog, sitemap and OG images) to dist/.
import { cp, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import REDIRECTS from '../redirects.cjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'public');
const OUT = join(ROOT, 'dist');

await rm(OUT, { recursive: true, force: true });
await cp(SRC, OUT, { recursive: true, filter: (src) => !basename(src).startsWith('.') });

// ─── Cloudflare static asset rules (not served as files) ───
// _redirects matches paths exactly, so the trailing-slash form needs its own line.
const redirects = Object.entries(REDIRECTS).flatMap(([from, to]) => [`${from} ${to} 301`, `${from}/ ${to} 301`]);
await writeFile(join(OUT, '_redirects'), `${redirects.join('\n')}\n`);

// Everything else keeps Cloudflare's default: max-age=0, must-revalidate with an ETag.
const imageRules = ['png', 'svg'].map((ext) => `/*.${ext}\n  Cache-Control: public, max-age=604800`);
await writeFile(join(OUT, '_headers'), `${[
  '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin',
  ...imageRules,
].join('\n\n')}\n`);

console.log('output: dist/');
