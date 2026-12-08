function toCents(value) {
  return Math.round(Number(value) * 100);
}

function toAmount(cents) {
  return Number((cents / 100).toFixed(2));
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
  for (const payment of payments) {
    const userId = Number(payment.userId);
    paidByUser.set(
      userId,
      (paidByUser.get(userId) || 0) + toCents(payment.amount),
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

  return {
    totalBazar: toAmount(totalBazarCents),
    totalExpense: toAmount(totalExpenseCents),
    totalMeals,
    mealRate: totalMeals ? toAmount(Math.round(totalCostCents / totalMeals)) : 0,
    members: rows,
  };
}

module.exports = { calculateMonthlyHisab, toCents };
