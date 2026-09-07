import type { Mission } from "./missionManager";

/**
 * Chapter 7 CHECKMATE。
 *
 * Ch6 の「Loki は存在感を薄める」制約は解ける。Nadia = Loki の疑惑が最大化する
 * フェーズ(`docs/03` Ch7)。ただし疑惑は否定も証明もされない。時間跳躍・ショック・
 * P960 は引き続きプレイヤー可視面に出さない。
 *
 * C04 TEMPORARY ALLIANCE:
 * - Owen との限定協力。final-showdown(AEGIS 防衛)直前の最後の Owen ビート。
 * - Owen は作戦開始までに Loki の身元リードを1本だけ本気で追いたい。判断軸は
 *   「裏付けの強さ」ではなく「作戦開始までの時間で結果が出るか」。
 * - 新規ホスト met-jointreview (10.0.3.13) の /srv/review/LEAD-*.md 4件を読み比べ、
 *   期間内に結果が出る見込みのある1本 = `submit LEAD-RELAY`(現用の中継インフラ +
 *   合法傍受手続きが係属中)。デコイ = LEAD-HANDLE(前段が防弾ホスティングで行き止まり)
 *   / LEAD-BROKER(Nadia。状況証拠のみで開示手続きに乗らない)/ LEAD-MARKET(無関係の
 *   転売者と判明)。
 * - LEAD-BROKER で Nadia 疑惑を最大化する(`docs/14` 5.16 の状況証拠を並べる)が、
 *   プレイヤー自身が「期間内には動けない」と判断して脇へ置く形にする。疑惑は残す
 *   (`docs/03` Ch7「否定しない」/「Normal では未解決」)。
 * - 依頼者 Owen、報酬なし(`reward: 0`、Owen は買収されない `docs/14` 4.9。C02/C03 と同じ)。
 * - successChat: LEAD-RELAY の判断を共有 → Nadia の件は「状況証拠だけ、当てても
 *   『長いから』で終わる、疑わしいのと有罪は違う、動けない」(`docs/14` 5.16 / 4.6 / 4.8)
 *   → 作戦は「次は一緒。手は見せる。そちらも見せてくれ」で締める。
 * - Successor 必須 Trace / Hidden の観測点は置かない。Mission Clear のラベルは
 *   C スロットなので `CASE CLOSED`。
 */

const C04_TEMPORARY_ALLIANCE: Mission = {
  id: "c04-temp-alliance",
  title: "合同レビュー: 追う先を1本に絞る",
  briefing: [
    "ロンドン警視庁の Owen Shaw と合同で、Loki の身元に関する未決のリードを絞り込む。met-jointreview (10.0.3.13) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/review/ の LEAD-*.md 4件を読め(cd / ls / cat / grep が使える)。",
    "判断軸は『裏付けの強さ』ではなく『作戦開始までの時間で結果が出るか』。3件は追跡不能か、状況証拠だけで開示手続きに乗らない。",
    "期間内に結果が出る見込みのある1本の識別子を `submit <コード>` で報告せよ(コードは LEAD-RELAY の形式。大文字のまま)。",
  ],
  mail: {
    fromName: "Owen Shaw",
    from: "o.shaw@met-cyber.example",
    subject: "合同レビュー: 追う先を1本に絞る",
    preview: "corpsec の最終局面に、こちらも入ります。作戦までに、追う先を1本だけ決めたい。",
    timestamp: "08/03 09:00",
    displayOrder: 70,
    body: [
      "Owenです。",
      "",
      "corpsec の最終局面に、こちらも入ります。今回は同じ側です。",
      "",
      "身元に関する未決のリードが何本かあります。時間は作戦開始まで。",
      "その中で 1 本だけ本気で追いたい。裏付けの強さではなく、",
      "作戦までの時間で結果が出るかで選びます。",
      "",
      "どれにするか、そちらの目でも見てください。",
      "",
      "met-jointreview (10.0.3.13)",
      "ssh guest@10.0.3.13",
      "パスワード: Met-JointReview-2026",
      "",
      "読み取り専用です。",
      "",
      "- O. Shaw",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "c03-aftermath",
  submit: {
    answer: "LEAD-RELAY",
    decoys: ["LEAD-HANDLE", "LEAD-BROKER", "LEAD-MARKET"],
    successMessage:
      "報告を受理。LEAD-RELAY のみ、作戦開始までの時間で結果が出る見込みがある(中継インフラは現用、合法傍受の手続きが係属中)。",
    successBanner: [
      "pick   : LEAD-RELAY — 以前の調査で特定した不変の中継点は現用。合法傍受の手続きが係属中で、作戦中に攻撃がこの経路を通れば実トラフィックを取得できる",
      "dead   : LEAD-HANDLE(前段がすべて非協力の防弾ホスティングで行き止まり)/ LEAD-BROKER(状況証拠のみ、開示手続きに乗る物証なし)/ LEAD-MARKET(無関係の転売者と判明)",
      "status : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toUpperCase().replace(/^LEAD[-\s]?/, "LEAD-");
      if (p === "LEAD-RELAY") {
        return "リードの識別子は大文字のまま提出する(submit LEAD-RELAY)。";
      }
      if (p === "LEAD-HANDLE") {
        return `${flag} は改称履歴の各段でログイン元が非協力の防弾ホスティングに突き当たる。令状が通らず、作戦までに前へ進めない。`;
      }
      if (p === "LEAD-BROKER") {
        return `${flag} は状況証拠だけだ。IP の一致も同時ログインの記録もなく、開示手続きに乗せられる物証が無い。疑いは残るが、作戦までの時間では動けない。`;
      }
      if (p === "LEAD-MARKET") {
        return `${flag} は照合の結果、データの出所ではなく無関係の転売者と判明している。今回の身元とは無関係だ。`;
      }
      return "報告値を確認できない。/srv/review/ の LEAD-*.md 4件を『作戦開始までの時間で結果が出るか』で読み比べ、期間内に結果が出る見込みのある1本を submit する。";
    },
    reward: 0,
    rewardLabel: "",
    successChat: {
      channelId: "owen",
      text: "LEAD-RELAY。同じ判断です。傍受の手続きは今日中に通します。LEAD-BROKER——彼女の件は、私は何年も見ています。夜の返信の遅さ、言い回し、タイミングの重なり。全部、状況証拠だ。当てても『長いから』で終わる。疑わしいのと有罪は違う。動けません。次は一緒です。こちらの手は見せます。そちらも見せてください。",
    },
    incorrectChat: (flag) => ({
      channelId: "owen",
      text: `${flag} は今日から作戦までの時間では結果が出ません。期間内に結果が出る見込みのある1本を。`,
    }),
  },
};

export const CHAPTER7_MISSIONS: Mission[] = [C04_TEMPORARY_ALLIANCE];
