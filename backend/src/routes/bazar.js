const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { receiptUpload, saveReceipt } = require("../utils/receipts");
const { todayDhaka, isValidDate } = require("../utils/time");
const { monthRange } = require("../utils/month");
const { lockEditableMonth } = require("../utils/accounting");

const router = express.Router();
router.use(authenticate, requireTenant);

const UNITS = ["kg", "g", "L", "ml", "pcs", "dz", "pack"];
const MAX_ITEMS = 50;
const cents = (v) => Math.round(Number(v) * 100);

function parseItems(raw) {
  let items;
  try {
    items = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return { error: "items must be valid JSON" };
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_ITEMS) {
    return { error: `Add 1 to ${MAX_ITEMS} items` };
  }
  const clean = [];
  for (const [i, it] of items.entries()) {
    const name = String(it?.name ?? "").trim();
    const quantity = Number(it?.quantity);
    const price = Number(it?.price);
    const n = `Item ${i + 1}`;
    if (!name || name.length > 100)
      return { error: `${n}: name is required (max 100 characters)` };
    if (!(quantity > 0) || quantity > 100000)
      return { error: `${n}: quantity must be more than 0` };
    if (!UNITS.includes(it?.unit))
      return { error: `${n}: unit must be one of ${UNITS.join(", ")}` };
    if (!(price >= 0) || price > 10000000)
      return { error: `${n}: price must be 0 or more` };
    clean.push({
      name,
      quantity,
      unit: it.unit,
      price: cents(price) / 100,
      cents: cents(price),
    });
  }
  return { items: clean };
}

// Manager: "Bazar by" dropdown-er jonno active member list
router.get("/members", requireRole("manager"), async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.id, u.name FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.tenant_id = ? AND m.status = 'active' AND m.role IN ('member', 'manager')
     ORDER BY u.name`,
    [req.user.tenantId],
  );
  res.json(rows);
});

// Member ar manager duto-i dekhte pare
router.get("/", requireRole("member", "manager"), async (req, res) => {
  const range = monthRange(req.query.month);
  if (!range) return res.status(400).json({ error: "month must be YYYY-MM" });

  const [rows] = await pool.query(
    `SELECT b.id, DATE_FORMAT(b.bazar_date, '%Y-%m-%d') AS date, b.total_amount AS total,
            b.receipt_id AS receiptId, u.name AS boughtBy,
            (SELECT COUNT(*) FROM bazar_items i WHERE i.bazar_entry_id = b.id) AS itemCount
     FROM bazar_entries b JOIN users u ON u.id = b.bought_by
     WHERE b.tenant_id = ? AND b.bazar_date >= ? AND b.bazar_date < ?
     ORDER BY b.bazar_date DESC, b.id DESC`,
    [req.user.tenantId, range.from, range.to],
  );
  const entries = rows.map((r) => ({
    ...r,
    total: Number(r.total),
    itemCount: Number(r.itemCount),
  }));
  const monthTotal = entries.reduce((s, e) => s + cents(e.total), 0) / 100;
  res.json({ month: range.month, monthTotal, entries });
});

router.get("/:id", requireRole("member", "manager"), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id))
    return res.status(400).json({ error: "Invalid id" });
  const [rows] = await pool.query(
    `SELECT b.id, DATE_FORMAT(b.bazar_date, '%Y-%m-%d') AS date, b.total_amount AS total,
            b.receipt_id AS receiptId, u.name AS boughtBy
     FROM bazar_entries b JOIN users u ON u.id = b.bought_by
     WHERE b.id = ? AND b.tenant_id = ?`,
    [id, req.user.tenantId],
  );
  if (!rows.length)
    return res.status(404).json({ error: "Bazar entry not found" });
  const [items] = await pool.query(
    "SELECT item_name AS name, quantity, unit, price FROM bazar_items WHERE bazar_entry_id = ? ORDER BY id",
    [id],
  );
  res.json({
    ...rows[0],
    total: Number(rows[0].total),
    items: items.map((i) => ({
      ...i,
      quantity: Number(i.quantity),
      price: Number(i.price),
    })),
  });
});

router.post("/", requireRole("manager"), receiptUpload, async (req, res) => {
  const { tenantId, userId } = req.user;
  const { date } = req.body;
  if (!isValidDate(date))
    return res.status(400).json({ error: "Invalid date, use YYYY-MM-DD" });
  if (date > todayDhaka())
    return res.status(400).json({ error: "Date cannot be in the future" });

  const boughtBy = Number(req.body.boughtBy);
  if (!Number.isInteger(boughtBy))
    return res.status(400).json({ error: "Choose who did the bazar" });
  const [who] = await pool.query(
    "SELECT 1 FROM memberships WHERE tenant_id = ? AND user_id = ? AND status = 'active'",
    [tenantId, boughtBy],
  );
  if (!who.length)
    return res
      .status(400)
      .json({ error: "Bazar by must be an active member of this mess" });

  const parsed = parseItems(req.body.items);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  const total = parsed.items.reduce((s, i) => s + i.cents, 0) / 100;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await lockEditableMonth(conn, tenantId, date);
    const receiptId = await saveReceipt(conn, {
      tenantId,
      userId,
      file: req.file,
    });
    const [e] = await conn.query(
      `INSERT INTO bazar_entries (tenant_id, bazar_date, bought_by, total_amount, receipt_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [tenantId, date, boughtBy, total, receiptId, userId],
    );
    await conn.query(
      "INSERT INTO bazar_items (bazar_entry_id, item_name, quantity, unit, price) VALUES ?",
      [
        parsed.items.map((i) => [
          e.insertId,
          i.name,
          i.quantity,
          i.unit,
          i.price,
        ]),
      ],
    );
    await conn.query(
      `INSERT INTO audit_logs (tenant_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'bazar.created', 'bazar', ?, ?)`,
      [
        tenantId,
        userId,
        e.insertId,
        JSON.stringify({
          date,
          total,
          items: parsed.items.length,
          boughtBy,
          receipt: !!receiptId,
        }),
      ],
    );
    await conn.commit();
    res.status(201).json({ id: e.insertId, date, total, receiptId });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  } finally {
    conn.release();
  }
});

router.delete("/:id", requireRole("manager"), async (req, res) => {
  const { tenantId, userId } = req.user;
  const id = Number(req.params.id);
  if (!Number.isInteger(id))
    return res.status(400).json({ error: "Invalid id" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT DATE_FORMAT(bazar_date, '%Y-%m-%d') AS date,
              total_amount AS total, receipt_id
       FROM bazar_entries WHERE id = ? AND tenant_id = ? FOR UPDATE`,
      [id, tenantId],
    );
    if (!rows.length) {
      const error = new Error("Bazar entry not found");
      error.status = 404;
      throw error;
    }
    await lockEditableMonth(conn, tenantId, rows[0].date);
    await conn.query(
      "DELETE FROM bazar_entries WHERE id = ? AND tenant_id = ?",
      [id, tenantId],
    );
    if (rows[0].receipt_id) {
      await conn.query(
        "DELETE FROM receipt_files WHERE id = ? AND tenant_id = ?",
        [rows[0].receipt_id, tenantId],
      );
    }
    await conn.query(
      `INSERT INTO audit_logs (tenant_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'bazar.deleted', 'bazar', ?, ?)`,
      [
        tenantId,
        userId,
        id,
        JSON.stringify({ date: rows[0].date, total: Number(rows[0].total) }),
      ],
    );
    await conn.commit();
    res.json({ id, deleted: true });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = router;
