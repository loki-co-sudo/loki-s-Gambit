import { CommandContext } from "../shell/context";

/**
 * TRAININGモードのパーツ選択で、ストーリーのホストIPを見せないための選択肢。
 * 現在挑戦中のドリルが指定ツールと一致する場合のみ、そのドリルの実行例(syntax)から
 * ツール名を除いた引数部分を1件だけ返す。一致しない場合(別ツールのドリル中)は空にする。
 */
export function trainingChoices(ctx: CommandContext, tool: string): string[] {
  const drill = ctx.training?.drill;
  if (!drill || drill.tool !== tool) return [];
  return [drill.syntax.replace(new RegExp(`^${tool}\\s+`), "")];
}
