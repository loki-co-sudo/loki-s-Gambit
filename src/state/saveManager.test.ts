import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInitialFileSystem } from "../fs/world";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { NewsManager } from "../missions/newsManager";
import { TrainingManager } from "../missions/trainingManager";
import { SessionState } from "../shell/session";
import { GameState } from "./gameState";
import { SaveManager, SaveManagerRefs } from "./saveManager";

function freshRefs(): SaveManagerRefs {
  return {
    gameState: new GameState(),
    session: new SessionState(createInitialFileSystem()),
    missions: new MissionManager(),
    bank: new BankManager(),
    chat: new ChatManager(),
    training: new TrainingManager(),
    news: new NewsManager(),
  };
}

describe("SaveManager", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("hasSave はセーブ前 false / 保存後 true / clearSave 後 false", () => {
    const sm = new SaveManager(freshRefs());
    expect(sm.hasSave()).toBe(false);
    sm.save();
    expect(sm.hasSave()).toBe(true);
    sm.clearSave();
    expect(sm.hasSave()).toBe(false);
  });

  it("現在プレイの状態をひととおりラウンドトリップする", () => {
    const a = freshRefs();
    a.gameState.data.playerName = "テスター";
    a.gameState.data.routeLock = "true";
    a.missions.accept("onboarding");
    a.missions.markCompleted("onboarding");
    a.bank.deposit("報酬", 450);
    a.chat.addMessage("nadia", "はじめまして。");
    a.training.drills[0].completed = true;
    a.session.baseVfs.writeFile("/root/note.txt", "残しておく");
    new SaveManager(a).save();

    const b = freshRefs();
    const loaded = new SaveManager(b).load();
    expect(loaded).toBe(true);
    expect(b.gameState.data.playerName).toBe("テスター");
    expect(b.gameState.data.routeLock).toBe("true");
    expect(b.missions.missions.find((m) => m.id === "onboarding")!.completed).toBe(true);
    expect(b.bank.balance).toBe(450);
    expect(b.chat.channels.find((c) => c.id === "nadia")!.hidden).toBe(false);
    expect(b.training.drills[0].completed).toBe(true);
    expect(b.session.baseVfs.readFile("/root/note.txt")).toEqual({ ok: true, content: "残しておく" });
  });

  it("Final 進行中 / Gareth chain / 知識条件の途中状態もラウンドトリップする", () => {
    const a = freshRefs();
    // AEGIS Final の途中(probe 済み・1コンポーネント stage 済みで中断)。
    a.gameState.data.finalEscape = {
      boundaryObserved: true,
      stagedComponents: ["telemetry-agent"],
      hostRevealed: false,
    };
    // Gareth chain: 1回スルー済み(連続カウンタ 1、まだ active)。
    a.gameState.data.garethChainStatus = "active";
    a.gameState.data.garethConsecutiveSkips = 1;
    // 知識条件を一部だけ観測済み。
    a.gameState.data.trueEvidence = { residual: true, control: true, bridge: false, window: false };
    a.gameState.data.successorTrace = {
      fingerprint: true,
      infrastructure: false,
      timingPattern: false,
      liveTraceResolved: false,
    };
    a.gameState.data.discoveredIps = ["10.0.9.5"];
    a.gameState.data.afterWorkDestination = "coast";
    new SaveManager(a).save();

    const b = freshRefs();
    expect(new SaveManager(b).load()).toBe(true);
    expect(b.gameState.data.finalEscape).toEqual({
      boundaryObserved: true,
      stagedComponents: ["telemetry-agent"],
      hostRevealed: false,
    });
    expect(b.gameState.data.garethChainStatus).toBe("active");
    expect(b.gameState.data.garethConsecutiveSkips).toBe(1);
    expect(b.gameState.data.trueEvidence).toEqual({
      residual: true,
      control: true,
      bridge: false,
      window: false,
    });
    expect(b.gameState.data.successorTrace.fingerprint).toBe(true);
    expect(b.gameState.data.successorTrace.liveTraceResolved).toBe(false);
    expect(b.gameState.data.discoveredIps).toEqual(["10.0.9.5"]);
    expect(b.gameState.data.afterWorkDestination).toBe("coast");
  });

  it("load はセーブが無ければ false(呼び出し元は新規開始)", () => {
    expect(new SaveManager(freshRefs()).load()).toBe(false);
  });

  it("バージョン不一致のセーブは load で false を返す", () => {
    const a = freshRefs();
    new SaveManager(a).save();
    const raw = JSON.parse(localStorage.getItem("lokis-gambit:save")!);
    raw.version = 999;
    localStorage.setItem("lokis-gambit:save", JSON.stringify(raw));

    const sm = new SaveManager(freshRefs());
    expect(sm.hasSave()).toBe(false);
    expect(sm.load()).toBe(false);
  });

  it("壊れた JSON は握りつぶして新規扱い", () => {
    localStorage.setItem("lokis-gambit:save", "{ not json");
    const sm = new SaveManager(freshRefs());
    expect(sm.hasSave()).toBe(false);
    expect(sm.load()).toBe(false);
  });

  it("appendRun は MetaProgress に周回の要約を積む(セーブ本体とは別キー)", () => {
    const sm = new SaveManager(freshRefs());
    sm.appendRun({
      ending: "true",
      playerName: "1周目",
      majorRelationshipChoices: {},
      majorActionChoices: {},
      trueDiscoveries: ["residual"],
      successorDiscoveries: [],
      afterWorkDestination: null,
    });
    sm.appendRun({
      ending: "normal",
      playerName: "2周目",
      majorRelationshipChoices: {},
      majorActionChoices: {},
      trueDiscoveries: [],
      successorDiscoveries: [],
      afterWorkDestination: null,
    });
    const meta = sm.loadMeta();
    expect(meta.data.completedRuns.map((r) => r.ending)).toEqual(["true", "normal"]);
    // セーブ本体を消しても MetaProgress は残る(周回持ち越し)。
    sm.clearSave();
    expect(sm.loadMeta().data.completedRuns).toHaveLength(2);
  });

  it("あとから追加された NEWS 記事だけラウンドトリップする(常設記事は重複しない)", () => {
    const a = freshRefs();
    const seedCount = a.news.articles.length;
    a.news.addArticle({ id: "broker-arrest", headline: "H", category: "SECURITY", timestamp: "たった今", body: ["x"] });
    new SaveManager(a).save();

    const b = freshRefs();
    new SaveManager(b).load();
    expect(b.news.articles.length).toBe(seedCount + 1);
    expect(b.news.articles[0].id).toBe("broker-arrest"); // 追加記事は先頭
    expect(b.news.snapshot()).toHaveLength(1);
  });

  it("restore は onMissionCompleted を発火させない(restore-safe、SaveManager 経由でも)", () => {
    const a = freshRefs();
    a.missions.markCompleted("onboarding");
    new SaveManager(a).save();

    const b = freshRefs();
    let fired = 0;
    b.missions.onMissionCompleted(() => (fired += 1));
    new SaveManager(b).load();
    expect(fired).toBe(0);
    expect(b.missions.missions.find((m) => m.id === "onboarding")!.completed).toBe(true);
  });
});
