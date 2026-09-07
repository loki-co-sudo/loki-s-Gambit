import { RouteLock } from "./gameState";

/**
 * 周回をまたいで残る情報(設計資料v2 `docs/06` `docs/10`)。
 * `GameState`(NEW GAMEでリセットされるCurrent Run)とは明確に分離する。
 *
 * 用途: 固定のPROJECT 960 archive履歴に加えて、過去の実プレイの重要選択に応じて
 * Past Subject の archive 表現を微調整する(「前周のあなた」とは明言しない)。
 *
 * インスタンス化・localStorage への永続化(`SaveManager` の `META_KEY`)・エンディング到達時の
 * `appendRun` は 2026-09-07 に配線済み。archive *表示* への反映は現状 RESIDUAL の1語フラグ
 * (`createInitialFileSystem({ pastEndings })`)のみ。RunSummary の relationship/action choices を
 * 使ったより踏み込んだ差分は、ゲーム内に対応する「選択」機構ができてから(後続、Hiro + Rei 判断)。
 *
 * 依存方向の約束: このファイルは `gameState.ts` を import してよいが、`gameState.ts` は
 * `metaProgress.ts` を import しない(循環回避)。「過去周の archive を seed する」処理は
 * `main.ts` 側で両者を繋ぐ(NEW GAME 時に `loadMeta().data.completedRuns` を読む)。
 */

/** 1周分の要約。保存候補は `docs/06`。 */
export interface RunSummary {
  ending: Exclude<RouteLock, "none">;
  playerName: string;
  /** 主要な人間関係の選択(Maya / Nadia / Jack / Owen / Gareth との距離感など)。
   *  対応する選択機構がゲーム内にできるまで空。仮値で埋めない(Hiro 指示 2026-09-07)。 */
  majorRelationshipChoices: Record<string, string>;
  /** 主要な行動選択(探索の深さ、Gareth案件の受否など)。
   *  同上。空のまま(Gareth chain の帰結を記録するかは Hiro + Rei 判断待ち)。 */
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
