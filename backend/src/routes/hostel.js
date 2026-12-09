const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { monthRange } = require("../utils/month");
const { createNotification } = require("../utils/notifications");
const { sendReceipt } = require("../utils/receipts");
const {
  getRentLedger,
  getRentSubmissions,
  summarizeRentAmounts,
} = require("../utils/rent-ledger");

const router = express.Router();
router.use(authenticate, requireTenant, requireRole("hostel_manager"));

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
    amount < 0 ||
    amount > MAX_AMOUNT ||
    Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7
  ) {
    return null;
  }
  return Math.round(amount * 100) / 100;
}

function validCapacity(value) {
  const capacity = Number(value);
  return Number.isInteger(capacity) && capacity >= 1 && capacity <= 100
    ? capacity
    : null;
}

function roomValues(body) {
  const roomNo = String(body.roomNo ?? "").trim();
  const capacity = validCapacity(body.capacity);
  if (!roomNo || roomNo.length > 20) {
    const error = new Error("Room number is required (max 20 characters)");
    error.status = 400;
    throw error;
  }
  if (capacity === null) {
    const error = new Error("Capacity must be between 1 and 100");
    error.status = 400;
    throw error;
  }
  return { roomNo, capacity };
}

function validMonth(value) {
  const range = monthRange(value);
  if (!range) {
    const error = new Error("month must be a valid YYYY-MM");
    error.status = 400;
    throw error;
  }
  return range;
}

async function writeAudit(conn, tenantId, userId, action, entityType, entityId, details) {
  await conn.query(
    `INSERT INTO audit_logs
     (tenant_id, user_id, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      tenantId,
      userId,
      action,
      entityType,
      entityId,
      details ? JSON.stringify(details) : null,
    ],
  );
}

router.get("/rooms", async (req, res) => {
  const [rows] = await pool.query(
    `SELECT r.id AS roomId, r.room_no AS roomNo, r.capacity,
            s.id AS seatId, s.seat_label AS seatLabel,
            s.user_id AS userId, u.name AS userName,
            s.monthly_rent AS monthlyRent
     FROM rooms r
     LEFT JOIN seats s ON s.room_id = r.id
     LEFT JOIN users u ON u.id = s.user_id
     WHERE r.tenant_id = ?
     ORDER BY r.room_no, CAST(s.seat_label AS UNSIGNED), s.seat_label`,
    [req.user.tenantId],
  );
  const rooms = new Map();
  for (const row of rows) {
    if (!rooms.has(row.roomId)) {
      rooms.set(row.roomId, {
        id: Number(row.roomId),
        roomNo: row.roomNo,
        capacity: Number(row.capacity),
        seats: [],
      });
    }
    if (row.seatId !== null) {
      rooms.get(row.roomId).seats.push({
        id: Number(row.seatId),
        label: row.seatLabel,
        userId: row.userId === null ? null : Number(row.userId),
        userName: row.userName,
        monthlyRent: Number(row.monthlyRent),
      });
    }
  }
  res.json({ rooms: [...rooms.values()] });
});

router.post("/rooms", async (req, res) => {
  let values;
  try {
    values = roomValues(req.body);
  } catch (err) {
    return res.status(err.status).json({ error: err.message });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      "INSERT INTO rooms (tenant_id, room_no, capacity) VALUES (?, ?, ?)",
      [req.user.tenantId, values.roomNo, values.capacity],
    );
    for (let label = 1; label <= values.capacity; label++) {
      await conn.query(
        "INSERT INTO seats (room_id, seat_label) VALUES (?, ?)",
        [result.insertId, String(label)],
      );
    }
    await writeAudit(
      conn,
      req.user.tenantId,
      req.user.userId,
      "hostel.room_created",
      "room",
      result.insertId,
      values,
    );
    await conn.commit();
    res.status(201).json({
      id: result.insertId,
      ...values,
      seats: values.capacity,
    });
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "That room number already exists" });
    }
    throw err;
  } finally {
    conn.release();
  }
});

router.patch("/rooms/:id", async (req, res) => {
  const id = validId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid room id" });
  let values;
  try {
    values = roomValues(req.body);
  } catch (err) {
    return res.status(err.status).json({ error: err.message });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rooms] = await conn.query(
      "SELECT id, capacity FROM rooms WHERE id = ? AND tenant_id = ? FOR UPDATE",
      [id, req.user.tenantId],
    );
    if (!rooms.length) {
      const error = new Error("Room not found");
      error.status = 404;
      throw error;
    }
    const [seats] = await conn.query(
      `SELECT id, seat_label AS seatLabel, user_id AS userId
       FROM seats WHERE room_id = ? FOR UPDATE`,
      [id],
    );
    const excessSeats = seats.filter(
      (seat) => Number(seat.seatLabel) > values.capacity,
    );
    if (excessSeats.some((seat) => seat.userId !== null)) {
      const error = new Error("Unassign occupied seats before reducing capacity");
      error.status = 409;
      throw error;
    }
    if (excessSeats.length) {
      const ids = excessSeats.map((seat) => Number(seat.id));
      const placeholders = ids.map(() => "?").join(", ");
      const [payments] = await conn.query(
        `SELECT seat_id AS seatId FROM rent_payments
         WHERE seat_id IN (${placeholders}) LIMIT 1`,
        ids,
      );
      if (payments.length) {
        const error = new Error(
          "Capacity cannot be reduced because those seats have rent history",
        );
        error.status = 409;
        throw error;
      }
      await conn.query(
        `DELETE FROM seats WHERE id IN (${placeholders})`,
        ids,
      );
    }
    const currentLabels = new Set(
      seats
        .filter((seat) => Number(seat.seatLabel) <= values.capacity)
        .map((seat) => Number(seat.seatLabel)),
    );
    for (let label = 1; label <= values.capacity; label++) {
      if (!currentLabels.has(label)) {
        await conn.query(
          "INSERT INTO seats (room_id, seat_label) VALUES (?, ?)",
          [id, String(label)],
        );
      }
    }
    await conn.query(
      "UPDATE rooms SET room_no = ?, capacity = ? WHERE id = ? AND tenant_id = ?",
      [values.roomNo, values.capacity, id, req.user.tenantId],
    );
    await writeAudit(
      conn,
      req.user.tenantId,
      req.user.userId,
      "hostel.room_updated",
      "room",
      id,
      values,
    );
    await conn.commit();
    res.json({ id, ...values });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "That room number already exists" });
    }
    throw err;
  } finally {
    conn.release();
  }
});

router.delete("/rooms/:id", async (req, res) => {
  const id = validId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid room id" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rooms] = await conn.query(
      "SELECT id, room_no AS roomNo FROM rooms WHERE id = ? AND tenant_id = ? FOR UPDATE",
      [id, req.user.tenantId],
    );
    if (!rooms.length) {
      const error = new Error("Room not found");
      error.status = 404;
      throw error;
    }
    const [seats] = await conn.query(
      "SELECT id, user_id AS userId FROM seats WHERE room_id = ? FOR UPDATE",
      [id],
    );
    if (seats.some((seat) => seat.userId !== null)) {
      const error = new Error("Unassign all room seats before deleting the room");
      error.status = 409;
      throw error;
    }
    if (seats.length) {
      const ids = seats.map((seat) => Number(seat.id));
      const placeholders = ids.map(() => "?").join(", ");
      const [payments] = await conn.query(
        `SELECT seat_id AS seatId FROM rent_payments
         WHERE seat_id IN (${placeholders}) LIMIT 1`,
        ids,
      );
      if (payments.length) {
        const error = new Error(
          "Room cannot be deleted because its seats have rent history",
        );
        error.status = 409;
        throw error;
      }
      await conn.query(`DELETE FROM seats WHERE id IN (${placeholders})`, ids);
    }
    await conn.query(
      "DELETE FROM rooms WHERE id = ? AND tenant_id = ?",
      [id, req.user.tenantId],
    );
    await writeAudit(
      conn,
      req.user.tenantId,
      req.user.userId,
      "hostel.room_deleted",
      "room",
      id,
      { roomNo: rooms[0].roomNo },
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

router.patch("/seats/:id", async (req, res) => {
  const id = validId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid seat id" });
  if (!Object.prototype.hasOwnProperty.call(req.body, "userId")) {
    return res.status(400).json({ error: "userId is required" });
  }
  const userId =
    req.body.userId === null || req.body.userId === ""
      ? null
      : validId(req.body.userId);
  const monthlyRent = parseAmount(req.body.monthlyRent);
  if (req.body.userId !== null && req.body.userId !== "" && userId === null) {
    return res.status(400).json({ error: "Invalid member id" });
  }
  if (monthlyRent === null) {
    return res.status(400).json({
      error: "Monthly rent must be a non-negative amount with at most 2 decimals",
    });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (userId !== null) {
      const [memberships] = await conn.query(
        `SELECT user_id FROM memberships
         WHERE tenant_id = ? AND user_id = ? AND status = 'active'
           AND role = 'member' FOR UPDATE`,
        [req.user.tenantId, userId],
      );
      if (!memberships.length) {
        const error = new Error("Choose an active member of this hostel");
        error.status = 400;
        throw error;
      }
    }

    const [seats] = await conn.query(
      `SELECT s.id, s.user_id AS userId, s.monthly_rent AS monthlyRent,
              s.seat_label AS seatLabel, r.room_no AS roomNo
       FROM seats s JOIN rooms r ON r.id = s.room_id
       WHERE s.id = ? AND r.tenant_id = ? FOR UPDATE`,
      [id, req.user.tenantId],
    );
    if (!seats.length) {
      const error = new Error("Seat not found");
      error.status = 404;
      throw error;
    }
    const current = seats[0];
    if (userId !== null) {
      const [assigned] = await conn.query(
        `SELECT s.id FROM seats s
         JOIN rooms r ON r.id = s.room_id
         WHERE r.tenant_id = ? AND s.user_id = ? AND s.id <> ?
         FOR UPDATE`,
        [req.user.tenantId, userId, id],
      );
      if (assigned.length) {
        const error = new Error("This member already has a seat assigned");
        error.status = 409;
        throw error;
      }
    }

    await conn.query(
      "UPDATE seats SET user_id = ?, monthly_rent = ? WHERE id = ?",
      [userId, monthlyRent, id],
    );
    await writeAudit(
      conn,
      req.user.tenantId,
      req.user.userId,
      "hostel.seat_updated",
      "seat",
      id,
      {
        roomNo: current.roomNo,
        seatLabel: current.seatLabel,
        previousUserId: current.userId,
        userId,
        monthlyRent,
      },
    );

    if (current.userId !== userId) {
      if (current.userId !== null) {
        await createNotification(conn, {
          tenantId: req.user.tenantId,
          userId: Number(current.userId),
          type: "hostel.seat_unassigned",
          message: `Your seat ${current.roomNo}-${current.seatLabel} has been unassigned.`,
        });
      }
      if (userId !== null) {
        await createNotification(conn, {
          tenantId: req.user.tenantId,
          userId,
          type: "hostel.seat_assigned",
          message: `You have been assigned seat ${current.roomNo}-${current.seatLabel}.`,
        });
      }
    } else if (
      userId !== null &&
      Number(current.monthlyRent) !== monthlyRent
    ) {
      await createNotification(conn, {
        tenantId: req.user.tenantId,
        userId,
        type: "hostel.rent_changed",
        message: `Your monthly rent for seat ${current.roomNo}-${current.seatLabel} is now ৳${monthlyRent.toFixed(2)}.`,
      });
    }

    await conn.commit();
    res.json({ id, userId, monthlyRent });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  } finally {
    conn.release();
  }
});

router.get("/rent", async (req, res) => {
  let range;
  try {
    range = validMonth(req.query.month);
  } catch (err) {
    return res.status(err.status).json({ error: err.message });
  }
  const dues = await getRentLedger(pool, {
    tenantId: req.user.tenantId,
    month: range.from,
  });
  const submissions = await getRentSubmissions(pool, {
    tenantId: req.user.tenantId,
    month: range.from,
  });
  const submissionsByRent = new Map();
  for (const submission of submissions) {
    const list = submissionsByRent.get(submission.rentPaymentId) || [];
    list.push(submission);
    submissionsByRent.set(submission.rentPaymentId, list);
  }
  res.json({
    month: range.month,
    dues: dues.map((due) => ({
      ...due,
      submissions: submissionsByRent.get(due.id) || [],
    })),
  });
});

router.post("/rent/generate", async (req, res) => {
  let range;
  try {
    range = validMonth(req.body.month);
  } catch (err) {
    return res.status(err.status).json({ error: err.message });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [seats] = await conn.query(
      `SELECT s.id AS seatId, s.user_id AS userId, s.monthly_rent AS amount,
              r.room_no AS roomNo, s.seat_label AS seatLabel
       FROM seats s
       JOIN rooms r ON r.id = s.room_id
       JOIN memberships m
         ON m.tenant_id = r.tenant_id AND m.user_id = s.user_id
        AND m.status = 'active' AND m.role = 'member'
       WHERE r.tenant_id = ? AND s.user_id IS NOT NULL AND s.monthly_rent > 0
       ORDER BY r.room_no, CAST(s.seat_label AS UNSIGNED), s.seat_label
       FOR UPDATE`,
      [req.user.tenantId],
    );

    let created = 0;
    for (const seat of seats) {
      const [existing] = await conn.query(
        `SELECT id FROM rent_payments
         WHERE seat_id = ? AND month = ? FOR UPDATE`,
        [seat.seatId, range.from],
      );
      if (existing.length) continue;

      await conn.query(
        `INSERT INTO rent_payments (seat_id, user_id, month, amount)
         VALUES (?, ?, ?, ?)`,
        [seat.seatId, seat.userId, range.from, seat.amount],
      );
      await createNotification(conn, {
        tenantId: req.user.tenantId,
        userId: Number(seat.userId),
        type: "hostel.rent_due",
        message: `Rent of ৳${Number(seat.amount).toFixed(2)} is due for seat ${seat.roomNo}-${seat.seatLabel} for ${range.month}.`,
      });
      created += 1;
    }

    await writeAudit(
      conn,
      req.user.tenantId,
      req.user.userId,
      "hostel.rent_generated",
      "rent_payment",
      null,
      { month: range.month, created },
    );
    await conn.commit();
    res.json({ month: range.month, created });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

router.get("/rent/submissions/:id/receipt", async (req, res) => {
  const id = validId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid submission id" });
  const [rows] = await pool.query(
    `SELECT rf.mime_type, rf.data
     FROM rent_payment_submissions p
     JOIN rent_payments rp ON rp.id = p.rent_payment_id
     JOIN seats s ON s.id = rp.seat_id
     JOIN rooms r ON r.id = s.room_id
     JOIN receipt_files rf ON rf.id = p.receipt_id
     WHERE p.id = ? AND r.tenant_id = ?`,
    [id, req.user.tenantId],
  );
  if (!rows.length) {
    return res.status(404).json({ error: "Receipt not found" });
  }
  sendReceipt(res, rows[0]);
});

router.patch("/rent/submissions/:id", async (req, res) => {
  const id = validId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid submission id" });
  const { status } = req.body;
  const reviewNote = String(req.body.reviewNote ?? "").trim();
  if (!["confirmed", "rejected"].includes(status)) {
    return res.status(400).json({
      error: "status must be confirmed or rejected",
    });
  }
  if (reviewNote.length > 255) {
    return res.status(400).json({
      error: "Review note can be at most 255 characters",
    });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [references] = await conn.query(
      `SELECT p.rent_payment_id AS rentPaymentId
       FROM rent_payment_submissions p
       JOIN rent_payments rp ON rp.id = p.rent_payment_id
       JOIN seats s ON s.id = rp.seat_id
       JOIN rooms r ON r.id = s.room_id
       WHERE p.id = ? AND r.tenant_id = ?`,
      [id, req.user.tenantId],
    );
    if (!references.length) {
      const error = new Error("Rent payment submission not found");
      error.status = 404;
      throw error;
    }

    const rentPaymentId = Number(references[0].rentPaymentId);
    const [payments] = await conn.query(
      `SELECT rp.id, rp.user_id AS userId, rp.amount, rp.status,
              r.room_no AS roomNo, s.seat_label AS seatLabel,
              DATE_FORMAT(rp.month, '%Y-%m') AS month
       FROM rent_payments rp
       JOIN seats s ON s.id = rp.seat_id
       JOIN rooms r ON r.id = s.room_id
       WHERE rp.id = ? AND r.tenant_id = ? FOR UPDATE`,
      [rentPaymentId, req.user.tenantId],
    );
    const rent = payments[0];
    const [submissions] = await conn.query(
      `SELECT p.id, p.amount, p.status, gc.status AS gatewayStatus
       FROM rent_payment_submissions p
       LEFT JOIN gateway_checkouts gc ON gc.rent_submission_id = p.id
       WHERE p.rent_payment_id = ? ORDER BY p.id FOR UPDATE`,
      [rentPaymentId],
    );
    const submission = submissions.find((row) => Number(row.id) === id);
    if (!submission) {
      const error = new Error("Rent payment submission not found");
      error.status = 404;
      throw error;
    }
    if (submission.status !== "pending") {
      const error = new Error("Only pending submissions can be reviewed");
      error.status = 409;
      throw error;
    }
    if (submission.gatewayStatus === "initiated") {
      const error = new Error(
        "Wait for bKash to complete or expire this checkout before reviewing it",
      );
      error.status = 409;
      throw error;
    }

    const reviewedSubmissions = submissions.map((row) => ({
      ...row,
      status: Number(row.id) === id ? status : row.status,
    }));
    const confirmedAmount = reviewedSubmissions
      .filter((row) => row.status === "confirmed")
      .reduce(
        (sum, row) => sum + Math.round(Number(row.amount) * 100),
        0,
      ) / 100;
    if (
      Math.round(confirmedAmount * 100) >
      Math.round(Number(rent.amount) * 100)
    ) {
      const error = new Error(
        "Confirming this submission would exceed the rent amount",
      );
      error.status = 409;
      throw error;
    }
    const pendingAmount = reviewedSubmissions
      .filter((row) => row.status === "pending")
      .reduce(
        (sum, row) => sum + Math.round(Number(row.amount) * 100),
        0,
      ) / 100;
    const summary = summarizeRentAmounts({
      amount: rent.amount,
      legacyStatus: rent.status,
      confirmedAmount,
      pendingAmount,
    });
    const paidAt = summary.status === "paid" ? new Date() : null;

    await conn.query(
      `UPDATE rent_payment_submissions
       SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, req.user.userId, reviewNote || null, id],
    );
    await conn.query(
      `UPDATE rent_payments SET status = ?, paid_at = ? WHERE id = ?`,
      [summary.status === "paid" ? "paid" : "due", paidAt, rentPaymentId],
    );
    await writeAudit(
      conn,
      req.user.tenantId,
      req.user.userId,
      `hostel.rent_submission_${status}`,
      "rent_payment_submission",
      id,
      {
        rentPaymentId,
        userId: Number(rent.userId),
        amount: Number(submission.amount),
        submissionStatus: status,
        reviewNote: reviewNote || null,
      },
    );
    await createNotification(conn, {
      tenantId: req.user.tenantId,
      userId: Number(rent.userId),
      type: `hostel.rent_submission_${status}`,
      message:
        status === "confirmed"
          ? `Your rent payment of ৳${Number(submission.amount).toFixed(2)} for ${rent.month} was confirmed.`
          : `Your rent payment submission for ${rent.month} was rejected. Check rent history for the manager's note.`,
    });
    await conn.commit();
    res.json({ id, rentPaymentId, status, rentStatus: summary.status });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = router;
