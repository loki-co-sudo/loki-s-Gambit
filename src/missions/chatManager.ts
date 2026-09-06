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
  /** true の間は CHAT 一覧に出さない。相手から最初の連絡が来た時点で addMessage() が解除する。 */
  hidden?: boolean;
}

/**
 * Jack の日常メッセージのプール。正式 Opening の後、本編の合間に1〜2通ずつ足す想定。
 * 物語の進行や主人公の能力とは無関係な、Jack 自身の生活から出てくる連絡を優先する。
 */
export const JACK_LATER: readonly string[] = [
  "こないだの £30、まだだからな。",
  "今夜暇なら飲む?",
  "充電器たぶんお前んち。黒いやつ。",
  "これ見て。意味分からんけどちょっと好き。",
];

export class ChatManager {
  readonly channels: ChatChannel[] = [
    {
      id: "maya",
      name: "Maya Whitmore",
      fromName: "Maya Whitmore",
      messages: [
        {
          fromName: "Maya Whitmore",
          text: "はじめまして。ARGUS の Maya Whitmore です。明日の件、メールを送ってあります。連絡はこちらでも大丈夫です。",
          timestamp: "07/09 17:00",
        },
      ],
      hasUnread: false,
    },
    {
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
      // 組織チャンネルも「ゲームに必要だから最初からある」状態にしない。
      // 最初に実際の連絡が届いた時点で一覧へ現れる。
      id: "security-team",
      name: "# security-team",
      fromName: "社内セキュリティチーム",
      messages: [],
      hasUnread: false,
      hidden: true,
    },
    {
      id: "nadia",
      name: "Nadia Clarke",
      fromName: "Nadia Clarke",
      messages: [],
      hasUnread: false,
      hidden: true,
    },
    {
      id: "owen",
      name: "Owen Shaw",
      fromName: "Owen Shaw",
      messages: [],
      hasUnread: false,
      hidden: true,
    },
    {
      // Gareth chain 正式実装までIDは互換維持。旧仲介チャンネルも初回連絡前には見せない。
      id: "gig-broker",
      name: "Meridian Research (仲介)",
      fromName: "メリディアン・リサーチ",
      messages: [],
      hasUnread: false,
      hidden: true,
    },
  ];

  /** 指定チャンネルにNPCからのメッセージを追加し、未読状態にする。 */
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

  /** チャンネルを CHAT 一覧に出す(テストモード / 復元用)。 */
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
    return this.channels.filter((c) => c.hasUnread && !c.hidden).length;
  }
}
