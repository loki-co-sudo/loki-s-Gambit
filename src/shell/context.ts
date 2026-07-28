import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { TrainingDrill } from "../missions/trainingManager";
import { GameState } from "../state/gameState";
import { SessionState } from "./session";

export interface RequestLineOptions {
  mask?: boolean;
}

export interface TerminalIO {
  print(line?: string): void;
  /** エラー・失敗を表す行を出力する。画面上は赤字で表示される。 */
  printError(line: string): void;
  clear(): void;
  requestLine(promptText: string, opts?: RequestLineOptions): Promise<string>;
  /** ヘルプ・コマンドマニュアル画面を開く(2026-07-27新設)。TRAININGコンソールでは未提供。 */
  openHelp?: () => void;
}

/** TRAININGモードのコンソールでのみ設定される、挑戦中ドリルの情報(`report`コマンド用)。 */
export interface TrainingRuntime {
  drill: TrainingDrill;
  /** 正解報告(report)が成功した時に呼ばれる。TrainingConsole側の完了演出をトリガーする。 */
  onSolved: () => void;
}

export interface CommandContext extends TerminalIO {
  session: SessionState;
  missions: MissionManager;
  chat: ChatManager;
  bank: BankManager;
  /** TRAININGモードのコンソールから実行された場合のみ設定される。ストーリーのTERMINALではundefined。 */
  training?: TrainingRuntime;
  /** 上級者フラグ・検知ゲージ等の新規状態(2026-07-27〜)。ストーリーのTERMINAL/防御コンソールでのみ
   *  設定され、TRAININGモード(ストーリーと完全に独立)ではundefined。 */
  gameState?: GameState;
  /** ミッションのsubmit成功でtriggersShockが立った際に呼ばれる(2026-07-27新設、フェーズ2)。
   *  ストーリーのTERMINALでのみ設定される。 */
  triggerShock?: () => void;
  /** ミッションのsubmit成功でtriggersBoss2が立った際に呼ばれる(2026-07-28新設、フェーズ4)。
   *  triggerShockと同じ配線パターンで、ボス2(なりすまし)のストーリー版を起動する。 */
  triggerBoss2?: () => void;
  /** ミッションのsubmit成功でtriggersBoss3が立った際に呼ばれる(2026-07-28新設、フェーズ5)。
   *  triggerShock/triggerBoss2と同じ配線パターンで、ボス3(幾重の永続化)のストーリー版を起動する。 */
  triggerBoss3?: () => void;
  /** ミッション2(privilege-escalation)でroot奪取した直後に呼ばれる(2026-07-28新設、時系列シャッフルT6)。
   *  他のtrigger*と異なり外部コンソールを起動するものではなく、TERMINAL内で完結する短い
   *  「入力方式が一時的にぎこちなくなる」演出(design memo「真の時系列と提示順序」T6)。 */
  triggerMemoryGlitch?: () => void;
}

export type CommandHandler = (args: string[], ctx: CommandContext) => void | Promise<void>;

/**
 * パーツ選択方式(コマンド選択制)の入力UIが、このコマンドの引数をどう組み立てさせるかを表す1スロット分の仕様。
 * getChoices はUI描画のたびにctx(現在のcwd・セッション状態等)を見て動的に選択肢を計算する。
 */
export interface CommandPartSlot {
  label: string;
  getChoices: (ctx: CommandContext) => string[];
  allowFreeText?: boolean;
  freeTextPlaceholder?: string;
  optional?: boolean;
  /** trueの場合、値をトークンとして自動クォートせずそのまま連結する(複数引数をまとめた選択肢向け)。 */
  raw?: boolean;
}

export interface Command {
  name: string;
  summary: string;
  usage?: string;
  run: CommandHandler;
  /** パーツ選択方式で組み立てる際のスロット定義。未指定のコマンドは自由入力1枠のフォールバックになる。 */
  parts?: CommandPartSlot[];
  /** コマンドビルダーでのカテゴリ分け。未指定は"standard"(標準コマンド)扱い。 */
  category?: "standard" | "tool";
}
