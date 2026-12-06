/*
 * SunoDown Metadata Editor — MP3 (ID3v2.3) and WAV (RIFF LIST/INFO) tag reader/writer.
 * Everything runs in the browser; audio files are never uploaded.
 *
 * Layout:
 *   1. Pure reader/writer functions on Uint8Array (exported with module.exports for node tests)
 *   2. UI strings (dictionary keyed by <html lang>)
 *   3. DOM UI (only runs when `document` exists)
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Pure helpers
  // ---------------------------------------------------------------------------

  var MAX_FILE_BYTES = 300 * 1024 * 1024;

  function fail(code, msg, args) {
    var e = new Error(msg || code);
    e.code = code;
    e.args = args || {};
    return e;
  }

  function ascii(b, off, len) {
    var s = '';
    for (var i = off; i < off + len && i < b.length; i++) s += String.fromCharCode(b[i]);
    return s;
  }
  function u32be(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }
  function u32le(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function u16le(b, o) { return b[o] | (b[o + 1] << 8); }
  function syncsafe(b, o) {
    return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
  }
  function put32be(v) { return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
  function put32le(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
  function putSyncsafe(v) { return [(v >>> 21) & 127, (v >>> 14) & 127, (v >>> 7) & 127, v & 127]; }
  function strBytes(s) {
    var a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255;
    return a;
  }
  function concat(parts) {
    var total = 0, i;
    var arrs = [];
    for (i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!(p instanceof Uint8Array)) p = Uint8Array.from(p);
      arrs.push(p);
      total += p.length;
    }
    var out = new Uint8Array(total);
    var o = 0;
    for (i = 0; i < arrs.length; i++) { out.set(arrs[i], o); o += arrs[i].length; }
    return out;
  }
  function isAscii(s) { return /^[\x00-\x7f]*$/.test(s); }
  function sig(b, o, s) { return ascii(b, o, s.length) === s; }

  function deunsync(b) {
    var out = new Uint8Array(b.length);
    var n = 0;
    for (var i = 0; i < b.length; i++) {
      out[n++] = b[i];
      if (b[i] === 0xff && i + 1 < b.length && b[i + 1] === 0) i++;
    }
    return out.subarray(0, n);
  }

  // --- text encodings used by ID3v2 -------------------------------------------

  function decodeText(e, b) {
    var s = '', i;
    if (e === 3) {
      s = new TextDecoder('utf-8').decode(b);
    } else if (e === 1 || e === 2) {
      var le = true, o = 0;
      if (e === 1) {
        if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) o = 2;
        else if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) { le = false; o = 2; }
      } else le = false;
      for (i = o; i + 1 < b.length; i += 2) {
        s += String.fromCharCode(le ? (b[i] | (b[i + 1] << 8)) : ((b[i] << 8) | b[i + 1]));
      }
    } else {
      for (i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    }
    return s.replace(/\u0000+$/, '');
  }

  // Split a byte run into strings at encoding-aware NUL terminators.
  function splitDecode(b, e) {
    var wide = e === 1 || e === 2;
    var step = wide ? 2 : 1;
    var out = [];
    var start = 0, i = 0;
    while (i + step <= b.length) {
      if (b[i] === 0 && (!wide || b[i + 1] === 0)) {
        out.push(decodeText(e, b.subarray(start, i)));
        start = i + step;
        i = start;
      } else i += step;
    }
    if (start < b.length) out.push(decodeText(e, b.subarray(start)));
    return out;
  }

  function findNul(b, from, e) {
    var wide = e === 1 || e === 2;
    for (var i = from; i + (wide ? 1 : 0) < b.length; i += wide ? 2 : 1) {
      if (b[i] === 0 && (!wide || b[i + 1] === 0)) return i;
    }
    return -1;
  }

  function pickEnc(strs) {
    for (var i = 0; i < strs.length; i++) if (!isAscii(strs[i])) return 1;
    return 0;
  }
  function encStr(s, e) {
    if (e === 0) return strBytes(s);
    var a = new Uint8Array(2 + s.length * 2);
    a[0] = 0xff; a[1] = 0xfe;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      a[2 + i * 2] = c & 255;
      a[3 + i * 2] = c >> 8;
    }
    return a;
  }
  function termFor(e) { return e === 1 ? [0, 0] : [0]; }

  function mkFrame(id, data, flags) {
    return concat([strBytes(id), put32be(data.length), flags || [0, 0], data]);
  }
  function textFrame(id, str) {
    var e = pickEnc([str]);
    return mkFrame(id, concat([[e], encStr(str, e)]));
  }
  function commFrame(lang, desc, text) {
    var e = pickEnc([desc, text]);
    return mkFrame('COMM', concat([[e], strBytes(lang), encStr(desc, e), termFor(e), encStr(text, e)]));
  }
  function apicFrame(mime, type, desc, img) {
    var e = pickEnc([desc]);
    return mkFrame('APIC', concat([[e], strBytes(mime), [0, type], encStr(desc, e), termFor(e), img]));
  }

  // --- image sniffing -----------------------------------------------------------

  function sniffImage(b) {
    if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b.length > 8 && b[0] === 0x89 && sig(b, 1, 'PNG') && b[4] === 0x0d && b[5] === 0x0a) return 'image/png';
    return null;
  }

  // --- ID3v1 genres -------------------------------------------------------------

  var V1_GENRES = ['Blues', 'Classic Rock', 'Country', 'Dance', 'Disco', 'Funk', 'Grunge', 'Hip-Hop', 'Jazz', 'Metal',
    'New Age', 'Oldies', 'Other', 'Pop', 'R&B', 'Rap', 'Reggae', 'Rock', 'Techno', 'Industrial', 'Alternative', 'Ska',
    'Death Metal', 'Pranks', 'Soundtrack', 'Euro-Techno', 'Ambient', 'Trip-Hop', 'Vocal', 'Jazz+Funk', 'Fusion', 'Trance',
    'Classical', 'Instrumental', 'Acid', 'House', 'Game', 'Sound Clip', 'Gospel', 'Noise', 'Alternative Rock', 'Bass',
    'Soul', 'Punk', 'Space', 'Meditative', 'Instrumental Pop', 'Instrumental Rock', 'Ethnic', 'Gothic', 'Darkwave',
    'Techno-Industrial', 'Electronic', 'Pop-Folk', 'Eurodance', 'Dream', 'Southern Rock', 'Comedy', 'Cult', 'Gangsta',
    'Top 40', 'Christian Rap', 'Pop/Funk', 'Jungle', 'Native American', 'Cabaret', 'New Wave', 'Psychedelic', 'Rave',
    'Showtunes', 'Trailer', 'Lo-Fi', 'Tribal', 'Acid Punk', 'Acid Jazz', 'Polka', 'Retro', 'Musical', 'Rock & Roll',
    'Hard Rock'];

  function resolveGenre(raw) {
    var s = (raw || '').trim();
    if (!s) return '';
    var m, out = [];
    while ((m = /^\((\d{1,3}|RX|CR)\)/.exec(s))) {
      if (m[1] === 'RX') out.push('Remix');
      else if (m[1] === 'CR') out.push('Cover');
      else out.push(V1_GENRES[+m[1]] || '');
      s = s.slice(m[0].length);
    }
    if (s) {
      if (/^\d{1,3}$/.test(s) && V1_GENRES[+s]) return V1_GENRES[+s];
      return s.replace(/^\(\(/, '(');
    }
    return out.filter(Boolean).join('/');
  }

  // --- MPEG audio frame check ------------------------------------------------------

  var BR_V1 = [
    null,
    [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
    [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
  ];
  var BR_V2 = [
    null,
    [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
    [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
  ];
  var SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

  function mpegHeader(b, i) {
    if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
    var ver = (b[i + 1] >> 3) & 3;      // 0=2.5 1=reserved 2=2 3=1
    var layerBits = (b[i + 1] >> 1) & 3; // 1=L3 2=L2 3=L1
    if (ver === 1 || layerBits === 0) return null;
    var layer = 4 - layerBits;
    var brIdx = (b[i + 2] >> 4) & 15;
    var srIdx = (b[i + 2] >> 2) & 3;
    if (brIdx === 15 || srIdx === 3) return null;
    var table = (ver === 3 ? BR_V1 : BR_V2)[layer];
    var br = table[brIdx];
    var sr = SR[ver][srIdx];
    var pad = (b[i + 2] >> 1) & 1;
    var len = 0;
    if (br) {
      if (layer === 1) len = (Math.floor(12 * br * 1000 / sr) + pad) * 4;
      else if (layer === 3 && ver !== 3) len = Math.floor(72 * br * 1000 / sr) + pad;
      else len = Math.floor(144 * br * 1000 / sr) + pad;
    }
    return { version: ver === 3 ? 1 : 2, layer: layer, bitrate: br, sampleRate: sr, channels: ((b[i + 3] >> 6) & 3) === 3 ? 1 : 2, length: len };
  }

  function findAudioFrame(b, start, end) {
    var lim = Math.min(end - 4, start + 65536);
    for (var i = start; i <= lim; i++) {
      if (b[i] !== 0xff) continue;
      var h = mpegHeader(b, i);
      if (!h) continue;
      if (!h.length) return { offset: i, header: h };
      var n = i + h.length;
      if (n + 4 > end) return { offset: i, header: h };
      if (mpegHeader(b, n)) return { offset: i, header: h };
    }
    return null;
  }

  // --- ID3v2 parsing ------------------------------------------------------------------

  var V22_MAP = {
    TT1: 'TIT1', TT2: 'TIT2', TT3: 'TIT3', TP1: 'TPE1', TP2: 'TPE2', TP3: 'TPE3', TP4: 'TPE4', TAL: 'TALB',
    TYE: 'TYER', TDA: 'TDAT', TIM: 'TIME', TRD: 'TRDA', TCO: 'TCON', TRK: 'TRCK', TPA: 'TPOS', TCM: 'TCOM',
    TCR: 'TCOP', TPB: 'TPUB', TBP: 'TBPM', TLA: 'TLAN', TLE: 'TLEN', TEN: 'TENC', TKE: 'TKEY', TXT: 'TEXT',
    TOT: 'TOAL', TOA: 'TOPE', TOF: 'TOFN', TOR: 'TORY', TRC: 'TSRC', TSS: 'TSSE', TSI: 'TSIZ', TXX: 'TXXX',
    ULT: 'USLT', WXX: 'WXXX', UFI: 'UFID', POP: 'POPM', CNT: 'PCNT', MCI: 'MCDI', COM: 'COMM', PIC: 'APIC',
    WAF: 'WOAF', WAR: 'WOAR', WAS: 'WOAS', WCM: 'WCOM', WCP: 'WCOP', WPB: 'WPUB'
  };
  // v2.4-only text frames; they have no v2.3 equivalent we can convert safely
  var V24_ONLY = { TDEN: 1, TDOR: 1, TDRL: 1, TDTG: 1, TIPL: 1, TMCL: 1, TMOO: 1, TPRO: 1, TSOA: 1, TSOP: 1, TSOT: 1, TSST: 1, TSOC: 1, TSO2: 1, TDRC: 1 };
  var VERBATIM_IDS = { UFID: 1, PRIV: 1, POPM: 1, PCNT: 1, MCDI: 1 };

  function parseId3v2(b, off) {
    if (off + 10 > b.length || !sig(b, off, 'ID3')) return null;
    var major = b[off + 3];
    if (b[off + 6] > 0x7f || b[off + 7] > 0x7f || b[off + 8] > 0x7f || b[off + 9] > 0x7f) return null;
    if (major === 0xff) return null;
    var flags = b[off + 5];
    var size = syncsafe(b, off + 6);
    var total = 10 + size + (major === 4 && (flags & 0x10) ? 10 : 0);
    if (off + 10 + size > b.length) throw fail('ID3_TRUNC', 'The ID3v2 tag size is larger than the file.');
    var t = { version: major, revision: b[off + 4], flags: flags, size: size, total: total, frames: [], dropped: [], warnings: [], unsupported: false };
    if (major < 2 || major > 4) { t.unsupported = true; return t; }
    if (major === 2 && (flags & 0x40)) throw fail('ID3_COMPRESSED', 'Compressed ID3v2.2 tags are not supported.');
    var body = b.subarray(off + 10, off + 10 + size);
    var tagUnsync = !!(flags & 0x80);
    if (tagUnsync && major !== 4) body = deunsync(body);
    var pos = 0;
    if (major >= 3 && (flags & 0x40) && body.length >= 4) {
      pos = major === 4 ? syncsafe(body, 0) : 4 + u32be(body, 0);
    }
    var hdr = major === 2 ? 6 : 10;
    while (pos + hdr <= body.length) {
      if (body[pos] === 0) break; // padding
      var id, fsize, fflags = [0, 0];
      if (major === 2) {
        id = ascii(body, pos, 3);
        fsize = (body[pos + 3] << 16) | (body[pos + 4] << 8) | body[pos + 5];
      } else {
        id = ascii(body, pos, 4);
        if (major === 4) {
          var ok = body[pos + 4] < 0x80 && body[pos + 5] < 0x80 && body[pos + 6] < 0x80 && body[pos + 7] < 0x80;
          fsize = ok ? syncsafe(body, pos + 4) : u32be(body, pos + 4);
        } else fsize = u32be(body, pos + 4);
        fflags = [body[pos + 8], body[pos + 9]];
      }
      if (!/^[A-Z0-9]{3,4}$/.test(id)) { t.warnings.push('FRAME_GARBAGE'); break; }
      if (pos + hdr + fsize > body.length) { t.warnings.push('FRAME_TRUNC'); break; }
      var nid = major === 2 ? (V22_MAP[id] || null) : id;
      t.frames.push({ rawId: id, id: nid, flags: fflags, data: body.subarray(pos + hdr, pos + hdr + fsize), tagUnsync: tagUnsync && major === 4 });
      pos += hdr + fsize;
    }
    return t;
  }

  // Usable payload of a frame for parsing (null when it cannot be read).
  function framePayload(f, version) {
    var d = f.data;
    if (version === 3) {
      if (f.flags[1] & 0xc0) return null; // compressed / encrypted
      if (f.flags[1] & 0x20 && d.length) d = d.subarray(1); // grouping id
      return d;
    }
    if (version === 4) {
      if (f.flags[1] & 0x0c) return null; // compression / encryption
      if (f.flags[1] & 0x40 && d.length) d = d.subarray(1);
      if (f.flags[1] & 0x01 && d.length >= 4) d = d.subarray(4);
      if (f.tagUnsync || (f.flags[1] & 0x02)) d = deunsync(d);
      return d;
    }
    return d;
  }

  function parseTextFrame(d) {
    if (!d || !d.length) return [];
    var list = splitDecode(d.subarray(1), d[0]);
    while (list.length > 1 && list[list.length - 1] === '') list.pop();
    return list;
  }

  function parseCommLike(d) { // COMM / USLT
    if (!d || d.length < 4) return null;
    var e = d[0];
    var rest = splitDecode(d.subarray(4), e);
    return { enc: e, lang: ascii(d, 1, 3), desc: rest[0] || '', text: rest.length > 1 ? rest.slice(1).join('\n') : '' };
  }

  function parseApic(d, isV22) {
    if (!d || d.length < 6) return null;
    var e = d[0], pos = 1, mime;
    if (isV22) {
      var fmt = ascii(d, 1, 3).toUpperCase();
      mime = fmt === 'PNG' ? 'image/png' : fmt === 'JPG' ? 'image/jpeg' : fmt;
      pos = 4;
    } else {
      var z = pos;
      while (z < d.length && d[z] !== 0) z++;
      mime = ascii(d, pos, z - pos);
      pos = z + 1;
    }
    if (pos >= d.length) return null;
    var type = d[pos++];
    var t = findNul(d, pos, e);
    if (t < 0) return null;
    var desc = decodeText(e, d.subarray(pos, t));
    var img = d.subarray(t + ((e === 1 || e === 2) ? 2 : 1));
    return { enc: e, mime: mime, type: type, desc: desc, img: img };
  }

  // Convert one non-v2.3 frame to a v2.3 payload; null when it cannot be converted safely.
  function convertToV23(f, version) {
    var id = f.id;
    if (!id) return { reason: 'unknown' };
    if (version === 4 && (f.flags[1] & 0x4c)) return { reason: 'flags' };
    var d = framePayload(f, version);
    if (!d) return { reason: 'flags' };
    var e, list, desc;
    if (VERBATIM_IDS[id]) return { id: id, data: d };
    if (id[0] === 'W' && id !== 'WXXX') return { id: id, data: d };
    if (id === 'WXXX') {
      if (!d.length) return { reason: 'empty' };
      e = d[0];
      var t = findNul(d, 1, e);
      if (t < 0) return { reason: 'malformed' };
      desc = decodeText(e, d.subarray(1, t));
      var url = d.subarray(t + ((e === 1 || e === 2) ? 2 : 1));
      var ne = pickEnc([desc]);
      return { id: id, data: concat([[ne], encStr(desc, ne), termFor(ne), url]) };
    }
    if (id[0] === 'T' && id !== 'TXXX') {
      if (V24_ONLY[id]) return { reason: 'v24only' };
      list = parseTextFrame(d);
      var joined = list.join('/');
      var te = pickEnc([joined]);
      return { id: id, data: concat([[te], encStr(joined, te)]) };
    }
    if (id === 'TXXX') {
      if (!d.length) return { reason: 'empty' };
      list = splitDecode(d.subarray(1), d[0]);
      var dsc = list[0] || '', val = list.slice(1).join('/');
      var xe = pickEnc([dsc, val]);
      return { id: id, data: concat([[xe], encStr(dsc, xe), termFor(xe), encStr(val, xe)]) };
    }
    if (id === 'COMM' || id === 'USLT') {
      var c = parseCommLike(d);
      if (!c) return { reason: 'malformed' };
      var ce = pickEnc([c.desc, c.text]);
      return { id: id, data: concat([[ce], strBytes(c.lang), encStr(c.desc, ce), termFor(ce), encStr(c.text, ce)]) };
    }
    if (id === 'APIC') {
      var a = parseApic(d, version === 2);
      if (!a) return { reason: 'malformed' };
      var ae = pickEnc([a.desc]);
      return { id: id, data: concat([[ae], strBytes(a.mime), [0, a.type], encStr(a.desc, ae), termFor(ae), a.img]) };
    }
    return { reason: version === 4 ? 'v24only' : 'unknown' };
  }

  function parseV1(b, off) {
    function field(o, n) {
      var s = '';
      for (var i = 0; i < n; i++) { if (b[off + o + i] === 0) break; s += String.fromCharCode(b[off + o + i]); }
      return s.replace(/\s+$/, '');
    }
    var t = { title: field(3, 30), artist: field(33, 30), album: field(63, 30), year: field(93, 4), comment: '', track: '', genre: V1_GENRES[b[off + 127]] || '' };
    if (b[off + 125] === 0 && b[off + 126] !== 0) { t.comment = field(97, 28); t.track = String(b[off + 126]); }
    else t.comment = field(97, 30);
    return t;
  }

  var MANAGED = { TIT2: 1, TPE1: 1, TALB: 1, TPE2: 1, TCON: 1, TRCK: 1, TYER: 1, TDAT: 1, TDRC: 1 };
  function isManagedId(id) { return !!MANAGED[id]; }

  var TAG_KEYS = ['title', 'artist', 'album', 'albumArtist', 'year', 'genre', 'track', 'comment'];
  function emptyTags() {
    var t = {};
    for (var i = 0; i < TAG_KEYS.length; i++) t[TAG_KEYS[i]] = '';
    return t;
  }

  // ---------------------------------------------------------------------------
  // MP3 reader
  // ---------------------------------------------------------------------------

  function readMp3(b) {
    if (!b || !b.length) throw fail('EMPTY', 'The file is empty.');
    var pos = 0, tags2 = [], t;
    while (tags2.length < 8 && (t = parseId3v2(b, pos))) { tags2.push(t); pos += t.total; }
    var audioStart = pos, audioEnd = b.length;
    var hasV1 = false, v1 = null;
    if (b.length - 128 >= audioStart && sig(b, b.length - 128, 'TAG')) {
      hasV1 = true;
      v1 = parseV1(b, b.length - 128);
      audioEnd = b.length - 128;
      if (audioEnd - 227 >= audioStart && sig(b, audioEnd - 227, 'TAG+')) audioEnd -= 227;
    }
    var frame = findAudioFrame(b, audioStart, audioEnd);
    if (!frame) throw fail('MP3_NO_AUDIO', 'No MP3 audio frames were found.');

    var info = {
      format: 'mp3', tags: emptyTags(), cover: null, tagSource: 'none', id3Version: null,
      hasV1: hasV1, extraId3Tags: Math.max(0, tags2.length - 1), unsupportedId3: false,
      dropped: [], warnings: [], audioStart: audioStart, audioEnd: audioEnd,
      audio: frame.header, _frames: [], _version: 0, _comm: null, _apic: null
    };
    var p = tags2[0];
    if (p && p.unsupported) {
      info.unsupportedId3 = true;
      info.warnings.push('ID3_UNSUPPORTED');
    }
    if (p && !p.unsupported) {
      info.tagSource = 'id3v2';
      info.id3Version = '2.' + p.version;
      info._version = p.version;
      info._frames = p.frames;
      Array.prototype.push.apply(info.warnings, p.warnings);
      var v = p.version;
      var get = function (id) {
        for (var i = 0; i < p.frames.length; i++) {
          if (p.frames[i].id === id) {
            var d = framePayload(p.frames[i], v);
            if (d) return parseTextFrame(d).join('/');
          }
        }
        return '';
      };
      info.tags.title = get('TIT2');
      info.tags.artist = get('TPE1');
      info.tags.album = get('TALB');
      info.tags.albumArtist = get('TPE2');
      info.tags.genre = resolveGenre(get('TCON'));
      info.tags.track = get('TRCK');
      var y;
      if (v === 4) {
        var raw = get('TDRC') || get('TYER');
        var m = /^\d{4}(-\d{2}(-\d{2})?)?/.exec(raw);
        y = m ? m[0] : raw;
        if (m && m[0].length === 7) y = m[0].slice(0, 4);
        if (raw && y !== raw) info.warnings.push('DATE_REDUCED');
      } else {
        y = get('TYER');
        var da = get('TDAT');
        if (/^\d{4}$/.test(y) && /^\d{4}$/.test(da)) y = y + '-' + da.slice(2) + '-' + da.slice(0, 2);
      }
      info.tags.year = y;
      // comment: COMM with empty description, else first COMM that is not an iTunes private one
      var i, c, cands = [];
      for (i = 0; i < p.frames.length; i++) {
        if (p.frames[i].id === 'COMM') {
          var pd = framePayload(p.frames[i], v);
          c = parseCommLike(pd);
          if (c) cands.push({ f: p.frames[i], c: c });
        }
      }
      var pick = null;
      for (i = 0; i < cands.length && !pick; i++) if (cands[i].c.desc === '') pick = cands[i];
      for (i = 0; i < cands.length && !pick; i++) if (cands[i].c.desc.indexOf('iTun') !== 0) pick = cands[i];
      if (pick) { info.tags.comment = pick.c.text; info._comm = pick.f; info.commentLang = pick.c.lang; }
      // cover: APIC type 3, else first APIC
      var apics = [];
      for (i = 0; i < p.frames.length; i++) {
        if (p.frames[i].id === 'APIC') {
          var a = parseApic(framePayload(p.frames[i], v), v === 2);
          if (a && a.img.length) apics.push({ f: p.frames[i], a: a });
        }
      }
      var ap = null;
      for (i = 0; i < apics.length && !ap; i++) if (apics[i].a.type === 3) ap = apics[i];
      if (!ap) ap = apics[0] || null;
      if (ap) {
        var mime = sniffImage(ap.a.img) || ap.a.mime;
        info.cover = { mime: mime, data: ap.a.img, size: ap.a.img.length, viewable: !!sniffImage(ap.a.img) };
        info._apic = ap.f;
      }
      if (v !== 3) {
        for (i = 0; i < p.frames.length; i++) {
          var f = p.frames[i];
          if (f === info._comm || f === info._apic || isManagedId(f.id)) continue;
          var r = convertToV23(f, v);
          if (!r.id) info.dropped.push(f.rawId);
        }
      }
    } else if (v1) {
      info.tagSource = 'id3v1';
      for (var k in v1) info.tags[k] = v1[k];
    }
    return info;
  }

  

  // ---------------------------------------------------------------------------
  // Validation
  // ---------------------------------------------------------------------------

  function validateTags(tags, format) {
    var errs = {};
    var y = (tags.year || '').trim();
    if (y && format === 'mp3') {
      var m = /^(\d{4})(?:-(\d{2})-(\d{2}))?$/.exec(y);
      if (!m || (m[2] && (+m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31))) errs.year = 'BAD_YEAR';
    }
    var t = (tags.track || '').trim();
    if (t && !/^\d{1,4}(\/\d{1,4})?$/.test(t)) errs.track = 'BAD_TRACK';
    return errs;
  }

  // ---------------------------------------------------------------------------
  // MP3 writer: fresh ID3v2.3 tag + byte-for-byte audio
  // ---------------------------------------------------------------------------

  /**
   * tags: {title, artist, album, albumArtist, year, genre, track, comment}
   * cover: undefined = keep existing, null = remove, {mime, data} = replace
   * opts: {commentLang}
   */
  function writeMp3(b, tags, cover, opts) {
    opts = opts || {};
    var info = readMp3(b);
    var errs = validateTags(tags, 'mp3');
    if (errs.year) throw fail('BAD_YEAR', 'Year must be YYYY or YYYY-MM-DD.');
    if (errs.track) throw fail('BAD_TRACK', 'Track must be N or N/Total.');
    if (cover) {
      var sm = sniffImage(cover.data);
      if (!sm) throw fail('BAD_COVER', 'Cover art must be a JPEG or PNG image.');
      cover = { mime: sm, data: cover.data };
    }
    var frames = [];
    var clean = function (s) { return (s || '').replace(/\u0000/g, '').trim(); };
    var put = function (id, v) { v = clean(v); if (v) frames.push(textFrame(id, v)); };
    put('TIT2', tags.title);
    put('TPE1', tags.artist);
    put('TALB', tags.album);
    put('TPE2', tags.albumArtist);
    var ym = /^(\d{4})(?:-(\d{2})-(\d{2}))?$/.exec(clean(tags.year));
    if (ym) {
      frames.push(textFrame('TYER', ym[1]));
      if (ym[2]) frames.push(textFrame('TDAT', ym[3] + ym[2]));
    }
    put('TCON', tags.genre);
    put('TRCK', tags.track);
    var cm = clean(tags.comment);
    if (cm) {
      var lang = opts.commentLang || info.commentLang || 'eng';
      if (!/^[a-z]{3}$/i.test(lang)) lang = 'eng';
      frames.push(commFrame(lang.toLowerCase(), '', cm));
    }
    var dropped = [];
    var src = info._frames;
    var v = info._version;
    var i;
    for (i = 0; i < src.length; i++) {
      var f = src[i];
      if (f === info._comm) continue;
      if (f === info._apic) {
        if (cover !== undefined) continue; // replaced or removed
      } else if (isManagedId(f.id)) continue;
      if (v === 3) {
        frames.push(mkFrame(f.rawId, f.data, f.flags));
      } else {
        var r = convertToV23(f, v);
        if (r.id) frames.push(mkFrame(r.id, r.data));
        else dropped.push(f.rawId);
      }
    }
    if (cover) frames.push(apicFrame(cover.mime, 3, '', cover.data));
    var size = 0;
    for (i = 0; i < frames.length; i++) size += frames[i].length;
    if (size >= 0x10000000) throw fail('ID3_TOO_BIG', 'The tag would be larger than 256 MB.');
    var head = size ? concat([[0x49, 0x44, 0x33, 3, 0, 0], putSyncsafe(size)]) : new Uint8Array(0);
    var out = concat([head].concat(frames, [b.subarray(info.audioStart, info.audioEnd)]));
    return { bytes: out, dropped: dropped, info: info };
  }

  // ---------------------------------------------------------------------------
  // WAV reader / writer (RIFF LIST/INFO)
  // ---------------------------------------------------------------------------

  var INFO_MAP = { INAM: 'title', IART: 'artist', IPRD: 'album', ICRD: 'year', IGNR: 'genre', ICMT: 'comment', ITRK: 'track' };
  var INFO_MANAGED = { INAM: 1, IART: 1, IPRD: 1, ICRD: 1, IGNR: 1, ICMT: 1, ITRK: 1, IPRT: 1 };

  function decodeInfoText(b) {
    var end = b.length;
    while (end > 0 && b[end - 1] === 0) end--;
    var s = b.subarray(0, end);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(s); }
    catch (e) { return ascii(s, 0, s.length); }
  }

  function readWav(b) {
    if (!b || !b.length) throw fail('EMPTY', 'The file is empty.');
    if (b.length >= 12 && (sig(b, 0, 'RF64') || sig(b, 0, 'BW64'))) throw fail('WAV_RF64', 'RF64/BW64 WAV files are not supported.');
    if (b.length < 12 || !sig(b, 0, 'RIFF') || !sig(b, 8, 'WAVE')) throw fail('WAV_BAD', 'Not a RIFF/WAVE file.');
    var riffEnd = u32le(b, 4) + 8;
    var warnings = [];
    var end = b.length;
    if (riffEnd > b.length) warnings.push('RIFF_TRUNC');
    else if (riffEnd < b.length) { end = riffEnd; warnings.push('RIFF_TRAILING'); }
    var chunks = [], pos = 12, hasFmt = false, hasData = false;
    var fmt = null;
    while (pos + 8 <= end) {
      var id = ascii(b, pos, 4);
      var size = u32le(b, pos + 4);
      var dataEnd = pos + 8 + size;
      var ch = { id: id, start: pos, size: size, unbounded: false, missingPad: false, form: '' };
      if (dataEnd > end) {
        if (id === 'data') {
          ch.end = end; ch.unbounded = true;
          chunks.push(ch); hasData = true; pos = end;
          warnings.push('DATA_SIZE_BAD');
          break;
        }
        throw fail('WAV_TRUNC_CHUNK', 'The chunk "' + id + '" extends past the end of the file.', { chunk: id });
      }
      var chunkEnd = dataEnd;
      if (size & 1) { if (dataEnd < end) chunkEnd = dataEnd + 1; else ch.missingPad = true; }
      ch.end = chunkEnd;
      ch.dataEnd = dataEnd;
      if (id === 'LIST' && size >= 4) ch.form = ascii(b, pos + 8, 4);
      if (id === 'fmt ') {
        hasFmt = true;
        if (size >= 16) fmt = { formatTag: u16le(b, pos + 8), channels: u16le(b, pos + 10), sampleRate: u32le(b, pos + 12), bits: u16le(b, pos + 22) };
      }
      if (id === 'data') hasData = true;
      chunks.push(ch);
      pos = chunkEnd;
    }
    if (!hasFmt || !hasData) throw fail('WAV_BAD', 'The WAV file has no fmt or data chunk.');
    var info = {
      format: 'wav', tags: emptyTags(), cover: null, chunks: chunks, tailStart: pos, fmt: fmt,
      hasId3Chunk: false, warnings: warnings, preserved: [], infoCount: 0, dropped: []
    };
    var seen = {};
    for (var i = 0; i < chunks.length; i++) {
      var c = chunks[i];
      if (c.id.toLowerCase() === 'id3 ') info.hasId3Chunk = true;
      if (c.id === 'LIST' && c.form === 'INFO') {
        info.infoCount++;
        var p = c.start + 12;
        while (p + 8 <= c.dataEnd) {
          var sid = ascii(b, p, 4), ssz = u32le(b, p + 4);
          if (p + 8 + ssz > c.dataEnd) { info.warnings.push('INFO_TRUNC'); break; }
          var txt = b.subarray(p + 8, p + 8 + ssz);
          var tk = INFO_MAP[sid];
          if (tk && !seen[tk]) { info.tags[tk] = decodeInfoText(txt); seen[tk] = true; }
          else if (sid === 'IPRT' && !seen.track) { info.tags.track = decodeInfoText(txt); seen.track = true; }
          if (!INFO_MANAGED[sid]) info.preserved.push(b.subarray(p, p + 8 + ssz + (ssz & 1 && p + 8 + ssz < c.dataEnd ? 1 : 0)));
          p += 8 + ssz + (ssz & 1);
        }
      }
    }
    return info;
  }

  function infoItem(id, text) {
    var data = concat([new TextEncoder().encode(text), [0]]);
    return concat([strBytes(id), put32le(data.length), data, data.length & 1 ? [0] : []]);
  }

  function writeWav(b, tags) {
    var info = readWav(b);
    var errs = validateTags(tags, 'wav');
    if (errs.track) throw fail('BAD_TRACK', 'Track must be N or N/Total.');
    var clean = function (s) { return (s || '').replace(/\u0000/g, '').trim(); };
    var items = [];
    var add = function (id, v) { v = clean(v); if (v) items.push(infoItem(id, v)); };
    add('IART', tags.artist);
    add('ICMT', tags.comment);
    add('ICRD', tags.year);
    add('IGNR', tags.genre);
    add('INAM', tags.title);
    add('IPRD', tags.album);
    add('ITRK', tags.track);
    var i;
    for (i = 0; i < info.preserved.length; i++) {
      var pr = info.preserved[i];
      var padded = pr.length & 1 ? concat([pr, [0]]) : pr;
      items.push(padded);
    }
    var listChunk = null;
    if (items.length) {
      var ilen = 4;
      for (i = 0; i < items.length; i++) ilen += items[i].length;
      listChunk = concat([strBytes('LIST'), put32le(ilen), strBytes('INFO')].concat(items));
    }
    var pieces = []; // {bytes, missingPad}
    var placed = false;
    var hadInfo = info.infoCount > 0;
    var unboundedData = false;
    for (i = 0; i < info.chunks.length; i++) if (info.chunks[i].unbounded) unboundedData = true;
    for (i = 0; i < info.chunks.length; i++) {
      var c = info.chunks[i];
      if (c.id === 'LIST' && c.form === 'INFO') {
        if (!placed) {
          placed = true;
          if (listChunk) pieces.push({ bytes: listChunk, missingPad: false });
        }
        continue;
      }
      if (!hadInfo && !placed && unboundedData && c.id === 'data') {
        placed = true;
        if (listChunk) pieces.push({ bytes: listChunk, missingPad: false });
      }
      pieces.push({ bytes: b.subarray(c.start, c.end), missingPad: c.missingPad });
    }
    if (!placed && listChunk) pieces.push({ bytes: listChunk, missingPad: false });
    var parts = [];
    var bodyLen = 4;
    for (i = 0; i < pieces.length; i++) {
      parts.push(pieces[i].bytes);
      bodyLen += pieces[i].bytes.length;
      if (pieces[i].missingPad && i < pieces.length - 1) { parts.push([0]); bodyLen++; }
    }
    if (bodyLen > 0xffffffff) throw fail('WAV_TOO_BIG', 'The WAV file would exceed 4 GB.');
    var tail = b.subarray(info.tailStart);
    // bytes after the walked chunks (junk inside RIFF, or data appended after RIFF) are kept verbatim after RIFF end
    var out = concat([strBytes('RIFF'), put32le(bodyLen), strBytes('WAVE')].concat(parts, [tail]));
    return { bytes: out, dropped: [], info: info };
  }

  // ---------------------------------------------------------------------------
  // Generic entry points
  // ---------------------------------------------------------------------------

  function detectFormat(b) {
    if (!b || b.length < 4) return null;
    if (sig(b, 0, 'RIFF') && b.length >= 12 && sig(b, 8, 'WAVE')) return 'wav';
    if (sig(b, 0, 'RF64') || sig(b, 0, 'BW64')) return 'wav';
    if (sig(b, 0, 'ID3')) return 'mp3';
    if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return 'mp3';
    // possible MP3 with leading junk
    return findAudioFrame(b, 0, b.length) ? 'mp3' : null;
  }

  function readAudio(b) {
    var f = detectFormat(b);
    if (!f) throw fail('UNSUPPORTED', 'Not a supported MP3 or WAV file.');
    return f === 'mp3' ? readMp3(b) : readWav(b);
  }

  function writeAudio(b, format, tags, cover, opts) {
    return format === 'mp3' ? writeMp3(b, tags, cover, opts) : writeWav(b, tags);
  }

  // ---------------------------------------------------------------------------
  // Filename patterns
  // ---------------------------------------------------------------------------

  var RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

  function sanitizeFilename(s) {
    s = String(s == null ? '' : s).replace(/[\\\/:*?"<>|\u0000-\u001f\u007f]/g, '_');
    s = s.replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '');
    var cps = Array.from(s);
    if (cps.length > 180) s = cps.slice(0, 180).join('').replace(/[\s.]+$/g, '');
    if (RESERVED.test(s)) s = '_' + s;
    return s;
  }

  function baseName(name) { return name.replace(/\.[^.\/\\]*$/, ''); }

  function applyPattern(pattern, ctx) {
    var warnings = [];
    var tags = ctx.tags || {};
    var width = Math.max(2, String(ctx.total || 0).length);
    var vals = {
      n: String(ctx.n),
      nn: String(ctx.n).length >= width ? String(ctx.n) : ('0000' + ctx.n).slice(-width),
      title: tags.title, artist: tags.artist, album: tags.album, year: tags.year, orig: ctx.orig
    };
    var out = String(pattern).replace(/\{([A-Za-z]+)\}/g, function (m, k) {
      var key = k.toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(vals, key)) { warnings.push({ code: 'UNKNOWN_TOKEN', token: m }); return m; }
      var v = vals[key];
      if (v == null || String(v).trim() === '') { warnings.push({ code: 'EMPTY_TOKEN', token: m }); return ''; }
      return String(v);
    });
    out = sanitizeFilename(out);
    if (!out.replace(/[_\-\s.]/g, '')) {
      warnings.push({ code: 'EMPTY_NAME' });
      out = sanitizeFilename(ctx.orig) || 'untitled';
    }
    return { name: out, warnings: warnings };
  }

  /**
   * entries: [{name (original file name), format, tags}]
   * returns [{newName (with extension), base, warnings, duplicate, changed}]
   */
  function planNames(entries, pattern) {
    var used = {};
    var res = [];
    pattern = (pattern == null || String(pattern).trim() === '') ? '{orig}' : pattern;
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      var orig = baseName(e.name);
      var ext = (/\.(mp3|wav)$/i.exec(e.name) || [null, e.format])[1];
      if (/\.(mp3|wav)$/i.test(e.name)) ext = /\.([^.]+)$/.exec(e.name)[1];
      var r = applyPattern(pattern, { n: i + 1, total: entries.length, tags: e.tags, orig: orig });
      var base = r.name;
      var final = base, k = 1;
      var dup = false;
      while (used[(final + '.' + ext).toLowerCase()]) {
        dup = true; k++;
        final = base + ' (' + k + ')';
      }
      used[(final + '.' + ext).toLowerCase()] = true;
      res.push({ newName: final + '.' + ext, base: base, warnings: r.warnings, duplicate: dup, changed: final + '.' + ext !== e.name });
    }
    return res;
  }

  var core = {
    readMp3: readMp3, writeMp3: writeMp3, readWav: readWav, writeWav: writeWav,
    readAudio: readAudio, writeAudio: writeAudio, detectFormat: detectFormat,
    validateTags: validateTags, sniffImage: sniffImage, sanitizeFilename: sanitizeFilename,
    applyPattern: applyPattern, planNames: planNames, emptyTags: emptyTags, TAG_KEYS: TAG_KEYS,
    MAX_FILE_BYTES: MAX_FILE_BYTES
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  root.MetadataEditorCore = core;

  if (typeof document === 'undefined') return;

  // ---------------------------------------------------------------------------
  // 2. UI strings
  // ---------------------------------------------------------------------------

  var I18N = {
    en: {
      dzTitle: 'Drop MP3 or WAV files here, or click to choose',
      dzHint: 'Files are read in your browser and never uploaded. Originals are never modified; edited copies are downloaded as new files.',
      files: 'Files', clearAll: 'Remove all', resetAll: 'Reset all edits',
      cols: { file: 'File', title: 'Title', artist: 'Artist', album: 'Album', albumArtist: 'Album artist', year: 'Year / date', genre: 'Genre', track: 'Track', comment: 'Comment', cover: 'Cover', save: 'Save' },
      up: 'Move up', down: 'Move down', remove: 'Remove', download: 'Download',
      coverReplace: 'Replace', coverRemove: 'Remove', coverAdd: 'Add', coverNone: 'No cover', coverNA: 'n/a for WAV',
      coverNaTip: 'WAV files cannot hold cover art in this editor.', aaNaTip: 'WAV INFO has no standard album-artist field.',
      bulkTitle: 'Apply to all files', bulkField: 'Field', bulkValue: 'Value', bulkApply: 'Apply to all',
      bulkCover: 'Cover for all MP3s', bulkCoverSet: 'Choose image…', bulkCoverClear: 'Remove cover from all',
      numTitle: 'Track numbers', numStart: 'Start at', numTotal: 'Write as N/Total', numApply: 'Number in list order',
      renameTitle: 'Rename files', renameLabel: 'Filename pattern', renameHelp: 'Tokens: {n} {nn} {title} {artist} {album} {year} {orig}. The extension is added automatically. Use {orig} to keep the original name.',
      renameOld: 'Original name', renameNew: 'New name',
      previewTitle: 'Before / after preview', before: 'Before', after: 'After', field: 'Field', noChanges: 'No changes', fileName: 'File name',
      coverFrom: 'cover', coverNew: 'new image', coverRemoved: 'removed', empty: '(empty)',
      saveTitle: 'Save', saveZip: 'Download all as ZIP', saveNote: 'Edited copies are new files. Your originals on disk stay exactly as they were.',
      saving: 'Processing {i} of {n}…', savedN: 'Saved {ok} file(s).', failedN: '{bad} file(s) could not be saved:', zipFail: 'Could not load the ZIP library.',
      fixFirst: 'Fix the highlighted fields first.',
      added: 'Added {n} file(s).', dupSkipped: 'Already added: {name}',
      errors: {
        UNSUPPORTED: 'Not a supported file. Only MP3 and WAV (PCM RIFF) files can be edited.',
        TOO_BIG: 'File is larger than 300 MB, which is too big to process in the browser.',
        EMPTY: 'The file is empty.',
        MP3_NO_AUDIO: 'No MP3 audio frames were found in this file.',
        WAV_BAD: 'This is not a valid RIFF/WAVE file (missing fmt or data chunk).',
        WAV_RF64: 'RF64/BW64 WAV files are not supported.',
        WAV_TRUNC_CHUNK: 'The WAV file is damaged (a chunk extends past the end of the file).',
        WAV_TOO_BIG: 'The result would exceed the 4 GB WAV limit.',
        ID3_TRUNC: 'The ID3 tag is damaged (its size is larger than the file).',
        ID3_COMPRESSED: 'This ID3v2.2 tag is compressed, which is not supported.',
        ID3_TOO_BIG: 'The tag would be larger than 256 MB.',
        BAD_YEAR: 'Year must be YYYY or YYYY-MM-DD.',
        BAD_TRACK: 'Track must be N or N/Total.',
        BAD_COVER: 'Cover art must be a JPEG or PNG image.',
        READ_FAIL: 'The browser could not read this file.',
        OTHER: 'Unexpected error: {msg}'
      },
      warn: {
        dropped: 'These ID3v2.{v} frames cannot be converted to v2.3 and will be removed: {ids}.',
        v24: 'The existing ID3v2.{v} tag will be replaced by a new ID3v2.3 tag.',
        v1: 'The ID3v1 tag at the end of the file will be removed.',
        extra: '{n} additional ID3v2 tag(s) will be removed.',
        id3chunk: 'This WAV contains an ID3 chunk. It is kept unchanged and not shown here; some players may read it instead of the INFO tags.',
        dateReduced: 'The date was shortened to what ID3v2.3 can store (year, or year-month-day).',
        wavUnbounded: 'The WAV data size in the header is invalid; the INFO chunk is placed before the audio data.',
        unsupportedId3: 'This file has an ID3v2 tag of a newer, unsupported version; it will be replaced.',
        unknownToken: 'Unknown token {token} is kept as text.',
        emptyToken: '{token} is empty for this file.',
        emptyName: 'The pattern produced an empty name; the original name is used.',
        duplicate: 'Name already used; saved as {name}.',
        wavNoAA: 'Album artist is not written to WAV files.',
        wavNoCover: 'Cover art is not written to WAV files.'
      },
      formatMp3: 'MP3', formatWav: 'WAV', tagSrc: { none: 'no tags', id3v1: 'ID3v1 only', id3v2: 'ID3v' }
    },
    ko: {
      dzTitle: 'MP3 또는 WAV 파일을 여기에 끌어다 놓거나 클릭해 선택하세요',
      dzHint: '파일은 브라우저에서만 읽으며 업로드되지 않습니다. 원본은 수정되지 않고, 편집한 사본이 새 파일로 다운로드됩니다.',
      files: '파일 목록', clearAll: '모두 제거', resetAll: '편집 내용 모두 되돌리기',
      cols: { file: '파일', title: '제목', artist: '아티스트', album: '앨범', albumArtist: '앨범 아티스트', year: '연도 / 날짜', genre: '장르', track: '트랙', comment: '코멘트', cover: '커버', save: '저장' },
      up: '위로', down: '아래로', remove: '제거', download: '다운로드',
      coverReplace: '교체', coverRemove: '삭제', coverAdd: '추가', coverNone: '커버 없음', coverNA: 'WAV 미지원',
      coverNaTip: '이 편집기에서는 WAV 파일에 커버 이미지를 넣을 수 없습니다.', aaNaTip: 'WAV INFO에는 앨범 아티스트에 해당하는 표준 필드가 없습니다.',
      bulkTitle: '모든 파일에 일괄 적용', bulkField: '항목', bulkValue: '값', bulkApply: '모두에 적용',
      bulkCover: 'MP3 전체 커버 이미지', bulkCoverSet: '이미지 선택…', bulkCoverClear: '모든 커버 삭제',
      numTitle: '트랙 번호', numStart: '시작 번호', numTotal: 'N/전체 형식으로 기록', numApply: '목록 순서대로 번호 매기기',
      renameTitle: '파일 이름 변경', renameLabel: '파일명 패턴', renameHelp: '사용 가능한 토큰: {n} {nn} {title} {artist} {album} {year} {orig}. 확장자는 자동으로 붙습니다. 원래 이름을 유지하려면 {orig}를 사용하세요.',
      renameOld: '원래 이름', renameNew: '새 이름',
      previewTitle: '변경 전/후 미리보기', before: '변경 전', after: '변경 후', field: '항목', noChanges: '변경 사항 없음', fileName: '파일명',
      coverFrom: '커버', coverNew: '새 이미지', coverRemoved: '삭제됨', empty: '(비어 있음)',
      saveTitle: '저장', saveZip: '전체를 ZIP으로 다운로드', saveNote: '편집본은 새 파일입니다. 디스크에 있는 원본은 그대로 유지됩니다.',
      saving: '처리 중 {i} / {n}…', savedN: '{ok}개 파일을 저장했습니다.', failedN: '{bad}개 파일은 저장하지 못했습니다:', zipFail: 'ZIP 라이브러리를 불러오지 못했습니다.',
      fixFirst: '표시된 항목을 먼저 수정하세요.',
      added: '{n}개 파일을 추가했습니다.', dupSkipped: '이미 추가된 파일: {name}',
      errors: {
        UNSUPPORTED: '지원하지 않는 파일입니다. MP3와 WAV(PCM RIFF)만 편집할 수 있습니다.',
        TOO_BIG: '파일이 300MB를 넘어 브라우저에서 처리하기에 너무 큽니다.',
        EMPTY: '빈 파일입니다.',
        MP3_NO_AUDIO: '이 파일에서 MP3 오디오 프레임을 찾지 못했습니다.',
        WAV_BAD: '올바른 RIFF/WAVE 파일이 아닙니다 (fmt 또는 data 청크 없음).',
        WAV_RF64: 'RF64/BW64 WAV 파일은 지원하지 않습니다.',
        WAV_TRUNC_CHUNK: 'WAV 파일이 손상되었습니다 (청크가 파일 끝을 넘어섭니다).',
        WAV_TOO_BIG: '결과가 WAV 4GB 한도를 넘게 됩니다.',
        ID3_TRUNC: 'ID3 태그가 손상되었습니다 (태그 크기가 파일보다 큽니다).',
        ID3_COMPRESSED: '이 ID3v2.2 태그는 압축되어 있어 지원하지 않습니다.',
        ID3_TOO_BIG: '태그가 256MB를 넘게 됩니다.',
        BAD_YEAR: '연도는 YYYY 또는 YYYY-MM-DD 형식이어야 합니다.',
        BAD_TRACK: '트랙은 N 또는 N/전체 형식이어야 합니다.',
        BAD_COVER: '커버 이미지는 JPEG 또는 PNG여야 합니다.',
        READ_FAIL: '브라우저가 이 파일을 읽지 못했습니다.',
        OTHER: '예기치 않은 오류: {msg}'
      },
      warn: {
        dropped: '다음 ID3v2.{v} 프레임은 v2.3으로 안전하게 변환할 수 없어 제거됩니다: {ids}.',
        v24: '기존 ID3v2.{v} 태그는 새 ID3v2.3 태그로 대체됩니다.',
        v1: '파일 끝의 ID3v1 태그는 제거됩니다.',
        extra: '추가로 겹쳐 있는 ID3v2 태그 {n}개가 제거됩니다.',
        id3chunk: '이 WAV에는 ID3 청크가 있습니다. 그대로 유지되며 여기에는 표시되지 않습니다. 일부 플레이어는 INFO 대신 이 청크를 읽을 수 있습니다.',
        dateReduced: '날짜를 ID3v2.3이 저장할 수 있는 범위(연도 또는 연-월-일)로 줄였습니다.',
        wavUnbounded: 'WAV 헤더의 data 크기가 올바르지 않아 INFO 청크를 오디오 데이터 앞에 배치합니다.',
        unsupportedId3: '이 파일에는 지원하지 않는 상위 버전의 ID3v2 태그가 있으며 새 태그로 대체됩니다.',
        unknownToken: '알 수 없는 토큰 {token}은 문자 그대로 유지됩니다.',
        emptyToken: '이 파일은 {token} 값이 비어 있습니다.',
        emptyName: '패턴 결과가 비어 있어 원래 이름을 사용합니다.',
        duplicate: '이미 사용된 이름이라 {name}(으)로 저장됩니다.',
        wavNoAA: '앨범 아티스트는 WAV 파일에 기록되지 않습니다.',
        wavNoCover: '커버 이미지는 WAV 파일에 기록되지 않습니다.'
      },
      formatMp3: 'MP3', formatWav: 'WAV', tagSrc: { none: '태그 없음', id3v1: 'ID3v1만 있음', id3v2: 'ID3v' }
    },
    ja: {
      dzTitle: 'MP3 または WAV ファイルをここにドロップ、またはクリックして選択',
      dzHint: 'ファイルはブラウザー内で読み込まれ、アップロードされません。元のファイルは変更されず、編集後のコピーが新しいファイルとしてダウンロードされます。',
      files: 'ファイル一覧', clearAll: 'すべて削除', resetAll: '編集をすべて元に戻す',
      cols: { file: 'ファイル', title: 'タイトル', artist: 'アーティスト', album: 'アルバム', albumArtist: 'アルバムアーティスト', year: '年 / 日付', genre: 'ジャンル', track: 'トラック', comment: 'コメント', cover: 'カバー', save: '保存' },
      up: '上へ', down: '下へ', remove: '削除', download: 'ダウンロード',
      coverReplace: '差し替え', coverRemove: '削除', coverAdd: '追加', coverNone: 'カバーなし', coverNA: 'WAV非対応',
      coverNaTip: 'このエディターでは WAV ファイルにカバー画像を埋め込めません。', aaNaTip: 'WAV の INFO にはアルバムアーティストに相当する標準フィールドがありません。',
      bulkTitle: 'すべてのファイルに一括適用', bulkField: '項目', bulkValue: '値', bulkApply: 'すべてに適用',
      bulkCover: 'すべての MP3 のカバー', bulkCoverSet: '画像を選択…', bulkCoverClear: 'すべてのカバーを削除',
      numTitle: 'トラック番号', numStart: '開始番号', numTotal: 'N/合計 の形式で書き込む', numApply: '一覧の順に番号を付ける',
      renameTitle: 'ファイル名の変更', renameLabel: 'ファイル名パターン', renameHelp: '使えるトークン: {n} {nn} {title} {artist} {album} {year} {orig}。拡張子は自動で付きます。元の名前のままにするには {orig} を使います。',
      renameOld: '元の名前', renameNew: '新しい名前',
      previewTitle: '変更前 / 変更後のプレビュー', before: '変更前', after: '変更後', field: '項目', noChanges: '変更なし', fileName: 'ファイル名',
      coverFrom: 'カバー', coverNew: '新しい画像', coverRemoved: '削除', empty: '(空)',
      saveTitle: '保存', saveZip: 'すべて ZIP でダウンロード', saveNote: '編集後のファイルは新しいコピーです。ディスク上の元のファイルはそのまま残ります。',
      saving: '処理中 {i} / {n}…', savedN: '{ok} 件のファイルを保存しました。', failedN: '{bad} 件のファイルは保存できませんでした:', zipFail: 'ZIP ライブラリを読み込めませんでした。',
      fixFirst: '強調表示された項目を先に修正してください。',
      added: '{n} 件のファイルを追加しました。', dupSkipped: '追加済み: {name}',
      errors: {
        UNSUPPORTED: '対応していないファイルです。編集できるのは MP3 と WAV(PCM RIFF)のみです。',
        TOO_BIG: 'ファイルが 300 MB を超えており、ブラウザーで処理するには大きすぎます。',
        EMPTY: 'ファイルが空です。',
        MP3_NO_AUDIO: 'このファイルに MP3 のオーディオフレームが見つかりませんでした。',
        WAV_BAD: '有効な RIFF/WAVE ファイルではありません(fmt または data チャンクがありません)。',
        WAV_RF64: 'RF64/BW64 の WAV ファイルには対応していません。',
        WAV_TRUNC_CHUNK: 'WAV ファイルが壊れています(チャンクがファイル末尾を超えています)。',
        WAV_TOO_BIG: '結果が WAV の 4 GB 上限を超えます。',
        ID3_TRUNC: 'ID3 タグが壊れています(タグのサイズがファイルより大きい)。',
        ID3_COMPRESSED: 'この ID3v2.2 タグは圧縮されており、対応していません。',
        ID3_TOO_BIG: 'タグが 256 MB を超えます。',
        BAD_YEAR: '年は YYYY または YYYY-MM-DD の形式で入力してください。',
        BAD_TRACK: 'トラックは N または N/合計 の形式で入力してください。',
        BAD_COVER: 'カバー画像は JPEG または PNG にしてください。',
        READ_FAIL: 'ブラウザーがこのファイルを読み込めませんでした。',
        OTHER: '予期しないエラー: {msg}'
      },
      warn: {
        dropped: '次の ID3v2.{v} フレームは v2.3 に安全に変換できないため削除されます: {ids}。',
        v24: '既存の ID3v2.{v} タグは新しい ID3v2.3 タグに置き換えられます。',
        v1: 'ファイル末尾の ID3v1 タグは削除されます。',
        extra: '重なっている追加の ID3v2 タグ {n} 個が削除されます。',
        id3chunk: 'この WAV には ID3 チャンクがあります。変更せずそのまま残り、ここには表示されません。プレーヤーによっては INFO ではなくこちらを読む場合があります。',
        dateReduced: '日付を ID3v2.3 で保存できる範囲(年、または年-月-日)に短縮しました。',
        wavUnbounded: 'WAV ヘッダーの data サイズが不正なため、INFO チャンクをオーディオデータの前に配置します。',
        unsupportedId3: 'このファイルには未対応の新しいバージョンの ID3v2 タグがあり、新しいタグに置き換えられます。',
        unknownToken: '不明なトークン {token} はそのまま文字として残ります。',
        emptyToken: 'このファイルでは {token} が空です。',
        emptyName: 'パターンの結果が空のため、元の名前を使用します。',
        duplicate: '名前が重複するため {name} として保存されます。',
        wavNoAA: 'アルバムアーティストは WAV には書き込まれません。',
        wavNoCover: 'カバー画像は WAV には書き込まれません。'
      },
      formatMp3: 'MP3', formatWav: 'WAV', tagSrc: { none: 'タグなし', id3v1: 'ID3v1 のみ', id3v2: 'ID3v' }
    }
  };

  // ---------------------------------------------------------------------------
  // 3. DOM UI
  // ---------------------------------------------------------------------------

  var CSS = '' +
    '.me{margin:8px 0 8px}' +
    '.me *{box-sizing:border-box}' +
    '.me-dz{border:2px dashed var(--border);border-radius:14px;background:var(--bg-card);padding:34px 20px;text-align:center;cursor:pointer;transition:border-color .15s,background .15s}' +
    '.me-dz:hover,.me-dz:focus-visible,.me-dz.over{border-color:var(--acc1);background:rgba(192,132,252,.08);outline:none}' +
    '.me-dz strong{display:block;color:#fff;font-size:16px;margin-bottom:6px}' +
    '.me-dz span{color:var(--text-mute);font-size:13px}' +
    '.me-sec{background:var(--bg-card);border:1px solid var(--border);border-radius:12px;padding:16px 18px;margin:16px 0}' +
    '.me-sec h3{margin:0 0 10px;color:#fff;font-size:1rem}' +
    '.me-row{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}' +
    '.me-row label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--text-mute)}' +
    '.me input[type=text],.me input[type=number],.me select{background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:6px 8px;font:inherit;font-size:13px;min-width:0}' +
    '.me input[aria-invalid=true]{border-color:#f87171}' +
    '.me input:disabled{opacity:.4}' +
    '.me input:focus,.me select:focus{outline:1px solid var(--acc2);border-color:var(--acc2)}' +
    '.me button,.me .me-btn{background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:6px 10px;font:inherit;font-size:13px;cursor:pointer}' +
    '.me button:hover,.me .me-btn:hover{border-color:var(--acc2);color:var(--acc2)}' +
    '.me button.primary{background:linear-gradient(120deg,var(--acc1),var(--acc2));color:#08080f;font-weight:800;border:0;padding:9px 18px}' +
    '.me button.primary:hover{color:#08080f;filter:brightness(1.08)}' +
    '.me button:disabled{opacity:.45;cursor:default}' +
    '.me-tw{overflow-x:auto;border:1px solid var(--border);border-radius:12px;background:var(--bg-card)}' +
    '.me-t{width:100%;border-collapse:collapse;font-size:13px;min-width:1300px}' +
    '.me-t th,.me-t td{padding:8px 8px;border-bottom:1px solid var(--border);text-align:left;vertical-align:middle}' +
    '.me-t th{background:rgba(139,92,246,.08);color:#fff;font-size:12px;white-space:nowrap}' +
    '.me-t tr:last-child td{border-bottom:0}' +
    '.me-t td input[type=text]{width:100%;min-width:90px}' +
    '.me-t td.k-year input{min-width:88px}.me-t td.k-track input{min-width:60px;width:64px}' +
    '.me-fn{min-width:150px;max-width:220px;word-break:break-all;color:var(--text-soft)}' +
    '.me-fn small{display:block;color:var(--text-mute)}' +
    '.me-badge{display:inline-block;font-size:10px;font-weight:700;padding:1px 6px;border-radius:99px;background:rgba(34,211,238,.15);color:var(--acc2);margin-right:4px;white-space:nowrap}' +
    '.me-badge.wav{background:rgba(192,132,252,.15);color:var(--acc1)}' +
    '.me-act{white-space:nowrap;min-width:92px}.me-act button{padding:3px 7px;margin-right:2px}' +
    '.me-cv{display:flex;align-items:center;gap:6px;min-width:150px}' +
    '.me-cv img{width:40px;height:40px;object-fit:cover;border-radius:4px;border:1px solid var(--border);background:var(--bg)}' +
    '.me-cv .ph{width:40px;height:40px;border:1px dashed var(--border);border-radius:4px;display:flex;align-items:center;justify-content:center;color:var(--text-mute);font-size:10px;text-align:center}' +
    '.me-cv .col{display:flex;flex-direction:column;gap:3px}' +
    '.me-cv button,.me-cv .me-btn{padding:2px 6px;font-size:11px}' +
    '.me-mute{color:var(--text-mute);font-size:12px}' +
    '.me-err{background:rgba(248,113,113,.08);border:1px solid #f87171;border-radius:8px;padding:8px 12px;margin:8px 0;font-size:13px;color:#fecaca}' +
    '.me-err button{float:right;padding:0 6px}' +
    '.me-pv{border-top:1px solid var(--border);padding:10px 0}.me-pv:first-child{border-top:0;padding-top:0}' +
    '.me-pv h4{margin:0 0 6px;color:var(--acc1);font-size:13px;word-break:break-all}' +
    '.me-pv table{width:100%;border-collapse:collapse;font-size:12px}' +
    '.me-pv td,.me-pv th{padding:4px 8px;border-bottom:1px solid var(--border);text-align:left;vertical-align:top;word-break:break-word}' +
    '.me-pv th{color:var(--text-mute);font-weight:600}' +
    '.me-pv .a{color:var(--acc2)}' +
    '.me-w{color:#fbbf24;font-size:12px;margin:4px 0 0;line-height:1.5}' +
    '.me-status{min-height:20px;font-size:13px;color:var(--text-soft);margin:10px 0}' +
    '.me-status ul{margin:4px 0 0;padding-left:18px;line-height:1.5}.me-status li{font-size:12px;margin:0}' +
    '.me-tok button{margin:2px 4px 2px 0;font-family:"DM Mono",monospace;font-size:12px}' +
    '.me [hidden]{display:none!important}';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(str, vars) {
    return str.replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; });
  }
  function human(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  function initUI() {
    var rootEl = document.getElementById('me-root');
    if (!rootEl) return;
    var lang = (document.documentElement.lang || 'en').slice(0, 2);
    var S = I18N[lang] || I18N.en;
    var commentLang = lang === 'ko' ? 'kor' : lang === 'ja' ? 'jpn' : 'eng';

    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    var BULK_FIELDS = ['artist', 'album', 'albumArtist', 'year', 'genre', 'comment'];
    rootEl.className = 'me';
    rootEl.innerHTML =
      '<div class="me-dz" id="me-dz" role="button" tabindex="0"><strong>' + esc(S.dzTitle) + '</strong><span>' + esc(S.dzHint) + '</span>' +
      '<input type="file" id="me-file" multiple accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav" hidden></div>' +
      '<div id="me-errors" role="alert"></div>' +
      '<div id="me-status" class="me-status" aria-live="polite"></div>' +
      '<div id="me-main" hidden>' +
      '<div class="me-sec"><h3>' + esc(S.bulkTitle) + '</h3>' +
      '<div class="me-row"><label>' + esc(S.bulkField) + '<select id="me-bf">' +
      BULK_FIELDS.map(function (k) { return '<option value="' + k + '">' + esc(S.cols[k]) + '</option>'; }).join('') + '</select></label>' +
      '<label>' + esc(S.bulkValue) + '<input type="text" id="me-bv" size="26"></label>' +
      '<button type="button" id="me-ba">' + esc(S.bulkApply) + '</button></div>' +
      '<div class="me-row" style="margin-top:12px"><label>' + esc(S.bulkCover) + '<span class="me-row" style="gap:6px"><span class="me-btn" id="me-bcb" role="button" tabindex="0">' + esc(S.bulkCoverSet) + '</span>' +
      '<button type="button" id="me-bcc">' + esc(S.bulkCoverClear) + '</button></span></label>' +
      '<input type="file" id="me-bcf" accept="image/jpeg,image/png" hidden></div>' +
      '<div class="me-row" style="margin-top:12px"><label>' + esc(S.numStart) + '<input type="number" id="me-ns" value="1" min="0" max="9999" style="width:80px"></label>' +
      '<label style="flex-direction:row;align-items:center;gap:6px;color:var(--text-soft)"><input type="checkbox" id="me-nt"> ' + esc(S.numTotal) + '</label>' +
      '<button type="button" id="me-na">' + esc(S.numApply) + '</button>' +
      '<button type="button" id="me-reset">' + esc(S.resetAll) + '</button>' +
      '<button type="button" id="me-clear">' + esc(S.clearAll) + '</button></div></div>' +
      '<div class="me-tw"><table class="me-t"><thead><tr><th>#</th><th>' + esc(S.cols.file) + '</th>' +
      ['title', 'artist', 'album', 'albumArtist', 'year', 'genre', 'track', 'comment', 'cover'].map(function (k) { return '<th>' + esc(S.cols[k]) + '</th>'; }).join('') +
      '<th>' + esc(S.cols.save) + '</th></tr></thead><tbody id="me-tb"></tbody></table></div>' +
      '<div class="me-sec"><h3>' + esc(S.renameTitle) + '</h3>' +
      '<div class="me-row"><label style="flex:1;min-width:240px">' + esc(S.renameLabel) + '<input type="text" id="me-pat" value="{orig}"></label></div>' +
      '<div class="me-tok" style="margin-top:6px">' + ['{n}', '{nn}', '{title}', '{artist}', '{album}', '{year}', '{orig}'].map(function (t) { return '<button type="button" data-tok="' + t + '">' + t + '</button>'; }).join('') + '</div>' +
      '<p class="me-mute" style="margin:6px 0 10px">' + esc(S.renameHelp) + '</p>' +
      '<div class="me-tw" style="background:var(--bg)"><table class="me-t" style="min-width:520px"><thead><tr><th>' + esc(S.renameOld) + '</th><th>' + esc(S.renameNew) + '</th></tr></thead><tbody id="me-rn"></tbody></table></div></div>' +
      '<div class="me-sec"><h3>' + esc(S.previewTitle) + '</h3><div id="me-pv"></div></div>' +
      '<div class="me-sec"><h3>' + esc(S.saveTitle) + '</h3><div class="me-row"><button type="button" class="primary" id="me-zip">' + esc(S.saveZip) + '</button></div>' +
      '<p class="me-mute" style="margin:8px 0 0">' + esc(S.saveNote) + '</p></div>' +
      '</div>';

    var $ = function (id) { return document.getElementById(id); };
    var items = [];
    var nextId = 1;
    var seenKeys = {};
    var pattern = '{orig}';
    var busy = false;

    function setStatus(html) { $('me-status').innerHTML = html; }
    function errMsg(e) {
      var code = e && e.code;
      var tpl = S.errors[code];
      if (tpl) return fmt(tpl, e.args);
      return fmt(S.errors.OTHER, { msg: (e && e.message) || String(e) });
    }
    function showError(name, e) {
      var div = document.createElement('div');
      div.className = 'me-err';
      div.innerHTML = '<button type="button" aria-label="close">×</button><strong>' + esc(name) + '</strong> — ' + esc(typeof e === 'string' ? e : errMsg(e));
      div.querySelector('button').onclick = function () { div.remove(); };
      $('me-errors').appendChild(div);
    }

    // ---- adding files ----
    function addFiles(list) {
      var files = Array.prototype.slice.call(list);
      var chain = Promise.resolve();
      var added = 0;
      files.forEach(function (file) {
        chain = chain.then(function () {
          var key = file.name + '|' + file.size + '|' + file.lastModified;
          if (seenKeys[key]) { setStatus(esc(fmt(S.dupSkipped, { name: file.name }))); return; }
          if (file.size > core.MAX_FILE_BYTES) { showError(file.name, errMsg({ code: 'TOO_BIG' })); return; }
          return file.arrayBuffer().then(function (buf) {
            var u8 = new Uint8Array(buf);
            var info;
            try { info = core.readAudio(u8); } catch (e) { showError(file.name, errMsg(e)); return; }
            seenKeys[key] = true;
            var tags = {};
            core.TAG_KEYS.forEach(function (k) { tags[k] = info.tags[k] || ''; });
            var orig = {};
            core.TAG_KEYS.forEach(function (k) { orig[k] = tags[k]; });
            var cv = null;
            if (info.cover && info.cover.viewable) cv = { mime: info.cover.mime, data: info.cover.data, url: URL.createObjectURL(new Blob([info.cover.data], { type: info.cover.mime })) };
            items.push({ id: nextId++, key: key, name: file.name, size: file.size, bytes: u8, fmt: info.format, info: info, tags: tags, orig: orig, origCover: cv, hadCover: !!info.cover, cover: undefined, coverUrl: null });
            added++;
          }, function () { showError(file.name, errMsg({ code: 'READ_FAIL' })); });
        });
      });
      chain.then(function () {
        if (added) setStatus(esc(fmt(S.added, { n: added })));
        renderAll();
      });
    }

    var dz = $('me-dz'), fileIn = $('me-file');
    dz.addEventListener('click', function () { fileIn.click(); });
    dz.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileIn.click(); } });
    fileIn.addEventListener('change', function () { if (fileIn.files.length) addFiles(fileIn.files); fileIn.value = ''; });
    ['dragenter', 'dragover'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('over'); }); });
    dz.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });

    // ---- helpers over items ----
    function byId(id) { for (var i = 0; i < items.length; i++) if (items[i].id === +id) return items[i]; return null; }
    function effectiveCover(it) {
      if (it.fmt !== 'mp3') return null;
      if (it.cover === undefined) return it.origCover;
      return it.cover; // null or {mime,data,url}
    }
    function readImage(file) {
      return file.arrayBuffer().then(function (buf) {
        var u8 = new Uint8Array(buf);
        var mime = core.sniffImage(u8);
        if (!mime) throw { code: 'BAD_COVER' };
        return { mime: mime, data: u8, url: URL.createObjectURL(new Blob([u8], { type: mime })) };
      });
    }

    // ---- rendering ----
    function inputCell(it, k, extra) {
      var disabled = it.fmt === 'wav' && k === 'albumArtist';
      var errs = core.validateTags(it.tags, it.fmt);
      return '<td class="k-' + k + '"><input type="text" data-k="' + k + '" value="' + esc(it.tags[k]) + '"' +
        (disabled ? ' disabled title="' + esc(S.aaNaTip) + '"' : '') +
        (errs[k] ? ' aria-invalid="true" title="' + esc(S.errors[errs[k]]) + '"' : '') + (extra || '') + ' aria-label="' + esc(S.cols[k] + ': ' + it.name) + '"></td>';
    }
    function coverCell(it) {
      if (it.fmt !== 'mp3') return '<td><span class="me-mute" title="' + esc(S.coverNaTip) + '">' + esc(S.coverNA) + '</span></td>';
      var cv = effectiveCover(it);
      var thumb = cv ? '<img src="' + cv.url + '" alt="">' : '<div class="ph">' + (it.cover === undefined && it.hadCover ? '?' : esc(S.coverNone)) + '</div>';
      return '<td><div class="me-cv">' + thumb + '<div class="col"><label class="me-btn" tabindex="0">' + esc(cv ? S.coverReplace : S.coverAdd) +
        '<input type="file" data-cover accept="image/jpeg,image/png" hidden></label>' +
        (cv ? '<button type="button" data-act="cvx">' + esc(S.coverRemove) + '</button>' : '') + '</div></div></td>';
    }
    function renderTable() {
      $('me-tb').innerHTML = items.map(function (it, i) {
        return '<tr data-id="' + it.id + '"><td class="me-act">' + (i + 1) + '<br>' +
          '<button type="button" data-act="up" title="' + esc(S.up) + '" aria-label="' + esc(S.up) + '"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" data-act="down" title="' + esc(S.down) + '" aria-label="' + esc(S.down) + '"' + (i === items.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button type="button" data-act="rm" title="' + esc(S.remove) + '" aria-label="' + esc(S.remove) + '">✕</button></td>' +
          '<td class="me-fn"><span class="me-badge ' + it.fmt + '">' + it.fmt.toUpperCase() + '</span>' + esc(it.name) + '<small>' + human(it.size) + '</small></td>' +
          inputCell(it, 'title') + inputCell(it, 'artist') + inputCell(it, 'album') + inputCell(it, 'albumArtist') +
          inputCell(it, 'year', ' placeholder="YYYY"') + inputCell(it, 'genre') + inputCell(it, 'track', ' placeholder="1/12"') + inputCell(it, 'comment') +
          coverCell(it) +
          '<td><button type="button" data-act="dl">' + esc(S.download) + '</button></td></tr>';
      }).join('');
    }
    function names() {
      return core.planNames(items.map(function (it) { return { name: it.name, format: it.fmt, tags: it.tags }; }), pattern);
    }
    function warnText(w) {
      if (w.code === 'UNKNOWN_TOKEN') return fmt(S.warn.unknownToken, { token: w.token });
      if (w.code === 'EMPTY_TOKEN') return fmt(S.warn.emptyToken, { token: w.token });
      return S.warn.emptyName;
    }
    function renderRename() {
      var plan = names();
      $('me-rn').innerHTML = items.map(function (it, i) {
        var p = plan[i];
        var notes = p.warnings.map(function (w) { return '<div class="me-w">' + esc(warnText(w)) + '</div>'; }).join('');
        if (p.duplicate) notes += '<div class="me-w">' + esc(fmt(S.warn.duplicate, { name: p.newName })) + '</div>';
        return '<tr><td class="me-fn">' + esc(it.name) + '</td><td class="me-fn"><span class="' + (p.changed ? 'a' : '') + '" style="' + (p.changed ? 'color:var(--acc2)' : '') + '">' + esc(p.newName) + '</span>' + notes + '</td></tr>';
      }).join('');
      return plan;
    }
    function renderPreview(plan) {
      var html = items.map(function (it, i) {
        var rows = [];
        core.TAG_KEYS.forEach(function (k) {
          if (it.fmt === 'wav' && k === 'albumArtist') return;
          var a = (it.orig[k] || '').trim(), b = (it.tags[k] || '').trim();
          if (a !== b) rows.push([S.cols[k], a, b]);
        });
        if (it.fmt === 'mp3' && it.cover !== undefined) {
          var was = it.hadCover ? S.coverFrom : S.empty;
          var now = it.cover === null ? S.coverRemoved : S.coverNew;
          if (!(it.cover === null && !it.hadCover)) rows.push([S.cols.cover, was, now]);
        }
        if (plan[i].newName !== it.name) rows.push([S.fileName, it.name, plan[i].newName]);
        var body = rows.length ? '<table><thead><tr><th>' + esc(S.field) + '</th><th>' + esc(S.before) + '</th><th>' + esc(S.after) + '</th></tr></thead><tbody>' +
          rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1] || S.empty) + '</td><td class="a">' + esc(r[2] || S.empty) + '</td></tr>'; }).join('') + '</tbody></table>'
          : '<p class="me-mute" style="margin:0">' + esc(S.noChanges) + '</p>';
        var w = [], inf = it.info;
        if (it.fmt === 'mp3') {
          if (inf.id3Version && inf.id3Version !== '2.3') w.push(fmt(S.warn.v24, { v: inf.id3Version.slice(2) }));
          if (inf.dropped.length) w.push(fmt(S.warn.dropped, { v: inf.id3Version.slice(2), ids: inf.dropped.join(', ') }));
          if (inf.hasV1) w.push(S.warn.v1);
          if (inf.extraId3Tags) w.push(fmt(S.warn.extra, { n: inf.extraId3Tags }));
          if (inf.unsupportedId3) w.push(S.warn.unsupportedId3);
          if (inf.warnings.indexOf('DATE_REDUCED') >= 0) w.push(S.warn.dateReduced);
        } else {
          if (inf.hasId3Chunk) w.push(S.warn.id3chunk);
          if (inf.warnings.indexOf('DATA_SIZE_BAD') >= 0) w.push(S.warn.wavUnbounded);
          if (it.tags.albumArtist) w.push(S.warn.wavNoAA);
        }
        return '<div class="me-pv"><h4>' + esc(it.name) + '</h4>' + body + w.map(function (t) { return '<p class="me-w">' + esc(t) + '</p>'; }).join('') + '</div>';
      }).join('');
      $('me-pv').innerHTML = html;
    }
    function renderLight() { renderPreview(renderRename()); }
    function renderAll() {
      $('me-main').hidden = !items.length;
      if (!items.length) return;
      renderTable();
      renderLight();
    }

    // ---- table events ----
    var tb = $('me-tb');
    tb.addEventListener('input', function (e) {
      var inp = e.target;
      if (!inp.dataset || !inp.dataset.k) return;
      var it = byId(inp.closest('tr').dataset.id);
      if (!it) return;
      it.tags[inp.dataset.k] = inp.value;
      var errs = core.validateTags(it.tags, it.fmt);
      if (errs[inp.dataset.k]) { inp.setAttribute('aria-invalid', 'true'); inp.title = S.errors[errs[inp.dataset.k]]; }
      else { inp.removeAttribute('aria-invalid'); inp.removeAttribute('title'); }
      renderLight();
    });
    tb.addEventListener('change', function (e) {
      var inp = e.target;
      if (!inp.hasAttribute || !inp.hasAttribute('data-cover')) return;
      var it = byId(inp.closest('tr').dataset.id);
      var file = inp.files[0];
      if (!it || !file) return;
      readImage(file).then(function (cv) {
        if (it.cover && it.cover.url) URL.revokeObjectURL(it.cover.url);
        it.cover = cv;
        renderAll();
      }, function (er) { showError(file.name, errMsg(er)); });
    });
    tb.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var tr = btn.closest('tr');
      var it = byId(tr.dataset.id);
      var idx = items.indexOf(it);
      var act = btn.dataset.act;
      if (act === 'up' && idx > 0) { items.splice(idx - 1, 0, items.splice(idx, 1)[0]); renderAll(); }
      else if (act === 'down' && idx < items.length - 1) { items.splice(idx + 1, 0, items.splice(idx, 1)[0]); renderAll(); }
      else if (act === 'rm') { releaseItem(it); items.splice(idx, 1); renderAll(); }
      else if (act === 'cvx') { if (it.cover && it.cover.url) URL.revokeObjectURL(it.cover.url); it.cover = null; renderAll(); }
      else if (act === 'dl') saveOne(it);
    });
    function releaseItem(it) {
      delete seenKeys[it.key];
      if (it.origCover) URL.revokeObjectURL(it.origCover.url);
      if (it.cover && it.cover.url) URL.revokeObjectURL(it.cover.url);
    }

    // ---- bulk tools ----
    $('me-ba').onclick = function () {
      var k = $('me-bf').value, v = $('me-bv').value;
      items.forEach(function (it) { if (!(it.fmt === 'wav' && k === 'albumArtist')) it.tags[k] = v; });
      renderAll();
    };
    $('me-bcb').onclick = function () { $('me-bcf').click(); };
    $('me-bcb').onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('me-bcf').click(); } };
    $('me-bcf').onchange = function () {
      var file = this.files[0];
      this.value = '';
      if (!file) return;
      readImage(file).then(function (cv) {
        items.forEach(function (it) {
          if (it.fmt !== 'mp3') return;
          if (it.cover && it.cover.url) URL.revokeObjectURL(it.cover.url);
          it.cover = { mime: cv.mime, data: cv.data, url: URL.createObjectURL(new Blob([cv.data], { type: cv.mime })) };
        });
        URL.revokeObjectURL(cv.url);
        renderAll();
      }, function (er) { showError(file.name, errMsg(er)); });
    };
    $('me-bcc').onclick = function () {
      items.forEach(function (it) { if (it.fmt === 'mp3') { if (it.cover && it.cover.url) URL.revokeObjectURL(it.cover.url); it.cover = null; } });
      renderAll();
    };
    $('me-na').onclick = function () {
      var start = parseInt($('me-ns').value, 10);
      if (isNaN(start) || start < 0) start = 1;
      var withTotal = $('me-nt').checked;
      items.forEach(function (it, i) { it.tags.track = String(start + i) + (withTotal ? '/' + items.length : ''); });
      renderAll();
    };
    $('me-reset').onclick = function () {
      items.forEach(function (it) {
        core.TAG_KEYS.forEach(function (k) { it.tags[k] = it.orig[k]; });
        if (it.cover && it.cover.url) URL.revokeObjectURL(it.cover.url);
        it.cover = undefined;
      });
      renderAll();
    };
    $('me-clear').onclick = function () {
      items.forEach(releaseItem);
      items = [];
      $('me-errors').innerHTML = '';
      setStatus('');
      renderAll();
    };
    $('me-pat').addEventListener('input', function () { pattern = this.value; renderLight(); });
    rootEl.querySelector('.me-tok').addEventListener('click', function (e) {
      var t = e.target.getAttribute && e.target.getAttribute('data-tok');
      if (!t) return;
      var inp = $('me-pat');
      inp.value += t;
      pattern = inp.value;
      renderLight();
    });

    // ---- saving ----
    function build(it, finalName) {
      var errs = core.validateTags(it.tags, it.fmt);
      var ek = Object.keys(errs)[0];
      if (ek) throw { code: errs[ek] };
      var cover = it.fmt === 'mp3' ? (it.cover === undefined ? undefined : it.cover === null ? null : { mime: it.cover.mime, data: it.cover.data }) : undefined;
      var res = core.writeAudio(it.bytes, it.fmt, it.tags, cover, { commentLang: commentLang });
      var type = it.fmt === 'mp3' ? 'audio/mpeg' : 'audio/wav';
      return new Blob([res.bytes], { type: type });
    }
    function triggerDownload(blob, name) {
      var a = document.createElement('a');
      var url = URL.createObjectURL(blob);
      a.href = url; a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 20000);
    }
    function track(n, format) {
      try { if (typeof window.gtag === 'function') window.gtag('event', 'tool_metadata_save', { files: n, format: format }); } catch (e) { /* ignore */ }
    }
    function saveOne(it) {
      var plan = names();
      var name = plan[items.indexOf(it)].newName;
      try {
        triggerDownload(build(it), name);
        setStatus(esc(fmt(S.savedN, { ok: 1 })));
        track(1, it.fmt);
      } catch (e) {
        setStatus('<span style="color:#f87171">' + esc(name) + ': ' + esc(errMsg(e)) + '</span>');
      }
    }
    function loadJSZip() {
      if (window.JSZip) return Promise.resolve(window.JSZip);
      return new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.src = '/tools/vendor/jszip.min.js';
        s.onload = function () { window.JSZip ? res(window.JSZip) : rej(new Error('jszip')); };
        s.onerror = function () { rej(new Error('jszip')); };
        document.head.appendChild(s);
      });
    }
    $('me-zip').onclick = function () {
      if (busy || !items.length) return;
      busy = true;
      var btn = $('me-zip');
      btn.disabled = true;
      var plan = names();
      var snapshot = items.slice();
      var failed = [], ok = 0, formats = {};
      loadJSZip().then(function (JSZip) {
        var zip = new JSZip();
        var chain = Promise.resolve();
        snapshot.forEach(function (it, i) {
          chain = chain.then(function () {
            setStatus(esc(fmt(S.saving, { i: i + 1, n: snapshot.length })));
            return tick().then(function () {
              try {
                zip.file(plan[i].newName, build(it), { binary: true });
                ok++; formats[it.fmt] = true;
              } catch (e) { failed.push({ name: it.name, msg: errMsg(e) }); }
            });
          });
        });
        return chain.then(function () {
          if (!ok) return;
          return zip.generateAsync({ type: 'blob', compression: 'STORE' }).then(function (blob) {
            triggerDownload(blob, 'suno-metadata-edited.zip');
            var f = Object.keys(formats);
            track(ok, f.length > 1 ? 'mixed' : f[0]);
          });
        });
      }).then(function () {
        var html = ok ? esc(fmt(S.savedN, { ok: ok })) : '';
        if (failed.length) html += ' <span style="color:#f87171">' + esc(fmt(S.failedN, { bad: failed.length })) + '</span><ul>' +
          failed.map(function (f) { return '<li>' + esc(f.name) + ' — ' + esc(f.msg) + '</li>'; }).join('') + '</ul>';
        setStatus(html);
      }, function () {
        setStatus('<span style="color:#f87171">' + esc(S.zipFail) + '</span>');
      }).then(function () { busy = false; btn.disabled = false; });
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI);
  else initUI();
})(typeof window !== 'undefined' ? window : globalThis);
