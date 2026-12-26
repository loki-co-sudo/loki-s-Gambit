/**
 * 「画面に出ている値」を起点に操作を選ぶための純関数群(2026-12-26新設)。
 * スマホ幅で、出力中のIP・ファイル名・PID等をタップしてコマンドの枠へ入れるために使う。
 */

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/**
 * `value` を受け取れる選択肢を返す。完全一致を優先し、IPの場合だけ
 * `user@10.0.2.50` や `http://10.0.2.50/` のようにIPを埋め込んだ選択肢も対象にする。
 */
export function matchChoice(choices: readonly string[], value: string): string | null {
  if (choices.includes(value)) return value;
  if (!IPV4.test(value)) return null;
  return choices.find((c) => occurrences(c, value).length > 0) ?? null;
}

/** `text` の `offset` 文字目にかかっている既知の値を返す。重なる場合は最も長いものを選ぶ。 */
export function findValueAt(text: string, offset: number, values: Iterable<string>): string | null {
  let best: string | null = null;
  for (const value of values) {
    if (value.length === 0 || (best && value.length <= best.length)) continue;
    if (occurrences(text, value).some((start) => offset >= start && offset <= start + value.length)) {
      best = value;
    }
  }
  return best;
}

/** `text` の中で `value` が独立した語として現れる位置。`10.0.2.50` の中の `10.0.2.5` は数えない。 */
function occurrences(text: string, value: string): number[] {
  const result: number[] = [];
  for (let i = text.indexOf(value); i !== -1; i = text.indexOf(value, i + 1)) {
    const before = text.slice(0, i);
    const after = text.slice(i + value.length);
    const joinedBefore = /[A-Za-z0-9_-]$|[A-Za-z0-9]\.$/.test(before);
    const joinedAfter = /^[A-Za-z0-9_-]|^\.[A-Za-z0-9]/.test(after);
    if (!joinedBefore && !joinedAfter) result.push(i);
  }
  return result;
}

/** 画面座標にある文字と、その文字を含むテキスト・位置。文字の無い場所なら null。 */
export function textAtPoint(x: number, y: number): { text: string; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  let node: Node | undefined;
  let offset = 0;
  const pos = doc.caretPositionFromPoint?.(x, y);
  if (pos) {
    node = pos.offsetNode;
    offset = pos.offset;
  } else {
    const range = doc.caretRangeFromPoint?.(x, y);
    if (range) {
      node = range.startContainer;
      offset = range.startOffset;
    }
  }
  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  return { text: node.textContent ?? "", offset };
}
