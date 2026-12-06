const COPY = {
  ko: {
    howTitle: '사용법',
    howIntro: '공개 플레이리스트만 지원합니다. 본인이 만들었거나 사용 허락을 받은 곡에만 사용해 주세요.',
    steps: [
      { h: 'URL 복사', body: 'Suno에서 공개 플레이리스트를 열고 주소창의 URL을 복사합니다.' },
      { h: '붙여넣고 형식 선택', body: '입력란에 붙여넣고 MP3 또는 WAV(본인 Suno Pro·Premier 연동 필요)를 고른 뒤 "불러오기"를 누릅니다.' },
      { h: '다운로드', body: '곡별로 받거나 "전체 ZIP"으로 한 번에 받습니다.' },
    ],
    guideLink: '단계별 상세 가이드 →',
    guideUrl: '/ko/guide/how-to-download-suno-playlist',

    featuresTitle: '주요 기능',
    features: [
      { h: 'MP3 무료 다운로드', body: '공개 플레이리스트의 곡을 계정 없이 무료로 받습니다.' },
      { h: 'WAV 고음질', body: '본인의 Suno Pro·Premier 계정을 연동하면 무손실 WAV로 받을 수 있습니다. 변환 가능한 트랙은 Suno가 정합니다.' },
      { h: 'ZIP으로 백업', body: '플레이리스트의 곡을 브라우저에서 ZIP 하나로 묶어 보관합니다.' },
      { h: '회원가입 불필요', body: '가입이나 설치 없이 브라우저에서 바로 사용합니다.' },
      { h: '다국어 지원', body: '한국어·English·日本語를 지원하며 브라우저 언어에 따라 자동 선택됩니다. 오디오 툴킷과 CSV 내보내기도 브라우저 안에서 동작합니다.' },
    ],

    faqTitle: '자주 묻는 질문',
    faqs: [
      { q: 'SunoDown은 무료인가요?', a: <>네. MP3 다운로드는 무료이며 가입이 필요 없습니다. WAV는 본인의 Suno Pro 또는 Premier 계정 쿠키를 연동하면 사용할 수 있고, SunoDown 자체에는 비용이 없습니다.</> },
      { q: '회원가입이 필요한가요?', a: <>아닙니다. MP3 다운로드에는 계정이 필요 없습니다. 플레이리스트 URL만 붙여넣으면 됩니다.</> },
      { q: '어떤 파일 형식을 지원하나요?', a: <>MP3(무료)와 WAV(본인 Suno Pro·Premier 계정 연동 후)를 지원하며, 여러 곡을 ZIP 하나로 받을 수도 있습니다.</> },
      {
        q: '다른 사람의 공개 플레이리스트도 받을 수 있나요?',
        a: (
          <>
            기술적으로는 공개 플레이리스트라면 불러올 수 있습니다. 다만 소유자를 확인할 수 없으므로 책임은 사용자 본인에게 있고
            Suno의 이용약관이 적용됩니다. 타인의 저작물을 무단 재배포하거나 상업적으로 이용하는 행위는 금지됩니다.
            비공개 플레이리스트는 지원하지 않습니다. 권리 침해가 의심되면 <a href="/ko/contact">문의 페이지</a>로 신고해 주세요.
          </>
        ),
      },
      {
        q: 'WAV 다운로드는 어떻게 하나요?',
        a: (
          <>
            본인의 Suno Pro 또는 Premier 계정이 필요합니다. 상단의 "WAV용 Pro 연결" 버튼을 눌러 suno.com의 <code>__client</code> 쿠키
            값을 붙여넣으세요. 변환할 트랙은 Suno가 정합니다. 자세한 절차는 <a href="/ko/guide/suno-pro-cookie-setup">Pro 쿠키 설정 가이드</a>를 참고하세요.
          </>
        ),
      },
      {
        q: '안전한가요? 개인정보는 어떻게 처리되나요?',
        a: (
          <>
            쿠키는 WAV를 쓸 때만 입력하며 브라우저에 저장되고 서버에서는 메모리에만 보관됩니다(DB 기록 없음). 오디오는 서버에
            저장되지 않고, 툴킷 파일은 업로드되지 않습니다. 다만 서버 로그에 요청된 Suno 주소가 남을 수 있고, Google AdSense가
            쿠키를 사용할 수 있습니다. 자세한 내용은 <a href="/privacy">개인정보 처리 방침</a>을 참고하세요.
          </>
        ),
      },
    ],
    faqLink: '전체 FAQ 보기 →',
    faqUrl: '/ko/faq',
  },

  en: {
    howTitle: 'How it works',
    howIntro: 'Public playlists only. Please use SunoDown for tracks you made or have permission to use.',
    steps: [
      { h: 'Copy the URL', body: 'Open a public playlist on suno.com and copy the URL from the address bar.' },
      { h: 'Paste and pick a format', body: 'Paste it in the box, choose MP3 or WAV (needs your own Suno Pro or Premier account), then click "Load".' },
      { h: 'Download', body: 'Save tracks one by one, or all at once with "All as ZIP".' },
    ],
    guideLink: 'Full step-by-step guide →',
    guideUrl: '/guide/how-to-download-suno-playlist',

    featuresTitle: 'Key features',
    features: [
      { h: 'Free MP3 downloads', body: 'Download tracks from a public playlist as MP3, no account needed.' },
      { h: 'Lossless WAV', body: 'Link your own Suno Pro or Premier account to download lossless WAV. Suno decides which tracks it will convert.' },
      { h: 'ZIP backup', body: 'Bundle a playlist into a single ZIP, built in your browser.' },
      { h: 'No sign-up', body: 'Works in your browser with no registration or install.' },
      { h: 'Multi-language', body: 'Korean, English and Japanese, picked from your browser language. The audio toolkit and CSV export also run in your browser.' },
    ],

    faqTitle: 'FAQ',
    faqs: [
      { q: 'Is SunoDown free?', a: <>Yes. MP3 downloads are free and need no sign-up. WAV works once you connect the cookie from your own Suno Pro or Premier account. SunoDown itself charges nothing.</> },
      { q: 'Do I need to create an account?', a: <>No. MP3 downloads need no account. Just paste a playlist URL.</> },
      { q: 'Which file formats are supported?', a: <>MP3 (free) and WAV (after linking your own Suno Pro or Premier account). You can also save several tracks together as one ZIP.</> },
      {
        q: "Can I download someone else's public playlist?",
        a: (
          <>
            Technically any public playlist can be loaded. But SunoDown cannot verify ownership, so responsibility rests with you
            and Suno's Terms apply. Redistributing or commercially using others' work without permission is prohibited.
            Private playlists are not supported. To report suspected infringement, use the <a href="/contact">contact page</a>.
          </>
        ),
      },
      {
        q: 'How do I download WAV files?',
        a: (
          <>
            You need your own Suno Pro or Premier account. Click "Connect Pro for WAV" at the top and paste the <code>__client</code> cookie
            value from suno.com. Suno decides which tracks it will convert. See the <a href="/guide/suno-pro-cookie-setup">Pro cookie setup guide</a>.
          </>
        ),
      },
      {
        q: 'Is it safe? How is my data handled?',
        a: (
          <>
            You only enter a cookie for WAV; it is saved in your browser and held in server memory only (never in a database). Audio is
            not stored on the server and toolkit files are never uploaded. Server logs may record the Suno URLs requested, and Google
            AdSense may use cookies. See the <a href="/privacy">privacy policy</a>.
          </>
        ),
      },
    ],
    faqLink: 'Read the full FAQ →',
    faqUrl: '/faq',
  },

  ja: {
    howTitle: '使い方',
    howIntro: '公開プレイリストのみ対応です。ご自身が作った曲、または利用許諾を得た曲に限ってご利用ください。',
    steps: [
      { h: 'URLをコピー', body: 'suno.comで公開プレイリストを開き、アドレスバーのURLをコピーします。' },
      { h: '貼り付けて形式を選択', body: '入力欄に貼り付け、MP3またはWAV（ご自身のSuno Pro・Premier連携が必要）を選んで「読み込み」をクリックします。' },
      { h: 'ダウンロード', body: '曲ごとに保存するか、「全曲ZIP」でまとめて保存します。' },
    ],
    guideLink: '詳しいステップガイド →',
    guideUrl: '/ja/guide/how-to-download-suno-playlist',

    featuresTitle: '主な機能',
    features: [
      { h: 'MP3無料ダウンロード', body: '公開プレイリストの曲をアカウント不要で保存できます。' },
      { h: 'WAV高音質', body: 'ご自身のSuno ProまたはPremierアカウントを連携すると無損失WAVで保存できます。変換できるトラックはSunoが決めます。' },
      { h: 'ZIPでバックアップ', body: 'プレイリストの曲をブラウザ内でひとつのZIPにまとめて保存します。' },
      { h: '登録不要', body: '登録もインストールも不要で、ブラウザからすぐ使えます。' },
      { h: '多言語対応', body: '日本語・韓国語・英語に対応し、ブラウザの言語設定で自動切り替えされます。オーディオツールキットとCSVエクスポートもブラウザ内で動作します。' },
    ],

    faqTitle: 'よくある質問',
    faqs: [
      { q: 'SunoDownは無料ですか？', a: <>はい。MP3ダウンロードは無料で登録も不要です。WAVはご自身のSuno ProまたはPremierアカウントのクッキー連携が必要ですが、SunoDown自体に料金はかかりません。</> },
      { q: 'アカウント登録は必要ですか？', a: <>いいえ。MP3ダウンロードにアカウントは不要です。プレイリストURLを貼り付けるだけです。</> },
      { q: 'どのファイル形式に対応していますか？', a: <>MP3（無料）とWAV（ご自身のSuno Pro・Premier連携後）に対応しています。複数の曲をひとつのZIPにまとめて保存することもできます。</> },
      {
        q: '他の人の公開プレイリストもダウンロードできますか？',
        a: (
          <>
            技術的には公開プレイリストであれば読み込めます。ただし所有者を確認できないため、責任は利用者本人にあり、Sunoの利用規約が適用されます。
            他者の著作物を無断で再配布・商用利用する行為は禁止されています。非公開プレイリストには対応していません。
            権利侵害が疑われる場合は<a href="/ja/contact">お問い合わせページ</a>からご報告ください。
          </>
        ),
      },
      {
        q: 'WAVはどうやってダウンロードしますか？',
        a: (
          <>
            ご自身のSuno ProまたはPremierアカウントが必要です。ページ上部の「WAV用 Pro 接続」をクリックし、suno.comの<code>__client</code>クッキーの値を貼り付けてください。
            変換するトラックはSunoが決めます。詳しくは<a href="/ja/guide/suno-pro-cookie-setup">Proクッキー設定ガイド</a>をご覧ください。
          </>
        ),
      },
      {
        q: '安全ですか？個人情報はどう扱われますか？',
        a: (
          <>
            クッキーはWAV利用時のみ入力し、ブラウザに保存され、サーバーではメモリにのみ保持されます（DB記録なし）。音声はサーバーに保存されず、
            ツールキットのファイルもアップロードされません。ただしサーバーログにリクエストされたSunoのURLが残ることがあり、Google AdSenseがクッキーを使用する場合があります。
            詳しくは<a href="/privacy">プライバシーポリシー</a>をご覧ください。
          </>
        ),
      },
    ],
    faqLink: 'すべてのFAQを読む →',
    faqUrl: '/ja/faq',
  },
};

export default function HomeGuide({ lang = 'en' }) {
  const copy = COPY[lang] || COPY.en;

  return (
    <>
      <section className="learn-sec" aria-labelledby="home-howto-title">
        <h2 id="home-howto-title">{copy.howTitle}</h2>
        <ol className="steps3">
          {copy.steps.map((s, i) => (
            <li key={i}>
              <b>{s.h}</b>
              {s.body}
            </li>
          ))}
        </ol>
        <p className="learn-note">{copy.howIntro} <a href={copy.guideUrl}>{copy.guideLink}</a></p>
      </section>

      <section className="learn-sec" aria-labelledby="home-features-title">
        <details className="acc">
          <summary id="home-features-title">{copy.featuresTitle}</summary>
          <div>
            <ul className="feat-list">
              {copy.features.map((f, i) => (
                <li key={i}><b>{f.h}</b> {f.body}</li>
              ))}
            </ul>
          </div>
        </details>
      </section>

      <section className="learn-sec" aria-labelledby="home-faq-title">
        <h2 id="home-faq-title">{copy.faqTitle}</h2>
        {copy.faqs.map((f, i) => (
          <details key={i} className="acc">
            <summary>{f.q}</summary>
            <div><p>{f.a}</p></div>
          </details>
        ))}
        <p className="learn-note"><a href={copy.faqUrl}>{copy.faqLink}</a></p>
      </section>
    </>
  );
}
