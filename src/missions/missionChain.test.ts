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
 *  (2) Ch2 の Gareth 案件(g01〜g04)を全部 `submit` で完遂しても、`resolveEnding` は
 *      "normal" のまま(CONTRACTOR lock は Ch7 の正式 G_KEY だけ、docs/16 ルート安全柵)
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

  it("Ch2 の Gareth 案件(g01〜g04)を全部 submit しても contractor には lock しない(active 止まり)", async () => {
    // 監修方針(docs/16「ルート安全柵」/ roadmap §1.5): CONTRACTOR lock は Ch7 の正式な
    // G_KEY final offer を経たときだけ。Ch2 の g01〜g04 完遂は garethChainStatus を
    // active に進めるだけで、resolveEnding は normal のまま。
    const gameState = new GameState();
    const { ctx, missions } = createCtx(gameState);
    // Gareth 案件の前提 `m04-exposed-repo` までを完了扱いにする（本編側）。
    for (const id of ["onboarding", "oliver-archive-hunt", "defense-tutorial", "log-analysis", "m02-open-port", "m03-first-report", "m04-exposed-repo"]) {
      missions.markCompleted(id);
    }
    const gigChain: Array<[string, string]> = [
      ["g01-easy-money", "RELAY-4471"],
      ["g02-recon", "/vpn-portal"],
      ["g03-directory", "t.abara"],
      ["g04-foothold", "10.0.9.0/24"],
    ];
    const finCtx = {
      gameState,
      depositToBank: (label: string, amount: number) => ctx.bank.deposit(label, amount),
      sendChat: (channelId: string, text: string) => ctx.chat.addMessage(channelId, text),
    };
    for (const [id, answer] of gigChain) {
      missions.accept(id);
      await runLine(`submit ${answer}`, ctx);
      // Gareth 案件も report 方式: submit では reportReady まで。完了報告の送信で正式完了 +
      // recordGarethCompletion(onCorrect)が走る。
      expect(missions.missions.find((m) => m.id === id)?.reportReady, `${id} が reportReady でない`).toBe(true);
      missions.finalizeMission(id, finCtx);
      expect(missions.missions.find((m) => m.id === id)?.completed, `${id} が完了していない`).toBe(true);
    }
    expect(gameState.data.garethChainStatus).toBe("active");
    expect(resolveEnding(gameState)).toBe("normal");
  });
});
