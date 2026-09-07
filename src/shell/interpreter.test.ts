import { beforeEach, describe, expect, it } from "vitest";
import { createInitialFileSystem } from "../fs/world";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { CommandContext, RequestLineOptions } from "./context";
import { runLine } from "./interpreter";
import { SessionState } from "./session";

function createTestContext() {
  const lines: string[] = [];
  const pendingAnswers: string[] = [];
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
    async requestLine(promptText: string, _opts?: RequestLineOptions) {
      lines.push(promptText);
      const next = pendingAnswers.shift();
      return next ?? "";
    },
  };
  return { ctx, lines, pendingAnswers, session, missions, chat, bank };
}

/** report 方式のミッションは submit だけでは完了しない。完了報告の送信(finalizeMission)で正式完了。 */
function sendReport(env: ReturnType<typeof createTestContext>, missionId: string): void {
  env.missions.finalizeMission(missionId, {
    gameState: undefined,
    depositToBank: (label, amount) => env.bank.deposit(label, amount),
    sendChat: (channelId, text) => env.chat.addMessage(channelId, text),
  });
}

describe("runLine", () => {
  let env: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    env = createTestContext();
  });

  it("reports unknown commands", async () => {
    await runLine("frobnicate", env.ctx);
    expect(env.lines).toContain("frobnicate: command not found");
  });

  it("runs ls in the home directory", async () => {
    await runLine("ls", env.ctx);
    expect(env.lines.join("\n")).toContain("hint.txt");
  });

  it("navigates with cd and pwd", async () => {
    await runLine("cd /var/log", env.ctx);
    await runLine("pwd", env.ctx);
    expect(env.lines).toContain("/var/log");
  });

  it("greps the auth.log for failed passwords", async () => {
    await runLine("grep Failed /var/log/auth.log", env.ctx);
    expect(env.lines.some((l) => l.includes("192.168.1.100"))).toBe(true);
  });

  it("greps recursively under a directory with -r, prefixing each hit with its path", async () => {
    await runLine("grep -r Failed /var/log", env.ctx);
    expect(env.lines.some((l) => l.includes("/var/log/auth.log:") && l.includes("192.168.1.100"))).toBe(true);
  });

  it("reports no matches for a recursive grep that finds nothing", async () => {
    await runLine("grep -r nosuchkeywordatall /var/log", env.ctx);
    expect(env.lines.some((l) => l.includes("見つからなかった"))).toBe(true);
  });

  it("completes mission 0 through submit", async () => {
    env.missions.accept("onboarding");
    await runLine("submit letmein123", env.ctx);
    sendReport(env, "onboarding");
    expect(env.missions.missions.find((m) => m.id === "onboarding")?.completed).toBe(true);
  });

  it("rejects the wrong answer for mission 0", async () => {
    env.missions.accept("onboarding");
    await runLine("submit wrongvalue", env.ctx);
    expect(env.missions.missions.find((m) => m.id === "onboarding")?.completed).toBe(false);
  });

  it("connects over ssh to the practice server with the given password", async () => {
    env.pendingAnswers.push("MindTheGap1");
    await runLine("ssh user@10.0.2.50", env.ctx);
    expect(env.session.current.hostname).toBe("harbourside-web");
  });

  it("completes mission 0.5 (filesystem navigation tutorial) through submit", async () => {
    env.missions.accept("oliver-archive-hunt");
    await runLine("submit legacy-admin-2021", env.ctx);
    sendReport(env, "oliver-archive-hunt");
    expect(env.missions.missions.find((m) => m.id === "oliver-archive-hunt")?.completed).toBe(true);
  });

  it("connects to the archive host and finds the keyword via grep -r using the exact hint from the handover note", async () => {
    env.pendingAnswers.push("OldBoxes2021");
    await runLine("ssh user@10.0.2.60", env.ctx);
    expect(env.session.current.hostname).toBe("harbourside-archive");

    // handover-notes.txt が実際に教える検索キーワードは "HANDOVER"(切り詰めた断片ではない)。
    await runLine("grep -r HANDOVER /srv/backups", env.ctx);
    expect(env.lines.some((l) => l.includes("/srv/backups/2021/config/settings.txt:") && l.includes("legacy-admin-2021"))).toBe(true);
  });

  it("completes mission 1 through submit", async () => {
    env.missions.accept("log-analysis");
    await runLine("submit 192.168.1.100", env.ctx);
    sendReport(env, "log-analysis");
    expect(env.missions.missions.find((m) => m.id === "log-analysis")?.completed).toBe(true);
  });

  it("rejects the wrong IP for mission 1", async () => {
    env.missions.accept("log-analysis");
    await runLine("submit 1.2.3.4", env.ctx);
    expect(env.missions.missions.find((m) => m.id === "log-analysis")?.completed).toBe(false);
  });

  it("connects over ssh with the correct password and escalates to root", async () => {
    env.pendingAnswers.push("Summer2024!");
    await runLine("ssh user@10.0.2.15", env.ctx);
    expect(env.session.current.hostname).toBe("target-server");

    await runLine("sudo -l", env.ctx);
    expect(env.lines.some((l) => l.includes("/usr/bin/find"))).toBe(true);

    await runLine("sudo find . -exec /bin/sh \\;", env.ctx);
    expect(env.session.current.isRoot).toBe(true);
    // M06 は report 方式: root 奪取は技術条件達成のみ。完了報告の送信で正式完了。
    expect(env.missions.missions.find((m) => m.id === "privilege-escalation")?.completed).toBe(false);
    expect(env.missions.missions.find((m) => m.id === "privilege-escalation")?.reportReady).toBe(true);
    sendReport(env, "privilege-escalation");
    expect(env.missions.missions.find((m) => m.id === "privilege-escalation")?.completed).toBe(true);
  });

  it("fails ssh with the wrong password", async () => {
    env.pendingAnswers.push("wrong", "wrong", "wrong");
    await runLine("ssh user@10.0.2.15", env.ctx);
    expect(env.session.current.hostname).toBe("kali");
  });

  it("finds the ssh password via hydra", async () => {
    await runLine(
      "hydra -l user -P /usr/share/wordlists/rockyou-mini.txt ssh://10.0.2.15",
      env.ctx,
    );
    expect(env.lines.some((l) => l.includes("password: Summer2024!"))).toBe(true);
  });

  it("netstat が接続中ホストの待ち受けポートを反映する(acme-web は 3306 が見える)", async () => {
    // ローカル(kali)では従来どおり 22/80 のみ。
    await runLine("netstat -tulpn", env.ctx);
    const local = env.lines.join("\n");
    expect(local).toContain("0.0.0.0:22");
    expect(local).toContain("0.0.0.0:80");
    expect(local).not.toContain("0.0.0.0:3306");

    // acme-web(M02 の標的)に入ると 3306 が LISTEN で見える(nmap の結果と矛盾しない)。
    env.session.pushHost({
      hostname: "acme-web",
      user: "user",
      isRoot: false,
      vfs: createInitialFileSystem(),
    });
    env.lines.length = 0;
    await runLine("netstat -tulpn", env.ctx);
    expect(env.lines.join("\n")).toContain("0.0.0.0:3306");
  });
});
