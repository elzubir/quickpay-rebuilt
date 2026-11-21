export function summarizePayoutTransactions(payoutAmountPence, transactions, complete) {
  if (!Number.isSafeInteger(payoutAmountPence) || payoutAmountPence < 0 || !Array.isArray(transactions)) {
    throw new RangeError("A valid payout amount and transaction list are required.");
  }

  const contributing = transactions.filter(item => item && item.type !== "payout");
  let totalAmountPence = 0;
  let totalFeesPence = 0;
  let totalNetPence = 0;
  for (const item of contributing) {
    if (!Number.isSafeInteger(item.amount) || !Number.isSafeInteger(item.fee) || !Number.isSafeInteger(item.net)) {
      throw new RangeError("Payout balance transaction amounts must be integer minor units.");
    }
    totalAmountPence += item.amount;
    totalFeesPence += item.fee;
    totalNetPence += item.net;
  }

  const differencePence = totalNetPence - payoutAmountPence;
  return {
    transactionCount: contributing.length,
    totalAmountPence,
    totalFeesPence,
    totalNetPence,
    payoutAmountPence,
    differencePence,
    complete: complete === true,
    matched: complete === true && differencePence === 0
  };
}
