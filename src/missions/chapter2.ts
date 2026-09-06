import type { Mission } from "./missionManager";

/**
 * Chapter 2 SIDE JOBS の M04 EXPOSED REPOSITORY。
 * 技術的な攻略内容はそのままに、Maya の依頼文は「教える人」ではなく
 * 実務の担当者として必要な範囲だけ伝えるトーンに寄せる。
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
        return "惜しい: 報告はパスの形で行う。gobuster の結果に出ていたとおり `submit /.git` だ。";
      }
      if (["/login", "/assets", "/backup", "login", "assets", "backup"].includes(p)) {
        return `不正解: ${flag} は公開されていても実害はない。開発リポジトリそのものが外から読めているパスはどれか、gobuster の結果を見直せ。`;
      }
      return "不正解: gobuster の結果のパスを curl で1つずつ確認し、公開されていてはいけないものを探せ。";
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
};

export const CHAPTER2_MISSIONS: Mission[] = [M04_EXPOSED_REPO];
