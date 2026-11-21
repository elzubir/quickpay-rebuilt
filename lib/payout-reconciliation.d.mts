export type PayoutTransactionAmount = {
  type: string;
  amount: number;
  fee: number;
  net: number;
};
export type PayoutTransactionSummary = {
  transactionCount: number;
  totalAmountPence: number;
  totalFeesPence: number;
  totalNetPence: number;
  payoutAmountPence: number;
  differencePence: number;
  complete: boolean;
  matched: boolean;
};
export function summarizePayoutTransactions(
  payoutAmountPence: number,
  transactions: PayoutTransactionAmount[],
  complete: boolean
): PayoutTransactionSummary;
