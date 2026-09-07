import type { Mission } from "./missionManager";

/**
 * 受注・完了の概念を持たない読み物メール。
 *
 * 役割は「伏線を配ること」ではなく、主人公がゲーム開始前から生活しており、
 * 本編の外でも世界が動いていると感じさせること。
 *
 * 原則:
 * - 大半は本編と無関係でよい。むしろ無関係なものを意図的に残す。
 * - Loki / PROJECT960 / 主人公の異常さをニュースレターや知人に代弁させない。
 * - 人物の重要な会話はCHATへ。MAILは生活上の通知・業務・事務連絡を中心にする。
 * - 「プレイヤーに見せるために届いた」感じを避ける。
 */
function flavorMail(opts: {
  id: string;
  displayOrder: number;
  timestamp: string;
  fromName: string;
  from: string;
  subject: string;
  preview: string;
  body: string[];
  read?: boolean;
  requiresMissionId?: string;
}): Mission {
  return {
    id: opts.id,
    title: opts.subject,
    briefing: [],
    mail: {
      fromName: opts.fromName,
      from: opts.from,
      subject: opts.subject,
      preview: opts.preview,
      timestamp: opts.timestamp,
      body: opts.body,
      displayOrder: opts.displayOrder,
    },
    accepted: false,
    completed: false,
    read: opts.read ?? true,
    kind: "info",
    requiresMissionId: opts.requiresMissionId,
  };
}

export const FLAVOR_MAILS: Mission[] = [
  // --- ゲーム開始前から残っている既読メール。物語上の意味を持たないものを多めにする。 ---
  flavorMail({
    id: "flavor-01",
    displayOrder: -20,
    timestamp: "06/18 08:12",
    fromName: "母",
    from: "mum@homemail.example",
    subject: "日曜どうする?",
    preview: "来るなら夕飯いるかだけ教えて。",
    body: ["日曜、来るなら夕飯いるかだけ教えて。", "", "お父さんはたぶん遅いです。", "", "- 母"],
  }),
  flavorMail({
    id: "flavor-02",
    displayOrder: -19,
    timestamp: "06/19 11:40",
    fromName: "Northbank",
    from: "alerts@northbank.example",
    subject: "カード利用のお知らせ",
    preview: "£6.80 のカード利用がありました。",
    body: ["カード利用: £6.80", "加盟店: CORNER SHOP 184", "", "心当たりがない場合はアプリからカードを停止してください。"],
  }),
  flavorMail({
    id: "flavor-03",
    displayOrder: -18,
    timestamp: "06/20 09:03",
    fromName: "TechWeekly",
    from: "newsletter@techweekly.example",
    subject: "今週のセキュリティ更新",
    preview: "ブラウザ更新、クラウド障害、OSSリリースなど。",
    body: ["今週の更新:", "・主要ブラウザのセキュリティ更新", "・欧州リージョンで短時間のクラウド障害", "・パケット解析ツールの新リリース", "", "配信設定はアカウントページから変更できます。"],
  }),
  flavorMail({
    id: "flavor-04",
    displayOrder: -17,
    timestamp: "06/21 18:22",
    fromName: "Riverside Books",
    from: "orders@riversidebooks.example",
    subject: "ご注文の商品を発送しました",
    preview: "注文番号 RB-77104 を発送しました。",
    body: ["注文番号 RB-77104 を発送しました。", "", "配送予定: 2-3営業日", "置き配: 指定なし"],
  }),
  flavorMail({
    id: "flavor-05",
    displayOrder: -16,
    timestamp: "06/22 14:30",
    fromName: "Greenwood Lettings",
    from: "info@greenwood-lettings.example",
    subject: "火災報知器点検のお知らせ",
    preview: "来週火曜 10:00-14:00 に共用部の点検を行います。",
    body: ["入居者各位", "", "来週火曜 10:00-14:00 に共用部の火災報知器点検を行います。", "室内への立ち入り予定はありません。", "", "Greenwood Lettings"],
  }),
  flavorMail({
    id: "flavor-06",
    displayOrder: -15,
    timestamp: "06/23 20:10",
    fromName: "The Rook & Anchor",
    from: "events@rookandanchor.example",
    subject: "木曜クイズナイト",
    preview: "今週のテーマは映画。20:00開始。",
    body: ["木曜 20:00、いつものクイズナイトです。", "", "今週のテーマ: 映画", "予約なしでも入れます。", "", "Rook & Anchor"],
  }),
  flavorMail({
    id: "flavor-07",
    displayOrder: -14,
    timestamp: "06/24 08:55",
    fromName: "Berkshire Hosting",
    from: "billing@berkshirehosting.example",
    subject: "Invoice #48812",
    preview: "今月分 £12.00 の請求書です。",
    body: ["Plan: Basic", "Amount: £12.00", "Status: PAID", "", "Thank you for using Berkshire Hosting."],
  }),
  flavorMail({
    id: "flavor-08",
    displayOrder: -13,
    timestamp: "06/25 16:45",
    fromName: "Abernathy Cafe",
    from: "abernathy.cafe@localmail.example",
    subject: "Wi-Fi直ったわ",
    preview: "昨日はありがとう。今のところ切れてないです。",
    body: ["昨日はありがとう。", "", "今のところ一度も切れてないです。", "コーヒー一杯分は貸しにしておきます。", "", "Abernathy"],
  }),
  flavorMail({
    id: "flavor-09",
    displayOrder: -12,
    timestamp: "06/27 07:30",
    fromName: "ParcelPost",
    from: "tracking@parcelpost.example",
    subject: "配達完了",
    preview: "荷物を玄関前に配達しました。",
    body: ["配達完了: 07:18", "場所: 玄関前", "追跡番号: PP-204-771-88"],
  }),
  flavorMail({
    id: "flavor-10",
    displayOrder: -11,
    timestamp: "06/28 19:15",
    fromName: "StreamTune",
    from: "billing@streamtune.example",
    subject: "Premiumを更新しました",
    preview: "月額 £9.99。次回更新は来月です。",
    body: ["StreamTune Premium", "Amount: £9.99", "Status: renewed"],
  }),
  flavorMail({
    id: "flavor-11",
    displayOrder: -10,
    timestamp: "06/30 10:05",
    fromName: "GreenLeaf Fitness",
    from: "membership@greenleaffitness.example",
    subject: "今月の利用記録",
    preview: "今月のチェックイン: 1回",
    body: ["今月のチェックイン回数: 1", "", "営業時間の変更はありません。"],
  }),
  flavorMail({
    id: "flavor-12",
    displayOrder: -9,
    timestamp: "07/01 12:10",
    fromName: "MailGuard",
    from: "security@mailguard.example",
    subject: "迷惑メールを1件隔離しました",
    preview: "偽の配送通知を隔離しました。対応は不要です。",
    body: ["迷惑メールを1件隔離しました。", "件名: 配送先住所を再確認してください", "", "対応は不要です。"],
  }),
  flavorMail({
    id: "flavor-13",
    displayOrder: -8,
    timestamp: "07/02 18:40",
    fromName: "London Gas & Power",
    from: "billing@londongp.example",
    subject: "今月の請求額",
    preview: "ガス・電気料金は £64.20 です。",
    body: ["今月の請求額: £64.20", "引落予定日: 07/31", "", "明細はマイページで確認できます。"],
  }),
  flavorMail({
    id: "flavor-14",
    displayOrder: -7,
    timestamp: "07/04 09:20",
    fromName: "City Dental",
    from: "reminders@citydental.example",
    subject: "予約リマインダー",
    preview: "07/16 15:30 の予約があります。",
    body: ["予約日時: 07/16 15:30", "", "変更する場合は24時間前までにご連絡ください。"],
  }),
  flavorMail({
    id: "flavor-15",
    displayOrder: -6,
    timestamp: "07/05 22:02",
    fromName: "Northbank",
    from: "alerts@northbank.example",
    subject: "カード利用のお知らせ",
    preview: "£42.00 のカード利用がありました。",
    body: ["カード利用: £42.00", "加盟店: QUICKBET ONLINE", "", "心当たりがない場合はアプリからカードを停止してください。"],
  }),
  flavorMail({
    id: "flavor-16",
    displayOrder: -5,
    timestamp: "07/06 13:30",
    fromName: "Freelance Connect",
    from: "no-reply@freelanceconnect.example",
    subject: "案件候補が2件あります",
    preview: "登録条件に一致する短期案件が追加されました。",
    body: ["新しい案件候補: 2件", "・CMS更新前の簡易診断", "・小規模オフィスのネットワーク棚卸し", "", "詳細はダッシュボードで確認してください。"],
  }),
  flavorMail({
    id: "flavor-17",
    displayOrder: -4,
    timestamp: "07/07 17:05",
    fromName: "Riverside Books",
    from: "no-reply@riversidebooks.example",
    subject: "値下げした商品があります",
    preview: "ほしいものリストの商品が1点値下げされました。",
    body: ["ほしいものリストの商品が1点値下げされました。", "", "『ロンドンの消えた映画館』 £18.00 → £12.50"],
  }),
  flavorMail({
    id: "flavor-18",
    displayOrder: -3,
    timestamp: "07/08 08:30",
    fromName: "Greenwood Lettings",
    from: "info@greenwood-lettings.example",
    subject: "点検完了",
    preview: "共用部の火災報知器点検が完了しました。",
    body: ["先日ご案内した火災報知器点検は完了しました。", "ご協力ありがとうございました。"],
  }),
  flavorMail({
    id: "flavor-19",
    displayOrder: -2,
    timestamp: "07/09 11:15",
    fromName: "ParcelPost",
    from: "tracking@parcelpost.example",
    subject: "荷物をお預かりしました",
    preview: "発送元から荷物をお預かりしました。",
    body: ["荷物をお預かりしました。", "配達予定: 07/11", "追跡番号: PP-881-040-12"],
  }),
  flavorMail({
    id: "flavor-20",
    displayOrder: -1,
    timestamp: "07/09 23:50",
    fromName: "MailGuard",
    from: "security@mailguard.example",
    subject: "週間レポート",
    preview: "今週ブロックした迷惑メール: 7件",
    body: ["今週ブロックした迷惑メール: 7", "危険な添付ファイル: 0", "なりすまし疑い: 1"],
  }),

  // --- 本編中に届く未読メール。進行に同期していても、内容まで本編へ奉仕させない。 ---
  flavorMail({
    id: "flavor-story-01",
    // 07/18 13:00 = g02-recon(25.5, 07/17 18:20)より後、persistence-check(26, 07/18 20:00)より前。
    displayOrder: 25.7,
    timestamp: "07/18 13:00",
    fromName: "City Dental",
    from: "reminders@citydental.example",
    subject: "予約をキャンセルしました",
    preview: "本日の予約はキャンセル扱いとなりました。",
    body: ["本日の予約はキャンセル扱いとなりました。", "", "再予約はオンラインから行えます。"],
    read: false,
    requiresMissionId: "privilege-escalation",
  }),
  flavorMail({
    id: "flavor-story-02",
    displayOrder: 31.1,
    timestamp: "07/20 10:00",
    fromName: "母",
    from: "mum@homemail.example",
    subject: "日曜",
    preview: "来ないなら来ないで大丈夫。返事だけください。",
    body: ["日曜、来ないなら来ないで大丈夫。", "返事だけください。", "", "- 母"],
    read: false,
    requiresMissionId: "shadow-contact",
  }),
  flavorMail({
    id: "flavor-story-03",
    displayOrder: 43.1,
    timestamp: "07/25 18:20",
    fromName: "The Rook & Anchor",
    from: "events@rookandanchor.example",
    subject: "今夜のクイズナイトは中止です",
    preview: "厨房設備の故障のため、今夜は中止します。",
    body: ["厨房設備の故障のため、今夜のクイズナイトは中止します。", "", "来週は通常どおり開催予定です。"],
    read: false,
    requiresMissionId: "k03-old-habits",
  }),
];