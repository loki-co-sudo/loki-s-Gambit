import { Mission, MissionManager } from "../missions/missionManager";

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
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
    // 対応中(受注済み・未完了)のミッションのみ詳細に留まらせる(2026-07-28修正)。
    // ミッション中は元メール本文を表示し続けたいが(受注元メールにパスワード等が
    // 書かれているため)、完了後まで居座ると次の新着メールに気づけなくなる。
    // flavor mail(kind: "info")は受注の概念がなく常にaccepted:falseのままなので、
    // 「!completed」だけの判定だと開いたきり受信トレイへ戻れなくなってしまう
    // (advisor指摘)。「accepted && !completed」という対応中判定に絞ることで両対応する。
    const selected = this.selectedId ? this.missions.missions.find((m) => m.id === this.selectedId) : undefined;
    if (selected && !(selected.accepted && !selected.completed)) {
      this.selectedId = null;
    }
    // ゲーティングで隠れたミッションが選択済みのまま(URLの様な永続状態はないが念のため)残ることは
    // ないはずだが、防御的に可視性を再チェックしてから詳細/一覧を出し分ける。
    if (this.selectedId && this.isVisible(this.selectedId)) {
      this.container.appendChild(this.buildDetail(this.selectedId));
    } else {
      this.selectedId = null;
      this.container.appendChild(this.buildList());
    }
  }

  /** 前提ミッション(`requiresMissionId`)が未完了なら受信トレイに出さない(2026-07-27新設のゲーティング)。
   *  design memo「受信トレイのゲーティング」参照。真の時系列シャッフル(T6先出し等)とは、
   *  表示順(`mail.displayOrder`)側で別途対応する前提のため、ここでは単純な前提完了判定のみ行う。 */
  private isVisible(missionId: string): boolean {
    const mission = this.missions.missions.find((m) => m.id === missionId);
    if (!mission) return false;
    if (!mission.requiresMissionId) return true;
    const prerequisite = this.missions.missions.find((m) => m.id === mission.requiresMissionId);
    return prerequisite?.completed ?? false;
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

    // 一般的なメールアプリと同様、新しいものが上にくるように並べ替える。
    // `displayOrder`(受信トレイの並び順)は表示用の`timestamp`文字列とは独立に管理しており、
    // 将来「真の時系列」と「プレイヤーへの提示順」をズラす演出を入れても、
    // 並び順のロジック自体はここを変更せずに済む(design memo「真の時系列と提示順序」参照)。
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
    // flavor mail(kind: "info")は控えめな見た目にする(2026-07-28新設)。開始時の既読
    // バックログが数十通並んでも、対応が必要なメールが埋もれて見えなくならないようにする狙い。
    item.className = `mail-row${unread ? " mail-row--unread" : ""}${mission.isGig ? " mail-row--gig" : ""}${mission.kind === "info" ? " mail-row--info" : ""}`;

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
    if (mission.isGig) {
      const badge = document.createElement("span");
      badge.className = "mail-row__gig-badge";
      badge.textContent = "裏バイト";
      subject.prepend(badge, " ");
    }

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
      // render()経由ではなく直接詳細を組み立てる(2026-07-28新設)。render()冒頭の
      // 「対応中でなければ一覧へ戻す」判定(スティッキネス制御)は、タブ切替等でMAILへ
      // 戻ってきた際にのみ働かせたい。クリック直後にrender()を呼ぶと、まだ未受注の
      // 通常メールやflavor mail(常にaccepted:false)がその判定で即座に弾かれ、
      // 開いた瞬間に一覧へ戻されてしまう。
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
    detail.className = `mail-detail${mission.isGig ? " mail-detail--gig" : ""}`;

    if (mission.isGig) {
      const gigBanner = document.createElement("div");
      gigBanner.className = "mail-detail__gig-banner";
      gigBanner.textContent = "裏バイト — メインの依頼とは別口の単発仕事(受けなくても本編は進む)";
      detail.appendChild(gigBanner);
    }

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

    // flavor mail(kind: "info")は受注・完了の概念を持たない読み物メールのため、
    // 「▶ ミッション開始」のCTA自体を出さない(2026-07-28新設)。
    if (mission.kind !== "info") {
      const ctaParagraph = document.createElement("p");
      ctaParagraph.className = "mail-detail__cta-line";
      const link = document.createElement("a");
      link.href = "#";
      link.className = "mail-link";
      link.textContent = mission.accepted ? "▶ ミッションを再開する" : "▶ ミッション開始";
      link.addEventListener("click", (e) => {
        e.preventDefault();
        // ミッション中は受注元メールの本文を表示し続けたい(パスワード等がメール本文に
        // 書かれているため、ミッション中に一覧へ戻されると読めなくなる、というユーザー指摘)。
        // selectedIdをnullに戻さないことで、TERMINALを閉じてMAILへ戻った際も
        // このメールの詳細がそのまま出る(design memo「ミッションの区切り」参照)。
        this.onStartMission(mission.id);
      });
      ctaParagraph.appendChild(link);
      detail.appendChild(ctaParagraph);
    }

    wrapper.appendChild(detail);
    return wrapper;
  }
}
