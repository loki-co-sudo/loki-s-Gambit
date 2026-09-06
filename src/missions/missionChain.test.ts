import { describe, expect, it } from "vitest";
import { createInitialFileSystem } from "../fs/world";
import { BankManager } from "./bankManager";
import { ChatManager } from "./chatManager";
import { MissionManager } from "./missionManager";
import { CommandContext, RequestLineOptions } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";
import { GameState, resolveEnding } from "../state/gameState";

/**
 * Phase 5 Step 4 チェックポイントの土台テスト。ブラウザ通しプレイの前に、
 *  (1) 本編スパインを頭から順に完了させると、次のミッションが受信トレイに現れる（詰みなし）
 *  (2) gig 連鎖を全部 `submit` で完遂すると `resolveEnding` が "contractor" を返す
 * をコード側で保証する。ブラウザ実プレイはこれが通っている前提で「実際に画面で見えるか」を確認する。
 */

function createCtx(gameState?: GameState) {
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
    gameState,
    print: (line = "") => lines.push(line),
    printContent: (line = "") => lines.push(line),
    printError: (line: string) => lines.push(line),
    clear: () => (lines.length = 0),
    async requestLine(_p: string, _o?: RequestLineOptions) {
      return "";
    },
  };
  return { ctx, lines, missions, bank, session, gameState };
}

/** `docs/03` Chapter 1〜7 の本編スパイン（`missionGraph.test.ts` の SPINE と同一の並び）。 */
const SPINE = [
  "onboarding",
  "oliver-archive-hunt",
  "defense-tutorial",
  "log-analysis",
  "m02-open-port",
  "m03-first-report",
  "m04-exposed-repo",
  "privilege-escalation",
  "persistence-check",
  "repeat-offender",
  "m08-incident-response",
  "shadow-contact",
  "k02-loki",
  "m10-malware-trace",
  "c02-owen-shaw",
  "m11-cat-and-mouse",
  "k03-old-habits",
  "m12-defense",
  "m13-correlation",
  "k04-the-gambit",
  "m14-web-incident",
  "m15-privilege-ii",
  "m16-forensics",
  "c03-aftermath",
  "c04-temp-alliance",
  "final-showdown",
];

describe("mission chain — Step 4 チェックポイント", () => {
  it("スパインを順に完了させると次のミッションが可視になる（詰みなし）", () => {
    const { missions } = createCtx();
    for (let i = 0; i < SPINE.length; i++) {
      const id = SPINE[i];
      expect(missions.isInboxVisible(id), `${id} が可視になっていない`).toBe(true);
      // 次のスパイン節は、今のを完了させるまで不可視。
      if (i + 1 < SPINE.length) {
        expect(missions.isInboxVisible(SPINE[i + 1]), `${SPINE[i + 1]} が前提未完で可視になっている`).toBe(false);
      }
      missions.markCompleted(id);
    }
  });

  it("gig 連鎖を全部 submit で完遂すると resolveEnding が contractor を返す", async () => {
    const gameState = new GameState();
    const { ctx, missions } = createCtx(gameState);
    // gig 連鎖の前提 `m04-exposed-repo` までを完了扱いにする（本編側）。
    for (const id of ["onboarding", "oliver-archive-hunt", "defense-tutorial", "log-analysis", "m02-open-port", "m03-first-report", "m04-exposed-repo"]) {
      missions.markCompleted(id);
    }
    const gigChain: Array<[string, string]> = [
      ["gig-osint-intake", "RELAY-4471"],
      ["gig-recon-sweep", "/vpn-portal"],
      ["gig-directory-pull", "t.abara"],
      ["gig-vpn-foothold", "10.0.9.0/24"],
      ["gig-config-exfil", "TDS-VAULT-0417"],
      ["gig-agent-install", "AGENT-88F1-SYNC"],
      ["gig-final-handoff", "PKG-7734-COMPLETE"],
    ];
    for (const [id, answer] of gigChain) {
      missions.accept(id);
      await runLine(`submit ${answer}`, ctx);
      expect(missions.missions.find((m) => m.id === id)?.completed, `${id} が完了していない`).toBe(true);
    }
    expect(gameState.data.garethChainStatus).toBe("contractor");
    expect(resolveEnding(gameState)).toBe("contractor");
  });
});
