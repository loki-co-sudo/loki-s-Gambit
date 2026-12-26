/**
 * パーツ選択方式(コマンド選択制)の入力UI。コマンド名→各スロットの選択肢、を
 * ボタンで組み立てて1行のコマンド文字列にし、onExecuteへ渡す。
 * Terminal・DefenseConsoleの両方から、それぞれ異なるコマンド定義を注入して再利用する。
 * 組み立て中の内容はonChangeで随時通知され、呼び出し側の「ターミナル本画面」の
 * 入力欄にライブ反映することを想定している。
 */

import { matchChoice } from "./valuePicker";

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
  /** スマホ幅の一覧で先頭に出す、よく使うコマンドの並び順(小さいほど前)。
   *  指定の無いコマンドは「その他」に畳む。カテゴリ内に1つも指定が無ければ全件を出す。 */
  primaryOrder?: number;
}

/**
 * 「ターゲット」タブに表示する、ここまでに「目にした」対象の一覧(2026-07-31、2026-09-08拡張)。
 * コマンドを選択中なら、チップのタップで空きスロットへそのまま入る。
 */
export interface BuilderTargets {
  /** ミッションメールの本文やcat結果などで一度でも見せたホストIP。 */
  ips: string[];
  /** 現在地の子ディレクトリ名(cd/lsの候補と同じ)。 */
  dirs: string[];
  /** 現在地のファイル名(catの候補と同じ)。 */
  files: string[];
  /** submit の解答候補のうち、画面に一度でも表示されたもの(受注中ミッション分に絞る)。 */
  answers: string[];
  /** ssh/su のパスワードのうち、メール本文やcat等で一度でも表示されたもの。 */
  credentials: string[];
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
  /** true の間は、コマンド選択と対象選択を別画面に分ける段階式で表示する(スマホ幅、2026-12-26新設)。 */
  isCompact?: () => boolean;
}

const TARGET_CATEGORY = "ターゲット";

export class CommandBuilder {
  private specs: BuilderCommand[] = [];
  private selectedCategory: string | null = null;
  private selectedName: string | null = null;
  private slotChoice: (string | null)[] = [];
  private slotFreeText: string[] = [];

  private previewEl: HTMLElement | null = null;
  /** 段階式表示で「その他」のコマンドを開いているか。 */
  private showAllCommands = false;
  /** 値から選び始めたときの値。セット中は、その値を使えるコマンドだけを並べる。 */
  private pickedValue: string | null = null;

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

    const compact = this.isCompact();
    // 描き直しで中身を差し替えても、読んでいた位置を保つ。
    const scrollTop = this.opts.container.scrollTop;
    this.opts.container.replaceChildren();

    const wrapper = document.createElement("div");
    wrapper.className = `command-builder${compact ? " command-builder--compact" : ""}`;

    const compactPanel = compact ? this.renderCompactPanel() : null;
    if (compactPanel) {
      this.previewEl = null;
      wrapper.appendChild(compactPanel);
      this.opts.container.appendChild(wrapper);
      this.opts.container.scrollTop = scrollTop;
      this.updatePreview();
      return;
    }

    if (tabs.length > 1) {
      wrapper.appendChild(this.renderCategoryTabs(tabs));
    }

    if (this.selectedCategory === TARGET_CATEGORY) {
      this.previewEl = null;
      wrapper.appendChild(
        this.renderTargetPanel(targets ?? { ips: [], dirs: [], files: [], answers: [], credentials: [] }),
      );
      this.opts.container.appendChild(wrapper);
      this.updatePreview();
      return;
    }

    const cmdList = document.createElement("div");
    cmdList.className = "command-builder__commands";
    wrapper.appendChild(cmdList);
    if (compact) this.renderCompactCommandList(cmdList, categories, targets !== null);
    else this.renderCommandList(cmdList, categories);

    const spec = compact ? undefined : this.specs.find((s) => s.name === this.selectedName);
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

  private isCompact(): boolean {
    return this.opts.isCompact?.() ?? false;
  }

  private scrollToTop(): void {
    this.opts.container.scrollTop = 0;
  }

  /** 段階式の2画面目。コマンド選択後の枠、または値を先に選んだときのコマンド一覧。
   *  1画面目(コマンド一覧・ターゲット)を出すべきときは null。 */
  private renderCompactPanel(): HTMLElement | null {
    const spec = this.specs.find((s) => s.name === this.selectedName);
    if (spec) {
      // 「ターゲット」タブから値を選びに行っている間は、1画面目のターゲットを出す。
      if (this.selectedCategory === TARGET_CATEGORY) return null;
      const panel = this.renderStepPanel(spec.name, spec.summary);
      if (spec.slots.some((s) => s.choices.length > 0 || s.allowFreeText || !s.optional)) {
        const slotsWrap = document.createElement("div");
        slotsWrap.className = "command-builder__slots";
        spec.slots.forEach((slot, i) => slotsWrap.appendChild(this.renderSlot(slot, i)));
        panel.appendChild(slotsWrap);
      } else {
        const note = document.createElement("div");
        note.className = "command-builder__target-note";
        note.textContent = "対象の指定は不要です。「実行」を押してください。";
        panel.appendChild(note);
      }
      return panel;
    }
    if (this.pickedValue !== null) {
      const value = this.pickedValue;
      const panel = this.renderStepPanel(value, "この値を使うコマンドを選ぶ");
      const list = document.createElement("div");
      list.className = "command-builder__commands";
      for (const candidate of this.commandsAccepting(value)) {
        list.appendChild(this.renderCommandChip(candidate, () => this.selectCommandWithValue(candidate, value)));
      }
      panel.appendChild(list);
      return panel;
    }
    return null;
  }

  private renderStepPanel(title: string, summary: string): HTMLElement {
    const panel = document.createElement("div");
    panel.className = "command-builder__step";
    const header = document.createElement("div");
    header.className = "command-builder__step-header";
    const back = document.createElement("button");
    back.type = "button";
    back.className = "command-builder__back";
    back.textContent = "← 一覧";
    back.addEventListener("click", () => this.reset());
    const text = document.createElement("div");
    text.className = "command-builder__step-text";
    const name = document.createElement("div");
    name.className = "command-builder__step-title";
    name.textContent = title;
    const desc = document.createElement("div");
    desc.className = "command-builder__step-summary";
    desc.textContent = summary;
    text.append(name, desc);
    header.append(back, text);
    panel.appendChild(header);
    return panel;
  }

  private renderCommandChip(spec: BuilderCommand, onClick: () => void): HTMLButtonElement {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "cb-chip cb-chip--command";
    chip.textContent = spec.name;
    chip.title = spec.summary;
    chip.addEventListener("click", onClick);
    return chip;
  }

  private renderCompactCommandList(container: HTMLElement, categories: string[], hasTargets: boolean): void {
    const inCategory = this.specs.filter((s) => categories.length <= 1 || s.category === this.selectedCategory);
    const primary = inCategory
      .filter((s) => s.primaryOrder !== undefined)
      .sort((a, b) => a.primaryOrder! - b.primaryOrder!);
    const rest = inCategory.filter((s) => s.primaryOrder === undefined);
    // 並び順の指定が無いカテゴリは、登録順(調査 → 対応の流れ)のまま全件を出す。
    const visible = primary.length === 0 || this.showAllCommands ? [...primary, ...rest] : primary;
    for (const spec of visible) {
      container.appendChild(this.renderCommandChip(spec, () => this.selectCommand(spec.name)));
    }
    if (primary.length > 0 && rest.length > 0) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "cb-chip cb-chip--more";
      more.textContent = this.showAllCommands ? "閉じる" : `その他 (${rest.length})`;
      more.addEventListener("click", () => {
        this.showAllCommands = !this.showAllCommands;
        this.render();
      });
      container.appendChild(more);
    }
    const hint = document.createElement("div");
    hint.className = "command-builder__target-note";
    hint.textContent = hasTargets
      ? "上の画面に出たファイル名や IP をタップしても選べます"
      : "上の画面に出た値をタップしても選べます";
    container.after(hint);
  }

  private commandsAccepting(value: string): BuilderCommand[] {
    return this.specs
      .filter((spec) => spec.slots.some((slot) => matchChoice(slot.choices, value) !== null))
      .sort((a, b) => (a.primaryOrder ?? Infinity) - (b.primaryOrder ?? Infinity) || 0);
  }

  /** 画面上の文字と照合する、いま操作に使える値の一覧(オプションや複数語の選択肢は除く)。 */
  pickableValues(): string[] {
    const specs = this.opts.getCommands();
    const targets = this.opts.getTargets?.() ?? null;
    const values = targets
      ? [...targets.ips, ...targets.dirs, ...targets.files, ...targets.answers]
      : specs.flatMap((s) => s.slots.flatMap((slot) => slot.choices));
    return [...new Set(values)].filter((v) => !v.startsWith("-") && !v.includes(" ") && v !== "..");
  }

  /**
   * 値を起点に選び始める。コマンド選択中でその値を受け取れるなら枠へ入れ、そうでなければ
   * その値を使えるコマンドの一覧を出す。使い道の無い値なら何もせず false を返す。
   */
  pickValue(value: string): boolean {
    this.specs = this.opts.getCommands();
    const selected = this.specs.find((s) => s.name === this.selectedName);
    if (selected && selected.slots.some((slot) => matchChoice(slot.choices, value) !== null)) {
      this.fillFromTarget(selected, value);
      return true;
    }
    if (this.commandsAccepting(value).length === 0) return false;
    this.selectedName = null;
    this.slotChoice = [];
    this.slotFreeText = [];
    this.pickedValue = value;
    this.render();
    this.scrollToTop();
    return true;
  }

  private selectCommandWithValue(spec: BuilderCommand, value: string): void {
    this.selectCommand(spec.name);
    this.fillFromTarget(spec, value);
  }

  /**
   * 「ターゲット」タブ。メール・ディレクトリ探索・ファイル閲覧などで「目にした」対象をまとめて置く。
   * コマンドを選択中なら、チップのタップでそのコマンドの最初の空きスロットへ値が入る
   * (2026-09-08、手打ちに頼らない入力への集約)。未選択なら一覧表示のみ。
   */
  private renderTargetPanel(targets: BuilderTargets): HTMLElement {
    const panel = document.createElement("div");
    panel.className = "command-builder__target-panel";

    const spec = this.selectedName ? this.specs.find((s) => s.name === this.selectedName) : undefined;
    // 段階式では、コマンドを選ぶ前でも値から選び始められる。
    const valueFirst = !spec && this.isCompact();

    const note = document.createElement("div");
    note.className = "command-builder__target-note";
    note.textContent = spec
      ? `選択中: ${spec.name} — 値をタップすると空いている枠に入ります`
      : valueFirst
        ? "値をタップすると、使えるコマンドが出ます"
        : "先にコマンドを選ぶと、ここの値をタップで枠に入れられます";
    panel.appendChild(note);

    const groups: { label: string; values: string[] }[] = [
      { label: "IPアドレス", values: targets.ips },
      { label: "ディレクトリ(現在地)", values: targets.dirs },
      { label: "ファイル(現在地)", values: targets.files },
      { label: "認証情報(確認済み)", values: targets.credentials },
      { label: "解答候補(画面で見た値)", values: targets.answers },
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
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "cb-chip cb-chip--target";
          chip.textContent = value;
          chip.disabled = !spec && !(valueFirst && this.commandsAccepting(value).length > 0);
          if (spec) {
            chip.addEventListener("click", () => this.fillFromTarget(spec, value));
          } else if (valueFirst) {
            chip.addEventListener("click", () => this.pickValue(value));
          }
          row.appendChild(chip);
        }
      }
      section.appendChild(row);
      panel.appendChild(section);
    }

    return panel;
  }

  /** ターゲットタブのチップや画面上の値を、選択中コマンドの枠へ入れる。その値を選択肢に持つ枠を
   *  優先し(`ssh` なら IP ではなく `user@IP` が入る)、無ければ最初の空きスロットへそのまま入れる。
   *  空きも無ければ最後のスロットを上書きする。入れたらそのコマンドのカテゴリタブへ戻す。 */
  private fillFromTarget(spec: BuilderCommand, value: string): void {
    if (spec.slots.length === 0) return;
    let filled = value;
    let idx = spec.slots.findIndex((slot) => matchChoice(slot.choices, value) !== null);
    if (idx !== -1) {
      filled = matchChoice(spec.slots[idx].choices, value)!;
    } else {
      idx = spec.slots.findIndex((_, i) => !this.slotFreeText[i]?.trim() && !this.slotChoice[i]);
      if (idx === -1) idx = spec.slots.length - 1;
    }
    this.slotChoice[idx] = filled;
    this.slotFreeText[idx] = "";
    this.selectedCategory = spec.category;
    this.render();
  }

  reset(): void {
    this.selectedName = null;
    this.slotChoice = [];
    this.slotFreeText = [];
    this.pickedValue = null;
    this.showAllCommands = false;
    this.render();
    if (this.isCompact()) this.scrollToTop();
  }

  private selectCommand(name: string): void {
    if (this.selectedName === name) return;
    this.selectedName = name;
    const spec = this.specs.find((s) => s.name === name);
    const n = spec?.slots.length ?? 0;
    this.slotChoice = new Array(n).fill(null);
    this.slotFreeText = new Array(n).fill("");
    this.pickedValue = null;
    this.render();
    if (this.isCompact()) this.scrollToTop();
  }

  private selectCategory(category: string): void {
    if (this.selectedCategory === category) return;
    // 「ターゲット」タブとの行き来では選択中コマンドを保持する(タブでスロットを埋めて戻れるように)。
    const keepSelection = category === TARGET_CATEGORY || this.selectedCategory === TARGET_CATEGORY;
    this.selectedCategory = category;
    this.showAllCommands = false;
    if (!keepSelection) {
      this.selectedName = null;
      this.slotChoice = [];
      this.slotFreeText = [];
    }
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

  private renderCommandList(container: HTMLElement, categories: string[]): void {
    container.replaceChildren();
    const visibleSpecs = this.specs
      .filter((s) => categories.length <= 1 || s.category === this.selectedCategory)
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
        // 省略可の枠は、選んだ値をもう一度タップすると外せる。
        this.slotChoice[i] = slot.optional && this.slotChoice[i] === choice ? null : choice;
        this.slotFreeText[i] = "";
        this.render();
        if (this.isCompact()) this.revealNextRequiredSlot();
      });
      chipsRow.appendChild(chip);
    }
    // 自由入力を許さないスロットで候補がまだ1つもない場合、何も表示されず手詰まりに見えるため、
    // ターゲットタブの空状態と同じ見た目でヒントを出す(探索して値を画面に出せば候補に載る)。
    if (slot.choices.length === 0 && !slot.allowFreeText) {
      const empty = document.createElement("span");
      empty.className = "command-builder__target-empty";
      empty.textContent = "選べる候補がまだありません(探索で見つけた値がここに出ます)";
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

  /** 次に埋めるべき必須の枠が画面の外にあれば、見える位置まで送る。 */
  private revealNextRequiredSlot(): void {
    const spec = this.specs.find((s) => s.name === this.selectedName);
    const next = spec?.slots.findIndex(
      (slot, i) => !slot.optional && !this.slotChoice[i] && !this.slotFreeText[i]?.trim(),
    );
    if (next === undefined || next === -1) return;
    this.opts.container
      .querySelectorAll<HTMLElement>(".command-builder__slot")
      [next]?.scrollIntoView?.({ block: "nearest" });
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
