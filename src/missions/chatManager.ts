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
      messages: [{ fromName: "Maya Whitmore", text: "はじめまして。ARGUS の Maya Whitmore です。明日の件、メールを送ってあります。連絡はこちらでも大丈夫です。", timestamp: "07/09 17:00" }],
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
    { id: "security-team", name: "# security-team", fromName: "社内セキュリティチーム", messages: [], hasUnread: false, hidden: true },
    { id: "nadia", name: "Nadia Clarke", fromName: "Nadia Clarke", messages: [], hasUnread: false, hidden: true },
    { id: "owen", name: "Owen Shaw", fromName: "Owen Shaw", messages: [], hasUnread: false, hidden: true },
    {
      // 表向きは小規模な IT/security intermediary。旧 mission id との互換のため channel id は維持する。
      // 「犯罪ルートの人物」として先出しせず、最初の案件連絡で初めて一覧へ現れる。
      id: "gig-broker",
      name: "Gareth Vane",
      fromName: "Gareth Vane",
      messages: [],
      hasUnread: false,
      hidden: true,
    },
  ];

  addMessage(channelId: string, text: string, fromName?: string): void {
    const channel = this.channels.find((c) => c.id === channelId);
    if (!channel) return;
    channel.messages.push({ fromName: fromName ?? channel.fromName, text, timestamp: "たった今" });
    channel.hasUnread = true;
    channel.hidden = false;
  }

  revealChannel(channelId: string): void {
    const channel = this.channels.find((c) => c.id === channelId);
    if (channel) channel.hidden = false;
  }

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

  /** セーブ用にチャンネルごとのメッセージ全体と未読 / 非表示フラグを書き出す(`docs/15` item 11)。
   *  シード会話を含めて丸ごと保存し、復元時に丸ごと置き換える(重複しない)。 */
  snapshot(): ChatChannelSnapshot[] {
    return this.channels.map((c) => ({
      id: c.id,
      messages: c.messages.map((m) => ({ ...m })),
      hasUnread: c.hasUnread,
      hidden: c.hidden ?? false,
    }));
  }

  /** セーブから復元する。**`addMessage` を経由せず直接代入**するため、CHAT の新着トースト等の
   *  副作用は再生されない = restore-safe。セーブに無いチャンネル(コンテンツ追加分)は据え置く。 */
  restore(snaps: ChatChannelSnapshot[]): void {
    const byId = new Map(snaps.map((s) => [s.id, s]));
    for (const c of this.channels) {
      const s = byId.get(c.id);
      if (!s) continue;
      c.messages.length = 0;
      c.messages.push(...s.messages.map((m) => ({ ...m })));
      c.hasUnread = s.hasUnread;
      c.hidden = s.hidden;
    }
  }
}

export interface ChatChannelSnapshot {
  id: string;
  messages: ChatMessage[];
  hasUnread: boolean;
  hidden: boolean;
}
