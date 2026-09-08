import { describe, expect, it } from "vitest";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { ChatView } from "./chatView";
import { MailView } from "./mailView";

/** スマホの「戻る」スワイプが呼ぶ MailView / ChatView の goBack() の状態遷移。 */

describe("MailView.goBack — 詳細→一覧、一覧なら false", () => {
  it("一覧表示中は false(それ以上戻れない)", () => {
    const container = document.createElement("div");
    const view = new MailView(container, new MissionManager(), () => {});
    view.render();
    expect(view.goBack()).toBe(false);
    expect(container.querySelector(".mail-list")).toBeTruthy();
  });

  it("メールを開いた状態から goBack すると一覧へ戻る", () => {
    const container = document.createElement("div");
    const missions = new MissionManager();
    missions.accept("onboarding"); // 詳細を出し続ける条件(受注済み・未完了)
    const view = new MailView(container, missions, () => {});
    view.render();

    const row = container.querySelector<HTMLElement>(".mail-row");
    expect(row).toBeTruthy();
    row!.click();
    expect(container.querySelector(".mail-detail")).toBeTruthy();

    expect(view.goBack()).toBe(true);
    expect(container.querySelector(".mail-detail")).toBeNull();
    expect(container.querySelector(".mail-list")).toBeTruthy();
    // もう一度は戻れない。
    expect(view.goBack()).toBe(false);
  });
});

describe("ChatView.goBack — チャンネル→一覧、一覧なら false", () => {
  it("一覧表示中は false", () => {
    const container = document.createElement("div");
    const view = new ChatView(container, new ChatManager());
    view.render();
    expect(view.goBack()).toBe(false);
  });

  it("チャンネルを開いた状態から goBack すると一覧へ戻る", () => {
    const container = document.createElement("div");
    const view = new ChatView(container, new ChatManager());
    view.render();

    const entry = container.querySelector<HTMLButtonElement>(".chat-channel-list .chat-row");
    expect(entry).toBeTruthy();
    entry!.click();
    expect(container.querySelector(".chat-toolbar")).toBeTruthy(); // 詳細表示のツールバー

    expect(view.goBack()).toBe(true);
    expect(container.querySelector(".chat-toolbar")).toBeNull();
    expect(container.querySelector(".chat-channel-list")).toBeTruthy();
    expect(view.goBack()).toBe(false);
  });
});
