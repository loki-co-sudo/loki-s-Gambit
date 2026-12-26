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

/** スマホ幅の段階式表示(2026-12-26)。 */
describe("CommandBuilder — 段階式(compact)", () => {
  const LS: BuilderCommand = {
    name: "ls",
    summary: "一覧表示",
    category: "標準コマンド",
    primaryOrder: 0,
    slots: [
      { label: "オプション", choices: ["-a"], optional: true },
      { label: "対象", choices: ["..", "config"], optional: true },
    ],
  };
  const CAT1: BuilderCommand = { ...CAT, primaryOrder: 1, slots: [{ label: "ファイル", choices: ["site.conf"] }] };
  const SSH1: BuilderCommand = {
    ...SSH,
    primaryOrder: 2,
    slots: [{ label: "接続先", choices: ["user@10.0.2.50", "user@10.0.2.5"] }],
  };
  const WHOAMI: BuilderCommand = {
    name: "whoami",
    summary: "ユーザー名",
    category: "標準コマンド",
    slots: [{ label: "引数(任意)", choices: [], optional: true }],
  };

  function setup(commands: BuilderCommand[], targets: BuilderTargets | null = TARGETS, compact = { on: true }) {
    const container = document.createElement("div");
    const executeBtn = document.createElement("button");
    const executed: string[] = [];
    const builder = new CommandBuilder({
      container,
      getCommands: () => commands,
      onExecute: (line) => executed.push(line),
      executeBtn,
      cancelBtn: document.createElement("button"),
      getTargets: targets === null ? undefined : () => targets,
      isCompact: () => compact.on,
    });
    builder.render();
    const names = () => [...container.querySelectorAll(".cb-chip--command")].map((b) => b.textContent);
    const tapChip = (label: string) =>
      [...container.querySelectorAll<HTMLButtonElement>(".cb-chip")].find((b) => b.textContent === label)!.click();
    return { builder, container, executeBtn, executed, names, tapChip, compact };
  }

  it("一覧はよく使う順に出し、残りは「その他」で開く", () => {
    const h = setup([WHOAMI, SSH1, CAT1, LS]);
    expect(h.names()).toEqual(["ls", "cat", "ssh"]);
    h.tapChip("その他 (1)");
    expect(h.names()).toEqual(["ls", "cat", "ssh", "whoami"]);
  });

  it("並び順の指定が無いコンソールでは全件を登録順に出す", () => {
    const h = setup([WHOAMI, CAT], null);
    expect(h.names()).toEqual(["whoami", "cat"]);
    expect(h.container.querySelector(".cb-chip--more")).toBeNull();
  });

  it("コマンドを選ぶと一覧が枠に入れ替わり、実行すると一覧へ戻る", () => {
    const h = setup([LS, CAT1, SSH1]);
    h.tapChip("cat");
    expect(h.names()).toEqual([]);
    expect(h.executeBtn.disabled).toBe(true);
    h.tapChip("site.conf");
    h.executeBtn.click();
    expect(h.executed).toEqual(["cat site.conf"]);
    expect(h.names()).toEqual(["ls", "cat", "ssh"]);
  });

  it("「← 一覧」で選択を破棄して戻る", () => {
    const h = setup([LS, CAT1]);
    h.tapChip("cat");
    h.tapChip("site.conf");
    h.container.querySelector<HTMLButtonElement>(".command-builder__back")!.click();
    expect(h.names()).toEqual(["ls", "cat"]);
    expect(h.executeBtn.disabled).toBe(true);
  });

  it("引数の無いコマンドは、選んですぐ実行できる", () => {
    const h = setup([WHOAMI], null);
    h.tapChip("whoami");
    expect(h.container.textContent).toContain("対象の指定は不要です");
    h.executeBtn.click();
    expect(h.executed).toEqual(["whoami"]);
  });

  it("必須の枠に候補が無いときは案内を出し、実行させない", () => {
    const h = setup([{ ...SSH, primaryOrder: 0 }]);
    h.tapChip("ssh");
    expect(h.container.textContent).toContain("選べる候補がまだありません");
    expect(h.executeBtn.disabled).toBe(true);
  });

  it("省略可の枠は、選んだ値をもう一度タップすると外れる", () => {
    const h = setup([LS]);
    h.tapChip("ls");
    h.tapChip("-a");
    h.tapChip("-a");
    h.executeBtn.click();
    expect(h.executed).toEqual(["ls"]);
  });

  it("値を先に選ぶと使えるコマンドだけが並び、選ぶと枠が埋まる", () => {
    const h = setup([LS, CAT1, SSH1]);
    expect(h.builder.pickValue("site.conf")).toBe(true);
    expect(h.names()).toEqual(["cat"]);
    h.tapChip("cat");
    expect(h.executeBtn.disabled).toBe(false);
    h.executeBtn.click();
    expect(h.executed).toEqual(["cat site.conf"]);
  });

  it("IP を ssh に入れると user@ 付きになり、似た IP と取り違えない", () => {
    const h = setup([SSH1]);
    h.builder.pickValue("10.0.2.5");
    h.tapChip("ssh");
    h.executeBtn.click();
    expect(h.executed).toEqual(["ssh user@10.0.2.5"]);
  });

  it("コマンド選択中に値をタップすると、その枠へ直接入る", () => {
    const h = setup([LS, CAT1]);
    h.tapChip("ls");
    h.builder.pickValue("config");
    h.executeBtn.click();
    expect(h.executed).toEqual(["ls config"]);
  });

  it("使い道の無い値には反応せず、選択中の内容も変えない", () => {
    const h = setup([LS, CAT1]);
    h.tapChip("cat");
    h.tapChip("site.conf");
    expect(h.builder.pickValue("unknown")).toBe(false);
    h.executeBtn.click();
    expect(h.executed).toEqual(["cat site.conf"]);
  });

  it("ターゲットタブからも、コマンドを選ぶ前に値を選べる", () => {
    const h = setup([LS, CAT1, SSH1]);
    clickTab(h.container, "ターゲット");
    h.tapChip("10.0.2.50");
    expect(h.names()).toEqual(["ssh"]);
  });

  it("選択の途中で PC 幅に変わっても、選んだ内容を保つ", () => {
    const h = setup([LS, CAT1]);
    h.tapChip("cat");
    h.tapChip("site.conf");
    h.compact.on = false;
    h.builder.render();
    expect(h.container.querySelector(".command-builder__command-item--selected")).toBeTruthy();
    h.executeBtn.click();
    expect(h.executed).toEqual(["cat site.conf"]);
  });
});
