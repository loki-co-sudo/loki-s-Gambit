import { Command } from "../shell/context";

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
        // 報告未送信(reportReady)のミッションは submit 済み扱いなので候補から外す。
        const candidates = ctx.missions.missions.filter(
          (m) => m.accepted && !m.completed && !m.reportReady && m.submit,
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
    // 一部の旧Ch1定義には、チュートリアル時代の「不正解:」「惜しい:」がまだ残る。
    // 実案件のTERMINALは採点画面にしないため、表示境界でプレフィックスだけ正規化する。
    // TRAINING は別経路なので、そちらの正解/不正解表示には影響しない。
    const result = ctx.missions.submit(
      flag,
      ctx.print.bind(ctx),
      (line) => ctx.printError(normalizeMissionFeedback(line)),
    );
    const config = result.mission?.submit;
    if (!config) return;

    if (result.status === "incorrect") {
      if (config.incorrectChat) {
        const { channelId, text } = config.incorrectChat(flag);
        ctx.chat.addMessage(channelId, text);
      }
      return;
    }
    if (result.status !== "correct" || !result.mission) return;

    // 技術条件達成。report 方式なら reportReady を立てるだけ、immediate 方式なら正式完了まで走る
    // (報酬 / CHAT / onCorrect / 完了演出は `finalizeMission` に集約済み)。
    const outcome = ctx.missions.markObjectiveSatisfied(result.mission.id, {
      gameState: ctx.gameState,
      depositToBank: (label, amount) => ctx.bank.deposit(label, amount),
      sendChat: (channelId, text) => ctx.chat.addMessage(channelId, text),
    });
    if (!outcome) return;

    if (outcome.mode === "report") {
      ctx.print(config.evidenceMessage ?? "調査結果を記録した。MAIL から完了報告を送信してください。");
      if (config.successBanner.length > 0) {
        ctx.print("");
        for (const line of config.successBanner) ctx.print(reportReadyBannerLine(line));
        ctx.print("");
      }
      return;
    }

    // immediate: 従来どおり受理メッセージ + banner + [BANK] を出す。
    ctx.print(config.successMessage);
    if (config.successBanner.length > 0) {
      ctx.print("");
      for (const line of config.successBanner) ctx.print(line);
      ctx.print("");
    }
    if (config.reward > 0) {
      ctx.print(`[BANK] 報酬 +£${config.reward.toLocaleString("en-GB")}が振り込まれた。`);
    }
  },
};

/** 実案件の誤答フィードバックから、旧コンテンツに残る採点調プレフィックスだけを落とす。 */
function normalizeMissionFeedback(line: string): string {
  return line.replace(/^\s*(?:不正解|惜しい)[:：]\s*/, "");
}

/** report 方式の banner 表示用に、`status : accepted` 相当の行を業務UI寄りの `recorded` へ寄せる。
 *  受理はまだ = 完了報告メールの送信時なので、正式受理を意味する語をこの段階で出さない。 */
function reportReadyBannerLine(line: string): string {
  return line.replace(/^(\s*status\s*:\s*).*/i, "$1report ready");
}

export const missionsCmd: Command = {
  name: "missions",
  summary: "ミッション一覧と進捗を表示する",
  run(_args, ctx) {
    // flavor mail(kind: "info")は受注・完了の概念を持たない読み物メールのため除外。
    // 受信トレイのゲーティング(isInboxVisible)を通ったものだけ表示する(fixメモ D-2)。
    const visible = ctx.missions.missions.filter(
      (m) => m.kind !== "info" && ctx.missions.isInboxVisible(m.id),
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
    const active = ctx.missions.missions.filter((m) => m.accepted && !m.completed);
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