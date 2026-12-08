const test = require("node:test");
const assert = require("node:assert/strict");
const {
  allocateConfirmedPayment,
  calculateMonthlyHisab,
} = require("./hisab");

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

test("credits purchase payers and allocates confirmed payments to creditors", () => {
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
  assert.equal(result.members[0].balance + result.members[1].balance, 0);
});

test("allocates a confirmed payment proportionally in exact cents", () => {
  const result = calculate({
    to: "2026-11-02",
    today: "2026-11-02",
    members: [
      { userId: 1, name: "Payer", joinedDate: "2026-11-01" },
      { userId: 2, name: "Creditor A", joinedDate: "2026-11-01" },
      { userId: 3, name: "Creditor B", joinedDate: "2026-11-01" },
    ],
    bazarEntries: [{ userId: 2, amount: 7 }, { userId: 3, amount: 5 }],
    payments: [{ userId: 1, amount: 3 }],
  });

  assert.deepEqual(
    result.members.map(({ balance }) => balance),
    [1, -0.75, -0.25],
  );
  assert.equal(
    result.members.reduce((sum, member) => sum + member.balance, 0),
    0,
  );
});

test("rejects confirmed payments above the member's due", () => {
  assert.throws(
    () =>
      calculate({
        to: "2026-11-02",
        today: "2026-11-02",
        bazarEntries: [{ userId: 1, amount: 10 }],
        payments: [{ userId: 2, amount: 6 }],
      }),
    { status: 409, message: "Payment cannot exceed the member's amount due" },
  );
});

test("updates a payment's creditor balances by exact cents", () => {
  const members = [
    { userId: 1, paid: 0, balance: 10 },
    { userId: 2, paid: 0, balance: -7 },
    { userId: 3, paid: 0, balance: -3 },
  ];

  assert.deepEqual(allocateConfirmedPayment(members, 1, 3), [
    { userId: 2, amount: 2.1 },
    { userId: 3, amount: 0.9 },
  ]);
  assert.deepEqual(
    members.map(({ balance }) => balance),
    [7, -4.9, -2.1],
  );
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
