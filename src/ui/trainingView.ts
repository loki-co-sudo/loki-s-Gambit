import { TrainingDrill, TrainingManager } from "../missions/trainingManager";

/**
 * TRAININGアプリ(デスクトップの新アイコン)のUI。MAILの受信トレイ的な「リスト」ではなく、
 * どのツールの練習かが一目でわかる「パネルが並ぶダッシュボード」にすることで、
 * MAILとは視覚的にはっきり区別する(専用CSSクラス`.training-*`、独自のアクセントカラー)。
 * ツールごとに3段階(No.1〜No.3)のパネルを横に並べ、前段をクリアするまで次段は🔒表示にする。
 * パネルをタップすると説明(ブリーフィング)画面を挟み、「▶ 開始する」でコンソールを起動する。
 */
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
      this.container.appendChild(this.buildGrid());
    }
  }

  private buildGrid(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "training-app";

    const header = document.createElement("div");
    header.className = "training-app-header";
    const heading = document.createElement("div");
    heading.className = "training-app-header__heading";
    heading.textContent = "TRAINING";
    const sub = document.createElement("div");
    sub.className = "training-app-header__sub";
    sub.textContent = "ツールごとの練習ドリル(No.1〜No.3の3段階)";
    header.append(heading, sub);
    wrapper.appendChild(header);

    const tools = [...new Set(this.training.drills.map((d) => d.tool))];
    for (const tool of tools) {
      wrapper.appendChild(this.buildToolSection(tool));
    }
    return wrapper;
  }

  private buildToolSection(tool: string): HTMLElement {
    const drills = this.training.drills.filter((d) => d.tool === tool).sort((a, b) => a.tier - b.tier);

    const section = document.createElement("div");
    section.className = "training-tool-section";

    const heading = document.createElement("div");
    heading.className = "training-tool-section__heading";
    heading.textContent = drills[0]?.toolLabel ?? tool;
    section.appendChild(heading);

    const row = document.createElement("div");
    row.className = "training-grid";
    for (const drill of drills) {
      row.appendChild(this.buildPanel(drill));
    }
    section.appendChild(row);

    return section;
  }

  private buildPanel(drill: TrainingDrill): HTMLElement {
    const unlocked = this.training.isUnlocked(drill);
    const panel = document.createElement("button");
    panel.type = "button";
    const classes = ["training-panel"];
    if (drill.completed) classes.push("training-panel--cleared");
    if (!unlocked) classes.push("training-panel--locked");
    panel.className = classes.join(" ");
    panel.disabled = !unlocked;

    const tierBadge = document.createElement("div");
    tierBadge.className = "training-panel__tier";
    tierBadge.textContent = drill.tierLabel;
    panel.appendChild(tierBadge);

    const title = document.createElement("div");
    title.className = "training-panel__title";
    title.textContent = unlocked ? drill.title : "🔒 未解放";
    panel.appendChild(title);

    const summary = document.createElement("div");
    summary.className = "training-panel__summary";
    summary.textContent = unlocked
      ? drill.summary
      : `${drill.toolLabel} No.${drill.tier - 1} をクリアすると挑戦できます`;
    panel.appendChild(summary);

    const status = document.createElement("div");
    status.className = "training-panel__status";
    status.textContent = drill.completed ? "✓ クリア済み" : unlocked ? "未クリア" : "🔒 ロック中";
    panel.appendChild(status);

    if (unlocked) {
      panel.addEventListener("click", () => {
        this.selectedId = drill.id;
        this.render();
      });
    }

    return panel;
  }

  private buildDetail(drillId: string): HTMLElement {
    const drill = this.training.drills.find((d) => d.id === drillId);
    if (!drill || !this.training.isUnlocked(drill)) {
      this.selectedId = null;
      return this.buildGrid();
    }

    const wrapper = document.createElement("div");
    wrapper.className = "training-app";

    const toolbar = document.createElement("div");
    toolbar.className = "training-toolbar";
    const back = document.createElement("button");
    back.type = "button";
    back.className = "training-back";
    back.textContent = "← 一覧";
    back.addEventListener("click", () => {
      this.selectedId = null;
      this.render();
    });
    toolbar.appendChild(back);
    wrapper.appendChild(toolbar);

    const detail = document.createElement("div");
    detail.className = "training-detail";

    const toolBadge = document.createElement("div");
    toolBadge.className = "training-detail__tool";
    toolBadge.textContent = `${drill.toolLabel} ${drill.tierLabel}`;
    detail.appendChild(toolBadge);

    const subject = document.createElement("h1");
    subject.className = "training-detail__title";
    subject.textContent = drill.title;
    detail.appendChild(subject);

    const body = document.createElement("div");
    body.className = "training-detail__body";
    for (const line of drill.briefing) {
      const p = document.createElement("p");
      p.textContent = line.length > 0 ? line : " ";
      body.appendChild(p);
    }
    detail.appendChild(body);

    const ctaParagraph = document.createElement("p");
    ctaParagraph.className = "training-detail__cta-line";
    const link = document.createElement("a");
    link.href = "#";
    link.className = "training-link";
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
