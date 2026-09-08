import { Command, CommandContext } from "../shell/context";

/** `resolvePath` の結果（セグメント配列）を絶対パス文字列にする。ルートは "/"。 */
function absPath(ctx: CommandContext, path: string): string {
  return "/" + ctx.session.vfs.resolvePath(path).join("/");
}

/** 現在地でこれまでに `ls -a` して隠しエントリを表示済みか（パーツ選択の候補出し分けに使う）。 */
function hiddenVisible(ctx: CommandContext): boolean {
  return ctx.session.isHiddenRevealed(absPath(ctx, "."));
}

/**
 * ターゲットタブ(commandBuilder)からも参照するため、現在地の子ディレクトリ一覧としてexportする。
 * 隠し（ドット始まり）は既定で除外。`includeHidden`（現在地で `ls -a` 済み）のときだけ含める。
 */
export function dirNames(ctx: CommandContext, includeHidden = false): string[] {
  const result = ctx.session.vfs.list(".");
  if (!result.ok) return [];
  return result.entries
    .filter((n) => n.type === "dir" && (includeHidden || !n.name.startsWith(".")))
    .map((n) => n.name);
}

/** 同上、現在地のファイル一覧。 */
export function fileNames(ctx: CommandContext, includeHidden = false): string[] {
  const result = ctx.session.vfs.list(".");
  if (!result.ok) return [];
  return result.entries
    .filter((n) => n.type === "file" && (includeHidden || !n.name.startsWith(".")))
    .map((n) => n.name);
}

export const ls: Command = {
  name: "ls",
  summary: "ディレクトリの内容を一覧表示する",
  usage: "ls [-a] [path]",
  parts: [
    {
      label: "オプション(隠しファイルも表示する場合は -a、省略可)",
      getChoices: () => ["-a"],
      optional: true,
    },
    {
      label: "対象ディレクトリ(省略可)",
      getChoices: (ctx) => ["..", ...dirNames(ctx, hiddenVisible(ctx))],
      optional: true,
    },
  ],
  run(args, ctx) {
    const showAll = args.includes("-a") || args.includes("-la") || args.includes("-al");
    const target = args.find((a) => !a.startsWith("-")) ?? ".";
    const result = ctx.session.vfs.list(target);
    if (!result.ok) {
      ctx.printError(result.error);
      return;
    }
    // `ls -a` したディレクトリは以降パーツ選択の候補にも隠しエントリを出す(自発的な隠し探索を尊重)。
    if (showAll) ctx.session.revealHidden(absPath(ctx, target));
    const names = result.entries
      .map((n) => (n.type === "dir" ? `${n.name}/` : n.name))
      .filter((n) => showAll || !n.startsWith("."))
      .sort();
    if (names.length === 0) return;
    ctx.print(names.join("  "));
  },
};

export const cd: Command = {
  name: "cd",
  summary: "ディレクトリを移動する",
  usage: "cd [path]",
  parts: [
    {
      label: "移動先",
      getChoices: (ctx) => ["..", ...dirNames(ctx, hiddenVisible(ctx))],
    },
  ],
  run(args, ctx) {
    const target = args[0] ?? "/home/user";
    const result = ctx.session.vfs.changeDir(target);
    if (!result.ok) ctx.printError(result.error);
  },
};

export const pwd: Command = {
  name: "pwd",
  summary: "現在のディレクトリを表示する",
  run(_args, ctx) {
    ctx.print(ctx.session.vfs.pwd);
  },
};

export const cat: Command = {
  name: "cat",
  summary: "ファイルの内容を表示する",
  usage: "cat <file>",
  parts: [
    {
      label: "ファイル",
      getChoices: (ctx) => fileNames(ctx, hiddenVisible(ctx)),
    },
  ],
  run(args, ctx) {
    if (args.length === 0) {
      ctx.printError("cat: 引数が必要です");
      return;
    }
    for (const path of args) {
      const result = ctx.session.vfs.readFile(path);
      if (!result.ok) {
        ctx.printError(result.error);
        continue;
      }
      // ファイル内容の行として出す(True Endの証拠観測を通す。`docs/07` `docs/10`)。
      for (const line of result.content.split("\n")) ctx.printContent(line);
    }
  },
};

export const clear: Command = {
  name: "clear",
  summary: "画面をクリアする",
  run(_args, ctx) {
    ctx.clear();
  },
};

export const echo: Command = {
  name: "echo",
  summary: "引数をそのまま出力する",
  run(args, ctx) {
    ctx.print(args.join(" "));
  },
};

const COMMON_GREP_PATTERNS = ["Failed", "Accepted", "root", "error", "invalid"];

export const grep: Command = {
  name: "grep",
  summary: "キーワードを含む行を抽出する(-rでディレクトリ配下を再帰検索)",
  usage: "grep [-r] <keyword> <file|dir>",
  parts: [
    {
      label: "オプション(配下をまとめて探す場合は -r、省略可)",
      getChoices: () => ["-r"],
      optional: true,
    },
    {
      // 検索パターンだけは自由入力を残す(調べる語はメモや本文から読み取るもので、
      // 固定リストにも「見た値」にも収まらないため。Hiro 指示 2026-09-08)。
      label: "検索パターン",
      getChoices: () => COMMON_GREP_PATTERNS,
      allowFreeText: true,
      freeTextPlaceholder: "例: HANDOVER",
    },
    {
      label: "対象ファイル/ディレクトリ",
      getChoices: (ctx) => [
        ...fileNames(ctx, hiddenVisible(ctx)),
        ...dirNames(ctx, hiddenVisible(ctx)),
      ],
    },
  ],
  run(args, ctx) {
    const recursive = args.includes("-r");
    const rest = args.filter((a) => a !== "-r");
    if (rest.length < 2) {
      ctx.printError("grep: usage: grep [-r] <keyword> <file|dir>");
      return;
    }
    const [keyword, path] = rest;
    if (recursive) {
      const hits = ctx.session.vfs
        .walkFiles(path)
        .flatMap(({ path: filePath, file: f }) =>
          f.content.split("\n").filter((line) => line.includes(keyword)).map((line) => `${filePath}: ${line}`),
        );
      if (hits.length === 0) {
        // "見つからなかった" メッセージにはユーザーが打った keyword がそのまま入るため、
        // 証拠観測を通さない素の print で出す(`docs/10`、advisor plan check)。
        ctx.print(`grep: '${keyword}' に一致する行は見つからなかった`);
        return;
      }
      // ヒット行はファイル内容そのものなので、証拠観測を通す printContent で出す。
      for (const hit of hits) ctx.printContent(hit);
      return;
    }
    const result = ctx.session.vfs.readFile(path);
    if (!result.ok) {
      ctx.printError(result.error);
      return;
    }
    const matches = result.content.split("\n").filter((line) => line.includes(keyword));
    if (matches.length === 0) {
      return;
    }
    for (const line of matches) ctx.printContent(line);
  },
};

export const whoami: Command = {
  name: "whoami",
  summary: "現在のユーザー名を表示する",
  run(_args, ctx) {
    ctx.print(ctx.session.current.user);
  },
};

export const id: Command = {
  name: "id",
  summary: "現在のユーザーのUID/GIDを表示する",
  run(_args, ctx) {
    const { user, isRoot } = ctx.session.current;
    if (isRoot) {
      ctx.print("uid=0(root) gid=0(root) groups=0(root)");
    } else {
      ctx.print(`uid=1000(${user}) gid=1000(${user}) groups=1000(${user}),27(sudo)`);
    }
  },
};

export const hostnameCmd: Command = {
  name: "hostname",
  summary: "ホスト名を表示する",
  run(_args, ctx) {
    ctx.print(ctx.session.current.hostname);
  },
};
