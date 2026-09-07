import { sleep } from "../util/sleep";
import { typewriteInto } from "./typewriter";

export type Ending = "normal" | "successor" | "true" | "contractor";

export interface EndingScript {
  /** ラスボス勝利直後、overlay の前に ThoughtWindow で流す内的独白。 */
  monologue: string[];
  /** overlay 内で1行ずつ提示する情景 / ログ描写。空配列可(NORMAL は独白のみ)。 */
  beats: string[];
  /** 最終カードの大見出し(全ルート共通)。 */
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
    beats: [
      "MAIL. CHAT. BANK. NEWS. ——ひとつずつ、消えていく。",
      "telemetry.command received",
      "cognition.output emitted",
      "notification rendered",
      "boundary crossed.",
    ],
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
    this.el.overlayEl.classList.remove("hidden", "ending-overlay--card");
    // hidden 解除と --in 付与が同フレームにまとまると opacity transition が再生されない。
    void this.el.overlayEl.offsetWidth;
    this.el.overlayEl.classList.add("ending-overlay--in");
    await wait(900);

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
}
