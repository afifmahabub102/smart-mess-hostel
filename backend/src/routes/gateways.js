const { randomUUID } = require("node:crypto");
const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const {
  BkashError,
  BkashPaymentNotCompletedError,
  completePayment,
  createPayment,
  getPublicUrls,
  validateConfiguration,
} = require("../utils/bkash");
const { summarizeRentAmounts } = require("../utils/rent-ledger");
const {
  createNotification,
  notifyTenantManagers,
} = require("../utils/notifications");

const router = express.Router();

function httpError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function parseAmount(value, maximum = 99999999.99) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  const amount = Number(value);
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > maximum ||
    Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7
  ) {
    return null;
  }
  return Math.round(amount * 100) / 100;
}

function validId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function toCents(value) {
  return Math.round(Number(value) * 100);
}

function checkoutRedirect(res, checkoutId) {
  const { clientUrl } = getPublicUrls();
  const url = new URL("/payment-result", clientUrl);
  url.searchParams.set("checkoutId", checkoutId);
  return res.redirect(303, url.toString());
}

async function writeAudit(conn, checkout, action, entityType, entityId, details) {
  await conn.query(
    `INSERT INTO audit_logs
     (tenant_id, user_id, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      checkout.tenantId,
      checkout.userId,
      action,
      entityType,
      entityId,
      JSON.stringify(details),
    ],
  );
}

async function loadCheckout(executor, id, lock = false) {
  const [rows] = await executor.query(
    `SELECT id, tenant_id AS tenantId, user_id AS userId, provider, flow,
            amount, status, payment_id AS paymentId,
            rent_submission_id AS rentSubmissionId,
            provider_payment_id AS providerPaymentId,
            provider_transaction_id AS providerTransactionId,
            TIMESTAMPDIFF(MINUTE, created_at, CURRENT_TIMESTAMP) AS ageMinutes
     FROM gateway_checkouts WHERE id = ?${lock ? " FOR UPDATE" : ""}`,
    [id],
  );
  if (!rows.length) return null;
  return { ...rows[0], amount: Number(rows[0].amount) };
}

async function markCheckoutFailed(checkoutId, reason) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const checkout = await loadCheckout(conn, checkoutId, true);
    if (!checkout || checkout.status !== "initiated") {
      await conn.commit();
      return;
    }

    await conn.query(
      "UPDATE gateway_checkouts SET status = 'failed' WHERE id = ?",
      [checkoutId],
    );
    if (checkout.flow === "monthly_hisab") {
      await conn.query(
        `UPDATE payments SET status = 'failed'
         WHERE id = ? AND status = 'pending'`,
        [checkout.paymentId],
      );
      await writeAudit(
        conn,
        checkout,
        "payment.gateway_failed",
        "payment",
        checkout.paymentId,
        { provider: checkout.provider, reason },
      );
    } else {
      await conn.query(
        `UPDATE rent_payment_submissions
         SET status = 'rejected', review_note = ?,
             reviewed_at = CURRENT_TIMESTAMP
         WHERE id = ? AND status = 'pending'`,
        ["bKash checkout was not completed", checkout.rentSubmissionId],
      );
      await writeAudit(
        conn,
        checkout,
        "hostel.rent_gateway_failed",
        "rent_payment_submission",
        checkout.rentSubmissionId,
        { provider: checkout.provider, reason },
      );
    }
    await createNotification(conn, {
      tenantId: checkout.tenantId,
      userId: checkout.userId,
      type: "payment.gateway_failed",
      message: "Your bKash checkout was not completed. You can try again.",
    });
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function markCheckoutVerified(checkoutId, providerPaymentId, payment) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const checkout = await loadCheckout(conn, checkoutId, true);
    if (!checkout) throw httpError("Gateway checkout not found", 404);
    if (checkout.status === "verified") {
      await conn.commit();
      return;
    }
    if (
      checkout.status !== "initiated" ||
      checkout.providerPaymentId !== providerPaymentId
    ) {
      throw httpError("Gateway checkout is no longer active", 409);
    }

    await conn.query(
      `UPDATE gateway_checkouts
       SET status = 'verified', provider_transaction_id = ?
       WHERE id = ? AND status = 'initiated'`,
      [payment.transactionId, checkoutId],
    );
    if (checkout.flow === "monthly_hisab") {
      const [result] = await conn.query(
        `UPDATE payments SET txn_ref = ?
         WHERE id = ? AND status = 'pending'`,
        [payment.transactionId, checkout.paymentId],
      );
      if (result.affectedRows !== 1) {
        throw httpError("Payment is no longer pending", 409);
      }
      await writeAudit(
        conn,
        checkout,
        "payment.gateway_verified",
        "payment",
        checkout.paymentId,
        { provider: checkout.provider, transactionId: payment.transactionId },
      );
      await notifyTenantManagers(
        conn,
        checkout.tenantId,
        "payment.gateway_verified",
        `A bKash payment of ৳${checkout.amount.toFixed(2)} was verified and is awaiting review.`,
      );
    } else {
      const [result] = await conn.query(
        `UPDATE rent_payment_submissions SET txn_ref = ?
         WHERE id = ? AND status = 'pending'`,
        [payment.transactionId, checkout.rentSubmissionId],
      );
      if (result.affectedRows !== 1) {
        throw httpError("Rent submission is no longer pending", 409);
      }
      await writeAudit(
        conn,
        checkout,
        "hostel.rent_gateway_verified",
        "rent_payment_submission",
        checkout.rentSubmissionId,
        { provider: checkout.provider, transactionId: payment.transactionId },
      );
      await notifyTenantManagers(
        conn,
        checkout.tenantId,
        "hostel.rent_gateway_verified",
        `A bKash rent payment of ৳${checkout.amount.toFixed(2)} was verified and is awaiting review.`,
      );
    }
    await createNotification(conn, {
      tenantId: checkout.tenantId,
      userId: checkout.userId,
      type: "payment.gateway_verified",
      message: "bKash verified your payment. It is awaiting manager confirmation.",
    });
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function createMonthlyCheckout(conn, req, checkoutId, amount, hisabId) {
  if (!hisabId) throw httpError("Valid hisabId is required", 400);
  const [hisabs] = await conn.query(
    `SELECT id, status FROM monthly_hisab
     WHERE id = ? AND tenant_id = ? FOR UPDATE`,
    [hisabId, req.user.tenantId],
  );
  if (!hisabs.length) throw httpError("Monthly hisab not found", 404);
  if (hisabs[0].status !== "open") {
    throw httpError("Payments are locked for this finalized hisab", 409);
  }

  const [members] = await conn.query(
    `SELECT balance FROM hisab_members
     WHERE hisab_id = ? AND user_id = ? FOR UPDATE`,
    [hisabId, req.user.userId],
  );
  if (!members.length) {
    throw httpError("You are not included in this monthly hisab", 400);
  }
  const [[{ pendingAmount }]] = await conn.query(
    `SELECT COALESCE(SUM(amount), 0) AS pendingAmount
     FROM payments
     WHERE hisab_id = ? AND user_id = ? AND status = 'pending'`,
    [hisabId, req.user.userId],
  );
  const dueCents = Math.max(0, toCents(members[0].balance));
  if (toCents(amount) + toCents(pendingAmount) > dueCents) {
    throw httpError(
      "Payment and pending submissions cannot exceed your current amount due",
      409,
    );
  }

  const [paymentResult] = await conn.query(
    `INSERT INTO payments
     (tenant_id, hisab_id, user_id, amount, method, status, recorded_by)
     VALUES (?, ?, ?, ?, 'bkash', 'pending', ?)`,
    [
      req.user.tenantId,
      hisabId,
      req.user.userId,
      amount,
      req.user.userId,
    ],
  );
  await conn.query(
    `INSERT INTO gateway_checkouts
     (id, tenant_id, user_id, provider, flow, amount, payment_id)
     VALUES (?, ?, ?, 'bkash', 'monthly_hisab', ?, ?)`,
    [
      checkoutId,
      req.user.tenantId,
      req.user.userId,
      amount,
      paymentResult.insertId,
    ],
  );
  await conn.query(
    `INSERT INTO audit_logs
     (tenant_id, user_id, action, entity_type, entity_id, details)
     VALUES (?, ?, 'payment.gateway_checkout_created', 'payment', ?, ?)`,
    [
      req.user.tenantId,
      req.user.userId,
      paymentResult.insertId,
      JSON.stringify({ provider: "bkash", hisabId, amount }),
    ],
  );
}

async function createRentCheckout(conn, req, checkoutId, amount) {
  const rentPaymentId = validId(req.body.rentPaymentId);
  if (!rentPaymentId) throw httpError("Invalid rent payment id", 400);
  const note = String(req.body.note ?? "").trim();
  if (note.length > 255) throw httpError("Note is too long", 400);

  const [payments] = await conn.query(
    `SELECT rp.id, rp.amount, rp.status,
            r.room_no AS roomNo, s.seat_label AS seatLabel,
            DATE_FORMAT(rp.month, '%Y-%m') AS month
     FROM rent_payments rp
     JOIN seats s ON s.id = rp.seat_id
     JOIN rooms r ON r.id = s.room_id
     WHERE rp.id = ? AND rp.user_id = ? AND r.tenant_id = ?
     FOR UPDATE`,
    [rentPaymentId, req.user.userId, req.user.tenantId],
  );
  if (!payments.length) throw httpError("Rent record not found", 404);

  const [submissions] = await conn.query(
    `SELECT amount, status FROM rent_payment_submissions
     WHERE rent_payment_id = ? FOR UPDATE`,
    [rentPaymentId],
  );
  const confirmedAmount =
    submissions
      .filter((submission) => submission.status === "confirmed")
      .reduce((sum, submission) => sum + toCents(submission.amount), 0) / 100;
  const pendingAmount =
    submissions
      .filter((submission) => submission.status === "pending")
      .reduce((sum, submission) => sum + toCents(submission.amount), 0) / 100;
  const summary = summarizeRentAmounts({
    amount: payments[0].amount,
    legacyStatus: payments[0].status,
    confirmedAmount,
    pendingAmount,
  });
  if (toCents(amount) > toCents(summary.availableAmount)) {
    throw httpError(
      "Amount exceeds the rent still available to submit",
      409,
    );
  }

  const [submissionResult] = await conn.query(
    `INSERT INTO rent_payment_submissions
     (rent_payment_id, amount, method, note, submitted_by)
     VALUES (?, ?, 'bkash', ?, ?)`,
    [rentPaymentId, amount, note || null, req.user.userId],
  );
  await conn.query(
    `INSERT INTO gateway_checkouts
     (id, tenant_id, user_id, provider, flow, amount, rent_submission_id)
     VALUES (?, ?, ?, 'bkash', 'hostel_rent', ?, ?)`,
    [
      checkoutId,
      req.user.tenantId,
      req.user.userId,
      amount,
      submissionResult.insertId,
    ],
  );
  await conn.query(
    `INSERT INTO audit_logs
     (tenant_id, user_id, action, entity_type, entity_id, details)
     VALUES (?, ?, 'hostel.rent_gateway_checkout_created',
             'rent_payment_submission', ?, ?)`,
    [
      req.user.tenantId,
      req.user.userId,
      submissionResult.insertId,
      JSON.stringify({ provider: "bkash", rentPaymentId, amount }),
    ],
  );
  await notifyTenantManagers(
    conn,
    req.user.tenantId,
    "hostel.rent_payment_submitted",
    `A member started a bKash rent payment of ৳${amount.toFixed(2)} for seat ${payments[0].roomNo}-${payments[0].seatLabel} (${payments[0].month}).`,
  );
}

router.post(
  "/bkash/checkout",
  authenticate,
  requireTenant,
  requireRole("member"),
  async (req, res) => {
    let urls;
    try {
      urls = validateConfiguration();
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }

    const flow = req.body.flow;
    const maximum = flow === "monthly_hisab" ? 10000000 : 99999999.99;
    const amount = parseAmount(req.body.amount, maximum);
    if (!["monthly_hisab", "hostel_rent"].includes(flow)) {
      return res.status(400).json({ error: "Unsupported payment flow" });
    }
    if (amount === null) {
      return res.status(400).json({
        error: "Amount must be positive with at most 2 decimals",
      });
    }

    const checkoutId = randomUUID();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      if (flow === "monthly_hisab") {
        const hisabId = validId(req.body.hisabId);
        await createMonthlyCheckout(conn, req, checkoutId, amount, hisabId);
      } else {
        await createRentCheckout(conn, req, checkoutId, amount);
      }
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    } finally {
      conn.release();
    }

    const callbackUrl = new URL(
      `/api/gateways/bkash/callback/${checkoutId}`,
      urls.apiUrl,
    ).toString();
    try {
      const checkout = await createPayment({
        checkoutId,
        amount,
        callbackUrl,
      });
      await pool.query(
        `UPDATE gateway_checkouts SET provider_payment_id = ?
         WHERE id = ? AND status = 'initiated'`,
        [checkout.paymentId, checkoutId],
      );
      res.status(201).json({
        checkoutId,
        checkoutUrl: checkout.checkoutUrl,
      });
    } catch (error) {
      await markCheckoutFailed(checkoutId, "provider_checkout_creation_failed");
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  },
);

router.get("/bkash/callback/:checkoutId", async (req, res) => {
  const checkoutId = req.params.checkoutId;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      checkoutId,
    )
  ) {
    return res.status(400).json({ error: "Invalid checkout id" });
  }
  const checkout = await loadCheckout(pool, checkoutId);
  if (!checkout || checkout.provider !== "bkash") {
    return res.status(404).json({ error: "Gateway checkout not found" });
  }

  const callbackPaymentId = String(req.query.paymentID ?? "");
  const callbackStatus = String(req.query.status ?? "").toLowerCase();
  if (
    checkout.status === "initiated" &&
    callbackPaymentId === checkout.providerPaymentId &&
    ["failure", "cancel"].includes(callbackStatus)
  ) {
    await markCheckoutFailed(checkoutId, `provider_${callbackStatus}`);
  } else if (
    checkout.status === "initiated" &&
    callbackPaymentId === checkout.providerPaymentId &&
    callbackStatus === "success"
  ) {
    try {
      const payment = await completePayment(checkout);
      await markCheckoutVerified(checkoutId, callbackPaymentId, payment);
    } catch (error) {
      if (error instanceof BkashPaymentNotCompletedError) {
        if (error.terminal) {
          await markCheckoutFailed(checkoutId, "provider_payment_not_completed");
        }
      } else if (error instanceof BkashError) {
        console.error("bKash callback verification failed:", error.message);
      } else {
        throw error;
      }
    }
  }
  return checkoutRedirect(res, checkoutId);
});

router.get(
  "/checkouts/:id",
  authenticate,
  requireTenant,
  requireRole("member"),
  async (req, res) => {
    const id = req.params.id;
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        id,
      )
    ) {
      return res.status(400).json({ error: "Invalid checkout id" });
    }
    let checkout = await loadCheckout(pool, id);
    if (
      !checkout ||
      Number(checkout.tenantId) !== Number(req.user.tenantId) ||
      Number(checkout.userId) !== Number(req.user.userId)
    ) {
      return res.status(404).json({ error: "Gateway checkout not found" });
    }

    if (
      req.query.reconcile === "1" &&
      checkout.status === "initiated" &&
      checkout.provider === "bkash" &&
      checkout.providerPaymentId
    ) {
      try {
        const payment = await completePayment(checkout);
        await markCheckoutVerified(id, checkout.providerPaymentId, payment);
      } catch (error) {
        if (error instanceof BkashPaymentNotCompletedError) {
          if (error.terminal || Number(checkout.ageMinutes) >= 1440) {
            await markCheckoutFailed(id, "provider_payment_expired");
          }
        } else {
          if (error instanceof BkashError) {
            console.error("bKash status reconciliation failed:", error.message);
          } else {
            throw error;
          }
        }
      }
    }

    const [rows] = await pool.query(
      `SELECT id, provider, flow, amount, status,
              DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS createdAt
       FROM gateway_checkouts
       WHERE id = ? AND tenant_id = ? AND user_id = ?`,
      [id, req.user.tenantId, req.user.userId],
    );
    if (!rows.length) {
      return res.status(404).json({ error: "Gateway checkout not found" });
    }
    res.json({
      ...rows[0],
      amount: Number(rows[0].amount),
    });
  },
);

module.exports = router;
