function toCents(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    const error = new Error("Recorded costs must be non-negative amounts");
    error.status = 400;
    throw error;
  }
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents)) {
    const error = new Error("Recorded cost is outside the supported range");
    error.status = 400;
    throw error;
  }
  return cents;
}

function calculateBazarForecast({
  totalBazar,
  totalExpense,
  totalMeals,
  daysElapsed,
  daysInMonth,
}) {
  if (
    !Number.isInteger(totalMeals) ||
    totalMeals < 0 ||
    !Number.isInteger(daysElapsed) ||
    !Number.isInteger(daysInMonth) ||
    daysElapsed < 1 ||
    daysElapsed > daysInMonth
  ) {
    const error = new Error("Forecast inputs are invalid");
    error.status = 400;
    throw error;
  }

  const totalBazarCents = toCents(totalBazar);
  const totalExpenseCents = toCents(totalExpense);
  const spentCents = totalBazarCents + totalExpenseCents;
  const daysRemaining = daysInMonth - daysElapsed;
  const projectedAdditionalCostCents = Math.round(
    (spentCents * daysRemaining) / daysElapsed,
  );
  const projectedAdditionalMeals = Math.round(
    (totalMeals * daysRemaining) / daysElapsed,
  );
  const projectedCostCents = spentCents + projectedAdditionalCostCents;
  const projectedMeals = totalMeals + projectedAdditionalMeals;

  return {
    totalBazar: totalBazarCents / 100,
    totalExpense: totalExpenseCents / 100,
    totalCost: spentCents / 100,
    totalMeals,
    daysElapsed,
    daysRemaining,
    averageDailyCost: Math.round(spentCents / daysElapsed) / 100,
    projectedAdditionalCost: projectedAdditionalCostCents / 100,
    projectedTotalCost: projectedCostCents / 100,
    projectedTotalMeals: projectedMeals,
    projectedMealRate: projectedMeals
      ? Math.round(projectedCostCents / projectedMeals) / 100
      : 0,
  };
}

module.exports = { calculateBazarForecast };
