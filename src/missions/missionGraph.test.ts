import { describe, expect, it } from "vitest";
import { MissionManager } from "./missionManager";
import { PLACEHOLDER_MISSIONS } from "./placeholderMissions";

/**
 * Phase 5 Step 2+3(章立て再構成)のグラフ検証。
 * `requiresMissionId` で組んだ有向グラフが:
 *  (a) 循環を持たない
 *  (b) 根以外はすべて実在する前提ミッションを指す
 *  (c) 本編スパインのトポロジカル順が v2(`docs/03`)の Chapter 順と一致する
 *  (d) すべての枝(gig 連鎖・訓練ドリル・flavor mail)はスパイン節へ(直接/間接に)接続する
 *  (e) すべての前提エッジで child.displayOrder > parent.displayOrder
 *      (受信トレイは displayOrder 降順。新たに解放されたメールが古いメールより下に
 *       表示されるのを防ぐための不変条件、advisor plan check)
 */

/** 本編スパイン。順序は v2(`docs/03`)Chapter 1→7。各節に Chapter 番号を対応させる。 */
const SPINE: Array<{ id: string; chapter: number }> = [
  { id: "onboarding", chapter: 1 },
  { id: "oliver-archive-hunt", chapter: 1 },
  { id: "defense-tutorial", chapter: 1 },
  { id: "log-analysis", chapter: 1 },
  { id: "m02-open-port", chapter: 1 },
  { id: "m03-first-report", chapter: 1 },
  { id: "m04-exposed-repo", chapter: 2 },
  { id: "privilege-escalation", chapter: 2 },
  { id: "persistence-check", chapter: 2 },
  { id: "repeat-offender", chapter: 2 },
  { id: "m08-incident-response", chapter: 3 },
  { id: "shadow-contact", chapter: 3 },
  { id: "k02-loki", chapter: 3 },
  { id: "m10-malware-trace", chapter: 4 },
  { id: "c02-owen-shaw", chapter: 4 },
  { id: "m11-cat-and-mouse", chapter: 4 },
  { id: "k03-old-habits", chapter: 4 },
  { id: "m12-defense", chapter: 5 },
  { id: "m13-correlation", chapter: 5 },
  { id: "k04-the-gambit", chapter: 5 },
  { id: "m14-web-incident", chapter: 6 },
  { id: "m15-privilege-ii", chapter: 6 },
  { id: "m16-forensics", chapter: 6 },
  { id: "c03-aftermath", chapter: 6 },
  { id: "c04-temp-alliance", chapter: 7 },
  { id: "final-showdown", chapter: 7 },
];

describe("mission graph (Phase 5 Step 2+3 章立て再構成)", () => {
  const mgr = new MissionManager();
  const byId = new Map(mgr.missions.map((m) => [m.id, m]));

  it("(b) 前提ミッション id はすべて実在する", () => {
    for (const m of mgr.missions) {
      if (m.requiresMissionId) {
        expect(byId.has(m.requiresMissionId), `${m.id} の前提 ${m.requiresMissionId} が存在しない`).toBe(true);
      }
      if (m.requiresAlsoMissionId) {
        expect(
          byId.has(m.requiresAlsoMissionId),
          `${m.id} の2本目の前提 ${m.requiresAlsoMissionId} が存在しない`,
        ).toBe(true);
      }
    }
  });

  it("(a) 前提チェーンに循環がない / 必ず根(前提なし)へ到達する", () => {
    for (const start of mgr.missions) {
      const seen = new Set<string>();
      let cur: string | undefined = start.id;
      while (cur) {
        expect(seen.has(cur), `${start.id} の前提チェーンが循環している (${cur})`).toBe(false);
        seen.add(cur);
        cur = byId.get(cur)?.requiresMissionId;
      }
    }
  });

  it("(c) 本編スパインは1本の鎖で、v2 Chapter 順に並ぶ", () => {
    // final-showdown から前提をたどると SPINE の逆順になる。
    const walked: string[] = [];
    let cur: string | undefined = "final-showdown";
    while (cur) {
      walked.push(cur);
      cur = byId.get(cur)?.requiresMissionId;
    }
    walked.reverse();
    expect(walked).toEqual(SPINE.map((s) => s.id));

    // Chapter 番号は単調非減少。
    const chapters = SPINE.map((s) => s.chapter);
    for (let i = 1; i < chapters.length; i++) {
      expect(chapters[i]).toBeGreaterThanOrEqual(chapters[i - 1]);
    }
  });

  it("(d) すべての枝はスパイン節へ(間接的に)接続する", () => {
    const spineIds = new Set(SPINE.map((s) => s.id));
    for (const m of mgr.missions) {
      if (m.kind === "info") continue; // flavor backlog(前提なし)は対象外
      // 前提チェーンをたどってスパイン節に触れるか、自身がスパイン節か。
      let cur: string | undefined = m.id;
      let touchesSpine = false;
      while (cur) {
        if (spineIds.has(cur)) {
          touchesSpine = true;
          break;
        }
        cur = byId.get(cur)?.requiresMissionId;
      }
      // 前提なしでスパイン外のミッション(= 孤立ノード)が無いことを保証する。
      const isRootlessNonSpine = !m.requiresMissionId && !spineIds.has(m.id);
      expect(touchesSpine || !isRootlessNonSpine, `${m.id} がスパインに接続していない孤立ノード`).toBe(true);
    }
  });

  it("(f) 受信トレイを displayOrder 降順に並べると timestamp も新しい順になる", () => {
    // "MM/DD HH:MM" を年内の分単位に変換(年はまたがない前提。閏や月末は概算で十分)。
    const parse = (ts: string): number => {
      const m = ts.match(/^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/);
      if (!m) throw new Error(`不正な timestamp: ${ts}`);
      const [, mo, d, h, mi] = m.map(Number);
      return ((mo * 31 + d) * 24 + h) * 60 + mi;
    };
    const sorted = [...mgr.missions].sort((a, b) => b.mail.displayOrder - a.mail.displayOrder);
    for (let i = 1; i < sorted.length; i++) {
      const above = sorted[i - 1];
      const below = sorted[i];
      expect(
        parse(above.mail.timestamp),
        `${above.id}(${above.mail.timestamp}) は ${below.id}(${below.mail.timestamp}) より上に出るので、時刻も同じか新しくあるべき`,
      ).toBeGreaterThanOrEqual(parse(below.mail.timestamp));
    }
  });

  it("(e) 前提エッジは child.displayOrder > parent.displayOrder", () => {
    for (const m of mgr.missions) {
      for (const parentId of [m.requiresMissionId, m.requiresAlsoMissionId]) {
        if (!parentId) continue;
        const parent = byId.get(parentId);
        if (!parent) continue;
        expect(
          m.mail.displayOrder,
          `${m.id}(${m.mail.displayOrder}) は前提 ${parent.id}(${parent.mail.displayOrder}) より後に表示されるべき`,
        ).toBeGreaterThan(parent.mail.displayOrder);
      }
    }
  });

  it("K04 THE GAMBIT は防御ミッションで、完了時に専属演出へ譲る", () => {
    const k04 = byId.get("k04-the-gambit");
    expect(k04?.kind).toBe("defense");
    expect(k04?.skipCompletionFx).toBe(true);
  });

  it("v2 のミッションスロットはすべて本実装済みで、submit 系の仮ミッションは残っていない", () => {
    // 2026-09-07: C04 TEMPORARY ALLIANCE を chapter7.ts へ本実装し、PLACEHOLDER_MISSIONS が空になった。
    expect(PLACEHOLDER_MISSIONS.length).toBe(0);
  });

  it("(将来ガード)submit 系の仮ミッションが再追加された場合、briefing に解答を含み revealBriefingInTerminal を持つ", () => {
    // ショック後の independent モード(コマンドビルダー)は discoveredAnswers にある値しか
    // 解答候補に出せない。仮ミッションの解答("done" 等)が画面に出ないと先へ進めなくなるため、
    // 開始時に briefing を出力する設定(revealBriefingInTerminal)と、briefing 文言に解答が
    // 含まれることの両方を保証する。現在は該当なし(空ループ)。G_KEY 等の新スロット追加時のガード。
    const placeholderIds = new Set(PLACEHOLDER_MISSIONS.map((m) => m.id));
    const placeholders = mgr.missions.filter((m) => placeholderIds.has(m.id) && m.submit);
    for (const m of placeholders) {
      expect(m.revealBriefingInTerminal, `${m.id} は revealBriefingInTerminal を持つべき`).toBe(true);
      const briefingText = m.briefing.join("\n").toLowerCase();
      expect(briefingText, `${m.id} の briefing に解答 "${m.submit!.answer}" が含まれるべき`).toContain(
        m.submit!.answer.toLowerCase(),
      );
    }
  });

  it("旧ショック/ボストリガー(triggersShock/Boss2/Boss3)はどのミッションにも残っていない", () => {
    for (const m of mgr.missions) {
      const s = m.submit as Record<string, unknown> | undefined;
      if (!s) continue;
      expect(s.triggersShock).toBeUndefined();
      expect(s.triggersBoss2).toBeUndefined();
      expect(s.triggersBoss3).toBeUndefined();
    }
  });
});
