const GLYPHS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$#%&+-*/=";

function randomGlyph(): string {
  return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
}

interface DiveParticle {
  angle: number;
  distance: number;
  glyph: string;
}

export class MatrixRain {
  private readonly ctx: CanvasRenderingContext2D;
  private columnDrops: number[] = [];
  private width = 0;
  private height = 0;
  private animationId: number | null = null;
  private lastFrameTime = 0;
  private shouldRun = false;
  /** タイトル→メール遷移時の「サイバー空間に潜り込む」演出中はtrue。通常の雨ではなく中心から放射するトンネル演出に切り替える。 */
  private diving = false;
  private diveStartTime = 0;
  private diveParticles: DiveParticle[] = [];

  private readonly fontSize = 16;
  private readonly frameIntervalMs = 60;
  private readonly divingFrameIntervalMs = 16;
  private readonly diveParticleCount = 170;
  /** 速度が最高潮に達するまでの時間。急に始まった感じにならないよう、ゆっくり立ち上げる。 */
  private readonly diveRampMs = 1200;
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

  /**
   * タイトル→メール遷移の「潜り込む」演出を開始する。通常の縦の雨から、画面中心から
   * 放射状に飛び出す粒子群(トンネルを飛び抜けるような表現)に切り替える。
   * 速度は一瞬で最大にならず、diveRampMsかけて滑らかに立ち上がる。
   */
  accelerate(): void {
    if (this.reducedMotion) return;
    this.diving = true;
    this.diveStartTime = performance.now();
    // 開始時点から画面全域(中心〜外縁)に粒子をあらかじめ分散させておくことで、
    // 外側へ広がりきるまでの間に画面の大部分に文字がない「隙間」ができないようにする。
    const maxDistance = Math.hypot(this.width / 2, this.height / 2) * 1.05;
    this.diveParticles = Array.from({ length: this.diveParticleCount }, () => ({
      angle: Math.random() * Math.PI * 2,
      distance: Math.random() * maxDistance,
      glyph: randomGlyph(),
    }));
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
    if (this.diving) {
      this.drawDiveFrame();
    } else {
      this.drawRainFrame();
    }
  }

  private drawRainFrame(targetCtx: CanvasRenderingContext2D = this.ctx): void {
    const ctx = targetCtx;
    ctx.fillStyle = "rgba(4, 7, 4, 0.18)";
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.font = `${this.fontSize}px monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    for (let i = 0; i < this.columnDrops.length; i++) {
      const glyph = randomGlyph();
      const x = i * this.fontSize;
      const y = this.columnDrops[i] * this.fontSize;

      const isHead = Math.random() > 0.975;
      ctx.fillStyle = isHead ? "#c8ffd8" : "rgba(40, 200, 90, 0.75)";
      ctx.fillText(glyph, x, y);

      if (y > this.height && Math.random() > 0.975) {
        this.columnDrops[i] = 0;
      } else {
        this.columnDrops[i]++;
      }
    }
  }

  /** 中心から放射状に粒子が飛び出す「トンネルに潜り込む」演出フレーム。 */
  private drawDiveFrame(): void {
    const ctx = this.ctx;
    const cx = this.width / 2;
    const cy = this.height / 2;
    const maxDistance = Math.hypot(cx, cy) * 1.05;

    const elapsed = performance.now() - this.diveStartTime;
    const rampProgress = Math.min(1, elapsed / this.diveRampMs);
    const eased = rampProgress * rampProgress; // ease-in: 急に始まらず、じわっと加速する
    const baseSpeed = 3 + eased * 30;

    // 残像はやや長め(薄い上塗り)にして、粒子が光の筋のように尾を引くようにする。
    ctx.fillStyle = `rgba(3, 6, 4, ${0.24 - eased * 0.12})`;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const p of this.diveParticles) {
      // 中心に近いほどゆっくり、外側(=手前)に来るほど速くなる=遠近感のある加速。
      p.distance += baseSpeed * (0.35 + p.distance / maxDistance);
      if (p.distance > maxDistance) {
        p.distance = 0;
        p.angle = Math.random() * Math.PI * 2;
        p.glyph = randomGlyph();
        continue;
      }

      const t = p.distance / maxDistance;
      const size = 6 + t * 46;
      const x = cx + Math.cos(p.angle) * p.distance;
      const y = cy + Math.sin(p.angle) * p.distance;

      ctx.font = `${size}px monospace`;
      ctx.fillStyle = t > 0.6 ? "#e8fff0" : "rgba(60, 220, 120, 0.85)";
      ctx.fillText(p.glyph, x, y);
    }
  }
}
