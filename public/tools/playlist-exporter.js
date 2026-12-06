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

  var XT = {
    en: {
      stTracks: 'Tracks', stTotal: 'Total duration', stCreators: 'Creators',
      cols: 'Columns', sort: 'Sort', export: 'Export', copyShort: 'Copy Markdown', csv: 'CSV', tsv: 'TSV', json: 'JSON',
      colsAll: 'All', colsReset: 'Reset', tableLabel: 'Playlist preview', showing: 'Showing first ', of: ' of ',
    },
    ko: {
      stTracks: '곡 수', stTotal: '총 재생 시간', stCreators: '제작자',
      cols: '열', sort: '정렬', export: '내보내기', copyShort: '마크다운 복사', csv: 'CSV', tsv: 'TSV', json: 'JSON',
      colsAll: '전체', colsReset: '기본값', tableLabel: '플레이리스트 미리보기', showing: '', of: ' / ',
    },
    ja: {
      stTracks: '曲数', stTotal: '合計再生時間', stCreators: '作成者',
      cols: '列', sort: '並び順', export: '書き出し', copyShort: 'Markdownコピー', csv: 'CSV', tsv: 'TSV', json: 'JSON',
      colsAll: 'すべて', colsReset: '初期値', tableLabel: 'プレイリストのプレビュー', showing: '', of: ' / ',
    },
  };

  var CSS = [
    '.pe-panel-body [hidden]{display:none!important}',
    '.pe-form{display:flex;gap:8px}',
    '.pe-form .tk-input{padding:14px 16px;font-size:15px;border-radius:12px}',
    '.pe-form .tk-btn{padding:0 24px;border-radius:12px;font-size:15px}',
    '.pe-form .tk-btn:disabled{cursor:wait}',
    '.pe-panel-body{display:flex;flex-direction:column;gap:14px}',
    '.pe-stats{margin-top:2px}',
    '.pe-ghost .tk-table td{padding:12px 10px}',
    '.pe-bar{display:block;height:9px;border-radius:5px;background:var(--tk-line);max-width:100%}',
    '.pe-ghost{pointer-events:none;user-select:none}',
    '.pe-ghost .tk-scroll{opacity:.8;-webkit-mask-image:linear-gradient(#000 40%,transparent);mask-image:linear-gradient(#000 40%,transparent)}',
    '.pe-ghost .tk-table th{color:var(--text-mute)}',
    '.pe-bar-toolbar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between}',
    '.pe-left{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
    '.pe-pop{position:relative}',
    '.pe-pop-btn{gap:6px}',
    '.pe-pop-btn .pe-count{padding:1px 7px;border-radius:99px;background:rgba(139,92,246,.2);color:var(--acc1);font-size:12px}',
    '.pe-pop-btn::after{content:"";width:6px;height:6px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg) translateY(-2px);margin-left:2px}',
    '.pe-pop-menu{position:absolute;z-index:20;top:calc(100% + 6px);left:0;width:300px;max-width:calc(100vw - 56px);padding:10px;border-radius:12px;background:var(--tk-panel-2);border:1px solid var(--tk-line-2);box-shadow:0 18px 50px rgba(0,0,0,.55)}',
    '.pe-pop-menu[hidden]{display:none}',
    '.pe-pop-grid{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px}',
    '.pe-check{display:flex;align-items:center;gap:8px;padding:6px 6px;border-radius:7px;font-size:13px;color:var(--text-soft);cursor:pointer}',
    '.pe-check:hover{background:var(--tk-panel)}',
    '.pe-check input{accent-color:#8b5cf6;width:15px;height:15px;margin:0}',
    '.pe-pop-foot{display:flex;gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid var(--tk-line)}',
    '.pe-sortwrap{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--text-mute)}',
    '.tk-panel .pe-sortwrap select{padding:7px 10px;font-size:13px;border-radius:8px}',
    '.pe-seg{display:inline-flex;border-radius:9px;overflow:hidden;box-shadow:inset 0 0 0 1px var(--tk-line-2)}',
    '.pe-seg .tk-btn{border-radius:0;box-shadow:none;padding:8px 14px;font-size:13px}',
    '.pe-seg .tk-btn-ghost{background:var(--tk-panel-2)}',
    '.pe-seg .tk-btn-ghost:hover{background:#1c1c2e;box-shadow:none;color:#fff}',
    '.pe-seg .tk-btn+.tk-btn{border-left:1px solid var(--tk-line-2)}',
    '.pe-seg .tk-btn svg{width:14px;height:14px}',
    '.pe-table-scroll{max-height:440px;overflow:auto}',
    '.pe-table-scroll .tk-table{min-width:760px}',
    '.pe-table-scroll .tk-table th{position:sticky;top:0;z-index:1;background:#181826;color:var(--text-soft);white-space:nowrap;box-shadow:0 1px 0 var(--tk-line)}',
    '.pe-table-scroll .tk-table td{color:var(--text-soft);max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.pe-table-scroll .tk-table td:first-child,.pe-ghost .tk-table td:first-child{color:var(--text-mute);font-variant-numeric:tabular-nums}',
    '.pe-table-scroll .tk-table td:nth-child(2){color:#fff;font-weight:600}',
    '.pe-table-scroll .tk-table tbody tr:hover td{background:rgba(139,92,246,.06)}',
    '.pe-toast{font-size:13px;color:#34d399;min-height:0}',
    '.pe-toast:empty{display:none}',
    '.pe-toast.is-err{color:#f87171}',
    '@media (max-width:640px){.tk-stats.pe-stats{grid-template-columns:repeat(3,1fr);gap:8px}.pe-stats .tk-stat{padding:10px}.pe-stats .tk-stat-label{font-size:10.5px;letter-spacing:.02em}.pe-stats .tk-stat-value{font-size:16px}.pe-sortwrap{flex:1;min-width:0}.tk-panel .pe-sortwrap select{flex:1;min-width:0}.pe-form{flex-direction:column}.pe-form .tk-btn{padding:14px}.pe-bar-toolbar{flex-direction:column;align-items:stretch}.pe-seg{width:100%}.pe-seg .tk-btn{flex:1;padding:9px 6px}.pe-left{justify-content:space-between}.pe-pop-menu{left:0}.pe-table-scroll{max-height:380px}}',
  ].join('\n');

  function initUi() {
    var host = document.getElementById('pe-root');
    if (!host || host.getAttribute('data-pe-init')) return;
    host.setAttribute('data-pe-init', '1');
    var lang = (document.documentElement.lang || 'en').slice(0, 2);
    var T = STR[lang] || STR.en;
    var X = XT[lang] || XT.en;
    var state = { songs: [], id: '', order: 'playlist', busy: false };

    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    function el(tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    }

    var body = el('div', 'pe-panel-body');

    // Input row
    var form = el('div', 'pe-form');
    var input = el('input', 'tk-input');
    input.id = 'pe-url';
    input.type = 'text';
    input.placeholder = T.placeholder;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', T.inputLabel);
    var loadBtn = el('button', 'tk-btn', T.load);
    loadBtn.type = 'button';
    form.appendChild(input);
    form.appendChild(loadBtn);

    var errBox = el('div', 'tk-note is-error', '');
    errBox.setAttribute('role', 'alert');
    errBox.hidden = true;
    var loadingBox = el('div', 'tk-muted', '');
    loadingBox.setAttribute('role', 'status');
    loadingBox.setAttribute('aria-live', 'polite');
    loadingBox.hidden = true;

    // Ghost (empty state)
    var ghost = el('div', 'pe-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    function statsEl(vals, ghostMode) {
      var s = el('div', 'tk-stats pe-stats' + (ghostMode ? ' is-ghost' : ''));
      [[X.stTracks, vals[0]], [X.stTotal, vals[1]], [X.stCreators, vals[2]]].forEach(function (p) {
        var t = el('div', 'tk-stat');
        t.appendChild(el('div', 'tk-stat-label', p[0]));
        t.appendChild(el('div', 'tk-stat-value', p[1]));
        s.appendChild(t);
      });
      return s;
    }
    ghost.appendChild(statsEl(['—', '—', '—'], true));
    var gs = el('div', 'tk-scroll');
    gs.style.marginTop = '10px';
    var gt = el('table', 'tk-table');
    var gh = el('tr');
    [T.colNo, T.colTitle, T.colCreator, T.colCreated, T.colDuration, T.colStyle, T.colModel, T.colPlays, T.colLikes].forEach(function (h) { gh.appendChild(el('th', null, h)); });
    var gth = el('thead'); gth.appendChild(gh); gt.appendChild(gth);
    var gtb = el('tbody');
    var widths = [[14, 120, 70, 70, 30, 100, 24, 28, 24], [14, 90, 60, 70, 30, 120, 24, 36, 20], [14, 140, 80, 70, 30, 80, 24, 24, 28]];
    widths.forEach(function (ws, i) {
      var tr = el('tr');
      ws.forEach(function (w, j) {
        var td = el('td');
        var b = el('span', 'pe-bar');
        b.style.width = w + 'px';
        td.appendChild(j === 0 ? el('span', null, String(i + 1)) : b);
        tr.appendChild(td);
      });
      gtb.appendChild(tr);
    });
    gt.appendChild(gtb);
    gs.appendChild(gt);
    ghost.appendChild(gs);

    // Result
    var result = el('div', 'pe-result');
    result.hidden = true;
    result.style.display = 'none';
    var statsHost = el('div');
    var toolbar = el('div', 'pe-bar-toolbar');
    var left = el('div', 'pe-left');

    // column popover
    var pop = el('div', 'pe-pop');
    var popBtn = el('button', 'tk-btn tk-btn-sm tk-btn-ghost pe-pop-btn');
    popBtn.type = 'button';
    popBtn.setAttribute('aria-haspopup', 'true');
    popBtn.setAttribute('aria-expanded', 'false');
    var popLabel = el('span', null, X.cols);
    var popCount = el('span', 'pe-count', '');
    popBtn.appendChild(popLabel);
    popBtn.appendChild(popCount);
    var popMenu = el('div', 'pe-pop-menu');
    popMenu.hidden = true;
    popMenu.setAttribute('role', 'group');
    popMenu.setAttribute('aria-label', T.columnsTitle);
    var grid = el('div', 'pe-pop-grid');
    var checks = {};
    COLUMNS.forEach(function (c) {
      var lab = el('label', 'pe-check');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = c.on;
      cb.value = c.key;
      checks[c.key] = cb;
      cb.addEventListener('change', updateCount);
      lab.appendChild(cb);
      lab.appendChild(el('span', null, T.colLabels[c.key]));
      grid.appendChild(lab);
    });
    var foot = el('div', 'pe-pop-foot');
    var allBtn = el('button', 'tk-btn tk-btn-sm tk-btn-ghost', X.colsAll);
    allBtn.type = 'button';
    var resetBtn = el('button', 'tk-btn tk-btn-sm tk-btn-ghost', X.colsReset);
    resetBtn.type = 'button';
    foot.appendChild(allBtn);
    foot.appendChild(resetBtn);
    popMenu.appendChild(grid);
    popMenu.appendChild(foot);
    pop.appendChild(popBtn);
    pop.appendChild(popMenu);

    function updateCount() {
      var n = COLUMNS.filter(function (c) { return checks[c.key].checked; }).length;
      popCount.textContent = n + '/' + COLUMNS.length;
    }
    function setPop(open) {
      popMenu.hidden = !open;
      popBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    popBtn.addEventListener('click', function (e) { e.stopPropagation(); setPop(popMenu.hidden); });
    popMenu.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { setPop(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !popMenu.hidden) { setPop(false); popBtn.focus(); } });
    allBtn.addEventListener('click', function () { COLUMNS.forEach(function (c) { checks[c.key].checked = true; }); updateCount(); });
    resetBtn.addEventListener('click', function () { COLUMNS.forEach(function (c) { checks[c.key].checked = c.on; }); updateCount(); });
    updateCount();

    // sort
    var sortWrap = el('label', 'pe-sortwrap');
    sortWrap.appendChild(el('span', null, X.sort));
    var sortSel = document.createElement('select');
    sortSel.id = 'pe-sort';
    [['playlist', T.sortPlaylist], ['created', T.sortCreated], ['title', T.sortTitle]].forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0];
      op.textContent = o[1];
      sortSel.appendChild(op);
    });
    sortWrap.appendChild(sortSel);
    left.appendChild(pop);
    left.appendChild(sortWrap);

    // export segmented group
    var seg = el('div', 'pe-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', X.export);
    var btns = {};
    [['csv', X.csv + ' ↓', T.dlCsv], ['tsv', X.tsv, T.dlTsv], ['json', X.json, T.dlJson], ['markdown', X.copyShort, T.copyMd]].forEach(function (f) {
      var b = el('button', 'tk-btn tk-btn-sm' + (f[0] === 'csv' ? '' : ' tk-btn-ghost'), f[1]);
      b.type = 'button';
      b.title = f[2];
      b.setAttribute('aria-label', f[2]);
      b.addEventListener('click', function () { exportAs(f[0]); });
      btns[f[0]] = b;
      seg.appendChild(b);
    });
    toolbar.appendChild(left);
    toolbar.appendChild(seg);

    var toast = el('div', 'pe-toast');
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    var tableWrap = el('div', 'tk-scroll pe-table-scroll');
    tableWrap.setAttribute('role', 'region');
    tableWrap.setAttribute('aria-label', X.tableLabel);
    tableWrap.tabIndex = 0;

    result.appendChild(statsHost);
    result.appendChild(toolbar);
    result.appendChild(toast);
    result.appendChild(tableWrap);

    body.appendChild(form);
    body.appendChild(errBox);
    body.appendChild(loadingBox);
    body.appendChild(ghost);
    body.appendChild(result);
    host.appendChild(body);

    function setStatus(msg, isError) {
      errBox.hidden = !(msg && isError);
      errBox.textContent = isError ? msg || '' : '';
      loadingBox.hidden = !(msg && !isError);
      loadingBox.textContent = !isError ? msg || '' : '';
    }
    function say(msg, isErr) {
      toast.textContent = msg || '';
      toast.className = 'pe-toast' + (isErr ? ' is-err' : '');
    }

    function renderPreview() {
      var rows = sortSongs(state.songs, state.order);
      var total = totalSeconds(state.songs);
      var creators = {};
      state.songs.forEach(function (s) { if (s.creator) creators[s.creator] = 1; });
      statsHost.textContent = '';
      statsHost.appendChild(statsEl([String(state.songs.length), total > 0 ? formatTotal(total) : '—', String(Object.keys(creators).length || '—')], false));
      statsHost.firstChild.style.marginBottom = '14px';
      var table = el('table', 'tk-table');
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
        [s.no, s.title, s.creator, String(s.createdAt || '').slice(0, 10), formatDuration(s.duration), s.tags, s.model, s.plays, s.likes].forEach(function (v, i) {
          var td = el('td', null, v === '' || v == null ? '' : String(v));
          if (i === 1 || i === 5) td.title = td.textContent;
          tr.appendChild(td);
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
      if (!cols.length) { say(T.noColumns, true); return; }
      var f = FORMATS[format];
      var text = f.build(sortSongs(state.songs, state.order), cols);
      if (format === 'markdown') {
        copyText(text).then(function () {
          say(T.copied, false);
          track(format);
        }, function () {
          say(T.copyFail, true);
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
      say('', false);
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
      result.style.display = 'none';
      say('', false);
      setStatus('', false);
      if (!parsed.id) { fail(parsed.error); return; }
      state.busy = true;
      loadBtn.disabled = true;
      loadBtn.textContent = T.loading;
      var pid = parsed.id;
      var songs = [];

      function fetchPage(page) {
        setStatus(T.loadingPages + page, false);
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
        setStatus('', false);
        renderPreview();
        ghost.hidden = true;
        ghost.style.display = 'none';
        result.hidden = false;
        result.style.display = '';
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
