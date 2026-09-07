export interface Transaction {
  label: string;
  /** £(ポンド)。正=入金、負=出金。 */
  amount: number;
  timestamp: string;
}

/**
 * 所持金・入金履歴の土台。生活費経済システム(design memo「バイトモード」参照)の
 * 本格実装(未達時のペナルティ・メインシナリオのゲーティング等)はまだ先だが、
 * 「1ヶ月分の生活費」という目標額を可視化し、経済的圧力を"見える化"するところまでは
 * 実装する(2026-07-28、advisor指摘: フル経済システムなしでも圧力は legible にできる)。
 */
export class BankManager {
  balance = 0;
  readonly transactions: Transaction[] = [];

  /** 「1ヶ月分の生活費」の目標額(£)。design memo「バイトモード」92行目の生活費ゲート構想の
   *  可視化用。値そのものはまだ要煮詰め(design memo145行目)だが、本編ミッションだけでは
   *  やや届かず、裏バイトに手を伸ばすと段階3〜4あたりで達成できる額として仮置きしている。 */
  readonly livingCostTarget = 3000;

  deposit(label: string, amount: number): void {
    this.balance += amount;
    this.transactions.unshift({ label, amount, timestamp: "たった今" });
  }

  /** セーブ用の状態(`docs/15` item 11)。 */
  snapshot(): BankSnapshot {
    return { balance: this.balance, transactions: this.transactions.map((t) => ({ ...t })) };
  }

  /** セーブから復元する。副作用(通知等)は無いので restore-safe。 */
  restore(snap: BankSnapshot): void {
    this.balance = snap.balance;
    this.transactions.length = 0;
    this.transactions.push(...snap.transactions.map((t) => ({ ...t })));
  }
}

export interface BankSnapshot {
  balance: number;
  transactions: Transaction[];
}
