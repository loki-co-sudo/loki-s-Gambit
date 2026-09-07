import { ChatChannel, ChatManager } from "../missions/chatManager";

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
}

/** 業務用チャットアプリ(Teams風)。MAIL/TERMINALに次ぐ第3のストーリー提示面。 */
export class ChatView {
  private selectedId: string | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly chat: ChatManager,
    /** 会話 step を1拍進めたあとに呼ばれる(オートセーブのスケジュール用)。 */
    private readonly onSequenceAdvanced: () => void = () => {},
  ) {}

  render(): void {
    this.container.replaceChildren();
    if (this.selectedId) {
      this.container.appendChild(this.buildDetail(this.selectedId));
      // 会話ビューは常に最新の発言が見えるよう末尾へスクロールする。
      this.container.scrollTop = this.container.scrollHeight;
    } else {
      this.container.appendChild(this.buildList());
    }
  }

  private buildList(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "chat-app";

    const header = document.createElement("div");
    header.className = "chat-app-header";
    const unread = this.chat.unreadChannelCount;
    header.textContent = unread > 0 ? `チャンネル (${unread})` : "チャンネル";
    wrapper.appendChild(header);

    const list = document.createElement("div");
    list.className = "chat-channel-list";
    // `hidden` チャンネル(初回接触前の Nadia / Owen)は一覧に出さない(トーン調整パス 2026-09-07)。
    for (const channel of this.chat.channels.filter((c) => !c.hidden)) {
      list.appendChild(this.buildChannelRow(channel));
    }
    wrapper.appendChild(list);

    return wrapper;
  }

  private buildChannelRow(channel: ChatChannel): HTMLElement {
    const last = channel.messages[channel.messages.length - 1];

    const item = document.createElement("button");
    item.type = "button";
    item.className = `chat-row${channel.hasUnread ? " chat-row--unread" : ""}`;

    const avatar = document.createElement("span");
    avatar.className = "chat-avatar";
    avatar.textContent = initialOf(channel.fromName);
    item.appendChild(avatar);

    const main = document.createElement("span");
    main.className = "chat-row__main";

    const topLine = document.createElement("span");
    topLine.className = "chat-row__top";
    const name = document.createElement("span");
    name.className = "chat-row__name";
    name.textContent = channel.name;
    const time = document.createElement("span");
    time.className = "chat-row__time";
    time.textContent = last?.timestamp ?? "";
    topLine.append(name, time);

    const preview = document.createElement("span");
    preview.className = "chat-row__preview";
    preview.textContent = last ? `${last.fromName}: ${last.text}` : "";

    main.append(topLine, preview);
    item.appendChild(main);

    item.addEventListener("click", () => {
      this.selectedId = channel.id;
      this.chat.markRead(channel.id);
      this.render();
    });

    return item;
  }

  private buildDetail(channelId: string): HTMLElement {
    const channel = this.chat.channels.find((c) => c.id === channelId);
    if (!channel) {
      this.selectedId = null;
      return this.buildList();
    }

    const wrapper = document.createElement("div");
    wrapper.className = "chat-app";

    const toolbar = document.createElement("div");
    toolbar.className = "chat-toolbar";
    const back = document.createElement("button");
    back.type = "button";
    back.className = "chat-back";
    back.textContent = "← チャンネル一覧";
    back.addEventListener("click", () => {
      this.selectedId = null;
      this.render();
    });
    const title = document.createElement("span");
    title.className = "chat-toolbar__title";
    title.textContent = channel.name;
    toolbar.append(back, title);
    wrapper.appendChild(toolbar);

    const canAdvance = this.chat.hasAdvanceableSequence(channel.id);

    const messages = document.createElement("div");
    messages.className = `chat-messages${canAdvance ? " chat-messages--advanceable" : ""}`;
    for (const message of channel.messages) {
      const isSelf = message.fromName === "自分";
      const row = document.createElement("div");
      row.className = `chat-message${isSelf ? " chat-message--self" : ""}`;

      const avatar = document.createElement("span");
      avatar.className = "chat-avatar";
      avatar.textContent = initialOf(message.fromName);
      row.appendChild(avatar);

      const bubbleWrap = document.createElement("span");
      bubbleWrap.className = "chat-message__wrap";

      const meta = document.createElement("span");
      meta.className = "chat-message__meta";
      const sender = document.createElement("span");
      sender.className = "chat-message__sender";
      sender.textContent = message.fromName;
      const time = document.createElement("span");
      time.className = "chat-message__time";
      time.textContent = message.timestamp;
      meta.append(sender, time);

      const bubble = document.createElement("span");
      bubble.className = "chat-message__bubble";
      bubble.textContent = message.text;

      bubbleWrap.append(meta, bubble);
      row.appendChild(bubbleWrap);
      messages.appendChild(row);
    }

    // 未表示の会話 step が残っている間は、会話欄(余白含む)のタップで次の1拍を出す。
    // ボタン(選択肢・戻る)を押したクリックが誤って進行しないよう closest("button") で弾く。
    if (canAdvance) {
      messages.addEventListener("click", (e) => {
        if ((e.target as Element)?.closest("button")) return;
        this.chat.advanceSequence(channel.id);
        this.render();
        this.onSequenceAdvanced();
      });
    }

    wrapper.appendChild(messages);

    // 未回答の選択プロンプトがあれば、会話の続きとして選択肢ボタンを出す
    // (「Major Choice」等のラベルは付けない。ただの返信候補として自然に見せる)。
    if (channel.pendingChoice) {
      const choiceBox = document.createElement("div");
      choiceBox.className = "chat-choice";
      for (const option of channel.pendingChoice.options) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chat-choice__option";
        btn.textContent = option.label;
        btn.addEventListener("click", () => {
          this.chat.resolveChoice(channel.id, option.key);
          this.render();
        });
        choiceBox.appendChild(btn);
      }
      wrapper.appendChild(choiceBox);
    }

    return wrapper;
  }
}
