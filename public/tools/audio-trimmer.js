/*
 * SunoDown Audio Trimmer — code for /tools/audio-trimmer (en, /ko/, /ja/).
 * Everything runs in the browser; audio files are never uploaded.
 *
 * Layout:
 *   1. Pure helpers (sniffing, time format, silence search, fades, WAV/MP3 encoding; exported for tests)
 *   2. UI strings (dictionary keyed by <html lang>)
 *   3. DOM UI (only runs when `document` exists)
 *
 * MP3 export lazy-loads /tools/vendor/lame.min.js (lamejs 1.2.1, LGPL-3.0) on first use.
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Pure helpers
  // ---------------------------------------------------------------------------

  var MAX_FILE_BYTES = 250 * 1024 * 1024;
  var MAX_FADE_SEC = 10;
  var SILENCE_DB = -50;
  var SILENCE_PAD_SEC = 0.03;
  var MP3_RATES = { 32000: true, 44100: true, 48000: true };
  var MP3_FALLBACK_RATE = 44100;
  var DEFAULT_DECODE_RATE = 44100;
  var LAME_SRC = '/tools/vendor/lame.min.js';

  function ascii(b, off, len) {
    var s = '';
    for (var i = off; i < off + len && i < b.length; i++) s += String.fromCharCode(b[i]);
    return s;
  }
  function u16be(b, o) { return (b[o] << 8) | b[o + 1]; }
  function u32le(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function syncsafe(b, o) {
    return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
  }
  function indexOfAscii(b, str, from) {
    var c0 = str.charCodeAt(0), n = str.length;
    outer: for (var i = from || 0; i <= b.length - n; i++) {
      if (b[i] !== c0) continue;
      for (var j = 1; j < n; j++) if (b[i + j] !== str.charCodeAt(j)) continue outer;
      return i;
    }
    return -1;
  }

  // Container and native sample rate from the file bytes. decodeAudioData resamples to the
  // context rate, so knowing the file's own rate lets us decode (and export) without resampling.
  function sniff(b) {
    var r = { container: 'UNKNOWN', rate: null };
    if (!b || b.length < 12) return r;
    var id = ascii(b, 0, 4), o, k;
    if ((id === 'RIFF' || id === 'RF64') && ascii(b, 8, 4) === 'WAVE') {
      r.container = 'WAV';
      o = 12;
      while (o + 8 <= b.length) {
        var cid = ascii(b, o, 4), sz = u32le(b, o + 4);
        if (cid === 'fmt ') { if (o + 16 <= b.length) r.rate = u32le(b, o + 12); break; }
        if (cid === 'data') break;
        o += 8 + sz + (sz & 1);
      }
      return r;
    }
    if (id === 'fLaC') {
      r.container = 'FLAC';
      if (b.length >= 21) r.rate = (b[18] << 12) | (b[19] << 4) | (b[20] >> 4);
      return r;
    }
    if (id === 'OggS') {
      r.container = 'OGG';
      var p = 27 + b[26];
      if (p + 16 <= b.length) {
        if (b[p] === 1 && ascii(b, p + 1, 6) === 'vorbis') r.rate = u32le(b, p + 12);
        else if (ascii(b, p, 8) === 'OpusHead') r.rate = 48000; // Opus always decodes at 48 kHz
      }
      return r;
    }
    if (ascii(b, 4, 4) === 'ftyp') {
      r.container = 'M4A';
      // AudioSampleEntry 'mp4a': 16.16 sample rate sits 28 bytes after the type code.
      // HE-AAC stores the core rate there (half the output rate), so only trust full-band rates.
      k = indexOfAscii(b, 'mp4a', 8);
      if (k >= 4 && k + 30 <= b.length) { var sr = u16be(b, k + 28); if (sr >= 32000 && sr <= 96000) r.rate = sr; }
      return r;
    }
    o = 0;
    if (ascii(b, 0, 3) === 'ID3' && b.length >= 10) { r.container = 'MP3'; o = 10 + syncsafe(b, 6) + ((b[5] & 0x10) ? 10 : 0); }
    var lim = Math.min(b.length - 3, o + 65536);
    for (k = o; k < lim; k++) {
      if (b[k] !== 0xFF || (b[k + 1] & 0xE0) !== 0xE0) continue;
      var ver = (b[k + 1] >> 3) & 3, layer = (b[k + 1] >> 1) & 3, bri = b[k + 2] >> 4, sri = (b[k + 2] >> 2) & 3;
      if (ver === 1 || layer === 0 || bri === 0 || bri === 15 || sri === 3) continue;
      r.container = 'MP3';
      r.rate = [44100, 48000, 32000][sri] / (ver === 3 ? 1 : ver === 2 ? 2 : 4);
      return r;
    }
    return r;
  }

  // 83.4567 -> "1:23.457"; 3725 -> "1:02:05.000"
  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var ms = Math.round(sec * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60,
      s = Math.floor(ms / 1000) % 60, f = ms % 1000;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s + '.' + ('00' + f).slice(-3);
  }

  // Accepts "1:23.456", "83.5", "1:23", "0:01:23.4" (comma decimals too). Returns seconds or NaN.
  function parseTime(str) {
    var s = String(str == null ? '' : str).trim().replace(',', '.');
    if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d*)?$/.test(s)) return NaN;
    var parts = s.split(':'), total = 0;
    for (var i = 0; i < parts.length; i++) {
      var v = parseFloat(parts[i]);
      if (i > 0 && v >= 60) return NaN;
      total = total * 60 + v;
    }
    return total;
  }

  // First/last sample above the threshold in any channel, padded. null when everything is quieter.
  function findSilence(chans, thresholdDb, padSamples) {
    var th = Math.pow(10, thresholdDb / 20), len = chans[0].length, nch = chans.length, first = -1, last = -1, i, c;
    for (i = 0; i < len && first < 0; i++) for (c = 0; c < nch; c++) if (Math.abs(chans[c][i]) >= th) { first = i; break; }
    if (first < 0) return null;
    for (i = len - 1; i >= first && last < 0; i--) for (c = 0; c < nch; c++) if (Math.abs(chans[c][i]) >= th) { last = i; break; }
    return { start: Math.max(0, first - padSamples), end: Math.min(len, last + 1 + padSamples) };
  }

  // Fade shape for x in 0..1 (0 = silent edge). "smooth" stays quiet longer at the silent end,
  // which most ears hear as a more even fade than a straight line.
  function curveVal(x, curve) {
    x = x < 0 ? 0 : x > 1 ? 1 : x;
    return curve === 'linear' ? x : x * x;
  }

  // Fade lengths in samples, each limited to half the selection so they never overlap.
  function clampFades(selLen, fadeInSamples, fadeOutSamples) {
    var half = Math.floor(selLen / 2);
    return { fi: Math.max(0, Math.min(fadeInSamples, half)), fo: Math.max(0, Math.min(fadeOutSamples, half)) };
  }

  // Copies [start, end) of every channel with fades applied.
  function renderSelection(chans, start, end, fi, fo, curve) {
    var len = end - start, out = [], i;
    for (var c = 0; c < chans.length; c++) {
      var a = chans[c].slice(start, end);
      for (i = 0; i < fi && i < len; i++) a[i] *= curveVal(i / fi, curve);
      for (i = 0; i < fo && i < len; i++) a[len - 1 - i] *= curveVal(i / fo, curve);
      out.push(a);
    }
    return out;
  }

  // Min/max peak pairs, one per column, across all channels.
  function computePeaks(chans, columns) {
    var len = chans[0].length, out = new Float32Array(columns * 2), spp = len / columns;
    for (var x = 0; x < columns; x++) {
      var a = Math.floor(x * spp), b = Math.min(len, Math.max(a + 1, Math.floor((x + 1) * spp))), mn = 1, mx = -1;
      for (var c = 0; c < chans.length; c++) {
        var d = chans[c];
        for (var i = a; i < b; i++) { var v = d[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      }
      if (mn > mx) mn = mx = 0;
      out[2 * x] = mn; out[2 * x + 1] = mx;
    }
    return out;
  }

  function now() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }
  function abortError() { var e = new Error('cancelled'); e.name = 'AbortError'; return e; }
  function toI16(x) { return x <= -1 ? -32767 : x >= 1 ? 32767 : Math.round(x * 32767); }

  // Runs step(deadline) repeatedly, yielding to the event loop between slices so the page stays
  // responsive. step returns progress 0..1; 1 means finished.
  function runChunked(step, onProgress, isCancelled) {
    return new Promise(function (resolve, reject) {
      function tick() {
        if (isCancelled && isCancelled()) { reject(abortError()); return; }
        var p;
        try { p = step(now() + 30); } catch (e) { reject(e); return; }
        if (onProgress) onProgress(Math.min(1, p));
        if (p >= 1) resolve(); else setTimeout(tick, 0);
      }
      tick();
    });
  }

  // 16-bit PCM WAV, same rate and channel count as the input.
  function encodeWav(chans, rate, onProgress, isCancelled) {
    var nch = chans.length, len = chans[0].length, dataBytes = len * nch * 2;
    var buf = new ArrayBuffer(44 + dataBytes), v = new DataView(buf), pos = 0, off = 44;
    function str(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + dataBytes, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nch, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * nch * 2, true); v.setUint16(32, nch * 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, dataBytes, true);
    return runChunked(function (deadline) {
      while (pos < len && now() < deadline) {
        var stop = Math.min(len, pos + 16384);
        for (var i = pos; i < stop; i++) for (var c = 0; c < nch; c++) { v.setInt16(off, toI16(chans[c][i]), true); off += 2; }
        pos = stop;
      }
      return len ? pos / len : 1;
    }, onProgress, isCancelled).then(function () { return new Uint8Array(buf); });
  }

  // MP3 via lamejs. Uses the first two channels; rate must be 32000, 44100 or 48000.
  // Resolves to an array of Uint8Array parts (ready for new Blob(parts)).
  function encodeMp3(lame, chans, rate, kbps, onProgress, isCancelled) {
    var nch = Math.min(2, chans.length), len = chans[0].length, BLOCK = 1152 * 16, pos = 0, parts = [];
    var enc = new lame.Mp3Encoder(nch, rate, kbps), L = chans[0], R = nch === 2 ? chans[1] : null;
    var l16 = new Int16Array(BLOCK), r16 = R ? new Int16Array(BLOCK) : null;
    function push(m) { if (m && m.length) parts.push(new Uint8Array(m.buffer, m.byteOffset, m.length)); }
    return runChunked(function (deadline) {
      while (pos < len && now() < deadline) {
        var n = Math.min(BLOCK, len - pos), i;
        for (i = 0; i < n; i++) { l16[i] = toI16(L[pos + i]); if (R) r16[i] = toI16(R[pos + i]); }
        push(R ? enc.encodeBuffer(l16.subarray(0, n), r16.subarray(0, n)) : enc.encodeBuffer(l16.subarray(0, n)));
        pos += n;
      }
      if (pos >= len) { push(enc.flush()); return 1; }
      return pos / len;
    }, onProgress, isCancelled).then(function () { return parts; });
  }

  function offlineCtor() { return root.OfflineAudioContext || root.webkitOfflineAudioContext; }

  // Sample-rate conversion through the browser's own resampler.
  function resample(chans, fromRate, toRate) {
    var OAC = offlineCtor(), len = chans[0].length, nch = chans.length;
    var ctx = new OAC(nch, Math.max(1, Math.round(len * toRate / fromRate)), toRate);
    var b = ctx.createBuffer(nch, len, fromRate);
    for (var c = 0; c < nch; c++) b.getChannelData(c).set(chans[c]);
    var src = ctx.createBufferSource();
    src.buffer = b; src.connect(ctx.destination); src.start(0);
    return ctx.startRendering().then(function (out) {
      var res = [];
      for (var c2 = 0; c2 < nch; c2++) res.push(out.getChannelData(c2));
      return res;
    });
  }

  function decodeWith(ctx, data) {
    return new Promise(function (resolve, reject) {
      var p = ctx.decodeAudioData(data, resolve, function (e) { reject(e || new Error('decode')); });
      if (p && typeof p.then === 'function') p.then(resolve, function (e) { reject(e || new Error('decode')); });
    });
  }

  // Decodes at the file's own sample rate when it can be read from the header, else at 44.1 kHz.
  function decodeAudio(ab) {
    var info = sniff(new Uint8Array(ab)), OAC = offlineCtor(), AC = root.AudioContext || root.webkitAudioContext;
    var rate = info.rate && info.rate >= 8000 && info.rate <= 192000 ? info.rate : DEFAULT_DECODE_RATE;
    function fallback() {
      if (OAC) return decodeWith(new OAC(1, 1, DEFAULT_DECODE_RATE), ab);
      var ctx = new AC();
      return decodeWith(ctx, ab).then(function (b) { if (ctx.close) ctx.close(); return b; });
    }
    var first;
    if (OAC) {
      try { first = decodeWith(new OAC(1, 1, rate), rate === DEFAULT_DECODE_RATE ? ab : ab.slice(0)); } catch (e) { first = null; }
    }
    var p = first ? (rate === DEFAULT_DECODE_RATE ? first : first.catch(fallback)) : fallback();
    return p.then(function (buffer) { return { buffer: buffer, container: info.container, fileRate: info.rate }; });
  }

  var lamePromise = null;
  function loadLame() {
    if (root.lamejs && root.lamejs.Mp3Encoder) return Promise.resolve(root.lamejs);
    if (lamePromise) return lamePromise;
    lamePromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = LAME_SRC; s.async = true;
      s.onload = function () { if (root.lamejs && root.lamejs.Mp3Encoder) resolve(root.lamejs); else reject(new Error('lamejs missing')); };
      s.onerror = function () { reject(new Error('lamejs failed to load')); };
      document.head.appendChild(s);
    });
    lamePromise.catch(function () { lamePromise = null; });
    return lamePromise;
  }

  var api = {
    sniff: sniff, fmtTime: fmtTime, parseTime: parseTime, findSilence: findSilence, curveVal: curveVal,
    clampFades: clampFades, renderSelection: renderSelection, computePeaks: computePeaks,
    encodeWav: encodeWav, encodeMp3: encodeMp3, resample: resample, decodeAudio: decodeAudio, loadLame: loadLame
  };

  // ---------------------------------------------------------------------------
  // 2. UI strings
  // ---------------------------------------------------------------------------

  var S = {
    en: {
      drop_title: 'Drop an audio file here',
      drop_hint: 'MP3, WAV, M4A, OGG or FLAC, if your browser can decode it. Nothing is uploaded.',
      drop_btn: 'Choose file',
      drop_again: 'Open another file',
      decoding: 'Decoding {name}…',
      err_decode: 'This file could not be decoded. Your browser may not support the format, or the file may be damaged. MP3 and WAV work in every browser.',
      err_file: '{name}: {msg}',
      err_large: 'This file is over 250 MB. Files that large are not opened, to keep your browser from running out of memory.',
      err_noaudio: 'This browser does not support the Web Audio API, so the trimmer cannot run here.',
      err_short: 'This file is too short to trim.',
      err_time: 'Enter a time such as 1:23.456 or 83.5.',
      err_play: 'Playback could not start: {e}',
      silent: 'Nothing louder than −50 dBFS was found, so the selection was not changed.',
      silence_done: 'Selection set to {start} – {end}.',
      v_mono: 'Mono', v_stereo: 'Stereo', v_chn: '{n} channels',
      h_start: 'Selection start', h_end: 'Selection end',
      play: 'Play selection', pause: 'Pause', loop: 'Loop', pos: 'Position',
      trim_silence: 'Trim silence', select_all: 'Select all',
      sel_h: 'Selection', lbl_start: 'Start', lbl_end: 'End', lbl_len: 'Length',
      fade_h: 'Fades', fade_in: 'Fade in', fade_out: 'Fade out', curve: 'Curve', curve_smooth: 'Smooth', curve_linear: 'Linear',
      sec: '{n} s',
      fade_clamped: 'Fades are limited to half the selection.',
      exp_h: 'Export', fmt: 'Format', fmt_wav: 'WAV (16-bit)', fmt_mp3: 'MP3', kbps: 'Bitrate',
      note_mp3: 'MP3 export re-encodes the audio. MP3 is lossy, so a little quality is lost each time, even at 320 kbps.',
      note_wav_mp3: 'Your file is an MP3. Saving it as WAV won’t restore quality lost in the MP3; the file just gets bigger.',
      note_tags: 'Tags and cover art are not copied to the new file. ',
      tag_link: 'Add them back with the Tag Editor', tag_href: '/tools/metadata-editor',
      export_btn: 'Export {fmt}', cancel: 'Cancel', progress: 'Export progress',
      enc_load: 'Loading the MP3 encoder…',
      enc_resample: 'Converting the sample rate to 44.1 kHz for MP3…',
      enc_progress: 'Encoding {fmt}… {pc}%',
      done: 'Saved {name} ({size}).',
      cancelled: 'Export cancelled.',
      err_lame: 'The MP3 encoder could not be loaded. Check your connection and try again.',
      err_export: 'Export failed: {e}',
      keys: 'Space plays or pauses. With a handle focused, the arrow keys move it by 0.1 s (Shift: 1 s).'
    },
    ko: {
      drop_title: '오디오 파일을 여기에 끌어다 놓으세요',
      drop_hint: 'MP3, WAV, M4A, OGG, FLAC (브라우저가 디코딩할 수 있는 형식). 업로드하지 않습니다.',
      drop_btn: '파일 선택',
      drop_again: '다른 파일 열기',
      decoding: '{name} 디코딩 중…',
      err_decode: '이 파일을 디코딩할 수 없습니다. 브라우저가 이 형식을 지원하지 않거나 파일이 손상되었을 수 있습니다. MP3와 WAV는 모든 브라우저에서 열립니다.',
      err_large: '250 MB를 넘는 파일입니다. 브라우저 메모리가 부족해지지 않도록 이렇게 큰 파일은 열지 않습니다.',
      err_noaudio: '이 브라우저는 Web Audio API를 지원하지 않아 오디오 자르기를 사용할 수 없습니다.',
      err_short: '파일이 너무 짧아 자를 수 없습니다.',
      err_time: '1:23.456 또는 83.5처럼 시간을 입력하세요.',
      err_play: '재생을 시작할 수 없습니다: {e}',
      silent: '-50 dBFS보다 큰 소리를 찾지 못해 선택 구간을 바꾸지 않았습니다.',
      silence_done: '선택 구간을 {start} – {end}로 설정했습니다.',
      v_mono: '모노', v_stereo: '스테레오', v_chn: '{n}채널',
      h_start: '선택 시작', h_end: '선택 끝',
      play: '선택 구간 재생', pause: '일시정지', loop: '반복', pos: '재생 위치',
      trim_silence: '무음 자르기', select_all: '전체 선택',
      sel_h: '선택 구간', lbl_start: '시작', lbl_end: '끝', lbl_len: '길이',
      fade_h: '페이드', fade_in: '페이드 인', fade_out: '페이드 아웃', curve: '곡선', curve_smooth: '부드럽게', curve_linear: '직선',
      sec: '{n}초',
      fade_clamped: '페이드는 선택 구간의 절반까지만 적용됩니다.',
      exp_h: '내보내기', fmt: '형식', fmt_wav: 'WAV (16비트)', fmt_mp3: 'MP3', kbps: '비트레이트',
      note_mp3: 'MP3로 내보내면 오디오를 다시 인코딩합니다. MP3는 손실 압축이라 320 kbps여도 인코딩할 때마다 음질이 조금씩 떨어집니다.',
      note_wav_mp3: '원본이 MP3입니다. WAV로 저장해도 MP3에서 잃은 음질은 돌아오지 않고 용량만 커집니다.',
      note_tags: '태그와 커버 이미지는 새 파일에 복사되지 않습니다. ',
      tag_link: '태그 편집기로 다시 넣기', tag_href: '/ko/tools/metadata-editor',
      export_btn: '{fmt}로 내보내기', cancel: '취소', progress: '내보내기 진행률',
      enc_load: 'MP3 인코더를 불러오는 중…',
      enc_resample: 'MP3용으로 샘플레이트를 44.1 kHz로 변환하는 중…',
      enc_progress: '{fmt} 인코딩 중… {pc}%',
      done: '{name} 저장 완료 ({size})',
      cancelled: '내보내기를 취소했습니다.',
      err_lame: 'MP3 인코더를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.',
      err_export: '내보내기 실패: {e}',
      keys: '스페이스 키로 재생/일시정지합니다. 핸들에 포커스가 있으면 화살표 키로 0.1초씩 움직입니다(Shift: 1초).'
    },
    ja: {
      drop_title: '音声ファイルをここにドロップ',
      drop_hint: 'MP3、WAV、M4A、OGG、FLAC（ブラウザがデコードできる形式）。アップロードはされません。',
      drop_btn: 'ファイルを選択',
      drop_again: '別のファイルを開く',
      decoding: '{name} をデコード中…',
      err_decode: 'このファイルはデコードできませんでした。ブラウザがこの形式に対応していないか、ファイルが破損している可能性があります。MP3とWAVはどのブラウザでも開けます。',
      err_large: '250 MBを超えるファイルです。ブラウザのメモリ不足を防ぐため、この大きさのファイルは開きません。',
      err_noaudio: 'このブラウザはWeb Audio APIに対応していないため、オーディオカットを使えません。',
      err_short: 'ファイルが短すぎてカットできません。',
      err_time: '1:23.456 や 83.5 のように時間を入力してください。',
      err_play: '再生を開始できませんでした: {e}',
      silent: '-50 dBFSを超える音が見つからなかったため、選択範囲は変更していません。',
      silence_done: '選択範囲を {start} – {end} に設定しました。',
      v_mono: 'モノラル', v_stereo: 'ステレオ', v_chn: '{n}チャンネル',
      h_start: '選択開始', h_end: '選択終了',
      play: '選択範囲を再生', pause: '一時停止', loop: 'ループ', pos: '再生位置',
      trim_silence: '無音をカット', select_all: 'すべて選択',
      sel_h: '選択範囲', lbl_start: '開始', lbl_end: '終了', lbl_len: '長さ',
      fade_h: 'フェード', fade_in: 'フェードイン', fade_out: 'フェードアウト', curve: 'カーブ', curve_smooth: 'なめらか', curve_linear: '直線',
      sec: '{n}秒',
      fade_clamped: 'フェードは選択範囲の半分までに制限されます。',
      exp_h: '書き出し', fmt: '形式', fmt_wav: 'WAV（16ビット）', fmt_mp3: 'MP3', kbps: 'ビットレート',
      note_mp3: 'MP3で書き出すと音声を再エンコードします。MP3は非可逆なので、320 kbpsでもエンコードのたびに音質が少し落ちます。',
      note_wav_mp3: '元のファイルはMP3です。WAVで保存してもMP3で失われた音質は戻らず、容量が増えるだけです。',
      note_tags: 'タグとカバー画像は新しいファイルにコピーされません。',
      tag_link: 'タグエディターで追加し直す', tag_href: '/ja/tools/metadata-editor',
      export_btn: '{fmt}で書き出す', cancel: 'キャンセル', progress: '書き出しの進行状況',
      enc_load: 'MP3エンコーダーを読み込み中…',
      enc_resample: 'MP3用にサンプルレートを44.1 kHzに変換中…',
      enc_progress: '{fmt}をエンコード中… {pc}%',
      done: '{name} を保存しました（{size}）',
      cancelled: '書き出しをキャンセルしました。',
      err_lame: 'MP3エンコーダーを読み込めませんでした。接続を確認してもう一度お試しください。',
      err_export: '書き出しに失敗しました: {e}',
      keys: 'スペースキーで再生/一時停止。ハンドルにフォーカスがあるとき、矢印キーで0.1秒ずつ動かせます（Shift: 1秒）。'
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

  function el(tag, attrs) {
    var e = document.createElement(tag), i;
    if (attrs) for (var k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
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

  function sendEvent(name, params) {
    try { if (typeof root.gtag === 'function') root.gtag('event', name, params || {}); } catch (e) { /* analytics must never break the tool */ }
  }

  function fmtSize(n) {
    var u = ['B', 'KB', 'MB', 'GB'], i = 0, v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return (i === 0 ? v : v.toFixed(v >= 100 ? 0 : 1)) + ' ' + u[i];
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  var FILE_ACCEPT = 'audio/*,.wav,.wave,.mp3,.flac,.ogg,.oga,.opus,.m4a,.mp4,.aac';
  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var ICON_UPLOAD = SVG + '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/></svg>';
  var ICON_PLAY = SVG + '<path d="M7 4v16l13-8z" fill="currentColor"/></svg>';
  var ICON_PAUSE = SVG + '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/></svg>';
  var ICON_LOOP = SVG + '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>';
  var ICON_SAVE = SVG + '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>';

  var COL = { wave1: '#c084fc', wave2: '#22d3ee', axis: '#26263a', tick: '#6b6b80', dim: 'rgba(8,8,15,0.72)', sel: 'rgba(139,92,246,0.10)', fadeShade: 'rgba(8,8,15,0.62)', env: '#fbbf24', head: '#ffffff' };

  function initTrimmer(host) {
    var AC = root.AudioContext || root.webkitAudioContext;
    var st = {
      buf: null, chans: null, rate: 0, len: 0, name: '', container: '',
      s: 0, e: 0, pos: 0, fadeIn: 0, fadeOut: 0, curve: 'smooth',
      fmt: 'wav', kbps: 192, loop: false, playing: false, busy: false, cancel: false
    };
    var loadToken = 0;

    // ---- DOM ----
    var status = el('div', { class: 'trm-status', role: 'status', 'aria-live': 'polite' });

    var fileInput = el('input', { type: 'file', accept: FILE_ACCEPT, tabindex: '-1', 'aria-label': t('drop_title') });
    var dropTitle = el('p', { class: 'tk-drop-title', text: t('drop_title') });
    var dropIcon = el('span', { class: 'tk-drop-icon', html: ICON_UPLOAD });
    var drop = el('label', { class: 'tk-drop', tabindex: '0' }, dropIcon, dropTitle,
      el('p', { class: 'tk-drop-sub', text: t('drop_hint') }), el('span', { class: 'tk-btn', text: t('drop_btn') }), fileInput);

    var fileName = el('p', { class: 'trm-name' });
    var fileMeta = el('p', { class: 'trm-meta' });

    var canvas = el('canvas', { class: 'trm-canvas', 'aria-hidden': 'true' });
    var hStart = el('div', { class: 'trm-handle is-start', role: 'slider', tabindex: '0', 'aria-label': t('h_start'), 'aria-orientation': 'horizontal' });
    var hEnd = el('div', { class: 'trm-handle is-end', role: 'slider', tabindex: '0', 'aria-label': t('h_end'), 'aria-orientation': 'horizontal' });
    var wave = el('div', { class: 'trm-wave' }, canvas, hStart, hEnd);

    var playBtn = el('button', { type: 'button', class: 'tk-btn trm-play' });
    var loopBtn = el('button', { type: 'button', class: 'tk-btn tk-btn-ghost trm-loop', 'aria-pressed': 'false', html: ICON_LOOP }, t('loop'));
    var posOut = el('span', { class: 'trm-pos', title: t('pos') });
    var silenceBtn = el('button', { type: 'button', class: 'tk-btn tk-btn-ghost tk-btn-sm', text: t('trim_silence') });
    var allBtn = el('button', { type: 'button', class: 'tk-btn tk-btn-ghost tk-btn-sm', text: t('select_all') });

    var inStart = el('input', { type: 'text', id: 'trm-start', autocomplete: 'off', spellcheck: 'false' });
    var inEnd = el('input', { type: 'text', id: 'trm-end', autocomplete: 'off', spellcheck: 'false' });
    var lenOut = el('output', { class: 'trm-len', id: 'trm-len' });
    var selBox = el('fieldset', { class: 'trm-box' }, el('legend', { class: 'trm-legend', text: t('sel_h') }),
      el('div', { class: 'trm-times' },
        el('div', { class: 'trm-field' }, el('label', { for: 'trm-start', text: t('lbl_start') }), inStart),
        el('div', { class: 'trm-field' }, el('label', { for: 'trm-end', text: t('lbl_end') }), inEnd),
        el('div', { class: 'trm-field trm-len-field' }, el('span', { class: 'trm-lbl', text: t('lbl_len') }), lenOut)));

    var fiRange = el('input', { type: 'range', id: 'trm-fi', min: '0', max: String(MAX_FADE_SEC), step: '0.1', value: '0' });
    var foRange = el('input', { type: 'range', id: 'trm-fo', min: '0', max: String(MAX_FADE_SEC), step: '0.1', value: '0' });
    var fiOut = el('output', { for: 'trm-fi' });
    var foOut = el('output', { for: 'trm-fo' });
    var curveSel = el('select', { id: 'trm-curve' },
      el('option', { value: 'smooth', text: t('curve_smooth') }), el('option', { value: 'linear', text: t('curve_linear') }));
    var fadeNote = el('p', { class: 'trm-hint', text: t('fade_clamped'), hidden: '' });
    var fadeBox = el('fieldset', { class: 'trm-box' }, el('legend', { class: 'trm-legend', text: t('fade_h') }),
      el('div', { class: 'trm-fade' }, el('label', { for: 'trm-fi', text: t('fade_in') }), fiRange, fiOut),
      el('div', { class: 'trm-fade' }, el('label', { for: 'trm-fo', text: t('fade_out') }), foRange, foOut),
      el('div', { class: 'trm-fade' }, el('label', { for: 'trm-curve', text: t('curve') }), curveSel),
      fadeNote);

    function radio(value, label, checked) {
      var inp = el('input', { type: 'radio', name: 'trm-fmt', value: value });
      if (checked) inp.checked = true;
      return el('label', null, inp, el('span', { text: label }));
    }
    var fmtWavLbl = radio('wav', t('fmt_wav'), true), fmtMp3Lbl = radio('mp3', t('fmt_mp3'), false);
    var kbpsSel = el('select', { id: 'trm-kbps' },
      el('option', { value: '128', text: '128 kbps' }), el('option', { value: '192', text: '192 kbps' }), el('option', { value: '320', text: '320 kbps' }));
    kbpsSel.value = '192';
    var kbpsWrap = el('div', { class: 'trm-kbps', hidden: '' }, el('label', { for: 'trm-kbps', text: t('kbps') }), kbpsSel);
    var noteMp3 = el('p', { class: 'trm-hint', text: t('note_mp3'), hidden: '' });
    var noteWavMp3 = el('p', { class: 'trm-hint is-warn', text: t('note_wav_mp3'), hidden: '' });
    var noteTags = el('p', { class: 'trm-hint' }, t('note_tags'), el('a', { href: t('tag_href'), text: t('tag_link') }));
    var exportBtn = el('button', { type: 'button', class: 'tk-btn trm-export-btn' });
    var cancelBtn = el('button', { type: 'button', class: 'tk-btn tk-btn-ghost', text: t('cancel'), hidden: '' });
    var prog = el('progress', { class: 'trm-progress', max: '100', value: '0', 'aria-label': t('progress'), hidden: '' });
    var exportBox = el('div', { class: 'trm-box trm-export' }, el('p', { class: 'trm-legend', text: t('exp_h') }),
      el('div', { class: 'trm-row' },
        el('div', { class: 'trm-seg', role: 'radiogroup', 'aria-label': t('fmt') }, fmtWavLbl, fmtMp3Lbl), kbpsWrap),
      noteMp3, noteWavMp3, noteTags,
      el('div', { class: 'trm-row' }, exportBtn, cancelBtn), prog);

    var editor = el('div', { class: 'trm-editor', hidden: '' },
      el('div', { class: 'trm-file' }, fileName, fileMeta),
      wave,
      el('div', { class: 'trm-transport' }, playBtn, loopBtn, posOut, el('span', { class: 'trm-spacer' }), silenceBtn, allBtn),
      el('div', { class: 'trm-grid' }, selBox, fadeBox),
      exportBox,
      el('p', { class: 'trm-keys', text: t('keys') }));

    host.appendChild(el('div', { class: 'trm' }, drop, status, editor));

    function say(msg, kind) {
      status.textContent = '';
      if (msg) status.appendChild(el('div', { class: 'tk-note' + (kind ? ' is-' + kind : '') }, msg));
    }

    // ---- file loading ----
    function readFile(file) {
      if (file.arrayBuffer) return file.arrayBuffer();
      return new Promise(function (resolve, reject) {
        var fr = new FileReader();
        fr.onload = function () { resolve(fr.result); };
        fr.onerror = function () { reject(fr.error); };
        fr.readAsArrayBuffer(file);
      });
    }

    // Closes the current file before another one is read, so a file that fails to open
    // never leaves the previous one on screen next to its error message.
    function unloadFile() {
      pause();
      st.buf = null; st.chans = null; st.len = 0; st.name = ''; st.container = '';
      peaks = null; cache = null;
      editor.hidden = true;
      drop.classList.remove('is-compact');
      dropTitle.textContent = t('drop_title');
    }

    function loadFile(file) {
      if (!file || st.busy) return;
      if (!AC && !offlineCtor()) { say(t('err_noaudio'), 'error'); return; }
      unloadFile();
      var token = ++loadToken;
      function fail(key) { say(t('err_file', { name: file.name, msg: t(key) }), 'error'); }
      if (file.size > MAX_FILE_BYTES) { fail('err_large'); return; }
      say(t('decoding', { name: file.name }));
      readFile(file).then(decodeAudio).then(function (res) {
        if (token !== loadToken) return;
        var b = res.buffer;
        if (!b || b.length < 2) { fail('err_short'); return; }
        st.buf = b; st.rate = b.sampleRate; st.len = b.length; st.chans = [];
        for (var c = 0; c < b.numberOfChannels; c++) st.chans.push(b.getChannelData(c));
        st.name = file.name; st.container = res.container;
        st.s = 0; st.e = st.len; st.pos = 0;
        peaks = null; cache = null;
        var nch = b.numberOfChannels;
        fileName.textContent = file.name;
        fileName.title = file.name;
        fileMeta.textContent = [fmtTime(st.len / st.rate), st.rate.toLocaleString('en-US') + ' Hz',
          nch === 1 ? t('v_mono') : nch === 2 ? t('v_stereo') : t('v_chn', { n: nch }),
          res.container === 'UNKNOWN' ? '' : res.container].filter(Boolean).join(' · ');
        editor.hidden = false;
        drop.classList.add('is-compact');
        dropTitle.textContent = t('drop_again');
        say('');
        refreshExportUI();
        refreshPlayUI();
        resize();
        update(false);
      }).catch(function () {
        if (token !== loadToken) return;
        unloadFile();
        fail('err_decode');
      });
    }

    fileInput.addEventListener('change', function () { if (fileInput.files && fileInput.files[0]) loadFile(fileInput.files[0]); fileInput.value = ''; });
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-drag'); }); });
    drop.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files; if (f && f[0]) loadFile(f[0]); });
    drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });

    // ---- selection model ----
    function minLen() { return Math.max(1, Math.min(Math.round(st.rate * 0.01), Math.floor(st.len / 2))); }
    function setStart(smp) { st.s = Math.round(clamp(smp, 0, st.e - minLen())); }
    function setEnd(smp) { st.e = Math.round(clamp(smp, st.s + minLen(), st.len)); }
    function fades() { return clampFades(st.e - st.s, Math.round(st.fadeIn * st.rate), Math.round(st.fadeOut * st.rate)); }

    function update(commit) {
      if (!st.buf) return;
      var r = st.rate, f = fades();
      inStart.value = fmtTime(st.s / r);
      inEnd.value = fmtTime(st.e / r);
      lenOut.textContent = fmtTime((st.e - st.s) / r);
      fiOut.textContent = t('sec', { n: (f.fi / r).toFixed(1) });
      foOut.textContent = t('sec', { n: (f.fo / r).toFixed(1) });
      fadeNote.hidden = !(Math.round(st.fadeIn * r) > f.fi + 1 || Math.round(st.fadeOut * r) > f.fo + 1);
      var ps = st.s / st.len * 100, pe = st.e / st.len * 100;
      hStart.style.left = ps + '%';
      hEnd.style.left = pe + '%';
      setAria(hStart, 0, (st.e - minLen()) / r, st.s / r);
      setAria(hEnd, (st.s + minLen()) / r, st.len / r, st.e / r);
      if (!st.playing && (st.pos < st.s || st.pos >= st.e)) st.pos = st.s;
      posOut.textContent = fmtTime(st.pos / r);
      draw();
      if (commit && st.playing) startPlay(st.pos >= st.s && st.pos < st.e ? st.pos : st.s);
    }
    function setAria(h, min, max, val) {
      h.setAttribute('aria-valuemin', min.toFixed(3));
      h.setAttribute('aria-valuemax', max.toFixed(3));
      h.setAttribute('aria-valuenow', val.toFixed(3));
      h.setAttribute('aria-valuetext', fmtTime(val));
    }

    function commitInput(which) {
      if (!st.buf) return;
      var inp = which === 's' ? inStart : inEnd, v = parseTime(inp.value);
      if (!isFinite(v)) { inp.setAttribute('aria-invalid', 'true'); say(t('err_time'), 'error'); return; }
      inp.removeAttribute('aria-invalid');
      if (status.textContent === t('err_time')) say('');
      if (which === 's') setStart(v * st.rate); else setEnd(v * st.rate);
      update(true);
    }
    [[inStart, 's'], [inEnd, 'e']].forEach(function (p) {
      p[0].addEventListener('change', function () { commitInput(p[1]); });
      p[0].addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); commitInput(p[1]); } });
    });

    // ---- waveform drawing ----
    var dpr = 1, peaks = null, cache = null, rafResize = 0;
    function resize() {
      if (!st.buf) return;
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      dpr = Math.min(3, root.devicePixelRatio || 1);
      var W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (canvas.width !== W || canvas.height !== H || !cache) {
        canvas.width = W; canvas.height = H;
        if (!peaks || peaks.length !== W * 2) peaks = computePeaks(st.chans, W);
        cache = null;
      }
      draw();
    }
    function geom() {
      var H = canvas.height, top = Math.round(16 * dpr);
      return { W: canvas.width, H: H, top: top, mid: (top + H) / 2, amp: (H - top) / 2 - 3 * dpr };
    }
    function tickStep(dur, W) {
      var steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600];
      var pxPerSec = W / dur;
      for (var i = 0; i < steps.length; i++) if (steps[i] * pxPerSec >= 72 * dpr) return steps[i];
      return steps[steps.length - 1];
    }
    function tickLabel(s, step) {
      var m = Math.floor(s / 60), r = s - m * 60;
      var sec = step < 1 ? r.toFixed(step === 0.25 ? 2 : 1) : String(Math.round(r));
      if (r < 10) sec = '0' + sec;
      return m + ':' + sec;
    }
    function buildCache() {
      var G = geom(), W = G.W, H = G.H;
      cache = document.createElement('canvas');
      cache.width = W; cache.height = H;
      var g = cache.getContext('2d');
      var dur = st.len / st.rate, step = tickStep(dur, W);
      g.fillStyle = COL.axis;
      g.fillRect(0, Math.round(G.mid), W, Math.max(1, Math.round(dpr)));
      g.font = Math.round(11 * dpr) + 'px "DM Mono", monospace';
      g.textBaseline = 'top';
      for (var k = 0; k * step <= dur + 1e-9; k++) {
        var s = k * step, x = Math.round(s / dur * W);
        g.fillStyle = COL.axis;
        g.fillRect(x, G.top - Math.round(4 * dpr), Math.max(1, Math.round(dpr)), Math.round(4 * dpr));
        g.fillStyle = COL.tick;
        if (x + 40 * dpr < W) g.fillText(tickLabel(s, step), x + 3 * dpr, 2 * dpr);
      }
      var grad = g.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, COL.wave1); grad.addColorStop(1, COL.wave2);
      g.fillStyle = grad;
      for (var px = 0; px < W; px++) {
        var mn = peaks[2 * px], mx = peaks[2 * px + 1];
        var y1 = G.mid - mx * G.amp, y2 = G.mid - mn * G.amp;
        g.fillRect(px, y1, 1, Math.max(1, y2 - y1));
      }
    }
    function fadePath(g, G, x0, wpx, isIn) {
      var n = Math.max(2, Math.ceil(wpx / dpr)), ptsTop = [], ptsBot = [];
      for (var k = 0; k <= n; k++) {
        var fr = k / n, x = isIn ? x0 + fr * wpx : x0 - wpx + fr * wpx;
        var gv = curveVal(isIn ? fr : 1 - fr, st.curve);
        ptsTop.push([x, G.mid - gv * G.amp]); ptsBot.push([x, G.mid + gv * G.amp]);
      }
      var xa = ptsTop[0][0], xb = ptsTop[n][0], i;
      g.fillStyle = COL.fadeShade;
      g.beginPath(); g.moveTo(xa, G.top);
      for (i = 0; i <= n; i++) g.lineTo(ptsTop[i][0], ptsTop[i][1]);
      g.lineTo(xb, G.top); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(xa, G.H);
      for (i = 0; i <= n; i++) g.lineTo(ptsBot[i][0], ptsBot[i][1]);
      g.lineTo(xb, G.H); g.closePath(); g.fill();
      g.strokeStyle = COL.env; g.lineWidth = 1.5 * dpr;
      [ptsTop, ptsBot].forEach(function (pts) {
        g.beginPath();
        for (var j = 0; j <= n; j++) { if (j) g.lineTo(pts[j][0], pts[j][1]); else g.moveTo(pts[j][0], pts[j][1]); }
        g.stroke();
      });
    }
    function draw() {
      if (!st.buf || !canvas.width || !peaks) return;
      if (!cache) buildCache();
      var g = canvas.getContext('2d'), G = geom(), W = G.W;
      g.clearRect(0, 0, W, G.H);
      g.drawImage(cache, 0, 0);
      var xs = st.s / st.len * W, xe = st.e / st.len * W, f = fades();
      g.fillStyle = COL.dim;
      g.fillRect(0, G.top, xs, G.H - G.top);
      g.fillRect(xe, G.top, W - xe, G.H - G.top);
      g.fillStyle = COL.sel;
      g.fillRect(xs, G.top, xe - xs, G.H - G.top);
      if (f.fi > 0) fadePath(g, G, xs, f.fi / st.len * W, true);
      if (f.fo > 0) fadePath(g, G, xe, f.fo / st.len * W, false);
      if (st.playing || st.pos > st.s) {
        var xp = st.pos / st.len * W;
        g.fillStyle = COL.head;
        g.fillRect(Math.round(xp), G.top, Math.max(1, Math.round(1.5 * dpr)), G.H - G.top);
      }
    }
    // Peaks are recomputed on width changes; debounce so dragging a window edge stays smooth.
    function queueResize() { clearTimeout(rafResize); rafResize = setTimeout(resize, 120); }
    if (root.ResizeObserver) new root.ResizeObserver(queueResize).observe(wave);
    else root.addEventListener('resize', queueResize);

    // ---- pointer + keyboard on the waveform ----
    var drag = null;
    function xToSample(clientX) {
      var r = canvas.getBoundingClientRect();
      return Math.round(clamp((clientX - r.left) / r.width, 0, 1) * st.len);
    }
    wave.addEventListener('pointerdown', function (e) {
      if (!st.buf || (e.pointerType === 'mouse' && e.button !== 0)) return;
      var handle = e.target.closest ? e.target.closest('.trm-handle') : null, mode;
      if (handle) mode = handle === hStart ? 's' : 'e';
      else {
        var r = canvas.getBoundingClientRect(), x = e.clientX - r.left;
        var ds = Math.abs(x - st.s / st.len * r.width), de = Math.abs(x - st.e / st.len * r.width), tol = e.pointerType === 'touch' ? 18 : 8;
        mode = Math.min(ds, de) <= tol ? (ds < de || (ds === de && x < st.s / st.len * r.width) ? 's' : 'e') : 'new';
      }
      drag = { mode: mode, id: e.pointerId, x0: e.clientX, anchor: xToSample(e.clientX), moved: false };
      try { wave.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      if (mode !== 'new') (mode === 's' ? hStart : hEnd).focus({ preventScroll: true });
      e.preventDefault();
    });
    wave.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.abs(e.clientX - drag.x0) < 4) return;
      drag.moved = true;
      var smp = xToSample(e.clientX);
      if (drag.mode === 's') setStart(smp);
      else if (drag.mode === 'e') setEnd(smp);
      else {
        var lo = Math.min(drag.anchor, smp), hi = Math.max(drag.anchor, smp);
        if (hi - lo >= minLen()) { st.s = lo; st.e = hi; }
      }
      update(false);
    });
    function endDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag;
      drag = null;
      try { wave.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      if (!d.moved) { if (d.mode === 'new' && e.type === 'pointerup') seek(d.anchor); return; }
      update(true);
    }
    wave.addEventListener('pointerup', endDrag);
    wave.addEventListener('pointercancel', endDrag);

    function onHandleKey(e) {
      if (!st.buf) return;
      var isS = e.currentTarget === hStart, cur = isS ? st.s : st.e, step = Math.round((e.shiftKey ? 1 : 0.1) * st.rate), nv = null;
      switch (e.key) {
        case 'ArrowLeft': case 'ArrowDown': nv = cur - step; break;
        case 'ArrowRight': case 'ArrowUp': nv = cur + step; break;
        case 'PageDown': nv = cur - 10 * st.rate; break;
        case 'PageUp': nv = cur + 10 * st.rate; break;
        case 'Home': nv = -Infinity; break;
        case 'End': nv = Infinity; break;
        default: return;
      }
      e.preventDefault();
      if (isS) setStart(nv); else setEnd(nv);
      update(true);
    }
    hStart.addEventListener('keydown', onHandleKey);
    hEnd.addEventListener('keydown', onHandleKey);

    // ---- playback ----
    var actx = null, src = null, gainNode = null, t0 = 0, playFrom = 0, raf = 0;
    function stopSource() {
      if (src) { src.onended = null; try { src.stop(); } catch (_) { /* already stopped */ } src.disconnect(); src = null; }
      if (gainNode) { gainNode.disconnect(); gainNode = null; }
    }
    function curveArray(fromFr, toFr, dur) {
      var n = Math.max(2, Math.min(4000, Math.ceil(dur * 200))), a = new Float32Array(n);
      for (var i = 0; i < n; i++) a[i] = curveVal(fromFr + (toFr - fromFr) * i / (n - 1), st.curve);
      return a;
    }
    // Same envelope as renderSelection, as AudioParam automation relative to the play start.
    function scheduleFades(param, when, rel, selDur, fi, fo) {
      var g0 = 1, fiEnd = when;
      if (fi > 0 && rel < fi) g0 = curveVal(rel / fi, st.curve);
      if (fo > 0 && rel > selDur - fo) g0 = Math.min(g0, curveVal((selDur - rel) / fo, st.curve));
      param.value = g0;
      try {
        if (fi > 0 && rel < fi) { param.setValueCurveAtTime(curveArray(rel / fi, 1, fi - rel), when, fi - rel); fiEnd = when + fi - rel; }
        if (fo > 0) {
          var at = Math.max(when + (selDur - fo - rel), fiEnd + 0.002), dur = when + (selDur - rel) - at;
          if (dur > 0.002) param.setValueCurveAtTime(curveArray((when + selDur - rel - at) / fo, 0, dur), at, dur);
        }
      } catch (e) { /* preview without fades rather than not at all */ }
    }
    function startPlay(fromSmp) {
      if (!st.buf || !AC) return;
      try {
        if (!actx) actx = new AC();
        if (actx.state === 'suspended' && actx.resume) actx.resume();
      } catch (e) { say(t('err_play', { e: e.message || e }), 'error'); return; }
      stopSource();
      var r = st.rate, from = (fromSmp >= st.s && fromSmp < st.e - 1) ? fromSmp : st.s;
      var selDur = (st.e - st.s) / r, rel = (from - st.s) / r, f = fades();
      src = actx.createBufferSource();
      src.buffer = st.buf;
      gainNode = actx.createGain();
      src.connect(gainNode); gainNode.connect(actx.destination);
      var when = actx.currentTime + 0.03;
      scheduleFades(gainNode.gain, when, rel, selDur, f.fi / r, f.fo / r);
      src.start(when, from / r, selDur - rel);
      t0 = when; playFrom = from; st.pos = from; st.playing = true;
      src.onended = function () {
        if (!st.playing) return;
        if (st.loop) { startPlay(st.s); return; }
        st.playing = false; st.pos = st.s;
        stopSource(); cancelAnimationFrame(raf); refreshPlayUI(); update(false);
      };
      refreshPlayUI();
      tick();
    }
    function tick() {
      cancelAnimationFrame(raf);
      if (!st.playing || !actx) return;
      var p = playFrom + Math.round((actx.currentTime - t0) * st.rate);
      st.pos = clamp(p, playFrom, st.e);
      posOut.textContent = fmtTime(st.pos / st.rate);
      draw();
      raf = requestAnimationFrame(tick);
    }
    function pause() {
      if (!st.playing) return;
      st.playing = false;
      stopSource();
      cancelAnimationFrame(raf);
      refreshPlayUI();
      update(false);
    }
    function togglePlay() { if (st.playing) pause(); else startPlay(st.pos); }
    function seek(smp) {
      st.pos = clamp(smp, st.s, st.e - 1);
      if (st.playing) startPlay(st.pos); else update(false);
    }
    function refreshPlayUI() {
      playBtn.innerHTML = (st.playing ? ICON_PAUSE : ICON_PLAY);
      playBtn.appendChild(document.createTextNode(st.playing ? t('pause') : t('play')));
      loopBtn.setAttribute('aria-pressed', st.loop ? 'true' : 'false');
    }
    playBtn.addEventListener('click', togglePlay);
    loopBtn.addEventListener('click', function () { st.loop = !st.loop; refreshPlayUI(); });
    document.addEventListener('keydown', function (e) {
      if ((e.key !== ' ' && e.code !== 'Space') || !st.buf || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      var tg = e.target;
      if (tg && tg.closest && tg.closest('input, select, textarea, button, a, summary, label, [contenteditable="true"]')) return;
      e.preventDefault();
      togglePlay();
    });

    // ---- edit buttons, fades ----
    silenceBtn.addEventListener('click', function () {
      if (!st.buf) return;
      var r = findSilence(st.chans, SILENCE_DB, Math.round(SILENCE_PAD_SEC * st.rate));
      if (!r || r.end - r.start < minLen()) { say(t('silent'), 'warn'); return; }
      st.s = r.start; st.e = r.end;
      update(true);
      say(t('silence_done', { start: fmtTime(st.s / st.rate), end: fmtTime(st.e / st.rate) }));
    });
    allBtn.addEventListener('click', function () { if (!st.buf) return; st.s = 0; st.e = st.len; update(true); });
    fiRange.addEventListener('input', function () { st.fadeIn = parseFloat(fiRange.value) || 0; update(false); });
    foRange.addEventListener('input', function () { st.fadeOut = parseFloat(foRange.value) || 0; update(false); });
    fiRange.addEventListener('change', function () { update(true); });
    foRange.addEventListener('change', function () { update(true); });
    curveSel.addEventListener('change', function () { st.curve = curveSel.value === 'linear' ? 'linear' : 'smooth'; update(true); });

    // ---- export ----
    function refreshExportUI() {
      var mp3 = st.fmt === 'mp3';
      kbpsWrap.hidden = !mp3;
      noteMp3.hidden = !mp3;
      noteWavMp3.hidden = mp3 || st.container !== 'MP3';
      exportBtn.innerHTML = ICON_SAVE;
      exportBtn.appendChild(document.createTextNode(t('export_btn', { fmt: mp3 ? 'MP3' : 'WAV' })));
      exportBtn.disabled = st.busy;
      cancelBtn.hidden = !st.busy;
      prog.hidden = !st.busy;
    }
    [fmtWavLbl, fmtMp3Lbl].forEach(function (lbl) {
      lbl.querySelector('input').addEventListener('change', function (e) { if (e.target.checked) { st.fmt = e.target.value; refreshExportUI(); } });
    });
    kbpsSel.addEventListener('change', function () { st.kbps = parseInt(kbpsSel.value, 10) || 192; });
    cancelBtn.addEventListener('click', function () { st.cancel = true; });

    function outName(ext) {
      var base = st.name.replace(/\.[^./\\]{1,8}$/, '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').trim() || 'audio';
      return base + '-trim.' + ext;
    }
    function download(blob, name) {
      var url = URL.createObjectURL(blob), a = el('a', { href: url, download: name });
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }

    exportBtn.addEventListener('click', function () {
      if (!st.buf || st.busy) return;
      var fmt = st.fmt, kbps = st.kbps, f = fades(), lastPc = -1;
      var chans = renderSelection(st.chans, st.s, st.e, f.fi, f.fo, st.curve), rate = st.rate;
      var label = fmt === 'mp3' ? 'MP3' : 'WAV';
      st.busy = true; st.cancel = false; prog.value = 0;
      refreshExportUI();
      function onProgress(p) {
        var pc = Math.floor(p * 100);
        prog.value = pc;
        if (Math.floor(pc / 10) !== Math.floor(lastPc / 10)) { lastPc = pc; say(t('enc_progress', { fmt: label, pc: pc })); }
      }
      function isCancelled() { return st.cancel; }
      var job;
      if (fmt === 'wav') {
        job = encodeWav(chans, rate, onProgress, isCancelled).then(function (bytes) { return [bytes]; });
      } else {
        say(t('enc_load'));
        job = loadLame().catch(function () { var e = new Error(t('err_lame')); e.lame = true; throw e; }).then(function (lame) {
          if (chans.length > 2) chans = chans.slice(0, 2);
          if (MP3_RATES[rate]) return [lame, chans, rate];
          say(t('enc_resample'));
          return resample(chans, rate, MP3_FALLBACK_RATE).then(function (rs) { return [lame, rs, MP3_FALLBACK_RATE]; });
        }).then(function (a) {
          if (st.cancel) throw abortError();
          return encodeMp3(a[0], a[1], a[2], kbps, onProgress, isCancelled);
        });
      }
      job.then(function (parts) {
        var name = outName(fmt), blob = new Blob(parts, { type: fmt === 'mp3' ? 'audio/mpeg' : 'audio/wav' });
        download(blob, name);
        sendEvent('tool_trim', { format: fmt });
        say(t('done', { name: name, size: fmtSize(blob.size) }));
      }).catch(function (e) {
        if (e && e.name === 'AbortError') say(t('cancelled'), 'warn');
        else if (e && e.lame) say(e.message, 'error');
        else say(t('err_export', { e: (e && e.message) || String(e) }), 'error');
      }).then(function () {
        st.busy = false; st.cancel = false;
        refreshExportUI();
      });
    });

    refreshExportUI();
    refreshPlayUI();
  }

  function init() {
    var l = (document.documentElement.lang || 'en').slice(0, 2);
    lang = S[l] ? l : 'en';
    var host = document.getElementById('trm-app');
    if (!host) return;
    initTrimmer(host);
  }

  api.strings = S;

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') {
    root.SunoTrimmer = api;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
