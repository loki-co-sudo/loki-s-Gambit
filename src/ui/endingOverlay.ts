import { sleep } from "../util/sleep";
import { typewriteInto } from "./typewriter";

export type Ending = "normal" | "successor" | "true" | "contractor";

export interface EndingScript {
  /** ラスボス勝利直後、overlay の前に ThoughtWindow で流す内的独白。 */
  monologue: string[];
  /** 提示形式(2026-09-07新設)。
   *  - "card"(既定): 全画面暗転 → beats を1行ずつ → タイトルカードを提示して保持。
   *  - "terminal": LOKI OS の UI 群を畳んだ素のターミナルへ遷移し、`terminal.lines` を流したあと
   *    `terminal.prompt + terminal.typed` を**入力済み・未実行**の状態(点滅カーソル)で止める。
   *    TRUE 専用。将来ここに専用 Ending renderer を差し込めるよう、文面はデータ側に寄せてある。 */
  presentation?: "card" | "terminal";
  /** overlay 内で1行ずつ提示する情景 / ログ描写(`presentation: "card"` 用)。空配列可。 */
  beats: string[];
  /** `presentation: "terminal"` 用の素ターミナル演出。 */
  terminal?: {
    /** 順に表示する行。 */
    lines: string[];
    /** 最後に出すプロンプト(例 `"$ "`)。 */
    prompt: string;
    /** プロンプトの後に「入力済みだが実行しない」文字列(例 `"whoami"`)。実行結果は出さない。 */
    typed: string;
  };
  /** 最終カードの大見出し(`presentation: "card"` 用。全ルート共通)。 */
  cardTitle: string;
  /** 最終カードの副題(ルート名)。 */
  cardSubtitle: string;
}

/**
 * エンディング提示の文面。
 * 演出ロジックと文章を分離し、ルートごとの余韻だけをここで管理する。
 *
 * - NORMAL: 事件は止めたが Loki は逃亡。正体も Nadia 疑惑も確定させない。
 * - SUCCESSOR: 物理地点へ到達してノック。相手の姿・声・本人確認は描かない。
 * - TRUE: 真相を主人公に説明させない。LOKI OS が消え、素の端末だけを残す。
 * - CONTRACTOR: 物質的成功を描くが、断罪や人格リセットにはしない。
 */
export const ENDING_SCRIPTS: Record<Ending, EndingScript> = {
  normal: {
    monologue: [
      "……止まった。",
      "少なくとも、今夜の分は。",
      "ロキは、いない。",
    ],
    beats: [],
    cardTitle: "LOKI'S GAMBIT",
    cardSubtitle: "NORMAL",
  },
  successor: {
    monologue: [
      "……場所は出た。",
      "あとは、行くだけだ。",
    ],
    beats: [
      "たどり着いたのは、ありふれた建物の、ありふれた一室だった。",
      "扉の前に立つ。",
      "ノックする。",
      "——",
    ],
    cardTitle: "LOKI'S GAMBIT",
    cardSubtitle: "SUCCESSOR",
  },
  true: {
    // TRUE は主人公自身に PROJECT960 / Loki の意図 / AGI の意味を説明させない。
    // 理解はそれまでに置いた事実と、OS が消える演出そのものへ委ねる。
    monologue: [],
    presentation: "terminal",
    beats: [],
    terminal: {
      lines: ["Connection established.", "", "[P960 SESSION CLOSED]", ""],
      prompt: "$ ",
      typed: "whoami",
    },
    cardTitle: "LOKI'S GAMBIT",
    cardSubtitle: "TRUE",
  },
  contractor: {
    monologue: [
      "残高を、もう一度見る。",
      "……桁は変わっていない。",
    ],
    beats: [
      "残金が振り込まれた。",
      "次の案件が届いている。",
    ],
    cardTitle: "LOKI'S GAMBIT",
    cardSubtitle: "CONTRACTOR",
  },
};

export interface EndingOverlayElements {
  overlayEl: HTMLElement;
  beatsEl: HTMLElement;
  cardEl: HTMLElement;
  cardTitleEl: HTMLElement;
  cardSubtitleEl: HTMLElement;
}

/**
 * ラスボス決着後のエンディング提示。全画面を暗転で覆い、beats を1行ずつ出してから
 * タイトルカードを提示し、そのまま保持する(ゲームの終端。復帰導線は item 11/12)。
 * `ThoughtWindow` と同じく `prefers-reduced-motion` では待ち時間を詰める。
 */
export class EndingOverlay {
  constructor(private readonly el: EndingOverlayElements) {}

  private get reducedMotion(): boolean {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  }

  async play(script: EndingScript): Promise<void> {
    const reduced = this.reducedMotion;
    const wait = (ms: number) => sleep(reduced ? 0 : ms);

    this.el.beatsEl.replaceChildren();
    this.el.beatsEl.classList.remove("ending-overlay__beats--fade");
    this.el.cardEl.classList.add("hidden");
    this.el.overlayEl.classList.remove("hidden", "ending-overlay--card", "ending-overlay--terminal");
    // hidden 解除と --in 付与が同フレームにまとまると opacity transition が再生されない。
    void this.el.overlayEl.offsetWidth;
    this.el.overlayEl.classList.add("ending-overlay--in");
    await wait(900);

    if (script.presentation === "terminal" && script.terminal) {
      await this.playTerminal(script.terminal, wait, reduced);
      return;
    }

    for (const beat of script.beats) {
      const row = document.createElement("div");
      row.className = "ending-overlay__beat";
      this.el.beatsEl.appendChild(row);
      if (reduced) {
        row.textContent = beat;
      } else {
        await typewriteInto(row, beat, this.el.beatsEl, 24).promise;
      }
      await wait(850);
    }

    if (script.beats.length > 0) {
      await wait(700);
      this.el.beatsEl.classList.add("ending-overlay__beats--fade");
      await wait(600);
    }

    this.el.cardTitleEl.textContent = script.cardTitle;
    this.el.cardSubtitleEl.textContent = script.cardSubtitle;
    this.el.cardEl.classList.remove("hidden");
    void this.el.cardEl.offsetWidth;
    this.el.overlayEl.classList.add("ending-overlay--card");
    await wait(1400);
  }

  /**
   * TRUE 用。素のターミナル演出。`lines` を1行ずつ出したあと、`prompt + typed` を
   * **入力済み・未実行**(点滅カーソル)で表示して止める。カードは出さない。
   * 実行結果(`whoami` の出力等)は出さない。将来ここへ専用 Ending renderer を差し込める。
   */
  private async playTerminal(
    term: NonNullable<EndingScript["terminal"]>,
    wait: (ms: number) => Promise<void>,
    reduced: boolean,
  ): Promise<void> {
    this.el.overlayEl.classList.add("ending-overlay--terminal");
    for (const line of term.lines) {
      const row = document.createElement("div");
      row.className = "ending-overlay__term-line";
      this.el.beatsEl.appendChild(row);
      if (reduced || line.length === 0) {
        row.textContent = line || " ";
      } else {
        await typewriteInto(row, line, this.el.beatsEl, 22).promise;
      }
      await wait(500);
    }
    await wait(700);
    const promptRow = document.createElement("div");
    promptRow.className = "ending-overlay__term-line ending-overlay__term-prompt";
    const text = document.createElement("span");
    text.textContent = `${term.prompt}${term.typed}`;
    const cursor = document.createElement("span");
    cursor.className = "ending-overlay__term-cursor";
    cursor.textContent = "█";
    promptRow.append(text, cursor);
    this.el.beatsEl.appendChild(promptRow);
    // ここで止める(whoami は実行しない)。ゲームの終端。
  }
}
