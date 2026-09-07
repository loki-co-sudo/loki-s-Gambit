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
  private frameDelta = 16;
  private shouldRun = false;
  /** タイトル→メール遷移時の「サイバー空間に潜り込む」演出中はtrue。通常の雨ではなく中心から放射するトンネル演出に切り替える。 */
  private diving = false;
  private diveStartTime = 0;
  private diveParticles: DiveParticle[] = [];

  private readonly fontSize = 16;
  private readonly frameIntervalMs = 60;
  private readonly divingFrameIntervalMs = 16;
  private readonly diveParticleCount = 300;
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
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const columnCount = Math.ceil(this.width / this.fontSize);
    this.columnDrops = new Array(columnCount).fill(0).map(() => Math.floor(Math.random() * this.height / this.fontSize));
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
      this.frameDelta = Math.min(time - this.lastFrameTime, 50);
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
    const eased = Math.pow(rampProgress, 3); // Brief anticipation, then a steep acceleration.
    const baseSpeed = maxDistance * (.0015 + eased * .105) * this.frameDelta / 16.667;

    ctx.fillStyle = "#030809";
    ctx.fillRect(0, 0, this.width, this.height);
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxDistance * .65);
    glow.addColorStop(0, `rgba(36, 239, 143, ${.1 + eased * .2})`);
    glow.addColorStop(1, "rgba(3, 8, 9, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, this.width, this.height);
    // Expanding perspective gates give the tunnel depth as the camera accelerates.
    // Integral of the speed curve: gates keep their top speed after the ramp.
    const cruise = Math.max(0, elapsed - this.diveRampMs) / this.diveRampMs;
    const travel = elapsed * .0001 + .95 * Math.pow(rampProgress, 4) + 3.8 * cruise;
    for (let gate = 0; gate < 5; gate++) {
      const depth = (gate / 5 + travel) % 1;
      const radius = 18 + depth * depth * maxDistance * 1.25;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius, radius * .68, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(45, 235, 167, ${Math.sin(depth * Math.PI) * (.1 + eased * .18)})`;
      ctx.lineWidth = .7 + depth;
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const p of this.diveParticles) {
      p.distance += baseSpeed * (0.2 + 1.4 * p.distance / maxDistance);
      if (p.distance > maxDistance) {
        p.distance = maxDistance * .035;
        p.angle = Math.random() * Math.PI * 2;
        p.glyph = randomGlyph();
      }
      const t = p.distance / maxDistance;
      const x = cx + Math.cos(p.angle) * p.distance;
      const y = cy + Math.sin(p.angle) * p.distance;
      const tail = Math.max(1, p.distance - maxDistance * (.012 + eased * .58) * t);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(p.angle) * tail, cy + Math.sin(p.angle) * tail);
      ctx.lineTo(x, y);
      const color = p.angle % 1.1 < .16 ? "56, 213, 255" : "70, 255, 145";
      ctx.strokeStyle = `rgba(${color}, ${Math.min(.9, .12 + t * .9)})`;
      ctx.lineWidth = .6 + t * 1.5;
      ctx.stroke();
      // Small fragments keep the data-space identity without oversized glyphs.
      if (p.angle % .7 < .12) {
        ctx.font = `${8 + t * 5}px monospace`;
        ctx.fillStyle = `rgba(174, 255, 207, ${t * .85})`;
        ctx.fillText(p.glyph, x, y);
      }
    }
  }
}
