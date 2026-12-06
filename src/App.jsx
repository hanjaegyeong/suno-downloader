import { useState, useCallback, useRef, useEffect } from 'react';
import Downloader from './components/Downloader';
import SongList from './components/SongList';
import HomeGuide from './components/HomeGuide';
import BackupInfo from './components/BackupInfo';
import ToolkitPromo from './components/ToolkitPromo';
import { t, getLang, setLang, LANGS } from './i18n';

// Send the previous session id so the server replaces it instead of leaving it in memory.
function authHeaders() {
  const prev = localStorage.getItem('suno_session_id');
  return prev
    ? { 'Content-Type': 'application/json', 'x-session-id': prev }
    : { 'Content-Type': 'application/json' };
}

export default function App() {
  const [songs, setSongs] = useState([]);
  const [status, setStatus] = useState({ msg: '', type: '' });
  const [fmt, setFmt] = useState('mp3');
  const [showCookie, setShowCookie] = useState(false);
  const [cookieInput, setCookieInput] = useState(() => localStorage.getItem('suno_clerk_cookie') || '');
  const [proActive, setProActive] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [lang, setLangState] = useState(getLang);

  // Auto-reconnect if cookie was saved from a previous session
  useEffect(() => {
    const saved = localStorage.getItem('suno_clerk_cookie');
    if (saved) {
      fetch('/api/auth/cookie', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ cookie: saved }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.ok) {
            setProActive(true);
            if (data.sessionId) localStorage.setItem('suno_session_id', data.sessionId);
          }
        })
        .catch(() => {});
    }
  }, []);

  const changeLang = (code) => {
    setLang(code);
    setLangState(code);
  };

  const connectCookie = useCallback(async () => {
    const val = cookieInput.trim();
    if (!val) return;
    setConnecting(true);
    setStatus({ msg: t('connectingStatus'), type: 'loading' });
    try {
      const resp = await fetch('/api/auth/cookie', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ cookie: val }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
      localStorage.setItem('suno_clerk_cookie', val);
      if (data.sessionId) localStorage.setItem('suno_session_id', data.sessionId);
      setProActive(true);
      setShowCookie(false);
      setStatus({ msg: t('connectOk'), type: 'ok' });
      if (cookieResolveRef.current) {
        cookieResolveRef.current(true);
        cookieResolveRef.current = null;
      }
    } catch (err) {
      setProActive(false);
      setStatus({ msg: `${t('connectFail')} ${err.message}`, type: 'error' });
    } finally {
      setConnecting(false);
    }
  }, [cookieInput, lang]);

  const cookieResolveRef = useRef(null);

  const handleCookieExpired = useCallback(() => {
    setProActive(false);
    setShowCookie(true);
    setStatus({ msg: t('cookieExpired'), type: 'error' });
    return new Promise((resolve) => {
      cookieResolveRef.current = resolve;
    });
  }, [lang]);

  const disconnectCookie = useCallback(async () => {
    const sessId = localStorage.getItem('suno_session_id');
    await fetch('/api/auth', { method: 'DELETE', headers: sessId ? { 'x-session-id': sessId } : {} }).catch(() => {});
    localStorage.removeItem('suno_clerk_cookie');
    localStorage.removeItem('suno_session_id');
    setProActive(false);
    setCookieInput('');
    setFmt('mp3');
    setStatus({ msg: t('disconnected'), type: 'ok' });
  }, [lang]);

  const handleFmtChange = (f) => {
    setFmt(f);
  };

  return (
    <>
      {/* Shared site header — styled by /site-header.css; markup mirrors the static pages. */}
      <header className="site-header">
        <div className="sh-inner">
          <a href="/" className="sh-logo">SunoDown<span className="sh-dot">.</span><span className="sh-pill">FREE</span></a>
          <nav className="sh-nav" aria-label={t('navLabel')}>
            <a href={t('navGuideUrl')}>{t('navGuide')}</a>
            <a href={t('navBlogUrl')}>{t('navBlog')}</a>
            <a href={t('navFaqUrl')}>{t('navFaq')}</a>
            <a href="/about">{t('navAbout')}</a>
          </nav>
          <div className="sh-right">
            <div className="sh-lang" role="group" aria-label="Language">
              {LANGS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  lang={l.code}
                  title={l.label}
                  aria-pressed={lang === l.code ? 'true' : 'false'}
                  onClick={() => changeLang(l.code)}
                >
                  {l.code.toUpperCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`token-badge ${proActive ? 'ok' : 'neutral'}`}
              aria-label={proActive ? t('proBadgeOn') : t('proBadgeOff')}
              onClick={() => setShowCookie(!showCookie)}
            >
              <span className="tb-full">{proActive ? t('proBadgeOn') : t('proBadgeOff')}</span>
              <span className="tb-short" aria-hidden="true">● Pro</span>
            </button>
          </div>
        </div>
      </header>

      {/* Cookie modal */}
      {showCookie && (
        <div className="cookie-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setShowCookie(false); if (cookieResolveRef.current) { cookieResolveRef.current(false); cookieResolveRef.current = null; } } }}>
          <div className="cookie-modal">
            <div className="cookie-modal-head">
              <h3>{t('modalTitle')}</h3>
              <button className="cookie-close" onClick={() => { setShowCookie(false); if (cookieResolveRef.current) { cookieResolveRef.current(false); cookieResolveRef.current = null; } }}>×</button>
            </div>

            <div className="cookie-guide">
              <b>{t('modalDesc')}</b><br /><br />
              <b style={{ color: 'var(--acc3)' }}>{t('modalHowTitle')}</b><br />
              1. <a href="https://suno.com" target="_blank" rel="noopener noreferrer">
                {t('modalStep1')}
              </a><br />
              2. {t('modalStep2')}<br />
              3. {t('modalStep3')}<br />
              4. <code>__client</code> — {t('modalStep4')}<br />
              5. {t('modalStep5')}
            </div>

            <div className="cookie-input-row">
              <input
                type="text"
                className="token-input"
                placeholder={t('modalPlaceholder')}
                value={cookieInput}
                onChange={(e) => setCookieInput(e.target.value)}
                spellCheck="false"
                autoFocus
                disabled={connecting}
              />
            </div>

            <div className="cookie-actions">
              {proActive ? (
                <>
                  <p className="cookie-status ok">{t('modalSessionOk')}</p>
                  <button className="token-clear" onClick={disconnectCookie}>{t('disconnect')}</button>
                </>
              ) : (
                <button
                  className="btn-main"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={connectCookie}
                  disabled={connecting || !cookieInput.trim()}
                >
                  {connecting ? <><span className="spin" /> {t('connecting')}</> : t('connect')}
                </button>
              )}
            </div>

            {!proActive && (
              <p className="cookie-note">{t('modalNote')}</p>
            )}
          </div>
        </div>
      )}

      <main>
        <div className="wrap">
          <section className="hero">
            <h1>
              {t('heroTitle1')}<br />
              <em>{t('heroTitle2')}</em>
            </h1>
            <p className="hero-sub">{t('heroSub')}</p>
            <ul className="chips">
              <li>{t('heroChip1')}</li>
              <li>{t('heroChip2')}</li>
              <li>{t('heroChip3')}</li>
              <li>{t('heroChip4')}</li>
            </ul>
          </section>

          <Downloader
            onSongs={setSongs}
            onStatus={setStatus}
            fmt={fmt}
            onFmt={handleFmtChange}
            hasToken={proActive}
            lang={lang}
          />

          {status.msg && (
            <div id="status" className={status.type} role={status.type === 'error' ? 'alert' : 'status'}>
              {status.type === 'loading' && <span className="spin" />}
              {status.msg}
            </div>
          )}

          {fmt === 'wav' && !proActive && (
            <div className="wav-warn" role="status">
              <span>{t('wavWarn')}</span>
              <button onClick={() => setShowCookie(true)}>{t('wavWarnBtn')}</button>
            </div>
          )}

          {songs.length > 0 && (
            <SongList
              songs={songs}
              fmt={fmt}
              onStatus={setStatus}
              lang={lang}
              onCookieExpired={handleCookieExpired}
            />
          )}

          <ToolkitPromo lang={lang} />

          <div className="learn">
            <HomeGuide lang={lang} />
            <BackupInfo lang={lang} />
          </div>
        </div>
      </main>

      <footer>
        <div className="wrap">
          <p className="footer-links">
            <a href={t('footerToolsUrl')}>{t('footerTools')}</a>
            <span aria-hidden="true"> · </span>
            <a href={t('footerFaqUrl')}>{t('footerFaq')}</a>
            <span aria-hidden="true"> · </span>
            <a href={t('footerBlogUrl')}>{t('footerBlog')}</a>
            <span aria-hidden="true"> · </span>
            <a href={t('footerGuideUrl')}>{t('footerGuide')}</a>
            <span aria-hidden="true"> · </span>
            <a href={t('footerGuide2Url')}>{t('footerGuide2')}</a>
            <span aria-hidden="true"> · </span>
            <a href={t('footerGuide3Url')}>{t('footerGuide3')}</a>
            <span aria-hidden="true"> · </span>
            <a href="/about">{t('footerAbout')}</a>
            <span aria-hidden="true"> · </span>
            <a href={t('footerContactUrl')}>{t('footerContact')}</a>
            <span aria-hidden="true"> · </span>
            <a href="/privacy">{t('footerPrivacy')}</a>
            <span aria-hidden="true"> · </span>
            <a href="/terms">{t('footerTerms')}</a>
          </p>
          <p>{t('footerCopy')}</p>
          <p>{t('footerRight')}</p>
        </div>
      </footer>
    </>
  );
}
