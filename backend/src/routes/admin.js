const express = require("express");
const pool = require("../db");
const { authenticate, requireSuperAdmin } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, requireSuperAdmin);

router.get("/tenants", async (req, res) => {
  const [rows] = await pool.query(
    `SELECT t.id, t.name, t.type, t.plan, t.status, COUNT(m.id) AS members
     FROM tenants t
     LEFT JOIN memberships m ON m.tenant_id = t.id AND m.status = 'active'
     GROUP BY t.id ORDER BY t.id`,
  );
  res.json(rows);
});

router.patch("/tenants/:id/status", async (req, res) => {
  const { status } = req.body;
  if (!["active", "blocked"].includes(status)) {
    return res.status(400).json({ error: "status must be active or blocked" });
  }
  const [r] = await pool.query("UPDATE tenants SET status = ? WHERE id = ?", [
    status,
    req.params.id,
  ]);
  if (!r.affectedRows) return res.status(404).json({ error: "Mess not found" });
  await pool.query(
    "INSERT INTO audit_logs (tenant_id, user_id, action, entity_type, entity_id) VALUES (?, ?, ?, ?, ?)",
    [
      req.params.id,
      req.user.userId,
      `tenant.${status}`,
      "tenant",
      req.params.id,
    ],
  );
  res.json({ id: Number(req.params.id), status });
});

module.exports = router;
