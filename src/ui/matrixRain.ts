const GLYPHS =
  "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$#%&+-*/=";

export class MatrixRain {
  private readonly ctx: CanvasRenderingContext2D;
  private columnDrops: number[] = [];
  private width = 0;
  private height = 0;
  private animationId: number | null = null;
  private lastFrameTime = 0;
  private shouldRun = false;
  /** タイトル→メール遷移時の「サイバー空間に潜り込む」演出中はtrue。落下速度・密度・残像を強める。 */
  private diving = false;
  private speedMultiplier = 1;

  private readonly fontSize = 16;
  private readonly frameIntervalMs = 60;
  private readonly divingFrameIntervalMs = 20;
  private readonly reducedMotion: boolean;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context not available");
    this.ctx = ctx;
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    this.resize();
    window.addEventListener("resize", () => this.resize());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.pauseAnimation();
      } else if (this.shouldRun) {
        this.resumeAnimation();
      }
    });
  }

  private resize(): void {
    this.width = this.canvas.width = window.innerWidth;
    this.height = this.canvas.height = window.innerHeight;
    const columnCount = Math.ceil(this.width / this.fontSize);
    this.columnDrops = new Array(columnCount).fill(0).map(() => Math.floor(Math.random() * -80));
  }

  start(): void {
    this.shouldRun = true;
    this.resumeAnimation();
  }

  stop(): void {
    this.shouldRun = false;
    this.pauseAnimation();
  }

  /** タイトル→メール遷移の「潜り込む」演出用に、落下速度・密度・残像を一時的に強める。 */
  accelerate(): void {
    if (this.reducedMotion) return;
    this.diving = true;
    this.speedMultiplier = 3;
  }

  clear(): void {
    this.ctx.fillStyle = "#000000";
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  private resumeAnimation(): void {
    if (this.reducedMotion || this.animationId != null) return;
    const loop = (time: number) => {
      this.animationId = requestAnimationFrame(loop);
      const interval = this.diving ? this.divingFrameIntervalMs : this.frameIntervalMs;
      if (time - this.lastFrameTime < interval) return;
      this.lastFrameTime = time;
      this.drawFrame();
    };
    this.animationId = requestAnimationFrame(loop);
  }

  private pauseAnimation(): void {
    if (this.animationId != null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  private drawFrame(): void {
    const ctx = this.ctx;
    // 潜り込み演出中は残像を長く(=薄い上塗り)して、光の筋が流れるような見た目にする。
    ctx.fillStyle = this.diving ? "rgba(4, 7, 4, 0.08)" : "rgba(4, 7, 4, 0.18)";
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.font = `${this.fontSize}px monospace`;
    ctx.textBaseline = "top";

    const headThreshold = this.diving ? 0.9 : 0.975;

    for (let i = 0; i < this.columnDrops.length; i++) {
      const glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      const x = i * this.fontSize;
      const y = this.columnDrops[i] * this.fontSize;

      const isHead = Math.random() > headThreshold;
      ctx.fillStyle = isHead ? "#c8ffd8" : "rgba(40, 200, 90, 0.75)";
      ctx.fillText(glyph, x, y);

      if (y > this.height && Math.random() > 0.975) {
        this.columnDrops[i] = 0;
      } else {
        this.columnDrops[i] += this.speedMultiplier;
      }
    }
  }
}
