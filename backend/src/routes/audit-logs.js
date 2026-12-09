const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, requireTenant, requireRole("manager"));

router.get("/", async (req, res) => {
  const limit = Number(req.query.limit ?? 50);
  const offset = Number(req.query.offset ?? 0);
  const entityType = String(req.query.entityType ?? "").trim();
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return res.status(400).json({ error: "limit or offset is invalid" });
  }
  if (entityType.length > 50)
    return res.status(400).json({ error: "entityType is too long" });

  const conditions = ["a.tenant_id = ?"];
  const values = [req.user.tenantId];
  if (entityType) {
    conditions.push("a.entity_type = ?");
    values.push(entityType);
  }
  const where = conditions.join(" AND ");
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM audit_logs a WHERE ${where}`,
    values,
  );
  const [rows] = await pool.query(
    `SELECT a.id, a.user_id AS userId, u.name AS userName, a.action,
            a.entity_type AS entityType, a.entity_id AS entityId, a.details,
            DATE_FORMAT(a.created_at, '%Y-%m-%d %H:%i:%s') AS createdAt
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.user_id
     WHERE ${where}
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT ? OFFSET ?`,
    [...values, limit, offset],
  );
  res.json({ logs: rows, total: Number(total), limit, offset });
});

module.exports = router;
