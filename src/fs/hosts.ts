import { CommandContext } from "../shell/context";
import { VirtualFileSystem } from "./vfs";
import { createAcmeWebFileSystem } from "./acmeWeb";
import { createDropzoneFileSystem } from "./dropzone";
import { createMeridianHrFileSystem } from "./meridianHr";
import { createClientArchiveFileSystem } from "./clientArchive";
import { createOutpostRelayFileSystem } from "./outpostRelay";
import { createPracticeServerFileSystem } from "./practiceServer";
import { createTargetServerFileSystem } from "./targetServer";
import { createTdsVaultFileSystem } from "./tdsVault";
import { TRAINING_HOSTS } from "./trainingHosts";

export interface HostPort {
  port: number;
  service: string;
}

export interface HostDef {
  ip: string;
  hostname: string;
  ports: HostPort[];
  sshUser: string;
  sshPassword: string;
  buildFs: () => VirtualFileSystem;
  /** gobusterが発見するWebパス一覧。未指定のホストはgobuster側の簡易フォールバック出力を使う。 */
  webPaths?: { path: string; status: number }[];
  /** curlで特定パスにアクセスした際に返す本文(行配列)。未定義のパスは汎用フォールバック
   *  ("It works!")のまま(2026-07-28新設)。 */
  httpPages?: Record<string, string[]>;
}

export const HOSTS: HostDef[] = [
  {
    ip: "10.0.2.50",
    hostname: "harbourside-web",
    ports: [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
    ],
    sshUser: "user",
    sshPassword: "MindTheGap1",
    buildFs: createPracticeServerFileSystem,
  },
  {
    ip: "10.0.2.60",
    hostname: "harbourside-archive",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "user",
    sshPassword: "OldBoxes2021",
    buildFs: createClientArchiveFileSystem,
  },
  {
    // M02 OPEN PORT。3306 は「不要なのに晒されているサービス」。open port != vulnerability。
    ip: "10.0.2.45",
    hostname: "acme-web",
    ports: [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
      { port: 3306, service: "mysql" },
    ],
    sshUser: "user",
    sshPassword: "Inventory2026",
    buildFs: createAcmeWebFileSystem,
    httpPages: {
      "/": [
        "<!DOCTYPE html>",
        "<html><body>",
        "<h1>ACME Inventory</h1>",
        "<p>社内在庫管理システム。ログインしてください。</p>",
        "<!-- backend: MariaDB on localhost:3306 (app-internal only) -->",
        "</body></html>",
      ],
    },
  },
  {
    ip: "10.0.2.15",
    hostname: "target-server",
    ports: [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
    ],
    sshUser: "user",
    sshPassword: "Summer2024!",
    buildFs: createTargetServerFileSystem,
  },
  {
    ip: "10.0.2.88",
    hostname: "dropzone",
    ports: [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
    ],
    sshUser: "ops",
    sshPassword: "dragon2024",
    buildFs: createDropzoneFileSystem,
  },
  {
    ip: "10.0.4.12",
    hostname: "outpost-relay",
    ports: [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
    ],
    sshUser: "staff",
    sshPassword: "Relay#2026",
    buildFs: createOutpostRelayFileSystem,
    // バイト連鎖ミッション段階2用。/vpn-portal がこの段階の提出解答(design memo「バイト連鎖
    // ミッションの段階設計」の段階4「VPN/踏み台へのアクセス確立」への伏線でもある)。
    webPaths: [
      { path: "/assets", status: 301 },
      { path: "/status", status: 200 },
      { path: "/vpn-portal", status: 200 },
      { path: "/backup", status: 403 },
    ],
    // design memo「二面性の示唆タイミング・強度」Tier1向け(2026-07-28新設): ログ解析で
    // 見つかる時系列矛盾の中に「自分の"声"(手口)にやけに似た過去ログが1件混ざっている」
    // という示唆を、gobusterで見つけた/vpn-portalをcurlした先に仕込んである。ミッション達成には
    // 不要な、気づいた人だけのボーナス(素通りしても裏バイト②の`submit`は成立する)。
    httpPages: {
      "/vpn-portal": [
        "<!DOCTYPE html>",
        "<html><body>",
        "<h1>Outpost Relay - Internal VPN Portal</h1>",
        "<p>Authorized personnel only.</p>",
        "<!-- maintenance note: recon audit re-run 2026-06, same methodology as before",
        "     (nmap -> gobuster -> single anomaly flagged), filed as recon-only,",
        "     no findings retained. -->",
        "</body></html>",
      ],
    },
  },
  {
    ip: "10.0.5.30",
    hostname: "meridian-hr",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "archive",
    // バイト連鎖ミッション段階4用。outpost-relay(段階2の標的)とパスワードが使い回されている
    // (「組織のパスワード使い回し」という現実の脆弱性そのもの)。段階3でhydraを使って割り出す想定。
    sshPassword: "Relay#2026",
    buildFs: createMeridianHrFileSystem,
  },
  {
    ip: "10.0.9.5",
    hostname: "tds-vault",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "custodian",
    // バイト連鎖ミッション段階5用。outpost-relayの消し忘れメモ(home/staff/vault/access-note.txt)
    // から割り出す想定のため、KNOWN_HOST_IPSには載るが最初から見せる想定のクレデンシャルではない。
    sshPassword: "Archive2019",
    buildFs: createTdsVaultFileSystem,
  },
];

/**
 * ストーリー本編のホストに加え、TRAININGモード専用のホスト(trainingHosts.ts)も検索対象にする。
 * ただし`KNOWN_HOST_IPS`(パーツ選択モードの候補一覧)には含めない — 練習用ホストのIPを
 * ストーリー側のターミナルで候補として見せてしまうと、練習環境の存在が先に見えてしまうため。
 * 練習用ホストのIPはTRAININGアプリのドリル説明文で直接提示し、自由入力で扱わせる。
 */
export function findHostByIp(ip: string): HostDef | undefined {
  return HOSTS.find((h) => h.ip === ip || h.hostname === ip) ?? TRAINING_HOSTS.find((h) => h.ip === ip || h.hostname === ip);
}

/** パーツ選択方式のUIで対象IPの選択肢として提示する既知ホストの一覧。 */
export const KNOWN_HOST_IPS: string[] = HOSTS.map((h) => h.ip);

/**
 * nmap/ssh/hydra等の対象IP候補を「発見済みのみ」に絞る(2026-07-31新設、design memo
 * 「ターゲット」タブ関連)。gameStateが無い(TRAININGモード等)場合は従来通りKNOWN_HOST_IPS全件。
 */
export function discoveredHostIps(ctx: CommandContext): string[] {
  return ctx.gameState ? ctx.gameState.data.discoveredIps : KNOWN_HOST_IPS;
}
