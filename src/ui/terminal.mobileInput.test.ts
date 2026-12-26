import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInitialFileSystem } from "../fs/world";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import type { CommandContext } from "../shell/context";
import { SessionState } from "../shell/session";
import { report } from "../commands/training";
import { runLine } from "../shell/interpreter";
import { TrainingManager } from "../missions/trainingManager";
import { createInitialGameStateData, GameState } from "../state/gameState";
import { Terminal } from "./terminal";
import { TrainingConsole, TrainingConsoleElements } from "./trainingConsole";

/** `window.matchMedia` を jsdom に生やして、狭い画面(スマホ幅)判定を制御する。 */
function setViewport(narrow: boolean): void {
  window.matchMedia = ((query: string) => ({
    matches: narrow,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

interface Harness {
  terminal: Terminal;
  screen: HTMLElement;
  input: HTMLTextAreaElement;
  builder: HTMLElement;
  modeToggle: HTMLElement;
  windowStack: HTMLElement;
  gameState: GameState;
  ctx: CommandContext;
}

function makeTerminal(gameState: GameState = new GameState()): Harness {
  const screen = document.createElement("div");
  const inputRow = document.createElement("div");
  screen.appendChild(inputRow);
  const input = document.createElement("textarea");
  const prompt = document.createElement("span");
  const windowStack = document.createElement("div");

  const modeToggle = document.createElement("div");
  modeToggle.className = "mode-toggle";
  for (const m of ["typed", "parts"]) {
    const btn = document.createElement("button");
    btn.className = "mode-toggle__btn";
    btn.dataset.mode = m;
    modeToggle.appendChild(btn);
  }

  const builder = document.createElement("div");
  const terminal = new Terminal(
    screen,
    input,
    prompt,
    new SessionState(createInitialFileSystem()),
    new MissionManager(),
    new ChatManager(),
    new BankManager(),
    {
      modeToggleEl: modeToggle,
      windowStackEl: windowStack,
      builderContainerEl: builder,
      builderExecuteBtn: document.createElement("button"),
      builderCancelBtn: document.createElement("button"),
      shortcutsEl: document.createElement("div"),
      inputRowEl: inputRow,
      mobileExecBtn: document.createElement("button"),
      mobileClearBtn: document.createElement("button"),
    },
    gameState,
  );
  const ctx = (terminal as unknown as { ctx: CommandContext }).ctx;
  return { terminal, screen, input, builder, modeToggle, windowStack, gameState, ctx };
}

const savedMatchMedia = window.matchMedia;
afterEach(() => {
  window.matchMedia = savedMatchMedia;
});

describe("スマホ幅の TERMINAL は手打ちを要求しない", () => {
  beforeEach(() => setViewport(true));

  it("起動時からパーツ選択に固定され、切替バーは出ない", () => {
    const h = makeTerminal();
    expect(h.modeToggle.hidden).toBe(true);
    expect(h.windowStack.classList.contains("window-stack--split")).toBe(true);
    expect(h.input.disabled).toBe(true);
  });

  it("ssh のパスワード入力は、確認済み認証情報のタップ式ピッカーになる(キーボードを開かない)", async () => {
    const h = makeTerminal(new GameState({ ...createInitialGameStateData(), discoveredCredentials: ["MindTheGap1"] }));
    const pending = h.ctx.requestLine("user@10.0.2.50's password: ", { mask: true });

    // COMMAND BUILDER 面ではなくターミナル出力行として出す(ビルダーの reset() に消されないため)。
    const pick = h.screen.querySelector(".credential-pick");
    expect(pick).toBeTruthy();
    expect(h.builder.querySelector(".credential-pick")).toBeNull();
    // 入力欄は disabled のまま = ソフトキーボードを誘発しない。
    expect(h.input.disabled).toBe(true);

    const chip = [...pick!.querySelectorAll<HTMLButtonElement>("button.cb-chip")].find(
      (b) => b.textContent === "MindTheGap1",
    );
    expect(chip).toBeTruthy();
    chip!.click();
    await expect(pending).resolves.toBe("MindTheGap1");
    // 選んだあとはピッカー行が消える。
    expect(h.screen.querySelector(".credential-pick")).toBeNull();
  });

  it("確認済み認証情報が無いときは候補を出さず、「やめる」で抜けられる(3回リトライに閉じ込めない)", async () => {
    const h = makeTerminal();
    const pending = h.ctx.requestLine("Password: ", { mask: true });

    const pick = h.screen.querySelector(".credential-pick");
    expect(pick).toBeTruthy();
    expect(pick!.querySelectorAll("button.cb-chip")).toHaveLength(0);
    expect(pick!.textContent).toContain("依頼メール");

    const cancel = pick!.querySelector<HTMLButtonElement>("button.credential-pick__cancel");
    expect(cancel).toBeTruthy();
    cancel!.click();
    await expect(pending).resolves.toBe("");
  });

  it("チュートリアルの表示可否はボタンで選ぶ(文字入力を強制しない)", async () => {
    const h = makeTerminal();
    const done = h.terminal.runOnboardingTutorial();

    const row = h.screen.querySelector(".terminal-choice-row");
    expect(row).toBeTruthy();
    const labels = [...row!.querySelectorAll("button.terminal-choice-btn")].map((b) => b.textContent);
    expect(labels).toEqual(["説明を見る", "スキップ"]);
    // 選択が済むまで通常入力はブロック。
    expect(h.input.disabled).toBe(true);

    const skip = [...row!.querySelectorAll<HTMLButtonElement>("button.terminal-choice-btn")].find(
      (b) => b.textContent === "スキップ",
    );
    skip!.click();
    await done;

    expect(h.screen.textContent).toContain("説明は省略します");
    // マスク入力欄が有効化される場面はどこにも無い。
    expect(h.input.disabled).toBe(true);
  });

  it("チュートリアル本文は COMMAND BUILDER 版になり、手打ち前提の文言を含まない", async () => {
    const h = makeTerminal();
    const done = h.terminal.runOnboardingTutorial();
    const see = h.screen.querySelector<HTMLButtonElement>("button.terminal-choice-btn");
    see!.click(); // 「説明を見る」
    await done;

    const text = h.screen.textContent ?? "";
    expect(text).toContain("COMMAND BUILDER");
    expect(text).toContain("一覧から ssh を選び");
    expect(text).not.toContain("キーボードで直接コマンドを打って");
    expect(text).not.toContain("「パーツ選択」ボタンをタップ");
  });

  it("discoveredCredentials 未保持・independent の旧セーブから再開しても詰まらない", async () => {
    const legacy = createInitialGameStateData() as unknown as Record<string, unknown>;
    delete legacy.discoveredCredentials;
    legacy.assistanceMode = "independent";
    const gs = GameState.fromJSON(legacy as never);

    const h = makeTerminal(gs);
    h.terminal.applyAssistanceMode(gs.data.assistanceMode);
    expect(h.modeToggle.hidden).toBe(true);
    expect(h.windowStack.classList.contains("window-stack--split")).toBe(true);

    const pending = h.ctx.requestLine("pw: ", { mask: true });
    const pick = h.screen.querySelector(".credential-pick");
    expect(pick).toBeTruthy();
    pick!.querySelector<HTMLButtonElement>("button.credential-pick__cancel")!.click();
    await expect(pending).resolves.toBe("");
  });
});

describe("PC幅の TERMINAL は従来どおり(回帰ガード)", () => {
  beforeEach(() => setViewport(false));

  it("guided ではパスワード入力欄が有効化される(手打ちで入れられる)", async () => {
    const h = makeTerminal(new GameState({ ...createInitialGameStateData(), discoveredCredentials: ["MindTheGap1"] }));
    const pending = h.ctx.requestLine("Password: ", { mask: true });

    expect(h.screen.querySelector(".credential-pick")).toBeNull();
    expect(h.input.disabled).toBe(false);

    h.terminal.interrupt(); // ダングリング Promise を後始末(Ctrl+C 相当)
    await expect(pending).resolves.toBe("");
  });

  it("チュートリアル本文は手打ち版のまま", async () => {
    const h = makeTerminal();
    const done = h.terminal.runOnboardingTutorial();
    h.screen.querySelector<HTMLButtonElement>("button.terminal-choice-btn")!.click(); // 「説明を見る」
    await done;

    const text = h.screen.textContent ?? "";
    expect(text).toContain("キーボードで直接コマンドを打って");
    expect(text).not.toContain("COMMAND BUILDER");
  });
});

describe("プロンプト保留中に画面幅が PC 側へまたいでも二重入力にならない", () => {
  it("認証情報ピッカー保留中に PC 幅へ変わると、ピッカーは畳まれ Promise は空文字で解決する", async () => {
    setViewport(true);
    const h = makeTerminal(new GameState({ ...createInitialGameStateData(), discoveredCredentials: ["MindTheGap1"] }));
    const pending = h.ctx.requestLine("pw: ", { mask: true });
    expect(h.screen.querySelector(".credential-pick")).toBeTruthy();

    // 画面幅が PC 側へ。各コンソールの refreshResponsiveMode 相当。
    setViewport(false);
    h.terminal.refreshResponsiveMode();

    expect(h.screen.querySelector(".credential-pick")).toBeNull();
    await expect(pending).resolves.toBe("");
  });

  it("チュートリアルの選択待ち中に PC 幅へ変わっても、選ぶまで入力欄はブロックされたまま", () => {
    setViewport(true);
    const h = makeTerminal();
    void h.terminal.runOnboardingTutorial();
    expect(h.input.disabled).toBe(true);

    setViewport(false);
    h.terminal.refreshResponsiveMode();

    // モードは typed になるが、選択が済むまで入力欄は伏せたまま。
    expect(h.input.disabled).toBe(true);
    expect(h.screen.querySelector(".terminal-choice-row")).toBeTruthy();
  });
});

/** TrainingConsole 用の最小ハーネス。 */
function makeTrainingConsole(): {
  console: TrainingConsole;
  screen: HTMLElement;
  modeToggle: HTMLElement;
  windowStack: HTMLElement;
  training: TrainingManager;
} {
  const screen = document.createElement("div");
  const inputRow = document.createElement("div");
  screen.appendChild(inputRow);
  const windowStack = document.createElement("div");
  const modeToggle = document.createElement("div");
  modeToggle.className = "mode-toggle";
  for (const m of ["typed", "parts"]) {
    const btn = document.createElement("button");
    btn.className = "mode-toggle__btn";
    btn.dataset.mode = m;
    modeToggle.appendChild(btn);
  }
  const el: TrainingConsoleElements = {
    screenEl: screen,
    titleEl: document.createElement("div"),
    resultOverlayEl: document.createElement("div"),
    modeToggleEl: modeToggle,
    windowStackEl: windowStack,
    builderContainerEl: document.createElement("div"),
    builderExecuteBtn: document.createElement("button"),
    builderCancelBtn: document.createElement("button"),
    inputRowEl: inputRow,
    inputEl: document.createElement("textarea"),
    promptEl: document.createElement("span"),
    mobileExecBtn: document.createElement("button"),
    mobileClearBtn: document.createElement("button"),
  };
  const training = new TrainingManager();
  return { console: new TrainingConsole(el, training), screen, modeToggle, windowStack, training };
}

describe("スマホ幅の TRAINING コンソールも同じ制約が働く", () => {
  afterEach(() => {
    window.matchMedia = savedMatchMedia;
  });

  it("パーツ選択固定・切替バー非表示、ヒントの「入力欄にセット」ボタンを出さない", () => {
    setViewport(true);
    const h = makeTrainingConsole();
    h.console.start(h.training.drills[0], () => {});

    expect(h.modeToggle.hidden).toBe(true);
    expect(h.windowStack.classList.contains("window-stack--split")).toBe(true);
    expect(h.screen.querySelector(".training-hint-row__fill-btn")).toBeNull();
    // ヒント文そのものは残る。
    expect(h.screen.textContent).toContain("このコマンドで始めよう");
  });

  it("PC 幅では従来どおり「入力欄にセット」ボタンを出す", () => {
    setViewport(false);
    const h = makeTrainingConsole();
    h.console.start(h.training.drills[0], () => {});

    expect(h.modeToggle.hidden).toBe(false);
    expect(h.screen.querySelector(".training-hint-row__fill-btn")).toBeTruthy();
  });

  it("report の答え候補は、ドリル中に画面へ出たトークンから拾う(自由入力なし)", () => {
    setViewport(true);
    const h = makeTrainingConsole();
    h.console.start(h.training.drills[0], () => {});
    const ctx = (h.console as unknown as { ctx: CommandContext }).ctx;

    // report のスロットに自由入力欄は無い。
    expect(report.parts!.some((s) => s.allowFreeText)).toBe(false);
    expect(report.parts![0].getChoices(ctx)).not.toContain("8080/tcp");

    // ツール出力が画面に出ると、答えになり得るトークンが候補に載る。
    ctx.print("PORT   STATE SERVICE");
    ctx.print("8080/tcp open  http-proxy");
    const choices = report.parts![0].getChoices(ctx);
    expect(choices).toContain("8080/tcp");
    expect(choices).not.toContain("open"); // 一般語は拾わない
  });
});

describe.concurrent("スマホ幅では全ドリルをタップだけでクリアできる", () => {
  beforeEach(() => setViewport(true));

  const drills = new TrainingManager().drills;
  it.each(drills.map((d) => [d.id, d] as const))("%s", async (_id, target) => {
    const h = makeTrainingConsole();
    const drill = h.training.drills.find((d) => d.id === target.id)!;
    h.console.start(drill, () => {});
    const ctx = (h.console as unknown as { ctx: CommandContext }).ctx;

    await runLine(drill.syntax, ctx);
    const choices = report.parts![0].getChoices(ctx);
    // 候補のどれかが正解として受理されること(正解の表記ゆれは report 側が吸収する)。
    const accepted = choices.filter((choice) => {
      drill.completed = false;
      void report.run([choice], ctx);
      return drill.completed;
    });
    expect(accepted.length).toBeGreaterThan(0);
  }, 20000);
});

describe("練習を始め直したときの選択状態", () => {
  beforeEach(() => setViewport(true));

  it("前の練習で選びかけたコマンドを、次の練習に持ち越さない", () => {
    const h = makeTrainingConsole();
    const builder = (h.console as unknown as { el: { builderContainerEl: HTMLElement } }).el.builderContainerEl;
    h.console.start(h.training.drills[0], () => {});
    const chip = [...builder.querySelectorAll<HTMLButtonElement>(".cb-chip--command")].find((c) => c.textContent === "nmap")!;
    chip.click();
    expect(builder.querySelector(".command-builder__step-title")?.textContent).toBe("nmap");

    h.console.start(h.training.drills[3], () => {});
    expect(builder.querySelector(".command-builder__step")).toBeNull();
  });
});
