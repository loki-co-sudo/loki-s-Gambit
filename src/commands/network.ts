import { findHostByIp, KNOWN_HOST_IPS } from "../fs/hosts";
import { Command } from "../shell/context";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const nmap: Command = {
  name: "nmap",
  summary: "指定したホストのポートスキャンを行う",
  usage: "nmap <IP>",
  parts: [
    {
      label: "対象IP",
      getChoices: () => KNOWN_HOST_IPS,
      allowFreeText: true,
    },
  ],
  async run(args, ctx) {
    const ip = args.find((a) => !a.startsWith("-"));
    if (!ip) {
      ctx.print("nmap: usage: nmap <IP>");
      return;
    }
    ctx.print(`Starting Nmap against ${ip}`);
    await sleep(400);
    const host = findHostByIp(ip);
    if (!host) {
      await sleep(300);
      ctx.print(`Nmap scan report for ${ip}`);
      ctx.print("Host seems down (0 hosts up)");
      return;
    }
    ctx.print(`Nmap scan report for ${host.hostname} (${host.ip})`);
    ctx.print("PORT     STATE  SERVICE");
    for (const p of host.ports) {
      await sleep(250);
      ctx.print(`${String(p.port).padEnd(9)}open   ${p.service}`);
    }
  },
};

export const ping: Command = {
  name: "ping",
  summary: "ホストへの疎通確認を行う",
  usage: "ping <IP>",
  async run(args, ctx) {
    const ip = args.find((a) => !a.startsWith("-"));
    if (!ip) {
      ctx.print("ping: usage: ping <IP>");
      return;
    }
    const host = findHostByIp(ip);
    for (let i = 0; i < 3; i++) {
      await sleep(200);
      if (host) {
        ctx.print(`64 bytes from ${ip}: icmp_seq=${i + 1} ttl=64 time=${(Math.random() * 2 + 0.2).toFixed(2)} ms`);
      } else {
        ctx.print(`Request timeout for icmp_seq ${i + 1}`);
      }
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
    ctx.print("lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536");
    ctx.print("        inet 127.0.0.1  netmask 255.0.0.0");
  },
};

export const ipCmd: Command = {
  name: "ip",
  summary: "ネットワーク設定を表示・操作する",
  usage: "ip addr",
  run(_args, ctx) {
    ctx.print("1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536");
    ctx.print("    inet 127.0.0.1/8 scope host lo");
    ctx.print("2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500");
    ctx.print("    inet 10.0.2.15/24 brd 10.0.2.255 scope global eth0");
  },
};

export const dig: Command = {
  name: "dig",
  summary: "DNS問い合わせを行う",
  usage: "dig <domain>",
  run(args, ctx) {
    const domain = args[0];
    if (!domain) {
      ctx.print("dig: usage: dig <domain>");
      return;
    }
    ctx.print(`; <<>> DiG 9.18 <<>> ${domain}`);
    ctx.print(";; ANSWER SECTION:");
    ctx.print(`${domain}.        300     IN      A       10.0.2.15`);
  },
};

export const whois: Command = {
  name: "whois",
  summary: "ドメインの登録情報を表示する",
  usage: "whois <domain>",
  run(args, ctx) {
    const domain = args[0];
    if (!domain) {
      ctx.print("whois: usage: whois <domain>");
      return;
    }
    ctx.print(`Domain Name: ${domain.toUpperCase()}`);
    ctx.print("Registrar: Fictional Registrar Inc.");
    ctx.print("Creation Date: 2020-01-01T00:00:00Z");
  },
};

export const curl: Command = {
  name: "curl",
  summary: "URLへHTTPリクエストを送る",
  usage: "curl <url>",
  async run(args, ctx) {
    const url = args.find((a) => !a.startsWith("-"));
    if (!url) {
      ctx.print("curl: usage: curl <url>");
      return;
    }
    await sleep(300);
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
      ctx.print("wget: usage: wget <url>");
      return;
    }
    ctx.print(`--${new Date().toISOString()}--  ${url}`);
    await sleep(300);
    ctx.print("HTTP request sent, awaiting response... 200 OK");
    ctx.print("Saving to: 'index.html'");
  },
};
