import { describe, expect, it } from "vitest";
import { HOST_SSH_PASSWORDS } from "../fs/hosts";
import {
  createInitialGameStateData,
  decayDetectionGauge,
  GameState,
  recordDiscoveredCredentials,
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

  it("discoveredCredentials 未保持の旧セーブ(同version)は空配列で補う", () => {
    const legacy = createInitialGameStateData() as unknown as Record<string, unknown>;
    delete legacy.discoveredCredentials;
    const restored = GameState.fromJSON(legacy as never);
    expect(restored.data.discoveredCredentials).toEqual([]);
  });
});

describe("recordDiscoveredCredentials — 画面で見た認証情報だけを候補にする", () => {
  const sample = HOST_SSH_PASSWORDS[0];

  it("表示された行にSSHパスワードが含まれていれば記録する", () => {
    const gs = new GameState();
    recordDiscoveredCredentials(gs, `  パスワード: ${sample}`);
    expect(gs.data.discoveredCredentials).toContain(sample);
  });

  it("まだ表示していないパスワードは記録しない(全件を先に出さない)", () => {
    const gs = new GameState();
    recordDiscoveredCredentials(gs, "設定ファイルを一通り確認してください。");
    expect(gs.data.discoveredCredentials).toEqual([]);
  });

  it("同じ値は重複して積まない", () => {
    const gs = new GameState();
    recordDiscoveredCredentials(gs, sample);
    recordDiscoveredCredentials(gs, sample);
    expect(gs.data.discoveredCredentials.filter((c) => c === sample)).toHaveLength(1);
  });

  it("大文字小文字は区別する(パスワードは完全一致で扱う)", () => {
    const mixed = HOST_SSH_PASSWORDS.find((p) => p.toLowerCase() !== p.toUpperCase());
    if (!mixed) return; // 英字を含むパスワードが無い構成なら検証対象なし
    const gs = new GameState();
    const wrongCase = mixed === mixed.toUpperCase() ? mixed.toLowerCase() : mixed.toUpperCase();
    recordDiscoveredCredentials(gs, `パスワード: ${wrongCase}`);
    expect(gs.data.discoveredCredentials).not.toContain(mixed);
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
