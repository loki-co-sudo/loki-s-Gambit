import { GameState, TrueEvidence } from "./gameState";

/**
 * True End の4つの知識条件(設計資料v2 `docs/07` `docs/10`)。`TrueEvidence` のキーと一致させる。
 */
export type EvidenceId = keyof TrueEvidence;

/**
 * 各証拠の「本文にしか現れない」識別文字列(小文字で保持し、照合時も小文字化する)。
 * ここに挙げた語が通常ミッションのコンテンツ・おとりに紛れていないことは
 * `evidence.test.ts` の統合ウォークで担保する(全ファイルを cat してフラグが立たないこと)。
 *
 * 設計上の要点(`docs/10`):
 * - 判定は「コマンド名」ではなく「証拠内容が画面に表示された」イベント。
 * - そのため `observeEvidence` は `ctx.printContent()` 経由の行(=ファイル内容の表示)だけを見る。
 *   `echo` やコマンドのエラーメッセージ(素の `ctx.print`)は対象外。
 */
export const EVIDENCE_MARKERS: Record<EvidenceId, readonly string[]> = {
  // RESIDUAL: 前環境 / 前 Subject の残骸(`/mnt/runtime/.cache/71/`)。
  residual: ["subject-71"],
  // CONTROL: ショックの制御側の記録(pause / snapshot / assistance.profile / resume)。
  //          `shockOccurred` が立つまでファイル自体を存在させない(配置は main.ts)。
  control: ["assistance.profile = reduced"],
  // BRIDGE: 制御経路(`source=p960-ctrl` / `channel=live`)。
  bridge: ["source=p960-ctrl"],
  // WINDOW: Subject 71 の断片(Live Session 時だけ境界が変わる、という推論の材料)。
  window: ["state changed during live intervention"],
};

const EVIDENCE_IDS = Object.keys(EVIDENCE_MARKERS) as EvidenceId[];

/**
 * 画面に表示された「ファイル内容の1行」を見て、証拠マーカーを含んでいれば
 * `gameState.data.trueEvidence[id]` を立てる(設計資料v2 `docs/07` `docs/10`)。
 *
 * `recordDiscoveredIps` と同じ純粋関数。大文字小文字は区別しない。
 * 新規に立ったフラグの `EvidenceId` を返す(Insight Notification の発火用)。
 * すでに立っていた場合・どのマーカーにも一致しない場合は `null`(冪等)。
 *
 * 呼び出し元は `ctx.printContent()`(= `Terminal` が `cat` / `grep` のヒット行にだけ配線)。
 * 素の `ctx.print`(`echo`・"No such file" 等のエラーメッセージ)からは呼ばない。
 */
export function observeEvidence(gameState: GameState, line: string): EvidenceId | null {
  const lower = line.toLowerCase();
  for (const id of EVIDENCE_IDS) {
    if (gameState.data.trueEvidence[id]) continue;
    const hit = EVIDENCE_MARKERS[id].some((marker) => lower.includes(marker.toLowerCase()));
    if (hit) {
      gameState.data.trueEvidence[id] = true;
      return id;
    }
  }
  return null;
}
