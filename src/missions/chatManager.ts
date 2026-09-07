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
  /** 未回答の選択プロンプト。回答すると undefined に戻る(= 一度きり)。save/restore 対象。 */
  pendingChoice?: ChatChoicePrompt;
}

/**
 * CHAT 詳細画面に出す選択肢(汎用・最小限)。相手の問いかけは通常メッセージとして先に積み、
 * このプロンプトはその返事だけを担う。Relationship / Action Choice の体系は今回作らない
 * (2026-09-07新設。まずは Jack の「仕事が片付いたら」の1箇所で使う)。
 */
export interface ChatChoiceOption {
  /** 選択後に残る値。GameState 側のキーと一致させる。 */
  key: string;
  /** ボタン表示 = プレイヤー自身の発言としてそのまま CHAT に残る文言。 */
  label: string;
}

export interface ChatChoicePrompt {
  /** どの会話の選択かを識別する任意の id(将来別会話でも使えるように)。 */
  id: string;
  options: ChatChoiceOption[];
}

export const JACK_LATER: readonly string[] = [
  "こないだの £30、まだだからな。",
  "今夜暇なら飲む?",
  "充電器たぶんお前んち。黒いやつ。",
  "これ見て。意味分からんけどちょっと好き。",
];

/**
 * Ch6・m15-privilege-ii 正式完了後に一度だけ発火する Jack との日常 CHAT(確定稿)。
 * 文面はこの定数を正とし、書き足さない。
 */
export const JACK_AFTER_WORK = {
  choiceId: "jack-after-work",
  /** 選択プロンプトの前に順番に積む発言。 */
  intro: [
    { from: "jack", text: "まだ仕事してんの" },
    { from: "self", text: "してる" },
    { from: "jack", text: "全部片付いたら何したい" },
  ],
  options: [
    { key: "pub", label: "飲みに行く" },
    { key: "coast", label: "海でも見に行く" },
    { key: "sleep", label: "寝る" },
  ],
  /** 選択キーごとの Jack の返信。 */
  replies: {
    pub: "それ今でもできるだろ",
    coast: "急だな",
    sleep: "それは今やれ",
  },
  /** どの選択でも続けて届く共通の返信。 */
  commonReply: "まあ終わったら連絡しろ",
} as const;

/**
 * 旧Ch1定義にだけ残る「主人公の異常な熟練」を先回りして示す旧Tier0文言。
 * missionManager.ts 側を小分けへ移すまでの互換境界として、表示時にだけ現在のMaya像へ寄せる。
 * Trueの伏線は「主人公が妙に有能」とNPCに指摘させず、プレイヤー自身も普通に世界を信じられる方を優先する。
 */
const LEGACY_DIALOGUE_OVERRIDES = new Map<string, string>([
  [
    "IP、確認しました。ありがとうございます。……初仕事って聞いていたんですが、この速さはちょっと意外でした。前にも似たような調査を?",
    "IP、確認しました。ありがとうございます。こちらでも記録に反映します。",
  ],
]);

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

  private choiceListener: ((channelId: string, choiceId: string, key: string) => void) | null = null;

  addMessage(channelId: string, text: string, fromName?: string): void {
    const channel = this.channels.find((c) => c.id === channelId);
    if (!channel) return;
    const visibleText = LEGACY_DIALOGUE_OVERRIDES.get(text) ?? text;
    channel.messages.push({ fromName: fromName ?? channel.fromName, text: visibleText, timestamp: "たった今" });
    channel.hasUnread = true;
    channel.hidden = false;
  }

  /** プレイヤー自身の発言を1行足す(相手からの連絡ではないので未読は立てない)。 */
  addSelfMessage(channelId: string, text: string): void {
    const channel = this.channels.find((c) => c.id === channelId);
    if (!channel) return;
    channel.messages.push({ fromName: "自分", text, timestamp: "たった今" });
  }

  /** 選択回答時のコールバックを1つ登録する(main.ts が会話ごとの副作用を配線する)。 */
  onChoiceResolved(fn: (channelId: string, choiceId: string, key: string) => void): void {
    this.choiceListener = fn;
  }

  /** チャンネルに未回答の選択プロンプトを立てる。相手の問いかけ自体は先に addMessage しておくこと。 */
  setChoicePrompt(channelId: string, prompt: ChatChoicePrompt): void {
    const channel = this.channels.find((c) => c.id === channelId);
    if (channel) channel.pendingChoice = prompt;
  }

  /**
   * 選択を確定する。プレイヤーの発言(選択ラベル)を足し、プロンプトを消し(= 再選択不可)、
   * 登録済みコールバックへ通知する。プロンプトが無い / キーが不正なら何もしない。
   */
  resolveChoice(channelId: string, key: string): void {
    const channel = this.channels.find((c) => c.id === channelId);
    const prompt = channel?.pendingChoice;
    if (!channel || !prompt) return;
    const option = prompt.options.find((o) => o.key === key);
    if (!option) return;
    channel.pendingChoice = undefined;
    this.addSelfMessage(channelId, option.label);
    this.choiceListener?.(channelId, prompt.id, key);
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
      pendingChoice: c.pendingChoice
        ? { id: c.pendingChoice.id, options: c.pendingChoice.options.map((o) => ({ ...o })) }
        : null,
    }));
  }

  /** セーブから復元する。**`addMessage` / `resolveChoice` を経由せず直接代入**するため、CHAT の
   *  新着トースト・選択コールバック等の副作用は再生されない = restore-safe。セーブに無いチャンネル
   *  (コンテンツ追加分)は据え置く。未回答の選択プロンプトはデータとしてそのまま戻す(再発火しない)。 */
  restore(snaps: ChatChannelSnapshot[]): void {
    const byId = new Map(snaps.map((s) => [s.id, s]));
    for (const c of this.channels) {
      const s = byId.get(c.id);
      if (!s) continue;
      c.messages.length = 0;
      c.messages.push(...s.messages.map((m) => ({ ...m })));
      c.hasUnread = s.hasUnread;
      c.hidden = s.hidden;
      c.pendingChoice = s.pendingChoice
        ? { id: s.pendingChoice.id, options: s.pendingChoice.options.map((o) => ({ ...o })) }
        : undefined;
    }
  }
}

export interface ChatChannelSnapshot {
  id: string;
  messages: ChatMessage[];
  hasUnread: boolean;
  hidden: boolean;
  /** 未回答の選択プロンプト(あれば)。無ければ null。 */
  pendingChoice?: ChatChoicePrompt | null;
}
