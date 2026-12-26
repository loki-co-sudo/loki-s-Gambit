import { CommandContext } from "./context";

/**
 * コマンドの処理が進む「間」。実機の端末は文字を1文字ずつ打たず、処理が進むたびに行や塊を一度に出す。
 * 出力のリアルさはこの間のムラで作る。待ち方(早送り・中断)はコンソールが `ctx.wait` で決め、
 * 画面を持たない呼び出し元(テスト等)では待たずに進む。
 */
export function pace(ctx: CommandContext, ms: number): Promise<void> {
  return ctx.wait?.(ms) ?? Promise.resolve();
}

/** min〜max ミリ秒のばらつき。 */
export function between(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

/** 並列スキャンの発見間隔。続けて見つかるときと、しばらく何も出ないときがある。 */
export function burstGap(): number {
  return Math.random() < 0.4 ? between(15, 60) : between(180, 650);
}
