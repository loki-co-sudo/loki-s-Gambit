/**
 * パーツ選択方式(コマンド選択制)の入力UI。コマンド名→各スロットの選択肢、を
 * ボタンで組み立てて1行のコマンド文字列にし、onExecuteへ渡す。
 * Terminal・DefenseConsoleの両方から、それぞれ異なるコマンド定義を注入して再利用する。
 * 組み立て中の内容はonChangeで随時通知され、呼び出し側の「ターミナル本画面」の
 * 入力欄にライブ反映することを想定している。
 */

export interface BuilderSlot {
  label: string;
  choices: string[];
  allowFreeText?: boolean;
  freeTextPlaceholder?: string;
  optional?: boolean;
  /** trueの場合、値をクォートせずそのまま連結する(複数引数をまとめた選択肢向け)。 */
  raw?: boolean;
}

export interface BuilderCommand {
  name: string;
  summary: string;
  usage?: string;
  /** タブ分けの表示名(例: "標準コマンド"/"ツール")。1種類しかなければタブ自体を表示しない。 */
  category: string;
  slots: BuilderSlot[];
}

/** 「ターゲット」タブに表示する、ここまでに判明した対象の一覧(2026-07-31新設)。 */
export interface BuilderTargets {
  /** ミッションメールの本文やcat結果などで一度でも見せたホストIP。 */
  ips: string[];
  /** 現在地の子ディレクトリ名(cd/lsの候補と同じ)。 */
  dirs: string[];
}

export interface CommandBuilderOptions {
  container: HTMLElement;
  getCommands: () => BuilderCommand[];
  onExecute: (line: string) => void;
  /** 組み立て中の文字列(未確定でも随時)を通知する。実行可能かどうかに関わらず呼ばれる。 */
  onChange?: (draft: string) => void;
  /** 「COMMAND BUILDER」の見出し横などに置く、常設の実行/取り消しボタン。 */
  executeBtn: HTMLButtonElement;
  cancelBtn: HTMLButtonElement;
  /** 「標準コマンド」「ツール」の横に「ターゲット」タブを追加する場合に指定する(2026-07-31新設)。
   *  nullを返すコンソール(TRAINING/防御コンソール等)ではターゲットタブ自体を出さない。 */
  getTargets?: () => BuilderTargets | null;
}

const TARGET_CATEGORY = "ターゲット";

export class CommandBuilder {
  private specs: BuilderCommand[] = [];
  private selectedCategory: string | null = null;
  private selectedName: string | null = null;
  private slotChoice: (string | null)[] = [];
  private slotFreeText: string[] = [];
  /** コマンド一覧の検索クエリ(2026-07-27新設)。実測で「目的のコマンドをスクロールして
   *  探す手間」が確認されたため、名前・説明文の部分一致でその場で絞り込めるようにする。 */
  private searchQuery = "";

  private previewEl: HTMLElement | null = null;

  constructor(private readonly opts: CommandBuilderOptions) {
    this.opts.executeBtn.addEventListener("click", () => this.execute());
    this.opts.cancelBtn.addEventListener("click", () => this.reset());
    this.opts.executeBtn.disabled = true;
  }

  render(): void {
    this.specs = this.opts.getCommands();
    const categories = [...new Set(this.specs.map((s) => s.category))];
    const targets = this.opts.getTargets?.() ?? null;
    const tabs = targets ? [...categories, TARGET_CATEGORY] : categories;
    if (this.selectedCategory === null || !tabs.includes(this.selectedCategory)) {
      this.selectedCategory = categories[0] ?? null;
    }

    this.opts.container.replaceChildren();

    const wrapper = document.createElement("div");
    wrapper.className = "command-builder";

    if (tabs.length > 1) {
      wrapper.appendChild(this.renderCategoryTabs(tabs));
    }

    if (this.selectedCategory === TARGET_CATEGORY) {
      this.previewEl = null;
      wrapper.appendChild(this.renderTargetPanel(targets ?? { ips: [], dirs: [] }));
      this.opts.container.appendChild(wrapper);
      this.updatePreview();
      return;
    }

    wrapper.appendChild(this.renderSearchRow());

    const cmdList = document.createElement("div");
    cmdList.className = "command-builder__commands";
    wrapper.appendChild(cmdList);
    this.renderCommandList(cmdList, categories);

    const spec = this.specs.find((s) => s.name === this.selectedName);
    if (spec) {
      const slotsWrap = document.createElement("div");
      slotsWrap.className = "command-builder__slots";
      spec.slots.forEach((slot, i) => slotsWrap.appendChild(this.renderSlot(slot, i)));
      wrapper.appendChild(slotsWrap);

      const previewRow = document.createElement("div");
      previewRow.className = "command-builder__preview";
      this.previewEl = document.createElement("span");
      previewRow.appendChild(this.previewEl);
      wrapper.appendChild(previewRow);
    }

    this.opts.container.appendChild(wrapper);
    this.updatePreview();
  }

  /** 「ターゲット」タブの中身。コマンドの組み立てとは独立した、発見済み対象の閲覧専用パネル
   *  (2026-07-31新設)。値をクリックしてもスロットには入らない、あくまで一覧表示。 */
  private renderTargetPanel(targets: BuilderTargets): HTMLElement {
    const panel = document.createElement("div");
    panel.className = "command-builder__target-panel";

    const groups: { label: string; values: string[] }[] = [
      { label: "IPアドレス", values: targets.ips },
      { label: "ディレクトリ(現在地)", values: targets.dirs },
    ];

    for (const group of groups) {
      const section = document.createElement("div");
      section.className = "command-builder__target-group";

      const heading = document.createElement("div");
      heading.className = "command-builder__slot-label";
      heading.textContent = group.label;
      section.appendChild(heading);

      const row = document.createElement("div");
      row.className = "command-builder__chips";
      if (group.values.length === 0) {
        const empty = document.createElement("span");
        empty.className = "command-builder__target-empty";
        empty.textContent = "まだ何もありません";
        row.appendChild(empty);
      } else {
        for (const value of group.values) {
          const badge = document.createElement("span");
          badge.className = "cb-chip cb-chip--target";
          badge.textContent = value;
          row.appendChild(badge);
        }
      }
      section.appendChild(row);
      panel.appendChild(section);
    }

    return panel;
  }

  reset(): void {
    this.selectedName = null;
    this.slotChoice = [];
    this.slotFreeText = [];
    this.render();
  }

  private selectCommand(name: string): void {
    if (this.selectedName === name) return;
    this.selectedName = name;
    const spec = this.specs.find((s) => s.name === name);
    const n = spec?.slots.length ?? 0;
    this.slotChoice = new Array(n).fill(null);
    this.slotFreeText = new Array(n).fill("");
    this.render();
  }

  private selectCategory(category: string): void {
    if (this.selectedCategory === category) return;
    this.selectedCategory = category;
    this.selectedName = null;
    this.slotChoice = [];
    this.slotFreeText = [];
    this.render();
  }

  private renderCategoryTabs(categories: string[]): HTMLElement {
    const tabs = document.createElement("div");
    tabs.className = "command-builder__tabs";
    for (const category of categories) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `command-builder__tab${category === this.selectedCategory ? " command-builder__tab--active" : ""}`;
      btn.textContent = category;
      btn.addEventListener("click", () => this.selectCategory(category));
      tabs.appendChild(btn);
    }
    return tabs;
  }

  private renderSearchRow(): HTMLElement {
    const row = document.createElement("div");
    row.className = "command-builder__search-row";
    const input = document.createElement("input");
    input.type = "text";
    input.className = "command-builder__search-input";
    input.placeholder = "コマンド名で検索...";
    input.value = this.searchQuery;
    input.addEventListener("input", () => {
      this.searchQuery = input.value;
      const cmdList = this.opts.container.querySelector(".command-builder__commands");
      if (cmdList instanceof HTMLElement) {
        const categories = [...new Set(this.specs.map((s) => s.category))];
        this.renderCommandList(cmdList, categories);
      }
    });
    row.appendChild(input);
    return row;
  }

  private renderCommandList(container: HTMLElement, categories: string[]): void {
    container.replaceChildren();
    const q = this.searchQuery.trim().toLowerCase();
    const visibleSpecs = this.specs
      .filter((s) => categories.length <= 1 || s.category === this.selectedCategory)
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.summary.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (visibleSpecs.length === 0) {
      const empty = document.createElement("div");
      empty.className = "command-builder__empty";
      empty.textContent = "該当するコマンドが見つかりません。";
      container.appendChild(empty);
      return;
    }
    for (const spec of visibleSpecs) {
      container.appendChild(this.renderCommandItem(spec));
    }
  }

  private renderCommandItem(spec: BuilderCommand): HTMLElement {
    const item = document.createElement("div");
    item.className = `command-builder__command-item${spec.name === this.selectedName ? " command-builder__command-item--selected" : ""}`;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cb-chip cb-chip--command";
    btn.textContent = spec.name;
    btn.addEventListener("click", () => this.selectCommand(spec.name));
    item.appendChild(btn);

    const help = document.createElement("div");
    help.className = "command-builder__help";
    if (spec.usage) {
      const usageLine = document.createElement("div");
      usageLine.className = "command-builder__help-usage";
      usageLine.textContent = `usage: ${spec.usage}`;
      help.appendChild(usageLine);
    }
    const summaryLine = document.createElement("div");
    summaryLine.className = "command-builder__help-summary";
    summaryLine.textContent = spec.summary;
    help.appendChild(summaryLine);
    item.appendChild(help);

    return item;
  }

  private renderSlot(slot: BuilderSlot, i: number): HTMLElement {
    const group = document.createElement("div");
    group.className = "command-builder__slot";

    const label = document.createElement("div");
    label.className = "command-builder__slot-label";
    label.textContent = slot.optional ? `${slot.label}(省略可)` : slot.label;
    group.appendChild(label);

    const chipsRow = document.createElement("div");
    chipsRow.className = "command-builder__chips";
    for (const choice of slot.choices) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `cb-chip${this.slotChoice[i] === choice ? " cb-chip--selected" : ""}`;
      chip.textContent = choice;
      chip.addEventListener("click", () => {
        this.slotChoice[i] = choice;
        this.slotFreeText[i] = "";
        this.render();
      });
      chipsRow.appendChild(chip);
    }
    // 自由入力を許さないスロットで候補がまだ1つもない場合(2026-07-31新設、submit用)、
    // 何も表示されず手詰まりに見えてしまうため、ターゲットタブの空状態と同じ見た目でヒントを出す。
    if (slot.choices.length === 0 && !slot.allowFreeText) {
      const empty = document.createElement("span");
      empty.className = "command-builder__target-empty";
      empty.textContent = "まだ提出できる情報が揃っていない";
      chipsRow.appendChild(empty);
    }
    group.appendChild(chipsRow);

    if (slot.allowFreeText) {
      const input = document.createElement("input");
      input.type = "text";
      input.className = "command-builder__freetext";
      input.placeholder = slot.freeTextPlaceholder ?? "自由入力";
      input.value = this.slotFreeText[i];
      input.addEventListener("input", () => {
        this.slotFreeText[i] = input.value;
        if (input.value.length > 0) {
          this.slotChoice[i] = null;
          chipsRow.querySelectorAll(".cb-chip").forEach((c) => c.classList.remove("cb-chip--selected"));
        }
        this.updatePreview();
      });
      group.appendChild(input);
    }

    return group;
  }

  /** 実行可能かどうかの厳密な組み立て。必須スロットが1つでも未入力ならnull。 */
  private assemble(): string | null {
    if (!this.selectedName) return null;
    const spec = this.specs.find((s) => s.name === this.selectedName);
    if (!spec) return null;

    const parts: string[] = [this.selectedName];
    for (let i = 0; i < spec.slots.length; i++) {
      const slot = spec.slots[i];
      const value = this.slotFreeText[i]?.trim() || this.slotChoice[i] || "";
      if (!value) {
        if (slot.optional) continue;
        return null;
      }
      if (slot.raw || !value.includes(" ")) {
        parts.push(value);
      } else {
        parts.push(`"${value.replace(/"/g, '\\"')}"`);
      }
    }
    return parts.join(" ");
  }

  /** 未完成でも今埋まっている分だけを組み立てる、ライブプレビュー用の文字列。 */
  private assembleDraft(): string {
    if (!this.selectedName) return "";
    const spec = this.specs.find((s) => s.name === this.selectedName);
    if (!spec) return this.selectedName;

    const parts: string[] = [this.selectedName];
    for (let i = 0; i < spec.slots.length; i++) {
      const slot = spec.slots[i];
      const value = this.slotFreeText[i]?.trim() || this.slotChoice[i] || "";
      if (!value) continue;
      if (slot.raw || !value.includes(" ")) {
        parts.push(value);
      } else {
        parts.push(`"${value.replace(/"/g, '\\"')}"`);
      }
    }
    return parts.join(" ");
  }

  private updatePreview(): void {
    const line = this.assemble();
    const draft = this.assembleDraft();
    if (this.previewEl) {
      this.previewEl.textContent = line ? `> ${line}` : draft ? `> ${draft}` : "コマンドを選択してください";
    }
    this.opts.executeBtn.disabled = line === null;
    this.opts.onChange?.(draft);
  }

  private execute(): void {
    const line = this.assemble();
    if (line === null) return;
    this.opts.onExecute(line);
    this.reset();
  }
}
