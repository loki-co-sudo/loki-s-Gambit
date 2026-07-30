import { setInputValue, setupAutoGrow } from "./autoGrow";
import { BuilderCommand, BuilderTargets, CommandBuilder } from "./commandBuilder";
import { typewriteInto, TypewriterHandle } from "./typewriter";

/** "fused"はtrueエンド専用の第三の状態(design memo「コマンド入力方式」参照、2026-07-28新設)。
 *  ビルダー(ロキの記憶=学習データ)と手打ち(自分自身の経験)を同時に生かせる状態——
 *  ビルダーで組んだ下書きをそのまま手で書き換えて実行できる、両者の統合を表す。 */
export type InputMode = "typed" | "parts" | "fused";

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

  constructor(protected readonly el: TEl) {
    this.builder = new CommandBuilder({
      container: this.el.builderContainerEl,
      getCommands: () => this.buildCommandSpecs(),
      onExecute: (line) => this.submitLine(line),
      onChange: (draft) => this.reflectDraft(draft),
      executeBtn: this.el.builderExecuteBtn,
      cancelBtn: this.el.builderCancelBtn,
      getTargets: () => this.buildTargets(),
    });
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
      btn.addEventListener("click", () => this.applyMode((btn.dataset.mode as InputMode) ?? "typed"));
    });
  }

  /** パーツ選択モードへの切り替えボタンを無効化し、手打ちモードへ強制する(2026-07-27新設)。
   *  ショック(記憶混濁)後、記憶・勘に頼れなくなったことの表現(design memo「コマンド入力方式」参照)。
   *  呼び出し元(main.ts)がGameState.data.shockOccurredを見て、各コンソール起動時に呼ぶ想定。 */
  lockPartsMode(): void {
    const partsBtn = this.el.modeToggleEl.querySelector<HTMLButtonElement>('[data-mode="parts"]');
    if (partsBtn) partsBtn.disabled = true;
    if (this.mode === "parts") this.applyMode("typed", { silent: true });
  }

  /** バッドエンド用: `lockPartsMode()`で無効化したパーツ選択ボタンを再度有効化する
   *  (2026-07-28新設)。design memo「失っていたはずの操作の"滑らかさ"が戻ってくる」の表現
   *  ——自律を手放し、ロキの記憶(学習データ)の再生に主導権を明け渡したことの心地よさ。
   *  `GameState.data.shockOccurred`はあえて変更しない(ショックが起きた事実自体は記録上残る)。 */
  unlockPartsMode(): void {
    const partsBtn = this.el.modeToggleEl.querySelector<HTMLButtonElement>('[data-mode="parts"]');
    if (partsBtn) partsBtn.disabled = false;
  }

  /** trueエンド専用: パーツ選択と手打ちが融合した第三の状態に切り替える(2026-07-28新設)。
   *  design memo「コマンド入力方式」——ロキの記憶(学習データ)と、自分自身が積んだ経験が
   *  一つに統合されたことの表現。ビルダーと入力欄を同時に生かし、モード切替ボタン自体は
   *  役目を終えたものとして両方無効化する(以後typed/partsへ後戻りする意味がないため)。 */
  enableFusedMode(): void {
    this.el.modeToggleEl.querySelectorAll<HTMLButtonElement>(".mode-toggle__btn").forEach((btn) => {
      btn.disabled = true;
    });
    this.el.modeToggleEl.classList.add("mode-toggle--fused");
    this.applyMode("fused", { silent: true });
  }

  protected applyMode(mode: InputMode, opts?: { silent?: boolean }): void {
    this.mode = mode;
    this.el.modeToggleEl
      .querySelectorAll<HTMLButtonElement>(".mode-toggle__btn")
      .forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));
    this.el.windowStackEl.classList.toggle("window-stack--split", mode === "parts" || mode === "fused");
    // 手打ちモードの入力欄はキーボード表示中に固定される対象になる(実際に固定するかは
    // <html class="keyboard-open">が付いているか=ソフトキーボードが開いているかで決まる。CSS側参照)。
    // fusedも入力欄が常に生きている状態のため、typedと同じ扱いにする。
    this.el.inputRowEl.classList.toggle("input-row--pinned", mode === "typed" || mode === "fused");
    // 上画面はパーツ選択モードでのみ隠す(fusedは組み立て中のコマンドを見せつつ、直接編集もできる)。
    this.el.inputEl.disabled = mode === "parts";
    setInputValue(this.el.inputEl, "");
    // fusedはビルダー表示(parts側)と入力欄の生きた状態(typed側)を両立させるため、
    // 「ビルダーを描画する」と「フォーカスする」のどちらも切り捨てない。
    if (mode === "parts" || mode === "fused") {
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
    if (this.mode !== "parts" && this.mode !== "fused") return;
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
