export interface InsightNotificationElements {
  toastEl: HTMLElement;
  bodyEl: HTMLElement;
}

/**
 * 主人公の内的解釈を、MAIL/CHAT新着と同じ通知ビジュアルで一瞬だけ表示する
 * (設計資料v2 `docs/08` "Insight Notification")。画面上に MONOLOGUE / THOUGHT と
 * ラベルしない——表層では「初心者支援と演出」に見せ、Trueで「なぜ思考が OS 通知として
 * render されるのか」が伏線になる。
 *
 * `MailToastView`(`src/ui/mailToast.ts`)の show/hide/timer をそのまま写した最小実装。
 * `mail-toast` を再利用しないのは、あちらが `.mail-toast__header`(MAIL ブランドの見出し)を
 * 持つため——思考に "MAIL" ラベルが付くのは "THOUGHT" ラベルと同じ種類の誤り。
 *
 * ショック/ボス導入/エンディングの全画面独白は引き続き `ThoughtWindow` が担う
 * (5秒で消えるトーストに載らないドラマ)。ここは証拠観測時の一言だけ。
 */
export class InsightNotificationView {
  private hideTimer: number | null = null;

  constructor(private readonly el: InsightNotificationElements) {}

  show(text: string): void {
    if (text.length === 0) return;
    this.el.bodyEl.textContent = text;
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    this.el.toastEl.classList.remove("hidden", "insight-toast--out");
    void this.el.toastEl.offsetWidth;
    this.el.toastEl.classList.add("insight-toast--in");
    this.hideTimer = window.setTimeout(() => this.hide(), 5000);
  }

  private hide(): void {
    this.el.toastEl.classList.remove("insight-toast--in");
    this.el.toastEl.classList.add("insight-toast--out");
    window.setTimeout(() => {
      this.el.toastEl.classList.add("hidden");
      this.el.toastEl.classList.remove("insight-toast--out");
    }, 300);
    this.hideTimer = null;
  }
}
