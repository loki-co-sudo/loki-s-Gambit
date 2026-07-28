import { sleep } from "../util/sleep";

export interface MissionClearOverlayElements {
  overlayEl: HTMLElement;
  titleEl: HTMLElement;
}

/**
 * ミッション完了時に3秒ほど表示し、弾けるように縮んで消える「MISSION CLEAR」演出
 * (2026-07-28新設、ユーザー要望4)。ショック演出やボス戦突入などの専属演出と重なる
 * ミッション(`Mission.skipCompletionFx`)では呼び出し元がそもそも呼ばない想定。
 */
export class MissionClearOverlay {
  constructor(private readonly el: MissionClearOverlayElements) {}

  async show(missionTitle: string): Promise<void> {
    this.el.titleEl.textContent = missionTitle;
    this.el.overlayEl.classList.remove("hidden", "mission-clear-overlay--out");
    // reflowを挟まないと、直前のhidden解除とin付与が同一フレームでまとめられ、
    // CSSアニメーション(mission-clear-in)が再生されないことがあるため一旦強制する。
    void this.el.overlayEl.offsetWidth;
    this.el.overlayEl.classList.add("mission-clear-overlay--in");
    await sleep(3000);
    this.el.overlayEl.classList.remove("mission-clear-overlay--in");
    this.el.overlayEl.classList.add("mission-clear-overlay--out");
    await sleep(220);
    this.el.overlayEl.classList.add("hidden");
    this.el.overlayEl.classList.remove("mission-clear-overlay--out");
  }
}
