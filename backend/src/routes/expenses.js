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

const CATEGORIES = ["Gas", "Utility", "Cook salary", "Cleaning", "Other"];
const cents = (v) => Math.round(Number(v) * 100);

router.get("/", requireRole("member", "manager"), async (req, res) => {
  const range = monthRange(req.query.month);
  if (!range) return res.status(400).json({ error: "month must be YYYY-MM" });

  const [rows] = await pool.query(
    `SELECT id, DATE_FORMAT(expense_date, '%Y-%m-%d') AS date, category, amount, note, receipt_id AS receiptId
     FROM expenses WHERE tenant_id = ? AND expense_date >= ? AND expense_date < ?
     ORDER BY expense_date DESC, id DESC`,
    [req.user.tenantId, range.from, range.to],
  );
  const expenses = rows.map((r) => ({ ...r, amount: Number(r.amount) }));
  res.json({
    month: range.month,
    total: expenses.reduce((s, e) => s + cents(e.amount), 0) / 100,
    count: expenses.length,
    withReceipt: expenses.filter((e) => e.receiptId).length,
    categories: CATEGORIES,
    expenses,
  });
});

router.post("/", requireRole("manager"), receiptUpload, async (req, res) => {
  const { tenantId, userId } = req.user;
  const { date, category } = req.body;
  const note = String(req.body.note ?? "").trim();
  const amount = Number(req.body.amount);

  if (!isValidDate(date))
    return res.status(400).json({ error: "Invalid date, use YYYY-MM-DD" });
  if (date > todayDhaka())
    return res.status(400).json({ error: "Date cannot be in the future" });
  if (!CATEGORIES.includes(category)) {
    return res
      .status(400)
      .json({ error: `Category must be one of ${CATEGORIES.join(", ")}` });
  }
  if (!(amount > 0) || amount > 10000000)
    return res.status(400).json({ error: "Amount must be more than 0" });
  if (note.length > 255)
    return res
      .status(400)
      .json({ error: "Note can be at most 255 characters" });

  const value = cents(amount) / 100;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await lockEditableMonth(conn, tenantId, date);
    const receiptId = await saveReceipt(conn, {
      tenantId,
      userId,
      file: req.file,
    });
    const [r] = await conn.query(
      `INSERT INTO expenses (tenant_id, expense_date, category, amount, note, receipt_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [tenantId, date, category, value, note || null, receiptId, userId],
    );
    await conn.query(
      `INSERT INTO audit_logs (tenant_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'expense.created', 'expense', ?, ?)`,
      [
        tenantId,
        userId,
        r.insertId,
        JSON.stringify({ date, category, amount: value, receipt: !!receiptId }),
      ],
    );
    await conn.commit();
    res
      .status(201)
      .json({ id: r.insertId, date, category, amount: value, receiptId });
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
      `SELECT DATE_FORMAT(expense_date, '%Y-%m-%d') AS date,
              category, amount, receipt_id
       FROM expenses WHERE id = ? AND tenant_id = ? FOR UPDATE`,
      [id, tenantId],
    );
    if (!rows.length) {
      const error = new Error("Expense not found");
      error.status = 404;
      throw error;
    }
    await lockEditableMonth(conn, tenantId, rows[0].date);
    await conn.query("DELETE FROM expenses WHERE id = ? AND tenant_id = ?", [
      id,
      tenantId,
    ]);
    if (rows[0].receipt_id) {
      await conn.query(
        "DELETE FROM receipt_files WHERE id = ? AND tenant_id = ?",
        [rows[0].receipt_id, tenantId],
      );
    }
    await conn.query(
      `INSERT INTO audit_logs (tenant_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'expense.deleted', 'expense', ?, ?)`,
      [
        tenantId,
        userId,
        id,
        JSON.stringify({
          date: rows[0].date,
          category: rows[0].category,
          amount: Number(rows[0].amount),
        }),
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
