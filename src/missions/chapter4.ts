import type { Mission } from "./missionManager";

/**
 * Chapter 4 HUNTER の本編ミッション本実装。
 *
 * M10 MALWARE TRACE(Phase 5 Step 5 unit 7):
 * - 仮ミッション `m10-malware-trace`(`terminalPlaceholder`)を差し替え。依頼者は
 *   社内セキュリティチーム(K01 → M08 → K02 → M10 の一本線。Owen は C02 で初登場)。
 * - 目的(submit): M08 で封じ込めた検体 `systemd-resolveu` の**ローダー系統**を特定する。
 *   新規ホスト `corpsec-lab` (10.0.2.21、`src/fs/corpsecLab.ts`)で
 *   `/srv/samples/INC-2026-014/report.txt` を読むと `hollowrun` 系(corpsec が「ロキ」として追う系統)。
 *   `emberjack` / `nullforge` は候補に挙がったが不一致。
 * - **Successor 必須Trace の観測点を初めて置く unit**(`docs/05` Fingerprint、
 *   `src/state/successorTrace.ts` / `docs/15` T3)。同じ `report.txt`(On-path。submit の
 *   ために必ず読む)の本文中に「終了時、消去済みログ枠へ `keep-reversible` を書き込む」という
 *   攻撃者の後始末の癖がある。読むと Insight が出る(観測)が、`trace keep-reversible` を
 *   打つまで `successorTrace.fingerprint` は立たない(記録)。
 *   - briefing では `trace` に触れない。Insight(「この後始末の仕方——corpsec の三件と、
 *     同じ手だ。」)を手がかりに、プレイヤーが自分で控えるかどうか(= 目的外の自律行動)。
 *   - Normal ルートでは不要。トレース要素が揃うと AEGIS Final で TRACE を選べる。
 * - Hidden マーカー(RESIDUAL 等)は Ch4・ショック前なので置かない(`docs/15` T3)。
 *
 * C02 OWEN SHAW(Phase 5 Step 5 unit 8):
 * - 仮ミッション `c02-owen-shaw`(`terminalPlaceholder`)を差し替え。**Owen Shaw の初登場**
 *   (`docs/14_Character_Bible/04_Detective_Owen_Shaw.md`)。C スロットは C01(`shadow-contact`)と
 *   同じく、会話を小さな実調査に畳んで prerequisite ノードにする(`docs/15` :316 の方針)。
 * - Owen の接点は corpsec 経由(M10 の解析報告が Met に上がり、報告書に主人公の名前がある)。
 *   Nadia / dropzone の件には触れない = それは K03 / C04 の材料(4.6 / 4.12)。疑いは
 *   台詞の cadence(事実確認をくどく重ねる)に留め、明言しない。「そのやり方を、どこで
 *   覚えた?」は K03 に取っておく。
 * - 目的(submit): Owen の behavioral-fingerprint 作業セット(`met-case-share` 10.0.3.10、
 *   `src/fs/metCaseShare.ts`、`/srv/cases/OP-*.md` 4件)を読み、「入ったあとの行動」が
 *   他3件と違う1件 = OP-MAGPIE(金銭目的の別事案)を特定する。K02 の反転
 *   (K02: 共通する3件を探す / C02: 浮く1件を探す)。デコイは残り3件。
 * - 報酬なし(`reward: 0`)。Owen は協力者を買収しない(4.9)。`mission.ts` は
 *   `reward > 0` のときだけ BANK 行を出すので `[BANK] +£0` は出ない。
 * - Successor Trace / Hidden の観測点は C02 には置かない(`docs/15` T3: Infrastructure →
 *   M11、Timing Pattern → K03 以降)。Owen の資料も malware 文字列・IP・relay 構造は
 *   持たない(記述であって marker ではない)。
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
    subject: "監視サーバーの検体を解析に回した — 系統をはっきりさせたい",
    preview: "l0k1 の照合を受けて、監視サーバーで拾った検体をもう一度解析へ。ローダーの系統を特定してほしい。",
    timestamp: "07/22 09:00",
    displayOrder: 40,
    body: [
      "お疲れ様です。",
      "",
      "先日の l0k1 の照合を受けて、監視サーバーで拾った検体",
      "(systemd-resolveu)をもう一度、解析用のサンドボックスに回した。",
      "抽出済みの文字列・設定と、担当者の所見をまとめてある。",
      "",
      "確認してほしいのは1点。この検体のローダーがどの系統のものか。",
      "所見(report.txt)に候補と突き合わせの結果が書いてあるので、",
      "系統名を submit で報告してくれ。",
      "",
      "アクセスは corpsec-lab (10.0.2.21)。",
      "ssh analyst@10.0.2.21 (パスワード: Corpsec-Lab-2026)。",
      "読み取りだけにしてくれ。検体の実行はこのホストからはしないこと。",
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
    successMessage:
      "報告を受理。検体は hollowrun 系ローダーと特定した。系統特定クリア。",
    successBanner: [
      "[ANALYSIS COMPLETE] -----------------------------",
      "  C2 プロトコル・インポート表・文字列が hollowrun の既知検体と一致",
      "  emberjack(C2 が別系統)/ nullforge(暗号化ルーチンが別実装)は不一致",
      "  補足: 終了時の後始末マーカーは 2023 年以降の複数事案と同一 — 手癖",
      "  評価: 監視サーバーへの攻撃は corpsec が「ロキ」として追う系統 — M10 CLEAR",
      "------------------------------------------------",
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
      text: "hollowrun 系か。……あの監視サーバーの件と、ここ数年の事案が同じ系統で繋がったことになる。こちらは「ロキ」の線として本格的に追う。次も頼む。",
    },
    incorrectChat: (flag) => ({
      channelId: "security-team",
      text: `${flag}? それは所見で外している候補だ。report.txt の突き合わせをもう一度確認してくれ。`,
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
    subject: "corpsec 経由で名前を見た — 事案を1件見てほしい",
    preview: "ロンドン警視庁の Owen Shaw。hollowrun の解析報告に君の名前があった。うちの照合リストに筋の違う1件が混ざっている。",
    timestamp: "07/23 09:00",
    displayOrder: 41,
    body: [
      "はじめまして。ロンドン警視庁サイバー犯罪捜査班の Owen Shaw。",
      "",
      "corpsec が hollowrun 系ローダーの検体を「ロキ」の線として",
      "こちらへ上げてきた。その解析報告に君の名前があった。",
      "内容は妥当だった。それで一つ、外の目で見てほしいものがある。",
      "",
      "うちで長く、複数の侵入事件を一人の行為者(内部では「ロキ」と呼んでいる)",
      "の一連として照合している。その作業用の要約を4件、匿名化して置いた。",
      "",
      "みんな『どうやって入ったか』を見る。俺が知りたいのは、",
      "入ったあと何をしたか、だ。持ち出したもの、元に戻したかどうか、",
      "何を残していったか。——その観点で、4件のうち1件だけ筋が違う。",
      "どれか、submit で教えてほしい。",
      "",
      "アクセスは met-case-share (10.0.3.10)。",
      "ssh guest@10.0.3.10 (パスワード: Met-CaseShare-2026)。読み取り専用だ。",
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
    successMessage:
      "報告を受理。OP-MAGPIE のみ侵入後の行動が異なる(全件持ち出し・闇市場流通・ログ破壊・声明なし)。照合クリア。",
    successBanner: [
      "[REVIEW COMPLETE] ------------------------------",
      "  OP-MAGPIE のみ: 顧客データを全件持ち出して闇市場に流通、ログは復元不可能な形で破壊、声明なし",
      "  他の3件: 持ち出しは説明責任に関わる文書に限定、システムは原状復帰、短い声明を残置",
      "  評価: OP-MAGPIE は金銭目的の別事案 — Owen の件 CLEAR",
      "------------------------------------------------",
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
    // Owen は初対面。結論は既に自班で出ている(09 #5)。「同じ結論だ」と返し、
    // 疑いは明言せず「確認したいことは残っている」という一言だけに乗せる(K03 への布石)。
    successChat: {
      channelId: "owen",
      text: "OP-MAGPIE か。うちの班と同じ結論だ。あれは金目当ての別口で、リストに紛れていただけだ。手口じゃなく、そのあとの動きで分けた——君もそう見たわけだ。助かった。君の報告書はどれも筋が通っている。……それはそれとして、確認したいことはいくつか残ってる。また連絡する。",
    },
    incorrectChat: (flag) => ({
      channelId: "owen",
      text: `${flag} は筋が通っている方だ。何も盗らず、元に戻して、理由を残している。もう一度、4件の「そのあと」を見比べてくれ。`,
    }),
  },
};

export const CHAPTER4_MISSIONS: Mission[] = [M10_MALWARE_TRACE, C02_OWEN_SHAW];
