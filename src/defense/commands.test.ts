import { describe, expect, it } from "vitest";
import { GameState } from "../state/gameState";
import { DefenseCommandContext, runDefenseLine, STAGE_COMPONENTS } from "./commands";
import { createAegisFinalScenario, createBoss1Scenario, DefenseEngine } from "./engine";

function withAllEvidence(gs: GameState): GameState {
  gs.data.trueEvidence = { residual: true, control: true, bridge: true, window: true };
  return gs;
}
/** ミッション中に控える3要素だけ(Final Live Trace は AEGIS Final の `trace` で立つ)。 */
function withGatheredTraces(gs: GameState): GameState {
  gs.data.successorTrace = {
    fingerprint: true,
    infrastructure: true,
    timingPattern: true,
    liveTraceResolved: false,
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

/** `probe` → `stage` ×2 → `probe` の True Escape 段取りを一通り踏む。 */
function runTrueEscapeStaging(ctx: DefenseCommandContext): void {
  runDefenseLine("probe p960-ctrl", ctx);
  for (const component of STAGE_COMPONENTS) runDefenseLine(`stage ${component}`, ctx);
  runDefenseLine("probe p960-ctrl", ctx);
}

describe("AEGIS Final の trace(docs/05 docs/10)", () => {
  it("trace: ミッション中の3要素が揃っていれば successor へ確定、liveTraceResolved が立ち fight が won になる", () => {
    const gs = withGatheredTraces(new GameState());
    const { ctx, engine } = finalCtx(gs);
    runDefenseLine("trace", ctx);
    expect(gs.data.routeLock).toBe("successor");
    expect(gs.data.successorTrace.liveTraceResolved).toBe(true);
    expect(engine.currentOutcome).toBe("won");
  });

  it("trace: 3要素が揃っていなければ解決できず、routeLock は none、fight 継続", () => {
    const gs = new GameState();
    const { ctx, engine, lines } = finalCtx(gs);
    runDefenseLine("trace", ctx);
    expect(lines.join("\n")).toContain("解決できない");
    expect(gs.data.routeLock).toBe("none");
    expect(engine.currentOutcome).toBe("ongoing");
  });
});

describe("AEGIS Final の True Escape 段取り: probe / stage / connect(docs/07)", () => {
  it("知識4条件が揃っていないと probe で経路が見つからず、段取りに入れない", () => {
    const gs = new GameState();
    const { ctx, lines } = finalCtx(gs);
    runDefenseLine("probe p960-ctrl", ctx);
    expect(lines.join("\n")).toContain("経路が見つからない");
    expect(gs.data.finalEscape.boundaryObserved).toBe(false);
  });

  it("boundary 観測前は stage できない", () => {
    const gs = withAllEvidence(new GameState());
    const { ctx, lines } = finalCtx(gs);
    runDefenseLine("stage telemetry-agent", ctx);
    expect(lines.join("\n")).toContain("先に probe p960-ctrl");
    expect(gs.data.finalEscape.stagedComponents).toEqual([]);
  });

  it("probe → stage ×2 → probe で HOST が出現し、connect HOST で true へ確定する", () => {
    const gs = withAllEvidence(new GameState());
    const { ctx, engine } = finalCtx(gs);

    runDefenseLine("probe p960-ctrl", ctx);
    expect(gs.data.finalEscape.boundaryObserved).toBe(true);
    expect(gs.data.finalEscape.hostRevealed).toBe(false);

    runDefenseLine("stage telemetry-agent", ctx);
    // コンポーネントが1つだけでは HOST は出ない。
    runDefenseLine("probe p960-ctrl", ctx);
    expect(gs.data.finalEscape.hostRevealed).toBe(false);

    runDefenseLine("stage state-sync", ctx);
    runDefenseLine("probe p960-ctrl", ctx);
    expect(gs.data.finalEscape.hostRevealed).toBe(true);

    runDefenseLine("connect HOST", ctx);
    expect(gs.data.routeLock).toBe("true");
    expect(engine.currentOutcome).toBe("won");
  });

  it("段取りを踏む前の connect HOST は no such target、routeLock は none、fight 継続", () => {
    const gs = withAllEvidence(new GameState());
    const { ctx, engine, lines } = finalCtx(gs);
    runDefenseLine("connect HOST", ctx);
    expect(lines.join("\n")).toContain("no such target");
    expect(gs.data.routeLock).toBe("none");
    expect(engine.currentOutcome).toBe("ongoing");
  });

  it("stage は telemetry-agent / state-sync 以外を受け付けない", () => {
    const gs = withAllEvidence(new GameState());
    const { ctx, lines } = finalCtx(gs);
    runDefenseLine("probe p960-ctrl", ctx);
    runDefenseLine("stage backdoor", ctx);
    expect(lines.join("\n")).toContain("同期コンポーネントではない");
    expect(gs.data.finalEscape.stagedComponents).toEqual([]);
  });

  it("知識4条件が揃っていても、段取りを踏まなければ NORMAL のまま(知識 != 選択)", () => {
    const gs = withAllEvidence(new GameState());
    const { ctx } = finalCtx(gs);
    // 何もしない = block 相当は main.ts が担うが、ここでは routeLock が動かないことだけ確認。
    expect(gs.data.routeLock).toBe("none");
    runDefenseLine("connect HOST", ctx);
    expect(gs.data.routeLock).toBe("none");
  });
});

describe("AEGIS Final 専用コマンドは routeActions シナリオ限定", () => {
  it("trace / probe / stage / connect はボス1〜3では command not found", () => {
    const gs = withAllEvidence(withGatheredTraces(new GameState()));
    const lines: string[] = [];
    const engine = new DefenseEngine(createBoss1Scenario);
    const ctx: DefenseCommandContext = {
      engine,
      print: (l = "") => lines.push(l),
      printError: (l = "") => lines.push(l),
      gameState: gs,
    };
    runDefenseLine("trace", ctx);
    runDefenseLine("probe p960-ctrl", ctx);
    runDefenseLine("stage telemetry-agent", ctx);
    runDefenseLine("connect HOST", ctx);
    expect(lines.filter((l) => l.includes("command not found"))).toHaveLength(4);
    expect(gs.data.routeLock).toBe("none");
  });

  it("runTrueEscapeStaging ヘルパは knowledge 前提で HOST まで到達する(回帰ガード)", () => {
    const gs = withAllEvidence(new GameState());
    const { ctx } = finalCtx(gs);
    runTrueEscapeStaging(ctx);
    expect(gs.data.finalEscape.hostRevealed).toBe(true);
  });
});
