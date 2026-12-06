import { useEffect } from 'react';
import { t } from '../i18n';

const ICONS = {
  analyzer: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  editor: <><path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><circle cx="7" cy="7" r="1.5" /></>,
  trimmer: <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.12 15.88" /><path d="M14.47 14.48 20 20" /><path d="M8.12 8.12 12 12" /></>,
};

export default function ToolkitPromo({ lang }) {
  // /tools (old hub) 301-redirects to /#tools. The section renders after the
  // browser's initial fragment scroll, so scroll to it once it exists.
  useEffect(() => {
    if (window.location.hash === '#tools') document.getElementById('tools')?.scrollIntoView();
  }, []);

  const cards = [
    { k: 'analyzer', href: t('toolAnalyzerUrl'), title: t('toolAnalyzerTitle'), desc: t('toolAnalyzerShort') },
    { k: 'editor', href: t('toolEditorUrl'), title: t('toolEditorTitle'), desc: t('toolEditorShort') },
    { k: 'trimmer', href: t('toolTrimmerUrl'), title: t('toolTrimmerTitle'), desc: t('toolTrimmerShort') },
  ];
  return (
    <section id="tools" className="toolkit-promo" aria-labelledby="toolkit-title" data-lang={lang}>
      <h2 id="toolkit-title">{t('toolkitTitle')}</h2>
      <div className="toolkit-grid">
        {cards.map((c) => (
          <a className="toolkit-card" href={c.href} key={c.k}>
            <span className="tc-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[c.k]}</svg>
            </span>
            <span className="tc-text"><b>{c.title}</b><span>{c.desc}</span></span>
          </a>
        ))}
      </div>
    </section>
  );
}
