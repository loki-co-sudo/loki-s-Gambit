import { describe, expect, it } from "vitest";
import { GameState } from "../state/gameState";
import { DefenseCommandContext, runDefenseLine } from "./commands";
import { createAegisFinalScenario, createBoss1Scenario, DefenseEngine } from "./engine";

function withAllEvidence(gs: GameState): GameState {
  gs.data.trueEvidence = { residual: true, control: true, bridge: true, window: true };
  return gs;
}
function withAllTraces(gs: GameState): GameState {
  gs.data.successorTrace = {
    fingerprint: true,
    infrastructure: true,
    timingPattern: true,
    liveTraceResolved: true,
  };
  return gs;
}

function finalCtx(gs: GameState): { ctx: DefenseCommandContext; engine: DefenseEngine; lines: string[] } {
  const lines: string[] = [];
  const engine = new DefenseEngine(createAegisFinalScenario);
  const ctx: DefenseCommandContext = {
    engine,
    print: (l = "") => lines.push(l),
    printError: (l = "") => lines.push(l),
    gameState: gs,
  };
  return { ctx, engine, lines };
}

describe("AEGIS Final の trace / connect (docs/05 docs/07 docs/10)", () => {
  it("connect HOST: trueEvidence 4条件が揃っていれば true へ確定し fight が won になる", () => {
    const gs = withAllEvidence(new GameState());
    const { ctx, engine } = finalCtx(gs);
    runDefenseLine("connect HOST", ctx);
    expect(gs.data.routeLock).toBe("true");
    expect(engine.currentOutcome).toBe("won");
  });

  it("connect HOST: trueEvidence が揃っていなければ no such target、routeLock は none、fight 継続", () => {
    const gs = new GameState();
    const { ctx, engine, lines } = finalCtx(gs);
    runDefenseLine("connect HOST", ctx);
    expect(lines.join("\n")).toContain("no such target");
    expect(gs.data.routeLock).toBe("none");
    expect(engine.currentOutcome).toBe("ongoing");
  });

  it("trace: successorTrace 4要素が揃っていれば successor へ確定し fight が won になる", () => {
    const gs = withAllTraces(new GameState());
    const { ctx, engine } = finalCtx(gs);
    runDefenseLine("trace", ctx);
    expect(gs.data.routeLock).toBe("successor");
    expect(engine.currentOutcome).toBe("won");
  });

  it("trace: successorTrace が揃っていなければ解決できず、routeLock は none、fight 継続", () => {
    const gs = new GameState();
    const { ctx, engine, lines } = finalCtx(gs);
    runDefenseLine("trace", ctx);
    expect(lines.join("\n")).toContain("解決できない");
    expect(gs.data.routeLock).toBe("none");
    expect(engine.currentOutcome).toBe("ongoing");
  });

  it("trace / connect はボス1〜3(routeActions でない)では command not found", () => {
    const gs = withAllEvidence(withAllTraces(new GameState()));
    const lines: string[] = [];
    const engine = new DefenseEngine(createBoss1Scenario);
    const ctx: DefenseCommandContext = {
      engine,
      print: (l = "") => lines.push(l),
      printError: (l = "") => lines.push(l),
      gameState: gs,
    };
    runDefenseLine("trace", ctx);
    runDefenseLine("connect HOST", ctx);
    expect(lines.filter((l) => l.includes("command not found"))).toHaveLength(2);
    expect(gs.data.routeLock).toBe("none");
  });
});
