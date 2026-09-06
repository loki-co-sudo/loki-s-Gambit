import { describe, expect, it } from "vitest";
import { createInitialFileSystem } from "../fs/world";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { INCIDENT_DRAFT, INCIDENT_DRAFT_PATH } from "../missions/chapter1";
import { PLACEHOLDER_MISSIONS } from "../missions/placeholderMissions";
import { HOSTS } from "../fs/hosts";
import { CommandContext, RequestLineOptions } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";

function createTestContext() {
  const lines: string[] = [];
  const session = new SessionState(createInitialFileSystem());
  const missions = new MissionManager();
  const chat = new ChatManager();
  const bank = new BankManager();
  const ctx: CommandContext = {
    session,
    missions,
    chat,
    bank,
    print(line = "") {
      lines.push(line);
    },
    printContent(line = "") {
      lines.push(line);
    },
    printError(line: string) {
      lines.push(line);
    },
    clear() {
      lines.length = 0;
    },
    async requestLine(_promptText: string, _opts?: RequestLineOptions) {
      return "";
    },
  };
  return { ctx, lines, missions, bank, session };
}

// NOTE: タイトル文字列("最終局面"等)でのアサーションはPhase 5の章立て再構成で
// ミッション名がv2コード(M06 PRIVILEGE等)に変わると壊れる。その際は
// `missions.missions.find(m => m.id === ...)` のid基準のアサーションへ差し替えること
// (テストを弱めるのではなく、意図した仕様変更に追随させる)。

describe("missions command — 受信トレイのゲーティング (fixメモ D-2)", () => {
  it("前提未完了のミッションは一覧に出さない", async () => {
    const env = createTestContext();
    await runLine("missions", env.ctx);
    const out = env.lines.join("\n");
    // 前提なしのミッション0は見える。
    expect(out).toContain("ミッション0");
    // 終盤・裏バイトのミッションは前提が未完了なので見えない(briefingにネタバレが含まれる)。
    expect(out).not.toContain("最終局面");
    expect(out).not.toContain("裏バイト");
  });

  it("testModeUnlockAll が有効なら全ミッションを出す", async () => {
    const env = createTestContext();
    env.missions.testModeUnlockAll = true;
    await runLine("missions", env.ctx);
    const out = env.lines.join("\n");
    expect(out).toContain("最終局面");
  });

  it("前提を完了させると次のミッションが見えるようになる", async () => {
    const env = createTestContext();
    // Phase 5 Step 2+3 の章立て再構成で privilege-escalation(M06)の前提は
    // m04-exposed-repo になった。本編スパインをそこまで完了させると可視になる。
    for (const id of [
      "onboarding",
      "oliver-archive-hunt",
      "defense-tutorial",
      "log-analysis",
      "m02-open-port",
      "m03-first-report",
      "m04-exposed-repo",
    ]) {
      env.missions.markCompleted(id);
    }
    await runLine("missions", env.ctx);
    expect(env.lines.join("\n")).toContain("特権昇格");
  });

  it("accept() しても、前提未完了なら missions には出さない(mailコマンドが依存する不変条件)", async () => {
    const env = createTestContext();
    // accept 自体はゲーティングを見ない(受注フラグを立てるだけ)。
    env.missions.accept("final-showdown");
    expect(env.missions.missions.find((m) => m.id === "final-showdown")?.accepted).toBe(true);
    // それでも missions の出力には現れない。
    await runLine("missions", env.ctx);
    expect(env.lines.join("\n")).not.toContain("最終局面");
  });
});

describe("completeRootEscalation — 報酬と冪等性 (fixメモ D-3)", () => {
  it("初回は privilege-escalation を返し、reward.amount が 500", () => {
    const env = createTestContext();
    const done = env.missions.completeRootEscalation(() => {});
    expect(done?.id).toBe("privilege-escalation");
    expect(done?.reward?.amount).toBe(500);
  });

  it("2回目は undefined(既に完了済み)", () => {
    const env = createTestContext();
    env.missions.completeRootEscalation(() => {});
    const second = env.missions.completeRootEscalation(() => {});
    expect(second).toBeUndefined();
  });

  it("sudo でのroot奪取で報酬が銀行口座に入金される", async () => {
    const env = createTestContext();
    // target-server に user で入っている状態を作る(sudoの脆弱設定判定は hostname を見る)。
    env.session.pushHost({
      hostname: "target-server",
      user: "user",
      isRoot: false,
      vfs: createInitialFileSystem(),
    });
    const balanceBefore = env.bank.balance;
    await runLine("sudo su", env.ctx);
    expect(env.bank.balance).toBe(balanceBefore + 500);
    expect(env.lines.join("\n")).toContain("+£500");
  });
});

describe("Chapter 1 M02 OPEN PORT / M03 FIRST REPORT (Phase 5 Step 5 unit 1)", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);

  it("M02: submit 3306 で完了、不要でないポート(22)・非数値は不正解", async () => {
    const env = createTestContext();
    env.missions.accept("m02-open-port");
    await runLine("submit 22", env.ctx);
    expect(m(env, "m02-open-port")?.completed).toBe(false);
    await runLine("submit mysql", env.ctx);
    expect(m(env, "m02-open-port")?.completed).toBe(false);
    // 非数値の誤答には「ポート番号で報告」と返す(「mysql は運用に必要」と言わない)。
    expect(env.lines.join("\n")).toContain("ポート番号で行う");
    await runLine("submit 3306", env.ctx);
    expect(m(env, "m02-open-port")?.completed).toBe(true);
  });

  it("M03: submit F-02(進行中の不正アクセス)で完了、F-01 は不正解", async () => {
    const env = createTestContext();
    env.missions.accept("m03-first-report");
    await runLine("submit F-01", env.ctx);
    expect(m(env, "m03-first-report")?.completed).toBe(false);
    await runLine("submit F-02", env.ctx);
    expect(m(env, "m03-first-report")?.completed).toBe(true);
  });

  it("M02/M03 は本実装なので revealBriefingInTerminal を持たない(briefing は自動表示しない)", () => {
    const env = createTestContext();
    expect(m(env, "m02-open-port")?.revealBriefingInTerminal).toBeUndefined();
    expect(m(env, "m03-first-report")?.revealBriefingInTerminal).toBeUndefined();
  });

  it("M03 の下書きは finding ID を両方含み、M02 の前提として繋がっている", () => {
    const env = createTestContext();
    expect(INCIDENT_DRAFT_PATH).toBe("/home/user/reports/incident-draft.md");
    expect(INCIDENT_DRAFT).toContain("F-01");
    expect(INCIDENT_DRAFT).toContain("F-02");
    expect(m(env, "m03-first-report")?.requiresMissionId).toBe("m02-open-port");
    expect(m(env, "m02-open-port")?.requiresMissionId).toBe("log-analysis");
  });
});

describe("Chapter 1 の依頼者は Maya チャンネル (Phase 5 Step 5 unit 2a)", () => {
  it("log-analysis の成否 CHAT は maya チャンネルへ流れる", () => {
    const mgr = new MissionManager();
    const s = mgr.missions.find((x) => x.id === "log-analysis")?.submit;
    expect(s?.successChat?.channelId).toBe("maya");
    expect(s?.incorrectChat?.("1.2.3.4").channelId).toBe("maya");
  });

  it("onboarding の成功 CHAT も maya チャンネルへ流れる", () => {
    const mgr = new MissionManager();
    expect(mgr.missions.find((x) => x.id === "onboarding")?.submit?.successChat?.channelId).toBe("maya");
  });

  it("ChatManager は maya / jack チャンネルを持ち、jack が maya と security-team の間にある", () => {
    const ids = new ChatManager().channels.map((c) => c.id);
    expect(ids).toContain("maya");
    expect(ids).toContain("jack");
    expect(ids.indexOf("jack")).toBeGreaterThan(ids.indexOf("maya"));
    expect(ids.indexOf("jack")).toBeLessThan(ids.indexOf("security-team"));
  });
});

describe("Chapter 2 M04 EXPOSED REPOSITORY (Phase 5 Step 5 unit 3)", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);

  it("submit /.git で完了、gobuster で見えるだけの無害なパス(/backup)は不正解", async () => {
    const env = createTestContext();
    env.missions.accept("m04-exposed-repo");
    await runLine("submit /backup", env.ctx);
    expect(m(env, "m04-exposed-repo")?.completed).toBe(false);
    // 無害パスの誤答には「実害はない」と返す。
    expect(env.lines.join("\n")).toContain("実害はない");
    await runLine("submit /.git", env.ctx);
    expect(m(env, "m04-exposed-repo")?.completed).toBe(true);
  });

  it("`.git` や `/.git/` の表記ゆれには正しい形を促す", async () => {
    const env = createTestContext();
    env.missions.accept("m04-exposed-repo");
    await runLine("submit .git", env.ctx);
    expect(m(env, "m04-exposed-repo")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("submit /.git");
  });

  it("依頼者は Maya チャンネル、前提は m03-first-report、本編スパインの id/表示順を維持", () => {
    const mgr = new MissionManager();
    const mission = mgr.missions.find((x) => x.id === "m04-exposed-repo");
    expect(mission?.submit?.successChat?.channelId).toBe("maya");
    expect(mission?.submit?.incorrectChat?.("/login").channelId).toBe("maya");
    expect(mission?.requiresMissionId).toBe("m03-first-report");
    expect(mission?.mail.displayOrder).toBe(20);
    // 本実装なので briefing 自動表示は不要。
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
  });

  it("仮ミッション一覧から外れ、専用ホスト harbourside-admin (10.0.2.46) が /.git を公開している", () => {
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "m04-exposed-repo")).toBe(false);
    const host = HOSTS.find((h) => h.hostname === "harbourside-admin");
    expect(host?.ip).toBe("10.0.2.46");
    expect(host?.webPaths?.some((w) => w.path === "/.git")).toBe(true);
    expect(host?.httpPages?.["/.git/logs/HEAD"]?.join("\n")).toContain("remove hardcoded db password");
  });
});

describe("Chapter 3 M08 INCIDENT RESPONSE (Phase 5 Step 5 unit 4)", () => {
  const m08 = () => new MissionManager().missions.find((x) => x.id === "m08-incident-response");

  it("kind: defense / 前提 repeat-offender / スパインの id・表示順を維持、submit は持たない", () => {
    const mission = m08();
    expect(mission?.kind).toBe("defense");
    expect(mission?.requiresMissionId).toBe("repeat-offender");
    expect(mission?.mail.displayOrder).toBe(30);
    expect(mission?.submit).toBeUndefined();
  });

  it("依頼者は社内セキュリティチーム、クリア報酬と completionChat を持つ", () => {
    const mission = m08();
    expect(mission?.mail.from).toBe("root@corpsec.co.uk");
    expect(mission?.reward?.amount).toBe(600);
    expect(mission?.completionChat?.channelId).toBe("security-team");
    expect(mission?.completionChat?.text).toBeTruthy();
  });

  it("仮ミッション一覧から外れ、依頼メールにプレースホルダー文言を含まない", () => {
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "m08-incident-response")).toBe(false);
    const body = (m08()?.mail.body ?? []).join("\n");
    expect(body).not.toContain("プレースホルダー");
    expect(body).not.toContain("未実装");
  });
});

describe("初回 Insight Notification (Phase 5 Step 5 unit 2b)", () => {
  const onboarding = () => new MissionManager().missions.find((m) => m.id === "onboarding");

  it("M00(onboarding)は insightOnComplete を1行だけ持つ", () => {
    const text = onboarding()?.insightOnComplete;
    expect(typeof text).toBe("string");
    expect(text).toBeTruthy();
    expect(text).not.toContain("\n");
  });

  it("insightOnComplete に MONOLOGUE/THOUGHT 等のラベルを含めない(docs/08 の禁止事項)", () => {
    expect(onboarding()?.insightOnComplete).not.toMatch(/MONOLOGUE|THOUGHT|独白|思考|内心/);
  });

  // スコープガード: unit 2b では「ゲーム内で初めての Insight」を M00 だけに置く、という
  // 意図を固定するためのテスト。docs/08 は「初回は M00」としか言っておらず、M0.5/M01 が
  // 将来 insight を持つことを禁じてはいない。後続 unit が M01 の Tier0 等に insight を
  // 足したらこのテストは意図的に更新する(ルール違反ではなく仕様変更に追随させる)。
  it("チュートリアル系の他ミッションには insightOnComplete を付けない(初回だけを際立たせる)", () => {
    const mgr = new MissionManager();
    for (const id of ["oliver-archive-hunt", "defense-tutorial", "log-analysis"]) {
      expect(mgr.missions.find((m) => m.id === id)?.insightOnComplete).toBeUndefined();
    }
  });
});
