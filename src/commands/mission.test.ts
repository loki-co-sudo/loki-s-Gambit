import { describe, expect, it } from "vitest";
import { createInitialFileSystem } from "../fs/world";
import { DefenseConsole } from "../ui/defenseConsole";
import { BankManager } from "../missions/bankManager";
import { ChatManager, JACK_LATER, JACK_OPENING } from "../missions/chatManager";
import { missionClearLabelFor } from "../ui/missionClearOverlay";
import { MissionManager } from "../missions/missionManager";
import { INCIDENT_DRAFT, INCIDENT_DRAFT_PATH } from "../missions/chapter1";
import { PLACEHOLDER_MISSIONS } from "../missions/placeholderMissions";
import { HOSTS } from "../fs/hosts";
import { createDropzoneFileSystem } from "../fs/dropzone";
import { createCorpsecIntelFileSystem } from "../fs/corpsecIntel";
import { GameState, recordDiscoveredAnswers, resolveEnding } from "../state/gameState";
import { openGarethFinalOffer, recordGarethCompletion } from "../state/routeDecision";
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
  return { ctx, lines, missions, bank, chat, session };
}

/** report 方式のミッションは submit だけでは完了しない。技術条件達成後、完了報告メールの
 *  「送信」= `finalizeMission` で初めて正式完了(報酬 / CHAT / 次ミッション解放 / onCorrect)。
 *  テストではこの1行で「報告を送った」ことにする。 */
function sendReport(env: ReturnType<typeof createTestContext>, missionId: string): void {
  env.missions.finalizeMission(missionId, {
    gameState: env.ctx.gameState,
    depositToBank: (label: string, amount: number) => env.bank.deposit(label, amount),
    sendChat: (channelId: string, text: string) => env.chat.addMessage(channelId, text),
    startChatSequence: (channelId: string, id: string, npcLines: string[]) =>
      env.chat.startSequence(channelId, {
        id,
        steps: npcLines.map((text) => ({ from: "npc" as const, text, advance: "tap" as const })),
      }),
  });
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
    // 終盤・裏バイトのミッションは前提が未完了なので見えない。
    expect(out).not.toContain("AEGIS: 緊急対応");
    expect(out).not.toContain("裏バイト");
  });

  it("testModeUnlockAll が有効なら全ミッションを出す", async () => {
    const env = createTestContext();
    env.missions.testModeUnlockAll = true;
    await runLine("missions", env.ctx);
    const out = env.lines.join("\n");
    expect(out).toContain("AEGIS: 緊急対応");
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
    expect(env.lines.join("\n")).toContain("権限設定レビュー");
  });

  it("accept() しても、前提未完了なら missions には出さない(mailコマンドが依存する不変条件)", async () => {
    const env = createTestContext();
    // accept 自体はゲーティングを見ない(受注フラグを立てるだけ)。
    env.missions.accept("final-showdown");
    expect(env.missions.missions.find((m) => m.id === "final-showdown")?.accepted).toBe(true);
    // それでも missions の出力には現れない。
    await runLine("missions", env.ctx);
    expect(env.lines.join("\n")).not.toContain("AEGIS: 緊急対応");
  });
});

describe("completeRootEscalation — 報酬と冪等性 (fixメモ D-3)", () => {
  const fin = (env: ReturnType<typeof createTestContext>) => ({
    gameState: undefined,
    depositToBank: (label: string, amount: number) => env.bank.deposit(label, amount),
    sendChat: (channelId: string, text: string) => env.chat.addMessage(channelId, text),
  });

  it("初回は report 方式で reportReady まで(報酬・完了は完了報告の送信後)", () => {
    const env = createTestContext();
    const outcome = env.missions.completeRootEscalation(() => {}, fin(env));
    expect(outcome?.mode).toBe("report");
    expect(outcome?.mission.id).toBe("privilege-escalation");
    const m06 = () => env.missions.missions.find((m) => m.id === "privilege-escalation");
    expect(m06()?.reportReady).toBe(true);
    expect(m06()?.completed).toBe(false);
    expect(env.bank.balance).toBe(0);
    // 完了報告の送信で正式完了 + 報酬 500。
    sendReport(env, "privilege-escalation");
    expect(m06()?.completed).toBe(true);
    expect(env.bank.balance).toBe(500);
  });

  it("2回目の completeRootEscalation は undefined(既に reportReady)", () => {
    const env = createTestContext();
    env.missions.completeRootEscalation(() => {}, fin(env));
    const second = env.missions.completeRootEscalation(() => {}, fin(env));
    expect(second).toBeUndefined();
  });

  it("sudo でのroot奪取は技術条件達成のみ。報酬は完了報告の送信後", async () => {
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
    expect(env.bank.balance).toBe(balanceBefore); // まだ入金なし
    expect(env.missions.missions.find((m) => m.id === "privilege-escalation")?.reportReady).toBe(true);
    sendReport(env, "privilege-escalation");
    expect(env.bank.balance).toBe(balanceBefore + 500);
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
    expect(env.lines.join("\n")).toContain("報告はポート番号で行います");
    // report 方式: submit では reportReady まで。完了報告の送信で正式完了。
    await runLine("submit 3306", env.ctx);
    expect(m(env, "m02-open-port")?.completed).toBe(false);
    expect(m(env, "m02-open-port")?.reportReady).toBe(true);
    sendReport(env, "m02-open-port");
    expect(m(env, "m02-open-port")?.completed).toBe(true);
  });

  it("M03: submit F-02(進行中の不正アクセス)で完了、F-01 は不正解", async () => {
    const env = createTestContext();
    env.missions.accept("m03-first-report");
    await runLine("submit F-01", env.ctx);
    expect(m(env, "m03-first-report")?.completed).toBe(false);
    await runLine("submit F-02", env.ctx);
    expect(m(env, "m03-first-report")?.reportReady).toBe(true);
    sendReport(env, "m03-first-report");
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
    // 無害パスの誤答には「今回の報告対象ではない」と返す(採点調ではなく次に確認すべき事実を返す)。
    expect(env.lines.join("\n")).toContain("今回の報告対象ではない");
    await runLine("submit /.git", env.ctx);
    expect(m(env, "m04-exposed-repo")?.reportReady).toBe(true);
    sendReport(env, "m04-exposed-repo");
    expect(m(env, "m04-exposed-repo")?.completed).toBe(true);
  });

  it("`.git` や `/.git/` の表記ゆれには正しい形を促す", async () => {
    const env = createTestContext();
    env.missions.accept("m04-exposed-repo");
    await runLine("submit .git", env.ctx);
    expect(m(env, "m04-exposed-repo")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("パス形式");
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

describe("Chapter 5 M12 DEFENSE (Phase 5 Step 5 unit 11)", () => {
  const m12 = () => new MissionManager().missions.find((x) => x.id === "m12-defense");

  it("kind: defense / 前提 k03-old-habits / スパインの id・表示順を維持、submit は持たない", () => {
    const mission = m12();
    expect(mission?.kind).toBe("defense");
    expect(mission?.requiresMissionId).toBe("k03-old-habits");
    expect(mission?.mail.displayOrder).toBe(50);
    expect(mission?.submit).toBeUndefined();
  });

  it("依頼者は社内セキュリティチーム、クリア報酬(£750)と completionChat を持つ", () => {
    const mission = m12();
    expect(mission?.mail.from).toBe("root@corpsec.co.uk");
    expect(mission?.reward?.amount).toBe(750);
    expect(mission?.completionChat?.channelId).toBe("security-team");
    expect(mission?.completionChat?.text).toBeTruthy();
  });

  it("仮ミッション一覧から外れ、依頼メールにプレースホルダー文言・スロット符牒を含まない", () => {
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "m12-defense")).toBe(false);
    const text = [...(m12()?.briefing ?? []), ...(m12()?.mail.body ?? []), m12()?.mail.subject ?? ""].join("\n");
    for (const w of ["プレースホルダー", "未実装", "M12", "K03", "K04"]) {
      expect(text.includes(w), `M12 の本文に "${w}" が混入`).toBe(false);
    }
  });
});

describe("Chapter 5 M13 CORRELATION (Phase 5 Step 5 unit 12)", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const m13 = () => new MissionManager().missions.find((x) => x.id === "m13-correlation");

  it("submit TA-0019 で完了、採用されていない仮説 ID(TA-0022)は不正解で理由を返す", async () => {
    const env = createTestContext();
    env.missions.accept("m13-correlation");
    await runLine("submit TA-0022", env.ctx);
    expect(m(env, "m13-correlation")?.completed).toBe(false);
    // 「間違い」だけでなく、なぜ採用されないかの手掛かり(assessment.md / matrix.md)を返す。
    expect(env.lines.join("\n")).toMatch(/採用されていません|assessment\.md/);
    await runLine("submit TA-0019", env.ctx);
    expect(m(env, "m13-correlation")?.reportReady).toBe(true);
    sendReport(env, "m13-correlation");
    expect(m(env, "m13-correlation")?.completed).toBe(true);
  });

  it("no-gate: successorTrace が全 false でも TA-0019 で完了する(docs/09 knowledge != selection)", async () => {
    // createTestContext の ctx には gameState を渡していない = trace を一度も打っていない状態と同じ。
    // MissionManager.submit は successorTrace を一切読まないので、これで無ゲートが担保される。
    const env = createTestContext();
    const gs = new GameState();
    expect(Object.values(gs.data.successorTrace).every((v) => v === false)).toBe(true);
    env.missions.accept("m13-correlation");
    await runLine("submit TA-0019", env.ctx);
    expect(m(env, "m13-correlation")?.reportReady).toBe(true);
    sendReport(env, "m13-correlation");
    expect(m(env, "m13-correlation")?.completed).toBe(true);
  });

  it("大文字小文字違い(ta-0019)は未完了のまま「大文字のまま」と促す", async () => {
    const env = createTestContext();
    env.missions.accept("m13-correlation");
    await runLine("submit ta-0019", env.ctx);
    expect(m(env, "m13-correlation")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("大文字のまま");
  });

  it("依頼者は corpsec、前提は m12-defense、id/表示順を維持し仮ミッション一覧から外れている", () => {
    const mission = m13();
    expect(mission?.mail.from).toBe("root@corpsec.co.uk");
    expect(mission?.requiresMissionId).toBe("m12-defense");
    expect(mission?.mail.displayOrder).toBe(51);
    expect(mission?.submit?.answer).toBe("TA-0019");
    expect(mission?.submit?.reward).toBe(500);
    expect(mission?.submit?.successChat?.channelId).toBe("security-team");
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "m13-correlation")).toBe(false);
    // completionChat / mail / banner は「あなた」「あなたのプロファイル」や出典の種を繰り返さない。
    const outward = [
      mission?.submit?.successChat?.text ?? "",
      ...(mission?.mail.body ?? []),
      ...(mission?.submit?.successBanner ?? []),
    ].join("\n");
    for (const w of ["外部協力者", "あなたのプロファイル", "M13", "K04"]) {
      expect(outward.includes(w), `M13 の外向きテキストに "${w}" が混入`).toBe(false);
    }
  });

  it("corpsec-fusion ホストと VFS が M13 の前提を満たす(Trace マーカーは描かない)", () => {
    const host = HOSTS.find((h) => h.hostname === "corpsec-fusion");
    expect(host?.ip).toBe("10.0.2.23");
    const vfs = host!.buildFs();
    const allFiles = ["README.txt", "matrix.md", "assessment.md", "incidents.csv"]
      .map((f) => {
        const r = vfs.readFile(`/srv/fusion/loki/${f}`);
        return r.ok ? r.content : "";
      })
      .join("\n");
    // assessment.md に3仮説 ID と判定、matrix.md に共起の記述がある。
    for (const id of ["TA-0019", "TA-0022", "TA-0023"]) expect(allFiles).toContain(id);
    // 「describe, don't quote」= Trace マーカー文字列は VFS に一切出さない(observeTrace 誤発火防止)。
    for (const marker of ["keep-reversible", "static-second-hop", "phase-locked"]) {
      expect(allFiles.includes(marker), `corpsec-fusion に Trace マーカー "${marker}" が混入`).toBe(false);
    }
    // 他ミッションの submit 解答/decoy を部分文字列として含まない(両方向)。
    const mine = ["TA-0019", "TA-0022", "TA-0023"];
    const others = new MissionManager().missions
      .filter((x) => x.id !== "m13-correlation" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const a of mine) {
      for (const b of others) {
        expect(a.toLowerCase().includes(b.toLowerCase()), `${a} が ${b} を含む`).toBe(false);
        expect(b.toLowerCase().includes(a.toLowerCase()), `${b} が ${a} を含む`).toBe(false);
      }
    }
    for (const value of others) {
      expect(allFiles.includes(value), `corpsec-fusion のファイルが "${value}" を含む`).toBe(false);
    }
  });
});

describe("Chapter 5 K04 THE GAMBIT (Phase 5 Step 5 unit 13)", () => {
  const k04 = () => new MissionManager().missions.find((x) => x.id === "k04-the-gambit");

  it("kind: defense / 前提 m13-correlation / スパインの id・表示順を維持、submit は持たない", () => {
    const mission = k04();
    expect(mission?.kind).toBe("defense");
    expect(mission?.requiresMissionId).toBe("m13-correlation");
    expect(mission?.mail.displayOrder).toBe(52);
    expect(mission?.submit).toBeUndefined();
  });

  it("ショック演出がクリア直後に入るため reward / completionChat を持たず、Mission Clear 演出も抑止する", () => {
    const mission = k04();
    expect(mission?.reward).toBeUndefined();
    expect(mission?.completionChat).toBeUndefined();
    expect(mission?.skipCompletionFx).toBe(true);
  });

  it("依頼者は社内セキュリティチーム、仮ミッション一覧から外れ、プレースホルダー文言・スロット符牒・「罠/時間/跳躍」を含まない", () => {
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "k04-the-gambit")).toBe(false);
    expect(k04()?.mail.from).toBe("root@corpsec.co.uk");
    const text = [
      ...(k04()?.briefing ?? []),
      ...(k04()?.mail.body ?? []),
      k04()?.mail.subject ?? "",
      k04()?.mail.preview ?? "",
      k04()?.title ?? "",
    ].join("\n");
    for (const w of ["プレースホルダー", "未実装", "K04", "M13", "罠", "跳躍", "時間が飛"]) {
      expect(text.includes(w), `K04 の本文に "${w}" が混入`).toBe(false);
    }
  });
});

describe("Chapter 6 M14 WEB INCIDENT", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const m14 = () => new MissionManager().missions.find((x) => x.id === "m14-web-incident");

  it("submit thumb.php で完了、投稿口 avatar-upload.php は不正解で「入口」と補正する", async () => {
    const env = createTestContext();
    env.missions.accept("m14-web-incident");
    await runLine("submit avatar-upload.php", env.ctx);
    expect(m(env, "m14-web-incident")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("投稿口");
    await runLine("submit thumb.php", env.ctx);
    expect(m(env, "m14-web-incident")?.reportReady).toBe(true);
    sendReport(env, "m14-web-incident");
    expect(m(env, "m14-web-incident")?.completed).toBe(true);
  });

  it("正規の画像(profile_9f3c.png)は不正解で「画像」とアクセスパターンを見るよう促す", async () => {
    const env = createTestContext();
    env.missions.accept("m14-web-incident");
    await runLine("submit profile_9f3c.png", env.ctx);
    expect(m(env, "m14-web-incident")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("画像");
  });

  it("接続元 IP を submit すると「IP だ」と補正する", async () => {
    const env = createTestContext();
    env.missions.accept("m14-web-incident");
    await runLine("submit 203.0.113.42", env.ctx);
    expect(m(env, "m14-web-incident")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("接続元 IP");
  });

  it("誤答の system 文に「不正解:」「惜しい:」の採点調プレフィックスを使わない", () => {
    const cfg = m14()!.submit!;
    for (const flag of ["avatar-upload.php", "profile_9f3c.png", "203.0.113.42", "foo.php"]) {
      const msg = cfg.incorrectMessage(flag);
      expect(msg.startsWith("不正解:"), `"${flag}" の誤答文が採点調`).toBe(false);
      expect(msg.startsWith("惜しい:"), `"${flag}" の誤答文が採点調`).toBe(false);
    }
  });

  it("依頼者は Maya、前提は k04-the-gambit、id/表示順/報酬を維持し仮ミッション一覧から外れている", () => {
    const mission = m14();
    expect(mission?.mail.from).toBe("maya.whitmore@argus-sec.example");
    expect(mission?.submit?.successChat?.channelId).toBe("maya");
    expect(mission?.requiresMissionId).toBe("k04-the-gambit");
    expect(mission?.mail.displayOrder).toBe(60);
    expect(mission?.submit?.answer).toBe("thumb.php");
    expect(mission?.submit?.reward).toBe(350);
    // independent モードでも access.log / ls から解答トークンが拾えるので briefing 自動表示は不要。
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "m14-web-incident")).toBe(false);
    // プレイヤー可視テキストにスロット符牒・時間跳躍を出さない(Ch6 は日常業務トーン)。
    const text = [
      ...(mission?.briefing ?? []),
      ...(mission?.mail.body ?? []),
      mission?.mail.subject ?? "",
      mission?.mail.preview ?? "",
      mission?.title ?? "",
      mission?.submit?.successChat?.text ?? "",
    ].join("\n");
    for (const w of ["プレースホルダー", "未実装", "M14", "K04", "時間が飛", "跳躍", "失神", "疲労"]) {
      expect(text.includes(w), `M14 の外向きテキストに "${w}" が混入`).toBe(false);
    }
  });

  it("argus-webhost (10.0.2.47) の VFS が M14 の前提を満たす(3トークン literal / webshell に eval / Trace マーカー無し)", () => {
    const host = HOSTS.find((h) => h.hostname === "argus-webhost");
    expect(host?.ip).toBe("10.0.2.47");
    const vfs = host!.buildFs();
    const accessLog = vfs.readFile("/var/log/nginx/access.log");
    expect(accessLog.ok).toBe(true);
    const shell = vfs.readFile("/var/www/html/uploads/thumb.php");
    expect(shell.ok).toBe(true);
    const avatar = vfs.readFile("/var/www/html/account/avatar-upload.php");
    expect(avatar.ok).toBe(true);
    const png = vfs.readFile("/var/www/html/uploads/profile_9f3c.png");
    expect(png.ok).toBe(true);
    // submit ビルダー(independent)は discoveredAnswers にある値しか出せない。
    // 3トークンはすべて access.log 本文に literal で現れる必要がある。
    const logText = accessLog.ok ? accessLog.content : "";
    for (const token of ["thumb.php", "avatar-upload.php", "profile_9f3c.png"]) {
      expect(logText.includes(token), `access.log に "${token}" が literal で無い`).toBe(true);
    }
    // webshell は攻撃者入力を実行する(cat で一目で分かる)。正規ハンドラには eval が無い。
    const shellText = shell.ok ? shell.content : "";
    expect(shellText).toContain("eval($_POST[");
    const avatarText = avatar.ok ? avatar.content : "";
    expect(avatarText.includes("eval("), "正規の avatar-upload.php に eval が混入").toBe(false);
    // Ch6 に Successor Trace マーカーは置かない。
    const allFiles = [logText, shellText, avatarText, png.ok ? png.content : ""].join("\n");
    for (const marker of ["keep-reversible", "static-second-hop", "phase-locked"]) {
      expect(allFiles.includes(marker), `argus-webhost に Trace マーカー "${marker}" が混入`).toBe(false);
    }
  });

  it("解答/decoy が他ミッションの解答・decoy と部分文字列衝突しない(両方向)", () => {
    const mine = ["thumb.php", "avatar-upload.php", "profile_9f3c.png"];
    const others = new MissionManager().missions
      .filter((x) => x.id !== "m14-web-incident" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const a of mine) {
      for (const b of others) {
        expect(a.toLowerCase().includes(b.toLowerCase()), `${a} が ${b} を含む`).toBe(false);
        expect(b.toLowerCase().includes(a.toLowerCase()), `${b} が ${a} を含む`).toBe(false);
      }
    }
  });

  it("access.log を1行ずつ scan すると、独立モードの submit 候補が M14 の3トークンちょうどになる", () => {
    // independent モードの submit ビルダー(commands/mission.ts の getChoices)は
    // discoveredAnswers ∩ (受注中ミッションの answer+decoy プール) を候補に出す。
    // scanLine と同じ candidates(全 submit ミッションの answer+decoy)で access.log を
    // 舐めたとき、M14 のプールに入るのはちょうど3トークンで、他ミッションの解答は
    // 1つも紛れ込まないことを固定する。
    const mgr = new MissionManager();
    const candidates = mgr.missions
      .filter((x) => x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])]);
    const vfs = HOSTS.find((h) => h.hostname === "argus-webhost")!.buildFs();
    const log = vfs.readFile("/var/log/nginx/access.log");
    expect(log.ok).toBe(true);
    const gs = new GameState();
    for (const line of (log.ok ? log.content : "").split("\n")) {
      recordDiscoveredAnswers(gs, line, candidates);
    }
    const m14pool = new Set([
      mgr.missions.find((x) => x.id === "m14-web-incident")!.submit!.answer,
      ...mgr.missions.find((x) => x.id === "m14-web-incident")!.submit!.decoys!,
    ]);
    const offered = gs.data.discoveredAnswers.filter((v) => m14pool.has(v));
    expect(new Set(offered)).toEqual(new Set(["thumb.php", "avatar-upload.php", "profile_9f3c.png"]));
    // access.log の本文が他ミッションの「正解」を literal で含まないこと。
    // (scanLine の記録側は全 submit ミッションの decoy まで広く舐める設計なので、
    //  2〜3文字の decoy が timestamp 等に偶然一致するのは許容。ここで固定するのは
    //  「VFS に他ミッションの答えを紛れ込ませない」という本質的な制約。)
    const foreignAnswers = mgr.missions
      .filter((x) => x.id !== "m14-web-incident" && x.submit)
      .map((x) => x.submit!.answer)
      .filter((a) => a.length >= 4);
    const leaked = foreignAnswers.filter((a) => gs.data.discoveredAnswers.includes(a));
    expect(leaked, `access.log に他ミッションの正解が混入: ${leaked.join(", ")}`).toEqual([]);
  });
});

describe("Chapter 6 M15 PRIVILEGE II", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const m15 = () => new MissionManager().missions.find((x) => x.id === "m15-privilege-ii");

  it("submit /usr/local/bin/logwrap で完了、標準 SUID(/usr/bin/passwd)は不正解で「OS 標準」と返す", async () => {
    const env = createTestContext();
    env.missions.accept("m15-privilege-ii");
    await runLine("submit /usr/bin/passwd", env.ctx);
    expect(m(env, "m15-privilege-ii")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("OS 標準");
    await runLine("submit /usr/local/bin/logwrap", env.ctx);
    expect(m(env, "m15-privilege-ii")?.reportReady).toBe(true);
    sendReport(env, "m15-privilege-ii");
    expect(m(env, "m15-privilege-ii")?.completed).toBe(true);
  });

  it("SGID の dbdump は不正解で「昇格する経路は無い」と返す", async () => {
    const env = createTestContext();
    env.missions.accept("m15-privilege-ii");
    await runLine("submit /usr/local/bin/dbdump", env.ctx);
    expect(m(env, "m15-privilege-ii")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("経路は無い");
  });

  it("誤答の system 文に「不正解:」「惜しい:」の採点調プレフィックスを使わない", () => {
    const cfg = m15()!.submit!;
    for (const flag of ["/usr/bin/passwd", "/usr/local/bin/dbdump", "10.0.2.48", "/usr/bin/foo"]) {
      const msg = cfg.incorrectMessage(flag);
      expect(msg.startsWith("不正解:"), `"${flag}" の誤答文が採点調`).toBe(false);
      expect(msg.startsWith("惜しい:"), `"${flag}" の誤答文が採点調`).toBe(false);
    }
  });

  it("依頼者は Maya、前提は m14-web-incident、id/表示順/報酬を維持し仮ミッション一覧から外れている", () => {
    const mission = m15();
    expect(mission?.mail.from).toBe("maya.whitmore@argus-sec.example");
    expect(mission?.submit?.successChat?.channelId).toBe("maya");
    expect(mission?.requiresMissionId).toBe("m14-web-incident");
    expect(mission?.mail.displayOrder).toBe(61);
    expect(mission?.submit?.answer).toBe("/usr/local/bin/logwrap");
    expect(mission?.submit?.reward).toBe(400);
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "m15-privilege-ii")).toBe(false);
    const text = [
      ...(mission?.briefing ?? []),
      ...(mission?.mail.body ?? []),
      mission?.mail.subject ?? "",
      mission?.mail.preview ?? "",
      mission?.title ?? "",
      mission?.submit?.successChat?.text ?? "",
    ].join("\n");
    for (const w of ["プレースホルダー", "未実装", "M15", "M06", "K04", "時間が飛", "跳躍"]) {
      expect(text.includes(w), `M15 の外向きテキストに "${w}" が混入`).toBe(false);
    }
  });

  it("argus-hardening (10.0.2.48) の VFS が M15 の前提を満たす(3トークン literal / 攻撃手順の語なし / Trace マーカーなし)", () => {
    const host = HOSTS.find((h) => h.hostname === "argus-hardening");
    expect(host?.ip).toBe("10.0.2.48");
    const vfs = host!.buildFs();
    const inv = vfs.readFile("/opt/ops/suid-inventory.md");
    expect(inv.ok).toBe(true);
    const invText = inv.ok ? inv.content : "";
    // submit ビルダー(independent)は画面に出た値しか出せない。解答/decoy は inventory に literal で。
    for (const token of ["/usr/local/bin/logwrap", "/usr/bin/passwd", "/usr/local/bin/dbdump"]) {
      expect(invText.includes(token), `suid-inventory.md に "${token}" が literal で無い`).toBe(true);
    }
    // NPC ドキュメントに攻撃手順の語 / スロット符牒 / Trace マーカーは書かない(banner 側で説明する)。
    const allFiles = ["suid-inventory.md", "build-changelog.md", "README.txt"]
      .map((f) => {
        const r = vfs.readFile(`/opt/ops/${f}`);
        return r.ok ? r.content : "";
      })
      .join("\n") + invText;
    for (const w of ["--checkpoint-action", "M15", "M06", "keep-reversible", "static-second-hop", "phase-locked"]) {
      expect(allFiles.includes(w), `argus-hardening の VFS に "${w}" が混入`).toBe(false);
    }
  });

  it("解答/decoy が他ミッションの解答・decoy と部分文字列衝突しない(両方向)", () => {
    const mine = ["/usr/local/bin/logwrap", "/usr/bin/passwd", "/usr/local/bin/dbdump"];
    const others = new MissionManager().missions
      .filter((x) => x.id !== "m15-privilege-ii" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const a of mine) {
      for (const b of others) {
        expect(a.toLowerCase().includes(b.toLowerCase()), `${a} が ${b} を含む`).toBe(false);
        expect(b.toLowerCase().includes(a.toLowerCase()), `${b} が ${a} を含む`).toBe(false);
      }
    }
  });

  it("suid-inventory.md を1行ずつ scan すると、独立モードの submit 候補が M15 の3トークンちょうどになる", () => {
    // M14 と同型の contract。散文の多い inventory を全 submit ミッションの
    // candidates で舐めても、M15 のプールに入るのはちょうど3トークンで、
    // 他ミッションの解答は1つも紛れ込まないことを固定する。
    const mgr = new MissionManager();
    const candidates = mgr.missions
      .filter((x) => x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])]);
    const vfs = HOSTS.find((h) => h.hostname === "argus-hardening")!.buildFs();
    const inv = vfs.readFile("/opt/ops/suid-inventory.md");
    expect(inv.ok).toBe(true);
    const gs = new GameState();
    for (const line of (inv.ok ? inv.content : "").split("\n")) {
      recordDiscoveredAnswers(gs, line, candidates);
    }
    const m15pool = new Set([
      mgr.missions.find((x) => x.id === "m15-privilege-ii")!.submit!.answer,
      ...mgr.missions.find((x) => x.id === "m15-privilege-ii")!.submit!.decoys!,
    ]);
    const offered = gs.data.discoveredAnswers.filter((v) => m15pool.has(v));
    expect(new Set(offered)).toEqual(
      new Set(["/usr/local/bin/logwrap", "/usr/bin/passwd", "/usr/local/bin/dbdump"]),
    );
    const foreignAnswers = mgr.missions
      .filter((x) => x.id !== "m15-privilege-ii" && x.submit)
      .map((x) => x.submit!.answer)
      .filter((a) => a.length >= 4);
    const leaked = foreignAnswers.filter((a) => gs.data.discoveredAnswers.includes(a));
    expect(leaked, `suid-inventory.md に他ミッションの正解が混入: ${leaked.join(", ")}`).toEqual([]);
  });
});

describe("Chapter 6 M16 FORENSICS", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const m16 = () => new MissionManager().missions.find((x) => x.id === "m16-forensics");

  it("submit auth.log-2026072703 で完了、access.log の同時間帯セグメントは不正解で「消された側ではない」と返す", async () => {
    const env = createTestContext();
    env.missions.accept("m16-forensics");
    await runLine("submit access.log-2026072703", env.ctx);
    expect(m(env, "m16-forensics")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("消された側ではない");
    await runLine("submit auth.log-2026072703", env.ctx);
    expect(m(env, "m16-forensics")?.reportReady).toBe(true);
    sendReport(env, "m16-forensics");
    expect(m(env, "m16-forensics")?.completed).toBe(true);
  });

  it("総当たりを記録しただけの auth.log-2026072621 は不正解で「触られていない」と返す", async () => {
    const env = createTestContext();
    env.missions.accept("m16-forensics");
    await runLine("submit auth.log-2026072621", env.ctx);
    expect(m(env, "m16-forensics")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("触られていない");
  });

  it("誤答の system 文に「不正解:」「惜しい:」の採点調プレフィックスを使わない", () => {
    const cfg = m16()!.submit!;
    for (const flag of ["access.log-2026072703", "auth.log-2026072621", "10.0.2.49", "auth.log", "foo"]) {
      const msg = cfg.incorrectMessage(flag);
      expect(msg.startsWith("不正解:"), `"${flag}" の誤答文が採点調`).toBe(false);
      expect(msg.startsWith("惜しい:"), `"${flag}" の誤答文が採点調`).toBe(false);
    }
  });

  it("依頼者は Maya、前提は m15-privilege-ii、id/表示順/報酬を維持し仮ミッション一覧から外れている", () => {
    const mission = m16();
    expect(mission?.mail.from).toBe("maya.whitmore@argus-sec.example");
    expect(mission?.submit?.successChat?.channelId).toBe("maya");
    expect(mission?.requiresMissionId).toBe("m15-privilege-ii");
    expect(mission?.mail.displayOrder).toBe(62);
    expect(mission?.submit?.answer).toBe("auth.log-2026072703");
    expect(mission?.submit?.reward).toBe(450);
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "m16-forensics")).toBe(false);
    const text = [
      ...(mission?.briefing ?? []),
      ...(mission?.mail.body ?? []),
      mission?.mail.subject ?? "",
      mission?.mail.preview ?? "",
      mission?.title ?? "",
      mission?.submit?.successChat?.text ?? "",
    ].join("\n");
    for (const w of ["プレースホルダー", "未実装", "M16", "M14", "K04", "時間が飛", "跳躍", "corpsec", "ショック"]) {
      expect(text.includes(w), `M16 の外向きテキストに "${w}" が混入`).toBe(false);
    }
  });

  it("argus-logstore (10.0.2.49) の VFS が M16 の前提を満たす(3トークン literal / 攻撃手順の語なし / Trace マーカーなし)", () => {
    const host = HOSTS.find((h) => h.hostname === "argus-logstore");
    expect(host?.ip).toBe("10.0.2.49");
    const vfs = host!.buildFs();
    const manifest = vfs.readFile("/srv/logs/argus-webhost/integrity-manifest.md");
    const notes = vfs.readFile("/srv/logs/argus-webhost/forensics-notes.md");
    expect(manifest.ok && notes.ok).toBe(true);
    const onPath = (manifest.ok ? manifest.content : "") + "\n" + (notes.ok ? notes.content : "");
    // submit ビルダー(independent)は画面に出た値しか出せない。解答/decoy は台帳とメモに literal で。
    for (const token of ["auth.log-2026072703", "access.log-2026072703", "auth.log-2026072621"]) {
      expect(onPath.includes(token), `台帳/メモに "${token}" が literal で無い`).toBe(true);
    }
    // NPC ドキュメントに攻撃手順の語 / スロット符牒 / Trace マーカーは書かない(banner 側で説明する)。
    const wholeHost = vfs.walkFiles("/").map((f) => f.file.content).join("\n");
    for (const w of ["authorized_keys", "M16", "M14", "keep-reversible", "static-second-hop", "phase-locked", "corpsec"]) {
      expect(wholeHost.includes(w), `argus-logstore の VFS に "${w}" が混入`).toBe(false);
    }
  });

  it("解答/decoy が他ミッションの解答・decoy と部分文字列衝突しない(両方向)", () => {
    const mine = ["auth.log-2026072703", "access.log-2026072703", "auth.log-2026072621"];
    const others = new MissionManager().missions
      .filter((x) => x.id !== "m16-forensics" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const a of mine) {
      for (const b of others) {
        expect(a.toLowerCase().includes(b.toLowerCase()), `${a} が ${b} を含む`).toBe(false);
        expect(b.toLowerCase().includes(a.toLowerCase()), `${b} が ${a} を含む`).toBe(false);
      }
    }
  });

  it("ホスト全体を1行ずつ scan すると、独立モードの submit 候補が M16 の3トークンちょうどになる", () => {
    // M14/M15 と同型の contract。argus-logstore は他ミッション(M14)のログから
    // 派生した最初のホストなので、ファイル1枚ではなくツリー全体を舐める。
    const mgr = new MissionManager();
    const candidates = mgr.missions
      .filter((x) => x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])]);
    const vfs = HOSTS.find((h) => h.hostname === "argus-logstore")!.buildFs();
    const gs = new GameState();
    for (const { file } of vfs.walkFiles("/")) {
      for (const line of file.content.split("\n")) {
        recordDiscoveredAnswers(gs, line, candidates);
      }
    }
    const m16pool = new Set([
      mgr.missions.find((x) => x.id === "m16-forensics")!.submit!.answer,
      ...mgr.missions.find((x) => x.id === "m16-forensics")!.submit!.decoys!,
    ]);
    const offered = gs.data.discoveredAnswers.filter((v) => m16pool.has(v));
    expect(new Set(offered)).toEqual(
      new Set(["auth.log-2026072703", "access.log-2026072703", "auth.log-2026072621"]),
    );
    const foreignAnswers = mgr.missions
      .filter((x) => x.id !== "m16-forensics" && x.submit)
      .map((x) => x.submit!.answer)
      .filter((a) => a.length >= 4);
    const leaked = foreignAnswers.filter((a) => gs.data.discoveredAnswers.includes(a));
    expect(leaked, `argus-logstore に他ミッションの正解が混入: ${leaked.join(", ")}`).toEqual([]);
  });
});

describe("Chapter 6 C03 AFTERMATH", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const c03 = () => new MissionManager().missions.find((x) => x.id === "c03-aftermath");
  const POOL = ["OP-DUNLIN", "OP-GODWIT", "OP-CURLEW", "OP-REDSHANK"];

  it("submit OP-DUNLIN で完了、動機が読めるデコイは不正解で「読める」と返す", async () => {
    const env = createTestContext();
    env.missions.accept("c03-aftermath");
    for (const d of ["OP-GODWIT", "OP-CURLEW", "OP-REDSHANK"]) {
      await runLine(`submit ${d}`, env.ctx);
      expect(m(env, "c03-aftermath")?.completed).toBe(false);
    }
    expect(env.lines.join("\n")).toContain("読める");
    await runLine("submit OP-DUNLIN", env.ctx);
    expect(m(env, "c03-aftermath")?.reportReady).toBe(true);
    sendReport(env, "c03-aftermath");
    expect(m(env, "c03-aftermath")?.completed).toBe(true);
  });

  it("小文字 op-dunlin は「大文字のまま」で補正する", () => {
    const cfg = c03()!.submit!;
    expect(cfg.incorrectMessage("op-dunlin")).toContain("大文字");
  });

  it("誤答の system 文に「不正解:」「惜しい:」の採点調プレフィックスを使わない", () => {
    const cfg = c03()!.submit!;
    for (const flag of ["OP-GODWIT", "OP-CURLEW", "OP-REDSHANK", "op-dunlin", "OP-XXX", "foo"]) {
      const msg = cfg.incorrectMessage(flag);
      expect(msg.startsWith("不正解:"), `"${flag}" の誤答文が採点調`).toBe(false);
      expect(msg.startsWith("惜しい:"), `"${flag}" の誤答文が採点調`).toBe(false);
    }
  });

  it("依頼者は Owen、前提は m16-forensics、報酬なし、id/表示順を維持し仮ミッション一覧から外れている", () => {
    const mission = c03();
    expect(mission?.mail.from).toBe("o.shaw@met-cyber.example");
    expect(mission?.submit?.successChat?.channelId).toBe("owen");
    expect(mission?.requiresMissionId).toBe("m16-forensics");
    expect(mission?.mail.displayOrder).toBe(63);
    expect(mission?.submit?.answer).toBe("OP-DUNLIN");
    expect(mission?.submit?.reward).toBe(0);
    expect(mission?.submit?.successChatExtra).toBeUndefined();
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "c03-aftermath")).toBe(false);
    const text = [
      ...(mission?.briefing ?? []),
      ...(mission?.mail.body ?? []),
      mission?.mail.subject ?? "",
      mission?.mail.preview ?? "",
      mission?.title ?? "",
      mission?.submit?.successChat?.text ?? "",
      ...mission!.submit!.successBanner!,
    ].join("\n");
    for (const w of ["プレースホルダー", "未実装", "C03", "K04", "P960", "TA-0019", "時間が飛", "跳躍", "ショック", "ロキ", "Loki"]) {
      expect(text.includes(w), `C03 の外向きテキストに "${w}" が混入`).toBe(false);
    }
  });

  it("報酬 0 なので submit 正解時に BANK 行を出さない", async () => {
    const env = createTestContext();
    env.missions.accept("c03-aftermath");
    await runLine("submit OP-DUNLIN", env.ctx);
    expect(env.lines.join("\n")).not.toContain("[BANK]");
  });

  it("met-aftermath (10.0.3.12) の VFS が C03 の前提を満たす(4トークン literal / actor 名なし / 他ミッション解答なし)", () => {
    const host = HOSTS.find((h) => h.hostname === "met-aftermath");
    expect(host?.ip).toBe("10.0.3.12");
    const vfs = host!.buildFs();
    const wholeHost = vfs.walkFiles("/").map((f) => f.file.content).join("\n");
    for (const token of POOL) {
      expect(wholeHost.includes(token), `met-aftermath に "${token}" が literal で無い`).toBe(true);
    }
    // 行為ベースの要約に actor / プロファイル名 / スロット符牒 は書かない。
    for (const w of ["TA-0019", "Loki", "ロキ", "nightjar", "C03", "P960", "authorized_keys"]) {
      expect(wholeHost.includes(w), `met-aftermath の VFS に "${w}" が混入`).toBe(false);
    }
    const foreignAnswers = new MissionManager().missions
      .filter((x) => x.id !== "c03-aftermath" && x.submit)
      .map((x) => x.submit!.answer)
      .filter((a) => a.length >= 4);
    const leaked = foreignAnswers.filter((a) => wholeHost.includes(a));
    expect(leaked, `met-aftermath に他ミッションの正解が混入: ${leaked.join(", ")}`).toEqual([]);
  });

  it("解答/decoy が他ミッションの解答・decoy と部分文字列衝突しない(両方向)", () => {
    const others = new MissionManager().missions
      .filter((x) => x.id !== "c03-aftermath" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const a of POOL) {
      for (const b of others) {
        expect(a.toLowerCase().includes(b.toLowerCase()), `${a} が ${b} を含む`).toBe(false);
        expect(b.toLowerCase().includes(a.toLowerCase()), `${b} が ${a} を含む`).toBe(false);
      }
    }
  });

  it("ホスト全体を1行ずつ scan すると、独立モードの submit 候補が C03 の4トークンちょうどになる", () => {
    const mgr = new MissionManager();
    const candidates = mgr.missions
      .filter((x) => x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])]);
    const vfs = HOSTS.find((h) => h.hostname === "met-aftermath")!.buildFs();
    const gs = new GameState();
    for (const { file } of vfs.walkFiles("/")) {
      for (const line of file.content.split("\n")) {
        recordDiscoveredAnswers(gs, line, candidates);
      }
    }
    const pool = new Set(POOL);
    const offered = gs.data.discoveredAnswers.filter((v) => pool.has(v));
    expect(new Set(offered)).toEqual(new Set(POOL));
    const foreignAnswers = mgr.missions
      .filter((x) => x.id !== "c03-aftermath" && x.submit)
      .map((x) => x.submit!.answer)
      .filter((a) => a.length >= 4);
    const leaked = foreignAnswers.filter((a) => gs.data.discoveredAnswers.includes(a));
    expect(leaked, `met-aftermath に他ミッションの正解が混入: ${leaked.join(", ")}`).toEqual([]);
  });
});

describe("Chapter 7 C04 TEMPORARY ALLIANCE", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const c04 = () => new MissionManager().missions.find((x) => x.id === "c04-temp-alliance");
  const POOL = ["LEAD-RELAY", "LEAD-HANDLE", "LEAD-BROKER", "LEAD-MARKET"];

  it("submit LEAD-RELAY で完了、期間内に結果が出ないデコイは不正解になる", async () => {
    const env = createTestContext();
    env.missions.accept("c04-temp-alliance");
    for (const d of ["LEAD-HANDLE", "LEAD-BROKER", "LEAD-MARKET"]) {
      await runLine(`submit ${d}`, env.ctx);
      expect(m(env, "c04-temp-alliance")?.completed).toBe(false);
    }
    await runLine("submit LEAD-RELAY", env.ctx);
    expect(m(env, "c04-temp-alliance")?.reportReady).toBe(true);
    sendReport(env, "c04-temp-alliance");
    expect(m(env, "c04-temp-alliance")?.completed).toBe(true);
  });

  it("LEAD-BROKER(Nadia)の誤答は「状況証拠」「動けない」に触れつつ断罪しない", () => {
    const msg = c04()!.submit!.incorrectMessage("LEAD-BROKER");
    expect(msg).toContain("状況証拠");
    expect(msg).toContain("動けない");
    expect(msg.includes("Loki だ") || msg.includes("犯人") || msg.includes("有罪")).toBe(false);
  });

  it("小文字 lead-relay は「大文字のまま」で補正する", () => {
    expect(c04()!.submit!.incorrectMessage("lead-relay")).toContain("大文字");
  });

  it("誤答の system 文に「不正解:」「惜しい:」の採点調プレフィックスを使わない", () => {
    const cfg = c04()!.submit!;
    for (const flag of ["LEAD-HANDLE", "LEAD-BROKER", "LEAD-MARKET", "lead-relay", "LEAD-XXX", "foo"]) {
      const msg = cfg.incorrectMessage(flag);
      expect(msg.startsWith("不正解:"), `"${flag}" の誤答文が採点調`).toBe(false);
      expect(msg.startsWith("惜しい:"), `"${flag}" の誤答文が採点調`).toBe(false);
    }
  });

  it("依頼者は Owen、前提は c03-aftermath、報酬なし、final-showdown の前提を維持し仮ミッション一覧から外れている", () => {
    const mission = c04();
    expect(mission?.mail.from).toBe("o.shaw@met-cyber.example");
    expect(mission?.submit?.successChat?.channelId).toBe("owen");
    expect(mission?.requiresMissionId).toBe("c03-aftermath");
    expect(mission?.mail.displayOrder).toBe(70);
    expect(mission?.submit?.answer).toBe("LEAD-RELAY");
    expect(mission?.submit?.reward).toBe(0);
    // C04 正式完了後、Nadia から一言だけ届く(監修済みの正仕様、2026-09-07)。
    expect(mission?.submit?.successChatExtra).toEqual({ channelId: "nadia", text: "忙しそうだね。" });
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "c04-temp-alliance")).toBe(false);
    const final = new MissionManager().missions.find((x) => x.id === "final-showdown");
    expect(final?.requiresMissionId).toBe("c04-temp-alliance");
    const text = [
      ...(mission?.briefing ?? []),
      ...(mission?.mail.body ?? []),
      mission?.mail.subject ?? "",
      mission?.mail.preview ?? "",
      mission?.title ?? "",
      mission?.submit?.successChat?.text ?? "",
      ...mission!.submit!.successBanner!,
    ].join("\n");
    for (const w of ["プレースホルダー", "未実装", "C04", "K04", "P960", "時間が飛", "跳躍", "ショック"]) {
      expect(text.includes(w), `C04 の外向きテキストに "${w}" が混入`).toBe(false);
    }
  });

  it("報酬 0 なので submit 正解時に BANK 行を出さない", async () => {
    const env = createTestContext();
    env.missions.accept("c04-temp-alliance");
    await runLine("submit LEAD-RELAY", env.ctx);
    expect(env.lines.join("\n")).not.toContain("[BANK]");
  });

  it("met-jointreview (10.0.3.13) の VFS が C04 の前提を満たす(4トークン literal / 他ミッション解答なし / 符牒なし)", () => {
    const host = HOSTS.find((h) => h.hostname === "met-jointreview");
    expect(host?.ip).toBe("10.0.3.13");
    const vfs = host!.buildFs();
    const wholeHost = vfs.walkFiles("/").map((f) => f.file.content).join("\n");
    for (const token of POOL) {
      expect(wholeHost.includes(token), `met-jointreview に "${token}" が literal で無い`).toBe(true);
    }
    // Ch7 なので Loki 言及・Nadia への疑いは書いてよい。時間跳躍/ショック/P960/符牒は不可。
    for (const w of ["時間が飛", "跳躍", "P960", "C04", "K04"]) {
      expect(wholeHost.includes(w), `met-jointreview の VFS に "${w}" が混入`).toBe(false);
    }
    // 他ミッションの解答トークン(greyferry / nightjar / l0k1 等)を literal で書かない。
    const foreignAnswers = new MissionManager().missions
      .filter((x) => x.id !== "c04-temp-alliance" && x.submit)
      .map((x) => x.submit!.answer)
      .filter((a) => a.length >= 4);
    const leaked = foreignAnswers.filter((a) => wholeHost.includes(a));
    expect(leaked, `met-jointreview に他ミッションの正解が混入: ${leaked.join(", ")}`).toEqual([]);
  });

  it("解答/decoy が他ミッションの解答・decoy と部分文字列衝突しない(両方向)", () => {
    const others = new MissionManager().missions
      .filter((x) => x.id !== "c04-temp-alliance" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const a of POOL) {
      for (const b of others) {
        expect(a.toLowerCase().includes(b.toLowerCase()), `${a} が ${b} を含む`).toBe(false);
        expect(b.toLowerCase().includes(a.toLowerCase()), `${b} が ${a} を含む`).toBe(false);
      }
    }
  });

  it("ホスト全体を1行ずつ scan すると、独立モードの submit 候補が C04 の4トークンちょうどになる", () => {
    const mgr = new MissionManager();
    const candidates = mgr.missions
      .filter((x) => x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])]);
    const vfs = HOSTS.find((h) => h.hostname === "met-jointreview")!.buildFs();
    const gs = new GameState();
    for (const { file } of vfs.walkFiles("/")) {
      for (const line of file.content.split("\n")) {
        recordDiscoveredAnswers(gs, line, candidates);
      }
    }
    const pool = new Set(POOL);
    const offered = gs.data.discoveredAnswers.filter((v) => pool.has(v));
    expect(new Set(offered)).toEqual(new Set(POOL));
    const foreignAnswers = mgr.missions
      .filter((x) => x.id !== "c04-temp-alliance" && x.submit)
      .map((x) => x.submit!.answer)
      .filter((a) => a.length >= 4);
    const leaked = foreignAnswers.filter((a) => gs.data.discoveredAnswers.includes(a));
    expect(leaked, `met-jointreview に他ミッションの正解が混入: ${leaked.join(", ")}`).toEqual([]);
  });
});

describe("Chapter 7 G05 FINAL KEY (G_KEY / CONTRACTOR)", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const g05 = () => new MissionManager().missions.find((x) => x.id === "g05-final-key")!;
  const POOL = ["svc-fedsync", "svc-billing-ro", "svc-health"];

  it("二重ゲート: c04-temp-alliance と g04-foothold の両方が完了して初めて受信トレイに出る", () => {
    const mgr = new MissionManager();
    const setDone = (id: string) => {
      const mm = mgr.missions.find((x) => x.id === id)!;
      mm.completed = true;
    };
    expect(mgr.isInboxVisible("g05-final-key")).toBe(false);
    setDone("c04-temp-alliance");
    expect(mgr.isInboxVisible("g05-final-key"), "c04 だけでは出ない").toBe(false);
    setDone("g04-foothold");
    expect(mgr.isInboxVisible("g05-final-key"), "両方完了で出る").toBe(true);
  });

  it("安全柵: Gareth chain(g04)未完了なら G_KEY は不可視、final-showdown は可視", () => {
    const mgr = new MissionManager();
    mgr.missions.find((x) => x.id === "c04-temp-alliance")!.completed = true;
    // g04-foothold は未完了のまま。
    expect(mgr.isInboxVisible("g05-final-key")).toBe(false);
    expect(mgr.isInboxVisible("final-showdown")).toBe(true);
  });

  it("final-showdown は G_KEY を前提にしない(G_KEY はスパイン節ではなく分岐)", () => {
    const final = new MissionManager().missions.find((x) => x.id === "final-showdown");
    expect(final?.requiresMissionId).toBe("c04-temp-alliance");
    expect(final?.requiresAlsoMissionId).toBeUndefined();
  });

  it("onMailOpen(= メール open 時): garethChainStatus が active なら前金 £12,000 入金 + final_offer + CHAT", () => {
    const gs = new GameState();
    recordGarethCompletion(gs); // inactive -> active
    const deposits: Array<[string, number]> = [];
    const chats: Array<[string, string]> = [];
    g05().onMailOpen!({
      gameState: gs,
      depositToBank: (label: string, amount: number) => deposits.push([label, amount]),
      sendChat: (channelId: string, text: string) => chats.push([channelId, text]),
    });
    // final_offer は route lock ではない(precondition state)。CONTRACTOR は submit.onCorrect のみ。
    expect(gs.data.garethChainStatus).toBe("final_offer");
    expect(deposits).toEqual([["Gareth 最終案件 前金", 12000]]);
    expect(chats[0][0]).toBe("gig-broker");
  });

  it("onMailOpen: garethChainStatus が active でなければ何もしない(前金入金なし)", () => {
    const gs = new GameState(); // inactive のまま
    const deposits: Array<[string, number]> = [];
    g05().onMailOpen!({
      gameState: gs,
      depositToBank: (label: string, amount: number) => deposits.push([label, amount]),
      sendChat: () => {},
    });
    expect(gs.data.garethChainStatus).toBe("inactive");
    expect(deposits).toEqual([]);
  });

  it("onMailOpen: arrest_pending / arrested では何もしない(前金入金なし)", () => {
    for (const status of ["arrest_pending", "arrested"] as const) {
      const gs = new GameState();
      gs.data.garethChainStatus = status;
      const deposits: Array<[string, number]> = [];
      g05().onMailOpen!({
        gameState: gs,
        depositToBank: (label: string, amount: number) => deposits.push([label, amount]),
        sendChat: () => {},
      });
      expect(gs.data.garethChainStatus).toBe(status);
      expect(deposits).toEqual([]);
    }
  });

  it("submit.onCorrect: final_offer から lockContractor で contractor 確定、resolveEnding が contractor", () => {
    const gs = new GameState();
    recordGarethCompletion(gs);
    expect(openGarethFinalOffer(gs)).toBe(true); // active -> final_offer
    g05().submit!.onCorrect!(gs);
    expect(gs.data.garethChainStatus).toBe("contractor");
    expect(resolveEnding(gs)).toBe("contractor");
  });

  it("final_offer を経ていない submit.onCorrect は no-op(lockContractor が弾く)", () => {
    const gs = new GameState();
    recordGarethCompletion(gs); // active どまり
    g05().submit!.onCorrect!(gs);
    expect(gs.data.garethChainStatus).toBe("active");
    expect(resolveEnding(gs)).toBe("normal");
  });

  it("submit svc-fedsync で完了、絞られたデコイは不正解で「跨げない/触れられない」と返す", async () => {
    const env = createTestContext();
    env.missions.accept("g05-final-key");
    await runLine("submit svc-billing-ro", env.ctx);
    expect(m(env, "g05-final-key")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("跨げない");
    await runLine("submit svc-health", env.ctx);
    expect(m(env, "g05-final-key")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("触れられない");
    await runLine("submit svc-fedsync", env.ctx);
    expect(m(env, "g05-final-key")?.reportReady).toBe(true);
    sendReport(env, "g05-final-key");
    expect(m(env, "g05-final-key")?.completed).toBe(true);
  });

  it("誤答の system 文に「不正解:」「惜しい:」の採点調プレフィックスを使わない", () => {
    const cfg = g05().submit!;
    for (const flag of ["svc-billing-ro", "svc-health", "svc-xxx", "foo"]) {
      const msg = cfg.incorrectMessage(flag);
      expect(msg.startsWith("不正解:")).toBe(false);
      expect(msg.startsWith("惜しい:")).toBe(false);
    }
  });

  it("isGig / 二重前提 / 表示順 / 報酬0(前金は onAccept)/ 仮ミッション一覧から外れている", () => {
    const mission = g05();
    expect(mission.isGig).toBe(true);
    expect(mission.requiresMissionId).toBe("c04-temp-alliance");
    expect(mission.requiresAlsoMissionId).toBe("g04-foothold");
    expect(mission.mail.displayOrder).toBe(72);
    expect(mission.submit!.answer).toBe("svc-fedsync");
    expect(mission.submit!.reward).toBe(0);
    expect(mission.mail.fromName).toBe("Gareth Vane");
    expect(mission.submit!.successChat?.channelId).toBe("gig-broker");
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "g05-final-key")).toBe(false);
    const text = [
      ...mission.briefing,
      ...mission.mail.body,
      mission.mail.subject,
      mission.mail.preview,
      mission.title,
      mission.submit!.successChat?.text ?? "",
      ...mission.submit!.successBanner,
    ].join("\n");
    for (const w of ["プレースホルダー", "未実装", "G_KEY", "K04", "P960", "CONTRACTOR", "時間が飛"]) {
      expect(text.includes(w), `G_KEY の外向きテキストに "${w}" が混入`).toBe(false);
    }
  });

  it("partner-gw (10.0.9.5) の VFS が G_KEY の前提を満たす(3トークン literal / 含みは1行 / 他ミッション解答なし)", () => {
    const host = HOSTS.find((h) => h.hostname === "partner-gw");
    expect(host?.ip).toBe("10.0.9.5");
    const vfs = host!.buildFs();
    const wholeHost = vfs.walkFiles("/").map((f) => f.file.content).join("\n");
    for (const token of POOL) {
      expect(wholeHost.includes(token), `partner-gw に "${token}" が literal で無い`).toBe(true);
    }
    // 含み(AEGIS 連携試行)は VFS に1回だけ、事実として。断罪の語・攻撃手順の語・符牒は不可。
    expect(wholeHost.includes("aegis-partner-pilot")).toBe(true);
    for (const w of ["G_KEY", "CONTRACTOR", "買い手", "時間が飛", "跳躍", "P960"]) {
      expect(wholeHost.includes(w), `partner-gw の VFS に "${w}" が混入`).toBe(false);
    }
    const foreignAnswers = new MissionManager().missions
      .filter((x) => x.id !== "g05-final-key" && x.submit)
      .map((x) => x.submit!.answer)
      .filter((a) => a.length >= 4);
    const leaked = foreignAnswers.filter((a) => wholeHost.includes(a));
    expect(leaked, `partner-gw に他ミッションの正解が混入: ${leaked.join(", ")}`).toEqual([]);
  });

  it("解答/decoy が他ミッションの解答・decoy と部分文字列衝突しない(両方向)", () => {
    const others = new MissionManager().missions
      .filter((x) => x.id !== "g05-final-key" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const a of POOL) {
      for (const b of others) {
        expect(a.toLowerCase().includes(b.toLowerCase()), `${a} が ${b} を含む`).toBe(false);
        expect(b.toLowerCase().includes(a.toLowerCase()), `${b} が ${a} を含む`).toBe(false);
      }
    }
  });

  it("ホスト全体を1行ずつ scan すると、独立モードの submit 候補が G_KEY の3トークンちょうどになる", () => {
    const mgr = new MissionManager();
    const candidates = mgr.missions
      .filter((x) => x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])]);
    const vfs = HOSTS.find((h) => h.hostname === "partner-gw")!.buildFs();
    const gs = new GameState();
    for (const { file } of vfs.walkFiles("/")) {
      for (const line of file.content.split("\n")) {
        recordDiscoveredAnswers(gs, line, candidates);
      }
    }
    const pool = new Set(POOL);
    const offered = gs.data.discoveredAnswers.filter((v) => pool.has(v));
    expect(new Set(offered)).toEqual(new Set(POOL));
    const foreignAnswers = mgr.missions
      .filter((x) => x.id !== "g05-final-key" && x.submit)
      .map((x) => x.submit!.answer)
      .filter((a) => a.length >= 4);
    const leaked = foreignAnswers.filter((a) => gs.data.discoveredAnswers.includes(a));
    expect(leaked, `partner-gw に他ミッションの正解が混入: ${leaked.join(", ")}`).toEqual([]);
  });
});

describe("Chapter 3 M09 SHADOW CONTACT / C01 NADIA (Phase 5 Step 5 unit 5)", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const shadowContact = () => new MissionManager().missions.find((x) => x.id === "shadow-contact");

  it("submit l0ki_ghost で完了、decoy(support)は不正解", async () => {
    const env = createTestContext();
    env.missions.accept("shadow-contact");
    await runLine("submit support", env.ctx);
    expect(m(env, "shadow-contact")?.completed).toBe(false);
    await runLine("submit l0ki_ghost", env.ctx);
    expect(m(env, "shadow-contact")?.reportReady).toBe(true);
    sendReport(env, "shadow-contact");
    expect(m(env, "shadow-contact")?.completed).toBe(true);
  });

  it("依頼者は Nadia Clarke（旧「差出人不明 / handler@shadow-net」を置き換え）", () => {
    const mission = shadowContact();
    expect(mission?.mail.fromName).toBe("Nadia Clarke");
    expect(mission?.mail.from).not.toContain("shadow-net");
    expect(mission?.mail.from).not.toContain(".onion");
    const body = (mission?.mail.body ?? []).join("\n");
    expect(body).not.toContain("差出人不明");
  });

  it("成否 CHAT は nadia チャンネルへ流れ、その id が ChatManager に存在する（rename の回帰ガード）", () => {
    const mission = shadowContact();
    expect(mission?.submit?.successChat?.channelId).toBe("nadia");
    expect(mission?.submit?.incorrectChat?.("support").channelId).toBe("nadia");
    const chat = new ChatManager();
    expect(chat.channels.some((c) => c.id === "nadia")).toBe(true);
    // 旧 id は残さない（残すと addMessage が黙って no-op になり誤配が起きる）。
    expect(chat.channels.some((c) => c.id === "shadow-net")).toBe(false);
  });

  it("前提は m08-incident-response、id と表示順を維持し、仮ミッション一覧から外れている", () => {
    const mission = shadowContact();
    expect(mission?.requiresMissionId).toBe("m08-incident-response");
    expect(mission?.mail.displayOrder).toBe(31);
    expect(mission?.submit?.answer).toBe("l0ki_ghost");
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "shadow-contact")).toBe(false);
  });

  it("成功 CHAT は監修済みの一言、隠しの /var/backups は dropzone に実在し flavor は答えプールと衝突しない", () => {
    // Nadia の成功 CHAT は監修済みの短い一言。隠し探索(/var/backups)を CHAT から直接誘導しない。
    const text = shadowContact()?.submit?.successChat?.text ?? "";
    expect(text).toBe("l0ki_ghost。うん、それで合ってる。……早かったね。");
    expect(text).not.toContain("/var/backups");

    // /var/backups 自体は、自力で探索したプレイヤー向けの world 素材として dropzone に残す。
    const vfs = createDropzoneFileSystem();
    expect(vfs.stat("/var/backups")?.type).toBe("dir");
    const rotated = vfs.readFile("/var/backups/auth.log.1");
    const note = vfs.readFile("/var/backups/notes.txt");
    expect(rotated.ok).toBe(true);
    expect(note.ok).toBe(true);
    const flavor = [
      rotated.ok ? rotated.content : "",
      note.ok ? note.content : "",
    ].join("\n");
    // Boss2 との紐付け IP(45.77.12.30)を重複させない＝別 IP で「長期活動」だけを示す。
    expect(flavor).not.toContain("45.77.12.30");
    // 他ミッションの submit 解答/decoy を部分文字列として含まない（recordDiscoveredAnswers 対策）。
    // 長さ 2 の "22"/"80"（m02-open-port の decoy）は日付・ポート番号などに substring として
    // 必ず現れるため除外する。m02 は Ch1 で完了済みなので、この時点で解答チップには出ない。
    const otherAnswers = new MissionManager().missions
      .filter((x) => x.id !== "shadow-contact" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const value of otherAnswers) {
      expect(flavor.includes(value)).toBe(false);
    }
    // Evidence マーカーの断片を持たない（Ch3 に観測点は無い。evidence.test.ts の統合ウォークも兼ねて確認）。
    for (const marker of ["subject-71", "assistance.profile", "p960-ctrl", "live intervention"]) {
      expect(flavor).not.toContain(marker);
    }
  });
});

describe("Chapter 3 K02 LOKI (Phase 5 Step 5 unit 6)", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const k02 = () => new MissionManager().missions.find((x) => x.id === "k02-loki");

  it("submit l0k1 で完了、decoy(nullbyte)は不正解", async () => {
    const env = createTestContext();
    env.missions.accept("k02-loki");
    await runLine("submit nullbyte", env.ctx);
    expect(m(env, "k02-loki")?.completed).toBe(false);
    await runLine("submit l0k1", env.ctx);
    expect(m(env, "k02-loki")?.reportReady).toBe(true);
    sendReport(env, "k02-loki");
    expect(m(env, "k02-loki")?.completed).toBe(true);
  });

  it("l0ki_ghost を出すと dropzone のハンドルで照合対象外だと返す", async () => {
    const env = createTestContext();
    env.missions.accept("k02-loki");
    await runLine("submit l0ki_ghost", env.ctx);
    expect(m(env, "k02-loki")?.completed).toBe(false);
    // 監修済み: 答え(l0k1)を名指しせず、l0ki_ghost が古い3件のメモには出ていないことだけ返す。
    expect(env.lines.join("\n")).toContain("dropzone");
    expect(env.lines.join("\n")).toContain("3件");
  });

  it("依頼者は社内セキュリティチーム、前提は shadow-contact、id/表示順を維持し仮ミッション一覧から外れている", () => {
    const mission = k02();
    expect(mission?.mail.from).toBe("root@corpsec.co.uk");
    expect(mission?.requiresMissionId).toBe("shadow-contact");
    expect(mission?.mail.displayOrder).toBe(32);
    expect(mission?.submit?.answer).toBe("l0k1");
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "k02-loki")).toBe(false);
  });

  it("正解時、依頼者(security-team)と Nadia(nadia)の2チャンネルへ CHAT が届く", () => {
    const submit = k02()?.submit;
    expect(submit?.successChat?.channelId).toBe("security-team");
    // Nadia の一通は「間」を効かせて会話シーケンスで届ける(5.16「知るはずのない細部」)。
    expect(submit?.successChatSequence?.channelId).toBe("nadia");
    const nadiaLines = (submit?.successChatSequence?.npcLines ?? []).join("\n");
    expect(nadiaLines).toContain("INC-2024-201");
    // 断定・自己言及はしない(5.18)。
    expect(nadiaLines).not.toMatch(/私が|ロキは私|Loki は私/);
    expect(submit?.successChatExtra).toBeUndefined();
    const chat = new ChatManager();
    expect(chat.channels.some((c) => c.id === "nadia")).toBe(true);
    expect(chat.channels.some((c) => c.id === "security-team")).toBe(true);
  });

  it("successChat / Nadia シーケンスは完了報告の送信時に発火し、両チャンネルが未読になる", async () => {
    const env = createTestContext();
    env.missions.accept("k02-loki");
    await runLine("submit l0k1", env.ctx);
    // submit だけでは CHAT は動かない(report 方式)。
    expect(env.ctx.chat.channels.find((c) => c.id === "nadia")?.messages.length).toBe(0);
    sendReport(env, "k02-loki");
    const nadia = env.ctx.chat.channels.find((c) => c.id === "nadia");
    const team = env.ctx.chat.channels.find((c) => c.id === "security-team");
    // シーケンスの最初の1拍だけ届いて未読(続きはプレイヤーがタップ)。
    expect(nadia?.hasUnread).toBe(true);
    expect(nadia?.messages.map((m) => m.text)).toEqual(["INC-2024-201、最後まで読めた？"]);
    expect(nadia?.pendingSequence?.steps.map((s) => s.text)).toEqual([
      "INC-2024-201、最後まで読めた？",
      "……いや、いい。",
    ]);
    expect(team?.hasUnread).toBe(true);
  });

  it("corpsec-intel ホストと INC-*.md の内容が K02 の前提と整合する", () => {
    const host = HOSTS.find((h) => h.hostname === "corpsec-intel");
    expect(host?.ip).toBe("10.0.2.20");

    const vfs = createCorpsecIntelFileSystem();
    const read = (p: string) => {
      const r = vfs.readFile(p);
      return r.ok ? r.content : "";
    };
    const l0k1Reports = ["INC-2023-114", "INC-2024-201", "INC-2025-077"];
    const decoyReports = { nullbyte: "INC-2024-198", m1mir: "INC-2023-140" };

    // 解答 `l0k1` の署名は3件に共通。
    for (const id of l0k1Reports) {
      expect(read(`/srv/intel/loki/${id}.md`)).toContain("— l0k1");
    }
    // 各 decoy はちょうど1件にしか出てこない。
    const allReports = [...l0k1Reports, ...Object.values(decoyReports)];
    for (const [sig, only] of Object.entries(decoyReports)) {
      for (const id of allReports) {
        const hit = read(`/srv/intel/loki/${id}.md`).includes(`— ${sig}`);
        expect(hit).toBe(id === only);
      }
    }
    // Nadia の一通が触れる伏字が実在する。
    expect(read("/srv/intel/loki/INC-2024-201.md")).toContain("[REDACTED");

    // Successor Trace / Hidden の観測点にならない(Ch3。docs/15 T3)。
    const dump = allReports.map((id) => read(`/srv/intel/loki/${id}.md`)).join("\n");
    for (const marker of ["subject-71", "assistance.profile", "p960-ctrl", "live intervention"]) {
      expect(dump).not.toContain(marker);
    }
    // Boss2 と紐づく IP を再掲しない(IP スレッドは unit 4-5 で分散済み)。
    expect(dump).not.toContain("45.77.12.30");
    expect(dump).not.toContain("185.220.101.47");
    // 他ミッションの submit 解答/decoy を部分文字列として含まない(recordDiscoveredAnswers 対策)。
    // 長さ 3 未満("22"/"80" 等)は日付・数値に必ず現れるため除外。
    const otherAnswers = new MissionManager().missions
      .filter((x) => x.id !== "k02-loki" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const value of otherAnswers) {
      expect(dump.includes(value)).toBe(false);
    }
  });
});

describe("Chapter 4 M10 MALWARE TRACE (Phase 5 Step 5 unit 7)", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const m10 = () => new MissionManager().missions.find((x) => x.id === "m10-malware-trace");

  it("submit hollowrun で完了、report.txt で除外済みの候補(emberjack)は不正解", async () => {
    const env = createTestContext();
    env.missions.accept("m10-malware-trace");
    await runLine("submit emberjack", env.ctx);
    expect(m(env, "m10-malware-trace")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("不一致");
    await runLine("submit hollowrun", env.ctx);
    expect(m(env, "m10-malware-trace")?.reportReady).toBe(true);
    sendReport(env, "m10-malware-trace");
    expect(m(env, "m10-malware-trace")?.completed).toBe(true);
  });

  it("依頼者は社内セキュリティチーム、前提は k02-loki、id/表示順を維持し仮ミッション一覧から外れている", () => {
    const mission = m10();
    expect(mission?.mail.from).toBe("root@corpsec.co.uk");
    expect(mission?.requiresMissionId).toBe("k02-loki");
    expect(mission?.mail.displayOrder).toBe(40);
    expect(mission?.submit?.answer).toBe("hollowrun");
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "m10-malware-trace")).toBe(false);
  });

  it("corpsec-lab ホストと report.txt が M10 の前提(submit 候補 + Fingerprint マーカー)を満たす", () => {
    const host = HOSTS.find((h) => h.hostname === "corpsec-lab");
    expect(host?.ip).toBe("10.0.2.21");
    const vfs = host!.buildFs();
    const r = vfs.readFile("/srv/samples/INC-2026-014/report.txt");
    expect(r.ok).toBe(true);
    const report = r.ok ? r.content : "";
    for (const token of ["hollowrun", "emberjack", "nullforge", "keep-reversible"]) {
      expect(report).toContain(token);
    }

    // submit 解答 / Fingerprint トークンが他ミッションの解答/decoy の部分文字列にならない
    // (両方向、docs/15 unit 6 のルール)。
    const mine = ["hollowrun", "emberjack", "nullforge", "keep-reversible"];
    const others = new MissionManager().missions
      .filter((x) => x.id !== "m10-malware-trace" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const a of mine) {
      for (const b of others) {
        expect(a.toLowerCase().includes(b.toLowerCase()), `${a} が ${b} を含む`).toBe(false);
        expect(b.toLowerCase().includes(a.toLowerCase()), `${b} が ${a} を含む`).toBe(false);
      }
    }
  });
});

describe("Chapter 4 C02 OWEN SHAW (Phase 5 Step 5 unit 8)", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const c02 = () => new MissionManager().missions.find((x) => x.id === "c02-owen-shaw");

  it("submit OP-MAGPIE で完了、筋の合う候補(OP-HERON)は不正解で報酬行は出ない", async () => {
    const env = createTestContext();
    env.missions.accept("c02-owen-shaw");
    await runLine("submit OP-HERON", env.ctx);
    expect(m(env, "c02-owen-shaw")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("他の2件と同じ側");
    await runLine("submit OP-MAGPIE", env.ctx);
    expect(m(env, "c02-owen-shaw")?.reportReady).toBe(true);
    sendReport(env, "c02-owen-shaw");
    expect(m(env, "c02-owen-shaw")?.completed).toBe(true);
    // Owen は協力者を買収しない(docs/14 4.9)。reward:0 なので BANK 行は出ない。
    expect(env.lines.join("\n")).not.toContain("[BANK]");
    expect(env.bank.balance).toBe(0);
  });

  it("大文字小文字違い(op-magpie)は未完了のまま「大文字のまま」と促す(submit は完全一致)", async () => {
    const env = createTestContext();
    env.missions.accept("c02-owen-shaw");
    await runLine("submit op-magpie", env.ctx);
    expect(m(env, "c02-owen-shaw")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("大文字のまま");
  });

  it("依頼者は Owen Shaw、前提は m10-malware-trace、id/表示順を維持し仮ミッション一覧から外れている", () => {
    const mission = c02();
    expect(mission?.mail.fromName).toBe("Owen Shaw");
    expect(mission?.mail.from).toContain(".example");
    expect(mission?.mail.from).not.toContain("police");
    expect(mission?.requiresMissionId).toBe("m10-malware-trace");
    expect(mission?.mail.displayOrder).toBe(41);
    expect(mission?.submit?.answer).toBe("OP-MAGPIE");
    expect(mission?.submit?.reward).toBe(0);
    expect(mission?.submit?.successChat?.channelId).toBe("owen");
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "c02-owen-shaw")).toBe(false);
    // C02 は Nadia / dropzone に触れない(K03 / C04 の材料。docs/14 4.6 / 4.12)。
    const mailText = [...mission!.mail.body, mission!.mail.subject, mission!.mail.preview].join("\n");
    for (const w of ["Nadia", "dropzone", "どこで覚えた"]) {
      expect(mailText).not.toContain(w);
    }
  });

  it("owen チャンネルが ChatManager に実在する", () => {
    const ids = new ChatManager().channels.map((c) => c.id);
    expect(ids).toContain("owen");
  });

  it("met-case-share ホストと OP-*.md 4件が C02 の前提(1件だけ浮く + 解答衝突なし)を満たす", () => {
    const host = HOSTS.find((h) => h.hostname === "met-case-share");
    expect(host?.ip).toBe("10.0.3.10");
    const vfs = host!.buildFs();
    const files = ["OP-HERON", "OP-KESTREL", "OP-LAPWING", "OP-MAGPIE"];
    const dump = files
      .map((f) => {
        const r = vfs.readFile(`/srv/cases/${f}.md`);
        return r.ok ? r.content : "";
      })
      .join("\n");
    for (const f of files) expect(dump).toContain(f);
    // 浮く1件(OP-MAGPIE)だけが「闇市場」に流通し原状回復しない。他3件は声明を残す。
    const magpie = vfs.readFile("/srv/cases/OP-MAGPIE.md");
    expect(magpie.ok && magpie.content.includes("闇市場")).toBe(true);
    for (const f of ["OP-HERON", "OP-KESTREL", "OP-LAPWING"]) {
      const r = vfs.readFile(`/srv/cases/${f}.md`);
      expect(r.ok && r.content.includes("声明文")).toBe(true);
    }

    // 他ミッションの submit 解答/decoy を部分文字列として含まない(recordDiscoveredAnswers 対策)。
    // Fingerprint マーカー keep-reversible も持たない(successorTrace.test.ts の統合ウォークと二重確認)。
    const otherAnswers = new MissionManager().missions
      .filter((x) => x.id !== "c02-owen-shaw" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const value of [...otherAnswers, "keep-reversible"]) {
      expect(dump.includes(value), `OP-*.md が "${value}" を含む`).toBe(false);
    }
  });
});

describe("Chapter 4 M11 CAT AND MOUSE (Phase 5 Step 5 unit 9)", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const m11 = () => new MissionManager().missions.find((x) => x.id === "m11-cat-and-mouse");

  it("submit greyferry で完了、観測窓ごとに変わる出口 IP は不正解で「出口」と促す", async () => {
    const env = createTestContext();
    env.missions.accept("m11-cat-and-mouse");
    await runLine("submit 45.77.12.30", env.ctx);
    expect(m(env, "m11-cat-and-mouse")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("出口");
    await runLine("submit greyferry", env.ctx);
    expect(m(env, "m11-cat-and-mouse")?.reportReady).toBe(true);
    sendReport(env, "m11-cat-and-mouse");
    expect(m(env, "m11-cat-and-mouse")?.completed).toBe(true);
  });

  it("依頼者は社内セキュリティチーム、前提は c02-owen-shaw、id/表示順を維持し仮ミッション一覧から外れている", () => {
    const mission = m11();
    expect(mission?.mail.from).toBe("root@corpsec.co.uk");
    expect(mission?.requiresMissionId).toBe("c02-owen-shaw");
    expect(mission?.mail.displayOrder).toBe(42);
    expect(mission?.submit?.answer).toBe("greyferry");
    expect(mission?.submit?.decoys).toEqual(["91.219.28.14", "103.26.128.55", "146.70.99.18"]);
    expect(mission?.submit?.reward).toBe(400);
    expect(mission?.submit?.successChat?.channelId).toBe("security-team");
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "m11-cat-and-mouse")).toBe(false);
    // ゲーム内テキストにスロット符牒を出さない(docs/15 標準ルール)。
    const text = [...mission!.briefing, ...mission!.mail.body, mission!.mail.subject].join("\n");
    for (const w of ["M10", "M11", "K02", "static-second-hop"]) {
      expect(text.includes(w), `M11 の本文に "${w}" が混入`).toBe(false);
    }
  });

  it("corpsec-netint ホストと relay-path.md が M11 の前提(submit 候補 + Infrastructure マーカー)を満たす", () => {
    const host = HOSTS.find((h) => h.hostname === "corpsec-netint");
    expect(host?.ip).toBe("10.0.2.22");
    const vfs = host!.buildFs();
    const rp = vfs.readFile("/srv/netint/loki/relay-path.md");
    expect(rp.ok).toBe(true);
    const relayPath = rp.ok ? rp.content : "";
    // 不変の中継点の結論(submit 解答)と Infrastructure マーカーが同じ On-path ファイルにある。
    expect(relayPath).toContain("greyferry");
    expect(relayPath).toContain("static-second-hop");
    // デコイの出口 IP は beacon-endpoints.md に実在する(discoveredAnswers に載るため)。
    const be = vfs.readFile("/srv/netint/loki/beacon-endpoints.md");
    const beacons = be.ok ? be.content : "";
    for (const ip of ["91.219.28.14", "103.26.128.55", "146.70.99.18"]) {
      expect(beacons).toContain(ip);
    }
    // dropzone 調査で既出の出口(45.77.12.30)を relay データ内で回収している。
    expect(beacons).toContain("45.77.12.30");

    // submit 解答 / Infrastructure トークンが他ミッションの解答/decoy の部分文字列にならない
    // (両方向、docs/15 unit 6 のルール)。Fingerprint トークンとも衝突しない。
    const mine = ["greyferry", "static-second-hop"];
    const others = new MissionManager().missions
      .filter((x) => x.id !== "m11-cat-and-mouse" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const a of mine) {
      for (const b of [...others, "keep-reversible"]) {
        expect(a.toLowerCase().includes(b.toLowerCase()), `${a} が ${b} を含む`).toBe(false);
        expect(b.toLowerCase().includes(a.toLowerCase()), `${b} が ${a} を含む`).toBe(false);
      }
    }
    // corpsec-netint の全ファイルが他ミッションの解答/decoy(+ Fingerprint マーカー)を
    // 部分文字列として含まない(recordDiscoveredAnswers 対策 / successorTrace 統合ウォークと二重確認)。
    const allFiles = ["relay-path.md", "beacon-endpoints.md", "hostkeys.txt", "README.txt"]
      .map((f) => {
        const r = vfs.readFile(`/srv/netint/loki/${f}`);
        return r.ok ? r.content : "";
      })
      .join("\n");
    for (const value of [...others, "keep-reversible"]) {
      expect(allFiles.includes(value), `corpsec-netint のファイルが "${value}" を含む`).toBe(false);
    }
  });
});

describe("Chapter 4 K03 OLD HABITS (Phase 5 Step 5 unit 10)", () => {
  const m = (env: ReturnType<typeof createTestContext>, id: string) =>
    env.missions.missions.find((x) => x.id === id);
  const k03 = () => new MissionManager().missions.find((x) => x.id === "k03-old-habits");

  it("submit nightjar で完了、棄却済み仮説(kingfisher)は不正解、報酬行は出ない", async () => {
    const env = createTestContext();
    env.missions.accept("k03-old-habits");
    await runLine("submit kingfisher", env.ctx);
    expect(m(env, "k03-old-habits")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("alignment.md では残っていません");
    await runLine("submit nightjar", env.ctx);
    expect(m(env, "k03-old-habits")?.reportReady).toBe(true);
    sendReport(env, "k03-old-habits");
    expect(m(env, "k03-old-habits")?.completed).toBe(true);
    // Owen は協力者を買収しない(docs/14 4.9)。reward:0 なので BANK 行は出ない。
    expect(env.lines.join("\n")).not.toContain("[BANK]");
    expect(env.bank.balance).toBe(0);
  });

  it("壁時計の時刻(15:33 = sessions.csv の生の値)を submit すると「壁時計の時刻」と補正して未完了のまま", async () => {
    const env = createTestContext();
    env.missions.accept("k03-old-habits");
    await runLine("submit 15:33", env.ctx);
    expect(m(env, "k03-old-habits")?.completed).toBe(false);
    expect(env.lines.join("\n")).toContain("壁時計の時刻");
  });

  it("依頼者は Owen Shaw、前提は m11-cat-and-mouse、id/表示順を維持し仮ミッション一覧から外れている", () => {
    const mission = k03();
    expect(mission?.mail.fromName).toBe("Owen Shaw");
    expect(mission?.mail.from).toContain(".example");
    expect(mission?.mail.from).not.toContain("police");
    expect(mission?.requiresMissionId).toBe("m11-cat-and-mouse");
    expect(mission?.mail.displayOrder).toBe(43);
    expect(mission?.submit?.answer).toBe("nightjar");
    expect(mission?.submit?.reward).toBe(0);
    expect(mission?.submit?.successChatSequence?.channelId).toBe("owen");
    expect(mission?.revealBriefingInTerminal).toBeUndefined();
    expect(PLACEHOLDER_MISSIONS.some((p) => p.id === "k03-old-habits")).toBe(false);
    // K03 の payload = Owen verbatim「そのやり方を、どこで覚えた?」。会話シーケンスで1拍ずつ、一度だけ。
    const owenLines = (mission?.submit?.successChatSequence?.npcLines ?? []).join("\n");
    expect(owenLines).toContain("そのやり方を、どこで覚えた");
    expect(owenLines).toContain("nightjar。合ってる。");
    expect(mission?.submit?.successChat).toBeUndefined();
    // スロット符牒・Trace マーカーは本文に出さない。
    const text = [...mission!.briefing, ...mission!.mail.body, mission!.mail.subject].join("\n");
    for (const w of ["K03", "M11", "phase-locked"]) {
      expect(text.includes(w), `K03 の本文に "${w}" が混入`).toBe(false);
    }
  });

  it("完了報告の送信で Owen の会話シーケンスが始まる(最初の1拍 + 未読、続きはタップ)", async () => {
    const env = createTestContext();
    env.missions.accept("k03-old-habits");
    await runLine("submit nightjar", env.ctx);
    expect(env.ctx.chat.channels.find((c) => c.id === "owen")?.messages.length).toBe(0);
    sendReport(env, "k03-old-habits");
    const owen = env.ctx.chat.channels.find((c) => c.id === "owen")!;
    expect(owen.hasUnread).toBe(true);
    expect(owen.messages.map((m) => m.text)).toEqual(["nightjar。合ってる。"]);
    expect(env.chat.hasAdvanceableSequence("owen")).toBe(true);
    env.chat.advanceSequence("owen");
    expect(owen.messages.map((m) => m.text)).toEqual(["nightjar。合ってる。", "……そのやり方を、どこで覚えた？"]);
    expect(owen.pendingSequence).toBeUndefined();
  });

  it("met-timeline ホストと alignment.md が K03 の前提(submit 候補 + Timing マーカー)を満たす", () => {
    const host = HOSTS.find((h) => h.hostname === "met-timeline");
    expect(host?.ip).toBe("10.0.3.11");
    const vfs = host!.buildFs();
    const al = vfs.readFile("/srv/timeline/loki/alignment.md");
    expect(al.ok).toBe(true);
    const alignment = al.ok ? al.content : "";
    expect(alignment).toContain("nightjar");
    expect(alignment).toContain("phase-locked");
    for (const decoy of ["kingfisher", "redwing"]) expect(alignment).toContain(decoy);

    // submit 解答 / Timing トークンが他ミッションの解答/decoy(+ 既存 Trace トークン)と
    // 部分文字列衝突しない(両方向、docs/15 unit 6 のルール)。
    const mine = ["nightjar", "phase-locked"];
    const others = new MissionManager().missions
      .filter((x) => x.id !== "k03-old-habits" && x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])])
      .filter((v) => v.length >= 3);
    for (const a of mine) {
      for (const b of [...others, "keep-reversible", "static-second-hop"]) {
        expect(a.toLowerCase().includes(b.toLowerCase()), `${a} が ${b} を含む`).toBe(false);
        expect(b.toLowerCase().includes(a.toLowerCase()), `${b} が ${a} を含む`).toBe(false);
      }
    }
    // met-timeline の全ファイルが他ミッションの解答/decoy(+ 既存 Trace トークン)を含まない。
    const allFiles = ["alignment.md", "sessions.csv", "relay-firstseen.md", "README.txt"]
      .map((f) => {
        const r = vfs.readFile(`/srv/timeline/loki/${f}`);
        return r.ok ? r.content : "";
      })
      .join("\n");
    for (const value of [...others, "keep-reversible", "static-second-hop"]) {
      expect(allFiles.includes(value), `met-timeline のファイルが "${value}" を含む`).toBe(false);
    }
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

describe("トーン調整パス (2026-09-07 Hiro レビュー指摘)", () => {
  it("Jack 開始CHATは会話シーケンスで、「起きてる?」から始まる短い応酬・日常ネタ無し", () => {
    // 履歴には直書きせず、NEW GAME で startSequence する。
    const bare = new ChatManager().channels.find((c) => c.id === "jack")!;
    expect(bare.messages).toHaveLength(0);
    expect(bare.pendingSequence).toBeUndefined();

    // startSequence すると最初の1拍だけ届き、タップで最後まで進む。
    const chat = new ChatManager();
    chat.startSequence("jack", JACK_OPENING);
    const jack = chat.channels.find((c) => c.id === "jack")!;
    expect(jack.messages.map((m) => m.text)).toEqual(["起きてる?"]);
    expect(jack.hasUnread).toBe(true);
    let n = 0;
    while (chat.hasAdvanceableSequence("jack") && n++ < 20) chat.advanceSequence("jack");
    expect(jack.messages.map((m) => m.text)).toEqual([
      "起きてる?",
      "起きた",
      "今日じゃなかった?",
      "なにが",
      "仕事",
      "あ",
      "お前ほんとに大丈夫?",
    ]);
    expect(jack.messages.some((m) => m.fromName === "自分")).toBe(true);
    const joined = jack.messages.map((m) => m.text).join("\n");
    for (const w of ["£30", "飲みに行くか", "充電器"]) {
      expect(joined.includes(w), `開始CHATに日常ネタ "${w}" が残っている`).toBe(false);
    }
    // 退避先(JACK_LATER)は別素材として温存。
    expect(JACK_LATER.length).toBeGreaterThan(0);
  });

  it("Nadia / Owen チャンネルは初回接触前は hidden、addMessage で現れる", () => {
    const chat = new ChatManager();
    const visibleIds = () => chat.channels.filter((c) => !c.hidden).map((c) => c.id);
    expect(visibleIds()).not.toContain("nadia");
    expect(visibleIds()).not.toContain("owen");
    // maya / jack は最初から見える。security-team も初回接触前は hidden(監修: 初回接触前CHAT非表示)。
    expect(visibleIds()).toEqual(expect.arrayContaining(["maya", "jack"]));
    expect(visibleIds()).not.toContain("security-team");

    chat.addMessage("nadia", "はじめまして。");
    expect(visibleIds()).toContain("nadia");
    expect(visibleIds()).not.toContain("owen");

    chat.revealAllChannels();
    expect(visibleIds()).toContain("owen");
  });

  it("M00 の完了メッセージ・banner が「正解！」「評価:」「CLEAR」を含まない(進行の明確さは successMessage で担保)", () => {
    const m00 = new MissionManager().missions.find((m) => m.id === "onboarding");
    const banner = (m00?.submit?.successBanner ?? []).join("\n");
    const msg = m00?.submit?.successMessage ?? "";
    for (const w of ["正解！", "評価:", "CLEAR", "COMPLETE]"]) {
      expect((banner + "\n" + msg).includes(w), `"${w}" が残っている`).toBe(false);
    }
    expect(msg).toContain("報告を受理");
    expect(banner).toContain("status  : accepted");
  });

  it("すべての submit ミッションの banner / successMessage にアーケード語が無い", () => {
    // 「正解！」「MISSION CLEAR」「評価:」「… — CLEAR」「[XXX COMPLETE]」を増やさない
    // (`docs/15` §1.6 / UI 文体)。`incorrectMessage` の「不正解:」プレフィックスの掃除は
    // K01 等のトーン監修(Hiro + Rei)に含める。
    for (const mission of new MissionManager().missions) {
      const cfg = mission.submit;
      if (!cfg) continue;
      const texts = [cfg.successMessage, ...cfg.successBanner].join("\n");
      for (const w of ["正解！", "MISSION CLEAR", "評価:", "COMPLETE]"]) {
        expect(texts.includes(w), `${mission.id} に "${w}" が残っている`).toBe(false);
      }
      expect(texts, `${mission.id} の banner/message に "— CLEAR" が残っている`).not.toMatch(/[—-]\s*CLEAR/);
    }
  });

  it("M08 の依頼メールが「Loki が即反撃した」と断定しない(関連は未確定のトーン)", () => {
    const m08 = new MissionManager().missions.find((m) => m.id === "m08-incident-response");
    const text = [...m08!.mail.body, m08!.mail.preview, m08!.completionChat?.text ?? ""].join("\n");
    for (const w of ["やり方を知った上で", "直後だ", "分かった上での動き"]) {
      expect(text.includes(w), `M08 に断定表現 "${w}" が残っている`).toBe(false);
    }
    // タイミングが近いことには触れてよい(時系列の事実)。
    expect(text).toContain("数日");
  });

  it("missionClearLabelFor は kind / id から非空ラベルを返す(全ミッションで total)", () => {
    expect(missionClearLabelFor({ id: "m10-malware-trace" })).toBe("REPORT ACCEPTED");
    expect(missionClearLabelFor({ id: "c02-owen-shaw" })).toBe("CASE CLOSED");
    expect(missionClearLabelFor({ id: "m08-incident-response", kind: "defense" })).toBe("CONTAINED");
    expect(missionClearLabelFor({ id: "x", clearLabel: "DONE" })).toBe("DONE");
    for (const m of new MissionManager().missions) {
      expect(missionClearLabelFor(m).length, `${m.id} のラベルが空`).toBeGreaterThan(0);
    }
  });
});

describe("後半監修パス(2026-09-07、Hiro + Rei レビュー)", () => {
  const mission = (id: string) => new MissionManager().missions.find((m) => m.id === id);

  it("K01 repeat-offender: 依頼メールが相手を Loki / 大物と名指ししない", () => {
    const m = mission("repeat-offender");
    const body = (m?.mail.body ?? []).join("\n");
    for (const w of ["ロキ", "Loki", "腕利き", "愉快犯", "尻尾"]) {
      expect(body.includes(w), `K01 mail body に "${w}" が残っている`).toBe(false);
    }
    // 役割は「別の日にも似た動き。同じ相手かもしれない」まで。断定しない。
    expect(body).toContain("似た動き");
    expect(body).toContain("同じ相手かどうか");
  });

  it("K01 repeat-offender: successChat が犯人確定・大物扱いをしない", () => {
    const text = mission("repeat-offender")?.submit?.successChat?.text ?? "";
    for (const w of ["ロキ", "Loki", "厄介な奴", "同じ犯人", "犯人"]) {
      expect(text.includes(w), `K01 successChat に "${w}" が残っている`).toBe(false);
    }
    expect(text).toContain("198.51.100.77");
    expect(text).toContain("同じ動き");
  });

  it("final-showdown: title / mail / briefing が「最終」「決着」等のメタ説明を含まない", () => {
    const m = mission("final-showdown");
    const surface = [
      m?.title ?? "",
      ...(m?.briefing ?? []),
      m?.mail.subject ?? "",
      m?.mail.preview ?? "",
      ...(m?.mail.body ?? []),
    ].join("\n");
    for (const w of ["最終", "決着", "集大成", "これまで積み上げ", "相手の実像", "総動員", "ロキ", "Loki"]) {
      expect(surface.includes(w), `final-showdown の表示面に "${w}" が残っている`).toBe(false);
    }
    expect(m?.title).toBe("AEGIS: 緊急対応");
    // ゲームロジックは不変。
    expect(m?.kind).toBe("defense");
    expect(m?.requiresMissionId).toBe("c04-temp-alliance");
    expect(m?.skipCompletionFx).toBe(true);
  });

  it("AEGIS Final の runtime Loki 台詞は監修済みの3本だけ(追加・改変を検知)", () => {
    // DefenseConsole のメソッド本体を文字列化して走査する(defenseConsole.ts は今回不変)。
    const body = Object.getOwnPropertyNames(DefenseConsole.prototype)
      .map((n) => {
        const d = Object.getOwnPropertyDescriptor(DefenseConsole.prototype, n);
        return typeof d?.value === "function" ? (d.value as () => void).toString() : "";
      })
      .join("\n");
    // `[LOKI] <台詞>` の <台詞> をすべて拾い、重複除去した集合が監修済み3本と完全一致すること
    // (トランスパイル都合で同じメソッド本体が複数回現れうるので set で比較する)。
    const spoken = new Set(
      [...body.matchAll(/\[LOKI\]\s*([^"'`\\]+)/g)].map((m) => m[1].trim()),
    );
    expect([...spoken].sort()).toEqual(
      [
        "一つずつ破る必要なんてないんだよ、賢明なハッカー君。",
        "扉を開けているのは、僕じゃない。",
        "間に合ったね。",
      ].sort(),
    );
  });

  it("実案件の submit 誤答は採点調プレフィックス無しで表示される(旧Ch1定義でも)", async () => {
    // onboarding / oliver-archive-hunt / log-analysis の incorrectMessage には旧「不正解:」が
    // 残るが、submit コマンドが表示境界で正規化する(master `71b093b`)。
    for (const id of ["onboarding", "oliver-archive-hunt", "log-analysis"]) {
      const env = createTestContext();
      env.missions.accept(id);
      await runLine("submit __definitely-wrong__", env.ctx);
      const out = env.lines.join("\n");
      expect(out.length, `${id} は誤答フィードバックを出す`).toBeGreaterThan(0);
      for (const w of ["不正解:", "不正解：", "惜しい:", "惜しい：", "正解！", "評価:"]) {
        expect(out.includes(w), `${id} の誤答表示に採点調 "${w}" が残っている`).toBe(false);
      }
    }
  });

  it("会話シーケンス化する成功 CHAT は K02 / K03 だけ(普通の業務連絡は1 bubble のまま)", () => {
    const sequenced = new MissionManager().missions
      .filter((m) => m.submit?.successChatSequence)
      .map((m) => m.id)
      .sort();
    expect(sequenced).toEqual(["k02-loki", "k03-old-habits"]);

    // 現状維持を明示するもの(1 bubble = successChat / successChatExtra、sequence にしない)。
    const single = (id: string) => new MissionManager().missions.find((m) => m.id === id)?.submit;
    expect(single("m09-shadow-contact") ?? single("shadow-contact")).toBeDefined();
    expect((single("shadow-contact") as { successChatSequence?: unknown })?.successChatSequence).toBeUndefined();
    expect((single("c02-owen-shaw") as { successChatSequence?: unknown })?.successChatSequence).toBeUndefined();
    expect(single("c02-owen-shaw")?.successChat?.text).toContain("また連絡します");
  });
});
