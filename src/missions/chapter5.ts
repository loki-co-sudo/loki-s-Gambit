import type { Mission } from "./missionManager";

/**
 * Chapter 5 GAMBIT の本編ミッション本実装。
 *
 * M12 DEFENSE(Phase 5 Step 5 unit 11):
 * - 仮ミッション `m12-defense`(`defensePlaceholder`)を差し替え。M08 INCIDENT RESPONSE と
 *   同じ形 = 防御シナリオ `createBoss3StoryScenario`(コンソール上のタイトル「反撃 — 幾重の根」)は
 *   Step 2+3 で `main.ts` の `DEFENSE_SCENARIOS_BY_MISSION_ID["m12-defense"]` に配線済み。
 *   この unit で差し替えるのは**ナラティブ包装(依頼メール / briefing / タイトル)とクリア時の
 *   報酬 / CHAT** だけ(unit 4 の M08 と同手順)。
 * - 依頼者は 社内セキュリティチーム(`security-team` チャンネル、`root@corpsec.co.uk`)。
 *   K01 → M08 → K02 → M10 → M11 → K03 → M12 の institutional な一本線。Owen が K03 で
 *   「そのやり方を、どこで覚えた?」と踏み込んだ直後、corpsec 側の防御インフラへの攻撃が
 *   さらに深く仕込まれてくる = Ch5「GAMBIT」の入口。
 * - Boss3 のテーマ(`docs` 設計メモ「幾重の永続化」): 永続化(root)が幾重にも仕込まれ、
 *   倒したと思っても蘇る。メール本文は「封じ込めても戻ってくる」「仕込みが多層」に寄せる。
 *   ただし「これは罠だ」「時間が飛ぶ」までは書かない(それは K04 THE GAMBIT)。
 * - 報酬 £750(M08 の £600 より上げる = 手間と深刻度の反映)。Successor Trace / Hidden の
 *   観測点は M12 には無し(Trace 3要素は unit 7 / 9 / 10 で配置済み、残る Final Live Trace は
 *   AEGIS Final。`docs/15` T3)。
 *
 * M13 CORRELATION(Phase 5 Step 5 unit 12):
 * - 仮ミッション `m13-correlation`(`terminalPlaceholder`)を差し替え。依頼者は corpsec
 *   (Ch5 の institutional な一本線。Owen だと K03 の焼き直しになる)。
 * - 目的(submit): 新規ホスト `corpsec-fusion` (10.0.2.23、`src/fs/corpsecFusion.ts`)で、
 *   これまで別々に報告された3指標(後始末マーカー / 中継の不変点 / 活動の位相)を事案横断で
 *   並べた `matrix.md` と、corpsec の統合評価 `assessment.md` を読む。マトリクスが支持する
 *   仮説は H1(単一行為者、脅威プロファイル `TA-0019`)。H2(`TA-0022`)/ H3(`TA-0023`)は
 *   棄却。`submit TA-0019`。
 * - **`successorTrace` state には gate しない**(`docs/09` knowledge ≠ selection。trace を
 *   一度も打っていない Normal プレイヤーも matrix を読んで submit できる)。指標は corpsec の
 *   「記述」で書き、Trace マーカー文字列(`keep-reversible` 等)は VFS に出さない
 *   (`cat` で `observeTrace` を誤発火させない)。
 * - **K04 の餌**: これは「ロキが作らせたがっている profile を作る」行為。`assessment.md` に
 *   「次に狙われるなら相互運用基盤」という前向きの一文と、「3指標は同一の外部協力者から
 *   別々に報告された」という出典の一文(K04 が主人公を狙う理由の種)を各1回だけ置く。
 *   どちらも submit させない・メール/banner/completionChat では触れない(`docs/12`)。
 * - 報酬 £500。`completionChat` は corpsec が予想標的を仄めかす(「次に狙われるなら、うちが
 *   繋がっている先だ」)が「あなた」「あなたのプロファイル」とは言わない。
 *
 * K04 THE GAMBIT(Phase 5 Step 5 unit 13):
 * - 仮ミッション `k04-the-gambit`(`defensePlaceholder`、`skipCompletionFx: true`)を差し替え。
 *   M08 / M12 と違い特別扱い: 防御戦クリア直後に `main.ts` の `onFinish` が `isTheGambit` 分岐で
 *   ショック演出(`Terminal.playShockSequence`)→ `assistanceMode` を independent へ → CONTROL の
 *   セッションログ出現 → MAIL へ戻す、を流す(`docs/03`「K04 THE GAMBIT: ロキの罠と防御戦。
 *   終了後、数時間の時間跳躍」)。差し替えるのはナラティブ包装(依頼メール / briefing / タイトル)だけ。
 * - 依頼者は corpsec(社内セキュリティチーム)。M13 CORRELATION が「次に狙われるとしたら
 *   組織をまたいで繋がっている先」と結論した、その相互運用基盤への侵入検知。institutional な
 *   一本線(K01 → M08 → K02 → M10 → M11 → K03 → M12 → M13 → K04)の帰結。
 * - 防御シナリオは `createShockBossScenario`(= 訓練ボス1と同一機構、タイトルのみ「予告された
 *   侵入」。`main.ts` の `DEFENSE_SCENARIOS_BY_MISSION_ID["k04-the-gambit"]` に配線済み)。
 *   単一プロセス・単一接続・単一 cron = 「派手に入ったわりに何も持ち出していない」= 主人公が
 *   ショック直前の独白で気づく違和感になる(ただし「罠」とは書かない。表層では疲労・過労と解釈)。
 * - メール本文の「規模」は corpsec の**懸念**として書く(「読めていない」「大きい可能性がある」)。
 *   コンソールの実際の規模を説明しない。`reward` / `completionChat` は持たない(ショック演出が
 *   クリア直後に入り、報酬 CHAT を出す間がないため。`skipCompletionFx: true` で Mission Clear 演出も出さない)。
 * - プレイヤーに見える文言(メール / briefing / タイトル)に「罠」「跳躍」「時間が飛(ぶ)」を出さない(`docs/12`。
 *   時間跳躍そのものを予告しない。「時間がない」のような通常表現は可)。
 */

const M12_DEFENSE: Mission = {
  id: "m12-defense",
  title: "インシデント対応: 消しても戻る根",
  kind: "defense",
  briefing: [
    "corpsec の防御インフラがまた侵入された。今度は永続化が多層に仕込まれている。防御コンソールで根絶する。",
    "ps / ss / crontab -l で調査し、kill / block / remove で対応せよ。1つ除去しても別の経路(cron 直・SSH 鍵・systemd)から蘇る。",
    "表面のプロセスを止めただけでは終わらない。crontab と通信先を突き合わせ、根を全部たどること。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "またやられた — 今度は根が幾重にも仕込まれている",
    preview: "先日の封じ込めから日が浅いのに、同じ防御インフラがまた侵入された。永続化が多層で、1つ潰してもすぐ戻ってくる。至急、根絶を頼む。",
    timestamp: "07/26 09:00",
    displayOrder: 50,
    body: [
      "お疲れ様です。またこちらだ。",
      "",
      "先日の封じ込めから日が浅いのに、同じ防御インフラが",
      "また侵入された。今度は厄介で、永続化が多層に仕込まれている。",
      "cron の直接登録、SSH の許可鍵、systemd のユニット——",
      "1つ除去しても、別の経路からプロセスが戻ってくる。",
      "",
      "手口の質は前回よりも上がっている。こちらの構成をよく",
      "知った上で置いている、という感触はある。ただ、それが",
      "何を意味するのかは今の段階では判断しない。",
      "",
      "防御コンソールを起動する。ps / ss / crontab -l で調査し、",
      "kill / block / remove で対応してくれ。表面のプロセスを",
      "止めただけでは終わらない。crontab と通信先を突き合わせて、",
      "根を全部たどること。無関係なものを巻き込むと被害が広がる。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "k03-old-habits",
  reward: { amount: 750, label: "インシデント対応報酬(多層永続化の根絶)" },
  completionChat: {
    channelId: "security-team",
    text: "根絶を確認した。cron・鍵・ユニットの三経路とも断てている。……正直、こちらの構成を知り尽くした置き方だった。報酬は今回分としてそちらの口座へ回した。次に何か来るとしたら、規模が大きい。警戒を切らさないでくれ。",
  },
};

const M13_CORRELATION: Mission = {
  id: "m13-correlation",
  title: "統合評価: 3つの指標をひとつに",
  briefing: [
    "corpsec の fusion cell から統合評価の依頼。corpsec-fusion (10.0.2.23) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/fusion/loki/ の matrix.md(事案 × 指標の相関マトリクス)と assessment.md(当方の統合評価)を読め(cat / grep が使える)。",
    "マトリクスが支持する仮説を assessment.md の3案(H1 / H2 / H3)から1つ特定し、その脅威プロファイル ID を `submit <ID>` で報告せよ(ID は TA-0019 の形式。大文字のまま)。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "3つの指標が同じ結論を指している — 統合評価を頼む",
    preview: "後始末の癖、中継の不変点、活動の位相——別々に報告してもらった3つを、事案横断で1枚のマトリクスにまとめた。どの仮説が支持されるか、統合の目で確認してほしい。",
    timestamp: "07/27 09:00",
    displayOrder: 51,
    body: [
      "お疲れ様です。",
      "",
      "これまで別々の照合で報告してもらった3つの指標——",
      "後始末のマーカー、中継の不変点、活動の位相——を、",
      "うちの fusion cell が事案横断で1枚のマトリクスに並べた。",
      "",
      "見てほしいのは1点。このマトリクスが支持するのは、",
      "assessment.md に挙げた3つの仮説のうちどれか。",
      "単一行為者(TA-0019)か、似た手口の別プロファイル群(TA-0022)か、",
      "模倣(TA-0023)か。ID を submit で報告してくれ。",
      "",
      "アクセスは corpsec-fusion (10.0.2.23)。",
      "ssh analyst@10.0.2.23 (パスワード: Corpsec-Fusion-2026)。読み取りだけで頼む。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m12-defense",
  submit: {
    answer: "TA-0019",
    decoys: ["TA-0022", "TA-0023"],
    successMessage:
      "報告を受理。マトリクスが支持するのは H1(TA-0019、単一行為者)。3指標の共起は関連4事案で完全、クライムウェア2件で皆無。",
    successBanner: [
      "finding : 3指標(後始末マーカー / 中継の不変点 / 活動の位相)の共起は関連4事案で完全一致、無関係な2事案で皆無",
      "verdict : H1 採用 = 単一行為者 TA-0019(確度: 高)。H2 は「1指標だけ偶然一致」の事案が皆無なことと矛盾、H3 は指標が公表より前から在ることと矛盾",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toUpperCase().replace(/^TA[-\s]?/, "TA-");
      if (p === "TA-0019" && flag.trim() !== "TA-0019") {
        return "惜しい: プロファイル ID は大文字のまま提出せよ(submit TA-0019)。";
      }
      if (p === "TA-0022") {
        return "不正解: TA-0022(複数の別プロファイル)は assessment.md で棄却されている。1指標だけ偶然一致する事案が1件も無いことと矛盾する。マトリクスの共起を読め。";
      }
      if (p === "TA-0023") {
        return "不正解: TA-0023(模倣犯)は assessment.md で棄却されている。指標の一部が公表・報道より前から確認されている(模倣元が存在しない)。";
      }
      return "不正解: /srv/fusion/loki/matrix.md の3指標の共起を確認し、assessment.md が採用した仮説の脅威プロファイル ID を submit せよ。";
    },
    reward: 500,
    rewardLabel: "統合評価報酬(「ロキ」関連事案の相関)",
    successChat: {
      channelId: "security-team",
      text: "TA-0019 で確定した。単一行為者、確度は高い。標的の選び方を見るかぎり、次に狙われるとしたら、うちが組織をまたいで繋がっている先だ。そっちの監視を厚くする。引き続き頼む。",
    },
    incorrectChat: (flag) => ({
      channelId: "security-team",
      text: `${flag}? それは assessment.md で外している案だ。マトリクスの3指標がどの事案で揃っているか、もう一度見てくれ。`,
    }),
  },
};

const K04_THE_GAMBIT: Mission = {
  id: "k04-the-gambit",
  title: "インシデント対応: 来ると言っていたもの",
  kind: "defense",
  briefing: [
    "先の統合評価で「次に狙われるなら、組織をまたいで繋がっている先」と結論した——その相互運用基盤に侵入の痕跡。corpsec が緊急で防御を要請している。",
    "防御コンソールで対応する。ps / ss / crontab -l で調査し、kill / block / remove で封じ込めよ。",
    "規模はまだ読めていない。まず入口を止めることを優先する。無関係なものを巻き込まないこと。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "予告どおり来た — 相互運用基盤で検知、すぐ入ってくれ",
    preview:
      "統合評価で「次に狙われる」と当てた先だ。相互運用基盤の監視に反応が出た。規模はまだ読めない。至急、防御コンソールで入口を止めてほしい。",
    timestamp: "07/28 09:00",
    displayOrder: 52,
    body: [
      "お疲れ様です。緊急だ。",
      "",
      "先日の統合評価で「次に狙われるとしたら、組織をまたいで",
      "繋がっている先」と報告してもらった——あの相互運用基盤の",
      "監視に、たった今、反応が出た。",
      "",
      "規模はまだ読めていない。過去の置き方からすると、大きい",
      "可能性はある。ただ、今は分析より先に手を動かしたい。",
      "まず入口を止めてくれ。",
      "",
      "防御コンソールを起動する。ps / ss / crontab -l で調査し、",
      "kill / block / remove で封じ込めてくれ。いつもどおり、",
      "無関係なものを巻き込むと被害が広がる。慎重に頼む。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m13-correlation",
  // 防御戦クリア直後に main.ts がショック演出を流すため、Mission Clear 演出も報酬 CHAT も出さない。
  skipCompletionFx: true,
};

export const CHAPTER5_MISSIONS: Mission[] = [
  M12_DEFENSE,
  M13_CORRELATION,
  K04_THE_GAMBIT,
];
