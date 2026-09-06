import type { Mission } from "./missionManager";

/**
 * Chapter 1 ROOKIE の本編ミッション本実装(Phase 5 Step 5 unit 1)。
 * `docs/03` の M02 OPEN PORT / M03 FIRST REPORT。仮ミッション(`placeholderMissions.ts`)
 * から差し替えた最初の2本で、以降の unit の「型」になる。
 *
 * - 依頼者は Maya Whitmore(`docs/14_Character_Bible/02_Maya_Whitmore.md`)。CHAT は
 *   `maya` チャンネル(`chatManager.ts`)。
 * - M02: nmap で 3306/mysql を見つけ、SSH で設定を突き合わせて「不要なのに晒されている」と
 *   判断する。open port そのものではなく、ローカル専用で足りるサービスを外部インターフェースに
 *   出している設定が問題、という切り分けを踏ませる(`docs/03` Ch1「open port != vulnerability」)。
 * - M03: M01(不正アクセス)と M02(公開ポート)の所見をまとめた下書きを読み、最優先で
 *   対応すべき所見を1つ選ぶ。下書きは M02 完了時に動的生成する(初期 VFS に置くと M02 の
 *   所見が最初から読めてしまうため)。50/50 の判断なので、外した時の Maya の短い補正で
 *   「開いている ≠ いま封じ込めが要る」を効かせる。
 *
 * unit 1 では見送った項目(あとで別 unit / フェーズで対応、`docs/15` に記録):
 * - guided モードの候補絞り込み(Phase 3 の申し送り「各ミッションで個別に仕込む」)。
 * - 最初の Insight Notification(`docs/08` P5、M00–M01 のどこか)。unit 2 の M00/M01 差し替え回へ。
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
    subject: "追加調査のお願い — acme-web のポート",
    preview: "acme-web (10.0.2.45) のスキャン結果に見慣れないポートがあります。調査だけお願いします。",
    timestamp: "07/13 15:00",
    displayOrder: 14,
    body: [
      "お疲れ様です。Maya です。",
      "",
      "顧客の acme-web (10.0.2.45) を定期スキャンしたところ、",
      "想定していないポートが1つ開いて見えました。",
      "",
      "端末から nmap でポートを確認し、SSH で中に入って、",
      "そのサービスが運用に必要なものかどうかを見てください。",
      "設定ファイルとアプリ側の接続先を突き合わせれば判断できるはずです。",
      "",
      "接続情報(顧客から預かっている調査用アカウントです):",
      "  ssh user@10.0.2.45",
      "  パスワード: Inventory2026",
      "",
      "調査だけ。変更操作はしないでください。",
      "不要なのに公開されているサービスがあれば、そのポート番号を submit で報告してください。",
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
    successMessage: "報告を受理。3306/tcp (MariaDB) が不要な公開状態にあると特定した。",
    successBanner: [
      "[REVIEW COMPLETE] ---------------------------------",
      "  所見: 3306/tcp (MariaDB) が bind-address 0.0.0.0 で公開",
      "  補足: アプリは 127.0.0.1 経由のみ — ネットワーク露出は不要",
      "  評価: 「開いている」で止めず用途まで確認 — CLEAR",
      "--------------------------------------------------",
    ],
    incorrectMessage: (flag) =>
      /^\d+$/.test(flag)
        ? `不正解: ${flag} は運用に必要なサービスだ。設定ファイルとアプリの接続先を突き合わせ、「なくても動くのに外から見えている」ポートを探せ。`
        : `不正解: 報告はポート番号で行う(例: submit 3306)。`,
    reward: 300,
    rewardLabel: "追加調査報酬(acme-web の公開ポート)",
    successChat: {
      channelId: "maya",
      text: "確認しました。3306 ですね。……「開いてるから危ない」で止めずに、アプリが localhost しか見ていないところまで見てくれたのが良いです。顧客には bind-address の修正を提案します。",
    },
    incorrectChat: (flag) => ({
      channelId: "maya",
      text: `${flag} を報告に入れる前に、それが止まったら運用が困るかどうか確認してください。開いているポートの数を数える作業ではないので。`,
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
    subject: "所見の整理と報告",
    preview: "2件の所見を1本の報告にまとめます。優先度の判断をお願いします。",
    timestamp: "07/14 10:00",
    displayOrder: 15,
    body: [
      "お疲れ様です。",
      "",
      "ここまでの所見を1本の報告にまとめます。下書きを端末のホームディレクトリに置きました。",
      "  cat reports/incident-draft.md",
      "",
      "2件あります。両方とも対応はしますが、報告書では「まず何に着手するか」を",
      "はっきりさせる必要があります。読んで、いま最優先で対応すべき所見の番号を",
      "submit で教えてください。",
      "",
      "根拠も添えてもらえると助かりますが、まずは番号だけで構いません。",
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
      "[REPORT FILED] -----------------------------------",
      "  優先度 1: F-02 — 不正アクセス(影響範囲未確定・封じ込め未完了)",
      "  優先度 2: F-01 — MariaDB の公開設定(改善対応)",
      "  評価: 実害の緊急度で切り分けた — CLEAR",
      "-------------------------------------------------",
    ],
    incorrectMessage: (flag) =>
      `不正解: ${flag} は「設定を直すべき」所見だが、いまこの瞬間に悪用されているわけではない。実際に侵入され、範囲もまだ分かっていないのはどちらか、もう一度読み返せ。`,
    reward: 200,
    rewardLabel: "報告報酬(所見の整理)",
    successChat: {
      channelId: "maya",
      text: "F-02 で合っています。ポートの件も直しますが、先に手を動かすのは侵入の方です。……こういう優先順位の付け方ができる人はあまり多くないです。次からは remediation の提案もお願いするかもしれません。",
    },
    incorrectChat: (flag) => ({
      channelId: "maya",
      text: `${flag} を1番手にすると、侵入の調査が後回しになります。設定の不備はスケジュールを組んで直せますが、進行中の侵入はそうはいきません。`,
    }),
  },
};

export const CHAPTER1_MISSIONS: Mission[] = [M02_OPEN_PORT, M03_FIRST_REPORT];
