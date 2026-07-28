import { DefenseEngine } from "./engine";

export type DefensePrintFn = (line?: string) => void;

export interface DefenseCommandContext {
  engine: DefenseEngine;
  print: DefensePrintFn;
  printError: DefensePrintFn;
}

/**
 * 防御コンソール版のパーツ選択スロット仕様。攻撃/ログ解析側の CommandPartSlot と考え方は同じだが、
 * ctxの型(DefenseCommandContext)が異なるため専用に定義する。
 */
export interface DefenseCommandPartSlot {
  label: string;
  getChoices: (ctx: DefenseCommandContext) => string[];
  allowFreeText?: boolean;
  freeTextPlaceholder?: string;
  optional?: boolean;
}

export interface DefenseCommand {
  name: string;
  summary: string;
  usage?: string;
  parts?: DefenseCommandPartSlot[];
  run: (args: string[], ctx: DefenseCommandContext) => void;
  /** 時間制限なしのチュートリアルシナリオ(`DefenseScenario.untimed`)でのみ、このコマンド名を
   *  初めて実行した時に一度だけ表示する解説(2026-07-28新設)。「何を分析して、何を実行する
   *  コマンドか」を学びながら進めたい、というユーザー要望への対応。表示のタイミング判定・
   *  一度きりの管理はUI層(`DefenseConsole`)が行う。 */
  tutorialNote?: string[];
}

export const ps: DefenseCommand = {
  name: "ps",
  summary: "実行中のプロセスを調査する",
  usage: "ps",
  tutorialNote: [
    "[解説] ps は「今このマシンで動いているプログラム(プロセス)」を一覧表示する調査コマンド。",
    "名前に見覚えがない・妙な場所から起動されている(例: /tmp配下)プロセスは侵入者の可能性がある。",
    "→ 不審なプロセスを見つけたら kill で対応する。",
  ],
  run(_args, ctx) {
    const procs = ctx.engine.investigateProcesses();
    ctx.print("PID    COMMAND");
    for (const p of procs) {
      const marker = p.killed ? "[停止済み] " : "";
      ctx.print(`${String(p.pid).padEnd(7)}${marker}${p.name}`);
    }
  },
};

export const ss: DefenseCommand = {
  name: "ss",
  summary: "外部への通信を調査する",
  usage: "ss",
  tutorialNote: [
    "[解説] ss は「外部との通信(ネットワーク接続)」を一覧表示する調査コマンド。",
    "見慣れないIPアドレスや妙なポート番号への接続は、外部からの遠隔操作や情報の持ち出し(C2通信)の疑いがある。",
    "→ 不審な通信を見つけたら block で対応する。",
  ],
  run(_args, ctx) {
    const conns = ctx.engine.investigateConnections();
    ctx.print("REMOTE ADDRESS         STATE");
    for (const c of conns) {
      const state = c.blocked ? "CLOSED(遮断済み)" : "ESTABLISHED";
      ctx.print(`${`${c.remoteIp}:${c.port}`.padEnd(24)}${state}`);
    }
  },
};

export const crontab: DefenseCommand = {
  name: "crontab",
  summary: "cron等の永続化設定を調査する",
  usage: "crontab -l",
  tutorialNote: [
    "[解説] crontab -l は「定期的に自動実行される設定(cron)」を一覧表示する調査コマンド。",
    "侵入者は再起動後も居座るため、悪意あるプログラムを定期実行させる設定をこっそり仕込むことがある(永続化)。",
    "→ 不審な永続化設定を見つけたら remove で対応する。",
  ],
  parts: [{ label: "オプション", getChoices: () => ["-l"] }],
  run(args, ctx) {
    if (args[0] !== "-l") {
      ctx.printError("usage: crontab -l");
      return;
    }
    const entries = ctx.engine.investigatePersistence();
    for (const e of entries) {
      const marker = e.removed ? "# [除去済み] " : "";
      ctx.print(`[${e.id}] ${marker}${e.description}`);
    }
  },
};

export const kill: DefenseCommand = {
  name: "kill",
  summary: "プロセスを強制終了する(封じ込め)",
  usage: "kill <PID>",
  tutorialNote: [
    "[解説] kill は ps で見つけた不審なプロセスを強制終了させる、封じ込めのコマンド。",
    "無関係な正規のプロセスを止めてしまうと、サービスに支障が出るので対象を見極める必要がある。",
  ],
  parts: [
    {
      label: "対象PID",
      getChoices: (ctx) =>
        ctx.engine.processes.filter((p) => p.discovered && !p.killed).map((p) => String(p.pid)),
      allowFreeText: true,
    },
  ],
  run(args, ctx) {
    const pid = Number(args[0]);
    if (!Number.isFinite(pid)) {
      ctx.printError("usage: kill <PID>");
      return;
    }
    const result = ctx.engine.killProcess(pid);
    if (!result.ok) {
      ctx.printError(`kill: ${result.error}`);
      return;
    }
    if (result.malicious) {
      ctx.print(`プロセス ${pid} を停止した。不審なプロセスを排除した。`);
    } else {
      ctx.printError(`プロセス ${pid} を停止した... これは正規のプロセスだった。巻き添えでサービスが落ちた可能性がある。`);
    }
  },
};

export const block: DefenseCommand = {
  name: "block",
  summary: "接続元/先IPを遮断する(封じ込め)",
  usage: "block <IP>",
  tutorialNote: [
    "[解説] block は ss で見つけた不審な通信を遮断する、封じ込めのコマンド。",
    "攻撃者が外部から操作したり、盗んだ情報を持ち出したりする経路を断つ役割を持つ。",
  ],
  parts: [
    {
      label: "対象IP",
      getChoices: (ctx) =>
        ctx.engine.connections.filter((c) => c.discovered && !c.blocked).map((c) => c.remoteIp),
      allowFreeText: true,
    },
  ],
  run(args, ctx) {
    const ip = args[0];
    if (!ip) {
      ctx.printError("usage: block <IP>");
      return;
    }
    const result = ctx.engine.blockConnection(ip);
    if (!result.ok) {
      ctx.printError(`block: ${result.error}`);
      return;
    }
    if (result.malicious) {
      ctx.print(`${ip} への通信を遮断した。C2通信を断ち切った。`);
    } else {
      ctx.printError(`${ip} への通信を遮断した... これは正規の通信だった。`);
    }
  },
};

export const remove: DefenseCommand = {
  name: "remove",
  summary: "永続化エントリを除去する(根絶)",
  usage: "remove <ID>",
  tutorialNote: [
    "[解説] remove は crontab -l で見つけた不審な永続化設定を削除する、根絶のコマンド。",
    "これを消さないと、プロセスを止め通信を遮断しても、設定が残ったままだと侵入者のプログラムが再び起動してしまう。",
  ],
  parts: [
    {
      label: "対象エントリ",
      getChoices: (ctx) =>
        ctx.engine.persistence.filter((p) => p.discovered && !p.removed).map((p) => p.id),
      allowFreeText: true,
    },
  ],
  run(args, ctx) {
    const id = args[0];
    if (!id) {
      ctx.printError("usage: remove <ID>");
      return;
    }
    const result = ctx.engine.removePersistence(id);
    if (!result.ok) {
      ctx.printError(`remove: ${result.error}`);
      return;
    }
    if (result.malicious) {
      ctx.print(`${id} を除去した。永続化の根を断った。`);
    } else {
      ctx.printError(`${id} を除去した... これは正規の設定だった。`);
    }
  },
};

const ALL_DEFENSE_COMMANDS: DefenseCommand[] = [ps, ss, crontab, kill, block, remove];

export const DEFENSE_COMMANDS: Map<string, DefenseCommand> = new Map(
  ALL_DEFENSE_COMMANDS.map((c) => [c.name, c]),
);

export const help: DefenseCommand = {
  name: "help",
  summary: "使用できるコマンドの一覧を表示する",
  run(_args, ctx) {
    ctx.print("使用できるコマンド:");
    for (const name of [...DEFENSE_COMMANDS.keys(), "help"].sort()) {
      const cmd = DEFENSE_COMMANDS.get(name);
      ctx.print(`  ${name.padEnd(10)} ${cmd?.summary ?? "コマンド一覧を表示する"}`);
    }
  },
};
DEFENSE_COMMANDS.set(help.name, help);

export function runDefenseLine(input: string, ctx: DefenseCommandContext): void {
  const tokens = input.trim().split(/\s+/).filter((t) => t.length > 0);
  if (tokens.length === 0) return;
  const [name, ...args] = tokens;
  const command = DEFENSE_COMMANDS.get(name);
  if (!command) {
    ctx.printError(`${name}: command not found`);
    return;
  }
  command.run(args, ctx);
}
