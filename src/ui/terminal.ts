import { COMMANDS } from "../commands";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { CommandContext, RequestLineOptions } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";
import { setInputValue, setupAutoGrow } from "./autoGrow";
import { BuilderCommand, CommandBuilder } from "./commandBuilder";
import { typewriteInto } from "./typewriter";

const BANNER = [
  "Loki's Gambit v0.1",
  "type `help` for a list of commands, `missions` to see your objectives.",
  "",
];

export type InputMode = "typed" | "parts";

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
      "オリヴァーのサーバーに接続します。次を入力してEnterを押してください:",
      "  ssh user@10.0.2.50",
      "(実行するとパスワードを聞かれます。メール本文のパスワードを入力してください。",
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

export interface TerminalUiExtras {
  modeToggleEl: HTMLElement;
  windowStackEl: HTMLElement;
  builderContainerEl: HTMLElement;
  builderExecuteBtn: HTMLButtonElement;
  builderCancelBtn: HTMLButtonElement;
  shortcutsEl: HTMLElement;
  inputRowEl: HTMLElement;
  /** スマホ表示専用の「実行」「削除」ボタン(手打ちモードの時だけ表示される)。 */
  mobileExecBtn: HTMLButtonElement;
  mobileClearBtn: HTMLButtonElement;
}

export class Terminal {
  private readonly screenEl: HTMLElement;
  private readonly inputEl: HTMLTextAreaElement;
  private readonly promptEl: HTMLElement;

  private readonly session: SessionState;
  private readonly missions: MissionManager;
  private readonly chat: ChatManager;
  private readonly bank: BankManager;
  private readonly ctx: CommandContext;

  private readonly history: string[] = [];
  private historyIndex = 0;

  private pendingResolve: ((value: string) => void) | null = null;

  private readonly ui: TerminalUiExtras;
  private readonly builder: CommandBuilder;
  private mode: InputMode = "typed";
  private modeBeforePrompt: InputMode | null = null;
  /** ミッション0の飛ばせるチュートリアルの進行位置。nullは非進行中(未開始 or 完了・スキップ済み)。 */
  private tutorialStepIndex: number | null = null;
  /** 直近のdispatch中にprintErrorが呼ばれたか(チュートリアルの既定の成否判定に使う)。 */
  private dispatchHadError = false;
  /**
   * category:"tool"のコマンド(nmap/gobuster/hydra等)の実行中だけtrueにする。
   * ls/catのような日常操作まで1文字ずつ流すとテンポが悪くなるため、「ハッキングしてる感」を
   * 出したいツール実行結果だけタイプライター演出(print/printError内)の対象にする。
   */
  private slowPrint = false;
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
  ) {
    this.screenEl = screenEl;
    this.inputEl = inputEl;
    this.promptEl = promptEl;
    this.session = session;
    this.missions = missions;
    this.chat = chat;
    this.bank = bank;
    this.ui = ui;

    this.ctx = {
      session: this.session,
      missions: this.missions,
      chat: this.chat,
      bank: this.bank,
      print: (line = "") => this.print(line),
      printError: (line: string) => this.printError(line),
      clear: () => this.clearScreen(),
      requestLine: (promptText: string, opts?: RequestLineOptions) => this.readLine(promptText, !!opts?.mask),
    };

    this.builder = new CommandBuilder({
      container: this.ui.builderContainerEl,
      getCommands: () => this.buildCommandSpecs(),
      onExecute: (line) => this.submitLine(line),
      onChange: (draft) => this.reflectDraft(draft),
      executeBtn: this.ui.builderExecuteBtn,
      cancelBtn: this.ui.builderCancelBtn,
    });

    setupAutoGrow(this.inputEl);
    this.inputEl.addEventListener("keydown", (e) => this.onKeyDown(e));
    this.ui.mobileExecBtn.addEventListener("click", () => this.submitCurrentInput());
    this.ui.mobileClearBtn.addEventListener("click", () => {
      setInputValue(this.inputEl, "");
      this.focus();
    });
    this.setupModeToggle();
    this.applyMode("typed", { silent: true });
  }

  private buildCommandSpecs(): BuilderCommand[] {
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

  private setupModeToggle(): void {
    const buttons = this.ui.modeToggleEl.querySelectorAll<HTMLButtonElement>(".mode-toggle__btn");
    buttons.forEach((btn) => {
      btn.addEventListener("click", () => this.applyMode((btn.dataset.mode as InputMode) ?? "typed"));
    });
  }

  private applyMode(mode: InputMode, opts?: { silent?: boolean }): void {
    this.mode = mode;
    this.ui.modeToggleEl
      .querySelectorAll<HTMLButtonElement>(".mode-toggle__btn")
      .forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));
    this.ui.shortcutsEl.classList.toggle("hidden", mode !== "typed");
    this.ui.windowStackEl.classList.toggle("window-stack--split", mode === "parts");
    // 手打ちモードの入力欄はキーボード表示中に固定される対象になる(実際に固定するかは
    // <html class="keyboard-open">が付いているか=ソフトキーボードが開いているかで決まる。CSS側参照)。
    this.ui.inputRowEl.classList.toggle("input-row--pinned", mode === "typed");
    // 上画面(ターミナル)はパーツ選択モードでも隠さず、組み立て中のコマンドをライブ表示する。
    this.inputEl.disabled = mode === "parts";
    if (mode === "parts") {
      setInputValue(this.inputEl, "");
      this.builder.render();
    } else {
      setInputValue(this.inputEl, "");
      if (!opts?.silent) this.focus();
    }
  }

  /** コマンドビルダーで組み立て中の内容を、ターミナルの入力欄にそのまま映す。 */
  private reflectDraft(draft: string): void {
    if (this.mode !== "parts") return;
    setInputValue(this.inputEl, draft);
  }

  print(line = ""): void {
    const row = document.createElement("div");
    row.className = "line";
    // 入力行(プロンプト+入力欄)は常に画面最下部に留めるため、その直前に挿入する
    // (本物の端末のように、入力欄が出力と地続きの最終行として見えるようにする)。
    this.screenEl.insertBefore(row, this.ui.inputRowEl);
    if (this.slowPrint && line.length > 0) {
      void typewriteInto(row, line, this.screenEl);
    } else {
      row.textContent = line;
    }
    this.screenEl.scrollTop = this.screenEl.scrollHeight;
  }

  printError(line: string): void {
    this.dispatchHadError = true;
    const row = document.createElement("div");
    row.className = "line line--error";
    this.screenEl.insertBefore(row, this.ui.inputRowEl);
    if (this.slowPrint && line.length > 0) {
      void typewriteInto(row, line, this.screenEl);
    } else {
      row.textContent = line;
    }
    this.screenEl.scrollTop = this.screenEl.scrollHeight;
  }

  clearScreen(): void {
    // 入力行は画面(#screen)の子要素として常駐しているため、それ以外の出力行だけを消す。
    this.screenEl.querySelectorAll(".line").forEach((el) => el.remove());
  }

  focus(): void {
    // パーツ選択モード中は入力欄を操作不可にしているため、フォーカスも当てない
    // (スマホでソフトキーボードが不用意に開くのを防ぐ)。
    if (this.inputEl.disabled) return;
    this.inputEl.focus({ preventScroll: true });
  }

  insertText(text: string): void {
    setInputValue(this.inputEl, text);
    this.focus();
  }

  simulateTab(): void {
    this.completeTab();
  }

  interrupt(): void {
    this.print(`${this.promptEl.textContent}${this.inputEl.value}`);
    this.print("^C");
    setInputValue(this.inputEl, "");
    this.maskedInput = false;
    this.maskedValue = "";
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      resolve("");
    }
  }

  /**
   * `focusOnOpen`は既定でtrue。ミッション開始直後など、プレイヤーがまだ何もタップしていない
   * 段階で呼ばれるプロンプト(オンボーディングのy/n等)ではfalseを渡し、スマホでソフトキーボードが
   * 不用意にせり上がるのを防ぐ(タップすれば`terminalOverlay`のクリックハンドラ経由で通常通りフォーカスできる)。
   */
  private readLine(label: string, masked: boolean, focusOnOpen = true): Promise<string> {
    this.promptEl.textContent = label;
    this.maskedInput = masked;
    this.maskedValue = "";
    setInputValue(this.inputEl, "");
    this.inputEl.disabled = false;
    if (this.mode === "parts") {
      this.modeBeforePrompt = "parts";
      this.applyMode("typed", { silent: true });
    }
    if (focusOnOpen) this.focus();
    return new Promise((resolve) => {
      this.pendingResolve = resolve;
    });
  }

  private submitCurrentInput(): void {
    const value = this.maskedInput ? this.maskedValue : this.inputEl.value;
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      const label = this.promptEl.textContent ?? "";
      this.print(this.maskedInput ? label : `${label}${value}`);
      setInputValue(this.inputEl, "");
      this.maskedInput = false;
      this.maskedValue = "";
      this.inputEl.disabled = true;
      resolve(value);
      if (this.modeBeforePrompt) {
        const restore = this.modeBeforePrompt;
        this.modeBeforePrompt = null;
        this.applyMode(restore, { silent: true });
      }
      return;
    }

    setInputValue(this.inputEl, "");
    this.submitLine(value);
  }

  private submitLine(value: string): void {
    this.print(`${this.promptEl.textContent}${value}`);
    if (value.trim().length > 0) {
      this.history.push(value);
      this.historyIndex = this.history.length;
    }
    void this.dispatch(value);
  }

  private async dispatch(value: string): Promise<void> {
    this.inputEl.disabled = true;
    // どちらのモードでコマンドが発火されたかは、ここ(実行前)で記録しておく必要がある
    // (パスワード入力等でrunLine実行中に一時的にモードが切り替わることがあるため)。
    const modeAtDispatch = this.mode;
    this.dispatchHadError = false;
    const commandName = value.trim().split(/\s+/)[0]?.toLowerCase();
    this.slowPrint = COMMANDS.get(commandName ?? "")?.category === "tool";
    try {
      await runLine(value, this.ctx);
    } finally {
      // パーツ選択モードでは実行中も含め常に無効化しておく(手打ちモードでのみ再度有効化)。
      this.inputEl.disabled = this.mode === "parts";
      this.updatePromptLabel();
      if (this.mode === "parts") {
        this.builder.render();
      } else {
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
      this.print("チュートリアルはここまでです。あとはこの調子で進めてみてください。");
      this.print("");
      this.tutorialStepIndex = null;
      return;
    }
    for (const line of nextStep.intro) this.print(line);
    this.print("");
  }

  private updatePromptLabel(): void {
    this.promptEl.textContent = this.session.prompt;
  }

  private onKeyDown(e: KeyboardEvent): void {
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
        setInputValue(this.inputEl, "•".repeat(this.maskedValue.length));
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        this.maskedValue += e.key;
        setInputValue(this.inputEl, "•".repeat(this.maskedValue.length));
        return;
      }
      // Tab/矢印キー等はパスワード入力中は特に意味を持たせない(タブ補完・履歴移動を無効化)。
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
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

  private navigateHistory(direction: number): void {
    if (this.history.length === 0) return;
    this.historyIndex = Math.min(Math.max(this.historyIndex + direction, 0), this.history.length);
    setInputValue(this.inputEl, this.history[this.historyIndex] ?? "");
  }

  private completeTab(): void {
    const value = this.inputEl.value;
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
      setInputValue(this.inputEl, parts.join(" "));
    } else if (matches.length > 1) {
      this.print(`${this.promptEl.textContent}${value}`);
      this.print(matches.join("  "));
    }
  }

  private applyCompletion(current: string, matches: string[]): void {
    if (matches.length === 1) {
      setInputValue(this.inputEl, `${matches[0]} `);
    } else if (matches.length > 1) {
      this.print(`${this.promptEl.textContent}${current}`);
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
    this.inputEl.disabled = this.mode === "parts";
    if (this.mode === "parts") {
      this.builder.render();
    } else {
      this.focus();
    }
  }
}
