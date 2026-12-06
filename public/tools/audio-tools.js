/*
 * SunoDown Audio Toolkit — shared code for /tools/audio-analyzer and /tools/audio-compare.
 * Everything runs in the browser; audio files are never uploaded.
 *
 * Layout:
 *   1. Pure parsers / DSP (work on Uint8Array / Float32Array; exported for node tests)
 *   2. UI strings (dictionary keyed by <html lang>)
 *   3. DOM UI (only runs when `document` exists)
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Pure helpers
  // ---------------------------------------------------------------------------

  var MAX_DECODE_BYTES = 250 * 1024 * 1024;

  function ascii(b, off, len) {
    var s = '';
    for (var i = off; i < off + len && i < b.length; i++) s += String.fromCharCode(b[i]);
    return s;
  }
  function u16le(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32le(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function u32be(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }
  function u64le(b, o) { return u32le(b, o) + u32le(b, o + 4) * 4294967296; }
  function syncsafe(b, o) {
    return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
  }
  function trimNul(s) { return s.replace(/[\u0000\s]+$/g, '').replace(/^\u0000+/, ''); }

  function readerFromBuffer(buf) {
    var u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    return function (off, len) {
      return Promise.resolve(u8.subarray(Math.max(0, off), Math.max(0, Math.min(u8.length, off + len))));
    };
  }
  function readerFromBlob(blob) {
    return function (off, len) {
      var end = Math.min(blob.size, off + len);
      if (off >= end) return Promise.resolve(new Uint8Array(0));
      return blob.slice(off, end).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
    };
  }

  function detectContainer(b) {
    if (b.length >= 12 && (ascii(b, 0, 4) === 'RIFF' || ascii(b, 0, 4) === 'RF64' || ascii(b, 0, 4) === 'BW64') && ascii(b, 8, 4) === 'WAVE') return 'WAV';
    if (b.length >= 4 && ascii(b, 0, 4) === 'fLaC') return 'FLAC';
    if (b.length >= 4 && ascii(b, 0, 4) === 'OggS') return 'OGG';
    if (b.length >= 12 && ascii(b, 4, 4) === 'ftyp') return 'M4A';
    if (b.length >= 3 && ascii(b, 0, 3) === 'ID3') return 'MP3';
    if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'AAC';
    if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0) return 'MP3';
    return 'UNKNOWN';
  }

  // ---- WAV ------------------------------------------------------------------

  var WAV_TAGS = {
    0x0001: 'PCM', 0x0002: 'Microsoft ADPCM', 0x0003: 'IEEE float', 0x0006: 'A-law', 0x0007: 'mu-law',
    0x0011: 'IMA ADPCM', 0x0055: 'MPEG Layer III', 0xfffe: 'WAVE_FORMAT_EXTENSIBLE'
  };
  var INFO_NAMES = {
    INAM: 'Title', IART: 'Artist', IPRD: 'Album', ICMT: 'Comment', ISFT: 'Software', ICRD: 'Date',
    IGNR: 'Genre', ICOP: 'Copyright', IENG: 'Engineer', ITRK: 'Track', ISRC: 'Source', ISBJ: 'Subject',
    ITCH: 'Technician', IKEY: 'Keywords', ILNG: 'Language'
  };

  function utf8(b) {
    try { return new TextDecoder('utf-8').decode(b); } catch (e) { return ascii(b, 0, b.length); }
  }

  function parseWav(read, size) {
    return read(0, 12).then(function (h) {
      var tag = ascii(h, 0, 4);
      if (!(tag === 'RIFF' || tag === 'RF64' || tag === 'BW64') || ascii(h, 8, 4) !== 'WAVE') {
        throw new Error('Not a RIFF/WAVE file');
      }
      var out = { container: 'WAV', riffTag: tag, rf64: tag !== 'RIFF', chunks: [], info: {}, warnings: [], fmt: null, data: null };
      var ds64 = null;
      var guard = 0;

      function step(off) {
        if (off + 8 > size || guard++ > 2000) return Promise.resolve();
        return read(off, 8).then(function (hd) {
          if (hd.length < 8) return;
          var id = ascii(hd, 0, 4);
          var csize = u32le(hd, 4);
          var body = off + 8;
          var next = function (declared) { return step(body + declared + (declared & 1)); };
          if (out.chunks.length < 60) out.chunks.push({ id: id, size: csize, offset: off });

          if (id === 'ds64') {
            return read(body, Math.min(csize, 28)).then(function (d) {
              if (d.length >= 24) ds64 = { riffSize: u64le(d, 0), dataSize: u64le(d, 8), sampleCount: u64le(d, 16) };
              return next(csize);
            });
          }
          if (id === 'fmt ') {
            return read(body, Math.min(csize, 64)).then(function (d) {
              if (d.length < 16) { out.warnings.push('fmt chunk too short'); return next(csize); }
              var f = {
                formatTag: u16le(d, 0), channels: u16le(d, 2), sampleRate: u32le(d, 4), byteRate: u32le(d, 8),
                blockAlign: u16le(d, 12), bitsPerSample: u16le(d, 14), validBits: null, channelMask: null,
                subFormatTag: null
              };
              if (f.formatTag === 0xfffe && d.length >= 40) {
                f.validBits = u16le(d, 18);
                f.channelMask = u32le(d, 20);
                f.subFormatTag = u16le(d, 24);
              }
              var eff = f.formatTag === 0xfffe && f.subFormatTag != null ? f.subFormatTag : f.formatTag;
              f.effectiveTag = eff;
              f.formatName = (WAV_TAGS[f.formatTag] || ('0x' + f.formatTag.toString(16))) +
                (f.formatTag === 0xfffe ? ' (' + (WAV_TAGS[eff] || ('0x' + (eff == null ? '?' : eff.toString(16)))) + ')' : '');
              out.fmt = f;
              return next(csize);
            });
          }
          if (id === 'data') {
            var declared = csize;
            if (csize === 0xffffffff) {
              if (ds64 && ds64.dataSize) declared = ds64.dataSize;
              else { declared = Math.max(0, size - body); out.warnings.push('data size not declared (streamed file); using remaining file size'); }
            }
            var actual = declared;
            if (body + declared > size) {
              actual = Math.max(0, size - body);
              out.warnings.push('data chunk extends past end of file (truncated?)');
            }
            out.data = { offset: body, declaredSize: declared, size: actual };
            return next(declared);
          }
          if (id === 'LIST') {
            return read(body, Math.min(csize, 65536)).then(function (d) {
              if (d.length >= 4 && ascii(d, 0, 4) === 'INFO') {
                var p = 4;
                while (p + 8 <= d.length) {
                  var sid = ascii(d, p, 4);
                  var ssz = u32le(d, p + 4);
                  if (p + 8 + ssz > d.length) break;
                  out.info[sid] = trimNul(utf8(d.subarray(p + 8, p + 8 + ssz)));
                  p += 8 + ssz + (ssz & 1);
                }
              }
              return next(csize);
            });
          }
          return next(csize);
        });
      }

      return step(12).then(function () {
        var f = out.fmt;
        if (!f) out.warnings.push('fmt chunk not found');
        if (!out.data) out.warnings.push('data chunk not found');
        if (f && out.data && f.blockAlign > 0 && f.sampleRate > 0) {
          var frames = Math.floor(out.data.size / f.blockAlign);
          out.frames = frames;
          out.duration = frames / f.sampleRate;
          if (out.data.size % f.blockAlign !== 0) out.warnings.push('data size is not a multiple of block align');
        }
        out.infoNamed = {};
        Object.keys(out.info).forEach(function (k) { out.infoNamed[k] = { name: INFO_NAMES[k] || k, value: out.info[k] }; });
        return out;
      });
    });
  }

  // ---- ID3 ------------------------------------------------------------------

  function deunsync(b) {
    var out = new Uint8Array(b.length);
    var n = 0;
    for (var i = 0; i < b.length; i++) {
      out[n++] = b[i];
      if (b[i] === 0xff && i + 1 < b.length && b[i + 1] === 0) i++;
    }
    return out.subarray(0, n);
  }
  function decodeText(b, enc) {
    try {
      if (enc === 0) return ascii(b, 0, b.length);
      if (enc === 1) {
        if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
        if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
        return new TextDecoder('utf-16le').decode(b);
      }
      if (enc === 2) return new TextDecoder('utf-16be').decode(b);
      return new TextDecoder('utf-8').decode(b);
    } catch (e) { return ascii(b, 0, b.length); }
  }
  function findTerm(b, start, enc) {
    var i;
    if (enc === 1 || enc === 2) {
      for (i = start; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return { end: i, next: i + 2 };
    } else {
      for (i = start; i < b.length; i++) if (b[i] === 0) return { end: i, next: i + 1 };
    }
    return { end: b.length, next: b.length };
  }
  function splitStrings(b, enc) {
    var out = [], p = 0;
    while (p < b.length) {
      var t = findTerm(b, p, enc);
      out.push(decodeText(b.subarray(p, t.end), enc));
      p = t.next;
    }
    return out;
  }
  function cap(s) { return s.length > 4000 ? s.slice(0, 4000) + '…' : s; }

  var ID3V22_MAP = { TT2: 'TIT2', TP1: 'TPE1', TAL: 'TALB', TYE: 'TYER', TCO: 'TCON', COM: 'COMM', TSS: 'TSSE', TRK: 'TRCK', TP2: 'TPE2', TXX: 'TXXX', ULT: 'USLT', WXX: 'WXXX' };
  var TAG_KEYS = { TIT2: 'title', TPE1: 'artist', TALB: 'album', TPE2: 'albumArtist', TDRC: 'year', TYER: 'year', TCON: 'genre', TRCK: 'track', TSSE: 'encoderSettings' };

  function parseId3v2(buf, total) {
    var ver = buf[3], flags = buf[5];
    var res = { version: '2.' + ver + '.' + buf[4], size: total, frames: [], tags: {}, picture: null, warnings: [], frameIds: [] };
    if (ver < 2 || ver > 4) { res.warnings.push('Unsupported ID3v2 version'); return res; }
    var end = Math.min(buf.length, total);
    var data = buf.subarray(10, end);
    if (ver === 3 && (flags & 0x80)) data = deunsync(data);
    var pos = 0;
    if (ver >= 3 && (flags & 0x40) && data.length >= 4) {
      pos = ver === 4 ? syncsafe(data, 0) : 4 + u32be(data, 0);
    }
    var hl = ver === 2 ? 6 : 10;
    var guard = 0;
    while (pos + hl <= data.length && guard++ < 2000) {
      var id = ascii(data, pos, ver === 2 ? 3 : 4);
      if (!/^[A-Z0-9]+$/.test(id)) break;
      var fsz, fflags = 0;
      if (ver === 2) fsz = (data[pos + 3] << 16) | (data[pos + 4] << 8) | data[pos + 5];
      else if (ver === 3) { fsz = u32be(data, pos + 4); fflags = data[pos + 9]; }
      else { fsz = syncsafe(data, pos + 4); fflags = data[pos + 9]; }
      if (fsz <= 0 || pos + hl + fsz > data.length) { if (fsz > 0) res.warnings.push('Frame ' + id + ' extends past tag (truncated?)'); break; }
      var body = data.subarray(pos + hl, pos + hl + fsz);
      pos += hl + fsz;
      if (ver === 2) id = ID3V22_MAP[id] || id;
      res.frameIds.push(id);
      if (ver === 3 && (fflags & 0xc0)) continue; // compressed/encrypted
      if (ver === 4) {
        if (fflags & 0x0c) continue; // compressed/encrypted
        if (fflags & 0x01) body = body.subarray(4); // data length indicator
        if (fflags & 0x02) body = deunsync(body);
      }
      try { parseFrame(res, id, body, ver); } catch (e) { res.warnings.push('Frame ' + id + ': ' + e.message); }
    }
    return res;
  }

  function parseFrame(res, id, b, ver) {
    if (!b.length) return;
    var enc, v, t;
    function put(name, value) {
      value = cap(value);
      res.frames.push({ id: name, value: value });
      var k = TAG_KEYS[id];
      if (k && name === id && !res.tags[k]) res.tags[k] = value;
    }
    if (id === 'TXXX') {
      enc = b[0]; t = findTerm(b, 1, enc);
      put('TXXX:' + decodeText(b.subarray(1, t.end), enc), splitStrings(b.subarray(t.next), enc).join(' / '));
    } else if (id[0] === 'T') {
      enc = b[0];
      v = splitStrings(b.subarray(1), enc).filter(function (s, i, a) { return s !== '' || i < a.length - 1; }).join(' / ');
      put(id, v);
    } else if (id === 'COMM' || id === 'USLT') {
      enc = b[0];
      t = findTerm(b, 4, enc);
      var desc = decodeText(b.subarray(4, t.end), enc);
      var text = splitStrings(b.subarray(t.next), enc).join(' ');
      put(id + (desc ? ':' + desc : ''), text);
      if (id === 'COMM' && !res.tags.comment) res.tags.comment = cap(text);
    } else if (id === 'WXXX') {
      enc = b[0]; t = findTerm(b, 1, enc);
      put('WXXX' + (t.end > 1 ? ':' + decodeText(b.subarray(1, t.end), enc) : ''), ascii(b, t.next, b.length - t.next).replace(/\u0000.*$/, ''));
    } else if (id[0] === 'W') {
      put(id, ascii(b, 0, b.length).replace(/\u0000.*$/, ''));
    } else if (id === 'APIC' || id === 'PIC') {
      enc = b[0];
      var p = 1, mime;
      if (id === 'PIC') { mime = 'image/' + ascii(b, 1, 3).toLowerCase().replace('jpg', 'jpeg'); p = 4; }
      else { t = findTerm(b, 1, 0); mime = ascii(b, 1, t.end - 1); p = t.next; }
      var ptype = b[p++];
      t = findTerm(b, p, enc);
      var bytes = b.subarray(t.next);
      if (!/^image\//.test(mime)) {
        mime = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : (bytes[0] === 0x89 && ascii(bytes, 1, 3) === 'PNG' ? 'image/png' : mime);
      }
      res.frames.push({ id: 'APIC', value: mime + ', ' + bytes.length + ' bytes' });
      if (!res.picture || ptype === 3) res.picture = { mime: mime, type: ptype, size: bytes.length, bytes: bytes };
    }
  }

  function parseId3v1(b128) {
    if (b128.length < 128 || ascii(b128, 0, 3) !== 'TAG') return null;
    var f = function (o, l) {
      var raw = b128.subarray(o, o + l);
      try { return trimNul(new TextDecoder('utf-8', { fatal: true }).decode(raw)); } catch (e) { return trimNul(ascii(b128, o, l)); }
    };
    var out = { title: f(3, 30), artist: f(33, 30), album: f(63, 30), year: f(93, 4), comment: f(97, b128[125] === 0 && b128[126] !== 0 ? 28 : 30), genreIndex: b128[127] };
    if (b128[125] === 0 && b128[126] !== 0) out.track = b128[126];
    return out;
  }

  // ---- MPEG audio -----------------------------------------------------------

  var BR = {
    v1l1: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
    v1l2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    v1l3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    v2l1: [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    v2l23: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
  };
  var SR = { 1: [44100, 48000, 32000], 2: [22050, 24000, 16000], 2.5: [11025, 12000, 8000] };
  var CHMODES = ['stereo', 'joint', 'dual', 'mono'];

  function parseMpegHeader(b, i) {
    if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
    var vid = (b[i + 1] >> 3) & 3, lid = (b[i + 1] >> 1) & 3;
    if (vid === 1 || lid === 0) return null;
    var version = vid === 3 ? 1 : (vid === 2 ? 2 : 2.5);
    var layer = lid === 3 ? 1 : (lid === 2 ? 2 : 3);
    var bi = b[i + 2] >> 4, si = (b[i + 2] >> 2) & 3;
    if (bi === 0 || bi === 15 || si === 3) return null;
    var table = version === 1 ? BR['v1l' + layer] : (layer === 1 ? BR.v2l1 : BR.v2l23);
    var br = table[bi], sr = SR[version][si], pad = (b[i + 2] >> 1) & 1;
    var len;
    if (layer === 1) len = (Math.floor(12 * br * 1000 / sr) + pad) * 4;
    else if (layer === 2 || version === 1) len = Math.floor(144 * br * 1000 / sr) + pad;
    else len = Math.floor(72 * br * 1000 / sr) + pad;
    var spf = layer === 1 ? 384 : (layer === 2 || version === 1 ? 1152 : 576);
    return {
      version: version, layer: layer, bitrate: br, sampleRate: sr, padding: pad, crc: (b[i + 1] & 1) === 0,
      channelMode: CHMODES[b[i + 3] >> 6], mono: (b[i + 3] >> 6) === 3, frameLength: len, samplesPerFrame: spf
    };
  }

  function findFrame(b) {
    for (var i = 0; i + 4 < b.length; i++) {
      if (b[i] !== 0xff) continue;
      var h = parseMpegHeader(b, i);
      if (!h) continue;
      var n = i + h.frameLength;
      if (n + 4 > b.length) { if (n <= b.length) return { pos: i, h: h, verified: false }; continue; }
      var h2 = parseMpegHeader(b, n);
      if (h2 && h2.version === h.version && h2.layer === h.layer && h2.sampleRate === h.sampleRate) return { pos: i, h: h, verified: true };
    }
    return null;
  }

  function parseVbrHeader(b, pos, h) {
    var side = h.version === 1 ? (h.mono ? 17 : 32) : (h.mono ? 9 : 17);
    var out = null;
    var cands = [pos + 4 + side + (h.crc ? 2 : 0), pos + 4 + side];
    for (var c = 0; c < cands.length && !out; c++) {
      var o = cands[c];
      var tag = ascii(b, o, 4);
      if (tag === 'Xing' || tag === 'Info') {
        var fl = u32be(b, o + 4), p = o + 8;
        out = { kind: tag, vbr: tag === 'Xing' };
        if (fl & 1) { out.frames = u32be(b, p); p += 4; }
        if (fl & 2) { out.bytes = u32be(b, p); p += 4; }
        if (fl & 4) p += 100;
        if (fl & 8) { out.quality = u32be(b, p); p += 4; }
        var enc = ascii(b, o + 120, 9);
        if (/^[A-Za-z][\x20-\x7e]{3,8}$/.test(enc)) {
          out.encoder = trimNul(enc);
          if (/^LAME/.test(enc)) {
            var lp = b[o + 130];
            if (lp > 0 && lp < 255) out.lowpassHz = lp * 100;
          }
          var d = (b[o + 141] << 4) | (b[o + 142] >> 4), pd = ((b[o + 142] & 0x0f) << 8) | b[o + 143];
          if (d > 0 && d < 4096 && pd < 4096 && /^(LAME|Lavc|Lavf)/.test(enc)) { out.delaySamples = d; out.paddingSamples = pd; }
        }
      }
    }
    if (!out && ascii(b, pos + 36, 4) === 'VBRI') {
      out = { kind: 'VBRI', vbr: true, bytes: u32be(b, pos + 10), frames: u32be(b, pos + 14) };
    }
    return out;
  }

  function parseMp3(read, size) {
    return read(0, 10).then(function (head) {
      var out = { container: 'MP3', id3v2: null, id3v1: null, mpeg: null, warnings: [] };
      var audioStart = 0;
      var p = Promise.resolve();
      if (head.length >= 10 && ascii(head, 0, 3) === 'ID3') {
        var total = 10 + syncsafe(head, 6);
        audioStart = total + ((head[3] === 4 && (head[5] & 0x10)) ? 10 : 0);
        p = read(0, Math.min(total, 32 * 1024 * 1024, size)).then(function (buf) {
          out.id3v2 = parseId3v2(buf, total);
          if (total > size) out.warnings.push('ID3v2 tag extends past end of file (truncated?)');
        });
      }
      return p.then(function () {
        return read(Math.max(0, size - 128), 128);
      }).then(function (tail) {
        out.id3v1 = parseId3v1(tail);
        return read(audioStart, 65536 + 4096);
      }).then(function (area) {
        var f = findFrame(area);
        if (!f) { out.warnings.push('No valid MPEG frame found after tags'); return out; }
        var h = f.h, firstFrame = audioStart + f.pos;
        var vbr = parseVbrHeader(area, f.pos, h);
        var audioEnd = size - (out.id3v1 ? 128 : 0);
        var audioBytes = Math.max(0, audioEnd - firstFrame);
        var m = {
          version: h.version, layer: h.layer, bitrateKbps: h.bitrate, sampleRate: h.sampleRate,
          channelMode: h.channelMode, channels: h.mono ? 1 : 2, verified: f.verified, firstFrameOffset: firstFrame,
          samplesPerFrame: h.samplesPerFrame, mode: 'CBR', vbrHeader: vbr ? vbr.kind : null
        };
        if (vbr) {
          if (vbr.encoder) m.encoder = vbr.encoder;
          if (vbr.lowpassHz) m.lowpassHz = vbr.lowpassHz;
          if (vbr.delaySamples != null) { m.delaySamples = vbr.delaySamples; m.paddingSamples = vbr.paddingSamples; }
          if (vbr.vbr) m.mode = 'VBR';
        }
        if (vbr && vbr.frames) {
          m.frames = vbr.frames;
          var gapless = m.delaySamples != null ? m.delaySamples + m.paddingSamples : 0;
          out.duration = (vbr.frames * h.samplesPerFrame - gapless) / h.sampleRate;
          out.durationEstimated = false;
          if (vbr.bytes && vbr.bytes > audioBytes * 1.01) out.warnings.push('File is shorter than its header declares (truncated?)');
          var bytes = vbr.bytes || audioBytes;
          m.averageBitrateKbps = out.duration > 0 ? bytes * 8 / out.duration / 1000 : null;
          if (m.mode === 'VBR') m.bitrateKbps = null; // first-frame value is not meaningful for VBR
        } else if (h.bitrate) {
          out.duration = audioBytes * 8 / (h.bitrate * 1000);
          out.durationEstimated = true;
          m.averageBitrateKbps = h.bitrate;
        }
        out.mpeg = m;
        return out;
      });
    });
  }

  // ---- FLAC / OGG / M4A (basic) --------------------------------------------

  function parseFlac(read) {
    return read(0, 42).then(function (b) {
      var out = { container: 'FLAC', warnings: [] };
      if (b.length >= 42 && (b[4] & 0x7f) === 0) {
        var o = 8;
        var sr = (b[o + 10] << 12) | (b[o + 11] << 4) | (b[o + 12] >> 4);
        var ch = ((b[o + 12] >> 1) & 7) + 1;
        var bps = (((b[o + 12] & 1) << 4) | (b[o + 13] >> 4)) + 1;
        var total = (b[o + 13] & 0x0f) * 4294967296 + u32be(b, o + 14);
        out.sampleRate = sr; out.channels = ch; out.bitsPerSample = bps;
        if (total > 0 && sr > 0) out.duration = total / sr;
      } else out.warnings.push('STREAMINFO block not found');
      return out;
    });
  }
  function parseOgg(read) {
    return read(0, 512).then(function (b) {
      var out = { container: 'OGG', warnings: [] };
      if (b.length < 28) return out;
      var nseg = b[26], p = 27 + nseg;
      if (ascii(b, p + 1, 6) === 'vorbis') {
        out.codec = 'Vorbis'; out.channels = b[p + 11]; out.sampleRate = u32le(b, p + 12);
        var nb = u32le(b, p + 20);
        if (nb > 0 && nb < 0x7fffffff) out.nominalBitrateKbps = nb / 1000;
      } else if (ascii(b, p, 8) === 'OpusHead') {
        out.codec = 'Opus'; out.channels = b[p + 9]; out.inputSampleRate = u32le(b, p + 12);
      } else if (ascii(b, p + 1, 4) === 'FLAC') out.codec = 'FLAC (in Ogg)';
      return out;
    });
  }
  function parseM4a(read) {
    return read(0, 32).then(function (b) {
      return { container: 'M4A', brand: trimNul(ascii(b, 8, 4)), warnings: [] };
    });
  }

  // ---- DSP ------------------------------------------------------------------

  function toDb(x) { return x > 0 ? 20 * Math.log10(x) : -Infinity; }

  function computeStats(chs) {
    var per = [], tot = 0, n = chs.length ? chs[0].length : 0, clipTotal = 0, peakAll = 0;
    for (var c = 0; c < chs.length; c++) {
      var d = chs[c], peak = 0, sq = 0, sum = 0, clip = 0;
      for (var i = 0; i < d.length; i++) {
        var v = d[i], a = v < 0 ? -v : v;
        if (a > peak) peak = a;
        sq += v * v; sum += v;
        if (a >= 0.999) clip++;
      }
      per.push({ peak: peak, peakDb: toDb(peak), rmsDb: toDb(Math.sqrt(sq / (d.length || 1))), dc: sum / (d.length || 1), clipCount: clip });
      tot += sq; clipTotal += clip;
      if (peak > peakAll) peakAll = peak;
    }
    return {
      perChannel: per, peakDb: toDb(peakAll), rmsDb: toDb(Math.sqrt(tot / ((n * chs.length) || 1))), clipCount: clipTotal
    };
  }

  function waveformColumns(chs, cols) {
    var n = chs[0].length, mn = new Float32Array(cols), mx = new Float32Array(cols), k = chs.length;
    for (var x = 0; x < cols; x++) {
      var s = Math.floor(x * n / cols), e = Math.max(s + 1, Math.floor((x + 1) * n / cols));
      var lo = 1e9, hi = -1e9;
      var step = Math.max(1, Math.floor((e - s) / 256)); // subsample very wide columns
      for (var i = s; i < e; i += step) {
        var v = 0;
        for (var c = 0; c < k; c++) v += chs[c][i];
        v /= k;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      mn[x] = lo === 1e9 ? 0 : lo; mx[x] = hi === -1e9 ? 0 : hi;
    }
    return { min: mn, max: mx };
  }

  function makeFFT(N) {
    var levels = Math.log2(N) | 0, cos = new Float64Array(N / 2), sin = new Float64Array(N / 2), rev = new Uint32Array(N), i;
    for (i = 0; i < N / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / N); sin[i] = Math.sin(2 * Math.PI * i / N); }
    for (i = 0; i < N; i++) {
      var r = 0, x = i;
      for (var j = 0; j < levels; j++) { r = (r << 1) | (x & 1); x >>= 1; }
      rev[i] = r;
    }
    return function (re, im) {
      var a, t, size, half, step, k, j2, l, tr, ti;
      for (a = 0; a < N; a++) {
        t = rev[a];
        if (t > a) { tr = re[a]; re[a] = re[t]; re[t] = tr; ti = im[a]; im[a] = im[t]; im[t] = ti; }
      }
      for (size = 2; size <= N; size <<= 1) {
        half = size >> 1; step = N / size;
        for (k = 0; k < N; k += size) {
          for (j2 = k, l = 0; j2 < k + half; j2++, l += step) {
            tr = re[j2 + half] * cos[l] + im[j2 + half] * sin[l];
            ti = -re[j2 + half] * sin[l] + im[j2 + half] * cos[l];
            re[j2 + half] = re[j2] - tr; im[j2 + half] = im[j2] - ti;
            re[j2] += tr; im[j2] += ti;
          }
        }
      }
    };
  }

  // Averaged power spectrum (dBFS, full-scale sine = 0 dB) of the mono mix over windows spread across the file.
  function averageSpectrum(chs, sampleRate, maxWindows) {
    var n = chs[0].length, k = chs.length;
    var N = 8192;
    while (N > 256 && N > n) N >>= 1;
    if (n < 256) return null;
    var W = Math.max(1, Math.min(maxWindows || 48, Math.floor(n / N)));
    var fft = makeFFT(N), re = new Float64Array(N), im = new Float64Array(N), win = new Float64Array(N);
    var i, w, c;
    for (i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    var acc = new Float64Array(N / 2 + 1), used = 0, accAll = new Float64Array(N / 2 + 1);
    for (w = 0; w < W; w++) {
      var start = W === 1 ? 0 : Math.floor(w * (n - N) / (W - 1));
      var energy = 0;
      for (i = 0; i < N; i++) {
        var v = 0;
        for (c = 0; c < k; c++) v += chs[c][start + i];
        v /= k;
        energy += v * v;
        re[i] = v * win[i]; im[i] = 0;
      }
      fft(re, im);
      for (i = 0; i <= N / 2; i++) {
        var p = (re[i] * re[i] + im[i] * im[i]) / ((N / 4) * (N / 4));
        accAll[i] += p;
        if (energy > 0) acc[i] += p;
      }
      if (energy > 0) used++;
    }
    var src = used > 0 ? acc : accAll, cnt = used > 0 ? used : W;
    var db = new Float32Array(N / 2 + 1);
    for (i = 0; i <= N / 2; i++) db[i] = 10 * Math.log10(src[i] / cnt + 1e-14);
    return { db: db, binHz: sampleRate / N, fftSize: N, windows: W, sampleRate: sampleRate };
  }

  // Heuristic: looks for a steep drop-off (>= 25 dB within ~1.5 kHz) above 8 kHz, as left by a lossy encoder's lowpass filter.
  // Natural gradual roll-off is not reported as a cutoff.
  function estimateCutoff(spec) {
    if (!spec) return { hz: null, reason: 'no-spectrum' };
    var db = spec.db, binHz = spec.binHz, nyq = spec.sampleRate / 2;
    var bandHz = 250, nb = Math.floor(nyq / bandHz), bands = [], b, i;
    if (nb < 40) return { hz: null, reason: 'low-rate' };
    for (b = 0; b < nb; b++) {
      var lo = Math.max(1, Math.floor(b * bandHz / binHz)), hi = Math.min(db.length - 1, Math.max(lo, Math.floor((b + 1) * bandHz / binHz) - 1));
      var s = 0;
      for (i = lo; i <= hi; i++) s += Math.pow(10, db[i] / 10);
      bands.push(10 * Math.log10(s / (hi - lo + 1) + 1e-14));
    }
    var loud = -Infinity;
    for (b = 0; b < nb; b++) if (bands[b] > loud) loud = bands[b];
    if (loud < -90) return { hz: null, reason: 'quiet' };
    var mean = function (from, to) { var t = 0; for (var k = from; k <= to; k++) t += bands[k]; return t / (to - from + 1); };
    var best = -1, bestDrop = 0;
    for (b = Math.floor(8000 / bandHz) + 3; b <= nb - 4; b++) {
      var drop = mean(b - 3, b - 1) - mean(b + 1, b + 3);
      if (drop > bestDrop) { bestDrop = drop; best = b; }
    }
    if (best < 0 || bestDrop < 25) return { hz: null, reason: 'none', maxDropDb: bestDrop };
    var before = mean(best - 3, best - 1), after = mean(best + 1, best + 3), mid = (before + after) / 2, k;
    for (k = best - 3; k <= best + 3; k++) if (bands[k] < mid) break;
    var hz = k * bandHz;
    if (hz >= nyq - 600) return { hz: null, reason: 'none', maxDropDb: bestDrop };
    return { hz: hz, dropDb: bestDrop, beforeDb: before, afterDb: after };
  }

  function analyzeDecoded(chs, sampleRate) {
    var n = chs[0].length;
    var st = computeStats(chs);
    var spec = averageSpectrum(chs, sampleRate, 48);
    return {
      sampleRate: sampleRate, channels: chs.length, frames: n, duration: n / sampleRate,
      perChannel: st.perChannel, peakDb: st.peakDb, rmsDb: st.rmsDb, clipCount: st.clipCount,
      waveform: waveformColumns(chs, 1200), spectrum: spec, cutoff: estimateCutoff(spec)
    };
  }

  // ---- Per-file orchestration ----------------------------------------------

  function parseContainer(read, size) {
    return read(0, 64).then(function (head) {
      var c = detectContainer(head);
      var p;
      if (c === 'WAV') p = parseWav(read, size);
      else if (c === 'MP3') p = parseMp3(read, size);
      else if (c === 'FLAC') p = parseFlac(read);
      else if (c === 'OGG') p = parseOgg(read);
      else if (c === 'M4A') p = parseM4a(read);
      else p = Promise.resolve({ container: c, warnings: [] });
      return p.then(function (r) { r.container = c; return r; });
    });
  }

  function decodeAudio(arrayBuffer, preferredRate) {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return Promise.reject(new Error('Web Audio API not available'));
    var ctx = null;
    try { ctx = preferredRate ? new AC({ sampleRate: preferredRate }) : new AC(); } catch (e) { ctx = new AC(); }
    return new Promise(function (resolve, reject) {
      var p = ctx.decodeAudioData(arrayBuffer, resolve, reject);
      if (p && p.then) p.then(resolve, reject);
    }).then(function (buf) {
      var chs = [];
      for (var c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
      var rate = buf.sampleRate;
      var r = analyzeDecoded(chs, rate);
      r.contextRate = ctx.sampleRate;
      if (ctx.close) ctx.close();
      return r;
    }, function (e) {
      if (ctx.close) ctx.close();
      throw (e instanceof Error ? e : new Error('Decoding failed'));
    });
  }

  function fileSampleRate(parsed) {
    if (!parsed) return null;
    if (parsed.fmt && parsed.fmt.sampleRate) return parsed.fmt.sampleRate;
    if (parsed.mpeg && parsed.mpeg.sampleRate) return parsed.mpeg.sampleRate;
    if (parsed.sampleRate) return parsed.sampleRate;
    return null;
  }

  function analyzeFile(file) {
    var res = { name: file.name, size: file.size, mime: file.type || null, parsed: null, parseError: null, decode: null, decodeError: null, decodeSkipped: null };
    var read = readerFromBlob(file);
    return parseContainer(read, file.size).then(function (p) { res.parsed = p; res.container = p.container; }, function (e) {
      res.parseError = e && e.message ? e.message : String(e);
      res.container = 'UNKNOWN';
    }).then(function () {
      if (file.size > MAX_DECODE_BYTES) { res.decodeSkipped = 'too-large'; return; }
      return file.arrayBuffer().then(function (ab) { return decodeAudio(ab, fileSampleRate(res.parsed)); }).then(function (d) { res.decode = d; }, function (e) {
        res.decodeError = e && e.message ? e.message : 'Decoding failed';
      });
    }).then(function () { return res; });
  }

  // Normalised metrics used by the compare table and interpretation.
  function getMetrics(res) {
    var p = res.parsed || {}, d = res.decode;
    var m = { size: res.size, container: res.container, duration: null, durationEstimated: false, bitrateKbps: null, bitrateKind: null, sampleRate: null, bitDepth: null, channels: null, peakDb: null, rmsDb: null, cutoffHz: null, cutoffReason: null, clipCount: null, lossy: null, pcm: false };
    if (p.container === 'WAV' && p.fmt) {
      m.sampleRate = p.fmt.sampleRate; m.channels = p.fmt.channels; m.bitDepth = p.fmt.bitsPerSample; m.duration = p.duration == null ? null : p.duration;
      m.bitrateKbps = p.fmt.byteRate * 8 / 1000; m.bitrateKind = 'pcm';
      var tag = p.fmt.effectiveTag;
      m.pcm = tag === 1 || tag === 3; m.lossy = tag === 1 || tag === 3 ? false : null;
    } else if (p.container === 'MP3' && p.mpeg) {
      m.sampleRate = p.mpeg.sampleRate; m.channels = p.mpeg.channels; m.duration = p.duration == null ? null : p.duration; m.durationEstimated = !!p.durationEstimated;
      m.bitrateKbps = p.mpeg.mode === 'VBR' ? p.mpeg.averageBitrateKbps : p.mpeg.bitrateKbps;
      m.bitrateKind = p.mpeg.mode === 'VBR' ? 'average' : 'nominal'; m.lossy = true;
    } else if (p.container === 'FLAC') {
      m.sampleRate = p.sampleRate || null; m.channels = p.channels || null; m.bitDepth = p.bitsPerSample || null; m.duration = p.duration == null ? null : p.duration; m.lossy = false;
    } else if (p.container === 'OGG') {
      m.sampleRate = p.sampleRate || null; m.channels = p.channels || null; m.lossy = p.codec === 'Vorbis' || p.codec === 'Opus' ? true : null;
    } else if (p.container === 'M4A' || p.container === 'AAC') {
      m.lossy = null;
    }
    if (d) {
      if (m.sampleRate == null) m.sampleRate = d.sampleRate;
      if (m.channels == null) m.channels = d.channels;
      if (m.duration == null) m.duration = d.duration;
      m.peakDb = d.peakDb; m.rmsDb = d.rmsDb; m.clipCount = d.clipCount;
      m.cutoffHz = d.cutoff ? d.cutoff.hz : null; m.cutoffReason = d.cutoff ? d.cutoff.reason || null : null;
    }
    if (m.bitrateKbps == null && m.duration > 0) { m.bitrateKbps = res.size * 8 / m.duration / 1000; m.bitrateKind = 'average'; }
    return m;
  }

  var api = {
    detectContainer: detectContainer, parseWav: parseWav, parseMp3: parseMp3, parseId3v2: parseId3v2, parseId3v1: parseId3v1,
    parseMpegHeader: parseMpegHeader, parseFlac: parseFlac, parseOgg: parseOgg, parseContainer: parseContainer,
    computeStats: computeStats, averageSpectrum: averageSpectrum, estimateCutoff: estimateCutoff, analyzeDecoded: analyzeDecoded,
    waveformColumns: waveformColumns, makeFFT: makeFFT, readerFromBuffer: readerFromBuffer, readerFromBlob: readerFromBlob,
    getMetrics: getMetrics, analyzeFile: analyzeFile
  };

  // ---------------------------------------------------------------------------
  // 2. UI strings
  // ---------------------------------------------------------------------------

  var S = {
    en: {
      drop_title: 'Drop audio files here',
      drop_hint: 'WAV · MP3 · FLAC · OGG · M4A',
      drop_one: 'Drop file {x}',
      slot_a: 'A', slot_b: 'B',
      btn_choose: 'Choose files',
      btn_choose_one: 'Choose file',
      btn_replace: 'Replace',
      sec_details: 'All technical details',
      s_format: 'Format',
      s_bitrate: 'Bitrate',
      s_rate: 'Sample rate',
      s_depth: 'Bit depth',
      s_channels: 'Channels',
      s_dur: 'Duration',
      s_peak: 'Peak',
      s_rms: 'RMS',
      s_cut: 'Est. cutoff',
      s_cbr: 'CBR',
      s_vbr: 'VBR average',
      s_pcm: 'uncompressed',
      s_avg: 'average',
      s_nom: 'nominal',
      s_none: 'None',
      s_cut_sub: 'heuristic',
      s_clip: '{n} clipped samples',
      s_noclip: 'no clipping',
      s_est: 'estimated',
      s_bit: '{n}-bit',
      s_more: 'more tags in details',
      s_remove_aria: 'Remove file',
      s_fmt_lossless: 'lossless',
      s_fmt_lossy: 'lossy',
      analyzing: 'Analyzing…', remove: 'Remove', copy: 'Copy report', copied: 'Copied', json: 'JSON',
      na: 'Not available', yes: 'Yes', no: 'No', estimated: 'estimated',
      sec_file: 'File', sec_format: 'Format details', sec_tags: 'Tags', sec_decoded: 'Decoded audio analysis',
      sec_waveform: 'Waveform', sec_spectrum: 'Spectrum',
      l_name: 'Name', l_size: 'Size', l_container: 'Detected container',
      l_wavfmt: 'Encoding', l_channels: 'Channels', l_rate: 'Sample rate', l_bits: 'Bits per sample', l_byterate: 'Byte rate',
      l_blockalign: 'Block align', l_datasize: 'Audio data size', l_duration: 'Duration', l_riff: 'RIFF type', l_chunks: 'Chunks', l_mask: 'Channel mask',
      l_mpeg: 'MPEG audio', l_bitrate: 'Bitrate', l_chmode: 'Channel mode', l_mode: 'Bitrate mode', l_frames: 'Frame count', l_encoder: 'Encoder',
      l_lowpass: 'Encoder lowpass (LAME tag)', l_delay: 'Encoder delay / padding', l_vbrhdr: 'VBR header', l_id3v2: 'ID3v2', l_id3v1: 'ID3v1', l_codec: 'Codec', l_brand: 'Brand', l_cover: 'Cover art',
      l_dec_dur: 'Decoded duration', l_dec_ch: 'Decoded channels', l_dec_rate: 'Decoding sample rate', l_peak: 'Peak level', l_rms: 'RMS level', l_clip: 'Samples at/near full scale',
      l_dc: 'DC offset', l_cutoff: 'Estimated high-frequency cutoff',
      t_title: 'Title', t_artist: 'Artist', t_album: 'Album', t_year: 'Year / date', t_genre: 'Genre', t_track: 'Track', t_comment: 'Comment', t_enc: 'Encoder settings', t_albumArtist: 'Album artist',
      v_stereo: 'Stereo', v_joint: 'Joint stereo', v_dual: 'Dual channel', v_mono: 'Mono',
      v_cbr: 'CBR (constant)', v_vbr: 'VBR (variable)',
      v_ch1: 'mono (1)', v_ch2: 'stereo (2)', v_chn: '{n} channels',
      v_perch: 'ch{i}: {v}',
      v_present: 'Present', v_absent: 'Not found',
      v_bytes: '{n} bytes',
      v_clip_none: '0 (no samples at/above -0.01 dBFS)',
      v_clip: '{n} samples at/above -0.01 dBFS (possible clipping)',
      v_cutoff_val: '~{khz} kHz (heuristic estimate)',
      v_cutoff_none: 'No sharp cutoff detected (the spectrum rolls off gradually or reaches the Nyquist frequency)',
      v_cutoff_na: 'Could not estimate ({r})',
      r_quiet: 'signal too quiet', r_low: 'sample rate too low', r_nospec: 'file too short',
      v_rate_used: '{used} Hz (file reports {file} Hz)',
      v_rate_same: '{used} Hz (matches the file)',
      v_rate_unknown: '{used} Hz (file rate not readable)',
      v_dec_skip_large: 'Skipped: file is larger than 250 MB, decoding would use too much memory.',
      v_dec_fail: 'Decoding failed: {e}. The browser may not support this codec or the file may be damaged.',
      v_parse_fail: 'Could not read the file structure: {e}',
      v_unknown_container: 'Unrecognised format (no known magic bytes). Details are not available.',
      v_rf64: 'RF64/BW64 (64-bit sizes)',
      n_spec: 'Spectrum: {w} windows of {n} samples spread across the file, Hann window. The cutoff marker is an estimate, not a measurement of the original recording.',
      n_dc_unit: '{v} ({pc}% of full scale)',
      m_warn: 'Warning: {w}',
      sec_note: 'Note',
      c_th_metric: 'Metric', c_th_a: 'A', c_th_b: 'B', c_th_diff: 'Diff',
      c_size: 'File size', c_container: 'Container', c_bitrate: 'Bitrate', c_rate: 'Sample rate', c_bits: 'Bit depth', c_channels: 'Channels', c_dur: 'Duration', c_peak: 'Peak', c_rms: 'RMS', c_cut: 'Cutoff (estimate)',
      c_bitrate_pcm: '{v} kbps (uncompressed)', c_bitrate_avg: '{v} kbps (average)', c_bitrate_nom: '{v} kbps',
      c_nodepth: 'n/a (lossy)', c_nocut: 'None',
      c_same: 'same',
      c_x_larger: '{x} ×{r}', c_diff_s: '{v} s', c_diff_db: '{v} dB', c_diff_hz: '{v} kHz',
      c_waveforms: 'Waveforms', c_spectra: 'Spectrum overlay', c_legend_a: 'A', c_legend_b: 'B',
      c_interp: 'What differs', c_need_two: 'Add both files to compare.',
      c_disclaimer: 'Measurements only, not a verdict on which sounds better.',
      i_size_big: '{big} is ~{r}× larger than {small}.',
      i_size_pcm: ' {big} is uncompressed PCM, {small} is lossy.',
      i_size_other: ' Compression and bitrate differ.',
      i_size_same: 'File sizes within 10%.',
      i_dur_same: 'Durations match (±0.1 s).',
      i_dur_diff: 'Durations differ by {v} s (edit or trim; encoder padding is only tens of ms).',
      i_rate_same: 'Same sample rate ({v} Hz).',
      i_rate_diff: 'Sample rates differ ({a} vs {b} Hz).',
      i_depth: 'Bit depth applies to PCM only; lossy files have none.',
      i_cut_both: 'Both cut off near {a} / {b} kHz. A WAV like this may come from a lossy source; converting does not restore lost highs.',
      i_cut_one: '{x} cuts off near {k} kHz, {y} shows no clear cutoff. Consistent with {x} being lossy; the heuristic cannot prove it.',
      i_cut_none: 'No clear high-frequency cutoff in either.',
      i_rms_same: 'Average level (RMS) within {v} dB.',
      i_rms_diff: 'RMS differs by {v} dB; level gaps can bias back-to-back listening.',
      i_clip: '{x}: {n} samples at/near full scale (possible clipping).',
      i_fail: '{x}: decoded metrics unavailable.'
    },
    ko: {
      drop_title: '오디오 파일을 여기에 놓으세요',
      drop_hint: 'WAV · MP3 · FLAC · OGG · M4A',
      drop_one: '파일 {x} 놓기',
      slot_a: 'A', slot_b: 'B',
      btn_choose: '파일 선택',
      btn_choose_one: '파일 선택',
      btn_replace: '바꾸기',
      sec_details: '기술 상세 전체',
      s_format: '포맷',
      s_bitrate: '비트레이트',
      s_rate: '샘플레이트',
      s_depth: '비트 심도',
      s_channels: '채널',
      s_dur: '재생 시간',
      s_peak: '피크',
      s_rms: 'RMS',
      s_cut: '컷오프(추정)',
      s_cbr: 'CBR',
      s_vbr: 'VBR 평균',
      s_pcm: '비압축',
      s_avg: '평균',
      s_nom: '고정',
      s_none: '없음',
      s_cut_sub: '휴리스틱',
      s_clip: '클리핑 {n}개',
      s_noclip: '클리핑 없음',
      s_est: '추정',
      s_bit: '{n}비트',
      s_more: '나머지 태그는 상세에서',
      s_remove_aria: '파일 삭제',
      s_fmt_lossless: '무손실',
      s_fmt_lossy: '손실',
      analyzing: '분석 중…', remove: '삭제', copy: '리포트 복사', copied: '복사됨', json: 'JSON',
      na: '확인 불가', yes: '예', no: '아니요', estimated: '추정',
      sec_file: '파일', sec_format: '포맷 상세', sec_tags: '태그', sec_decoded: '디코딩 분석 결과',
      sec_waveform: '파형', sec_spectrum: '스펙트럼',
      l_name: '이름', l_size: '크기', l_container: '감지된 컨테이너',
      l_wavfmt: '인코딩', l_channels: '채널', l_rate: '샘플레이트', l_bits: '샘플당 비트 수', l_byterate: '바이트 레이트',
      l_blockalign: '블록 정렬', l_datasize: '오디오 데이터 크기', l_duration: '재생 시간', l_riff: 'RIFF 유형', l_chunks: '청크', l_mask: '채널 마스크',
      l_mpeg: 'MPEG 오디오', l_bitrate: '비트레이트', l_chmode: '채널 모드', l_mode: '비트레이트 방식', l_frames: '프레임 수', l_encoder: '인코더',
      l_lowpass: '인코더 로우패스(LAME 태그)', l_delay: '인코더 딜레이 / 패딩', l_vbrhdr: 'VBR 헤더', l_id3v2: 'ID3v2', l_id3v1: 'ID3v1', l_codec: '코덱', l_brand: '브랜드', l_cover: '커버 이미지',
      l_dec_dur: '디코딩된 길이', l_dec_ch: '디코딩된 채널', l_dec_rate: '디코딩 샘플레이트', l_peak: '피크 레벨', l_rms: 'RMS 레벨', l_clip: '풀스케일 근처 샘플 수',
      l_dc: 'DC 오프셋', l_cutoff: '고주파 컷오프(추정)',
      t_title: '제목', t_artist: '아티스트', t_album: '앨범', t_year: '연도 / 날짜', t_genre: '장르', t_track: '트랙', t_comment: '코멘트', t_enc: '인코더 설정', t_albumArtist: '앨범 아티스트',
      v_stereo: '스테레오', v_joint: '조인트 스테레오', v_dual: '듀얼 채널', v_mono: '모노',
      v_cbr: 'CBR (고정)', v_vbr: 'VBR (가변)',
      v_ch1: '모노 (1)', v_ch2: '스테레오 (2)', v_chn: '{n}채널',
      v_perch: 'ch{i}: {v}',
      v_present: '있음', v_absent: '없음',
      v_bytes: '{n} 바이트',
      v_clip_none: '0개 (-0.01 dBFS 이상 샘플 없음)',
      v_clip: '-0.01 dBFS 이상 샘플 {n}개 (클리핑 가능성)',
      v_cutoff_val: '약 {khz} kHz (휴리스틱 추정)',
      v_cutoff_none: '급격한 컷오프 없음 (스펙트럼이 완만하게 감쇠하거나 나이퀴스트 주파수까지 이어짐)',
      v_cutoff_na: '추정 불가 ({r})',
      r_quiet: '신호가 너무 작음', r_low: '샘플레이트가 너무 낮음', r_nospec: '파일이 너무 짧음',
      v_rate_used: '{used} Hz (파일 표기 {file} Hz)',
      v_rate_same: '{used} Hz (파일과 동일)',
      v_rate_unknown: '{used} Hz (파일의 샘플레이트를 읽을 수 없음)',
      v_dec_skip_large: '건너뜀: 250 MB를 넘는 파일은 메모리 문제로 디코딩하지 않습니다.',
      v_dec_fail: '디코딩 실패: {e}. 브라우저가 이 코덱을 지원하지 않거나 파일이 손상되었을 수 있습니다.',
      v_parse_fail: '파일 구조를 읽지 못했습니다: {e}',
      v_unknown_container: '알 수 없는 형식입니다 (알려진 시그니처 없음). 상세 정보를 확인할 수 없습니다.',
      v_rf64: 'RF64/BW64 (64비트 크기)',
      n_spec: '스펙트럼: 파일 전체에 고르게 분포한 {n}샘플 창 {w}개, Hann 윈도우. 컷오프 표시는 추정치이며 원본 녹음 자체를 측정한 값이 아닙니다.',
      n_dc_unit: '{v} (풀스케일의 {pc}%)',
      m_warn: '경고: {w}',
      sec_note: '참고',
      c_th_metric: '항목', c_th_a: 'A', c_th_b: 'B', c_th_diff: '차이',
      c_size: '파일 크기', c_container: '컨테이너', c_bitrate: '비트레이트', c_rate: '샘플레이트', c_bits: '비트 심도', c_channels: '채널', c_dur: '재생 시간', c_peak: '피크', c_rms: 'RMS', c_cut: '컷오프(추정)',
      c_bitrate_pcm: '{v} kbps (비압축)', c_bitrate_avg: '{v} kbps (평균)', c_bitrate_nom: '{v} kbps',
      c_nodepth: '해당 없음(손실)', c_nocut: '없음',
      c_same: '동일',
      c_x_larger: '{x} ×{r}', c_diff_s: '{v}초', c_diff_db: '{v} dB', c_diff_hz: '{v} kHz',
      c_waveforms: '파형', c_spectra: '스펙트럼 겹쳐보기', c_legend_a: 'A', c_legend_b: 'B',
      c_interp: '차이점 요약', c_need_two: '두 파일을 모두 추가하면 비교합니다.',
      c_disclaimer: '측정값만 보여줍니다. 어느 쪽이 더 좋게 들리는지는 판단하지 않습니다.',
      i_size_big: '{big}가 {small}보다 약 {r}배 큽니다.',
      i_size_pcm: ' {big}는 비압축 PCM, {small}는 손실 압축입니다.',
      i_size_other: ' 압축 방식·비트레이트가 다릅니다.',
      i_size_same: '파일 크기 차이 10% 이내.',
      i_dur_same: '재생 시간 일치(±0.1초).',
      i_dur_diff: '재생 시간이 {v}초 다릅니다(편집·트림 가능성. 인코더 패딩은 보통 수십 ms).',
      i_rate_same: '샘플레이트 동일({v} Hz).',
      i_rate_diff: '샘플레이트가 다릅니다({a} / {b} Hz).',
      i_depth: '비트 심도는 PCM에만 해당하며 손실 파일에는 없습니다.',
      i_cut_both: '둘 다 약 {a} / {b} kHz에서 컷오프가 보입니다. 이런 WAV는 손실 원본에서 만들어졌을 수 있고, 변환해도 사라진 고음은 돌아오지 않습니다.',
      i_cut_one: '{x}는 약 {k} kHz에서 컷오프, {y}는 뚜렷하지 않습니다. {x}가 손실 인코딩이라는 해석과 맞지만 휴리스틱이라 단정할 수 없습니다.',
      i_cut_none: '둘 다 뚜렷한 고주파 컷오프가 없습니다.',
      i_rms_same: '평균 레벨(RMS) 차이 {v} dB 이내.',
      i_rms_diff: 'RMS가 {v} dB 다릅니다. 음량 차이는 번갈아 들을 때 인상에 영향을 줄 수 있습니다.',
      i_clip: '{x}: 풀스케일 근처 샘플 {n}개(클리핑 가능성).',
      i_fail: '{x}: 디코딩 지표를 확인할 수 없습니다.'
    },
    ja: {
      drop_title: 'ここに音声ファイルをドロップ',
      drop_hint: 'WAV · MP3 · FLAC · OGG · M4A',
      drop_one: 'ファイル {x} をドロップ',
      slot_a: 'A', slot_b: 'B',
      btn_choose: 'ファイルを選択',
      btn_choose_one: 'ファイルを選択',
      btn_replace: '変更',
      sec_details: '技術詳細をすべて表示',
      s_format: '形式',
      s_bitrate: 'ビットレート',
      s_rate: 'サンプルレート',
      s_depth: 'ビット深度',
      s_channels: 'チャンネル',
      s_dur: '再生時間',
      s_peak: 'ピーク',
      s_rms: 'RMS',
      s_cut: 'カットオフ(推定)',
      s_cbr: 'CBR',
      s_vbr: 'VBR平均',
      s_pcm: '非圧縮',
      s_avg: '平均',
      s_nom: '固定',
      s_none: 'なし',
      s_cut_sub: 'ヒューリスティック',
      s_clip: 'クリップ {n}個',
      s_noclip: 'クリッピングなし',
      s_est: '推定',
      s_bit: '{n}ビット',
      s_more: '残りのタグは詳細に',
      s_remove_aria: 'ファイルを削除',
      s_fmt_lossless: '可逆',
      s_fmt_lossy: '非可逆',
      analyzing: '解析中…', remove: '削除', copy: 'レポートをコピー', copied: 'コピーしました', json: 'JSON',
      na: '取得不可', yes: 'はい', no: 'いいえ', estimated: '推定',
      sec_file: 'ファイル', sec_format: 'フォーマット詳細', sec_tags: 'タグ', sec_decoded: 'デコード解析結果',
      sec_waveform: '波形', sec_spectrum: 'スペクトラム',
      l_name: '名前', l_size: 'サイズ', l_container: '検出したコンテナ',
      l_wavfmt: 'エンコード', l_channels: 'チャンネル', l_rate: 'サンプルレート', l_bits: 'ビット深度', l_byterate: 'バイトレート',
      l_blockalign: 'ブロックアライン', l_datasize: '音声データサイズ', l_duration: '再生時間', l_riff: 'RIFFタイプ', l_chunks: 'チャンク', l_mask: 'チャンネルマスク',
      l_mpeg: 'MPEGオーディオ', l_bitrate: 'ビットレート', l_chmode: 'チャンネルモード', l_mode: 'ビットレート方式', l_frames: 'フレーム数', l_encoder: 'エンコーダー',
      l_lowpass: 'エンコーダーのローパス（LAMEタグ）', l_delay: 'エンコーダー遅延 / パディング', l_vbrhdr: 'VBRヘッダー', l_id3v2: 'ID3v2', l_id3v1: 'ID3v1', l_codec: 'コーデック', l_brand: 'ブランド', l_cover: 'カバー画像',
      l_dec_dur: 'デコード後の長さ', l_dec_ch: 'デコード後のチャンネル', l_dec_rate: 'デコード時のサンプルレート', l_peak: 'ピークレベル', l_rms: 'RMSレベル', l_clip: 'フルスケール付近のサンプル数',
      l_dc: 'DCオフセット', l_cutoff: '高域カットオフ（推定）',
      t_title: 'タイトル', t_artist: 'アーティスト', t_album: 'アルバム', t_year: '年 / 日付', t_genre: 'ジャンル', t_track: 'トラック', t_comment: 'コメント', t_enc: 'エンコーダー設定', t_albumArtist: 'アルバムアーティスト',
      v_stereo: 'ステレオ', v_joint: 'ジョイントステレオ', v_dual: 'デュアルチャンネル', v_mono: 'モノラル',
      v_cbr: 'CBR（固定）', v_vbr: 'VBR（可変）',
      v_ch1: 'モノラル（1）', v_ch2: 'ステレオ（2）', v_chn: '{n}チャンネル',
      v_perch: 'ch{i}: {v}',
      v_present: 'あり', v_absent: 'なし',
      v_bytes: '{n} バイト',
      v_clip_none: '0個（-0.01 dBFS以上のサンプルなし）',
      v_clip: '-0.01 dBFS以上のサンプルが{n}個（クリッピングの可能性）',
      v_cutoff_val: '約{khz} kHz（ヒューリスティックによる推定）',
      v_cutoff_none: '急峻なカットオフは検出されませんでした（スペクトラムは緩やかに減衰するか、ナイキスト周波数まで続いています）',
      v_cutoff_na: '推定できません（{r}）',
      r_quiet: '信号が小さすぎます', r_low: 'サンプルレートが低すぎます', r_nospec: 'ファイルが短すぎます',
      v_rate_used: '{used} Hz（ファイル記載は {file} Hz）',
      v_rate_same: '{used} Hz（ファイルと一致）',
      v_rate_unknown: '{used} Hz（ファイルのサンプルレートは読み取れません）',
      v_dec_skip_large: 'スキップ: 250 MBを超えるファイルはメモリ使用量の関係でデコードしません。',
      v_dec_fail: 'デコードに失敗しました: {e}。ブラウザがこのコーデックに対応していないか、ファイルが破損している可能性があります。',
      v_parse_fail: 'ファイル構造を読み取れませんでした: {e}',
      v_unknown_container: '未知の形式です（既知のシグネチャなし）。詳細は取得できません。',
      v_rf64: 'RF64/BW64（64ビットサイズ）',
      n_spec: 'スペクトラム: ファイル全体に均等に配置した{n}サンプルの窓を{w}個使用、Hann窓。カットオフの表示は推定であり、元の録音を測定した値ではありません。',
      n_dc_unit: '{v}（フルスケールの{pc}%）',
      m_warn: '警告: {w}',
      sec_note: '補足',
      c_th_metric: '項目', c_th_a: 'A', c_th_b: 'B', c_th_diff: '差',
      c_size: 'ファイルサイズ', c_container: 'コンテナ', c_bitrate: 'ビットレート', c_rate: 'サンプルレート', c_bits: 'ビット深度', c_channels: 'チャンネル', c_dur: '再生時間', c_peak: 'ピーク', c_rms: 'RMS', c_cut: 'カットオフ（推定）',
      c_bitrate_pcm: '{v} kbps（非圧縮）', c_bitrate_avg: '{v} kbps（平均）', c_bitrate_nom: '{v} kbps',
      c_nodepth: '該当なし（非可逆）', c_nocut: 'なし',
      c_same: '同じ',
      c_x_larger: '{x} ×{r}', c_diff_s: '{v}秒', c_diff_db: '{v} dB', c_diff_hz: '{v} kHz',
      c_waveforms: '波形', c_spectra: 'スペクトラム重ね表示', c_legend_a: 'A', c_legend_b: 'B',
      c_interp: '違いの要約', c_need_two: '両方のファイルを追加すると比較します。',
      c_disclaimer: '測定値のみ表示します。どちらの音が良いかは判断しません。',
      i_size_big: '{big}は{small}の約{r}倍の大きさです。',
      i_size_pcm: '{big}は非圧縮PCM、{small}は非可逆圧縮です。',
      i_size_other: '圧縮方式とビットレートが異なります。',
      i_size_same: 'ファイルサイズの差は10%以内。',
      i_dur_same: '再生時間が一致（±0.1秒）。',
      i_dur_diff: '再生時間が{v}秒異なります（編集・トリムの可能性。エンコーダーのパディングは通常数十ms）。',
      i_rate_same: 'サンプルレートは同じ（{v} Hz）。',
      i_rate_diff: 'サンプルレートが異なります（{a} / {b} Hz）。',
      i_depth: 'ビット深度はPCMのみで、非可逆ファイルにはありません。',
      i_cut_both: 'どちらも約{a} / {b} kHzにカットオフが見られます。このようなWAVは非可逆の音源由来の可能性があり、変換しても失われた高域は戻りません。',
      i_cut_one: '{x}は約{k} kHzにカットオフ、{y}は明確ではありません。{x}が非可逆エンコードという見方と一致しますが、ヒューリスティックなので断定はできません。',
      i_cut_none: 'どちらにも明確な高域カットオフはありません。',
      i_rms_same: '平均レベル（RMS）の差は{v} dB以内。',
      i_rms_diff: 'RMSに{v} dBの差があります。音量差は聴き比べの印象に影響することがあります。',
      i_clip: '{x}: フルスケール付近のサンプルが{n}個（クリッピングの可能性）。',
      i_fail: '{x}: デコードが必要な指標を取得できません。'
    }
  };

  // ---------------------------------------------------------------------------
  // 3. DOM UI
  // ---------------------------------------------------------------------------

  var lang = 'en';
  function t(key, vars) {
    var s = (S[lang] && S[lang][key] != null) ? S[lang][key] : (S.en[key] != null ? S.en[key] : key);
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
    return s;
  }

  function fmtBytes(n) {
    var u = ['B', 'KB', 'MB', 'GB'], i = 0, v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return (i === 0 ? v : v.toFixed(v >= 100 ? 0 : 2)) + ' ' + u[i] + ' (' + n.toLocaleString('en-US') + ' B)';
  }
  function fmtDur(s) {
    if (s == null || !isFinite(s)) return t('na');
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(3) + ' (' + s.toFixed(3) + ' s)';
  }
  function fmtDb(v) { return v == null ? t('na') : (v === -Infinity ? '-∞ dBFS' : v.toFixed(2) + ' dBFS'); }
  function fmtHz(v) { return v == null ? t('na') : v.toLocaleString('en-US') + ' Hz'; }
  function nz(v, f) { return v == null || v === '' ? t('na') : (f ? f(v) : String(v)); }

  function chText(n) { return n == null ? t('na') : (n === 1 ? t('v_ch1') : n === 2 ? t('v_ch2') : t('v_chn', { n: n })); }

  function buildSections(res) {
    var secs = [], p = res.parsed, d = res.decode;
    var file = [[t('l_name'), res.name], [t('l_size'), fmtBytes(res.size)], [t('l_container'), res.container === 'UNKNOWN' ? t('na') : res.container + (p && p.rf64 ? ' (' + p.riffTag + ')' : '')]];
    secs.push({ id: 'file', title: t('sec_file'), rows: file });

    var fmt = [], tags = [];
    if (res.parseError) fmt.push([t('sec_note'), t('v_parse_fail', { e: res.parseError })]);
    else if (res.container === 'UNKNOWN') fmt.push([t('sec_note'), t('v_unknown_container')]);
    if (p && p.container === 'WAV') {
      var f = p.fmt;
      if (p.rf64) fmt.push([t('l_riff'), t('v_rf64')]);
      if (f) {
        fmt.push([t('l_wavfmt'), f.formatName + ' (0x' + f.formatTag.toString(16).toUpperCase() + ')']);
        fmt.push([t('l_channels'), chText(f.channels)]);
        fmt.push([t('l_rate'), fmtHz(f.sampleRate)]);
        fmt.push([t('l_bits'), f.bitsPerSample + (f.validBits && f.validBits !== f.bitsPerSample ? ' (valid ' + f.validBits + ')' : '')]);
        fmt.push([t('l_byterate'), f.byteRate.toLocaleString('en-US') + ' B/s (' + (f.byteRate * 8 / 1000).toFixed(1) + ' kbps)']);
        fmt.push([t('l_blockalign'), f.blockAlign]);
        if (f.channelMask != null) fmt.push([t('l_mask'), '0x' + f.channelMask.toString(16).toUpperCase()]);
      }
      if (p.data) fmt.push([t('l_datasize'), t('v_bytes', { n: p.data.size.toLocaleString('en-US') })]);
      fmt.push([t('l_duration'), fmtDur(p.duration)]);
      fmt.push([t('l_chunks'), p.chunks.map(function (c) { return c.id.trim(); }).join(', ')]);
      p.warnings.forEach(function (w) { fmt.push([t('sec_note'), t('m_warn', { w: w })]); });
      Object.keys(p.infoNamed || {}).forEach(function (k) { tags.push([k + ' (' + p.infoNamed[k].name + ')', p.infoNamed[k].value || t('na')]); });
    } else if (p && p.container === 'MP3') {
      var m = p.mpeg;
      if (m) {
        fmt.push([t('l_mpeg'), 'MPEG-' + m.version + ' Layer ' + (m.layer === 3 ? 'III' : m.layer === 2 ? 'II' : 'I')]);
        fmt.push([t('l_bitrate'), m.mode === 'VBR' ? (m.averageBitrateKbps ? '~' + m.averageBitrateKbps.toFixed(0) + ' kbps (avg)' : t('na')) : m.bitrateKbps + ' kbps']);
        fmt.push([t('l_rate'), fmtHz(m.sampleRate)]);
        fmt.push([t('l_chmode'), t('v_' + m.channelMode)]);
        fmt.push([t('l_mode'), m.mode === 'VBR' ? t('v_vbr') : t('v_cbr')]);
        if (m.vbrHeader) fmt.push([t('l_vbrhdr'), m.vbrHeader]);
        if (m.frames) fmt.push([t('l_frames'), m.frames.toLocaleString('en-US')]);
        fmt.push([t('l_encoder'), m.encoder || t('na')]);
        if (m.lowpassHz) fmt.push([t('l_lowpass'), fmtHz(m.lowpassHz)]);
        if (m.delaySamples != null) fmt.push([t('l_delay'), m.delaySamples + ' / ' + m.paddingSamples + ' samples']);
      } else fmt.push([t('l_mpeg'), t('na')]);
      fmt.push([t('l_duration'), p.duration == null ? t('na') : fmtDur(p.duration) + (p.durationEstimated ? ' [' + t('estimated') + ']' : '')]);
      p.warnings.forEach(function (w) { fmt.push([t('sec_note'), t('m_warn', { w: w })]); });
      fmt.push([t('l_id3v2'), p.id3v2 ? 'v' + p.id3v2.version + ', ' + t('v_bytes', { n: p.id3v2.size.toLocaleString('en-US') }) : t('v_absent')]);
      fmt.push([t('l_id3v1'), p.id3v1 ? t('v_present') : t('v_absent')]);
      if (p.id3v2) {
        p.id3v2.warnings.forEach(function (w) { fmt.push([t('sec_note'), t('m_warn', { w: w })]); });
        p.id3v2.frames.forEach(function (fr) { if (fr.id !== 'APIC') tags.push([fr.id, fr.value]); });
      }
      if (p.id3v1) ['title', 'artist', 'album', 'year', 'comment'].forEach(function (k) { if (p.id3v1[k]) tags.push(['ID3v1 ' + k, p.id3v1[k]]); });
    } else if (p && p.container === 'FLAC') {
      fmt.push([t('l_rate'), nz(p.sampleRate, fmtHz)], [t('l_channels'), chText(p.channels)], [t('l_bits'), nz(p.bitsPerSample)], [t('l_duration'), p.duration == null ? t('na') : fmtDur(p.duration)]);
    } else if (p && p.container === 'OGG') {
      fmt.push([t('l_codec'), nz(p.codec)], [t('l_channels'), chText(p.channels)], [t('l_rate'), nz(p.sampleRate || p.inputSampleRate, fmtHz)]);
      if (p.nominalBitrateKbps) fmt.push([t('l_bitrate'), p.nominalBitrateKbps.toFixed(0) + ' kbps (nominal)']);
    } else if (p && p.container === 'M4A') {
      fmt.push([t('l_brand'), nz(p.brand)], [t('l_codec'), t('na')]);
    }
    if (fmt.length) secs.push({ id: 'format', title: t('sec_format'), rows: fmt });
    if (tags.length) secs.push({ id: 'tags', title: t('sec_tags'), rows: tags });

    var dec = [];
    if (d) {
      var fr = fileSampleRate(p);
      dec.push([t('l_dec_dur'), fmtDur(d.duration)]);
      dec.push([t('l_dec_ch'), chText(d.channels)]);
      dec.push([t('l_dec_rate'), fr == null ? t('v_rate_unknown', { used: d.sampleRate }) : (fr === d.sampleRate ? t('v_rate_same', { used: d.sampleRate }) : t('v_rate_used', { used: d.sampleRate, file: fr }))]);
      dec.push([t('l_peak'), d.perChannel.map(function (c, i) { return t('v_perch', { i: i + 1, v: fmtDb(c.peakDb) }); }).join('  ')]);
      dec.push([t('l_rms'), fmtDb(d.rmsDb)]);
      dec.push([t('l_clip'), d.clipCount ? t('v_clip', { n: d.clipCount.toLocaleString('en-US') }) : t('v_clip_none')]);
      dec.push([t('l_dc'), d.perChannel.map(function (c, i) { return t('v_perch', { i: i + 1, v: t('n_dc_unit', { v: c.dc.toExponential(2), pc: (c.dc * 100).toFixed(4) }) }); }).join('  ')]);
      var co = d.cutoff;
      dec.push([t('l_cutoff'), co && co.hz ? t('v_cutoff_val', { khz: (co.hz / 1000).toFixed(2) }) : (isNaReason(co) ? t('v_cutoff_na', { r: cutReason(co) }) : t('v_cutoff_none'))]);
    } else if (res.decodeSkipped) dec.push([t('sec_note'), t('v_dec_skip_large')]);
    else if (res.decodeError) dec.push([t('sec_note'), t('v_dec_fail', { e: res.decodeError })]);
    if (dec.length) secs.push({ id: 'decoded', title: t('sec_decoded'), rows: dec });
    return secs;
  }
  function isNaReason(co) { var r = co && co.reason; return !co || r === 'quiet' || r === 'low-rate' || r === 'no-spectrum'; }
  function cutReason(co) {
    var r = co && co.reason;
    return r === 'quiet' ? t('r_quiet') : r === 'low-rate' ? t('r_low') : t('r_nospec');
  }

  function reportText(res) {
    var out = [];
    buildSections(res).forEach(function (s) {
      out.push('== ' + s.title + ' ==');
      s.rows.forEach(function (r) { out.push(r[0] + ': ' + r[1]); });
      out.push('');
    });
    if (res.decode) out.push(t('n_spec', { w: res.decode.spectrum ? res.decode.spectrum.windows : 0, n: res.decode.spectrum ? res.decode.spectrum.fftSize : 0 }));
    out.push('suno-down.com/tools/audio-analyzer');
    return out.join('\n');
  }

  function exportJson(res) {
    var copy = JSON.parse(JSON.stringify(res, function (k, v) {
      if (k === 'bytes' || k === 'waveform' || k === 'db') return undefined;
      if (v === Infinity || v === -Infinity) return String(v);
      return v;
    }));
    return JSON.stringify(copy, null, 2);
  }

  function el(tag, attrs) {
    var e = document.createElement(tag), i;
    if (attrs) for (var k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    function add(c) {
      if (!c) return;
      if (Array.isArray(c)) { c.forEach(add); return; }
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    for (i = 2; i < arguments.length; i++) add(arguments[i]);
    return e;
  }

  var COL = { bg: '#0b0b14', grid: '#242430', text: '#8a8aa0', a: '#22d3ee', b: '#c084fc', cut: '#fbbf24' };

  function setupCanvas(w, h) {
    var dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    var c = document.createElement('canvas');
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.className = 'tk-chart';
    var g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = COL.bg; g.fillRect(0, 0, w, h);
    return { c: c, g: g };
  }

  // wf: {min,max}; fraction = share of canvas width to cover (for shared time scales)
  function drawWaveform(g, w, h, wf, color, fraction) {
    g.strokeStyle = COL.grid; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, h / 2 + 0.5); g.lineTo(w, h / 2 + 0.5); g.stroke();
    var cols = wf.min.length, cw = (w * (fraction || 1)) / cols;
    g.fillStyle = color;
    for (var x = 0; x < cols; x++) {
      var y1 = h / 2 - Math.min(1, wf.max[x]) * h / 2, y2 = h / 2 - Math.max(-1, wf.min[x]) * h / 2;
      g.fillRect(x * cw, y1, Math.max(1, cw), Math.max(1, y2 - y1));
    }
  }

  var F_MIN = 20, DB_MIN = -120, DB_MAX = 0;
  function xOfHz(hz, w, fmax) { return w * Math.log(hz / F_MIN) / Math.log(fmax / F_MIN); }

  function drawSpectrumGrid(g, w, h, fmax) {
    g.font = '12px sans-serif'; g.fillStyle = COL.text; g.strokeStyle = COL.grid; g.lineWidth = 1;
    var db, y, ticks = [50, 100, 500, 1000, 5000, 10000, 20000], i;
    for (db = DB_MIN; db <= DB_MAX; db += 20) {
      y = h * (DB_MAX - db) / (DB_MAX - DB_MIN);
      g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke();
      g.fillText(db + ' dB', 4, Math.min(h - 3, y + 12));
    }
    for (i = 0; i < ticks.length; i++) {
      if (ticks[i] >= fmax) continue;
      var x = xOfHz(ticks[i], w, fmax);
      g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke();
      g.fillText(ticks[i] >= 1000 ? (ticks[i] / 1000) + 'k' : String(ticks[i]), x + 3, h - 4);
    }
  }
  function drawSpectrumLine(g, w, h, spec, fmax, color, cutHz) {
    var db = spec.db, binHz = spec.binHz, nyq = spec.sampleRate / 2, ratio = Math.log(fmax / F_MIN);
    g.strokeStyle = color; g.lineWidth = 1.5; g.beginPath();
    var started = false;
    for (var x = 0; x < w; x++) {
      var f0 = F_MIN * Math.exp(ratio * x / w), f1 = F_MIN * Math.exp(ratio * (x + 1) / w);
      if (f0 > nyq) break;
      var k0 = Math.ceil(f0 / binHz), k1 = Math.floor(f1 / binHz), v;
      if (k1 >= k0) {
        var s = 0, n = 0;
        for (var k = k0; k <= Math.min(k1, db.length - 1); k++) { s += Math.pow(10, db[k] / 10); n++; }
        v = n ? 10 * Math.log10(s / n) : db[Math.min(db.length - 1, Math.round(f0 / binHz))];
      } else {
        var kf = Math.min(db.length - 2, f0 / binHz), ki = Math.floor(kf), fr = kf - ki;
        v = db[ki] * (1 - fr) + db[ki + 1] * fr;
      }
      var y = h * (DB_MAX - Math.max(DB_MIN, Math.min(DB_MAX, v))) / (DB_MAX - DB_MIN);
      if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y);
    }
    g.stroke();
    if (cutHz) {
      var cx = xOfHz(cutHz, w, fmax);
      g.save(); g.setLineDash([6, 5]); g.strokeStyle = COL.cut; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, h); g.stroke(); g.restore();
      g.fillStyle = COL.cut; g.font = '13px sans-serif';
      g.fillText('~' + (cutHz / 1000).toFixed(1) + ' kHz', Math.max(4, Math.min(w - 70, cx + 5)), 16);
    }
  }

  function sendEvent(name, params) {
    try { if (typeof root.gtag === 'function') root.gtag('event', name, params || {}); } catch (e) { /* analytics must never break the tool */ }
  }

  var FILE_ACCEPT = 'audio/*,.wav,.wave,.mp3,.flac,.ogg,.oga,.opus,.m4a,.mp4,.aac';

  var ICON_UPLOAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/></svg>';

  function iconEl(svg) { var s = el('span', { class: 'tk-drop-icon' }); s.innerHTML = svg; return s; }

  // opts: {multiple, title, hint, btn, letter, onFiles}. zone.setFile(name, meta) switches a slot to its "filled" look.
  function makeDropzone(opts) {
    var input = el('input', { type: 'file', accept: FILE_ACCEPT, class: 'at-input', tabindex: '-1', 'aria-label': opts.title });
    if (opts.multiple) input.multiple = true;
    var btn = el('span', { class: 'tk-btn' + (opts.letter ? ' tk-btn-ghost' : ''), text: opts.btn });
    var info = el('div', { class: 'at-fileinfo' }), infoName = el('strong'), infoMeta = el('span');
    info.appendChild(infoName); info.appendChild(infoMeta);
    var zone = el('label', { class: 'tk-drop' + (opts.letter ? ' at-slotdrop at-slot-' + opts.letter.toLowerCase() : ''), tabindex: '0' },
      opts.letter ? el('span', { class: 'at-chip at-chip-' + opts.letter.toLowerCase(), text: opts.letter }) : null,
      iconEl(ICON_UPLOAD), el('p', { class: 'tk-drop-title', text: opts.title }), el('p', { class: 'tk-drop-sub', text: opts.hint || '' }), info, btn, input);
    zone.setFile = function (name, meta, busy) {
      zone.classList.add('is-filled'); zone.classList.toggle('is-busy', !!busy);
      infoName.textContent = name; infoMeta.textContent = meta || '';
      btn.textContent = opts.replaceLabel || opts.btn;
    };
    function handle(files) { if (files && files.length) opts.onFiles(Array.prototype.slice.call(files)); }
    input.addEventListener('change', function () { handle(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach(function (ev) { zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('is-drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('is-drag'); }); });
    zone.addEventListener('drop', function (e) { handle(e.dataTransfer && e.dataTransfer.files); });
    zone.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    return zone;
  }

  // ---- formatting helpers for the summary tiles ----
  function fmtKhz(hz) { return parseFloat((hz / 1000).toFixed(2)) + ' kHz'; }
  function fmtClock(s) {
    if (s == null || !isFinite(s)) return '—';
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1);
  }
  function fmtBytesShort(n) {
    var u = ['B', 'KB', 'MB', 'GB'], i = 0, v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return (i === 0 ? v : v.toFixed(v >= 100 ? 0 : 1)) + ' ' + u[i];
  }
  function dbVal(v) { return v == null ? '—' : (v === -Infinity ? '-∞' : v.toFixed(2)) + ' dBFS'; }
  function chShort(n, mode) {
    if (mode) return t('v_' + mode);
    return n == null ? '—' : n === 1 ? t('v_mono') : n === 2 ? t('v_stereo') : t('v_chn', { n: n });
  }
  function stat(label, value, sub, cls) {
    return el('div', { class: 'tk-stat' + (cls ? ' ' + cls : '') }, el('div', { class: 'tk-stat-label', text: label }),
      el('div', { class: 'tk-stat-value', text: value }), sub ? el('div', { class: 'tk-stat-sub', text: sub }) : null);
  }
  var STAT_KEYS = ['s_format', 's_bitrate', 's_rate', 's_depth', 's_dur', 's_peak', 's_rms', 's_cut'];

  function summaryTiles(res) {
    var m = getMetrics(res), p = res.parsed || {}, d = res.decode, tiles = [], sub = '', roman;
    // Format / codec
    if (p.container === 'WAV') sub = p.fmt ? p.fmt.formatName : '';
    else if (p.container === 'MP3' && p.mpeg) { roman = p.mpeg.layer === 3 ? 'III' : p.mpeg.layer === 2 ? 'II' : 'I'; sub = 'MPEG-' + p.mpeg.version + ' Layer ' + roman; }
    else if (p.container === 'FLAC') sub = t('s_fmt_lossless');
    else if (p.container === 'OGG') sub = p.codec || '';
    else if (p.container === 'M4A') sub = p.brand || '';
    tiles.push(stat(t('s_format'), res.container === 'UNKNOWN' ? '?' : res.container, sub));
    // Bitrate
    sub = '';
    if (m.bitrateKbps != null) {
      sub = p.container === 'MP3' && p.mpeg ? t(p.mpeg.mode === 'VBR' ? 's_vbr' : 's_cbr') : m.bitrateKind === 'pcm' ? t('s_pcm') : t('s_avg');
    }
    tiles.push(stat(t('s_bitrate'), m.bitrateKbps != null ? Math.round(m.bitrateKbps) + ' kbps' : '—', sub));
    // Sample rate
    tiles.push(stat(t('s_rate'), m.sampleRate ? fmtKhz(m.sampleRate) : '—', m.sampleRate ? m.sampleRate.toLocaleString('en-US') + ' Hz' : ''));
    // Bit depth or channels
    var mode = p.container === 'MP3' && p.mpeg ? p.mpeg.channelMode : null;
    if (m.bitDepth) tiles.push(stat(t('s_depth'), t('s_bit', { n: m.bitDepth }), chShort(m.channels, mode)));
    else tiles.push(stat(t('s_channels'), chShort(m.channels, mode), p.container === 'MP3' ? t('s_fmt_lossy') : ''));
    // Duration
    tiles.push(stat(t('s_dur'), fmtClock(m.duration), m.duration != null ? m.duration.toFixed(2) + ' s' + (m.durationEstimated ? ' · ' + t('s_est') : '') : ''));
    // Peak / RMS / cutoff (need decoding)
    var clipped = d && d.clipCount;
    var warn = d && (clipped || (isFinite(d.peakDb) && d.peakDb >= -0.1));
    tiles.push(stat(t('s_peak'), d ? dbVal(d.peakDb) : '—', d ? (clipped ? t('s_clip', { n: d.clipCount.toLocaleString('en-US') }) : t('s_noclip')) : '', warn ? 'is-warn' : ''));
    tiles.push(stat(t('s_rms'), d ? dbVal(d.rmsDb) : '—', ''));
    var co = d && d.cutoff, cv = '—', cs = t('s_cut_sub');
    if (co && co.hz) cv = '~' + (co.hz / 1000).toFixed(1) + ' kHz';
    else if (d && !isNaReason(co)) cv = t('s_none');
    tiles.push(stat(t('s_cut'), cv, cs, co && co.hz ? 'is-hl' : ''));
    return tiles;
  }

  var TAGLBL = { TIT2: 't_title', TPE1: 't_artist', TALB: 't_album', TDRC: 't_year', TYER: 't_year', TDAT: 't_year', TCON: 't_genre', TRCK: 't_track', COMM: 't_comment', TSSE: 't_enc', TPE2: 't_albumArtist' };

  function chartWidth(host, pad, cols) {
    var avail = Math.max(260, (host.clientWidth || 640) - pad);
    return window.innerWidth > 760 && cols > 1 ? Math.floor((avail - 12) / cols) : Math.floor(avail);
  }
  function drawTimeAxis(g, w, h, dur, fraction) {
    g.font = '11px sans-serif'; g.fillStyle = COL.text;
    g.fillText('0:00', 4, h - 5);
    var s = fmtClock(dur); g.textAlign = 'right'; g.fillText(s, Math.max(40, w * (fraction || 1) - 4), h - 5); g.textAlign = 'left';
  }

  function renderCard(res, list, onChange) {
    var card = el('article', { class: 'at-card' });
    var url = null;
    var badge = el('span', { class: 'at-badge', text: res.container === 'UNKNOWN' ? '?' : res.container });
    var head = el('div', { class: 'at-card-head' },
      el('div', { class: 'at-card-title' }, badge, el('h3', { text: res.name, title: res.name }), el('span', { class: 'tk-muted', text: fmtBytesShort(res.size) })));
    var actions = el('div', { class: 'at-actions' });
    var copyBtn = el('button', { type: 'button', class: 'tk-btn tk-btn-sm tk-btn-ghost', text: t('copy') });
    copyBtn.addEventListener('click', function () {
      var txt = reportText(res);
      var done = function () { copyBtn.textContent = t('copied'); setTimeout(function () { copyBtn.textContent = t('copy'); }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt); done(); });
      else { fallbackCopy(txt); done(); }
    });
    var jsonBtn = el('button', { type: 'button', class: 'tk-btn tk-btn-sm tk-btn-ghost', text: t('json'), onclick: function () {
      var blob = new Blob([exportJson(res)], { type: 'application/json' });
      var u = URL.createObjectURL(blob);
      var a = el('a', { href: u, download: res.name.replace(/\.[^.]+$/, '') + '-analysis.json' });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
    } });
    var rmBtn = el('button', { type: 'button', class: 'tk-btn tk-btn-sm tk-btn-ghost at-x', text: '×', title: t('remove'), 'aria-label': t('s_remove_aria') + ': ' + res.name, onclick: function () {
      if (url) URL.revokeObjectURL(url); card.remove(); if (onChange) onChange();
    } });
    actions.appendChild(copyBtn); actions.appendChild(jsonBtn); actions.appendChild(rmBtn);
    head.appendChild(actions);
    card.appendChild(head);

    var sections = buildSections(res);

    // notices
    if (res.parseError || res.container === 'UNKNOWN') card.appendChild(el('div', { class: 'tk-note is-error', text: res.parseError ? t('v_parse_fail', { e: res.parseError }) : t('v_unknown_container') }));
    if (res.decodeSkipped) card.appendChild(el('div', { class: 'tk-note is-warn', text: t('v_dec_skip_large') }));
    else if (res.decodeError) card.appendChild(el('div', { class: 'tk-note is-warn', text: t('v_dec_fail', { e: res.decodeError }) }));

    card.appendChild(el('div', { class: 'tk-stats at-stats' }, summaryTiles(res)));

    if (res.decode) {
      var d = res.decode, W = chartWidth(list, 42, 2), H = window.innerWidth > 760 ? 220 : 160, charts = el('div', { class: 'at-charts' });
      var wfc = setupCanvas(W, H);
      drawWaveform(wfc.g, W, H, d.waveform, COL.a, 1);
      drawTimeAxis(wfc.g, W, H, d.duration, 1);
      wfc.c.setAttribute('role', 'img'); wfc.c.setAttribute('aria-label', t('sec_waveform'));
      charts.appendChild(el('figure', { class: 'at-fig' }, el('figcaption', { text: t('sec_waveform') }), wfc.c));
      if (d.spectrum) {
        var fmax = d.sampleRate / 2, sc = setupCanvas(W, H);
        drawSpectrumGrid(sc.g, W, H, fmax);
        drawSpectrumLine(sc.g, W, H, d.spectrum, fmax, COL.a, d.cutoff && d.cutoff.hz);
        sc.c.setAttribute('role', 'img'); sc.c.setAttribute('aria-label', t('sec_spectrum'));
        charts.appendChild(el('figure', { class: 'at-fig' }, el('figcaption', { text: t('sec_spectrum') }), sc.c));
      }
      card.appendChild(charts);
    }

    // tags (visible, compact) + cover
    var tagSec = null;
    sections.forEach(function (s) { if (s.id === 'tags') tagSec = s; });
    var pic = res.parsed && res.parsed.id3v2 && res.parsed.id3v2.picture;
    var hasCover = pic && /^image\//.test(pic.mime);
    if (tagSec || hasCover) {
      var box = el('div', { class: 'at-tags' });
      if (hasCover) {
        url = URL.createObjectURL(new Blob([pic.bytes], { type: pic.mime }));
        box.appendChild(el('img', { class: 'at-cover', src: url, alt: t('l_cover'), width: '72', height: '72', title: t('l_cover') + ': ' + pic.mime }));
      }
      if (tagSec) {
        var dl = el('dl', { class: 'at-tagdl' }), shown = 0;
        tagSec.rows.forEach(function (r) {
          if (shown >= 6 || !r[1] || r[1] === t('na')) return;
          shown++;
          dl.appendChild(el('div', null, el('dt', { text: TAGLBL[r[0]] ? t(TAGLBL[r[0]]) : String(r[0]) }), el('dd', { text: String(r[1]), title: String(r[1]) })));
        });
        box.appendChild(el('div', { class: 'at-tagwrap' }, el('div', { class: 'tk-stat-label', text: t('sec_tags') }), dl,
          tagSec.rows.length > shown ? el('div', { class: 'tk-muted', text: '+' + (tagSec.rows.length - shown) + ' · ' + t('s_more') }) : null));
      }
      card.appendChild(box);
    }

    // full technical table
    var det = el('details', { class: 'tk-acc at-details' }, el('summary', { text: t('sec_details') }));
    var inner = el('div');
    sections.forEach(function (s) {
      var tb = el('tbody');
      s.rows.forEach(function (r) { tb.appendChild(el('tr', null, el('th', { scope: 'row', text: String(r[0]) }), el('td', { text: String(r[1]) }))); });
      inner.appendChild(el('h4', { class: 'at-h4', text: s.title }));
      inner.appendChild(el('div', { class: 'tk-scroll' }, el('table', { class: 'tk-table at-kv' }, tb)));
    });
    if (res.decode && res.decode.spectrum) inner.appendChild(el('p', { class: 'tk-muted', text: t('n_spec', { w: res.decode.spectrum.windows, n: res.decode.spectrum.fftSize }) }));
    det.appendChild(inner);
    card.appendChild(det);

    list.appendChild(card);
    return card;
  }

  function fallbackCopy(text) {
    var ta = el('textarea', { style: 'position:fixed;opacity:0' });
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
  }

  function errorCard(file, e, list) {
    list.appendChild(el('article', { class: 'at-card' }, el('h3', { text: file.name }), el('div', { class: 'tk-note is-error', text: t('v_parse_fail', { e: e && e.message ? e.message : String(e) }) })));
  }

  // ---- Analyzer page ----
  function initAnalyzer(host) {
    var list = el('div', { class: 'at-results' });
    var queue = Promise.resolve();
    var drop = makeDropzone({ multiple: true, title: t('drop_title'), hint: t('drop_hint'), btn: t('btn_choose'), onFiles: addFiles });
    var ghostTiles = STAT_KEYS.map(function (k) { return stat(t(k), '—', ''); });
    var ghost = el('div', { class: 'at-ghost', 'aria-hidden': 'true' },
      el('div', { class: 'tk-stats is-ghost at-stats' }, ghostTiles),
      el('div', { class: 'at-charts' },
        el('div', { class: 'at-ghostchart' }, el('span', { text: t('sec_waveform') })),
        el('div', { class: 'at-ghostchart' }, el('span', { text: t('sec_spectrum') }))));
    function sync() {
      var has = list.children.length > 0;
      drop.classList.toggle('is-compact', has);
      ghost.hidden = has;
    }
    function addFiles(files) {
      files.forEach(function (file) {
        var ph = el('div', { class: 'at-card at-busy' }, el('span', { class: 'at-spin' }), el('span', { text: file.name + ' — ' + t('analyzing') }));
        list.insertBefore(ph, list.firstChild);
        sync();
        queue = queue.then(function () {
          return analyzeFile(file).then(function (res) {
            var card = renderCard(res, list, sync);
            list.replaceChild(card, ph);
            sendEvent('tool_analyze', { format: res.container || 'UNKNOWN' });
          }, function (e) { ph.remove(); errorCard(file, e, list); sync(); });
        });
      });
    }
    host.appendChild(drop);
    host.appendChild(ghost);
    host.appendChild(list);
  }

  // ---- Compare page ----
  function initCompare(host) {
    var slots = { a: null, b: null };
    var out = el('div', { class: 'at-compare-out' });
    var grid = el('div', { class: 'at-slots' });
    var zones = {};

    ['a', 'b'].forEach(function (k) {
      var zone = makeDropzone({ multiple: false, letter: k.toUpperCase(), title: t('drop_one', { x: k.toUpperCase() }), hint: t('drop_hint'), btn: t('btn_choose_one'), replaceLabel: t('btn_replace'), onFiles: function (files) { load(k, files[0]); } });
      zones[k] = zone;
      grid.appendChild(zone);
    });
    host.appendChild(grid);
    host.appendChild(out);

    function load(k, file) {
      zones[k].setFile(file.name, t('analyzing'), true);
      slots[k] = null; render();
      analyzeFile(file).then(function (res) {
        slots[k] = res;
        zones[k].setFile(file.name, (res.container === 'UNKNOWN' ? '?' : res.container) + ' · ' + fmtBytesShort(file.size), false);
        if (slots.a && slots.b) sendEvent('tool_compare');
        render();
      }, function (e) { zones[k].setFile(file.name, e && e.message ? e.message : 'error', false); });
    }

    function bitrateText(m) {
      if (m.bitrateKbps == null) return t('na');
      var v = m.bitrateKbps.toFixed(0);
      return t(m.bitrateKind === 'pcm' ? 'c_bitrate_pcm' : m.bitrateKind === 'average' ? 'c_bitrate_avg' : 'c_bitrate_nom', { v: v });
    }
    function cutText(m) { return m.cutoffHz ? '~' + (m.cutoffHz / 1000).toFixed(1) + ' kHz' : (m.peakDb == null ? t('na') : (m.cutoffReason === 'none' ? t('c_nocut') : t('na'))); }
    function sgn(v, d) { return (v >= 0 ? '+' : '') + v.toFixed(d); }
    function durText(M) { return M.duration == null ? t('na') : M.duration.toFixed(3) + ' s' + (M.durationEstimated ? ' [' + t('estimated') + ']' : ''); }
    function okDb(v) { return v != null && isFinite(v); }

    var LABELS = ['c_size', 'c_container', 'c_bitrate', 'c_rate', 'c_bits', 'c_channels', 'c_dur', 'c_peak', 'c_rms', 'c_cut'];

    function ghostTable() {
      var tb = el('tbody');
      LABELS.forEach(function (k) { tb.appendChild(el('tr', null, el('th', { scope: 'row', text: t(k) }), el('td', { text: '—' }), el('td', { text: '—' }), el('td', { text: '' }))); });
      return el('div', { class: 'tk-scroll is-ghost' }, el('table', { class: 'tk-table at-cmp' },
        el('thead', null, el('tr', null, el('th', { text: t('c_th_metric') }), el('th', null, el('span', { class: 'at-chip at-chip-a', text: 'A' })), el('th', null, el('span', { class: 'at-chip at-chip-b', text: 'B' })), el('th', { text: t('c_th_diff') }))), tb));
    }

    function colHead(letter, res) {
      return el('th', { class: 'at-colhead' }, el('span', { class: 'at-chip at-chip-' + letter.toLowerCase(), text: letter }), el('span', { class: 'at-colname', text: res.name, title: res.name }));
    }

    function render() {
      out.textContent = '';
      if (!slots.a || !slots.b) {
        out.appendChild(el('div', { class: 'tk-note at-need', text: t('c_need_two') }));
        out.appendChild(el('div', { class: 'at-ghost', 'aria-hidden': 'true' }, ghostTable()));
        return;
      }
      var A = getMetrics(slots.a), B = getMetrics(slots.b);
      var rows = [];  // [label, a, b, diffText]
      function xr(a, b) { return a > 0 && b > 0 ? t('c_x_larger', { x: a >= b ? 'A' : 'B', r: (Math.max(a, b) / Math.min(a, b)).toFixed(a === b ? 0 : 2) }) : ''; }
      rows.push([t('c_size'), fmtBytesShort(A.size), fmtBytesShort(B.size), xr(A.size, B.size)]);
      rows.push([t('c_container'), A.container, B.container, A.container === B.container ? '' : '≠']);
      rows.push([t('c_bitrate'), bitrateText(A), bitrateText(B), xr(A.bitrateKbps, B.bitrateKbps)]);
      rows.push([t('c_rate'), fmtHz(A.sampleRate), fmtHz(B.sampleRate), A.sampleRate && B.sampleRate && A.sampleRate !== B.sampleRate ? (B.sampleRate - A.sampleRate).toLocaleString('en-US') + ' Hz' : '']);
      rows.push([t('c_bits'), A.bitDepth ? A.bitDepth + ' bit' : (A.lossy ? t('c_nodepth') : t('na')), B.bitDepth ? B.bitDepth + ' bit' : (B.lossy ? t('c_nodepth') : t('na')), A.bitDepth && B.bitDepth && A.bitDepth !== B.bitDepth ? (B.bitDepth - A.bitDepth) + ' bit' : '']);
      rows.push([t('c_channels'), chText(A.channels), chText(B.channels), '']);
      rows.push([t('c_dur'), durText(A), durText(B), A.duration != null && B.duration != null && Math.abs(B.duration - A.duration) >= 0.0005 ? t('c_diff_s', { v: sgn(B.duration - A.duration, 3) }) : '']);
      rows.push([t('c_peak'), fmtDb(A.peakDb), fmtDb(B.peakDb), okDb(A.peakDb) && okDb(B.peakDb) ? t('c_diff_db', { v: sgn(B.peakDb - A.peakDb, 2) }) : '']);
      rows.push([t('c_rms'), fmtDb(A.rmsDb), fmtDb(B.rmsDb), okDb(A.rmsDb) && okDb(B.rmsDb) ? t('c_diff_db', { v: sgn(B.rmsDb - A.rmsDb, 2) }) : '']);
      rows.push([t('c_cut'), cutText(A), cutText(B), A.cutoffHz && B.cutoffHz ? t('c_diff_hz', { v: sgn((B.cutoffHz - A.cutoffHz) / 1000, 2) }) : '']);

      var tb = el('tbody');
      rows.forEach(function (r) {
        var differs = r[1] !== r[2];
        var dtxt = differs ? (r[3] || '≠') : '=';
        tb.appendChild(el('tr', { class: differs ? 'is-diff' : 'is-same' }, el('th', { scope: 'row', text: r[0] }), el('td', { text: r[1] }), el('td', { text: r[2] }),
          el('td', null, el('span', { class: differs ? 'at-delta' : 'at-eq', text: dtxt }))));
      });
      var table = el('table', { class: 'tk-table at-cmp' }, el('thead', null, el('tr', null, el('th', { text: t('c_th_metric') }), colHead('A', slots.a), colHead('B', slots.b), el('th', { text: t('c_th_diff') }))), tb);

      var box = el('aside', { class: 'at-differs' }, el('h3', { text: t('c_interp') }));
      var ul = el('ul');
      interpret(A, B, slots.a, slots.b).forEach(function (s) { ul.appendChild(el('li', { text: s })); });
      box.appendChild(ul);
      box.appendChild(el('p', { class: 'tk-muted', text: t('c_disclaimer') }));
      out.appendChild(el('div', { class: 'at-top' }, el('div', { class: 'tk-scroll at-tablewrap' }, table), box));

      var da = slots.a.decode, db = slots.b.decode;
      if (da && db) {
        var maxDur = Math.max(da.duration, db.duration) || 1, charts = el('div', { class: 'at-charts at-charts-cmp' });
        var W = chartWidth(out, 0, 2), WH = 118, SH = 2 * (WH + 28) + 8;
        if (da.spectrum && db.spectrum) {
          var fmax = Math.max(da.sampleRate, db.sampleRate) / 2, sc = setupCanvas(W, SH);
          drawSpectrumGrid(sc.g, W, SH, fmax);
          drawSpectrumLine(sc.g, W, SH, da.spectrum, fmax, COL.a, da.cutoff && da.cutoff.hz);
          drawSpectrumLine(sc.g, W, SH, db.spectrum, fmax, COL.b, db.cutoff && db.cutoff.hz);
          sc.c.setAttribute('role', 'img'); sc.c.setAttribute('aria-label', t('c_spectra'));
          charts.appendChild(el('figure', { class: 'at-fig' }, el('figcaption', null, t('c_spectra'),
            el('span', { class: 'at-key' }, el('i', { class: 'at-dot-a' }), 'A', el('i', { class: 'at-dot-b' }), 'B')), sc.c));
        }
        var wfs = el('figure', { class: 'at-fig' }, el('figcaption', { text: t('c_waveforms') }));
        [[da, COL.a, 'A'], [db, COL.b, 'B']].forEach(function (x) {
          var c = setupCanvas(W, WH + 28);
          drawWaveform(c.g, W, WH + 28, x[0].waveform, x[1], x[0].duration / maxDur);
          drawTimeAxis(c.g, W, WH + 28, x[0].duration, x[0].duration / maxDur);
          c.g.fillStyle = x[1]; c.g.font = '700 12px sans-serif'; c.g.fillText(x[2], W - 14, 16);
          c.c.setAttribute('role', 'img'); c.c.setAttribute('aria-label', t('c_waveforms') + ' ' + x[2]);
          wfs.appendChild(c.c);
        });
        charts.appendChild(wfs);
        out.appendChild(charts);
      }
    }
    render();
  }

  function interpret(A, B, ra, rb) {
    var out = [], big, small;
    if (A.size > 0 && B.size > 0) {
      var r = Math.max(A.size, B.size) / Math.min(A.size, B.size);
      if (r >= 1.1) {
        var bigIsB = B.size > A.size, MB = bigIsB ? B : A, MS = bigIsB ? A : B;
        big = bigIsB ? 'B' : 'A'; small = bigIsB ? 'A' : 'B';
        out.push(t('i_size_big', { big: big, small: small, r: r >= 10 ? r.toFixed(0) : r.toFixed(1) }) + (MB.pcm && MS.lossy ? t('i_size_pcm', { big: big, small: small }) : t('i_size_other')));
      } else out.push(t('i_size_same'));
    }
    if (A.duration != null && B.duration != null) {
      var dd = Math.abs(A.duration - B.duration);
      out.push(dd <= 0.1 ? t('i_dur_same') : t('i_dur_diff', { v: dd.toFixed(2) }));
    }
    if (A.sampleRate && B.sampleRate) {
      out.push(A.sampleRate === B.sampleRate ? t('i_rate_same', { v: A.sampleRate }) : t('i_rate_diff', { a: A.sampleRate, b: B.sampleRate }));
    }
    if ((A.pcm && B.lossy) || (B.pcm && A.lossy)) out.push(t('i_depth'));
    if (A.cutoffHz && B.cutoffHz) {
      if (Math.abs(A.cutoffHz - B.cutoffHz) <= 1000) out.push(t('i_cut_both', { a: (A.cutoffHz / 1000).toFixed(1), b: (B.cutoffHz / 1000).toFixed(1) }));
    } else if (A.cutoffHz || B.cutoffHz) {
      var X = A.cutoffHz ? 'A' : 'B', Y = A.cutoffHz ? 'B' : 'A', hz = A.cutoffHz || B.cutoffHz;
      var other = A.cutoffHz ? B : A;
      if (other.peakDb != null) out.push(t('i_cut_one', { x: X, y: Y, k: (hz / 1000).toFixed(1) }));
    } else if (A.peakDb != null && B.peakDb != null) out.push(t('i_cut_none'));
    if (A.rmsDb != null && B.rmsDb != null && isFinite(A.rmsDb) && isFinite(B.rmsDb)) {
      var rd = Math.abs(A.rmsDb - B.rmsDb);
      out.push(rd < 0.5 ? t('i_rms_same', { v: '0.5' }) : t('i_rms_diff', { v: rd.toFixed(1) }));
    }
    if (A.clipCount) out.push(t('i_clip', { x: 'A', n: A.clipCount.toLocaleString('en-US') }));
    if (B.clipCount) out.push(t('i_clip', { x: 'B', n: B.clipCount.toLocaleString('en-US') }));
    if (A.peakDb == null) out.push(t('i_fail', { x: 'A' }));
    if (B.peakDb == null) out.push(t('i_fail', { x: 'B' }));
    return out;
  }

  function init() {
    var l = (document.documentElement.lang || 'en').slice(0, 2);
    lang = S[l] ? l : 'en';
    var host = document.getElementById('at-app');
    if (!host) return;
    var mode = host.getAttribute('data-mode');
    if (mode === 'compare') initCompare(host); else initAnalyzer(host);
  }

  api.strings = S;
  api.interpret = interpret;
  api.setLang = function (l) { lang = S[l] ? l : 'en'; };
  api.buildSections = buildSections;
  api.reportText = reportText;

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') {
    root.AudioTools = api;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
