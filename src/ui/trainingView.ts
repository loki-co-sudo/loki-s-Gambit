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

    const tierRow = document.createElement("div");
    tierRow.className = "training-panel__tier-row";
    const icon = document.createElement("span");
    icon.className = "training-panel__icon";
    icon.textContent = unlocked ? drill.icon : "🔒";
    const tierBadge = document.createElement("span");
    tierBadge.className = "training-panel__tier";
    tierBadge.textContent = drill.tierLabel;
    tierRow.append(icon, tierBadge);
    panel.appendChild(tierRow);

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

    // ヒーローヘッダー: ツールを象徴する大きなアイコン+段階バッジ+タイトルで、
    // 「これから何を練習するか」を一目でわからせる導入部にする。
    const hero = document.createElement("div");
    hero.className = "training-hero";
    const heroIcon = document.createElement("div");
    heroIcon.className = "training-hero__icon";
    heroIcon.textContent = drill.icon;
    const heroText = document.createElement("div");
    heroText.className = "training-hero__text";
    const badgeRow = document.createElement("div");
    badgeRow.className = "training-hero__badges";
    const toolBadge = document.createElement("span");
    toolBadge.className = "training-badge";
    toolBadge.textContent = drill.toolLabel.toUpperCase();
    const tierBadge = document.createElement("span");
    tierBadge.className = "training-badge training-badge--tier";
    tierBadge.textContent = drill.tierLabel;
    badgeRow.append(toolBadge, tierBadge);
    const subject = document.createElement("h1");
    subject.className = "training-detail__title";
    subject.textContent = drill.title;
    heroText.append(badgeRow, subject);
    hero.append(heroIcon, heroText);
    detail.appendChild(hero);

    // 基礎知識セクション(tier1のみ): 完全初心者向けの丁寧な概念解説を、独立したカードで見せる。
    if (drill.explanation && drill.explanation.length > 0) {
      detail.appendChild(this.buildSection("🎓", "基礎知識", drill.explanation));
    }

    // 実行コマンドをコードブロックとして強調表示する。
    const syntaxSection = document.createElement("div");
    syntaxSection.className = "training-detail__section";
    const syntaxHeading = document.createElement("div");
    syntaxHeading.className = "training-detail__section-heading";
    syntaxHeading.textContent = "⌨️ 実行するコマンド";
    const syntaxBlock = document.createElement("div");
    syntaxBlock.className = "training-syntax";
    const syntaxPrompt = document.createElement("span");
    syntaxPrompt.className = "training-syntax__prompt";
    syntaxPrompt.textContent = "$";
    const syntaxCode = document.createElement("code");
    syntaxCode.textContent = drill.syntax;
    syntaxBlock.append(syntaxPrompt, syntaxCode);
    syntaxSection.append(syntaxHeading, syntaxBlock);
    detail.appendChild(syntaxSection);

    // 課題(objective)は他のセクションよりも強く目立たせ、「今回やるべきこと」を明確にする。
    detail.appendChild(this.buildSection("🎯", "ミッション", drill.objective, true));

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

  private buildSection(icon: string, heading: string, lines: string[], emphasize = false): HTMLElement {
    const section = document.createElement("div");
    section.className = `training-detail__section${emphasize ? " training-detail__section--objective" : ""}`;

    const headingEl = document.createElement("div");
    headingEl.className = "training-detail__section-heading";
    headingEl.textContent = `${icon} ${heading}`;
    section.appendChild(headingEl);

    const body = document.createElement("div");
    body.className = "training-detail__body";
    for (const line of lines) {
      const p = document.createElement("p");
      p.textContent = line.length > 0 ? line : " ";
      body.appendChild(p);
    }
    section.appendChild(body);

    return section;
  }
}
