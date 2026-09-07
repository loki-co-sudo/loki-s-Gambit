import { describe, expect, it } from "vitest";
import { INSIGHT_LINES, SHOCK_MONOLOGUE_LINES } from "./terminal";

describe("K04 ショック後モノローグ(異常の事実だけ、自己解釈は言わせない)", () => {
  it("3行だけで、削除対象の解釈フレーズを含まない", () => {
    expect([...SHOCK_MONOLOGUE_LINES]).toEqual(["……防いだ。", "……何も持っていってない。", "……っ、頭が——"]);
    const joined = SHOCK_MONOLOGUE_LINES.join("\n");
    for (const banned of ["根を詰め", "疲", "派手に入って", "視界が、揺れる", "持っていかなかった"]) {
      expect(joined, `"${banned}" が残っている`).not.toContain(banned);
    }
  });
});

describe("TRUE 証拠の Insight(解釈ではなく観測。攻略役・推理役にしない)", () => {
  it("4件とも監修済みの短い反応に一致する", () => {
    expect(INSIGHT_LINES).toEqual({
      residual: "……71？",
      control: "pause、snapshot、resume。……時刻が同じだ。",
      bridge: "p960-ctrl。通常の経路じゃない。",
      window: "live intervention の間だけ……。",
    });
  });

  it("証拠から一歩先へ踏み込む解釈語を含まない", () => {
    const joined = Object.values(INSIGHT_LINES).join("\n");
    for (const banned of ["前の誰か", "片付けられていない", "発作", "存在そのものが伏せられてる", "境界が変わる", "なんの話だ"]) {
      expect(joined, `"${banned}" が残っている`).not.toContain(banned);
    }
  });
});
