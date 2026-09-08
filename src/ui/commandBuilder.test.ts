import { describe, expect, it } from "vitest";
import { BuilderCommand, BuilderTargets, CommandBuilder } from "./commandBuilder";

function selectCommand(container: HTMLElement, name: string): void {
  [...container.querySelectorAll<HTMLButtonElement>(".cb-chip--command")]
    .find((b) => b.textContent === name)!
    .click();
}
function clickTab(container: HTMLElement, label: string): void {
  [...container.querySelectorAll<HTMLButtonElement>(".command-builder__tab")]
    .find((b) => b.textContent === label)!
    .click();
}

function makeBuilder(commands: BuilderCommand[], targets: BuilderTargets | null) {
  const container = document.createElement("div");
  const executeBtn = document.createElement("button");
  const cancelBtn = document.createElement("button");
  let lastExecuted: string | null = null;
  const builder = new CommandBuilder({
    container,
    getCommands: () => commands,
    onExecute: (line) => {
      lastExecuted = line;
    },
    executeBtn,
    cancelBtn,
    getTargets: targets === null ? undefined : () => targets,
  });
  builder.render();
  return { builder, container, executeBtn, cancelBtn, getExecuted: () => lastExecuted };
}

const SSH: BuilderCommand = {
  name: "ssh",
  summary: "SSHで接続する",
  usage: "ssh <user>@<IP>",
  category: "標準コマンド",
  slots: [{ label: "接続先(user@IP)", choices: [] }],
};
const CAT: BuilderCommand = {
  name: "cat",
  summary: "ファイルを表示する",
  category: "標準コマンド",
  slots: [{ label: "ファイル", choices: ["notes.txt"] }],
};

const TARGETS: BuilderTargets = {
  ips: ["10.0.2.50"],
  dirs: ["config"],
  files: ["site.conf"],
  answers: ["letmein123"],
  credentials: ["MindTheGap1"],
};

describe("CommandBuilder — 自由入力・検索を廃し、ターゲットタブから枠を埋める", () => {
  it("コマンド名検索ボックスを描画しない", () => {
    const { container } = makeBuilder([SSH, CAT], TARGETS);
    expect(container.querySelector(".command-builder__search-row")).toBeNull();
    expect(container.querySelector(".command-builder__search-input")).toBeNull();
  });

  it("自由入力(freetext)を宣言していないスロットには入力欄を出さない", () => {
    const { container } = makeBuilder([SSH, CAT], TARGETS);
    selectCommand(container, "ssh");
    expect(container.querySelector(".command-builder__freetext")).toBeNull();
    // 候補ゼロのスロットは案内文を出す。
    expect(container.textContent).toContain("選べる候補がまだありません");
  });

  it("コマンド未選択ならターゲットタブのチップは無効", () => {
    const { container } = makeBuilder([SSH, CAT], TARGETS);
    clickTab(container, "ターゲット");
    const chips = [...container.querySelectorAll<HTMLButtonElement>(".cb-chip--target")];
    expect(chips.length).toBeGreaterThan(0);
    expect(chips.every((c) => c.disabled)).toBe(true);
    expect(container.textContent).toContain("先にコマンドを選ぶと");
  });

  it("コマンド選択中はターゲットチップのタップで最初の空きスロットが埋まり、実行できる", () => {
    const h = makeBuilder([SSH, CAT], TARGETS);
    selectCommand(h.container, "ssh");
    clickTab(h.container, "ターゲット");
    const ipChip = [...h.container.querySelectorAll<HTMLButtonElement>(".cb-chip--target")].find(
      (c) => c.textContent === "10.0.2.50",
    )!;
    expect(ipChip.disabled).toBe(false);
    ipChip.click();

    // コマンドのカテゴリタブへ戻り、プレビューに反映されている
    expect(h.container.querySelector(".command-builder__preview")?.textContent).toContain("ssh 10.0.2.50");
    expect(h.executeBtn.disabled).toBe(false);
    h.executeBtn.click();
    expect(h.getExecuted()).toBe("ssh 10.0.2.50");
  });

  it("ターゲットタブへ行き来してもコマンド選択は保持される", () => {
    const { container } = makeBuilder([SSH, CAT], TARGETS);
    selectCommand(container, "ssh");
    clickTab(container, "ターゲット");
    clickTab(container, "標準コマンド");
    expect(container.querySelector(".command-builder__command-item--selected")).toBeTruthy();
  });
});
