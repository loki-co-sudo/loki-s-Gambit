import { describe, expect, it } from "vitest";
import { ChatManager, JACK_OPENING } from "./chatManager";

/** ゲーム開始時の Jack との朝の会話(会話シーケンス化、`docs/15` §追加タスク Priority 1)。 */

const OPENING_TEXTS = [
  "起きてる?",
  "起きた",
  "今日じゃなかった?",
  "なにが",
  "仕事",
  "あ",
  "お前ほんとに大丈夫?",
];

function jack(chat: ChatManager) {
  return chat.channels.find((c) => c.id === "jack")!;
}
function tapAll(chat: ChatManager) {
  let n = 0;
  while (chat.hasAdvanceableSequence("jack") && n++ < 30) chat.advanceSequence("jack");
}

describe("Jack Opening シーケンス", () => {
  it("確定稿と一字一句一致(タイムスタンプも)", () => {
    expect(JACK_OPENING.id).toBe("jack-opening");
    expect(JACK_OPENING.steps.map((s) => s.text)).toEqual(OPENING_TEXTS);
    expect(JACK_OPENING.steps.map((s) => s.from)).toEqual(["npc", "self", "npc", "self", "npc", "self", "npc"]);
    expect(JACK_OPENING.steps.every((s) => s.advance === "tap")).toBe(true);
    expect(JACK_OPENING.steps.map((s) => s.timestamp)).toEqual([
      "07/10 07:34",
      "07/10 07:34",
      "07/10 07:35",
      "07/10 07:35",
      "07/10 07:35",
      "07/10 07:36",
      "07/10 07:36",
    ]);
  });

  it("bare ChatManager では jack は空・未読なし(履歴に直書きしない)", () => {
    const j = jack(new ChatManager());
    expect(j.messages).toHaveLength(0);
    expect(j.hasUnread).toBe(false);
    expect(j.pendingSequence).toBeUndefined();
  });

  it("NEW GAME 相当: startSequence で最初の1通 + 未読、タップで最後まで", () => {
    const chat = new ChatManager();
    chat.startSequence("jack", JACK_OPENING); // main.ts の NEW GAME 分岐相当
    const j = jack(chat);
    expect(j.messages.map((m) => m.text)).toEqual(["起きてる?"]);
    expect(j.hasUnread).toBe(true);
    expect(j.messages[0].timestamp).toBe("07/10 07:34");

    // プレイヤーが開く → 既読 → タップで進める(進行中の相手発言は未読を立てない)。
    chat.markRead("jack");
    tapAll(chat);
    expect(j.messages.map((m) => m.text)).toEqual(OPENING_TEXTS);
    expect(j.messages.map((m) => m.fromName)).toEqual([
      "Jack Mercer",
      "自分",
      "Jack Mercer",
      "自分",
      "Jack Mercer",
      "自分",
      "Jack Mercer",
    ]);
    expect(j.hasUnread).toBe(false);
    expect(j.pendingSequence).toBeUndefined();
  });

  it("途中 save → restore で、最初の N 通を再発火させず続きから", () => {
    const a = new ChatManager();
    a.startSequence("jack", JACK_OPENING);
    a.advanceSequence("jack"); // 起きた
    a.advanceSequence("jack"); // 今日じゃなかった?
    const snap = JSON.parse(JSON.stringify(a.snapshot()));
    expect(jack(a).messages.map((m) => m.text)).toEqual(["起きてる?", "起きた", "今日じゃなかった?"]);

    const b = new ChatManager();
    b.restore(snap);
    const jb = jack(b);
    // 既表示3通のまま、再発火なし。
    expect(jb.messages.map((m) => m.text)).toEqual(["起きてる?", "起きた", "今日じゃなかった?"]);
    expect(jb.pendingSequence?.cursor).toBe(3);
    // 次のタップで「なにが」。
    b.advanceSequence("jack");
    expect(jb.messages.map((m) => m.text).at(-1)).toBe("なにが");
  });

  it("既存 save(Jack 7通すべて保存済み・pendingSequence 無し)は再シーケンス化しない", () => {
    // 旧仕様のセーブ相当: jack に7通の履歴、pendingSequence フィールドなし。
    const legacySnap = new ChatManager().snapshot().map((c) =>
      c.id === "jack"
        ? {
            ...c,
            messages: OPENING_TEXTS.map((text, i) => ({
              fromName: i % 2 === 0 ? "Jack Mercer" : "自分",
              text,
              timestamp: "07/10 07:34",
            })),
            hasUnread: false,
            // pendingSequence を敢えて外す(古い blob には存在しない)
            pendingSequence: undefined,
          }
        : c,
    );

    const b = new ChatManager();
    b.restore(legacySnap);
    const jb = jack(b);
    expect(jb.messages.map((m) => m.text)).toEqual(OPENING_TEXTS);
    expect(jb.pendingSequence).toBeUndefined();
    expect(b.hasAdvanceableSequence("jack")).toBe(false);
  });
});
