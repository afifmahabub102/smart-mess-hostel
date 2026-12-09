function toCents(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
}

function summarizeRentAmounts({
  amount,
  legacyStatus,
  confirmedAmount = 0,
  pendingAmount = 0,
}) {
  const totalCents = toCents(amount);
  const confirmedCents = toCents(confirmedAmount);
  const pendingCents = toCents(pendingAmount);
  const legacyPaid = legacyStatus === "paid" && confirmedCents === 0;
  const paidCents = legacyPaid ? totalCents : confirmedCents;
  const remainingCents = Math.max(0, totalCents - paidCents);
  const availableCents = Math.max(0, remainingCents - pendingCents);
  const status =
    remainingCents === 0
      ? "paid"
      : pendingCents > 0
        ? "pending"
        : paidCents > 0
          ? "partial"
          : "due";

  return {
    amount: totalCents / 100,
    confirmedAmount: paidCents / 100,
    pendingAmount: pendingCents / 100,
    remainingAmount: remainingCents / 100,
    availableAmount: availableCents / 100,
    legacyPaid,
    status,
  };
}

async function getRentLedger(
  executor,
  { tenantId, month = null, userId = null, limit = null },
) {
  const conditions = ["r.tenant_id = ?"];
  const values = [tenantId];
  if (month) {
    conditions.push("rp.month = ?");
    values.push(month);
  }
  if (userId !== null) {
    conditions.push("rp.user_id = ?");
    values.push(userId);
  }
  const limitClause = Number.isInteger(limit) ? "LIMIT ?" : "";
  if (limitClause) values.push(limit);

  const [rows] = await executor.query(
    `SELECT rp.id, rp.seat_id AS seatId, rp.user_id AS userId,
            u.name AS userName, r.room_no AS roomNo,
            s.seat_label AS seatLabel, rp.amount,
            rp.status AS legacyStatus,
            DATE_FORMAT(rp.month, '%Y-%m') AS month,
            DATE_FORMAT(rp.paid_at, '%Y-%m-%d %H:%i:%s') AS legacyPaidAt,
            COALESCE((
              SELECT SUM(p.amount) FROM rent_payment_submissions p
              WHERE p.rent_payment_id = rp.id AND p.status = 'confirmed'
            ), 0) AS confirmedAmount,
            COALESCE((
              SELECT SUM(p.amount) FROM rent_payment_submissions p
              WHERE p.rent_payment_id = rp.id AND p.status = 'pending'
            ), 0) AS pendingAmount,
            (
              SELECT DATE_FORMAT(p.reviewed_at, '%Y-%m-%d %H:%i:%s')
              FROM rent_payment_submissions p
              WHERE p.rent_payment_id = rp.id AND p.status = 'confirmed'
              ORDER BY p.reviewed_at DESC, p.id DESC LIMIT 1
            ) AS confirmedAt,
            (
              SELECT reviewer.name
              FROM rent_payment_submissions p
              LEFT JOIN users reviewer ON reviewer.id = p.reviewed_by
              WHERE p.rent_payment_id = rp.id AND p.status = 'confirmed'
              ORDER BY p.reviewed_at DESC, p.id DESC LIMIT 1
            ) AS confirmedBy
     FROM rent_payments rp
     JOIN seats s ON s.id = rp.seat_id
     JOIN rooms r ON r.id = s.room_id
     JOIN users u ON u.id = rp.user_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY rp.month DESC, r.room_no, CAST(s.seat_label AS UNSIGNED),
              s.seat_label, rp.id DESC
     ${limitClause}`,
    values,
  );

  return rows.map((row) => {
    const summary = summarizeRentAmounts({
      amount: row.amount,
      legacyStatus: row.legacyStatus,
      confirmedAmount: row.confirmedAmount,
      pendingAmount: row.pendingAmount,
    });
    return {
      ...row,
      id: Number(row.id),
      seatId: Number(row.seatId),
      userId: Number(row.userId),
      ...summary,
      paidAt:
        summary.status === "paid"
          ? summary.legacyPaid
            ? row.legacyPaidAt
            : row.confirmedAt
          : null,
    };
  });
}

async function getRentSubmissions(
  executor,
  { tenantId, month = null, userId = null, rentPaymentIds = null },
) {
  if (Array.isArray(rentPaymentIds) && rentPaymentIds.length === 0) return [];
  const conditions = ["r.tenant_id = ?"];
  const values = [tenantId];
  if (month) {
    conditions.push("rp.month = ?");
    values.push(month);
  }
  if (userId !== null) {
    conditions.push("p.submitted_by = ?");
    values.push(userId);
  }
  if (Array.isArray(rentPaymentIds)) {
    conditions.push(
      `p.rent_payment_id IN (${rentPaymentIds.map(() => "?").join(", ")})`,
    );
    values.push(...rentPaymentIds);
  }
  const [rows] = await executor.query(
    `SELECT p.id, p.rent_payment_id AS rentPaymentId, p.amount,
            p.method, p.txn_ref AS txnRef, p.receipt_id AS receiptId,
            p.note, p.status, p.submitted_by AS submittedBy,
            submitter.name AS submittedByName,
            p.reviewed_by AS reviewedBy, reviewer.name AS reviewedByName,
            p.review_note AS reviewNote, gc.status AS gatewayStatus,
            DATE_FORMAT(p.created_at, '%Y-%m-%d %H:%i:%s') AS createdAt,
            DATE_FORMAT(p.reviewed_at, '%Y-%m-%d %H:%i:%s') AS reviewedAt
     FROM rent_payment_submissions p
     LEFT JOIN gateway_checkouts gc ON gc.rent_submission_id = p.id
     JOIN rent_payments rp ON rp.id = p.rent_payment_id
     JOIN seats s ON s.id = rp.seat_id
     JOIN rooms r ON r.id = s.room_id
     JOIN users submitter ON submitter.id = p.submitted_by
     LEFT JOIN users reviewer ON reviewer.id = p.reviewed_by
     WHERE ${conditions.join(" AND ")}
     ORDER BY p.created_at DESC, p.id DESC`,
    values,
  );
  return rows.map((row) => ({
    ...row,
    id: Number(row.id),
    rentPaymentId: Number(row.rentPaymentId),
    amount: Number(row.amount),
    receiptId: row.receiptId === null ? null : Number(row.receiptId),
    submittedBy: Number(row.submittedBy),
    reviewedBy: row.reviewedBy === null ? null : Number(row.reviewedBy),
  }));
}

module.exports = { getRentLedger, getRentSubmissions, summarizeRentAmounts };
