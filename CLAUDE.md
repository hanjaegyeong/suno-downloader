# SunoDown — 브라우저 오디오 도구

MP3·WAV를 브라우저 안에서 분석·자르기·태그 편집하는 정적 사이트 + 가이드/블로그. (옛 Suno 다운로더는 2026-12 종료)

## 핵심 목표

- 도구 3종(`/tools/audio-analyzer`, `/tools/audio-trimmer`, `/tools/metadata-editor`, ko/ja 동일)만 존재. 순수 정적 HTML + 바닐라 JS, 서버 API 미사용 — 파일은 브라우저 밖으로 나가지 않음
- 홈(`/`, `/ko`, `/ja`)은 전체 내용이 원본 HTML에 있는 정적 페이지. 도구 카드 섹션 `#tools`가 진입점 (도구 허브 페이지 없음)
- **Suno 다운로더는 2026-12에 종료**: Suno가 모든 트랙의 `audio_url`을 `/api/forbidden`으로 반환하고 CDN은 403을 돌려줘 외부 도구로는 파일을 받을 수 없음. 서명 URL 우회는 하지 않음. Suno API·플레이리스트·쿠키(Clerk) 기능을 다시 추가하지 않음
- 플레이리스트 메타데이터 내보내기(CSV/JSON)·MP3 vs WAV 비교 도구·Playlist Exporter·`/tools` 허브도 다시 추가하지 않음
- 종료 사실은 홈(`#downloader`)·FAQ·소개에 고지하고, 곡 저장은 Suno 자체 다운로드 가이드(`/guide/how-to-download-suno-playlist`)로 안내
- Suno 약관 검토 기록: `docs/suno-terms-review.md`

## 기술 스택

- **프론트엔드**: 정적 HTML + 바닐라 JS (프레임워크·번들러 없음)
- **백엔드**: Express 4 (Node.js 20) — 정적 파일 서빙, 301, 404만 담당
- **빌드**: Node 스크립트 (블로그 Markdown → HTML, sitemap, OG 이미지, `public/` → `dist/` 복사)
- **배포**: Fly.io (Docker, 도쿄 리전)
- **CI/CD**: GitHub Actions → Fly.io 자동 배포 (master push)
- **도메인**: https://suno-down.com (Cloudflare Registrar, 만료일 2027-04-05)

## 프로젝트 구조

```
├── server.js                  — Express (호스트 리다이렉트, 301, 클린 URL, 404, 캐시 헤더)
├── public/                    — 사이트 원본. 그대로 dist/로 복사됨
│   ├── index.html, ko/, ja/   — 홈 3개 언어 (스타일 home.css)
│   ├── site-header.css, site-footer.css — 전 페이지 공통 헤더·푸터
│   ├── tools/                 — 도구 페이지 (ko/ja는 public/ko|ja/tools/), 공통 스타일 toolkit.css
│   │   ├── audio-tools.js     — 분석기 (파서·DSP·UI)
│   │   ├── metadata-editor.js — 태그 편집기 (ID3v2.3/WAV INFO 쓰기, 일괄 이름 변경)
│   │   ├── audio-trimmer.js   — 자르기 (페이드, WAV/MP3 내보내기)
│   │   └── vendor/            — jszip.min.js(태그 편집기 ZIP), lame.min.js(LGPL MP3 인코더, 지연 로드)
│   ├── guide/                 — 가이드 허브 + 가이드 5종 × en/ko/ja
│   ├── about|privacy|terms|faq|contact/ — 각각 en/ko/ja URL
│   └── blog/                  — 생성물 (원본은 content/blog/*.md, en/ko만)
├── content/blog/              — 블로그 원고
├── scripts/                   — build-blog, build-sitemap, og/build-og, build-dist
├── docs/                      — 내부 문서
├── Dockerfile, fly.toml, .github/workflows/fly-deploy.yml
```

## 핵심 아키텍처 결정

- **제거된 API**: `/api/*`는 410 JSON + noindex. robots.txt에서 막지 않음 (크롤러가 410을 볼 수 있어야 함)
- **옛 쿠키 정리**: 홈 `<head>`의 인라인 스크립트가 localStorage의 `suno_clerk_cookie`·`suno_session_id`를 삭제. `sunodown-lang`은 유지 (영어 홈의 한국어·일본어 안내 링크가 사용)
- **301**: server.js `REDIRECTS`에 모아 두고 콘텐츠 페이지보다 먼저 등록. 삭제한 페이지는 여기에 추가
- **프로덕션 리다이렉트**: fly.dev, kro.kr, www → suno-down.com 301
- **404 처리**: 미등록 경로와 `/404.html` 직접 요청은 404 + `X-Robots-Tag: noindex` (soft-404 금지)
- **캐시**: 파일명에 해시가 없으므로 HTML·CSS·JS는 no-cache(ETag 재검증), 이미지 등은 7일
- **광고**: AdSense 자동 광고. 로더는 홈·블로그 글·가이드·도구·FAQ·about에만 (블로그 목록·개인정보·약관·문의·404 제외). 도구 영역에 수동 광고 슬롯 금지
- **새 정적 페이지 추가 시**: `server.js` PER_LANGUAGE_PAGES, `scripts/build-sitemap.mjs`(가이드는 GUIDE_LASTMOD, 도구는 TOOL_PATHS, 그 외 STATIC_PAGES), `scripts/og/pages.mjs` 세 곳 모두 등록
- **다국어**: 페이지마다 en(접두어 없음)/ko/ja 실제 URL + 상호 hreflang. 블로그만 ja 없음
- **내비 순서**: 가이드 · 블로그 · FAQ · 소개. 푸터는 첫 줄 도구 3종, 둘째 줄 사이트 링크. 정적 페이지와 `scripts/templates`·`build-blog.mjs`를 동일하게 유지
- **GA4 이벤트**: tool_analyze, tool_metadata_save, tool_trim — 제목·파일명·태그 전송 금지
- **분석**: GA4(`G-DJ7782TP38`)는 광고와 달리 전 페이지 `<head>`에 인라인. EEA·영국·스위스는 동의 모드 기본 denied (Google CMP 동의 후 수집)
- **날짜 표기**: 페이지 "업데이트" 날짜·sitemap lastmod는 실제 내용 변경 시에만 갱신 (Docker 빌드에 .git 없음 → 날짜는 명시값)
- **측정값**: 홈·가이드의 수치는 실제 실행한 결과만 사용하고 명령·버전을 함께 공개 (합성음 사용 사실 명시)

## 코딩 컨벤션

- 한국어 UI, 영어 코드
- 도구 JS는 빌드 없이 브라우저에서 바로 실행되는 IIFE. UI 문자열은 파일 안 `en/ko/ja` 사전
- 환경변수: `PORT`, `NODE_ENV`

## 개발 환경

```bash
npm install
npm run dev       # 블로그 생성 후 public/을 :3000에서 바로 서빙
npm run build     # 블로그·sitemap·OG 생성 후 dist/로 복사
npm run start     # NODE_ENV=production, dist/ 서빙
```

---

## 플랜 원칙

- 각 항목은 제목·헤딩 없이 `-`로 한 줄만 작성한다. 부가 정보 없음.
- 구체적 구현 계획은 `/start-phase`로 시작한 뒤 PLAN-CURRENT.md에서 진행.
- 완료 내용은 PLAN-DONE.md에서 관리한다.
- "무엇을 구현할지"가 아니라 생각해야 할 문제를 적는다.
- CLAUDE.md가 프로젝트의 단일 진실 소스.

## 플랜 관리 흐름

플랜 파일 3종:
- `PLAN.md` — 마스터 백로그 (전체 구현 계획)
- `PLAN-CURRENT.md` — 현재 진행 중인 항목 (체크리스트 + 진행 로그)
- `PLAN-DONE.md` — 완료된 항목 아카이브

```
/start-phase
  │  PLAN.md에서 최상단 항목 추출
  │  → PLAN-CURRENT.md에 체크리스트 생성
  │  → PLAN.md에 (진행 중) 표시
  │
  ▼  구현 작업 진행
  │
  │  [자동] Stop 훅 — 매 턴 종료 시
  │  파일 변경 감지 → PLAN-CURRENT.md 업데이트 알림
  │
  ▼  모든 체크리스트 완료
  │
/complete-phase
     PLAN-CURRENT.md → PLAN-DONE.md에 아카이빙
     → PLAN.md에 [x] 체크 + 완료 날짜
     → PLAN-CURRENT.md 초기화
```

### 훅

| 이벤트 | 대상 | 동작 |
|--------|------|------|
| `PostToolUse` | `Edit\|Write` | CLAUDE.md 동기화 알림 |
| `Stop` | 전체 | PLAN-CURRENT.md 진행 상황 업데이트 알림 |
