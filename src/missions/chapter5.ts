import type { Mission } from "./missionManager";

/**
 * Chapter 5 GAMBIT。
 * 緊張を台詞で説明せず、事案の事実と仕事の連続からプレイヤーに拾わせる。
 * MAIL は依頼に必要な情報、攻略手順は briefing、CHAT は短い業務反応に分離する。
 */

const M12_DEFENSE: Mission = {
  id: "m12-defense",
  title: "インシデント対応: 消しても戻る根",
  kind: "defense",
  briefing: [
    "corpsec の防御インフラがまた侵入された。今度は永続化が多層に仕込まれている。防御コンソールで根絶する。",
    "ps / ss / crontab -l で調査し、kill / block / remove で対応せよ。1つ除去しても別の経路(cron 直・SSH 鍵・systemd)から蘇る。",
    "表面のプロセスを止めただけでは終わらない。crontab と通信先を突き合わせ、根を全部たどること。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "同じホストで再検知",
    preview: "前回閉じた経路とは別に、永続化が3か所残っている。確認をお願いしたい。",
    timestamp: "07/26 09:00",
    displayOrder: 50,
    body: [
      "お疲れ様です。",
      "",
      "前回対応した防御ホストで、プロセスがまた上がっています。",
      "前回閉じた経路とは別です。",
      "",
      "こちらで確認できているのは cron、SSH の許可鍵、systemd の3か所。",
      "一つ止めても別経路から戻る状態です。",
      "",
      "対象ホストは隔離済みです。残っている経路の確認をお願いします。",
      "詳細は防御コンソールに出します。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "k03-old-habits",
  reward: { amount: 750, label: "インシデント対応報酬(多層永続化の根絶)" },
  completionChat: {
    channelId: "security-team",
    text: "3か所とも落ちた。しばらく監視を続ける。報酬も回した。",
  },
};

const M13_CORRELATION: Mission = {
  id: "m13-correlation",
  title: "統合評価: 3つの指標をひとつに",
  briefing: [
    "corpsec の fusion cell から統合評価の依頼。corpsec-fusion (10.0.2.23) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/fusion/loki/ の matrix.md(事案 × 指標の相関マトリクス)と assessment.md(当方の統合評価)を読め(cat / grep が使える)。",
    "マトリクスが支持する仮説を assessment.md の3案(H1 / H2 / H3)から1つ特定し、その脅威プロファイル ID を `submit <ID>` で報告せよ(ID は TA-0019 の形式。大文字のまま)。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "関連事案の統合評価",
    preview: "別々に取っていた3つの指標を同じ表に並べた。評価を一度見てほしい。",
    timestamp: "07/27 09:00",
    displayOrder: 51,
    body: [
      "お疲れ様です。",
      "",
      "これまで別々に見ていた3つの指標を、fusion cell で同じ表に並べました。",
      "matrix.md と assessment.md を置いてあります。",
      "",
      "assessment.md の3案のうち、マトリクスと整合するものを一つ返してください。",
      "",
      "corpsec-fusion (10.0.2.23)",
      "ssh analyst@10.0.2.23",
      "パスワード: Corpsec-Fusion-2026",
      "",
      "読み取りだけでお願いします。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m12-defense",
  submit: {
    answer: "TA-0019",
    decoys: ["TA-0022", "TA-0023"],
    successMessage:
      "報告を受理。マトリクスが支持するのは H1(TA-0019、単一行為者)。3指標の共起は関連4事案で完全、クライムウェア2件で皆無。",
    successBanner: [
      "finding : 3指標(後始末マーカー / 中継の不変点 / 活動の位相)の共起は関連4事案で完全一致、無関係な2事案で皆無",
      "verdict : H1 採用 = 単一行為者 TA-0019(確度: 高)。H2 は「1指標だけ偶然一致」の事案が皆無なことと矛盾、H3 は指標が公表より前から在ることと矛盾",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toUpperCase().replace(/^TA[-\s]?/, "TA-");
      if (p === "TA-0019" && flag.trim() !== "TA-0019") {
        return "惜しい: プロファイル ID は大文字のまま提出せよ(submit TA-0019)。";
      }
      if (p === "TA-0022") {
        return "不正解: TA-0022(複数の別プロファイル)は assessment.md で棄却されている。1指標だけ偶然一致する事案が1件も無いことと矛盾する。マトリクスの共起を読め。";
      }
      if (p === "TA-0023") {
        return "不正解: TA-0023(模倣犯)は assessment.md で棄却されている。指標の一部が公表・報道より前から確認されている(模倣元が存在しない)。";
      }
      return "不正解: /srv/fusion/loki/matrix.md の3指標の共起を確認し、assessment.md が採用した仮説の脅威プロファイル ID を submit せよ。";
    },
    reward: 500,
    rewardLabel: "統合評価報酬(「ロキ」関連事案の相関)",
    successChat: {
      channelId: "security-team",
      text: "TA-0019 で反映した。監視先の優先順位も更新しておく。",
    },
    incorrectChat: (flag) => ({
      channelId: "security-team",
      text: `${flag} は assessment.md では棄却されています。matrix の共起だけ、もう一度見てください。`,
    }),
  },
};

const K04_THE_GAMBIT: Mission = {
  id: "k04-the-gambit",
  title: "インシデント対応: 相互運用基盤",
  kind: "defense",
  briefing: [
    "先の統合評価で監視優先度を上げた相互運用基盤に侵入の痕跡。corpsec が緊急で防御を要請している。",
    "防御コンソールで対応する。ps / ss / crontab -l で調査し、kill / block / remove で封じ込めよ。",
    "規模はまだ読めていない。まず入口を止めることを優先する。無関係なものを巻き込まないこと。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "相互運用基盤で検知",
    preview: "さっき監視優先度を上げた基盤で反応が出た。対象を隔離する。確認を頼む。",
    timestamp: "07/28 09:00",
    displayOrder: 52,
    body: [
      "緊急です。",
      "",
      "相互運用基盤の監視に反応が出ました。",
      "さっき優先度を上げた対象です。",
      "",
      "対象セグメントは切り離します。",
      "まだ全体像は見えていないので、まず今いるものを確認してください。",
      "",
      "防御コンソールを起動します。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m13-correlation",
  skipCompletionFx: true,
};

export const CHAPTER5_MISSIONS: Mission[] = [
  M12_DEFENSE,
  M13_CORRELATION,
  K04_THE_GAMBIT,
];
