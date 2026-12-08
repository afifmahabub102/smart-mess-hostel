const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateMonthlyHisab } = require("./hisab");

const calculate = (overrides = {}) =>
  calculateMonthlyHisab({
    from: "2026-11-01",
    to: "2026-12-01",
    today: "2026-12-01",
    members: [
      { userId: 1, name: "A", joinedDate: "2026-11-01" },
      { userId: 2, name: "B", joinedDate: "2026-11-01" },
    ],
    meals: [],
    bazarEntries: [],
    expenses: [],
    payments: [],
    ...overrides,
  });

test("counts the default two meals per joined member-day", () => {
  const result = calculate({
    to: "2026-11-03",
    today: "2026-11-03",
  });

  assert.equal(result.totalMeals, 8);
  assert.deepEqual(
    result.members.map(({ meals }) => meals),
    [4, 4],
  );
});

test("credits purchase payers and confirmed payments in member balances", () => {
  const result = calculate({
    to: "2026-11-02",
    today: "2026-11-02",
    meals: [
      {
        userId: 1,
        date: "2026-11-01",
        breakfast: 1,
        lunch: 1,
        dinner: 0,
      },
    ],
    bazarEntries: [{ userId: 1, amount: 10 }],
    expenses: [{ userId: 2, amount: 2 }],
    payments: [{ userId: 2, amount: 1 }],
  });

  assert.equal(result.totalMeals, 4);
  assert.equal(result.totalBazar, 10);
  assert.equal(result.totalExpense, 2);
  assert.equal(result.members[0].cost + result.members[1].cost, 12);
  assert.equal(result.members[0].paid, 10);
  assert.equal(result.members[1].paid, 3);
  assert.equal(result.members[0].balance + result.members[1].balance, -1);
});

test("allocates rounded cents so member costs equal the monthly total", () => {
  const result = calculate({
    to: "2026-11-02",
    today: "2026-11-02",
    bazarEntries: [{ userId: 1, amount: 1 }],
  });

  assert.equal(result.totalMeals, 4);
  assert.equal(result.members[0].cost + result.members[1].cost, 1);
  assert.equal(result.mealRate, 0.25);
});

test("does not apply default meals to members without active membership", () => {
  const result = calculate({
    to: "2026-11-03",
    today: "2026-11-03",
    members: [
      { userId: 9, name: "Former member", joinedDate: "2026-11-01", countDefaults: false },
    ],
    meals: [
      {
        userId: 9,
        date: "2026-11-01",
        breakfast: 1,
        lunch: 0,
        dinner: 0,
      },
    ],
  });

  assert.equal(result.totalMeals, 1);
});
