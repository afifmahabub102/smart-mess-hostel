const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateBazarForecast } = require("./planner");

test("projects remaining monthly spend and meals from month-to-date averages", () => {
  const forecast = calculateBazarForecast({
    totalBazar: "1000.25",
    totalExpense: 200,
    totalMeals: 60,
    daysElapsed: 10,
    daysInMonth: 30,
  });

  assert.equal(forecast.totalCost, 1200.25);
  assert.equal(forecast.daysRemaining, 20);
  assert.equal(forecast.projectedAdditionalCost, 2400.5);
  assert.equal(forecast.projectedTotalCost, 3600.75);
  assert.equal(forecast.projectedTotalMeals, 180);
  assert.equal(forecast.projectedMealRate, 20);
});

test("uses actual totals when the month has ended", () => {
  const forecast = calculateBazarForecast({
    totalBazar: 100,
    totalExpense: 50,
    totalMeals: 10,
    daysElapsed: 30,
    daysInMonth: 30,
  });

  assert.equal(forecast.projectedAdditionalCost, 0);
  assert.equal(forecast.projectedTotalCost, 150);
  assert.equal(forecast.projectedTotalMeals, 10);
  assert.equal(forecast.projectedMealRate, 15);
});

test("returns a zero meal rate when no meals have been recorded", () => {
  const forecast = calculateBazarForecast({
    totalBazar: 100,
    totalExpense: 0,
    totalMeals: 0,
    daysElapsed: 1,
    daysInMonth: 31,
  });

  assert.equal(forecast.projectedMealRate, 0);
  assert.equal(forecast.projectedTotalMeals, 0);
});

test("rejects invalid forecast day counts", () => {
  assert.throws(
    () =>
      calculateBazarForecast({
        totalBazar: 0,
        totalExpense: 0,
        totalMeals: 0,
        daysElapsed: 0,
        daysInMonth: 31,
      }),
    { status: 400, message: "Forecast inputs are invalid" },
  );
});
