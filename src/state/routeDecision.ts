import { GameState } from "./gameState";

/**
 * ルート確定ロジック(設計資料v2 `docs/10` `docs/05` `docs/07` `docs/13`、Phase 5 Step 1)。
 *
 * ここは「AEGIS Final 中のプレイヤーの能動的行動」と「Gareth chain の進行」を状態へ落とす
 * 純粋関数だけを置く。UI・ミッション・防御エンジンからはこの関数群を呼ぶ。
 *
 * 絶対制約(`docs/09` `docs/10`):
 * - 知識 ≠ 選択。`trueEvidence` / `successorTrace` が揃っていても、Final 中に対応する行動を
 *   取らない限り NORMAL のまま。`lockRoute` は「行動」が呼ばれたときだけ実行される。
 * - 4条件が揃っているかは `lockRoute` の**前提**(揃っていなければ行動が失敗する)。
 *   自動でルートが開くわけではない。
 */

export type FinalAction = "block" | "trace" | "connect";

/** Final 行動 → 目指すルート。 */
const ACTION_TO_ROUTE: Record<FinalAction, "normal" | "successor" | "true"> = {
  block: "normal",
  trace: "successor",
  connect: "true",
};

export function allTrueEvidence(gs: GameState): boolean {
  const e = gs.data.trueEvidence;
  return e.residual && e.control && e.bridge && e.window;
}

/** 本編ミッション中に控える3要素(`docs/05` の 1〜3)。AEGIS Final で `trace` を選べる前提。 */
export function allSuccessorTraceGathered(gs: GameState): boolean {
  const t = gs.data.successorTrace;
  return t.fingerprint && t.infrastructure && t.timingPattern;
}

/** 3要素 + Final Live Trace 完遂(`liveTraceResolved`)まで揃った状態。TRACE が実際に解決した後だけ true。 */
export function allSuccessorTrace(gs: GameState): boolean {
  return allSuccessorTraceGathered(gs) && gs.data.successorTrace.liveTraceResolved;
}

/**
 * AEGIS Final 中の行動でルートを確定する。確定できたら true。
 *
 * - `routeLock` が既に `none` 以外なら何もしない(冪等、二重確定を防ぐ)。
 * - `trace`(→ successor): ミッション中に控えた3要素(fingerprint / infrastructure /
 *   timingPattern)が必要(`docs/05`「一つでも欠ければ物理的位置を解決できない」)。この関数が
 *   呼ばれる = Final でその3要素を組み合わせた実時間TRACEを完遂した、という意味なので、成功時に
 *   `liveTraceResolved` を立てる(= `docs/05` の4番目 Final Live Trace)。
 * - `connect`(→ true): `trueEvidence` 4条件すべてが必要(`docs/07`)。`CONNECT -> HOST` の
 *   成功に相当。Final 中の段取り(`probe` → `stage` ×2 → HOST 出現)は `commands.ts` 側で
 *   `finalEscape` を見て制御し、ここは知識条件だけを最終ゲートとして確認する。
 * - `block`(→ normal): 前提なし。True 条件を知っていても BLOCK すれば NORMAL(`docs/10`)。
 */
export function lockRoute(gs: GameState, action: FinalAction): boolean {
  if (gs.data.routeLock !== "none") return false;
  if (action === "trace" && !allSuccessorTraceGathered(gs)) return false;
  if (action === "connect" && !allTrueEvidence(gs)) return false;
  if (action === "trace") gs.data.successorTrace.liveTraceResolved = true;
  gs.data.routeLock = ACTION_TO_ROUTE[action];
  return true;
}

// --- Gareth chain(`docs/13`)-------------------------------------------------------
// G_KEY completed の瞬間だけ CONTRACTOR route lock。mail opened / advance paid /
// mission accepted / mission in progress では確定しない。途中で止めれば AEGIS 側へ戻れる。

/** Gareth の案件を1件完遂した。連続スルーカウンタを0へ戻す。 */
export function recordGarethCompletion(gs: GameState): void {
  gs.data.garethConsecutiveSkips = 0;
  if (gs.data.garethChainStatus === "inactive") {
    gs.data.garethChainStatus = "active";
  }
}

/**
 * Gareth の案件を1回スルーした(本編スパインの checkpoint = 非 gig ミッションを1本完了した時点で、
 * 受注可能な Gareth gig を放置していたら呼ぶ。メールを閉じた瞬間ではない——後で受けるつもりの
 * プレイヤーを誤判定しないため、`docs/13`)。2回連続で `arrest_pending`。
 * gig を1本でも完遂すれば `recordGarethCompletion` がカウンタを0へ戻す(= 復帰可能)。
 */
export function recordGarethSkip(gs: GameState): void {
  if (gs.data.garethChainStatus !== "active") return;
  gs.data.garethConsecutiveSkips += 1;
  if (gs.data.garethConsecutiveSkips >= 2) {
    gs.data.garethChainStatus = "arrest_pending";
  }
}

/**
 * `arrest_pending` を `arrested` へ進める(`arrest_pending` になった後、次の checkpoint で呼ぶ想定。
 * `docs/13`「数ミッション後に NEWS 摘発 → OFFLINE」)。実際の NEWS / CHAT / 残り gig の撤収は
 * 呼び出し元(main.ts)が行う。確定できたら true(冪等)。
 * `arrested` になると `openGarethFinalOffer` / `lockContractor` は永久に false = CONTRACTOR 不可。
 */
export function advanceGarethArrest(gs: GameState): boolean {
  if (gs.data.garethChainStatus !== "arrest_pending") return false;
  gs.data.garethChainStatus = "arrested";
  return true;
}

/**
 * AEGIS Final直前に正式なG_KEY offerを開く。
 * 旧Meridian連鎖の早期完走からCONTRACTORへ入る経路を遮断するため、
 * `active` のときだけ `final_offer` へ進める。arrest_pending / arrested は復帰させない。
 */
export function openGarethFinalOffer(gs: GameState): boolean {
  if (gs.data.garethChainStatus !== "active") return false;
  gs.data.garethChainStatus = "final_offer";
  return true;
}

/**
 * G_KEY(Gareth 最終案件)を完遂した = CONTRACTOR route lock。
 * これ以降 AEGIS Final へは進まない(`docs/10` `docs/13`)。`resolveEnding` が
 * `garethChainStatus === "contractor"` を最優先で拾う。
 *
 * 重要: `final_offer` を経ていない呼び出しは no-op。Ch2 の Gareth 案件(chapter2.ts の
 * g01〜g04)は `recordGarethCompletion` で `active` までしか進めない。CONTRACTOR は
 * Ch7 で新規実装する正式な G_KEY(`openGarethFinalOffer` → `lockContractor`)だけが確定させる。
 */
export function lockContractor(gs: GameState): boolean {
  if (gs.data.garethChainStatus !== "final_offer") return false;
  gs.data.garethChainStatus = "contractor";
  return true;
}
