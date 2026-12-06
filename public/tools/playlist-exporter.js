/*
 * SunoDown Playlist Exporter — shared code for /tools/playlist-exporter (en/ko/ja).
 * Fetches public playlist metadata through the same-origin /api/playlist proxy,
 * then builds CSV / TSV / JSON / Markdown locally in the browser.
 *
 * The parser, clip mapping, CSV escaping, BOM and formula-injection guard are kept
 * identical to src/dlUtils.js, src/components/Downloader.jsx and
 * src/components/SongList.jsx so the home page and this tool produce the same CSV.
 *
 * Layout:
 *   1. Pure helpers (exported via module.exports for node tests)
 *   2. UI strings (dictionary keyed by <html lang>)
 *   3. DOM UI (only runs when `document` exists)
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Pure helpers
  // ---------------------------------------------------------------------------

  var UUID_RE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

  // Returns { id } or { error: 'invalid' | 'song' }
  function parsePlaylistInput(raw) {
    var s = String(raw || '').trim();
    if (!s) return { error: 'invalid' };
    var m = s.match(UUID_RE);
    if (!m) return { error: 'invalid' };
    // Single-song links are not playlists
    if (/suno\.com\/(song|s)\//i.test(s) || /\/song\/[0-9a-f-]{36}/i.test(s)) return { error: 'song' };
    return { id: m[1] };
  }

  function classifyPlaylistStatus(status) {
    if (status === 429) return 'rate_limit';
    if (status === 401 || status === 403) return 'private';
    if (status === 404 || status === 400 || status === 422) return 'not_found';
    return 'server';
  }

  // Same field mapping as Downloader.jsx. `index` = number of songs already collected.
  function mapClip(c, index) {
    var cl = c.clip || c;
    var md = cl.metadata || {};
    var dur = md.duration != null ? md.duration : cl.duration;
    var plays = cl.play_count;
    var likes = cl.upvote_count;
    return {
      id: cl.id,
      title: cl.title || cl.display_name || 'Track ' + (index + 1),
      img: cl.image_url || null,
      audioUrl: cl.audio_url || null,
      creator: cl.display_name || cl.handle || '',
      createdAt: cl.created_at || '',
      duration: dur != null ? dur : '',
      tags: md.tags || '',
      model: cl.major_model_version || cl.model_name || '',
      lyrics: md.prompt || '',
      plays: plays != null ? plays : '',
      likes: likes != null ? likes : '',
      videoUrl: cl.video_url || '',
    };
  }

  function formatDuration(sec) {
    var n = Number(sec);
    if (sec === '' || sec === null || sec === undefined || !isFinite(n) || n < 0) return '';
    var total = Math.round(n);
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
  }

  function durSec(s) {
    return s.duration === '' || s.duration == null || !isFinite(Number(s.duration)) ? '' : Math.round(Number(s.duration) * 10) / 10;
  }

  // Column order and CSV headers match SongList.jsx (Lyrics sits before Audio URL).
  // `on` = default selection. `json` = key used by the JSON export.
  var COLUMNS = [
    { key: 'no', head: 'No', json: 'no', on: true, get: function (s, i) { return s.no != null ? s.no : i + 1; } },
    { key: 'title', head: 'Title', json: 'title', on: true, get: function (s) { return s.title; } },
    { key: 'id', head: 'Song ID', json: 'id', on: true, get: function (s) { return s.id; } },
    { key: 'url', head: 'Song URL', json: 'songUrl', on: true, get: function (s) { return 'https://suno.com/song/' + s.id; } },
    { key: 'creator', head: 'Creator', json: 'creator', on: true, get: function (s) { return s.creator; } },
    { key: 'created', head: 'Created At', json: 'createdAt', on: true, get: function (s) { return s.createdAt; } },
    { key: 'durSec', head: 'Duration (sec)', json: 'durationSec', on: true, get: durSec, jsonGet: function (s) { return s.duration; } },
    { key: 'durFmt', head: 'Duration (m:ss)', json: 'durationMmss', on: true, get: function (s) { return formatDuration(s.duration); } },
    { key: 'tags', head: 'Style/Tags', json: 'tags', on: true, get: function (s) { return s.tags; } },
    { key: 'model', head: 'Model', json: 'model', on: true, get: function (s) { return s.model; } },
    { key: 'plays', head: 'Plays', json: 'plays', on: true, get: function (s) { return s.plays; } },
    { key: 'likes', head: 'Likes', json: 'likes', on: true, get: function (s) { return s.likes; } },
    { key: 'lyrics', head: 'Lyrics', json: 'lyrics', on: false, get: function (s) { return s.lyrics; } },
    { key: 'audio', head: 'Audio URL', json: 'audioUrl', on: true, get: function (s) { return s.audioUrl || ''; } },
    { key: 'video', head: 'Video URL', json: 'videoUrl', on: false, get: function (s) { return s.videoUrl || ''; } },
  ];

  function pickColumns(keys) {
    return COLUMNS.filter(function (c) { return keys.indexOf(c.key) !== -1; });
  }

  function defaultKeys() {
    return COLUMNS.filter(function (c) { return c.on; }).map(function (c) { return c.key; });
  }

  // CSV/TSV cell: formula-injection guard (leading = + - @ tab CR gets a ' prefix), then quote if needed.
  function delimCell(v, delim) {
    var str = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(str)) str = "'" + str;
    var needsQuote = str.indexOf(delim) !== -1 || /["\r\n]/.test(str);
    return needsQuote ? '"' + str.replace(/"/g, '""') + '"' : str;
  }

  function tableRows(songs, cols) {
    return songs.map(function (s, i) { return cols.map(function (c) { return c.get(s, i); }); });
  }

  function buildDelimited(songs, cols, delim) {
    var head = cols.map(function (c) { return c.head; });
    var lines = [head].concat(tableRows(songs, cols)).map(function (r) {
      return r.map(function (v) { return delimCell(v, delim); }).join(delim);
    });
    return '﻿' + lines.join('\r\n') + '\r\n';
  }

  function buildCsv(songs, cols) { return buildDelimited(songs, cols, ','); }
  function buildTsv(songs, cols) { return buildDelimited(songs, cols, '\t'); }

  function buildJson(songs, cols) {
    return JSON.stringify(songs.map(function (s, i) {
      var o = {};
      cols.forEach(function (c) { o[c.json] = c.jsonGet ? c.jsonGet(s, i) : c.get(s, i); });
      return o;
    }), null, 2);
  }

  function mdCell(v) {
    var str = v === null || v === undefined ? '' : String(v);
    return str.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
  }

  function buildMarkdown(songs, cols) {
    var head = '| ' + cols.map(function (c) { return mdCell(c.head); }).join(' | ') + ' |';
    var sep = '| ' + cols.map(function () { return '---'; }).join(' | ') + ' |';
    var rows = tableRows(songs, cols).map(function (r) {
      return '| ' + r.map(mdCell).join(' | ') + ' |';
    });
    return [head, sep].concat(rows).join('\n') + '\n';
  }

  // order: 'playlist' | 'created' | 'title'. Returns a new array; `no` keeps the playlist position.
  function sortSongs(songs, order) {
    var arr = songs.slice();
    if (order === 'created') {
      arr.sort(function (a, b) {
        var ta = Date.parse(a.createdAt), tb = Date.parse(b.createdAt);
        var na = isNaN(ta), nb = isNaN(tb);
        if (na && nb) return a.no - b.no;
        if (na) return 1;
        if (nb) return -1;
        return ta - tb || a.no - b.no;
      });
    } else if (order === 'title') {
      arr.sort(function (a, b) {
        return String(a.title).localeCompare(String(b.title), undefined, { sensitivity: 'base', numeric: true }) || a.no - b.no;
      });
    }
    return arr;
  }

  function totalSeconds(songs) {
    return songs.reduce(function (sum, s) {
      var n = Number(s.duration);
      return s.duration === '' || s.duration == null || !isFinite(n) || n < 0 ? sum : sum + n;
    }, 0);
  }

  function formatTotal(sec) {
    var total = Math.round(sec);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    return h > 0 ? h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') : m + ':' + String(s).padStart(2, '0');
  }

  var FORMATS = {
    csv: { ext: 'csv', mime: 'text/csv;charset=utf-8', build: buildCsv },
    tsv: { ext: 'tsv', mime: 'text/tab-separated-values;charset=utf-8', build: buildTsv },
    json: { ext: 'json', mime: 'application/json;charset=utf-8', build: buildJson },
    markdown: { ext: 'md', mime: 'text/markdown;charset=utf-8', build: buildMarkdown },
  };

  var api = {
    parsePlaylistInput: parsePlaylistInput,
    classifyPlaylistStatus: classifyPlaylistStatus,
    mapClip: mapClip,
    formatDuration: formatDuration,
    COLUMNS: COLUMNS,
    pickColumns: pickColumns,
    defaultKeys: defaultKeys,
    delimCell: delimCell,
    buildCsv: buildCsv,
    buildTsv: buildTsv,
    buildJson: buildJson,
    buildMarkdown: buildMarkdown,
    sortSongs: sortSongs,
    totalSeconds: totalSeconds,
    formatTotal: formatTotal,
    FORMATS: FORMATS,
  };

  // ---------------------------------------------------------------------------
  // 2. UI strings
  // ---------------------------------------------------------------------------

  var STR = {
    en: {
      privacy: 'Public playlists only. The playlist ID goes through our server proxy to Suno; the export itself is built in your browser and nothing is stored.',
      inputLabel: 'Suno playlist URL or ID',
      placeholder: 'https://suno.com/playlist/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
      load: 'Load playlist',
      loading: 'Loading…',
      loadingPages: 'Loading page ',
      errInvalid: 'Enter a Suno playlist URL (suno.com/playlist/…) or a playlist ID.',
      errSong: 'That looks like a single song link. Paste a playlist URL instead.',
      errNotFound: 'Playlist not found. Check the URL or ID.',
      errPrivate: 'This playlist is private or restricted. Only public playlists can be exported.',
      errRate: 'Suno is rate-limiting requests right now. Wait a minute and try again.',
      errServer: 'Could not read the playlist from Suno (server error). Try again later.',
      errNetwork: 'Network error. Check your connection and try again.',
      errEmpty: 'No tracks were found in this playlist.',
      tracks: 'tracks',
      totalDuration: 'Total duration',
      previewTitle: 'Preview',
      colNo: 'No', colTitle: 'Title', colCreator: 'Creator', colCreated: 'Created', colDuration: 'Duration',
      colStyle: 'Style', colModel: 'Model', colPlays: 'Plays', colLikes: 'Likes',
      columnsTitle: 'Columns to export',
      sortLabel: 'Sort by',
      sortPlaylist: 'Playlist order',
      sortCreated: 'Created date (oldest first)',
      sortTitle: 'Title (A-Z)',
      dlCsv: 'Download CSV', dlTsv: 'Download TSV', dlJson: 'Download JSON', copyMd: 'Copy as Markdown table',
      copied: 'Copied to clipboard.',
      copyFail: 'Copy failed. Your browser blocked clipboard access.',
      noColumns: 'Select at least one column.',
      csvNote: 'The CSV starts with a UTF-8 BOM so Excel opens non-English titles correctly. Empty cells mean Suno did not provide that value.',
      colLabels: {
        no: 'No', title: 'Title', id: 'Song ID', url: 'Song URL', creator: 'Creator', created: 'Created At',
        durSec: 'Duration (sec)', durFmt: 'Duration (m:ss)', tags: 'Style/Tags', model: 'Model', plays: 'Plays',
        likes: 'Likes', lyrics: 'Lyrics / prompt', audio: 'Audio URL', video: 'Video URL',
      },
    },
    ko: {
      privacy: '공개 플레이리스트만 지원합니다. 플레이리스트 ID는 서버 프록시를 거쳐 Suno로 전달되며, 내보내기 파일은 브라우저에서 만들어지고 서버에 저장되지 않습니다.',
      inputLabel: 'Suno 플레이리스트 URL 또는 ID',
      placeholder: 'https://suno.com/playlist/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
      load: '플레이리스트 불러오기',
      loading: '불러오는 중…',
      loadingPages: '페이지 불러오는 중: ',
      errInvalid: 'Suno 플레이리스트 URL(suno.com/playlist/…) 또는 플레이리스트 ID를 입력하세요.',
      errSong: '단일 곡 링크로 보입니다. 플레이리스트 URL을 붙여넣어 주세요.',
      errNotFound: '플레이리스트를 찾을 수 없습니다. URL 또는 ID를 확인하세요.',
      errPrivate: '비공개이거나 접근이 제한된 플레이리스트입니다. 공개 플레이리스트만 내보낼 수 있습니다.',
      errRate: 'Suno가 요청을 제한하고 있습니다. 잠시 후 다시 시도하세요.',
      errServer: 'Suno에서 플레이리스트를 읽지 못했습니다(서버 오류). 잠시 후 다시 시도하세요.',
      errNetwork: '네트워크 오류입니다. 연결을 확인하고 다시 시도하세요.',
      errEmpty: '이 플레이리스트에서 곡을 찾지 못했습니다.',
      tracks: '곡',
      totalDuration: '총 재생 시간',
      previewTitle: '미리보기',
      colNo: '번호', colTitle: '제목', colCreator: '제작자', colCreated: '생성일', colDuration: '길이',
      colStyle: '스타일', colModel: '모델', colPlays: '재생', colLikes: '좋아요',
      columnsTitle: '내보낼 열',
      sortLabel: '정렬',
      sortPlaylist: '플레이리스트 순서',
      sortCreated: '생성일 (오래된 순)',
      sortTitle: '제목 (가나다순)',
      dlCsv: 'CSV 다운로드', dlTsv: 'TSV 다운로드', dlJson: 'JSON 다운로드', copyMd: '마크다운 표로 복사',
      copied: '클립보드에 복사했습니다.',
      copyFail: '복사에 실패했습니다. 브라우저가 클립보드 접근을 막았습니다.',
      noColumns: '열을 하나 이상 선택하세요.',
      csvNote: 'CSV는 UTF-8 BOM으로 시작하므로 엑셀에서 한글 제목이 깨지지 않고 열립니다. 빈 칸은 Suno가 해당 값을 제공하지 않았다는 뜻입니다.',
      colLabels: {
        no: '번호', title: '제목', id: '곡 ID', url: '곡 URL', creator: '제작자', created: '생성일시',
        durSec: '길이(초)', durFmt: '길이(분:초)', tags: '스타일/태그', model: '모델', plays: '재생 수',
        likes: '좋아요 수', lyrics: '가사 / 프롬프트', audio: '오디오 URL', video: '비디오 URL',
      },
    },
    ja: {
      privacy: '公開プレイリストのみ対応しています。プレイリストIDはサーバーのプロキシ経由でSunoに送られ、エクスポートファイルはブラウザ内で作成され、保存されません。',
      inputLabel: 'SunoプレイリストのURLまたはID',
      placeholder: 'https://suno.com/playlist/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
      load: 'プレイリストを読み込む',
      loading: '読み込み中…',
      loadingPages: 'ページを読み込み中: ',
      errInvalid: 'SunoプレイリストのURL(suno.com/playlist/…)またはプレイリストIDを入力してください。',
      errSong: '単曲のリンクのようです。プレイリストのURLを貼り付けてください。',
      errNotFound: 'プレイリストが見つかりません。URLまたはIDを確認してください。',
      errPrivate: '非公開またはアクセス制限のあるプレイリストです。公開プレイリストのみエクスポートできます。',
      errRate: 'Sunoがリクエストを制限しています。しばらくしてからもう一度お試しください。',
      errServer: 'Sunoからプレイリストを読み取れませんでした(サーバーエラー)。後でもう一度お試しください。',
      errNetwork: 'ネットワークエラーです。接続を確認して、もう一度お試しください。',
      errEmpty: 'このプレイリストに曲が見つかりませんでした。',
      tracks: '曲',
      totalDuration: '合計再生時間',
      previewTitle: 'プレビュー',
      colNo: 'No', colTitle: 'タイトル', colCreator: '作成者', colCreated: '作成日', colDuration: '長さ',
      colStyle: 'スタイル', colModel: 'モデル', colPlays: '再生', colLikes: 'いいね',
      columnsTitle: 'エクスポートする列',
      sortLabel: '並び順',
      sortPlaylist: 'プレイリスト順',
      sortCreated: '作成日(古い順)',
      sortTitle: 'タイトル(昇順)',
      dlCsv: 'CSVをダウンロード', dlTsv: 'TSVをダウンロード', dlJson: 'JSONをダウンロード', copyMd: 'Markdown表としてコピー',
      copied: 'クリップボードにコピーしました。',
      copyFail: 'コピーに失敗しました。ブラウザがクリップボードへのアクセスをブロックしました。',
      noColumns: '列を1つ以上選択してください。',
      csvNote: 'CSVはUTF-8のBOM付きなので、Excelで日本語タイトルも文字化けせずに開けます。空欄はSunoがその値を提供していないことを意味します。',
      colLabels: {
        no: 'No', title: 'タイトル', id: '曲ID', url: '曲URL', creator: '作成者', created: '作成日時',
        durSec: '長さ(秒)', durFmt: '長さ(分:秒)', tags: 'スタイル/タグ', model: 'モデル', plays: '再生数',
        likes: 'いいね数', lyrics: '歌詞 / プロンプト', audio: '音声URL', video: '動画URL',
      },
    },
  };

  // ---------------------------------------------------------------------------
  // 3. DOM UI
  // ---------------------------------------------------------------------------

  function initUi() {
    var host = document.getElementById('pe-root');
    if (!host) return;
    var lang = (document.documentElement.lang || 'en').slice(0, 2);
    var T = STR[lang] || STR.en;
    var state = { songs: [], id: '', order: 'playlist', busy: false };

    function el(tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    }

    var wrap = el('div', 'pe-tool');
    wrap.appendChild(el('p', 'pe-privacy', T.privacy));

    var label = el('label', 'pe-label', T.inputLabel);
    label.setAttribute('for', 'pe-url');
    var row = el('div', 'pe-row');
    var input = el('input', 'pe-input');
    input.id = 'pe-url';
    input.type = 'text';
    input.placeholder = T.placeholder;
    input.autocomplete = 'off';
    input.spellcheck = false;
    var loadBtn = el('button', 'pe-btn pe-btn-main', T.load);
    loadBtn.type = 'button';
    row.appendChild(input);
    row.appendChild(loadBtn);
    var status = el('p', 'pe-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    var result = el('div', 'pe-result');
    result.hidden = true;

    wrap.appendChild(label);
    wrap.appendChild(row);
    wrap.appendChild(status);
    wrap.appendChild(result);
    host.appendChild(wrap);

    function setStatus(msg, isError) {
      status.textContent = msg || '';
      status.className = 'pe-status' + (isError ? ' pe-err' : '');
    }

    // Column chooser
    var colBox = el('fieldset', 'pe-cols');
    colBox.appendChild(el('legend', null, T.columnsTitle));
    var checks = {};
    COLUMNS.forEach(function (c) {
      var lab = el('label', 'pe-check');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = c.on;
      cb.value = c.key;
      checks[c.key] = cb;
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(' ' + T.colLabels[c.key]));
      colBox.appendChild(lab);
    });

    var sortRow = el('div', 'pe-sort');
    var sortLab = el('label', null, T.sortLabel + ' ');
    sortLab.setAttribute('for', 'pe-sort');
    var sortSel = document.createElement('select');
    sortSel.id = 'pe-sort';
    sortSel.className = 'pe-select';
    [['playlist', T.sortPlaylist], ['created', T.sortCreated], ['title', T.sortTitle]].forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0];
      op.textContent = o[1];
      sortSel.appendChild(op);
    });
    sortRow.appendChild(sortLab);
    sortRow.appendChild(sortSel);

    var summary = el('p', 'pe-summary');
    var tableWrap = el('div', 'pe-table-wrap');
    var actions = el('div', 'pe-actions');
    var btns = {};
    [['csv', T.dlCsv], ['tsv', T.dlTsv], ['json', T.dlJson], ['markdown', T.copyMd]].forEach(function (f) {
      var b = el('button', 'pe-btn' + (f[0] === 'csv' ? ' pe-btn-main' : ''), f[1]);
      b.type = 'button';
      b.addEventListener('click', function () { exportAs(f[0]); });
      btns[f[0]] = b;
      actions.appendChild(b);
    });
    var actionMsg = el('p', 'pe-status');
    actionMsg.setAttribute('role', 'status');
    actionMsg.setAttribute('aria-live', 'polite');
    var note = el('p', 'pe-note', T.csvNote);

    result.appendChild(summary);
    result.appendChild(el('h3', null, T.previewTitle));
    result.appendChild(tableWrap);
    result.appendChild(colBox);
    result.appendChild(sortRow);
    result.appendChild(actions);
    result.appendChild(actionMsg);
    result.appendChild(note);

    function renderPreview() {
      var rows = sortSongs(state.songs, state.order);
      var total = totalSeconds(state.songs);
      summary.textContent = state.songs.length + ' ' + T.tracks + (total > 0 ? ' · ' + T.totalDuration + ' ' + formatTotal(total) : '');
      var table = el('table', 'pe-table');
      var thead = el('thead');
      var hr = el('tr');
      [T.colNo, T.colTitle, T.colCreator, T.colCreated, T.colDuration, T.colStyle, T.colModel, T.colPlays, T.colLikes].forEach(function (h) {
        hr.appendChild(el('th', null, h));
      });
      thead.appendChild(hr);
      table.appendChild(thead);
      var tbody = el('tbody');
      rows.forEach(function (s) {
        var tr = el('tr');
        [s.no, s.title, s.creator, String(s.createdAt || '').slice(0, 10), formatDuration(s.duration), s.tags, s.model, s.plays, s.likes].forEach(function (v) {
          tr.appendChild(el('td', null, v === '' || v == null ? '' : String(v)));
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tableWrap.textContent = '';
      tableWrap.appendChild(table);
    }

    sortSel.addEventListener('change', function () {
      state.order = sortSel.value;
      renderPreview();
    });

    function selectedColumns() {
      return COLUMNS.filter(function (c) { return checks[c.key].checked; });
    }

    function track(format) {
      try {
        if (typeof root.gtag === 'function') root.gtag('event', 'playlist_export', { format: format, tracks: state.songs.length, source: 'tool_page' });
      } catch (e) { /* analytics must never break the tool */ }
    }

    function copyText(text) {
      if (root.navigator && navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
      return new Promise(function (resolve, reject) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('copy'));
      });
    }

    function exportAs(format) {
      var cols = selectedColumns();
      if (!cols.length) { actionMsg.textContent = T.noColumns; actionMsg.className = 'pe-status pe-err'; return; }
      var f = FORMATS[format];
      var text = f.build(sortSongs(state.songs, state.order), cols);
      if (format === 'markdown') {
        copyText(text).then(function () {
          actionMsg.textContent = T.copied;
          actionMsg.className = 'pe-status';
          track(format);
        }, function () {
          actionMsg.textContent = T.copyFail;
          actionMsg.className = 'pe-status pe-err';
        });
        return;
      }
      var blob = new Blob([text], { type: f.mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'suno-playlist-' + state.id + '.' + f.ext;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
      actionMsg.textContent = '';
      track(format);
    }

    var ERR_KEY = {
      invalid: 'errInvalid', song: 'errSong', not_found: 'errNotFound', 'private': 'errPrivate',
      rate_limit: 'errRate', server: 'errServer', network: 'errNetwork', empty: 'errEmpty',
    };

    function fail(type) {
      setStatus(T[ERR_KEY[type] || 'errNetwork'], true);
    }

    function load() {
      if (state.busy) return;
      var parsed = parsePlaylistInput(input.value);
      result.hidden = true;
      actionMsg.textContent = '';
      if (!parsed.id) { fail(parsed.error); return; }
      state.busy = true;
      loadBtn.disabled = true;
      loadBtn.textContent = T.loading;
      var pid = parsed.id;
      var songs = [];

      function fetchPage(page) {
        setStatus(T.loadingPages + page);
        return fetch('/api/playlist/' + pid + '?page=' + page).then(function (resp) {
          if (!resp.ok) { var e = new Error('HTTP ' + resp.status); e.peType = classifyPlaylistStatus(resp.status); throw e; }
          return resp.json();
        }).then(function (data) {
          var clips = data.playlist_clips || data.clips || [];
          if (!clips.length) return;
          clips.forEach(function (c) {
            var s = mapClip(c, songs.length);
            s.no = songs.length + 1;
            songs.push(s);
          });
          if (clips.length < 20 || page >= 200) return;
          return fetchPage(page + 1);
        });
      }

      fetchPage(1).then(function () {
        if (!songs.length) { fail('empty'); return; }
        state.songs = songs;
        state.id = pid;
        setStatus('');
        renderPreview();
        result.hidden = false;
      }, function (err) {
        fail(err && err.peType ? err.peType : 'network');
      }).then(function () {
        state.busy = false;
        loadBtn.disabled = false;
        loadBtn.textContent = T.load;
      });
    }

    loadBtn.addEventListener('click', load);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') load(); });
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PlaylistExporter = api;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUi);
    else initUi();
  }
})(typeof window !== 'undefined' ? window : globalThis);
