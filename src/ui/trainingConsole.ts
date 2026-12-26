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
import { setInputValue } from "./autoGrow";
import { BuilderCommand } from "./commandBuilder";
import { ConsoleBase, ConsoleBaseElements } from "./consoleBase";

/**
 * TRAININGモードのコンソールで実行できるコマンドの全て。ストーリーの`ssh`/`sudo`/`submit`等は
 * 含めない(練習対象の3ツール+基本操作のみに絞ることで、ストーリー専用コマンドの存在が
 * 練習環境から漏れ出さないようにする。詳細は`shell/interpreter.ts`の`runLine`コメント参照)。
 */
const TRAINING_COMMANDS: Map<string, Command> = new Map(
  [trainingHelp, ls, cd, pwd, cat, clear, nmap, gobuster, hydra, report].map((c) => [c.name, c]),
);

export interface TrainingConsoleElements extends ConsoleBaseElements {
  titleEl: HTMLElement;
  resultOverlayEl: HTMLElement;
}

/**
 * TRAININGモードのコンソールUI。ストーリーのTerminalと同じ実コマンド(nmap/gobuster/hydra等)を
 * 再利用しつつ、セッション・ミッション状態はストーリーから完全に独立させた専用コンソール
 * (DefenseConsoleと同様、TERMINALとは別の専用ウィンドウとして振る舞う)。
 */
/** 「答えになり得る」トークンの抽出。数字を含む / パス / 6文字以上、を目安に拾う
 *  (nmap の "tcp"/"open" のような一般語を弾きつつ、ポート番号・パス・パスワードは残す)。
 *  gobuster の答えは `/backup-2024` や `/.git` のように先頭の `/` を含むため、`/` 始まりも1語として拾う。 */
function extractAnswerTokens(line: string): string[] {
  const raw = line.match(/(?:\/\.?)?[A-Za-z0-9][A-Za-z0-9._/:@#-]{1,}/g) ?? [];
  return raw
    .map((t) => t.replace(/[.,:;)\]]+$/, ""))
    .filter((t) => t.length >= 2 && (/\d/.test(t) || t.includes("/") || t.length >= 6));
}

export class TrainingConsole extends ConsoleBase<TrainingConsoleElements> {
  private ctx: CommandContext | null = null;
  private drill: TrainingDrill | null = null;
  private onFinish: (() => void) | null = null;
  /** ドリル中に画面へ出た「答え候補」トークン(`report` のパーツ選択候補、`ctx.training` 経由で参照)。 */
  private discoveredAnswers: string[] = [];

  constructor(
    el: TrainingConsoleElements,
    private readonly training: TrainingManager,
  ) {
    super(el);
  }

  start(drill: TrainingDrill, onFinish: () => void): void {
    this.drill = drill;
    this.onFinish = onFinish;
    this.el.screenEl.querySelectorAll(".line").forEach((l) => l.remove());
    this.el.resultOverlayEl.classList.add("hidden");
    this.el.resultOverlayEl.replaceChildren();
    this.el.titleEl.textContent = `training-range: ${drill.tool}`;

    this.discoveredAnswers = [];
    const session = new SessionState(createTrainingRangeFileSystem(), { hostname: "training-range" });
    const scan = (line: string): void => {
      for (const token of extractAnswerTokens(line)) {
        if (!this.discoveredAnswers.includes(token)) this.discoveredAnswers.push(token);
      }
      // 直近40件に丸める(古い出力の候補が延々と残らないように)。
      if (this.discoveredAnswers.length > 40) this.discoveredAnswers.splice(0, this.discoveredAnswers.length - 40);
    };
    this.ctx = {
      session,
      missions: new MissionManager(),
      chat: new ChatManager(),
      bank: new BankManager(),
      print: (line = "") => {
        this.print(line);
        scan(line);
      },
      // TRAININGはストーリーから独立(gameStateを持たない)ため、証拠観測は行わず表示のみ。
      printContent: (line = "") => {
        this.print(line);
        scan(line);
      },
      printError: (line = "") => {
        this.printError(line);
        scan(line);
      },
      clear: () => this.clearScreen(),
      // TRAININGモードのコマンド(nmap/gobuster/hydra/ls/cd/cat/pwd/clear/report)は
      // パスワード入力等の対話を発生させないため、requestLineは呼ばれない想定。
      requestLine: () => Promise.resolve(""),
      training: { drill, onSolved: () => this.finish(), discoveredAnswers: this.discoveredAnswers },
    };
    this.updatePromptLabel();

    // 概念解説(explanation)は詳細画面ですでに読んでいるため、ここでは再掲しない
    // (同じ長文を2回読ませるのは初心者の離脱要因になる。詳細はdesign memo参照)。
    // コンソール側は「今すぐ何をするか」の行動情報だけに絞る。
    this.print(`ドリル: ${drill.toolLabel} ${drill.tierLabel} — ${drill.title}`);
    this.print("");
    for (const line of drill.objective) this.print(line);
    this.print("");
    this.printHint(drill.syntax);
    this.print("");
    // 狭い画面(スマホ幅)では setInputModeIntent の中で parts に落とし込まれる。
    this.setInputModeIntent("typed", { silent: true });
    // 前回の途中で選んだコマンドや値を持ち越さない。
    this.builder.reset();
    // 初期状態ではフォーカスを当てない(スマホでソフトキーボードが不用意に開くのを防ぐ)。
  }

  /** ヒント行を「入力欄にセット」ボタン付きで表示する。「コマンドの打ち方が分からない」という
   *  初心者の詰まりに対応する最小コストの手当て(ステップ実行式の全面改修は見送った、design memo参照)。
   *  ボタンは値をセットするだけで実行はしない(押すのはあくまでプレイヤー自身)。 */
  private printHint(syntax: string): void {
    const row = document.createElement("div");
    row.className = "line training-hint-row";
    const text = document.createElement("span");
    text.textContent = `ヒント: このコマンドで始めよう → ${syntax}`;
    row.append(text);
    // 「入力欄にセット」は手打ちモードへの導線。手打ちが使えない状況(スマホ幅 / independent)では
    // 出さない(パーツ選択で同じコマンドを組み立てられる)。ヒント文そのものは残す。
    if (this.canToggleMode()) {
      const fillBtn = document.createElement("button");
      fillBtn.type = "button";
      fillBtn.className = "training-hint-row__fill-btn";
      fillBtn.textContent = "入力欄にセット";
      fillBtn.addEventListener("click", () => {
        if (this.mode !== "typed") this.setInputModeIntent("typed");
        setInputValue(this.el.inputEl, syntax);
        this.focus();
      });
      row.append(fillBtn);
    }
    this.el.screenEl.insertBefore(row, this.el.inputRowEl);
    this.el.screenEl.scrollTop = this.el.screenEl.scrollHeight;
  }

  private updatePromptLabel(): void {
    if (!this.ctx) return;
    this.setPrompt(this.ctx.session.prompt);
  }

  protected buildCommandSpecs(): BuilderCommand[] {
    if (!this.ctx) return [];
    const ctx = this.ctx;
    return [...TRAINING_COMMANDS.values()].map((cmd) => ({
      name: cmd.name,
      summary: cmd.summary,
      usage: cmd.usage,
      // 練習対象コマンドは少数の一体化したセットのため、タブ分けせず単一の一覧のままにする。
      category: "コマンド",
      // スマホ幅の一覧では、練習中のツールと報告を先頭に出す(全件に順番を付け「その他」には畳まない)。
      primaryOrder: this.commandOrder(cmd.name),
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

  private commandOrder(name: string): number {
    const order = [this.drill?.tool, "report", "ls", "cd", "cat", "pwd", "clear", "help"];
    const index = order.indexOf(name);
    return index === -1 ? order.length : index;
  }

  protected submitLine(value: string): void {
    // drill.completedは「一度でもクリアしたか」を表すフラグ(次tierの解放判定に使う)であり、
    // ここでガードすると「もう一度挑戦する」で開き直した際に一切コマンドを実行できなくなる
    // 不具合になっていた(2026-07-27修正)。
    if (!this.ctx || !this.drill) return;
    this.print(`${this.el.promptEl.textContent}${value}`);
    void this.dispatch(value);
  }

  private async dispatch(value: string): Promise<void> {
    if (!this.ctx) return;
    this.el.inputEl.disabled = true;
    const commandName = value.trim().split(/\s+/)[0]?.toLowerCase();
    this.slowPrint = TRAINING_COMMANDS.get(commandName ?? "")?.category === "tool";
    this.resetTypewriterQueue();
    try {
      await runLine(value, this.ctx, TRAINING_COMMANDS);
    } finally {
      this.el.inputEl.disabled = this.mode === "parts";
      this.updatePromptLabel();
      if (this.mode === "parts") {
        this.builder.render();
      }
      if (this.mode !== "parts") {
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
    // stopPropagationしないと、クリックが親のtrainingOverlayへバブリングし、
    // 一覧に戻った直後に(表示上は消えている)入力欄へfocus()が呼ばれてしまう。
    backBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.onFinish?.();
    });
    actions.appendChild(backBtn);
    panel.appendChild(actions);
    return panel;
  }
}
