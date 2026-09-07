import { SerializedVDir } from "../fs/vfs";
import { BankManager, BankSnapshot } from "../missions/bankManager";
import { ChatChannelSnapshot, ChatManager } from "../missions/chatManager";
import { MissionManager, MissionRunState } from "../missions/missionManager";
import { NewsArticle, NewsManager } from "../missions/newsManager";
import { TrainingManager } from "../missions/trainingManager";
import { SessionState } from "../shell/session";
import { GameState, GameStateData } from "./gameState";
import { MetaProgress, MetaProgressData, RunSummary } from "./metaProgress";

/**
 * セーブ / ロード / 周回(`docs/15` §11 item 11、`docs/06` `docs/10`)。
 *
 * 方針(2026-09-07、Hiro 確認):
 * - **オートセーブ1枠**。変更のたびにデバウンス保存し、常に上書き。手動セーブ UI は無い。
 * - **起動時はタイトルで CONTINUE / NEW GAME**。CONTINUE はセーブがある時だけ。
 * - **MetaProgress は保存だけ**。周回をまたいで `RunSummary` を積むが、archive 表現への反映は後続。
 *
 * `GameState`(現在プレイ)は `SAVE_KEY`、`MetaProgress`(周回持ち越し)は `META_KEY`。
 * どちらも壊れている / バージョン不一致なら黙って捨てて新規扱い(開発中の方針、`docs/11`)。
 */

const SAVE_KEY = "lokis-gambit:save";
const META_KEY = "lokis-gambit:meta";
const SAVE_VERSION = 1;

interface SaveBlob {
  version: number;
  savedAt: string;
  gameState: GameStateData;
  vfs: { root: SerializedVDir; cwd: string[] };
  missions: MissionRunState[];
  bank: BankSnapshot;
  chat: ChatChannelSnapshot[];
  training: string[];
  news: NewsArticle[];
}

export interface SaveManagerRefs {
  gameState: GameState;
  session: SessionState;
  missions: MissionManager;
  bank: BankManager;
  chat: ChatManager;
  training: TrainingManager;
  news: NewsManager;
}

export class SaveManager {
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly refs: SaveManagerRefs) {}

  // --- 現在プレイのセーブ ------------------------------------------------------

  hasSave(): boolean {
    return this.readBlob() !== null;
  }

  private readBlob(): SaveBlob | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const blob = JSON.parse(raw) as SaveBlob;
      if (!blob || blob.version !== SAVE_VERSION) return null;
      return blob;
    } catch {
      return null;
    }
  }

  save(): void {
    try {
      const blob: SaveBlob = {
        version: SAVE_VERSION,
        savedAt: new Date().toISOString(),
        gameState: this.refs.gameState.toJSON(),
        vfs: this.refs.session.baseVfs.toJSON(),
        missions: this.refs.missions.snapshotRunState(),
        bank: this.refs.bank.snapshot(),
        chat: this.refs.chat.snapshot(),
        training: this.refs.training.snapshotCompleted(),
        news: this.refs.news.snapshot(),
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(blob));
    } catch {
      // localStorage 不可(プライベートブラウズ / 容量超過)。セーブは諦める。
    }
  }

  /** 変更が起きたら呼ぶ。実際の書き込みは 500ms デバウンス。 */
  scheduleSave(): void {
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.save();
    }, 500);
  }

  /** タブを閉じる直前など、待たずに書き込みたいとき。 */
  flush(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.save();
  }

  /**
   * セーブがあれば `refs` の各マネージャへ復元して true。無い / 壊れている /
   * バージョン不一致なら false(呼び出し元は新規開始する)。
   * 各マネージャの `restore*` は副作用を出さない直接代入なので restore-safe。
   */
  load(): boolean {
    const blob = this.readBlob();
    if (!blob) return false;
    try {
      this.refs.gameState.data = GameState.fromJSON(blob.gameState).data;
      this.refs.session.baseVfs.replaceState(blob.vfs);
      this.refs.missions.restoreRunState(blob.missions);
      this.refs.bank.restore(blob.bank);
      this.refs.chat.restore(blob.chat);
      this.refs.training.restoreCompleted(blob.training);
      this.refs.news.restore(blob.news ?? []);
      return true;
    } catch {
      return false;
    }
  }

  clearSave(): void {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* noop */
    }
  }

  // --- MetaProgress(周回をまたぐ)------------------------------------------

  loadMeta(): MetaProgress {
    try {
      const raw = localStorage.getItem(META_KEY);
      if (!raw) return new MetaProgress();
      return MetaProgress.fromJSON(JSON.parse(raw) as MetaProgressData);
    } catch {
      return new MetaProgress();
    }
  }

  saveMeta(meta: MetaProgress): void {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(meta.toJSON()));
    } catch {
      /* noop */
    }
  }

  /** エンディング到達時に1周ぶんの要約を追記する(`docs/06`。archive 表現への反映は後続 item)。 */
  appendRun(summary: RunSummary): void {
    const meta = this.loadMeta();
    meta.data.completedRuns.push(summary);
    this.saveMeta(meta);
  }
}
