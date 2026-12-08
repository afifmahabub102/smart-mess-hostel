const test = require("node:test");
const assert = require("node:assert/strict");
const { lockEditableMonth } = require("./accounting");

test("locks the tenant's month and rejects finalized periods", async () => {
  let queryArgs;
  const conn = {
    async query(...args) {
      queryArgs = args;
      return [[{ status: "finalized" }]];
    },
  };

  await assert.rejects(
    lockEditableMonth(conn, 12, "2026-11-18"),
    (error) =>
      error.status === 409 &&
      error.message === "Entries cannot be changed for a finalized month",
  );
  assert.match(queryArgs[0], /tenant_id = \? AND month = \? FOR UPDATE/);
  assert.deepEqual(queryArgs[1], [12, "2026-11-01"]);
});

test("allows a month without a finalized hisab", async () => {
  const conn = { async query() { return [[]]; } };

  await assert.doesNotReject(
    lockEditableMonth(conn, 12, "2026-11-18"),
  );
});
