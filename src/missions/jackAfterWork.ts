import { AfterWorkDestination, GameState } from "../state/gameState";
import { ChatManager, JACK_AFTER_WORK } from "./chatManager";

/**
 * Ch6・m15-privilege-ii の正式完了で一度だけ発火する Jack との日常 CHAT(`docs/14` Jack 1.10 / 1.11)。
 * 汎用の CHAT 選択機構(`ChatManager` の `pendingChoice` / `resolveChoice`)へ、この会話固有の
 * 文面と副作用だけを繋ぐグルー。文面は `JACK_AFTER_WORK`(確定稿)を正とする。
 */

/**
 * 条件を満たしていれば Jack の問いかけと選択プロンプトを積む。実際に積んだら true。
 * すでに選択済み(`afterWorkDestination != null`)、または未回答プロンプト表示中なら何もしない
 * = 二度は発火しない。復元では `restoreRunState` が `notifyCompleted` を通らないため、そもそも
 * この関数は呼ばれない。
 */
export function maybeTriggerJackAfterWork(chat: ChatManager, gameState: GameState): boolean {
  if (gameState.data.afterWorkDestination != null) return false;
  const jack = chat.channels.find((c) => c.id === "jack");
  if (!jack || jack.pendingChoice) return false;
  for (const line of JACK_AFTER_WORK.intro) {
    if (line.from === "self") chat.addSelfMessage("jack", line.text);
    else chat.addMessage("jack", line.text);
  }
  chat.setChoicePrompt("jack", {
    id: JACK_AFTER_WORK.choiceId,
    options: JACK_AFTER_WORK.options.map((o) => ({ ...o })),
  });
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
 * 正常時のみ「選択値を Current Run に反映」+「Jack の返信2通」を行う。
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
  if (!chat.channels.some((c) => c.id === "jack")) return;
  gameState.data.afterWorkDestination = validKey;
  chat.addMessage("jack", JACK_AFTER_WORK.replies[validKey]);
  chat.addMessage("jack", JACK_AFTER_WORK.commonReply);
}
