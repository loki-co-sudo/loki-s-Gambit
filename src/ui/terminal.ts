import { COMMANDS } from "../commands";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { CommandContext, RequestLineOptions } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";
import { BuilderCommand, CommandBuilder } from "./commandBuilder";

const BANNER = [
  "Loki's Gambit v0.1",
  "type `help` for a list of commands, `missions` to see your objectives.",
  "",
];

/** ミッション0限定、完全初心者向けのくどい解説。y/nで表示するか選べる(飛ばせるチュートリアル)。 */
const ONBOARDING_TUTORIAL_LINES = [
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
  "今回のミッションで実際に使うコマンドを1つずつ説明します。",
  "",
  "1. ssh user@10.0.2.50",
  "   離れたサーバーに接続するコマンドです。実行するとパスワードを聞かれるので、",
  "   メール本文に書かれていたパスワードを入力してEnterを押してください。",
  "   (パスワードを打っても画面には何も表示されませんが、これは盗み見されないための",
  "    仕様で、正常に入力できています。安心してそのまま打ち切ってEnterを押してください。)",
  "",
  "2. ls",
  "   今いる場所にあるファイルやフォルダの一覧を表示します。",
  "   フォルダ名の末尾には / が付いて表示されます。",
  "",
  "3. cd <フォルダ名>",
  "   フォルダに移動します。例えば `cd config` で config フォルダの中に入れます。",
  "   1つ上の場所に戻りたいときは `cd ..` と入力してください。",
  "",
  "4. cat <ファイル名>",
  "   ファイルの中身を画面に表示します。例えば `cat site.conf` です。",
  "",
  "5. submit <値>",
  "   調査で見つけた答えを報告するコマンドです。",
  "   気になる設定を見つけたら submit の後ろにその値を入力してください。",
  "",
  "タイプミスをしても壊れるものは何もありませんので、何度でもやり直して大丈夫です。",
  "コマンドの一覧をいつでも確認したいときは `help` と入力してEnterを押してください。",
  "",
  "それでは、上から順に試してみましょう。まずは `ssh user@10.0.2.50` と入力してみてください。",
  "-------------------------------------------",
  "",
];

const TUTORIAL_YES_ANSWERS = new Set(["y", "yes", "はい"]);

export type InputMode = "typed" | "parts";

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
  private readonly inputEl: HTMLInputElement;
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

  constructor(
    screenEl: HTMLElement,
    inputEl: HTMLInputElement,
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

    this.inputEl.addEventListener("keydown", (e) => this.onKeyDown(e));
    this.ui.mobileExecBtn.addEventListener("click", () => this.submitCurrentInput());
    this.ui.mobileClearBtn.addEventListener("click", () => {
      this.inputEl.value = "";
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
      this.inputEl.value = "";
      this.builder.render();
    } else {
      this.inputEl.value = "";
      if (!opts?.silent) this.focus();
    }
  }

  /** コマンドビルダーで組み立て中の内容を、ターミナルの入力欄にそのまま映す。 */
  private reflectDraft(draft: string): void {
    if (this.mode !== "parts") return;
    this.inputEl.value = draft;
  }

  print(line = ""): void {
    const row = document.createElement("div");
    row.className = "line";
    row.textContent = line;
    // 入力行(プロンプト+入力欄)は常に画面最下部に留めるため、その直前に挿入する
    // (本物の端末のように、入力欄が出力と地続きの最終行として見えるようにする)。
    this.screenEl.insertBefore(row, this.ui.inputRowEl);
    this.screenEl.scrollTop = this.screenEl.scrollHeight;
  }

  printError(line: string): void {
    const row = document.createElement("div");
    row.className = "line line--error";
    row.textContent = line;
    this.screenEl.insertBefore(row, this.ui.inputRowEl);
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
    this.inputEl.value = text;
    this.focus();
  }

  simulateTab(): void {
    this.completeTab();
  }

  interrupt(): void {
    this.print(`${this.promptEl.textContent}${this.inputEl.value}`);
    this.print("^C");
    this.inputEl.value = "";
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      resolve("");
    }
  }

  private readLine(label: string, masked: boolean): Promise<string> {
    this.promptEl.textContent = label;
    this.inputEl.type = masked ? "password" : "text";
    this.inputEl.value = "";
    this.inputEl.disabled = false;
    if (this.mode === "parts") {
      this.modeBeforePrompt = "parts";
      this.applyMode("typed", { silent: true });
    }
    this.focus();
    return new Promise((resolve) => {
      this.pendingResolve = resolve;
    });
  }

  private submitCurrentInput(): void {
    const value = this.inputEl.value;
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      const label = this.promptEl.textContent ?? "";
      this.print(this.inputEl.type === "password" ? label : `${label}${value}`);
      this.inputEl.value = "";
      this.inputEl.type = "text";
      this.inputEl.disabled = true;
      resolve(value);
      if (this.modeBeforePrompt) {
        const restore = this.modeBeforePrompt;
        this.modeBeforePrompt = null;
        this.applyMode(restore, { silent: true });
      }
      return;
    }

    this.inputEl.value = "";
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
    this.inputEl.value = this.history[this.historyIndex] ?? "";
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
      this.inputEl.value = parts.join(" ");
    } else if (matches.length > 1) {
      this.print(`${this.promptEl.textContent}${value}`);
      this.print(matches.join("  "));
    }
  }

  private applyCompletion(current: string, matches: string[]): void {
    if (matches.length === 1) {
      this.inputEl.value = `${matches[0]} `;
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
    // 通常の出力行として表示する。プロンプトラベルには短い入力促進文だけを渡す。
    this.print("初心者向けの説明を表示しますか？操作に慣れている方は n でスキップできます。");
    const answer = await this.readLine("(y/n): ", false);
    if (TUTORIAL_YES_ANSWERS.has(answer.trim().toLowerCase())) {
      for (const line of ONBOARDING_TUTORIAL_LINES) this.print(line);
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
