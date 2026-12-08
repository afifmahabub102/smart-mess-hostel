function toCents(value) {
  return Math.round(Number(value) * 100);
}

function toAmount(cents) {
  return Number((cents / 100).toFixed(2));
}

function allocateConfirmedPayment(members, userId, amount) {
  const paymentCents = toCents(amount);
  const payerId = Number(userId);
  if (!Number.isInteger(paymentCents) || paymentCents <= 0) {
    const error = new Error("Payment amount must be positive");
    error.status = 400;
    throw error;
  }

  const balances = members.map((member) => ({
    member,
    userId: Number(member.userId),
    balanceCents: toCents(member.balance),
  }));
  if (balances.reduce((sum, row) => sum + row.balanceCents, 0) !== 0) {
    const error = new Error("Member balances are not balanced");
    error.status = 409;
    throw error;
  }

  const payer = balances.find((row) => row.userId === payerId);
  if (!payer || payer.balanceCents <= 0 || paymentCents > payer.balanceCents) {
    const error = new Error("Payment cannot exceed the member's amount due");
    error.status = 409;
    throw error;
  }

  const creditors = balances
    .filter((row) => row.userId !== payerId && row.balanceCents < 0)
    .map((row) => ({
      ...row,
      creditCents: -row.balanceCents,
    }));
  const totalCreditCents = creditors.reduce(
    (sum, row) => sum + row.creditCents,
    0,
  );
  const allocations = creditors.map((row) => {
    const numerator = BigInt(paymentCents) * BigInt(row.creditCents);
    const divisor = BigInt(totalCreditCents);
    return {
      ...row,
      cents: Number(numerator / divisor),
      remainder: numerator % divisor,
    };
  });
  const remaining =
    paymentCents - allocations.reduce((sum, row) => sum + row.cents, 0);

  allocations
    .slice()
    .sort((a, b) =>
      a.remainder === b.remainder
        ? a.userId - b.userId
        : a.remainder > b.remainder
          ? -1
          : 1,
    )
    .slice(0, remaining)
    .forEach((row) => {
      allocations.find((allocation) => allocation.userId === row.userId).cents += 1;
    });

  payer.member.paid = toAmount(toCents(payer.member.paid) + paymentCents);
  payer.member.balance = toAmount(payer.balanceCents - paymentCents);
  return allocations
    .filter((row) => row.cents > 0)
    .map((row) => {
      row.member.balance = toAmount(row.balanceCents + row.cents);
      return { userId: row.userId, amount: toAmount(row.cents) };
    });
}

function nextDate(date) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86400000)
    .toISOString()
    .slice(0, 10);
}

function allocateCosts(totalCents, members, totalMeals) {
  if (!totalMeals) return members.map(() => 0);

  const allocations = members.map((member, index) => {
    const numerator = totalCents * member.meals;
    return {
      index,
      cents: Math.floor(numerator / totalMeals),
      remainder: numerator % totalMeals,
      userId: Number(member.userId),
    };
  });
  let remaining = totalCents - allocations.reduce((sum, row) => sum + row.cents, 0);

  allocations
    .slice()
    .sort((a, b) => b.remainder - a.remainder || a.userId - b.userId)
    .slice(0, remaining)
    .forEach((row) => {
      allocations[row.index].cents += 1;
    });

  return allocations.map((row) => row.cents);
}

function calculateMonthlyHisab({
  from,
  to,
  today,
  members,
  meals,
  bazarEntries,
  expenses,
  payments,
}) {
  const memberById = new Map(
    members.map((member) => [
      Number(member.userId),
      {
        ...member,
        userId: Number(member.userId),
        countDefaults: member.countDefaults !== false,
        meals: 0,
      },
    ]),
  );
  const mealByDate = new Map(
    meals.map((meal) => [`${Number(meal.userId)}|${meal.date}`, meal]),
  );

  for (const member of memberById.values()) {
    const end = today < to ? nextDate(today) : to;
    if (member.countDefaults === false) {
      for (const meal of meals) {
        if (
          Number(meal.userId) === member.userId &&
          meal.date >= from &&
          meal.date < end
        ) {
          member.meals +=
            Number(!!Number(meal.breakfast)) +
            Number(!!Number(meal.lunch)) +
            Number(!!Number(meal.dinner));
        }
      }
      continue;
    }

    let date = member.joinedDate > from ? member.joinedDate : from;
    while (date < end) {
      const saved = mealByDate.get(`${member.userId}|${date}`);
      member.meals += saved
        ? Number(!!Number(saved.breakfast)) +
          Number(!!Number(saved.lunch)) +
          Number(!!Number(saved.dinner))
        : 2;
      date = nextDate(date);
    }
  }

  const totalBazarCents = bazarEntries.reduce(
    (sum, entry) => sum + toCents(entry.amount),
    0,
  );
  const totalExpenseCents = expenses.reduce(
    (sum, expense) => sum + toCents(expense.amount),
    0,
  );
  const totalCostCents = totalBazarCents + totalExpenseCents;
  const totalMeals = [...memberById.values()].reduce(
    (sum, member) => sum + member.meals,
    0,
  );
  const costAllocations = allocateCosts(
    totalCostCents,
    [...memberById.values()],
    totalMeals,
  );

  const paidByUser = new Map();
  for (const entry of bazarEntries) {
    const userId = Number(entry.userId);
    paidByUser.set(
      userId,
      (paidByUser.get(userId) || 0) + toCents(entry.amount),
    );
  }
  for (const expense of expenses) {
    const userId = Number(expense.userId);
    paidByUser.set(
      userId,
      (paidByUser.get(userId) || 0) + toCents(expense.amount),
    );
  }
  const rows = [...memberById.values()].map((member, index) => {
    const costCents = costAllocations[index];
    const paidCents = paidByUser.get(member.userId) || 0;
    return {
      userId: member.userId,
      name: member.name,
      meals: member.meals,
      cost: toAmount(costCents),
      paid: toAmount(paidCents),
      balance: toAmount(costCents - paidCents),
    };
  });

  for (const payment of payments) {
    allocateConfirmedPayment(rows, payment.userId, payment.amount);
  }

  return {
    totalBazar: toAmount(totalBazarCents),
    totalExpense: toAmount(totalExpenseCents),
    totalMeals,
    mealRate: totalMeals ? toAmount(Math.round(totalCostCents / totalMeals)) : 0,
    members: rows,
  };
}

module.exports = {
  allocateConfirmedPayment,
  calculateMonthlyHisab,
  toAmount,
  toCents,
};
