import { Command } from "../shell/context";
import type { Mission } from "../missions/missionManager";

/**
 * 旧 Ch2 / Meridian 実装は物理削除までの移行期間だけ missionManager.ts に残る。
 * プレイヤー可視面では現行 SoT の chapter2.ts だけを使うため、ここで退役済み送信元を除外する。
 */
function isRetiredLegacyMission(mission: Mission): boolean {
  return (
    mission.mail.from === "handler@shadow-net.onion" ||
    mission.mail.from.endsWith("@meridian-research.biz")
  );
}

export const submit: Command = {
  name: "submit",
  summary: "ミッションの解答を提出する",
  usage: "submit <answer>",
  // パーツ選択モードでは自由入力を許さず、画面に一度でも表示された値だけを選ばせる
  // (2026-07-31新設、ユーザー要望: コマンド欄への手打ちに頼らない設計にする)。
  // 手打ちモード(typed)はこの制約を受けない(runLineは直接引数をパースするだけのため)。
  parts: [
    {
      label: "解答",
      getChoices: (ctx) => {
        const candidates = ctx.missions.missions.filter(
          (m) => !isRetiredLegacyMission(m) && m.accepted && !m.completed && m.submit,
        );
        const pool = new Set(candidates.flatMap((m) => [m.submit!.answer, ...(m.submit!.decoys ?? [])]));
        const discovered = ctx.gameState?.data.discoveredAnswers ?? [];
        return discovered.filter((value) => pool.has(value));
      },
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
    if (config.successChatExtra) {
      ctx.chat.addMessage(config.successChatExtra.channelId, config.successChatExtra.text);
    }
    if (config.reward > 0) {
      ctx.bank.deposit(config.rewardLabel, config.reward);
      ctx.print(`[BANK] 報酬 +£${config.reward.toLocaleString("en-GB")}が振り込まれた。`);
    }
    config.onCorrect?.(ctx.gameState);
  },
};

export const missionsCmd: Command = {
  name: "missions",
  summary: "ミッション一覧と進捗を表示する",
  run(_args, ctx) {
    // flavor mail(kind: "info")と退役済みCh2/Meridianを除外し、受信トレイと同じゲーティングを使う。
    const visible = ctx.missions.missions.filter(
      (m) =>
        m.kind !== "info" &&
        !isRetiredLegacyMission(m) &&
        ctx.missions.isInboxVisible(m.id),
    );
    if (visible.length === 0) {
      ctx.print("表示できるミッションはありません。");
      return;
    }
    for (const mission of visible) {
      ctx.print(`${mission.completed ? "[x]" : "[ ]"} ${mission.title}`);
      for (const line of mission.briefing) ctx.print(`      ${line}`);
    }
  },
};

/** 受注中のミッション(依頼元メール)の本文をTERMINAL内で確認する。 */
export const mailCmd: Command = {
  name: "mail",
  summary: "受注中のミッションのメール本文を表示する",
  run(_args, ctx) {
    const active = ctx.missions.missions.filter(
      (m) => !isRetiredLegacyMission(m) && m.accepted && !m.completed,
    );
    if (active.length === 0) {
      ctx.print("現在受注中のミッションはありません。MAILで確認してください。");
      return;
    }
    for (const mission of active) {
      ctx.print(`From: ${mission.mail.fromName} <${mission.mail.from}>`);
      ctx.print(`Subject: ${mission.mail.subject}`);
      ctx.print("");
      for (const line of mission.mail.body) ctx.print(line);
      ctx.print("");
    }
  },
};
