import { HOST_SSH_PASSWORDS, KNOWN_HOST_IPS } from "../fs/hosts";

/**
 * 入力支援の状態(設計資料v2 `docs/08` `docs/10`)。ショック(物語イベント)とは独立して管理する。
 * - guided:      ほぼ完成したコマンド候補を提示する。
 * - independent: command / option / target をタップで自分で組み立てる(手打ち強制ではない)。
 * 実際のUI切り替え(ConsoleBaseのモード)への配線はPhase 3で行う。ここでは状態のみ持つ。
 */
export type AssistanceMode = "guided" | "independent";

/**
 * 到達しているルート(設計資料v2 `docs/10`)。
 * - CONTRACTORはAEGIS Final前に確定する(G_KEY完遂の瞬間)。
 * - true / successor はAEGIS Final中のプレイヤーの能動的行動で確定する(知識 != 選択)。
 * Final中の分岐判定・遷移はPhase 5で実装する。ここでは状態の器のみ。
 */
export type RouteLock = "none" | "normal" | "successor" | "true" | "contractor";

/**
 * 「仕事が全部片付いたら行きたい場所」の選択(`docs/06` / `docs/14` Jack 1.10 / 1.11)。
 * Ch6 で m15-privilege-ii 正式完了後に一度だけ Jack との CHAT で選ぶ。Current Run の状態で、
 * Run 完了時に `MetaProgress.RunSummary.afterWorkDestination` へ実値をコピーする。
 */
export type AfterWorkDestination = "pub" | "coast" | "sleep";

/**
 * True End の4つの知識条件(設計資料v2 `docs/07`)。目的外の能動探索で、証拠内容を実際に
 * 観測(cat以外のviewerでも可)したときだけ立つ。Phase 4で `observeEvidence()`
 * (`src/state/evidence.ts`、`ctx.printContent` 経由)から配線済み。
 * これが揃っても自動でTrueにはならない(`docs/09`)。Final中の能動的な境界越えが必要。
 */
export interface TrueEvidence {
  residual: boolean;
  control: boolean;
  bridge: boolean;
  window: boolean;
}

/**
 * Successor Route の必須Trace(設計資料v2 `docs/05`)。収集スコア制ではなく、すべて必要な技術要素。
 * 1つでも欠ければ物理的位置を解決できない。
 * - fingerprint / infrastructure / timingPattern … 本編ミッション中に `trace <トークン>` で控える
 *   (M10 / M11 / K03。`src/state/successorTrace.ts`)。
 * - liveTraceResolved … AEGIS Final で `trace` を実行し、上記3要素を組み合わせて実時間TRACEを
 *   完遂したときに立つ(= `docs/05` の4番目「Final Live Trace」そのもの)。ミッション中には立たない。
 */
export interface SuccessorTrace {
  fingerprint: boolean;
  infrastructure: boolean;
  timingPattern: boolean;
  liveTraceResolved: boolean;
}

/**
 * AEGIS Final の True Escape 段取り(設計資料v2 `docs/07` Final Escape)。
 * `trueEvidence` 4条件を「知って」いても、Final 中にこの手順を能動的に踏まないと
 * hidden target `HOST` は現れない(知識 != 選択)。
 * - boundaryObserved … `probe p960-ctrl` で session LIVE / sync ACTIVE / boundary SHARED を観測した。
 * - stagedComponents … `stage <component>` で配置済みの正規同期コンポーネント(`telemetry-agent` /
 *   `state-sync`)。両方揃って初めて「次の sync で境界を跨ぐ」状態になる(魔法の1コマンドにしない)。
 * - hostRevealed … 両コンポーネント配置後にもう一度 `probe` して、状態が boundary を跨ぎ
 *   `HOST` が出現したのを確認した。ここまで来て `connect HOST` が通る。
 */
export interface FinalEscapeState {
  boundaryObserved: boolean;
  stagedComponents: string[];
  hostRevealed: boolean;
}

/**
 * Gareth chain の状態(設計資料v2 `docs/13`)。
 * - active:         Garethの案件を継続してこなしている。
 * - arrest_pending: 2回連続でスルーした。数ミッション後にNEWSで摘発 → OFFLINE。
 * - final_offer:    AEGIS Final直前、G_KEYの誘いが来ている。
 * - contractor:     G_KEY完遂 = CONTRACTOR route lock。
 * 状態遷移(2回連続スルー判定・前金演出・OFFLINE化)はPhase 5で実装する。
 */
export type GarethChainStatus =
  | "inactive"
  | "active"
  | "arrest_pending"
  | "arrested"
  | "final_offer"
  | "contractor";

/**
 * 攻撃パートの検知ゲージ(design memo290「速度 vs 検知回避」)。
 * 2026-07-28、フェーズ2.5で仕様確定・実装(design memo「検知ゲージの仕様確定」参照)。
 */
export interface DetectionGaugeState {
  /** 0〜100。0=未検知、100到達で以後のnmap/hydraが拒否される(減衰で回復する)。 */
  level: number;
  /** 対象(IP)ごとの累積攻撃コマンド実行回数。執拗な再攻撃ほど加算量が跳ね上がる。
   *  levelと違い減衰しない(「この相手には一度目をつけられた」を表す永続カウンタ)。 */
  scansByTarget: Record<string, number>;
}

/** 検知ゲージ操作の結果、呼び出し側がプレイヤーに伝えるべき段階。 */
export type DetectionEvent = "none" | "warning" | "alert" | "blocked";

/**
 * nmap/hydra等、検知ゲージを上げる攻撃コマンドの実行前に呼ぶ。
 * - 対象(target、通常はIP)ごとの累積実行回数に応じて加算量が増える
 *   (1回目はbaseAmountのみ、n回目はbaseAmount + (n-1)*escalation)。
 * - 呼び出し時点で既にlevelが100の場合は加算せず"blocked"を返す
 *   (呼び出し側はコマンドの実行自体を検知拒否として打ち切ること)。
 * - このコールでlevelが100に達した場合はまだ実行を許可し、"alert"を返す
 *   (今回は間に合ったが次はない、という猶予を持たせるため)。
 */
export function registerDetectionEvent(
  gameState: GameState,
  target: string,
  baseAmount: number,
  escalation: number,
): DetectionEvent {
  const gauge = gameState.data.detectionGauge;
  if (gauge.level >= 100) return "blocked";
  const count = (gauge.scansByTarget[target] ?? 0) + 1;
  gauge.scansByTarget[target] = count;
  gauge.level = Math.min(100, gauge.level + baseAmount + (count - 1) * escalation);
  if (gauge.level >= 80) return "alert";
  if (gauge.level >= 55) return "warning";
  return "none";
}

/** 時間経過による検知ゲージの自然減衰(main.tsのタイマーから定期的に呼ばれる)。 */
export function decayDetectionGauge(gameState: GameState, amount: number): void {
  const gauge = gameState.data.detectionGauge;
  gauge.level = Math.max(0, gauge.level - amount);
}

/** 防御パート(ボス1〜3)のクリア状況。design memo「3つのボス戦への割り当て」参照。 */
export interface DefenseScenarioProgress {
  bossesCleared: string[];
}

export interface GameStateData {
  version: number;
  /** NEW GAME 時にプレイヤーが入力した識別名(`docs/06` player name、`docs/15` item 12)。
   *  空文字なら未設定 = 各所の既定表記(M13 の「外部協力者」など)をそのまま使う。
   *  周回をまたぐ保存は `MetaProgress.RunSummary.playerName` 側で行う。 */
  playerName: string;
  /** 入力支援の状態(Phase 3でUIへ配線)。 */
  assistanceMode: AssistanceMode;
  /** 到達ルート。AEGIS Final中の能動的行動で true / successor が入る(Phase 5)。 */
  routeLock: RouteLock;
  /** True End の4知識条件(`observeEvidence()` が `ctx.printContent` 経由で立てる)。 */
  trueEvidence: TrueEvidence;
  /** Successor の必須Trace(Phase 5で本編ミッション中に立てる)。 */
  successorTrace: SuccessorTrace;
  /** AEGIS Final の True Escape 段取り(`docs/07`)。Final 開始まで既定値のまま。 */
  finalEscape: FinalEscapeState;
  /** Gareth chain の状態(Phase 5で遷移を実装)。 */
  garethChainStatus: GarethChainStatus;
  /** Garethの案件を連続でスルーした回数(累積ではなく連続。案件クリアで0へ戻す)。 */
  garethConsecutiveSkips: number;
  detectionGauge: DetectionGaugeState;
  defenseScenarioProgress: DefenseScenarioProgress;
  /** ヘルプ・コマンドマニュアル画面を一度でも開いたか。 */
  helpSeen: boolean;
  /** ショック(記憶混濁)イベントが発生したか。v2では物語イベントとして扱い、入力方式の
   *  恒久ロックには直結させない(Phase 3で `assistanceMode` を分離)。 */
  shockOccurred: boolean;
  /** ミッションメールの本文やcat結果など、画面に一度でも表示されたホストIP(2026-07-31新設、
   *  「ターゲット」タブ用)。 */
  discoveredIps: string[];
  /** submitの正解・おとり候補のうち、画面に一度でも表示されたもの(2026-07-31新設)。
   *  パーツ選択モードでのsubmitを選択式にするための候補。 */
  discoveredAnswers: string[];
  /** ホストのSSHパスワードのうち、画面(cat結果 / `mail` コマンド出力 / MAIL本文)に一度でも
   *  表示されたもの。狭い画面(スマホ幅)や independent で `ssh` / `su` のパスワード入力を
   *  手打ちさせず、タップで選ばせるための候補。**まだプレイヤーが見ていない値は入れない**
   *  (`recordDiscoveredCredentials`。`discoveredAnswers` とは責務を分ける —
   *  `MindTheGap1` があちらに載るのは「たまたま onboarding の decoy だから」でしかない)。 */
  discoveredCredentials: string[];
  /** 画面やメールで `user@IP` の形で目にしたSSHの接続先(`ssh` のパーツ選択の候補、2026-12-26新設)。
   *  ログイン名はホストごとに違うため、IPだけから組み立てず、実際に見た表記を使う。 */
  discoveredSshTargets: string[];
  /** Successor 必須Traceの「観測済み」だが「まだ記録していない」手がかりトークン(2026-09-06新設、
   *  Phase 5 unit 7)。`observeTrace()`(`src/state/successorTrace.ts`、`ctx.printContent` 経由)が
   *  マーカー行を見たときに載せる。プレイヤーが `trace <トークン>` で控えて初めて
   *  `successorTrace` の該当 bool が立つ(観測 != 記録。`docs/05` `docs/09`)。 */
  observedTraceArtifacts: string[];
  /** 「仕事が片付いたら行きたい場所」の選択。Ch6 の Jack CHAT で一度だけ選ぶ。未選択なら null
   *  (2026-09-07新設、`docs/14` Jack 1.10 / 1.11)。 */
  afterWorkDestination: AfterWorkDestination | null;
}

const CURRENT_VERSION = 2;

export function createInitialGameStateData(): GameStateData {
  return {
    version: CURRENT_VERSION,
    playerName: "",
    assistanceMode: "guided",
    routeLock: "none",
    trueEvidence: { residual: false, control: false, bridge: false, window: false },
    successorTrace: {
      fingerprint: false,
      infrastructure: false,
      timingPattern: false,
      liveTraceResolved: false,
    },
    finalEscape: { boundaryObserved: false, stagedComponents: [], hostRevealed: false },
    garethChainStatus: "inactive",
    garethConsecutiveSkips: 0,
    detectionGauge: { level: 0, scansByTarget: {} },
    defenseScenarioProgress: { bossesCleared: [] },
    helpSeen: false,
    shockOccurred: false,
    discoveredIps: [],
    discoveredAnswers: [],
    discoveredCredentials: [],
    discoveredSshTargets: [],
    observedTraceArtifacts: [],
    afterWorkDestination: null,
  };
}

/**
 * ラスボス勝利時点で到達したエンディングを判定する(2026-09-06、旧 `isTrueEndReachable()` を置換)。
 * 設計資料v2 `docs/10`「Final優先」に沿う:
 *   CONTRACTOR (Final前に確定済み) > TRUE (能動的境界越え) > SUCCESSOR (物理トレース完遂) > NORMAL
 * `trueEvidence` / `successorTrace` が揃っていても、Final中に対応する行動を取って `routeLock` が
 * 立たない限り NORMAL になる(知識 != 選択、`docs/09` `docs/10`)。
 * `routeLock` を立てる遷移そのものはPhase 5で実装する。
 */
export function resolveEnding(gameState: GameState): Exclude<RouteLock, "none"> {
  const d = gameState.data;
  if (d.garethChainStatus === "contractor") return "contractor";
  if (d.routeLock === "true") return "true";
  if (d.routeLock === "successor") return "successor";
  return "normal";
}

/**
 * 画面に出力された1行のテキストを見て、その中にKNOWN_HOST_IPSのIPが含まれていれば
 * 「発見済み」として記録する(2026-07-31新設)。
 */
export function recordDiscoveredIps(gameState: GameState, text: string): void {
  for (const ip of KNOWN_HOST_IPS) {
    if (text.includes(ip) && !gameState.data.discoveredIps.includes(ip)) {
      gameState.data.discoveredIps.push(ip);
    }
  }
  for (const [target, ip] of text.matchAll(/[A-Za-z_][\w.-]*@(\d{1,3}(?:\.\d{1,3}){3})(?!\d)/g)) {
    if (KNOWN_HOST_IPS.includes(ip) && !gameState.data.discoveredSshTargets.includes(target)) {
      gameState.data.discoveredSshTargets.push(target);
    }
  }
}

/**
 * 画面に出力された1行のテキストを見て、渡された候補群(現在受注中・未完了のミッションの
 * `submit.answer`/`submit.decoys`)のいずれかが含まれていれば「発見済み」として記録する
 * (2026-07-31新設)。大文字小文字は区別しない。
 */
export function recordDiscoveredAnswers(gameState: GameState, text: string, candidates: string[]): void {
  const lowerText = text.toLowerCase();
  for (const candidate of candidates) {
    if (lowerText.includes(candidate.toLowerCase()) && !gameState.data.discoveredAnswers.includes(candidate)) {
      gameState.data.discoveredAnswers.push(candidate);
    }
  }
}

/**
 * 画面に出力された1行のテキストを見て、その中にホストのSSHパスワード(`HOST_SSH_PASSWORDS`)が
 * そのまま含まれていれば「確認済みの認証情報」として記録する。cat結果・`mail` コマンド出力・
 * 依頼メール本文の表示など、**プレイヤーが実際に目にした行**に対してだけ呼ぶこと
 * (全ホストの正解パスワードを無条件に候補へ出すのは禁止。`docs` の探索原則)。
 * 大文字小文字は区別する(パスワードは完全一致で扱うため)。
 */
export function recordDiscoveredCredentials(gameState: GameState, text: string): void {
  for (const cred of HOST_SSH_PASSWORDS) {
    if (text.includes(cred) && !gameState.data.discoveredCredentials.includes(cred)) {
      gameState.data.discoveredCredentials.push(cred);
    }
  }
}

/**
 * ゲーム内の1プレイ分(Current Run)の状態を集約する。NEW GAMEでリセットされる。
 * 周回をまたいで残る情報(過去のエンディング・重要選択など)は `MetaProgress`
 * (`src/state/metaProgress.ts`)に分離しており、ここには含めない(設計資料v2 `docs/06` `docs/10`)。
 *
 * 既存のSessionState・MissionManager・BankManager・ChatManager・NewsManager・
 * TrainingManagerは個々の責務を保持したまま`main.ts`側で別途インスタンス化されており、
 * ここには含めていない。これらを横断する保存/復元は `src/state/saveManager.ts`
 * (各マネージャの `snapshot*` / `restore*` を束ねる)が担う(2026-09-07 実装済み)。
 */
export class GameState {
  data: GameStateData;

  constructor(data: GameStateData = createInitialGameStateData()) {
    this.data = data;
  }

  toJSON(): GameStateData {
    return this.data;
  }

  static fromJSON(data: GameStateData): GameState {
    // 開発中は非互換セーブをクラッシュさせず新規扱いで作り直す(v2 `docs/11` 方針)。
    if (data.version !== CURRENT_VERSION) return new GameState();
    // この機能より前の同バージョンのセーブには afterWorkDestination が無い。null で補う。
    if (data.afterWorkDestination === undefined) data.afterWorkDestination = null;
    // 同上、スマホ認証情報ピッカー導入前のセーブには discoveredCredentials が無い。空配列で補う
    // (データ構造は変わらないため version は上げない。プレイヤーは再度画面で見れば埋め直せる)。
    if (data.discoveredCredentials === undefined) data.discoveredCredentials = [];
    // 接続先(user@IP)の記録を始める前のセーブも同様(依頼メールを開き直せば埋まる)。
    if (data.discoveredSshTargets === undefined) data.discoveredSshTargets = [];
    return new GameState(data);
  }
}
