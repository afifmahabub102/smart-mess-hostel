const express = require("express");
const jwt = require("jsonwebtoken");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { getMemberships } = require("../utils/memberships");
const { notifyTenantManagers } = require("../utils/notifications");
const { updateMemberStatus } = require("../utils/member-actions");

const router = express.Router();
router.use(authenticate);

const makeCode = (name) => {
  const prefix = name
    .replace(/[^a-zA-Z]/g, "")
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, "X");
  return `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
};

// Amar shob mess
router.get("/mine", async (req, res) => {
  res.json(await getMemberships(req.user.userId));
});

// Notun mess toiri
router.post("/", async (req, res) => {
  const name = (req.body.name || "").trim();
  const type = req.body.type || "mess";
  if (name.length < 3 || !["mess", "hostel"].includes(type)) {
    return res
      .status(400)
      .json({
        error: "Valid name (3+ chars) and type (mess or hostel) required",
      });
  }
  const role = type === "hostel" ? "hostel_manager" : "manager";

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let code = null;
    for (let i = 0; i < 10 && !code; i++) {
      const c = makeCode(name);
      const [dup] = await conn.query(
        "SELECT id FROM tenants WHERE join_code = ?",
        [c],
      );
      if (!dup.length) code = c;
    }
    if (!code) throw new Error("Could not generate a unique join code");

    const [t] = await conn.query(
      "INSERT INTO tenants (name, type, join_code, created_by) VALUES (?, ?, ?, ?)",
      [name, type, code, req.user.userId],
    );
    await conn.query(
      "INSERT INTO memberships (tenant_id, user_id, role, status) VALUES (?, ?, ?, 'active')",
      [t.insertId, req.user.userId, role],
    );
    await conn.query(
      "INSERT INTO audit_logs (tenant_id, user_id, action, entity_type, entity_id) VALUES (?, ?, ?, ?, ?)",
      [t.insertId, req.user.userId, "mess.created", "tenant", t.insertId],
    );
    await conn.commit();
    res.status(201).json({ id: t.insertId, name, type, joinCode: code, role });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

// Code diye join request
router.post("/join", async (req, res) => {
  const code = (req.body.code || "").trim().toUpperCase();
  const [tenants] = await pool.query(
    "SELECT id, name, status FROM tenants WHERE join_code = ?",
    [code],
  );
  if (!tenants.length)
    return res.status(404).json({ error: "Invalid join code" });
  const tenant = tenants[0];
  if (tenant.status === "blocked")
    return res.status(403).json({ error: "This mess is blocked" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.query(
      `SELECT status FROM memberships
       WHERE tenant_id = ? AND user_id = ? FOR UPDATE`,
      [tenant.id, req.user.userId],
    );
    if (existing.length) {
      if (existing[0].status === "removed") {
        await conn.query(
          `UPDATE memberships
           SET status = 'pending', joined_at = CURRENT_TIMESTAMP
           WHERE tenant_id = ? AND user_id = ?`,
          [tenant.id, req.user.userId],
        );
        await notifyTenantManagers(
          conn,
          tenant.id,
          "membership.requested",
          `A new member requested to join ${tenant.name}.`,
        );
        await conn.commit();
        return res.json({
          tenantId: tenant.id,
          name: tenant.name,
          status: "pending",
        });
      }
      const error = new Error(
        existing[0].status === "pending"
          ? "Join request already sent"
          : "You are already a member",
      );
      error.status = 409;
      throw error;
    }

    await conn.query(
      "INSERT INTO memberships (tenant_id, user_id, role, status) VALUES (?, ?, 'member', 'pending')",
      [tenant.id, req.user.userId],
    );
    await notifyTenantManagers(
      conn,
      tenant.id,
      "membership.requested",
      `A new member requested to join ${tenant.name}.`,
    );
    await conn.commit();
    res
      .status(201)
      .json({ tenantId: tenant.id, name: tenant.name, status: "pending" });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "Join request already sent" });
    }
    throw err;
  } finally {
    conn.release();
  }
});

// Mess bachle notun token (tenantId shoho)
router.post("/:id/select", async (req, res) => {
  const [rows] = await pool.query(
    `SELECT m.role, t.name, t.status AS tenantStatus
     FROM memberships m JOIN tenants t ON t.id = m.tenant_id
     WHERE m.user_id = ? AND m.tenant_id = ? AND m.status = 'active'`,
    [req.user.userId, req.params.id],
  );
  if (!rows.length)
    return res
      .status(403)
      .json({ error: "You are not an active member of this mess" });
  if (rows[0].tenantStatus === "blocked")
    return res.status(403).json({ error: "This mess is blocked" });

  const token = jwt.sign(
    {
      userId: req.user.userId,
      isSuperAdmin: req.user.isSuperAdmin,
      tenantId: Number(req.params.id),
    },
    process.env.JWT_SECRET,
    { expiresIn: "12h" },
  );
  res.json({
    token,
    tenant: { id: Number(req.params.id), name: rows[0].name },
    role: rows[0].role,
  });
});

// Pending join request (manager only)
router.get(
  "/current/pending",
  requireTenant,
  requireRole("manager", "hostel_manager"),
  async (req, res) => {
    const [rows] = await pool.query(
      `SELECT u.id AS userId, u.name, m.joined_at AS requestedAt
     FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.tenant_id = ? AND m.status = 'pending'`,
      [req.user.tenantId],
    );
    res.json(rows);
  },
);

// Accept / decline (manager only)
router.patch(
  "/current/members/:userId",
  requireTenant,
  requireRole("manager", "hostel_manager"),
  async (req, res) => {
    const userId = Number(req.params.userId);
    if (!["accept", "decline"].includes(req.body.action)) {
      return res
        .status(400)
        .json({ error: "action must be accept or decline" });
    }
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
  },
);

module.exports = router;
