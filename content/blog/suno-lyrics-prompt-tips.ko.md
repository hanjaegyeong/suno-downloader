---
schemaVersion: 1
slug: suno-lyrics-prompt-tips
title: "Suno 가사와 스타일 프롬프트 쓰는 법: 부르기 쉬운 가사 만들기"
title_en: "How to Write Suno Lyrics and Style Prompts That Are Easy to Sing"
summary: "가사와 스타일을 어느 칸에 쓰는지, 음절 수를 맞추는 법, 잘못 읽히기 쉬운 단어 고치기, 한 번에 하나씩 바꾸며 비교하는 순서를 예시로 설명합니다."
summary_en: "What belongs in Lyrics and what belongs in Styles, how to count syllables, which words to rewrite, and a one-change-at-a-time routine, with worked examples."
publishedAt: 2026-05-30
updatedAt: 2026-12-26
order: 7
ogSubtitle: "Meta Tags · Rhyme · Phonetic Traps"
tags: [suno, lyrics, prompt]
internalLinks:
  - /blog/youtube-content-with-ai-music
  - /blog/daw-post-processing
  - /blog/suno-pro-value-analysis
---

**한 줄은 한 호흡에 부를 수 있게 쓰고, 스타일 지시는 가사 칸에 넣지 말고, 다시 생성할 때는 한 번에 하나만 바꾸세요.** 글로 고칠 수 있는 문제는 대부분 이 세 가지로 풀립니다. 아래에서 하나씩 적용해 보겠습니다.

Suno는 모델이 가사를 어떻게 읽는지 자세히 공개하지 않습니다. Suno 도움말에서 확인한 내용(2026년 12월 26일 기준)에는 링크를 달았습니다. 나머지는 일반적인 작사 요령이나 커뮤니티의 관행입니다. 통제된 조건에서 시험한 결과가 아니니 시도해 볼 방법으로 받아들여 주세요.

## 지시는 알맞은 칸에 쓰기

커스텀 모드에는 부를 말과 소리에 대한 설명을 쓰는 자리가 따로 있습니다. [Suno 도움말](https://help.suno.com/en/articles/2415873)에 따르면 Custom을 선택하면 직접 쓴 가사를 넣는 칸이 열립니다.

![Suno 커스텀 모드의 Lyrics 입력란. 영어 가사에 Verse, Pre-Chorus, Chorus 구간 태그가 들어 있다](/blog/images/suno-lyrics-prompt-tips/01-custom-mode-ui.png)

| 하고 싶은 말 | 쓰는 곳 |
|---|---|
| 노래로 부를 말 | Lyrics |
| 장르, 악기, 분위기, 템포, 목소리 | Styles |
| 합창처럼 빼고 싶은 것 | [Advanced Options의 Exclude](https://help.suno.com/en/articles/3161921) |
| 스타일 설명을 얼마나 따를지 | [Style Influence 슬라이더](https://help.suno.com/en/articles/6141377) |
| 얼마나 평범하거나 실험적일지 | Weirdness 슬라이더(Suno는 50%를 보통으로 설명) |

가사 칸에 'K-pop, 120 BPM, 여성 보컬'이라고 쓰면 노래로 부를 자리에 설명을 넣은 셈입니다. Styles로 옮기세요.

## 구간은 간단한 태그로 표시하기

`[Verse 1]`, `[Pre-Chorus]`, `[Chorus]`, `[Bridge]`, `[Outro]`처럼 구간 이름을 대괄호에 넣어 한 줄로 쓰는 방식이 널리 쓰입니다. 다만 이 태그를 규격으로 설명한 Suno 도움말은 찾지 못했습니다. 항상 통하는 명령이 아니라 관행으로 보세요. 처음에는 이 정도 구성이면 됩니다.

```
[Verse 1]
[Chorus]
[Verse 2]
[Chorus]
[Bridge]
[Chorus]
```

태그는 짧게 쓰세요. 구간이 이상하게 나온다면 태그를 늘리기 전에 그 구간의 가사부터 고칩니다.

## 음절을 세어 줄 길이 맞추기

벌스 네 줄처럼 같은 역할을 하는 줄은 길이가 비슷해야 한 멜로디에 얹기 쉽습니다. 한국어는 글자 하나가 한 음절이라 띄어쓰기를 빼고 글자만 세면 됩니다.

```
불 꺼진 골목을 지나서      (9)
네가 있던 창을 바라봐      (9)
말하지 못한 그 한마디      (9)
오늘도 삼키며 걸어가      (9)
```

두 번째 줄을 '네가 예전에 살았던 집의 창문을 바라봐'로 바꾸면 16음절이 됩니다. 옆줄의 두 배 가까운 길이라 급하게 부르거나 박자를 밀게 됩니다. 한두 음절 차이는 실제 노래에도 흔하니 유난히 긴 줄부터 고치세요.

영어는 단어가 아니라 소리를 셉니다. 아래는 모든 줄이 8음절이고 ABAB로 운을 맞춘 예입니다.

```
City lights are calling me out        (8, A)
I follow neon down the street         (8, B)
Echoes of the rain leave no doubt     (8, A)
My footsteps falling soft and sweet   (8, B)
```

셋째 줄에서 leave를 빼면 7음절이 되어 한 단어를 늘이거나 빈 박자를 두어야 합니다.

## 글자만 보고 헷갈리는 말 바꾸기

이 노래를 처음 보는 가수도 머뭇거릴 만한 표현을 미리 정리하세요.

- **숫자:** '2026년' 대신 '이천이십육년'처럼 읽을 대로 씁니다.
- **약어:** 'AI'를 '에이아이'로 읽을지 '인공지능'으로 부를지 정해서 적습니다.
- **소리가 달라지는 말:** '못 잊어[몬니저]'처럼 표기와 발음이 다른 말이 이상하게 불리면 다른 표현으로 바꿔 봅니다.
- **받침이 몰린 구절:** '깊은 밤 잠 못 들던'은 짧은 음표에 얹기 어렵습니다. '밤은 깊어 가는데'처럼 모음으로 끝나는 말이 부르기 편합니다.
- **한 줄에 섞인 두 언어:** 먼저 줄을 나누고 결과가 나아지는지 들어 보세요.

설명을 위해 만든 예시입니다.

```
전: 2026년 AI와 나는 heart를 끝까지 던졌던 순간들
후: 새벽을 가르는 너의 목소리
```

## 후렴에는 기억할 한 줄을

첫 번째와 두 번째 후렴은 글자 하나까지 똑같이 두세요. 제목이나 핵심 이미지를 첫 줄이나 마지막 줄에 놓고 두 번 이상 부릅니다. 변화는 마지막 후렴에 남겨 두면 새로운 한 줄이 끝맺음처럼 들립니다. 브리지는 네 번째 벌스가 아니라 앞에서 하지 않은 이야기를 꺼내는 자리입니다.

다 쓴 가사는 말하는 속도로 소리 내어 읽어 보세요. 숨이 차는 곳에서 줄을 나누면 됩니다.

## 스타일은 분명한 몇 가지로

장르 이름을 백 개씩 외울 필요는 없습니다. 다섯 칸을 채우고 중요하지 않은 칸은 비워 두세요.

| 칸 | 예시 |
|---|---|
| 장르와 세부 장르 하나 | synthwave, indie folk, boom bap hip-hop, bossa nova, drum and bass |
| 중심 악기 | fingerpicked acoustic guitar, analog synth, upright bass, brushed drums |
| 분위기 | nostalgic, tense, warm, triumphant |
| 템포나 에너지 | 90 BPM, slow build, uptempo |
| 목소리 | soft male vocal, female duet, instrumental |

예: `synthwave, analog synths, gated drums, nostalgic, 110 BPM, soft female vocal`

- **넓은 장르는 악기로 좁히세요.** 'pop'은 거의 모든 것을 포함하지만 'piano ballad with strings'는 그렇지 않습니다.
- **서로 어긋나는 말을 피하세요.** 'slow, relaxed, 170 BPM'은 두 곡을 한꺼번에 주문하는 것과 같습니다.
- **가수 이름 대신 소리를 묘사하세요.** 'breathy vocal over sparse piano'라고 쓰면 남의 이름을 빌리지 않고도 원하는 바를 전할 수 있습니다.

## 한 번에 하나만 바꾸기

같은 입력으로 두 번 생성해도 결과는 다릅니다. 한 번의 결과로는 원인을 알기 어려우니 이 순서를 따라 보세요.

1. 첫 원고로 생성하고 설정을 남겨 둡니다.
2. 가장 거슬리는 문제 하나를 재생 시간과 함께 적습니다.
3. 원인일 만한 글만 바꿉니다. 그 줄, 태그, 스타일 단어 중 하나입니다.
4. 다시 생성해 같은 지점을 비교합니다.
5. 두 번 해도 나아지지 않으면 되돌리고 다른 원인을 찾습니다.

| 문제 | 먼저 볼 곳 |
|---|---|
| 스타일 단어를 노래로 부른다 | Styles에 쓸 말이 Lyrics에 들어감 |
| 한 줄이 급하게 들린다 | 주변보다 음절이 많음 |
| 단어 하나를 잘못 읽는다 | 숫자, 약어, 표기와 다른 발음 |
| 후렴이 돋보이지 않는다 | 벌스와 줄 길이와 말투가 같음 |
| 엉뚱한 악기가 나온다 | 스타일이 너무 많거나 Exclude가 비어 있음 |

곡은 마음에 드는데 가사만 바꾸고 싶다면 [Edit Lyrics](https://help.suno.com/en/articles/15021953)를 쓰세요. 기존 곡을 출발점으로 새 버전 두 개를 만들고 원곡은 그대로 둡니다. 가사 말고 다른 음악 요소도 달라질 수 있다고 Suno는 안내합니다.

## 원고를 남겨 두기

Suno는 직접 써서 넣은 [가사의 소유권이 사용자에게 있다](https://help.suno.com/en/articles/2415873)고 설명합니다. 내가 쓴 부분을 보여 줄 수 있도록 날짜가 적힌 원고를 보관하세요. 완성된 곡을 공개해도 되는지는 별개의 문제이며 [권리와 업로드 가이드](/ko/blog/youtube-content-with-ai-music)에서 다룹니다.
