/**
 * 防御パート(インシデントレスポンス)のコアループ。
 * ロキ側のキルチェーンは実時間で自動進行し、プレイヤーは
 * 調査(discover)→封じ込め(kill/block)→根絶(remove persistence) で対抗する。
 * 実時間の秒数(stageDurationMs)は仮の値であり、要調整(ストーリー・ゲームシステム設計メモ 参照)。
 */

export interface KillChainStage {
  id: string;
  label: string;
}

export const KILL_CHAIN_STAGES: KillChainStage[] = [
  { id: "intrusion", label: "侵入" },
  { id: "persistence", label: "永続化" },
  { id: "privilege-escalation", label: "権限昇格" },
  { id: "data-capture", label: "目標データ捕捉" },
  { id: "exfiltration", label: "持ち出し/破壊" },
];

export interface DefenseProcess {
  pid: number;
  name: string;
  malicious: boolean;
  killed: boolean;
  discovered: boolean;
}

export interface DefenseConnection {
  id: string;
  remoteIp: string;
  port: number;
  malicious: boolean;
  blocked: boolean;
  discovered: boolean;
}

export interface DefensePersistence {
  id: string;
  description: string;
  malicious: boolean;
  removed: boolean;
  discovered: boolean;
}

export interface DefenseScenario {
  title: string;
  /** 1段階あたりの猶予(ミリ秒)。仮の値、要調整。 */
  stageDurationMs: number;
  processes: DefenseProcess[];
  connections: DefenseConnection[];
  persistence: DefensePersistence[];
}

export function createBoss1Scenario(): DefenseScenario {
  return {
    title: "インシデント対応訓練: 侵入検知",
    stageDurationMs: 90_000,
    processes: [
      { pid: 118, name: "sshd", malicious: false, killed: false, discovered: false },
      { pid: 892, name: "cron", malicious: false, killed: false, discovered: false },
      { pid: 4471, name: "sh -c /tmp/.x/agent", malicious: true, killed: false, discovered: false },
    ],
    connections: [
      { id: "conn-1", remoteIp: "203.0.113.10", port: 443, malicious: false, blocked: false, discovered: false },
      { id: "conn-2", remoteIp: "198.51.100.23", port: 4444, malicious: true, blocked: false, discovered: false },
    ],
    persistence: [
      {
        id: "pers-1",
        description: "0 3 * * * /usr/sbin/logrotate",
        malicious: false,
        removed: false,
        discovered: false,
      },
      {
        id: "pers-2",
        description: "*/5 * * * * /tmp/.x/agent --resume",
        malicious: true,
        removed: false,
        discovered: false,
      },
    ],
  };
}

/**
 * ボス1(ショック事件)のストーリー版。シナリオの中身(プロセス・接続・永続化の構成)は
 * `createBoss1Scenario`(訓練ミッションで使用)と同一で、タイトルのみストーリー文脈に
 * 差し替える(2026-07-27、フェーズ2)。「上級者へのニヤり」の実例(4444=Metasploitの
 * デフォルトポート、隠しディレクトリ名の/tmp/.x/agent等)は訓練版と共有する。
 */
export function createShockBossScenario(): DefenseScenario {
  return { ...createBoss1Scenario(), title: "何者かによる侵入 — 初撃" };
}

export type DefenseOutcome = "ongoing" | "won" | "lost";

export interface DefenseEngineSnapshot {
  stageIndex: number;
  stage: KillChainStage;
  stageElapsedMs: number;
  stageDurationMs: number;
  outcome: DefenseOutcome;
}

export type ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export interface DefenseEngineCallbacks {
  onTick?: (snapshot: DefenseEngineSnapshot) => void;
  onStageAdvance?: (snapshot: DefenseEngineSnapshot) => void;
  onWin?: () => void;
  onLose?: () => void;
}

const TICK_MS = 1000;

export class DefenseEngine {
  private scenario: DefenseScenario;
  private stageIndex = 0;
  private stageElapsedMs = 0;
  private outcome: DefenseOutcome = "ongoing";
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly scenarioFactory: () => DefenseScenario,
    private readonly callbacks: DefenseEngineCallbacks = {},
  ) {
    this.scenario = scenarioFactory();
  }

  get title(): string {
    return this.scenario.title;
  }

  get processes(): readonly DefenseProcess[] {
    return this.scenario.processes;
  }

  get connections(): readonly DefenseConnection[] {
    return this.scenario.connections;
  }

  get persistence(): readonly DefensePersistence[] {
    return this.scenario.persistence;
  }

  get currentOutcome(): DefenseOutcome {
    return this.outcome;
  }

  snapshot(): DefenseEngineSnapshot {
    return {
      stageIndex: this.stageIndex,
      stage: KILL_CHAIN_STAGES[this.stageIndex],
      stageElapsedMs: this.stageElapsedMs,
      stageDurationMs: this.scenario.stageDurationMs,
      outcome: this.outcome,
    };
  }

  start(): void {
    this.stop();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  retry(): void {
    this.stop();
    this.scenario = this.scenarioFactory();
    this.stageIndex = 0;
    this.stageElapsedMs = 0;
    this.outcome = "ongoing";
    this.start();
  }

  private tick(): void {
    if (this.outcome !== "ongoing") return;
    this.stageElapsedMs += TICK_MS;
    if (this.stageElapsedMs >= this.scenario.stageDurationMs) {
      this.advanceStage();
    }
    this.callbacks.onTick?.(this.snapshot());
  }

  /** キルチェーンを1段階進める。通常は時間切れで、過剰反応時はペナルティとして呼ばれる。 */
  private advanceStage(): void {
    if (this.outcome !== "ongoing") return;
    this.stageIndex++;
    this.stageElapsedMs = 0;
    this.callbacks.onStageAdvance?.(this.snapshot());
    if (this.stageIndex >= KILL_CHAIN_STAGES.length - 1) {
      this.lose();
    }
  }

  private win(): void {
    if (this.outcome !== "ongoing") return;
    this.outcome = "won";
    this.stop();
    this.callbacks.onWin?.();
  }

  private lose(): void {
    if (this.outcome !== "ongoing") return;
    this.outcome = "lost";
    this.stop();
    this.callbacks.onLose?.();
  }

  private checkWinCondition(): void {
    if (this.outcome !== "ongoing") return;
    const processesClear = this.scenario.processes.filter((p) => p.malicious).every((p) => p.killed);
    const connectionsClear = this.scenario.connections.filter((c) => c.malicious).every((c) => c.blocked);
    const persistenceClear = this.scenario.persistence.filter((p) => p.malicious).every((p) => p.removed);
    if (processesClear && connectionsClear && persistenceClear) {
      this.win();
    }
  }

  investigateProcesses(): readonly DefenseProcess[] {
    this.scenario.processes.forEach((p) => (p.discovered = true));
    return this.processes;
  }

  investigateConnections(): readonly DefenseConnection[] {
    this.scenario.connections.forEach((c) => (c.discovered = true));
    return this.connections;
  }

  investigatePersistence(): readonly DefensePersistence[] {
    this.scenario.persistence.forEach((p) => (p.discovered = true));
    return this.persistence;
  }

  killProcess(pid: number): ActionResult<{ malicious: boolean }> {
    if (this.outcome !== "ongoing") return { ok: false, error: "対応は既に終了している" };
    const proc = this.scenario.processes.find((p) => p.pid === pid);
    if (!proc) return { ok: false, error: `プロセス ${pid} は存在しない` };
    if (!proc.discovered) return { ok: false, error: `プロセス ${pid} はまだ発見していない(ps で調査せよ)` };
    if (proc.killed) return { ok: false, error: `プロセス ${pid} はすでに停止済み` };
    proc.killed = true;
    if (!proc.malicious) {
      this.advanceStage();
    } else {
      this.checkWinCondition();
    }
    return { ok: true, malicious: proc.malicious };
  }

  blockConnection(id: string): ActionResult<{ malicious: boolean }> {
    if (this.outcome !== "ongoing") return { ok: false, error: "対応は既に終了している" };
    const conn = this.scenario.connections.find((c) => c.id === id || c.remoteIp === id);
    if (!conn) return { ok: false, error: `接続 ${id} は存在しない` };
    if (!conn.discovered) return { ok: false, error: `接続 ${id} はまだ発見していない(ss で調査せよ)` };
    if (conn.blocked) return { ok: false, error: `接続 ${id} はすでに遮断済み` };
    conn.blocked = true;
    if (!conn.malicious) {
      this.advanceStage();
    } else {
      this.checkWinCondition();
    }
    return { ok: true, malicious: conn.malicious };
  }

  removePersistence(id: string): ActionResult<{ malicious: boolean }> {
    if (this.outcome !== "ongoing") return { ok: false, error: "対応は既に終了している" };
    const entry = this.scenario.persistence.find((p) => p.id === id);
    if (!entry) return { ok: false, error: `永続化エントリ ${id} は存在しない` };
    if (!entry.discovered) return { ok: false, error: `${id} はまだ発見していない(crontab -l で調査せよ)` };
    if (entry.removed) return { ok: false, error: `${id} はすでに除去済み` };
    entry.removed = true;
    if (!entry.malicious) {
      this.advanceStage();
    } else {
      this.checkWinCondition();
    }
    return { ok: true, malicious: entry.malicious };
  }
}
