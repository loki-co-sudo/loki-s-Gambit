import { Command } from "../shell/context";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const ps: Command = {
  name: "ps",
  summary: "実行中のプロセスを表示する",
  usage: "ps [aux]",
  run(_args, ctx) {
    ctx.print("  PID TTY          TIME CMD");
    ctx.print("    1 ?        00:00:01 systemd");
    ctx.print("  842 ?        00:00:00 sshd");
    ctx.print(" 1337 pts/0    00:00:00 bash");
    ctx.print(" 2001 pts/0    00:00:00 ps");
  },
};

export const netstat: Command = {
  name: "netstat",
  summary: "ネットワーク接続状態を表示する",
  usage: "netstat -tulpn",
  run(_args, ctx) {
    ctx.print("Active Internet connections (only servers)");
    ctx.print("Proto Local Address           Foreign Address         State       PID/Program name");
    ctx.print("tcp   0.0.0.0:22              0.0.0.0:*               LISTEN      842/sshd");
    ctx.print("tcp   0.0.0.0:80              0.0.0.0:*               LISTEN      910/nginx");
  },
};

export const searchsploit: Command = {
  name: "searchsploit",
  summary: "Exploit-DBからエクスプロイトを検索する",
  usage: "searchsploit <keyword>",
  run(args, ctx) {
    const keyword = args.join(" ");
    if (!keyword) {
      ctx.print("usage: searchsploit <keyword>");
      return;
    }
    ctx.print("------------------------------------------------------- ---------------------------------");
    ctx.print(" Exploit Title                                          |  Path");
    ctx.print("------------------------------------------------------- ---------------------------------");
    ctx.print(`${keyword} - Sample Local Privilege Escalation           | linux/local/00000.txt`);
    ctx.print(`${keyword} - Sample Remote Code Execution                | linux/remote/00001.py`);
    ctx.print("------------------------------------------------------- ---------------------------------");
  },
};

export const john: Command = {
  name: "john",
  summary: "パスワードハッシュを解析する (John the Ripper)",
  usage: "john <hashfile>",
  async run(args, ctx) {
    const target = args[args.length - 1];
    if (!target) {
      ctx.print("usage: john <hashfile>");
      return;
    }
    const result = ctx.session.vfs.readFile(target);
    if (!result.ok) {
      ctx.print(result.error);
      return;
    }
    ctx.print("Using default input encoding: UTF-8");
    ctx.print("Loaded 1 password hash");
    await sleep(500);
    ctx.print("Press 'q' or Ctrl-C to abort, almost any other key for status");
    await sleep(500);
    ctx.print("このハッシュ形式の解析は未実装です (今後のアップデートで対応予定)");
  },
};

export const hashcat: Command = {
  name: "hashcat",
  summary: "GPUを利用した高速ハッシュクラッキングツール",
  usage: "hashcat -m <mode> <hashfile> <wordlist>",
  async run(_args, ctx) {
    ctx.print("hashcat (v6.2.6) starting...");
    await sleep(400);
    ctx.print("このハッシュ形式の解析は未実装です (今後のアップデートで対応予定)");
  },
};

export const sqlmap: Command = {
  name: "sqlmap",
  summary: "SQLインジェクションの検出・悪用を自動化する",
  usage: "sqlmap -u <url>",
  async run(args, ctx) {
    const url = args.find((a) => !a.startsWith("-"));
    if (!url) {
      ctx.print("usage: sqlmap -u <url>");
      return;
    }
    ctx.print(`[*] starting @ sqlmap against ${url}`);
    await sleep(400);
    ctx.print("[*] このターゲットに対するSQLi検証は未実装です (今後のアップデートで対応予定)");
  },
};

export const aircrackNg: Command = {
  name: "aircrack-ng",
  summary: "Wi-Fiのハンドシェイクを解析しパスワードを解読する",
  usage: "aircrack-ng -w <wordlist> <capfile>",
  run(_args, ctx) {
    ctx.print("Wi-Fi攻撃シナリオは今後のアップデートで対応予定です。");
  },
};

export const tcpdump: Command = {
  name: "tcpdump",
  summary: "ネットワークパケットをキャプチャする",
  usage: "tcpdump -i eth0",
  run(_args, ctx) {
    ctx.print("tcpdump: listening on eth0, link-type EN10MB (Ethernet), capture size 262144 bytes");
    ctx.print("(パケットキャプチャの詳細シミュレーションは今後のアップデートで対応予定)");
  },
};

export const msfconsole: Command = {
  name: "msfconsole",
  summary: "Metasploit Frameworkのコンソールを起動する (簡易版)",
  run(_args, ctx) {
    ctx.print("       =[ metasploit v6 ]");
    ctx.print("+ -- --=[ このゲーム内では簡易シミュレーションのみ対応 ]");
    ctx.print("msf6 > (フル機能は今後のアップデートで対応予定)");
  },
};

export const nikto: Command = {
  name: "nikto",
  summary: "Webサーバーの脆弱性スキャンを行う",
  usage: "nikto -h <url>",
  async run(args, ctx) {
    const target = args.find((a) => !a.startsWith("-"));
    if (!target) {
      ctx.print("usage: nikto -h <url>");
      return;
    }
    ctx.print(`- Nikto v2.5.0 scanning ${target}`);
    await sleep(400);
    ctx.print("+ Server may leak inodes via ETags");
    ctx.print("+ /admin/: Admin login page found");
  },
};

export const gobuster: Command = {
  name: "gobuster",
  summary: "ディレクトリ/ファイルの探索を行う",
  usage: "gobuster dir -u <url> -w <wordlist>",
  async run(args, ctx) {
    const url = args.find((a) => a.startsWith("http"));
    if (!url) {
      ctx.print("usage: gobuster dir -u <url> -w <wordlist>");
      return;
    }
    await sleep(300);
    ctx.print("/admin                (Status: 301)");
    ctx.print("/backup               (Status: 200)");
    ctx.print("/login                (Status: 200)");
  },
};
