import type { Mission } from "./missionManager";

/**
 * Chapter 4 HUNTER。
 * Owen は性格を説明せず、事実の切り分けと質問の仕方で人物像を見せる。
 * corpsec の MAIL も攻略説明を briefing 側へ寄せ、業務連絡として必要な情報だけを残す。
 */

const M10_MALWARE_TRACE: Mission = {
  id: "m10-malware-trace",
  title: "検体の系統特定: 「ロキ」との接点",
  briefing: [
    "corpsec のマルウェア解析ホスト corpsec-lab (10.0.2.21) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/samples/INC-2026-014/ の検体・抽出物・所見(report.txt)を確認せよ(cat / grep が使える)。",
    "所見をもとに、この検体のローダー系統名を `submit <系統名>` で報告せよ(例: submit hollowrun)。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "検体の再解析",
    preview: "監視サーバーで回収した検体を解析ホストに置いた。ローダー系統だけ確認してほしい。",
    timestamp: "07/22 09:00",
    displayOrder: 40,
    body: [
      "お疲れ様です。",
      "",
      "監視サーバーで回収した検体を解析ホストに置きました。",
      "抽出済みの文字列、設定、担当者の所見があります。",
      "",
      "ローダー系統の確認をお願いします。",
      "",
      "corpsec-lab (10.0.2.21)",
      "ssh analyst@10.0.2.21",
      "パスワード: Corpsec-Lab-2026",
      "",
      "読み取りだけでお願いします。検体は実行しないでください。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "k02-loki",
  submit: {
    answer: "hollowrun",
    decoys: ["emberjack", "nullforge"],
    successMessage: "報告を受理。検体は hollowrun 系ローダーと特定。",
    successBanner: [
      "finding : C2 プロトコル・インポート表・文字列が hollowrun の既知検体と一致(emberjack / nullforge は不一致)",
      "note    : 終了時の後始末マーカーは 2023 年以降の複数事案と同一 — 運用者の手癖",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase();
      if (p === "emberjack" || p === "nullforge") {
        return `不正解: ${flag} は report.txt で「不一致」と結論されている候補だ。突き合わせの結果をもう一度読め。`;
      }
      return "不正解: /srv/samples/INC-2026-014/report.txt の「系統の特定」節を読み、突き合わせで一致した系統名を submit せよ。";
    },
    reward: 400,
    rewardLabel: "系統特定報酬(監視サーバー検体の解析)",
    successChat: {
      channelId: "security-team",
      text: "hollowrun、確認した。過去事案との照合に回す。",
    },
    incorrectChat: (flag) => ({
      channelId: "security-team",
      text: `${flag} は所見では外れています。report.txt の比較結果をもう一度見てください。`,
    }),
  },
};

const C02_OWEN_SHAW: Mission = {
  id: "c02-owen-shaw",
  title: "事案要約の照合: 筋の違う1件",
  briefing: [
    "ロンドン警視庁の Owen Shaw から事案照合の依頼。met-case-share (10.0.3.10) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/cases/ の OP-*.md 4件を読め(cat / grep が使える)。",
    "侵入経路ではなく「侵入後の行動」を見比べよ。持ち出したもの・原状回復の有無・声明の有無で、1件だけ筋が違う。",
    "その事案コードを `submit <コード>` で報告せよ(コードは OP-HERON の形式。大文字のまま)。",
  ],
  mail: {
    fromName: "Owen Shaw",
    from: "o.shaw@met-cyber.example",
    subject: "事案照合の依頼",
    preview: "Owen Shaw、Met Cybercrime。corpsec の報告で名前を見た。4件だけ見てほしい。",
    timestamp: "07/23 09:00",
    displayOrder: 41,
    body: [
      "Owen Shaw。Met Cybercrime。",
      "",
      "corpsec の解析報告で名前を見ました。",
      "一件、こちらの照合作業を手伝ってほしい。",
      "",
      "匿名化した事案要約を4件置いてあります。",
      "侵入方法ではなく、入ったあとに何をしたかで見比べてください。",
      "一件だけ筋が違います。",
      "",
      "met-case-share (10.0.3.10)",
      "ssh guest@10.0.3.10",
      "パスワード: Met-CaseShare-2026",
      "",
      "読み取り専用です。",
      "",
      "- O. Shaw",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m10-malware-trace",
  submit: {
    answer: "OP-MAGPIE",
    decoys: ["OP-HERON", "OP-LAPWING", "OP-KESTREL"],
    successMessage: "報告を受理。OP-MAGPIE のみ侵入後の行動が異なる(全件持ち出し・闇市場流通・ログ破壊・声明なし)。",
    successBanner: [
      "outlier : OP-MAGPIE — 全件持ち出し → 闇市場流通、ログ破壊、声明なし(動機は金銭)",
      "basis   : 侵入後の行動。他3件は説明責任に関わる文書のみ持ち出し・原状復帰・声明を残置",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toUpperCase().replace(/^OP[-\s]?/, "OP-");
      if (p === "OP-MAGPIE") {
        return "惜しい: 事案コードは大文字のまま提出せよ(submit OP-MAGPIE)。";
      }
      if (p === "OP-HERON" || p === "OP-LAPWING" || p === "OP-KESTREL") {
        return `不正解: ${flag} は他の2件と筋が合う — 持ち出しは説明責任に関わる文書だけ、システムは原状復帰、短い声明を残置。筋が違う1件を探せ。`;
      }
      return "不正解: /srv/cases/ の OP-*.md 4件を、侵入後の行動(持ち出し・原状回復・声明の有無)で読み比べ、1件だけ浮くものを submit せよ。";
    },
    reward: 0,
    rewardLabel: "",
    successChat: {
      channelId: "owen",
      text: "OP-MAGPIE。こちらも同じ結論です。ありがとう。……また連絡します。",
    },
    incorrectChat: (flag) => ({
      channelId: "owen",
      text: `${flag} はこっちでは同じ側に置いています。侵入後の行動だけ、もう一度見てもらえますか。`,
    }),
  },
};

const M11_CAT_AND_MOUSE: Mission = {
  id: "m11-cat-and-mouse",
  title: "通信経路の再構成: 出口の先にあるもの",
  briefing: [
    "corpsec のネットワークインテリジェンス基盤 corpsec-netint (10.0.2.22) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/netint/loki/ の受動観測データを確認せよ(cat / grep が使える)。出口 IP は beacon-endpoints.md、中継経路の再構成は relay-path.md。",
    "出口 IP は観測窓ごとに変わる。4つの観測窓すべてで不変だった中継点を1つ特定し、その台帳名を `submit <台帳名>` で報告せよ(例: submit greyferry)。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "C2 経路の再構成",
    preview: "出口IPが入れ替わって追い切れない。受動観測データをまとめたので、変わっていない部分を見てほしい。",
    timestamp: "07/24 09:00",
    displayOrder: 42,
    body: [
      "お疲れ様です。",
      "",
      "C2 の受動観測データをまとめました。",
      "出口 IP は観測窓ごとにかなり入れ替わっています。",
      "",
      "経路側で変わっていないものがあるか、確認をお願いします。",
      "",
      "corpsec-netint (10.0.2.22)",
      "ssh analyst@10.0.2.22",
      "パスワード: Corpsec-NetInt-2026",
      "",
      "読み取りだけでお願いします。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "c02-owen-shaw",
  submit: {
    answer: "greyferry",
    decoys: ["91.219.28.14", "103.26.128.55", "146.70.99.18"],
    successMessage: "報告を受理。出口の総入れ替えを跨いで不変の中継点を greyferry と特定。",
    successBanner: [
      "finding : 出口 IP は観測窓ごとに総入れ替え。最後から2番目のホップのみ4窓すべてで不変(同一の自己署名証明書)",
      "note    : corpsec 台帳名 greyferry。2023 年以降の複数回の経路再構成を跨いで継続使用",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim();
      const exitIps = ["91.219.28.14", "103.26.128.55", "146.70.99.18", "45.77.12.30", "185.220.101.47"];
      if (exitIps.includes(p) || /^\d{1,3}(\.\d{1,3}){3}$/.test(p)) {
        return `不正解: ${flag} は観測窓ごとに入れ替わる出口だ。4つの窓すべてで不変なのは中継側の要素。relay-path.md の結論を読め。`;
      }
      return "不正解: /srv/netint/loki/relay-path.md を読み、4つの観測窓すべてで不変だった中継点の台帳名を submit せよ。";
    },
    reward: 400,
    rewardLabel: "経路照合報酬(「ロキ」の通信インフラ)",
    successChat: {
      channelId: "security-team",
      text: "greyferry、監視対象に追加した。",
    },
    incorrectChat: (flag) => ({
      channelId: "security-team",
      text: `${flag} は出口側です。relay-path.md の一つ手前を見てください。`,
    }),
  },
};

const K03_OLD_HABITS: Mission = {
  id: "k03-old-habits",
  title: "時系列相関: 崩れないパターン",
  briefing: [
    "ロンドン警視庁の Owen Shaw から時系列相関の依頼。met-timeline (10.0.3.11) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/timeline/loki/ の sessions.csv(事案別のセッション開始時刻)と relay-firstseen.md(中継チェーンの初出時刻)を読め(cat / grep が使える)。",
    "壁時計ではバラバラに見えるセッション時刻を、中継チェーンの初出時刻からの経過へ正規化せよ。中継の組み替えを跨いで崩れないパターンが1つある。",
    "alignment.md に当方の作業メモがある。崩れなかったパターンの追跡符牒を `submit <符牒>` で報告せよ(例: submit nightjar)。",
  ],
  mail: {
    fromName: "Owen Shaw",
    from: "o.shaw@met-cyber.example",
    subject: "時系列をもう1件",
    preview: "4件ぶんの時刻を置いた。壁時計ではなく、中継が立った時点から見てほしい。",
    timestamp: "07/25 09:00",
    displayOrder: 43,
    body: [
      "Owenです。",
      "",
      "4件ぶんのセッション時刻と、中継チェーンの初出時刻を置きました。",
      "壁時計の時刻は揃っていません。",
      "",
      "中継が立った時点から測り直して、残る相関があるか見てください。",
      "",
      "met-timeline (10.0.3.11)",
      "ssh guest@10.0.3.11",
      "パスワード: Met-Timeline-2026",
      "",
      "- O. Shaw",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m11-cat-and-mouse",
  submit: {
    answer: "nightjar",
    decoys: ["kingfisher", "redwing"],
    successMessage: "報告を受理。中継の組み替えを跨いで崩れないパターンは nightjar のみ(位相が provisioning に固定)。",
    successBanner: [
      "finding : セッション開始時刻を中継チェーン初出からの経過へ正規化すると、4事案すべてで +71h → 以降 24h 間隔 40 分幅に一致",
      "note    : 位相は暦ではなく provisioning に固定。2023 年以降の複数回の中継組み替えを跨いで不変(Met 符牒 nightjar)",
      "basis   : kingfisher / redwing は relay 切り替えを跨ぐと崩れ棄却。壁時計の時刻は出口の地理で揺れる",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase();
      if (/^([01]?\d|2[0-3]):[0-5]\d$/.test(p)) {
        return `不正解: ${flag} は壁時計の時刻そのものだ。出口の地理で揺れる。中継チェーンが初出した時刻からの経過で正規化し直せ。`;
      }
      if (p === "kingfisher" || p === "redwing") {
        return `不正解: ${flag} は alignment.md で棄却された仮説だ(中継の組み替えを跨ぐと崩れる)。4事案すべてで崩れなかったパターンの符牒を submit せよ。`;
      }
      return "不正解: /srv/timeline/loki/alignment.md の作業メモを読み、正規化後に4事案すべてで一致したパターンの追跡符牒を submit せよ。";
    },
    reward: 0,
    rewardLabel: "",
    successChat: {
      channelId: "owen",
      text: "nightjar。合ってる。……そのやり方を、どこで覚えた？",
    },
    incorrectChat: (flag) => ({
      channelId: "owen",
      text: `${flag} は残らない。中継初出からの経過で、もう一度。`,
    }),
  },
};

export const CHAPTER4_MISSIONS: Mission[] = [M10_MALWARE_TRACE, C02_OWEN_SHAW, M11_CAT_AND_MOUSE, K03_OLD_HABITS];
