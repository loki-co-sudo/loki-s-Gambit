const BOOT_LINES = [
  "LOKI OS v3.1.4 booting...",
  "Mounting encrypted volume /dev/sda1... OK",
  "Loading user session: freelancer... OK",
  "Starting network services... OK",
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface DesktopViewElements {
  desktopViewEl: HTMLElement;
  bootEl: HTMLElement;
  bootLinesEl: HTMLElement;
  mailIconEl: HTMLButtonElement;
  chatIconEl: HTMLButtonElement;
  bankIconEl: HTMLButtonElement;
  newsIconEl: HTMLButtonElement;
  trainingIconEl: HTMLButtonElement;
  clockEl: HTMLElement;
}

export interface DesktopViewHandlers {
  onOpenMail: () => void;
  onOpenChat: () => void;
  onOpenBank: () => void;
  onOpenNews: () => void;
  onOpenTraining: () => void;
}

/**
 * タイトル画面の後、各アプリ(MAIL/CHAT等)を開く前に挟む「PCのデスクトップ」画面。
 * 起動シーケンス(簡易的なブート文言)→デスクトップアイコン表示、という流れにして
 * 「PCが起動する感じ」を演出する。
 */
export class DesktopView {
  private clockTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly el: DesktopViewElements,
    handlers: DesktopViewHandlers,
  ) {
    this.el.mailIconEl.addEventListener("click", () => handlers.onOpenMail());
    this.el.chatIconEl.addEventListener("click", () => handlers.onOpenChat());
    this.el.bankIconEl.addEventListener("click", () => handlers.onOpenBank());
    this.el.newsIconEl.addEventListener("click", () => handlers.onOpenNews());
    this.el.trainingIconEl.addEventListener("click", () => handlers.onOpenTraining());
  }

  /** `sessionUser` が渡されると起動ログの "Loading user session:" 行に反映する
   *  (NEW GAME の識別名、`docs/15` item 12。空 / 未指定なら既定の "freelancer")。 */
  async bootAndShow(sessionUser?: string): Promise<void> {
    this.el.desktopViewEl.classList.remove("hidden");
    this.el.bootEl.classList.remove("hidden");
    this.el.bootLinesEl.replaceChildren();
    this.startClock();

    const bootLines = BOOT_LINES.map((line) =>
      sessionUser && line.startsWith("Loading user session:")
        ? `Loading user session: ${sessionUser}... OK`
        : line,
    );

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reducedMotion) {
      this.el.bootEl.classList.add("hidden");
      return;
    }

    for (const line of bootLines) {
      await sleep(160);
      const row = document.createElement("div");
      row.textContent = line;
      this.el.bootLinesEl.appendChild(row);
    }
    await sleep(400);
    this.el.bootEl.classList.add("hidden");
  }

  hide(): void {
    this.el.desktopViewEl.classList.add("hidden");
  }

  /** アプリ側のウィンドウ操作(閉じるボタン)から、ブート演出なしで即座にデスクトップへ戻る。 */
  show(): void {
    this.el.desktopViewEl.classList.remove("hidden");
    this.el.bootEl.classList.add("hidden");
    this.startClock();
  }

  private startClock(): void {
    if (this.clockTimer !== null) return;
    const update = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      this.el.clockEl.textContent = `${hh}:${mm}`;
    };
    update();
    this.clockTimer = setInterval(update, 15_000);
  }
}
