import { describe, expect, it, vi } from "vitest";
import { Mission } from "../missions/missionManager";
import { MissionNav, MissionNavElements } from "./missionNav";

function setup(): MissionNavElements {
  const overlayEl = document.createElement("div");
  overlayEl.classList.add("hidden");
  const titleEl = document.createElement("span");
  const screenEl = document.createElement("div");
  const closeBtnEl = document.createElement("button");
  return { overlayEl, titleEl, screenEl, closeBtnEl };
}

function makeMission(briefing: string[]): Mission {
  return {
    id: "test-mission",
    title: "テストミッション",
    briefing,
    mail: {
      fromName: "テスト",
      from: "test@example.com",
      subject: "件名",
      preview: "プレビュー",
      timestamp: "00/00 00:00",
      body: [],
      displayOrder: 0,
    },
    accepted: true,
    completed: false,
    read: true,
  };
}

describe("MissionNav", () => {
  it("show() displays the overlay with mission title and numbered briefing steps", () => {
    const el = setup();
    const nav = new MissionNav(el);
    nav.show(makeMission(["ssh接続せよ", "lsで確認せよ"]));

    expect(el.overlayEl.classList.contains("hidden")).toBe(false);
    expect(el.titleEl.textContent).toContain("テストミッション");
    const steps = el.screenEl.querySelectorAll(".mission-nav-step");
    expect(steps.length).toBe(2);
    expect(steps[0].querySelector(".mission-nav-step__num")?.textContent).toBe("1");
    expect(steps[0].querySelector(".mission-nav-step__text")?.textContent).toBe("ssh接続せよ");
    expect(steps[1].querySelector(".mission-nav-step__num")?.textContent).toBe("2");
  });

  it("hide() hides the overlay", () => {
    const el = setup();
    const nav = new MissionNav(el);
    nav.show(makeMission(["手順1"]));
    nav.hide();
    expect(el.overlayEl.classList.contains("hidden")).toBe(true);
  });

  it("clicking the close button hides itself and notifies onClose", () => {
    const el = setup();
    const onClose = vi.fn();
    const nav = new MissionNav(el, onClose);
    nav.show(makeMission(["手順1"]));
    el.closeBtnEl.click();
    expect(el.overlayEl.classList.contains("hidden")).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("show() replaces previous steps rather than appending", () => {
    const el = setup();
    const nav = new MissionNav(el);
    nav.show(makeMission(["最初の手順"]));
    nav.show(makeMission(["別の手順A", "別の手順B"]));
    const steps = el.screenEl.querySelectorAll(".mission-nav-step");
    expect(steps.length).toBe(2);
  });
});
