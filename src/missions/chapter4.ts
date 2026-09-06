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

export const CHAPTER4_MISSIONS: Mission[] = [M10_MALWARE_TRACE];
