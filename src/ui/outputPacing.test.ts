import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialFileSystem } from "../fs/world";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { SessionState } from "../shell/session";
import { GameState } from "../state/gameState";
import { Terminal } from "./terminal";

/** 出力は「間 → 塊で一度に」出る。1文字ずつ流さない(実機の端末に合わせる)。 */

const el = <K extends keyof HTMLElementTagNameMap>(tag: K) => document.createElement(tag);

function setup() {
  const screen = el("div");
  const inputRow = el("div");
  screen.appendChild(inputRow);
  const input = el("textarea");
  const session = new SessionState(createInitialFileSystem());
  const missions = new MissionManager();
  const terminal = new Terminal(screen, input, el("span"), session, missions, new ChatManager(), new BankManager(), {
    modeToggleEl: el("div"),
    windowStackEl: el("div"),
    builderContainerEl: el("div"),
    builderExecuteBtn: el("button"),
    builderCancelBtn: el("button"),
    shortcutsEl: el("div"),
    inputRowEl: inputRow,
    mobileExecBtn: el("button"),
    mobileClearBtn: el("button"),
  }, new GameState());
  const type = (line: string) => {
    input.value = line;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  };
  const lines = () => [...screen.querySelectorAll(".line")].map((l) => l.textContent ?? "");
  const promptHidden = () => inputRow.classList.contains("input-row--running");
  return { terminal, screen, input, session, missions, type, lines, promptHidden };
}

describe("コマンド出力の間", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("設定の塊は一度に出て、結果は間を置いて出る。終わるまでプロンプトを隠す", async () => {
    const t = setup();
    t.type("gobuster dir -u http://10.0.2.46");
    await vi.advanceTimersByTimeAsync(0);
    expect(t.lines()).toContain("Starting gobuster in directory enumeration mode");
    expect(t.lines().some((l) => l.includes("(Status:"))).toBe(false);
    expect(t.promptHidden()).toBe(true);

    await vi.advanceTimersByTimeAsync(20000);
    expect(t.lines()).toContain("Finished");
    expect(t.promptHidden()).toBe(false);
  });

  it("実行中は次のコマンドを受け付けず、画面のタップで残りを一度に出す", async () => {
    const t = setup();
    t.type("nmap 10.0.2.46");
    await vi.advanceTimersByTimeAsync(0);
    t.type("whoami");
    expect(t.lines().some((l) => l.includes("whoami"))).toBe(false);

    t.screen.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.lines().some((l) => l.startsWith("Nmap done"))).toBe(true);
    expect(t.promptHidden()).toBe(false);

    // 早送りは次のコマンドへ持ち越さない。
    t.type("nmap 10.0.2.46");
    await vi.advanceTimersByTimeAsync(0);
    expect(t.promptHidden()).toBe(true);
  });

  it("ssh は接続を待ってからパスワードを尋ね、尋ねている間はプロンプト行を出す", async () => {
    const t = setup();
    t.type("ssh user@10.0.2.50");
    await vi.advanceTimersByTimeAsync(100);
    expect(t.promptHidden()).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(t.promptHidden()).toBe(false);
  });

  it("Ctrl+C で打ち切ると、続きは出ない", async () => {
    const t = setup();
    t.type("nmap 10.0.2.46");
    await vi.advanceTimersByTimeAsync(0);
    t.terminal.interrupt();
    expect(t.promptHidden()).toBe(false);
    await vi.advanceTimersByTimeAsync(20000);
    expect(t.lines().at(-1)).toBe("^C");
  });

  it("接続中に別のミッションを開いても、前の接続や出力を持ち込まない", async () => {
    const t = setup();
    t.type("ssh user@10.0.2.50");
    await vi.advanceTimersByTimeAsync(1000);
    t.input.focus();
    for (const key of "MindTheGap1") t.input.dispatchEvent(new KeyboardEvent("keydown", { key }));
    t.input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    await vi.advanceTimersByTimeAsync(10);

    t.terminal.startMission(t.missions.missions.find((m) => m.id === "log-analysis")!);
    await vi.advanceTimersByTimeAsync(20000);
    expect(t.session.isRemote).toBe(false);
    expect(t.lines().some((l) => l.includes("Welcome"))).toBe(false);
    expect(t.promptHidden()).toBe(false);

    t.type("whoami");
    await vi.advanceTimersByTimeAsync(0);
    expect(t.lines().at(-1)).toBe("user");
  });
});

/** jsdom は配置を計算しないため、1行 20px・表示 200px の画面として寸法を与える。 */
function layout(screen: HTMLElement) {
  const rows = () => [...screen.querySelectorAll<HTMLElement>(".line")];
  let top = 0;
  Object.defineProperties(screen, {
    clientHeight: { get: () => 200 },
    scrollHeight: { get: () => rows().length * 20 + 20 },
    scrollTop: { get: () => top, set: (v: number) => (top = Math.max(0, Math.min(v, Math.max(0, rows().length * 20 - 180)))) },
  });
  const original = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const i = rows().indexOf(this);
    return i === -1 ? original.call(this) : ({ top: i * 20 - top, bottom: i * 20 + 20 - top } as DOMRect);
  });
  return { rows, topOf: (row: HTMLElement) => rows().indexOf(row) * 20 - top };
}

describe("実行結果の見せ方", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("画面より長い結果は、末尾へ飛ばず打ったコマンドの行から見せ、続きをボタンで送れる", async () => {
    const t = setup();
    const { rows, topOf } = layout(t.screen);
    t.type("help");
    await vi.advanceTimersByTimeAsync(0);
    const command = rows().find((r) => r.classList.contains("line--command"))!;
    expect(rows().length).toBeGreaterThan(12);
    expect(topOf(command)).toBeGreaterThanOrEqual(0);
    expect(topOf(command)).toBeLessThan(20);

    const more = t.screen.querySelector<HTMLElement>(".screen-more")!;
    expect(more.hidden).toBe(false);
    for (let i = 0; i < 20 && !more.hidden; i++) more.querySelector("button")!.click();
    expect(more.hidden).toBe(true);
    expect(topOf(rows().at(-1)!)).toBeLessThan(200);
  });

  it("間を置いて届く結果は、末尾まで追いかけて見せる", async () => {
    const t = setup();
    const { rows, topOf } = layout(t.screen);
    t.type("gobuster dir -u http://10.0.2.46");
    let seen = 0;
    for (let ms = 0; ms < 20000 && t.promptHidden(); ms += 10) {
      await vi.advanceTimersByTimeAsync(10);
      const last = rows().at(-1)!;
      if (last.classList.contains("line--hit")) {
        seen++;
        expect(topOf(last)).toBeLessThan(200);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("次のコマンドを打つと、前の出力は暗くなり、今回の結果と見分けられる", async () => {
    const t = setup();
    t.type("whoami");
    await vi.advanceTimersByTimeAsync(0);
    t.type("pwd");
    await vi.advanceTimersByTimeAsync(0);
    const rows = [...t.screen.querySelectorAll(".line")];
    const from = rows.findIndex((r) => r.classList.contains("line--command") && !r.classList.contains("line--past"));
    expect(rows[from].textContent).toContain("pwd");
    expect(rows.slice(0, from).every((r) => r.classList.contains("line--past"))).toBe(true);
    expect(rows.slice(from).some((r) => r.classList.contains("line--past"))).toBe(false);
  });

  it.each(["待つ", "Ctrl+C"])("チュートリアルは結果を先に見せ、間を置いてから次の案内を出す(%s)", async (how) => {
    const t = setup();
    const done = t.terminal.runOnboardingTutorial();
    t.screen.querySelector<HTMLButtonElement>("button.terminal-choice-btn")!.click();
    await done;
    t.type("ssh user@10.0.2.50");
    await vi.advanceTimersByTimeAsync(1000);
    for (const key of "MindTheGap1") t.input.dispatchEvent(new KeyboardEvent("keydown", { key }));
    t.input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    const welcomed = () => t.lines().some((l) => l.startsWith("Welcome"));
    for (let i = 0; i < 300 && !welcomed(); i++) await vi.advanceTimersByTimeAsync(10);
    expect(welcomed()).toBe(true);
    expect(t.lines().some((l) => l.startsWith("②"))).toBe(false);

    if (how === "待つ") await vi.advanceTimersByTimeAsync(1000);
    else {
      t.terminal.interrupt();
      await vi.advanceTimersByTimeAsync(0);
    }
    const guide = [...t.screen.querySelectorAll(".line")].find((l) => l.textContent!.startsWith("②"))!;
    expect(guide.classList.contains("line--guide")).toBe(true);
    expect(t.promptHidden()).toBe(false);
  });
});
