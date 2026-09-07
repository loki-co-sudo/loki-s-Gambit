import { describe, expect, it } from "vitest";
import { GameState } from "./gameState";
import {
  advanceGarethArrest,
  lockContractor,
  lockRoute,
  openGarethFinalOffer,
  recordGarethCompletion,
  recordGarethSkip,
} from "./routeDecision";

function withAllEvidence(gs: GameState): GameState {
  gs.data.trueEvidence = { residual: true, control: true, bridge: true, window: true };
  return gs;
}
/** ミッション中に控える3要素だけ(Final Live Trace はまだ)。 */
function withGatheredTraces(gs: GameState): GameState {
  gs.data.successorTrace = {
    fingerprint: true,
    infrastructure: true,
    timingPattern: true,
    liveTraceResolved: false,
  };
  return gs;
}

describe("lockRoute — AEGIS Final の行動でルート確定(docs/10 受け入れ基準)", () => {
  it("connect: trueEvidence 4条件が揃っていれば true へ確定", () => {
    const gs = withAllEvidence(new GameState());
    expect(lockRoute(gs, "connect")).toBe(true);
    expect(gs.data.routeLock).toBe("true");
  });

  it("connect: trueEvidence が3つでは確定できず none のまま", () => {
    const gs = new GameState();
    gs.data.trueEvidence = { residual: true, control: true, bridge: true, window: false };
    expect(lockRoute(gs, "connect")).toBe(false);
    expect(gs.data.routeLock).toBe("none");
  });

  it("trace: ミッション中の3要素が揃っていれば successor へ確定し、成功で liveTraceResolved が立つ", () => {
    const gs = withGatheredTraces(new GameState());
    expect(gs.data.successorTrace.liveTraceResolved).toBe(false);
    expect(lockRoute(gs, "trace")).toBe(true);
    expect(gs.data.routeLock).toBe("successor");
    // `trace` の完遂そのものが docs/05 の4番目 Final Live Trace。
    expect(gs.data.successorTrace.liveTraceResolved).toBe(true);
  });

  it("trace: 3要素のうち1つでも欠ければ確定できず none のまま(TRACE開始だけでは lock しない)", () => {
    const gs = new GameState();
    gs.data.successorTrace = {
      fingerprint: true,
      infrastructure: true,
      timingPattern: false,
      liveTraceResolved: false,
    };
    expect(lockRoute(gs, "trace")).toBe(false);
    expect(gs.data.routeLock).toBe("none");
    expect(gs.data.successorTrace.liveTraceResolved).toBe(false);
  });

  it("知識 ≠ 選択: trueEvidence 4条件が揃っていても block すれば normal(docs/09)", () => {
    const gs = withAllEvidence(withGatheredTraces(new GameState()));
    expect(lockRoute(gs, "block")).toBe(true);
    expect(gs.data.routeLock).toBe("normal");
  });

  it("block は前提なしで常に normal へ確定", () => {
    const gs = new GameState();
    expect(lockRoute(gs, "block")).toBe(true);
    expect(gs.data.routeLock).toBe("normal");
  });

  it("一度確定したら lockRoute は no-op(二重確定を防ぐ)", () => {
    const gs = withAllEvidence(new GameState());
    expect(lockRoute(gs, "block")).toBe(true);
    expect(gs.data.routeLock).toBe("normal");
    expect(lockRoute(gs, "connect")).toBe(false);
    expect(gs.data.routeLock).toBe("normal");
  });
});

describe("Gareth chain(docs/13)", () => {
  it("案件完遂で inactive → active、連続スルーカウンタは0", () => {
    const gs = new GameState();
    recordGarethCompletion(gs);
    expect(gs.data.garethChainStatus).toBe("active");
    expect(gs.data.garethConsecutiveSkips).toBe(0);
  });

  it("2回連続スルーで arrest_pending", () => {
    const gs = new GameState();
    recordGarethCompletion(gs);
    recordGarethSkip(gs);
    expect(gs.data.garethChainStatus).toBe("active");
    expect(gs.data.garethConsecutiveSkips).toBe(1);
    recordGarethSkip(gs);
    expect(gs.data.garethChainStatus).toBe("arrest_pending");
  });

  it("1回スルー後に案件完遂すればカウンタが0へ戻り active のまま", () => {
    const gs = new GameState();
    recordGarethCompletion(gs);
    recordGarethSkip(gs);
    expect(gs.data.garethConsecutiveSkips).toBe(1);
    recordGarethCompletion(gs);
    expect(gs.data.garethConsecutiveSkips).toBe(0);
    expect(gs.data.garethChainStatus).toBe("active");
  });

  it("旧Gareth連鎖から直接 lockContractor を呼んでも contractor にならない", () => {
    const gs = new GameState();
    recordGarethCompletion(gs);
    expect(lockContractor(gs)).toBe(false);
    expect(gs.data.garethChainStatus).toBe("active");
  });

  it("AEGIS Final直前の final_offer を経た G_KEY 完遂だけ contractor lock", () => {
    const gs = new GameState();
    recordGarethCompletion(gs);
    expect(openGarethFinalOffer(gs)).toBe(true);
    expect(gs.data.garethChainStatus).toBe("final_offer");
    expect(lockContractor(gs)).toBe(true);
    expect(gs.data.garethChainStatus).toBe("contractor");
  });

  it("arrest_pending から final_offer には戻せない", () => {
    const gs = new GameState();
    recordGarethCompletion(gs);
    recordGarethSkip(gs);
    recordGarethSkip(gs);
    expect(openGarethFinalOffer(gs)).toBe(false);
    expect(gs.data.garethChainStatus).toBe("arrest_pending");
  });

  it("advanceGarethArrest: arrest_pending → arrested、以降 CONTRACTOR は不可", () => {
    const gs = new GameState();
    recordGarethCompletion(gs);
    recordGarethSkip(gs);
    recordGarethSkip(gs);
    expect(advanceGarethArrest(gs)).toBe(true);
    expect(gs.data.garethChainStatus).toBe("arrested");
    // 2回目は no-op(冪等)。
    expect(advanceGarethArrest(gs)).toBe(false);
    // arrested からは final_offer も contractor も開かない。
    expect(openGarethFinalOffer(gs)).toBe(false);
    expect(lockContractor(gs)).toBe(false);
  });

  it("advanceGarethArrest: arrest_pending 以外では no-op", () => {
    const gs = new GameState();
    recordGarethCompletion(gs);
    expect(advanceGarethArrest(gs)).toBe(false);
    expect(gs.data.garethChainStatus).toBe("active");
  });

  it("1回スルー → gig 完遂でカウンタ0 → arrest_pending にならない(復帰可能)", () => {
    const gs = new GameState();
    recordGarethCompletion(gs);
    recordGarethSkip(gs);
    recordGarethCompletion(gs); // gig を1本やった
    recordGarethSkip(gs); // これで通算2回目だが連続ではない
    expect(gs.data.garethChainStatus).toBe("active");
    expect(gs.data.garethConsecutiveSkips).toBe(1);
  });
});
