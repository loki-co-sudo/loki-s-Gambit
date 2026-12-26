import type { Mission } from "./missionManager";
import { recordGarethCompletion } from "../state/routeDecision";

/**
 * Chapter 2 SIDE JOBS。
 *
 * 監修方針:
 * - Maya 本編と Gareth の任意枝を混線させない。
 * - MAIL は依頼と scope、攻略手順は briefing に置く。
 * - Gareth は褒めて主人公を育てない。前の仕事が終わると、少し条件の違う次の仕事を渡す。
 * - G01→G04 は「気づいたら境界がずれていた」と感じる速度で進め、犯罪性を台詞で解説しない。
 *
 * 旧 missionManager.ts 内の handler / Meridian ブロックは互換参照用に残っていても
 * MissionManager 側で runtime から除外する。プレイヤー可視の Ch2 はこの配列を正とする。
 */

const M04_EXPOSED_REPO: Mission = {
  id: "m04-exposed-repo",
  title: "公開前チェック: harbourside-admin",
  briefing: [
    "harbourside-admin (10.0.2.46) の公開前チェック。SSH は使わず、外から見えているものだけを確認する。",
    "(調査対象IPが分からなければ、端末で `mail` と打って依頼メール本文を表示せよ。)",
    "gobuster dir -u http://10.0.2.46 -w /usr/share/wordlists/dirb/common.txt で公開パスを列挙せよ。",
    "見つかったパスを curl で確認し(例: curl http://10.0.2.46/.git/ 、curl http://10.0.2.46/.git/config 、curl http://10.0.2.46/.git/logs/HEAD)、公開されていてはいけないものを特定せよ。",
    "問題のあるパスを `submit <パス>` で報告せよ(例: submit /.git)。",
  ],
  mail: {
    fromName: "Maya Whitmore",
    from: "maya.whitmore@argus-sec.example",
    subject: "Harbourside 管理画面 — 公開前確認",
    preview: "制作会社側の管理画面です。公開前に、外から見えている範囲だけ一度確認をお願いします。",
    timestamp: "07/15 09:00",
    displayOrder: 20,
    body: [
      "お疲れ様です。",
      "",
      "Harbourside の管理画面が近く公開になります。サイト本体とは別の制作会社が作っているものです。",
      "公開前に、外から見えている範囲だけ一度確認をお願いします。",
      "",
      "対象:",
      "  http://10.0.2.46/   (harbourside-admin)",
      "",
      "こちらのスキャンでは、通常の画面以外にもいくつかパスが返っています。",
      "SSH のアカウントは預かっていないので、Web 側だけ見れば大丈夫です。",
      "",
      "公開したままだとまずいものがあれば、そのパスを送ってください。",
      "",
      "- Maya",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m03-first-report",
  submit: {
    answer: "/.git",
    decoys: ["/login", "/assets", "/backup"],
    successMessage:
      "報告を受理。/.git が Web ルートごと公開されており、リポジトリの変更履歴が外部から読める状態と特定した。",
    successBanner: [
      "finding : /.git がディレクトリ一覧付きで公開 (10.0.2.46)",
      "note    : logs/HEAD に「config.php からパスワード削除」の履歴 — 削除済みの認証情報も復元可能",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase().replace(/\/+$/, "");
      if (p === "git" || p === ".git" || p.endsWith("/.git")) {
        return "報告値はパス形式で受け付ける。gobuster の出力と同じ形で指定する。";
      }
      if (["/login", "/assets", "/backup", "login", "assets", "backup"].includes(p)) {
        return `${flag} は今回の報告対象ではない。公開パスのうち、開発履歴まで外部から読めるものを確認する。`;
      }
      return "報告値を確認できない。gobuster の結果から各パスを確認する。";
    },
    reward: 300,
    rewardLabel: "公開前チェック報酬(harbourside-admin)",
    successChat: {
      channelId: "maya",
      text: "/.git、確認しました。履歴に削除前の認証情報が残っているので、パスワードは漏えい済みとして扱います。制作会社には公開設定の修正とローテーションを出します。",
    },
    incorrectChat: (flag) => ({
      channelId: "maya",
      text: `${flag} は今のところ問題なさそうです。今回気にしているのは、公開画面そのものより、その裏側の履歴まで読める状態です。`,
    }),
  },
  completionMode: "report",
  completionReport: {
    toName: "Maya Whitmore",
    to: "maya.whitmore@argus-sec.example",
    subject: "Re: Harbourside 管理画面 — 公開前確認",
    body: [
      "確認結果を共有します。",
      "",
      "harbourside-admin の /.git が外部に公開されていました。ディレクトリ一覧も有効です。",
      "Git 履歴から、削除前の認証情報も復元できます。",
      "認証情報は漏えい済みとして扱い、公開設定の修正とローテーションが必要です。",
      "",
      "- {name}",
    ],
  },
};

/** M05 / G01 EASY MONEY。最初は本当に普通に見える仕事。変なのは報酬だけ。 */
const G01_EASY_MONEY: Mission = {
  id: "g01-easy-money",
  title: "外部調査: 公開情報の整理",
  isGig: true,
  briefing: [
    "ホームディレクトリの gigs/meridian/ を確認する。",
    "brief.txt と収集済み公開情報を確認し、納品確認コードを特定する。",
    "コードを `submit <コード>` で報告する。",
  ],
  mail: {
    fromName: "Gareth Vane",
    from: "gareth@vane-consulting.example",
    subject: "短い調査仕事",
    preview: "公開情報の整理。今日中に終わるなら £650。",
    timestamp: "07/15 18:40",
    displayOrder: 21,
    body: [
      "Gareth Vane。短い技術仕事を仲介してる。",
      "",
      "公開情報の整理を一件。侵入は要らない。",
      "材料は gigs/meridian/ に置いてある。",
      "brief.txt の範囲だけでいい。",
      "",
      "今日中なら £650。",
      "終わったら確認コードを送ってくれ。",
      "",
      "Gareth",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m04-exposed-repo",
  submit: {
    answer: "RELAY-4471",
    decoys: ["RC-2291"],
    successMessage: "納品コード RELAY-4471 を受理。",
    successBanner: ["delivery : RELAY-4471", "status   : received"],
    incorrectMessage: (flag) => `${flag} は納品コードと一致しない。brief.txt の指定を確認する。`,
    reward: 650,
    rewardLabel: "Gareth案件: 公開情報整理",
    successChat: { channelId: "gig-broker", text: "受け取った。支払いは回した。" },
    incorrectChat: (flag) => ({ channelId: "gig-broker", text: `${flag} じゃない。brief.txt の末尾。` }),
    onCorrect: (gs) => {
      if (gs) recordGarethCompletion(gs);
    },
  },
  // Gareth 案件も report 方式。報告は短く事務的(褒め言葉のやり取りはしない、`docs/13` 3.x)。
  completionReport: {
    toName: "Gareth Vane",
    to: "gareth@vane-consulting.example",
    subject: "Re: 短い調査仕事",
    body: ["整理した情報を送ります。", "納品コードは RELAY-4471。", "- {name}"],
  },
};

/** M06 PRIVILEGE。Gareth枝ではなく Maya/ARGUS の正規案件。 */
const M06_PRIVILEGE: Mission = {
  id: "privilege-escalation",
  title: "権限設定レビュー: target-server",
  briefing: [
    "target-server (10.0.2.15) に調査用アカウントで接続する。",
    "`sudo -l` で許可された昇格経路を確認し、設定上 root を取得できるか検証する。",
    "検証環境なので root 取得まで実施してよい。不要なファイル変更は行わない。",
  ],
  mail: {
    fromName: "Maya Whitmore",
    from: "maya.whitmore@argus-sec.example",
    subject: "target-server — 権限設定の確認",
    preview: "保守アカウントの sudo 設定を見直します。検証環境なので、昇格できるところまで確認してください。",
    timestamp: "07/16 09:15",
    displayOrder: 22,
    body: [
      "お疲れ様です。",
      "",
      "別案件の検証環境で、保守アカウントの権限設定を見直しています。",
      "sudo の許可範囲が広すぎる可能性があるので、実際に root まで到達できるか確認をお願いします。",
      "",
      "対象:",
      "  target-server (10.0.2.15)",
      "",
      "こちらは検証用の複製環境です。昇格の再現までは実施して構いません。",
      "それ以外の設定変更は不要です。",
      "",
      "- Maya",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m04-exposed-repo",
  reward: { amount: 500, label: "権限設定レビュー報酬(target-server)" },
  // root 到達は技術条件達成のみ。MAIL から Maya へ固定文面の完了報告を送って初めて正式完了する。
  completionMode: "report",
  completionReport: {
    toName: "Maya Whitmore",
    to: "maya.whitmore@argus-sec.example",
    subject: "Re: target-server — 権限設定の確認",
    body: [
      "確認結果を報告します。",
      "",
      "保守アカウントの sudo 設定から root へ到達できました。検証用の複製環境で再現も取れています。",
      "sudo の許可範囲が広く、単一アカウントの侵害で管理者権限まで繋がる状態です。",
      "不要な NOPASSWD / コマンド指定なしの許可を洗い出して整理する必要があります。",
      "",
      "- {name}",
    ],
  },
};

/** G02。まだ建前は成立するが、Garethは authorization を丁寧に説明しなくなる。 */
const G02_RECON: Mission = {
  id: "g02-recon",
  title: "外形確認: outpost-relay",
  isGig: true,
  briefing: [
    "outpost-relay (10.0.4.12) を nmap で確認する。",
    "http://10.0.4.12/ を gobuster で列挙し、内部向けに見える公開パスを特定する。",
    "該当パスを `submit <パス>` で報告する。",
  ],
  mail: {
    fromName: "Gareth Vane",
    from: "gareth@vane-consulting.example",
    subject: "もう一件",
    preview: "外から見える範囲だけ。10.0.4.12。",
    timestamp: "07/17 18:20",
    displayOrder: 25.5,
    body: [
      "もう一件。",
      "",
      "10.0.4.12。外から見える範囲を確認してほしい。",
      "気になる入口があれば、そのパスだけ送ってくれ。",
      "",
      "£900。",
      "",
      "Gareth",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "g01-easy-money",
  submit: {
    answer: "/vpn-portal",
    decoys: ["/status", "/backup"],
    successMessage: "報告値 /vpn-portal を受理。",
    successBanner: ["finding : /vpn-portal", "status  : received"],
    incorrectMessage: (flag) => `${flag} は今回の確認対象と合わない。列挙結果を見直す。`,
    reward: 900,
    rewardLabel: "Gareth案件: 外形確認",
    successChat: { channelId: "gig-broker", text: "/vpn-portal。了解。" },
    incorrectChat: (flag) => ({ channelId: "gig-broker", text: `${flag} は違う。ほかを見て。` }),
    onCorrect: (gs) => {
      if (gs) recordGarethCompletion(gs);
    },
  },
  completionReport: {
    toName: "Gareth Vane",
    to: "gareth@vane-consulting.example",
    subject: "Re: もう一件",
    body: ["/vpn-portal を確認。", "外部から到達可能です。", "- {name}"],
  },
};

/** G03。前案件で見つけた入口を使う。ここで普通の診断から外れ始めたことが見える。 */
const G03_DIRECTORY: Mission = {
  id: "g03-directory",
  title: "アクセス引き継ぎ: directory host",
  isGig: true,
  briefing: [
    "gigs/meridian/wordlist-legacy.txt を用い、meridian-hr (10.0.5.30) の旧アカウントを確認する。",
    "hydra で認証情報を特定し、SSH 接続後 export/ の台帳を確認する。",
    "outpost-relay の管理権限を持つユーザー名を `submit <ユーザー名>` で報告する。",
  ],
  mail: {
    fromName: "Gareth Vane",
    from: "gareth@vane-consulting.example",
    subject: "アクセス引き継ぎ",
    preview: "古いアカウントが一つ必要になった。材料は前と同じ場所。",
    timestamp: "07/20 13:10",
    // 受信トレイ順と世界内時刻を一致させる: 07/20 13:10 は flavor-story-02(31.1, 07/20 10:00)
    // と k02-loki(32, 07/21 09:00)の間。前提 g02-recon(25.5)より後。
    displayOrder: 31.2,
    body: [
      "古い環境の引き継ぎが止まってる。",
      "",
      "archive@10.0.5.30。",
      "使えそうな辞書は前と同じ場所に置いた。",
      "入れたら export/ を見て、outpost-relay の管理者名だけ送ってくれ。",
      "",
      "£1,400。",
      "",
      "Gareth",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "g02-recon",
  submit: {
    answer: "t.abara",
    decoys: ["m.okoye", "l.whitfield", "s.ng"],
    successMessage: "ユーザー名 t.abara を受理。",
    successBanner: ["account : t.abara", "status  : received"],
    incorrectMessage: (flag) => `${flag} は管理権限を持つユーザーと一致しない。台帳を確認する。`,
    reward: 1400,
    rewardLabel: "Gareth案件: アクセス引き継ぎ",
    successChat: { channelId: "gig-broker", text: "t.abara。分かった。" },
    incorrectChat: (flag) => ({ channelId: "gig-broker", text: `${flag} じゃない。権限列を見て。` }),
    onCorrect: (gs) => {
      if (gs) recordGarethCompletion(gs);
    },
  },
  completionReport: {
    toName: "Gareth Vane",
    to: "gareth@vane-consulting.example",
    subject: "Re: アクセス引き継ぎ",
    body: ["管理権限は t.abara。", "台帳上、範囲が広い。", "- {name}"],
  },
};

/** G04。入手済み認証情報の横展開。Garethは違法性を否定も肯定もしない。 */
const G04_FOOTHOLD: Mission = {
  id: "g04-foothold",
  title: "内部経路の確認",
  isGig: true,
  briefing: [
    "前案件で得た認証情報を使い outpost-relay (10.0.4.12) へ接続する。",
    "内部ルーティングを確認し、外部から直接到達できない制限区画を特定する。",
    "サブネットを `submit <サブネット>` で報告する。",
  ],
  mail: {
    fromName: "Gareth Vane",
    from: "gareth@vane-consulting.example",
    subject: "前の続き",
    preview: "t.abara の件。その情報で一つだけ確認してほしい。",
    timestamp: "07/24 16:55",
    // 受信トレイ順(displayOrder 降順)と世界内時刻を一致させる: 07/24 16:55 は
    // m11-cat-and-mouse(42, 07/24 09:00)と k03-old-habits(43, 07/25 09:00)の間。
    displayOrder: 42.5,
    body: [
      "前の続き。",
      "",
      "手に入れた情報で outpost-relay に入れる。staff@10.0.4.12。",
      "中の route を見て、外から直接見えない区画を一つ教えてくれ。",
      "変更は要らない。",
      "",
      "£2,200。",
      "",
      "Gareth",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "g03-directory",
  submit: {
    answer: "10.0.9.0/24",
    decoys: ["10.0.4.0/24"],
    successMessage: "サブネット 10.0.9.0/24 を受理。",
    successBanner: ["network : 10.0.9.0/24", "status  : received"],
    incorrectMessage: (flag) => `${flag} は制限区画と一致しない。route を確認する。`,
    reward: 2200,
    rewardLabel: "Gareth案件: 内部経路確認",
    successChat: { channelId: "gig-broker", text: "10.0.9.0/24。受け取った。" },
    incorrectChat: (flag) => ({ channelId: "gig-broker", text: `${flag} じゃない。もう一つある。` }),
    onCorrect: (gs) => {
      if (gs) recordGarethCompletion(gs);
    },
  },
  completionReport: {
    toName: "Gareth Vane",
    to: "gareth@vane-consulting.example",
    subject: "Re: 前の続き",
    body: ["区画は 10.0.9.0/24。", "前回の経路から到達。", "- {name}"],
  },
};

export const CHAPTER2_MISSIONS: Mission[] = [
  M04_EXPOSED_REPO,
  G01_EASY_MONEY,
  M06_PRIVILEGE,
  G02_RECON,
  G03_DIRECTORY,
  G04_FOOTHOLD,
];
