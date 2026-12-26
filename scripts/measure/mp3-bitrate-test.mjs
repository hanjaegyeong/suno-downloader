#!/usr/bin/env node
/*
 * Measurements behind /guide/mp3-bitrate-test.
 *
 *   node scripts/measure/mp3-bitrate-test.mjs            run and write mp3-bitrate-test.json
 *   node scripts/measure/mp3-bitrate-test.mjs --check    run and compare with the committed JSON
 *   node scripts/measure/mp3-bitrate-test.mjs --keep     keep the generated audio and print its folder
 *
 * Needs `lame` and `ffmpeg` on PATH. All test audio is synthetic and seeded; none of it comes from Suno.
 * Verdicts come from the site's own analyzer code (public/tools/audio-tools.js), run unmodified.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT = join(HERE, 'mp3-bitrate-test.json');
const PUBLIC_COPY = join(ROOT, 'public/guide/mp3-bitrate-test/results.json'); // linked from the guide
const FS = 44100;
const SECONDS = 12;
const N = FS * SECONDS;
const SEED = 20261226;
const SETTINGS = [
  ...[96, 128, 160, 192, 256, 320].map(k => ({ id: `cbr${k}`, label: `${k} kbps CBR`, args: ['--cbr', '-b', String(k)] })),
  { id: 'v2', label: 'VBR -V 2', args: ['-V', '2'] },
];

// The analyzer is a browser script with a CommonJS export; package.json says "type": "module", so load it by hand.
const mod = { exports: {} };
vm.runInThisContext(`(function (module) {${readFileSync(join(ROOT, 'public/tools/audio-tools.js'), 'utf8')}\n})`)(mod);
const analyzer = mod.exports;

const tmp = mkdtempSync(join(tmpdir(), 'mp3-bitrate-test-'));
const at = name => join(tmp, name);
const round = (x, d = 2) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const db = x => 20 * Math.log10(x);

// ---------------------------------------------------------------- signals
function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const whiteNoise = seed => { const r = rng(seed); return Float64Array.from({ length: N }, () => r() * 2 - 1); };
function pinkNoise(seed) { // Paul Kellet's filter
  const w = whiteNoise(seed), o = new Float64Array(N);
  let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0;
  for (let i = 0; i < N; i++) {
    const x = w[i];
    a = 0.99886 * a + x * 0.0555179; b = 0.99332 * b + x * 0.0750759; c = 0.969 * c + x * 0.153852;
    d = 0.8665 * d + x * 0.3104856; e = 0.55 * e + x * 0.5329522; f = -0.7616 * f - x * 0.016898;
    o[i] = a + b + c + d + e + f + g + x * 0.5362; g = x * 0.115926;
  }
  return o;
}
function sincLowpass(x, hz, taps = 1023) { // Blackman-windowed sinc, about 240 Hz transition
  const m = (taps - 1) / 2, h = new Float64Array(taps), fc = hz / FS;
  for (let i = 0; i < taps; i++) {
    const k = i - m;
    h[i] = (k === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * k) / (Math.PI * k)) *
      (0.42 - 0.5 * Math.cos(2 * Math.PI * i / (taps - 1)) + 0.08 * Math.cos(4 * Math.PI * i / (taps - 1)));
  }
  const o = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) {
    let s = 0;
    for (let j = Math.max(0, i + m - x.length + 1); j < taps && i + m - j >= 0; j++) s += h[j] * x[i + m - j];
    o[i] = s;
  }
  return o;
}
function onePole(x, hz) {
  const k = 1 - Math.exp(-2 * Math.PI * hz / FS), o = new Float64Array(x.length);
  for (let i = 0, y = 0; i < x.length; i++) { y += k * (x[i] - y); o[i] = y; }
  return o;
}
// A small synthetic song: kick, snare, hi-hats, bass, chord pad. `top` limits every pitched harmonic,
// `drums` turns the noise-based parts off.
function song({ top = 21000, drums = true } = {}) {
  const L = new Float64Array(N), R = new Float64Array(N), r = rng(SEED + 7), beat = FS / 2;
  const add = (i, v, pan) => { if (i < N) { L[i] += v * (1 - pan); R[i] += v * (1 + pan); } };
  const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [130.81, 196, 329.63], [196, 246.94, 293.66]];
  const tone = (start, len, f, amp, slope, pan) => {
    for (let h = 1; h * f < top && h <= 60; h++) {
      const a = amp / h ** slope, ph = r() * 6.283, w = 2 * Math.PI * f * h / FS;
      for (let i = 0; i < len; i++) {
        const env = Math.min(1, i / 400) * Math.min(1, (len - i) / 2000);
        add(start + i, a * env * Math.sin(w * i + ph), pan);
      }
    }
  };
  for (let bar = 0; bar * beat * 4 < N; bar++) {
    const s = bar * beat * 4, ch = chords[bar % 4];
    ch.forEach((f, k) => { tone(s, beat * 4, f, 0.05, 1.2, (k - 1) * 0.5); tone(s, beat * 4, f * 1.003, 0.05, 1.2, (1 - k) * 0.5); });
    for (let q = 0; q < 8; q++) tone(s + q * beat / 2, beat / 2 - 500, ch[0] / 2, 0.16, 1.6, 0);
    if (!drums) continue;
    for (let q = 0; q < 4; q++) {
      const k = s + q * beat;
      for (let i = 0, p = 0; i < 9000; i++) { p += 2 * Math.PI * (45 + 110 * Math.exp(-i / 900)) / FS; add(k + i, 0.7 * Math.exp(-i / 3200) * Math.sin(p), 0); }
      if (q % 2) for (let i = 0; i < 8000; i++) add(k + i, 0.32 * Math.exp(-i / 1800) * (r() * 2 - 1) + 0.2 * Math.exp(-i / 1500) * Math.sin(i * 2 * Math.PI * 190 / FS), 0.05);
      for (let e = 0; e < 4; e++) for (let i = 0, y = 0; i < 2600; i++) { const n = r() * 2 - 1; add(k + e * beat / 4 + i, 0.16 * Math.exp(-i / (e % 2 ? 500 : 900)) * (n - y), 0.3); y = n; }
    }
  }
  return [L, R];
}
const peakOf = chs => chs.reduce((m, c) => c.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0);
function toPeak(chs, peakDb) { const g = 10 ** (peakDb / 20) / peakOf(chs); return chs.map(c => c.map(v => v * g)); }
const drive = (chs, k) => { const g = k / peakOf(chs); return chs.map(c => c.map(v => Math.tanh(v * g))); };

// ---------------------------------------------------------------- files
function writeWav16(path, chs) {
  const n = chs[0].length, k = chs.length, b = Buffer.alloc(44 + n * k * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * k * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(k, 22); b.writeUInt32LE(FS, 24); b.writeUInt32LE(FS * k * 2, 28);
  b.writeUInt16LE(k * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * k * 2, 40);
  const d = rng(SEED + 99); // TPDF dither
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < k; c++, o += 2) {
    b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(chs[c][i] * 32767 + d() - d()))), o);
  }
  writeFileSync(path, b);
}
const lame = (args, src, dst) => execFileSync('lame', ['--quiet', ...args, src, dst]);
function decodeFloat(path, { untrimmed = false, rate = null } = {}) { // native sample rate unless `rate` is given
  const raw = execFileSync('ffmpeg', ['-v', 'error', ...(untrimmed ? ['-flags2', '+skip_manual'] : []), '-i', path, ...(rate ? ['-ar', String(rate)] : []), '-f', 'f32le', '-ac', '2', '-'], { maxBuffer: 1 << 28 });
  const f = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const n = f.length / 2, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = f[2 * i]; R[i] = f[2 * i + 1]; }
  return [L, R];
}
const decodeToWav = (src, dst) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-c:a', 'pcm_s16le', dst]);
function loudness(path) {
  const log = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const tail = log.slice(log.lastIndexOf('Summary:'));
  return { lufs: Number(tail.match(/I:\s+(-?[\d.]+) LUFS/)[1]), truePeakDb: Number(tail.match(/Peak:\s+(-?[\d.]+) dBFS/)[1]) };
}

// ---------------------------------------------------------------- measurements
// Reference cutoff, independent of the analyzer's heuristic: compare decoded with source spectrum in 100 Hz bands and
// take the upper edge of the highest band still within 20 dB of the source.
function referenceCutoff(src, dec) {
  const a = analyzer.averageSpectrum(src, FS, 48), b = analyzer.averageSpectrum(dec, FS, 48), w = 100;
  const band = (s, i) => { let t = 0, c = 0; for (let k = Math.floor(i * w / s.binHz); k < (i + 1) * w / s.binHz && k < s.db.length; k++) { t += 10 ** (s.db[k] / 10); c++; } return 10 * Math.log10(t / c); };
  for (let i = Math.floor(FS / 2 / w) - 1; i > 0; i--) if (band(b, i) - band(a, i) > -20) return (i + 1) * w;
  return null;
}
const verdict = (chs, rate = FS) => { const c = analyzer.analyzeDecoded(chs, rate).cutoff; return { flagged: c.hz !== null, analyzerHz: c.hz, dropDb: round(c.dropDb ?? c.maxDropDb, 1) }; };

// Delay of `dec` against `src` in samples, by time-domain correlation over a window in the middle of the file.
function findLag(src, dec, max = 3000) {
  const s = src[0], d = dec[0], from = Math.floor(s.length / 2), len = 16384;
  let best = 0, bestV = -Infinity;
  for (let lag = -max; lag <= max; lag++) { let v = 0; for (let i = 0; i < len; i++) v += s[from + i] * d[from + i + lag]; if (v > bestV) { bestV = v; best = lag; } }
  return best;
}
// Signal-to-error ratio after shifting by `lag` and removing the best-fit gain. First and last second are ignored.
function compare(src, dec, lag) {
  let ss = 0, sd = 0, dd = 0;
  for (let c = 0; c < 2; c++) for (let i = FS; i < src[c].length - FS; i++) { const a = src[c][i], b = dec[c][i + lag] ?? 0; ss += a * a; sd += a * b; dd += b * b; }
  const gain = sd / ss, err = Math.max(dd - gain * gain * ss, 1e-20);
  return { snrDb: round(10 * Math.log10(gain * gain * ss / err)), gainDb: round(db(gain), 3) };
}

async function run() {
  const src = {};
  const add = (id, chs) => { writeWav16(at(`${id}.wav`), chs); src[id] = decodeFloat(at(`${id}.wav`)); };
  const pinkL = pinkNoise(SEED), pinkR = pinkNoise(SEED + 1), whiteL = whiteNoise(SEED + 2), whiteR = whiteNoise(SEED + 3);
  add('noise', toPeak([pinkL, pinkR], -3));
  const mix = song();
  add('song', toPeak(mix, -3));

  // 0. Method check against signals whose answer is known in advance.
  add('white', toPeak([whiteL, whiteR], -3));
  const filterCheck = [12000, 14000, 16000, 18000, 20000].map(hz => {
    const chs = toPeak([sincLowpass(whiteL, hz), sincLowpass(whiteR, hz)], -3), id = `check-${hz}`;
    add(id, chs);
    return { knownHz: hz, referenceHz: referenceCutoff(src.white, src[id]), ...verdict(src[id]) };
  });
  const lagCheck = [0, 1, 1105].map(lag => {
    const g = 0.5, noise = 10 ** (-40 / 20), rms = Math.sqrt(src.noise[0].reduce((t, v) => t + v * v, 0) / N), r = rng(SEED + 50);
    const dec = src.noise.map(c => { const o = new Float32Array(N + lag); for (let i = 0; i < N; i++) o[i + lag] = g * (c[i] + noise * rms * Math.sqrt(3) * (r() * 2 - 1)); return o; });
    const found = findLag(src.noise, dec);
    return { knownLag: lag, foundLag: found, knownSnrDb: 40, knownGainDb: round(db(g), 3), ...compare(src.noise, dec, found) };
  });

  // 1. Cutoff per bitrate, 3. delay/padding.
  const encodes = [], delays = [];
  for (const s of SETTINGS) {
    const row = { id: s.id, setting: s.label, command: `lame ${s.args.join(' ')} in.wav out.mp3` };
    for (const id of ['noise', 'song']) {
      const mp3 = at(`${id}-${s.id}.mp3`), wav = at(`${id}-${s.id}.wav`);
      lame(s.args, at(`${id}.wav`), mp3);
      const bytes = readFileSync(mp3), p = await analyzer.parseContainer(analyzer.readerFromBuffer(new Uint8Array(bytes)), bytes.length);
      const rate = p.mpeg.sampleRate; // LAME lowers the sample rate itself at low bitrates
      const dec = decodeFloat(mp3), dec44 = rate === FS ? dec : decodeFloat(mp3, { rate: FS });
      decodeToWav(mp3, wav);
      const back = decodeFloat(wav), wavBytes = new Uint8Array(readFileSync(wav));
      const wavInfo = await analyzer.parseContainer(analyzer.readerFromBuffer(wavBytes), wavBytes.length);
      row[id] = {
        bytes: bytes.length, sampleRate: rate, averageKbps: round(p.mpeg.averageBitrateKbps, 1), headerLowpassHz: p.mpeg.lowpassHz ?? null,
        referenceHz: id === 'noise' ? referenceCutoff(src.noise, dec44) : undefined,
        mp3: verdict(dec, rate),
        fakeWav: { container: wavInfo.container, bitDepth: wavInfo.fmt.bitsPerSample, sampleRate: wavInfo.fmt.sampleRate, bytes: statSync(wav).size, ...verdict(back, wavInfo.fmt.sampleRate) },
      };
      if (id === 'noise' && rate === FS) {
        const raw = decodeFloat(mp3, { untrimmed: true });
        delays.push({ id: s.id, setting: s.label, headerDelay: p.mpeg.delaySamples, headerPadding: p.mpeg.paddingSamples,
          sourceSamples: N, untrimmedSamples: raw[0].length, extraSamples: raw[0].length - N, untrimmedLag: findLag(src.noise, raw),
          trimmedSamples: dec[0].length, trimmedLag: findLag(src.noise, dec) });
      }
    }
    encodes.push(row);
  }

  // 2. Uncompressed files that never touched a lossy codec.
  const soft = song({ drums: false });
  const pcm = [
    ['noise', src.noise], ['song', src.song],
    ['gentle', toPeak([onePole(onePole(pinkL, 4000), 4000), onePole(onePole(pinkR, 4000), 4000)], -3)],
    ['pad-no-drums', toPeak(soft, -3)],
    ['pad-top-10k', toPeak(song({ drums: false, top: 10000 }), -3)],
    ['song-lowpass-16k', toPeak(mix.map(c => sincLowpass(c, 16000)), -3)],
    ['song-from-32k', null], ['song-dark', toPeak(mix.map(c => onePole(onePole(onePole(c, 1500), 1500), 1500)), -3)],
    ['song-lowpass-20k', toPeak(mix.map(c => sincLowpass(c, 20000)), -3)],
  ].map(([id, chs]) => {
    if (id === 'song-from-32k') { // PCM only: 44.1 -> 32 -> 44.1 kHz
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', at('song.wav'), '-ar', '32000', '-c:a', 'pcm_s16le', at('song-32k.wav')]);
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', at('song-32k.wav'), '-ar', '44100', '-c:a', 'pcm_s16le', at(`${id}.wav`)]);
      src[id] = decodeFloat(at(`${id}.wav`));
    } else if (!src[id]) add(id, chs);
    return { id, ...verdict(src[id]) };
  });

  // Lossy files chosen to be hard for a cutoff detector.
  const hard = [
    ['song', '320 kbps CBR, lowpass disabled', 'lame --cbr -b 320 --lowpass -1', 'mp3', f => lame(['--cbr', '-b', '320', '--lowpass', '-1'], ...f)],
    ['song', 'AAC 256 kbps', 'ffmpeg -c:a aac -b:a 256k', 'm4a', f => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', f[0], '-c:a', 'aac', '-b:a', '256k', f[1]])],
    ['song-dark', '128 kbps CBR', 'lame --cbr -b 128', 'mp3', f => lame(['--cbr', '-b', '128'], ...f)],
    ['song-dark', '320 kbps CBR', 'lame --cbr -b 320', 'mp3', f => lame(['--cbr', '-b', '320'], ...f)],
  ].map(([id, setting, command, ext, encode], i) => {
    const lossy = at(`hard-${i}.${ext}`), wav = at(`hard-${i}.wav`);
    encode([at(`${id}.wav`), lossy]); decodeToWav(lossy, wav);
    return { source: id, setting, command, ...verdict(decodeFloat(wav)) };
  });

  // 4. Generation loss on the synthetic song.
  const generations = [];
  for (const kbps of [128, 192, 320]) {
    const row = { kbps, steps: [] };
    let cur = at('song.wav');
    for (let g = 1; g <= 10; g++) {
      const mp3 = at(`gen-${kbps}-${g}.mp3`), wav = at(`gen-${kbps}-${g}.wav`);
      lame(['--cbr', '-b', String(kbps)], cur, mp3); decodeToWav(mp3, wav); cur = wav;
      if (![1, 2, 5, 10].includes(g)) continue;
      const dec = decodeFloat(wav), lag = findLag(src.song, dec);
      row.steps.push({ generation: g, lag, ...compare(src.song, dec, lag), ...verdict(dec) });
    }
    const raw = decodeFloat(at(`gen-${kbps}-1.mp3`), { untrimmed: true });
    row.unalignedSnrDb = compare(src.song, raw, 0).snrDb;
    generations.push(row);
  }

  // LAME lowers the input level itself at some bitrates. Undo that with --scale to confirm where the gain change comes from.
  const levelChange = [128, 192, 320].map(kbps => {
    const f = at(`scale-${kbps}.mp3`), snr = args => { lame(['--cbr', '-b', String(kbps), ...args], at('song-dark.wav'), f); return compare(src['song-dark'], decodeFloat(f), 0).gainDb; };
    const lameDefault = snr([]);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', at('song-dark.wav'), '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, f]);
    return { kbps, lameGainDb: lameDefault, ffmpegLibmp3lameGainDb: compare(src['song-dark'], decodeFloat(f), 0).gainDb, lameWithInverseScaleDb: snr(['--scale', String(round(10 ** (-lameDefault / 20), 4))]) };
  });

  // 5. Peaks after encoding: three densities of the same song, each set to a -1 dBTP ceiling.
  const overshoot = [];
  for (const [id, chs] of [['open', mix], ['dense', drive(mix, 2.5)], ['crushed', drive(mix, 8)]]) {
    const file = at(`master-${id}.wav`);
    writeWav16(file, toPeak(chs, -6));
    const g = -1 - (loudness(file).truePeakDb + 6);
    add(`master-${id}`, toPeak(chs, g));
    const before = loudness(file), sourcePeak = peakOf(src[`master-${id}`]);
    const row = { id, sourceLufs: before.lufs, sourceTruePeakDb: before.truePeakDb, sourcePeakDb: round(db(sourcePeak)), encodes: [] };
    for (const kbps of [128, 192, 320]) {
      const mp3 = at(`master-${id}-${kbps}.mp3`);
      lame(['--cbr', '-b', String(kbps)], file, mp3);
      const dec = decodeFloat(mp3), l = loudness(mp3), peak = peakOf(dec);
      row.encodes.push({ kbps, peakDb: round(db(peak)), sampleRiseDb: round(db(peak) - db(sourcePeak)), truePeakDb: l.truePeakDb, lufs: l.lufs, samplesOverFullScale: dec.reduce((t, c) => t + c.reduce((a, v) => a + (Math.abs(v) > 1 ? 1 : 0), 0), 0) });
    }
    overshoot.push(row);
  }

  return {
    schema: 1, measuredOn: '2026-12-26',
    note: 'Synthetic, seeded test audio. Not from Suno.',
    tools: {
      lame: execFileSync('lame', ['--version'], { encoding: 'utf8' }).match(/version ([\d.]+)/)[1],
      ffmpeg: execFileSync('ffmpeg', ['-version'], { encoding: 'utf8' }).match(/version (\S+)/)[1],
      node: process.version, platform: `${process.platform}-${process.arch}`,
    },
    signal: { sampleRate: FS, bitDepth: 16, channels: 2, seconds: SECONDS, seed: SEED },
    methodCheck: { filters: filterCheck, alignment: lagCheck },
    encodes, uncompressed: pcm, hardCases: hard, delays, generations, levelChange, overshoot,
  };
}

try {
  const text = `${JSON.stringify(await run(), null, 2)}\n`;
  if (process.argv.includes('--check')) {
    const strip = t => { const o = JSON.parse(t); delete o.measuredOn; delete o.tools; return JSON.stringify(o); };
    const same = strip(text) === strip(readFileSync(OUT, 'utf8'));
    console.log(same ? 'OK: results match the committed JSON' : 'DIFFERENT: results do not match the committed JSON');
    if (!same) { writeFileSync(at('rerun.json'), text); process.argv.push('--keep'); process.exitCode = 1; }
  } else { writeFileSync(OUT, text); mkdirSync(dirname(PUBLIC_COPY), { recursive: true }); writeFileSync(PUBLIC_COPY, text); console.log(`wrote ${OUT}`); }
} finally {
  if (process.argv.includes('--keep')) console.log(`audio kept in ${tmp}`); else rmSync(tmp, { recursive: true, force: true });
}
