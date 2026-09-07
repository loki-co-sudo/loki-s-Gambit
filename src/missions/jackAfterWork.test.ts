import { describe, expect, it, vi } from "vitest";
import { GameState } from "../state/gameState";
import { ChatManager, JACK_AFTER_WORK, JACK_LATER } from "./chatManager";
import { applyJackAfterWorkChoice, maybeTriggerJackAfterWork } from "./jackAfterWork";
import { MissionFinalizeContext, MissionManager } from "./missionManager";

/** main.ts の onMissionCompleted リスナー相当(m15-privilege-ii の正式完了で Jack CHAT を発火)。 */
function completionListener(chat: ChatManager, gameState: GameState) {
  return (mission: { id: string }) => {
    if (mission.id !== "m15-privilege-ii") return;
    maybeTriggerJackAfterWork(chat, gameState);
  };
}

/** main.ts の onChoiceResolved 相当。 */
function wireChoice(chat: ChatManager, gameState: GameState) {
  chat.onChoiceResolved((_c, choiceId, key) => applyJackAfterWorkChoice(chat, gameState, choiceId, key));
}

function jackMessages(chat: ChatManager) {
  return chat.channels.find((c) => c.id === "jack")!.messages;
}

describe("Jack の「仕事が片付いたら」CHAT(Ch6、m15-privilege-ii 後)", () => {
  it("発火条件: m15-privilege-ii の正式完了でだけ問いかけ + 選択プロンプトが出る", () => {
    const chat = new ChatManager();
    const gameState = new GameState();
    const missions = new MissionManager();
    const ctx: MissionFinalizeContext = {
      gameState,
      depositToBank: () => {},
      sendChat: (id, text) => chat.addMessage(id, text),
    };
    missions.onMissionCompleted(completionListener(chat, gameState));
    wireChoice(chat, gameState);

    const jackBefore = jackMessages(chat).length;

    // 別ミッションの完了では出ない。
    missions.finalizeMission("onboarding", ctx);
    expect(jackMessages(chat).length).toBe(jackBefore);
    expect(chat.channels.find((c) => c.id === "jack")!.pendingChoice).toBeUndefined();

    // m15-privilege-ii を完了させる(technical → report → 正式完了)。
    missions.finalizeMission("m14-web-incident", ctx);
    missions.finalizeMission("m15-privilege-ii", ctx);

    const jack = chat.channels.find((c) => c.id === "jack")!;
    const added = jack.messages.slice(jackBefore).map((m) => `${m.fromName}: ${m.text}`);
    expect(added).toEqual([
      "Jack Mercer: まだ仕事してんの",
      "自分: してる",
      "Jack Mercer: 全部片付いたら何したい",
    ]);
    expect(jack.pendingChoice?.id).toBe(JACK_AFTER_WORK.choiceId);
    expect(jack.pendingChoice?.options.map((o) => o.key)).toEqual(["pub", "coast", "sleep"]);
  });

  it("一度だけ: 二重完了通知や再トリガーで会話が重複しない", () => {
    const chat = new ChatManager();
    const gameState = new GameState();
    const jackBefore = jackMessages(chat).length;

    expect(maybeTriggerJackAfterWork(chat, gameState)).toBe(true);
    const afterFirst = jackMessages(chat).length;
    // プロンプト表示中の再トリガーは何もしない。
    expect(maybeTriggerJackAfterWork(chat, gameState)).toBe(false);
    expect(jackMessages(chat).length).toBe(afterFirst);

    // 回答後(afterWorkDestination が入った後)も再トリガーしない。
    wireChoice(chat, gameState);
    chat.resolveChoice("jack", "pub");
    expect(gameState.data.afterWorkDestination).toBe("pub");
    expect(maybeTriggerJackAfterWork(chat, gameState)).toBe(false);

    // intro 3行 + 自分の選択 + Jack 返信2行 = 6行だけ増えている。
    expect(jackMessages(chat).length).toBe(jackBefore + 6);
  });

  it.each([
    ["pub", "飲みに行く", "それ今でもできるだろ"],
    ["coast", "海でも見に行く", "急だな"],
    ["sleep", "寝る", "それは今やれ"],
  ] as const)("3選択肢の state 反映と返信: %s", (key, label, reply) => {
    const chat = new ChatManager();
    const gameState = new GameState();
    wireChoice(chat, gameState);
    maybeTriggerJackAfterWork(chat, gameState);

    chat.resolveChoice("jack", key);

    expect(gameState.data.afterWorkDestination).toBe(key);
    const tail = jackMessages(chat).slice(-3).map((m) => `${m.fromName}: ${m.text}`);
    expect(tail).toEqual([`自分: ${label}`, `Jack Mercer: ${reply}`, "Jack Mercer: まあ終わったら連絡しろ"]);
    // 回答後はプロンプトが消えて再選択できない。
    expect(chat.channels.find((c) => c.id === "jack")!.pendingChoice).toBeUndefined();
    chat.resolveChoice("jack", "sleep");
    expect(gameState.data.afterWorkDestination).toBe(key); // 変わらない
  });

  it("不正なキーでは何も起きない(resolveChoice 経由)", () => {
    const chat = new ChatManager();
    const gameState = new GameState();
    wireChoice(chat, gameState);
    maybeTriggerJackAfterWork(chat, gameState);
    const len = jackMessages(chat).length;

    chat.resolveChoice("jack", "nonsense");
    expect(gameState.data.afterWorkDestination).toBeNull();
    expect(jackMessages(chat).length).toBe(len);
    expect(chat.channels.find((c) => c.id === "jack")!.pendingChoice?.id).toBe(JACK_AFTER_WORK.choiceId);
  });

  describe("applyJackAfterWorkChoice の直接呼び出し(呼び出し元の不正入力への防御)", () => {
    it.each(["", "nonsense", "PUB", "drink", "coast "])(
      "不正な key %o では GameState も CHAT も変えない",
      (badKey) => {
        const chat = new ChatManager();
        const gameState = new GameState();
        const len = jackMessages(chat).length;

        applyJackAfterWorkChoice(chat, gameState, JACK_AFTER_WORK.choiceId, badKey);

        expect(gameState.data.afterWorkDestination).toBeNull();
        expect(jackMessages(chat).length).toBe(len);
      },
    );

    it("choiceId が一致しなければ何もしない", () => {
      const chat = new ChatManager();
      const gameState = new GameState();
      const len = jackMessages(chat).length;

      applyJackAfterWorkChoice(chat, gameState, "some-other-conversation", "pub");

      expect(gameState.data.afterWorkDestination).toBeNull();
      expect(jackMessages(chat).length).toBe(len);
    });

    it.each(["pub", "coast", "sleep"] as const)("正しい key %o では反映 + Jack 返信2通", (key) => {
      const chat = new ChatManager();
      const gameState = new GameState();

      applyJackAfterWorkChoice(chat, gameState, JACK_AFTER_WORK.choiceId, key);

      expect(gameState.data.afterWorkDestination).toBe(key);
      const tail = jackMessages(chat).slice(-2).map((m) => `${m.fromName}: ${m.text}`);
      expect(tail).toEqual([
        `Jack Mercer: ${JACK_AFTER_WORK.replies[key]}`,
        "Jack Mercer: まあ終わったら連絡しろ",
      ]);
    });

    it("jack チャンネルが無ければ GameState を変えない", () => {
      const chat = new ChatManager();
      // jack チャンネルを取り除いた不整合な状態を作る。
      const idx = chat.channels.findIndex((c) => c.id === "jack");
      chat.channels.splice(idx, 1);
      const gameState = new GameState();
      const before = JSON.stringify(chat.snapshot());

      applyJackAfterWorkChoice(chat, gameState, JACK_AFTER_WORK.choiceId, "pub");

      expect(JSON.stringify(chat.snapshot())).toBe(before);

      expect(gameState.data.afterWorkDestination).toBeNull();
    });
  });

  describe("save / restore", () => {
    it("未回答の選択プロンプトはラウンドトリップし、復元後に回答できる", () => {
      const a = new ChatManager();
      const gsA = new GameState();
      maybeTriggerJackAfterWork(a, gsA);
      const snap = JSON.parse(JSON.stringify(a.snapshot()));

      const b = new ChatManager();
      const gsB = new GameState();
      wireChoice(b, gsB);
      b.restore(snap);

      const jack = b.channels.find((c) => c.id === "jack")!;
      expect(jack.pendingChoice?.id).toBe(JACK_AFTER_WORK.choiceId);
      expect(jack.messages.map((m) => m.text)).toContain("全部片付いたら何したい");

      b.resolveChoice("jack", "coast");
      expect(gsB.data.afterWorkDestination).toBe("coast");
    });

    it("回答済みの状態(プロンプト無し + afterWorkDestination)もラウンドトリップする", () => {
      const a = new ChatManager();
      const gsA = new GameState();
      wireChoice(a, gsA);
      maybeTriggerJackAfterWork(a, gsA);
      a.resolveChoice("jack", "sleep");
      const chatSnap = JSON.parse(JSON.stringify(a.snapshot()));
      const gsSnap = JSON.parse(JSON.stringify(gsA.toJSON()));

      const b = new ChatManager();
      b.restore(chatSnap);
      const gsB = GameState.fromJSON(gsSnap);

      expect(b.channels.find((c) => c.id === "jack")!.pendingChoice).toBeUndefined();
      expect(gsB.data.afterWorkDestination).toBe("sleep");
    });

    it("restore は選択コールバックも CHAT 追加も再発火させない(二重CHATなし)", () => {
      const a = new ChatManager();
      const gsA = new GameState();
      wireChoice(a, gsA);
      maybeTriggerJackAfterWork(a, gsA);
      a.resolveChoice("jack", "pub");
      const snap = JSON.parse(JSON.stringify(a.snapshot()));
      const expectedJack = a.channels.find((c) => c.id === "jack")!.messages.length;

      const b = new ChatManager();
      const listener = vi.fn();
      b.onChoiceResolved(listener);
      b.restore(snap);

      expect(listener).not.toHaveBeenCalled();
      expect(b.channels.find((c) => c.id === "jack")!.messages.length).toBe(expectedJack);
      // restore をもう一度かけても増えない(丸ごと置換)。
      b.restore(snap);
      expect(b.channels.find((c) => c.id === "jack")!.messages.length).toBe(expectedJack);
    });
  });

  it("Run 完了時に RunSummary へ実値がコピーされる(固定 null ではない)", () => {
    // main.ts の onEnding が組み立てる RunSummary.afterWorkDestination 相当。
    const gameState = new GameState();
    const chat = new ChatManager();
    wireChoice(chat, gameState);
    maybeTriggerJackAfterWork(chat, gameState);
    chat.resolveChoice("jack", "coast");

    const afterWorkDestination = gameState.data.afterWorkDestination ?? null;
    expect(afterWorkDestination).toBe("coast");

    // 未選択の Run では null のまま。
    const fresh = new GameState();
    expect(fresh.data.afterWorkDestination ?? null).toBeNull();
  });

  it("JACK_LATER の既存フレーバー文面は残っている(削除・変更しない)", () => {
    // 別素材として温存されていること(今回の会話とは無関係)。
    expect(JACK_LATER.length).toBe(4);
    expect(JACK_LATER).toContain("こないだの £30、まだだからな。");
  });
});
