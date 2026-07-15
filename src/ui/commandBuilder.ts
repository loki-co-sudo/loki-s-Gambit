/**
 * パーツ選択方式(コマンド選択制)の入力UI。コマンド名→各スロットの選択肢、を
 * ボタンで組み立てて1行のコマンド文字列にし、onExecuteへ渡す。
 * Terminal・DefenseConsoleの両方から、それぞれ異なるコマンド定義を注入して再利用する。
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
  slots: BuilderSlot[];
}

export class CommandBuilder {
  private specs: BuilderCommand[] = [];
  private selectedName: string | null = null;
  private slotChoice: (string | null)[] = [];
  private slotFreeText: string[] = [];

  private previewEl: HTMLElement | null = null;
  private execBtn: HTMLButtonElement | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly getCommands: () => BuilderCommand[],
    private readonly onExecute: (line: string) => void,
  ) {}

  render(): void {
    this.specs = this.getCommands();
    this.container.replaceChildren();

    const wrapper = document.createElement("div");
    wrapper.className = "command-builder";

    const cmdList = document.createElement("div");
    cmdList.className = "command-builder__commands";
    for (const spec of this.specs) {
      cmdList.appendChild(this.renderCommandItem(spec));
    }
    wrapper.appendChild(cmdList);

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

      const actions = document.createElement("div");
      actions.className = "command-builder__actions";
      const execBtn = document.createElement("button");
      execBtn.type = "button";
      execBtn.className = "cb-btn cb-btn--execute";
      execBtn.textContent = "実行";
      execBtn.addEventListener("click", () => this.execute());
      this.execBtn = execBtn;
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "cb-btn cb-btn--clear";
      clearBtn.textContent = "クリア";
      clearBtn.addEventListener("click", () => this.reset());
      actions.append(execBtn, clearBtn);
      wrapper.appendChild(actions);
    }

    this.container.appendChild(wrapper);
    this.updatePreview();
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

  private updatePreview(): void {
    const line = this.assemble();
    if (this.previewEl) {
      this.previewEl.textContent = line ? `> ${line}` : "スロットを埋めてください";
    }
    if (this.execBtn) {
      this.execBtn.disabled = line === null;
    }
  }

  private execute(): void {
    const line = this.assemble();
    if (line === null) return;
    this.onExecute(line);
    this.reset();
  }
}
