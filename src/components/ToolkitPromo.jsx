import { t } from '../i18n';

const ICONS = {
  analyzer: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  compare: <><rect x="3" y="3" width="7" height="18" rx="1.5" /><rect x="14" y="3" width="7" height="18" rx="1.5" /></>,
  editor: <><path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><circle cx="7" cy="7" r="1.5" /></>,
  csv: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18" /></>,
};

export default function ToolkitPromo({ lang }) {
  const cards = [
    { k: 'analyzer', href: t('toolAnalyzerUrl'), title: t('toolAnalyzerTitle'), desc: t('toolAnalyzerShort') },
    { k: 'compare', href: t('toolCompareUrl'), title: t('toolCompareTitle'), desc: t('toolCompareShort') },
    { k: 'editor', href: t('toolEditorUrl'), title: t('toolEditorTitle'), desc: t('toolEditorShort') },
    { k: 'csv', href: t('toolCsvUrl'), title: t('toolCsvTitle'), desc: t('toolCsvShort') },
  ];
  return (
    <section className="toolkit-promo" aria-labelledby="toolkit-title" data-lang={lang}>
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
