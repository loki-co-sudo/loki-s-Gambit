import { GameState, SuccessorTrace } from "./gameState";

/**
 * Successor Route の必須Trace要素(`docs/05`)を「観測」→「記録」の2段で扱う機構(Phase 5 unit 7)。
 *
 * 設計上の要点(`docs/05` `docs/09` / `docs/15` T3):
 * - 収集スコア制ではない。4要素すべてが「物理的位置を解決するのに必要な技術要素」。
 * - Hidden探索(`observeEvidence`)との違い: あちらは「証拠内容が画面に出た」だけで自動で立つ。
 *   こちらは **観測しただけでは立たない**。プレイヤーが `trace <トークン>` で能動的に控えて
 *   初めて `successorTrace` の bool が立つ。
 * - 観測は文脈(調査対象のファイルを読んだら Insight が出る)、記録は名指し(その特徴を trace する)。
 *
 * `evidence.ts` と同じく、マーカーは「本文にしか現れない」文字列にする。通常ミッションの
 * コンテンツにマーカーが紛れていないことは `evidence.test.ts` 相当の統合ウォークで担保する。
 */

/** `SuccessorTrace` のうち、本編ミッション中に観測・記録する3要素。
 *  `liveTraceResolved` は AEGIS Final の TRACE 帰結(`docs/15` T2)なのでここでは扱わない。 */
export type TraceId = Exclude<keyof SuccessorTrace, "liveTraceResolved">;

interface TraceElement {
  /** `ctx.printContent` の行にこのいずれかが現れたら「観測済み」にする(小文字で照合)。 */
  markers: readonly string[];
  /** `trace <トークン>` で記録するときの正解トークン(1語・完全一致・小文字照合)。
   *  観測マーカーと同一でもよいが、他ミッションの submit 解答/decoy の部分文字列に
   *  なってはならない(両方向・`docs/15` unit 6 のルール)。 */
  token: string;
}

/**
 * 各Trace要素の観測マーカーと記録トークン。unit ごとに1要素ずつ追加する:
 * - fingerprint  : M10 MALWARE TRACE(unit 7)= 攻撃者の「後始末の癖」。
 * - infrastructure: M11 CAT AND MOUSE(unit 9)= 出口を総入れ替えしても不変の中継点。
 * - timingPattern : K03 OLD HABITS(unit 10)= 中継組み替えを跨いで固定された活動の位相。
 * 未実装の要素はキーごと省略する(その要素は観測も記録もできない状態)。
 */
export const TRACE_ELEMENTS: Partial<Record<TraceId, TraceElement>> = {
  fingerprint: {
    markers: ["keep-reversible"],
    token: "keep-reversible",
  },
  infrastructure: {
    markers: ["static-second-hop"],
    token: "static-second-hop",
  },
  timingPattern: {
    markers: ["phase-locked"],
    token: "phase-locked",
  },
};

const TRACE_IDS = Object.keys(TRACE_ELEMENTS) as TraceId[];

/**
 * `ctx.printContent` 経由の1行を見て、いずれかのTrace要素の観測マーカーを含んでいれば
 * `observedTraceArtifacts` にその要素のトークンを載せる。新規に観測された `TraceId` を返す
 * (Insight Notification 発火用)。すでに観測済み / 記録済み / 不一致なら `null`(冪等)。
 *
 * `observeEvidence` と同じく `ctx.print`(echo・エラーメッセージ)からは呼ばない。
 */
export function observeTrace(gameState: GameState, line: string): TraceId | null {
  const lower = line.toLowerCase();
  for (const id of TRACE_IDS) {
    const el = TRACE_ELEMENTS[id];
    if (!el) continue;
    if (gameState.data.successorTrace[id]) continue;
    if (gameState.data.observedTraceArtifacts.includes(el.token)) continue;
    if (el.markers.some((m) => lower.includes(m.toLowerCase()))) {
      gameState.data.observedTraceArtifacts.push(el.token);
      return id;
    }
  }
  return null;
}

/** 観測済みだが、まだ `trace` で控えていない手がかりトークン(パーツ選択モードの候補用。純粋関数)。 */
export function pendingTraceArtifacts(gameState: GameState): string[] {
  return TRACE_IDS.filter((id) => {
    const el = TRACE_ELEMENTS[id];
    return !!el && !gameState.data.successorTrace[id] && gameState.data.observedTraceArtifacts.includes(el.token);
  }).map((id) => TRACE_ELEMENTS[id]!.token);
}

export type TraceRecordStatus = "recorded" | "already" | "not-observed" | "unknown";

/**
 * `trace <artifact>` の実処理。観測済みのトークンと一致すれば `successorTrace[id]` を立てる。
 * - recorded    : 今回立てた。
 * - already     : すでに記録済み。
 * - not-observed: トークンは正しいが、まだ実際に観測していない(先に調査対象を読む必要がある)。
 * - unknown     : どのTrace要素のトークンでもない。
 */
export function recordTrace(
  gameState: GameState,
  artifact: string,
): { status: TraceRecordStatus; id?: TraceId } {
  const norm = artifact.trim().toLowerCase();
  for (const id of TRACE_IDS) {
    const el = TRACE_ELEMENTS[id];
    if (!el || el.token.toLowerCase() !== norm) continue;
    if (gameState.data.successorTrace[id]) return { status: "already", id };
    if (!gameState.data.observedTraceArtifacts.includes(el.token)) return { status: "not-observed", id };
    gameState.data.successorTrace[id] = true;
    return { status: "recorded", id };
  }
  return { status: "unknown" };
}
