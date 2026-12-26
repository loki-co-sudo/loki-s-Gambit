import { Command } from "../shell/context";

/**
 * TRAININGモードのコンソール専用ヘルプ。グローバルなhelpをそのまま使うと、ssh/submit等の
 * ストーリー専用コマンドまで一覧に出て(かつ実行しても機能せず)混乱を招くため、専用のものを用意する。
 */
export const trainingHelp: Command = {
  name: "help",
  summary: "使用できるコマンドの一覧を表示する",
  run(_args, ctx) {
    ctx.print("使用できるコマンド:");
    ctx.print("  ls / cd / pwd / cat / clear   基本操作");
    ctx.print("  nmap / gobuster / hydra       練習対象のツール");
    ctx.print("  report <答え>                  ドリルの答えを報告する");
  },
};

/** TRAININGモードのドリルに解答するための専用コマンド。ストーリーのsubmitとは完全に独立している。 */
export const report: Command = {
  name: "report",
  summary: "ドリルの答えを報告する",
  usage: "report <answer>",
  parts: [
    {
      // 自由入力はやめ、ドリル中に画面で見たトークンから選ばせる(コマンド欄の手打ちに頼らない)。
      label: "答え",
      // 直前の出力に答えがあることが多いため、新しく見た値から並べる。
      getChoices: (ctx) => [...(ctx.training?.discoveredAnswers ?? [])].reverse(),
    },
  ],
  run(args, ctx) {
    if (!ctx.training) {
      ctx.printError("report: ここでは使用できません。");
      return;
    }
    if (args.length === 0) {
      ctx.printError("usage: report <answer>");
      return;
    }
    const { drill, onSolved } = ctx.training;
    // drill.completedは「一度でもクリアしたか」(次tier解放の判定用)であり、
    // 「もう一度挑戦する」でのリトライを弾く理由にはならない(2026-07-27修正)。
    // nmap の出力どおり「3306/tcp」と報告しても、ポート番号として受け取る。
    const answer = args[0].replace(/^(\d+)\/(?:tcp|udp)$/, "$1");
    if (answer === drill.answer) {
      drill.completed = true;
      ctx.print(drill.successMessage);
      onSolved();
    } else {
      ctx.printError(drill.incorrectMessage(answer));
    }
  },
};
