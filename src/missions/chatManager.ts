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
      id: "jack",
      name: "Jack Mercer",
      fromName: "Jack Mercer",
      messages: [
        {
          fromName: "Jack Mercer",
          text: "おい、寝坊してないだろうな。今日から新しい仕事なんだろ。",
          timestamp: "07/10 07:38",
        },
        {
          fromName: "Jack Mercer",
          text: "あと、こないだ立て替えた £30 の件、まだ忘れてないからな。",
          timestamp: "07/10 07:39",
        },
        {
          fromName: "Jack Mercer",
          text: "まあいい。落ち着いたら飲みに行くか。",
          timestamp: "07/10 07:39",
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
      // Nadia Clarke(Shadow Net の information broker / fixer)。
      // `docs/14_Character_Bible/05_Nadia_Clarke.md`。Chapter 3 の C01 NADIA / M09 SHADOW
      // CONTACT(`shadow-contact` ミッション)の依頼者。旧「差出人不明 / handler@shadow-net」を
      // 差し替えた(Phase 5 Step 5 unit 5)。初回接触前からチャンネル一覧に名前が出るのは
      // 差し替え前(差出人不明)と同じ挙動。
      id: "nadia",
      name: "Nadia Clarke",
      fromName: "Nadia Clarke",
      messages: [],
      hasUnread: false,
    },
    {
      // Owen Shaw(ロンドン警視庁サイバー犯罪捜査班)。`docs/14_Character_Bible/04_Detective_Owen_Shaw.md`。
      // Chapter 4 の C02 OWEN SHAW(`c02-owen-shaw`)で初登場(Phase 5 Step 5 unit 8)。
      // Nadia と同様、初回接触前からチャンネル一覧に名前が出る(空チャンネルも常時描画のため)。
      // 捜査官の名前は broker より spoiler 性が強いので、接触前ゲーティングは今後の小 unit 候補。
      id: "owen",
      name: "Owen Shaw",
      fromName: "Owen Shaw",
      messages: [],
      hasUnread: false,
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
