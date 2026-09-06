import type { Mission } from "./missionManager";

/**
 * Chapter 2 SIDE JOBS の本編ミッション本実装(Phase 5 Step 5 unit 3)。
 * `docs/03` の M04 EXPOSED REPOSITORY(`/.git` exposure)。仮ミッション
 * (`placeholderMissions.ts`)から差し替えた。
 *
 * - 依頼者は Maya Whitmore(同章の K01 CLEAN TRACE も Maya 案件、M05 EASY MONEY が
 *   Gareth の初仕事)。CHAT は `maya` チャンネル。
 * - プレイヤーは自分の端末(kali)から gobuster / curl で Web だけを調べる。SSH は使わない。
 *   本編スパインで gobuster / curl を主役に使う最初のミッション。
 * - 教材上の点: 「/.git が公開されている」ことを報告する。危険なのは今のソースではなく、
 *   変更履歴ごと外から読めること。logs/HEAD に「config.php からパスワードを削除」という
 *   コミットが残っており、削除済みの認証情報も履歴から復元できる。TRAINING の
 *   gobuster No.3(`submit /.git`)の本編版にあたる。
 * - Successor Trace / Hidden(RESIDUAL 等)の観測点はここには置かない。`docs/15` T3 の
 *   とおり Trace 4 要素は Ch4〜7 のミッション、Hidden はショック後(Ch5〜)が中心。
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
    subject: "公開前チェックのお願い — 管理画面",
    preview: "Harbourside の管理画面です。gobuster に見慣れないパスが出たので、公開前に中身を確認してください。",
    timestamp: "07/15 09:00",
    displayOrder: 20,
    body: [
      "お疲れ様です。Maya です。",
      "",
      "Harbourside の管理画面を、サイト本体とは別の制作会社(Pemberton Digital)が",
      "作っています。近く公開予定なので、その前に外から見える範囲を確認してください。",
      "",
      "こちらで gobuster をかけたところ、見慣れないパスがいくつか出ました。",
      "中身を確認して、公開されたままだとまずいものがあれば報告してください。",
      "",
      "調査対象:",
      "  http://10.0.2.46/   (harbourside-admin)",
      "",
      "SSH のアカウントは預かっていません。今回は外から見えているものの話なので、",
      "gobuster と curl だけで大丈夫です。問題のあるパスを submit で教えてください。",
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
      "[REVIEW COMPLETE] ---------------------------------",
      "  所見: /.git がディレクトリ一覧付きで公開 (10.0.2.46)",
      "  補足: logs/HEAD に「config.php からパスワード削除」の履歴",
      "        → 削除済みの認証情報も履歴から復元可能",
      "  評価: 「見えている」で止めず履歴の中身まで確認 — CLEAR",
      "--------------------------------------------------",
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
      text: "/.git ですね。確認しました。logs/HEAD に「config.php からパスワードを削除」というコミットが残っているので、あの管理画面の DB パスワードは一度平文でコミットされています。……消しても履歴には残るので、漏れたものとして扱います。Pemberton にリポジトリの非公開化とパスワードのローテーションを依頼します。",
    },
    incorrectChat: (flag) => ({
      channelId: "maya",
      text: `${flag} が見えていること自体は問題ないです。今回まずいのは、サイトのソースコードの変更履歴が丸ごと外から読めることです。gobuster の結果をもう一度見てください。`,
    }),
  },
};

export const CHAPTER2_MISSIONS: Mission[] = [M04_EXPOSED_REPO];
