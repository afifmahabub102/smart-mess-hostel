const DEFAULT_MEALS = Object.freeze({
  breakfast: false,
  lunch: true,
  dinner: true,
});

function getShownMeal(meal, savedMeal) {
  const value = savedMeal ? savedMeal[meal] : DEFAULT_MEALS[meal];
  return Number(Boolean(Number(value)));
}

module.exports = { DEFAULT_MEALS, getShownMeal };
