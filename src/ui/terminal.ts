import { COMMANDS } from "../commands";
import { dirNames } from "../commands/basic";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { Mission, MissionManager } from "../missions/missionManager";
import { CommandContext, RequestLineOptions } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";
import { EvidenceId, observeEvidence } from "../state/evidence";
import { TraceId, observeTrace } from "../state/successorTrace";
import { GameState, recordDiscoveredAnswers, recordDiscoveredIps } from "../state/gameState";
import { setInputValue } from "./autoGrow";
import { BuilderCommand, BuilderTargets } from "./commandBuilder";
import { ConsoleBase, ConsoleBaseElements, InputMode } from "./consoleBase";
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

/** ミッション0限定、完全初心者向けの前置き。個別コマンドの説明はステップごとに1つずつ出す(下記`ONBOARDING_STEPS`)。 */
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

/** ミッション0の飛ばせるチュートリアルの1ステップ。前のステップの`command`を実際に実行するまで、次のステップの説明は出さない。 */
interface OnboardingStep {
  /** このステップの完了として待つコマンド名(小文字)。 */
  command: string;
  /** 指定した場合、そのモードで実行して初めて完了扱いにする(モードを実際に触らせるためのゲート)。 */
  requireMode?: InputMode;
  /** ステップ開始時に表示する説明。 */
  intro: string[];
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
    // コマンド名が"ssh"でも、パスワード違い等で接続に失敗していることがある。
    // 実際に接続できた(セッションがリモートホストへ切り替わった)ことまで確認してから次へ進める。
    verify: (ctx) => ctx.session.isRemote,
    failureHint: [
      "まだ接続できていないようです。パスワードや接続先が合っているか確認して、",
      "  ssh user@10.0.2.50",
      "をもう一度試してみてください。",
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
    failureHint: [
      "移動できなかったようです。今いる場所に config フォルダがあるか ls で確認してから、",
      "  cd config",
      "をもう一度試してみてください。",
    ],
  },
  {
    command: "cat",
    intro: ["④ 移動できましたね。次は cat でファイルの中身を見てみましょう:", "  cat site.conf"],
    failureHint: [
      "ファイルを表示できなかったようです。ファイル名が合っているか ls で確認してから、",
      "  cat site.conf",
      "をもう一度試してみてください。",
    ],
  },
  {
    command: "submit",
    intro: [
      "⑤ 設定ファイルの中身に、気になるところが見つかったはずです。",
      "見つけた値を submit で報告してみましょう:",
      "  submit <見つけた値>",
    ],
    // submitの不正解時は、ミッション側の専用メッセージ(incorrectMessage)がすでにprintErrorで
    // 表示されるため、ここで重ねて汎用ヒントを出す必要はない(既定のエラー判定のみで十分)。
  },
];

const TUTORIAL_YES_ANSWERS = new Set(["y", "yes", "はい"]);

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

  private modeBeforePrompt: InputMode | null = null;
  /** ミッション0の飛ばせるチュートリアルの進行位置。nullは非進行中(未開始 or 完了・スキップ済み)。 */
  private tutorialStepIndex: number | null = null;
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
      openHelp: onOpenHelp,
    };

    this.applyMode("typed", { silent: true });
  }

  /** TERMINAL画面タップでのスキップに、独白窓(ThoughtWindow)の文字送りも相乗りさせる
   *  (2026-07-28新設)。専用のスキップボタンを増やさない、という既存方針を独白窓にも適用する。 */
  skipTypewriters(): void {
    super.skipTypewriters();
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
      slots: (
        cmd.parts ?? [{ label: "引数(任意)", getChoices: () => [], allowFreeText: true, optional: true }]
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
    return {
      ips: this.ctx.gameState?.data.discoveredIps ?? [],
      dirs: dirNames(this.ctx),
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
  }

  protected onModeApplied(mode: InputMode): void {
    // ショートカット行は入力欄が生きている(=手で打てる)モードでのみ表示する(typed)。
    this.el.shortcutsEl.classList.toggle("hidden", mode === "parts");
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

  interrupt(): void {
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
   * `focusOnOpen`は既定でtrue。ミッション開始直後など、プレイヤーがまだ何もタップしていない
   * 段階で呼ばれるプロンプト(オンボーディングのy/n等)ではfalseを渡し、スマホでソフトキーボードが
   * 不用意にせり上がるのを防ぐ(タップすれば`terminalOverlay`のクリックハンドラ経由で通常通りフォーカスできる)。
   */
  private readLine(label: string, masked: boolean, focusOnOpen = true): Promise<string> {
    this.setPrompt(label);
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
    this.print(`${this.el.promptEl.textContent}${value}`);
    if (value.trim().length > 0) {
      this.history.push(value);
      this.historyIndex = this.history.length;
    }
    void this.dispatch(value);
  }

  private async dispatch(value: string): Promise<void> {
    this.el.inputEl.disabled = true;
    // どちらのモードでコマンドが発火されたかは、ここ(実行前)で記録しておく必要がある
    // (パスワード入力等でrunLine実行中に一時的にモードが切り替わることがあるため)。
    const modeAtDispatch = this.mode;
    this.dispatchHadError = false;
    const commandName = value.trim().split(/\s+/)[0]?.toLowerCase();
    this.slowPrint = COMMANDS.get(commandName ?? "")?.category === "tool";
    this.resetTypewriterQueue();
    try {
      await runLine(value, this.ctx);
    } finally {
      // パーツ選択モードでは実行中も含め常に無効化しておく(手打ちモードでのみ再度有効化)。
      this.el.inputEl.disabled = this.mode === "parts";
      this.updatePromptLabel();
      if (this.mode === "parts") {
        this.builder.render();
      }
      if (this.mode !== "parts") {
        this.focus();
      }
    }
    this.advanceOnboardingTutorial(value, modeAtDispatch);
  }

  /** ミッション0のチュートリアル進行中、実行されたコマンドが現ステップの待ち条件を満たすか確認して進める。 */
  private advanceOnboardingTutorial(value: string, modeAtDispatch: InputMode): void {
    if (this.tutorialStepIndex === null) return;
    const step = ONBOARDING_STEPS[this.tutorialStepIndex];
    if (!step) return;
    const commandName = value.trim().split(/\s+/)[0]?.toLowerCase();
    if (commandName !== step.command) return;
    if (step.requireMode && modeAtDispatch !== step.requireMode) {
      if (step.modeHint) {
        this.print("");
        for (const line of step.modeHint) this.print(line);
      }
      return;
    }
    // コマンド名が一致しただけでは実際に成功したとは限らない(ssh接続失敗・タイプミス等)。
    // 実解説が先走って状況と乖離しないよう、実際に成功したことまで確認してから進める。
    const succeeded = step.verify ? step.verify(this.ctx) : !this.dispatchHadError;
    if (!succeeded) {
      if (step.failureHint) {
        this.print("");
        for (const line of step.failureHint) this.print(line);
      }
      return;
    }
    this.tutorialStepIndex += 1;
    this.print("");
    const nextStep = ONBOARDING_STEPS[this.tutorialStepIndex];
    if (!nextStep) {
      this.tutorialStepIndex = null;
      return;
    }
    for (const line of nextStep.intro) this.print(line);
    this.print("");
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

  /** ショートカットバー(TAB等)がCSS上隠れる幅と揃える(`@media (max-width: 700px)`)。 */
  private isMobileViewport(): boolean {
    return window.matchMedia("(max-width: 700px)").matches;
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
      this.print(`${this.el.promptEl.textContent}${value}`);
      this.print(matches.join("  "));
    }
  }

  private applyCompletion(current: string, matches: string[]): void {
    if (matches.length === 1) {
      setInputValue(this.el.inputEl, `${matches[0]} `);
    } else if (matches.length > 1) {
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
    // 前のミッションのssh接続・カレントディレクトリを引き継がないようリセットする
    // (2026-07-31新設、ユーザー指摘: 新ミッションのTERMINALに前のミッションの接続状態が残っていた)。
    this.session.resetToBase();
    this.updatePromptLabel();
    this.clearScreen();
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
   * ミッション0を初めて開いた際に、y/nで飛ばせる初心者向けチュートリアルを提示する。
   * `readLine`経由でy/n回答を待つため、回答されるまで通常のコマンド入力はブロックされる。
   */
  async runOnboardingTutorial(): Promise<void> {
    // 質問文はプロンプトラベル(折り返されない`.prompt`)ではなく、折り返し表示される
    // 通常の出力行として表示する。プロンプトラベルには通常のシェルプロンプト(user@host:~$)に
    // 続けて短い入力促進文を付け、実際のターミナル入力の続きに見えるようにする。
    this.print("初心者向けの説明を表示しますか？操作に慣れている方は n でスキップできます。");
    // ミッション開始直後でまだ何もタップしていない段階のため、フォーカスは当てない
    // (タップすれば`terminalOverlay`のクリックハンドラ経由で通常通りフォーカスできる)。
    const answer = await this.readLine(`${this.session.prompt}(y/n): `, false, false);
    if (TUTORIAL_YES_ANSWERS.has(answer.trim().toLowerCase())) {
      for (const line of ONBOARDING_INTRO_LINES) this.print(line);
      // ここから先は一気に全部表示せず、ステップを1つずつ提示し、実際にそのコマンドを
      // 実行してもらってから次のステップを出す(`advanceOnboardingTutorial`が進行を管理する)。
      this.tutorialStepIndex = 0;
      for (const line of ONBOARDING_STEPS[0].intro) this.print(line);
      this.print("");
    } else {
      this.print("了解、説明は省略します。詰まったら `help` でコマンド一覧を確認できます。");
      this.print("");
    }
    // readLine()はdispatch()の外から呼んでいるため、通常のコマンド実行後に行われる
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
