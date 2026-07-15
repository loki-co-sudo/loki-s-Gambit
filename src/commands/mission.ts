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
    ctx.missions.submit(args[0], ctx.print.bind(ctx), ctx.printError.bind(ctx));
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
