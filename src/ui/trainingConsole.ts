import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { TrainingDrill, TrainingManager } from "../missions/trainingManager";
import { cat, cd, clear, ls, pwd } from "../commands/basic";
import { nmap } from "../commands/network";
import { hydra } from "../commands/attack";
import { gobuster } from "../commands/misc";
import { report, trainingHelp } from "../commands/training";
import { createTrainingRangeFileSystem } from "../fs/trainingRange";
import { Command, CommandContext } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";
import { setInputValue, setupAutoGrow } from "./autoGrow";
import { BuilderCommand, CommandBuilder } from "./commandBuilder";
import { typewriteInto } from "./typewriter";

/**
 * TRAININGモードのコンソールで実行できるコマンドの全て。ストーリーの`ssh`/`sudo`/`submit`等は
 * 含めない(練習対象の3ツール+基本操作のみに絞ることで、ストーリー専用コマンドの存在が
 * 練習環境から漏れ出さないようにする。詳細は`shell/interpreter.ts`の`runLine`コメント参照)。
 */
const TRAINING_COMMANDS: Map<string, Command> = new Map(
  [trainingHelp, ls, cd, pwd, cat, clear, nmap, gobuster, hydra, report].map((c) => [c.name, c]),
);

export interface TrainingConsoleElements {
  screenEl: HTMLElement;
  titleEl: HTMLElement;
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

type TrainingInputMode = "typed" | "parts";

/**
 * TRAININGモードのコンソールUI。ストーリーのTerminalと同じ実コマンド(nmap/gobuster/hydra等)を
 * 再利用しつつ、セッション・ミッション状態はストーリーから完全に独立させた専用コンソール
 * (DefenseConsoleと同様、TERMINALとは別の専用ウィンドウとして振る舞う)。
 */
export class TrainingConsole {
  private ctx: CommandContext | null = null;
  private drill: TrainingDrill | null = null;
  private readonly builder: CommandBuilder;
  private mode: TrainingInputMode = "typed";
  private onFinish: (() => void) | null = null;
  /** category:"tool"のコマンド(nmap/gobuster/hydra)の実行中だけtrueにし、出力を1文字ずつ流す。 */
  private slowPrint = false;

  constructor(
    private readonly el: TrainingConsoleElements,
    private readonly training: TrainingManager,
  ) {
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
    this.setupModeToggle();
  }

  start(drill: TrainingDrill, onFinish: () => void): void {
    this.drill = drill;
    this.onFinish = onFinish;
    this.el.screenEl.querySelectorAll(".line").forEach((l) => l.remove());
    this.el.resultOverlayEl.classList.add("hidden");
    this.el.resultOverlayEl.replaceChildren();
    this.el.titleEl.textContent = `training-range: ${drill.tool}`;

    const session = new SessionState(createTrainingRangeFileSystem(), { hostname: "training-range" });
    this.ctx = {
      session,
      missions: new MissionManager(),
      chat: new ChatManager(),
      bank: new BankManager(),
      print: (line = "") => this.print(line),
      printError: (line = "") => this.printError(line),
      clear: () => this.clearScreen(),
      // TRAININGモードのコマンド(nmap/gobuster/hydra/ls/cd/cat/pwd/clear/report)は
      // パスワード入力等の対話を発生させないため、requestLineは呼ばれない想定。
      requestLine: () => Promise.resolve(""),
      training: { drill, onSolved: () => this.finish() },
    };
    this.updatePromptLabel();

    this.print(`ドリル: ${drill.toolLabel} ${drill.tierLabel} — ${drill.title}`);
    if (drill.explanation) {
      for (const line of drill.explanation) this.print(line);
      this.print("");
    }
    for (const line of drill.objective) this.print(line);
    this.print("");
    this.print(`ヒント: 次のコマンドから始めてみよう → ${drill.syntax}`);
    this.print("");
    this.applyMode("typed", { silent: true });
    // 初期状態ではフォーカスを当てない(スマホでソフトキーボードが不用意に開くのを防ぐ)。
  }

  focus(): void {
    if (this.el.inputEl.disabled) return;
    this.el.inputEl.focus({ preventScroll: true });
  }

  private print(line = ""): void {
    const row = document.createElement("div");
    row.className = "line";
    this.el.screenEl.insertBefore(row, this.el.inputRowEl);
    if (this.slowPrint && line.length > 0) {
      void typewriteInto(row, line, this.el.screenEl);
    } else {
      row.textContent = line;
    }
    this.el.screenEl.scrollTop = this.el.screenEl.scrollHeight;
  }

  private printError(line = ""): void {
    const row = document.createElement("div");
    row.className = "line line--error";
    this.el.screenEl.insertBefore(row, this.el.inputRowEl);
    if (this.slowPrint && line.length > 0) {
      void typewriteInto(row, line, this.el.screenEl);
    } else {
      row.textContent = line;
    }
    this.el.screenEl.scrollTop = this.el.screenEl.scrollHeight;
  }

  private clearScreen(): void {
    this.el.screenEl.querySelectorAll(".line").forEach((l) => l.remove());
  }

  private updatePromptLabel(): void {
    if (!this.ctx) return;
    this.el.promptEl.textContent = this.ctx.session.prompt;
  }

  private buildCommandSpecs(): BuilderCommand[] {
    if (!this.ctx) return [];
    const ctx = this.ctx;
    return [...TRAINING_COMMANDS.values()].map((cmd) => ({
      name: cmd.name,
      summary: cmd.summary,
      usage: cmd.usage,
      // 練習対象コマンドは少数の一体化したセットのため、タブ分けせず単一の一覧のままにする。
      category: "コマンド",
      slots: (cmd.parts ?? []).map((slot) => ({
        label: slot.label,
        choices: slot.getChoices(ctx),
        allowFreeText: slot.allowFreeText,
        freeTextPlaceholder: slot.freeTextPlaceholder,
        optional: slot.optional,
        raw: slot.raw,
      })),
    }));
  }

  private setupModeToggle(): void {
    this.el.modeToggleEl.querySelectorAll<HTMLButtonElement>(".mode-toggle__btn").forEach((btn) => {
      btn.addEventListener("click", () => this.applyMode((btn.dataset.mode as TrainingInputMode) ?? "typed"));
    });
  }

  private applyMode(mode: TrainingInputMode, opts?: { silent?: boolean }): void {
    this.mode = mode;
    this.el.modeToggleEl
      .querySelectorAll<HTMLButtonElement>(".mode-toggle__btn")
      .forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));
    this.el.windowStackEl.classList.toggle("window-stack--split", mode === "parts");
    this.el.inputRowEl.classList.toggle("input-row--pinned", mode === "typed");
    this.el.inputEl.disabled = mode === "parts";
    setInputValue(this.el.inputEl, "");
    if (mode === "parts") {
      this.builder.render();
    } else if (!opts?.silent) {
      this.focus();
    }
  }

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
    if (!this.ctx || !this.drill || this.drill.completed) return;
    this.print(`${this.el.promptEl.textContent}${value}`);
    void this.dispatch(value);
  }

  private async dispatch(value: string): Promise<void> {
    if (!this.ctx) return;
    this.el.inputEl.disabled = true;
    const commandName = value.trim().split(/\s+/)[0]?.toLowerCase();
    this.slowPrint = TRAINING_COMMANDS.get(commandName ?? "")?.category === "tool";
    try {
      await runLine(value, this.ctx, TRAINING_COMMANDS);
    } finally {
      this.el.inputEl.disabled = this.mode === "parts";
      this.updatePromptLabel();
      if (this.mode === "parts") {
        this.builder.render();
      } else {
        this.focus();
      }
    }
  }

  private finish(): void {
    if (!this.drill) return;
    this.print("");
    this.print(">>> ドリルクリア。");
    this.el.resultOverlayEl.classList.remove("hidden");
    this.el.resultOverlayEl.replaceChildren(this.buildResultPanel(this.drill));
  }

  /**
   * 達成感を出すための演出付きクリア画面。グリッチ風に文字が定まる「ACCESS GRANTED」の
   * 見出し+走査線(スキャンライン)の一閃で、Loki's Gambitらしいサイバーパンクな
   * 「アクセス成功」の空気を出す。単なる「ドリルクリア」の一言よりも、何を突き止めたのかが
   * 一目でわかる簡易レポート(対象・発見した答え)も添える。
   */
  private buildResultPanel(drill: TrainingDrill): HTMLElement {
    const panel = document.createElement("div");
    panel.className = "training-clear";

    const scanline = document.createElement("div");
    scanline.className = "training-clear__scanline";
    panel.appendChild(scanline);

    const heading = document.createElement("div");
    heading.className = "training-clear__heading";
    heading.textContent = "ACCESS GRANTED";
    heading.dataset.text = "ACCESS GRANTED";
    panel.appendChild(heading);

    const sub = document.createElement("div");
    sub.className = "training-clear__sub";
    sub.textContent = `${drill.icon} ${drill.toolLabel.toUpperCase()} ${drill.tierLabel} — CLEAR`;
    panel.appendChild(sub);

    const report = document.createElement("div");
    report.className = "training-clear__report";
    const reportRow = (label: string, value: string) => {
      const row = document.createElement("div");
      row.className = "training-clear__report-row";
      const labelEl = document.createElement("span");
      labelEl.className = "training-clear__report-label";
      labelEl.textContent = label;
      const valueEl = document.createElement("span");
      valueEl.className = "training-clear__report-value";
      valueEl.textContent = value;
      row.append(labelEl, valueEl);
      return row;
    };
    report.appendChild(reportRow("TARGET", drill.title));
    report.appendChild(reportRow("FOUND", drill.answer));
    panel.appendChild(report);

    const nextTierDrill =
      drill.tier < 3 ? this.training.drills.find((d) => d.tool === drill.tool && d.tier === drill.tier + 1) : null;
    const unlockBanner = document.createElement("div");
    unlockBanner.className = "training-clear__unlock";
    unlockBanner.textContent = nextTierDrill
      ? `🔓 UNLOCKED: ${drill.toolLabel} ${nextTierDrill.tierLabel}`
      : `🏆 ${drill.toolLabel.toUpperCase()} TRACK COMPLETE`;
    panel.appendChild(unlockBanner);

    const actions = document.createElement("div");
    actions.className = "training-clear__actions";
    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "training-link training-clear__back-btn";
    backBtn.textContent = "一覧に戻る";
    backBtn.addEventListener("click", () => this.onFinish?.());
    actions.appendChild(backBtn);
    panel.appendChild(actions);
    return panel;
  }
}
