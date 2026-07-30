import { Command, CommandContext } from "../shell/context";
import { GameState } from "../state/gameState";

/**
 * 必須ではない探索(隠しファイル等)を`cat`で開いた際に、上級者フラグ
 * (`advancedPlayerFlags.exploredOptional`)を立てるための対象パス一覧(2026-07-28新設)。
 * バイト連鎖ミッション段階1「公開情報の収集」向け(design memo「バイト連鎖ミッションの段階設計」参照)。
 * 一覧に足すだけで新しい「気づいた人だけのボーナス」を増やせる、汎用の小さな仕組みにしてある。
 */
const OPTIONAL_DISCOVERY_PATHS = new Set<string>(["/home/user/gigs/meridian/.internal_note.log"]);

/**
 * trueエンドのキーアイテム(design memo「バイト連鎖ミッションの段階設計」段階5参照)。
 * 「運ぶ中身を盲目的に転送せず自分で検めるプレイヤーだけ」が発見できる、という条件を
 * 満たすため、submitの正解判定ではなくcatでの閲覧そのものにフラグを紐づけてある
 * (2026-07-28新設)。
 */
const TRUE_END_KEY_ITEM_PATHS = new Set<string>(["/home/custodian/vault/backups/.archive_notes"]);

function applyCatDiscovery(absPath: string, gameState: GameState): void {
  if (OPTIONAL_DISCOVERY_PATHS.has(absPath)) {
    gameState.data.advancedPlayerFlags.exploredOptional = true;
  }
  if (TRUE_END_KEY_ITEM_PATHS.has(absPath)) {
    gameState.data.endingFlags.trueEndKeyItemObtained = true;
  }
}

/** ターゲットタブ(commandBuilder)からも参照するため、現在地の子ディレクトリ一覧としてexportする。 */
export function dirNames(ctx: CommandContext): string[] {
  const result = ctx.session.vfs.list(".");
  if (!result.ok) return [];
  return result.entries.filter((n) => n.type === "dir" && !n.name.startsWith(".")).map((n) => n.name);
}

function fileNames(ctx: CommandContext): string[] {
  const result = ctx.session.vfs.list(".");
  if (!result.ok) return [];
  return result.entries.filter((n) => n.type === "file" && !n.name.startsWith(".")).map((n) => n.name);
}

export const ls: Command = {
  name: "ls",
  summary: "ディレクトリの内容を一覧表示する",
  usage: "ls [-a] [path]",
  parts: [
    {
      label: "対象ディレクトリ(省略可)",
      getChoices: (ctx) => ["..", ...dirNames(ctx)],
      allowFreeText: true,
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
      getChoices: (ctx) => ["..", ...dirNames(ctx)],
      allowFreeText: true,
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
      getChoices: (ctx) => fileNames(ctx),
      allowFreeText: true,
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
      for (const line of result.content.split("\n")) ctx.print(line);
      if (ctx.gameState) {
        const absPath = ctx.session.vfs.pathToString(ctx.session.vfs.resolvePath(path));
        applyCatDiscovery(absPath, ctx.gameState);
      }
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
      label: "検索パターン",
      getChoices: () => COMMON_GREP_PATTERNS,
      allowFreeText: true,
      freeTextPlaceholder: "例: 192.168",
    },
    {
      label: "対象ファイル/ディレクトリ",
      getChoices: (ctx) => [...fileNames(ctx), ...dirNames(ctx)],
      allowFreeText: true,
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
        ctx.print(`grep: '${keyword}' に一致する行は見つからなかった`);
        return;
      }
      for (const hit of hits) ctx.print(hit);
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
    for (const line of matches) ctx.print(line);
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
