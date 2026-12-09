const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { allocateConfirmedPayment } = require("../utils/hisab");

const router = express.Router();
router.use(
  authenticate,
  requireTenant,
  requireRole("member", "manager"),
);

async function applyConfirmedPayment(conn, hisabId, userId, amount) {
  const [members] = await conn.query(
    `SELECT user_id AS userId, paid, balance
     FROM hisab_members
     WHERE hisab_id = ?
     ORDER BY user_id FOR UPDATE`,
    [hisabId],
  );
  allocateConfirmedPayment(members, userId, amount);
  for (const member of members) {
    await conn.query(
      `UPDATE hisab_members SET paid = ?, balance = ?
       WHERE hisab_id = ? AND user_id = ?`,
      [member.paid, member.balance, hisabId, member.userId],
    );
  }
}

router.get("/", async (req, res) => {
  const hisabId = Number(req.query.hisabId);
  if (!Number.isInteger(hisabId) || hisabId < 1)
    return res.status(400).json({ error: "hisabId is required" });

  const values = [req.user.tenantId, hisabId];
  let memberFilter = "";
  if (req.user.role === "member") {
    memberFilter = " AND p.user_id = ?";
    values.push(req.user.userId);
  }
  const [rows] = await pool.query(
    `SELECT p.id, p.user_id AS userId, u.name, p.hisab_id AS hisabId,
            p.amount, p.method, p.status, p.txn_ref AS txnRef,
            gc.status AS gatewayStatus,
            DATE_FORMAT(p.created_at, '%Y-%m-%d %H:%i:%s') AS createdAt
     FROM payments p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN gateway_checkouts gc ON gc.payment_id = p.id
     WHERE p.tenant_id = ? AND p.hisab_id = ?${memberFilter}
     ORDER BY p.created_at DESC, p.id DESC`,
    values,
  );
  res.json(
    rows.map((row) => ({
      ...row,
      amount: Number(row.amount),
      userId: Number(row.userId),
      hisabId: Number(row.hisabId),
    })),
  );
});

router.post("/", async (req, res) => {
  const hisabId = Number(req.body.hisabId);
  const userId =
    req.user.role === "manager" ? Number(req.body.userId) : req.user.userId;
  const amount = Number(req.body.amount);
  const method = req.body.method;
  const txnRef = String(req.body.txnRef ?? "").trim();

  if (!Number.isInteger(hisabId) || hisabId < 1)
    return res.status(400).json({ error: "Valid hisabId is required" });
  if (!Number.isInteger(userId) || userId < 1)
    return res.status(400).json({ error: "Choose a member" });
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 10000000 ||
    Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7
  ) {
    return res
      .status(400)
      .json({ error: "Amount must be between 0.01 and 10000000 with at most 2 decimals" });
  }
  if (!["cash", "bkash", "nagad"].includes(method))
    return res.status(400).json({ error: "Choose cash, bkash or nagad" });
  if (txnRef.length > 100)
    return res.status(400).json({ error: "Transaction reference is too long" });
  if (
    req.user.role === "member" &&
    method !== "cash" &&
    !txnRef
  ) {
    return res
      .status(400)
      .json({ error: "Transaction reference is required for mobile payments" });
  }

  const status = req.user.role === "manager" ? "confirmed" : "pending";
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [hisabs] = await conn.query(
      `SELECT id, status FROM monthly_hisab
       WHERE id = ? AND tenant_id = ? FOR UPDATE`,
      [hisabId, req.user.tenantId],
    );
    if (!hisabs.length) {
      const error = new Error("Monthly hisab not found");
      error.status = 404;
      throw error;
    }
    if (hisabs[0].status !== "open") {
      const error = new Error("Payments are locked for this finalized hisab");
      error.status = 409;
      throw error;
    }

    const [members] = await conn.query(
      `SELECT user_id AS userId, balance FROM hisab_members
       WHERE hisab_id = ? AND user_id = ? FOR UPDATE`,
      [hisabId, userId],
    );
    if (!members.length) {
      const error = new Error("This user is not included in the monthly hisab");
      error.status = 400;
      throw error;
    }
    const [[{ pendingAmount }]] = await conn.query(
      `SELECT COALESCE(SUM(amount), 0) AS pendingAmount
       FROM payments
       WHERE hisab_id = ? AND user_id = ? AND status = 'pending'`,
      [hisabId, userId],
    );
    if (
      Math.round(amount * 100) + Math.round(Number(pendingAmount) * 100) >
      Math.max(0, Math.round(Number(members[0].balance) * 100))
    ) {
      const error = new Error(
        "Payment and pending submissions cannot exceed the member's current amount due",
      );
      error.status = 409;
      throw error;
    }

    const [result] = await conn.query(
      `INSERT INTO payments
       (tenant_id, hisab_id, user_id, amount, method, status, txn_ref, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.tenantId,
        hisabId,
        userId,
        amount,
        method,
        status,
        txnRef || null,
        req.user.userId,
      ],
    );
    if (status === "confirmed")
      await applyConfirmedPayment(conn, hisabId, userId, amount);
    await conn.query(
      `INSERT INTO audit_logs
       (tenant_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'payment.created', 'payment', ?, ?)`,
      [
        req.user.tenantId,
        req.user.userId,
        result.insertId,
        JSON.stringify({ hisabId, userId, amount, method, status }),
      ],
    );
    await conn.commit();
    res.status(201).json({
      id: result.insertId,
      hisabId,
      userId,
      amount,
      method,
      status,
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
  "/:id/status",
  requireRole("manager"),
  async (req, res) => {
    const id = Number(req.params.id);
    const status = req.body.status;
    if (!Number.isInteger(id) || id < 1)
      return res.status(400).json({ error: "Invalid payment id" });
    if (!["confirmed", "failed"].includes(status))
      return res
        .status(400)
        .json({ error: "status must be confirmed or failed" });

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query(
        `SELECT p.id, p.hisab_id AS hisabId, p.user_id AS userId,
                p.amount, p.status, h.status AS hisabStatus,
                gc.status AS gatewayStatus
         FROM payments p
         JOIN monthly_hisab h ON h.id = p.hisab_id
         LEFT JOIN gateway_checkouts gc ON gc.payment_id = p.id
         WHERE p.id = ? AND p.tenant_id = ? FOR UPDATE`,
        [id, req.user.tenantId],
      );
      if (!rows.length) {
        const error = new Error("Payment not found");
        error.status = 404;
        throw error;
      }
      const payment = rows[0];
      if (payment.status !== "pending") {
        const error = new Error("Only pending payments can be updated");
        error.status = 409;
        throw error;
      }
      if (payment.gatewayStatus === "initiated") {
        const error = new Error(
          "Wait for bKash to complete or expire this checkout before reviewing it",
        );
        error.status = 409;
        throw error;
      }
      if (payment.hisabStatus !== "open") {
        const error = new Error("Payments are locked for this finalized hisab");
        error.status = 409;
        throw error;
      }
      const [[member]] = await conn.query(
        `SELECT balance FROM hisab_members
         WHERE hisab_id = ? AND user_id = ? FOR UPDATE`,
        [payment.hisabId, payment.userId],
      );
      const [[{ pendingAmount }]] = await conn.query(
        `SELECT COALESCE(SUM(amount), 0) AS pendingAmount
         FROM payments
         WHERE hisab_id = ? AND user_id = ?
           AND status = 'pending' AND id != ?`,
        [payment.hisabId, payment.userId, id],
      );
      if (
        status === "confirmed" &&
        Math.round(Number(payment.amount) * 100) +
          Math.round(Number(pendingAmount) * 100) >
          Math.max(0, Math.round(Number(member?.balance ?? 0) * 100))
      ) {
        const error = new Error(
          "Confirming this payment would exceed the member's due after other pending submissions",
        );
        error.status = 409;
        throw error;
      }

      await conn.query("UPDATE payments SET status = ? WHERE id = ?", [
        status,
        id,
      ]);
      if (status === "confirmed")
        await applyConfirmedPayment(
          conn,
          payment.hisabId,
          payment.userId,
          payment.amount,
        );
      await conn.query(
        `INSERT INTO audit_logs
         (tenant_id, user_id, action, entity_type, entity_id, details)
         VALUES (?, ?, ?, 'payment', ?, ?)`,
        [
          req.user.tenantId,
          req.user.userId,
          `payment.${status}`,
          id,
          JSON.stringify({ hisabId: payment.hisabId, userId: payment.userId }),
        ],
      );
      await conn.commit();
      res.json({ id, status });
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
