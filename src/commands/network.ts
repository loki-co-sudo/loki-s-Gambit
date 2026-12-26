import { discoveredHostIps, findHostByIp } from "../fs/hosts";
import { Command } from "../shell/context";
import { registerDetectionEvent } from "../state/gameState";
import { between, burstGap, pace } from "../shell/pace";
import { trainingChoices } from "./trainingChoices";

/** 検知ゲージの警告・警報を、対応するメッセージとしてターミナルに出す(design memo「検知ゲージの仕様確定」参照)。 */
export function printDetectionFlavor(ctx: { print: (line?: string) => void; printError: (line: string) => void }, event: "none" | "warning" | "alert" | "blocked"): void {
  if (event === "warning") {
    ctx.print("(……近くで誰かが動いた気配がする。少し急ぎすぎているのかもしれない。)");
  } else if (event === "alert") {
    ctx.printError("警告: 立て続けの行為で検知リスクがかなり高まっている。ここらで一度手を止めた方がいい。");
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 実在のnmap/hydraが出す "YYYY-MM-DD HH:MM" 形式のローカル日時文字列。 */
export function localTimestamp(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export const nmap: Command = {
  name: "nmap",
  summary: "指定したホストのポートスキャンを行う",
  usage: "nmap <IP>",
  category: "tool",
  parts: [
    {
      label: "対象IP",
      getChoices: (ctx) => (ctx.training ? trainingChoices(ctx, "nmap") : discoveredHostIps(ctx)),
    },
  ],
  async run(args, ctx) {
    const ip = args.find((a) => !a.startsWith("-"));
    if (!ip) {
      ctx.printError("nmap: usage: nmap <IP>");
      return;
    }

    // 検知ゲージ: TRAINING(練習用ドリル)では加算しない(何度打ち直しても学習を妨げないため)。
    let detectionEvent: "none" | "warning" | "alert" | "blocked" = "none";
    if (!ctx.training && ctx.gameState) {
      detectionEvent = registerDetectionEvent(ctx.gameState, ip, 10, 15);
      if (detectionEvent === "blocked") {
        ctx.printError(
          `nmap: ${ip} からの応答が拒否されている。直近の行動が検知された可能性がある。少し時間を置いてから動くべきだ。`,
        );
        return;
      }
    }

    const startedAt = Date.now();
    const now = new Date(startedAt);
    const hhmm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    const elapsed = () => ((Date.now() - startedAt) / 1000).toFixed(2);

    ctx.print(`Starting Nmap 7.94SVN ( https://nmap.org ) at ${localTimestamp(now)}`);
    await pace(ctx, between(400, 700));
    const host = findHostByIp(ip);

    if (!host) {
      // 実機のnmapも、応答がないホストにはまずPing Scanのフェーズを踏んでから諦める。
      ctx.print(`Initiating Ping Scan at ${hhmm}`);
      ctx.print(`Scanning ${ip} [4 ports]`);
      await pace(ctx, 1400);
      ctx.print(`Completed Ping Scan at ${hhmm}, ${elapsed()}s elapsed (1 total hosts)`);
      ctx.print(`Nmap scan report for ${ip} [host down]`);
      ctx.print("Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn");
      ctx.print(`Nmap done: 1 IP address (0 hosts up) scanned in ${elapsed()} seconds`);
      printDetectionFlavor(ctx, detectionEvent);
      return;
    }

    // 実機のnmap(-v相当)は、SYNスキャンの最中に見つけたポートを"Discovered open port"として
    // 都度その場で報告し、スキャンが完了してから整形済みの結果テーブルをまとめて出す
    // (テーブル側は1行ずつ間を置いて出すのではなく、スキャン完了後に一括で表示するのが実機の挙動)。
    ctx.print(`Initiating SYN Stealth Scan at ${hhmm}`);
    ctx.print(`Scanning ${host.hostname} (${host.ip}) [1000 ports]`);
    await pace(ctx, between(300, 600));
    // 発見順は実機同様ポート番号の昇順とは限らないため、表示用にシャッフルしたコピーを使う
    // (結果テーブル側はhost.portsの定義順=昇順のまま出す)。
    const discoveryOrder = [...host.ports].sort(() => Math.random() - 0.5);
    for (const p of discoveryOrder) {
      await pace(ctx, burstGap());
      ctx.print(`Discovered open port ${p.port}/tcp on ${host.ip}`);
    }
    await pace(ctx, between(500, 900));
    ctx.print(`Completed SYN Stealth Scan at ${hhmm}, ${elapsed()}s elapsed (1000 total ports)`);
    ctx.print(`Nmap scan report for ${host.hostname} (${host.ip})`);
    ctx.print(`Host is up (0.00${Math.floor(Math.random() * 9) + 1}s latency).`);
    ctx.print(`Not shown: ${1000 - host.ports.length} closed tcp ports (reset)`);
    ctx.print("PORT     STATE SERVICE");
    for (const p of host.ports) {
      ctx.print(`${`${p.port}/tcp`.padEnd(9)}open  ${p.service}`);
    }
    ctx.print("");
    ctx.print(`Nmap done: 1 IP address (1 host up) scanned in ${elapsed()} seconds`);
    printDetectionFlavor(ctx, detectionEvent);
  },
};

export const ping: Command = {
  name: "ping",
  summary: "ホストへの疎通確認を行う",
  usage: "ping <IP>",
  async run(args, ctx) {
    const ip = args.find((a) => !a.startsWith("-"));
    if (!ip) {
      ctx.printError("ping: usage: ping <IP>");
      return;
    }
    const host = findHostByIp(ip);
    ctx.print(`PING ${ip} (${ip}) 56(84) bytes of data.`);
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      // 実機と同じく、最初の応答はすぐ返り、以後は1秒おきに送る。
      await pace(ctx, i === 0 ? 60 : 1000);
      if (host) {
        const time = Math.random() * 0.15 + 0.03;
        times.push(time);
        ctx.print(`64 bytes from ${ip}: icmp_seq=${i + 1} ttl=64 time=${time.toFixed(3)} ms`);
      }
      // 実際のLinux ping同様、応答がない場合は(デフォルトでは)何も出力せず次のプローブへ進む。
    }
    ctx.print("");
    ctx.print(`--- ${ip} ping statistics ---`);
    const received = times.length;
    const loss = Math.round(((3 - received) / 3) * 100);
    ctx.print(`3 packets transmitted, ${received} received, ${loss}% packet loss, time 2003ms`);
    if (received > 0) {
      const min = Math.min(...times);
      const max = Math.max(...times);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      ctx.print(`rtt min/avg/max/mdev = ${min.toFixed(3)}/${avg.toFixed(3)}/${max.toFixed(3)}/0.010 ms`);
    }
  },
};

export const ifconfig: Command = {
  name: "ifconfig",
  summary: "ネットワークインターフェース情報を表示する",
  run(_args, ctx) {
    ctx.print("eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500");
    ctx.print("        inet 10.0.2.15  netmask 255.255.255.0  broadcast 10.0.2.255");
    ctx.print("        ether 08:00:27:aa:bb:cc  txqueuelen 1000  (Ethernet)");
    ctx.print("        RX packets 4821  bytes 3245102 (3.0 MiB)");
    ctx.print("        TX packets 2984  bytes 512044 (500.0 KiB)");
    ctx.print("lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536");
    ctx.print("        inet 127.0.0.1  netmask 255.0.0.0");
    ctx.print("        loop  txqueuelen 1000  (Local Loopback)");
  },
};

export const ipCmd: Command = {
  name: "ip",
  summary: "ネットワーク設定を表示・操作する",
  usage: "ip addr",
  run(_args, ctx) {
    ctx.print("1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000");
    ctx.print("    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00");
    ctx.print("    inet 127.0.0.1/8 scope host lo");
    ctx.print("2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc pfifo_fast state UP group default qlen 1000");
    ctx.print("    link/ether 08:00:27:aa:bb:cc brd ff:ff:ff:ff:ff:ff");
    ctx.print("    inet 10.0.2.15/24 brd 10.0.2.255 scope global eth0");
  },
};

export const dig: Command = {
  name: "dig",
  summary: "DNS問い合わせを行う",
  usage: "dig <domain>",
  async run(args, ctx) {
    const domain = args[0];
    if (!domain) {
      ctx.printError("dig: usage: dig <domain>");
      return;
    }
    const id = Math.floor(Math.random() * 60000) + 1000;
    const queryTimeMs = Math.floor(Math.random() * 30) + 5;
    await pace(ctx, 80 + queryTimeMs);
    ctx.print(`; <<>> DiG 9.18.24 <<>> ${domain}`);
    ctx.print(";; global options: +cmd");
    ctx.print(";; Got answer:");
    ctx.print(`;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: ${id}`);
    ctx.print(";; flags: qr rd ra; QUERY: 1, ANSWER: 1, AUTHORITY: 0, ADDITIONAL: 1");
    ctx.print("");
    ctx.print(";; QUESTION SECTION:");
    ctx.print(`;${domain}.${" ".repeat(Math.max(1, 24 - domain.length))}IN      A`);
    ctx.print("");
    ctx.print(";; ANSWER SECTION:");
    ctx.print(`${domain}.        300     IN      A       10.0.2.15`);
    ctx.print("");
    ctx.print(`;; Query time: ${queryTimeMs} msec`);
    ctx.print(";; SERVER: 127.0.0.53#53(127.0.0.53)");
    ctx.print(`;; WHEN: ${new Date().toString()}`);
    ctx.print(`;; MSG SIZE  rcvd: ${55 + domain.length}`);
  },
};

export const whois: Command = {
  name: "whois",
  summary: "ドメインの登録情報を表示する",
  usage: "whois <domain>",
  async run(args, ctx) {
    const domain = args[0];
    if (!domain) {
      ctx.printError("whois: usage: whois <domain>");
      return;
    }
    await pace(ctx, between(500, 900));
    ctx.print(`Domain Name: ${domain.toUpperCase()}`);
    ctx.print("Registry Domain ID: 22334455667-FICT");
    ctx.print("Registrar WHOIS Server: whois.fictional-registrar.example");
    ctx.print("Registrar URL: https://fictional-registrar.example");
    ctx.print("Updated Date: 2024-01-15T00:00:00Z");
    ctx.print("Creation Date: 2020-01-01T00:00:00Z");
    ctx.print("Registry Expiry Date: 2027-01-01T00:00:00Z");
    ctx.print("Registrar: Fictional Registrar Inc.");
    ctx.print("Domain Status: clientTransferProhibited");
    ctx.print(`Name Server: NS1.${domain.toUpperCase()}`);
    ctx.print(`Name Server: NS2.${domain.toUpperCase()}`);
    ctx.print("DNSSEC: unsigned");
  },
};

export const curl: Command = {
  name: "curl",
  summary: "URLへHTTPリクエストを送る",
  usage: "curl <url>",
  category: "tool",
  // パーツ選択モード用。発見済みホストのベースURLを候補に出しつつ、パス込みで
  // 自由入力できるようにする(例: http://10.0.2.46/.git/config)。
  parts: [
    {
      label: "URL",
      getChoices: (ctx) => (ctx.training ? [] : discoveredHostIps(ctx).map((ip) => `http://${ip}/`)),
      allowFreeText: true,
      freeTextPlaceholder: "http://<IP>/<パス>",
    },
  ],
  async run(args, ctx) {
    const url = args.find((a) => !a.startsWith("-"));
    if (!url) {
      ctx.printError("curl: usage: curl <url>");
      return;
    }
    await pace(ctx, 300);
    // ホスト+パス単位でページ本文を持つホスト(HostDef.httpPages)があれば、そちらを返す。
    // 未定義の組み合わせは従来通りの簡易フォールバックのまま(2026-07-28新設)。
    let hostPart = "";
    let pathPart = "/";
    try {
      const parsed = new URL(url.startsWith("http") ? url : `http://${url}`);
      hostPart = parsed.hostname;
      pathPart = parsed.pathname || "/";
    } catch {
      /* URLとして解釈できない場合はフォールバック表示のみ行う */
    }
    const host = findHostByIp(hostPart);
    const page = host?.httpPages?.[pathPart];
    if (page) {
      for (const line of page) ctx.print(line);
      return;
    }
    ctx.print(`<html><body><h1>It works! (${url})</h1></body></html>`);
  },
};

export const wget: Command = {
  name: "wget",
  summary: "URLからファイルをダウンロードする",
  usage: "wget <url>",
  async run(args, ctx) {
    const url = args[0];
    if (!url) {
      ctx.printError("wget: usage: wget <url>");
      return;
    }
    let host = url;
    try {
      host = new URL(url).hostname || url;
    } catch {
      /* URLとして解釈できない場合はそのまま表示する */
    }
    ctx.print(`--${new Date().toISOString().replace("T", " ").slice(0, 19)}--  ${url}`);
    ctx.print(`Resolving ${host} (${host})... 10.0.2.15`);
    await pace(ctx, 200);
    ctx.print(`Connecting to ${host} (${host})|10.0.2.15|:80... connected.`);
    await pace(ctx, 200);
    ctx.print("HTTP request sent, awaiting response... 200 OK");
    ctx.print("Length: 612 [text/html]");
    ctx.print("Saving to: 'index.html'");
    ctx.print("");
    await pace(ctx, 200);
    ctx.print("index.html          100%[===================>]     612  --.-KB/s    in 0s");
    ctx.print("");
    ctx.print(
      `${new Date().toISOString().replace("T", " ").slice(0, 19)} (5.21 MB/s) - 'index.html' saved [612/612]`,
    );
  },
};
