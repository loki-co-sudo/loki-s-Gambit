import { sleep } from "../util/sleep";

export interface MissionClearOverlayElements {
  overlayEl: HTMLElement;
  titleEl: HTMLElement;
  actionsEl: HTMLElement;
  closeBtnEl: HTMLButtonElement;
  mailBtnEl: HTMLButtonElement;
}

/** `MissionClearOverlay.show()`の戻り値。呼び出し元(main.ts)がどちらへ遷移するか判断する。 */
export type MissionClearChoice = "close" | "mail";

/**
 * ミッション完了時に弾けるように現れる「MISSION CLEAR」演出(2026-07-28新設、ユーザー要望4)。
 * ショック演出やボス戦突入などの専属演出と重なるミッション(`Mission.skipCompletionFx`)では
 * 呼び出し元がそもそも呼ばない想定。
 * **「閉じる(ターミナルに戻る)」「メール画面へ」の二択ボタン(2026-07-31新設、ユーザー要望3)**:
 * 以前は3秒の自動タイムアウトで消えていたが、クリア後にどちらの画面へ進みたいかは
 * プレイヤーごとに異なる(次の調査を続けたいか、届いた新しいメールを見に行きたいか)ため、
 * バーストの余韻(700ms)を挟んだ後はボタン操作待ちに切り替えた。
 */
export class MissionClearOverlay {
  constructor(private readonly el: MissionClearOverlayElements) {}

  async show(missionTitle: string): Promise<MissionClearChoice> {
    this.el.titleEl.textContent = missionTitle;
    this.el.actionsEl.classList.add("hidden");
    this.el.overlayEl.classList.remove("hidden", "mission-clear-overlay--out");
    // reflowを挟まないと、直前のhidden解除とin付与が同一フレームでまとめられ、
    // CSSアニメーション(mission-clear-in)が再生されないことがあるため一旦強制する。
    void this.el.overlayEl.offsetWidth;
    this.el.overlayEl.classList.add("mission-clear-overlay--in");
    await sleep(700);
    this.el.actionsEl.classList.remove("hidden");

    const choice = await new Promise<MissionClearChoice>((resolve) => {
      const onClose = () => finish("close");
      const onMail = () => finish("mail");
      const finish = (value: MissionClearChoice) => {
        this.el.closeBtnEl.removeEventListener("click", onClose);
        this.el.mailBtnEl.removeEventListener("click", onMail);
        resolve(value);
      };
      this.el.closeBtnEl.addEventListener("click", onClose);
      this.el.mailBtnEl.addEventListener("click", onMail);
    });

    this.el.overlayEl.classList.remove("mission-clear-overlay--in");
    this.el.overlayEl.classList.add("mission-clear-overlay--out");
    await sleep(220);
    this.el.overlayEl.classList.add("hidden");
    this.el.overlayEl.classList.remove("mission-clear-overlay--out");
    return choice;
  }
}
