import { describe, expect, it, vi } from "vitest";
import { GameState } from "../state/gameState";
import { ChatManager, JACK_AFTER_WORK, JACK_LATER } from "./chatManager";
import { applyJackAfterWorkChoice, maybeTriggerJackAfterWork } from "./jackAfterWork";
import { MissionFinalizeContext, MissionManager } from "./missionManager";

/** main.ts の onMissionCompleted リスナー相当(m15-privilege-ii の正式完了で Jack CHAT を開始)。 */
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

function jackChannel(chat: ChatManager) {
  return chat.channels.find((c) => c.id === "jack")!;
}
function jackMessages(chat: ChatManager) {
  return jackChannel(chat).messages;
}
function jackLines(chat: ChatManager) {
  return jackMessages(chat).map((m) => `${m.fromName}: ${m.text}`);
}

/** プレイヤーが会話欄をタップして進める操作の連打(選択待ち or シーケンス終了で止まる)。 */
function tapThrough(chat: ChatManager, channelId = "jack", max = 30): void {
  let n = 0;
  while (chat.hasAdvanceableSequence(channelId) && n < max) {
    chat.advanceSequence(channelId);
    n += 1;
  }
}

describe("Jack の「仕事が片付いたら」CHAT(Ch6、m15-privilege-ii 後、VN シーケンス)", () => {
  it("発火条件: m15-privilege-ii の正式完了でだけシーケンスが始まる", () => {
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

    const before = jackMessages(chat).length;

    // 別ミッションの完了では出ない。
    missions.finalizeMission("onboarding", ctx);
    expect(jackMessages(chat).length).toBe(before);
    expect(jackChannel(chat).pendingSequence).toBeUndefined();

    // m15-privilege-ii を完了させる。
    missions.finalizeMission("m14-web-incident", ctx);
    missions.finalizeMission("m15-privilege-ii", ctx);

    // 開始時点では最初の1拍だけ(未読が立つ)。選択肢はまだ出ない。
    expect(jackLines(chat).slice(before)).toEqual(["Jack Mercer: まだ仕事してんの"]);
    expect(jackChannel(chat).hasUnread).toBe(true);
    expect(jackChannel(chat).pendingChoice).toBeUndefined();
    expect(jackChannel(chat).pendingSequence?.id).toBe(JACK_AFTER_WORK.choiceId);
  });

  it("タップで1拍ずつ進み、最後の問いかけで選択肢が出る", () => {
    const chat = new ChatManager();
    const gameState = new GameState();
    const before = jackMessages(chat).length;
    wireChoice(chat, gameState);
    maybeTriggerJackAfterWork(chat, gameState);

    chat.advanceSequence("jack"); // → してる
    expect(jackLines(chat).slice(before)).toEqual(["Jack Mercer: まだ仕事してんの", "自分: してる"]);
    expect(jackChannel(chat).pendingChoice).toBeUndefined();

    chat.advanceSequence("jack"); // → 全部片付いたら何したい + 選択肢
    expect(jackLines(chat).slice(before)).toEqual([
      "Jack Mercer: まだ仕事してんの",
      "自分: してる",
      "Jack Mercer: 全部片付いたら何したい",
    ]);
    expect(jackChannel(chat).pendingChoice?.options.map((o) => o.key)).toEqual(["pub", "coast", "sleep"]);
    // 選択待ちの間は advanceSequence は何もしない。
    chat.advanceSequence("jack");
    expect(jackLines(chat).slice(before)).toHaveLength(3);
  });

  it("進行中の相手発言は未読を立てない(タップ時)", () => {
    const chat = new ChatManager();
    const gameState = new GameState();
    maybeTriggerJackAfterWork(chat, gameState);
    chat.markRead("jack"); // プレイヤーが開いた
    chat.advanceSequence("jack"); // 自分の発言
    chat.advanceSequence("jack"); // Jack の発言(見ている最中)
    expect(jackChannel(chat).hasUnread).toBe(false);
  });

  it("一度だけ: 進行中 / 完了後の再トリガーは何もしない", () => {
    const chat = new ChatManager();
    const gameState = new GameState();
    const before = jackMessages(chat).length;
    wireChoice(chat, gameState);

    expect(maybeTriggerJackAfterWork(chat, gameState)).toBe(true);
    // シーケンス進行中の再トリガーは false。
    expect(maybeTriggerJackAfterWork(chat, gameState)).toBe(false);

    tapThrough(chat); // 選択肢まで進める
    chat.resolveChoice("jack", "pub");
    tapThrough(chat); // 返信2通を読む

    expect(gameState.data.afterWorkDestination).toBe("pub");
    // 回答後も再トリガーしない。
    expect(maybeTriggerJackAfterWork(chat, gameState)).toBe(false);

    // intro 3行 + 自分の選択 + Jack 返信2行 = 6行。
    expect(jackLines(chat).slice(before)).toEqual([
      "Jack Mercer: まだ仕事してんの",
      "自分: してる",
      "Jack Mercer: 全部片付いたら何したい",
      "自分: 飲みに行く",
      "Jack Mercer: それ今でもできるだろ",
      "Jack Mercer: まあ終わったら連絡しろ",
    ]);
    expect(jackChannel(chat).pendingSequence).toBeUndefined();
    expect(jackChannel(chat).pendingChoice).toBeUndefined();
  });

  it.each([
    ["pub", "飲みに行く", "それ今でもできるだろ"],
    ["coast", "海でも見に行く", "急だな"],
    ["sleep", "寝る", "それは今やれ"],
  ] as const)("3選択肢の state 反映と返信(タップ通し): %s", (key, label, reply) => {
    const chat = new ChatManager();
    const gameState = new GameState();
    wireChoice(chat, gameState);
    maybeTriggerJackAfterWork(chat, gameState);
    tapThrough(chat);

    chat.resolveChoice("jack", key);
    tapThrough(chat);

    expect(gameState.data.afterWorkDestination).toBe(key);
    expect(jackLines(chat).slice(-3)).toEqual([
      `自分: ${label}`,
      `Jack Mercer: ${reply}`,
      "Jack Mercer: まあ終わったら連絡しろ",
    ]);
    // 再選択できない。
    expect(jackChannel(chat).pendingChoice).toBeUndefined();
    chat.resolveChoice("jack", "sleep");
    expect(gameState.data.afterWorkDestination).toBe(key);
  });

  it("不正なキーでは何も起きない(resolveChoice 経由)", () => {
    const chat = new ChatManager();
    const gameState = new GameState();
    wireChoice(chat, gameState);
    maybeTriggerJackAfterWork(chat, gameState);
    tapThrough(chat);
    const len = jackMessages(chat).length;

    chat.resolveChoice("jack", "nonsense");
    expect(gameState.data.afterWorkDestination).toBeNull();
    expect(jackMessages(chat).length).toBe(len);
    expect(jackChannel(chat).pendingChoice?.id).toBe(JACK_AFTER_WORK.choiceId);
  });

  describe("applyJackAfterWorkChoice の直接呼び出し(呼び出し元の不正入力への防御)", () => {
    /** 直接呼び出しテスト用に、選択待ちまで進んだシーケンスを用意する。 */
    function primed() {
      const chat = new ChatManager();
      const gameState = new GameState();
      maybeTriggerJackAfterWork(chat, gameState);
      tapThrough(chat); // pendingChoice まで
      return { chat, gameState };
    }

    it.each(["", "nonsense", "PUB", "drink", "coast "])(
      "不正な key %o では GameState も CHAT も変えない",
      (badKey) => {
        const { chat, gameState } = primed();
        const len = jackMessages(chat).length;

        applyJackAfterWorkChoice(chat, gameState, JACK_AFTER_WORK.choiceId, badKey);

        expect(gameState.data.afterWorkDestination).toBeNull();
        expect(jackMessages(chat).length).toBe(len);
      },
    );

    it("choiceId が一致しなければ何もしない", () => {
      const { chat, gameState } = primed();
      const len = jackMessages(chat).length;

      applyJackAfterWorkChoice(chat, gameState, "some-other-conversation", "pub");

      expect(gameState.data.afterWorkDestination).toBeNull();
      expect(jackMessages(chat).length).toBe(len);
    });

    it.each(["pub", "coast", "sleep"] as const)("正しい key %o で反映 + 返信2通をシーケンスへ追記", (key) => {
      const { chat, gameState } = primed();
      // pendingChoice を解除しつつ副作用を適用(main.ts の onChoiceResolved 相当)。
      chat.onChoiceResolved((_c, choiceId, k) => applyJackAfterWorkChoice(chat, gameState, choiceId, k));
      chat.resolveChoice("jack", key);
      tapThrough(chat);

      expect(gameState.data.afterWorkDestination).toBe(key);
      expect(jackLines(chat).slice(-2)).toEqual([
        `Jack Mercer: ${JACK_AFTER_WORK.replies[key]}`,
        "Jack Mercer: まあ終わったら連絡しろ",
      ]);
    });

    it("jack チャンネルが無ければ GameState を変えない", () => {
      const chat = new ChatManager();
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
    it("シーケンス途中(未回答プロンプト)をラウンドトリップし、復元後に回答できる", () => {
      const a = new ChatManager();
      const gsA = new GameState();
      maybeTriggerJackAfterWork(a, gsA);
      tapThrough(a); // 選択肢まで
      const snap = JSON.parse(JSON.stringify(a.snapshot()));

      const b = new ChatManager();
      const gsB = new GameState();
      wireChoice(b, gsB);
      b.restore(snap);

      const jack = b.channels.find((c) => c.id === "jack")!;
      expect(jack.pendingChoice?.id).toBe(JACK_AFTER_WORK.choiceId);
      expect(jack.pendingSequence?.id).toBe(JACK_AFTER_WORK.choiceId);
      expect(jack.messages.map((m) => m.text)).toContain("全部片付いたら何したい");

      b.resolveChoice("jack", "coast");
      tapThrough(b);
      expect(gsB.data.afterWorkDestination).toBe("coast");
      expect(jackLines(b).slice(-2)).toEqual(["Jack Mercer: 急だな", "Jack Mercer: まあ終わったら連絡しろ"]);
    });

    it("シーケンス途中(タップ1回だけ進めた状態)の cursor と残り step が復元される", () => {
      const a = new ChatManager();
      const gsA = new GameState();
      maybeTriggerJackAfterWork(a, gsA);
      a.advanceSequence("jack"); // 「してる」まで
      const snap = JSON.parse(JSON.stringify(a.snapshot()));

      const b = new ChatManager();
      b.restore(snap);
      const jb = b.channels.find((c) => c.id === "jack")!;
      // 表示済みは2拍、残り step と cursor がそのまま。
      expect(jb.messages.map((m) => m.text)).toEqual(["まだ仕事してんの", "してる"]);
      expect(jb.pendingSequence?.cursor).toBe(2);
      expect(jb.pendingSequence?.steps.map((s) => s.text)).toEqual([
        "まだ仕事してんの",
        "してる",
        "全部片付いたら何したい",
      ]);
      // 続きをタップできる。
      wireChoice(b, new GameState());
      tapThrough(b);
      expect(jb.pendingChoice?.id).toBe(JACK_AFTER_WORK.choiceId);
    });

    it("回答済みの状態(シーケンス無し + afterWorkDestination)もラウンドトリップする", () => {
      const a = new ChatManager();
      const gsA = new GameState();
      wireChoice(a, gsA);
      maybeTriggerJackAfterWork(a, gsA);
      tapThrough(a);
      a.resolveChoice("jack", "sleep");
      tapThrough(a);
      const chatSnap = JSON.parse(JSON.stringify(a.snapshot()));
      const gsSnap = JSON.parse(JSON.stringify(gsA.toJSON()));

      const b = new ChatManager();
      b.restore(chatSnap);
      const gsB = GameState.fromJSON(gsSnap);

      const jack = b.channels.find((c) => c.id === "jack")!;
      expect(jack.pendingChoice).toBeUndefined();
      expect(jack.pendingSequence).toBeUndefined();
      expect(gsB.data.afterWorkDestination).toBe("sleep");
    });

    it("restore は選択コールバックも会話進行も再発火させない(二重CHATなし)", () => {
      const a = new ChatManager();
      const gsA = new GameState();
      wireChoice(a, gsA);
      maybeTriggerJackAfterWork(a, gsA);
      tapThrough(a);
      a.resolveChoice("jack", "pub");
      tapThrough(a);
      const snap = JSON.parse(JSON.stringify(a.snapshot()));
      const expectedJack = a.channels.find((c) => c.id === "jack")!.messages.length;

      const b = new ChatManager();
      const listener = vi.fn();
      b.onChoiceResolved(listener);
      b.restore(snap);

      expect(listener).not.toHaveBeenCalled();
      expect(b.channels.find((c) => c.id === "jack")!.messages.length).toBe(expectedJack);
      b.restore(snap);
      expect(b.channels.find((c) => c.id === "jack")!.messages.length).toBe(expectedJack);
    });
  });

  it("Run 完了時に RunSummary へ実値がコピーされる(固定 null ではない)", () => {
    const gameState = new GameState();
    const chat = new ChatManager();
    wireChoice(chat, gameState);
    maybeTriggerJackAfterWork(chat, gameState);
    tapThrough(chat);
    chat.resolveChoice("jack", "coast");

    expect(gameState.data.afterWorkDestination ?? null).toBe("coast");
    expect(new GameState().data.afterWorkDestination ?? null).toBeNull();
  });

  it("JACK_LATER の既存フレーバー文面は残っている(削除・変更しない)", () => {
    expect(JACK_LATER.length).toBe(4);
    expect(JACK_LATER).toContain("こないだの £30、まだだからな。");
  });
});
