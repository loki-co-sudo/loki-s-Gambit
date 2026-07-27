import { Command } from "../shell/context";

/**
 * ヘルプ・コマンドマニュアル画面(design memo「ヘルプ・コマンドマニュアル」参照)。
 * `help`コマンドの実行、またはターミナルのショートカットから開く別ウィンドウ。
 * 記載粒度はAI発明(コマンド名・usage・説明の3点セット、要確認)。
 */
export class HelpView {
  private query = "";

  constructor(
    private readonly overlayEl: HTMLElement,
    private readonly bodyEl: HTMLElement,
    private readonly closeBtn: HTMLButtonElement,
    private readonly commands: Command[],
  ) {
    this.closeBtn.addEventListener("click", () => this.close());
    this.overlayEl.addEventListener("click", (e) => {
      if (e.target === this.overlayEl) this.close();
    });
  }

  open(): void {
    this.query = "";
    this.overlayEl.classList.remove("hidden");
    this.render();
  }

  close(): void {
    this.overlayEl.classList.add("hidden");
  }

  private render(): void {
    this.bodyEl.replaceChildren();

    const searchRow = document.createElement("div");
    searchRow.className = "help-search-row";
    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.className = "help-search-input";
    searchInput.placeholder = "コマンド名で検索...";
    searchInput.value = this.query;
    searchInput.addEventListener("input", () => {
      this.query = searchInput.value;
      this.renderList(listContainer);
    });
    searchRow.appendChild(searchInput);
    this.bodyEl.appendChild(searchRow);

    const listContainer = document.createElement("div");
    listContainer.className = "help-list";
    this.bodyEl.appendChild(listContainer);
    this.renderList(listContainer);

    // 検索欄にフォーカスすると即座にソフトキーボードが開いてしまうため、
    // 開いた瞬間は当てない(他のオーバーレイ初期表示と同じ方針)。
  }

  private renderList(container: HTMLElement): void {
    container.replaceChildren();
    const q = this.query.trim().toLowerCase();
    const filtered = this.commands
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.summary.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "help-empty";
      empty.textContent = "該当するコマンドが見つかりません。";
      container.appendChild(empty);
      return;
    }

    for (const cmd of filtered) {
      const row = document.createElement("div");
      row.className = "help-entry";

      const nameRow = document.createElement("div");
      nameRow.className = "help-entry__name-row";
      const name = document.createElement("span");
      name.className = "help-entry__name";
      name.textContent = cmd.name;
      nameRow.appendChild(name);
      if (cmd.category === "tool") {
        const badge = document.createElement("span");
        badge.className = "help-entry__badge";
        badge.textContent = "ツール";
        nameRow.appendChild(badge);
      }
      row.appendChild(nameRow);

      if (cmd.usage) {
        const usage = document.createElement("div");
        usage.className = "help-entry__usage";
        usage.textContent = cmd.usage;
        row.appendChild(usage);
      }

      const summary = document.createElement("div");
      summary.className = "help-entry__summary";
      summary.textContent = cmd.summary;
      row.appendChild(summary);

      container.appendChild(row);
    }
  }
}
