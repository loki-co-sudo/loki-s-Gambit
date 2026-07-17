import { TrainingDrill, TrainingManager } from "../missions/trainingManager";

/** TRAININGアプリ(デスクトップの新アイコン)のリスト→詳細UI。MailViewと同じ構造・CSSクラスを再利用する。 */
export class TrainingView {
  private selectedId: string | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly training: TrainingManager,
    private readonly onStartDrill: (drillId: string) => void,
  ) {}

  render(): void {
    this.container.replaceChildren();
    if (this.selectedId) {
      this.container.appendChild(this.buildDetail(this.selectedId));
    } else {
      this.container.appendChild(this.buildList());
    }
  }

  private buildList(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "mail-app";

    const header = document.createElement("div");
    header.className = "mail-app-header";
    header.textContent = "トレーニング";
    wrapper.appendChild(header);

    const list = document.createElement("div");
    list.className = "mail-list";
    for (const drill of this.training.drills) {
      list.appendChild(this.buildListItem(drill));
    }
    wrapper.appendChild(list);
    return wrapper;
  }

  private buildListItem(drill: TrainingDrill): HTMLElement {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "mail-row";

    const avatar = document.createElement("span");
    avatar.className = "mail-avatar";
    avatar.textContent = drill.toolLabel.charAt(0).toUpperCase();
    item.appendChild(avatar);

    const main = document.createElement("span");
    main.className = "mail-row__main";

    const topLine = document.createElement("span");
    topLine.className = "mail-row__top";
    const sender = document.createElement("span");
    sender.className = "mail-row__sender";
    sender.textContent = drill.toolLabel;
    topLine.appendChild(sender);

    const subject = document.createElement("span");
    subject.className = "mail-row__subject";
    subject.textContent = drill.title;

    const preview = document.createElement("span");
    preview.className = "mail-row__preview";
    preview.textContent = drill.completed ? `✓ クリア済み — ${drill.summary}` : drill.summary;

    main.append(topLine, subject, preview);
    item.appendChild(main);

    item.addEventListener("click", () => {
      this.selectedId = drill.id;
      this.render();
    });

    return item;
  }

  private buildDetail(drillId: string): HTMLElement {
    const drill = this.training.drills.find((d) => d.id === drillId);
    if (!drill) {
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
    back.textContent = "← 一覧";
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
    subject.textContent = `${drill.toolLabel}: ${drill.title}`;
    detail.appendChild(subject);

    const body = document.createElement("div");
    body.className = "mail-detail__body";
    for (const line of drill.briefing) {
      const p = document.createElement("p");
      p.textContent = line.length > 0 ? line : " ";
      body.appendChild(p);
    }
    detail.appendChild(body);

    const ctaParagraph = document.createElement("p");
    ctaParagraph.className = "mail-detail__cta-line";
    const link = document.createElement("a");
    link.href = "#";
    link.className = "mail-link";
    link.textContent = drill.completed ? "▶ もう一度挑戦する" : "▶ 開始する";
    link.addEventListener("click", (e) => {
      e.preventDefault();
      this.selectedId = null;
      this.onStartDrill(drill.id);
    });
    ctaParagraph.appendChild(link);
    detail.appendChild(ctaParagraph);

    wrapper.appendChild(detail);
    return wrapper;
  }
}
