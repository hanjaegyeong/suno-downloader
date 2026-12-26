# Suno 이용약관 검토 및 SunoDown 리스크 평가

> **2026-12-26 갱신:** 다운로더와 Pro 쿠키 연동은 종료·삭제했습니다. 아래는 종료 전 구조를 검토한 2026-12-07 기록이며, 코드 관련 서술은 더 이상 현재 상태가 아닙니다.

- 작성일: 2026-12-07
- 관련 계획: `suno-down-adsense-reorganization-plan.md` 3장, 5장 P0("Suno 이용약관과 권리 범위 확인"), 7장("Suno의 최신 이용약관과 서비스 운영 방식 검토")
- **법률 자문이 아님.** 공개 문서를 읽고 정리한 내부 검토 메모입니다. 계약 해석, 집행 가능성, 국가별 법 적용은 변호사 확인이 필요합니다.
- 문서 구성: 1장은 원문 인용(사실), 2장은 코드 확인 결과(사실), 3~4장은 해석과 권고, 5장은 확인하지 못한 것입니다.

---

## 0. 요약

- Suno는 **2026-09-03 시행 약관**에서 "Suno가 제공한 다운로드 채널 외의 방법으로 Output 사본을 얻는 행위"를 명시적으로 금지했고, 같은 날부터 **요금제별 다운로드 한도**(Free 평생 7곡 trial, Pro 월 20곡, Premier 월 60곡)를 도입했습니다. 도입 이유는 "bad actors의 대량 반출(mass-export)을 어렵게 하려는 것"이라고 밝혔습니다.
- SunoDown의 핵심 기능인 **로그인 없이 타인의 공개 플레이리스트 전곡을 MP3 ZIP으로 받는 기능**은 이 조항과 정책 취지에 정면으로 걸립니다. 리스크는 **높음**입니다.
- **사용자 `__client` 쿠키를 받아 서버에서 Clerk 세션을 유지하는 WAV 기능**은 계정 자격 증명을 제3자에게 넘기는 구조입니다. 게다가 코드상 세션이 사실상 만료되지 않고, 연결 해제를 눌러도 일부 세션이 남습니다. 개인정보처리방침 설명과도 어긋납니다. 리스크는 **높음**입니다.
- 서버가 curl과 위장 브라우저 헤더로 Cloudflare 차단을 우회해 `studio-api.prod.suno.com`을 호출하는 부분은 scraping 조항과 차단 우회 금지 조항에 걸립니다. 리스크는 **중간~높음**입니다.
- 이 상태는 AdSense 게시자 정책 중 "콘텐츠 제공자가 금지한 스트리밍 콘텐츠의 다운로드를 돕는 페이지"라는 예시와도 겹칩니다. 다운로드 기능을 유지하는 한, 사이트를 개편해도 승인 리스크가 남습니다.

---

## 1. 확인한 출처와 원문 인용 (사실)

모든 인용은 2026-12-07에 직접 받아온 원문 그대로입니다. 섹션 번호가 없는 문서는 제목으로 위치를 표시했습니다.

### 1.1 출처 목록

| ID | 문서 | URL | 날짜 표기 |
|----|------|-----|-----------|
| TOS | Suno Terms of Service | https://suno.com/terms | "Date of Last Revision: August 10, 2026" / "Effective Date: September 3, 2026" |
| CG | Suno Community Guidelines | https://suno.com/community-guidelines | "Updated · November 17, 2026" |
| BLOG | An update to our downloads policy and Terms of Service | https://suno.com/blog/suno-updates-tos | "Aug 10, 2026" |
| H-FAQ | Upcoming Changes FAQ: Downloads, Models, and Terms of Service | https://help.suno.com/en/articles/13614785 | "Edited Wednesday, November 25 2026" |
| H-DLWORK | How do downloads work? | https://help.suno.com/en/articles/13876865 | "Edited Wednesday, November 25 2026" |
| H-DLCOUNT | How many downloads come with my subscription? | https://help.suno.com/en/articles/13926209 | "Edited Wednesday, November 25 2026" |
| H-DLTYPE | What types of files can I download? | https://help.suno.com/en/articles/13926081 | "Edited Wednesday, September 9 2026" |
| H-DLHOW | How do I download songs? | https://help.suno.com/en/articles/2409921 | "Edited Wednesday, September 9 2026" |
| H-WAV | Why can't I download wav files? | https://help.suno.com/en/articles/2479873 | "Edited Friday, December 19 2025" |
| H-OWN | Does Suno own the music I make? | https://help.suno.com/en/articles/2416769 | "Edited Wednesday, January 7 2026" |
| H-FREE | What rights do I have with the free plan? | https://help.suno.com/en/articles/9601601 | "Edited Wednesday, December 17 2025" |
| H-PAID | What rights do I have with a paid subscription? | https://help.suno.com/en/articles/9601665 | "Edited Thursday, September 3 2026" |
| GPP | Google Publisher Policies | https://support.google.com/publisherpolicies/answer/10502938 | 날짜 표기 미확인 |
| ROBOTS | suno.com robots.txt | https://suno.com/robots.txt | `User-Agent: * / Allow: /` (studio-api.prod.suno.com/robots.txt는 404) |

### 1.2 자동 접근, 스크래핑, 봇 (TOS > Conditions of Access and Use > User Conduct)

User Conduct 목록은 "You agree to not use the Service to:"로 시작합니다.

- **[TOS-UC-scrape]** "engage in or use any data mining, robots, scraping, or similar data gathering or extraction methods; or"
- **[TOS-UC-means]** "obtain or attempt to access or otherwise obtain any content or information through any means not intentionally made available or provided for through the Service;"
- **[TOS-UC-interfere]** "interfere with or disrupt the Service or servers or networks connected to the Service, or disobey any requirements, procedures, policies, or regulations of networks connected to the Service;"
- **[TOS-SC]** (Intellectual Property Rights > Service Content) "Except as expressly authorized by Suno or otherwise under these Terms of Service, you agree not to modify, copy, frame, scrape, rent, lease, loan, sell, distribute, or create derivative works based on the Service or the Service Content, in whole or in part, except that the foregoing does not apply to Content that you upload to or make available through the Service in accordance with these Terms of Service. Any use of the Service or the Service Content other than as specifically authorized herein is strictly prohibited."
- **[TOS-Accept]** (Acceptance) "By accessing, browsing, or otherwise using the Site, Mobile Apps, or any other aspect of the Service, you acknowledge that you have read, understood, and agree to be bound by these Terms of Service."

### 1.3 비공식 클라이언트, 기술적 조치 우회, 차단 회피

- **[TOS-UC-circumvent]** "circumvent, remove, alter, deactivate, degrade, or thwart any of the content protections in or geographic restrictions on any content (including Service Content (as defined below)) available on or through the Service, including through the use of virtual private networks;"
- **[TOS-UC-block]** "if you are blocked by Suno from accessing the Service (including by blocking your IP address), you agree not to implement any measures to circumvent such blocking (e.g., by masking your IP address or using a proxy IP address or virtual private network)."
- **[TOS-SW]** (Software > Ownership; Restrictions) "You agree not to copy, modify, create a derivative work of, reverse engineer, reverse assemble, or otherwise attempt to discover any source code, sell, assign, sublicense, or otherwise transfer any right in the Software."
- **[TOS-UC-compete]** "use the Services (and any Output or Voice Model) to create, develop or improve any competing products or services or to power, enable or train other artificial intelligence and machine learning models, tools or technologies;"
- **[CG-evasion]** (Community Guidelines, 금지 행위 목록 중) "...fraud, scams, spam, fake engagement, and evasion of our controls; ..."

### 1.4 계정 자격 증명, 세션 공유

- **[TOS-Acct]** (Using the Service > Member Account, Password and Security) "You are responsible for maintaining the confidentiality of your password and account details, if any, and are fully responsible for any and all activities that occur under your password or account. You agree to (a) immediately notify Suno of any unauthorized use of your password or account or any other breach of security, and (b) ensure that you exit from your account at the end of each session when accessing the Service."
- **[TOS-Assign]** (General) "You may not assign these Terms of Service without the prior written consent of Suno"
- **[TOS-Term]** (Termination) "You agree that Suno, in its sole discretion, may suspend or terminate your account (or any part thereof) or use of the Service ... for any reason in Suno's sole discretion, including for lack of use or if Suno believes that you have violated or acted inconsistently with the letter or spirit of these Terms of Service."

### 1.5 다운로드 방식과 한도 (가장 중요)

- **[TOS-PCU]** (Intellectual Property Rights > Permitted Commercial Use) "You may commercially exploit Output solely to the extent it adheres to Suno's Conditions of Access and Use as outlined above provided you have obtained a permitted download of that Output in accordance with the download allocations for your applicable service tier (each, a "Download"). You may not commercially exploit Output that has not been downloaded by you through an approved channel under these Terms of Service. The number of Downloads you are permitted per month depends on your service tier ... **Obtaining a copy of an Output by any means other than a download channel made available by Suno is prohibited (for example, recording or stream ripping are prohibited).** We reserve the right to append a fingerprint, watermark, or metadata indicating the applicable service tier of an Output and whether such Output was a permitted Download."
- **[TOS-PCU-wm]** (같은 단락) "You agree not to remove, alter, obscure or circumvent any fingerprint, watermark or metadata Suno appends to an Output for the purpose of concealing or misrepresenting the provenance, service tier, or status of that Output."
- **[BLOG-why] / [H-FAQ-why]** "We believe a healthy music ecosystem is built on human creativity. As our platform grows, limiting downloads will make it harder for bad actors to mass-export music."
- **[H-DLCOUNT]** "Free: Up to 7 lifetime trial downloads for personal, non-commercial use" / "Pro: 20 downloads per month" / "Premier: 60 downloads per month"
- **[H-DLWORK]** "Free users who join on or after September 3, 2026 may occasionally receive trial downloads, and will also have the ability to purchase downloads. Trial downloads are not eligible for commercial use."
- **[H-FAQ-scope]** "Download limits apply to all music on Suno starting September 3, including songs created before that date." / "These limits only apply to downloading files off the platform."
- **[H-DLHOW]** (공식 다운로드 기능) "You can download your songs from your Library or Workspace." ... "Download multiple songs ... Select Download All ... Your selected songs will be downloaded together as a ZIP file."
- **[H-DLTYPE]** "WAV • Available to Pro and Premier subscribers • Available on suno.com (mobile downloads default to MP3)"
- **[H-WAV]** "Wav file downloads are only available for Pro and Premier subscribers. Additionally, you must visit suno.com to get wav files; downloading via mobile will default to mp3 format."

### 1.6 타인의 곡 다운로드와 이용

- **[TOS-Other]** (Permitted Commercial Use 하위 단락) "Output that is requested by and generated for other users is not your Content."
- **[TOS-Discord]** "For the avoidance of doubt, Output may be publicly available in a third party application such as Discord, where it may be viewable, downloadable, and modified by other users of that third party application. If the Output becomes publicly available in such third-party application, you agree that other users have a right to access, display, view, store, modify, and copy such Output; ..."
  - 사실 메모: 이 허락은 Discord 같은 **제3자 앱에 공개된 경우**를 대상으로 하며, suno.com의 공개 곡·플레이리스트에 대한 일반적 복제 허락으로 쓰인 문장은 없습니다.
- **[TOS-License]** (Content) "...this license authorizes us to make your Content ... available to and sublicense such Content to other users of the Service **as necessary to provide the Service**..."
- **[TOS-Remix]** "...the Remix may only be used for lawful, personal and non-commercial purposes, regardless of your subscription tier or whether the Remix is a permitted Download."
- **[H-FREE]** "Songs made on the free plan are only intended for personal, non-commercial use. These songs cannot be monetized, but can be shared using your Suno link."
- **[CG-copyright]** "...uploading copyrighted material, reproducing existing content, or using a real person's voice or likeness without permission."
- **[TOS-Repeat]** "Suno may also at its sole discretion limit access to the Service and/or terminate the accounts of any users who infringe any intellectual property rights of others, whether or not there is any repeat infringement."

### 1.7 요금제별 소유권과 상업적 이용

- **[TOS-Pro]** (Pro and Premier Accounts) "Subject to your compliance with these Terms of Service, if you are a user who has subscribed to the Pro or Premier paid tier of the Service, Suno hereby assigns to you all of its right, title and interest in and to any Output owned by Suno and generated from Submissions made by you through the Service, provided such Output will remain subject to these Terms of Service including any applicable commercial use restrictions. Due to the nature of machine learning, Suno makes no representation or warranty to you that any copyright will vest in any Output."
- **[TOS-Free]** (Free or Basic Tier Accounts) "If you are a user of the free or basic tier of the Service then you covenant and agree that you will only use such Outputs for your lawful, personal and non-commercial purposes."
- **[TOS-CUR]** (Commercial Use Restriction) "Except as permitted in the next section, you agree not to display, distribute, license, perform, publish, reproduce, duplicate, copy, create derivative works from, modify, sell, resell, grant access to, transfer, or otherwise use or exploit any portion of the Service, and any Output or Voice Model, for any commercial purposes."
- **[H-OWN]** "If you were subscribed with a Pro or Premier plan when the song was created, you are considered the owner of the song. ... If you are using the free version of Suno (our Basic tier), we retain ownership of the songs you generate, but you are allowed to use those songs for non-commercial purposes"
- **[H-PAID]** "Songs downloaded while subscribed are granted commercial use rights" / "granting commercial use rights does not guarantee copyright protection!"
- **[TOS-UC-ads]** "advertise or offer to sell or buy any goods or services for any business purpose that is not specifically authorized;"

### 1.8 참고: Google 게시자 정책 (GPP > Enabling dishonest behavior)

- **[GPP]** "We do not allow content that: ... promotes any form of hacking or cracking and/or provides users with instructions, equipment, or software that tampers with or provides unauthorized access to devices, software, servers, or websites. Examples: ... products or services that bypass copyright protection, including circumvention of digital rights management technologies; ... pages that assist or enable users to download streaming videos if prohibited by the content provider"
- 같은 페이지: "We do not allow content that infringes copyright."

---

## 2. SunoDown 실제 동작 (코드 확인 결과, 사실)

| # | 동작 | 근거 코드 |
|---|------|-----------|
| B1 | 로그인 없이 `GET https://studio-api.prod.suno.com/api/playlist/{id}/?page=N`을 서버가 대신 호출하고 응답 JSON을 그대로 전달 | `server.js` `/api/playlist/:id` |
| B2 | Node TLS 지문이 Cloudflare에 막혀 curl 서브프로세스로 우회하고, Chrome 131/Windows `User-Agent`·`sec-ch-ua` 헤더를 붙임. 코드 주석은 "curl's TLS fingerprint is whitelisted by Cloudflare; Node's https/undici both get blocked with 503", 동시성 제한 주석은 "to prevent IP ban" | `server.js` `curlFetch`, `sunoHeaders`, `sunoThrottle` |
| B3 | 메타데이터의 오디오 URL(`*.suno.ai`/`*.suno.com` CDN)을 서버가 받아 사용자에게 스트리밍. 브라우저가 최대 5곡씩 병렬로 받아 JSZip으로 묶어 `suno-playlist.zip` 생성. 소유자 확인과 개수 제한은 없음 | `server.js` `/api/audio`, `SongList.jsx` |
| B4 | WAV: 사용자가 DevTools에서 복사한 `__client` 쿠키를 서버로 보내면, 서버가 `clerk.suno.com`에서 session id와 JWT를 받고 `/api/billing/info/`로 요금제를 확인한 뒤 `/api/gen/{clipId}/convert_wav/`, `/wav_file/`을 호출. 대상 곡이 사용자 본인 곡인지는 확인하지 않음 | `server.js` `/api/auth/cookie`, `/api/wav/*`, `App.jsx` |
| B5 | 쿠키는 브라우저 `localStorage`(`suno_clerk_cookie`)에 계속 남고, 모든 WAV 요청에 `x-clerk-cookie` 헤더로 다시 전송됨. 페이지를 열 때마다 `/api/auth/cookie`로 **새 서버 세션**을 만들고, 이전 세션은 지우지 않음 | `App.jsx` 자동 재연결, `SongList.jsx` `clerkCookieHeaders` |
| B6 | 서버 세션은 50초마다 JWT를 갱신함. 정리 조건 `now - refreshedAt > 2h`는 갱신이 성공하는 한 충족되지 않으므로 **쿠키가 유효하면 서버 재시작 전까지 세션이 남고 50초 갱신도 계속됨**. `_createdAt`은 어디서도 설정되지 않음. "연결 해제"는 현재 session id 하나만 지움 | `server.js` `startRefreshTimer`, cleanup `setInterval`, `DELETE /api/auth` |
| B7 | 사용되지 않는 `src/components/TokenSetup.jsx`에 "allow pasting 입력 후 `copy(await window.Clerk.session.getToken())` 실행" 안내가 남아 있음 | `TokenSetup.jsx` (import하는 곳 없음) |

관련 공개 문구도 확인했습니다. 홈 메타 설명은 "공개 Suno 플레이리스트를 MP3로 ZIP 일괄 다운로드(로그인 불필요)"입니다. 자체 이용약관(`public/terms`)은 금지 행위로 "Suno AI의 이용약관·기술적 보호조치·요금제(Pro 등급 등)에 위반되는 사용"을 듭니다. 개인정보처리방침은 "연결 해제 클릭·서버 재시작 시 삭제되고, 세션이 갱신되지 않은 채 약 2시간이 지나면 정리"된다고 설명합니다.

---

## 3. 동작별 리스크 평가 (해석)

리스크는 세 가지를 함께 봤습니다. ① Suno 약관 문언과의 충돌 정도, ② Suno가 실제로 막거나 문제 삼을 가능성, ③ AdSense와 이용자 신뢰에 주는 영향입니다.

### 3.1 공개 플레이리스트 메타데이터 프록시 (B1, B2) — **중간** (Cloudflare 우회를 유지하면 **높음**)

- 관련 조항: [TOS-UC-scrape], [TOS-UC-means], [TOS-SC], [TOS-UC-block], [TOS-UC-interfere], [CG-evasion], [TOS-Accept]
- 해석:
  - `studio-api.prod.suno.com`은 Suno 웹앱의 내부 API이고 공개 개발자 API가 아닙니다. 이를 자동으로 호출해 데이터를 가져오는 것은 문언상 "robots, scraping, or similar data gathering or extraction methods"에 들어갈 가능성이 큽니다. [TOS-Accept]의 browsewrap 문구 때문에 운영자 서버의 접근도 약관 적용 대상이라고 Suno가 주장할 여지가 있습니다. 집행 가능성은 법역마다 다릅니다.
  - 제목·곡 목록 같은 메타데이터만 보면 피해가 작고, suno.com의 robots.txt도 `Allow: /`입니다. 그래서 단독으로는 중간으로 봤습니다. 다만 robots.txt는 suno.com 호스트에 대한 것이고 API 호스트에는 robots.txt가 없습니다(404). 약관상 허락으로 볼 수도 없습니다.
  - 가장 문제가 되는 부분은 B2입니다. Cloudflare가 Node 요청을 503으로 막는 것을 알고도 TLS 지문과 브라우저 헤더를 바꿔 통과시키고 있습니다. 이는 [TOS-UC-block]의 "measures to circumvent such blocking", [CG-evasion]의 "evasion of our controls"와 가깝습니다. "IP ban을 피하려고"라는 주석도 차단 가능성을 인지한 증거로 읽힐 수 있습니다.

### 3.2 타인의 공개 곡 MP3 프록시 다운로드와 ZIP 일괄 다운로드 (B3) — **높음**

- 관련 조항: [TOS-PCU] 특히 "Obtaining a copy of an Output by any means other than a download channel made available by Suno is prohibited", [BLOG-why], [H-DLCOUNT], [H-FAQ-scope], [TOS-SC], [TOS-Other], [H-OWN], [TOS-PCU-wm], [GPP]
- 해석:
  - 2026-09-03부터 Suno는 다운로드를 요금제별 한도로 관리합니다. Free는 평생 7곡 trial이고, 2026-09-03 이후 가입자는 "occasionally"만 받습니다. 공식 다운로드 경로(Library/Workspace의 Download, Download All ZIP) 밖에서 사본을 얻는 것도 명시적으로 금지했습니다. SunoDown은 로그인과 한도 없이 CDN 오디오를 받아 ZIP으로 묶습니다. 이는 Suno가 밝힌 정책 목적("bad actors"의 "mass-export" 방지)을 정면으로 우회하는 형태입니다.
  - "공개 곡이니 괜찮다"는 근거는 약관에서 찾기 어렵습니다. 공개 곡에 대해 다른 이용자에게 주는 허락은 "as necessary to provide the Service"([TOS-License]), 즉 Suno 안에서 듣고 공유하는 범위로 읽힙니다. 복제 허락 문장([TOS-Discord])은 Discord 같은 제3자 앱 공개에 한정됩니다.
  - 권리 측면: Free 이용자가 만든 곡은 Suno가 소유하고([H-OWN]), Pro/Premier 곡은 생성자 소유입니다([TOS-Pro]). 어느 쪽이든 SunoDown 이용자가 받는 타인 곡은 "not your Content"입니다([TOS-Other]). 비상업 목적이라도 권리자 허락 없는 복제·배포가 되어 저작권 문제가 따로 생길 수 있습니다. 다만 AI 생성물의 저작권 성립 여부는 Suno도 보장하지 않습니다([TOS-Pro] 마지막 문장).
  - 본인 곡이라도 이 경로로 받은 파일은 "permitted Download"가 아닙니다. 그래서 Pro 이용자도 상업적 이용 권리를 잃을 수 있습니다([TOS-PCU] "You may not commercially exploit Output that has not been downloaded by you through an approved channel"). Suno는 파일에 "permitted Download 여부"를 표시하는 fingerprint/watermark를 넣을 수 있다고 밝혔습니다. 따라서 "백업용으로 SunoDown에서 받으세요"라는 안내는 이용자에게 실질적 불이익을 줄 수 있는 오해 소지가 있습니다.
  - AdSense: [GPP]의 "pages that assist or enable users to download streaming videos if prohibited by the content provider"는 동영상 예시지만 취지(콘텐츠 제공자가 금지한 다운로드를 돕는 페이지)가 그대로 겹칩니다. 거절 사유가 콘텐츠 품질로 적혀 있더라도, 이 기능이 홈의 핵심인 한 재심사 리스크가 남습니다.

### 3.3 사용자 세션 쿠키를 이용한 WAV 다운로드 (B4, B5) — **높음**

- 관련 조항: [TOS-Acct], [TOS-UC-means], [TOS-PCU], [H-WAV], [H-DLTYPE], [TOS-Term], [GPP](instructions ... unauthorized access)
- 해석:
  - Clerk의 `__client` 쿠키는 한 번의 JWT가 아니라 **장기 세션을 계속 새로 발급받을 수 있는 계정 자격 증명**입니다. 코드도 이것으로 결제 정보 API까지 호출합니다. 이를 제3자 서버에 넘기는 것은 [TOS-Acct]의 "maintaining the confidentiality of your password and account details"와 충돌할 소지가 큽니다. 그 결과("any and all activities")는 모두 이용자 계정 책임이므로 정지 리스크는 이용자에게 갑니다([TOS-Term]).
  - Suno 도움말은 WAV를 "you must visit suno.com to get wav files"라고 안내합니다. 제3자 서버가 같은 내부 엔드포인트(`convert_wav`)를 호출하는 것이 "a download channel made available by Suno"에 해당하는지는 문언상 불명확합니다. 보수적으로 보면 [TOS-UC-means]의 "means not intentionally made available"에 가깝습니다.
  - 이 호출이 다운로드 한도(월 20/60곡)를 차감하는지 확인하지 못했습니다. 차감하지 않으면 한도 우회가 됩니다. 차감한다면 이용자가 모르는 사이 할당량을 소모하게 됩니다. 어느 쪽이든 고지가 필요합니다.
  - 공개 플레이리스트의 타인 곡에도 WAV 변환을 시도하며, 성공 여부를 Suno 서버 판단에 맡기고 있습니다. "본인 곡만"이라는 안내와 실제 동작이 다릅니다.
  - DevTools에서 쿠키 값을 복사해 붙여넣게 하는 안내는 계정 탈취 피싱과 같은 패턴입니다. 심사자와 이용자에게 나쁜 신호를 주고 [GPP]의 해킹 관련 예시로 오해될 소지도 있습니다. 쓰이지 않는 `TokenSetup.jsx`(B7)의 "allow pasting" 콘솔 안내는 브라우저의 self-XSS 경고를 끄도록 유도하는 문구여서 더 나쁩니다.

### 3.4 서버 메모리 세션 보관 (B5, B6) — **높음** (보안·개인정보 측면, 약관과는 간접적으로만 관련)

- 관련 조항: [TOS-Acct] (b) "ensure that you exit from your account at the end of each session", [TOS-UC-interfere]
- 해석 (코드 사실에 근거):
  - 페이지를 열 때마다 새 세션이 생기고 이전 세션은 남습니다. 남은 세션은 50초마다 `clerk.suno.com`에 토큰 갱신을 요청하고, 갱신이 성공하는 한 2시간 정리에도 걸리지 않습니다. 결과적으로 **이용자가 사이트를 떠난 뒤에도, 연결 해제를 누른 뒤에도** 서버가 여러 개의 세션으로 이용자 계정의 토큰을 계속 발급받을 수 있습니다. 이는 [TOS-Acct] (b)의 취지(세션 종료 시 로그아웃)와 반대 방향입니다. Suno 쪽에서 보면 같은 IP(Fly.io 도쿄)에서 여러 계정의 토큰 갱신이 주기적으로 반복되는 봇형 트래픽입니다.
  - 자체 개인정보처리방침의 "연결 해제 클릭 시 삭제", "약 2시간이 지나면 정리"는 실제 동작과 어긋납니다. 이는 계획서 7장 "Privacy Policy가 실제 데이터 처리와 일치" 항목의 직접적인 실패입니다.
  - 메모리 보관 자체는 디스크 저장보다 낫습니다. 하지만 서버가 침해되면 접속 중인 모든 이용자의 Suno 계정 자격 증명이 노출됩니다. 쿠키가 모든 WAV 요청 헤더에 반복 전송되므로 로그나 중간 장비에 남을 위험도 있습니다(현재 코드가 쿠키를 로그에 출력하지는 않음).

### 3.5 요약표

| SunoDown 동작 | 주요 관련 조항 | 리스크 | 핵심 이유 |
|---|---|---|---|
| 공개 플레이리스트 메타데이터 프록시 | TOS-UC-scrape, TOS-UC-means, TOS-SC | 중간 | 내부 API 자동 수집. 데이터 민감도는 낮음 |
| ↳ curl·위장 헤더로 Cloudflare 우회 | TOS-UC-block, CG-evasion | 높음 | 차단을 알고 우회한 정황이 코드 주석에 남아 있음 |
| 타인 공개 곡 MP3 프록시·ZIP | TOS-PCU("any means other than a download channel... prohibited"), BLOG-why, TOS-Other, GPP | 높음 | 2026-09 다운로드 한도와 공식 채널 조항을 정면으로 우회. AdSense 정책과 겹침 |
| 사용자 `__client` 쿠키로 WAV | TOS-Acct, TOS-UC-means, H-WAV | 높음 | 계정 자격 증명을 제3자에게 넘김. 공식 채널 여부와 한도 차감 여부 불명 |
| 서버 메모리 세션 보관 | TOS-Acct(b), 자체 개인정보처리방침 | 높음 | 세션이 사실상 만료되지 않고 해제 후에도 남음. 고지 내용과 불일치 |

---

## 4. 권장 변경 (해석·제안)

### 4.1 기능 (우선순위 순)

1. **[P0] 타인 곡 MP3 일괄 다운로드 중단.** 로그인 없이는 소유자 확인이 불가능하므로 기술적으로 "본인 곡만"을 보장할 수 없습니다. 대안:
   - 플레이리스트 URL 입력 → **곡 목록·메타데이터 보기**만 남깁니다(CSV/JSON 내보내기는 사용되지 않아 2026-12에 제거됨).
   - 각 곡에 "Suno에서 열기" 링크를 둡니다. 일괄 다운로드가 필요하면 Suno 공식 기능(Library → 여러 곡 선택 → Download All → ZIP, [H-DLHOW])을 안내합니다.
   - 오디오 툴킷(분석·태그 편집)은 "Suno에서 직접 받은 파일"을 입력으로 받도록 유지합니다.
2. **[P0] WAV 기능과 쿠키 입력 UI 제거.** Suno 공식 웹(suno.com)에서만 WAV를 받도록 안내로 바꿉니다. 제거 전까지 임시로 유지한다면 최소한 다음을 지킵니다.
   - 세션 TTL을 **생성 시각 기준**(예: 15분)으로 바꾸고, 작업이 끝나면 즉시 파기합니다.
   - 페이지 로드 시 자동 재연결을 없애고 `localStorage` 쿠키 저장을 금지합니다(메모리에만 두고 1회 사용).
   - "연결 해제" 시 같은 쿠키로 만든 모든 세션을 지웁니다.
   - `x-clerk-cookie` 헤더 재전송과 결제 정보 API 호출을 없앱니다.
   - 쿠키 입력 직전에 "이 값은 Suno 계정 로그인 정보와 같습니다. Suno 약관상 계정 정보는 비밀로 유지해야 하며, 공유 시 계정 정지 위험이 있습니다"라는 경고와 동의 체크를 둡니다.
3. **[P0] Cloudflare 우회 제거.** 위장 `sec-ch-ua`·Chrome UA 헤더와 "TLS 지문 우회" 목적의 curl 사용을 중단합니다. Suno가 막으면 그 기능은 제공하지 않습니다([TOS-UC-block]). 메타데이터 기능도 막히면 "Suno 페이지에서 직접 확인" 안내로 대체합니다.
4. **[P1] 사용하지 않는 `src/components/TokenSetup.jsx` 삭제** ("allow pasting" 콘솔 안내 포함).
5. **[P1] 서버의 `/api/audio` 프록시 범위 축소.** 1번을 적용하면 필요 없어지므로 엔드포인트를 제거합니다.

### 4.2 문구 (홈 메타·히어로·FAQ·가이드·약관·개인정보처리방침)

- 제거할 표현: "무료 Suno 다운로더", "공개 플레이리스트 전곡 MP3 무료 다운로드(로그인 불필요)", "Pro 계정은 WAV까지", "ZIP 일괄 다운로드".
- 대체 예시 (ko):
  - 제목: "SunoDown — Suno 플레이리스트 정리·내보내기와 오디오 파일 분석 도구"
  - 히어로: "Suno 플레이리스트 URL로 곡 목록을 확인하고 CSV/JSON으로 내보내세요. 곡 다운로드는 Suno 공식 다운로드 기능을 이용해 주세요(요금제별 다운로드 한도 적용)."
  - 고지 박스: "Suno는 2026년 9월 3일부터 요금제별 다운로드 한도를 적용하고, Suno가 제공한 다운로드 채널 외의 방법으로 음원 사본을 얻는 것을 금지합니다(Suno 이용약관 'Permitted Commercial Use'). SunoDown은 음원 파일을 내려받지 않습니다."
- 가이드 3종 개정:
  - `how-to-download-suno-playlist`: Suno 공식 다운로드(Download All ZIP), 한도, 상업적 이용 조건 해설로 전환합니다.
  - `suno-pro-cookie-setup`: 삭제하거나, "쿠키를 외부 사이트에 넣으면 안 되는 이유"로 재작성합니다. 삭제 시 URL 처리(404 또는 관련 가이드로 301)는 SEO 측면에서 별도로 결정합니다.
  - `suno-mp3-vs-wav`: 요금제별 형식(MP3 전 요금제, WAV Pro/Premier, suno.com에서만)을 반영합니다.
- 자체 이용약관 1조(서비스 설명)를 실제 기능에 맞게 고칩니다. 지금은 "MP3·WAV 파일을 다운로드할 수 있도록 돕는" 서비스라고 하면서 금지 행위로 "Suno 약관 위반 사용"을 드는 **자기모순** 상태입니다.
- 개인정보처리방침: 쿠키 기능을 제거하면 관련 항목을 삭제하고 시행일을 갱신합니다(CLAUDE.md 날짜 규칙에 따라 실제 변경 시에만). 유지한다면 4.1-2의 실제 동작에 맞춰 다시 씁니다.

---

## 5. 확인하지 못한 것 / 한계

- `convert_wav`·`wav_file` 엔드포인트 호출이 Suno의 다운로드 한도를 차감하는지, "permitted Download"로 기록되는지.
- 2026-09-03 이후에도 공개 플레이리스트 API가 `audio_url`을 계속 돌려주는지, CDN 파일에 요금제·다운로드 여부 watermark/fingerprint가 실제로 들어 있는지. 이번 검토에서는 Suno API로 실제 다운로드 테스트를 하지 않았습니다.
- `studio-api.prod.suno.com`이 약관의 "Service" 정의(Site, Mobile Apps, "related technologies")에 들어가는지에 대한 Suno의 공식 입장, 그리고 browsewrap 약관이 운영자 서버 접근에 실제로 집행 가능한지.
- Suno의 공식 개발자 API나 제휴 프로그램 존재 여부. 제3자 기사에 "closed beta"라는 언급이 있으나 미검증입니다.
- Music Business Worldwide 기사(Suno가 third-party ripper 대응을 준비했다는 보도)는 403으로 원문을 확인하지 못했습니다.
- Suno Privacy Policy, Cookie Policy, 기능별 "Additional Terms" 전문은 검토하지 않았습니다.
- 한국·일본·미국 법(저작권법의 복제·기술적 보호조치, 정보통신망법상 접근 권한, DMCA §1201)과의 관계. 이 문서는 계약(약관) 관점만 다룹니다.
- Google Publisher Policies 인용은 "Enabling dishonest behavior" 항목 원문이며, AdSense 심사가 이 항목을 실제로 적용할지는 알 수 없습니다.
- 약관은 수시로 바뀔 수 있으므로 재신청 직전에 1.1의 날짜 표기를 다시 확인해야 합니다.
