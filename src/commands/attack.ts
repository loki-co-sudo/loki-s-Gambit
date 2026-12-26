import { discoveredSshTargets, findHostByIp } from "../fs/hosts";
import { Command, CommandContext } from "../shell/context";
import { registerDetectionEvent } from "../state/gameState";
import { between, pace } from "../shell/pace";
import { localTimestamp, printDetectionFlavor } from "./network";
import { trainingChoices } from "./trainingChoices";

function parseUserAtHost(spec: string): { user: string; host: string } | null {
  const match = spec.match(/^([^@]+)@(.+)$/);
  if (!match) return null;
  return { user: match[1], host: match[2] };
}

export const ssh: Command = {
  name: "ssh",
  summary: "SSHでリモートホストへ接続する",
  usage: "ssh <user>@<IP>",
  parts: [
    {
      label: "接続先(user@IP)",
      getChoices: (ctx) => discoveredSshTargets(ctx),
    },
  ],
  async run(args, ctx) {
    const spec = args.find((a) => a.includes("@"));
    if (!spec) {
      ctx.printError("usage: ssh <user>@<IP>");
      return;
    }
    const parsed = parseUserAtHost(spec);
    if (!parsed) {
      ctx.printError("usage: ssh <user>@<IP>");
      return;
    }
    const host = findHostByIp(parsed.host);
    // 接続と鍵交換にかかる間。
    await pace(ctx, between(500, 900));
    if (!host) {
      ctx.printError(`ssh: connect to host ${parsed.host} port 22: Connection refused`);
      return;
    }
    if (parsed.user !== host.sshUser) {
      ctx.printError(`${parsed.user}@${parsed.host}: Permission denied (publickey,password).`);
      return;
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const password = await ctx.requestLine(`${parsed.user}@${parsed.host}'s password: `, { mask: true });
      // 認証の間。実機と同じく、失敗したときのほうが長く待たされる。
      await pace(ctx, password === host.sshPassword ? between(300, 600) : 1200);
      if (password === host.sshPassword) {
        ctx.print(`Welcome to ${host.hostname}`);
        ctx.session.pushHost({
          hostname: host.hostname,
          user: host.sshUser,
          isRoot: false,
          vfs: host.buildFs(ctx.gameState?.data.playerName || undefined),
        });
        return;
      }
      ctx.printError("Permission denied, please try again.");
    }
    ctx.printError(`${parsed.user}@${parsed.host}: Permission denied (publickey,password).`);
  },
};

export const exitCmd: Command = {
  name: "exit",
  summary: "リモートホストとの接続を閉じる",
  run(_args, ctx) {
    if (!ctx.session.popHost()) {
      ctx.print("exit");
    } else {
      ctx.print("接続を終了しました。");
    }
  },
};

const PRIVESC_PATTERN = /^find\b.*-exec\s+\/bin\/(sh|bash)\b/;

export const sudo: Command = {
  name: "sudo",
  summary: "他ユーザー(既定ではroot)としてコマンドを実行する",
  usage: "sudo -l | sudo <command>",
  parts: [
    {
      label: "実行内容",
      getChoices: () => ["-l", "find . -exec /bin/sh \\;"],
      raw: true,
    },
  ],
  async run(args, ctx) {
    const { hostname, isRoot } = ctx.session.current;

    if (args[0] === "-l") {
      if (hostname === "target-server") {
        ctx.print("Matching Defaults entries for user on target-server:");
        ctx.print("    env_reset, mail_badpass");
        ctx.print("");
        ctx.print("User user may run the following commands on target-server:");
        ctx.print("    (root) NOPASSWD: /usr/bin/find");
      } else {
        ctx.print(`User ${ctx.session.current.user} may run the following commands on ${hostname}:`);
        ctx.print("    (ALL : ALL) ALL");
      }
      return;
    }

    if (args.length === 0) {
      ctx.printError("usage: sudo -l | sudo <command>");
      return;
    }

    if (isRoot) {
      ctx.print(args.join(" "));
      return;
    }

    const commandLine = args.join(" ");

    if (hostname === "target-server") {
      if (PRIVESC_PATTERN.test(commandLine) || commandLine === "su") {
        ctx.session.becomeRoot();
        ctx.print("# ");
        const outcome = ctx.missions.completeRootEscalation(ctx.print.bind(ctx), {
          gameState: ctx.gameState,
          depositToBank: (label, amount) => ctx.bank.deposit(label, amount),
          sendChat: (channelId, text) => ctx.chat.addMessage(channelId, text),
        });
        if (outcome?.mode === "report") {
          ctx.print("この時点では正式なクリアにはなりません。MAIL から完了報告を送信してください。");
        } else if (outcome?.mode === "immediate" && outcome.mission.reward) {
          ctx.print(
            `[BANK] 報酬 +£${outcome.mission.reward.amount.toLocaleString("en-GB")}が振り込まれた。`,
          );
        }
        return;
      }
      if (commandLine.startsWith("find")) {
        ctx.print(".");
        return;
      }
      ctx.printError(`Sorry, user user is not allowed to execute '${commandLine}' as root on ${hostname}.`);
      return;
    }

    ctx.print(`[sudo] password for ${ctx.session.current.user}: `);
    ctx.print(`(このマシンでは ${commandLine} をroot権限で実行しました)`);
  },
};

export const su: Command = {
  name: "su",
  summary: "別ユーザーに切り替える",
  usage: "su [user]",
  async run(args, ctx) {
    const target = args[0] ?? "root";
    if (target !== "root") {
      ctx.printError(`su: user ${target} does not exist`);
      return;
    }
    await ctx.requestLine("Password: ", { mask: true });
    ctx.printError("su: Authentication failure");
  },
};

/** `gigs/meridian/` の辞書。G03 の依頼で使うと伝えられた後だけ候補に出す。 */
const LEGACY_WORDLIST = "/home/user/gigs/meridian/wordlist-legacy.txt";

function storyWordlists(ctx: CommandContext): string[] {
  const legacyKnown = ctx.missions.missions.some((m) => m.id === "g03-directory" && m.accepted);
  return ["/usr/share/wordlists/rockyou-mini.txt", ...(legacyKnown ? [LEGACY_WORDLIST] : [])].filter(
    (path) => ctx.session.vfs.readFile(path).ok,
  );
}

export const hydra: Command = {
  name: "hydra",
  summary: "パスワードリストを使ったブルートフォース攻撃を行う",
  usage: "hydra -l <user> -P <wordlist> ssh://<IP>",
  category: "tool",
  parts: [
    {
      label: "辞書",
      getChoices: (ctx) =>
        ctx.training
          ? trainingChoices(ctx, "hydra").map((syntax) => syntax.replace(/\s*ssh:\/\/\S+$/, ""))
          : storyWordlists(ctx).map((path) => `-P ${path}`),
      raw: true,
    },
    {
      label: "対象",
      // ログイン名はホストごとに違うため、画面やメールで見た接続先(user@IP)から組み立てる。
      getChoices: (ctx) =>
        ctx.training
          ? trainingChoices(ctx, "hydra").flatMap((syntax) => syntax.match(/ssh:\/\/\S+$/) ?? [])
          : discoveredSshTargets(ctx).map((t) => {
              const [user, ip] = t.split("@");
              return `-l ${user} ssh://${ip}`;
            }),
      raw: true,
    },
  ],
  async run(args, ctx) {
    const lIndex = args.indexOf("-l");
    const pIndex = args.indexOf("-P");
    const target = args.find((a) => a.includes("://"));
    if (lIndex === -1 || pIndex === -1 || !target) {
      ctx.printError("usage: hydra -l <user> -P <wordlist> ssh://<IP>");
      return;
    }
    const user = args[lIndex + 1];
    const wordlistPath = args[pIndex + 1];
    const [, ip] = target.split("://");

    const wordlistResult = ctx.session.vfs.readFile(wordlistPath);
    if (!wordlistResult.ok) {
      ctx.printError(`hydra: cannot open wordlist ${wordlistPath}`);
      return;
    }

    // 検知ゲージ: ブルートフォースはnmapより「うるさい」ため加算量を大きくする(design memo「検知ゲージの仕様確定」参照)。
    // TRAINING(練習用ドリル)では加算しない。
    let detectionEvent: "none" | "warning" | "alert" | "blocked" = "none";
    if (!ctx.training && ctx.gameState) {
      detectionEvent = registerDetectionEvent(ctx.gameState, ip, 15, 20);
      if (detectionEvent === "blocked") {
        ctx.printError(
          `hydra: ${ip} への接続が拒否されている。直近の行動が検知された可能性がある。少し時間を置いてから動くべきだ。`,
        );
        return;
      }
    }

    const host = findHostByIp(ip);
    const passwords = wordlistResult.content.split("\n").filter((p) => p.length > 0);

    ctx.print(
      "Hydra v9.4 (c) 2022 by van Hauser/THC & David Maciejak - Please do not use in military or secret " +
        "service organizations, or for illegal purposes.",
    );
    ctx.print("");
    await pace(ctx, 150);
    ctx.print(`Hydra (https://github.com/vanhauser-thc/thc-hydra) starting at ${localTimestamp(new Date())}`);
    await pace(ctx, 150);
    ctx.print(
      `[DATA] max 16 tasks per 1 server, overall 16 tasks, ${passwords.length} login tries (l:1/p:${passwords.length}), ~1 try per task`,
    );
    await pace(ctx, 150);
    ctx.print(`[DATA] attacking ssh://${ip}:22/`);
    await pace(ctx, 200);

    if (!host) {
      await pace(ctx, 400);
      ctx.printError(`[ERROR] could not connect to ssh://${ip}:22`);
      printDetectionFlavor(ctx, detectionEvent);
      return;
    }

    const attackStartedAt = Date.now();
    for (let i = 0; i < passwords.length; i++) {
      const password = passwords[i];
      // 並列の試行がまとめて進むため、数件ずつ塊で出る。
      if (i % 4 === 0) await pace(ctx, between(350, 700));
      ctx.print(`[ATTEMPT] login: "${user}"   password: "${password}"`);
      if (user === host.sshUser && password === host.sshPassword) {
        ctx.print(`[22][ssh] host: ${ip}   login: ${user}   password: ${password}`);
        ctx.print("1 of 1 target successfully completed, 1 valid password found");
        ctx.print(`Hydra (https://github.com/vanhauser-thc/thc-hydra) finished at ${localTimestamp(new Date())}`);
        printDetectionFlavor(ctx, detectionEvent);
        return;
      }
      // 実機のhydraも長時間の試行中は数十件おきに[STATUS]行で進捗を報告する。
      const triesDone = i + 1;
      const remaining = passwords.length - triesDone;
      if (triesDone % 5 === 0 && remaining > 0) {
        const minutesElapsed = Math.max(1 / 60, (Date.now() - attackStartedAt) / 60000);
        const triesPerMin = (triesDone / minutesElapsed).toFixed(2);
        ctx.print(`[STATUS] ${triesPerMin} tries/min, ${triesDone} tries in 00:01h, ${remaining} to do in 00:01h, 16 active`);
      }
    }
    ctx.print("0 of 1 target completed, 0 valid passwords found");
    ctx.print(`Hydra (https://github.com/vanhauser-thc/thc-hydra) finished at ${localTimestamp(new Date())}`);
    printDetectionFlavor(ctx, detectionEvent);
  },
};
