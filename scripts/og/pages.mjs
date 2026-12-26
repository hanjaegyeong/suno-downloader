// Per-page OG image metadata. The `slug` field is used as the output PNG
// filename and must match the og:image URL referenced in each HTML head.
// Text is intentionally Latin-only — CJK strings would require bundling a
// Noto CJK font (~10MB+); the page's og:title already conveys language.

export const pages = [
  // Home, about, privacy, terms — 3 languages
  {
    slug: 'home',
    title: 'Analyze, Trim and Tag Audio Files',
    subtitle: 'MP3 & WAV  ·  In Your Browser  ·  No Upload',
    badge: 'EN  ·  FREE',
  },
  {
    slug: 'ko-home',
    title: 'Analyze, Trim and Tag Audio Files',
    subtitle: 'MP3 & WAV  ·  In Your Browser  ·  No Upload',
    badge: 'KO  ·  FREE',
  },
  {
    slug: 'ja-home',
    title: 'Analyze, Trim and Tag Audio Files',
    subtitle: 'MP3 & WAV  ·  In Your Browser  ·  No Upload',
    badge: 'JA  ·  FREE',
  },
  {
    slug: 'about',
    title: 'About SunoDown',
    subtitle: 'Browser-Based Audio Tools  ·  How the Site Is Run',
    badge: 'EN  ·  ABOUT',
  },
  {
    slug: 'ko-about',
    title: 'About SunoDown',
    subtitle: 'Browser-Based Audio Tools  ·  How the Site Is Run',
    badge: 'KO  ·  ABOUT',
  },
  {
    slug: 'ja-about',
    title: 'About SunoDown',
    subtitle: 'Browser-Based Audio Tools  ·  How the Site Is Run',
    badge: 'JA  ·  ABOUT',
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    subtitle: 'What the site collects, and what it never receives',
    badge: 'EN  ·  LEGAL',
  },
  {
    slug: 'ko-privacy',
    title: 'Privacy Policy',
    subtitle: 'What the site collects, and what it never receives',
    badge: 'KO  ·  LEGAL',
  },
  {
    slug: 'ja-privacy',
    title: 'Privacy Policy',
    subtitle: 'What the site collects, and what it never receives',
    badge: 'JA  ·  LEGAL',
  },
  {
    slug: 'terms',
    title: 'Terms of Service',
    subtitle: 'Permitted use, copyright, disclaimer',
    badge: 'EN  ·  LEGAL',
  },
  {
    slug: 'ko-terms',
    title: 'Terms of Service',
    subtitle: 'Permitted use, copyright, disclaimer',
    badge: 'KO  ·  LEGAL',
  },
  {
    slug: 'ja-terms',
    title: 'Terms of Service',
    subtitle: 'Permitted use, copyright, disclaimer',
    badge: 'JA  ·  LEGAL',
  },

  // Contact — 3 languages
  {
    slug: 'contact',
    title: 'Contact SunoDown',
    subtitle: 'Support  ·  Bug Reports  ·  Copyright / DMCA',
    badge: 'EN  ·  CONTACT',
  },
  {
    slug: 'ko-contact',
    title: 'Contact SunoDown',
    subtitle: 'Support  ·  Bug Reports  ·  Copyright / DMCA',
    badge: 'KO  ·  CONTACT',
  },
  {
    slug: 'ja-contact',
    title: 'Contact SunoDown',
    subtitle: 'Support  ·  Bug Reports  ·  Copyright / DMCA',
    badge: 'JA  ·  CONTACT',
  },

  // FAQ — 3 languages
  {
    slug: 'faq',
    title: 'SunoDown FAQ',
    subtitle: 'Tools · Formats · Privacy · Suno Downloads',
    badge: 'EN  ·  FAQ',
  },
  {
    slug: 'ko-faq',
    title: 'SunoDown FAQ',
    subtitle: 'Tools · Formats · Privacy · Suno Downloads',
    badge: 'KO  ·  FAQ',
  },
  {
    slug: 'ja-faq',
    title: 'SunoDown FAQ',
    subtitle: 'Tools · Formats · Privacy · Suno Downloads',
    badge: 'JA  ·  FAQ',
  },

  // Guide: how-to-download-suno-playlist
  {
    slug: 'guide-how-to-download-suno-playlist',
    title: 'How to Save Songs from Suno',
    subtitle: 'Using Suno\'s own download features',
    badge: 'EN  ·  GUIDE',
  },
  {
    slug: 'ko-guide-how-to-download-suno-playlist',
    title: 'How to Save Songs from Suno',
    subtitle: 'Using Suno\'s own download features',
    badge: 'KO  ·  GUIDE',
  },
  {
    slug: 'ja-guide-how-to-download-suno-playlist',
    title: 'How to Save Songs from Suno',
    subtitle: 'Using Suno\'s own download features',
    badge: 'JA  ·  GUIDE',
  },

  // Guide: mp3-bitrate-test
  {
    slug: 'guide-mp3-bitrate-test',
    title: 'MP3 Bitrate Test',
    subtitle: '128, 192 and 320 kbps measured, with the commands',
    badge: 'EN  ·  GUIDE',
  },
  {
    slug: 'ko-guide-mp3-bitrate-test',
    title: 'MP3 Bitrate Test',
    subtitle: '128, 192 and 320 kbps measured, with the commands',
    badge: 'KO  ·  GUIDE',
  },
  {
    slug: 'ja-guide-mp3-bitrate-test',
    title: 'MP3 Bitrate Test',
    subtitle: '128, 192 and 320 kbps measured, with the commands',
    badge: 'JA  ·  GUIDE',
  },

  // Guide: suno-mp3-vs-wav
  {
    slug: 'guide-suno-mp3-vs-wav',
    title: 'Suno MP3 vs WAV',
    subtitle: 'What each format keeps and loses',
    badge: 'EN  ·  GUIDE',
  },
  {
    slug: 'ko-guide-suno-mp3-vs-wav',
    title: 'Suno MP3 vs WAV',
    subtitle: 'What each format keeps and loses',
    badge: 'KO  ·  GUIDE',
  },
  {
    slug: 'ja-guide-suno-mp3-vs-wav',
    title: 'Suno MP3 vs WAV',
    subtitle: 'What each format keeps and loses',
    badge: 'JA  ·  GUIDE',
  },

  // Blog index pages
  {
    slug: 'blog',
    title: 'SunoDown Blog',
    subtitle: 'AI Music  ·  Tips  ·  Guides',
    badge: 'EN  ·  BLOG',
  },
  {
    slug: 'ko-blog',
    title: 'SunoDown Blog',
    subtitle: 'AI Music  ·  Tips  ·  Guides',
    badge: 'KO  ·  BLOG',
  },

  // Blog: suno-lyrics-prompt-tips
  {
    slug: 'blog-suno-lyrics-prompt-tips',
    title: 'Suno AI Lyrics Prompt Guide',
    subtitle: 'Lyrics  ·  Prompts  ·  Quality Tips',
    badge: 'EN  ·  BLOG',
  },
  {
    slug: 'ko-blog-suno-lyrics-prompt-tips',
    title: 'Suno AI Lyrics Prompt Guide',
    subtitle: 'Lyrics  ·  Prompts  ·  Quality Tips',
    badge: 'KO  ·  BLOG',
  },

  // Blog: suno-pro-value-analysis
  {
    slug: 'blog-suno-pro-value-analysis',
    title: 'Suno Pro Value Analysis',
    subtitle: 'Credits  ·  WAV  ·  Is It Worth It?',
    badge: 'EN  ·  BLOG',
  },
  {
    slug: 'ko-blog-suno-pro-value-analysis',
    title: 'Suno Pro Value Analysis',
    subtitle: 'Credits  ·  WAV  ·  Is It Worth It?',
    badge: 'KO  ·  BLOG',
  },

  // Blog: daw-post-processing
  {
    slug: 'blog-daw-post-processing',
    title: 'DAW Post-Processing for AI Music',
    subtitle: 'EQ  ·  Mastering  ·  Export',
    badge: 'EN  ·  BLOG',
  },
  {
    slug: 'ko-blog-daw-post-processing',
    title: 'DAW Post-Processing for AI Music',
    subtitle: 'EQ  ·  Mastering  ·  Export',
    badge: 'KO  ·  BLOG',
  },

  // Blog: youtube-content-with-ai-music
  {
    slug: 'blog-youtube-content-with-ai-music',
    title: 'YouTube Content with AI Music',
    subtitle: 'Workflow  ·  Copyright  ·  Monetization',
    badge: 'EN  ·  BLOG',
  },
  {
    slug: 'ko-blog-youtube-content-with-ai-music',
    title: 'YouTube Content with AI Music',
    subtitle: 'Workflow  ·  Copyright  ·  Monetization',
    badge: 'KO  ·  BLOG',
  },

  // Audio Toolkit — same image for all languages
  {
    slug: 'tools-audio-analyzer',
    title: 'Audio Analyzer',
    subtitle: 'Format  ·  Bitrate  ·  Spectrum  ·  Metadata',
    badge: 'TOOLS',
  },
  {
    slug: 'tools-metadata-editor',
    title: 'Tag Editor',
    subtitle: 'ID3 & WAV Tags  ·  Cover Art  ·  Batch Rename',
    badge: 'TOOLS',
  },
  {
    slug: 'tools-audio-trimmer',
    title: 'Audio Trimmer',
    subtitle: 'Cut  ·  Fade In/Out  ·  Trim Silence  ·  WAV/MP3',
    badge: 'TOOLS',
  },
  {
    slug: 'guide',
    title: 'SunoDown Guides',
    subtitle: 'Formats  ·  Bitrate  ·  Metadata  ·  Troubleshooting',
    badge: 'GUIDES',
  },
  {
    slug: 'guide-audio-metadata-guide',
    title: 'Audio Metadata Guide',
    subtitle: 'Tags  ·  Cover Art  ·  File Naming',
    badge: 'EN  ·  GUIDE',
  },
  {
    slug: 'ko-guide-audio-metadata-guide',
    title: 'Audio Metadata Guide',
    subtitle: 'Tags  ·  Cover Art  ·  File Naming',
    badge: 'KO  ·  GUIDE',
  },
  {
    slug: 'ja-guide-audio-metadata-guide',
    title: 'Audio Metadata Guide',
    subtitle: 'Tags  ·  Cover Art  ·  File Naming',
    badge: 'JA  ·  GUIDE',
  },
  {
    slug: 'guide-audio-file-troubleshooting',
    title: 'Audio File Troubleshooting',
    subtitle: 'Playback  ·  Duration  ·  Tags  ·  Damaged Files',
    badge: 'EN  ·  GUIDE',
  },
  {
    slug: 'ko-guide-audio-file-troubleshooting',
    title: 'Audio File Troubleshooting',
    subtitle: 'Playback  ·  Duration  ·  Tags  ·  Damaged Files',
    badge: 'KO  ·  GUIDE',
  },
  {
    slug: 'ja-guide-audio-file-troubleshooting',
    title: 'Audio File Troubleshooting',
    subtitle: 'Playback  ·  Duration  ·  Tags  ·  Damaged Files',
    badge: 'JA  ·  GUIDE',
  },
];
