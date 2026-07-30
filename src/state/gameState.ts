import { KNOWN_HOST_IPS } from "../fs/hosts";

/**
 * true endの「上級者フラグ」。個別行動に対する離散的なフラグとして管理する
 * (design memo「バイトモード」参照、常時稼働の警戒度メーターは既定方針として不採用)。
 * 2026-07-27、フェーズ1.5にて型のみ新設。実際に立てる処理はフェーズ2.5以降で実装する。
 */
export interface AdvancedPlayerFlags {
  /** 侵入後に痕跡を消す行動を取ったか(ログ削除・履歴クリア等)。
   *  2026-07-28時点、これを立てるコマンド(rm・履歴クリア等)は未実装のため常にfalse
   *  (将来そのコマンドを追加する際に配線する想定、design memo参照)。 */
  coveredTracks: boolean;
  /** 「今この瞬間」静かに立ち回れているかのライブスナップショット(検知ゲージ<40)。
   *  攻撃コマンド実行のたびに上書きされるため、エンディング判定のような「達成できたか」の
   *  判定には向かない(2026-07-28、advisor指摘)。そちらは`demonstratedQuietApproach`を使う。 */
  quietApproach: boolean;
  /** ミッションに必須ではない探索(隠しファイルの発見等)を行ったか。 */
  exploredOptional: boolean;
  /** スキャン等を強引に行わず、静かで検知されにくいやり方を選んだことが一度でも確認できたか。
   *  quietApproachと異なり一度trueになったら戻らない(2026-07-28新設、trueEnd判定用)。 */
  demonstratedQuietApproach: boolean;
}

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
 * - 副作用としてadvancedPlayerFlags.quietApproachを「今、静かに立ち回れているか」の
 *   スナップショットとして更新する(design memo98行目「検知ゲージの逆」の定義通り)。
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
  gameState.data.advancedPlayerFlags.quietApproach = gauge.level < 40;
  if (gauge.level < 40) gameState.data.advancedPlayerFlags.demonstratedQuietApproach = true;
  if (gauge.level >= 80) return "alert";
  if (gauge.level >= 55) return "warning";
  return "none";
}

/** 時間経過による検知ゲージの自然減衰(main.tsのタイマーから定期的に呼ばれる)。 */
export function decayDetectionGauge(gameState: GameState, amount: number): void {
  const gauge = gameState.data.detectionGauge;
  gauge.level = Math.max(0, gauge.level - amount);
  gameState.data.advancedPlayerFlags.quietApproach = gauge.level < 40;
}

/** 防御パート(ボス1〜3)のクリア状況。design memo「3つのボス戦への割り当て」参照。 */
export interface DefenseScenarioProgress {
  bossesCleared: string[];
}

/** バイト連鎖ミッション(7段階)の進行度。design memo「バイト連鎖ミッションの段階設計」参照。 */
export interface BaitChainProgress {
  /** 0 = 未着手。1〜7が各段階の完了を表す。 */
  currentStage: number;
  /** 段階の途中で降りた(以後の深入りをやめた)か。 */
  droppedOut: boolean;
}

/**
 * 3エンディングの分岐判定に使うフラグ。design memo「第4幕・クライマックス」参照。
 * badEndTriggeredは件数ではなくバイト連鎖の進行度(段階7の受注・完了)で判定する既定方針。
 */
export interface EndingFlags {
  trueEndKeyItemObtained: boolean;
  badEndTriggered: boolean;
}

/**
 * trueエンドに到達できる状態かどうかの判定(design memo「バイトモード」97行目〜)。
 * キーアイテム入手(裏バイト⑤、盲目的に運ばず中身を検めたプレイヤーのみ)に加え、
 * 「本物のハッカーらしい行動原理」を示す上級者フラグを最低1つ満たすことを条件にする
 * (2026-07-28新設、フェーズ7第1弾)。`coveredTracks`を立てるコマンドが未実装のため、
 * 実質`exploredOptional`/`demonstratedQuietApproach`のいずれかが条件になる。
 * ラスボス・エンディング分岐そのもの(次弾)からはまだ呼ばれていない。
 */
export function isTrueEndReachable(gameState: GameState): boolean {
  const { endingFlags, advancedPlayerFlags } = gameState.data;
  return (
    endingFlags.trueEndKeyItemObtained &&
    (advancedPlayerFlags.exploredOptional ||
      advancedPlayerFlags.demonstratedQuietApproach ||
      advancedPlayerFlags.coveredTracks)
  );
}

export interface GameStateData {
  version: number;
  advancedPlayerFlags: AdvancedPlayerFlags;
  detectionGauge: DetectionGaugeState;
  defenseScenarioProgress: DefenseScenarioProgress;
  baitChainProgress: BaitChainProgress;
  endingFlags: EndingFlags;
  /** ヘルプ・コマンドマニュアル画面を一度でも開いたか。 */
  helpSeen: boolean;
  /** ショック(記憶混濁)イベントが発生したか。trueになると全コンソールでパーツ選択への
   *  復帰を封じる(フェーズ2、design memo「記憶喪失(ショック)の演出案」参照)。 */
  shockOccurred: boolean;
  /** ミッションメールの本文やcat結果など、画面に一度でも表示されたホストIP(2026-07-31新設、
   *  「ターゲット」タブ用)。KNOWN_HOST_IPSは元々全ホスト常時表示だったが、これにより
   *  「実際にゲーム内で見せた分だけ」を段階的に候補として出せるようになる。 */
  discoveredIps: string[];
  /** submitの正解・おとり候補のうち、画面に一度でも表示されたもの(2026-07-31新設、
   *  ユーザー要望: パーツ選択モードでのsubmitを自由入力ではなく選択式にする)。
   *  discoveredIpsと同じ考え方だが、候補の母集団がホスト一覧のような固定リストではなく
   *  ミッションごとに異なる(`MissionSubmitConfig.answer`/`decoys`)ため、terminal.ts側で
   *  「submit設定を持つ全ミッションの候補」を都度計算してこちらへ渡す形になる(受注中に
   *  絞らない: 他ミッションと共有するホスト・ディレクトリを先に覗いて偶然目にすることが
   *  あるため、advisor指摘2026-07-31)。表示側(`submit`コマンドのスロット)は受注中・
   *  未完了のミッションのみに絞るため、未受注のチップが先に出ることはない。 */
  discoveredAnswers: string[];
}

const CURRENT_VERSION = 1;

export function createInitialGameStateData(): GameStateData {
  return {
    version: CURRENT_VERSION,
    advancedPlayerFlags: {
      coveredTracks: false,
      quietApproach: false,
      exploredOptional: false,
      demonstratedQuietApproach: false,
    },
    detectionGauge: { level: 0, scansByTarget: {} },
    defenseScenarioProgress: { bossesCleared: [] },
    baitChainProgress: { currentStage: 0, droppedOut: false },
    endingFlags: { trueEndKeyItemObtained: false, badEndTriggered: false },
    helpSeen: false,
    shockOccurred: false,
    discoveredIps: [],
    discoveredAnswers: [],
  };
}

/**
 * 画面に出力された1行のテキストを見て、その中にKNOWN_HOST_IPSのIPが含まれていれば
 * 「発見済み」として記録する(2026-07-31新設)。ミッションメールの本文・catで開いたファイル・
 * nmap/curl等のコマンド出力など、印字経路を問わず呼び出し元(terminal.ts)で一括して使う想定。
 */
export function recordDiscoveredIps(gameState: GameState, text: string): void {
  for (const ip of KNOWN_HOST_IPS) {
    if (text.includes(ip) && !gameState.data.discoveredIps.includes(ip)) {
      gameState.data.discoveredIps.push(ip);
    }
  }
}

/**
 * 画面に出力された1行のテキストを見て、渡された候補群(現在受注中・未完了のミッションの
 * `submit.answer`/`submit.decoys`)のいずれかが含まれていれば「発見済み」として記録する
 * (2026-07-31新設)。大文字小文字は区別しない(例: 台帳データ上は"T.Abara"と表示されるが
 * 提出値は"t.abara"のように、表示形と正解の完全一致文字列とで大小文字だけが異なるケースが
 * あるため。正解判定自体の大小文字区別は`MissionManager.submit`側の`===`比較のまま変えない
 * ——「見た情報」の判定と「提出として合っているか」の判定は別物として扱う)。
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
 * ゲーム全体の新規状態(上級者フラグ・検知ゲージ・防御シナリオ進行度・バイト連鎖進行度・
 * エンディング分岐フラグ・ヘルプ既読状態)を一箇所に集約する。
 *
 * 既存のSessionState・MissionManager・BankManager・ChatManager・NewsManager・
 * TrainingManagerは個々の責務を保持したまま`main.ts`側で別途インスタンス化されており、
 * ここには含めていない。理由: これらは現状「静的な提示テキスト」と「動的な進捗フラグ」が
 * 未分離のため、含めた完全なセーブ/ロードはフェーズ6(セーブUI本実装)で扱う
 * (design memo「セーブ・ニューゲーム」の実装ガイドライン参照)。
 * このクラスの目的は、今後追加する新規状態が既存マネージャー群のように散らばらず、
 * 最初から一本化された置き場所を持つようにすること(2026-07-27、advisor指摘)。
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
    // 開発中は非互換セーブをクラッシュさせず新規扱いで作り直す(design memo方針)。
    if (data.version !== CURRENT_VERSION) return new GameState();
    return new GameState(data);
  }
}
