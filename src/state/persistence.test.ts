import { describe, expect, it, vi } from "vitest";
import { createInitialFileSystem } from "../fs/world";
import { GameState } from "./gameState";
import { VirtualFileSystem } from "../fs/vfs";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { TrainingManager } from "../missions/trainingManager";

describe("BankManager snapshot / restore", () => {
  it("残高と取引履歴をラウンドトリップする", () => {
    const a = new BankManager();
    a.deposit("報酬 A", 450);
    a.deposit("報酬 B", 12000);
    const snap = JSON.parse(JSON.stringify(a.snapshot()));

    const b = new BankManager();
    b.restore(snap);
    expect(b.balance).toBe(12450);
    expect(b.transactions.map((t) => t.label)).toEqual(["報酬 B", "報酬 A"]);
  });

  it("restore は既存の取引を置き換える(重複しない)", () => {
    const a = new BankManager();
    a.deposit("x", 100);
    const b = new BankManager();
    b.deposit("既存", 999);
    b.restore(a.snapshot());
    expect(b.transactions).toHaveLength(1);
    expect(b.balance).toBe(100);
  });
});

describe("ChatManager snapshot / restore", () => {
  it("メッセージ・未読・非表示フラグをラウンドトリップする", () => {
    const a = new ChatManager();
    a.addMessage("nadia", "はじめまして。"); // hidden 解除 + hasUnread + メッセージ追加
    const snap = JSON.parse(JSON.stringify(a.snapshot()));

    const b = new ChatManager();
    b.restore(snap);
    const nadia = b.channels.find((c) => c.id === "nadia")!;
    expect(nadia.hidden).toBe(false);
    expect(nadia.hasUnread).toBe(true);
    expect(nadia.messages.at(-1)?.text).toBe("はじめまして。");
    // 触っていないチャンネルはセーブ側の状態に揃う(owen は hidden のまま)。
    expect(b.channels.find((c) => c.id === "owen")!.hidden).toBe(true);
  });

  it("restore は addMessage を経由しない(シードが重複しない)", () => {
    const a = new ChatManager();
    const jackBefore = a.channels.find((c) => c.id === "jack")!.messages.length;
    a.addMessage("jack", "追加");
    const b = new ChatManager();
    b.restore(a.snapshot());
    const jack = b.channels.find((c) => c.id === "jack")!;
    expect(jack.messages).toHaveLength(jackBefore + 1);
  });
});

describe("TrainingManager snapshot / restore", () => {
  it("クリア済みドリルをラウンドトリップする", () => {
    const a = new TrainingManager();
    a.drills[0].completed = true;
    a.drills[2].completed = true;
    const ids = JSON.parse(JSON.stringify(a.snapshotCompleted()));

    const b = new TrainingManager();
    b.drills[1].completed = true; // 上書きされるべき
    b.restoreCompleted(ids);
    expect(b.drills[0].completed).toBe(true);
    expect(b.drills[1].completed).toBe(false);
    expect(b.drills[2].completed).toBe(true);
  });
});

describe("MissionManager snapshot / restore", () => {
  it("accepted / completed / read / reportReady / mailOpenEffectFired をラウンドトリップする", () => {
    const a = new MissionManager();
    a.accept("onboarding");
    a.markRead("onboarding");
    a.markCompleted("onboarding");
    // report 方式のミッションで「技術条件達成・報告未送信」も保持されること。
    a.accept("m02-open-port");
    a.markObjectiveSatisfied("m02-open-port", {
      gameState: new GameState(),
      depositToBank: () => {},
      sendChat: () => {},
    });
    const m2a = a.missions.find((x) => x.id === "m02-open-port")!;
    m2a.mailOpenEffectFired = true;
    expect(m2a.reportReady).toBe(true);
    const snap = JSON.parse(JSON.stringify(a.snapshotRunState()));

    const b = new MissionManager();
    b.restoreRunState(snap);
    const m = b.missions.find((x) => x.id === "onboarding")!;
    expect(m.accepted).toBe(true);
    expect(m.completed).toBe(true);
    expect(m.read).toBe(true);
    const m2 = b.missions.find((x) => x.id === "m02-open-port")!;
    expect(m2.reportReady).toBe(true);
    expect(m2.completed).toBe(false);
    expect(m2.mailOpenEffectFired).toBe(true);
  });

  it("restoreRunState は onMissionCompleted リスナーを発火させない(restore-safe)", () => {
    const a = new MissionManager();
    a.markCompleted("onboarding");
    const snap = a.snapshotRunState();

    const b = new MissionManager();
    const listener = vi.fn();
    b.onMissionCompleted(listener);
    b.restoreRunState(snap);
    expect(listener).not.toHaveBeenCalled();
    expect(b.missions.find((x) => x.id === "onboarding")!.completed).toBe(true);
  });

  it("セーブに無い id は既定値のまま(前方互換)", () => {
    const b = new MissionManager();
    b.restoreRunState([{ id: "does-not-exist", accepted: true, completed: true, read: true }]);
    expect(b.missions.every((m) => !m.completed)).toBe(true);
  });

  it("retired フラグをラウンドトリップし、retired ミッションは受信トレイに出ない", () => {
    const a = new MissionManager();
    a.markCompleted("onboarding");
    a.markCompleted("oliver-archive-hunt");
    a.markCompleted("defense-tutorial");
    a.markCompleted("log-analysis");
    a.markCompleted("m02-open-port");
    a.markCompleted("m03-first-report");
    a.markCompleted("m04-exposed-repo");
    // ここで g01-easy-money が受注可能に。
    expect(a.isInboxVisible("g01-easy-money")).toBe(true);
    expect(a.hasPendingGig()).toBe(true);

    const retired = a.retireUnstartedGigs();
    expect(retired).toBeGreaterThan(0);
    expect(a.isInboxVisible("g01-easy-money")).toBe(false);
    expect(a.hasPendingGig()).toBe(false);

    const b = new MissionManager();
    b.restoreRunState(JSON.parse(JSON.stringify(a.snapshotRunState())));
    expect(b.missions.find((m) => m.id === "g01-easy-money")!.retired).toBe(true);
  });

  it("retireUnstartedGigs は受注済み / 完了済みの gig は撤収しない", () => {
    const a = new MissionManager();
    a.accept("g01-easy-money");
    a.retireUnstartedGigs();
    expect(a.missions.find((m) => m.id === "g01-easy-money")!.retired).toBeFalsy();
  });
});

describe("VirtualFileSystem replaceState", () => {
  it("既存インスタンスの中身をセーブデータで丸ごと置き換える", () => {
    const vfs = createInitialFileSystem();
    vfs.writeFile("/root/scratch.txt", "hello");
    const saved = JSON.parse(JSON.stringify(vfs.toJSON()));

    const other = createInitialFileSystem();
    other.writeFile("/root/other.txt", "different");
    other.replaceState(saved);
    expect(other.readFile("/root/scratch.txt")).toEqual({ ok: true, content: "hello" });
    expect(other.readFile("/root/other.txt").ok).toBe(false);
  });

  it("VirtualFileSystem.fromJSON と replaceState は同じ木を作る", () => {
    const vfs = createInitialFileSystem();
    vfs.writeFile("/root/a.txt", "A");
    const saved = vfs.toJSON();
    const viaStatic = VirtualFileSystem.fromJSON(JSON.parse(JSON.stringify(saved)));
    const viaReplace = createInitialFileSystem();
    viaReplace.replaceState(JSON.parse(JSON.stringify(saved)));
    expect(JSON.stringify(viaReplace.toJSON())).toEqual(JSON.stringify(viaStatic.toJSON()));
  });
});
