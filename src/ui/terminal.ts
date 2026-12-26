import { COMMANDS } from "../commands";
import { dirNames, fileNames } from "../commands/basic";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { Mission, MissionManager } from "../missions/missionManager";
import { CommandContext, RequestLineOptions } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";
import { EvidenceId, observeEvidence } from "../state/evidence";
import { TraceId, observeTrace } from "../state/successorTrace";
import {
  GameState,
  recordDiscoveredAnswers,
  recordDiscoveredCredentials,
  recordDiscoveredIps,
} from "../state/gameState";
import { setInputValue } from "./autoGrow";
import { BuilderCommand, BuilderTargets } from "./commandBuilder";
import { ConsoleBase, ConsoleBaseElements, InputMode } from "./consoleBase";
import { isNarrowViewport } from "./viewport";
import { InsightNotificationView } from "./insightNotification";
import { StaticNoiseOverlay } from "./staticNoise";
import { ThoughtWindow } from "./thoughtWindow";
import { sleep } from "./typewriter";

/**
 * True Endの証拠を初めて観測したときに出す、主人公の一言(`docs/08` Insight Notification)。
 * TRUE ルートはプレイヤーがゲームから真相を盗むルートなので、Insight は攻略役・推理役に
 * ならない。証拠から一歩先へ踏み込む解釈は書かず、「見たものへの短い反応」だけに留める。
 */
export const INSIGHT_LINES: Record<EvidenceId, string> = {
  residual: "……71？",
  control: "pause、snapshot、resume。……時刻が同じだ。",
  bridge: "p960-ctrl。通常の経路じゃない。",
  window: "live intervention の間だけ……。",
};

/**
 * Successor 必須Traceの要素を初めて「観測」したときの主人公の一言(`docs/05` / `docs/15` T3)。
 * `INSIGHT_LINES` と同じ register: 見たものへの反応だけ。「trace」「fingerprint」等の
 * システム語は出さない。観測しただけでは記録されない(`trace <トークン>` が必要)。
 */
const TRACE_INSIGHT_LINES: Partial<Record<TraceId, string>> = {
  fingerprint: "この後始末の仕方——corpsec の三件と、同じ手だ。",
  infrastructure: "出口は毎回入れ替わってる。なのに、その一つ手前がずっと動いてない。",
  timingPattern: "壁の時計じゃない。回線を替えた——その瞬間から数えると、いつも同じ間隔だ。",
};

/**
 * K04 ショック(第1幕→第2幕の転換点)直後の主人公モノローグ。異常が起きた「事実」だけを
 * 置き、「何だったのか」はプレイヤーに残す。疲労・記憶などの自己解釈は言わせない。
 * `playShockSequence` がこの順で流す(最後の1行だけ error 表示)。
 */
export const SHOCK_MONOLOGUE_LINES = [
  "……防いだ。",
  "……何も持っていってない。",
  "……っ、頭が——",
] as const;

const BANNER = [
  "Loki's Gambit v0.1",
  "type `help` for a list of commands, `missions` to see your objectives.",
  "",
];

/** ミッション0限定、完全初心者向けの前置き(手打ちが使える画面向け)。
 *  個別コマンドの説明はステップごとに1つずつ出す(下記`ONBOARDING_STEPS`)。 */
const ONBOARDING_INTRO_LINES = [
  "",
  "----- はじめてのターミナル操作ガイド -----",
  "",
  "この黒い画面は「ターミナル」と呼ばれるもので、",
  "文字を打ち込んでコンピュータに指示を出すための画面です。",
  "マウスでのクリックの代わりに、キーボードで「コマンド」という命令文を",
  "1行ずつ入力し、Enterキーを押すことで実行します。",
  "",
  "画面の一番下にある入力欄の左側に表示されている",
  "  user@kali:~$",
  "のような文字列は「プロンプト」と呼ばれ、今のユーザー名・接続先・",
  "現在地(フォルダの場所)を表しています。何も操作しなくても表示されているだけなので、",
  "消したり気にしたりする必要はありません。",
  "",
  "コマンドは基本的に「コマンド名」と「対象(引数)」を半角スペースで区切って書きます。",
  "例えば `cat welcome.txt` なら、",
  "  cat         … ファイルの中身を表示する、というコマンド名",
  "  welcome.txt … 表示したいファイルの名前(引数)",
  "という意味になります。",
  "",
  "ここから先は、実際に1つずつコマンドを試しながら進めましょう。",
  "タイプミスをしても壊れるものは何もありませんので、何度でもやり直して大丈夫です。",
  "",
];

/** 同上、手打ち入力を使わない画面(スマホ幅など)向けの前置き。COMMAND BUILDER の使い方を教える。 */
const ONBOARDING_INTRO_LINES_PARTS = [
  "",
  "----- はじめてのターミナル操作ガイド -----",
  "",
  "この黒い画面は「ターミナル」と呼ばれるもので、",
  "コンピュータに「コマンド」という命令文を送って操作します。",
  "",
  "画面の下半分にある「COMMAND BUILDER」で、そのコマンドを組み立てます。",
  "  1. コマンドの一覧から名前を選ぶ",
  "  2. 続いて出てくる「対象」などの枠を、表示された候補から選んで埋める",
  "  3. 「実行」を押すと、その内容が1行のコマンドとして実行される",
  "文字入力は基本的に使いません。タップだけで進められます。",
  "画面に出たファイル名や IP を直接タップして、使えるコマンドを選ぶこともできます。",
  "",
  "画面上側の入力欄の左に出ている",
  "  user@kali:~$",
  "は「プロンプト」と呼ばれ、今のユーザー名・接続先・現在地を表しているだけです。",
  "気にする必要はありません。",
  "",
  "ここから先は、実際に1つずつコマンドを組み立てながら進めましょう。",
  "選び間違えても壊れるものは何もありませんので、何度でもやり直して大丈夫です。",
  "",
];

/** ミッション0の飛ばせるチュートリアルの1ステップ。前のステップの`command`を実際に実行するまで、次のステップの説明は出さない。 */
interface OnboardingStep {
  /** このステップの完了として待つコマンド名(小文字)。 */
  command: string;
  /** 指定した場合、そのモードで実行して初めて完了扱いにする(モードを実際に触らせるためのゲート)。
   *  手打ち/パーツを切り替えられない画面(スマホ幅 / independent)では無視される
   *  (`advanceOnboardingTutorial` が `canToggleMode()` で判定する)。 */
  requireMode?: InputMode;
  /** ステップ開始時に表示する説明(手打ちが使える画面向け)。 */
  intro: string[];
  /** ステップ開始時に表示する説明(手打ちを使わない画面向け。省略時は `intro` を使う)。 */
  introParts?: string[];
  /** requireModeを満たさないコマンドを実行した際に表示する軽いヒント(揶揄せず、もう一度促すだけ)。 */
  modeHint?: string[];
  /**
   * コマンド名が一致しても、これを追加の成否判定として使う(例: sshは実際に接続できたか)。
   * 省略時は「このコマンドの実行中にエラー出力(printError)が発生しなかったこと」を既定の判定に使う。
   * これにより、コマンド名だけが一致して実際には失敗している(接続失敗・タイプミス等)のに
   * チュートリアルの解説だけが先に進んでしまう「状況と解説の乖離」を防ぐ。
   */
  verify?: (ctx: CommandContext) => boolean;
  /** verify(または既定のエラー判定)を満たさなかった際に表示するヒント。 */
  failureHint?: string[];
}

const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    command: "ssh",
    intro: [
      "① まずは「手打ち」モード(今表示されているモード)のまま、キーボードで直接コマンドを打ってみましょう。",
      "依頼のサーバーに接続します。次を入力してEnterを押してください:",
      "  ssh user@10.0.2.50",
      "(実行するとパスワードを聞かれます。分からなければ `mail` コマンドで依頼メールの本文を確認してください。",
      " 画面には何も表示されませんが、盗み見防止の仕様なので、そのまま打ち切ってEnterで大丈夫です。)",
    ],
    introParts: [
      "① まずは依頼のサーバーに接続します。",
      "一覧から ssh を選び、「接続先」に user@10.0.2.50 を選んで「実行」を押してください。",
      "接続にはパスワードが必要です。依頼メールを開いて本文を読んでおくと(MAIL 画面、または ssh の前に mail コマンドを実行)、",
      "パスワードの入力画面でその値をタップで選べるようになります。",
    ],
    // コマンド名が"ssh"でも、パスワード違い等で接続に失敗していることがある。
    // 実際に接続できた(セッションがリモートホストへ切り替わった)ことまで確認してから次へ進める。
    verify: (ctx) => ctx.session.isRemote,
    failureHint: [
      "まだ接続できていないようです。パスワードや接続先が合っているか確認して、",
      "もう一度 ssh user@10.0.2.50 で接続してみてください。",
    ],
  },
  {
    command: "ls",
    requireMode: "parts",
    intro: [
      "② ログインできましたね。今度は「パーツ選択」モードを試してみましょう。",
      "画面下にある「パーツ選択」ボタンをタップすると、キーボードなしでコマンドを組み立てられます。",
      "切り替えたら ls を選び、「実行」ボタンを押してみてください(引数は不要です)。",
    ],
    introParts: [
      "② ログインできましたね。次は、今いる場所にあるファイルとフォルダを一覧表示します。",
      "一覧から ls を選び、そのまま「実行」を押してください(対象の指定は不要です)。",
    ],
    modeHint: [
      "ls は実行できましたが、今回は「パーツ選択」モードで試してみてほしいところです。",
      "画面下の「パーツ選択」ボタンをタップしてから、もう一度試してみてください。",
    ],
  },
  {
    command: "cd",
    intro: [
      "③ 両方のモードを体験できましたね。ここから先はお好きなモードで進めて大丈夫です。",
      "続けて cd でフォルダを移動してみましょう。config フォルダに入ってみてください:",
      "  cd config",
    ],
    introParts: [
      "③ 次は cd でフォルダを移動します。",
      "一覧から cd を選び、対象に config を選んで「実行」を押してください。",
    ],
    failureHint: [
      "移動できなかったようです。今いる場所に config フォルダがあるか ls で確認してから、",
      "もう一度 cd で config を指定してみてください。",
    ],
  },
  {
    command: "cat",
    intro: ["④ 移動できましたね。次は cat でファイルの中身を見てみましょう:", "  cat site.conf"],
    introParts: [
      "④ 移動できましたね。次は cat でファイルの中身を見ます。",
      "一覧から cat を選び、対象に site.conf を選んで「実行」を押してください。",
    ],
    failureHint: [
      "ファイルを表示できなかったようです。ファイル名が合っているか ls で確認してから、",
      "もう一度 cat で site.conf を指定してみてください。",
    ],
  },
  {
    command: "submit",
    intro: [
      "⑤ 設定ファイルの中身に、気になるところが見つかったはずです。",
      "見つけた値を submit で報告してみましょう:",
      "  submit <見つけた値>",
    ],
    introParts: [
      "⑤ 設定ファイルの中身に、気になる値が見つかったはずです。",
      "一覧から submit を選び、「解答」から見つけた値をタップして「実行」を押してください。",
    ],
    // submitの不正解時は、ミッション側の専用メッセージ(incorrectMessage)がすでにprintErrorで
    // 表示されるため、ここで重ねて汎用ヒントを出す必要はない(既定のエラー判定のみで十分)。
  },
];

/** 結果が出てから次の案内を出すまでの間。続けて出すと結果が案内に埋もれる。 */
const GUIDE_DELAY_MS = 900;

/** スマホ幅の一覧で先頭に出すコマンド。調査の流れ(見る → 移動 → 読む → 探す → 接続 → 報告)の順。 */
const PRIMARY_COMMANDS = ["ls", "cd", "cat", "grep", "ssh", "exit", "sudo", "submit", "mail", "missions"];

export interface TerminalUiExtras
  extends Omit<ConsoleBaseElements, "screenEl" | "inputEl" | "promptEl"> {
  shortcutsEl: HTMLElement;
}

interface TerminalElements extends ConsoleBaseElements {
  shortcutsEl: HTMLElement;
}

export class Terminal extends ConsoleBase<TerminalElements> {
  private readonly session: SessionState;
  private readonly missions: MissionManager;
  private readonly chat: ChatManager;
  private readonly bank: BankManager;
  private readonly ctx: CommandContext;
  private readonly thoughts?: ThoughtWindow;
  private readonly staticNoise?: StaticNoiseOverlay;
  private readonly insight?: InsightNotificationView;

  private readonly history: string[] = [];
  private historyIndex = 0;

  private pendingResolve: ((value: string) => void) | null = null;
  /** タップ式の認証情報ピッカーが表示中の間だけセットされ、呼ぶと空文字で畳む。
   *  画面幅がPC側へまたいで手打ちが復活したとき(`onModeApplied`)に、ピッカー行が
   *  残ったまま入力欄だけ生き返る二重入力を防ぐために使う。 */
  private cancelPendingPick: (() => void) | null = null;
  /** ボタン式の確認(`requestChoice`)の応答待ちの間 true。画面幅変化で `applyMode` が
   *  入力欄を有効化しても、選択が済むまでは通常のコマンド入力をブロックし続ける。 */
  private inputHeldForChoice = false;

  private modeBeforePrompt: InputMode | null = null;
  /** ミッション0の飛ばせるチュートリアルの進行位置。nullは非進行中(未開始 or 完了・スキップ済み)。 */
  private tutorialStepIndex: number | null = null;
  /** 案内文の表示待ちか。この間の Ctrl+C は案内を捨てず、すぐに出す。 */
  private guidePending = false;
  /** 直近に`startMission`で開いたミッションID。同じミッションへの再開時は画面をクリアしない
   *  (2026-07-28新設)。nmap結果やsubmit前の作業ログなど、途中経過を消さないため。 */
  private lastMissionId: string | null = null;
  /** 直近のdispatch中にprintErrorが呼ばれたか(チュートリアルの既定の成否判定に使う)。 */
  private dispatchHadError = false;
  /**
   * パスワード入力中(readLineのmasked=true)はtrue。textarea化に伴い`type="password"`が
   * 使えなくなったため、実際の入力値はこの`maskedValue`に手動で積み上げ、画面上の
   * `inputEl.value`には同じ長さの伏字(•)だけを表示する。
   */
  private maskedInput = false;
  private maskedValue = "";

  constructor(
    screenEl: HTMLElement,
    inputEl: HTMLTextAreaElement,
    promptEl: HTMLElement,
    session: SessionState,
    missions: MissionManager,
    chat: ChatManager,
    bank: BankManager,
    ui: TerminalUiExtras,
    gameState?: GameState,
    onOpenHelp?: () => void,
    /** 内心モノローグ専用の別窓(2026-07-28新設、ユーザー要望)。渡された場合、ショック演出の
     *  独白はTERMINAL本体ではなくこちらに表示される。未指定時は演出自体をスキップせず、
     *  従来通りTERMINAL本体に出す(フォールバック)。
     *  (Phase 5 Step 2+3: ショック/ボス戦の起動は submit フラグ経由をやめたため、
     *   旧 onShockSequenceComplete / onBoss2SequenceComplete / onBoss3SequenceComplete
     *   コンストラクタ引数は撤去。ショック演出 `playShockSequence` は main.ts の K04 防御戦
     *   クリア onFinish から直接呼ぶ。) */
    thoughts?: ThoughtWindow,
    /** ショック演出で画面全体に一瞬走らせる砂嵐(TVノイズ)演出(2026-07-29新設、ユーザー要望)。
     *  未指定時は演出をスキップする(フォールバック)。 */
    staticNoise?: StaticNoiseOverlay,
    /** True Endの証拠を初めて観測したときの一言解釈を出す通知(2026-09-06新設、Phase 4)。
     *  未指定時は通知自体をスキップする(観測フラグ自体は立つ)。 */
    insight?: InsightNotificationView,
  ) {
    super({ ...ui, screenEl, inputEl, promptEl });
    this.session = session;
    this.missions = missions;
    this.chat = chat;
    this.bank = bank;
    this.thoughts = thoughts;
    this.staticNoise = staticNoise;
    this.insight = insight;

    this.ctx = {
      session: this.session,
      missions: this.missions,
      chat: this.chat,
      bank: this.bank,
      gameState,
      print: (line = "") => {
        this.print(line);
        this.scanLine(gameState, line);
      },
      printContent: (line = "") => {
        this.print(line);
        this.scanLine(gameState, line);
        // ファイル内容の行だけ、True Endの証拠観測(`docs/07` `docs/10`)を通す。
        // `echo` やエラーメッセージ(素の `print`)は対象外——判定はコマンド名ではなく
        // 「証拠内容が表示された」ことに紐づくが、ユーザーが打った文字列がそのまま
        // 画面に出ただけのものは「観測」に当たらない(`docs/10`、advisor plan check)。
        if (gameState) {
          const ev = observeEvidence(gameState, line);
          if (ev) this.insight?.show(INSIGHT_LINES[ev]);
          // Successor 必須Traceの要素(`docs/05`)。観測で Insight は出るが、記録は
          // `trace <トークン>` を打つまで立たない(観測 != 記録、`docs/15` T3)。
          const tr = observeTrace(gameState, line);
          const trLine = tr ? TRACE_INSIGHT_LINES[tr] : undefined;
          if (trLine) this.insight?.show(trLine);
        }
      },
      printError: (line: string) => {
        this.printError(line);
        this.scanLine(gameState, line);
      },
      clear: () => this.clearScreen(),
      requestLine: (promptText: string, opts?: RequestLineOptions) => this.readLine(promptText, !!opts?.mask),
      wait: (ms) => this.wait(ms),
      openHelp: onOpenHelp,
    };

    // 狭い画面(スマホ幅)では setInputModeIntent の中で parts に落とし込まれる。
    this.setInputModeIntent("typed", { silent: true });
  }

  /** TERMINALウィンドウのタップに、独白窓(ThoughtWindow)の文字送りのスキップを相乗りさせる
   *  (2026-07-28新設)。専用のスキップボタンを増やさない、という既存方針を独白窓にも適用する。 */
  skipThoughts(): void {
    this.thoughts?.skip();
  }

  /**
   * 第1幕→第2幕の転換点。独白に「頭が痛い」が唐突に割り込み、ほぼ同時に初回防御ボス戦
   * (ボス1)がトリガーされる(design memo「記憶喪失(ショック)の演出案」)。主人公はまだ
   * 自分を人間だと思い込んでいる段階なので、「頭痛」という身体感覚の申告は表向きの体験として
   * 自然に見える(裏では学習フェーズの強制終了、という二重底になっている)。
   * **独白は`ThoughtWindow`(もう一枚の端末画面)へ流す**(2026-07-28、ユーザー要望によりTERMINAL本体から分離)。
   * `thoughts`未指定時(呼び出し元が別窓を渡さなかった場合)はTERMINAL本体へフォールバックする。
   * 「頭が痛い」の直後、①画面のちらつき→②画面全体の砂嵐(TVノイズ)→③暗転、と3段階で
   * 信号が乱れていく様子を見せてから `onComplete` へ引き継ぐ(2026-07-29新設・強化、ユーザー要望)。
   * 学習フェーズが強制終了する=信号が乱れる、という比喩を画面全体の演出で表現する。
   *
   * Phase 5 Step 2+3: K04 THE GAMBIT の防御戦クリア直後に main.ts から呼ばれる
   * (`docs/03`「終了後、数時間の時間跳躍」)。`onComplete` で assistanceMode を independent へ、
   * CONTROL ログを出現させ、MAIL へ戻す。
   */
  async playShockSequence(onComplete: () => void): Promise<void> {
    this.thoughts?.clear();
    const line = (text: string, error = false) =>
      this.thoughts ? this.thoughts.playLine(text, { error }) : Promise.resolve(error ? this.printError(text) : this.print(text));
    await sleep(900);
    await line(SHOCK_MONOLOGUE_LINES[0]);
    await sleep(1100);
    await line(SHOCK_MONOLOGUE_LINES[1]);
    await sleep(1400);
    await line(SHOCK_MONOLOGUE_LINES[2], true);
    await sleep(700);
    this.thoughts?.hide();
    // 暗転しきった状態でonComplete(防御コンソールの起動)を呼び、その裏で切り替わった
    // 画面をrevealで滑らかに明かす(「暗転してからボス戦に突入する」という体感のため)。
    await this.staticNoise?.playShockTransition();
    onComplete();
    await this.staticNoise?.reveal();
  }

  // (Phase 5 Step 2+3: ボス2/ボス3 の導入モノローグ playBoss2Sequence / playBoss3Sequence は
  //  撤去。M08 INCIDENT RESPONSE / M12 DEFENSE は仮ミッション(kind: "defense")として
  //  汎用の防御コンソールフローに乗せた。導入モノローグの再配線は Step 5。)

  protected buildCommandSpecs(): BuilderCommand[] {
    return [...COMMANDS.values()].map((cmd) => ({
      name: cmd.name,
      summary: cmd.summary,
      usage: cmd.usage,
      category: cmd.category === "tool" ? "ツール" : "標準コマンド",
      primaryOrder: PRIMARY_COMMANDS.includes(cmd.name) ? PRIMARY_COMMANDS.indexOf(cmd.name) : undefined,
      slots: (
        // parts 未定義のコマンドは引数なしで実行するだけ(自由入力欄は出さない)。
        cmd.parts ?? [{ label: "引数(任意)", getChoices: () => [], optional: true }]
      ).map((slot) => ({
        label: slot.label,
        choices: slot.getChoices(this.ctx),
        allowFreeText: slot.allowFreeText,
        freeTextPlaceholder: slot.freeTextPlaceholder,
        optional: slot.optional,
        raw: slot.raw,
      })),
    }));
  }

  protected buildTargets(): BuilderTargets {
    const data = this.ctx.gameState?.data;
    const hidden = this.session.isHiddenRevealed("/" + this.session.vfs.resolvePath(".").join("/"));
    // 解答候補は submit コマンドの getChoices と同じ絞り込み(受注中・未完了・報告前のプール ∩ 発見済み)。
    const submitPool = new Set(
      this.missions.missions
        .filter((m) => m.accepted && !m.completed && !m.reportReady && m.submit)
        .flatMap((m) => [m.submit!.answer, ...(m.submit!.decoys ?? [])]),
    );
    return {
      ips: data?.discoveredIps ?? [],
      dirs: dirNames(this.ctx, hidden),
      files: fileNames(this.ctx, hidden),
      answers: (data?.discoveredAnswers ?? []).filter((v) => submitPool.has(v)),
      credentials: data?.discoveredCredentials ?? [],
    };
  }

  /**
   * submit設定を持つ全ミッションの正解・おとり候補を1つの配列にまとめる(2026-07-31新設)。
   * 画面出力のたびにこの候補群に対してスキャンする(`recordDiscoveredAnswers`)。
   * **受注中(accepted)に絞らない**: 各ミッションのホスト・ディレクトリは他のミッションと
   * 共有されていることが多く(例: tds-vaultの`vault/`配下にmanifest.txt/agent-brief.txt/
   * final-manifest.txtが並んでいる)、先のミッションを進めている最中に後のミッションの
   * 答えを`ls`/`cat`でたまたま目にすることがある。ここを受注中限定にすると、その後
   * 実際に該当ミッションを受けた時にはすでに画面で見ていたはずの値が候補に出ない
   * (advisor指摘、2026-07-31)。表示側(`submit`コマンドの`getChoices`)は引き続き
   * 受注中・未完了のミッションのみに絞っているため、この記録側を広げても未受注の
   * ミッションのチップが先に出てしまうことはない。 */
  private activeAnswerCandidates(): string[] {
    return this.missions.missions
      .filter((m) => m.submit)
      .flatMap((m) => [m.submit!.answer, ...(m.submit!.decoys ?? [])]);
  }

  /** 画面に出た1行を、発見済みIP・発見済み回答の記録に通す(`print`/`printContent`/`printError`共通)。 */
  private scanLine(gameState: GameState | undefined, line: string): void {
    if (!gameState) return;
    recordDiscoveredIps(gameState, line);
    recordDiscoveredAnswers(gameState, line, this.activeAnswerCandidates());
    // `cat` した設定ファイルや `mail` コマンドの本文にSSHパスワードが出ていたら、
    // スマホの認証情報ピッカーの候補として控える(未表示の値は入らない)。
    recordDiscoveredCredentials(gameState, line);
  }

  protected onModeApplied(mode: InputMode): void {
    // ショートカット行は入力欄が生きている(=手で打てる)モードでのみ表示する(typed)。
    this.el.shortcutsEl.classList.toggle("hidden", mode === "parts");
    // 画面幅がPC側へまたいで typed に戻された場合の後始末(回転やウィンドウ幅変更の途中で
    // タップ式プロンプトを保留していたとき、行だけ残って入力経路が二重にならないようにする)。
    if (mode === "typed" && this.cancelPendingPick) this.cancelPendingPick();
    // ボタン式の確認の応答待ちなら、モードが typed になっても入力欄は伏せたままにする。
    if (this.inputHeldForChoice) this.el.inputEl.disabled = true;
  }

  protected printError(line = ""): void {
    this.dispatchHadError = true;
    super.printError(line);
  }

  insertText(text: string): void {
    setInputValue(this.el.inputEl, text);
    this.focus();
  }

  simulateTab(): void {
    this.completeTab();
    // ボタンクリックはブラウザのネイティブな挙動でボタン自身にフォーカスを奪うため、
    // 補完後に明示的に入力欄へフォーカスを戻す(2026-07-28修正、shortcutBarのTABボタン経由)。
    this.focus();
  }

  /** パスワード待ちも含めて打ち切る。 */
  protected cancelRun(): void {
    if (!this.running) return;
    this.guidePending = false;
    this.pendingResolve = null;
    this.cancelPendingPick = null;
    this.maskedInput = false;
    this.maskedValue = "";
    if (this.modeBeforePrompt) {
      const restore = this.modeBeforePrompt;
      this.modeBeforePrompt = null;
      this.applyMode(restore, { silent: true });
    }
    super.cancelRun();
  }

  interrupt(): void {
    if (this.guidePending) {
      this.skipOutput();
      return;
    }
    // 処理中の Ctrl+C は、実機と同じくコマンドを打ち切ってプロンプトへ戻す。
    if (this.running && !this.pendingResolve && !this.cancelPendingPick) {
      this.print("^C");
      this.cancelRun();
      this.updatePromptLabel();
      this.focus();
      return;
    }
    this.newBlock();
    this.print(`${this.el.promptEl.textContent}${this.el.inputEl.value}`);
    this.print("^C");
    setInputValue(this.el.inputEl, "");
    this.maskedInput = false;
    this.maskedValue = "";
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      resolve("");
    }
    // simulateTab()と同様、ボタン(Ctrl+C)クリックでボタン自身に奪われたフォーカスを戻す。
    this.focus();
  }

  /**
   * `ctx.requestLine` の実体。現状の呼び出しは `ssh` / `su` のパスワード入力(masked)のみ。
   * `focusOnOpen`(既定true)をfalseにすると、開いた時点では入力欄へフォーカスしない
   * (スマホでソフトキーボードが不用意にせり上がるのを防ぐ用途。現在の呼び出し元は指定しない)。
   */
  private readLine(label: string, masked: boolean, focusOnOpen = true): Promise<string> {
    // 手打ちが使えない画面(スマホ幅 / independent)では、キーボードを開かせず、確認済みの
    // 認証情報をタップで選ばせる。パスワード用途(masked)以外でこの経路に来ることは無い
    // (y/n 確認は `requestChoice`、コマンド全文の手打ちはそもそも封じている)。
    if (!this.canToggleMode()) {
      return this.requestCredentialPick(label);
    }
    this.setPrompt(label);
    this.setPromptHidden(false);
    this.maskedInput = masked;
    this.maskedValue = "";
    setInputValue(this.el.inputEl, "");
    this.el.inputEl.disabled = false;
    if (this.mode === "parts") {
      this.modeBeforePrompt = "parts";
      this.applyMode("typed", { silent: true });
    }
    if (focusOnOpen) this.focus();
    return new Promise((resolve) => {
      this.pendingResolve = resolve;
    });
  }

  /**
   * `ssh` / `su` のパスワード入力を、手打ちなしで済ませるためのタップ式ピッカー。
   * これまでに画面で見た認証情報(`GameState.data.discoveredCredentials`)だけをチップで並べる。
   * まだ見ていない値は出さない。抜け道として「やめる」で空文字を返せるようにし、候補が空でも
   * `ssh` の3回リトライループに閉じ込められないようにする。
   *
   * ターミナル出力行(`.line`)としてその場に挿入する。COMMAND BUILDER 面には出さない ——
   * コマンドは `CommandBuilder.execute()` から `onExecute()`(= 非同期 `dispatch` を投げっぱなし)
   * → 直後に同期で `reset()`(ビルダー再描画)という順で走るため、ビルダー面へ描画したピッカーは
   * その `reset()` に上書きされて消えてしまう(実機確認)。
   */
  private requestCredentialPick(label: string): Promise<string> {
    this.setPrompt(label);
    this.maskedInput = false;
    this.maskedValue = "";
    const creds = this.ctx.gameState?.data.discoveredCredentials ?? [];

    const row = document.createElement("div");
    row.className = "line credential-pick";
    const heading = document.createElement("div");
    heading.className = "credential-pick__label";
    heading.textContent = label.trim();
    row.appendChild(heading);

    const chips = document.createElement("div");
    chips.className = "credential-pick__chips";
    row.appendChild(chips);

    return new Promise<string>((resolve) => {
      let settled = false;
      const finish = (value: string, echo: string): void => {
        if (settled) return;
        settled = true;
        this.cancelPendingPick = null;
        row.remove();
        this.print(echo);
        resolve(value);
      };
      // 画面幅がPC側へまたいで手打ちが復活したら、このピッカーは空文字で畳んで
      // ssh 側のリトライへ流す(次の readLine は通常の伏字入力になる)。
      this.cancelPendingPick = () => finish("", "");
      for (const cred of creds) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "cb-chip";
        chip.textContent = cred;
        // 画面に表示されるのは伏字ではなく値そのものだが、出しているのは「既に見た」情報だけ。
        chip.addEventListener("click", (e) => {
          e.stopPropagation();
          finish(cred, label);
        });
        chips.appendChild(chip);
      }
      if (creds.length === 0) {
        const empty = document.createElement("span");
        empty.className = "command-builder__target-empty";
        empty.textContent = "確認済みの認証情報がありません。依頼メールの本文を読むと、ここに出ます。";
        chips.appendChild(empty);
      }

      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "terminal-choice-btn credential-pick__cancel";
      cancel.textContent = "やめる";
      cancel.addEventListener("click", (e) => {
        e.stopPropagation();
        finish("", "^C");
      });
      row.appendChild(cancel);

      this.appendRow(row);
    });
  }

  /**
   * 手打ちを要求しない、ボタン式の確認プロンプト(チュートリアルの表示可否など)。
   * 選択が済むまで通常のコマンド入力はブロックする(入力欄 disabled、既存の y/n と同じ体感)。
   * ターミナルの出力行として自然に見えるよう、`.line` 行にボタンを並べる。
   */
  private requestChoice(options: { label: string; value: string }[]): Promise<string> {
    const row = document.createElement("div");
    row.className = "line terminal-choice-row";
    this.el.inputEl.disabled = true;
    this.inputHeldForChoice = true;
    return new Promise<string>((resolve) => {
      let settled = false;
      for (const opt of options) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "terminal-choice-btn";
        btn.textContent = opt.label;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (settled) return;
          settled = true;
          this.inputHeldForChoice = false;
          // 選んだ内容を入力の痕跡として1行残す(実際に打ち込んだように見せる)。
          this.print(`${this.el.promptEl.textContent ?? ""}${opt.label}`);
          row.remove();
          resolve(opt.value);
        });
        row.appendChild(btn);
      }
      this.appendRow(row);
    });
  }

  protected submitCurrentInput(): void {
    const value = this.maskedInput ? this.maskedValue : this.el.inputEl.value;
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      const label = this.el.promptEl.textContent ?? "";
      this.print(this.maskedInput ? label : `${label}${value}`);
      setInputValue(this.el.inputEl, "");
      this.maskedInput = false;
      this.maskedValue = "";
      this.el.inputEl.disabled = true;
      this.setPromptHidden(true);
      resolve(value);
      if (this.modeBeforePrompt) {
        const restore = this.modeBeforePrompt;
        this.modeBeforePrompt = null;
        this.applyMode(restore, { silent: true });
      }
      return;
    }

    setInputValue(this.el.inputEl, "");
    this.submitLine(value);
  }

  protected submitLine(value: string): void {
    if (this.running) return;
    this.printCommand(`${this.el.promptEl.textContent}${value}`);
    if (value.trim().length > 0) {
      this.history.push(value);
      this.historyIndex = this.history.length;
    }
    void this.dispatch(value);
  }

  private async dispatch(value: string): Promise<void> {
    this.beginRun();
    // どちらのモードでコマンドが発火されたかは、ここ(実行前)で記録しておく必要がある
    // (パスワード入力等でrunLine実行中に一時的にモードが切り替わることがあるため)。
    const modeAtDispatch = this.mode;
    this.dispatchHadError = false;
    try {
      await runLine(value, this.ctx);
      await this.showGuide(this.advanceOnboardingTutorial(value, modeAtDispatch));
    } finally {
      this.endRun();
      this.updatePromptLabel();
      if (this.mode !== "parts") {
        this.focus();
      }
    }
  }

  /** ミッション0のチュートリアル進行中、実行されたコマンドが現ステップの待ち条件を満たすか確認して進める。
   *  続けて表示する案内文を返す(無ければ空)。 */
  private advanceOnboardingTutorial(value: string, modeAtDispatch: InputMode): string[] {
    if (this.tutorialStepIndex === null) return [];
    const step = ONBOARDING_STEPS[this.tutorialStepIndex];
    if (!step) return [];
    const commandName = value.trim().split(/\s+/)[0]?.toLowerCase();
    if (commandName !== step.command) return [];
    // モード切り替えを要求するゲートは、実際に切り替えられる画面(guided かつ PC幅)でのみ働かせる。
    // 手打ちを使わせない画面(スマホ幅 / independent)では常に parts なので、この要求で詰まらせない。
    if (step.requireMode && this.canToggleMode() && modeAtDispatch !== step.requireMode) {
      return step.modeHint ?? [];
    }
    // コマンド名が一致しただけでは実際に成功したとは限らない(ssh接続失敗・タイプミス等)。
    // 実解説が先走って状況と乖離しないよう、実際に成功したことまで確認してから進める。
    const succeeded = step.verify ? step.verify(this.ctx) : !this.dispatchHadError;
    if (!succeeded) {
      return step.failureHint ?? [];
    }
    this.tutorialStepIndex += 1;
    const nextStep = ONBOARDING_STEPS[this.tutorialStepIndex];
    if (!nextStep) {
      this.tutorialStepIndex = null;
      return [];
    }
    return this.onboardingStepIntro(nextStep);
  }

  /** 結果を見る間を置いてから、案内を結果の下へ出す。結果は画面に残す。 */
  private async showGuide(lines: string[]): Promise<void> {
    if (lines.length === 0) return;
    this.guidePending = true;
    await this.wait(GUIDE_DELAY_MS);
    this.guidePending = false;
    this.continueBlock();
    this.print("");
    for (const line of lines) this.printGuide(line);
    this.print("");
  }

  /** チュートリアルの各ステップ説明を、いまの画面(手打ちが使えるか)に合わせて選ぶ。 */
  private onboardingStepIntro(step: OnboardingStep): string[] {
    return this.canToggleMode() ? step.intro : step.introParts ?? step.intro;
  }

  private updatePromptLabel(): void {
    this.setPrompt(this.session.prompt);
  }

  protected onKeyDown(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key.toLowerCase() === "c") {
      e.preventDefault();
      this.interrupt();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      this.submitCurrentInput();
      return;
    }
    if (this.maskedInput) {
      // パスワード入力中は、実際の値をmaskedValueに手動で積み上げ、画面には伏字(•)だけ表示する
      // (textarea化に伴いtype="password"のネイティブなマスキングが使えなくなったため)。
      if (e.key === "Backspace") {
        e.preventDefault();
        this.maskedValue = this.maskedValue.slice(0, -1);
        setInputValue(this.el.inputEl, "•".repeat(this.maskedValue.length));
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        this.maskedValue += e.key;
        setInputValue(this.el.inputEl, "•".repeat(this.maskedValue.length));
        return;
      }
      // Tab/矢印キー等はパスワード入力中は特に意味を持たせない(タブ補完・履歴移動を無効化)。
      // ただしpreventDefaultは必須: 呼ばなければTabがブラウザのネイティブなフォーカス移動として
      // 働き、下のショートカットボタン列にフォーカスが飛んでしまう(2026-07-28修正)。
      e.preventDefault();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      this.completeTab();
      return;
    }
    // モバイルのソフトキーボードには物理Tabキーが無いため、代わりに「スペースキーを
    // 連続で2回押す」とTab補完扱いにする(iOSの「スペース2回→句点」変換と同じ操作感)。
    // 直前の1文字がすでに末尾スペースの状態で、もう一度スペースが押されたことを
    // 「連続2回押し」とみなす(2026-07-28新設、ユーザー要望)。物理キーボードでTabが
    // 使えるデスクトップ幅では対象外にする(意図しない誤爆を避けるため)。
    if (
      e.key === " " &&
      this.isMobileViewport() &&
      this.el.inputEl.value.trim().length > 0 &&
      this.el.inputEl.value.endsWith(" ")
    ) {
      e.preventDefault();
      setInputValue(this.el.inputEl, this.el.inputEl.value.replace(/ +$/, ""));
      this.completeTab();
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      this.navigateHistory(-1);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      this.navigateHistory(1);
      return;
    }
  }

  /** ショートカットバー(TAB等)がCSS上隠れる幅と揃える(`viewport.ts` の共通ブレークポイント)。 */
  private isMobileViewport(): boolean {
    return isNarrowViewport();
  }

  private navigateHistory(direction: number): void {
    if (this.history.length === 0) return;
    this.historyIndex = Math.min(Math.max(this.historyIndex + direction, 0), this.history.length);
    setInputValue(this.el.inputEl, this.history[this.historyIndex] ?? "");
  }

  private completeTab(): void {
    const value = this.el.inputEl.value;
    const hasSpace = value.includes(" ");
    if (!hasSpace) {
      const matches = [...COMMANDS.keys()].filter((name) => name.startsWith(value)).sort();
      this.applyCompletion(value, matches);
      return;
    }
    const parts = value.split(" ");
    const last = parts[parts.length - 1];
    const listing = this.session.vfs.list(".");
    const names = listing.ok ? listing.entries.map((n) => n.name) : [];
    const matches = names.filter((name) => name.startsWith(last)).sort();
    if (matches.length === 1) {
      parts[parts.length - 1] = matches[0];
      setInputValue(this.el.inputEl, parts.join(" "));
    } else if (matches.length > 1) {
      this.newBlock();
      this.print(`${this.el.promptEl.textContent}${value}`);
      this.print(matches.join("  "));
    }
  }

  private applyCompletion(current: string, matches: string[]): void {
    if (matches.length === 1) {
      setInputValue(this.el.inputEl, `${matches[0]} `);
    } else if (matches.length > 1) {
      this.newBlock();
      this.print(`${this.el.promptEl.textContent}${current}`);
      this.print(matches.join("  "));
    }
  }

  start(): void {
    for (const line of BANNER) this.print(line);
    this.updatePromptLabel();
    // 初期状態ではフォーカスを当てない(スマホでソフトキーボードが不用意に開くのを防ぐ)。
    // 実際にタップした時にだけフォーカスされる。
  }

  /**
   * MAILからミッションを開いてTERMINALを表示する直前にmain.tsから呼ぶ(2026-07-28新設、
   * ユーザー要望「毎ミッションごとにターミナルをクリアしてほしい」「ミッションごとの区切りが
   * 分かるように」への対応)。**別のミッションへ切り替わったときだけ**画面をクリアし、
   * 区切りのヘッダー行を出す。同じミッションを閉じて開き直した「再開」では何もしない
   * (nmap結果やsubmit前に打ち込んだ値など、途中経過を消してしまうと#3の
   * 「メール本文を見ながら作業を続ける」導線と矛盾するため)。
   */
  startMission(mission: Mission): void {
    if (this.lastMissionId === mission.id) return;
    this.lastMissionId = mission.id;
    // 前のミッションで実行中だったコマンドの続きを、新しいミッションに出さない。
    this.cancelRun();
    // 前のミッションのssh接続・カレントディレクトリを引き継がないようリセットする
    // (2026-07-31新設、ユーザー指摘: 新ミッションのTERMINALに前のミッションの接続状態が残っていた)。
    this.session.resetToBase();
    // 前回の途中で選んだコマンドや値を持ち越さない。
    this.builder.reset();
    this.updatePromptLabel();
    this.clearScreen();
    this.newBlock();
    this.print(`── ${mission.title} ──`);
    this.print("");
    // 仮ミッション(Phase 5 Step 2+3)は briefing も出力する。`this.ctx.print` を通すことで
    // `submit done` の "done" が `scanLine` → `discoveredAnswers` に載り、independent モード
    // (コマンドビルダー)でも解答候補に出せるようになる(素の `this.print` はスキャンしない)。
    if (mission.revealBriefingInTerminal) {
      for (const line of mission.briefing) this.ctx.print(line);
      this.ctx.print("");
    }
  }

  /**
   * ミッション0を初めて開いた際に、飛ばせる初心者向けチュートリアルを提示する。
   * 表示可否はボタン選択(`requestChoice`)で、手打ちを要求しない。選択が済むまで通常の
   * コマンド入力はブロックされる。以降のステップ説明は、いまの画面(手打ちが使えるか)に
   * 合わせて `intro` / `introParts` を出し分ける。
   */
  async runOnboardingTutorial(): Promise<void> {
    // 質問文は折り返し表示される通常の出力行として出す。
    this.print("初心者向けの説明を表示できます。ターミナルの基本から一緒に進めますか？");
    const answer = await this.requestChoice([
      { label: "説明を見る", value: "yes" },
      { label: "スキップ", value: "no" },
    ]);
    if (answer === "yes") {
      const introLines = this.canToggleMode() ? ONBOARDING_INTRO_LINES : ONBOARDING_INTRO_LINES_PARTS;
      this.newBlock();
      for (const line of introLines) this.printGuide(line);
      // ここから先は一気に全部表示せず、ステップを1つずつ提示し、実際にそのコマンドを
      // 実行してもらってから次のステップを出す(`advanceOnboardingTutorial`が進行を管理する)。
      this.tutorialStepIndex = 0;
      for (const line of this.onboardingStepIntro(ONBOARDING_STEPS[0])) this.printGuide(line);
      this.print("");
    } else {
      this.print("了解、説明は省略します。詰まったら `help` でコマンド一覧を確認できます。");
      this.print("");
    }
    // requestChoice()はdispatch()の外から呼んでいるため、通常のコマンド実行後に行われる
    // 入力欄の再有効化・フォーカス処理をここで自前で行う必要がある。
    this.updatePromptLabel();
    this.el.inputEl.disabled = this.mode === "parts";
    if (this.mode === "parts") {
      this.builder.render();
    }
    if (this.mode !== "parts") {
      this.focus();
    }
  }
}
