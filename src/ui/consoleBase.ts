import { AssistanceMode } from "../state/gameState";
import { setInputValue, setupAutoGrow } from "./autoGrow";
import { BuilderCommand, BuilderTargets, CommandBuilder } from "./commandBuilder";
import { typewriteInto, TypewriterHandle } from "./typewriter";
import { findValueAt, textAtPoint } from "./valuePicker";
import { isNarrowViewport } from "./viewport";

/** 入力欄の低レベルなUI状態。
 *  - typed: フリーテキスト入力欄(+ Tab補完・↑履歴)。
 *  - parts: COMMAND BUILDER(command / option / target をタップで組み立てる)。
 *  v2の `assistanceMode`(guided / independent)はこの上位の認知支援状態で、
 *  `applyAssistanceMode()` が typed/parts の見せ方を切り替える。
 *  さらに狭い画面(スマホ幅、`viewport.ts`)では、guided でも手打ちを使わせず parts に固定する
 *  (`canToggleMode()` / `refreshResponsiveMode()`)。 */
export type InputMode = "typed" | "parts";

/** Terminal/TrainingConsole/DefenseConsoleの3コンソールに共通する画面要素。 */
export interface ConsoleBaseElements {
  screenEl: HTMLElement;
  modeToggleEl: HTMLElement;
  windowStackEl: HTMLElement;
  builderContainerEl: HTMLElement;
  builderExecuteBtn: HTMLButtonElement;
  builderCancelBtn: HTMLButtonElement;
  inputRowEl: HTMLElement;
  inputEl: HTMLTextAreaElement;
  promptEl: HTMLElement;
  /** スマホ表示専用の「実行」「削除」ボタン(手打ちモードの時だけ表示される)。 */
  mobileExecBtn: HTMLButtonElement;
  mobileClearBtn: HTMLButtonElement;
}

/**
 * Terminal/TrainingConsole/DefenseConsoleに共通する「画面出力・入力欄・モード切替・
 * コマンドビルダー配線」を集約した基底クラス。コマンドの実行方法(どのシェルへ渡すか、
 * どんなガード条件で弾くか)はコンソールごとに大きく異なるため、`submitLine`と
 * `buildCommandSpecs`はサブクラスに実装を委ねる。
 */
export abstract class ConsoleBase<TEl extends ConsoleBaseElements = ConsoleBaseElements> {
  protected mode: InputMode = "typed";
  /**
   * category:"tool"のコマンド実行中だけtrueにし、出力をタイプライター演出(typewriteInto)で流す。
   * 一度もtrueにしなければ常に即時表示(DefenseConsoleはこちら)になる。
   */
  protected slowPrint = false;
  protected readonly builder: CommandBuilder;

  /** v2の入力支援状態(`docs/08` `docs/10`)。既定は guided。`applyAssistanceMode()` で更新する。 */
  protected assistance: AssistanceMode = "guided";
  /**
   * PC幅(手打ちを選べる状況)でプレイヤーが最後に選んでいた入力モード。狭い画面では parts に
   * 固定するが、PC幅へ戻ったときにこの値へ復帰させる。**セーブデータには保存しない**
   * (レスポンシブな実効モードは永続化しない)。
   */
  private pcPreferredMode: InputMode = "typed";
  /** いま狭い画面(スマホ幅)か。既定は `viewport.ts` の実測。テストは差し替え可能。 */
  private readonly narrow: () => boolean;

  constructor(protected readonly el: TEl, isNarrow: () => boolean = isNarrowViewport) {
    this.narrow = isNarrow;
    this.builder = new CommandBuilder({
      container: this.el.builderContainerEl,
      getCommands: () => this.buildCommandSpecs(),
      onExecute: (line) => this.submitLine(line),
      onChange: (draft) => this.reflectDraft(draft),
      executeBtn: this.el.builderExecuteBtn,
      cancelBtn: this.el.builderCancelBtn,
      getTargets: () => this.buildTargets(),
      isCompact: () => this.narrow(),
    });
    this.el.screenEl.addEventListener("click", (e) => this.pickValueFromScreen(e));
    setupAutoGrow(this.el.inputEl);
    this.el.inputEl.addEventListener("keydown", (e) => this.onKeyDown(e));
    this.el.mobileExecBtn.addEventListener("click", () => this.submitCurrentInput());
    this.el.mobileClearBtn.addEventListener("click", () => {
      setInputValue(this.el.inputEl, "");
      this.focus();
    });
    this.setupModeToggle();
  }

  protected abstract buildCommandSpecs(): BuilderCommand[];
  protected abstract submitLine(value: string): void;

  /** 「ターゲット」タブの中身。未実装(既定null)のコンソール(TRAINING/防御コンソール等)では
   *  タブ自体が出ない(2026-07-31新設)。Terminalのみオーバーライドする。 */
  protected buildTargets(): BuilderTargets | null {
    return null;
  }

  /** スマホ幅で、画面に出ている値(ファイル名・IP・PID等)をタップしたら操作の選択へつなぐ。
   *  対象は、いま候補として選べる値だけ(未発見の値には反応しない)。 */
  private pickValueFromScreen(e: MouseEvent): void {
    if (this.mode !== "parts" || !this.narrow()) return;
    if ((e.target as HTMLElement).closest("button")) return;
    const hit = textAtPoint(e.clientX, e.clientY);
    if (!hit) return;
    const value = findValueAt(hit.text, hit.offset, this.builder.pickableValues());
    if (value !== null) this.builder.pickValue(value);
  }

  /** 現在アニメーション中のタイプライター演出(スキップ対象は常にこれだけ)。 */
  private activeTypewriters: TypewriterHandle[] = [];
  /** タイプライター行を上から順に1本ずつ流すための直列キュー(2026-07-28新設)。
   *  print()は同期的に呼ばれる(呼び出し元はawaitしない)ため、行ごとに独立して
   *  typewriteIntoを起動すると、前の行の文字送りが終わる前に次の行が始まり、
   *  複数行が同時に流れて見える不具合があった。 */
  private typewriterChain: Promise<void> = Promise.resolve();
  /** skipTypewriters()以降、このコマンドの出力分はキューに積まれた分も含めて即座に全文表示する。
   *  resetTypewriterQueue()(新しいコマンドの実行開始時)でfalseに戻る。 */
  private skipQueuedTypewriters = false;

  focus(): void {
    // パーツ選択モード中は入力欄を操作不可にしているため、フォーカスも当てない
    // (スマホでソフトキーボードが不用意に開くのを防ぐ)。
    if (this.el.inputEl.disabled) return;
    this.el.inputEl.focus({ preventScroll: true });
  }

  /** プロンプトラベルを更新する(2026-07-28新設、4箇所の直接代入を集約)。 */
  protected setPrompt(text: string): void {
    this.el.promptEl.textContent = text;
  }

  /** 進行中および これから始まるタイプライター演出を、残りを一括表示して即座に終える
   *  (2026-07-27新設)。画面タップ(フォーカス)と同じ操作に相乗りさせ、専用ボタンを増やさない設計。 */
  skipTypewriters(): void {
    this.skipQueuedTypewriters = true;
    for (const handle of this.activeTypewriters) handle.skip();
  }

  /** 新しいコマンドの出力を始める前に呼ぶ(Terminal/TrainingConsoleのdispatch冒頭)。
   *  直列キューとスキップ状態を、コマンドの区切りごとにリセットする。
   *  前のコマンドの出力がまだアニメーション中(例: 直前のprint()が呼ばれた直後にdispatchが
   *  終わり、入力欄が再度有効になった瞬間にユーザーが即座に次のコマンドを打った場合)に
   *  そのままキューだけ空にすると、古い行のタイプライターと新しいコマンドの1行目が同時に
   *  流れてしまう。先に古い分を完了させてから(skipと同じ経路)キューを空にする(2026-07-28修正)。 */
  protected resetTypewriterQueue(): void {
    for (const handle of this.activeTypewriters) handle.skip();
    this.typewriterChain = Promise.resolve();
    this.skipQueuedTypewriters = false;
  }

  private runTypewriter(row: HTMLElement, line: string): void {
    // 前の行の文字送りが終わるまでこの行の文字送りを始めない(直列化)。
    this.typewriterChain = this.typewriterChain.then(() => {
      if (this.skipQueuedTypewriters) {
        row.textContent = line;
        this.el.screenEl.scrollTop = this.el.screenEl.scrollHeight;
        return;
      }
      const handle = typewriteInto(row, line, this.el.screenEl);
      this.activeTypewriters.push(handle);
      return handle.promise.then(() => {
        this.activeTypewriters = this.activeTypewriters.filter((h) => h !== handle);
      });
    });
  }

  protected print(line = ""): void {
    const row = document.createElement("div");
    row.className = "line";
    // 入力行(プロンプト+入力欄)は常に画面最下部に留めるため、その直前に挿入する
    // (本物の端末のように、入力欄が出力と地続きの最終行として見えるようにする)。
    this.el.screenEl.insertBefore(row, this.el.inputRowEl);
    if (this.slowPrint && line.length > 0) {
      this.runTypewriter(row, line);
    } else {
      row.textContent = line;
    }
    this.el.screenEl.scrollTop = this.el.screenEl.scrollHeight;
  }

  protected printError(line = ""): void {
    const row = document.createElement("div");
    row.className = "line line--error";
    this.el.screenEl.insertBefore(row, this.el.inputRowEl);
    if (this.slowPrint && line.length > 0) {
      this.runTypewriter(row, line);
    } else {
      row.textContent = line;
    }
    this.el.screenEl.scrollTop = this.el.screenEl.scrollHeight;
  }

  protected clearScreen(): void {
    // 入力行は画面の子要素として常駐しているため、それ以外の出力行だけを消す。
    this.el.screenEl.querySelectorAll(".line").forEach((row) => row.remove());
  }

  private setupModeToggle(): void {
    this.el.modeToggleEl.querySelectorAll<HTMLButtonElement>(".mode-toggle__btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        // バーが出ているのは「手打ち/パーツを選べる」状況(guided かつ PC幅)だけ。
        // それ以外でクリックが来ても無視する(防御的)。
        if (!this.canToggleMode()) return;
        this.setInputModeIntent((btn.dataset.mode as InputMode) ?? "typed");
      });
    });
  }

  /**
   * 手打ち/パーツ選択をプレイヤーが切り替えられる状況か。
   * - independent: 常に parts 固定なので不可。
   * - 狭い画面(スマホ幅): 手打ちを使わせないので不可。
   * - guided かつ PC幅: 可。
   */
  protected canToggleMode(): boolean {
    return this.assistance === "guided" && !this.narrow();
  }

  /** いま画面に出すべき実効入力モード。independent または狭い画面では強制的に parts。 */
  private effectiveMode(): InputMode {
    if (this.assistance === "independent") return "parts";
    if (this.narrow()) return "parts";
    return this.pcPreferredMode;
  }

  /**
   * サブクラスの初期化、およびモード切替バーのクリックから呼ぶ。「PC幅でプレイヤーが選ぶ
   * 既定モード」を更新し、狭い画面なら parts に落とし込んだうえで実際のUIへ反映する。
   */
  protected setInputModeIntent(mode: InputMode, opts?: { silent?: boolean }): void {
    this.pcPreferredMode = mode;
    this.el.modeToggleEl.hidden = !this.canToggleMode();
    this.applyMode(this.effectiveMode(), opts);
  }

  /**
   * 画面幅がスマホ幅の境界をまたいだとき(PC ⇄ スマホ、画面回転を含む)に呼ぶ。
   * モード切替バーの表示可否と実効入力モードを取り直す。フォーカスは奪わない
   * (リサイズでソフトキーボードが不用意に開かないように silent)。
   */
  refreshResponsiveMode(): void {
    this.el.modeToggleEl.hidden = !this.canToggleMode();
    const target = this.effectiveMode();
    if (target !== this.mode) this.applyMode(target, { silent: true });
    // モードが同じ(parts のまま)でも、幅によって一覧の見せ方が変わるため描き直す。
    else if (this.mode === "parts") this.builder.render();
  }

  /**
   * v2の入力支援状態(`docs/08` `docs/10`)を反映する。ショック(物語イベント)には直結させない。
   * - guided:      typed / parts を自由に切り替えられる(モード切替バーを表示)。
   * - independent: 「手入力にはしない。command / option / target をタップで自分で組み立てる」
   *                (`docs/08`)。モード切替バーを隠して parts へ固定する。旧 `lockPartsMode()` が
   *                「手打ちへ強制」だったのとは**逆**で、v2は「自分で組み立てる」側へ寄せる。
   * HINTによる候補の絞り込み(guidedでは「ほぼ完成した候補」)は、各スロットの `getChoices` が
   * `ctx.gameState.data.assistanceMode` を見て出し分ける形で、ミッション着手時(Phase 5)に仕込む。
   *
   * 注意: guided へ戻すときは「切り替えバーを再表示して、選択をプレイヤーに委ねる」だけで、
   * `this.mode` を勝手に typed へ戻さない(independent で parts に入っていたら parts のまま)。
   * そのため、independent→guided では現在のモードを PC幅の既定として引き継ぐ。
   * NEW GAME 等で確実に typed へ戻したい場合は、呼び出し側で `setInputModeIntent("typed")` すること。
   *
   * 狭い画面(スマホ幅)では guided でも parts に固定し、バーを隠す(`canToggleMode()`)。
   * この判定は `refreshResponsiveMode()` と共通で、画面幅が変わるたびに取り直される。
   */
  applyAssistanceMode(mode: AssistanceMode): void {
    // independent から guided へ戻す局面では、いま表示しているモードを PC幅の既定として保つ
    // (バーを再表示するだけで typed へ戻さない、という既存挙動を維持する)。
    if (mode === "guided" && this.assistance !== "guided") {
      this.pcPreferredMode = this.mode;
    }
    this.assistance = mode;
    this.refreshResponsiveMode();
  }

  protected applyMode(mode: InputMode, opts?: { silent?: boolean }): void {
    this.mode = mode;
    this.el.modeToggleEl
      .querySelectorAll<HTMLButtonElement>(".mode-toggle__btn")
      .forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));
    this.el.windowStackEl.classList.toggle("window-stack--split", mode === "parts");
    // 手打ちモードの入力欄はキーボード表示中に固定される対象になる(実際に固定するかは
    // <html class="keyboard-open">が付いているか=ソフトキーボードが開いているかで決まる。CSS側参照)。
    this.el.inputRowEl.classList.toggle("input-row--pinned", mode === "typed");
    this.el.inputEl.disabled = mode === "parts";
    setInputValue(this.el.inputEl, "");
    if (mode === "parts") {
      this.builder.render();
    }
    if (mode !== "parts" && !opts?.silent) {
      this.focus();
    }
    this.onModeApplied(mode);
  }

  /** applyMode完了時に呼ばれるフック。共通要素に含まれない固有UI(Terminalのshortcutsel等)向け。 */
  protected onModeApplied(_mode: InputMode): void {}

  /** コマンドビルダーで組み立て中の内容を、入力欄にそのまま映す。 */
  protected reflectDraft(draft: string): void {
    if (this.mode !== "parts") return;
    setInputValue(this.el.inputEl, draft);
  }

  protected onKeyDown(e: KeyboardEvent): void {
    if (e.key === "Enter") {
      e.preventDefault();
      this.submitCurrentInput();
      return;
    }
    // Tabはブラウザのネイティブなフォーカス移動キーでもあるため、補完機能を持たない
    // コンソール(TrainingConsole/DefenseConsole)でも、ここで確実にpreventDefaultして
    // 下のショートカットボタン列へフォーカスが飛ばないようにする(Terminalは補完付きで上書き)。
    if (e.key === "Tab") {
      e.preventDefault();
    }
  }

  protected submitCurrentInput(): void {
    const value = this.el.inputEl.value;
    setInputValue(this.el.inputEl, "");
    this.submitLine(value);
  }
}
