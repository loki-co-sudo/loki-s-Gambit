import { describe, expect, it } from "vitest";
import { ThoughtWindow, ThoughtWindowElements } from "./thoughtWindow";

function setup(): ThoughtWindowElements {
  const overlayEl = document.createElement("div");
  overlayEl.classList.add("hidden");
  const screenEl = document.createElement("div");
  return { overlayEl, screenEl };
}

describe("ThoughtWindow", () => {
  it("shows itself on the first playLine and hides on hide()", async () => {
    const el = setup();
    const tw = new ThoughtWindow(el);
    const p = tw.playLine("hello");
    expect(el.overlayEl.classList.contains("hidden")).toBe(false);
    await p;
    expect(el.screenEl.textContent).toBe("hello");
    tw.hide();
    expect(el.overlayEl.classList.contains("hidden")).toBe(true);
  });

  it("skip() finishes the active line immediately and makes the rest of the sequence instant", async () => {
    const el = setup();
    const tw = new ThoughtWindow(el);
    // 文字送り中に画面タップ相当のskip()を呼ぶ(ConsoleBase.skipTypewriters()の相乗り経路を模す)。
    const p = tw.playLine("a somewhat long line of monologue text");
    tw.skip();
    const start = Date.now();
    await p;
    expect(Date.now() - start).toBeLessThan(50); // 文字送り(8ms/字)を待たず即座に完了するはず
    expect(el.screenEl.textContent).toBe("a somewhat long line of monologue text");

    // 同じシーケンス内の次の行も、character-by-characterの文字送りを待たず即座に全文表示される。
    const start2 = Date.now();
    await tw.playLine("second line, also fairly long for the test");
    expect(Date.now() - start2).toBeLessThan(50);
  });

  it("honors prefers-reduced-motion by showing text instantly without typewriting", async () => {
    const el = setup();
    const tw = new ThoughtWindow(el);
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addListener: () => {},
      removeListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      const start = Date.now();
      await tw.playLine("this line should appear instantly under reduced motion");
      expect(Date.now() - start).toBeLessThan(50);
      expect(el.screenEl.textContent).toBe("this line should appear instantly under reduced motion");
    } finally {
      window.matchMedia = original;
    }
  });

  it("clear() resets the skip state for a new sequence", async () => {
    const el = setup();
    const tw = new ThoughtWindow(el);
    await tw.playLine("first sequence line");
    tw.skip();
    tw.clear();
    // skip状態がリセットされているため、次のシーケンスの1行目は通常通り文字送りされる
    // (skipRemainingが引き継がれていれば即時完了してしまうはず)。
    const start = Date.now();
    await tw.playLine("aa");
    expect(Date.now() - start).toBeGreaterThanOrEqual(8);
  });
});
