const test = require("node:test");
const assert = require("node:assert/strict");
const { createSettlements } = require("./settlements");

test("creates exact-cent transfers that balance member dues and credits", () => {
  const settlements = createSettlements([
    { userId: 1, balance: "10.00" },
    { userId: 2, balance: "-7.25" },
    { userId: 3, balance: "-2.75" },
  ]);

  assert.deepEqual(settlements, [
    { fromUser: 1, toUser: 2, amount: 7.25 },
    { fromUser: 1, toUser: 3, amount: 2.75 },
  ]);
});

test("returns no transfers when every balance is zero", () => {
  assert.deepEqual(
    createSettlements([
      { userId: 1, balance: 0 },
      { userId: 2, balance: "0.00" },
    ]),
    [],
  );
});

test("rejects member balances that do not net to zero", () => {
  assert.throws(
    () =>
      createSettlements([
        { userId: 1, balance: 10 },
        { userId: 2, balance: -9.99 },
      ]),
    { status: 409, message: "Member balances are not balanced" },
  );
});
