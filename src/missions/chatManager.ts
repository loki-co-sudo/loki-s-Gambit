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
