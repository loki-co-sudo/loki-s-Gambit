import { AfterWorkDestination, GameState } from "../state/gameState";
import { ChatManager, ChatSequenceStep, JACK_AFTER_WORK } from "./chatManager";

/**
 * Ch6・m15-privilege-ii の正式完了で一度だけ発火する Jack との日常 CHAT(`docs/14` Jack 1.10 / 1.11)。
 * 汎用の CHAT 会話シーケンス機構(`ChatManager` の `startSequence` / `pendingChoice` / `resolveChoice`)へ、
 * この会話固有の文面と副作用だけを繋ぐグルー。文面は `JACK_AFTER_WORK`(確定稿)を正とする。
 */

/** after-work の会話がすでに CHAT のどこか(進行中 / 選択待ち / 待ち行列)に居るか。 */
function afterWorkInFlight(jack: { pendingChoice?: { id: string }; pendingSequence?: { id: string }; sequenceQueue?: { id: string }[] }): boolean {
  const isAW = (x?: { id: string }) => x?.id === JACK_AFTER_WORK.choiceId;
  return isAW(jack.pendingChoice) || isAW(jack.pendingSequence) || (jack.sequenceQueue ?? []).some(isAW);
}

/**
 * 条件を満たしていれば Jack の会話シーケンス(問いかけ → 選択)を開始する。実際に開始したら true。
 * すでに選択済み(`afterWorkDestination != null`)、または after-work の会話がすでに CHAT に
 * 存在するなら何もしない = 二度は発火しない。別の会話(opening 等)が進行中の場合は
 * `startSequence` が待ち行列へ回すので、ここでは弾かない。復元では `restoreRunState` が
 * `notifyCompleted` を通らないため、そもそもこの関数は呼ばれない。
 */
export function maybeTriggerJackAfterWork(chat: ChatManager, gameState: GameState): boolean {
  if (gameState.data.afterWorkDestination != null) return false;
  const jack = chat.channels.find((c) => c.id === "jack");
  if (!jack || afterWorkInFlight(jack)) return false;

  const steps: ChatSequenceStep[] = JACK_AFTER_WORK.intro.map((line, i) => {
    const from = line.from === "self" ? ("self" as const) : ("npc" as const);
    // 最後の問いかけ(「全部片付いたら何したい」)で選択肢を出す。それ以外は画面タップで進む。
    if (i === JACK_AFTER_WORK.intro.length - 1) {
      return {
        from,
        text: line.text,
        advance: "choice" as const,
        choice: {
          id: JACK_AFTER_WORK.choiceId,
          options: JACK_AFTER_WORK.options.map((o) => ({ ...o })),
        },
      };
    }
    return { from, text: line.text, advance: "tap" as const };
  });

  chat.startSequence("jack", { id: JACK_AFTER_WORK.choiceId, steps });
  return true;
}

/** この会話で受け付ける選択キー(= 確定稿の選択肢 key。`afterWorkDestination` の実値と一致)。
 *  型注釈が本体。`options` にこの型に無い key が増えたらここでコンパイルエラーになる。 */
const VALID_KEYS: readonly AfterWorkDestination[] = JACK_AFTER_WORK.options.map((o) => o.key);

/**
 * CHAT の選択回答時に呼ぶ副作用。`choiceId` がこの会話でなければ何もしない。
 * プレイヤーの選択文の追加とプロンプト解除は `ChatManager.resolveChoice` 側が済ませている前提だが、
 * ここでも `key` を "pub" | "coast" | "sleep" の実値として検証し、不正値・Jack チャンネル不在なら
 * GameState も CHAT も一切変更しない(呼び出し元の実装ミスや不正入力への防御)。
 * 正常時は「選択値を Current Run に反映」+「Jack の返信2通」をシーケンスへ追記する
 * (プレイヤーは画面タップで1通ずつ読む)。
 */
export function applyJackAfterWorkChoice(
  chat: ChatManager,
  gameState: GameState,
  choiceId: string,
  key: string,
): void {
  if (choiceId !== JACK_AFTER_WORK.choiceId) return;
  const validKey = VALID_KEYS.find((k) => k === key);
  if (!validKey) return;
  const jack = chat.channels.find((c) => c.id === "jack");
  // 進行中シーケンスが after-work であることを確認してから続きを積む(別会話への誤挿入を防ぐ)。
  if (!jack || jack.pendingSequence?.id !== JACK_AFTER_WORK.choiceId) return;
  gameState.data.afterWorkDestination = validKey;
  chat.appendSequenceSteps("jack", [
    { from: "npc", text: JACK_AFTER_WORK.replies[validKey], advance: "tap" },
    { from: "npc", text: JACK_AFTER_WORK.commonReply, advance: "tap" },
  ]);
}
