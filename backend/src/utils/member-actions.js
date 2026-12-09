const { createNotification } = require("./notifications");

const ACTIONS = {
  accept: {
    from: "pending",
    to: "active",
    type: "membership.accepted",
    message: (tenantName) => `Your request to join ${tenantName} was accepted.`,
  },
  decline: {
    from: "pending",
    to: "removed",
    type: "membership.declined",
    message: (tenantName) => `Your request to join ${tenantName} was declined.`,
  },
  remove: {
    from: "active",
    to: "removed",
    type: "membership.removed",
    message: (tenantName) => `Your membership in ${tenantName} was removed.`,
  },
  restore: {
    from: "removed",
    to: "active",
    type: "membership.restored",
    message: (tenantName) => `Your membership in ${tenantName} was restored.`,
  },
};

async function updateMemberStatus(conn, { tenantId, managerId, userId, action }) {
  const transition = ACTIONS[action];
  if (!transition) {
    const error = new Error("action must be accept, decline, remove or restore");
    error.status = 400;
    throw error;
  }
  if (userId === managerId) {
    const error = new Error("You cannot change your own membership");
    error.status = 409;
    throw error;
  }

  const [memberships] = await conn.query(
    `SELECT status, role FROM memberships
     WHERE tenant_id = ? AND user_id = ? FOR UPDATE`,
    [tenantId, userId],
  );
  if (!memberships.length) {
    const error = new Error("Member not found");
    error.status = 404;
    throw error;
  }
  if (memberships[0].status !== transition.from) {
    const error = new Error(
      `The member must have ${transition.from} status before this action`,
    );
    error.status = 409;
    throw error;
  }
  if (
    ["remove", "restore"].includes(action) &&
    memberships[0].role !== "member"
  ) {
    const error = new Error("Only member accounts can be removed or restored");
    error.status = 409;
    throw error;
  }

  let unassignedSeatIds = [];
  if (action === "remove") {
    const [seats] = await conn.query(
      `SELECT s.id FROM seats s
       JOIN rooms r ON r.id = s.room_id
       WHERE r.tenant_id = ? AND s.user_id = ? FOR UPDATE`,
      [tenantId, userId],
    );
    unassignedSeatIds = seats.map((seat) => Number(seat.id));
    if (unassignedSeatIds.length) {
      await conn.query(
        `UPDATE seats s
         JOIN rooms r ON r.id = s.room_id
         SET s.user_id = NULL
         WHERE r.tenant_id = ? AND s.user_id = ?`,
        [tenantId, userId],
      );
    }
  }

  if (action === "restore") {
    await conn.query(
      `UPDATE memberships
       SET status = 'active', joined_at = CURRENT_TIMESTAMP
       WHERE tenant_id = ? AND user_id = ?`,
      [tenantId, userId],
    );
  } else {
    await conn.query(
      `UPDATE memberships SET status = ?
       WHERE tenant_id = ? AND user_id = ?`,
      [transition.to, tenantId, userId],
    );
  }

  await conn.query(
    `INSERT INTO audit_logs
     (tenant_id, user_id, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, 'membership', ?, ?)`,
    [
      tenantId,
      managerId,
      `member.${action}`,
      userId,
      JSON.stringify({
        previousStatus: transition.from,
        status: transition.to,
        unassignedSeatIds,
      }),
    ],
  );
  const [[tenant]] = await conn.query(
    "SELECT name FROM tenants WHERE id = ?",
    [tenantId],
  );
  await createNotification(conn, {
    tenantId,
    userId,
    type: transition.type,
    message: transition.message(tenant.name),
  });

  return { userId, status: transition.to, unassignedSeatIds };
}

module.exports = { updateMemberStatus };
