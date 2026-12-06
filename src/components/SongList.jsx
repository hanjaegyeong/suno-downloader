import { useState, useEffect, useRef } from 'react';
import { t } from '../i18n';
import { TrackError, errorType, classifyDownloadStatus } from '../dlUtils';
import { track } from '../analytics';

function Ico({ d }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const REASON_KEY = {
  network: 'rNetwork',
  unavailable: 'rUnavailable',
  timeout: 'rTimeout',
  cookie: 'rCookie',
  aborted: 'rAborted',
  pro: 'rPro',
};
const reasonText = (type) => t(REASON_KEY[type] || 'rNetwork');

function cdnUrl(id, fmt) {
  return `https://cdn1.suno.ai/${id}.${fmt}`;
}

function sanitize(title) {
  return title.replace(/[/\\?%*:|"<>]/g, '_');
}

function triggerBlobDownload(blob, filename) {
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(objUrl), 3000);
}

async function fetchTrackBlob(proxyUrl, signal) {
  const resp = await fetch(proxyUrl, { signal });
  if (!resp.ok) throw new TrackError(classifyDownloadStatus(resp.status), `HTTP ${resp.status}`);
  return resp.blob();
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
  });
}

const CSV_COLUMNS = ['No', 'Title', 'Song ID', 'Song URL', 'Creator', 'Created At', 'Duration (sec)', 'Duration (m:ss)', 'Style/Tags', 'Model', 'Plays', 'Likes'];

function csvCell(v) {
  let str = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function formatDuration(sec) {
  const n = Number(sec);
  if (sec === '' || sec === null || sec === undefined || !isFinite(n) || n < 0) return '';
  const total = Math.round(n);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function buildCsv(songs, includeLyrics) {
  const head = [...CSV_COLUMNS, ...(includeLyrics ? ['Lyrics'] : []), 'Audio URL'];
  const rows = songs.map((s, i) => {
    const dur = s.duration === '' || s.duration == null || !isFinite(Number(s.duration)) ? '' : Math.round(Number(s.duration) * 10) / 10;
    return [
      i + 1, s.title, s.id, `https://suno.com/song/${s.id}`, s.creator, s.createdAt,
      dur, formatDuration(s.duration), s.tags, s.model, s.plays, s.likes,
      ...(includeLyrics ? [s.lyrics] : []),
      s.audioUrl || '',
    ];
  });
  return '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

function buildJson(songs, includeLyrics) {
  return JSON.stringify(songs.map((s, i) => {
    const o = {
      no: i + 1, title: s.title, id: s.id, songUrl: `https://suno.com/song/${s.id}`,
      creator: s.creator, createdAt: s.createdAt, durationSec: s.duration,
      tags: s.tags, model: s.model, plays: s.plays, likes: s.likes,
    };
    if (includeLyrics) o.lyrics = s.lyrics;
    o.audioUrl = s.audioUrl || '';
    o.videoUrl = s.videoUrl || '';
    return o;
  }), null, 2);
}

class CookieExpiredError extends Error {
  constructor(msg) { super(msg); this.name = 'CookieExpiredError'; }
}

function clerkCookieHeaders() {
  const h = {};
  const cookie = localStorage.getItem('suno_clerk_cookie');
  if (cookie) h['x-clerk-cookie'] = cookie;
  const sessId = localStorage.getItem('suno_session_id');
  if (sessId) h['x-session-id'] = sessId;
  return h;
}

async function fetchWavBlob(clipId) {
  const convResp = await fetch(`/api/wav/convert/${clipId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...clerkCookieHeaders() },
  });
  if (convResp.status === 401) throw new CookieExpiredError(t('proCookieRequired'));
  if (convResp.status === 403) throw new TrackError('pro', t('wavProRequired'));
  if (!convResp.ok) throw new TrackError('network', `${t('wavConvertFail')} ${convResp.status}`);

  let consecutiveErrors = 0;
  let delay = 4000;
  while (true) {
    await sleep(delay);
    try {
      const urlResp = await fetch(`/api/wav/url/${clipId}`, { headers: clerkCookieHeaders() });
      if (urlResp.status === 401) throw new CookieExpiredError(t('proCookieRequired'));
      if (urlResp.status === 429) {
        consecutiveErrors++;
        delay = Math.min(delay * 2, 30000);
        continue;
      }
      if (!urlResp.ok) { consecutiveErrors++; }
      else {
        consecutiveErrors = 0;
        delay = 4000;
        const data = await urlResp.json();
        const wavUrl = data.wav_file_url;
        if (wavUrl) {
          const name = `${clipId}.wav`;
          const audioResp = await fetch(`/api/audio?url=${encodeURIComponent(wavUrl)}&name=${encodeURIComponent(name)}`);
          if (!audioResp.ok) throw new TrackError(classifyDownloadStatus(audioResp.status), `${t('wavDownloadFail')} ${audioResp.status}`);
          return audioResp.blob();
        }
      }
    } catch (e) {
      if (e instanceof CookieExpiredError) throw e;
      consecutiveErrors++;
    }
    if (consecutiveErrors >= 15) throw new TrackError('timeout', t('wavTimeout'));
  }
}

// Kick off WAV conversion without waiting for result (fire-and-forget)
async function startWavConvert(clipId, signal) {
  const resp = await fetch(`/api/wav/convert/${clipId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...clerkCookieHeaders() },
    signal,
  });
  if (resp.status === 401) throw new CookieExpiredError(t('proCookieRequired'));
  if (resp.status === 403) throw new TrackError('pro', t('wavProRequired'));
}

// WAV for ZIP mode: convert -> poll -> download (abortable)
async function fetchWavForZip(song, signal) {
  await startWavConvert(song.id, signal);
  let consecutiveErrors = 0;
  let delay = 2000;
  while (true) {
    await sleep(delay, signal);
    try {
      const urlResp = await fetch(`/api/wav/url/${song.id}`, { headers: clerkCookieHeaders(), signal });
      if (urlResp.status === 401) throw new CookieExpiredError(t('proCookieRequired'));
      if (urlResp.status === 429) {
        consecutiveErrors++;
        delay = Math.min(delay * 2, 30000);
        continue;
      }
      if (!urlResp.ok) { consecutiveErrors++; }
      else {
        consecutiveErrors = 0;
        delay = 2000;
        const data = await urlResp.json();
        const wavUrl = data.wav_file_url;
        if (wavUrl) {
          const name = `${song.id}.wav`;
          const audioResp = await fetch(`/api/audio?url=${encodeURIComponent(wavUrl)}&name=${encodeURIComponent(name)}`, { signal });
          if (!audioResp.ok) throw new TrackError(classifyDownloadStatus(audioResp.status), `${t('wavDownloadFail')} ${audioResp.status}`);
          return audioResp.blob();
        }
      }
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      if (e instanceof CookieExpiredError) throw e;
      consecutiveErrors++;
    }
    if (consecutiveErrors >= 15) throw new TrackError('timeout', t('wavTimeout'));
  }
}

// Run tasks with concurrency limit
async function pooledMap(items, fn, concurrency = 3, signal) {
  const results = new Array(items.length);
  let idx = 0;
  const worker = async () => {
    while (idx < items.length) {
      if (signal?.aborted) break;
      const i = idx++;
      results[i] = await fn(items[i], i).catch((e) => ({ __error: e }));
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

export default function SongList({ songs, fmt, onStatus, lang, onCookieExpired, playlistId }) {
  const [incLyrics, setIncLyrics] = useState(false);
  const [btnStates, setBtnStates] = useState({});
  const [trackStates, setTrackStates] = useState({});
  const [dlProgress, setDlProgress] = useState(null);
  const [summary, setSummary] = useState(null);
  const abortRef = useRef(null);
  const zipStore = useRef(new Map());

  useEffect(() => {
    setBtnStates({});
    setTrackStates({});
    setSummary(null);
    setDlProgress(null);
    zipStore.current = new Map();
    if (abortRef.current) { abortRef.current.abort(); abortRef.current = null; }
  }, [songs, fmt]);

  const cancelDl = () => {
    if (abortRef.current) { abortRef.current.abort(); abortRef.current = null; }
  };

  const setTrack = (id, v) => setTrackStates((s) => ({ ...s, [id]: v }));

  const getProxyUrl = (song, f) => {
    const raw = f === 'mp3' && song.audioUrl ? song.audioUrl : cdnUrl(song.id, f);
    const fname = `${sanitize(song.title)}.${f}`;
    return `/api/audio?url=${encodeURIComponent(raw)}&name=${encodeURIComponent(fname)}`;
  };

  const markBtn = (key, state, delay = 0) => {
    setBtnStates((s) => ({ ...s, [key]: state }));
    if (delay) {
      setTimeout(() => setBtnStates((s) => { const n = { ...s }; delete n[key]; return n; }), delay);
    }
  };

  const downloadBlob = async (song, f, signal) => {
    if (f === 'wav') return fetchWavBlob(song.id);
    return fetchTrackBlob(getProxyUrl(song, 'mp3'), signal);
  };

  const dlOne = async (song, f, btnKey, retried = false) => {
    if (!retried) track('download_start', { format: f, mode: 'single', tracks: 1 });
    markBtn(btnKey, 'loading');
    setTrack(song.id, { s: 'downloading' });
    try {
      const blob = await downloadBlob(song, f);
      triggerBlobDownload(blob, `${sanitize(song.title)}.${f}`);
      markBtn(btnKey, 'done', 2500);
      setTrack(song.id, { s: 'done' });
      track('download_complete', { format: f, mode: 'single', succeeded: 1, failed: 0 });
    } catch (err) {
      if (err instanceof CookieExpiredError && onCookieExpired) {
        const reconnected = await onCookieExpired();
        if (reconnected) return dlOne(song, f, btnKey, true);
      }
      const type = errorType(err);
      markBtn(btnKey, 'error', 3000);
      setTrack(song.id, { s: 'failed', type });
      track('download_fail', { format: f, error_type: type });
      track('download_complete', { format: f, mode: 'single', succeeded: 0, failed: 1 });
      onStatus({ msg: `❌ "${song.title}" ${t('dlOneFail')} ${reasonText(type)}`, type: 'error' });
    }
  };

  // targets: [{ song, i }] — i is the index in the full playlist (used for file numbering)
  const runBulk = async (targets) => {
    const ac = new AbortController();
    abortRef.current = ac;
    const { signal } = ac;
    const runFmt = fmt;
    const store = zipStore.current;
    const total = targets.length;
    let finished = 0;

    track('download_start', { format: runFmt, mode: 'zip', tracks: total });
    setSummary(null);
    setDlProgress({ current: 0, total, phase: 'download' });

    try {
      const { default: JSZip } = await import('jszip');

      const results = await pooledMap(targets, async ({ song, i }) => {
        const filename = `${String(i + 1).padStart(2, '0')} - ${sanitize(song.title)}.${runFmt}`;
        setTrack(song.id, { s: 'downloading' });
        try {
          const blob = runFmt === 'wav'
            ? await fetchWavForZip(song, signal)
            : await downloadBlob(song, runFmt, signal);
          store.set(song.id, { filename, blob });
          setTrack(song.id, { s: 'done' });
        } catch (e) {
          setTrack(song.id, { s: 'failed', type: errorType(e) });
          throw e;
        } finally {
          finished++;
          setDlProgress({ current: finished, total, phase: 'download' });
        }
      }, runFmt === 'wav' ? 8 : 5, signal);

      const errors = results.filter((r) => r && r.__error).map((r) => r.__error);
      const failedTypes = [...new Set(errors.map(errorType))];
      const finish = () => {
        setDlProgress(null);
        setSummary({ s: store.size, f: songs.length - store.size });
      };

      if (signal.aborted) {
        // Tracks that never finished count as failed (aborted) so "retry failed" can resume them
        targets.forEach(({ song }) => {
          if (!store.has(song.id)) setTrack(song.id, { s: 'failed', type: 'aborted' });
        });
        finish();
        track('download_fail', { format: runFmt, error_type: 'aborted' });
        onStatus({ msg: t('dlCancelled'), type: 'error' });
        return;
      }

      if (errors.some((e) => e instanceof CookieExpiredError) && onCookieExpired) {
        finish();
        track('download_fail', { format: runFmt, error_type: 'cookie' });
        onStatus({ msg: t('cookieExpired'), type: 'error' });
        await onCookieExpired();
        return;
      }

      failedTypes.forEach((type) => track('download_fail', { format: runFmt, error_type: type }));
      const failed = songs.length - store.size;
      track('download_complete', { format: runFmt, mode: 'zip', succeeded: store.size, failed });

      if (store.size === 0) {
        finish();
        onStatus({ msg: t('dlFailEmpty'), type: 'error' });
        return;
      }

      const zip = new JSZip();
      [...store.values()]
        .sort((a, b) => a.filename.localeCompare(b.filename))
        .forEach((r) => zip.file(r.filename, r.blob));

      setDlProgress({ current: 0, total: 1, phase: 'zip' });
      const zipBlob = await zip.generateAsync({ type: 'blob' }, (meta) => {
        setDlProgress({ current: Math.round(meta.percent), total: 100, phase: 'zip' });
      });

      triggerBlobDownload(zipBlob, 'suno-playlist.zip');
      finish();

      if (failed) {
        onStatus({
          msg: `⚠️ ${store.size}${t('dlDonePartial')} ${failed}${t('dlDoneFail')}`,
          type: 'error',
        });
      } else {
        onStatus({ msg: `✅ ${store.size}${t('dlDoneAll')}`, type: 'ok' });
      }
    } catch (err) {
      setDlProgress(null);
      track('download_fail', { format: runFmt, error_type: errorType(err) });
      onStatus({ msg: `${t('dlZipFail')} ${err.message}`, type: 'error' });
    } finally {
      abortRef.current = null;
    }
  };

  const dlAll = () => {
    zipStore.current = new Map();
    setTrackStates({});
    return runBulk(songs.map((song, i) => ({ song, i })));
  };

  const retryFailed = () => runBulk(
    songs.map((song, i) => ({ song, i })).filter(({ song }) => trackStates[song.id]?.s === 'failed'),
  );

  const failedCount = songs.filter((s) => trackStates[s.id]?.s === 'failed').length;

  const exportData = (format) => {
    const base = `suno-playlist-${playlistId || new Date().toISOString().slice(0, 10)}`;
    const blob = format === 'csv'
      ? new Blob([buildCsv(songs, incLyrics)], { type: 'text/csv;charset=utf-8' })
      : new Blob([buildJson(songs, incLyrics)], { type: 'application/json;charset=utf-8' });
    triggerBlobDownload(blob, `${base}.${format}`);
    if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
      window.gtag('event', 'playlist_export', { format, tracks: songs.length });
    }
  };

  const btnLabel = (state, defaultLabel) => {
    if (state === 'loading') return <span className="spin" />;
    if (state === 'done')    return <Ico d="M20 6 9 17l-5-5" />;
    if (state === 'error')   return <Ico d="M18 6 6 18M6 6l12 12" />;
    return defaultLabel;
  };

  const totalSec = songs.reduce((a, s) => a + (Number.isFinite(Number(s.duration)) ? Number(s.duration) : 0), 0);
  const totalDur = totalSec > 0 ? (() => {
    const m = Math.round(totalSec / 60);
    return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
  })() : '';
  const pct = dlProgress ? Math.round((dlProgress.current / dlProgress.total) * 100) : 0;

  return (
    <div id="results" className="results">
      <div className="results-bar">
        <h2>
          <span className="rb-count">{songs.length}</span> {t('trackUnit')}
          {totalDur && <span className="rb-dur">{totalDur}</span>}
        </h2>
        {dlProgress ? (
          <button className="btn-cancel" onClick={cancelDl}>
            <Ico d="M18 6 6 18M6 6l12 12" /> {t('btnCancel')}
          </button>
        ) : (
          <button className="btn-all" onClick={dlAll}>
            <Ico d="M21 8v13H3V8M1 3h22v5H1zM10 12h4" /> {t('btnZip')} {fmt.toUpperCase()}
          </button>
        )}
      </div>

      {dlProgress && (
        <div className="bulk-progress" role="status" aria-live="polite">
          <div className="bar"><i style={{ width: `${pct}%` }} /></div>
          <span className="bp-num">
            {dlProgress.phase === 'zip' ? `ZIP ${dlProgress.current}%` : `${dlProgress.current}/${dlProgress.total}`}
          </span>
          <span className="sr-only">{dlProgress.phase === 'zip' ? t('dlZipping') : t('dlProgress')}</span>
        </div>
      )}
      {!dlProgress && summary && (
        <div className="bulk-live" role="status" aria-live="polite">
          <span className="sr-only">{t('bulkSummary').replace('{s}', summary.s).replace('{f}', summary.f)}</span>
          <span className="chip-ok" aria-hidden="true">✓ {summary.s}</span>
          {summary.f > 0 && <span className="chip-err" aria-hidden="true">✕ {summary.f}</span>}
          {failedCount > 0 && (
            <button className="btn-export" onClick={retryFailed}>{t('retryFailed')} ({failedCount})</button>
          )}
        </div>
      )}

      <div className="export-bar" title={t('exportNote')}>
        <div className="btn-group" role="group" aria-label={t('exportCsv')}>
          <button onClick={() => exportData('csv')} aria-label={t('exportCsv')}>
            <Ico d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8" /> {t('btnCsv')}
          </button>
          <button onClick={() => exportData('json')} aria-label={t('exportJson')}>
            <Ico d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1" /> {t('btnJson')}
          </button>
        </div>
        <label className="export-opt">
          <input type="checkbox" checked={incLyrics} onChange={(e) => setIncLyrics(e.target.checked)} />
          {t('btnLyrics')}
        </label>
      </div>

      <div className="song-list">
        {songs.map((song, i) => {
          const mainKey = `${i}-${fmt}`;
          const st = trackStates[song.id];
          const dur = formatDuration(song.duration);

          return (
            <div className={`song-card${st ? ` is-${st.s}` : ''}`} key={song.id}>
              <span className="s-num">{String(i + 1).padStart(2, '0')}</span>

              {song.img
                ? (
                  <img
                    className="s-img"
                    src={`/api/image?url=${encodeURIComponent(song.img)}`}
                    alt={`${song.title} — Suno AI cover art`}
                    loading="lazy"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                )
                : <div className="s-placeholder" aria-hidden="true" />
              }

              <div className="s-info">
                <div className="s-title" title={song.title}>{song.title}</div>
                {dur && <div className="s-id" title={song.id}>{dur}</div>}
              </div>

              {st && (
                <span
                  className={`s-badge ${st.s}`}
                  role="img"
                  aria-label={st.s === 'downloading' ? t('stDownloading') : st.s === 'done' ? t('stDone') : `${t('stFailed')}: ${reasonText(st.type)}`}
                  title={st.s === 'downloading' ? t('stDownloading') : st.s === 'done' ? t('stDone') : `${t('stFailed')}: ${reasonText(st.type)}`}
                >
                  {st.s === 'downloading' && <span className="spin" />}
                  {st.s === 'done' && <Ico d="M20 6 9 17l-5-5" />}
                  {st.s === 'failed' && <Ico d="M18 6 6 18M6 6l12 12" />}
                </span>
              )}

              <div className="s-btns">
                <button
                  className="s-btn"
                  onClick={() => dlOne(song, fmt, mainKey)}
                  disabled={btnStates[mainKey] === 'loading'}
                  aria-label={`${song.title} ${fmt.toUpperCase()}`}
                >
                  {btnStates[mainKey] ? btnLabel(btnStates[mainKey]) : <><Ico d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /> {fmt.toUpperCase()}</>}
                </button>

                <a
                  className="s-btn suno"
                  href={`https://suno.com/song/${song.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${song.title} — suno.com`}
                >
                  <Ico d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
