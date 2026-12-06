---
schemaVersion: 1
slug: daw-post-processing
title: "Suno 곡을 DAW에서 후처리하기: EQ·컴프레서·매스터링 체크리스트"
title_en: "Post-Processing Suno Tracks in a DAW: EQ, Compression, and Mastering Checklist"
summary: "Suno에서 받은 WAV를 DAW에 올린 뒤의 작업 순서를 정리했습니다. EQ·컴프·리버브·라우드니스 매칭 시작값과 4개 DAW 첫 세팅, 전후 비교 방법을 담았습니다."
summary_en: "What to do once a Suno WAV is in your DAW: starting values for EQ, compression, reverb, and loudness matching, first-setup notes for four DAWs, and how to compare before and after."
publishedAt: 2026-05-30
updatedAt: 2026-12-07
order: 2
ogSubtitle: "EQ · Compression · Mastering"
tags: [suno, daw, mastering]
internalLinks:
  - /
  - /ko/guide/suno-mp3-vs-wav
  - /ko/blog/suno-pro-value-analysis
---

> 2026-12-07 업데이트: "Suno 출력 LUFS는 -16~-19" 같은 검증되지 않은 수치와 1인칭 테스트 서술, 소요 시간 주장을 제거했습니다. EQ·컴프 수치는 "정답"이 아닌 시작값으로 표시하고, 플랫폼 LUFS 수치는 공식 페이지 확인이 필요함을 명시했습니다. 전후 비교(A/B) 절차를 추가했습니다.

## 후처리가 필요한 이유 — 곡마다 라우드니스와 밸런스가 다르다

Suno에서 받은 곡을 그대로 올리면 다른 곡에 비해 작게 들리거나 답답하게 들릴 수 있다. 곡마다 출력 라우드니스와 주파수 밸런스가 달라서, 스트리밍 플랫폼이 정규화하는 기준과 맞지 않는 경우가 있기 때문이다. 일반적으로 많은 스트리밍 서비스가 -14 LUFS 안팎을 기준으로 음량을 맞춘다고 알려져 있지만, 내 곡이 얼마인지는 곡마다 다르다. 추측하지 말고 미터로 직접 측정하는 것이 가장 정확하다(아래 도구 링크 참고).

이 글의 EQ·컴프·리미터 수치는 일반적인 믹싱 관행에서 가져온 시작값이다. Suno 곡에 반드시 필요한 값이 아니며, 귀로 확인하며 조정해야 한다.

후처리의 목표는 세 가지로 압축된다. 첫째, 보컬과 반주의 주파수 충돌 정리. 둘째, 다이내믹을 정리해 평균 라우드니스를 올릴 여유 확보. 셋째, 플랫폼별 라우드니스 목표에 맞춰 마스터 출력 조정.

이 글은 Suno WAV를 DAW에 올린 뒤 진행하는 순서를 단계별로 정리한다. WAV 가져오기 → stem 분리 옵션 → EQ → 컴프레서 → 리버브 → 라우드니스 매칭 → 자주 발생하는 문제 → 무료 플러그인 워크플로우 → 4개 DAW 첫 세팅 순이다. Ableton Live 12, Logic Pro 11, FL Studio 21, REAPER 7을 균형 있게 다룬다.

## WAV 가져오기와 stem 분리 옵션

먼저 MP3보다 WAV를 받는 게 후처리에 유리하다. Suno의 MP3는 최종 압축이 들어간 결과라 EQ·컴프를 강하게 걸면 아티팩트가 드러난다. WAV 다운로드는 유료 플랜 기능으로 알려져 있으며 제공 조건은 바뀔 수 있으니 Suno 공식 요금제 페이지에서 확인한다(2026년 12월 기준). 자세한 차이는 [MP3 vs WAV 가이드](/ko/guide/suno-mp3-vs-wav)에서 다룬다.

DAW에 WAV를 올릴 때 샘플레이트는 44.1 kHz 또는 48 kHz로 맞춘다. 내보내는 파일의 샘플레이트와 비트 심도는 모델·플랜·시점에 따라 다를 수 있으므로, 받은 파일의 사양을 먼저 확인하고(예: [오디오 분석 도구](/tools/audio-analyzer)) DAW 프로젝트를 같은 값으로 맞추는 것이 안전하다. 다른 샘플레이트로 임포트하면 DAW가 자동 리샘플링을 하면서 미세한 톤 변화가 생긴다.

stem 분리는 후처리 자유도를 넓혀 준다. Suno 자체 stems 기능과 외부 도구가 자주 쓰이며, 제공 조건은 바뀔 수 있다.

- **Suno 자체 Stems** — 곡을 보컬·악기 등으로 분리. 플랜별 제공 여부는 공식 안내 확인
- **Spleeter (오픈소스)** — Python 기반, 무료. 2-stem(보컬/반주), 4-stem, 5-stem 지원
- **LALAL.AI** — 웹 기반 서비스. 요금 체계는 서비스 페이지에서 확인

단순한 마스터링이면 분리 없이 스테레오 WAV 한 트랙으로 진행해도 충분하다. 보컬 EQ를 따로 만지거나 드럼만 더 압축하고 싶다면 stem 분리가 필요하다. 분리된 stem은 분리 과정에서 약간의 잡음이 생길 수 있으므로 합쳐서 원곡과 비교해 본다. 분리 후에는 각 stem을 별도 트랙에 올리고 하나의 그룹 버스로 묶어 마스터 체인을 건다.

## EQ — 저음 정리·중음 답답함·고음 거칠음

EQ는 후처리의 첫 단계다. 아래 세 가지는 Suno 곡에 국한되지 않고 AI 음원·일반 음원에서 흔한 문제와 대응이다. 수치는 시작값이므로 귀로 확인하며 조정한다.

**저음 정리** — 30 Hz 이하는 음악적 정보가 거의 없고 헤드룸만 잡아먹는다. High-pass 필터를 30~40 Hz에 두고 12 dB/oct slope로 잘라낸다. Logic Pro의 Channel EQ, Ableton의 EQ Eight, FL Studio의 Fruity Parametric EQ 2, REAPER의 ReaEQ 모두 동일한 동작을 한다. 보컬 stem만 따로 처리할 때는 100~120 Hz까지 high-pass를 올려도 자연스럽다.

**중음 답답함** — 200~400 Hz 대역이 뭉치면 답답하게 들린다. 이 대역을 -2 ~ -3 dB 정도 좁은 Q(1.5~2.0)로 살짝 깎는다. 너무 많이 깎으면 곡이 비어 들리니 한 번에 -3 dB 이상은 피한다.

**고음 거칠음** — 곡에 따라 6~9 kHz 부근이 거칠게 들릴 수 있다. 이 대역을 -1.5 ~ -2.5 dB 살짝 내리고, 12 kHz 이상은 Air shelf로 +1 dB 미세하게 올리면 거칠지 않으면서 공기감이 살아난다. de-esser를 보컬 stem에 따로 걸면 효과가 더 깔끔하다.

마스터 트랙 EQ에서는 변화를 1.5 dB 안에서 끝내는 게 안전하다. 마스터 EQ를 강하게 쓰면 곡 전체 톤이 비현실적으로 바뀐다. 큰 EQ는 stem 단계에서, 마스터에서는 미세 조정만.

<figure style="margin:28px 0;background:#111119;border:1px solid #242430;border-radius:10px;padding:22px 24px;">
<svg width="100%" viewBox="0 0 720 320" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Recommended Suno post-processing EQ curve">
<defs><style>.ax{font-family:'DM Mono',monospace;font-size:10px;fill:#6b6b80}.ti{font-family:'Outfit',sans-serif;font-size:11px;fill:#c0c0d0;letter-spacing:.5px}.an{font-family:'Outfit',sans-serif;font-size:10px;font-weight:700;fill:#c084fc}</style></defs>
<rect x="80" y="40" width="600" height="220" fill="#08080f" stroke="#242430"/>
<line x1="80" y1="112" x2="680" y2="112" stroke="#242430" stroke-dasharray="2 4"/>
<line x1="80" y1="160" x2="680" y2="160" stroke="#22d3ee" stroke-width="1" opacity="0.4"/>
<line x1="80" y1="208" x2="680" y2="208" stroke="#242430" stroke-dasharray="2 4"/>
<line x1="80" y1="256" x2="680" y2="256" stroke="#242430" stroke-dasharray="2 4"/>
<line x1="220" y1="40" x2="220" y2="260" stroke="#242430" stroke-dasharray="2 4"/>
<line x1="420" y1="40" x2="420" y2="260" stroke="#242430" stroke-dasharray="2 4"/>
<line x1="620" y1="40" x2="620" y2="260" stroke="#242430" stroke-dasharray="2 4"/>
<text x="72" y="115" text-anchor="end" class="ax">+3 dB</text>
<text x="72" y="163" text-anchor="end" class="ax">0 dB</text>
<text x="72" y="211" text-anchor="end" class="ax">-3 dB</text>
<text x="72" y="259" text-anchor="end" class="ax">-6 dB</text>
<text x="80" y="278" class="ax">20</text>
<text x="220" y="278" text-anchor="middle" class="ax">100</text>
<text x="420" y="278" text-anchor="middle" class="ax">1k</text>
<text x="620" y="278" text-anchor="middle" class="ax">10k</text>
<text x="680" y="278" text-anchor="end" class="ax">20k Hz</text>
<polyline points="80,260 100,232 115,208 130,196 160,176 200,164 220,160 280,171 315,192 360,176 420,160 480,160 540,160 575,184 595,192 615,184 640,152 660,144 680,144" fill="none" stroke="#22d3ee" stroke-width="2.5" stroke-linejoin="round"/>
<circle cx="115" cy="208" r="4" fill="#c084fc"/>
<text x="125" y="220" class="an">HPF 30 Hz</text>
<circle cx="315" cy="192" r="4" fill="#c084fc"/>
<text x="325" y="204" class="an">-2 dB · 300 Hz (boxy cut)</text>
<circle cx="595" cy="192" r="4" fill="#c084fc"/>
<text x="540" y="220" class="an">-2 dB · 7.5 kHz (tame harshness)</text>
<circle cx="660" cy="144" r="4" fill="#c084fc"/>
<text x="500" y="135" class="an">+1 dB · 12 kHz air shelf</text>
<text x="380" y="35" text-anchor="middle" class="ti">SUNO MASTER BUS — RECOMMENDED EQ CURVE</text>
</svg>
<figcaption style="margin-top:12px;color:#6b6b80;font-size:13px;text-align:center;">Figure: 4가지 EQ 보정 포인트 — 30 Hz HPF, 300 Hz boxy cut, 7.5 kHz harsh tame, 12 kHz air shelf</figcaption>
</figure>

## 컴프레서 — 보컬 다이내믹 조절

컴프레서는 큰 부분을 누르고 작은 부분을 끌어올려 평균 라우드니스를 확보한다. Suno 곡에서 컴프가 가장 절실한 자리는 보컬이다. 보컬은 구간마다 음량 차이가 클 때가 있어 후렴 첫 음이 튀거나 verse 끝 음이 묻히기도 한다.

보컬 stem 컴프의 일반적인 시작값은 다음과 같다.

- **Threshold** — 보컬 평균이 -18 dB 부근이면 threshold를 -16 dB 근처에 두고 시작
- **Ratio** — 3:1 ~ 4:1
- **Attack** — 5~10 ms (자음 어택은 살리되 모음에서 잡힘)
- **Release** — 80~150 ms (글자 사이 자연 호흡)
- **Gain reduction 목표** — 평균 -3 ~ -5 dB

Ableton Live의 Compressor, Logic Pro의 Compressor(VCA 모드), FL Studio의 Fruity Limiter(컴프 모드), REAPER의 ReaComp 모두 위 세팅으로 시작하면 무난하다. 후처리에 익숙해지면 attack을 자음 종류에 맞춰 미세 조정한다.

반주·드럼 그룹 버스에는 좀 더 가벼운 컴프를 건다. Ableton Live의 Glue Compressor가 대표적이고, threshold는 평균 -18 dB 부근에 두고 ratio 2:1, attack 10 ms, release auto로 설정한다. Gain reduction은 -2 ~ -3 dB 정도면 충분하다. Logic의 Compressor에는 "Platinum Digital" 또는 "Classic VCA" 모드가 비슷한 역할을 한다.

마스터 버스에는 글루 컴프 하나만 가볍게 건다. Threshold를 평균 -14 dB 부근, ratio 1.5:1 ~ 2:1, gain reduction -1 ~ -2 dB. 마스터에서 컴프를 강하게 걸면 펌핑이 생기므로 약하게.

## 리버브와 딜레이 — 공간감 추가

곡에 이미 리버브가 들어 있는 경우가 많아, DAW에서 리버브를 또 많이 걸면 공간이 뭉칠 수 있다. 먼저 원곡을 들어 보고 판단한다. 후처리 리버브는 보컬·솔로 악기 stem에 짧고 가볍게만 추가한다.

보컬에 자주 쓰는 리버브 세팅은 Plate Reverb 또는 짧은 Hall 계열이다.

- **Decay time** — 1.0 ~ 1.5초
- **Pre-delay** — 20 ~ 40 ms (보컬 자체 명료도 확보)
- **Wet level** — -20 ~ -16 dB (드러나지 않는 정도)
- **EQ on reverb send** — 200 Hz 이하 high-pass로 저음 누적 차단

Logic Pro의 ChromaVerb, Ableton의 Hybrid Reverb, FL Studio의 Fruity Reeverb 2, REAPER의 ReaVerbate 모두 위 범위에서 시작한다. 송 트랙(send return)으로 처리해 같은 리버브를 여러 stem이 공유하면 공간감이 통일된다.

딜레이는 보컬 후렴 마지막 단어 또는 특정 라인 끝에 ping-pong 으로 짧게(8th note dotted) 한 번씩 들어가는 게 자연스럽다. 곡 전체에 깔지 않는다.

## 라우드니스 매칭 — 플랫폼별 LUFS 타깃

각 음원 플랫폼은 자체 라우드니스 정규화를 하는 경우가 많다. 마스터링 LUFS가 목표보다 크면 자동으로 낮춰질 수 있고, 작으면 옆 곡보다 작게 들린다. 정확한 수치와 동작(정규화 여부, 사용자 설정 포함)은 플랫폼마다 다르고 바뀔 수 있으므로 업로드 전에 각 플랫폼의 공식 안내를 확인한다. 아래는 2026년 12월 기준 널리 알려진 값이며 공식 문서로 직접 확인한 수치가 아니다.

- **Spotify** — 약 -14 LUFS (통합)
- **YouTube** — 약 -14 LUFS로 알려져 있음
- **Apple Music** — 약 -16 LUFS로 널리 보고되지만 Apple이 공식 수치로 공개한 것은 아님
- **Tidal** — 약 -14 LUFS로 알려져 있음
- **방송용 (EBU R128)** — -23 LUFS (방송 표준)

-14 LUFS 안팎을 출발점으로 삼는 경우가 많다. Apple Music 전용 버전이 필요하다면 별도 목표값으로 한 번 더 내보내는 방법이 있다. 쇼트폼 플랫폼(인스타그램·틱톡 등)은 기준이 명확히 공개되어 있지 않으므로 직접 업로드해 들어 보는 것이 좋다.

라우드니스 측정은 무료 미터로 충분하다. Youlean Loudness Meter 2 무료 버전, TBProAudio dpMeter5 무료, Waves WLM Plus(유료) 모두 통합 LUFS·트루 피크를 표시한다. Integrated LUFS가 목표 근처(예: -14 ± 0.5)에 오고 True Peak가 -1.0 dBTP 이하면 무난한 시작점이다.

마스터 체인 끝에 리미터(Maximizer)를 둔다. Ceiling을 -1.0 dBTP, threshold를 -10 ~ -8 dB 부근에 두고, gain reduction이 평균 -3 dB 안에서 머물도록 input gain을 조정한다. Logic Pro의 Adaptive Limiter, Ableton의 Limiter, FL Studio의 Fruity Limiter, REAPER의 ReaLimit 모두 충분한 성능을 낸다. iZotope Ozone 11(유료) 같은 전용 마스터링 스위트를 쓰면 LUFS 자동 매칭이 더 편하다.

## 자주 발생하는 문제 — 위상·클리핑·사이드체인

후처리 도중 마주치는 세 가지 문제와 해결법을 정리했다.

**위상 문제** — stem 분리 후 보컬과 반주를 동시 재생할 때 특정 대역이 빠지면 위상이 어긋난 경우다. 보컬 stem 채널 인스펙터에서 위상 반전(Phase invert) 버튼을 눌러 비교한다. 차이가 크게 들리는 쪽이 정상. Logic Pro는 Gain 플러그인의 Phase Invert L/R, Ableton은 Utility의 Phase 버튼, REAPER는 트랙 헤더의 위상 버튼으로 처리한다.

**클리핑** — True Peak가 0 dBTP를 넘으면 일부 플랫폼에서 디지털 왜곡이 들린다. 마스터 리미터의 ceiling을 -1.0 dBTP로 고정하고, 그 이상 올리지 않는다. 디더링은 24-bit → 16-bit로 변환할 때만 적용하고, 24-bit로 export 할 거면 디더링 없이.

**사이드체인 펌핑** — 마스터 컴프 release가 짧으면 킥에 맞춰 곡 전체가 펌핑한다. Release를 100 ms 이상으로 늘리거나, auto release 모드로 바꾼다. 의도적으로 펌핑을 만들고 싶을 때만 짧은 release(30~50 ms)를 쓴다.

## 라이트 워크플로우 — 무료 플러그인으로 시작하기

유료 플러그인 없이도 기본적인 후처리는 가능하다. 카테고리별 무료 플러그인 예시는 다음과 같다. 배포 상태와 가격은 바뀔 수 있으니 각 제작사 페이지에서 확인한다.

- **EQ** — TDR Nova, ReaPlugs ReaEQ, MEqualizer
- **컴프레서** — TDR Kotelnikov GE 무료, Klanghelm MJUC jr, ReaComp
- **리미터** — LoudMax, ReaLimit, Youlean Loudness Meter(측정용)
- **리버브** — Valhalla Supermassive 무료, OrilRiver, ReaVerbate
- **딜레이** — Valhalla Freq Echo 무료, ReaDelay
- **De-esser** — TDR Nova(다중 밴드 컴프 활용)
- **분석 미터** — Youlean Loudness Meter 2 무료, SPAN

위 6~7개만 갖춰도 보컬 EQ → 컴프 → 리버브 → 마스터 EQ → 글루 컴프 → 리미터 → LUFS 측정 체인이 완성된다. 필요하다고 느낀 뒤에 FabFilter Pro-Q 4, Pro-C 2, iZotope Ozone 11 같은 유료 옵션으로 옮겨가도 늦지 않다. Suno Pro 구독 가치 분석은 [Suno Pro 가치 분석](/ko/blog/suno-pro-value-analysis)에서 따로 다룬다.

## 전후 비교(A/B) — 작업이 실제로 나아졌는지 확인하기

후처리가 오히려 곡을 해치는 경우도 있다. 아래 절차로 "더 크게 들리는 착각"을 걸러낸다.

1. 원본과 처리본을 같은 라우드니스로 맞춘다 (같은 음량이면 더 좋게 들린다는 착각을 줄인다)
2. 같은 구간(예: 후렴 첫 8마디)을 반복 재생하며 번갈아 듣는다
3. 보컬 명료도, 저음의 단단함, 고음의 거칠음 순으로 비교한다
4. 처리본이 나빠졌다면 가장 마지막에 추가한 처리부터 하나씩 끈다
5. 결과가 좋으면 체인을 프리셋으로 저장해 다음 곡에 재사용한다

원본 파일의 사양과 처리 후 파일의 차이는 [오디오 분석 도구](/tools/audio-analyzer)로, 두 파일의 나란히 비교는 [오디오 비교 도구](/tools/audio-compare)로 확인할 수 있다.

예시(가상): 보컬 stem이 후렴에서 튀는 곡이라면 컴프 threshold를 조금씩 낮추며 gain reduction이 3 dB 안팎이 되는 지점을 찾고, 그 상태에서 원본과 번갈아 들어 어색함이 없는지 확인한다. 이 시나리오는 작업 순서를 보여주기 위한 예시이며 실제 측정 결과가 아니다.

## DAW별 첫 세팅 — Ableton / Logic / FL Studio / REAPER

DAW마다 동일한 작업을 다른 메뉴 경로로 처리한다. 첫 세팅 안내를 4개 DAW로 정리했다.

**Ableton Live 12**

1. 새 프로젝트 → File → New Live Set → 샘플레이트 44.1 kHz, 24-bit (Preferences → Audio)
2. Suno WAV 드래그 → 오디오 트랙에 자동 배치
3. EQ Eight → 30 Hz high-pass, 300 Hz -2 dB
4. Compressor(VCA 모드) → Threshold -16, Ratio 3:1
5. 마스터에 Glue Compressor → Threshold -18, Ratio 2:1
6. 마스터 끝에 Limiter → Ceiling -1.0 dB
7. Loudness Meter 2 무료 플러그인을 마스터에 인서트해 LUFS 측정

**Logic Pro 11**

1. 새 프로젝트 → File → New → Empty Project → 샘플레이트 44.1 kHz (Project Settings → Audio)
2. Suno WAV 드래그 → 새 오디오 트랙
3. Channel EQ → Low Cut 30 Hz, 300 Hz -2 dB, 12 kHz Air shelf +1 dB
4. Compressor(VCA 모드) → Threshold -16, Ratio 3:1
5. 마스터(Stereo Out)에 Compressor → Threshold -14, Ratio 2:1
6. 마스터 끝에 Adaptive Limiter → Output -1.0 dB
7. Logic의 Loudness Meter 내장 사용 (Multimeter)

**FL Studio 21**

1. 새 프로젝트 → File → New → 샘플레이트는 Options → Audio Settings에서
2. Suno WAV를 Sampler/Audio Clip 채널로 → Mixer에 라우팅
3. Fruity Parametric EQ 2 → 30 Hz high-pass, 300 Hz -2 dB
4. Fruity Limiter(컴프 모드) → Threshold -16, Ratio 3:1
5. Master 인서트에 Fruity Limiter(컴프 모드) 추가 → Threshold -14, Ratio 2:1
6. Master 끝에 Fruity Limiter(리미터 모드) → Ceiling -1.0 dB
7. Youlean Loudness Meter 2 무료를 Master에 추가

**REAPER 7**

1. 새 프로젝트 → File → New project → Project Settings에서 샘플레이트 44.1 kHz
2. Suno WAV 드래그 → 새 트랙 자동 생성
3. ReaEQ → Band 1 high-pass 30 Hz, Band 2 300 Hz -2 dB
4. ReaComp → Threshold -16, Ratio 3:1
5. 마스터 트랙(View → Master Track)에 ReaComp → Threshold -14, Ratio 2:1
6. 마스터 끝에 ReaLimit → Ceiling -1.0 dB
7. Youlean Loudness Meter 2 무료를 마스터에 인서트

네 DAW 모두 비슷한 시그널 체인을 구현할 수 있다. 위 값은 모두 시작값이며 곡에 맞춰 조정한다. 익숙해지면 stem 분리와 센드 리버브로 넘어간다.

## 빠른 후처리 체크리스트

작업 마지막에 한 번 훑어볼 9개 항목이다.

1. WAV 24-bit 44.1 kHz 또는 48 kHz로 임포트 했는가
2. 마스터 High-pass 30 Hz로 저음 청소 했는가
3. 보컬 EQ에서 200~400 Hz 답답함 -2 ~ -3 dB 정리 했는가
4. 보컬 컴프 평균 gain reduction -3 ~ -5 dB 범위인가
5. 마스터 글루 컴프 gain reduction -1 ~ -2 dB 안인가
6. 리버브 wet level -20 ~ -16 dB 안에 묻혀 있는가
7. Integrated LUFS가 선택한 목표 근처인가 (예: -14 ± 0.5)
8. True Peak -1.0 dBTP 이하인가
9. Export 포맷이 플랫폼 요구 사양(WAV 24-bit 또는 16-bit) 인가

이 항목을 매번 확인하면 곡 사이의 편차를 줄이는 데 도움이 된다. 체인을 프리셋으로 저장해 두면 [SunoDown](/)으로 받은 다른 WAV에도 같은 출발점을 재사용할 수 있다.

이 글의 체크리스트는 본인이 만든 곡의 완성도를 높이기 위한 것이다. 생성한 곡을 어디까지 쓸 수 있는지(개인 청취, 상업적 이용, 플랫폼 업로드, 백업 등)는 사용한 플랜과 Suno 이용약관에 따라 달라지며, 이 글이 법적 판단을 대신하지 않는다. 타인이 만든 곡을 가져와 마스터링만 다시 걸어 재배포하거나 수익화하는 용도로 쓰면 안 된다. 최신 조건은 Suno 공식 약관과 요금제 페이지에서 확인한다.

후처리는 한 번에 완성되지 않는다. 한 곡을 끝낸 다음 같은 체인을 다음 곡에 적용하고, 차이가 보이는 부분만 조정하는 식으로 반복하면 된다.