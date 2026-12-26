import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CONTROL_LOG_PATH, controlSessionLog, createInitialFileSystem } from "../fs/world";
import { BankManager } from "../missions/bankManager";
import { INCIDENT_DRAFT, INCIDENT_DRAFT_PATH } from "../missions/chapter1";
import { ChatManager } from "../missions/chatManager";
import { Mission, MissionManager } from "../missions/missionManager";
import { CommandContext } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";
import {
  GameState,
  recordDiscoveredAnswers,
  recordDiscoveredCredentials,
  recordDiscoveredIps,
} from "../state/gameState";
import { allSuccessorTraceGathered } from "../state/routeDecision";
import { BuilderCommand } from "./commandBuilder";
import { Terminal } from "./terminal";

// 演出の待ち時間だけを省く(コマンドの結果は変わらない)。
vi.mock("../util/sleep", () => ({ sleep: () => Promise.resolve() }));

/**
 * スマホ幅では手打ちができないため、答えが「タップできる候補」に出てこないミッションは詰む。
 * ここでは、COMMAND BUILDER が出す選択肢だけを総当たりする自動プレイヤーで本編を頭から進め、
 * すべての調査ミッションが完了できることを保証する(自由入力欄には何も打たない)。
 */

const savedMatchMedia = window.matchMedia;
beforeAll(() => {
  window.matchMedia = (() => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});
afterAll(() => {
  window.matchMedia = savedMatchMedia;
});

function setup() {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K) => document.createElement(tag);
  const screen = el("div");
  const inputRow = el("div");
  screen.appendChild(inputRow);
  const session = new SessionState(createInitialFileSystem());
  const missions = new MissionManager();
  const chat = new ChatManager();
  const bank = new BankManager();
  const gameState = new GameState();
  const terminal = new Terminal(screen, el("textarea"), el("span"), session, missions, chat, bank, {
    modeToggleEl: el("div"),
    windowStackEl: el("div"),
    builderContainerEl: el("div"),
    builderExecuteBtn: el("button"),
    builderCancelBtn: el("button"),
    shortcutsEl: el("div"),
    inputRowEl: inputRow,
    mobileExecBtn: el("button"),
    mobileClearBtn: el("button"),
  }, gameState);
  const inner = terminal as unknown as { ctx: CommandContext; buildCommandSpecs(): BuilderCommand[] };
  return { terminal, screen, session, missions, chat, bank, gameState, ctx: inner.ctx, specs: () => inner.buildCommandSpecs() };
}
type World = ReturnType<typeof setup>;

/** 選択肢の組み合わせから、実行できるコマンド行をすべて作る。 */
function linesFor(spec: BuilderCommand | undefined): string[] {
  if (!spec) return [];
  let lines = [spec.name];
  for (const slot of spec.slots) {
    const options = [...(slot.optional ? [""] : []), ...slot.choices.map((c) => (slot.raw || !c.includes(" ") ? c : `"${c}"`))];
    lines = lines.flatMap((line) => options.map((o) => (o ? `${line} ${o}` : line)));
  }
  return lines;
}

/** いまいる場所から下を `ls -a` → `cat` → `cd` の選択肢だけで見て回る。 */
async function explore(w: World, depth = 0): Promise<void> {
  const linesOf = (name: string) => linesFor(w.specs().find((s) => s.name === name));
  await runLine("ls -a", w.ctx);
  for (const line of [...linesOf("cat")]) await runLine(line, w.ctx);
  for (const line of linesOf("trace")) await runLine(line, w.ctx);
  if (depth >= 8) return;
  for (const line of linesOf("cd").filter((l) => l !== "cd ..")) {
    await runLine(line, w.ctx);
    await explore(w, depth + 1);
    await runLine("cd ..", w.ctx);
  }
}

async function play(w: World, target: Mission): Promise<boolean> {
  const solved = () => target.completed || !!target.reportReady;
  const run = async (line: string) => {
    w.gameState.data.detectionGauge = { level: 0, scansByTarget: {} };
    await runLine(line, w.ctx);
  };
  const runAll = async (name: string) => {
    for (const line of linesFor(w.specs().find((s) => s.name === name))) await run(line);
  };
  // パスワードは、画面で見た認証情報の中からだけ選ぶ(ピッカーと同じ制約)。
  let next = 0;
  w.ctx.requestLine = async () => {
    const creds = w.gameState.data.discoveredCredentials;
    return creds.length === 0 ? "" : creds[next++ % creds.length];
  };
  const trySubmit = async () => {
    for (const line of linesFor(w.specs().find((s) => s.name === "submit"))) {
      if (!solved()) await run(line);
    }
    return solved();
  };
  const root = async () => {
    for (let i = 0; i < 12; i++) await run("cd ..");
  };

  for (let round = 0; round < 3; round++) {
    await root();
    await explore(w);
    if (await trySubmit()) return true;
    for (const tool of ["nmap", "gobuster", "curl", "hydra", "dig", "whois"]) await runAll(tool);
    if (await trySubmit()) return true;
    for (const line of linesFor(w.specs().find((s) => s.name === "ssh"))) {
      const before = w.session.current;
      for (let i = 0; i < 6 && w.session.current === before; i++) await run(line);
      if (w.session.current === before) continue;
      await runAll("sudo");
      await root();
      await explore(w);
      await trySubmit();
      while (w.session.isRemote) await run("exit");
      if (solved()) return true;
    }
  }
  return solved();
}

describe("スマホ幅では本編をタップだけで完了できる", () => {
  it("自由入力なしで、すべての調査ミッションの答えに届く", async () => {
    const w = setup();
    const finalize = {
      gameState: w.gameState,
      depositToBank: (label: string, amount: number) => w.bank.deposit(label, amount),
      sendChat: (channelId: string, text: string) => w.chat.addMessage(channelId, text),
    };
    const answerPool = w.missions.missions
      .filter((m) => m.submit)
      .flatMap((m) => [m.submit!.answer, ...(m.submit!.decoys ?? [])]);
    const stuck: string[] = [];
    const played: string[] = [];

    for (;;) {
      const mission = w.missions.missions.find((m) => !played.includes(m.id) && w.missions.isInboxVisible(m.id));
      if (!mission) break;
      played.push(mission.id);
      // メールを読んで受注する(main.ts の onMailOpen と同じ記録)。
      for (const line of mission.mail.body) {
        recordDiscoveredCredentials(w.gameState, line);
        recordDiscoveredIps(w.gameState, line);
        recordDiscoveredAnswers(w.gameState, line, answerPool);
      }
      w.missions.accept(mission.id);
      // 読むだけのメール(フレーバー)と防御戦は、ターミナルでの調査が無いため対象外。
      const investigates = !!mission.submit || mission.id === "privilege-escalation";
      if (mission.kind !== "defense" && investigates) {
        w.terminal.startMission(mission);
        if (!(await play(w, mission))) stuck.push(mission.id);
        w.screen.querySelectorAll(".line").forEach((line) => line.remove());
      }
      if (mission.reportReady) w.missions.finalizeMission(mission.id, finalize);
      else if (!mission.completed) w.missions.markCompleted(mission.id);
      if (mission.id === "m02-open-port") w.session.baseVfs.writeFile(INCIDENT_DRAFT_PATH, INCIDENT_DRAFT);
    }

    expect(stuck).toEqual([]);
    // 途中で受信トレイが途切れて「全部解けた」と誤判定しないよう、終盤まで進んだことも見る。
    expect(played).toContain("m16-forensics");
    expect(played).toContain("c04-temp-alliance");
    expect(played).toContain("final-showdown");

    // 隠し探索(True / Successor)の条件も、`ls -a` で見えた範囲をタップで辿るだけで揃う。
    // 制御側の記録は、本編ではショック後に main.ts が置く。
    w.session.baseVfs.writeFile(CONTROL_LOG_PATH, controlSessionLog(""));
    w.session.resetToBase();
    for (let i = 0; i < 12; i++) await runLine("cd ..", w.ctx);
    await explore(w);
    expect(w.gameState.data.trueEvidence).toEqual({ residual: true, control: true, bridge: true, window: true });
    expect(allSuccessorTraceGathered(w.gameState)).toBe(true);
  }, 60000);
});
