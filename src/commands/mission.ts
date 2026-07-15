import { Command } from "../shell/context";

export const submit: Command = {
  name: "submit",
  summary: "ミッションの解答を提出する",
  usage: "submit <answer>",
  parts: [
    {
      label: "解答",
      getChoices: () => [],
      allowFreeText: true,
      freeTextPlaceholder: "調査で判明した答えを入力",
    },
  ],
  run(args, ctx) {
    if (args.length === 0) {
      ctx.printError("usage: submit <answer>");
      return;
    }
    const result = ctx.missions.submit(args[0], ctx.print.bind(ctx), ctx.printError.bind(ctx));
    if (result === "incorrect") {
      ctx.chat.addMessage(
        "security-team",
        `おい、さっき送ってきたIP(${args[0]})は違うぞ。もう一度 auth.log を確認してくれ。慌てて外れを報告されると、こっちの調査も混乱する。`,
      );
    } else if (result === "correct") {
      ctx.print("");
      ctx.print("[ANALYSIS COMPLETE] -------------------------------");
      ctx.print(`  侵入元IP ${args[0]} が auth.log の Failed password 行と一致`);
      ctx.print("  評価: 迅速な追跡 — ミッション1 CLEAR");
      ctx.print("---------------------------------------------------");
      ctx.print("");
      ctx.chat.addMessage("security-team", "IP特定、確認した。お疲れ様、助かった。");
      ctx.bank.deposit("ミッション1報酬(不正アクセスの調査)", 50000);
      ctx.print("[BANK] 報酬 +50,000円が振り込まれた。");
    }
  },
};

export const missionsCmd: Command = {
  name: "missions",
  summary: "ミッション一覧と進捗を表示する",
  run(_args, ctx) {
    for (const mission of ctx.missions.missions) {
      ctx.print(`${mission.completed ? "[x]" : "[ ]"} ${mission.title}`);
      for (const line of mission.briefing) ctx.print(`      ${line}`);
    }
  },
};
