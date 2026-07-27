export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 進行中のタイプライター演出を即座に完了させるためのハンドル。 */
export interface TypewriterHandle {
  promise: Promise<void>;
  /** 残りの文字を一括表示して即座に終える(2026-07-27新設、UI/UX10点化の一環)。 */
  skip: () => void;
}

/**
 * 1行分のテキストを1文字ずつ表示するタイプライター演出。nmap/gobuster/hydra等の
 * ツール実行結果に使い、「ハッキングしている感」を出す(TerminalクラスとTrainingConsoleで共用)。
 * 実行中に画面が流れ続けるよう、1文字描画するたびにスクロールコンテナを最下部に追従させる。
 */
export function typewriteInto(
  el: HTMLElement,
  text: string,
  scrollContainer: HTMLElement,
  charDelayMs = 8,
): TypewriterHandle {
  let skipped = false;
  const skip = () => {
    skipped = true;
  };
  const promise = (async () => {
    if (text.length === 0) return;
    for (let i = 1; i <= text.length; i++) {
      if (skipped) break;
      el.textContent = text.slice(0, i);
      scrollContainer.scrollTop = scrollContainer.scrollHeight;
      await sleep(charDelayMs);
    }
    if (skipped) {
      el.textContent = text;
      scrollContainer.scrollTop = scrollContainer.scrollHeight;
    }
  })();
  return { promise, skip };
}
