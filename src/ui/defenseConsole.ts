import { DefenseCommandContext, DEFENSE_COMMANDS, runDefenseLine } from "../defense/commands";
import { createBoss1Scenario, DefenseEngine, KILL_CHAIN_STAGES } from "../defense/engine";
import { setInputValue, setupAutoGrow } from "./autoGrow";
import { BuilderCommand, CommandBuilder } from "./commandBuilder";

export interface DefenseConsoleElements {
  screenEl: HTMLElement;
  stageBarEl: HTMLElement;
  stageLabelEl: HTMLElement;
  timerEl: HTMLElement;
  modeToggleEl: HTMLElement;
  windowStackEl: HTMLElement;
  builderContainerEl: HTMLElement;
  builderExecuteBtn: HTMLButtonElement;
  builderCancelBtn: HTMLButtonElement;
  inputRowEl: HTMLElement;
  inputEl: HTMLTextAreaElement;
  promptEl: HTMLElement;
  resultOverlayEl: HTMLElement;
  /** スマホ表示専用の「実行」「削除」ボタン(手打ちモードの時だけ表示される)。 */
  mobileExecBtn: HTMLButtonElement;
  mobileClearBtn: HTMLButtonElement;
}

type DefenseInputMode = "typed" | "parts";

const PROMPT = "incident-response$ ";

/**
 * 防御パート(インシデントレスポンス)のボス戦UI。通常のTerminalとは別の専用コンソールとして
 * 前面に出る(設計メモ「防御パートの設計」参照)。DefenseEngineをリアルタイムで進行させつつ、
 * 手打ち/パーツ選択の両方の入力方式に対応する。
 */
export class DefenseConsole {
  private engine: DefenseEngine | null = null;
  private ctx: DefenseCommandContext | null = null;
  private readonly builder: CommandBuilder;
  private mode: DefenseInputMode = "typed";
  private onFinish: ((won: boolean) => void) | null = null;

  constructor(private readonly el: DefenseConsoleElements) {
    this.builder = new CommandBuilder({
      container: this.el.builderContainerEl,
      getCommands: () => this.buildCommandSpecs(),
      onExecute: (line) => this.submitLine(line),
      onChange: (draft) => this.reflectDraft(draft),
      executeBtn: this.el.builderExecuteBtn,
      cancelBtn: this.el.builderCancelBtn,
    });
    setupAutoGrow(this.el.inputEl);
    this.el.inputEl.addEventListener("keydown", (e) => this.onKeyDown(e));
    this.el.mobileExecBtn.addEventListener("click", () => this.submitCurrentInput());
    this.el.mobileClearBtn.addEventListener("click", () => {
      setInputValue(this.el.inputEl, "");
      this.focus();
    });
    this.el.promptEl.textContent = PROMPT;
    this.setupModeToggle();
  }

  start(onFinish: (won: boolean) => void): void {
    this.onFinish = onFinish;
    // 入力行は画面(screenEl)の子要素として常駐しているため、それ以外の出力行だけを消す。
    this.el.screenEl.querySelectorAll(".line").forEach((el) => el.remove());
    this.el.resultOverlayEl.classList.add("hidden");
    this.el.resultOverlayEl.replaceChildren();

    this.engine = new DefenseEngine(createBoss1Scenario, {
      onTick: () => this.renderStageBar(),
      onStageAdvance: () => {
        this.renderStageBar();
        this.printError("--- ロキの侵攻が一段階進行した ---");
      },
      onWin: () => this.finish(true),
      onLose: () => this.finish(false),
    });
    this.ctx = {
      engine: this.engine,
      print: (line = "") => this.print(line),
      printError: (line = "") => this.printError(line),
    };

    this.print(`インシデント発生: ${this.engine.title}`);
    this.print("ps / ss / crontab -l で調査し、kill / block / remove で対応せよ。");
    this.print("キルチェーンが最終段階に達する前に、悪性のプロセス・通信・永続化を全て断つこと。");
    this.print("");
    this.renderStageBar();
    this.applyMode("typed", { silent: true });
    this.engine.start();
    // 初期状態ではフォーカスを当てない(スマホでソフトキーボードが不用意に開くのを防ぐ)。
  }

  stop(): void {
    this.engine?.stop();
  }

  /** 対応の途中でリタイアする(キルチェーンは未決着のまま中断)。ミッションは未完了のまま、後で再挑戦できる。 */
  retire(): void {
    if (!this.engine || this.engine.currentOutcome !== "ongoing") return;
    this.stop();
    this.print("");
    this.printError(">>> 対応を中断し、現場から退避した。");
  }

  focus(): void {
    // パーツ選択モード中は入力欄を操作不可にしているため、フォーカスも当てない
    // (スマホでソフトキーボードが不用意に開くのを防ぐ)。
    if (this.el.inputEl.disabled) return;
    this.el.inputEl.focus({ preventScroll: true });
  }

  private print(line = ""): void {
    const row = document.createElement("div");
    row.className = "line";
    row.textContent = line;
    // 入力行(プロンプト+入力欄)は常に画面最下部に留めるため、その直前に挿入する
    // (本物の端末のように、入力欄が出力と地続きの最終行として見えるようにする)。
    this.el.screenEl.insertBefore(row, this.el.inputRowEl);
    this.el.screenEl.scrollTop = this.el.screenEl.scrollHeight;
  }

  private printError(line = ""): void {
    const row = document.createElement("div");
    row.className = "line line--error";
    row.textContent = line;
    this.el.screenEl.insertBefore(row, this.el.inputRowEl);
    this.el.screenEl.scrollTop = this.el.screenEl.scrollHeight;
  }

  private renderStageBar(): void {
    if (!this.engine) return;
    const snap = this.engine.snapshot();
    this.el.stageBarEl.replaceChildren();
    KILL_CHAIN_STAGES.forEach((stage, i) => {
      const seg = document.createElement("span");
      seg.className = "killchain-stage";
      if (i < snap.stageIndex) seg.classList.add("killchain-stage--passed");
      if (i === snap.stageIndex) seg.classList.add("killchain-stage--current");
      seg.textContent = stage.label;
      this.el.stageBarEl.appendChild(seg);
    });
    this.el.stageLabelEl.textContent = `段階 ${snap.stageIndex + 1}/${KILL_CHAIN_STAGES.length}: ${snap.stage.label}`;
    const remainMs = Math.max(0, snap.stageDurationMs - snap.stageElapsedMs);
    this.el.timerEl.textContent = `残り ${Math.ceil(remainMs / 1000)}秒`;
  }

  private buildCommandSpecs(): BuilderCommand[] {
    if (!this.ctx) return [];
    const ctx = this.ctx;
    return [...DEFENSE_COMMANDS.values()].map((cmd) => ({
      name: cmd.name,
      summary: cmd.summary,
      usage: cmd.usage,
      // 防御コマンドは少数の一体化した対応セットのため、標準/ツールに分けずタブは出さない。
      category: "コマンド",
      slots: (cmd.parts ?? []).map((slot) => ({
        label: slot.label,
        choices: slot.getChoices(ctx),
        allowFreeText: slot.allowFreeText,
        freeTextPlaceholder: slot.freeTextPlaceholder,
        optional: slot.optional,
      })),
    }));
  }

  private setupModeToggle(): void {
    this.el.modeToggleEl.querySelectorAll<HTMLButtonElement>(".mode-toggle__btn").forEach((btn) => {
      btn.addEventListener("click", () => this.applyMode((btn.dataset.mode as DefenseInputMode) ?? "typed"));
    });
  }

  private applyMode(mode: DefenseInputMode, opts?: { silent?: boolean }): void {
    this.mode = mode;
    this.el.modeToggleEl
      .querySelectorAll<HTMLButtonElement>(".mode-toggle__btn")
      .forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));
    this.el.windowStackEl.classList.toggle("window-stack--split", mode === "parts");
    // 手打ちモードの入力欄はキーボード表示中に固定される対象になる(実際に固定するかは
    // <html class="keyboard-open">が付いているか=ソフトキーボードが開いているかで決まる。CSS側参照)。
    this.el.inputRowEl.classList.toggle("input-row--pinned", mode === "typed");
    // 上画面(防御コンソール本体)はパーツ選択モードでも隠さず、組み立て中のコマンドをライブ表示する。
    this.el.inputEl.disabled = mode === "parts";
    setInputValue(this.el.inputEl, "");
    if (mode === "parts") {
      this.builder.render();
    } else if (!opts?.silent) {
      this.focus();
    }
  }

  /** コマンドビルダーで組み立て中の内容を、防御コンソールの入力欄にそのまま映す。 */
  private reflectDraft(draft: string): void {
    if (this.mode !== "parts") return;
    setInputValue(this.el.inputEl, draft);
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.key === "Enter") {
      e.preventDefault();
      this.submitCurrentInput();
    }
  }

  private submitCurrentInput(): void {
    const value = this.el.inputEl.value;
    setInputValue(this.el.inputEl, "");
    this.submitLine(value);
  }

  private submitLine(value: string): void {
    if (!this.engine || !this.ctx || this.engine.currentOutcome !== "ongoing") return;
    this.print(`${PROMPT}${value}`);
    runDefenseLine(value, this.ctx);
    if (this.mode === "parts") this.builder.render();
    if (this.mode === "typed") this.focus();
  }

  private finish(won: boolean): void {
    this.print("");
    if (won) {
      this.print(">>> 対応完了。侵入を排除した。");
    } else {
      this.printError(">>> 対応失敗。ロキに目標を奪われた。");
    }
    this.el.resultOverlayEl.classList.remove("hidden");
    this.el.resultOverlayEl.replaceChildren(this.buildResultPanel(won));
  }

  private buildResultPanel(won: boolean): HTMLElement {
    const panel = document.createElement("div");
    panel.className = "defense-result";

    const heading = document.createElement("div");
    heading.className = `defense-result__heading${won ? " defense-result__heading--win" : " defense-result__heading--lose"}`;
    heading.textContent = won ? "対応成功" : "対応失敗";
    panel.appendChild(heading);

    const actions = document.createElement("div");
    actions.className = "defense-result__actions";
    if (!won) {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "cb-btn cb-btn--execute";
      retryBtn.textContent = "リトライ";
      retryBtn.addEventListener("click", () => {
        const onFinish = this.onFinish;
        if (onFinish) this.start(onFinish);
      });
      actions.appendChild(retryBtn);
    }
    const exitBtn = document.createElement("button");
    exitBtn.type = "button";
    exitBtn.className = "cb-btn cb-btn--clear";
    exitBtn.textContent = "退出する";
    exitBtn.addEventListener("click", () => {
      const onFinish = this.onFinish;
      this.stop();
      onFinish?.(won);
    });
    actions.appendChild(exitBtn);
    panel.appendChild(actions);
    return panel;
  }
}
