import { AssistanceMode } from "../state/gameState";
import { setInputValue, setupAutoGrow } from "./autoGrow";
import { BuilderCommand, BuilderTargets, CommandBuilder } from "./commandBuilder";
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

/** 塊の先頭を画面の上端に合わせるときに残す余白(px)。 */
const BLOCK_TOP_MARGIN = 6;

/** ツールが何かを見つけた行・接続や報告に成功した行。答えかどうかに関係なく、発見をすべて同じ強さで目立たせる。 */
function isHit(line: string): boolean {
  return /^Discovered open port |^\d+\/tcp\s+open|\(Status: \d+\)|^\[\d+\]\[\w+\] host: |^Welcome to |^調査結果を記録した/.test(line);
}

/**
 * Terminal/TrainingConsole/DefenseConsoleに共通する「画面出力・入力欄・モード切替・
 * コマンドビルダー配線」を集約した基底クラス。コマンドの実行方法(どのシェルへ渡すか、
 * どんなガード条件で弾くか)はコンソールごとに大きく異なるため、`submitLine`と
 * `buildCommandSpecs`はサブクラスに実装を委ねる。
 */
export abstract class ConsoleBase<TEl extends ConsoleBaseElements = ConsoleBaseElements> {
  protected mode: InputMode = "typed";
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
    this.el.screenEl.addEventListener("click", (e) => {
      if (this.running) this.skipOutput();
      else this.pickValueFromScreen(e);
    });
    this.setupMoreButton();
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

  /** コマンドの実行中か。実行中はプロンプトを隠し、次のコマンドを受け付けない。 */
  protected running = false;
  /** 画面タップ後、このコマンドの残りの間を飛ばす。次のコマンドで false に戻る。 */
  private fastForward = false;
  private readonly pendingWaits = new Map<ReturnType<typeof setTimeout>, () => void>();

  /** `CommandContext.wait` の実体。 */
  protected wait(ms: number): Promise<void> {
    if (this.fastForward || ms <= 0) return Promise.resolve();
    // 間のあとに出るものは新しい塊。早送り中の出力は、まとめて1つの塊になる。
    this.newBlock();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingWaits.delete(timer);
        resolve();
      }, ms);
      this.pendingWaits.set(timer, resolve);
    });
  }

  protected beginRun(): void {
    this.running = true;
    this.fastForward = false;
    this.el.inputEl.disabled = true;
    this.setPromptHidden(true);
    this.el.windowStackEl.classList.add("window-stack--running");
  }

  protected endRun(): void {
    this.running = false;
    this.setPromptHidden(false);
    this.el.windowStackEl.classList.remove("window-stack--running");
    // パーツ選択モードでは実行中も含め常に無効化しておく(手打ちモードでのみ再度有効化)。
    this.el.inputEl.disabled = this.mode === "parts";
    if (this.mode === "parts") this.builder.render();
  }

  /** 実行中のコマンドをその場で打ち切る。待ちを解決せずに捨てるので、続きの出力や接続は起きない。 */
  protected cancelRun(): void {
    if (!this.running) return;
    for (const timer of this.pendingWaits.keys()) clearTimeout(timer);
    this.pendingWaits.clear();
    this.endRun();
  }

  /** 実行中の行は、本物の端末と同じくプロンプトを出さない(パスワード入力中だけ出す)。 */
  protected setPromptHidden(hidden: boolean): void {
    this.el.inputRowEl.classList.toggle("input-row--running", hidden);
  }

  /** 実行中のコマンドを早送りし、残りの出力をまとめて出す。画面(出力)のタップで呼ばれる。 */
  skipOutput(): void {
    if (!this.running) return;
    this.fastForward = true;
    const waits = [...this.pendingWaits];
    this.pendingWaits.clear();
    for (const [timer, resolve] of waits) {
      clearTimeout(timer);
      resolve();
    }
  }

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

  protected print(line = ""): void {
    this.printRow(line, isHit(line) ? "line line--hit" : "line");
  }

  protected printError(line = ""): void {
    this.printRow(line, "line line--error");
  }

  /** 案内文(チュートリアルの説明など)。コマンドの出力と見分けられる見た目で出す。 */
  protected printGuide(line = ""): void {
    this.printRow(line, "line line--guide");
  }

  /** 打ったコマンドの行。それまでの出力を暗くし、ここから下が今回の結果だと分かるようにする。 */
  protected printCommand(line: string): void {
    this.el.screenEl.querySelectorAll(".line").forEach((row) => row.classList.add("line--past"));
    this.newBlock();
    this.printRow(line, "line line--command");
  }

  private printRow(line: string, className: string): void {
    const row = document.createElement("div");
    row.className = className;
    row.textContent = line;
    this.appendRow(row);
  }

  /** 出力行を画面へ足す。入力行(プロンプト+入力欄)は常に最終行に留めるため、その直前に挿入する
   *  (本物の端末のように、入力欄が出力と地続きの最終行として見えるようにする)。 */
  protected appendRow(row: HTMLElement): void {
    if (this.running) row.classList.add("line--new");
    this.el.screenEl.insertBefore(row, this.el.inputRowEl);
    if (this.blockPending) {
      this.blockStart = row;
      this.blockPending = false;
    }
    this.scrollToLatest();
  }

  /** いま読ませたい塊の先頭行。スクロールはこの行を画面の上へ追い出さない。 */
  private blockStart: HTMLElement | null = null;
  private blockPending = false;

  /** 次に出す行から新しい塊とする。 */
  protected newBlock(): void {
    this.blockPending = true;
  }

  /** 続きの行を、直前の塊の一部として扱う(直前の結果を画面に残したまま足す)。 */
  protected continueBlock(): void {
    this.blockPending = false;
  }

  /** 最新の出力が見える位置へ送る。塊が画面より長いときは、末尾ではなく塊の先頭に合わせる。 */
  private scrollToLatest(): void {
    const screen = this.el.screenEl;
    const bottom = screen.scrollHeight - screen.clientHeight;
    let top = bottom;
    if (this.blockStart && screen.contains(this.blockStart)) {
      const offset = this.blockStart.getBoundingClientRect().top - screen.getBoundingClientRect().top;
      top = Math.min(bottom, screen.scrollTop + offset - BLOCK_TOP_MARGIN);
    }
    screen.scrollTop = Math.max(0, top);
    this.updateMoreButton();
  }

  /** 画面の下に続きが隠れている間だけ出すボタン。押すと1画面ぶん送る。 */
  private readonly moreEl = document.createElement("div");

  private setupMoreButton(): void {
    this.moreEl.className = "screen-more";
    this.moreEl.hidden = true;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "screen-more__btn";
    btn.textContent = "▼ 続き";
    btn.addEventListener("click", (e) => {
      // 画面タップ扱い(早送り・値の選択)にしない。
      e.stopPropagation();
      const screen = this.el.screenEl;
      screen.scrollTop += Math.max(40, screen.clientHeight - 48);
      this.updateMoreButton();
    });
    this.moreEl.appendChild(btn);
    this.el.screenEl.appendChild(this.moreEl);
    this.el.screenEl.addEventListener("scroll", () => this.updateMoreButton(), { passive: true });
  }

  private updateMoreButton(): void {
    const screen = this.el.screenEl;
    // 残りが空行や入力行だけなら、続きとは扱わない。
    const last = [...screen.querySelectorAll(".line")].reverse().find((row) => row.textContent !== "");
    const hiddenBelow = last
      ? last.getBoundingClientRect().bottom - screen.getBoundingClientRect().top - screen.clientHeight
      : 0;
    this.moreEl.hidden = hiddenBelow <= 4;
  }

  protected clearScreen(): void {
    // 入力行は画面の子要素として常駐しているため、それ以外の出力行だけを消す。
    this.el.screenEl.querySelectorAll(".line").forEach((row) => row.remove());
    this.blockStart = null;
    this.updateMoreButton();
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
