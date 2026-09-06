import { Command } from "../shell/context";
import { cat, cd, clear, echo, grep, hostnameCmd, id, ls, pwd, whoami } from "./basic";
import { curl, dig, ifconfig, ipCmd, nmap, ping, whois, wget } from "./network";
import { exitCmd, hydra, ssh, sudo, su } from "./attack";
import {
  aircrackNg,
  gobuster,
  hashcat,
  john,
  msfconsole,
  netstat,
  nikto,
  ps,
  searchsploit,
  sqlmap,
  tcpdump,
} from "./misc";
import { mailCmd, missionsCmd, submit } from "./mission";
import { trace } from "./trace";

const help: Command = {
  name: "help",
  summary: "使用できるコマンドの一覧を表示する",
  run(_args, ctx) {
    // ヘルプ・コマンドマニュアル画面(別ウィンドウ)が使える場合はそちらを開く
    // (design memo「ヘルプ・コマンドマニュアル」参照)。未提供のコンテキスト(TRAINING等)では
    // 従来通りテキストで一覧を出す。
    if (ctx.openHelp) {
      ctx.openHelp();
      return;
    }
    const names = [...COMMANDS.keys()].sort();
    ctx.print("使用できるコマンド:");
    for (const name of names) {
      const cmd = COMMANDS.get(name)!;
      ctx.print(`  ${name.padEnd(14)} ${cmd.summary}`);
    }
  },
};

const ALL_COMMANDS: Command[] = [
  ls,
  cd,
  pwd,
  cat,
  clear,
  echo,
  grep,
  whoami,
  id,
  hostnameCmd,
  help,
  nmap,
  ping,
  ifconfig,
  ipCmd,
  dig,
  whois,
  curl,
  wget,
  ssh,
  exitCmd,
  sudo,
  su,
  hydra,
  ps,
  netstat,
  searchsploit,
  john,
  hashcat,
  sqlmap,
  aircrackNg,
  tcpdump,
  msfconsole,
  nikto,
  gobuster,
  submit,
  trace,
  missionsCmd,
  mailCmd,
];

export const COMMANDS: Map<string, Command> = new Map(ALL_COMMANDS.map((c) => [c.name, c]));
