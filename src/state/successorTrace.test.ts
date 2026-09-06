import { describe, expect, it } from "vitest";
import { HOSTS } from "../fs/hosts";
import { createInitialFileSystem } from "../fs/world";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { CommandContext, RequestLineOptions } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";
import { GameState } from "./gameState";
import {
  TRACE_ELEMENTS,
  TraceId,
  observeTrace,
  pendingTraceArtifacts,
  recordTrace,
} from "./successorTrace";

const FINGERPRINT_TOKEN = TRACE_ELEMENTS.fingerprint!.token;
const FINGERPRINT_MARKER = TRACE_ELEMENTS.fingerprint!.markers[0];
const INFRA_TOKEN = TRACE_ELEMENTS.infrastructure!.token;
const INFRA_MARKER = TRACE_ELEMENTS.infrastructure!.markers[0];
const TIMING_TOKEN = TRACE_ELEMENTS.timingPattern!.token;
const TIMING_MARKER = TRACE_ELEMENTS.timingPattern!.markers[0];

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
      // 実際の terminal.ts と同じく、ファイル内容の行だけ observeTrace に通す。
      const tr = observeTrace(gameState, line);
      if (tr) lines.push(`[insight:${tr}]`);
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

describe("observeTrace — 観測(記録ではない)", () => {
  it("マーカー行で fingerprint を観測: observedTraceArtifacts に載るが successorTrace は立たない", () => {
    const gs = new GameState();
    expect(observeTrace(gs, `... ${FINGERPRINT_MARKER} ...`)).toBe("fingerprint");
    expect(gs.data.observedTraceArtifacts).toContain(FINGERPRINT_TOKEN);
    expect(gs.data.successorTrace.fingerprint).toBe(false);
  });

  it("マーカーを含まない行では何も観測しない", () => {
    const gs = new GameState();
    expect(observeTrace(gs, "POST /v2/telemetry HTTP/1.1")).toBeNull();
    expect(gs.data.observedTraceArtifacts).toEqual([]);
  });

  it("大文字小文字は区別しない / 冪等(2回目は null)", () => {
    const gs = new GameState();
    expect(observeTrace(gs, FINGERPRINT_MARKER.toUpperCase())).toBe("fingerprint");
    expect(observeTrace(gs, FINGERPRINT_MARKER)).toBeNull();
    expect(gs.data.observedTraceArtifacts).toEqual([FINGERPRINT_TOKEN]);
  });

  it("マーカー行で infrastructure を観測: observedTraceArtifacts に載るが successorTrace は立たない", () => {
    const gs = new GameState();
    expect(observeTrace(gs, `... ${INFRA_MARKER} ...`)).toBe("infrastructure");
    expect(gs.data.observedTraceArtifacts).toContain(INFRA_TOKEN);
    expect(gs.data.successorTrace.infrastructure).toBe(false);
  });

  it("マーカー行で timingPattern を観測: observedTraceArtifacts に載るが successorTrace は立たない", () => {
    const gs = new GameState();
    expect(observeTrace(gs, `... ${TIMING_MARKER} ...`)).toBe("timingPattern");
    expect(gs.data.observedTraceArtifacts).toContain(TIMING_TOKEN);
    expect(gs.data.successorTrace.timingPattern).toBe(false);
  });

  it("fingerprint / infrastructure / timingPattern は独立に観測される", () => {
    const gs = new GameState();
    expect(observeTrace(gs, FINGERPRINT_MARKER)).toBe("fingerprint");
    expect(observeTrace(gs, INFRA_MARKER)).toBe("infrastructure");
    expect(observeTrace(gs, TIMING_MARKER)).toBe("timingPattern");
    expect(gs.data.observedTraceArtifacts).toEqual([FINGERPRINT_TOKEN, INFRA_TOKEN, TIMING_TOKEN]);
  });
});

describe("recordTrace — trace <トークン> の判定", () => {
  it("観測前は not-observed、フラグは立たない", () => {
    const gs = new GameState();
    expect(recordTrace(gs, FINGERPRINT_TOKEN).status).toBe("not-observed");
    expect(gs.data.successorTrace.fingerprint).toBe(false);
  });

  it("観測後は recorded で successorTrace.fingerprint が立つ、2回目は already", () => {
    const gs = new GameState();
    observeTrace(gs, FINGERPRINT_MARKER);
    expect(recordTrace(gs, FINGERPRINT_TOKEN)).toEqual({ status: "recorded", id: "fingerprint" });
    expect(gs.data.successorTrace.fingerprint).toBe(true);
    expect(recordTrace(gs, FINGERPRINT_TOKEN).status).toBe("already");
  });

  it("どの Trace 要素のトークンでもなければ unknown", () => {
    const gs = new GameState();
    observeTrace(gs, FINGERPRINT_MARKER);
    expect(recordTrace(gs, "cdn-edge-metrics.example").status).toBe("unknown");
    expect(gs.data.successorTrace.fingerprint).toBe(false);
  });

  it("infrastructure: 観測前は not-observed、観測後は recorded で infrastructure が立つ、2回目は already", () => {
    const gs = new GameState();
    expect(recordTrace(gs, INFRA_TOKEN).status).toBe("not-observed");
    observeTrace(gs, INFRA_MARKER);
    expect(recordTrace(gs, INFRA_TOKEN)).toEqual({ status: "recorded", id: "infrastructure" });
    expect(gs.data.successorTrace.infrastructure).toBe(true);
    expect(recordTrace(gs, INFRA_TOKEN).status).toBe("already");
    // fingerprint は別要素なので影響を受けない
    expect(gs.data.successorTrace.fingerprint).toBe(false);
  });

  it("timingPattern: 観測前は not-observed、観測後は recorded で timingPattern が立つ、2回目は already", () => {
    const gs = new GameState();
    expect(recordTrace(gs, TIMING_TOKEN).status).toBe("not-observed");
    observeTrace(gs, TIMING_MARKER);
    expect(recordTrace(gs, TIMING_TOKEN)).toEqual({ status: "recorded", id: "timingPattern" });
    expect(gs.data.successorTrace.timingPattern).toBe(true);
    expect(recordTrace(gs, TIMING_TOKEN).status).toBe("already");
    expect(gs.data.successorTrace.fingerprint).toBe(false);
    expect(gs.data.successorTrace.infrastructure).toBe(false);
  });
});

describe("pendingTraceArtifacts", () => {
  it("観測済みかつ未記録のトークンだけを返す", () => {
    const gs = new GameState();
    expect(pendingTraceArtifacts(gs)).toEqual([]);
    observeTrace(gs, FINGERPRINT_MARKER);
    expect(pendingTraceArtifacts(gs)).toEqual([FINGERPRINT_TOKEN]);
    recordTrace(gs, FINGERPRINT_TOKEN);
    expect(pendingTraceArtifacts(gs)).toEqual([]);
  });
});

describe("trace コマンドの配線", () => {
  it("report.txt を cat すると観測 → trace で記録 → もう一度は already", async () => {
    const env = createTestContext();
    env.session.pushHost({
      hostname: "corpsec-lab",
      user: "analyst",
      isRoot: false,
      vfs: HOSTS.find((h) => h.hostname === "corpsec-lab")!.buildFs(),
    });
    await runLine("cat /srv/samples/INC-2026-014/report.txt", env.ctx);
    expect(env.gameState.data.observedTraceArtifacts).toContain(FINGERPRINT_TOKEN);
    expect(env.gameState.data.successorTrace.fingerprint).toBe(false);
    expect(env.lines).toContain("[insight:fingerprint]");

    await runLine(`trace ${FINGERPRINT_TOKEN}`, env.ctx);
    expect(env.gameState.data.successorTrace.fingerprint).toBe(true);
    expect(env.lines.join("\n")).toContain("控えた");

    env.lines.length = 0;
    await runLine(`trace ${FINGERPRINT_TOKEN}`, env.ctx);
    expect(env.lines.join("\n")).toContain("すでに控えて");
  });

  it("relay-path.md を cat すると infrastructure を観測 → trace で記録できる", async () => {
    const env = createTestContext();
    env.session.pushHost({
      hostname: "corpsec-netint",
      user: "analyst",
      isRoot: false,
      vfs: HOSTS.find((h) => h.hostname === "corpsec-netint")!.buildFs(),
    });
    await runLine("cat /srv/netint/loki/relay-path.md", env.ctx);
    expect(env.gameState.data.observedTraceArtifacts).toContain(INFRA_TOKEN);
    expect(env.gameState.data.successorTrace.infrastructure).toBe(false);
    expect(env.lines).toContain("[insight:infrastructure]");

    await runLine(`trace ${INFRA_TOKEN}`, env.ctx);
    expect(env.gameState.data.successorTrace.infrastructure).toBe(true);
    expect(env.lines.join("\n")).toContain("控えた");
  });

  it("alignment.md を cat すると timingPattern を観測 → trace で記録できる", async () => {
    const env = createTestContext();
    env.session.pushHost({
      hostname: "met-timeline",
      user: "guest",
      isRoot: false,
      vfs: HOSTS.find((h) => h.hostname === "met-timeline")!.buildFs(),
    });
    await runLine("cat /srv/timeline/loki/alignment.md", env.ctx);
    expect(env.gameState.data.observedTraceArtifacts).toContain(TIMING_TOKEN);
    expect(env.gameState.data.successorTrace.timingPattern).toBe(false);
    expect(env.lines).toContain("[insight:timingPattern]");

    await runLine(`trace ${TIMING_TOKEN}`, env.ctx);
    expect(env.gameState.data.successorTrace.timingPattern).toBe(true);
    expect(env.lines.join("\n")).toContain("控えた");
  });

  it("観測前に trace を打っても記録されない", async () => {
    const env = createTestContext();
    await runLine(`trace ${FINGERPRINT_TOKEN}`, env.ctx);
    expect(env.gameState.data.successorTrace.fingerprint).toBe(false);
    expect(env.lines.join("\n")).toContain("まだ実際に見ていない");
  });

  it("echo でマーカー文字列を出しても観測は成立しない(偽造できない)", async () => {
    const env = createTestContext();
    await runLine(`echo ${FINGERPRINT_MARKER}`, env.ctx);
    expect(env.gameState.data.observedTraceArtifacts).toEqual([]);
  });
});

describe("Trace マーカーは所定の On-path ファイルにしか無い(不用意な観測を防ぐ)", () => {
  const TRACE_IDS = Object.keys(TRACE_ELEMENTS) as TraceId[];

  it("ローカル + 全リモートホストで、Trace マーカーを含む行は所定の2ファイルだけ", () => {
    const filesystems: { label: string; vfs: ReturnType<typeof createInitialFileSystem> }[] = [
      { label: "kali(local)", vfs: createInitialFileSystem() },
    ];
    for (const host of HOSTS) filesystems.push({ label: host.hostname, vfs: host.buildFs() });

    const hits: string[] = [];
    for (const { label, vfs } of filesystems) {
      for (const { path, file } of vfs.walkFiles("/")) {
        for (const line of file.content.split("\n")) {
          const gs = new GameState();
          if (observeTrace(gs, line)) hits.push(`${label}:${path}`);
        }
      }
    }
    expect(new Set(hits)).toEqual(
      new Set([
        "corpsec-lab:/srv/samples/INC-2026-014/report.txt", // fingerprint (unit 7)
        "corpsec-netint:/srv/netint/loki/relay-path.md", // infrastructure (unit 9)
        "met-timeline:/srv/timeline/loki/alignment.md", // timingPattern (unit 10)
      ]),
    );
  });

  it("どのミッションの briefing / mail 本文にも Trace マーカーが無い(メールを読んだだけで観測しない)", () => {
    const markers = TRACE_IDS.flatMap((id) => TRACE_ELEMENTS[id]!.markers.map((m) => m.toLowerCase()));
    for (const m of new MissionManager().missions) {
      const text = [...m.briefing, ...m.mail.body, m.mail.subject, m.mail.preview].join("\n").toLowerCase();
      for (const marker of markers) {
        expect(text.includes(marker), `${m.id} の本文に Trace マーカー "${marker}" が混入`).toBe(false);
      }
    }
  });
});
