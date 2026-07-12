import { Mission, MissionManager } from "../missions/missionManager";

export class MailView {
  private selectedId: string | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly missions: MissionManager,
    private readonly onSelectMission: (missionId: string) => void,
  ) {}

  render(): void {
    if (this.selectedId) {
      this.renderDetail(this.selectedId);
    } else {
      this.renderList();
    }
  }

  private statusLabel(mission: Mission): string {
    if (mission.completed) return "完了";
    if (mission.accepted) return "対応中";
    return "未読";
  }

  private renderList(): void {
    const items = this.missions.missions
      .map((mission) => {
        const status = this.statusLabel(mission);
        const unreadClass = mission.accepted ? "" : "mail-item--unread";
        return `
          <button type="button" class="mail-item ${unreadClass}" data-id="${mission.id}">
            <span class="mail-item__dot" aria-hidden="true"></span>
            <span class="mail-item__main">
              <span class="mail-item__subject">${mission.mail.subject}</span>
              <span class="mail-item__from">${mission.mail.from}</span>
              <span class="mail-item__preview">${mission.mail.preview}</span>
            </span>
            <span class="mail-item__status mail-item__status--${status}">${status}</span>
          </button>
        `;
      })
      .join("");

    this.container.innerHTML = `
      <div class="mail-header">受信トレイ</div>
      <div class="mail-list">${items}</div>
    `;

    this.container.querySelectorAll<HTMLButtonElement>(".mail-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.selectedId = btn.dataset.id ?? null;
        this.render();
      });
    });
  }

  private renderDetail(missionId: string): void {
    const mission = this.missions.missions.find((m) => m.id === missionId);
    if (!mission) {
      this.selectedId = null;
      this.render();
      return;
    }

    const actionLabel = mission.accepted ? "端末を開く" : "ミッションを開始する";

    this.container.innerHTML = `
      <div class="mail-detail">
        <button type="button" class="mail-back">&lt; 受信トレイに戻る</button>
        <div class="mail-detail__subject">${mission.mail.subject}</div>
        <div class="mail-detail__from">From: ${mission.mail.from}</div>
        <div class="mail-detail__body">${mission.mail.body.join("\n")}</div>
        <button type="button" class="mail-action">${actionLabel}</button>
      </div>
    `;

    this.container.querySelector(".mail-back")?.addEventListener("click", () => {
      this.selectedId = null;
      this.render();
    });

    this.container.querySelector(".mail-action")?.addEventListener("click", () => {
      this.selectedId = null;
      this.onSelectMission(mission.id);
    });
  }
}
