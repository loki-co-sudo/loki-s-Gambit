export interface ChatMessage {
  fromName: string;
  text: string;
  timestamp: string;
}

export interface ChatChannel {
  id: string;
  name: string;
  fromName: string;
  messages: ChatMessage[];
  hasUnread: boolean;
  /** true の間は CHAT 一覧に出さない(トーン調整パス 2026-09-07)。初回接触前の Nadia / Owen を
   *  UI から隠し、「誰だ、この人」という初対面の感覚を保つため。`addMessage()` が呼ばれた
   *  時点で false になる(= 相手から最初の連絡が来たら現れる)。復元時は Phase 6 で
   *  「完了済みミッションぶんの reveal を明示的に流す」経路が要る(docs/15 T1 / unit 2b 申し送り)。 */
  hidden?: boolean;
}

/**
 * Jack の日常メッセージのプール(トーン調整パス 2026-09-07)。正式 Opening を短い応酬に
 * 差し替えたときに退避したもの。まだどこにも配線していない。将来、本編の合間に
 * `requiresMissionId` 相当のトリガで1〜2通ずつ `addMessage("jack", ...)` で足す想定。
 * Jack は何も要求しないので、これらも催促・依頼にしない(`docs/14` 01 1.7-1.8)。
 */
export const JACK_LATER: readonly string[] = [
  "こないだ立て替えた £30、まだ忘れてないからな。",
  "落ち着いたら飲みに行くか。奢れとは言わん。",
  "例の充電器、まだうちにあるぞ。次いつ来る?",
  "しょうもない動画送るから見て。仕事の合間でいい。",
];

export class ChatManager {
  readonly channels: ChatChannel[] = [
    {
      // Maya Whitmore(ARGUS のアナリスト)。Chapter 1 以降の業務依頼の主担当
      // (`docs/14_Character_Bible/02_Maya_Whitmore.md`)。ミッションの成否連絡もここへ流れる。
      id: "maya",
      name: "Maya Whitmore",
      fromName: "Maya Whitmore",
      messages: [
        {
          fromName: "Maya Whitmore",
          text: "はじめまして。ARGUS の Maya です。今回はよろしくお願いします。急ぎでない連絡はメールに送ります。何かあればこのチャンネルで。",
          timestamp: "07/09 17:00",
        },
      ],
      hasUnread: false,
    },
    {
      // Jack Mercer(映像編集者、セキュリティとは無関係の古い友人)。
      // `docs/14_Character_Bible/01_Jack_Mercer.md` 1.7-1.8: 主人公に何も求めない。
      // 自分のくだらない用事で連絡する。物語進行のためだけには連絡しない。
      // ゲーム開始前からの付き合いを保証する「友人枠」(旧・オリヴァーの役割を引き継ぐ)。
      //
      // 正式 Opening(トーン調整パス 2026-09-07):「起きてる?」から始まる短い応酬。
      // Jack の紹介ではなく、ゲームを始める前からこの二人の生活が続いていたことを示す。
      // 主人公の返信は `fromName: "自分"`(CHAT はまだ返信 UI を持たないので、既に交わされた
      // やり取りとして表示するだけ)。日常ネタ(£30 / 飲み / 充電器)は下の JACK_LATER に退避。
      id: "jack",
      name: "Jack Mercer",
      fromName: "Jack Mercer",
      messages: [
        { fromName: "Jack Mercer", text: "起きてる?", timestamp: "07/10 07:34" },
        { fromName: "自分", text: "起きた", timestamp: "07/10 07:34" },
        { fromName: "Jack Mercer", text: "今日じゃなかった?", timestamp: "07/10 07:35" },
        { fromName: "自分", text: "なにが", timestamp: "07/10 07:35" },
        { fromName: "Jack Mercer", text: "仕事", timestamp: "07/10 07:35" },
        { fromName: "自分", text: "あ", timestamp: "07/10 07:36" },
        { fromName: "Jack Mercer", text: "お前ほんとに大丈夫?", timestamp: "07/10 07:36" },
      ],
      hasUnread: true,
    },
    {
      id: "security-team",
      name: "# security-team",
      fromName: "社内セキュリティチーム",
      messages: [
        {
          fromName: "社内セキュリティチーム",
          text: "何かあればここで連絡する。ミッションの報告もこのチャンネルに流れることがある。",
          timestamp: "07/12 08:30",
        },
      ],
      hasUnread: false,
    },
    {
      // Nadia Clarke(Shadow Net の information broker / fixer)。
      // `docs/14_Character_Bible/05_Nadia_Clarke.md`。Chapter 3 の C01 NADIA / M09 SHADOW
      // CONTACT(`shadow-contact` ミッション)の依頼者。旧「差出人不明 / handler@shadow-net」を
      // 差し替えた(Phase 5 Step 5 unit 5)。初回接触前からチャンネル一覧に名前が出るのは
      // 差し替え前(差出人不明)と同じ挙動。
      // 初回接触(C01 / M09 SHADOW CONTACT の submit)まで CHAT 一覧に出さない(`hidden`)。
      // 初めて連絡が来たときの「誰だ、この人」を残すため(トーン調整パス 2026-09-07)。
      id: "nadia",
      name: "Nadia Clarke",
      fromName: "Nadia Clarke",
      messages: [],
      hasUnread: false,
      hidden: true,
    },
    {
      // Owen Shaw(ロンドン警視庁サイバー犯罪捜査班)。`docs/14_Character_Bible/04_Detective_Owen_Shaw.md`。
      // Chapter 4 の C02 OWEN SHAW(`c02-owen-shaw`)で初登場(Phase 5 Step 5 unit 8)。
      // Nadia と同じく初回接触まで `hidden`(捜査官の名前は broker より spoiler 性が強い)。
      id: "owen",
      name: "Owen Shaw",
      fromName: "Owen Shaw",
      messages: [],
      hasUnread: false,
      hidden: true,
    },
    {
      // バイト連鎖ミッション(裏バイト)の依頼者ブローカーとの単発ギグ用チャンネル。
      // メインの社内セキュリティ / Nadia とは体裁を分け、「単発の仲介業者」の見た目にする
      // (design memo「バイト連鎖ミッションの段階設計」参照)。
      id: "gig-broker",
      name: "Meridian Research (仲介)",
      fromName: "メリディアン・リサーチ",
      messages: [],
      hasUnread: false,
    },
  ];

  /** 指定チャンネルにNPCからのメッセージを追加し、未読状態にする。
   *  `hidden` チャンネル(初回接触前の Nadia / Owen)は、最初の連絡が来た時点で一覧へ現す。 */
  addMessage(channelId: string, text: string, fromName?: string): void {
    const channel = this.channels.find((c) => c.id === channelId);
    if (!channel) return;
    channel.messages.push({
      fromName: fromName ?? channel.fromName,
      text,
      timestamp: "たった今",
    });
    channel.hasUnread = true;
    channel.hidden = false;
  }

  /** チャンネルを CHAT 一覧に出す(初回接触前ゲーティングの明示解除。テストモード / 復元用)。 */
  revealChannel(channelId: string): void {
    const channel = this.channels.find((c) => c.id === channelId);
    if (channel) channel.hidden = false;
  }

  /** すべてのチャンネルを一覧に出す(隠しコマンド `teston` 用)。 */
  revealAllChannels(): void {
    for (const channel of this.channels) channel.hidden = false;
  }

  markRead(channelId: string): void {
    const channel = this.channels.find((c) => c.id === channelId);
    if (channel) channel.hasUnread = false;
  }

  get unreadChannelCount(): number {
    return this.channels.filter((c) => c.hasUnread).length;
  }
}
