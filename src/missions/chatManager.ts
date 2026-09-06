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
}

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
          text: "Maya です。連絡はこのチャンネルで。急ぎでなければメールの方に依頼を送ります。",
          timestamp: "07/13 09:00",
        },
      ],
      hasUnread: false,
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
      id: "shadow-net",
      name: "差出人不明",
      fromName: "差出人不明",
      messages: [],
      hasUnread: false,
    },
    {
      // バイト連鎖ミッション(裏バイト)の依頼者ブローカーとの単発ギグ用チャンネル。
      // メインの社内セキュリティ/shadow-netとは体裁を分け、「単発の仲介業者」の見た目にする
      // (design memo「バイト連鎖ミッションの段階設計」参照)。
      id: "gig-broker",
      name: "Meridian Research (仲介)",
      fromName: "メリディアン・リサーチ",
      messages: [],
      hasUnread: false,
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
  }

  markRead(channelId: string): void {
    const channel = this.channels.find((c) => c.id === channelId);
    if (channel) channel.hasUnread = false;
  }

  get unreadChannelCount(): number {
    return this.channels.filter((c) => c.hasUnread).length;
  }
}
