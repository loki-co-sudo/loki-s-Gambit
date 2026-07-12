import { MissionManager } from "../missions/missionManager";
import { SessionState } from "./session";

export interface RequestLineOptions {
  mask?: boolean;
}

export interface TerminalIO {
  print(line?: string): void;
  clear(): void;
  requestLine(promptText: string, opts?: RequestLineOptions): Promise<string>;
}

export interface CommandContext extends TerminalIO {
  session: SessionState;
  missions: MissionManager;
}

export type CommandHandler = (args: string[], ctx: CommandContext) => void | Promise<void>;

export interface Command {
  name: string;
  summary: string;
  usage?: string;
  run: CommandHandler;
}
