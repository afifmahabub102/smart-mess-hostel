const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { updateMemberStatus } = require("../utils/member-actions");

const router = express.Router();
router.use(
  authenticate,
  requireTenant,
  requireRole("manager", "hostel_manager"),
);

router.get("/", async (req, res) => {
  const [members] = await pool.query(
    `SELECT m.user_id AS userId, u.name, u.email, u.phone,
            m.role, m.status,
            DATE_FORMAT(m.joined_at, '%Y-%m-%d %H:%i:%s') AS joinedAt
     FROM memberships m
     JOIN users u ON u.id = m.user_id
     WHERE m.tenant_id = ?
     ORDER BY FIELD(m.status, 'pending', 'active', 'removed'), u.name, u.id`,
    [req.user.tenantId],
  );
  res.json({ members });
});

router.patch("/:userId", async (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ error: "Invalid user id" });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await updateMemberStatus(conn, {
      tenantId: req.user.tenantId,
      managerId: req.user.userId,
      userId,
      action: req.body.action,
    });
    await conn.commit();
    res.json(result);
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = router;
