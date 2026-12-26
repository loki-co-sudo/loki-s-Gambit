import {
  DefenseCommandContext,
  DEFENSE_COMMANDS,
  isDefenseCommandAvailable,
  runDefenseLine,
} from "../defense/commands";
import { createBoss1Scenario, DefenseEngine, DefenseScenario, KILL_CHAIN_STAGES } from "../defense/engine";
import { GameState } from "../state/gameState";
import { BuilderCommand } from "./commandBuilder";
import { ConsoleBase, ConsoleBaseElements } from "./consoleBase";

export interface DefenseConsoleElements extends ConsoleBaseElements {
  stageBarEl: HTMLElement;
  stageLabelEl: HTMLElement;
  timerEl: HTMLElement;
  resultOverlayEl: HTMLElement;
}

const PROMPT = "incident-response$ ";

/**
 * 防御パート(インシデントレスポンス)のボス戦UI。通常のTerminalとは別の専用コンソールとして
 * 前面に出る(設計メモ「防御パートの設計」参照)。DefenseEngineをリアルタイムで進行させつつ、
 * 手打ち/パーツ選択の両方の入力方式に対応する。
 */
export class DefenseConsole extends ConsoleBase<DefenseConsoleElements> {
  private engine: DefenseEngine | null = null;
  private ctx: DefenseCommandContext | null = null;
  private onFinish: ((won: boolean) => void) | null = null;
  private scenarioFactory: () => DefenseScenario = createBoss1Scenario;
  /** 時間制限なしのチュートリアルで、どのコマンド名の解説(`DefenseCommand.tutorialNote`)を
   *  既に表示したか(2026-07-28新設)。コマンド名ごとに一度だけ表示するための管理。 */
  private explainedCommands = new Set<string>();
  /** AEGIS Final の `trace` / `connect` がルート確定に使う。ボス1〜3では渡さない(undefined)。 */
  private readonly gameState?: GameState;
  /** 勝利時、`>>> 対応完了` の直後に添える1行(報酬の [BANK] 行など)。省略時は何も足さない。 */
  private winNotice: string | null = null;
  /** TRUST PROPAGATION(`docs/04`)の仮組み表示に使う、まだ COMPROMISED になっていない地域。 */
  private trustRegionsRemaining: string[] = [];

  constructor(el: DefenseConsoleElements, gameState?: GameState) {
    super(el);
    this.gameState = gameState;
    this.setPrompt(PROMPT);
  }

  /** scenarioFactory省略時は訓練用のcreateBoss1Scenarioのまま。ストーリー上のボス戦
   *  (ショック演出後のボス1、今後のボス2・3)は個別のシナリオを渡す(2026-07-27新設)。 */
  start(
    onFinish: (won: boolean) => void,
    scenarioFactory: () => DefenseScenario = createBoss1Scenario,
    winNotice: string | null = null,
  ): void {
    this.onFinish = onFinish;
    this.scenarioFactory = scenarioFactory;
    this.winNotice = winNotice;
    this.explainedCommands.clear();
    // 入力行は画面(screenEl)の子要素として常駐しているため、それ以外の出力行だけを消す。
    this.clearScreen();
    this.newBlock();
    this.el.resultOverlayEl.classList.add("hidden");
    this.el.resultOverlayEl.replaceChildren();

    this.engine = new DefenseEngine(this.scenarioFactory, {
      onTick: () => this.renderStageBar(),
      onStageAdvance: () => {
        this.renderStageBar();
        this.newBlock();
        this.printError("--- 侵攻が一段階進行した ---");
        this.advanceTrustPropagation();
      },
      onWin: () => this.finish(true),
      onLose: () => this.finish(false),
    });
    this.ctx = {
      engine: this.engine,
      print: (line = "") => this.print(line),
      printError: (line = "") => this.printError(line),
      // AEGIS Final のシナリオでのみ gameState を渡す(trace / connect のルート確定用)。
      gameState: this.engine.routeActions ? this.gameState : undefined,
    };

    this.print(`インシデント発生: ${this.engine.title}`);
    if (this.engine.routeActions) {
      // Final では、それまでの防御戦で覚えた操作をもう説明しない。AEGIS の生ログと
      // Loki の短い割り込みだけで「何が起きているか」を見せ、最終戦らしさを台詞量で作らない。
      this.print("[AEGIS] INCIDENT: TRUST PROPAGATION DETECTED");
      this.print("[AEGIS] UK TRUST PATH: COMPROMISED");
      this.print("[AEGIS] CONTAINMENT REQUIRED");
      this.print("");
      this.print("[LOKI] 間に合ったね。");
      this.print("");
      this.print("[AEGIS] TRUST PROPAGATION: UK COMPROMISED / EU PENDING / US PENDING / CLOUD PENDING / TELCO PENDING / ENERGY PENDING");
      this.trustRegionsRemaining = ["EU", "US", "CLOUD", "TELCO", "ENERGY"];
    } else {
      this.print("ps / ss / crontab -l で調査し、kill / block / remove で対応せよ。");
      this.print("キルチェーンが最終段階に達する前に、悪性のプロセス・通信・永続化を全て断つこと。");
    }
    this.print("");
    this.renderStageBar();
    // 狭い画面(スマホ幅)では setInputModeIntent の中で parts に落とし込まれる。
    this.setInputModeIntent("typed", { silent: true });
    // 前回の途中で選んだコマンドや値を持ち越さない。
    this.builder.reset();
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
    this.newBlock();
    this.print("");
    this.printError(">>> 対応を中断し、現場から退避した。");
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
    if (this.engine.isUntimed) {
      this.el.timerEl.textContent = "時間制限なし";
    } else {
      const remainMs = Math.max(0, snap.stageDurationMs - snap.stageElapsedMs);
      this.el.timerEl.textContent = `残り ${Math.ceil(remainMs / 1000)}秒`;
    }
  }

  /** TRUST PROPAGATION(`docs/04`)の仮組み。侵攻が一段進むごとに地域を1つ COMPROMISED にする。
   * Final の Loki は3回だけ喋る。思想を完成した文章で説明せず、AEGIS の状態変化の間に
   * 半分だけ置いて、残りはプレイヤーが状況から読む。 */
  private advanceTrustPropagation(): void {
    const region = this.trustRegionsRemaining.shift();
    if (!region) return;
    this.printError(`[AEGIS] TRUST PROPAGATION: ${region} COMPROMISED`);
    if (region === "EU") {
      this.print("[LOKI] 一つずつ破る必要なんてないんだよ、賢明なハッカー君。");
    } else if (region === "CLOUD") {
      this.print("[LOKI] 扉を開けているのは、僕じゃない。");
    }
  }

  protected buildCommandSpecs(): BuilderCommand[] {
    if (!this.ctx) return [];
    const ctx = this.ctx;
    return [...DEFENSE_COMMANDS.values()]
      .filter((cmd) => isDefenseCommandAvailable(cmd, ctx))
      .map((cmd) => ({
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

  protected submitLine(value: string): void {
    if (!this.engine || !this.ctx || this.engine.currentOutcome !== "ongoing") return;
    this.printCommand(`${PROMPT}${value}`);
    // 防御コマンドは待ちを挟まず終わる。実行中の印は、出た行を今回の結果として光らせるため。
    this.running = true;
    try {
      runDefenseLine(value, this.ctx);
    } finally {
      this.running = false;
    }
    this.explainFirstUse(value);
    if (this.mode === "parts") this.builder.render();
    if (this.mode !== "parts") this.focus();
  }

  /** 時間制限なしのチュートリアルでは、コマンド名ごとに初回だけ解説を添える。「何を分析して、何を実行する
   *  コマンドか」を学びながら進める狙い。先に出すと狭い画面で結果が隠れるため、結果の下に出す。 */
  private explainFirstUse(value: string): void {
    if (!this.engine?.isUntimed || this.engine.currentOutcome !== "ongoing") return;
    const name = value.trim().split(/\s+/)[0];
    const cmd = DEFENSE_COMMANDS.get(name);
    if (!cmd?.tutorialNote || this.explainedCommands.has(name)) return;
    this.explainedCommands.add(name);
    this.print("");
    for (const line of cmd.tutorialNote) this.printGuide(line);
    this.print("");
  }

  private finish(won: boolean): void {
    this.print("");
    if (won) {
      this.print(">>> 対応完了。侵入を排除した。");
      if (this.winNotice) this.print(this.winNotice);
    } else {
      this.printError(">>> 対応失敗。目標を奪われた。");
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
      // stopPropagationしないと、クリックが親のdefenseOverlayへバブリングし、
      // 退出/リトライ操作の直後に(表示上は消えている)入力欄へfocus()が呼ばれてしまう。
      retryBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const onFinish = this.onFinish;
        // winNotice(報酬の [BANK] 行など)もリトライ後まで引き継ぐ。3引数目を省略すると
        // start が null で上書きし、リトライで勝ったときに勝利ログの [BANK] 行が消える。
        if (onFinish) this.start(onFinish, this.scenarioFactory, this.winNotice);
      });
      actions.appendChild(retryBtn);
    }
    const exitBtn = document.createElement("button");
    exitBtn.type = "button";
    exitBtn.className = "cb-btn cb-btn--clear";
    exitBtn.textContent = "退出する";
    exitBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const onFinish = this.onFinish;
      this.stop();
      onFinish?.(won);
    });
    actions.appendChild(exitBtn);
    panel.appendChild(actions);
    return panel;
  }
}
