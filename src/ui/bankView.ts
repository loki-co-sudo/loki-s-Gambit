import { BankManager } from "../missions/bankManager";

function formatGbp(amount: number): string {
  const sign = amount > 0 ? "+" : amount < 0 ? "-" : "";
  return `${sign}£${Math.abs(amount).toLocaleString("en-GB")}`;
}

/** 所持金・入金履歴を表示する銀行アプリ。生活費経済システムの土台。 */
export class BankView {
  constructor(
    private readonly container: HTMLElement,
    private readonly bank: BankManager,
  ) {}

  render(): void {
    this.container.replaceChildren();

    const wrapper = document.createElement("div");
    wrapper.className = "bank-app";

    const header = document.createElement("div");
    header.className = "bank-app-header";
    header.textContent = "口座";
    wrapper.appendChild(header);

    const balanceCard = document.createElement("div");
    balanceCard.className = "bank-balance-card";
    const balanceLabel = document.createElement("span");
    balanceLabel.className = "bank-balance-card__label";
    balanceLabel.textContent = "残高";
    const balanceValue = document.createElement("span");
    balanceValue.className = "bank-balance-card__value";
    balanceValue.textContent = `£${this.bank.balance.toLocaleString("en-GB")}`;
    balanceCard.append(balanceLabel, balanceValue);
    wrapper.appendChild(balanceCard);

    const target = this.bank.livingCostTarget;
    const ratio = Math.min(1, this.bank.balance / target);
    const goalCard = document.createElement("div");
    goalCard.className = "bank-goal-card";
    const goalLabel = document.createElement("span");
    goalLabel.className = "bank-goal-card__label";
    goalLabel.textContent = "生活費ゲート(1ヶ月分)";
    const goalValue = document.createElement("span");
    goalValue.className = "bank-goal-card__value";
    goalValue.textContent = `£${this.bank.balance.toLocaleString("en-GB")} / £${target.toLocaleString("en-GB")}`;
    const goalTrack = document.createElement("div");
    goalTrack.className = "bank-goal-card__track";
    const goalFill = document.createElement("div");
    goalFill.className = `bank-goal-card__fill${ratio >= 1 ? " bank-goal-card__fill--met" : ""}`;
    goalFill.style.width = `${Math.round(ratio * 100)}%`;
    goalTrack.appendChild(goalFill);
    goalCard.append(goalLabel, goalValue, goalTrack);
    wrapper.appendChild(goalCard);

    const listHeader = document.createElement("div");
    listHeader.className = "bank-list-header";
    listHeader.textContent = "入出金履歴";
    wrapper.appendChild(listHeader);

    const list = document.createElement("div");
    list.className = "bank-transaction-list";
    if (this.bank.transactions.length === 0) {
      const empty = document.createElement("div");
      empty.className = "bank-transaction-empty";
      empty.textContent = "まだ入出金はありません。";
      list.appendChild(empty);
    }
    for (const tx of this.bank.transactions) {
      const row = document.createElement("div");
      row.className = "bank-transaction-row";

      const main = document.createElement("span");
      main.className = "bank-transaction-row__main";
      const label = document.createElement("span");
      label.className = "bank-transaction-row__label";
      label.textContent = tx.label;
      const time = document.createElement("span");
      time.className = "bank-transaction-row__time";
      time.textContent = tx.timestamp;
      main.append(label, time);

      const amount = document.createElement("span");
      amount.className = `bank-transaction-row__amount${tx.amount >= 0 ? " bank-transaction-row__amount--in" : " bank-transaction-row__amount--out"}`;
      amount.textContent = formatGbp(tx.amount);

      row.append(main, amount);
      list.appendChild(row);
    }
    wrapper.appendChild(list);

    this.container.appendChild(wrapper);
  }
}
