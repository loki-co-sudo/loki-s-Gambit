import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Ending, EndingOverlay, EndingOverlayElements, ENDING_SCRIPTS } from "./endingOverlay";

const ALL_ENDINGS: Ending[] = ["normal", "successor", "true", "contractor"];

function setup(): EndingOverlayElements {
  const overlayEl = document.createElement("div");
  overlayEl.classList.add("hidden");
  const beatsEl = document.createElement("div");
  const cardEl = document.createElement("div");
  cardEl.classList.add("hidden");
  const cardTitleEl = document.createElement("div");
  const cardSubtitleEl = document.createElement("div");
  return { overlayEl, beatsEl, cardEl, cardTitleEl, cardSubtitleEl };
}

describe("ENDING_SCRIPTS(`docs/15` item 10)", () => {
  it("4ルートすべてにタイトルカードの文面があり、card ルートは独白も持つ", () => {
    for (const ending of ALL_ENDINGS) {
      const s = ENDING_SCRIPTS[ending];
      // terminal presentation(TRUE)は独白を持たない = 演出そのものに委ねる(§11 item 5)。
      if ((s.presentation ?? "card") === "card") {
        expect(s.monologue.length, `${ending} の monologue`).toBeGreaterThan(0);
        expect(s.monologue.every((l) => l.trim().length > 0)).toBe(true);
      } else {
        expect(s.monologue, `${ending} は terminal なので独白なし`).toEqual([]);
      }
      expect(s.cardTitle.trim().length, `${ending} の cardTitle`).toBeGreaterThan(0);
      expect(s.cardSubtitle.trim().length, `${ending} の cardSubtitle`).toBeGreaterThan(0);
    }
  });

  it("カード副題はルート名で、大見出しは全ルート共通", () => {
    expect(ENDING_SCRIPTS.successor.cardSubtitle).toBe("SUCCESSOR");
    expect(ENDING_SCRIPTS.true.cardSubtitle).toBe("TRUE");
    expect(ENDING_SCRIPTS.contractor.cardSubtitle).toBe("CONTRACTOR");
    expect(ENDING_SCRIPTS.normal.cardSubtitle).toBe("NORMAL");
    const titles = new Set(ALL_ENDINGS.map((e) => ENDING_SCRIPTS[e].cardTitle));
    expect(titles.size).toBe(1);
  });

  it("SUCCESSOR の beats は扉→ノック(`docs/05`)", () => {
    const succ = ENDING_SCRIPTS.successor.beats.join("\n");
    expect(succ).toContain("扉");
    expect(succ).toContain("ノック");
  });

  it("TRUE は card ではなく terminal presentation。lines と、入力済み・未実行の prompt/typed を持つ", () => {
    const t = ENDING_SCRIPTS.true;
    expect(t.presentation).toBe("terminal");
    expect(t.terminal?.lines.length ?? 0).toBeGreaterThan(0);
    expect((t.terminal?.prompt ?? "").length).toBeGreaterThan(0);
    expect((t.terminal?.typed ?? "").length).toBeGreaterThan(0);
    // beats は使わない。
    expect(t.beats).toEqual([]);
  });

  it("card ルート(normal / successor / contractor)は presentation を明示しないか card", () => {
    for (const e of ["normal", "successor", "contractor"] as const) {
      expect(ENDING_SCRIPTS[e].presentation ?? "card").toBe("card");
    }
  });

  it("NORMAL は独白のみで beats を持たない", () => {
    expect(ENDING_SCRIPTS.normal.beats).toEqual([]);
  });
});

describe("EndingOverlay.play", () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    // reduced-motion 扱いにして待ち時間ゼロで進める。
    window.matchMedia = ((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it("overlay を表示し、beats を全行描画してからタイトルカードを出す(SUCCESSOR)", async () => {
    const el = setup();
    const overlay = new EndingOverlay(el);
    await overlay.play(ENDING_SCRIPTS.successor);

    expect(el.overlayEl.classList.contains("hidden")).toBe(false);
    expect(el.overlayEl.classList.contains("ending-overlay--in")).toBe(true);
    expect(el.overlayEl.classList.contains("ending-overlay--card")).toBe(true);
    expect(el.cardEl.classList.contains("hidden")).toBe(false);
    expect(el.cardTitleEl.textContent).toBe("LOKI'S GAMBIT");
    expect(el.cardSubtitleEl.textContent).toBe("SUCCESSOR");
    expect(el.beatsEl.querySelectorAll(".ending-overlay__beat")).toHaveLength(
      ENDING_SCRIPTS.successor.beats.length,
    );
  });

  it("beats の無い NORMAL でもタイトルカードまで到達する", async () => {
    const el = setup();
    const overlay = new EndingOverlay(el);
    await overlay.play(ENDING_SCRIPTS.normal);
    expect(el.beatsEl.querySelectorAll(".ending-overlay__beat")).toHaveLength(0);
    expect(el.cardSubtitleEl.textContent).toBe("NORMAL");
    expect(el.overlayEl.classList.contains("ending-overlay--card")).toBe(true);
  });

  it("TRUE(terminal): カードを出さず、素ターミナルへ落ちて prompt+typed で止まる", async () => {
    const el = setup();
    const overlay = new EndingOverlay(el);
    await overlay.play(ENDING_SCRIPTS.true);
    expect(el.overlayEl.classList.contains("ending-overlay--terminal")).toBe(true);
    expect(el.overlayEl.classList.contains("ending-overlay--card")).toBe(false);
    expect(el.cardEl.classList.contains("hidden")).toBe(true);
    const prompt = el.beatsEl.querySelector(".ending-overlay__term-prompt");
    expect(prompt?.textContent).toContain(ENDING_SCRIPTS.true.terminal!.typed); // 入力済み
    expect(prompt?.querySelector(".ending-overlay__term-cursor")).toBeTruthy(); // 未実行(カーソル点滅)
  });

  it("2回目の play は前回の行をクリアし、terminal→card へ切り替わる", async () => {
    const el = setup();
    const overlay = new EndingOverlay(el);
    await overlay.play(ENDING_SCRIPTS.true);
    await overlay.play(ENDING_SCRIPTS.contractor);
    expect(el.overlayEl.classList.contains("ending-overlay--terminal")).toBe(false);
    expect(el.beatsEl.querySelectorAll(".ending-overlay__term-line")).toHaveLength(0);
    expect(el.beatsEl.querySelectorAll(".ending-overlay__beat")).toHaveLength(
      ENDING_SCRIPTS.contractor.beats.length,
    );
    expect(el.cardSubtitleEl.textContent).toBe("CONTRACTOR");
  });
});
