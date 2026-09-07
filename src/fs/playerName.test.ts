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
    // 主人公 = SUBJECT。プレイヤー名は operator ではなく subject の profile alias として載る。
    expect(log).toContain("subject resumed. profile alias: corvid.");
    expect(log).not.toContain("no operator note.");
    expect(log).not.toContain("operator handle:");
    // True 判定マーカーはそのまま。
    expect(log).toContain("assistance.profile = reduced");
  });
});

describe("MetaProgress の archive 反映(`docs/06`、`docs/15` item 11)", () => {
  const residual = (fs: ReturnType<typeof createInitialFileSystem>) => {
    const r = fs.readFile("/mnt/runtime/.cache/71/.text");
    return r.ok ? r.content : "";
  };

  it("周回なし: RESIDUAL に mark 行を足さない", () => {
    const text = residual(createInitialFileSystem());
    expect(text).toContain("subject-71");
    expect(text).not.toContain("mark    :");
  });

  it("周回あり: 残骸に紛れた1語のフラグ行だけ足す(回数・outcome・「前周」等を出さない)", () => {
    const base = residual(createInitialFileSystem());
    const withRuns = residual(createInitialFileSystem({ pastEndings: ["normal", "true"] }));
    const added = withRuns.slice(base.length); // 追加ぶんだけを見る
    expect(added).toBe("mark    : crossed\n"); // 直近 = true → 中立1語。回数も outcome も無い
    for (const w of ["alloc", "outcome", "prior", "run", "周回", "前周", "前回", "あなた", "2"]) {
      expect(added, `"${w}" が追加行に出ている`).not.toContain(w);
    }
  });
});
