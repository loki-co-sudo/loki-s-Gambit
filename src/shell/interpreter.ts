import { COMMANDS } from "../commands";
import { CommandContext } from "./context";
import { tokenize } from "./tokenizer";

export async function runLine(input: string, ctx: CommandContext): Promise<void> {
  const tokens = tokenize(input);
  if (tokens.length === 0) return;

  const [name, ...args] = tokens;
  const command = COMMANDS.get(name);
  if (!command) {
    ctx.print(`${name}: command not found`);
    return;
  }
  await command.run(args, ctx);
}
