import { Command } from "../shell/context";

export const ls: Command = {
  name: "ls",
  summary: "ディレクトリの内容を一覧表示する",
  usage: "ls [-a] [path]",
  run(args, ctx) {
    const showAll = args.includes("-a") || args.includes("-la") || args.includes("-al");
    const target = args.find((a) => !a.startsWith("-")) ?? ".";
    const result = ctx.session.vfs.list(target);
    if (!result.ok) {
      ctx.print(result.error);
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
  run(args, ctx) {
    const target = args[0] ?? "/home/user";
    const result = ctx.session.vfs.changeDir(target);
    if (!result.ok) ctx.print(result.error);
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
  run(args, ctx) {
    if (args.length === 0) {
      ctx.print("cat: 引数が必要です");
      return;
    }
    for (const path of args) {
      const result = ctx.session.vfs.readFile(path);
      if (!result.ok) {
        ctx.print(result.error);
        continue;
      }
      for (const line of result.content.split("\n")) ctx.print(line);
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

export const grep: Command = {
  name: "grep",
  summary: "キーワードを含む行を抽出する",
  usage: "grep <keyword> <file>",
  run(args, ctx) {
    if (args.length < 2) {
      ctx.print("grep: usage: grep <keyword> <file>");
      return;
    }
    const [keyword, path] = args;
    const result = ctx.session.vfs.readFile(path);
    if (!result.ok) {
      ctx.print(result.error);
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
