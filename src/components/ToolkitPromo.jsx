import { t } from '../i18n';

export default function ToolkitPromo({ lang }) {
  const cards = [
    { href: t('toolAnalyzerUrl'), title: t('toolAnalyzerTitle'), desc: t('toolAnalyzerDesc') },
    { href: t('toolCompareUrl'), title: t('toolCompareTitle'), desc: t('toolCompareDesc') },
    { href: t('toolEditorUrl'), title: t('toolEditorTitle'), desc: t('toolEditorDesc') },
    { href: t('toolCsvUrl'), title: t('toolCsvTitle'), desc: t('toolCsvDesc') },
  ];
  return (
    <section className="toolkit-promo" aria-labelledby="toolkit-title" data-lang={lang}>
      <h2 id="toolkit-title">{t('toolkitTitle')}</h2>
      <p className="toolkit-intro">{t('toolkitIntro')}</p>
      <div className="toolkit-grid">
        {cards.map((c) => (
          <a className="toolkit-card" href={c.href} key={c.title}>
            <b>{c.title}</b>
            <span>{c.desc}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
