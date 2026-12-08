function toCents(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    const error = new Error("Member balances must be valid amounts");
    error.status = 409;
    throw error;
  }
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents)) {
    const error = new Error("Member balance is outside the supported range");
    error.status = 409;
    throw error;
  }
  return cents;
}

function createSettlements(members) {
  const balances = members.map((member) => ({
    userId: Number(member.userId),
    cents: toCents(member.balance),
  }));
  const totalCents = balances.reduce((sum, member) => sum + member.cents, 0);

  if (!Number.isSafeInteger(totalCents) || totalCents !== 0) {
    const error = new Error("Member balances are not balanced");
    error.status = 409;
    throw error;
  }

  const debtors = balances
    .filter((member) => member.cents > 0)
    .sort((a, b) => b.cents - a.cents || a.userId - b.userId);
  const creditors = balances
    .filter((member) => member.cents < 0)
    .map((member) => ({ ...member, cents: -member.cents }))
    .sort((a, b) => b.cents - a.cents || a.userId - b.userId);

  const settlements = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const cents = Math.min(debtor.cents, creditor.cents);

    settlements.push({
      fromUser: debtor.userId,
      toUser: creditor.userId,
      amount: Number((cents / 100).toFixed(2)),
    });
    debtor.cents -= cents;
    creditor.cents -= cents;

    if (debtor.cents === 0) debtorIndex += 1;
    if (creditor.cents === 0) creditorIndex += 1;
  }

  return settlements;
}

module.exports = { createSettlements };
