import { COMMANDS } from "../commands";
import { CommandContext } from "./context";
import { tokenize } from "./tokenizer";

export async function runLine(input: string, ctx: CommandContext): Promise<void> {
  const tokens = tokenize(input);
  if (tokens.length === 0) return;

  const [name, ...args] = tokens;
  const command = COMMANDS.get(name);
  if (!command) {
    ctx.printError(`${name}: command not found`);
    return;
  }
  await command.run(args, ctx);
}
