import { CommandContext } from "../shell/context";
import { VirtualFileSystem } from "./vfs";
import { createAcmeWebFileSystem } from "./acmeWeb";
import { createArgusWebhostFileSystem } from "./argusWebhost";
import { createArgusHardeningFileSystem } from "./argusHardening";
import { createArgusLogstoreFileSystem } from "./argusLogstore";
import { createMetAftermathFileSystem } from "./metAftermath";
import { createMetJointReviewFileSystem } from "./metJointReview";
import { createPartnerGatewayFileSystem } from "./partnerGateway";
import { createCorpsecIntelFileSystem } from "./corpsecIntel";
import { createCorpsecFusionFileSystem } from "./corpsecFusion";
import { createCorpsecLabFileSystem } from "./corpsecLab";
import { createCorpsecNetintFileSystem } from "./corpsecNetint";
import { createDropzoneFileSystem } from "./dropzone";
import { createHarboursideAdminFileSystem } from "./harboursideAdmin";
import { createMeridianHrFileSystem } from "./meridianHr";
import { createMetCaseShareFileSystem } from "./metCaseShare";
import { createMetTimelineFileSystem } from "./metTimeline";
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
  /** `playerName` は NEW GAME の識別名(`GameState.data.playerName`)。多くのホストは無視し、
   *  一部だけ本文に織り込む(現状 corpsec-fusion の assessment.md、`docs/15` item 12)。 */
  buildFs: (playerName?: string) => VirtualFileSystem;
  /** gobusterが発見するWebパス一覧。未指定のホストはgobuster側の簡易フォールバック出力を使う。 */
  webPaths?: { path: string; status: number }[];
  /** curlで特定パスにアクセスした際に返す本文(行配列)。未定義のパスは汎用フォールバック
   *  ("It works!")のまま(2026-07-28新設)。 */
  httpPages?: Record<string, string[]>;
}

/** harbourside-admin (M04) の /.git ディレクトリ一覧(ディレクトリ一覧が有効な状態の再現)。 */
const GIT_DIR_INDEX = [
  "<!DOCTYPE HTML PUBLIC \"-//W3C//DTD HTML 3.2 Final//EN\">",
  "<html><head><title>Index of /.git</title></head>",
  "<body><h1>Index of /.git</h1>",
  "<pre>",
  "<a href=\"HEAD\">HEAD</a>",
  "<a href=\"config\">config</a>",
  "<a href=\"description\">description</a>",
  "<a href=\"logs/\">logs/</a>",
  "<a href=\"objects/\">objects/</a>",
  "<a href=\"refs/\">refs/</a>",
  "</pre></body></html>",
];

/** 同上、/.git/logs のディレクトリ一覧。末尾スラッシュ有無どちらでも返す。 */
const GIT_LOGS_INDEX = [
  "<!DOCTYPE HTML PUBLIC \"-//W3C//DTD HTML 3.2 Final//EN\">",
  "<html><head><title>Index of /.git/logs</title></head>",
  "<body><h1>Index of /.git/logs</h1>",
  "<pre>",
  "<a href=\"HEAD\">HEAD</a>",
  "<a href=\"refs/\">refs/</a>",
  "</pre></body></html>",
];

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
    // M04 EXPOSED REPOSITORY。/.git がデプロイ先の Web ルートごと公開されており、
    // ディレクトリ一覧も有効なため config / logs/HEAD まで辿れる。危険なのは現行の
    // ソースではなく変更履歴が読めること(過去に config.php から消したパスワードの
    // コミットが残っている)。提出解答は /.git。kali 側から gobuster / curl で完結する。
    ip: "10.0.2.46",
    hostname: "harbourside-admin",
    ports: [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
    ],
    sshUser: "deploy",
    // 未ヒント。M04 は Web 側だけで完結し SSH は使わない(ステージング機に 22 が開いて
    // いること自体は現実的なので nmap には見せる)。
    sshPassword: "Xk29fPqLm041vRt",
    buildFs: createHarboursideAdminFileSystem,
    webPaths: [
      { path: "/assets", status: 301 },
      { path: "/login", status: 200 },
      { path: "/.git", status: 200 },
      { path: "/backup", status: 403 },
    ],
    httpPages: {
      "/": [
        "<!DOCTYPE html>",
        "<html><head><title>Harbourside Admin</title></head><body>",
        "<h1>Harbourside 管理パネル</h1>",
        "<form action=\"/login\" method=\"post\">",
        "<!-- staging build - not linked from the public site yet -->",
        "</form>",
        "</body></html>",
      ],
      "/.git": GIT_DIR_INDEX,
      "/.git/": GIT_DIR_INDEX,
      "/.git/HEAD": ["ref: refs/heads/main"],
      "/.git/config": [
        "[core]",
        "\trepositoryformatversion = 0",
        "\tfilemode = true",
        "\tbare = false",
        "\tlogallrefupdates = true",
        "[remote \"origin\"]",
        "\turl = https://git.pemberton-digital.example/harbourside/admin-panel.git",
        "\tfetch = +refs/heads/*:refs/remotes/origin/*",
        "[branch \"main\"]",
        "\tremote = origin",
        "\tmerge = refs/heads/main",
      ],
      "/.git/logs": GIT_LOGS_INDEX,
      "/.git/logs/": GIT_LOGS_INDEX,
      "/.git/logs/HEAD": [
        "0000000000000000000000000000000000000000 b7d41e6c8a2f9d05e13c7a4b0f8e2d19c6a3b5f4 Pemberton Digital <dev@pemberton-digital.example> 1720512000 +0100\tcommit (initial): scaffold admin panel",
        "b7d41e6c8a2f9d05e13c7a4b0f8e2d19c6a3b5f4 c9a2f4e18d3b6c07a5e94f2b1d8c30e6a7b4d2f9 Pemberton Digital <dev@pemberton-digital.example> 1720598400 +0100\tcommit: wire login form to database",
        "c9a2f4e18d3b6c07a5e94f2b1d8c30e6a7b4d2f9 e4f18a9c2d7b503e6c1a8f4b90d2e37c5a6b1d8f Pemberton Digital <dev@pemberton-digital.example> 1720684800 +0100\tcommit: remove hardcoded db password from config.php, read from env",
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
    // K02 LOKI 用。社内セキュリティチーム(corpsec)の脅威インテリジェンス内部アーカイブ。
    // SSH 認証情報は依頼メール本文で渡す(corpsec 側の調査用アカウント。M08 と同じ体裁)。
    ip: "10.0.2.20",
    hostname: "corpsec-intel",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "analyst",
    sshPassword: "Corpsec-Intel-2026",
    buildFs: createCorpsecIntelFileSystem,
  },
  {
    // M10 MALWARE TRACE 用。corpsec のマルウェア解析サンドボックス。
    // SSH 認証情報は依頼メール本文で渡す(corpsec 側の調査用アカウント)。
    ip: "10.0.2.21",
    hostname: "corpsec-lab",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "analyst",
    sshPassword: "Corpsec-Lab-2026",
    buildFs: createCorpsecLabFileSystem,
  },
  {
    // M11 CAT AND MOUSE 用。corpsec のネットワークインテリジェンス基盤(passive DNS + netflow +
    // TLS メタデータの集約)。SSH 認証情報は依頼メール本文で渡す(corpsec 発行の調査用アカウント。
    // hydra は使わない)。
    ip: "10.0.2.22",
    hostname: "corpsec-netint",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "analyst",
    sshPassword: "Corpsec-NetInt-2026",
    buildFs: createCorpsecNetintFileSystem,
  },
  {
    // M13 CORRELATION 用。corpsec の fusion cell(複数の照合結果を1つの脅威プロファイルへ統合する
    // 作業場)。SSH 認証情報は依頼メール本文。hydra は使わない。
    ip: "10.0.2.23",
    hostname: "corpsec-fusion",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "analyst",
    sshPassword: "Corpsec-Fusion-2026",
    buildFs: createCorpsecFusionFileSystem,
  },
  {
    // M14 WEB INCIDENT 用。Maya (ARGUS) の顧客の小さな公開サイト (nginx + PHP-FPM)。
    // ホスティング業者から webshell 混入の連絡が来た状態。SSH 認証情報は依頼メール本文
    // (ARGUS が発行した調査用アカウント。hydra は使わない)。80 は公開サイトなので開けてある。
    ip: "10.0.2.47",
    hostname: "argus-webhost",
    ports: [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
    ],
    sshUser: "webadmin",
    sshPassword: "Argus-WebHost-2026",
    buildFs: createArgusWebhostFileSystem,
  },
  {
    // M15 PRIVILEGE II 用。Maya (ARGUS) の顧客が監査に向けて用意したハードニング済みビルド。
    // SUID/SGID の攻撃面レビュー。SSH 認証情報は依頼メール本文 (ARGUS 発行の調査用アカウント)。
    ip: "10.0.2.48",
    hostname: "argus-hardening",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "webadmin",
    sshPassword: "Argus-Hardening-2026",
    buildFs: createArgusHardeningFileSystem,
  },
  {
    // M16 FORENSICS 用。Maya (ARGUS) が顧客サイトのログを長期保管している集約サーバ。
    // M14 の続きで、侵入者の行動時系列を作る過程で認証ログの改ざんが疑われる。
    // 読み取り専用。SSH 認証情報は依頼メール本文 (ARGUS 発行の調査用アカウント)。
    ip: "10.0.2.49",
    hostname: "argus-logstore",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "webadmin",
    sshPassword: "Argus-LogStore-2026",
    buildFs: createArgusLogstoreFileSystem,
  },
  {
    // C03 AFTERMATH 用。Owen Shaw の Met 事後要約共有ボリューム(C02 の met-case-share
    // 10.0.3.10 とは別ホスト。理由は metAftermath.ts の冒頭コメント参照)。読み取り専用。
    // SSH 認証情報は依頼メール本文。
    ip: "10.0.3.12",
    hostname: "met-aftermath",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "guest",
    sshPassword: "Met-Aftermath-2026",
    buildFs: createMetAftermathFileSystem,
  },
  {
    // C04 TEMPORARY ALLIANCE 用。Owen Shaw と主人公の合同レビュー用ワークスペース
    // (Ch7 の「限定協力」を場として具体化)。読み取り専用。SSH 認証情報は依頼メール本文。
    ip: "10.0.3.13",
    hostname: "met-jointreview",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "guest",
    sshPassword: "Met-JointReview-2026",
    buildFs: createMetJointReviewFileSystem,
  },
  {
    // G_KEY(Gareth 最終案件)用。連携ゲートウェイ。g04-foothold で特定した制限区画
    // 10.0.9.0/24 の中に置く。SSH 認証情報は Gareth の依頼メール本文(Vane 発行の監査用)。
    ip: "10.0.9.5",
    hostname: "partner-gw",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "svc-audit",
    sshPassword: "Vane-Audit-2026",
    buildFs: createPartnerGatewayFileSystem,
  },
  {
    // C02 OWEN SHAW 用。ロンドン警視庁サイバー犯罪捜査班の外部協力者向け読み取り専用共有。
    // corpsec とは別系統であることを IP 帯(10.0.3.x)で示す。SSH 認証情報は依頼メール本文。
    ip: "10.0.3.10",
    hostname: "met-case-share",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "guest",
    sshPassword: "Met-CaseShare-2026",
    buildFs: createMetCaseShareFileSystem,
  },
  {
    // K03 OLD HABITS 用。Met の時系列相関ワークスペース(met-case-share の別系統、同じ 10.0.3.x)。
    // SSH 認証情報は依頼メール本文。
    ip: "10.0.3.11",
    hostname: "met-timeline",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "guest",
    sshPassword: "Met-Timeline-2026",
    buildFs: createMetTimelineFileSystem,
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
 * 全ホストのSSHパスワード(重複除去)。**候補一覧としてそのまま使ってはいけない** —
 * `recordDiscoveredCredentials`(`src/state/gameState.ts`)が「画面に表示された行」を走査する
 * 突き合わせ用の辞書としてのみ使う。プレイヤーへ出すのは、実際に目にして記録された分だけ。
 * 練習用ホスト(`TRAINING_HOSTS`)は対象外(ストーリー側の認証情報ピッカーに練習用の値を
 * 混ぜない)。 */
export const HOST_SSH_PASSWORDS: string[] = [...new Set(HOSTS.map((h) => h.sshPassword))];

/**
 * nmap/ssh/hydra等の対象IP候補を「発見済みのみ」に絞る(2026-07-31新設、design memo
 * 「ターゲット」タブ関連)。gameStateが無い(TRAININGモード等)場合は従来通りKNOWN_HOST_IPS全件。
 */
export function discoveredHostIps(ctx: CommandContext): string[] {
  return ctx.gameState ? ctx.gameState.data.discoveredIps : KNOWN_HOST_IPS;
}

/**
 * `ssh` のパーツ選択に出す接続先(2026-12-26新設)。`user@IP` の形で目にしたことのある接続先を
 * そのまま出し、ログイン名をまだ見ていないホストだけ `user@IP` で補う。
 */
export function discoveredSshTargets(ctx: CommandContext): string[] {
  const seen = ctx.gameState?.data.discoveredSshTargets ?? [];
  return discoveredHostIps(ctx).flatMap((ip) => {
    const targets = seen.filter((t) => t.endsWith(`@${ip}`));
    return targets.length > 0 ? targets : [`user@${ip}`];
  });
}
