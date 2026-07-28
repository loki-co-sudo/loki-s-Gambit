import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DefenseEngine,
  KILL_CHAIN_STAGES,
  createBoss1Scenario,
  createBoss2Scenario,
  createBoss3Scenario,
  createFinalGovForcesScenario,
  createFinalLokiScenario,
} from "./engine";

describe("DefenseEngine", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts at stage 0 and ongoing", () => {
    const engine = new DefenseEngine(createBoss1Scenario);
    const snap = engine.snapshot();
    expect(snap.stageIndex).toBe(0);
    expect(snap.outcome).toBe("ongoing");
  });

  it("refuses to kill an undiscovered process", () => {
    const engine = new DefenseEngine(createBoss1Scenario);
    const result = engine.killProcess(4471);
    expect(result.ok).toBe(false);
  });

  it("wins once every malicious process/connection/persistence entry is handled", () => {
    const onWin = vi.fn();
    const engine = new DefenseEngine(createBoss1Scenario, { onWin });
    engine.investigateProcesses();
    engine.investigateConnections();
    engine.investigatePersistence();

    expect(engine.killProcess(4471)).toMatchObject({ ok: true, malicious: true });
    expect(onWin).not.toHaveBeenCalled();
    expect(engine.blockConnection("conn-2")).toMatchObject({ ok: true, malicious: true });
    expect(onWin).not.toHaveBeenCalled();
    expect(engine.removePersistence("pers-2")).toMatchObject({ ok: true, malicious: true });

    expect(onWin).toHaveBeenCalledTimes(1);
    expect(engine.currentOutcome).toBe("won");
  });

  it("penalizes killing a legitimate process by advancing the stage", () => {
    const engine = new DefenseEngine(createBoss1Scenario);
    engine.investigateProcesses();
    expect(engine.snapshot().stageIndex).toBe(0);
    const result = engine.killProcess(118); // sshd, legit
    expect(result).toMatchObject({ ok: true, malicious: false });
    expect(engine.snapshot().stageIndex).toBe(1);
  });

  it("loses once the kill chain reaches the final stage", () => {
    const onLose = vi.fn();
    const engine = new DefenseEngine(createBoss1Scenario, { onLose });
    engine.start();
    const totalStages = KILL_CHAIN_STAGES.length - 1; // final stage = loss
    const stageDurationMs = 90_000;
    vi.advanceTimersByTime(stageDurationMs * totalStages);
    expect(engine.currentOutcome).toBe("lost");
    expect(onLose).toHaveBeenCalledTimes(1);
    engine.stop();
  });

  it("retry resets stage, outcome, and scenario state", () => {
    const engine = new DefenseEngine(createBoss1Scenario);
    engine.investigateProcesses();
    engine.killProcess(118);
    expect(engine.snapshot().stageIndex).toBe(1);

    engine.retry();

    expect(engine.snapshot().stageIndex).toBe(0);
    expect(engine.currentOutcome).toBe("ongoing");
    expect(engine.processes.every((p) => !p.discovered && !p.killed)).toBe(true);
    engine.stop();
  });

  describe("boss2 (なりすまし)", () => {
    it("wins by handling the impersonating process/connection/persistence, not the decoys", () => {
      const onWin = vi.fn();
      const engine = new DefenseEngine(createBoss2Scenario, { onWin });
      engine.investigateProcesses();
      engine.investigateConnections();
      engine.investigatePersistence();

      // 悪性側はいずれも正規のものになりすましている(design memo「3つのボス戦への割り当て」参照)。
      expect(engine.killProcess(3390)).toMatchObject({ ok: true, malicious: true }); // systemd-resolveu(偽装)
      expect(engine.blockConnection("conn-3")).toMatchObject({ ok: true, malicious: true }); // 45.77.12.30:443
      expect(engine.removePersistence("pers-2")).toMatchObject({ ok: true, malicious: true });

      expect(onWin).toHaveBeenCalledTimes(1);
      expect(engine.currentOutcome).toBe("won");
    });

    it("penalizes killing the decoy kernel worker thread, not the impersonator", () => {
      const engine = new DefenseEngine(createBoss2Scenario);
      engine.investigateProcesses();
      expect(engine.snapshot().stageIndex).toBe(0);
      const result = engine.killProcess(2871); // [kworker/1:3], 見た目は怪しいが無害
      expect(result).toMatchObject({ ok: true, malicious: false });
      expect(engine.snapshot().stageIndex).toBe(1);
    });
  });

  describe("boss3 (幾重の永続化)", () => {
    it("does not win after killing only one of the two same-named malicious processes", () => {
      const onWin = vi.fn();
      const engine = new DefenseEngine(createBoss3Scenario, { onWin });
      engine.investigateProcesses();
      engine.investigateConnections();
      engine.investigatePersistence();

      // rsync-daemonは最初からPID違いで2つ存在する。片方を倒しただけでは「まだいる」。
      expect(engine.killProcess(4410)).toMatchObject({ ok: true, malicious: true });
      expect(onWin).not.toHaveBeenCalled();
      expect(engine.currentOutcome).toBe("ongoing");
    });

    it("wins only after clearing both malicious processes, the DNS-tunneling connection, and all three persistence layers", () => {
      const onWin = vi.fn();
      const engine = new DefenseEngine(createBoss3Scenario, { onWin });
      engine.investigateProcesses();
      engine.investigateConnections();
      engine.investigatePersistence();

      expect(engine.killProcess(4410)).toMatchObject({ ok: true, malicious: true });
      expect(engine.killProcess(4892)).toMatchObject({ ok: true, malicious: true });
      expect(engine.blockConnection("conn-2")).toMatchObject({ ok: true, malicious: true }); // 45.77.12.40:53
      expect(engine.removePersistence("pers-2")).toMatchObject({ ok: true, malicious: true });
      expect(onWin).not.toHaveBeenCalled();
      expect(engine.removePersistence("pers-3")).toMatchObject({ ok: true, malicious: true }); // authorized_keys経由
      expect(onWin).not.toHaveBeenCalled();
      expect(engine.removePersistence("pers-4")).toMatchObject({ ok: true, malicious: true }); // systemd経由

      expect(onWin).toHaveBeenCalledTimes(1);
      expect(engine.currentOutcome).toBe("won");
    });

    it("penalizes killing the decoy journaling thread", () => {
      const engine = new DefenseEngine(createBoss3Scenario);
      engine.investigateProcesses();
      expect(engine.snapshot().stageIndex).toBe(0);
      const result = engine.killProcess(3102); // [jbd2/sda1-8]、見慣れないが無害
      expect(result).toMatchObject({ ok: true, malicious: false });
      expect(engine.snapshot().stageIndex).toBe(1);
    });
  });

  describe("untimed scenario (時間制限なしのチュートリアル)", () => {
    it("does not advance the stage when time passes", () => {
      const engine = new DefenseEngine(() => ({ ...createBoss1Scenario(), untimed: true }));
      engine.start();
      vi.advanceTimersByTime(10 * 60_000);
      expect(engine.snapshot().stageIndex).toBe(0);
      expect(engine.currentOutcome).toBe("ongoing");
      engine.stop();
    });

    it("does not advance the stage when a benign target is mistakenly handled", () => {
      const engine = new DefenseEngine(() => ({ ...createBoss1Scenario(), untimed: true }));
      engine.investigateProcesses();
      const result = engine.killProcess(118); // sshd, legit
      expect(result).toMatchObject({ ok: true, malicious: false });
      expect(engine.snapshot().stageIndex).toBe(0);
    });

    it("can still be won normally", () => {
      const onWin = vi.fn();
      const engine = new DefenseEngine(() => ({ ...createBoss1Scenario(), untimed: true }), { onWin });
      engine.investigateProcesses();
      engine.investigateConnections();
      engine.investigatePersistence();
      engine.killProcess(4471);
      engine.blockConnection("conn-2");
      engine.removePersistence("pers-2");
      expect(onWin).toHaveBeenCalledTimes(1);
    });

    it("exposes isUntimed", () => {
      const untimedEngine = new DefenseEngine(() => ({ ...createBoss1Scenario(), untimed: true }));
      expect(untimedEngine.isUntimed).toBe(true);
      const timedEngine = new DefenseEngine(createBoss1Scenario);
      expect(timedEngine.isUntimed).toBe(false);
    });
  });

  describe("final boss (決着)", () => {
    it("wins the Loki route after clearing both rsync-daemon PIDs, the disguised nginx worker, both C2 connections, and all three malicious persistence entries", () => {
      const onWin = vi.fn();
      const engine = new DefenseEngine(createFinalLokiScenario, { onWin });
      engine.investigateProcesses();
      engine.investigateConnections();
      engine.investigatePersistence();

      expect(engine.killProcess(4471)).toMatchObject({ ok: true, malicious: true });
      expect(engine.killProcess(4472)).toMatchObject({ ok: true, malicious: true });
      expect(engine.killProcess(7013)).toMatchObject({ ok: true, malicious: true }); // nginx: worker processへの偽装
      expect(engine.blockConnection("conn-2")).toMatchObject({ ok: true, malicious: true });
      expect(engine.blockConnection("conn-3")).toMatchObject({ ok: true, malicious: true });
      expect(engine.removePersistence("pers-2")).toMatchObject({ ok: true, malicious: true });
      expect(engine.removePersistence("pers-3")).toMatchObject({ ok: true, malicious: true });
      expect(onWin).not.toHaveBeenCalled();
      expect(engine.removePersistence("pers-4")).toMatchObject({ ok: true, malicious: true });

      expect(onWin).toHaveBeenCalledTimes(1);
      expect(engine.currentOutcome).toBe("won");
    });

    it("wins the government-forces route after clearing both endpoint-agent PIDs, both connections, and both malicious persistence entries", () => {
      const onWin = vi.fn();
      const engine = new DefenseEngine(createFinalGovForcesScenario, { onWin });
      engine.investigateProcesses();
      engine.investigateConnections();
      engine.investigatePersistence();

      expect(engine.killProcess(5501)).toMatchObject({ ok: true, malicious: true });
      expect(engine.killProcess(5502)).toMatchObject({ ok: true, malicious: true });
      expect(engine.blockConnection("conn-1")).toMatchObject({ ok: true, malicious: true });
      expect(engine.blockConnection("conn-2")).toMatchObject({ ok: true, malicious: true });
      expect(engine.removePersistence("pers-2")).toMatchObject({ ok: true, malicious: true });
      expect(onWin).not.toHaveBeenCalled();
      expect(engine.removePersistence("pers-3")).toMatchObject({ ok: true, malicious: true });

      expect(onWin).toHaveBeenCalledTimes(1);
      expect(engine.currentOutcome).toBe("won");
    });
  });
});
