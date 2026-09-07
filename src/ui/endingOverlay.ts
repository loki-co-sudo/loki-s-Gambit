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
  /** `presentation: "terminal"` 用の素ターミナル演出。文面は仮(最終監修は Hiro + Rei)。 */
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
 * エンディング提示の文面(`docs/15` §11 item 10、2026-09-07。枠のみ先行実装)。
 *
 * **すべて仮の文面**。微調整は各 script の文字列を差し替えるだけで済む構造にしてある
 * (演出ロジックとデータを分離)。トーン監修は Hiro + Rei が別途行う(`docs/16`)。
 *
 * - monologue: 旧 `playEndingSequence` のルート別独白をここへ集約。
 * - beats:
 *   - successor … 扉の前 → ノック → 暗転(`docs/05`。会話・扉の向こうの人物・Nadia の所在は描かない)。
 *   - true … Insight が OS 通知として render される伏線の回収(`docs/08` の P960 ログ例
 *     telemetry.command received / cognition.output emitted / notification rendered)。
 *   - contractor … 残金振込 → 次の案件(`docs/13`。断罪しない)。
 * - card: `docs/05` の `LOKI'S GAMBIT / SUCCESSOR` を全ルートへ一般化。
 */
export const ENDING_SCRIPTS: Record<Ending, EndingScript> = {
  normal: {
    monologue: [
      "……終わった、のか。",
      "倒したのは、間違いなく「ロキと呼ばれていた誰か」だった。",
      "胸の奥で、何かが引っかかったままだが——今は、それでいい。",
    ],
    beats: [],
    cardTitle: "LOKI'S GAMBIT",
    cardSubtitle: "NORMAL",
  },
  successor: {
    monologue: [
      "……ロキが用意していた道の、終点まで来た。",
      "この先に、誰がいる。",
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
    monologue: [
      "……ああ、そういうことか。",
      "最初から、全部そうだった。この対決自体が、仕組まれていた。",
      "自分を超えるものを生み出すための——賭け。",
      "……乗ってやる。",
    ],
    // TRUE は通常のカードを使わず、UI を畳んで素のターミナルへ落ちる(文面は仮)。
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
      "……気づけば、いつの間にか元通りだった。",
      "迷いも、引っかかりも、もう無い。動く手が、全部を思い出している。",
      "……これで、いい。",
    ],
    beats: [
      "残金が振り込まれた。",
      "次の案件の連絡は、もう来ている。",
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
    cursor.textContent = "█"; // █
    promptRow.append(text, cursor);
    this.el.beatsEl.appendChild(promptRow);
    // ここで止める(whoami は実行しない)。ゲームの終端。
  }
}
