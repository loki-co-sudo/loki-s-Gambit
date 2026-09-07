import { describe, expect, it, vi } from "vitest";
import { ChatManager, ChatSequenceStep } from "./chatManager";

/** 汎用の会話シーケンス機構(`ChatManager.startSequence` / `advanceSequence` / …)の単体テスト。
 *  Jack after-work 固有の挙動は `jackAfterWork.test.ts` を参照。 */

function makeChat() {
  const chat = new ChatManager();
  // owner が "自分" の発言も出せるよう、可視で空のチャンネルを1つ使う。
  const jack = chat.channels.find((c) => c.id === "jack")!;
  jack.messages.length = 0;
  jack.hasUnread = false;
  return { chat, jack };
}

const npc = (text: string, advance: ChatSequenceStep["advance"] = "tap"): ChatSequenceStep => ({ from: "npc", text, advance });
const self = (text: string, advance: ChatSequenceStep["advance"] = "tap"): ChatSequenceStep => ({ from: "self", text, advance });

describe("ChatManager 会話シーケンス", () => {
  it("startSequence は最初の1拍だけ出し、相手発言に未読を立てる", () => {
    const { chat, jack } = makeChat();
    chat.startSequence("jack", { id: "s1", steps: [npc("A"), self("B"), npc("C")] });
    expect(jack.messages.map((m) => m.text)).toEqual(["A"]);
    expect(jack.hasUnread).toBe(true);
    expect(jack.pendingSequence?.cursor).toBe(1);
    expect(chat.hasAdvanceableSequence("jack")).toBe(true);
  });

  it("advanceSequence は次の1拍を出し、相手発言に未読を立てない", () => {
    const { chat, jack } = makeChat();
    chat.startSequence("jack", { id: "s1", steps: [npc("A"), npc("B"), npc("C")] });
    chat.markRead("jack");
    chat.advanceSequence("jack");
    expect(jack.messages.map((m) => m.text)).toEqual(["A", "B"]);
    expect(jack.hasUnread).toBe(false);
  });

  it("advance:'auto' は続けて出す(タップ不要)", () => {
    const { chat, jack } = makeChat();
    chat.startSequence("jack", { id: "s1", steps: [npc("A", "auto"), npc("B", "auto"), npc("C")] });
    // start で A(auto)→B(auto)→C(tap) まで一気に出る。
    expect(jack.messages.map((m) => m.text)).toEqual(["A", "B", "C"]);
    expect(chat.hasAdvanceableSequence("jack")).toBe(false);
    expect(jack.pendingSequence).toBeUndefined();
  });

  it("全 step を出し切ると pendingSequence は片付く", () => {
    const { chat, jack } = makeChat();
    chat.startSequence("jack", { id: "s1", steps: [npc("A"), npc("B")] });
    chat.advanceSequence("jack");
    expect(jack.messages.map((m) => m.text)).toEqual(["A", "B"]);
    expect(jack.pendingSequence).toBeUndefined();
    // 余分な advance は無害。
    chat.advanceSequence("jack");
    expect(jack.messages.map((m) => m.text)).toEqual(["A", "B"]);
  });

  it("advance:'choice' の step で選択肢を出して止まる。選択待ちの advance は no-op", () => {
    const { chat, jack } = makeChat();
    const steps: ChatSequenceStep[] = [
      npc("A"),
      { from: "npc", text: "B?", advance: "choice", choice: { id: "s1", options: [{ key: "x", label: "X" }, { key: "y", label: "Y" }] } },
      npc("C"),
    ];
    chat.startSequence("jack", { id: "s1", steps });
    chat.advanceSequence("jack"); // → B? + choice
    expect(jack.messages.map((m) => m.text)).toEqual(["A", "B?"]);
    expect(jack.pendingChoice?.options.map((o) => o.key)).toEqual(["x", "y"]);
    expect(chat.hasAdvanceableSequence("jack")).toBe(false);

    // 選択待ちの間はタップで進まない。
    chat.advanceSequence("jack");
    expect(jack.messages.map((m) => m.text)).toEqual(["A", "B?"]);

    // 回答すると自分の発言が入り、続きをタップできる。
    chat.resolveChoice("jack", "y");
    expect(jack.messages.map((m) => m.text)).toEqual(["A", "B?", "Y"]);
    expect(chat.hasAdvanceableSequence("jack")).toBe(true);
    chat.advanceSequence("jack");
    expect(jack.messages.map((m) => m.text)).toEqual(["A", "B?", "Y", "C"]);
    expect(jack.pendingSequence).toBeUndefined();
  });

  it("choice が最後の step で続きが無ければ、回答時に pendingSequence が片付く", () => {
    const { chat, jack } = makeChat();
    chat.startSequence("jack", {
      id: "s1",
      steps: [{ from: "npc", text: "?", advance: "choice", choice: { id: "s1", options: [{ key: "x", label: "X" }] } }],
    });
    expect(jack.pendingChoice).toBeTruthy();
    chat.resolveChoice("jack", "x");
    expect(jack.pendingSequence).toBeUndefined();
    expect(jack.pendingChoice).toBeUndefined();
  });

  it("appendSequenceSteps は進行中シーケンスにだけ足す(選択待ちの続きを積む想定)", () => {
    const { chat, jack } = makeChat();
    chat.appendSequenceSteps("jack", [npc("late")]); // 進行中でない → 無視
    expect(jack.pendingSequence).toBeUndefined();

    // choice で止まっている間に続きを積む(= resolveChoice のリスナーがやること)。
    chat.startSequence("jack", {
      id: "s1",
      steps: [{ from: "npc", text: "?", advance: "choice", choice: { id: "s1", options: [{ key: "x", label: "X" }] } }],
    });
    chat.onChoiceResolved(() => chat.appendSequenceSteps("jack", [npc("B"), npc("C")]));
    chat.resolveChoice("jack", "x");
    chat.advanceSequence("jack");
    chat.advanceSequence("jack");
    expect(jack.messages.map((m) => m.text)).toEqual(["?", "X", "B", "C"]);
    expect(jack.pendingSequence).toBeUndefined();
  });

  it("snapshot / restore はシーケンス途中(cursor + 残り step)をラウンドトリップする", () => {
    const a = makeChat();
    a.chat.startSequence("jack", { id: "s1", steps: [npc("A"), self("B"), npc("C"), npc("D")] });
    a.chat.advanceSequence("jack"); // A, B 表示済み。cursor=2
    const snap = JSON.parse(JSON.stringify(a.chat.snapshot()));

    const b = new ChatManager();
    b.restore(snap);
    const jb = b.channels.find((c) => c.id === "jack")!;
    expect(jb.messages.map((m) => m.text)).toEqual(["A", "B"]);
    expect(jb.pendingSequence?.cursor).toBe(2);
    expect(jb.pendingSequence?.steps.map((s) => s.text)).toEqual(["A", "B", "C", "D"]);

    // 復元後、続きをタップで進められる。
    b.advanceSequence("jack");
    b.advanceSequence("jack");
    expect(jb.messages.map((m) => m.text)).toEqual(["A", "B", "C", "D"]);
    expect(jb.pendingSequence).toBeUndefined();
  });

  it("restore は step を再生せず、コールバックも呼ばない(過去の演出を再発火しない)", () => {
    const a = makeChat();
    a.chat.startSequence("jack", { id: "s1", steps: [npc("A"), npc("B"), npc("C")] });
    a.chat.advanceSequence("jack");
    const snap = JSON.parse(JSON.stringify(a.chat.snapshot()));
    const beforeLen = a.jack.messages.length;

    const b = new ChatManager();
    const listener = vi.fn();
    b.onChoiceResolved(listener);
    b.restore(snap);
    const jb = b.channels.find((c) => c.id === "jack")!;
    expect(jb.messages.length).toBe(beforeLen);
    expect(listener).not.toHaveBeenCalled();
    // 二重 restore でも増えない。
    b.restore(snap);
    expect(jb.messages.length).toBe(beforeLen);
  });

  it("未知チャンネルへの操作は安全に無視される", () => {
    const { chat } = makeChat();
    expect(() => chat.startSequence("nope", { id: "s", steps: [npc("A")] })).not.toThrow();
    expect(() => chat.advanceSequence("nope")).not.toThrow();
    expect(chat.hasAdvanceableSequence("nope")).toBe(false);
  });

  it("step.timestamp があればそのまま使う(無ければ「たった今」)", () => {
    const { chat, jack } = makeChat();
    chat.startSequence("jack", {
      id: "s1",
      steps: [
        { from: "npc", text: "A", advance: "tap", timestamp: "07/10 07:34" },
        { from: "self", text: "B", advance: "tap" },
      ],
    });
    chat.advanceSequence("jack");
    expect(jack.messages.map((m) => m.timestamp)).toEqual(["07/10 07:34", "たった今"]);
  });

  describe("シーケンス競合(未読会話が無言で消えない)", () => {
    it("進行中シーケンスがあるとき startSequence は上書きせず待ち行列へ回す", () => {
      const { chat, jack } = makeChat();
      chat.startSequence("jack", { id: "s1", steps: [npc("A1"), npc("A2")] });
      chat.startSequence("jack", { id: "s2", steps: [npc("B1"), npc("B2")] });
      // s1 が進行中、s2 は queue。
      expect(jack.pendingSequence?.id).toBe("s1");
      expect(jack.sequenceQueue?.map((q) => q.id)).toEqual(["s2"]);

      // s1 を読み切ると s2 が自動で始まる(1拍目が出る)。
      chat.advanceSequence("jack");
      expect(jack.messages.map((m) => m.text)).toEqual(["A1", "A2", "B1"]);
      expect(jack.pendingSequence?.id).toBe("s2");
      expect(jack.sequenceQueue).toBeUndefined();

      chat.advanceSequence("jack");
      expect(jack.messages.map((m) => m.text)).toEqual(["A1", "A2", "B1", "B2"]);
      expect(jack.pendingSequence).toBeUndefined();
    });

    it("choice 待ちの間に来たシーケンスも queue され、回答後に流れる", () => {
      const { chat, jack } = makeChat();
      chat.startSequence("jack", {
        id: "s1",
        steps: [{ from: "npc", text: "?", advance: "choice", choice: { id: "s1", options: [{ key: "x", label: "X" }] } }],
      });
      chat.startSequence("jack", { id: "s2", steps: [npc("B1")] });
      expect(jack.sequenceQueue?.map((q) => q.id)).toEqual(["s2"]);
      chat.resolveChoice("jack", "x");
      // s1 終了 → s2 promote。
      expect(jack.messages.map((m) => m.text)).toEqual(["?", "X", "B1"]);
      expect(jack.pendingSequence).toBeUndefined();
    });

    it("待ち行列も snapshot / restore でラウンドトリップする", () => {
      const a = makeChat();
      a.chat.startSequence("jack", { id: "s1", steps: [npc("A1"), npc("A2")] });
      a.chat.startSequence("jack", { id: "s2", steps: [npc("B1")] });
      const snap = JSON.parse(JSON.stringify(a.chat.snapshot()));

      const b = new ChatManager();
      b.restore(snap);
      const jb = b.channels.find((c) => c.id === "jack")!;
      expect(jb.pendingSequence?.id).toBe("s1");
      expect(jb.sequenceQueue?.map((q) => q.id)).toEqual(["s2"]);
      // 復元後も順に流せる。
      b.advanceSequence("jack");
      b.advanceSequence("jack");
      expect(jb.messages.map((m) => m.text)).toEqual(["A1", "A2", "B1"]);
    });
  });
});
