import { Mission, MissionManager } from "../missions/missionManager";

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
}

/** 移行期間中だけ missionManager.ts に残る旧 handler / Meridian メールをUIから完全に隠す。 */
function isRetiredLegacyMission(mission: Mission): boolean {
  return (
    mission.mail.from === "handler@shadow-net.onion" ||
    mission.mail.from.endsWith("@meridian-research.biz")
  );
}

export class MailView {
  private selectedId: string | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly missions: MissionManager,
    private readonly onStartMission: (missionId: string) => void,
  ) {}

  render(): void {
    this.container.replaceChildren();
    const selected = this.selectedId
      ? this.missions.missions.find((m) => m.id === this.selectedId && !isRetiredLegacyMission(m))
      : undefined;
    if (selected && !(selected.accepted && !selected.completed)) {
      this.selectedId = null;
    }
    if (this.selectedId && this.isVisible(this.selectedId)) {
      this.container.appendChild(this.buildDetail(this.selectedId));
    } else {
      this.selectedId = null;
      this.container.appendChild(this.buildList());
    }
  }

  private isVisible(missionId: string): boolean {
    const mission = this.missions.missions.find(
      (m) => m.id === missionId && !isRetiredLegacyMission(m),
    );
    return !!mission && this.missions.isInboxVisible(missionId);
  }

  private buildList(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "mail-app";

    // 現行chapter2.tsが旧M06と同じ互換IDを持つため、旧送信元を落としてからIDも重複排除する。
    const seen = new Set<string>();
    const visibleMissions = this.missions.missions.filter((m) => {
      if (isRetiredLegacyMission(m) || !this.isVisible(m.id) || seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });

    const header = document.createElement("div");
    header.className = "mail-app-header";
    const unreadCount = visibleMissions.filter((m) => !m.read).length;
    header.textContent = unreadCount > 0 ? `受信トレイ (${unreadCount})` : "受信トレイ";
    wrapper.appendChild(header);

    const list = document.createElement("div");
    list.className = "mail-list";

    const sorted = [...visibleMissions].sort((a, b) => b.mail.displayOrder - a.mail.displayOrder);
    for (const mission of sorted) {
      list.appendChild(this.buildListItem(mission));
    }

    wrapper.appendChild(list);
    return wrapper;
  }

  private buildListItem(mission: Mission): HTMLElement {
    const unread = !mission.read;

    const item = document.createElement("button");
    item.type = "button";
    item.className = `mail-row${unread ? " mail-row--unread" : ""}${mission.kind === "info" ? " mail-row--info" : ""}`;

    const avatar = document.createElement("span");
    avatar.className = "mail-avatar";
    avatar.textContent = initialOf(mission.mail.fromName);
    item.appendChild(avatar);

    const main = document.createElement("span");
    main.className = "mail-row__main";

    const topLine = document.createElement("span");
    topLine.className = "mail-row__top";
    const sender = document.createElement("span");
    sender.className = "mail-row__sender";
    sender.textContent = mission.mail.fromName;
    const time = document.createElement("span");
    time.className = "mail-row__time";
    time.textContent = mission.mail.timestamp;
    topLine.append(sender, time);

    const subject = document.createElement("span");
    subject.className = "mail-row__subject";
    subject.textContent = mission.mail.subject;

    const preview = document.createElement("span");
    preview.className = "mail-row__preview";
    preview.textContent = mission.completed
      ? `✓ 完了 — ${mission.mail.preview}`
      : mission.accepted
        ? `対応中 — ${mission.mail.preview}`
        : mission.mail.preview;

    main.append(topLine, subject, preview);
    item.appendChild(main);

    item.addEventListener("click", () => {
      this.selectedId = mission.id;
      this.missions.markRead(mission.id);
      this.container.replaceChildren();
      this.container.appendChild(this.buildDetail(mission.id));
    });

    return item;
  }

  private buildDetail(missionId: string): HTMLElement {
    const mission = this.missions.missions.find(
      (m) => m.id === missionId && !isRetiredLegacyMission(m),
    );
    if (!mission) {
      this.selectedId = null;
      return this.buildList();
    }

    const wrapper = document.createElement("div");
    wrapper.className = "mail-app";

    const toolbar = document.createElement("div");
    toolbar.className = "mail-toolbar";
    const back = document.createElement("button");
    back.type = "button";
    back.className = "mail-back";
    back.textContent = "← 受信トレイ";
    back.addEventListener("click", () => {
      this.selectedId = null;
      this.render();
    });
    toolbar.appendChild(back);
    wrapper.appendChild(toolbar);

    const detail = document.createElement("div");
    detail.className = "mail-detail";

    const subject = document.createElement("h1");
    subject.className = "mail-detail__subject";
    subject.textContent = mission.mail.subject;
    detail.appendChild(subject);

    const senderRow = document.createElement("div");
    senderRow.className = "mail-detail__sender-row";
    const avatar = document.createElement("span");
    avatar.className = "mail-avatar mail-avatar--lg";
    avatar.textContent = initialOf(mission.mail.fromName);
    const senderInfo = document.createElement("span");
    senderInfo.className = "mail-detail__sender-info";
    const senderName = document.createElement("span");
    senderName.className = "mail-detail__sender-name";
    senderName.textContent = mission.mail.fromName;
    const senderAddress = document.createElement("span");
    senderAddress.className = "mail-detail__sender-address";
    senderAddress.textContent = `<${mission.mail.from}>`;
    senderInfo.append(senderName, senderAddress);
    const time = document.createElement("span");
    time.className = "mail-detail__time";
    time.textContent = mission.mail.timestamp;
    senderRow.append(avatar, senderInfo, time);
    detail.appendChild(senderRow);

    const body = document.createElement("div");
    body.className = "mail-detail__body";
    for (const paragraph of mission.mail.body) {
      const p = document.createElement("p");
      p.textContent = paragraph.length > 0 ? paragraph : " ";
      body.appendChild(p);
    }
    detail.appendChild(body);

    if (mission.kind !== "info") {
      const ctaParagraph = document.createElement("p");
      ctaParagraph.className = "mail-detail__cta-line";
      const link = document.createElement("a");
      link.href = "#";
      link.className = "mail-link";
      link.textContent = mission.accepted ? "▶ ミッションを再開する" : "▶ ミッション開始";
      link.addEventListener("click", (e) => {
        e.preventDefault();
        this.onStartMission(mission.id);
      });
      ctaParagraph.appendChild(link);
      detail.appendChild(ctaParagraph);
    }

    wrapper.appendChild(detail);
    return wrapper;
  }
}
