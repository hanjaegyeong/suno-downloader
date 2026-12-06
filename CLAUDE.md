# SunoDown — Suno 다운로더 + 오디오 툴킷

공개 Suno 플레이리스트를 MP3/WAV로 다운로드하는 웹앱 + 브라우저 로컬 오디오 툴킷(오디오 분석기·태그 편집기·오디오 자르기) + 가이드/블로그 지식 베이스.

## 핵심 목표

Suno 플레이리스트 URL만 입력하면 **전곡 일괄 다운로드**(ZIP) 또는 개별 다운로드를 지원.
- MP3: 무료, 인증 불필요. **공개 플레이리스트만** 지원 (플레이리스트 조회에 사용자 인증을 보내지 않음 → 비공개 불가)
- WAV: Suno Pro 계정 쿠키 필요 (Clerk 세션 관리)
- 툴킷: 도구 3종(`/tools/audio-analyzer`, `/tools/metadata-editor`, `/tools/audio-trimmer`, ko/ja 동일)만 존재. 순수 정적 HTML + 바닐라 JS, 서버 API 미사용 — 파일은 브라우저 밖으로 나가지 않음. 허브 페이지 없음: 홈의 `#tools` 섹션(ToolkitPromo)이 진입점
- 플레이리스트 메타데이터 내보내기(CSV/JSON 등)·MP3 vs WAV 비교 도구·Playlist Exporter·`/tools` 허브는 제거됨 — 다시 추가하지 않음. 옛 URL은 server.js에서 301 (`/tools`→`/#tools`, `*/audio-compare`→같은 언어 분석기, `*/playlist-exporter`→`/`)
- Suno 약관(2026-09-03 시행)은 Suno 제공 채널 외 다운로드와 그 사본의 상업적 이용을 금지 → 사이트 문구는 이를 숨기지 않고 고지 (`docs/suno-terms-review.md`)

## 기술 스택

- **프론트엔드**: React 18 + Vite 5
- **백엔드**: Express 4 (Node.js 20)
- **ZIP 생성**: JSZip
- **다국어**: 자체 i18n (한국어/영어/일본어)
- **배포**: Fly.io (Docker, 도쿄 리전)
- **CI/CD**: GitHub Actions → Fly.io 자동 배포 (master push)
- **도메인**: https://suno-down.com (Cloudflare Registrar, 만료일 2027-04-05)

## 프로젝트 구조

```
├── server.js                  — Express 백엔드 (Clerk 세션, API 프록시, curl 스트리밍)
├── src/
│   ├── App.jsx                — 메인 앱 컴포넌트
│   ├── main.jsx               — 엔트리 포인트
│   ├── i18n.js                — 다국어 시스템
│   ├── styles.css             — 글로벌 스타일
│   └── components/
│       ├── Downloader.jsx     — 플레이리스트 URL 입력 & 페칭
│       ├── SongList.jsx       — 트랙 목록 & 다운로드 UI
│       ├── HomeGuide.jsx      — 홈 사용법·FAQ 섹션 (ko/en/ja)
│       ├── BackupInfo.jsx     — 홈 백업 필요성 섹션 (ko/en/ja)
│       └── ToolkitPromo.jsx   — 홈 오디오 툴킷 섹션 `#tools` (분석기·태그 편집기·자르기 카드 3개)
│   ├── dlUtils.js             — 플레이리스트 입력 파서·HTTP 상태/오류 분류 (순수 함수)
│   └── analytics.js           — GA4 이벤트 헬퍼 (gtag 있을 때만)
├── public/tools/              — 툴킷 정적 페이지 (ko/ja는 public/ko|ja/tools/), 공통 스타일 toolkit.css. 허브 index.html 없음
│   ├── audio-analyzer/        — audio-tools.js(+css) (파서·DSP·UI)
│   ├── metadata-editor/       — metadata-editor.js (ID3v2.3/WAV INFO 쓰기, 일괄 이름 변경), vendor/jszip.min.js
│   └── audio-trimmer/         — audio-trimmer.js(+css), vendor/lame.min.js (LGPL MP3 encoder, lazy-loaded)
├── public/guide/index.html    — 가이드 허브(지식 베이스), 가이드 5종 × ko/en/ja
├── docs/suno-terms-review.md  — Suno 약관 원문 인용·리스크 검토
├── vite.config.js             — Vite 빌드 설정 (dev proxy /api → :3000)
├── Dockerfile                 — 멀티스테이지 Docker 빌드
├── fly.toml                   — Fly.io 배포 설정
└── .github/workflows/
    └── fly-deploy.yml         — GitHub Actions 배포 워크플로우
```

## API 엔드포인트

| 메서드 | 경로 | 설명 |
|--------|------|------|
| GET | `/api/playlist/:id?page=N` | 플레이리스트 메타데이터 (curl 프록시) |
| POST | `/api/auth/cookie` | Clerk 세션 초기화 (__client 쿠키) |
| GET | `/api/auth/status` | 세션 상태 확인 |
| DELETE | `/api/auth` | 로그아웃 |
| POST | `/api/wav/convert/:clipId` | WAV 변환 트리거 (Pro 필요) |
| GET | `/api/wav/url/:clipId` | WAV 파일 URL 폴링 (Pro 필요) |
| GET | `/api/audio?url=&name=` | 오디오 스트리밍 다운로드 (curl) |
| GET | `/api/image?url=` | 이미지 CDN 프록시 |

## 핵심 아키텍처 결정

- **curl 기반 HTTP**: Node.js의 TLS 핑거프린트가 Cloudflare에 차단됨 → curl subprocess로 우회
- **Clerk 세션 관리**: JWT 50초 자동 갱신, 동시 리프레시 락, 쿠키 기반 자동 복구
- **허용 호스트**: `*.suno.ai`, `*.suno.com` CDN만 허용 (SSRF 방지)
- **프로덕션 리다이렉트**: fly.dev, kro.kr → suno-down.com 301 리다이렉트
- **404 처리**: 미등록 경로는 404 + `X-Robots-Tag: noindex`로 404.html 응답 (soft-404 금지)
- **광고**: AdSense 자동 광고. 로더는 홈·블로그·가이드·도구·FAQ·about에만 (개인정보·약관·문의·404 제외). 도구 영역에 수동 광고 슬롯 금지
- **새 정적 페이지 추가 시**: `server.js` CONTENT_PAGES, `scripts/build-sitemap.mjs`(가이드는 GUIDE_LASTMOD, 도구는 TOOL_PATHS), `scripts/og/pages.mjs` 세 곳 모두 등록
- **내비 순서**: 가이드(허브 `/guide`) · 블로그 · FAQ · 소개 — 정적 페이지·`build-blog.mjs`·App.jsx·index.html fallback 동일 유지 (도구 메뉴 없음, 도구는 홈 `#tools`와 도구 페이지 상단 `.tk-switcher`로 연결)
- **세션 만료**: Clerk 세션은 마지막 사용(`lastUsedAt`) 기준 2시간 무사용 시 정리. 재연결 시 이전 세션 ID를 보내 교체(누적 금지)
- **GA4 이벤트**: playlist_load, download_start/complete/fail, tool_analyze, tool_metadata_save, tool_trim — 제목·ID·파일명 전송 금지
- **분석**: GA4(`G-DJ7782TP38`)는 광고와 달리 전 페이지 `<head>`에 인라인. EEA·영국·스위스는 동의 모드 기본 denied (Google CMP 동의 후 수집)
- **날짜 표기**: 페이지 "업데이트" 날짜·sitemap lastmod는 실제 내용 변경 시에만 갱신 (Docker 빌드에 .git 없음 → 날짜는 명시값)

## 코딩 컨벤션

- 한국어 UI, 영어 코드
- JSX 컴포넌트는 `export default function` 스타일
- 환경변수: `PORT`, `NODE_ENV`
- curl은 `--silent --location --compressed` 기본 플래그
- CDN 호스트 화이트리스트 검증 필수 (`isAllowedHost`)

## 개발 환경

```bash
npm install
npm run dev       # Express(:3000) + Vite(:5173) 동시 실행
npm run build     # Vite 프로덕션 빌드 → dist/
npm run start     # NODE_ENV=production 서버 실행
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
