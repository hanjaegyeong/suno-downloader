#!/usr/bin/env node
// Copies public/ (static pages plus the generated blog, sitemap and OG images) to dist/.
import { cp, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'public');
const OUT = join(ROOT, 'dist');

await rm(OUT, { recursive: true, force: true });
await cp(SRC, OUT, { recursive: true, filter: (src) => !basename(src).startsWith('.') });
console.log('output: dist/');
