# SunoDown

MP3·WAV 파일을 브라우저 안에서 분석하고, 자르고, 태그를 편집하는 무료 도구 사이트입니다. 파일은 서버로 업로드되지 않습니다.

**https://suno-down.com** (English / 한국어 / 日本語)

- 오디오 분석기: 비트레이트, 샘플레이트, 레벨, 파형, 스펙트럼, 추정 컷오프
- 오디오 자르기: 구간 선택, 페이드, 무음 자르기, WAV/MP3 저장
- 태그 편집기: 여러 파일의 태그·커버·파일명 일괄 편집

Suno 플레이리스트 다운로더는 Suno가 외부 도구에 곡을 제공하지 않게 되어 2026년 12월에 종료했습니다.

## Development

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # dist/ 생성
npm run start    # 프로덕션 모드로 dist/ 서빙
```

Cloudflare Workers(정적 파일)로 서비스하며, 수동 배포는 `npm run deploy`입니다. `master`에 push하면 pre-push 훅(`scripts/deploy-on-push.sh`)이 자동 배포합니다. 구조와 규칙은 [CLAUDE.md](CLAUDE.md)를 참고하세요.
