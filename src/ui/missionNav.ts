import { Mission } from "../missions/missionManager";
import { isNarrowViewport } from "./viewport";

export interface MissionNavElements {
  overlayEl: HTMLElement;
  windowEl: HTMLElement;
  titleEl: HTMLElement;
  screenEl: HTMLElement;
  closeBtnEl: HTMLButtonElement;
  collapseBtnEl: HTMLButtonElement;
}

/**
 * 各モードの初回ミッション向けの手順ナビゲーション小窓(2026-07-28新設、ユーザー要望)。
 * 「序盤ミッションの難易度が高い」「モノローグ窓のようなナビゲーションが欲しい」という
 * フィードバックを受け、`Mission.briefing`をステップとして常時表示する。`ThoughtWindow`
 * (内心の独白専用、演出終了時に自動でclear/hideされる)とは表示の持続時間・目的が異なるため、
 * 独立したクラスとして新設した(演出のclear/hideに巻き込まれるとナビゲーションが消えてしまう)。
 * 呼び出し元(main.ts)が「どのミッションで表示するか(=各モードの初回ミッション)」を判断し、
 * 表示/非表示を呼び分ける想定。プレイヤーが閉じるボタンで能動的に閉じられる。
 *
 * **折りたたみ機能(2026-07-28追加)**: パーツ選択モードでは COMMAND BUILDER が画面の
 * かなりの面積を占めるため、この窓がコマンドチップの上に重なり操作を妨げてしまう
 * (実機確認で発見)。タイトルバーだけ残してステップ一覧を畳める▼/▲ボタンを追加し、
 * 邪魔な時はワンタップで退避できるようにした。既定は展開(初心者がまず手順を見られるように)。
 *
 * **スマホ幅(2026-12-26)**: 画面上部の1行の帯として畳んだ状態で出す(`mobile.css`)。帯のどこを
 * タップしても開閉する。下へ向かって開くため、矢印の向きは PC 幅と逆になる。
 */
export class MissionNav {
  private collapsed = false;

  constructor(
    private readonly el: MissionNavElements,
    onClose?: () => void,
  ) {
    this.el.closeBtnEl.addEventListener("click", () => {
      this.hide();
      onClose?.();
    });
    this.el.collapseBtnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      this.toggleCollapse();
    });
    this.el.titleEl.addEventListener("click", () => {
      if (isNarrowViewport()) this.toggleCollapse();
    });
  }

  private toggleCollapse(): void {
    this.setCollapsed(!this.collapsed);
  }

  private setCollapsed(collapsed: boolean): void {
    this.collapsed = collapsed;
    this.el.windowEl.classList.toggle("mission-nav-window--collapsed", collapsed);
    this.el.collapseBtnEl.textContent = collapsed !== isNarrowViewport() ? "▲" : "▼";
  }

  show(mission: Mission): void {
    this.setCollapsed(isNarrowViewport());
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
