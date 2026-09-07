import { describe, expect, it } from "vitest";
import { GameState, resolveEnding } from "../state/gameState";
import { recordGarethCompletion, recordGarethSkip } from "../state/routeDecision";
import { BankManager } from "./bankManager";
import { ChatManager } from "./chatManager";
import { MissionFinalizeContext, MissionManager } from "./missionManager";

function setup() {
  const missions = new MissionManager();
  const bank = new BankManager();
  const chat = new ChatManager();
  const gameState = new GameState();
  const ctx: MissionFinalizeContext = {
    gameState,
    depositToBank: (label, amount) => bank.deposit(label, amount),
    sendChat: (channelId, text) => chat.addMessage(channelId, text),
  };
  const mid = (id: string) => missions.missions.find((m) => m.id === id)!;
  return { missions, bank, chat, gameState, ctx, mid };
}

/** 「MAIL の依頼メールを開いた」= main.ts の onOpenMission ハンドラ相当。1回だけ発火する。 */
function openMail(env: ReturnType<typeof setup>, id: string) {
  const m = env.mid(id);
  if (!m.onMailOpen || m.mailOpenEffectFired) return;
  m.mailOpenEffectFired = true;
  m.onMailOpen(env.ctx);
}

describe("G_KEY 前金は「メールを開いた時点」で入る(`docs/13`、2026-09-07)", () => {
  const primeActive = (env: ReturnType<typeof setup>) => recordGarethCompletion(env.gameState); // -> active

  it("13.1: 初回 mail open で前金 £12,000 が1回だけ入る", () => {
    const env = setup();
    primeActive(env);
    openMail(env, "g05-final-key");
    expect(env.bank.balance).toBe(12000);
    expect(env.bank.transactions.filter((t) => t.amount === 12000)).toHaveLength(1);
  });

  it("13.2: mail 再 open では二重入金しない", () => {
    const env = setup();
    primeActive(env);
    openMail(env, "g05-final-key");
    openMail(env, "g05-final-key");
    openMail(env, "g05-final-key");
    expect(env.bank.balance).toBe(12000);
  });

  it("13.3: save/restore を挟んでも二重入金しない", () => {
    const a = setup();
    primeActive(a);
    openMail(a, "g05-final-key");
    const snap = JSON.parse(JSON.stringify(a.missions.snapshotRunState()));

    const b = setup();
    b.missions.restoreRunState(snap);
    // restore 後、mailOpenEffectFired が立っているので open しても何も起きない。
    openMail(b, "g05-final-key");
    expect(b.bank.balance).toBe(0);
    expect(b.mid("g05-final-key").mailOpenEffectFired).toBe(true);
  });

  it("13.4/13.5/13.6: mail open / accept / reportReady のいずれでも route lock しない", () => {
    const env = setup();
    primeActive(env);
    openMail(env, "g05-final-key"); // 前金 + final_offer
    expect(env.gameState.data.garethChainStatus).toBe("final_offer"); // lock ではない(precondition)
    expect(resolveEnding(env.gameState)).toBe("normal");

    env.missions.accept("g05-final-key");
    expect(resolveEnding(env.gameState)).toBe("normal");

    env.missions.markObjectiveSatisfied("g05-final-key", env.ctx); // 技術条件達成 → reportReady
    expect(env.mid("g05-final-key").reportReady).toBe(true);
    expect(env.gameState.data.garethChainStatus).toBe("final_offer");
    expect(resolveEnding(env.gameState)).toBe("normal");
  });

  it("13.7: 完了報告の送信(finalizeMission)時だけ CONTRACTOR 確定", () => {
    const env = setup();
    primeActive(env);
    openMail(env, "g05-final-key");
    env.missions.accept("g05-final-key");
    env.missions.markObjectiveSatisfied("g05-final-key", env.ctx);
    env.missions.finalizeMission("g05-final-key", env.ctx);
    expect(env.gameState.data.garethChainStatus).toBe("contractor");
    expect(resolveEnding(env.gameState)).toBe("contractor");
  });

  it("13.8: arrested になると G_KEY は撤収され受信トレイに出ない(mail open で前金も出ない)", () => {
    const env = setup();
    env.gameState.data.garethChainStatus = "arrested";
    env.missions.retireUnstartedGigs(); // main.ts の逮捕処理相当
    expect(env.mid("g05-final-key").retired).toBe(true);
    expect(env.missions.isInboxVisible("g05-final-key")).toBe(false);
    openMail(env, "g05-final-key");
    expect(env.bank.balance).toBe(0);
  });
});

describe("Gareth skip の checkpoint は「正式完了」だけ(reportReady では進めない)", () => {
  // active + 受注可能な gig 放置の状態を作る。
  function primed() {
    const env = setup();
    for (const id of ["onboarding", "oliver-archive-hunt", "defense-tutorial", "log-analysis", "m02-open-port", "m03-first-report", "m04-exposed-repo"]) {
      env.missions.finalizeMission(id, env.ctx);
    }
    recordGarethCompletion(env.gameState); // -> active
    // g01 が受注可能なはず。
    expect(env.missions.hasPendingGig()).toBe(true);
    return env;
  }

  // main.ts の onMissionCompleted 相当の skip 判定(spine checkpoint = 非 gig 完了時)。
  // 「その完了によって初めて可視化された gig」は対象外 = hadPendingGigBeforeLastCompletion。
  function checkpointSkipLogic(env: ReturnType<typeof setup>, completedMission: { isGig?: boolean }) {
    if (completedMission.isGig) return;
    if (
      env.gameState.data.garethChainStatus === "active" &&
      env.missions.hadPendingGigBeforeLastCompletion()
    ) {
      recordGarethSkip(env.gameState);
    }
  }

  it("14: report ミッションが reportReady になっただけでは skip カウントは増えない", () => {
    const env = primed();
    // persistence-check(spine, report 方式)の技術条件だけ達成。
    env.missions.accept("privilege-escalation");
    env.missions.finalizeMission("privilege-escalation", env.ctx); // 前提を埋める
    env.missions.accept("persistence-check");
    env.missions.markObjectiveSatisfied("persistence-check", env.ctx);
    expect(env.mid("persistence-check").reportReady).toBe(true);
    expect(env.mid("persistence-check").completed).toBe(false);
    // この時点では notifyCompleted は呼ばれない = main.ts の skip リスナーも動かない。
    expect(env.gameState.data.garethConsecutiveSkips).toBe(0);
  });

  it("15: 完了報告の送信で completed になったときだけ checkpoint(skip 判定)が走る", () => {
    const env = primed();
    env.missions.finalizeMission("privilege-escalation", env.ctx);
    env.missions.accept("persistence-check");
    // 技術条件達成のみ: main.ts の onMissionCompleted は発火しない = skip 判定も走らない。
    env.missions.markObjectiveSatisfied("persistence-check", env.ctx);
    expect(env.mid("persistence-check").completed).toBe(false);
    expect(env.gameState.data.garethConsecutiveSkips).toBe(0);
    // 完了報告の送信 = finalizeMission → notifyCompleted → main.ts の checkpoint 判定が1回走る。
    env.missions.finalizeMission("persistence-check", env.ctx);
    checkpointSkipLogic(env, env.mid("persistence-check"));
    expect(env.gameState.data.garethConsecutiveSkips).toBe(1);
  });
});

describe("skip 判定は「その checkpoint より前から可視だった gig」だけを対象にする(2026-09-07)", () => {
  // C04 完了で初めて G_KEY(g05-final-key, requiresMissionId=c04, requiresAlso=g04)が出現する状況。
  function primedAtC04() {
    const env = setup();
    // g01〜g04 まで消化済み(g04 完了 = G_KEY の requiresAlsoMissionId 充足)。
    // これらの gig 完了で他の受注可能 gig は残らない。
    for (const id of ["onboarding", "g01-easy-money", "g02-recon", "g03-directory", "g04-foothold"]) {
      env.missions.finalizeMission(id, env.ctx);
    }
    env.gameState.data.garethChainStatus = "active";
    env.gameState.data.garethConsecutiveSkips = 0;
    // c04 未完了なので G_KEY はまだ受信トレイに出ていない。
    expect(env.missions.isInboxVisible("g05-final-key")).toBe(false);
    expect(env.missions.hasPendingGig()).toBe(false);
    return env;
  }

  function checkpointSkipLogic(env: ReturnType<typeof setup>, completedMission: { isGig?: boolean }) {
    if (completedMission.isGig) return;
    if (
      env.gameState.data.garethChainStatus === "active" &&
      env.missions.hadPendingGigBeforeLastCompletion()
    ) {
      recordGarethSkip(env.gameState);
    }
  }

  it("C04 完了で G_KEY が初出現した、その C04 completion では skip は増えない", () => {
    const env = primedAtC04();
    env.missions.finalizeMission("c04-temp-alliance", env.ctx);
    // いま G_KEY は可視 & 放置だが、C04 完了「前」は不可視だった。
    expect(env.missions.isInboxVisible("g05-final-key")).toBe(true);
    expect(env.missions.hasPendingGig()).toBe(true);
    expect(env.missions.hadPendingGigBeforeLastCompletion()).toBe(false);
    checkpointSkipLogic(env, env.mid("c04-temp-alliance"));
    expect(env.gameState.data.garethConsecutiveSkips).toBe(0);
  });

  it("その後 G_KEY を放置したまま次の正式 checkpoint を越えると skip が増える", () => {
    const env = primedAtC04();
    env.missions.finalizeMission("c04-temp-alliance", env.ctx); // G_KEY 出現
    checkpointSkipLogic(env, env.mid("c04-temp-alliance")); // ここでは増えない
    expect(env.gameState.data.garethConsecutiveSkips).toBe(0);

    // 次の非 gig 完了(final-showdown は kind=defense / 非 gig)。G_KEY は C04 完了「前」から
    // …ではなく「前回の checkpoint」から放置されている = 今回は対象。
    env.missions.finalizeMission("final-showdown", env.ctx);
    expect(env.missions.hadPendingGigBeforeLastCompletion()).toBe(true);
    checkpointSkipLogic(env, env.mid("final-showdown"));
    expect(env.gameState.data.garethConsecutiveSkips).toBe(1);
  });

  it("G_KEY が reportReady になっただけでは skip は増えない", () => {
    const env = primedAtC04();
    env.missions.finalizeMission("c04-temp-alliance", env.ctx);
    checkpointSkipLogic(env, env.mid("c04-temp-alliance"));
    expect(env.gameState.data.garethConsecutiveSkips).toBe(0);

    // G_KEY を受注 → 技術条件だけ達成(report 方式 = reportReady、completed ではない)。
    env.missions.accept("g05-final-key");
    env.missions.markObjectiveSatisfied("g05-final-key", env.ctx);
    expect(env.mid("g05-final-key").reportReady).toBe(true);
    expect(env.mid("g05-final-key").completed).toBe(false);
    // notifyCompleted は走っていない = checkpoint 判定自体が起きない。
    expect(env.gameState.data.garethConsecutiveSkips).toBe(0);
  });
});
