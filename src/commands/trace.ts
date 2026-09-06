import { Command } from "../shell/context";
import { pendingTraceArtifacts, recordTrace } from "../state/successorTrace";

/**
 * `trace <特徴>` — 調査中に気づいた「相手を特定できる特徴」を、追跡の手がかりとして控える
 * (Phase 5 unit 7、`docs/05` の Successor 必須Trace)。
 *
 * - 記録できるのは、実際に画面に表示して観測した特徴だけ(`observeTrace` が
 *   `observedTraceArtifacts` に載せたトークン)。名前を知っているだけでは控えられない。
 * - Normal ルートでは不要。ここで控えた要素が揃うと AEGIS Final で TRACE を選べる
 *   (`SuccessorTrace` の4 bool、`routeDecision.ts`)。
 * - `submit`(ミッションの本来の目的)とは別物。目的は submit、追跡の手がかりは trace。
 */
export const trace: Command = {
  name: "trace",
  summary: "調査中に気づいた特徴を、追跡の手がかりとして控える",
  usage: "trace <特徴>",
  category: "tool",
  parts: [
    {
      label: "特徴",
      // 観測済みでまだ控えていないトークンだけを候補に出す(パーツ選択モード)。
      getChoices: (ctx) => (ctx.gameState ? pendingTraceArtifacts(ctx.gameState) : []),
      allowFreeText: true,
      freeTextPlaceholder: "気づいた特徴",
    },
  ],
  run(args, ctx) {
    if (!ctx.gameState) {
      ctx.printError("この端末では trace は使えない。");
      return;
    }
    if (args.length === 0) {
      ctx.printError("usage: trace <特徴>");
      return;
    }
    const artifact = args[0];
    const result = recordTrace(ctx.gameState, artifact);
    switch (result.status) {
      case "recorded":
        ctx.print(`「${artifact}」を、追跡の手がかりとして控えた。`);
        break;
      case "already":
        ctx.print(`「${artifact}」はすでに控えてある。`);
        break;
      case "not-observed":
        ctx.print(`「${artifact}」——まだ実際に見ていない。先に調査対象を読む必要がある。`);
        break;
      case "unknown":
        ctx.print(`「${artifact}」は、特定の相手を示すような特徴ではない。`);
        break;
    }
  },
};
