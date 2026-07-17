import { COMMANDS } from "../commands";
import { Command, CommandContext } from "./context";
import { tokenize } from "./tokenizer";

/**
 * `commands`を省略した場合はストーリー本編の全コマンド(グローバルCOMMANDS)から探す。
 * TRAININGモードのコンソールなど、実行できるコマンドを限定したい呼び出し元は、
 * 独自のMap<string, Command>を渡すことでその範囲だけに絞れる(未対応コマンドは
 * "command not found"扱いになり、ストーリー専用コマンドの存在が漏れ出さない)。
 */
export async function runLine(
  input: string,
  ctx: CommandContext,
  commands: Map<string, Command> = COMMANDS,
): Promise<void> {
  const tokens = tokenize(input);
  if (tokens.length === 0) return;

  const [name, ...args] = tokens;
  const command = commands.get(name);
  if (!command) {
    ctx.printError(`${name}: command not found`);
    return;
  }
  await command.run(args, ctx);
}
