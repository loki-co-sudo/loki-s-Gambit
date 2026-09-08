import { buildCompletionReport, Mission, MissionManager } from "../missions/missionManager";

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
}

export class MailView {
  private selectedId: string | null = null;
  /** 完了報告メールのプレビュー画面を表示中のミッション id(2026-09-07、report 方式)。 */
  private reportPreviewId: string | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly missions: MissionManager,
    private readonly onStartMission: (missionId: string) => void,
    /** 完了報告メールの「送信」が押されたとき(report 方式の正式完了、2026-09-07)。 */
    private readonly onSendReport: (missionId: string) => void = () => {},
    /** プレイヤーの識別名(完了報告メールの `{name}` 置換用、2026-09-07)。 */
    private readonly getPlayerName: () => string = () => "",
    /** 依頼メール本文を開いたとき(既読化と同じ契機。G_KEY の前金入金 = `Mission.onMailOpen` 用)。 */
    private readonly onOpenMission: (missionId: string) => void = () => {},
  ) {}

  render(): void {
    this.container.replaceChildren();
    // プレビュー中のミッションが完了 / 消滅していたら通常表示へ戻す。
    if (this.reportPreviewId) {
      const m = this.missions.missions.find((x) => x.id === this.reportPreviewId);
      if (!m || m.completed || !m.reportReady || !this.isVisible(this.reportPreviewId)) {
        this.reportPreviewId = null;
      }
    }
    if (this.reportPreviewId) {
      this.container.appendChild(this.buildReportPreview(this.reportPreviewId));
      return;
    }
    const selected = this.selectedId
      ? this.missions.missions.find((m) => m.id === this.selectedId)
      : undefined;
    // 詳細を出し続けるのは「対応中(受注済み・未完了)」の間だけ。ただし reportReady(報告待ち)も含める。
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

  /** スマホの「戻る」スワイプ用。1階層戻れたら true(再描画済み)、既に一覧なら false。 */
  goBack(): boolean {
    if (this.reportPreviewId) {
      this.reportPreviewId = null;
      this.render();
      return true;
    }
    if (this.selectedId) {
      this.selectedId = null;
      this.render();
      return true;
    }
    return false;
  }

  /** 受信トレイのゲーティング判定。判定ロジック本体は `MissionManager.isInboxVisible` に
   *  一本化しており(fixメモ D-2)、TERMINAL の `missions` コマンドと同じ結果になる。 */
  private isVisible(missionId: string): boolean {
    return this.missions.isInboxVisible(missionId);
  }

  private buildList(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "mail-app";

    const visibleMissions = this.missions.missions.filter((m) => this.isVisible(m.id));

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
      : mission.reportReady
        ? `報告待ち — ${mission.mail.preview}`
        : mission.accepted
          ? `対応中 — ${mission.mail.preview}`
          : mission.mail.preview;

    main.append(topLine, subject, preview);
    item.appendChild(main);

    item.addEventListener("click", () => {
      this.selectedId = mission.id;
      this.missions.markRead(mission.id);
      this.onOpenMission(mission.id);
      this.container.replaceChildren();
      this.container.appendChild(this.buildDetail(mission.id));
    });

    return item;
  }

  private buildDetail(missionId: string): HTMLElement {
    const mission = this.missions.missions.find((m) => m.id === missionId);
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

    if (mission.kind !== "info" && !mission.completed) {
      const ctaParagraph = document.createElement("p");
      ctaParagraph.className = "mail-detail__cta-line";
      const link = document.createElement("a");
      link.href = "#";
      link.className = "mail-link";
      if (mission.reportReady && mission.completionMode === "report") {
        // 技術条件は満たした。あとは固定文面の完了報告を送るだけ。
        link.textContent = "▶ 調査結果を報告";
        link.addEventListener("click", (e) => {
          e.preventDefault();
          this.reportPreviewId = mission.id;
          this.render();
        });
      } else {
        link.textContent = mission.accepted ? "▶ ミッションを再開する" : "▶ ミッション開始";
        link.addEventListener("click", (e) => {
          e.preventDefault();
          this.onStartMission(mission.id);
        });
      }
      ctaParagraph.appendChild(link);
      detail.appendChild(ctaParagraph);
    }

    wrapper.appendChild(detail);
    return wrapper;
  }

  /** 完了報告メールのプレビュー(To / Subject / Body を確認して「送信」するだけ、2026-09-07)。 */
  private buildReportPreview(missionId: string): HTMLElement {
    const mission = this.missions.missions.find((m) => m.id === missionId);
    if (!mission) {
      this.reportPreviewId = null;
      return this.buildList();
    }
    const report = buildCompletionReport(mission, this.getPlayerName());

    const wrapper = document.createElement("div");
    wrapper.className = "mail-app";

    const toolbar = document.createElement("div");
    toolbar.className = "mail-toolbar";
    const back = document.createElement("button");
    back.type = "button";
    back.className = "mail-back";
    back.textContent = "← 戻る";
    back.addEventListener("click", () => {
      this.reportPreviewId = null;
      this.render();
    });
    toolbar.appendChild(back);
    wrapper.appendChild(toolbar);

    const detail = document.createElement("div");
    detail.className = "mail-detail mail-detail--compose";

    const heading = document.createElement("div");
    heading.className = "mail-compose__heading";
    heading.textContent = "完了報告(内容を確認して送信)";
    detail.appendChild(heading);

    const fields = document.createElement("div");
    fields.className = "mail-compose__fields";
    const field = (label: string, value: string) => {
      const row = document.createElement("div");
      row.className = "mail-compose__field";
      const l = document.createElement("span");
      l.className = "mail-compose__field-label";
      l.textContent = label;
      const v = document.createElement("span");
      v.className = "mail-compose__field-value";
      v.textContent = value;
      row.append(l, v);
      return row;
    };
    fields.append(
      field("To", `${report.toName} <${report.to}>`),
      field("Subject", report.subject),
    );
    detail.appendChild(fields);

    const body = document.createElement("div");
    body.className = "mail-detail__body mail-compose__body";
    for (const paragraph of report.body) {
      const p = document.createElement("p");
      p.textContent = paragraph.length > 0 ? paragraph : " ";
      body.appendChild(p);
    }
    detail.appendChild(body);

    const actions = document.createElement("div");
    actions.className = "mail-compose__actions";
    const send = document.createElement("button");
    send.type = "button";
    send.className = "mail-compose__send";
    send.textContent = "送信";
    send.addEventListener("click", () => {
      const id = mission.id;
      this.reportPreviewId = null;
      this.selectedId = null;
      this.onSendReport(id);
    });
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "mail-compose__cancel";
    cancel.textContent = "戻る";
    cancel.addEventListener("click", () => {
      this.reportPreviewId = null;
      this.render();
    });
    actions.append(cancel, send);
    detail.appendChild(actions);

    wrapper.appendChild(detail);
    return wrapper;
  }
}
