import type { Mission } from "./missionManager";

/**
 * Chapter 1 ROOKIE の本編ミッション本実装。
 * 依頼者は Maya Whitmore。序盤は低信頼の外部フリーランサーとして扱い、
 * 褒め言葉ではなく「任せる範囲が少しずつ広がる」ことで技術的信頼を見せる。
 */

/** M02 完了時に main.ts が書き出すインシデント所見の下書き。M03 で `cat` して読む。 */
export const INCIDENT_DRAFT_PATH = "/home/user/reports/incident-draft.md";

export const INCIDENT_DRAFT = `# インシデント所見メモ(下書き)

対象: acme-web (10.0.2.45) ほか
生成: M02 完了時に自動作成

## F-01 — MariaDB (3306/tcp) がネットワークに露出している
- acme-web の /etc/mysql/mariadb.conf.d/50-server.cnf が bind-address = 0.0.0.0。
- アプリ (/home/user/app/config.php) は DB を 127.0.0.1 経由でしか使っていない。
- 外部インターフェースで待ち受ける必要がない。bind-address をローカルへ戻す、
  または FW で 3306 を塞ぐ(設定改善)。
- 現時点で不正利用の痕跡は確認されていない。

## F-02 — 先日の auth.log 調査で確認済みの不正アクセス
- 192.168.1.100 からの総当たり後、root で認証成功しセッション確立まで到達。
- 認証情報の漏えい、侵入後の活動の可能性がある。
- 影響範囲が未確定。封じ込め・調査が完了していない。

## 報告
最優先で対応すべき所見の番号を submit <ID> で報告する(例: submit F-01)。
`;

const M02_OPEN_PORT: Mission = {
  id: "m02-open-port",
  title: "追加調査: acme-web の公開ポート",
  briefing: [
    "acme-web (10.0.2.45) をポートスキャンし、公開中のサービスを確認せよ。",
    "ssh user@10.0.2.45 (パスワードは `mail` コマンドで依頼メールの本文を確認せよ)。",
    "調査だけ。設定の変更はしないこと。",
    "運用に不要なのにネットワークへ晒されているサービスがあれば、そのポート番号を `submit <ポート番号>` で報告せよ。",
  ],
  mail: {
    fromName: "Maya Whitmore",
    from: "maya.whitmore@argus-sec.example",
    subject: "acme-web — 公開ポートの確認",
    preview: "定期スキャンで想定外のポートが見えています。変更はせず、用途だけ確認してください。",
    timestamp: "07/13 15:00",
    displayOrder: 14,
    body: [
      "お疲れ様です。",
      "",
      "acme-web (10.0.2.45) の定期スキャンで、想定していないポートが1つ見えています。",
      "外から開いている、というだけでは判断できないので、用途まで確認をお願いします。",
      "",
      "nmap で公開中のサービスを確認したあと、SSH で設定とアプリ側の接続先を見てください。",
      "変更は不要です。調査だけで構いません。",
      "",
      "接続情報:",
      "  ssh user@10.0.2.45",
      "  パスワード: Inventory2026",
      "",
      "運用上いらないサービスが外から見えているようなら、ポート番号を送ってください。",
      "",
      "- Maya",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "log-analysis",
  submit: {
    answer: "3306",
    decoys: ["22", "80"],
    successMessage: "報告を受理。運用に不要なまま公開されているサービスを特定。",
    successBanner: [
      "finding : 3306/tcp (MariaDB) が bind-address 0.0.0.0 で公開",
      "note    : アプリの接続先は 127.0.0.1 のみ — ネットワーク露出は不要",
      "status  : accepted",
    ],
    incorrectMessage: (flag) =>
      /^\d+$/.test(flag)
        ? `不正解: ${flag} は運用に必要なサービスだ。設定ファイルとアプリの接続先を突き合わせ、「なくても動くのに外から見えている」ポートを探せ。`
        : `不正解: 報告はポート番号で行う(例: submit 3306)。`,
    reward: 300,
    rewardLabel: "追加調査報酬(acme-web の公開ポート)",
    successChat: {
      channelId: "maya",
      text: "3306、確認しました。アプリは localhost だけ見ているので、外に出しておく理由はなさそうです。こちらで顧客に修正を出します。",
    },
    incorrectChat: (flag) => ({
      channelId: "maya",
      text: `${flag} は止めると運用に影響が出ます。設定とアプリ側の接続先をもう一度見比べてもらえますか。`,
    }),
  },
};

const M03_FIRST_REPORT: Mission = {
  id: "m03-first-report",
  title: "所見の整理と報告",
  briefing: [
    "先日の auth.log 調査と acme-web のポート調査の所見が、ホームディレクトリの reports/incident-draft.md にまとまっている。",
    "内容を確認し(cat reports/incident-draft.md)、最も優先度が高い(いま対応・封じ込めが必要な)所見の番号を `submit <ID>` で報告せよ。",
  ],
  mail: {
    fromName: "Maya Whitmore",
    from: "maya.whitmore@argus-sec.example",
    subject: "所見の優先順位について",
    preview: "ここまでの2件を報告書にまとめます。先に動くべき方を見てもらえますか。",
    timestamp: "07/14 10:00",
    displayOrder: 15,
    body: [
      "お疲れ様です。",
      "",
      "ここまでの所見を報告書にまとめています。下書きは端末の reports/incident-draft.md に置きました。",
      "",
      "2件とも対応対象ですが、先に動く方を決めたいです。",
      "内容を見て、優先する所見の番号を送ってください。",
      "",
      "  cat reports/incident-draft.md",
      "",
      "根拠はあとでこちらで文章にします。まずは番号だけで大丈夫です。",
      "",
      "- Maya",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m02-open-port",
  submit: {
    answer: "F-02",
    decoys: ["F-01"],
    successMessage: "報告を受理。F-02(進行中の不正アクセス)を最優先とした。",
    successBanner: [
      "priority 1 : F-02 — 不正アクセス(影響範囲未確定・封じ込め未完了)",
      "priority 2 : F-01 — MariaDB の公開設定(改善対応)",
      "status     : accepted",
    ],
    incorrectMessage: (flag) =>
      `不正解: ${flag} は「設定を直すべき」所見だが、いまこの瞬間に悪用されているわけではない。実際に侵入され、範囲もまだ分かっていないのはどちらか、もう一度読み返せ。`,
    reward: 200,
    rewardLabel: "報告報酬(所見の整理)",
    successChat: {
      channelId: "maya",
      text: "F-02 で進めます。ポートの件は別で修正を回します。次から、対応案まで一緒に見てもらうかもしれません。",
    },
    incorrectChat: (flag) => ({
      channelId: "maya",
      text: `${flag} も直す必要はあります。ただ、もう片方は侵入後の範囲がまだ見えていません。先に止めるべきなのはどちらか、もう一度だけ見てもらえますか。`,
    }),
  },
};

export const CHAPTER1_MISSIONS: Mission[] = [M02_OPEN_PORT, M03_FIRST_REPORT];
