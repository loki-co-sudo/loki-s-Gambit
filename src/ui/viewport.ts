/**
 * 画面幅の判定を1か所に集約する。CSS のモバイル用ブレークポイント(`@media (max-width: 700px)`、
 * `src/style.css` で多数使用)と同じ基準を JS 側でも使い、両者がずれないようにする。
 *
 * この幅では TERMINAL / TRAINING / DEFENSE の各コンソールを「パーツ選択(COMMAND BUILDER)」へ
 * 固定し、コマンド全文の手打ちを要求しない(`ConsoleBase`)。
 */
export const MOBILE_QUERY = "(max-width: 700px)";

/** いま狭い画面(モバイル幅)か。`window.matchMedia` が無い環境(テストの jsdom 等)では false。 */
export function isNarrowViewport(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

/**
 * モバイル幅の境界をまたいだとき(PC 幅 ⇄ スマホ幅の変化、画面回転を含む)に `cb` を呼ぶ。
 * `matchMedia` が使えない環境では何もしない。戻り値で購読解除できる。
 */
export function onNarrowViewportChange(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(MOBILE_QUERY);
  const handler = (): void => cb();
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }
  // 古い Safari 向けフォールバック。
  mq.addListener(handler);
  return () => mq.removeListener(handler);
}
