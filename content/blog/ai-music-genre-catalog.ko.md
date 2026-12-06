---
schemaVersion: 1
slug: ai-music-genre-catalog
title: "AI 음악 장르 카탈로그: Suno 스타일 프롬프트용 장르·악기·무드 디스크립터 모음"
title_en: "AI Music Genre Catalog: Genre, Instrument, and Mood Descriptors for Suno Style Prompts"
summary: "Suno 스타일 입력란에 쓸 수 있는 장르·악기·무드·시대·지역 디스크립터를 카탈로그로 정리하고, 조합 규칙과 프롬프트 작성 순서를 더했습니다. 결과는 모델에 따라 달라질 수 있습니다."
summary_en: "A catalog of genre, instrument, mood, era, and region descriptors for the Suno style field, with combination rules and a step-by-step way to build a prompt. Results vary by model."
publishedAt: 2026-05-30
updatedAt: 2026-12-07
order: 6
ogSubtitle: "Genres · Sub-genres · Instruments · Moods"
tags: [suno, genres, prompt]
internalLinks:
  - /
  - /ko/blog/suno-lyrics-prompt-tips
  - /ko/blog/daw-post-processing
---

> 2026-12-07 업데이트: "87개" 등 맞지 않던 개수 표기와 근거 없는 수치("30% 이상 다른 곡")·1인칭 테스트 서술을 제거했습니다. 디스크립터의 BPM·악기 설명은 장르의 일반적 특징이며 Suno 동작을 보장하지 않는다는 점을 명시하고, 프롬프트 작성 순서와 예시를 추가했습니다.

## 장르 이름은 톤·악기 편성의 방향을 잡아 준다

Suno의 `Style of Music` 입력란에 적는 단어는 곡의 방향에 큰 영향을 준다. "pop"만 적을 때와 "synthwave 80s retro"를 적을 때는 BPM·악기 편성·보컬 톤·믹스 색감이 달라지는 경향이 있다. 같은 가사라도 장르 디스크립터에 따라 전혀 다른 곡이 나올 수 있다.

장르 디스크립터는 BPM 범위, 주력 악기, 보컬 처리, 믹스 톤을 한꺼번에 연상시키는 단어다. 예를 들어 `lo-fi hip hop`은 일반적으로 느린 템포, 따뜻한 건반, 비닐 노이즈 같은 요소와 연결되는 장르 이름이다. 이 글에 적은 BPM과 악기는 그 장르의 일반적인 특징이며, Suno가 그대로 따른다는 보장은 없다(공식 문서에서 확인한 동작이 아니다). BPM이나 악기를 직접 지정해야 한다면 스타일 입력란에 따로 적는다.

잘 잡히는 디스크립터와 그렇지 않은 디스크립터가 있다는 것이 일반적인 사용 경험이다. `neoclassical darkwave` 같은 niche 합성어는 결과가 들쭉날쭉하다는 이야기가 많고, `synthwave`, `trap`, `bossa nova` 같은 표준 장르명은 비교적 일관된 편이다. 이 글은 장르·악기·무드·시대·지역 디스크립터를 5개 카테고리로 정리한다. 모델 버전이 바뀌면 반응도 달라질 수 있으므로 목록은 "시도해 볼 후보"로 읽는다.

디스크립터를 고르는 기본 전략은 이렇다. 표준 장르 하나에서 출발해 무드·악기 키워드로 좁히고, 마음에 들지 않으면 한 번에 하나씩만 바꿔 비교한다. 이는 작성자의 작업 방식일 뿐 공식 권장 사항이 아니다.

## 5개 계열의 메인 장르와 서브장르

먼저 표준적인 메인 장르 5개 계열과 그 안의 서브장르를 정리한다. 메인 장르만 적어도 방향은 잡히고, 서브장르를 더하면 톤이 좁혀지는 경향이 있다. 항목 옆의 BPM·악기 설명은 장르의 일반적 특징이다.

**Pop 계열 (12개)**

- `pop` — 가장 보편적 베이스. BPM 100~120, 깔끔한 보컬, 표준 밴드 편성
- `synth pop` — 80s 신스 베이스, BPM 110~125
- `k-pop` — 한국어 가사와 잘 맞음, 빠른 BPM 120~135, 비트 전환 풍부
- `j-pop` — 비교적 밝은 톤, 어쿠스틱 요소 ↑
- `dream pop` — 리버브 가득, 보컬 흐릿하게, BPM 80~100
- `hyperpop` — 디지털 디스토션, 피치업 보컬, BPM 140 이상
- `indie pop` — 어쿠스틱 기타 + 단순 드럼, BPM 95~115
- `electropop` — 신스 리드 + EDM 드럼, BPM 120~128
- `bedroom pop` — 로우파이 톤, 작은 마이크 느낌, BPM 80~100
- `art pop` — 비정형 구조, 실험적 사운드 디자인
- `dance pop` — 4-on-the-floor 킥, 후크 강조, BPM 120~128
- `power pop` — 일렉 기타 중심, 80s 록 영향

**Rock 계열 (10개)**

- `rock` — 일렉 기타 + 드럼 기본
- `indie rock` — 거친 톤, 라이브 느낌
- `alternative rock` — 90s 영향, 디스토션 중간
- `hard rock` — 강한 디스토션, 강한 드럼
- `punk rock` — 빠른 BPM 150~180, 짧은 송폼
- `pop punk` — 빠른 BPM + 멜로딕 보컬
- `garage rock` — 거친 녹음 톤, 단순 진행
- `progressive rock` — 긴 곡, 비정형 박자
- `classic rock` — 70s 톤, 오르간 + 일렉 기타
- `shoegaze` — 두꺼운 기타 월, 보컬 묻힘

**Hip-Hop / R&B 계열 (10개)**

- `hip hop` — 표준 트랩 드럼, BPM 70~90
- `trap` — 808 베이스 강조, 하이햇 트리플렛
- `lo-fi hip hop` — 따뜻한 키 EP, 비닐 노이즈, BPM 70~85
- `boom bap` — 90s 샘플링 톤, 스윙 드럼
- `drill` — 빠른 하이햇, 어두운 톤, BPM 140~150
- `cloud rap` — 신스 패드 가득, 흐릿한 보컬
- `r&b` — 부드러운 보컬, 7th 코드, BPM 70~90
- `neo soul` — 어쿠스틱 + 일렉 피아노, 재즈 영향
- `contemporary r&b` — 현대 팝 R&B 톤
- `alternative r&b` — 실험적 R&B, FKA twigs 계열

**Electronic 계열 (15개)**

- `house` — 4-on-the-floor, BPM 120~128
- `deep house` — 어두운 베이스, BPM 120~124
- `tech house` — 미니멀 신스, BPM 122~128
- `techno` — 강박적 킥, BPM 125~135
- `trance` — 빌드업 + 드롭 구조, BPM 130~138
- `dnb` 또는 `drum and bass` — 빠른 브레이크비트, BPM 170~180
- `dubstep` — 워블 베이스, BPM 140 (half-time 70)
- `future bass` — 슈퍼소우 코드 + 사이드체인, BPM 140~160
- `synthwave` — 80s 신스 + 게이트 리버브 스네어, BPM 80~110
- `vaporwave` — 느린 BPM 60~80, 피치 다운, 8-bit 노이즈
- `chillwave` — 따뜻한 신스 패드, BPM 80~100
- `ambient` — 박자 없음, 신스 드론
- `idm` — 실험적 비트, 글리치 사운드
- `breakbeat` — 90s 영향, BPM 130~140
- `hardstyle` — 강한 디스토션 킥, BPM 150

**Jazz / 어쿠스틱 계열 (8개)**

- `jazz` — 표준 콤보, 워킹 베이스
- `bossa nova` — 보사 기타 패턴, 부드러운 보컬, BPM 70~90
- `lounge` — 70s 영향, 비브라폰
- `swing` — 4비트 스윙 드럼, 빅밴드 호른
- `bebop` — 빠른 BPM 200+, 복잡한 화성
- `acoustic folk` — 어쿠스틱 기타 + 보컬, 단순 구조
- `indie folk` — 어쿠스틱 + 약간의 일렉
- `country` — 컨트리 기타 + 페달 스틸

여기까지 55개 디스크립터다. 만들려는 곡과 가장 가까운 메인 장르 하나와 서브장르 하나를 조합하는 것을 출발점으로 삼는다.

![Suno Custom Mode Styles 입력란 — `synthwave, nostalgic, dreamy, 110 bpm, female vocal, analog synths` 디스크립터 입력 예시](/blog/images/ai-music-genre-catalog/02-style-of-music-ui.png)
## 악기 디스크립터 — "live drums" vs "808 trap drums"

장르 디스크립터만 적어도 악기 편성이 자동으로 따라오지만, 특정 악기를 강조하고 싶을 때는 별도 디스크립터를 추가한다. 자주 쓰이는 악기 키워드 14개를 정리한다.

- `live drums` — 어쿠스틱 드럼 킷, 자연스러운 룸 톤
- `808 drums` 또는 `808 trap drums` — 강한 서브 베이스 킥
- `acoustic guitar` — 스틸 스트링 어쿠스틱
- `nylon guitar` — 클래식 기타, 보사노바·플라멩코 어울림
- `electric guitar` — 일렉 기타 (장르에 따라 톤 자동)
- `distorted guitar` — 록·메탈용 디스토션
- `piano` — 어쿠스틱 그랜드 피아노
- `electric piano` 또는 `rhodes` — 70s 펜더 로즈 톤
- `synth bass` — 신스 베이스, 일렉트로닉 장르
- `upright bass` — 재즈 워킹 베이스
- `strings` — 스트링 섹션, 발라드·시네마틱
- `brass` — 브라스 섹션, 펑크·재즈
- `saxophone` — 색소폰 솔로
- `vinyl noise` — 로우파이 노이즈, 빈티지 톤

악기는 한두 개로 제한하는 것이 무난하다(작성자의 경험칙). `synthwave with saxophone`처럼 장르 + 악기 1개 조합은 의도가 분명하다. `synthwave with saxophone, electric guitar, piano, strings, choir`처럼 많이 나열하면 일부가 무시되기 쉽다.

악기 디스크립터는 영어로 적는 편이 안전하다. `색소폰`보다 `saxophone`이 더 의도대로 반응한다는 이야기가 많다(공식 확인은 없다).

## 무드·에너지 키워드 — slow / uptempo / dreamy / aggressive

무드 키워드는 템포와 보컬 톤에 영향을 주는 경향이 있다. 아래 설명은 각 단어가 일반적으로 연상시키는 방향이며, 보장되는 동작은 아니다.

- `slow` — BPM을 한 단계 낮춤 (예: pop 100 → slow pop 80)
- `uptempo` — BPM을 한 단계 높임
- `dreamy` — 리버브 ↑, 보컬 흐릿, 패드 사용 ↑
- `energetic` — 강한 드럼, 빠른 BPM
- `aggressive` — 디스토션 ↑, 큰 다이내믹
- `melancholic` — 마이너 키, 느린 BPM
- `uplifting` — 메이저 키, 밝은 화성
- `nostalgic` — 빈티지 톤, 약한 리버브
- `cinematic` — 스트링 섹션, 풍부한 다이내믹
- `intimate` — 작은 편성, 가까운 마이크 톤
- `epic` — 큰 편성, 강한 다이내믹, 빌드업
- `chill` — 느린 BPM, 부드러운 톤
- `dark` — 마이너 키, 어두운 신스, 낮은 EQ
- `bright` — 메이저 키, 높은 EQ, 밝은 신스

`synthwave nostalgic dreamy` 같은 조합이 대표적이다. 무드는 2~3개 정도로 제한하는 것이 무난하며, 많아지면 서로 충돌해 흐려지기 쉽다.

<figure style="margin:28px 0;background:#111119;border:1px solid #242430;border-radius:10px;padding:22px 24px;">
<svg width="100%" viewBox="0 0 720 460" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mood and Energy matrix of Suno genres">
<defs><style>.ax{font-family:'Outfit',sans-serif;font-size:11px;fill:#6b6b80;letter-spacing:1.5px}.al{font-family:'DM Mono',monospace;font-size:11px;fill:#c0c0d0}.gl{font-family:'DM Mono',monospace;font-size:12px;font-weight:600}.cor{font-family:'Outfit',sans-serif;font-size:10px;fill:#6b6b80;font-style:italic}</style></defs>
<rect x="80" y="40" width="580" height="360" fill="none" stroke="#242430"/>
<line x1="370" y1="40" x2="370" y2="400" stroke="#242430" stroke-dasharray="3 4"/>
<line x1="80" y1="220" x2="660" y2="220" stroke="#242430" stroke-dasharray="3 4"/>
<text x="370" y="430" text-anchor="middle" class="ax">ENERGY →</text>
<text x="90" y="412" class="al">low</text>
<text x="650" y="412" text-anchor="end" class="al">high</text>
<text x="50" y="220" text-anchor="middle" class="ax" transform="rotate(-90 50 220)">MOOD →</text>
<text x="65" y="46" text-anchor="end" class="al">bright</text>
<text x="65" y="398" text-anchor="end" class="al">dark</text>
<text x="225" y="58" text-anchor="middle" class="cor">bright · low</text>
<text x="515" y="58" text-anchor="middle" class="cor">bright · high</text>
<text x="225" y="395" text-anchor="middle" class="cor">dark · low</text>
<text x="515" y="395" text-anchor="middle" class="cor">dark · high</text>
<circle cx="160" cy="115" r="5" fill="#c084fc"/><text x="170" y="119" class="gl" fill="#ededf5">dream pop</text>
<circle cx="240" cy="160" r="5" fill="#c084fc"/><text x="250" y="164" class="gl" fill="#ededf5">chillwave</text>
<circle cx="200" cy="195" r="5" fill="#c084fc"/><text x="210" y="199" class="gl" fill="#ededf5">bossa nova</text>
<circle cx="310" cy="135" r="5" fill="#c084fc"/><text x="320" y="139" class="gl" fill="#ededf5">indie pop</text>
<circle cx="460" cy="105" r="5" fill="#22d3ee"/><text x="470" y="109" class="gl" fill="#ededf5">k-pop dance</text>
<circle cx="555" cy="135" r="5" fill="#22d3ee"/><text x="565" y="139" class="gl" fill="#ededf5">future bass</text>
<circle cx="520" cy="175" r="5" fill="#22d3ee"/><text x="530" y="179" class="gl" fill="#ededf5">house</text>
<circle cx="610" cy="195" r="5" fill="#22d3ee"/><text x="500" y="210" class="gl" fill="#ededf5">trance</text>
<circle cx="170" cy="270" r="5" fill="#8b5cf6"/><text x="180" y="274" class="gl" fill="#ededf5">lo-fi hip hop</text>
<circle cx="120" cy="320" r="5" fill="#8b5cf6"/><text x="130" y="324" class="gl" fill="#ededf5">ambient</text>
<circle cx="260" cy="355" r="5" fill="#8b5cf6"/><text x="270" y="359" class="gl" fill="#ededf5">vaporwave</text>
<circle cx="225" cy="300" r="5" fill="#8b5cf6"/><text x="235" y="304" class="gl" fill="#ededf5">jazz</text>
<circle cx="465" cy="265" r="5" fill="#c084fc"/><text x="475" y="269" class="gl" fill="#ededf5">trap</text>
<circle cx="540" cy="305" r="5" fill="#c084fc"/><text x="550" y="309" class="gl" fill="#ededf5">drill</text>
<circle cx="600" cy="340" r="5" fill="#c084fc"/><text x="455" y="345" class="gl" fill="#ededf5">hardstyle</text>
<circle cx="425" cy="350" r="5" fill="#c084fc"/><text x="345" y="370" class="gl" fill="#ededf5">techno</text>
<circle cx="500" cy="380" r="5" fill="#c084fc"/><text x="510" y="384" class="gl" fill="#ededf5">synthwave</text>
</svg>
<figcaption style="margin-top:12px;color:#6b6b80;font-size:13px;text-align:center;">Figure: Mood × Energy 매트릭스 (작성자의 주관적 배치이며 측정값이 아님)</figcaption>
</figure>

## 시대·지역 디스크립터 — 80s synthwave, lo-fi Korean indie

시대와 지역 디스크립터도 톤을 좁히는 데 쓸 수 있다. `synthwave`와 `80s synthwave`는 다른 방향의 결과가 나오기 쉽다. 80s는 일반적으로 게이트 리버브 스네어, FM 신스 톤, 아날로그 코러스 같은 소리를 연상시키는 키워드다.

시대 디스크립터 8개를 정리한다.

- `60s` — 모노 톤, 빈티지 리버브, 단순 드럼
- `70s` — 아날로그 신스 등장, 펑크·디스코
- `80s` — 게이트 리버브, FM 신스, 신스 베이스
- `90s` — 그런지·하우스·붐뱁의 시대
- `2000s` — 디지털 톤 ↑, R&B·이모
- `2010s` — EDM·트랩·하이퍼팝의 시대
- `retro` — 시대 미지정 빈티지 톤
- `modern` — 현대적 믹스, 깔끔한 사운드

지역 디스크립터 11개도 잘 작동한다.

- `korean indie` — 한국 인디 톤
- `japanese city pop` — 일본 시티팝, 80s 도쿄
- `latin` — 라틴 리듬, 퍼커션
- `afrobeats` — 아프리카 BPM 100~115, 폴리리듬
- `brazilian` — 보사노바·삼바 영향
- `flamenco` — 플라멩코 기타
- `celtic` — 켈틱 선율과 악기
- `arabic` — 마캄 스케일, 우드
- `indian` 또는 `bollywood` — 인도 영화 음악 톤
- `caribbean` — 레게·소카 영향
- `country americana` — 미국 컨트리

지역 디스크립터는 메인 장르와 조합할 때 의도가 더 분명해지는 경향이 있다. `korean indie pop`은 `korean` 단독보다 방향이 분명하고, `japanese city pop`은 80s 일본 팝 분위기를 연상시킨다. `lo-fi korean indie`처럼 무드 + 지역 + 장르를 함께 적으면 톤이 좁혀지지만, 결과는 매번 다를 수 있다.

## 잘 안 잡히는 장르 — "neoclassical darkwave" 같은 niche

모든 장르가 의도대로 나오는 것은 아니다. 다음 패턴은 결과가 들쭉날쭉하다는 이야기가 많다(작성자 추정 포함, 공식 목록이 아님).

- **합성 신조어** — `neoclassical darkwave`, `solarpunk`, `weirdcore` 같이 정의가 모호한 장르
- **너무 좁은 마이크로 장르** — `seapunk`, `witch house`, `vaporgrunge` 같이 SoundCloud 시기 niche
- **로컬 마이너 장르** — `enka`, `노라조` 같이 한국·일본 로컬 한정 장르
- **클래식 세부 분류** — `baroque counterpoint`, `serialism` 같이 클래식 학술 용어
- **메탈 세부 분류** — `melodic death metal`, `progressive black metal` 같이 너무 세분화된 메탈

이런 niche 장르를 시도하려면 두 가지 방법이 있다. 첫째, 가장 가까운 표준 장르에 세부 키워드를 붙인다. 예를 들어 `darkwave`는 `synthwave dark cold 80s`처럼 풀어 쓴다. 둘째, 참고 곡의 공식 장르 라벨(Spotify·Apple Music 등에 표시되는 장르)을 출발 단어로 삼는다. 둘 다 작성자의 접근법이며 결과를 보장하지 않는다.

결과가 어색하면 빠르게 표준 장르로 돌아간다. 같은 디스크립터로 여러 번 생성해도 방향이 모이지 않는다면, 그 단어는 지금 모델에서 의도대로 반응하지 않는 것일 수 있다.

## 장르 조합 규칙 — 적게 쓸수록 의도가 분명하다

장르를 여러 개 섞을 수 있지만 많아질수록 일부가 무시되기 쉽다. 아래는 작성자가 쓰는 경험칙이다.

- **장르 1개** — 가장 단순. 방향이 분명하다
- **장르 2개** — 두 장르가 서로 가깝거나(예: `synth pop electropop`), 명확한 fusion 의도(예: `jazz hip hop`)라면 OK
- **장르 3개** — 한두 개는 무시될 가능성 ↑. 우선순위가 모호해진다
- **장르 4개 이상** — 결과가 흐려지기 쉽다

장르 1개 + 서브장르 1개 + 무드 2개 + 시대 1개 + 악기 1개 정도를 상한으로 삼고, 총 6~7개 이내로 유지하는 것을 권한다. 스타일 입력란에도 글자 수 제한이 있으며 모델 버전에 따라 다르므로 앱 화면에서 확인한다.

조합할 때 가장 흔한 실수는 서로 충돌하는 장르를 함께 적는 경우다. `country techno`처럼 BPM·악기·문화가 너무 다른 조합은 모델이 하나를 무시한다. `country folk`, `techno house`처럼 서로 가까운 장르끼리 조합한다.

자신이 만들려는 장르가 표준 라벨이 없는 fusion이라면, 가까운 표준 장르 1개를 메인으로 적고 무드·시대·악기 키워드로 좁히는 게 낫다. `synth pop nostalgic 80s with saxophone`처럼 구성하는 편이 `synthwave city pop 80s yacht rock`처럼 장르를 여러 개 나열하는 것보다 의도가 분명하다.

## 디스크립터 고르는 순서 (예시)

아래는 프롬프트를 만드는 한 가지 순서이며, 가상의 예시다. 실제 생성 결과를 측정한 것이 아니다.

1. 메인 장르 하나를 고른다 — 예: `synth pop`
2. 필요하면 시대나 지역을 붙인다 — 예: `80s`
3. 무드를 1~2개 고른다 — 예: `nostalgic`, `dreamy`
4. 강조할 악기가 있으면 하나만 더한다 — 예: `saxophone`
5. 생성해 들어 보고, 마음에 들지 않는 요소 하나만 바꿔 다시 비교한다

결과: `synth pop, 80s, nostalgic, dreamy, saxophone`

| 들리는 문제 | 바꿔 볼 것 |
|---|---|
| 의도한 장르와 다르다 | 서브장르를 줄이고 메인 장르 하나로 단순화 |
| 템포가 안 맞는다 | `slow`/`uptempo`를 쓰거나 BPM 숫자를 직접 적기 |
| 악기가 묻힌다 | 나열한 악기를 1~2개로 줄이기 |
| 분위기가 뒤섞인다 | 무드 키워드를 2개 이하로 줄이기 |

## 빠른 참고 카탈로그

이 글에서 소개한 디스크립터 중 자주 쓰는 것을 카테고리별로 모았다(전체 목록이 아니라 시작용 요약이다).

| 카테고리 | 안전한 디스크립터 |
|---|---|
| Pop | pop, synth pop, k-pop, j-pop, dream pop, hyperpop, indie pop, electropop, bedroom pop, dance pop |
| Rock | rock, indie rock, alternative rock, hard rock, punk rock, pop punk, classic rock, shoegaze |
| Hip-Hop / R&B | hip hop, trap, lo-fi hip hop, boom bap, drill, r&b, neo soul, alternative r&b |
| Electronic | house, deep house, techno, trance, dnb, dubstep, future bass, synthwave, vaporwave, chillwave, ambient |
| Jazz / 어쿠스틱 | jazz, bossa nova, swing, acoustic folk, indie folk, country |
| 악기 | live drums, 808 drums, acoustic guitar, electric guitar, piano, rhodes, synth bass, strings, brass, saxophone |
| 무드 | slow, uptempo, dreamy, energetic, melancholic, uplifting, nostalgic, cinematic, chill, dark, bright |
| 시대 | 60s, 70s, 80s, 90s, 2000s, retro, modern |
| 지역 | korean indie, japanese city pop, latin, afrobeats, brazilian, flamenco, celtic, americana |

곡 컨셉이 "80년대 분위기의 잔잔한 K-pop"이라면 `k-pop 80s nostalgic dreamy`처럼 4개 키워드로 정리할 수 있다. 같은 가사로 몇 번 생성해 비교해 보자.

이 카탈로그는 본인이 직접 스타일 프롬프트를 설계하는 데 쓰라는 것이다. 생성한 곡을 어디까지 쓸 수 있는지(개인 청취, 상업적 이용, 백업 등)는 사용한 플랜과 Suno 이용약관에 따라 다르며, 이 글이 법적 판단을 대신하지 않는다. 타인이 만든 곡을 가져와 재배포하거나 수익화하는 용도로 쓰면 안 된다. 최신 조건은 Suno 공식 약관과 요금제 페이지에서 확인한다.

가사 작성은 [Suno AI 가사 프롬프트 작성법](/ko/blog/suno-lyrics-prompt-tips)에서, 곡을 받은 뒤의 EQ·컴프·라우드니스 정리는 [Suno 곡을 DAW에서 후처리하기](/ko/blog/daw-post-processing)에서 다룬다. 만든 곡을 MP3/WAV로 보관하고 싶다면 [SunoDown](/)에서 플레이리스트 단위로 내려받을 수 있다.