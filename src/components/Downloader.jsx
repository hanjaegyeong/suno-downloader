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

export default function Downloader({ onSongs, onStatus, fmt, onFmt, hasToken, lang, onPlaylistId }) {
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
    if (onPlaylistId) onPlaylistId(pid);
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
            creator: cl.display_name || cl.handle || '',
            createdAt: cl.created_at || '',
            duration: cl.metadata?.duration ?? cl.duration ?? '',
            tags: cl.metadata?.tags || '',
            model: cl.major_model_version || cl.model_name || '',
            lyrics: cl.metadata?.prompt || '',
            plays: cl.play_count ?? '',
            likes: cl.upvote_count ?? '',
            videoUrl: cl.video_url || '',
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
      onStatus({ msg: `✅ ${allSongs.length}${t('tracksFound')}`, type: 'ok' });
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
          autoComplete="off"
          spellCheck="false"
        />
        <select className="fmt" aria-label={t('fmtLabel')} value={fmt} onChange={(e) => onFmt(e.target.value)}>
          <option value="mp3">MP3</option>
          <option value="wav">WAV {!hasToken ? '(Pro)' : ''}</option>
        </select>
        <button className="btn-main" onClick={go} disabled={loading}>
          {loading ? <><span className="spin" /> {t('loading')}</> : t('load')}
        </button>
      </div>
      <p className="hint">
        {t('inputHint')}<br />
        <b>{t('inputExample')}</b>
      </p>
      <ul className="input-guide">
        <li>{t('guideAccepted')}</li>
        <li>{t('guidePublic')}</li>
        <li>{t('guideSong')}</li>
        <li>{t('guideFormats')}</li>
      </ul>
      <div className="fmt-note">
        <b>{t('limitsTitle')}</b>
        <ul>
          <li>{t('limitsMp3')}</li>
          <li>{t('limitsWav')}</li>
          <li>{t('limitsZip')}</li>
          <li>{t('limitsRights')} <a href="https://suno.com/terms" target="_blank" rel="noopener noreferrer">suno.com/terms</a></li>
        </ul>
      </div>
    </div>
  );
}
