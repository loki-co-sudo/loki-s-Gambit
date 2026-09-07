import { describe, expect, it } from "vitest";
import { createCorpsecFusionFileSystem } from "./corpsecFusion";
import { controlSessionLog, CONTROL_SESSION_LOG } from "./world";

describe("playerName の本文への差し込み(`docs/15` item 12)", () => {
  it("corpsec-fusion の assessment.md: 名前なしは匿名の「外部協力者」のまま", () => {
    const vfs = createCorpsecFusionFileSystem("");
    const md = vfs.readFile("/srv/fusion/loki/assessment.md");
    expect(md.ok).toBe(true);
    if (md.ok) {
      expect(md.content).toContain("同一の外部協力者から報告された");
      expect(md.content).not.toContain("handle:");
      expect(md.content).toContain("submit で報告すること"); // 提出節が末尾に残っている
    }
  });

  it("corpsec-fusion の assessment.md: 名前ありは handle として1度だけ出る", () => {
    const vfs = createCorpsecFusionFileSystem("corvid");
    const md = vfs.readFile("/srv/fusion/loki/assessment.md");
    expect(md.ok).toBe(true);
    if (md.ok) {
      expect(md.content).toContain("handle: corvid");
      expect((md.content.match(/corvid/g) ?? []).length).toBe(1);
      expect(md.content).toContain("TA-0019"); // 本文の他の要素は不変
    }
  });

  it("controlSessionLog: 名前なしは既定の CONTROL ログそのまま", () => {
    expect(controlSessionLog("")).toBe(CONTROL_SESSION_LOG);
    expect(controlSessionLog()).toBe(CONTROL_SESSION_LOG);
  });

  it("controlSessionLog: 名前ありは最終行だけ差し替え、判定マーカーは不変", () => {
    const log = controlSessionLog("corvid");
    expect(log).toContain("operator handle: corvid.");
    expect(log).not.toContain("no operator note.");
    // True 判定マーカーはそのまま。
    expect(log).toContain("assistance.profile = reduced");
  });
});
