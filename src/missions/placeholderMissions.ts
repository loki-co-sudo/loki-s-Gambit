import type { Mission } from "./missionManager";

/**
 * 本編スパイン(`docs/03` の Chapter 1〜7)の仮ミッション置き場。
 *
 * Phase 5 Step 2+3 で、設計資料v2(`docs/03` Normal Route)のミッションスロットのうち
 * まだ本実装が無いものを `requiresMissionId` グラフのノードとして先に「仮置き」し、
 * Step 5 で1本ずつ本実装へ差し替えてきた。
 *
 * 2026-09-07: C04 TEMPORARY ALLIANCE を `chapter7.ts` へ本実装したことで、v2 の
 * ミッションスロットはすべて `chapter1.ts`〜`chapter7.ts` + missionManager.ts の
 * 既存ミッション(persistence-check / repeat-offender / defense-drill-* /
 * final-showdown)で本実装済みになり、この配列は空になった。
 * missionManager.ts の `...PLACEHOLDER_MISSIONS.map(...)` は空配列でも問題なく動く。
 * 空でなくなるのは G_KEY 等の新スロットを追加するときだけ。
 *
 * 参考(前提チェーンの1本鎖、章ごとの実装先):
 *   log-analysis → m02 → m03 (chapter1)
 *   → m04 → privilege-escalation → persistence-check → repeat-offender (chapter2 + 既存)
 *   → m08 → shadow-contact → k02 (chapter3)
 *   → m10 → c02 → m11 → k03 (chapter4)
 *   → m12 → m13 → k04 (chapter5)
 *   → m14 → m15 → m16 → c03 (chapter6)
 *   → c04 (chapter7)
 *   → final-showdown (既存)
 *
 * 過去に使っていた `terminalPlaceholder(submit done)` / `defensePlaceholder` ヘルパは
 * すべてのスロットが本実装へ移ったため撤去した。新スロットを仮置きする必要が出たら
 * git 履歴(このファイルの 2026-09-07 以前)から復元する。
 */
export const PLACEHOLDER_MISSIONS: Mission[] = [];
