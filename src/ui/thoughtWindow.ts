import { TypewriterHandle, typewriteInto } from "./typewriter";

export interface ThoughtWindowElements {
  overlayEl: HTMLElement;
  screenEl: HTMLElement;
}

/**
 * プレイヤーの内心モノローグ専用の小窓(2026-07-28新設、ユーザー要望)。
 * ショック演出・ボス2導入などの「独白」を、通常のTERMINAL出力(コマンドとその結果)から
 * 分離し、独白が流れている間だけ画面隅に浮かぶ別ウィンドウとして表示する。TERMINAL本体は
 * 「本物の端末」の見た目を保ったままにしたい一方、独白は地の文なので、混ぜて表示すると
 * どちらの手触りも薄まってしまう(ユーザー指摘)。`ConsoleBase`とは完全に独立した、
 * 入力欄を持たない表示専用の最小実装。
 */
export class ThoughtWindow {
  private activeHandle: TypewriterHandle | null = null;
  /** skip()以降、このシーケンス内でこれから始まる行も含めて即座に全文表示する
   *  (`ConsoleBase.skipQueuedTypewriters`と同じ考え方)。clear()で新しいシーケンスの
   *  開始時にリセットする。 */
  private skipRemaining = false;

  constructor(private readonly el: ThoughtWindowElements) {}

  show(): void {
    this.el.overlayEl.classList.remove("hidden");
  }

  hide(): void {
    this.el.overlayEl.classList.add("hidden");
  }

  /** 画面をクリアする(新しい独白シーケンスの開始時に呼ぶ想定)。 */
  clear(): void {
    this.el.screenEl.replaceChildren();
    this.skipRemaining = false;
  }

  /** 進行中の行の文字送りを即座に終え、このシーケンス内でこれから始まる行も一括表示にする
   *  (2026-07-28新設)。TERMINAL画面タップでの一括スキップ(`ConsoleBase.skipTypewriters`)に
   *  相乗りさせる想定(`Terminal.skipTypewriters`参照)。専用のスキップボタンは設けない、
   *  という既存方針(README「タイプライター演出は画面タップでスキップできる」)をこの窓にも適用する。 */
  skip(): void {
    this.skipRemaining = true;
    this.activeHandle?.skip();
  }

  /**
   * 1行をタイプライターで表示する。呼び出しごとに自動で表示状態にする
   * (呼び出し元が明示的に`show()`する必要はない)。非表示にするタイミングは
   * 呼び出し元が`hide()`で制御する(演出の終わり=ボス戦突入のタイミング等)。
   * `prefers-reduced-motion`設定時はタイプライターせず即座に全文表示する
   * (タイトル画面の演出と同じ配慮、design memo参照)。
   */
  async playLine(text: string, opts?: { error?: boolean }): Promise<void> {
    this.show();
    const row = document.createElement("div");
    row.className = `thought-line${opts?.error ? " thought-line--error" : ""}`;
    this.el.screenEl.appendChild(row);
    if (text.length === 0) return;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (this.skipRemaining || reducedMotion) {
      row.textContent = text;
      this.el.screenEl.scrollTop = this.el.screenEl.scrollHeight;
      return;
    }
    const handle = typewriteInto(row, text, this.el.screenEl);
    this.activeHandle = handle;
    await handle.promise;
    this.activeHandle = null;
  }
}
