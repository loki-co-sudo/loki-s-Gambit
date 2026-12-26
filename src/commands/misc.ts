import { discoveredHostIps, findHostByIp } from "../fs/hosts";
import { printDetectionFlavor } from "./network";
import { Command } from "../shell/context";
import { registerDetectionEvent } from "../state/gameState";
import { burstGap, pace } from "../shell/pace";
import { trainingChoices } from "./trainingChoices";

export const ps: Command = {
  name: "ps",
  summary: "実行中のプロセスを表示する",
  usage: "ps [aux]",
  run(args, ctx) {
    // 実際のpsと同様、-a/-e/aux等のオプションなしでは自分のシェル関連プロセスしか見えない。
    const showAll = args.some((a) => /[ae]/.test(a.replace(/^-/, "")));
    if (!showAll) {
      ctx.print("    PID TTY          TIME CMD");
      ctx.print("   1337 pts/0    00:00:00 bash");
      ctx.print("   2001 pts/0    00:00:00 ps");
      return;
    }
    ctx.print("USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND");
    ctx.print("root         1  0.0  0.1  22960  9100 ?        Ss   00:00   0:01 /sbin/init");
    ctx.print("root        84  0.0  0.0  19356  1200 ?        Ss   00:00   0:00 /usr/sbin/cron");
    ctx.print("root       842  0.0  0.2  72300  6244 ?        Ss   00:00   0:00 /usr/sbin/sshd -D");
    ctx.print(`${ctx.session.current.user.padEnd(10)}1337  0.0  0.1  21456  5312 pts/0    Ss   00:00   0:00 bash`);
    ctx.print(`${ctx.session.current.user.padEnd(10)}2001  0.0  0.0  10056  3320 pts/0    R+   00:00   0:00 ps aux`);
  },
};

// サービス名 → LISTEN 行に出すプログラム名(root のときだけ表示)。未知のサービスは "-"。
const NETSTAT_PROGRAMS: Record<string, string> = {
  ssh: "842/sshd",
  http: "910/nginx",
  mysql: "1180/mariadbd",
  ftp: "760/vsftpd",
  redis: "990/redis-server",
};

export const netstat: Command = {
  name: "netstat",
  summary: "ネットワーク接続状態を表示する",
  usage: "netstat -tulpn",
  run(_args, ctx) {
    // 接続中ホストの待ち受けポートを反映する(nmap で見えたポートと矛盾しないように)。
    // ローカル(kali)や未知ホストは従来どおり 22/80 のフォールバック。
    const { isRoot, hostname } = ctx.session.current;
    const host = findHostByIp(hostname);
    const ports = host?.ports ?? [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
    ];
    // 実際のnetstat同様、PID/Program名の列はroot権限がないと "-" になる。
    ctx.print("Active Internet connections (only servers)");
    ctx.print("Proto Recv-Q Send-Q Local Address           Foreign Address         State       PID/Program name");
    for (const { port, service } of ports) {
      const program = isRoot ? NETSTAT_PROGRAMS[service] ?? "-" : "-";
      const local = `0.0.0.0:${port}`.padEnd(23);
      ctx.print(`tcp        0      0 ${local} 0.0.0.0:*               LISTEN      ${program}`);
    }
    if (!isRoot) {
      ctx.print("(Not all processes could be identified, non-owned process info will not be shown, you would");
      ctx.print(" have to be root to see it all.)");
    }
  },
};

export const searchsploit: Command = {
  name: "searchsploit",
  summary: "Exploit-DBからエクスプロイトを検索する",
  usage: "searchsploit <keyword>",
  category: "tool",
  async run(args, ctx) {
    const keyword = args.join(" ");
    if (!keyword) {
      ctx.printError("usage: searchsploit <keyword>");
      return;
    }
    await pace(ctx, 500);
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
  category: "tool",
  async run(args, ctx) {
    const target = args[args.length - 1];
    if (!target) {
      ctx.printError("usage: john <hashfile>");
      return;
    }
    const result = ctx.session.vfs.readFile(target);
    if (!result.ok) {
      ctx.printError(result.error);
      return;
    }
    ctx.print("Using default input encoding: UTF-8");
    ctx.print("Loaded 1 password hash");
    await pace(ctx, 500);
    ctx.print("Press 'q' or Ctrl-C to abort, almost any other key for status");
    await pace(ctx, 500);
    ctx.print("このハッシュ形式の解析は未実装です (今後のアップデートで対応予定)");
  },
};

export const hashcat: Command = {
  name: "hashcat",
  summary: "GPUを利用した高速ハッシュクラッキングツール",
  usage: "hashcat -m <mode> <hashfile> <wordlist>",
  category: "tool",
  async run(_args, ctx) {
    ctx.print("hashcat (v6.2.6) starting...");
    await pace(ctx, 400);
    ctx.print("このハッシュ形式の解析は未実装です (今後のアップデートで対応予定)");
  },
};

export const sqlmap: Command = {
  name: "sqlmap",
  summary: "SQLインジェクションの検出・悪用を自動化する",
  usage: "sqlmap -u <url>",
  category: "tool",
  async run(args, ctx) {
    const url = args.find((a) => !a.startsWith("-"));
    if (!url) {
      ctx.printError("usage: sqlmap -u <url>");
      return;
    }
    ctx.print(`[*] starting @ sqlmap against ${url}`);
    await pace(ctx, 400);
    ctx.print("[*] このターゲットに対するSQLi検証は未実装です (今後のアップデートで対応予定)");
  },
};

export const aircrackNg: Command = {
  name: "aircrack-ng",
  summary: "Wi-Fiのハンドシェイクを解析しパスワードを解読する",
  usage: "aircrack-ng -w <wordlist> <capfile>",
  category: "tool",
  run(_args, ctx) {
    ctx.print("Wi-Fi攻撃シナリオは今後のアップデートで対応予定です。");
  },
};

export const tcpdump: Command = {
  name: "tcpdump",
  summary: "ネットワークパケットをキャプチャする",
  usage: "tcpdump -i eth0",
  category: "tool",
  async run(_args, ctx) {
    ctx.print("tcpdump: listening on eth0, link-type EN10MB (Ethernet), capture size 262144 bytes");
    await pace(ctx, 500);
    ctx.print("(パケットキャプチャの詳細シミュレーションは今後のアップデートで対応予定)");
  },
};

export const msfconsole: Command = {
  name: "msfconsole",
  summary: "Metasploit Frameworkのコンソールを起動する (簡易版)",
  category: "tool",
  async run(_args, ctx) {
    // 本物のmsfconsoleも起動時にASCIIバナーの読み込みで一呼吸あるため、その間を再現する。
    await pace(ctx, 1800);
    ctx.print("       =[ metasploit v6 ]");
    await pace(ctx, 200);
    ctx.print("+ -- --=[ このゲーム内では簡易シミュレーションのみ対応 ]");
    await pace(ctx, 200);
    ctx.print("msf6 > (フル機能は今後のアップデートで対応予定)");
  },
};

export const nikto: Command = {
  name: "nikto",
  summary: "Webサーバーの脆弱性スキャンを行う",
  usage: "nikto -h <url>",
  category: "tool",
  async run(args, ctx) {
    const target = args.find((a) => !a.startsWith("-"));
    if (!target) {
      ctx.printError("usage: nikto -h <url>");
      return;
    }
    ctx.print(`- Nikto v2.5.0 scanning ${target}`);
    await pace(ctx, 800);
    ctx.print("+ Server may leak inodes via ETags");
    await pace(ctx, 1100);
    ctx.print("+ /admin/: Admin login page found");
  },
};

/** 実機のgobusterに寄せた1行分の出力(301はリダイレクト先、200系はもっともらしいバイト数を添える)。 */
function formatGobusterLine(baseUrl: string, entry: { path: string; status: number }): string {
  const label = entry.path.padEnd(22);
  if (entry.status === 301) {
    return `${label}(Status: 301) [Size: 0] [--> ${baseUrl}${entry.path.replace(/^\//, "")}/]`;
  }
  if (entry.status === 403) {
    return `${label}(Status: 403) [Size: ${270 + Math.floor(Math.random() * 40)}]`;
  }
  const size = 800 + Math.floor(Math.random() * 6000);
  return `${label}(Status: ${entry.status}) [Size: ${size}]`;
}

export const gobuster: Command = {
  name: "gobuster",
  summary: "ディレクトリ/ファイルの探索を行う",
  usage: "gobuster dir -u <url> -w <wordlist>",
  category: "tool",
  // パーツ選択モード用。run 側は args から `http` で始まる語を拾う実装なので、
  // 対象URLのスロットを1つ用意すれば `gobuster http://<ip>` の形で成立する
  // (`dir` サブコマンドや `-w` は省略可、wordlist はデフォルトに落ちる)。
  // TRAINING では trainingChoices がドリルの syntax(複数語)をそのまま返すため、
  // raw: true でクォートせず連結する(そうしないと1トークンにまとめられ url 検出に失敗する)。
  parts: [
    {
      label: "対象URL",
      getChoices: (ctx) =>
        ctx.training ? trainingChoices(ctx, "gobuster") : discoveredHostIps(ctx).map((ip) => `http://${ip}`),
      allowFreeText: true,
      freeTextPlaceholder: "http://<IP>",
      raw: true,
    },
  ],
  async run(args, ctx) {
    const url = args.find((a) => a.startsWith("http"));
    if (!url) {
      ctx.printError("usage: gobuster dir -u <url> -w <wordlist>");
      return;
    }
    const wIndex = args.indexOf("-w");
    const wordlist = wIndex !== -1 ? args[wIndex + 1] : "/usr/share/wordlists/dirb/common.txt";
    const baseUrl = url.endsWith("/") ? url : `${url}/`;

    // 検知ゲージ: nmapと同じ仕組みに乗せる(2026-07-28新設)。大量のHTTPリクエストを機械的に
    // 送りつける点でnmapのポートスキャンと同種の「機械的な足跡」のため対象にするが、
    // 単なるWebアクセスの延長でありポートスキャンほど露骨ではないため、加算量はnmapより
    // 控えめ(base 8/escalation 12、nmapはbase 10/escalation 15)にする。TRAINING同様加算しない。
    const hostPartForDetection = url.replace(/^https?:\/\//, "").split(/[/:]/)[0];
    let detectionEvent: "none" | "warning" | "alert" | "blocked" = "none";
    if (!ctx.training && ctx.gameState) {
      detectionEvent = registerDetectionEvent(ctx.gameState, hostPartForDetection, 8, 12);
      if (detectionEvent === "blocked") {
        ctx.printError(
          `gobuster: ${hostPartForDetection} への接続が拒否されている。直近の行動が検知された可能性がある。少し時間を置いてから動くべきだ。`,
        );
        return;
      }
    }

    // 実機のgobusterと同様、まず設定内容のヘッダーブロックを一括表示してから探索を開始する
    // (このヘッダー部分に実機のような間を置く意味はないため、一気に出す)。
    ctx.print("===============================================================");
    ctx.print("Gobuster v3.6");
    ctx.print("by OJ Reeves (@TheColonial) & Christian Mehlmauer (@_FireFart_)");
    ctx.print("===============================================================");
    ctx.print(`[+] Url:                     ${baseUrl}`);
    ctx.print("[+] Method:                  GET");
    ctx.print("[+] Threads:                 10");
    ctx.print(`[+] Wordlist:                ${wordlist}`);
    ctx.print("[+] Negative Status codes:   404");
    ctx.print("[+] User Agent:              gobuster/3.6");
    ctx.print("[+] Timeout:                 10s");
    ctx.print("===============================================================");
    ctx.print("Starting gobuster in directory enumeration mode");
    ctx.print("===============================================================");
    await pace(ctx, 500);

    // URLのホスト部分(IPまたはホスト名)から既知ホストを引き、webPathsが定義されていれば
    // そのホスト固有の探索結果を返す。未定義のホスト(定義していないIP等)は、これまで通りの
    // 簡易フォールバック出力にする(後方互換)。
    const hostPart = url.replace(/^https?:\/\//, "").split(/[/:]/)[0];
    const host = findHostByIp(hostPart);
    const entries = host?.webPaths ?? [
      { path: "/admin", status: 301 },
      { path: "/backup", status: 200 },
      { path: "/login", status: 200 },
    ];

    for (const entry of entries) {
      // 実機同様、スレッド並列処理により発見順・間隔には多少のばらつきが出る。
      await pace(ctx, burstGap());
      ctx.print(formatGobusterLine(baseUrl, entry));
    }
    await pace(ctx, 400);

    ctx.print("===============================================================");
    ctx.print("Finished");
    ctx.print("===============================================================");
    printDetectionFlavor(ctx, detectionEvent);
  },
};
