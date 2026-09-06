import { describe, expect, it } from "vitest";
import { createInitialMetaProgressData, MetaProgress } from "./metaProgress";

describe("MetaProgress (Phase 2: 型と器のみ)", () => {
  it("初期状態は空の completedRuns", () => {
    const d = createInitialMetaProgressData();
    expect(d.version).toBe(1);
    expect(d.completedRuns).toEqual([]);
  });

  it("version不一致は新規扱いで作り直す", () => {
    const restored = MetaProgress.fromJSON({ version: 999, completedRuns: [{} as never] });
    expect(restored.data.version).toBe(1);
    expect(restored.data.completedRuns).toEqual([]);
  });

  it("同じversionならデータを保持する", () => {
    const src = new MetaProgress();
    src.data.completedRuns.push({
      ending: "normal",
      playerName: "テスト",
      majorRelationshipChoices: {},
      majorActionChoices: {},
      trueDiscoveries: [],
      successorDiscoveries: [],
      afterWorkDestination: null,
    });
    const restored = MetaProgress.fromJSON(JSON.parse(JSON.stringify(src.toJSON())));
    expect(restored.data.completedRuns).toHaveLength(1);
    expect(restored.data.completedRuns[0].playerName).toBe("テスト");
  });
});
