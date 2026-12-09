const test = require("node:test");
const assert = require("node:assert/strict");
const { summarizeRentAmounts } = require("./rent-ledger");

test("pending submissions reserve the remaining rent amount", () => {
  const summary = summarizeRentAmounts({
    amount: "5000.00",
    legacyStatus: "due",
    confirmedAmount: "1000.00",
    pendingAmount: "1500.00",
  });

  assert.equal(summary.confirmedAmount, 1000);
  assert.equal(summary.pendingAmount, 1500);
  assert.equal(summary.remainingAmount, 4000);
  assert.equal(summary.availableAmount, 2500);
  assert.equal(summary.status, "pending");
});

test("a confirmed full amount marks rent paid", () => {
  const summary = summarizeRentAmounts({
    amount: 5000,
    legacyStatus: "due",
    confirmedAmount: 5000,
  });

  assert.equal(summary.remainingAmount, 0);
  assert.equal(summary.status, "paid");
});

test("preserves rent marked paid before two-step submissions existed", () => {
  const summary = summarizeRentAmounts({
    amount: 5000,
    legacyStatus: "paid",
    confirmedAmount: 0,
  });

  assert.equal(summary.confirmedAmount, 5000);
  assert.equal(summary.legacyPaid, true);
  assert.equal(summary.status, "paid");
});

test("rent remains due when no amount is confirmed or pending", () => {
  const summary = summarizeRentAmounts({
    amount: 5000,
    legacyStatus: "due",
    confirmedAmount: 0,
    pendingAmount: 0,
  });

  assert.equal(summary.remainingAmount, 5000);
  assert.equal(summary.availableAmount, 5000);
  assert.equal(summary.status, "due");
});
