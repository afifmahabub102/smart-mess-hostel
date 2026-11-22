const pool = require("../db");

async function getMemberships(userId) {
  const [rows] = await pool.query(
    `SELECT t.id AS tenantId, t.name, t.type, t.status AS tenantStatus,
            m.role, m.status AS membershipStatus
     FROM memberships m
     JOIN tenants t ON t.id = m.tenant_id
     WHERE m.user_id = ? AND m.status <> 'removed'`,
    [userId],
  );
  return rows;
}

module.exports = { getMemberships };
