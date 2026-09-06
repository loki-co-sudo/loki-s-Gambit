import type { Mission } from "./missionManager";

/**
 * Chapter 5 GAMBIT の本編ミッション本実装。
 *
 * M12 DEFENSE(Phase 5 Step 5 unit 11):
 * - 仮ミッション `m12-defense`(`defensePlaceholder`)を差し替え。M08 INCIDENT RESPONSE と
 *   同じ形 = 防御シナリオ `createBoss3StoryScenario`(コンソール上のタイトル「反撃 — 幾重の根」)は
 *   Step 2+3 で `main.ts` の `DEFENSE_SCENARIOS_BY_MISSION_ID["m12-defense"]` に配線済み。
 *   この unit で差し替えるのは**ナラティブ包装(依頼メール / briefing / タイトル)とクリア時の
 *   報酬 / CHAT** だけ(unit 4 の M08 と同手順)。
 * - 依頼者は 社内セキュリティチーム(`security-team` チャンネル、`root@corpsec.co.uk`)。
 *   K01 → M08 → K02 → M10 → M11 → K03 → M12 の institutional な一本線。Owen が K03 で
 *   「そのやり方を、どこで覚えた?」と踏み込んだ直後、corpsec 側の防御インフラへの攻撃が
 *   さらに深く仕込まれてくる = Ch5「GAMBIT」の入口。
 * - Boss3 のテーマ(`docs` 設計メモ「幾重の永続化」): 永続化(root)が幾重にも仕込まれ、
 *   倒したと思っても蘇る。メール本文は「封じ込めても戻ってくる」「仕込みが多層」に寄せる。
 *   ただし「これは罠だ」「時間が飛ぶ」までは書かない(それは K04 THE GAMBIT)。
 * - 報酬 £750(M08 の £600 より上げる = 手間と深刻度の反映)。Successor Trace / Hidden の
 *   観測点は M12 には無し(Trace 3要素は unit 7 / 9 / 10 で配置済み、残る Final Live Trace は
 *   AEGIS Final。`docs/15` T3)。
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
    subject: "またやられた — 今度は根が幾重にも仕込まれている",
    preview: "先日の封じ込めから日が浅いのに、同じ防御インフラがまた侵入された。永続化が多層で、1つ潰してもすぐ戻ってくる。至急、根絶を頼む。",
    timestamp: "07/26 09:00",
    displayOrder: 50,
    body: [
      "お疲れ様です。またこちらだ。",
      "",
      "先日の封じ込めから日が浅いのに、同じ防御インフラが",
      "また侵入された。今度は厄介で、永続化が多層に仕込まれている。",
      "cron の直接登録、SSH の許可鍵、systemd のユニット——",
      "1つ除去しても、別の経路からプロセスが戻ってくる。",
      "",
      "手口の質は前回よりも上がっている。こちらの構成をよく",
      "知った上で置いている、という感触はある。ただ、それが",
      "何を意味するのかは今の段階では判断しない。",
      "",
      "防御コンソールを起動する。ps / ss / crontab -l で調査し、",
      "kill / block / remove で対応してくれ。表面のプロセスを",
      "止めただけでは終わらない。crontab と通信先を突き合わせて、",
      "根を全部たどること。無関係なものを巻き込むと被害が広がる。",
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
    text: "根絶を確認した。cron・鍵・ユニットの三経路とも断てている。……正直、こちらの構成を知り尽くした置き方だった。報酬は今回分としてそちらの口座へ回した。次に何か来るとしたら、規模が大きい。警戒を切らさないでくれ。",
  },
};

export const CHAPTER5_MISSIONS: Mission[] = [M12_DEFENSE];
