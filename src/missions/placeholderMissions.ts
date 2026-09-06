import type { Mission } from "./missionManager";

/**
 * Phase 5 Step 2+3(章立て再構成)の仮ミッション。
 *
 * 設計資料v2(`docs/03` Normal Route)のミッションスロットのうち、まだ本実装が無いものを
 * `requiresMissionId` グラフのノードとして先に置くための「仮置き」。Step 5 で1本ずつ
 * 本実装へ差し替える。仕様(`docs/15` Phase 5「Step 2+3 の仕様」):
 *
 * - 全ミッション同一形。`kind` が既定(TERMINAL)のものは `submit done` で通過、報酬なし。
 *   `kind: "defense"` のものは防御コンソールのクリアで完了(シナリオは main.ts の
 *   `DEFENSE_SCENARIOS_BY_MISSION_ID` で対応付け)。
 * - メール本文に「未実装」である旨を明記する。
 * - C(会話)スロットも flavor mail ではなく仮ミッションにする。flavor mail は `completed`
 *   しないため後続ミッションの前提ノードにできないため。
 */

interface PlaceholderOpts {
  id: string;
  /** v2 スロット名(例: "M02 OPEN PORT")。title と本文に使う。 */
  slot: string;
  /** 直前の前提ミッション id(本編スパインの1つ前のノード)。 */
  requiresMissionId: string;
  /** 受信トレイの並び順(降順、大きいほど上)。前提ノードより必ず大きくする。 */
  displayOrder: number;
  /** 表示用の受信時刻。displayOrder と単調増加になるようにする。 */
  timestamp: string;
}

const FROM_NAME = "(仮ミッション)";
const FROM_ADDR = "placeholder@loki-s-gambit.local";

/** TERMINAL 系の仮ミッション(`submit done` で完了)。 */
function terminalPlaceholder(opts: PlaceholderOpts): Mission {
  return {
    id: opts.id,
    title: `${opts.slot}(仮)`,
    briefing: [
      "(このミッションは未実装です。TERMINAL で `submit done` と入力すると次へ進めます。)",
    ],
    mail: {
      fromName: FROM_NAME,
      from: FROM_ADDR,
      subject: `${opts.slot}(仮置き)`,
      preview: "章立て再構成のための仮ミッション。submit done で通過します。",
      timestamp: opts.timestamp,
      displayOrder: opts.displayOrder,
      body: [
        "(このメールは仮のプレースホルダーです。)",
        "",
        `v2 スロット: ${opts.slot}`,
        "",
        "内容は未実装です。TERMINAL で `submit done` と入力すると、",
        "このミッションを完了扱いにして次の章へ進めます。",
      ],
    },
    accepted: false,
    completed: false,
    read: false,
    requiresMissionId: opts.requiresMissionId,
    // ショック後の independent モードでも `submit done` を選べるよう、開始時に briefing を
    // 画面へ出して "done" を discoveredAnswers に載せる(missionManager.ts の該当コメント参照)。
    revealBriefingInTerminal: true,
    submit: {
      answer: "done",
      decoys: [],
      successMessage: `(仮) ${opts.slot} を完了扱いにした。`,
      successBanner: [],
      incorrectMessage: () => "この仮ミッションは `submit done` で完了します。",
      reward: 0,
      rewardLabel: "",
    },
  };
}

/** 防御コンソール系の仮ミッション(クリアで完了、`submit` なし)。 */
function defensePlaceholder(opts: PlaceholderOpts & { skipCompletionFx?: boolean }): Mission {
  return {
    id: opts.id,
    title: `${opts.slot}(仮・防御戦)`,
    kind: "defense",
    briefing: [
      "(このミッションは未実装です。防御コンソールをクリアすると次へ進めます。)",
    ],
    mail: {
      fromName: FROM_NAME,
      from: FROM_ADDR,
      subject: `${opts.slot}(仮置き・防御戦)`,
      preview: "章立て再構成のための仮ミッション。防御コンソールのクリアで通過します。",
      timestamp: opts.timestamp,
      displayOrder: opts.displayOrder,
      body: [
        "(このメールは仮のプレースホルダーです。)",
        "",
        `v2 スロット: ${opts.slot}`,
        "",
        "内容は未実装です。メールを開くと防御コンソールが起動します。",
        "クリアするとこのミッションを完了扱いにして次の章へ進めます。",
      ],
    },
    accepted: false,
    completed: false,
    read: false,
    requiresMissionId: opts.requiresMissionId,
    skipCompletionFx: opts.skipCompletionFx,
  };
}

/**
 * 本編スパイン(`docs/15` Phase 5 の spine)に沿って並べた仮ミッション。
 * 既存ミッションの間に挿し込まれ、`requiresMissionId` は1本の鎖として組まれる
 * (m02 / m03 は `chapter1.ts`、m04 は `chapter2.ts`、m08 / shadow-contact / k02 は
 *  `chapter3.ts`、m10 / c02 / m11 / k03 は `chapter4.ts`、m12 / m13 は `chapter5.ts` で本実装済み):
 *   ... → log-analysis → m02 → m03 → m04 → privilege-escalation → persistence-check
 *       → repeat-offender → m08 → shadow-contact → k02 → m10 → c02 → m11 → k03
 *       → m12 → m13 → k04 → m14 → m15 → m16 → c03 → c04 → final-showdown
 */
export const PLACEHOLDER_MISSIONS: Mission[] = [
  // --- Chapter 1 ROOKIE ---
  // M02 OPEN PORT / M03 FIRST REPORT は Phase 5 Step 5 unit 1 で本実装へ差し替え済み
  // (`chapter1.ts` の CHAPTER1_MISSIONS)。前提チェーンの1つ前は log-analysis のまま。
  // --- Chapter 2 SIDE JOBS ---
  // M04 EXPOSED REPOSITORY は Phase 5 Step 5 unit 3 で本実装へ差し替え済み
  // (`chapter2.ts` の CHAPTER2_MISSIONS)。前提チェーンの1つ前は m03-first-report のまま。
  // (M05 EASY MONEY = gig-osint-intake / M06 PRIVILEGE = privilege-escalation /
  //  Ch2 practice = persistence-check / K01 CLEAN TRACE = repeat-offender は既存ミッション)
  // --- Chapter 3 SHADOW ---
  // M08 INCIDENT RESPONSE は Phase 5 Step 5 unit 4 で本実装へ差し替え済み
  // (`chapter3.ts` の CHAPTER3_MISSIONS、kind: "defense")。前提チェーンの1つ前は
  // repeat-offender のまま。防御シナリオは main.ts の DEFENSE_SCENARIOS_BY_MISSION_ID。
  // C01 NADIA / M09 SHADOW CONTACT = shadow-contact も Phase 5 Step 5 unit 5 で Nadia Clarke へ
  // 書き直して `chapter3.ts` へ移設済み(旧「差出人不明 / handler@shadow-net」)。
  // K02 LOKI = k02-loki も Phase 5 Step 5 unit 6 で本実装へ差し替え済み(`chapter3.ts`、
  // 新規ホスト corpsec-intel 10.0.2.20、submit l0k1)。前提チェーンの1つ前は shadow-contact のまま。
  // --- Chapter 4 HUNTER ---
  // M10 MALWARE TRACE = m10-malware-trace も Phase 5 Step 5 unit 7 で本実装へ差し替え済み
  // (`chapter4.ts`、新規ホスト corpsec-lab 10.0.2.21、submit hollowrun。Successor 必須Trace の
  //  Fingerprint 観測点をここで初めて配置)。前提チェーンの1つ前は k02-loki のまま。
  // C02 OWEN SHAW = c02-owen-shaw も Phase 5 Step 5 unit 8 で本実装へ差し替え済み
  // (`chapter4.ts`、Owen Shaw 初登場、新規ホスト met-case-share 10.0.3.10、submit OP-MAGPIE)。
  // M11 CAT AND MOUSE = m11-cat-and-mouse も Phase 5 Step 5 unit 9 で本実装へ差し替え済み
  // (`chapter4.ts`、新規ホスト corpsec-netint 10.0.2.22、submit greyferry。Successor 必須Trace の
  //  Infrastructure 観測点をここで配置)。前提チェーンの1つ前は c02-owen-shaw のまま。
  // K03 OLD HABITS = k03-old-habits も Phase 5 Step 5 unit 10 で本実装へ差し替え済み
  // (`chapter4.ts`、依頼者 Owen、新規ホスト met-timeline 10.0.3.11、submit nightjar。Successor 必須
  //  Trace の Timing Pattern 観測点をここで配置)。前提チェーンの1つ前は m11-cat-and-mouse のまま。
  // --- Chapter 5 GAMBIT ---
  // M12 DEFENSE = m12-defense も Phase 5 Step 5 unit 11 で本実装へ差し替え済み
  // (`chapter5.ts`、kind: "defense"、依頼者 corpsec、createBoss3StoryScenario は配線済み)。
  // M13 CORRELATION = m13-correlation も Phase 5 Step 5 unit 12 で本実装へ差し替え済み
  // (`chapter5.ts`、依頼者 corpsec、新規ホスト corpsec-fusion 10.0.2.23、submit TA-0019。
  //  3指標の相関 = K04 の餌。successorTrace 非依存)。前提チェーンの1つ前は k03-old-habits / m12-defense のまま。
  defensePlaceholder({
    id: "k04-the-gambit",
    slot: "K04 THE GAMBIT",
    requiresMissionId: "m13-correlation",
    displayOrder: 52,
    timestamp: "07/28 09:00",
    // 防御戦クリア直後に main.ts がショック演出を流すため、Mission Clear 演出は出さない
    // (`docs/03`「K04 THE GAMBIT: ロキの罠と防御戦。終了後、数時間の時間跳躍」)。
    skipCompletionFx: true,
  }),
  // --- Chapter 6 INDEPENDENT ---
  terminalPlaceholder({
    id: "m14-web-incident",
    slot: "M14 WEB INCIDENT",
    requiresMissionId: "k04-the-gambit",
    displayOrder: 60,
    timestamp: "07/30 09:00",
  }),
  terminalPlaceholder({
    id: "m15-privilege-ii",
    slot: "M15 PRIVILEGE II",
    requiresMissionId: "m14-web-incident",
    displayOrder: 61,
    timestamp: "07/31 09:00",
  }),
  terminalPlaceholder({
    id: "m16-forensics",
    slot: "M16 FORENSICS",
    requiresMissionId: "m15-privilege-ii",
    displayOrder: 62,
    timestamp: "08/01 09:00",
  }),
  terminalPlaceholder({
    id: "c03-aftermath",
    slot: "C03 AFTERMATH",
    requiresMissionId: "m16-forensics",
    displayOrder: 63,
    timestamp: "08/02 09:00",
  }),
  // --- Chapter 7 CHECKMATE ---
  terminalPlaceholder({
    id: "c04-temp-alliance",
    slot: "C04 TEMPORARY ALLIANCE",
    requiresMissionId: "c03-aftermath",
    displayOrder: 70,
    timestamp: "08/03 09:00",
  }),
  // (G_KEY = gig-final-handoff ほか / FINAL LOKI'S GAMBIT = final-showdown は既存ミッション)
];
