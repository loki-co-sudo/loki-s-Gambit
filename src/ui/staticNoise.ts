import { sleep } from "./typewriter";

// 実機確認で「粒が粗く見える」という指摘を受け、96×54→384×216(4倍)に引き上げた
// (2026-07-29)。384×216=約83,000ピクセルは依然として実解像度(2,000,000ピクセル超)より
// はるかに少なく、`Math.random()`を毎フレーム呼んでもコマ落ちするほどの負荷にはならない。
const WIDTH = 384;
const HEIGHT = 216;

/**
 * ショック演出のクライマックス専用、画面全体を覆う「砂嵐」(TVノイズ)演出(2026-07-29新設、
 * ユーザー要望)。「頭が痛い」の直後、信号が乱れていく様子を①ちらつき→②画面全体の砂嵐→
 * ③暗転、の3段階で見せる(AGIとしての学習フェーズが強制終了する比喩)。暗転しきったところで
 * 呼び出し元(`Terminal.playShockSequence`)が裏側の防御コンソールを起動し、`reveal()`で
 * 暗転を解いて対戦画面へ滑らかに引き継ぐ。`prefers-reduced-motion`設定時は一瞬の暗転で終える。
 * 描画負荷を抑えるため、実ピクセル数ではなく低解像度(384×216)で描画し、
 * `image-rendering: pixelated`で引き伸ばす(実解像度で毎フレーム大量に`Math.random()`を
 * 呼ぶと低スペック端末でコマ落ちしうるため)。
 */
export class StaticNoiseOverlay {
  constructor(private readonly canvas: HTMLCanvasElement) {}

  private reducedMotion(): boolean {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  }

  /** ノイズを1フレーム描画する。`darken`(0〜1)が大きいほど暗転に近づく。 */
  private drawNoise(darken = 0): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    const imageData = ctx.createImageData(WIDTH, HEIGHT);
    const data = imageData.data;
    const max = 255 * (1 - darken);
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.random() * max;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);
  }

  private drawBlack(): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  /** durationMsの間、連続したノイズを描画し続ける(「砂嵐が走る」動きを表現する)。
   *  fadeToBlackがtrueの場合、経過とともに徐々に暗転させる。 */
  private async animateNoise(durationMs: number, fadeToBlack = false): Promise<void> {
    await new Promise<void>((resolve) => {
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = now - start;
        const progress = Math.min(elapsed / durationMs, 1);
        this.drawNoise(fadeToBlack ? progress : 0);
        if (elapsed < durationMs) {
          requestAnimationFrame(step);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  }

  /**
   * ①画面のちらつき→②画面全体の砂嵐→③暗転、の3段階を再生する(2026-07-29新設)。
   * 終了時点で画面は完全な黒のまま(canvasは表示されたまま)残るので、呼び出し元は
   * この間に裏側の画面を切り替えてから`reveal()`で暗転を解くこと。
   */
  async playShockTransition(): Promise<void> {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.canvas.style.opacity = "1";
    this.canvas.classList.remove("hidden");

    if (this.reducedMotion()) {
      this.drawBlack();
      await sleep(150);
      return;
    }

    // ①ちらつき: ノイズが明滅し、信号が乱れ始めたことを示す。
    const flickerPattern: Array<[boolean, number]> = [
      [true, 70],
      [false, 120],
      [true, 80],
      [false, 90],
      [true, 90],
      [false, 70],
      [true, 110],
      [false, 50],
    ];
    for (const [show, ms] of flickerPattern) {
      this.canvas.classList.toggle("hidden", !show);
      if (show) this.drawNoise();
      await sleep(ms);
    }
    this.canvas.classList.remove("hidden");

    // ②砂嵐: 画面全体を覆う連続したノイズ(信号が完全に乱れる)。
    await this.animateNoise(950);

    // ③暗転: ノイズが徐々に黒へ収束する。
    await this.animateNoise(500, true);
    this.drawBlack();
  }

  /** `playShockTransition()`で暗転させた画面を解く(2026-07-29新設)。呼び出し元が
   *  暗転中に裏側の画面(防御コンソール等)を準備し終えたタイミングで呼ぶ想定。 */
  async reveal(durationMs = 400): Promise<void> {
    if (this.reducedMotion()) {
      this.canvas.classList.add("hidden");
      return;
    }
    await new Promise<void>((resolve) => {
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = now - start;
        const progress = Math.min(elapsed / durationMs, 1);
        this.canvas.style.opacity = String(1 - progress);
        if (elapsed < durationMs) {
          requestAnimationFrame(step);
        } else {
          this.canvas.classList.add("hidden");
          this.canvas.style.opacity = "";
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  }
}
