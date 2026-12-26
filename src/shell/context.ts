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
  /**
   * 「ファイル内容の1行」を出力する(2026-09-06新設、Phase 4)。表示は `print` と同じだが、
   * ストーリーのTERMINALでは加えて `observeEvidence()`(True Endの証拠観測、`docs/07` `docs/10`)を通す。
   * `docs/10` が禁じるのは「コマンド名で固定した判定」であって、内容ベースの観測は可。
   * `cat` と `grep` のヒット行だけがこれを使う。`echo`・"No such file" 等のエラーは `print` のまま
   * (ユーザーが打った文字列がそのまま画面に出るだけで、証拠を「観測」したことにはならないため)。
   * 未配線のコンソール(TRAINING等)では `print` と同じ挙動でよい。
   */
  printContent(line: string): void;
  /** エラー・失敗を表す行を出力する。画面上は赤字で表示される。 */
  printError(line: string): void;
  clear(): void;
  requestLine(promptText: string, opts?: RequestLineOptions): Promise<string>;
  /** 処理が進む間を置く(`shell/pace.ts` 経由で使う)。画面タップで早送り、中断すると以後は進まない。
   *  未提供のコンテキスト(テスト等)では待たない。 */
  wait?(ms: number): Promise<void>;
  /** ヘルプ・コマンドマニュアル画面を開く(2026-07-27新設)。TRAININGコンソールでは未提供。 */
  openHelp?: () => void;
}

/** TRAININGモードのコンソールでのみ設定される、挑戦中ドリルの情報(`report`コマンド用)。 */
export interface TrainingRuntime {
  drill: TrainingDrill;
  /** 正解報告(report)が成功した時に呼ばれる。TrainingConsole側の完了演出をトリガーする。 */
  onSolved: () => void;
  /**
   * ドリル中に画面へ表示された「答えになり得るトークン」(ポート番号・パス・パスワード等)。
   * `report` のパーツ選択候補に使う(TRAINING は `gameState` を持たないため専用に持つ)。
   * TrainingConsole が出力行を走査して積む。
   */
  discoveredAnswers: string[];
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
  // (Phase 5 Step 2+3: submit フラグ経由の triggerShock / triggerBoss2 / triggerBoss3 は撤去。
  //  ショック演出・ボス戦は K04 / M08 / M12 の防御ミッション(kind: "defense")の
  //  クリアに紐づけ、main.ts の防御コンソール onFinish で起動する。)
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
