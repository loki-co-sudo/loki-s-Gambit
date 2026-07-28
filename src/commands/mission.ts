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
    const flag = args[0];
    const result = ctx.missions.submit(flag, ctx.print.bind(ctx), ctx.printError.bind(ctx));
    const config = result.mission?.submit;
    if (!config) return;

    if (result.status === "incorrect") {
      if (config.incorrectChat) {
        const { channelId, text } = config.incorrectChat(flag);
        ctx.chat.addMessage(channelId, text);
      }
      return;
    }
    if (result.status !== "correct") return;

    if (config.successBanner.length > 0) {
      ctx.print("");
      for (const line of config.successBanner) ctx.print(line);
      ctx.print("");
    }
    if (config.successChat) {
      ctx.chat.addMessage(config.successChat.channelId, config.successChat.text);
    }
    if (config.reward > 0) {
      ctx.bank.deposit(config.rewardLabel, config.reward);
      ctx.print(`[BANK] 報酬 +£${config.reward.toLocaleString("en-GB")}が振り込まれた。`);
    }
    if (config.triggersShock) {
      ctx.triggerShock?.();
    }
    if (config.triggersBoss2) {
      ctx.triggerBoss2?.();
    }
    if (config.triggersBoss3) {
      ctx.triggerBoss3?.();
    }
    config.onCorrect?.(ctx.gameState);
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
