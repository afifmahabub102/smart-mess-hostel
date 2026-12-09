const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { todayDhaka, isValidDate } = require("../utils/time");
const { getShownMeal } = require("../utils/meal-values");

const router = express.Router();
router.use(authenticate, requireTenant, requireRole("member", "manager"));

const MEALS = ["breakfast", "lunch", "dinner"];
const STATUSES = ["pending", "approved", "rejected"];

function pageParams(query) {
  const limit = Number(query.limit ?? 50);
  const offset = Number(query.offset ?? 0);
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return null;
  }
  return { limit, offset };
}

router.get("/", async (req, res) => {
  const page = pageParams(req.query);
  if (!page)
    return res.status(400).json({ error: "limit or offset is invalid" });

  const status = req.query.status || "";
  if (status && status !== "all" && !STATUSES.includes(status))
    return res.status(400).json({ error: "Invalid dispute status" });

  const conditions = ["d.tenant_id = ?"];
  const values = [req.user.tenantId];
  if (req.user.role === "member") {
    conditions.push("d.user_id = ?");
    values.push(req.user.userId);
  }
  if (status && status !== "all") {
    conditions.push("d.status = ?");
    values.push(status);
  }
  const where = conditions.join(" AND ");
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM disputes d WHERE ${where}`,
    values,
  );
  const [rows] = await pool.query(
    `SELECT d.id, d.user_id AS userId, u.name,
            DATE_FORMAT(d.dispute_date, '%Y-%m-%d') AS date,
            d.meal, d.claimed, d.shown, d.message, d.status,
            d.manager_reply AS managerReply, d.resolved_by AS resolvedBy,
            resolver.name AS resolvedByName,
            DATE_FORMAT(d.created_at, '%Y-%m-%d %H:%i:%s') AS createdAt
     FROM disputes d
     JOIN users u ON u.id = d.user_id
     LEFT JOIN users resolver ON resolver.id = d.resolved_by
     WHERE ${where}
     ORDER BY d.created_at DESC, d.id DESC
     LIMIT ? OFFSET ?`,
    [...values, page.limit, page.offset],
  );
  res.json({ disputes: rows, total: Number(total), ...page });
});

router.post("/", async (req, res) => {
  const { date, meal } = req.body;
  const claimed = Number(req.body.claimed);
  const message = String(req.body.message ?? "").trim();

  if (!isValidDate(date) || date > todayDhaka())
    return res.status(400).json({ error: "Dispute date must be a valid past or current date" });
  if (!MEALS.includes(meal))
    return res.status(400).json({ error: "Choose breakfast, lunch or dinner" });
  if (claimed !== 0 && claimed !== 1)
    return res.status(400).json({ error: "Claimed meal must be yes or no" });
  if (!message || message.length > 500)
    return res
      .status(400)
      .json({ error: "Message is required and must be at most 500 characters" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[membership]] = await conn.query(
      `SELECT DATE_FORMAT(joined_at, '%Y-%m-%d') AS joinedDate
       FROM memberships
       WHERE tenant_id = ? AND user_id = ? AND status = 'active'`,
      [req.user.tenantId, req.user.userId],
    );
    if (!membership || date < membership.joinedDate) {
      const error = new Error("Dispute date must be on or after your join date");
      error.status = 400;
      throw error;
    }

    const [mealRows] = await conn.query(
      `SELECT breakfast, lunch, dinner FROM meals
       WHERE tenant_id = ? AND user_id = ? AND meal_date = ?`,
      [req.user.tenantId, req.user.userId, date],
    );
    const shown = getShownMeal(meal, mealRows[0] || null);
    if (claimed === shown) {
      const error = new Error("Claim matches the meal currently shown");
      error.status = 409;
      throw error;
    }

    const [existing] = await conn.query(
      `SELECT id FROM disputes
       WHERE tenant_id = ? AND user_id = ? AND dispute_date = ?
         AND meal = ? AND status = 'pending'
       LIMIT 1`,
      [req.user.tenantId, req.user.userId, date, meal],
    );
    if (existing.length) {
      const error = new Error("A pending dispute already exists for this meal");
      error.status = 409;
      throw error;
    }

    const [result] = await conn.query(
      `INSERT INTO disputes
       (tenant_id, user_id, dispute_date, meal, claimed, shown, message)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.tenantId,
        req.user.userId,
        date,
        meal,
        claimed,
        shown,
        message,
      ],
    );
    await conn.query(
      `INSERT INTO audit_logs
       (tenant_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'dispute.created', 'dispute', ?, ?)`,
      [
        req.user.tenantId,
        req.user.userId,
        result.insertId,
        JSON.stringify({ date, meal, claimed, shown }),
      ],
    );
    await conn.commit();
    res.status(201).json({
      id: result.insertId,
      userId: req.user.userId,
      date,
      meal,
      claimed,
      shown,
      message,
      status: "pending",
    });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  } finally {
    conn.release();
  }
});

router.patch(
  "/:id/resolve",
  requireRole("manager"),
  async (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;
    const managerReply = String(req.body.managerReply ?? "").trim();
    if (!Number.isInteger(id) || id < 1)
      return res.status(400).json({ error: "Invalid dispute id" });
    if (!["approved", "rejected"].includes(status))
      return res
        .status(400)
        .json({ error: "status must be approved or rejected" });
    if (managerReply.length > 500)
      return res
        .status(400)
        .json({ error: "Manager reply can be at most 500 characters" });

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query(
        `SELECT id, user_id AS userId,
                DATE_FORMAT(dispute_date, '%Y-%m-%d') AS date, meal,
                claimed, shown, status
         FROM disputes
         WHERE id = ? AND tenant_id = ? FOR UPDATE`,
        [id, req.user.tenantId],
      );
      if (!rows.length) {
        const error = new Error("Dispute not found");
        error.status = 404;
        throw error;
      }
      const dispute = rows[0];
      if (dispute.status !== "pending") {
        const error = new Error("Only pending disputes can be resolved");
        error.status = 409;
        throw error;
      }

      await conn.query(
        `UPDATE disputes
         SET status = ?, manager_reply = ?, resolved_by = ?
         WHERE id = ? AND tenant_id = ?`,
        [status, managerReply || null, req.user.userId, id, req.user.tenantId],
      );
      await conn.query(
        `INSERT INTO audit_logs
         (tenant_id, user_id, action, entity_type, entity_id, details)
         VALUES (?, ?, ?, 'dispute', ?, ?)`,
        [
          req.user.tenantId,
          req.user.userId,
          `dispute.${status}`,
          id,
          JSON.stringify({
            userId: Number(dispute.userId),
            date: dispute.date,
            meal: dispute.meal,
            claimed: Number(dispute.claimed),
            shown: Number(dispute.shown),
            managerReply: managerReply || null,
          }),
        ],
      );
      await conn.commit();
      res.json({ id, status, managerReply: managerReply || null });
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
