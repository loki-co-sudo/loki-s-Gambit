import type { Mission } from "./missionManager";

/**
 * Chapter 3 SHADOW。
 * MAIL は依頼に必要な事実だけ、CHAT は人物の反応だけを置く。
 * 攻略説明は briefing 側へ寄せ、NPC にゲームルールや伏線の意味を説明させない。
 */

const M08_INCIDENT_RESPONSE: Mission = {
  id: "m08-incident-response",
  title: "インシデント対応: 監視サーバーへの侵入",
  kind: "defense",
  briefing: [
    "社内の監視サーバーが侵入された。防御コンソールで封じ込める。",
    "ps / ss / crontab -l で調査し、kill / block / remove で対応せよ。キルチェーンが最終段階に達する前が勝負だ。",
    "攻撃者は正規のプロセス・サービスに偽装している。名前だけで判断せず、通信先と crontab の中身を突き合わせて見ること。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "監視サーバーで侵入を検知",
    preview: "監視サーバー1台で侵入を検知。正規プロセスに紛れている。封じ込めを手伝ってほしい。",
    timestamp: "07/19 10:00",
    displayOrder: 30,
    body: [
      "緊急です。",
      "",
      "監視サーバー1台で侵入を検知しました。",
      "正規プロセスに紛れて動いているものがあり、ログにも欠損があります。",
      "",
      "先日の件から数日しか経っていませんが、関連はまだ判断できません。",
      "こちらで対象ホストは隔離済みです。封じ込めの確認をお願いします。",
      "",
      "詳細は防御コンソールに出します。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "repeat-offender",
  reward: { amount: 600, label: "インシデント対応報酬(なりすましの排除)" },
  completionChat: {
    channelId: "security-team",
    text: "確認した。対象ホストは落ち着いてる。ログの欠損はこっちで追う。今回分の報酬も回しておく。",
  },
};

const M09_SHADOW_CONTACT: Mission = {
  id: "shadow-contact",
  title: "調査依頼: dropzone",
  briefing: [
    "小さなサーバー dropzone (10.0.2.88) を調査せよ。",
    "nmap で下調べをし、必要ならパスワード辞書での突破も視野に入れろ。",
    "/var/log/auth.log を確認し、他と毛色の違うログイン記録のユーザー名を特定せよ。",
    "見つけたら `submit <値>` で報告せよ。",
  ],
  mail: {
    fromName: "Nadia Clarke",
    from: "n.clarke@coldmail.example",
    subject: "dropzone",
    preview: "10.0.2.88。ログイン履歴を一つ見てほしい。",
    timestamp: "07/20 09:00",
    displayOrder: 31,
    body: [
      "10.0.2.88。dropzone。",
      "",
      "小さい箱。何人かが使ってる。",
      "ログイン履歴に一人だけ変なのが混じってるはず。ユーザー名が知りたい。",
      "",
      "中に入れたら /var/log/auth.log を見て。",
      "結論だけ送ってくれればいい。",
      "",
      "£450。",
      "",
      "Nadia",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m08-incident-response",
  submit: {
    answer: "l0ki_ghost",
    decoys: ["support", "shadowfax"],
    successMessage: "報告を受理。他と毛色の違うログイン記録を特定。",
    successBanner: [
      "finding : l0ki_ghost — 外部 IP (45.77.12.30) から深夜ログイン、他は内部 IP の定常アクセス",
      "status  : accepted",
    ],
    incorrectMessage: (flag) =>
      `不正解: ${flag} は他の利用者と同じ、いつも通りのアクセスに見える。auth.log をもう一度見比べよ。`,
    reward: 450,
    rewardLabel: "調査報酬(dropzone / Nadia)",
    successChat: {
      channelId: "nadia",
      text: "l0ki_ghost。うん。仕事はそれで終わり。……/var/backups は見なかったんだ。じゃ、忘れて。",
    },
    incorrectChat: (flag) => ({
      channelId: "nadia",
      text: `${flag} は普通。もう一回。`,
    }),
  },
};

const K02_LOKI: Mission = {
  id: "k02-loki",
  title: "関連事案の照合: 「ロキ」",
  briefing: [
    "corpsec の脅威インテリジェンス・アーカイブ corpsec-intel (10.0.2.20) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/intel/loki/ の INC-*.md を読み比べ、3件以上に共通する要素を1つ特定せよ(cat / grep -r が使える)。",
    "手口(侵入経路)は事案ごとに異なる。共通するのは別の部分にある。",
    "見つけたら `submit <値>` で報告せよ(例: submit l0k1)。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "過去事案の照合 — 「ロキ」",
    preview: "過去の関連候補をまとめた。単発か、同じ人物が続けているのかを見たい。",
    timestamp: "07/21 09:00",
    displayOrder: 32,
    body: [
      "お疲れ様です。",
      "",
      "過去の関連候補をまとめました。パートナー企業と外部 CERT の共有分も含みます。",
      "",
      "侵入経路は揃っていません。",
      "それでも同じ人物と見ていい材料があるか、確認をお願いします。",
      "",
      "corpsec-intel (10.0.2.20)",
      "ssh analyst@10.0.2.20",
      "パスワード: Corpsec-Intel-2026",
      "",
      "読み取りだけでお願いします。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "shadow-contact",
  submit: {
    answer: "l0k1",
    decoys: ["nullbyte", "m1mir"],
    successMessage:
      "報告を受理。3件(INC-2023-114 / INC-2024-201 / INC-2025-077)に共通する署名 l0k1 を特定。",
    successBanner: [
      "finding : 現場のメモの署名 `l0k1` と主張の立て方が 2 年以上一貫(手口=侵入経路は毎回違う)",
      "note    : 単発の攻撃者ではなく、年単位で活動する同一人物とみられる",
      "note    : dropzone の `l0ki_ghost` はこの `l0k1` の現行ハンドルとみられる",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase().replace(/^[—\-\s]+/, "");
      if (p === "l0ki_ghost" || p === "loki_ghost") {
        return "惜しい: それは dropzone で使われていた現行のハンドルだ。古い3件のメモに共通する署名は `l0k1`(例: submit l0k1)。";
      }
      if (p === "nullbyte" || p === "m1mir") {
        return `不正解: ${flag} は INC-*.md の1件にしか出てこない。3件以上に共通する署名を探せ。`;
      }
      return "不正解: /srv/intel/loki/ の INC-*.md を読み比べ、3件以上に共通する要素(手口ではなく、残されたメモの側)を1つに絞れ。";
    },
    reward: 400,
    rewardLabel: "照合報酬(関連事案の突き合わせ)",
    successChat: {
      channelId: "security-team",
      text: "確認した。l0k1 は3件で一致してる。継続案件に上げる。",
    },
    successChatExtra: {
      channelId: "nadia",
      text: "INC-2024-201、最後まで読めた？ ……いや、いい。",
    },
    incorrectChat: (flag) => ({
      channelId: "security-team",
      text: `${flag} は共通していない。残されたメモの方をもう一度見てください。`,
    }),
  },
};

export const CHAPTER3_MISSIONS: Mission[] = [M08_INCIDENT_RESPONSE, M09_SHADOW_CONTACT, K02_LOKI];
