import { Mission } from "../missions/missionManager";

export interface MissionNavElements {
  overlayEl: HTMLElement;
  titleEl: HTMLElement;
  screenEl: HTMLElement;
  closeBtnEl: HTMLButtonElement;
}

/**
 * 各モードの初回ミッション向けの手順ナビゲーション小窓(2026-07-28新設、ユーザー要望)。
 * 「序盤ミッションの難易度が高い」「モノローグ窓のようなナビゲーションが欲しい」という
 * フィードバックを受け、`Mission.briefing`をステップとして常時表示する。`ThoughtWindow`
 * (内心の独白専用、演出終了時に自動でclear/hideされる)とは表示の持続時間・目的が異なるため、
 * 独立したクラスとして新設した(演出のclear/hideに巻き込まれるとナビゲーションが消えてしまう)。
 * 呼び出し元(main.ts)が「どのミッションで表示するか(=各モードの初回ミッション)」を判断し、
 * 表示/非表示を呼び分ける想定。プレイヤーが閉じるボタンで能動的に閉じられる。
 */
export class MissionNav {
  constructor(
    private readonly el: MissionNavElements,
    onClose?: () => void,
  ) {
    this.el.closeBtnEl.addEventListener("click", () => {
      this.hide();
      onClose?.();
    });
  }

  show(mission: Mission): void {
    this.el.titleEl.textContent = `ナビゲーション — ${mission.title}`;
    this.el.screenEl.replaceChildren();
    mission.briefing.forEach((step, i) => {
      const row = document.createElement("div");
      row.className = "mission-nav-step";
      const num = document.createElement("span");
      num.className = "mission-nav-step__num";
      num.textContent = String(i + 1);
      const text = document.createElement("span");
      text.className = "mission-nav-step__text";
      text.textContent = step;
      row.append(num, text);
      this.el.screenEl.appendChild(row);
    });
    this.el.overlayEl.classList.remove("hidden");
  }

  hide(): void {
    this.el.overlayEl.classList.add("hidden");
  }
}
