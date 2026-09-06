import type { Mission } from "./missionManager";

/**
 * Chapter 3 SHADOW の本編ミッション本実装(Phase 5 Step 5 unit 4)。
 * `docs/03` の M08 INCIDENT RESPONSE。仮ミッション(`placeholderMissions.ts`)から差し替えた。
 *
 * - `kind: "defense"`。防御コンソールのシナリオは `main.ts` の `DEFENSE_SCENARIOS_BY_MISSION_ID`
 *   で `createBoss2StoryScenario`(Boss2「なりすまし」、タイトル「反撃 — なりすましの罠」)に
 *   対応済み。この unit で差し替えたのは依頼メール・briefing・タイトルと、クリア時の報酬 /
 *   CHAT。
 * - 依頼者は **社内セキュリティチーム**(`security-team` チャンネル、`root@corpsec.co.uk`)。
 *   直前の K01 CLEAN TRACE(`repeat-offender`)と同じ発信元。K01 で「ロキ」を追った直後に、
 *   今度はこちら側のシステムがやられる = 反撃、という筋。ロキと断定はしない(断定は K02 LOKI)。
 * - Nadia の登場(C01 NADIA)はここには入れない。M09 SHADOW CONTACT にあたる
 *   `shadow-contact` の書き直し時に回す(`missionManager.ts` の該当コメント)。
 * - Successor Trace / Hidden の観測点はここには置かない(`docs/15` T3: Trace は Ch4〜7、
 *   Hidden はショック後)。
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
    subject: "インシデント発生 — 監視サーバーへの侵入",
    preview: "先日の追加調査を報告してもらった直後だ。うちの監視サーバーが1台やられた。至急、封じ込めを頼む。",
    timestamp: "07/19 10:00",
    displayOrder: 30,
    body: [
      "お疲れ様です。緊急だ。",
      "",
      "先日「ロキ」絡みの追加調査を報告してもらった、その数日後に、",
      "うちの監視サーバーが1台やられた。侵入自体は検知できたが、",
      "相手は正規のプロセスやサービスに紛れ込んで動いていて、",
      "ログの一部もすでに消されている。こちらを調べていた人間が、",
      "こちらのやり方を知った上で仕掛けてきた、という感触だ。",
      "",
      "キルチェーンが最終段階に達する前に封じ込めたい。防御コンソールを",
      "起動する。ps / ss / crontab -l で調査し、kill / block / remove で",
      "対応してくれ。正規のものに偽装しているから、名前だけで判断せず、",
      "通信先と cron の中身を突き合わせて見ること。無関係なプロセスや",
      "通信を巻き込むと、かえって被害が広がる。",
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
    text: "封じ込め確認した。偽装していたプロセスも通信も断てている。……こちらのやり方を分かった上での動きだった。相手の狙いはまだ読めないが、報酬は今回分としてそちらの口座へ回した。引き続き警戒を頼む。",
  },
};

export const CHAPTER3_MISSIONS: Mission[] = [M08_INCIDENT_RESPONSE];
