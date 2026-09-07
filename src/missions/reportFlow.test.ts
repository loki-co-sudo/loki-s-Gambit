import { describe, expect, it, vi } from "vitest";
import { GameState } from "../state/gameState";
import { BankManager } from "./bankManager";
import { ChatManager } from "./chatManager";
import {
  buildCompletionReport,
  MissionFinalizeContext,
  MissionManager,
  missionCompletionMode,
} from "./missionManager";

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

/** report 方式ミッションの「submit 成功」= 技術条件達成を模す。 */
function satisfy(env: ReturnType<typeof setup>, id: string) {
  env.missions.accept(id);
  return env.missions.markObjectiveSatisfied(id, env.ctx);
}

describe("完了報告フロー(`docs/15`、report 方式)", () => {
  it("1/2: report 方式の submit 成功では completed にならず reportReady が立つ", () => {
    const env = setup();
    const outcome = satisfy(env, "m04-exposed-repo");
    expect(outcome?.mode).toBe("report");
    expect(env.mid("m04-exposed-repo").completed).toBe(false);
    expect(env.mid("m04-exposed-repo").reportReady).toBe(true);
  });

  it("3: 完了報告の送信(finalizeMission)で completed になる", () => {
    const env = setup();
    satisfy(env, "m04-exposed-repo");
    env.missions.finalizeMission("m04-exposed-repo", env.ctx);
    expect(env.mid("m04-exposed-repo").completed).toBe(true);
    expect(env.mid("m04-exposed-repo").reportReady).toBe(false);
  });

  it("4: 報酬は報告送信後のみ入金される", () => {
    const env = setup();
    satisfy(env, "m04-exposed-repo");
    expect(env.bank.balance).toBe(0);
    env.missions.finalizeMission("m04-exposed-repo", env.ctx);
    expect(env.bank.balance).toBe(300);
  });

  it("5: successChat は報告送信後のみ届く", () => {
    const env = setup();
    satisfy(env, "m04-exposed-repo");
    expect(env.chat.channels.find((c) => c.id === "maya")!.messages.length).toBe(1); // シードのみ
    env.missions.finalizeMission("m04-exposed-repo", env.ctx);
    expect(env.chat.channels.find((c) => c.id === "maya")!.messages.at(-1)?.text).toContain("/.git");
  });

  it("6: 次ミッションは報告送信後のみ受信トレイに出る", () => {
    const env = setup();
    // privilege-escalation は m04-exposed-repo を前提にする。
    for (const id of ["onboarding", "oliver-archive-hunt", "defense-tutorial", "log-analysis", "m02-open-port", "m03-first-report"]) {
      env.missions.finalizeMission(id, env.ctx);
    }
    satisfy(env, "m04-exposed-repo");
    expect(env.missions.isInboxVisible("privilege-escalation")).toBe(false); // 報告前
    env.missions.finalizeMission("m04-exposed-repo", env.ctx);
    expect(env.missions.isInboxVisible("privilege-escalation")).toBe(true); // 報告後
  });

  it("7: 同じ報告を再送しても二重報酬にならない(finalizeMission は冪等)", () => {
    const env = setup();
    satisfy(env, "m04-exposed-repo");
    env.missions.finalizeMission("m04-exposed-repo", env.ctx);
    const balanceAfterFirst = env.bank.balance;
    const second = env.missions.finalizeMission("m04-exposed-repo", env.ctx);
    expect(second).toBeUndefined();
    expect(env.bank.balance).toBe(balanceAfterFirst);
  });

  it("8: immediate 方式(kind: defense)は finalizeMission で即完了、markObjectiveSatisfied も即完了扱い", () => {
    const env = setup();
    const defenseMission = env.missions.missions.find((m) => m.kind === "defense" && !m.completed)!;
    expect(missionCompletionMode(defenseMission)).toBe("immediate");
    env.missions.accept(defenseMission.id);
    const outcome = env.missions.markObjectiveSatisfied(defenseMission.id, env.ctx);
    expect(outcome?.mode).toBe("immediate");
    expect(env.mid(defenseMission.id).completed).toBe(true);
  });

  it("9: M06 は root 取得(completeRootEscalation)では即完了せず reportReady", () => {
    const env = setup();
    env.missions.accept("privilege-escalation");
    const outcome = env.missions.completeRootEscalation(() => {}, env.ctx);
    expect(outcome?.mode).toBe("report");
    expect(env.mid("privilege-escalation").completed).toBe(false);
    expect(env.mid("privilege-escalation").reportReady).toBe(true);
    expect(env.bank.balance).toBe(0);
    env.missions.finalizeMission("privilege-escalation", env.ctx);
    expect(env.mid("privilege-escalation").completed).toBe(true);
    expect(env.bank.balance).toBe(500);
  });

  it("10: Gareth G01 の onCorrect(recordGarethCompletion)は報告送信後に走る", () => {
    const env = setup();
    satisfy(env, "g01-easy-money");
    expect(env.gameState.data.garethChainStatus).toBe("inactive"); // 報告前は動かない
    env.missions.finalizeMission("g01-easy-money", env.ctx);
    expect(env.gameState.data.garethChainStatus).toBe("active");
  });

  it("11: G_KEY の CONTRACTOR lock も正式完了(finalizeMission)時のみ", () => {
    const env = setup();
    // final_offer 状態にしておく(G_KEY の submit.onCorrect = lockContractor が効く前提)。
    env.gameState.data.garethChainStatus = "final_offer";
    satisfy(env, "g05-final-key");
    expect(env.gameState.data.garethChainStatus).toBe("final_offer"); // submit だけでは lock しない
    env.missions.finalizeMission("g05-final-key", env.ctx);
    expect(env.gameState.data.garethChainStatus).toBe("contractor");
  });

  it("12: restore 時に reportReady 状態を保持する(完了済みなら無視)", () => {
    const a = setup();
    satisfy(a, "m04-exposed-repo");
    const snap = JSON.parse(JSON.stringify(a.missions.snapshotRunState()));

    const b = new MissionManager();
    b.restoreRunState(snap);
    expect(b.missions.find((m) => m.id === "m04-exposed-repo")!.reportReady).toBe(true);
    expect(b.missions.find((m) => m.id === "m04-exposed-repo")!.completed).toBe(false);

    // completed のセーブでは reportReady は落とす。
    b.restoreRunState(
      snap.map((s: { id: string }) =>
        s.id === "m04-exposed-repo" ? { ...s, completed: true, reportReady: true } : s,
      ),
    );
    expect(b.missions.find((m) => m.id === "m04-exposed-repo")!.reportReady).toBe(false);
    expect(b.missions.find((m) => m.id === "m04-exposed-repo")!.completed).toBe(true);
  });

  it("restore-safe: reportReady の復元でも onMissionCompleted は発火しない", () => {
    const a = setup();
    satisfy(a, "m04-exposed-repo");
    const snap = a.missions.snapshotRunState();
    const b = new MissionManager();
    const listener = vi.fn();
    b.onMissionCompleted(listener);
    b.restoreRunState(snap);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("buildCompletionReport", () => {
  it("completionReport があればそれを使い、{name} をプレイヤー名へ置換", () => {
    const missions = new MissionManager();
    const m04 = missions.missions.find((m) => m.id === "m04-exposed-repo")!;
    const report = buildCompletionReport(m04, "corvid");
    expect(report.toName).toBe("Maya Whitmore");
    expect(report.subject).toMatch(/^Re: /);
    expect(report.body.join("\n")).toContain("- corvid");
    expect(report.body.join("\n")).not.toContain("{name}");
  });

  it("識別名が空なら中立の「外部協力者」を使う", () => {
    const missions = new MissionManager();
    const m04 = missions.missions.find((m) => m.id === "m04-exposed-repo")!;
    expect(buildCompletionReport(m04, "").body.join("\n")).toContain("- 外部協力者");
  });

  it("completionReport が無いミッションは依頼者宛に finding から合成する", () => {
    const missions = new MissionManager();
    // completionReport を持たない report ミッションを1つ選ぶ(finding 行がある submit ミッション)。
    const synth = missions.missions.find(
      (m) => m.completionMode === "report" && !m.completionReport && (m.submit?.successBanner ?? []).some((l) => /^finding/i.test(l)),
    );
    expect(synth).toBeTruthy();
    const report = buildCompletionReport(synth!, "corvid");
    expect(report.toName).toBe(synth!.mail.fromName);
    expect(report.subject).toBe(`Re: ${synth!.mail.subject}`);
    expect(report.body.join("\n")).toContain("- corvid");
  });
});

describe("submit.successChatSequence(finalizeMission、2026-09-07)", () => {
  it("startChatSequence があれば会話シーケンスとして起動する(最初の1拍のみ)", () => {
    const env = setup();
    env.ctx.startChatSequence = (channelId, id, npcLines) =>
      env.chat.startSequence(channelId, {
        id,
        steps: npcLines.map((text) => ({ from: "npc" as const, text, advance: "tap" as const })),
      });
    satisfy(env, "k03-old-habits");
    env.missions.finalizeMission("k03-old-habits", env.ctx);

    const owen = env.chat.channels.find((c) => c.id === "owen")!;
    expect(owen.messages.map((m) => m.text)).toEqual(["nightjar。合ってる。"]);
    expect(owen.pendingSequence?.steps.map((s) => s.text)).toEqual([
      "nightjar。合ってる。",
      "……そのやり方を、どこで覚えた？",
    ]);
  });

  it("startChatSequence 未指定なら全行を sendChat で流す(フォールバック)", () => {
    const env = setup(); // ctx に startChatSequence 無し
    satisfy(env, "k03-old-habits");
    env.missions.finalizeMission("k03-old-habits", env.ctx);

    const owen = env.chat.channels.find((c) => c.id === "owen")!;
    expect(owen.messages.map((m) => m.text)).toEqual([
      "nightjar。合ってる。",
      "……そのやり方を、どこで覚えた？",
    ]);
    expect(owen.pendingSequence).toBeUndefined();
  });

  it("K02: successChat(security-team)は通常送信、Nadia はシーケンス", () => {
    const env = setup();
    env.ctx.startChatSequence = (channelId, id, npcLines) =>
      env.chat.startSequence(channelId, {
        id,
        steps: npcLines.map((text) => ({ from: "npc" as const, text, advance: "tap" as const })),
      });
    satisfy(env, "k02-loki");
    env.missions.finalizeMission("k02-loki", env.ctx);

    const team = env.chat.channels.find((c) => c.id === "security-team")!;
    const nadia = env.chat.channels.find((c) => c.id === "nadia")!;
    expect(team.messages.at(-1)?.text).toContain("l0k1 は3件で一致");
    expect(team.pendingSequence).toBeUndefined();
    expect(nadia.messages.map((m) => m.text)).toEqual(["INC-2024-201、最後まで読めた？"]);
    expect(nadia.pendingSequence).toBeTruthy();
  });
});
