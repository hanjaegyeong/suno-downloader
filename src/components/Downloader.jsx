import { useState } from 'react';
import { t } from '../i18n';
import { parsePlaylistInput, classifyPlaylistStatus, TrackError } from '../dlUtils';
import { track } from '../analytics';

const ERR_KEY = {
  invalid: 'errInvalid',
  song: 'errSong',
  not_found: 'errNotFound',
  private: 'errPrivate',
  rate_limit: 'errRate',
  server: 'errServer',
  network: 'errNetwork',
  empty: 'noTracks',
};

const ICON_DL = 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3';
function Icon({ d }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function Downloader({ onSongs, onStatus, fmt, onFmt, hasToken, lang, status, onOpenPro }) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);

  const go = async () => {
    const parsed = parsePlaylistInput(url);
    if (!parsed.id) {
      track('playlist_load', { status: 'error', error_type: parsed.error, tracks: 0 });
      onStatus({ msg: t(ERR_KEY[parsed.error]), type: 'error' });
      return;
    }
    const pid = parsed.id;

    setLoading(true);
    onSongs([]);
    onStatus({ msg: t('loadingPlaylist'), type: 'loading' });

    try {
      const allSongs = [];
      let page = 1;

      while (true) {
        const resp = await fetch(`/api/playlist/${pid}?page=${page}`);
        if (!resp.ok) throw new TrackError(classifyPlaylistStatus(resp.status), `HTTP ${resp.status}`);

        const data = await resp.json();
        const clips = data.playlist_clips || data.clips || [];
        if (!clips.length) break;

        clips.forEach((c) => {
          const cl = c.clip || c;
          allSongs.push({
            id: cl.id,
            title: cl.title || cl.display_name || `Track ${allSongs.length + 1}`,
            img: cl.image_url || null,
            audioUrl: cl.audio_url || null,
            duration: cl.metadata?.duration ?? cl.duration ?? '',
          });
        });
        if (clips.length < 20) break;
        page++;
      }

      if (!allSongs.length) {
        track('playlist_load', { status: 'error', error_type: 'empty', tracks: 0 });
        onStatus({ msg: t('noTracks'), type: 'error' });
        return;
      }

      onSongs(allSongs);
      track('playlist_load', { status: 'ok', tracks: allSongs.length });
      onStatus({ msg: '', type: '' }); // track count is shown in the song list header
    } catch (err) {
      const type = err instanceof TrackError ? err.type : 'network';
      track('playlist_load', { status: 'error', error_type: type, tracks: 0 });
      onStatus({ msg: t(ERR_KEY[type] || 'errNetwork'), type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card">
      <div className="row">
        <input
          className="url-input"
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !loading && go()}
          placeholder={t('inputPlaceholder')}
          aria-label={t('inputHint')}
          autoComplete="off"
          spellCheck="false"
        />
        <button className="btn-main" onClick={go} disabled={loading}>
          {loading ? <><span className="spin" /> {t('loading')}</> : <><Icon d={ICON_DL} /> {t('load')}</>}
        </button>
      </div>
      {/* Status sits right under the input so errors stay in view (esp. on mobile). */}
      {status?.msg && (
        <div id="status" className={status.type} role={status.type === 'error' ? 'alert' : 'status'}>
          {status.type === 'loading' && <span className="spin" />}
          {status.msg}
        </div>
      )}
      <div className="dl-meta">
        <div className="seg" role="radiogroup" aria-label={t('fmtLabel')}>
          <button type="button" role="radio" aria-checked={fmt === 'mp3'} className={fmt === 'mp3' ? 'on' : ''} onClick={() => onFmt('mp3')}>MP3</button>
          <button type="button" role="radio" aria-checked={fmt === 'wav'} className={fmt === 'wav' ? 'on' : ''} onClick={() => onFmt('wav')}>
            WAV{!hasToken && <span className="seg-pro">Pro</span>}
          </button>
        </div>
        <span className="dl-hint">{t('inputHint')}</span>
      </div>
      {fmt === 'wav' && !hasToken && (
        <div className="wav-warn" role="status">
          <span>{t('wavWarn')}</span>
          <button type="button" onClick={onOpenPro}>{t('wavWarnBtn')}</button>
        </div>
      )}
      <p className="legal-line">
        {t('legalLine')} (<a href="https://suno.com/terms" target="_blank" rel="noopener noreferrer">{t('legalLink')}</a>
        {' · '}<a href={t('navFaqUrl')}>{t('navFaq')}</a>)
      </p>
      <details className="info-acc">
        <summary><span aria-hidden="true">ⓘ</span> {t('moreInfo')}</summary>
        <div>
          <p className="info-eg"><b>{t('inputExample')}</b></p>
          <ul>
            <li>{t('guideAccepted')}</li>
            <li>{t('guidePublic')}</li>
            <li>{t('guideSong')}</li>
            <li>{t('guideFormats')}</li>
          </ul>
          <b className="info-h">{t('limitsTitle')}</b>
          <ul>
            <li>{t('limitsMp3')}</li>
            <li>{t('limitsWav')}</li>
            <li>{t('limitsZip')}</li>
            <li>{t('limitsRights')} <a href="https://suno.com/terms" target="_blank" rel="noopener noreferrer">suno.com/terms</a></li>
          </ul>
        </div>
      </details>
    </div>
  );
}
