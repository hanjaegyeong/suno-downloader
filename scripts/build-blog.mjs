#!/usr/bin/env node
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CONTENT_DIR = join(ROOT, 'content', 'blog');
const TEMPLATE_PATH = join(__dirname, 'templates', 'blog-article.html');
const SITE_URL = 'https://suno-down.com';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// Authoring notes (e.g. <!-- TODO SCREENSHOT: ... -->) must never ship in public HTML.
// The match can't cross another "<!--", so an unterminated TODO can't swallow content.
const TODO_COMMENT_RE = /<!--\s*TODO(?:(?!<!--)[\s\S])*?-->/gi;

// Non-blog internalLinks targets, keyed by the English path. Every one has a /ko/ twin.
// Blog targets use the target post's title instead.
const PAGE_LINKS = {
  '/faq': { en: 'SunoDown FAQ', ko: 'SunoDown 자주 묻는 질문 (FAQ)' },
  '/tools/audio-analyzer': { en: 'Audio Analyzer: format, bitrate, peak and cutoff', ko: '오디오 분석기: 포맷·비트레이트·피크·고역 컷오프' },
  '/tools/metadata-editor': { en: 'Tag Editor: title, artist and cover art', ko: '태그 편집기: 제목·아티스트·커버 이미지' },
  '/tools/audio-trimmer': { en: 'Audio Trimmer: cut and fade', ko: '오디오 자르기: 구간 자르기·페이드' },
  '/guide/how-to-download-suno-playlist': { en: "How to download songs with Suno's own features", ko: 'Suno 자체 기능으로 곡 다운로드하는 방법' },
  '/guide/suno-mp3-vs-wav': { en: 'Suno MP3 vs WAV: which one to download', ko: 'Suno MP3 vs WAV: 무엇을 받아야 할까' },
  '/guide/mp3-bitrate-test': { en: 'MP3 bitrate test: cutoff, re-encoding and peaks, measured', ko: 'MP3 비트레이트 실측: 고역 컷오프·재인코딩·피크' },
};

// Wide tables scroll inside their own box instead of widening the page on mobile.
marked.use({
  gfm: true,
  renderer: {
    table(token) {
      return `<div class="table-wrap">${marked.Renderer.prototype.table.call(this, token)}</div>\n`;
    },
  },
});

// --- Frontmatter parser ---

function parseFrontmatter(raw, filePath) {
  if (!raw.startsWith('---')) {
    throw new Error(`Missing frontmatter delimiters in ${filePath} — file must start with ---`);
  }
  const end = raw.indexOf('\n---', 3);
  if (end === -1) {
    throw new Error(`Unclosed frontmatter in ${filePath} — add a closing ---`);
  }
  const yamlBlock = raw.slice(3, end).trim();
  const body = raw.slice(end + 4).trim();

  const fm = {};
  for (const line of yamlBlock.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    // Handle array values: key: [a, b, c] or multi-line list items (- value)
    if (trimmed.startsWith('- ')) {
      // bare list item — attach to last key seen
      const val = trimmed.slice(2).trim();
      const lastKey = fm.__lastKey;
      if (lastKey) {
        if (!Array.isArray(fm[lastKey])) fm[lastKey] = [];
        fm[lastKey].push(val);
      }
      continue;
    }

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    let val = trimmed.slice(colonIdx + 1).trim();
    fm.__lastKey = key;

    // Inline array: [a, b, c]
    if (val.startsWith('[') && val.endsWith(']')) {
      fm[key] = val.slice(1, -1).split(',').map(s => s.trim()).filter(Boolean);
      continue;
    }

    // Strip surrounding quotes
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }

    fm[key] = val;
  }
  delete fm.__lastKey;

  return { fm, body };
}

function validateFrontmatter(fm, filePath) {
  const required = ['title', 'slug', 'summary', 'publishedAt'];
  for (const field of required) {
    if (!fm[field]) {
      throw new Error(`Missing required frontmatter field "${field}" in ${filePath}`);
    }
  }
  for (const field of ['publishedAt', 'updatedAt']) {
    if (fm[field] && !DATE_RE.test(fm[field])) {
      throw new Error(`Invalid ${field} "${fm[field]}" in ${filePath} — use YYYY-MM-DD`);
    }
  }
  if (fm.updatedAt && fm.updatedAt < fm.publishedAt) {
    throw new Error(`updatedAt ${fm.updatedAt} is before publishedAt ${fm.publishedAt} in ${filePath}`);
  }
  if (fm.order !== undefined && !/^\d+$/.test(fm.order)) {
    throw new Error(`Invalid order "${fm.order}" in ${filePath} — use a non-negative integer`);
  }
  if (!fm.schemaVersion) {
    console.warn(`[build-blog] WARN: missing schemaVersion in ${filePath} — treating as v0`);
  }
}

// updatedAt is optional and shared by both languages of a slug. Only set it when
// the article content itself was revised — never to fake freshness.
function lastModified(fm) {
  return fm.updatedAt || fm.publishedAt;
}

function hasUpdate(fm) {
  return Boolean(fm.updatedAt) && fm.updatedAt !== fm.publishedAt;
}

function stripTodoComments(body, filePath) {
  const stripped = body.replace(TODO_COMMENT_RE, '');
  if (/<!--\s*todo/i.test(stripped)) {
    throw new Error(`Unterminated TODO comment in ${filePath} — close it with -->`);
  }
  return stripped;
}

// Index order: newest publishedAt first; posts sharing a date fall back to the
// optional `order` frontmatter field (lower first), then slug.
function compareForIndex(a, b) {
  if (a.publishedAt !== b.publishedAt) return a.publishedAt < b.publishedAt ? 1 : -1;
  const orderA = a.order === undefined ? Infinity : Number(a.order);
  const orderB = b.order === undefined ? Infinity : Number(b.order);
  if (orderA !== orderB) return orderA - orderB;
  return a.slug.localeCompare(b.slug);
}

// --- Template substitution ---

function escapeHtml(str) {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function substitute(template, tokens) {
  return template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, key) => {
    return tokens[key] !== undefined ? tokens[key] : '';
  });
}

// --- HTML builders ---

function buildArticleJson(opts) {
  const blogUrl = opts.lang === 'ko' ? `${SITE_URL}/ko/blog` : `${SITE_URL}/blog`;
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: opts.title,
    description: opts.summary,
    datePublished: opts.publishedAt,
    dateModified: opts.dateModified,
    inLanguage: opts.lang,
    author: { '@type': 'Organization', name: 'SunoDown', url: SITE_URL },
    publisher: {
      '@type': 'Organization',
      name: 'SunoDown',
      url: SITE_URL,
      logo: { '@type': 'ImageObject', url: `${SITE_URL}/og/blog.png` },
    },
    url: opts.canonicalUrl,
    image: opts.ogImage,
    isPartOf: { '@type': 'Blog', '@id': blogUrl, name: opts.lang === 'ko' ? '블로그' : 'Blog' },
    mainEntityOfPage: { '@type': 'WebPage', '@id': opts.canonicalUrl },
  }, null, 2).replace(/<\//g, '<\\/');
}

function buildBreadcrumbJson(opts) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'SunoDown', item: opts.homeUrl },
      { '@type': 'ListItem', position: 2, name: opts.blogLabel, item: `${SITE_URL}${opts.blogUrl}` },
      { '@type': 'ListItem', position: 3, name: opts.title, item: opts.canonicalUrl },
    ],
  }, null, 2).replace(/<\//g, '<\\/');
}

// Maps a frontmatter internalLinks path (written in either language) to the
// same-language URL for `lang`, labelled with the target's title in that language.
function resolveInternalLink(href, lang, postsBySlug, filePath) {
  const enPath = href.replace(/^\/ko(?=\/|$)/, '') || '/';
  const blogMatch = enPath.match(/^\/blog\/([a-z0-9-]+)$/);

  if (blogMatch) {
    const post = postsBySlug.get(blogMatch[1]);
    if (!post) {
      throw new Error(`internalLinks target "${href}" in ${filePath} — no post with slug "${blogMatch[1]}"`);
    }
    return {
      url: lang === 'ko' ? `/ko${enPath}` : enPath,
      title: lang === 'ko' ? post.fm.title : (post.fm.title_en || post.fm.title),
    };
  }

  const page = PAGE_LINKS[enPath];
  if (!page) {
    throw new Error(`internalLinks target "${href}" in ${filePath} has no label — add it to PAGE_LINKS`);
  }
  return {
    url: lang === 'ko' ? `/ko${enPath}` : enPath,
    title: page[lang],
  };
}

// One closing link per post, only where a tool follows from the topic.
const ANALYZER_CTA = {
  path: '/tools/audio-analyzer',
  en: ['Check the format, bitrate and peak of a file you have. It stays in your browser.', 'Open the Audio Analyzer →'],
  ko: ['가지고 있는 파일의 포맷·비트레이트·피크를 브라우저에서 확인하세요. 파일은 업로드되지 않습니다.', '오디오 분석기 열기 →'],
};
const POST_CTA = {
  'daw-post-processing': ANALYZER_CTA,
  'suno-pro-value-analysis': ANALYZER_CTA,
  'youtube-content-with-ai-music': {
    path: '/tools/metadata-editor',
    en: ['Add the title, artist and a comment to your file. It stays in your browser.', 'Open the Tag Editor →'],
    ko: ['파일에 제목·아티스트·메모를 넣어 두세요. 파일은 업로드되지 않습니다.', '태그 편집기 열기 →'],
  },
};

function buildCtaHtml(slug, lang) {
  const cta = POST_CTA[slug];
  if (!cta) return '';
  const [text, button] = cta[lang === 'ko' ? 'ko' : 'en'];
  return `<div class="cta">
            <p style="margin:0 0 4px;font-size:14px;color:var(--text-soft)">${text}</p>
            <a href="${lang === 'ko' ? '/ko' : ''}${cta.path}" class="cta-btn">${button}</a>
          </div>`;
}

function buildInternalLinksHtml(links, lang) {
  if (links.length === 0) return '';
  const label = lang === 'ko' ? '관련 글' : 'Related';
  const items = links
    .map(({ url, title }) => `          <li><a href="${url}">${escapeHtml(title)}</a></li>`)
    .join('\n');
  return `
          <div class="internal-links">
            <h3>${label}</h3>
            <ul>
${items}
            </ul>
          </div>`;
}

// Shared site header (styled by /site-header.css) — markup must stay identical to the
// static pages and App.jsx. Language group is always KO · EN · JA; the blog has no
// Japanese edition, so JA keeps its slot as a disabled item (group width never changes).
function buildLangSwitchHtml(lang, enUrl, koUrl) {
  const cur = code => (lang === code ? ' aria-current="true"' : '');
  return [
    `<a href="${koUrl}" hreflang="ko" lang="ko" title="한국어"${cur('ko')}>KO</a>`,
    `<a href="${enUrl}" hreflang="en" lang="en" title="English"${cur('en')}>EN</a>`,
    '<span aria-disabled="true" lang="ja" title="日本語">JA</span>',
  ].join('');
}

// blogCurrent: "page" on the blog index itself, "true" on articles inside the blog.
function buildSiteNavHtml(lang, blogCurrent) {
  const items = lang === 'ko'
    ? [['/ko/guide', '가이드'], ['/ko/blog', '블로그'], ['/ko/faq', 'FAQ'], ['/ko/about', '소개']]
    : [['/guide', 'Guides'], ['/blog', 'Blog'], ['/faq', 'FAQ'], ['/about', 'About']];
  const BLOG_INDEX = 1;
  const links = items
    .map(([href, label], i) => `<a href="${href}"${i === BLOG_INDEX ? ` aria-current="${blogCurrent}"` : ''}>${label}</a>`)
    .join('');
  return `<nav class="sh-nav" aria-label="${lang === 'ko' ? '사이트' : 'Site'}">${links}</nav>`;
}

function buildSiteHeaderHtml(lang, blogCurrent, enUrl, koUrl) {
  const langLabel = lang === 'ko' ? '언어 선택' : 'Language';
  return `<header class="site-header">
      <div class="sh-inner">
        <a href="${lang === 'ko' ? '/ko' : '/'}" class="sh-logo">SunoDown<span class="sh-dot">.</span><span class="sh-pill">FREE</span></a>
        ${buildSiteNavHtml(lang, blogCurrent)}
        <div class="sh-right">
          <nav class="sh-lang" aria-label="${langLabel}">${buildLangSwitchHtml(lang, enUrl, koUrl)}</nav>
        </div>
      </div>
    </header>`;
}

// Shared site footer (styled by /site-footer.css) — same markup as the static pages.
function buildSiteFooterHtml(lang) {
  const isKo = lang === 'ko';
  const items = isKo
    ? [['/ko', '홈'], ['/ko/guide', '가이드'], ['/ko/blog', '블로그'], ['/ko/faq', 'FAQ'], ['/ko/about', '소개'], ['/ko/contact', '문의'], ['/ko/privacy', '개인정보 처리 방침'], ['/ko/terms', '이용약관']]
    : [['/', 'Home'], ['/guide', 'Guides'], ['/blog', 'Blog'], ['/faq', 'FAQ'], ['/about', 'About'], ['/contact', 'Contact'], ['/privacy', 'Privacy'], ['/terms', 'Terms']];
  const tools = isKo
    ? [['/ko/tools/audio-analyzer', '오디오 분석기'], ['/ko/tools/metadata-editor', '태그 편집기'], ['/ko/tools/audio-trimmer', '오디오 자르기']]
    : [['/tools/audio-analyzer', 'Audio Analyzer'], ['/tools/metadata-editor', 'Tag Editor'], ['/tools/audio-trimmer', 'Audio Trimmer']];
  const join = list => list.map(([href, label]) => `<a href="${href}">${label}</a>`).join(' · ');
  const note = isKo
    ? 'SunoDown은 Suno와 제휴하지 않은 독립 서비스입니다.'
    : 'SunoDown is an independent service, not affiliated with Suno.';
  return `<footer class="site-footer"><div class="sf-inner"><nav class="sf-links sf-tools" aria-label="${isKo ? '오디오 도구' : 'Audio tools'}">${join(tools)}</nav><nav class="sf-links" aria-label="${isKo ? '푸터 메뉴' : 'Footer'}">${join(items)}</nav><p class="sf-note">${note}</p></div></footer>`;
}

function buildMetaLineHtml(fm, lang, wordCount) {
  const isKo = lang === 'ko';
  const time = date => `<time datetime="${escapeHtml(date)}">${escapeHtml(date)}</time>`;
  const parts = [
    isKo
      ? '글: <a href="/ko/about" rel="author">SunoDown 운영자</a>'
      : 'By <a href="/about" rel="author">the SunoDown maintainer</a>',
    isKo ? `게시일: ${time(fm.publishedAt)}` : `Published: ${time(fm.publishedAt)}`,
  ];
  if (hasUpdate(fm)) {
    parts.push(isKo ? `최종 업데이트: ${time(fm.updatedAt)}` : `Updated: ${time(fm.updatedAt)}`);
  }
  parts.push(isKo ? `약 ${wordCount}단어` : `~${wordCount} words`);
  return parts.join(' · ');
}

// --- Word count helper ---

function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

// --- Article generator ---

async function generateArticle(template, fm, bodyHtml, lang, enUrl, koUrl, wordCount, internalLinks) {
  const isKo = lang === 'ko';
  const canonicalUrl = isKo ? `${SITE_URL}${koUrl}` : `${SITE_URL}${enUrl}`;
  const ogImageSlug = isKo ? `ko-blog-${fm.slug}` : `blog-${fm.slug}`;
  const ogImage = `${SITE_URL}/og/${ogImageSlug}.png`;

  const rawTitle = isKo ? fm.title : (fm.title_en || fm.title);
  const rawSummary = isKo ? fm.summary : (fm.summary_en || fm.summary);

  const tokens = {
    LANG: lang,
    TITLE: escapeHtml(rawTitle),
    SUMMARY: escapeHtml(rawSummary),
    CANONICAL_URL: canonicalUrl,
    HREFLANG_EN: `${SITE_URL}${enUrl}`,
    HREFLANG_KO: `${SITE_URL}${koUrl}`,
    OG_IMAGE: ogImage,
    OG_LOCALE: isKo ? 'ko_KR' : 'en_US',
    OG_LOCALE_ALT: isKo ? 'en_US' : 'ko_KR',

    STRUCTURED_DATA_ARTICLE: buildArticleJson({
      title: rawTitle,
      summary: rawSummary,
      publishedAt: fm.publishedAt,
      dateModified: lastModified(fm),
      lang,
      canonicalUrl,
      ogImage,
    }),
    STRUCTURED_DATA_BREADCRUMB: buildBreadcrumbJson({
      title: rawTitle,
      blogLabel: isKo ? '블로그' : 'Blog',
      blogUrl: isKo ? '/ko/blog' : '/blog',
      homeUrl: isKo ? `${SITE_URL}/ko` : `${SITE_URL}/`,
      canonicalUrl,
    }),

    SITE_HEADER_HTML: buildSiteHeaderHtml(lang, 'true', enUrl, koUrl),

    BREADCRUMB_LABEL: isKo ? '이동 경로' : 'Breadcrumb',
    HOME_URL: isKo ? '/ko' : '/',
    BREADCRUMB_HOME: isKo ? '홈' : 'Home',
    BLOG_URL: isKo ? '/ko/blog' : '/blog',
    BLOG_LABEL: isKo ? '블로그' : 'Blog',

    BODY: bodyHtml,
    META_LINE: buildMetaLineHtml(fm, lang, wordCount),

    CTA_HTML: buildCtaHtml(fm.slug, lang),

    INTERNAL_LINKS_HTML: buildInternalLinksHtml(internalLinks, lang),

    SITE_FOOTER_HTML: buildSiteFooterHtml(lang),
  };

  return substitute(template, tokens);
}

// --- Blog index page generator ---

function buildIndexPage(articles, lang) {
  const isKo = lang === 'ko';
  const pageTitle = isKo
    ? '블로그: Suno 요금제·업로드 권리·가사·후처리 | SunoDown'
    : 'Blog: Suno Plans, Upload Rights, Lyrics and Mastering | SunoDown';
  const pageDesc = isKo
    ? 'Suno 요금제별 다운로드 횟수, 유튜브 업로드 전 권리 확인, 가사 작성, DAW 후처리를 다루는 글 모음입니다. 출처와 확인 날짜를 함께 적습니다.'
    : 'Articles on what each Suno plan lets you download, rights checks before a YouTube upload, writing lyrics, and finishing a track in a DAW, with sources and check dates.';
  const canonicalUrl = isKo ? `${SITE_URL}/ko/blog` : `${SITE_URL}/blog`;
  const hreflangEn = `${SITE_URL}/blog`;
  const hreflangKo = `${SITE_URL}/ko/blog`;
  const ogImage = `${SITE_URL}/og/${isKo ? 'ko-blog' : 'blog'}.png`;

  const sortedArticles = [...articles].sort((a, b) => compareForIndex(a.fm, b.fm));

  const cardsHtml = sortedArticles.length > 0
    ? sortedArticles.map(({ fm }) => {
        const articleUrl = isKo ? `/ko/blog/${fm.slug}` : `/blog/${fm.slug}`;
        const title = escapeHtml(isKo ? fm.title : (fm.title_en || fm.title));
        const summary = escapeHtml(isKo ? fm.summary : (fm.summary_en || fm.summary));
        const dateLine = hasUpdate(fm)
          ? `${escapeHtml(fm.publishedAt)} · ${isKo ? '업데이트' : 'Updated'} ${escapeHtml(fm.updatedAt)}`
          : escapeHtml(fm.publishedAt);
        return `
          <a href="${articleUrl}" class="card">
            <div class="card-date">${dateLine}</div>
            <h2 class="card-title">${title}</h2>
            <p class="card-summary">${summary}</p>
          </a>`;
      }).join('\n')
    : `<p class="empty">${isKo ? '곧 첫 번째 글이 게시됩니다.' : 'First articles coming soon.'}</p>`;

  const heading = isKo ? '블로그' : 'Blog';
  const subheading = isKo
    ? '곡을 만들기 전후에 부딪히는 판단을 다룹니다. 어떤 요금제가 맞는지, 유튜브에 올려도 되는지, 가사를 어떻게 다듬을지, 마스터 피크를 어디에 둘지. 요금과 약관은 공식 페이지에서 확인한 날짜를 적고, 경험칙은 경험칙이라고 표시합니다. 파일 포맷과 태그 문제는 <a href="/ko/guide">가이드</a>에 있습니다.'
    : 'These posts are about decisions around a song: which plan fits, whether you may upload it, how to fix a lyric line, where to set the master ceiling. Prices and terms carry the date they were checked on the official page, and rules of thumb are labelled as such. File format and tagging problems are covered in the <a href="/guide">guides</a>.';

  const structuredData = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: pageTitle,
    description: pageDesc,
    url: canonicalUrl,
    inLanguage: lang,
    hasPart: sortedArticles.map(({ fm }) => ({
      '@type': 'Article',
      headline: isKo ? fm.title : (fm.title_en || fm.title),
      url: `${SITE_URL}${isKo ? '/ko' : ''}/blog/${fm.slug}`,
      datePublished: fm.publishedAt,
      dateModified: lastModified(fm),
    })),
  }, null, 2);

  return `<!DOCTYPE html>
<html lang="${lang}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />

    <!-- Google Analytics 4. Consent defaults to denied in the EEA/UK/CH until Google's
         consent message (AdSense Privacy & messaging) grants it; elsewhere it measures as usual. -->
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('consent', 'default', {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied',
        region: ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH']
      });
      gtag('js', new Date());
      gtag('config', 'G-DJ7782TP38');
    </script>
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-DJ7782TP38"></script>

    <title>${pageTitle}</title>
    <meta name="description" content="${pageDesc}" />
    <link rel="canonical" href="${canonicalUrl}" />

    <link rel="alternate" hreflang="en" href="${hreflangEn}" />
    <link rel="alternate" hreflang="ko" href="${hreflangKo}" />
    <link rel="alternate" hreflang="x-default" href="${hreflangEn}" />

    <meta property="og:type" content="website" />
    <meta property="og:title" content="${pageTitle}" />
    <meta property="og:description" content="${pageDesc}" />
    <meta property="og:url" content="${canonicalUrl}" />
    <meta property="og:site_name" content="SunoDown" />
    <meta property="og:image" content="${ogImage}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:locale" content="${isKo ? 'ko_KR' : 'en_US'}" />
    <meta property="og:locale:alternate" content="${isKo ? 'en_US' : 'ko_KR'}" />

    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${pageTitle}" />
    <meta name="twitter:description" content="${pageDesc}" />
    <meta name="twitter:image" content="${ogImage}" />

    <meta name="theme-color" content="#0a0a12" />
    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />

    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Outfit:wght@400;600;800;900&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="/site-header.css" />
    <link rel="stylesheet" href="/site-footer.css" />

    <script type="application/ld+json">
    ${structuredData}
    </script>

    <style>
      :root {
        --bg: #08080f;
        --bg-card: #111119;
        --border: #242430;
        --text: #ededf5;
        --text-soft: #c0c0d0;
        --text-mute: #6b6b80;
        --acc1: #c084fc;
        --acc2: #22d3ee;
        --acc3: #8b5cf6;
      }
      * { box-sizing: border-box; }
      html, body { background: var(--bg); margin: 0; padding: 0; }
      body {
        font-family: 'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        color: var(--text);
        line-height: 1.65;
        -webkit-font-smoothing: antialiased;
      }
      .wrap { max-width: 820px; margin: 0 auto; padding: 0 18px; }

      main { padding: 48px 0 80px; }

      .page-heading {
        font-size: clamp(28px, 4.5vw, 40px);
        font-weight: 900;
        line-height: 1.18;
        letter-spacing: -0.03em;
        margin: 0 0 12px;
        background: linear-gradient(120deg, var(--acc1), var(--acc2));
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
      }
      .page-sub {
        color: var(--text-soft);
        font-size: 17px;
        margin: 0 0 40px;
      }
      .page-sub a { color: var(--acc2); }

      .card-grid {
        display: grid;
        gap: 16px;
      }
      .card {
        display: block;
        background: var(--bg-card);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 22px 24px;
        text-decoration: none;
        transition: border-color 0.15s;
      }
      .card:hover { border-color: var(--acc3); }
      .card-date {
        color: var(--text-mute);
        font-size: 12px;
        margin-bottom: 8px;
        font-family: 'DM Mono', monospace;
      }
      .card-title {
        font-size: 1.15rem;
        font-weight: 800;
        color: #fff;
        margin: 0 0 8px;
        letter-spacing: -0.01em;
        line-height: 1.3;
        background: none;
        -webkit-text-fill-color: unset;
      }
      .card-summary {
        color: var(--text-soft);
        font-size: 14px;
        margin: 0;
        line-height: 1.6;
      }
      .empty {
        color: var(--text-mute);
        font-size: 15px;
        text-align: center;
        padding: 48px 0;
      }
    </style>
  </head>
  <body>
    ${buildSiteHeaderHtml(lang, 'page', '/blog', '/ko/blog')}

    <main>
      <div class="wrap">
        <h1 class="page-heading">${heading}</h1>
        <p class="page-sub">${subheading}</p>
        <div class="card-grid">
          ${cardsHtml}
        </div>
      </div>
    </main>

    ${buildSiteFooterHtml(lang)}
  </body>
</html>`;
}

// --- Main ---

async function main() {
  let files = [];
  try {
    files = await readdir(CONTENT_DIR);
  } catch {
    // content/blog/ missing — fall through with empty list, indexes regenerate as "no articles"
  }

  const koFiles = files.filter(f => f.endsWith('.ko.md') && !f.startsWith('_'));
  const template = await readFile(TEMPLATE_PATH, 'utf8');
  const articles = [];

  // Pass 1: parse every post so related links can resolve target titles.
  for (const koFile of koFiles) {
    const koPath = join(CONTENT_DIR, koFile);
    const slug = koFile.replace(/\.ko\.md$/, '');
    const enFile = `${slug}.en.md`;
    const enPath = join(CONTENT_DIR, enFile);

    const koRaw = await readFile(koPath, 'utf8');
    const { fm, body: koBody } = parseFrontmatter(koRaw, koPath);
    validateFrontmatter(fm, koPath);

    // slug in filename must match frontmatter slug
    if (fm.slug !== slug) {
      throw new Error(
        `Slug mismatch in ${koPath}: filename slug "${slug}" !== frontmatter slug "${fm.slug}"`
      );
    }

    let enBody = koBody;
    if (existsSync(enPath)) {
      enBody = (await readFile(enPath, 'utf8')).trim();
    } else {
      console.warn(`[build-blog] WARN: no English source for "${slug}" — using Korean body as fallback`);
    }

    articles.push({
      fm,
      koPath,
      koBody: stripTodoComments(koBody, koPath),
      enBody: stripTodoComments(enBody, existsSync(enPath) ? enPath : koPath),
    });
  }

  const postsBySlug = new Map(articles.map(a => [a.fm.slug, a]));

  // Pass 2: render each post in both languages.
  for (const { fm, koPath, koBody, enBody } of articles) {
    const slug = fm.slug;
    const koWordCount = countWords(koBody);
    const enWordCount = countWords(enBody);

    const koBodyHtml = marked.parse(koBody);
    const enBodyHtml = marked.parse(enBody);

    const enUrl = `/blog/${slug}`;
    const koUrl = `/ko/blog/${slug}`;

    const linksFor = lang => (fm.internalLinks || [])
      .map(href => resolveInternalLink(href, lang, postsBySlug, koPath));

    const koHtml = await generateArticle(template, fm, koBodyHtml, 'ko', enUrl, koUrl, koWordCount, linksFor('ko'));
    const enHtml = await generateArticle(template, fm, enBodyHtml, 'en', enUrl, koUrl, enWordCount, linksFor('en'));

    const koOutDir = join(ROOT, 'public', 'ko', 'blog', slug);
    const enOutDir = join(ROOT, 'public', 'blog', slug);

    await mkdir(koOutDir, { recursive: true });
    await mkdir(enOutDir, { recursive: true });

    await writeFile(join(koOutDir, 'index.html'), koHtml, 'utf8');
    console.log(`[build-blog] public/ko/blog/${slug}/index.html`);

    await writeFile(join(enOutDir, 'index.html'), enHtml, 'utf8');
    console.log(`[build-blog] public/blog/${slug}/index.html`);
  }

  // Generate blog index pages
  const koIndexHtml = buildIndexPage(articles, 'ko');
  const enIndexHtml = buildIndexPage(articles, 'en');

  const koIndexDir = join(ROOT, 'public', 'ko', 'blog');
  const enIndexDir = join(ROOT, 'public', 'blog');

  await mkdir(koIndexDir, { recursive: true });
  await mkdir(enIndexDir, { recursive: true });

  await writeFile(join(koIndexDir, 'index.html'), koIndexHtml, 'utf8');
  console.log('[build-blog] public/ko/blog/index.html');

  await writeFile(join(enIndexDir, 'index.html'), enIndexHtml, 'utf8');
  console.log('[build-blog] public/blog/index.html');

  console.log(`[build-blog] done — ${articles.length} article(s) processed`);
}

main().catch(err => {
  console.error(`[build-blog] ERROR: ${err.message}`);
  process.exit(1);
});
