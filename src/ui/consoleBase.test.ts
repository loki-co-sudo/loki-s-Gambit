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
  toggleVisible(): boolean {
    return !this.el.modeToggleEl.hidden;
  }
  /** 実サブクラスの start() 相当(初期モード typed を intent として流す)。 */
  simulateStart(): void {
    this.setInputModeIntent("typed", { silent: true });
  }
  clickToggle(mode: "typed" | "parts"): void {
    this.el.modeToggleEl
      .querySelector<HTMLButtonElement>(`.mode-toggle__btn[data-mode="${mode}"]`)!
      .click();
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

describe("ConsoleBase 入力モードのレスポンシブ固定(スマホ幅では手打ちを封じる)", () => {
  const make = (narrow: { value: boolean }) => {
    const el = makeElements();
    return { el, console: new TestConsole(el, () => narrow.value) };
  };

  it("PC幅 guided: typed/parts を自由に切り替えられる", () => {
    const { console } = make({ value: false });
    console.simulateStart();
    expect(console.currentMode()).toBe("typed");
    expect(console.toggleVisible()).toBe(true);
    console.clickToggle("parts");
    expect(console.currentMode()).toBe("parts");
    console.clickToggle("typed");
    expect(console.currentMode()).toBe("typed");
  });

  it("PC幅 independent: parts 固定・切替バー非表示", () => {
    const { console } = make({ value: false });
    console.simulateStart();
    console.applyAssistanceMode("independent");
    expect(console.currentMode()).toBe("parts");
    expect(console.toggleVisible()).toBe(false);
  });

  it("スマホ幅 guided: parts 固定・切替バー非表示", () => {
    const { el, console } = make({ value: true });
    console.simulateStart();
    expect(console.currentMode()).toBe("parts");
    expect(console.toggleVisible()).toBe(false);
    expect(el.inputEl.disabled).toBe(true);
  });

  it("スマホ幅 independent: parts 固定・切替バー非表示", () => {
    const { console } = make({ value: true });
    console.simulateStart();
    console.applyAssistanceMode("independent");
    expect(console.currentMode()).toBe("parts");
    expect(console.toggleVisible()).toBe(false);
  });

  it("スマホ幅では切替バーのクリックを無視する(誤操作で typed に入らない)", () => {
    const { console } = make({ value: true });
    console.simulateStart();
    console.clickToggle("typed");
    expect(console.currentMode()).toBe("parts");
  });

  it("PC(typed)→スマホ幅で parts へ落ち、PC幅へ戻すと typed に復帰する", () => {
    const narrow = { value: false };
    const { console } = make(narrow);
    console.simulateStart();
    expect(console.currentMode()).toBe("typed");

    narrow.value = true;
    console.refreshResponsiveMode();
    expect(console.currentMode()).toBe("parts");
    expect(console.toggleVisible()).toBe(false);

    narrow.value = false;
    console.refreshResponsiveMode();
    expect(console.currentMode()).toBe("typed");
    expect(console.toggleVisible()).toBe(true);
  });

  it("PC で parts を選んでいれば、スマホ往復後も PC 側は parts のまま(状態の食い違いなし)", () => {
    const narrow = { value: false };
    const { console } = make(narrow);
    console.simulateStart();
    console.clickToggle("parts");

    narrow.value = true;
    console.refreshResponsiveMode();
    expect(console.currentMode()).toBe("parts");

    narrow.value = false;
    console.refreshResponsiveMode();
    expect(console.currentMode()).toBe("parts");
    expect(console.toggleVisible()).toBe(true);
  });

  it("スマホ幅で independent→guided に戻しても parts 固定のまま", () => {
    const { console } = make({ value: true });
    console.simulateStart();
    console.applyAssistanceMode("independent");
    console.applyAssistanceMode("guided");
    expect(console.currentMode()).toBe("parts");
    expect(console.toggleVisible()).toBe(false);
  });
});
