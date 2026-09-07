import { lockContractor, openGarethFinalOffer } from "../state/routeDecision";
import type { Mission } from "./missionManager";

/**
 * Chapter 7 CHECKMATE。
 *
 * Ch6 の「Loki は存在感を薄める」制約は解ける。Nadia = Loki の疑惑が最大化する
 * フェーズ(`docs/03` Ch7)。ただし疑惑は否定も証明もしない。時間跳躍・ショック・
 * P960 は引き続きプレイヤー可視面に出さない。
 *
 * C04 TEMPORARY ALLIANCE:
 * - Owen との限定協力。final-showdown(AEGIS 防衛)直前の最後の Owen ビート。
 * - Owen は作戦開始までに Loki の身元リードを1本だけ本気で追う。判断軸は
 *   「裏付けの強さ」ではなく「作戦開始までの時間で結果が出るか」。
 * - LEAD-BROKER(Nadia)には状況証拠を残すが、Owen 自身に疑惑の意味を長々と説明させない。
 *   「証拠にならない。今は動けない」で止め、疑いはプレイヤー側に残す。
 * - C04 の正式完了後、Nadia から「忙しそうだね。」だけ届く。Owen が Clarke の名を出した
 *   直後に本人が平然と現れるタイミングそのものを疑惑に使い、説明も弁明もさせない。
 * - Successor 必須 Trace / Hidden の観測点は置かない。
 *
 * G_KEY(g05-final-key、Gareth 最終案件 = CONTRACTOR ルートの決定 Key Mission):
 * - `requiresMissionId: "c04-temp-alliance"` + `requiresAlsoMissionId: "g04-foothold"`。
 * - 依頼メールを初めて開いた時点で前金 £12,000 を入金し、active → final_offer。
 *   まだ受注ではなく、Gareth も返事を迫らない。
 * - 正式な CONTRACTOR lock は完了報告送信時の `submit.onCorrect` のみ。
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
      "corpsec の作戦に、こちらも入ります。",
      "",
      "身元に関する未決のリードが何本かあります。時間は作戦開始まで。",
      "その中から、今動かすものを1本だけ決めたい。",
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
        return `${flag} は状況証拠だけだ。開示手続きに乗せられる物証が無く、作戦までの時間では動けない。`;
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
      text: "LEAD-RELAY。私もそれを選びます。傍受の手続きは進めます。Clarke の方は？ ……証拠にならない。今は、こちらです。次は同じ画面を見ましょう。",
    },
    successChatExtra: {
      channelId: "nadia",
      text: "忙しそうだね。",
    },
    incorrectChat: (flag) => ({
      channelId: "owen",
      text: `${flag} は、作戦までには動きません。もう一度、時間だけで見てください。`,
    }),
  },
};

const G05_FINAL_KEY: Mission = {
  id: "g05-final-key",
  title: "回収案件: 連携ゲートウェイのアクセス面",
  isGig: true,
  briefing: [
    "Gareth の最終案件。前に特定した制限区画(10.0.9.0/24)内の連携ゲートウェイ partner-gw (10.0.9.5) に SSH 接続する(認証情報は依頼メール本文)。",
    "/opt/integration/ の gateway.conf(サービスアカウント定義)と access-matrix.md(アカウント × テナントスコープ × データ種別)を読む(cd / ls / cat / grep が使える)。",
    "3つのサービスアカウントのうち、テナントを跨いで顧客データを読めるスコープを持つ1つを特定する。他2つはテナント限定 / 集約フィードのみ。",
    "そのアカウント名を `submit <名前>` で報告する。設定変更は不要。",
  ],
  mail: {
    fromName: "Gareth Vane",
    from: "gareth@vane-consulting.example",
    subject: "最後の一件",
    preview: "連携ゲートウェイが1台。アクセス面の棚卸し。前金はもう回した。",
    timestamp: "08/04 09:00",
    displayOrder: 72,
    body: [
      "最後の一件だ。",
      "",
      "連携ゲートウェイが1台ある。partner-gw、10.0.9.5。前に見た区画の中だ。",
      "アクセス面を棚卸しして、権限が広すぎるサービスアカウントを一つ教えてくれ。",
      "変更は要らない。見るだけだ。",
      "",
      "ssh svc-audit@10.0.9.5",
      "パスワード: Vane-Audit-2026",
      "",
      "前金は回した。£12,000。返事はあとでいい。",
      "",
      "Gareth",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "c04-temp-alliance",
  requiresAlsoMissionId: "g04-foothold",
  onMailOpen: (ctx) => {
    if (!ctx.gameState || !openGarethFinalOffer(ctx.gameState)) return;
    ctx.depositToBank("Gareth 最終案件 前金", 12000);
    ctx.sendChat("gig-broker", "£12,000。着いてるはずだ。返事は急がない。");
  },
  submit: {
    answer: "svc-fedsync",
    decoys: ["svc-billing-ro", "svc-health"],
    successMessage:
      "報告を受理。svc-fedsync がテナントを跨いで顧客データを読めるトークンを持つ唯一の過剰権限アカウントと特定。",
    successBanner: [
      "finding : svc-fedsync — token_scope tenant:*(全テナント)+ データ種別 customer/config。2025 以降レビューなし",
      "note    : svc-billing-ro は billing テナント限定・読み取りのみ。svc-health は集約フィードのみでテナントデータに触れない",
      "scope   : svc-fedsync が読めるテナントに aegis-partner-pilot(AEGIS 連携パートナー試行)を含む",
      "status  : received",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase();
      if (p === "svc-billing-ro" || p === "billing-ro") {
        return "svc-billing-ro は token_scope が tenant:billing に絞られ、請求データの読み取り専用だ。テナントを跨げない。";
      }
      if (p === "svc-health" || p === "health") {
        return "svc-health は feed:health-aggregate のみで、テナントのデータには触れられない。";
      }
      return "報告値を確認できない。gateway.conf と access-matrix.md を読み、token_scope が tenant:*(全テナント)で顧客データを読めるサービスアカウント名を submit する。";
    },
    reward: 0,
    rewardLabel: "",
    successChat: {
      channelId: "gig-broker",
      text: "受け取った。残りは回す。",
    },
    incorrectChat: (flag) => ({
      channelId: "gig-broker",
      text: `${flag} じゃない。スコープの列を見ろ。`,
    }),
    onCorrect: (gs) => {
      if (gs) lockContractor(gs);
    },
  },
  completionReport: {
    toName: "Gareth Vane",
    to: "gareth@vane-consulting.example",
    subject: "Re: 最後の一件",
    body: ["過剰権限は svc-fedsync。", "テナントを跨いで顧客データを読めます。", "- {name}"],
  },
};

export const CHAPTER7_MISSIONS: Mission[] = [C04_TEMPORARY_ALLIANCE, G05_FINAL_KEY];
