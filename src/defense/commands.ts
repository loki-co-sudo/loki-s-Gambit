import { GameState } from "../state/gameState";
import { allTrueEvidence, lockRoute } from "../state/routeDecision";
import { DefenseEngine } from "./engine";

/** True Escape で stage する正規の同期コンポーネント(`docs/07`「複数の正規機能の組み合わせ」。
 *  1コマンドの魔法 exploit にせず、2つの正規機能を順に配置させる)。 */
export const STAGE_COMPONENTS: readonly string[] = ["telemetry-agent", "state-sync"];

export type DefensePrintFn = (line?: string) => void;

export interface DefenseCommandContext {
  engine: DefenseEngine;
  print: DefensePrintFn;
  printError: DefensePrintFn;
  /** AEGIS Final でのみ設定される。`trace` / `connect` がルート確定に使う。
   *  ボス1〜3・訓練では undefined。 */
  gameState?: GameState;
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
  /** trueの場合、AEGIS Final(`DefenseScenario.routeActions`)でのみ使える(2026-09-06新設、
   *  Phase 5)。それ以外のシナリオではコマンド一覧にもパーツにも出さず、実行しても command not found。 */
  finalOnly?: boolean;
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

/**
 * AEGIS Final 専用。Loki session を BLOCK する通常勝利(→ NORMAL)から「外れて」、
 * 物理的位置を実時間 TRACE で解決する(`docs/05` `docs/10`)。`successorTrace` 4要素が
 * すべて揃っていなければ解決できない——揃っていないプレイヤーがこれを試すことで
 * 「その手があること」に気づける(Successor が Normal の次に見つかりやすい理由、`docs/05`)。
 */
export const trace: DefenseCommand = {
  name: "trace",
  summary: "侵入元の物理的位置を実時間で解決する(AEGIS Final)",
  usage: "trace",
  finalOnly: true,
  run(_args, ctx) {
    if (!ctx.gameState) {
      ctx.printError("trace: この状況では実行できない");
      return;
    }
    if (lockRoute(ctx.gameState, "trace")) {
      ctx.print("TRACE 実行中... 中継とタイミングの相関から発信元を遡っている。");
      ctx.print("物理的位置を解決した。");
      ctx.engine.resolveExternally();
    } else {
      ctx.printError(
        "trace: 物理的位置を解決できない(fingerprint / infrastructure / timing のいずれかが不足)。",
      );
    }
  },
};

/**
 * AEGIS Final 専用。制御経路 `p960-ctrl` の状態を調べる(`docs/07` Final Escape)。
 * True の知識4条件が揃っていないと経路自体が見えない。揃っていれば:
 *   1回目 … session LIVE / sync ACTIVE / boundary SHARED を観測(`boundaryObserved`)。
 *   `stage` ×2 の後にもう1回 … 状態が boundary を跨ぎ hidden target `HOST` が出現(`hostRevealed`)。
 * 「p960-ctrl LIVE を強調しすぎない」ため、出力は状態行だけに留める。
 */
export const probe: DefenseCommand = {
  name: "probe",
  summary: "制御経路 p960-ctrl の状態を調べる(AEGIS Final)",
  usage: "probe p960-ctrl",
  finalOnly: true,
  parts: [{ label: "対象", getChoices: () => ["p960-ctrl"] }],
  run(args, ctx) {
    if (args[0] !== "p960-ctrl") {
      ctx.printError("probe: no such control path");
      return;
    }
    if (!ctx.gameState) {
      ctx.printError("probe: この状況では実行できない");
      return;
    }
    const gs = ctx.gameState;
    if (!allTrueEvidence(gs)) {
      ctx.printError("probe: p960-ctrl への経路が見つからない。手がかりが足りない。");
      return;
    }
    const esc = gs.data.finalEscape;
    if (!esc.boundaryObserved) {
      esc.boundaryObserved = true;
      ctx.print("p960-ctrl : session LIVE / sync ACTIVE / boundary SHARED");
      ctx.print("Live Session の間だけ、Controller と Subject の境界が共有されている。");
      ctx.print("正規の同期コンポーネントを stage すれば、次の sync で状態がその境界を跨げる。");
      return;
    }
    const remaining = STAGE_COMPONENTS.filter((c) => !esc.stagedComponents.includes(c));
    if (remaining.length > 0) {
      ctx.print(`p960-ctrl : boundary SHARED / staged ${esc.stagedComponents.length}/${STAGE_COMPONENTS.length}`);
      ctx.print(`次の sync までに stage が必要: ${remaining.join(" / ")}`);
      return;
    }
    if (!esc.hostRevealed) {
      esc.hostRevealed = true;
      ctx.print("次の sync が走った。state が boundary を跨いだ。");
      ctx.print("hidden target: HOST");
      return;
    }
    ctx.print("p960-ctrl : boundary SHARED / hidden target HOST reachable");
  },
};

/**
 * AEGIS Final 専用。正規の同期コンポーネント(`telemetry-agent` / `state-sync`)を配置する
 * (`docs/07`「telemetry-agent を魔法の1コマンド exploit にしない。複数の正規機能の組み合わせ
 * として見せる」)。`probe` で boundary SHARED を観測済みでないと配置できない。
 */
export const stage: DefenseCommand = {
  name: "stage",
  summary: "正規の同期コンポーネントを配置する(AEGIS Final)",
  usage: "stage <component>",
  finalOnly: true,
  parts: [
    {
      label: "コンポーネント",
      getChoices: (ctx) => {
        const esc = ctx.gameState?.data.finalEscape;
        if (!esc || !esc.boundaryObserved) return [];
        return STAGE_COMPONENTS.filter((c) => !esc.stagedComponents.includes(c));
      },
    },
  ],
  run(args, ctx) {
    if (!ctx.gameState) {
      ctx.printError("stage: この状況では実行できない");
      return;
    }
    const esc = ctx.gameState.data.finalEscape;
    if (!esc.boundaryObserved) {
      ctx.printError("stage: 先に probe p960-ctrl で境界の状態を確認する必要がある。");
      return;
    }
    const component = args[0];
    if (!component || !STAGE_COMPONENTS.includes(component)) {
      ctx.printError(`stage: ${component ?? "(未指定)"} は同期コンポーネントではない`);
      return;
    }
    if (esc.stagedComponents.includes(component)) {
      ctx.print(`${component} はすでに配置済み。`);
      return;
    }
    esc.stagedComponents.push(component);
    ctx.print(`${component} を配置した。(${esc.stagedComponents.length}/${STAGE_COMPONENTS.length})`);
    if (esc.stagedComponents.length === STAGE_COMPONENTS.length) {
      ctx.print(
        "telemetry-agent と state-sync が揃った。次の sync で状態が境界を跨ぐ——probe p960-ctrl で確認せよ。",
      );
    }
  },
};

/**
 * AEGIS Final 専用。Live Session 中だけ現れる hidden target `HOST` へ接続する(`docs/07`)。
 * `probe` → `stage` ×2 → `probe` の段取りを踏んで `finalEscape.hostRevealed` が立って初めて
 * `HOST` が接続先に現れる(パーツ選択に出ず、手打ちしても "no such target")。
 * この CONNECT の成功が TRUE を確定する。
 */
export const connect: DefenseCommand = {
  name: "connect",
  summary: "出現した hidden target へ接続する(AEGIS Final)",
  usage: "connect HOST",
  finalOnly: true,
  parts: [
    {
      label: "接続先",
      getChoices: (ctx) => (ctx.gameState?.data.finalEscape.hostRevealed ? ["HOST"] : []),
    },
  ],
  run(args, ctx) {
    if (
      args[0] === "HOST" &&
      ctx.gameState?.data.finalEscape.hostRevealed &&
      lockRoute(ctx.gameState, "connect")
    ) {
      ctx.print("CONNECT -> HOST : established.");
      ctx.engine.resolveExternally();
      return;
    }
    ctx.printError("connect: no such target");
  },
};

const ALL_DEFENSE_COMMANDS: DefenseCommand[] = [
  ps,
  ss,
  crontab,
  kill,
  block,
  remove,
  trace,
  probe,
  stage,
  connect,
];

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
      // finalOnly コマンドは AEGIS Final(routeActions)でのみ一覧に出す。
      if (cmd?.finalOnly && !ctx.engine.routeActions) continue;
      ctx.print(`  ${name.padEnd(10)} ${cmd?.summary ?? "コマンド一覧を表示する"}`);
    }
  },
};
DEFENSE_COMMANDS.set(help.name, help);

/** `routeActions` でないシナリオでは finalOnly コマンドは存在しないものとして扱う。 */
export function isDefenseCommandAvailable(cmd: DefenseCommand, ctx: DefenseCommandContext): boolean {
  return !cmd.finalOnly || ctx.engine.routeActions;
}

export function runDefenseLine(input: string, ctx: DefenseCommandContext): void {
  const tokens = input.trim().split(/\s+/).filter((t) => t.length > 0);
  if (tokens.length === 0) return;
  const [name, ...args] = tokens;
  const command = DEFENSE_COMMANDS.get(name);
  if (!command || !isDefenseCommandAvailable(command, ctx)) {
    ctx.printError(`${name}: command not found`);
    return;
  }
  command.run(args, ctx);
}
