export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 1行分のテキストを1文字ずつ表示するタイプライター演出。nmap/gobuster/hydra等の
 * ツール実行結果に使い、「ハッキングしている感」を出す(TerminalクラスとTrainingConsoleで共用)。
 * 実行中に画面が流れ続けるよう、1文字描画するたびにスクロールコンテナを最下部に追従させる。
 */
export async function typewriteInto(
  el: HTMLElement,
  text: string,
  scrollContainer: HTMLElement,
  charDelayMs = 8,
): Promise<void> {
  if (text.length === 0) return;
  for (let i = 1; i <= text.length; i++) {
    el.textContent = text.slice(0, i);
    scrollContainer.scrollTop = scrollContainer.scrollHeight;
    await sleep(charDelayMs);
  }
}
