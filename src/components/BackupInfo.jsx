const COPY = {
  ko: {
    sectionTitle: '왜 Suno 라이브러리를 직접 백업해야 할까?',
    intro: (
      <>
        내가 생성한 곡은 결국 Suno 서버에 보관됩니다. 창작물의 진짜 소유권은 <b>내 컴퓨터·외장 하드·개인 클라우드</b>에
        파일이 있을 때 비로소 확보됩니다.
      </>
    ),
    blocks: [
      {
        h: '1. 클라우드 의존의 한계',
        body: (
          <>
            AI 음악 플랫폼의 약관은 자주 바뀝니다. 무료 플랜 축소, 보관 기간 단축, 특정 곡의 일괄 삭제 가능성이 항상 있고,
            계정이 일시 정지되면 만든 곡에 접근할 수 없게 됩니다. 서비스 종료나 인수·합병으로 정책이 뒤집히는 사례도 드물지 않습니다.
            <br /><br />
            무엇보다 <b>Suno의 생성 결과는 본질적으로 일회성</b>입니다. 같은 프롬프트를 다시 입력해도 같은 곡이 나오지 않으므로,
            마음에 든 곡을 잃으면 복구할 수 없습니다. 로컬 백업은 편의 기능이 아니라 창작자의 기본 수칙에 가깝습니다.
          </>
        ),
      },
      {
        h: '2. Suno Pro 구독자의 무손실 WAV',
        body: (
          <>
            Suno Pro·Premier 구독자는 자신이 생성한 곡의 <b>무손실 WAV</b>를 받을 수 있으며, 공식 인터페이스도 곡별 WAV
            다운로드를 지원합니다. 구체적인 조건은 Suno의 현재 요금제와 약관에 따릅니다.
            <br /><br />
            WAV는 압축 손실이 없어 <b>DAW 후처리</b>(Logic Pro, FL Studio, Ableton, Studio One 등), <b>유튜브·SoundCloud 업로드</b>,
            <b> 영상 BGM</b>에서 음질이 보존됩니다. MP3를 다시 처리하면 손실이 누적되므로 후처리 가능성이 있다면 원본 WAV를 보관하는 편이 유리합니다.
            <br /><br />
            Suno 공식 사이트는 곡 단위로만 WAV를 제공해 수십 곡을 옮기려면 일일이 클릭해야 합니다. SunoDown은 본인 Pro/Premier
            세션으로 Suno에 WAV 변환을 요청해 이를 일괄 처리하는 보조 도구이며, 변환할 트랙은 Suno가 정합니다.
          </>
        ),
      },
      {
        h: '3. 개인 청취·창작 자료로의 활용',
        body: (
          <>
            로컬 파일은 비행기·지하철·캠핑장처럼 인터넷이 없는 곳에서도 들을 수 있습니다. 운동, 집중용 BGM, 드라이브 음악에도 가장 편합니다.
            <br /><br />
            창작자에게 AI 음악은 <b>본인의 창작 포트폴리오</b>이자 영상 BGM 자료, 게임·앱 사운드 트랙 후보, 레퍼런스 라이브러리가 됩니다.
            이를 위해서는 검색·정리·태깅이 가능한 형태로 손 안에 있어야 합니다.
            <br /><br />
            이 모든 활용은 <b>본인이 만들었거나 사용 허락을 받은 곡</b>에 한해 정당합니다. 타인이 공개한 플레이리스트의 곡은 해당 제작자의
            권리에 속하며 상업적 사용이나 재배포에는 별도의 동의가 필요합니다. 소유자는 확인할 수 없으므로 책임은 사용자에게 있고
            Suno의 이용약관이 적용됩니다.
          </>
        ),
      },
      {
        h: '저작권 및 이용 책임 안내',
        body: (
          <>
            SunoDown은 <b>공개된</b> Suno 플레이리스트의 음악을 MP3·WAV로 백업하도록 돕는 보조 도구이며, <b>본인이 만들었거나 사용 허락을
            받은 곡</b>에 쓰는 것을 전제로 합니다. 비공개 플레이리스트는 지원하지 않습니다. 본 서비스는 음원을 저장하지 않고 요청을 Suno로
            중계할 뿐이며, 소유자를 기술적으로 확인할 수 없습니다. 타인의 저작물을 무단으로 다운로드·재배포하거나 상업적으로 이용하는
            행위는 금지되며 법적 책임은 사용자 본인에게 있습니다. 저작권은 각 제작자에게 귀속되므로 권리를 가진 콘텐츠에 한해 개인
            용도로만 사용해 주세요. 권리 침해가 의심되면 <a href="/ko/contact">문의 페이지</a>로 접수해 주세요.
          </>
        ),
      },
    ],
    footnote: (
      <>
        <a href="/ko/guide/how-to-download-suno-playlist">다운로드 방법 가이드</a> ·
        <a href="/ko/guide/suno-mp3-vs-wav"> MP3 vs WAV 비교</a> ·
        <a href="/ko/guide/suno-pro-cookie-setup"> Suno Pro 쿠키 설정</a> ·
        <a href="/ko/blog"> 블로그</a>
      </>
    ),
  },

  en: {
    sectionTitle: 'Why back up your Suno library locally',
    intro: (
      <>
        Every track you create lives on Suno's servers. True ownership of your creations only kicks in once the files are on
        <b> your own computer, external drive, or personal cloud</b>.
      </>
    ),
    blocks: [
      {
        h: '1. The limits of cloud-only storage',
        body: (
          <>
            AI music platforms change their terms often. Free plans get trimmed, retention windows shrink, and content can be removed for
            policy reasons. A temporary suspension cuts you off from everything you've made, and sunsets, acquisitions or pivots have happened before.
            <br /><br />
            More fundamentally, <b>Suno generations are essentially one-shot</b>. Re-entering the same prompt does not give you the same song,
            so a lost track cannot be regenerated. Local backup is basic creative hygiene, not a convenience.
          </>
        ),
      },
      {
        h: '2. Lossless WAV with Suno Pro',
        body: (
          <>
            Suno Pro and Premier subscribers can download <b>lossless WAV</b> of their own tracks, and the official UI offers per-track WAV
            downloads. Exact terms depend on Suno's current plans and Terms of Service.
            <br /><br />
            WAV preserves the full signal, which matters for <b>DAW post-production</b> (Logic Pro, FL Studio, Ableton, Studio One),
            <b> YouTube or SoundCloud uploads</b>, and <b>video background music</b>. Re-encoding an MP3 adds cumulative loss, so keep the
            original WAV if you may process the audio further.
            <br /><br />
            Suno's site provides WAV one track at a time, so moving dozens of songs means dozens of clicks. SunoDown uses your own Pro/Premier
            session to request the WAV conversions in bulk. Suno decides which tracks it will convert.
          </>
        ),
      },
      {
        h: '3. Personal listening and creative reference',
        body: (
          <>
            Local files play offline — on a plane, the subway or a camping trip — and suit workout, focus and drive playlists.
            <br /><br />
            For creators, generated tracks become a <b>personal creative portfolio</b>, video BGM stock, candidate soundtracks for games or apps,
            or a reference library. That requires files you can search, organise and tag on your own machine.
            <br /><br />
            All of this applies to <b>tracks you made or have permission to use</b>. Songs from other people's playlists belong to their creators;
            commercial use or redistribution requires their permission. SunoDown cannot verify ownership, so responsibility rests with the user
            and Suno's Terms apply.
          </>
        ),
      },
      {
        h: 'Copyright & responsible use',
        body: (
          <>
            SunoDown is a helper tool for backing up music from <b>public</b> Suno playlists as MP3 or WAV, intended for <b>songs you made or
            have permission to use</b>. Private playlists are not supported. The service stores no audio — it only relays your requests to Suno —
            and cannot verify who owns a track. Downloading, redistributing or commercially exploiting others' works without permission is
            prohibited, and legal responsibility rests entirely with the user. Copyright belongs to each creator, so use only content you hold
            rights to, for personal purposes. To report suspected infringement, use the <a href="/contact">contact page</a>.
          </>
        ),
      },
    ],
    footnote: (
      <>
        <a href="/guide/how-to-download-suno-playlist">Download guide</a> ·
        <a href="/guide/suno-mp3-vs-wav"> MP3 vs WAV</a> ·
        <a href="/guide/suno-pro-cookie-setup"> Pro cookie setup</a> ·
        <a href="/blog"> Blog</a>
      </>
    ),
  },

  ja: {
    sectionTitle: 'なぜSunoライブラリをローカルにバックアップすべきか',
    intro: (
      <>
        作成した曲は最終的にSunoのサーバー上に保管されます。創作物を本当に所有していると言えるのは、
        <b>自分のPC・外付けドライブ・個人クラウド</b>にファイルがあるときだけです。
      </>
    ),
    blocks: [
      {
        h: '1. クラウドだけに頼ることの限界',
        body: (
          <>
            AI音楽プラットフォームの利用規約は頻繁に変わります。無料プランの縮小、保存期間の短縮、特定の曲の一括削除のリスクは常にあり、
            アカウントが一時停止されれば作った曲にアクセスできなくなります。サービス終了や買収で方針が変わるケースも珍しくありません。
            <br /><br />
            さらに重要なのは、<b>Sunoの生成結果は基本的に一回限り</b>であることです。同じプロンプトを再入力しても同じ曲は出ないため、
            気に入った曲を失えば復元できません。ローカルバックアップは利便性ではなく、創作者の基本です。
          </>
        ),
      },
      {
        h: '2. Suno Pro加入者の無損失WAV',
        body: (
          <>
            Suno ProまたはPremierの加入者は、自分が生成した曲の<b>無損失WAV</b>を受け取ることができ、公式インターフェースも曲ごとのWAV
            ダウンロードを提供しています。具体的な条件はSunoの現在のプランと利用規約によります。
            <br /><br />
            WAVは圧縮による損失がないため、<b>DAWでの後処理</b>（Logic Pro、FL Studio、Ableton、Studio Oneなど）、
            <b>YouTube・SoundCloudへのアップロード</b>、<b>動画用BGM</b>で音質が維持されます。MP3を再処理すると劣化が累積するため、
            後処理の可能性があるなら原本のWAVを保管しておく方が有利です。
            <br /><br />
            Suno公式サイトのWAVダウンロードは曲単位のみで、数十曲を移すにはその分のクリックが必要です。SunoDownはご自身のPro/Premier
            セッションでSunoにWAV変換を依頼し、これをまとめて処理する補助ツールです。変換するトラックはSunoが決めます。
          </>
        ),
      },
      {
        h: '3. 個人鑑賞・創作素材としての活用',
        body: (
          <>
            ローカルの音源は、飛行機内・地下鉄・キャンプ場などオフラインでも再生でき、ワークアウトや作業用BGM、ドライブ音楽にも最適です。
            <br /><br />
            創作者にとってAI音楽は、<b>個人の創作ポートフォリオ</b>であり、動画BGM素材、ゲーム・アプリのサウンドトラック候補、参考用ライブラリになります。
            そのためには検索・整理・タグ付けできる形で手元に置く必要があります。
            <br /><br />
            これらはすべて<b>自分が作った曲、または利用許諾を得た曲</b>に限って正当です。他人のプレイリストの曲は各制作者の権利に属し、
            商用利用や再配布には別途の許諾が必要です。所有者は確認できないため、責任は利用者にあり、Sunoの利用規約が適用されます。
          </>
        ),
      },
      {
        h: '著作権と利用責任について',
        body: (
          <>
            SunoDownは、<b>公開されている</b>Sunoプレイリストの音楽をMP3・WAVでバックアップするための補助ツールで、<b>ご自身が作った曲、
            または利用許諾を得た曲</b>への利用を前提としています。非公開プレイリストには対応していません。本サービスは音源を保存せず、
            リクエストをSunoへ中継するのみで、所有者を技術的に確認できません。他者の著作物を無断でダウンロード・再配布・商用利用する行為は
            禁止されており、法的責任は利用者本人にあります。著作権は各制作者に帰属するため、権利を持つコンテンツに限り個人用途でご利用ください。
            権利侵害が疑われる場合は<a href="/ja/contact">お問い合わせページ</a>からご連絡ください。
          </>
        ),
      },
    ],
    footnote: (
      <>
        <a href="/ja/guide/how-to-download-suno-playlist">ダウンロード方法ガイド</a> ·
        <a href="/ja/guide/suno-mp3-vs-wav"> MP3 vs WAV 比較</a> ·
        <a href="/ja/guide/suno-pro-cookie-setup"> Suno Pro クッキー設定</a> ·
        <a href="/blog"> Blog (EN)</a>
      </>
    ),
  },
};

export default function BackupInfo({ lang = 'en' }) {
  const copy = COPY[lang] || COPY.en;

  return (
    <section className="learn-sec backup-info" aria-labelledby="backup-info-title">
      <h2 id="backup-info-title">{copy.sectionTitle}</h2>
      <p className="learn-note">{copy.intro}</p>
      {copy.blocks.map((b, i) => (
        <details key={i} className="acc">
          <summary>{b.h}</summary>
          <div><p>{b.body}</p></div>
        </details>
      ))}
      <p className="learn-links">{copy.footnote}</p>
    </section>
  );
}
