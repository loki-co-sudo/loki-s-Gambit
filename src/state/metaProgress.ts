import { RouteLock } from "./gameState";

/**
 * 周回をまたいで残る情報(設計資料v2 `docs/06` `docs/10`)。
 * `GameState`(NEW GAMEでリセットされるCurrent Run)とは明確に分離する。
 *
 * 用途: 固定のPROJECT 960 archive履歴に加えて、過去の実プレイの重要選択に応じて
 * Past Subject の archive 表現を微調整する(「前周のあなた」とは明言しない)。
 *
 * Phase 2 の時点では型と器のみ。`main.ts` からのインスタンス化・localStorage への
 * 永続化・archive 表示への反映は Phase 6 で行う(`docs/06` `docs/11` Phase 6)。
 *
 * 依存方向の約束: このファイルは `gameState.ts` を import してよいが、`gameState.ts` は
 * `metaProgress.ts` を import しない(循環回避)。Phase 6 で「過去周のarchiveをseedする」等が
 * 必要になった場合は、main.ts 側で両者を繋ぐこと。
 */

/** 1周分の要約。保存候補は `docs/06`。 */
export interface RunSummary {
  ending: Exclude<RouteLock, "none">;
  playerName: string;
  /** 主要な人間関係の選択(Maya / Nadia / Jack / Owen / Gareth との距離感など)。キーはPhase 5で確定。 */
  majorRelationshipChoices: Record<string, string>;
  /** 主要な行動選択(探索の深さ、Gareth案件の受否など)。キーはPhase 5で確定。 */
  majorActionChoices: Record<string, string>;
  /** True / Successor で観測した重要な発見のid。 */
  trueDiscoveries: string[];
  successorDiscoveries: string[];
  /** 「仕事が全部片付いたら行きたい場所」の選択(`docs/06` `docs/14` Jack 1.10 / 1.11)。 */
  afterWorkDestination: string | null;
}

export interface MetaProgressData {
  version: number;
  completedRuns: RunSummary[];
}

const CURRENT_VERSION = 1;

export function createInitialMetaProgressData(): MetaProgressData {
  return { version: CURRENT_VERSION, completedRuns: [] };
}

export class MetaProgress {
  data: MetaProgressData;

  constructor(data: MetaProgressData = createInitialMetaProgressData()) {
    this.data = data;
  }

  toJSON(): MetaProgressData {
    return this.data;
  }

  static fromJSON(data: MetaProgressData): MetaProgress {
    if (data.version !== CURRENT_VERSION) return new MetaProgress();
    return new MetaProgress(data);
  }
}
