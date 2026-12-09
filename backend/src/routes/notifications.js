const express = require("express");
const pool = require("../db");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);
router.use(async (req, res, next) => {
  if (!req.user.tenantId) return next();

  const [memberships] = await pool.query(
    `SELECT t.status AS tenantStatus
     FROM memberships m JOIN tenants t ON t.id = m.tenant_id
     WHERE m.user_id = ? AND m.tenant_id = ?
       AND m.status IN ('active', 'removed')`,
    [req.user.userId, req.user.tenantId],
  );
  if (!memberships.length || memberships[0].tenantStatus === "blocked") {
    return res.status(403).json({ error: "Not allowed to view notifications" });
  }
  next();
});

router.get("/", async (req, res) => {
  const limit = Number(req.query.limit ?? 50);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ error: "limit must be between 1 and 100" });
  }

  const tenantCondition = req.user.tenantId ? "AND n.tenant_id = ?" : "";
  const values = [req.user.userId];
  if (req.user.tenantId) values.push(req.user.tenantId);
  const [notifications] = await pool.query(
    `SELECT n.id, n.type, n.message, n.is_read AS isRead,
            t.name AS tenantName,
            DATE_FORMAT(n.created_at, '%Y-%m-%d %H:%i:%s') AS createdAt
     FROM notifications n
     LEFT JOIN tenants t ON t.id = n.tenant_id
     WHERE n.user_id = ? ${tenantCondition}
     ORDER BY n.created_at DESC, n.id DESC
     LIMIT ?`,
    [...values, limit],
  );
  const [[{ unreadCount }]] = await pool.query(
    `SELECT COUNT(*) AS unreadCount
     FROM notifications n
     WHERE n.user_id = ? ${tenantCondition} AND n.is_read = 0`,
    values,
  );
  res.json({
    notifications: notifications.map((notification) => ({
      ...notification,
      isRead: Boolean(notification.isRead),
    })),
    unreadCount: Number(unreadCount),
  });
});

router.patch("/read-all", async (req, res) => {
  const tenantCondition = req.user.tenantId ? "AND tenant_id = ?" : "";
  const values = [req.user.userId];
  if (req.user.tenantId) values.push(req.user.tenantId);
  const [result] = await pool.query(
    `UPDATE notifications SET is_read = 1
     WHERE user_id = ? ${tenantCondition} AND is_read = 0`,
    values,
  );
  res.json({ markedRead: result.affectedRows });
});

router.patch("/:id/read", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: "Invalid notification id" });
  }

  const tenantCondition = req.user.tenantId ? "AND tenant_id = ?" : "";
  const values = [id, req.user.userId];
  if (req.user.tenantId) values.push(req.user.tenantId);
  const [rows] = await pool.query(
    `SELECT id FROM notifications
     WHERE id = ? AND user_id = ? ${tenantCondition}`,
    values,
  );
  if (!rows.length) {
    return res.status(404).json({ error: "Notification not found" });
  }
  const updateValues = [id, req.user.userId];
  if (req.user.tenantId) updateValues.push(req.user.tenantId);
  await pool.query(
    `UPDATE notifications SET is_read = 1
     WHERE id = ? AND user_id = ? ${tenantCondition}`,
    updateValues,
  );
  res.json({ id, isRead: true });
});

module.exports = router;
