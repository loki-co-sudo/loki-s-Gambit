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
  /** 波紋演出中、歪ませる前の「素の雨」を保持しておくオフスクリーンバッファ。 */
  private readonly rippleBuffer: HTMLCanvasElement;
  private readonly rippleBufferCtx: CanvasRenderingContext2D;
  /**
   * 波紋の歪みを計算する低解像度バッファ。文字は輪郭が鋭いため、フル解像度のまま
   * 輪帯をクリップして重ね描きすると境界で千切れて見える。縮小した解像度でピクセル単位の
   * 放射方向サンプリングを行ってから拡大描画することで、継ぎ目のない滑らかな波紋にする。
   */
  private readonly rippleLowRes: HTMLCanvasElement;
  private readonly rippleLowResCtx: CanvasRenderingContext2D;
  private readonly rippleDownscale = 4;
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
  /** ENTERタップ直後、中心にしずくを落としたような水面の波紋が広がる演出中はtrue。 */
  private rippling = false;
  private rippleStartTime = 0;

  private readonly fontSize = 16;
  private readonly frameIntervalMs = 60;
  private readonly divingFrameIntervalMs = 16;
  private readonly ripplingFrameIntervalMs = 16;
  private readonly diveParticleCount = 170;
  /** 速度が最高潮に達するまでの時間。急に始まった感じにならないよう、ゆっくり立ち上げる。 */
  private readonly diveRampMs = 1200;
  /** 波紋演出の再生時間。タイトル画面側のsleep(700ms)と合わせる。 */
  private readonly rippleDurationMs = 700;
  private readonly reducedMotion: boolean;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context not available");
    this.ctx = ctx;
    this.rippleBuffer = document.createElement("canvas");
    const rippleBufferCtx = this.rippleBuffer.getContext("2d");
    if (!rippleBufferCtx) throw new Error("2D canvas context not available");
    this.rippleBufferCtx = rippleBufferCtx;
    this.rippleLowRes = document.createElement("canvas");
    const rippleLowResCtx = this.rippleLowRes.getContext("2d", { willReadFrequently: true });
    if (!rippleLowResCtx) throw new Error("2D canvas context not available");
    this.rippleLowResCtx = rippleLowResCtx;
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
    this.rippleBuffer.width = this.width;
    this.rippleBuffer.height = this.height;
    this.rippleLowRes.width = Math.max(2, Math.round(this.width / this.rippleDownscale));
    this.rippleLowRes.height = Math.max(2, Math.round(this.height / this.rippleDownscale));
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
    this.rippling = false;
    this.diving = true;
    this.diveStartTime = performance.now();
    // 波打つ演出はトンネルに潜り込む前の前振りであり、潜り込み始めた瞬間からは文字が
    // 途切れず流れ続けている必要がある。全粒子を中心付近(distance = 0〜80)からだけ
    // 発生させると、外側へ広がりきるまでの間画面の大部分に文字がない「隙間」ができて
    // しまうため、開始時点から画面全域(中心〜外縁)に粒子をあらかじめ分散させておく。
    const maxDistance = Math.hypot(this.width / 2, this.height / 2) * 1.05;
    this.diveParticles = Array.from({ length: this.diveParticleCount }, () => ({
      angle: Math.random() * Math.PI * 2,
      distance: Math.random() * maxDistance,
      glyph: randomGlyph(),
    }));
  }

  /**
   * ENTERタップ直後の「中心にしずくを落とした水面」の波紋演出を開始する。
   * 画面中心から輪状の歪みが外側へ伝わりながら振幅が減衰していく、実際の水紋に近い見た目にする。
   */
  ripple(): void {
    if (this.reducedMotion) return;
    this.rippling = true;
    this.rippleStartTime = performance.now();
    // バッファをそれまでの雨の続きから始める(いきなり空の画面から降り直したように見えないように)。
    this.rippleBufferCtx.drawImage(this.canvas, 0, 0);
  }

  clear(): void {
    this.ctx.fillStyle = "#000000";
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  private resumeAnimation(): void {
    if (this.reducedMotion || this.animationId != null) return;
    const loop = (time: number) => {
      this.animationId = requestAnimationFrame(loop);
      const interval = this.diving
        ? this.divingFrameIntervalMs
        : this.rippling
          ? this.ripplingFrameIntervalMs
          : this.frameIntervalMs;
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
    } else if (this.rippling) {
      this.drawRippleFrame();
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

  /**
   * 中心にしずくを落とした水面のような波紋フレーム。歪んでいない「素の雨」を毎フレーム
   * オフスクリーンバッファに描き、低解像度バッファ上でピクセル単位の放射方向サンプリングを
   * 行ってから拡大して可視キャンバスへ描くことで、実際の水紋の屈折のような見た目を作る。
   * 波紋を可視キャンバス自身に重ね描きしてしまうと、輪が通過するたびに歪みが蓄積して
   * 放射状の尾を引く筋になってしまうため、常に無歪みのバッファから汲み直す必要がある。
   * 輪の半径は時間とともに外側へ伝わり、振幅は伝わるほど・時間が経つほど減衰する。
   */
  private drawRippleFrame(): void {
    this.drawRainFrame(this.rippleBufferCtx);

    const ctx = this.ctx;
    const cx = this.width / 2;
    const cy = this.height / 2;
    const maxRadius = Math.hypot(cx, cy) * 1.05;

    const elapsed = performance.now() - this.rippleStartTime;
    const progress = Math.min(1, elapsed / this.rippleDurationMs);
    const eased = 1 - (1 - progress) * (1 - progress); // ease-out: 伝わるほど広がる勢いが弱まる
    const waveRadius = maxRadius * eased;

    const bandHalfWidth = Math.max(28, Math.min(this.width, this.height) * 0.05);
    const attack = Math.min(1, progress / 0.18);
    // 立ち上がりは速く、その後は輪が広がるにつれて振幅が弱まっていく(実際の水紋のように減衰する)。
    const envelope = Math.sin((attack * Math.PI) / 2) * (1 - progress * 0.82);
    const amplitude = bandHalfWidth * 0.55 * envelope;

    if (amplitude < 0.4) {
      ctx.drawImage(this.rippleBuffer, 0, 0);
      return;
    }

    const lw = this.rippleLowRes.width;
    const lh = this.rippleLowRes.height;
    const downscaleX = this.width / lw;
    const downscaleY = this.height / lh;
    const lowCtx = this.rippleLowResCtx;
    lowCtx.drawImage(this.rippleBuffer, 0, 0, lw, lh);

    const lcx = cx / downscaleX;
    const lcy = cy / downscaleY;
    const lWaveRadius = waveRadius / downscaleX;
    const lBandHalfWidth = bandHalfWidth / downscaleX;
    const lAmplitude = amplitude / downscaleX;
    const rInner = Math.max(0, lWaveRadius - lBandHalfWidth);
    const rOuter = lWaveRadius + lBandHalfWidth;

    const minX = Math.max(0, Math.floor(lcx - rOuter));
    const maxX = Math.min(lw - 1, Math.ceil(lcx + rOuter));
    const minY = Math.max(0, Math.floor(lcy - rOuter));
    const maxY = Math.min(lh - 1, Math.ceil(lcy + rOuter));

    if (maxX >= minX && maxY >= minY) {
      const srcImage = lowCtx.getImageData(0, 0, lw, lh);
      const src = srcImage.data;
      const dst = new Uint8ClampedArray(src);

      for (let y = minY; y <= maxY; y++) {
        const dy = y - lcy;
        for (let x = minX; x <= maxX; x++) {
          const dx = x - lcx;
          const r = Math.hypot(dx, dy);
          if (r < rInner || r > rOuter || r < 0.001) continue;

          // 輪帯の断面をサイン波1周期分にして、盛り上がり(crest)と沈み込み(trough)を持つ波形にする。
          const offset = lAmplitude * Math.sin(((r - lWaveRadius) / lBandHalfWidth) * Math.PI);
          const srcR = r - offset;
          const sx = Math.max(0, Math.min(lw - 1, Math.round(lcx + (dx * srcR) / r)));
          const sy = Math.max(0, Math.min(lh - 1, Math.round(lcy + (dy * srcR) / r)));

          const di = (y * lw + x) * 4;
          const si = (sy * lw + sx) * 4;
          dst[di] = src[si];
          dst[di + 1] = src[si + 1];
          dst[di + 2] = src[si + 2];
          dst[di + 3] = src[si + 3];
        }
      }

      srcImage.data.set(dst);
      lowCtx.putImageData(srcImage, 0, 0);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.rippleLowRes, 0, 0, this.width, this.height);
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
