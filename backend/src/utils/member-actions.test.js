const test = require("node:test");
const assert = require("node:assert/strict");
const { updateMemberStatus } = require("./member-actions");

function createConnection({ status, role = "member", seats = [] }) {
  const queries = [];
  return {
    queries,
    async query(sql, values) {
      queries.push({ sql, values });
      if (sql.includes("SELECT status, role FROM memberships")) {
        return [[{ status, role }], []];
      }
      if (sql.includes("SELECT name FROM tenants")) {
        return [[{ name: "Test Hostel" }], []];
      }
      if (sql.includes("SELECT s.id FROM seats")) {
        return [seats, []];
      }
      return [{ affectedRows: 1 }, []];
    },
  };
}

test("accepting a pending request logs and notifies the member", async () => {
  const conn = createConnection({ status: "pending" });
  const result = await updateMemberStatus(conn, {
    tenantId: 3,
    managerId: 9,
    userId: 12,
    action: "accept",
  });

  assert.deepEqual(result, {
    userId: 12,
    status: "active",
    unassignedSeatIds: [],
  });
  assert.ok(
    conn.queries.some((query) =>
      query.sql.includes("INSERT INTO audit_logs"),
    ),
  );
  assert.ok(
    conn.queries.some((query) =>
      query.sql.includes("INSERT INTO notifications"),
    ),
  );
});

test("removing a member frees their assigned seat", async () => {
  const conn = createConnection({
    status: "active",
    seats: [{ id: 21 }],
  });
  const result = await updateMemberStatus(conn, {
    tenantId: 3,
    managerId: 9,
    userId: 12,
    action: "remove",
  });

  assert.deepEqual(result, {
    userId: 12,
    status: "removed",
    unassignedSeatIds: [21],
  });
  assert.ok(
    conn.queries.some((query) =>
      query.sql.includes("UPDATE seats s"),
    ),
  );
});

test("prevents a manager from removing their own membership", async () => {
  const conn = createConnection({ status: "active" });
  await assert.rejects(
    updateMemberStatus(conn, {
      tenantId: 3,
      managerId: 9,
      userId: 9,
      action: "remove",
    }),
    { status: 409 },
  );
  assert.equal(conn.queries.length, 0);
});

test("rejects a status action that does not match the member state", async () => {
  const conn = createConnection({ status: "active" });
  await assert.rejects(
    updateMemberStatus(conn, {
      tenantId: 3,
      managerId: 9,
      userId: 12,
      action: "accept",
    }),
    { status: 409 },
  );
});
