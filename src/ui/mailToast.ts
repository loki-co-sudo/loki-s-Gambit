export interface MailToastElements {
  toastEl: HTMLElement;
  bodyEl: HTMLElement;
}

export interface MailToastEntry {
  fromName: string;
  subject: string;
  preview: string;
}

/**
 * Mission Clear演出が消えたタイミングで、新しく解放されたミッションのメールを
 * 受信したことを知らせるポップ(2026-07-28新設、ユーザー要望6)。画面右下に数秒表示し、
 * 自動でフェードアウトする。複数のミッションが同時に解放された場合も1つにまとめて表示する
 * (advisor指摘: defense-tutorialのように複数解放されるケースがある)。
 */
export class MailToastView {
  private hideTimer: number | null = null;

  constructor(private readonly el: MailToastElements) {}

  show(entries: MailToastEntry[]): void {
    if (entries.length === 0) return;
    this.el.bodyEl.replaceChildren();
    for (const entry of entries) {
      const row = document.createElement("div");
      row.className = "mail-toast__row";
      const subject = document.createElement("div");
      subject.className = "mail-toast__subject";
      subject.textContent = `${entry.fromName} — ${entry.subject}`;
      const preview = document.createElement("div");
      preview.className = "mail-toast__preview";
      preview.textContent = entry.preview;
      row.append(subject, preview);
      this.el.bodyEl.appendChild(row);
    }
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    this.el.toastEl.classList.remove("hidden", "mail-toast--out");
    void this.el.toastEl.offsetWidth;
    this.el.toastEl.classList.add("mail-toast--in");
    this.hideTimer = window.setTimeout(() => this.hide(), 5000);
  }

  private hide(): void {
    this.el.toastEl.classList.remove("mail-toast--in");
    this.el.toastEl.classList.add("mail-toast--out");
    window.setTimeout(() => {
      this.el.toastEl.classList.add("hidden");
      this.el.toastEl.classList.remove("mail-toast--out");
    }, 300);
    this.hideTimer = null;
  }
}
