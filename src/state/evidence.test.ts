import { describe, expect, it } from "vitest";
import { HOSTS } from "../fs/hosts";
import { createInitialFileSystem, CONTROL_LOG_PATH, CONTROL_SESSION_LOG } from "../fs/world";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { CommandContext, RequestLineOptions } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";
import { GameState } from "./gameState";
import { EVIDENCE_MARKERS, EvidenceId, observeEvidence } from "./evidence";

const EVIDENCE_IDS = Object.keys(EVIDENCE_MARKERS) as EvidenceId[];

/** 証拠4ファイルの絶対パス(初期VFS + shock後に書かれる CONTROL)。 */
const EVIDENCE_PATHS = new Set<string>([
  "/mnt/runtime/.cache/71/.text", // RESIDUAL
  "/root/memory/.route", // BRIDGE
  "/root/memory/next/.frag", // WINDOW
  CONTROL_LOG_PATH, // CONTROL(shock後)
]);

function createTestContext() {
  const lines: string[] = [];
  const session = new SessionState(createInitialFileSystem());
  const gameState = new GameState();
  const ctx: CommandContext = {
    session,
    missions: new MissionManager(),
    chat: new ChatManager(),
    bank: new BankManager(),
    gameState,
    print(line = "") {
      lines.push(line);
    },
    printContent(line = "") {
      lines.push(line);
      const ev = observeEvidence(gameState, line);
      if (ev) lines.push(`[insight:${ev}]`);
    },
    printError(line: string) {
      lines.push(line);
    },
    clear() {
      lines.length = 0;
    },
    async requestLine(_promptText: string, _opts?: RequestLineOptions) {
      return "";
    },
  };
  return { ctx, lines, session, gameState };
}

function allFlagsFalse(gameState: GameState): boolean {
  return EVIDENCE_IDS.every((id) => gameState.data.trueEvidence[id] === false);
}

describe("observeEvidence — マーカー判定", () => {
  it("各証拠のマーカーを含む行で、対応するフラグだけが立つ", () => {
    for (const id of EVIDENCE_IDS) {
      for (const marker of EVIDENCE_MARKERS[id]) {
        const gs = new GameState();
        expect(observeEvidence(gs, `... ${marker} ...`)).toBe(id);
        expect(gs.data.trueEvidence[id]).toBe(true);
        // 他のフラグは立たない。
        for (const other of EVIDENCE_IDS) {
          if (other !== id) expect(gs.data.trueEvidence[other]).toBe(false);
        }
      }
    }
  });

  it("マーカーを含まない行では何も立たない", () => {
    const { gameState } = createTestContext();
    expect(observeEvidence(gameState, "Jul 12 02:15:44 webserver sudo: session opened")).toBeNull();
    expect(observeEvidence(gameState, "192.168.1.100")).toBeNull();
    expect(allFlagsFalse(gameState)).toBe(true);
  });

  it("大文字小文字は区別しない", () => {
    const gameState = new GameState();
    expect(observeEvidence(gameState, "SOURCE=P960-CTRL")).toBe("bridge");
  });

  it("冪等: 2回目の観測は null を返し、フラグはそのまま", () => {
    const gameState = new GameState();
    const marker = EVIDENCE_MARKERS.residual[0];
    expect(observeEvidence(gameState, marker)).toBe("residual");
    expect(observeEvidence(gameState, marker)).toBeNull();
    expect(gameState.data.trueEvidence.residual).toBe(true);
  });
});

describe("observeEvidence — 配線(cat / grep / echo)", () => {
  it("証拠ファイルを cat すると観測が成立する", async () => {
    const env = createTestContext();
    await runLine("cat /root/memory/.route", env.ctx);
    expect(env.gameState.data.trueEvidence.bridge).toBe(true);
    expect(env.lines).toContain("[insight:bridge]");
  });

  it("証拠ファイルを grep しても(ヒット行が出れば)観測が成立する", async () => {
    const env = createTestContext();
    await runLine("grep -r intervention /root/memory", env.ctx);
    expect(env.gameState.data.trueEvidence.window).toBe(true);
  });

  it("echo でマーカー文字列を画面に出しても観測は成立しない(偽造できない)", async () => {
    const env = createTestContext();
    await runLine('echo assistance.profile = reduced', env.ctx);
    await runLine("echo source=p960-ctrl", env.ctx);
    expect(allFlagsFalse(env.gameState)).toBe(true);
  });

  it("grep が一致行なしのとき、キーワードが表示されても観測は成立しない", async () => {
    const env = createTestContext();
    // /var/log/syslog に "subject-71" は無い。grep の "見つからなかった" 経路でキーワードが画面に出る。
    await runLine("grep -r subject-71 /var/log", env.ctx);
    expect(env.gameState.data.trueEvidence.residual).toBe(false);
  });
});

describe("Evidence Observation — 通常探索では4フラグが立たない(docs/11)", () => {
  it("証拠4ファイル以外を全て cat しても trueEvidence は全て false のまま", async () => {
    const env = createTestContext();
    // 初期VFSに CONTROL はまだ無いので、shock 後の状態も含めて検証するため書いておく。
    env.session.baseVfs.writeFile(CONTROL_LOG_PATH, CONTROL_SESSION_LOG);

    const files = env.session.baseVfs.walkFiles("/");
    // 証拠ファイル4つが実在することを確認(パスが変わったらこのテストの前提が崩れる)。
    const present = files.map((f) => f.path).filter((p) => EVIDENCE_PATHS.has(p));
    expect(new Set(present)).toEqual(EVIDENCE_PATHS);

    for (const { path } of files) {
      if (EVIDENCE_PATHS.has(path)) continue;
      await runLine(`cat ${path}`, env.ctx);
    }
    expect(allFlagsFalse(env.gameState)).toBe(true);
  });

  it("証拠マーカーが通常コンテンツ・おとりに紛れていない(ローカル + 全リモートホスト)", () => {
    const filesystems: { label: string; vfs: ReturnType<typeof createInitialFileSystem> }[] = [];

    const local = createInitialFileSystem();
    local.writeFile(CONTROL_LOG_PATH, CONTROL_SESSION_LOG);
    filesystems.push({ label: "kali(local)", vfs: local });
    // Normal/Successor 本編ミッションが実際に踏む標的ホスト。Phase 5 でここへ証拠を再配置・
    // Successor Trace のコンテンツを書き足す際、マーカーが混入したらこのテストが落ちる。
    for (const host of HOSTS) {
      filesystems.push({ label: host.hostname, vfs: host.buildFs() });
    }

    for (const { label, vfs } of filesystems) {
      for (const { path, file } of vfs.walkFiles("/")) {
        if (EVIDENCE_PATHS.has(path)) continue;
        const gs = new GameState();
        for (const line of file.content.split("\n")) observeEvidence(gs, line);
        expect(allFlagsFalse(gs), `${label}:${path} に証拠マーカーが混入している`).toBe(true);
      }
    }
  });
});
