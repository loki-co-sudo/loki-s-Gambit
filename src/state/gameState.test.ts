import { describe, expect, it } from "vitest";
import {
  createInitialGameStateData,
  decayDetectionGauge,
  GameState,
  registerDetectionEvent,
  resolveEnding,
} from "./gameState";

describe("GameState 初期状態 (Phase 2)", () => {
  it("v2の新規状態が既定値で入っている", () => {
    const d = createInitialGameStateData();
    expect(d.version).toBe(2);
    expect(d.assistanceMode).toBe("guided");
    expect(d.routeLock).toBe("none");
    expect(d.trueEvidence).toEqual({ residual: false, control: false, bridge: false, window: false });
    expect(d.successorTrace).toEqual({
      fingerprint: false,
      infrastructure: false,
      timingPattern: false,
      liveTraceResolved: false,
    });
    expect(d.garethChainStatus).toBe("inactive");
    expect(d.garethConsecutiveSkips).toBe(0);
  });
});

describe("GameState toJSON/fromJSON", () => {
  it("新規フィールドを含めてラウンドトリップする", () => {
    const gs = new GameState();
    gs.data.assistanceMode = "independent";
    gs.data.routeLock = "true";
    gs.data.trueEvidence.residual = true;
    gs.data.garethChainStatus = "active";
    gs.data.garethConsecutiveSkips = 1;

    const restored = GameState.fromJSON(JSON.parse(JSON.stringify(gs.toJSON())));
    expect(restored.data.assistanceMode).toBe("independent");
    expect(restored.data.routeLock).toBe("true");
    expect(restored.data.trueEvidence.residual).toBe(true);
    expect(restored.data.garethChainStatus).toBe("active");
    expect(restored.data.garethConsecutiveSkips).toBe(1);
  });

  it("version不一致のセーブは新規扱いで作り直す", () => {
    const stale = { ...createInitialGameStateData(), version: 1, routeLock: "contractor" as const };
    const restored = GameState.fromJSON(stale);
    expect(restored.data.version).toBe(2);
    expect(restored.data.routeLock).toBe("none");
  });
});

describe("resolveEnding — 知識 != 選択 (docs/09, docs/10)", () => {
  it("既定はNORMAL", () => {
    expect(resolveEnding(new GameState())).toBe("normal");
  });

  it("trueEvidenceが4つ揃っていても、routeLockが立たなければNORMAL(Hidden Flagだけで自動開放しない)", () => {
    const gs = new GameState();
    gs.data.trueEvidence = { residual: true, control: true, bridge: true, window: true };
    expect(resolveEnding(gs)).toBe("normal");
  });

  it("successorTraceが4つ揃っていても、routeLockが立たなければNORMAL(collection scoreで開放しない)", () => {
    const gs = new GameState();
    gs.data.successorTrace = {
      fingerprint: true,
      infrastructure: true,
      timingPattern: true,
      liveTraceResolved: true,
    };
    expect(resolveEnding(gs)).toBe("normal");
  });

  it("routeLock='true' でTRUE、'successor' でSUCCESSOR", () => {
    const gs = new GameState();
    gs.data.routeLock = "true";
    expect(resolveEnding(gs)).toBe("true");
    gs.data.routeLock = "successor";
    expect(resolveEnding(gs)).toBe("successor");
  });

  it("CONTRACTORはFinal前に確定するので、routeLock='true'でもCONTRACTORが優先", () => {
    const gs = new GameState();
    gs.data.garethChainStatus = "contractor";
    gs.data.routeLock = "true";
    expect(resolveEnding(gs)).toBe("contractor");
  });
});

describe("検知ゲージ (advancedPlayerFlags 撤去後も動く)", () => {
  it("同一対象への連投で warning → alert → blocked", () => {
    const gs = new GameState();
    // nmap相当: base10 / escalation10 を想定した連投。
    let last = registerDetectionEvent(gs, "10.0.0.1", 10, 10);
    for (let i = 0; i < 8 && last !== "blocked"; i++) {
      last = registerDetectionEvent(gs, "10.0.0.1", 10, 10);
    }
    expect(gs.data.detectionGauge.level).toBe(100);
    // level=100の状態でもう一度呼ぶと blocked。
    expect(registerDetectionEvent(gs, "10.0.0.1", 10, 10)).toBe("blocked");
  });

  it("減衰でlevelが下がる", () => {
    const gs = new GameState();
    registerDetectionEvent(gs, "10.0.0.2", 30, 0);
    expect(gs.data.detectionGauge.level).toBe(30);
    decayDetectionGauge(gs, 20);
    expect(gs.data.detectionGauge.level).toBe(10);
    decayDetectionGauge(gs, 50);
    expect(gs.data.detectionGauge.level).toBe(0);
  });
});
