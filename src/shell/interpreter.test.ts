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

  it("completes mission 0 through submit", async () => {
    env.missions.accept("onboarding");
    await runLine("submit letmein123", env.ctx);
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
    expect(env.session.current.hostname).toBe("oliver-test");
  });

  it("completes mission 1 through submit", async () => {
    env.missions.accept("log-analysis");
    await runLine("submit 192.168.1.100", env.ctx);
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
});
