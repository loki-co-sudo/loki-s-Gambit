import { beforeEach, describe, expect, it } from "vitest";
import { BuilderCommand } from "./commandBuilder";
import { ConsoleBase, ConsoleBaseElements } from "./consoleBase";

function makeElements(): ConsoleBaseElements {
  const modeToggleEl = document.createElement("div");
  modeToggleEl.className = "mode-toggle";
  for (const m of ["typed", "parts"]) {
    const btn = document.createElement("button");
    btn.className = "mode-toggle__btn";
    btn.dataset.mode = m;
    modeToggleEl.appendChild(btn);
  }
  const inputEl = document.createElement("textarea");
  return {
    screenEl: document.createElement("div"),
    modeToggleEl,
    windowStackEl: document.createElement("div"),
    builderContainerEl: document.createElement("div"),
    builderExecuteBtn: document.createElement("button"),
    builderCancelBtn: document.createElement("button"),
    inputRowEl: document.createElement("div"),
    inputEl,
    promptEl: document.createElement("span"),
    mobileExecBtn: document.createElement("button"),
    mobileClearBtn: document.createElement("button"),
  };
}

class TestConsole extends ConsoleBase {
  protected buildCommandSpecs(): BuilderCommand[] {
    return [];
  }
  protected submitLine(): void {}
  currentMode(): string {
    return this.mode;
  }
}

describe("ConsoleBase.applyAssistanceMode (Phase 3)", () => {
  let el: ConsoleBaseElements;
  let console: TestConsole;

  beforeEach(() => {
    el = makeElements();
    console = new TestConsole(el);
  });

  it("既定は typed、モード切替バーは表示", () => {
    expect(console.currentMode()).toBe("typed");
    expect(el.modeToggleEl.hidden).toBe(false);
  });

  it("guided: モード切替バーを表示する(自由に typed/parts を選べる)", () => {
    console.applyAssistanceMode("independent");
    console.applyAssistanceMode("guided");
    expect(el.modeToggleEl.hidden).toBe(false);
    // guided はバーを再表示するだけで this.mode は戻さない(independent で parts に
    // 入っていたら parts のまま。プレイヤーがバーで typed を選ぶ)。この no-op を明示的に固定する。
    expect(console.currentMode()).toBe("parts");
  });

  it("independent: モード切替バーを隠して parts へ固定する(手入力にはしない)", () => {
    console.applyAssistanceMode("independent");
    expect(el.modeToggleEl.hidden).toBe(true);
    expect(console.currentMode()).toBe("parts");
    expect(el.inputEl.disabled).toBe(true);
  });

  it("typed でいる状態から independent にすると parts へ遷移する(ショック時に起きる遷移)", () => {
    expect(console.currentMode()).toBe("typed");
    console.applyAssistanceMode("independent");
    expect(console.currentMode()).toBe("parts");
    expect(el.inputEl.disabled).toBe(true);
  });
});
