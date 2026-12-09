const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { receiptUpload, saveReceipt, sendReceipt } = require("../utils/receipts");
const {
  getRentLedger,
  getRentSubmissions,
  summarizeRentAmounts,
} = require("../utils/rent-ledger");
const {
  createNotification,
  notifyTenantManagers,
} = require("../utils/notifications");
const { monthRange } = require("../utils/month");

const router = express.Router();
router.use(authenticate, requireTenant, requireRole("member", "hostel_manager"));

const MAX_AMOUNT = 99999999.99;

function validId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parseAmount(value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  const amount = Number(value);
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > MAX_AMOUNT ||
    Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7
  ) {
    return null;
  }
  return Math.round(amount * 100) / 100;
}

router.get("/", async (req, res) => {
  const [seats] = await pool.query(
    `SELECT r.room_no AS roomNo, s.seat_label AS seatLabel,
            s.monthly_rent AS monthlyRent
     FROM seats s
     JOIN rooms r ON r.id = s.room_id
     WHERE r.tenant_id = ? AND s.user_id = ?`,
    [req.user.tenantId, req.user.userId],
  );
  const dues = await getRentLedger(pool, {
    tenantId: req.user.tenantId,
    userId: req.user.userId,
    limit: 24,
  });
  const allDues = await getRentLedger(pool, {
    tenantId: req.user.tenantId,
    userId: req.user.userId,
  });
  const submissions = await getRentSubmissions(pool, {
    tenantId: req.user.tenantId,
    userId: req.user.userId,
    rentPaymentIds: dues.map((due) => due.id),
  });
  const submissionsByRent = new Map();
  for (const submission of submissions) {
    const list = submissionsByRent.get(submission.rentPaymentId) || [];
    list.push(submission);
    submissionsByRent.set(submission.rentPaymentId, list);
  }
  res.json({
    seat: seats.length
      ? {
          roomNo: seats[0].roomNo,
          seatLabel: seats[0].seatLabel,
          monthlyRent: Number(seats[0].monthlyRent),
        }
      : null,
    dues: dues.map((due) => ({
      ...due,
      submissions: submissionsByRent.get(due.id) || [],
    })),
    outstandingTotal: allDues.reduce(
      (total, due) => total + due.remainingAmount,
      0,
    ),
  });
});

router.get("/ledger", async (req, res) => {
  const range = monthRange(req.query.month);
  if (!range) return res.status(400).json({ error: "month must be YYYY-MM" });
  const dues = await getRentLedger(pool, {
    tenantId: req.user.tenantId,
    month: range.from,
  });
  res.json({ month: range.month, dues });
});

router.post(
  "/rent/:rentPaymentId/submissions",
  requireRole("member"),
  receiptUpload,
  async (req, res) => {
    const rentPaymentId = validId(req.params.rentPaymentId);
    const amount = parseAmount(req.body.amount);
    const method = req.body.method;
    const txnRef = String(req.body.txnRef ?? "").trim();
    const note = String(req.body.note ?? "").trim();
    if (!rentPaymentId) {
      return res.status(400).json({ error: "Invalid rent payment id" });
    }
    if (amount === null) {
      return res.status(400).json({
        error: "Amount must be positive with at most 2 decimals",
      });
    }
    if (!["cash", "bkash", "nagad"].includes(method)) {
      return res.status(400).json({ error: "Choose cash, bKash or Nagad" });
    }
    if (method !== "cash" && !txnRef) {
      return res.status(400).json({
        error: "Transaction reference is required for mobile payments",
      });
    }
    if (txnRef.length > 100 || note.length > 255) {
      return res.status(400).json({
        error: "Reference must be at most 100 and note at most 255 characters",
      });
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [payments] = await conn.query(
        `SELECT rp.id, rp.amount, rp.status,
                DATE_FORMAT(rp.month, '%Y-%m') AS month,
                r.room_no AS roomNo, s.seat_label AS seatLabel
         FROM rent_payments rp
         JOIN seats s ON s.id = rp.seat_id
         JOIN rooms r ON r.id = s.room_id
         WHERE rp.id = ? AND rp.user_id = ? AND r.tenant_id = ?
         FOR UPDATE`,
        [rentPaymentId, req.user.userId, req.user.tenantId],
      );
      if (!payments.length) {
        const error = new Error("Rent record not found");
        error.status = 404;
        throw error;
      }

      const [existingSubmissions] = await conn.query(
        `SELECT amount, status FROM rent_payment_submissions
         WHERE rent_payment_id = ? FOR UPDATE`,
        [rentPaymentId],
      );
      const confirmedAmount = existingSubmissions
        .filter((submission) => submission.status === "confirmed")
        .reduce(
          (sum, submission) =>
            sum + Math.round(Number(submission.amount) * 100),
          0,
        ) / 100;
      const pendingAmount = existingSubmissions
        .filter((submission) => submission.status === "pending")
        .reduce(
          (sum, submission) =>
            sum + Math.round(Number(submission.amount) * 100),
          0,
        ) / 100;
      const summary = summarizeRentAmounts({
        amount: payments[0].amount,
        legacyStatus: payments[0].status,
        confirmedAmount,
        pendingAmount,
      });
      if (Math.round(amount * 100) > Math.round(summary.availableAmount * 100)) {
        const error = new Error(
          "Amount exceeds the rent still available to submit",
        );
        error.status = 409;
        throw error;
      }

      const receiptId = await saveReceipt(conn, {
        tenantId: req.user.tenantId,
        userId: req.user.userId,
        file: req.file,
      });
      const [result] = await conn.query(
        `INSERT INTO rent_payment_submissions
         (rent_payment_id, amount, method, txn_ref, receipt_id, note, submitted_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          rentPaymentId,
          amount,
          method,
          txnRef || null,
          receiptId,
          note || null,
          req.user.userId,
        ],
      );
      await conn.query(
        `INSERT INTO audit_logs
         (tenant_id, user_id, action, entity_type, entity_id, details)
         VALUES (?, ?, 'hostel.rent_payment_submitted',
                 'rent_payment_submission', ?, ?)`,
        [
          req.user.tenantId,
          req.user.userId,
          result.insertId,
          JSON.stringify({
            rentPaymentId,
            amount,
            method,
            hasReference: !!txnRef,
            hasReceipt: !!receiptId,
          }),
        ],
      );
      await notifyTenantManagers(
        conn,
        req.user.tenantId,
        "hostel.rent_payment_submitted",
        `A member submitted ৳${amount.toFixed(2)} for seat ${payments[0].roomNo}-${payments[0].seatLabel} (${payments[0].month}).`,
      );
      await conn.commit();
      res.status(201).json({
        id: result.insertId,
        rentPaymentId,
        amount,
        method,
        status: "pending",
        receiptId,
      });
    } catch (err) {
      await conn.rollback();
      if (err.status) return res.status(err.status).json({ error: err.message });
      throw err;
    } finally {
      conn.release();
    }
  },
);

router.get("/rent-submissions/:id/receipt", async (req, res) => {
  if (req.user.role !== "member") {
    return res.status(403).json({ error: "Not allowed to view this receipt" });
  }
  const id = validId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid submission id" });
  const [rows] = await pool.query(
    `SELECT rf.mime_type, rf.data
     FROM rent_payment_submissions p
     JOIN rent_payments rp ON rp.id = p.rent_payment_id
     JOIN seats s ON s.id = rp.seat_id
     JOIN rooms r ON r.id = s.room_id
     JOIN receipt_files rf ON rf.id = p.receipt_id
     WHERE p.id = ? AND p.submitted_by = ? AND r.tenant_id = ?`,
    [id, req.user.userId, req.user.tenantId],
  );
  if (!rows.length) {
    return res.status(404).json({ error: "Receipt not found" });
  }
  sendReceipt(res, rows[0]);
});

module.exports = router;
