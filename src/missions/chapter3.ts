import type { Mission } from "./missionManager";

/**
 * Chapter 3 SHADOW の本編ミッション。
 *
 * M08 INCIDENT RESPONSE(Phase 5 Step 5 unit 4):
 * - `kind: "defense"`。防御コンソールのシナリオは `main.ts` の `DEFENSE_SCENARIOS_BY_MISSION_ID`
 *   で `createBoss2StoryScenario`(Boss2「なりすまし」、タイトル「反撃 — なりすましの罠」)に
 *   対応済み。この unit で差し替えたのは依頼メール・briefing・タイトルと、クリア時の報酬 /
 *   CHAT。
 * - 依頼者は **社内セキュリティチーム**(`security-team` チャンネル、`root@corpsec.co.uk`)。
 *   直前の K01 CLEAN TRACE(`repeat-offender`)と同じ発信元。K01 で「ロキ」を追った直後に、
 *   今度はこちら側のシステムがやられる = 反撃、という筋。ロキと断定はしない(断定は K02 LOKI)。
 *
 * M09 SHADOW CONTACT + C01 NADIA(Phase 5 Step 5 unit 5):
 * - 旧 `missionManager.ts` の `shadow-contact`(「差出人不明 / handler@shadow-net.onion」)を
 *   Nadia Clarke へ書き直してこのファイルへ移した。id・攻略手順(hydra → ssh → auth.log →
 *   `submit l0ki_ghost`)・報酬額・`45.77.12.30` と Boss2 の紐付けは据え置き。変えたのは
 *   依頼者・語り口と、5.11「Nadia 型の誘惑」(`docs/14_Character_Bible/05_Nadia_Clarke.md`)。
 * - Nadia はこの時点では「ロキと繋がりのある人物がいるらしい」という噂を追う仲介業者。
 *   ロキ本人を知っている素振りは見せない(それは K02 以降 / `docs/14` 5.16)。
 * - `successChat` に 5.11 の誘惑を一通だけ圧縮して載せる: 依頼完了の確認 →
 *   dropzone の `/var/backups` を見たか、と一言置いて引く。見るかはプレイヤー任せ。
 *   `/var/backups` の中身は `src/fs/dropzone.ts` にある flavor(l0ki_ghost が前月に別 IP から
 *   出入りしていた痕跡。フラグにも `observeEvidence` にも繋がない)。
 *
 * Successor Trace / Hidden の観測点は Ch3 には置かない(`docs/15` T3: Trace は Ch4〜7、
 * Hidden はショック後)。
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
    subject: "dropzone を一度見てほしい",
    preview: "情報の仲介をしている Nadia。噂の裏取りを一件。結論だけくれればいい。",
    timestamp: "07/20 09:00",
    displayOrder: 31,
    body: [
      "はじめまして。Nadia Clarke。情報の仲介をしている。",
      "",
      "用件から。dropzone (10.0.2.88) という小さなサーバーがある。",
      "情報屋が個人で回しているような箱で、出入りしている人間の一人が、",
      "最近あちこちで名前の挙がる「ロキ」と繋がっているらしい、という話がある。",
      "今はまだ噂の段階。裏を取りたい。",
      "",
      "やってほしいのは、中に入って /var/log/auth.log を読むこと。",
      "他の利用者と毛色の違うログインが一つあるはず。そのユーザー名を教えて。",
      "それだけでいい。続きはこちらで追う。",
      "",
      "報酬はこちらで用意する。仕事に見合う額にする。",
      "",
      "- Nadia",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m08-incident-response",
  submit: {
    answer: "l0ki_ghost",
    decoys: ["support", "shadowfax"],
    successMessage: "報告を受理。不審なユーザー名 l0ki_ghost を特定した。依頼クリア。",
    successBanner: [
      "[ANALYSIS COMPLETE] -------------------------------",
      "  l0ki_ghost のみ外部IP(45.77.12.30)から深夜にログイン、他は内部IPからの定常アクセス",
      "  評価: 毛色の違いから特定 — Nadia の依頼 CLEAR",
      "---------------------------------------------------",
    ],
    incorrectMessage: (flag) =>
      `不正解: ${flag} は他の利用者と同じ、いつも通りのアクセスに見える。auth.log をもう一度見比べよ。`,
    reward: 450,
    rewardLabel: "調査報酬(dropzone / Nadia)",
    // 5.11「Nadia 型の誘惑」を一通に圧縮: 完了の確認 → 仕事は終わり → /var/backups を「見なかった
    // んだ」と結論の形で置いて引く(`docs/14` 5.11 の台詞に寄せた。プレイヤーの淡白な報告から
    // 推し量る言い方で、Nadia がそのサーバーを知っている前提を作らない)。CHAT バブルは改行を
    // 畳むため 1 段落で書く(他ミッションの successChat と同じ)。
    successChat: {
      channelId: "nadia",
      text: "l0ki_ghost。確認した。この線はこっちで追う、助かった。……仕事はこれで終わり。じゃあ、dropzone の /var/backups は見なかったんだ。いい、忘れて。",
    },
    incorrectChat: (flag) => ({
      channelId: "nadia",
      text: `${flag} は他の連中と変わらない、いつも通りのアクセス。そこじゃない。auth.log をもう一度。`,
    }),
  },
};

export const CHAPTER3_MISSIONS: Mission[] = [M08_INCIDENT_RESPONSE, M09_SHADOW_CONTACT];
