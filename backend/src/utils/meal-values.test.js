const test = require("node:test");
const assert = require("node:assert/strict");
const { getShownMeal } = require("./meal-values");

test("uses the displayed default meal values when no meal row exists", () => {
  assert.equal(getShownMeal("breakfast", null), 0);
  assert.equal(getShownMeal("lunch", null), 1);
  assert.equal(getShownMeal("dinner", null), 1);
});

test("uses saved meal values, including database string zero", () => {
  assert.equal(
    getShownMeal("lunch", { breakfast: 1, lunch: "0", dinner: 1 }),
    0,
  );
  assert.equal(
    getShownMeal("dinner", { breakfast: 1, lunch: "0", dinner: 1 }),
    1,
  );
});
