export interface Transaction {
  label: string;
  /** £(ポンド)。正=入金、負=出金。 */
  amount: number;
  timestamp: string;
}

/**
 * 所持金・入金履歴の土台。生活費経済システム(設計メモ「バイトモード」参照)の
 * 本実装はまだ先だが、まずミッション報酬の入金を見える化するための最小構成。
 */
export class BankManager {
  balance = 0;
  readonly transactions: Transaction[] = [];

  deposit(label: string, amount: number): void {
    this.balance += amount;
    this.transactions.unshift({ label, amount, timestamp: "たった今" });
  }
}
