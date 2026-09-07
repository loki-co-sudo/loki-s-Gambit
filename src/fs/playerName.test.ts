import { describe, expect, it } from "vitest";
import { createCorpsecFusionFileSystem } from "./corpsecFusion";
import { controlSessionLog, CONTROL_SESSION_LOG, createInitialFileSystem } from "./world";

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

describe("MetaProgress の archive 反映(`docs/06`、`docs/15` item 11)", () => {
  const residual = (fs: ReturnType<typeof createInitialFileSystem>) => {
    const r = fs.readFile("/mnt/runtime/.cache/71/.text");
    return r.ok ? r.content : "";
  };

  it("周回なし: RESIDUAL に prior 行を足さない", () => {
    const text = residual(createInitialFileSystem());
    expect(text).toContain("subject-71");
    expect(text).not.toContain("prior");
  });

  it("周回あり: 割り当て回数と直近の帰結を中立表現で1行足す(「あなた」「前回」は書かない)", () => {
    const text = residual(createInitialFileSystem({ pastEndings: ["normal", "true"] }));
    expect(text).toContain("2 alloc(s) on this partition");
    expect(text).toContain("boundary crossed"); // true の中立タグ
    expect(text).not.toContain("あなた");
    expect(text).not.toContain("前回");
    expect(text).not.toContain("前周");
  });
});
