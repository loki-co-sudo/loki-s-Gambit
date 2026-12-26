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
