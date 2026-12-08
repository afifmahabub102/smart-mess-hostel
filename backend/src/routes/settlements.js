const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { createSettlements } = require("../utils/settlements");

const router = express.Router();
router.use(authenticate, requireTenant);

async function loadSettlements(conn, tenantId, hisabId) {
  const [rows] = await conn.query(
    `SELECT s.id, s.hisab_id AS hisabId, s.from_user AS fromUser,
            from_member.name AS fromName, s.to_user AS toUser,
            to_member.name AS toName, s.amount, s.is_paid AS isPaid
     FROM settlements s
     JOIN monthly_hisab h ON h.id = s.hisab_id
     JOIN users from_member ON from_member.id = s.from_user
     JOIN users to_member ON to_member.id = s.to_user
     WHERE h.tenant_id = ? AND s.hisab_id = ?
     ORDER BY s.id`,
    [tenantId, hisabId],
  );
  return rows.map((row) => ({
    ...row,
    hisabId: Number(row.hisabId),
    fromUser: Number(row.fromUser),
    toUser: Number(row.toUser),
    amount: Number(row.amount),
    isPaid: Boolean(row.isPaid),
  }));
}

async function loadSettlementState(conn, tenantId, hisabId) {
  const [rows] = await conn.query(
    `SELECT EXISTS (
       SELECT 1 FROM hisab_members
       WHERE hisab_id = ? AND balance <> 0
     ) AS hasOutstandingBalance`,
    [hisabId],
  );
  return {
    settlements: await loadSettlements(conn, tenantId, hisabId),
    hasOutstandingBalance: Boolean(rows[0].hasOutstandingBalance),
  };
}

function validHisabId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

router.get("/", requireRole("member", "manager"), async (req, res) => {
  const hisabId = validHisabId(req.query.hisabId);
  if (!hisabId)
    return res.status(400).json({ error: "Valid hisabId is required" });

  const [hisabs] = await pool.query(
    "SELECT id, status FROM monthly_hisab WHERE id = ? AND tenant_id = ?",
    [hisabId, req.user.tenantId],
  );
  if (!hisabs.length)
    return res.status(404).json({ error: "Monthly hisab not found" });
  if (hisabs[0].status !== "finalized")
    return res.status(409).json({ error: "Settlement requires a finalized hisab" });

  res.json(
    await loadSettlementState(pool, req.user.tenantId, hisabId),
  );
});

router.post("/generate", requireRole("manager"), async (req, res) => {
  const hisabId = validHisabId(req.body.hisabId);
  if (!hisabId)
    return res.status(400).json({ error: "Valid hisabId is required" });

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
    if (hisabs[0].status !== "finalized") {
      const error = new Error("Settlement requires a finalized hisab");
      error.status = 409;
      throw error;
    }

    const [existing] = await conn.query(
      "SELECT id FROM settlements WHERE hisab_id = ? LIMIT 1",
      [hisabId],
    );
    if (!existing.length) {
      const [members] = await conn.query(
        `SELECT user_id AS userId, balance
         FROM hisab_members WHERE hisab_id = ? ORDER BY user_id FOR UPDATE`,
        [hisabId],
      );
      const settlements = createSettlements(members);

      if (settlements.length) {
        await conn.query(
          `INSERT INTO settlements (hisab_id, from_user, to_user, amount)
           VALUES ?`,
          [
            settlements.map((settlement) => [
              hisabId,
              settlement.fromUser,
              settlement.toUser,
              settlement.amount,
            ]),
          ],
        );
        await conn.query(
          `INSERT INTO audit_logs
           (tenant_id, user_id, action, entity_type, entity_id, details)
           VALUES (?, ?, 'settlements.generated', 'monthly_hisab', ?, ?)`,
          [
            req.user.tenantId,
            req.user.userId,
            hisabId,
            JSON.stringify({ count: settlements.length }),
          ],
        );
      }
    }

    const state = await loadSettlementState(
      conn,
      req.user.tenantId,
      hisabId,
    );
    await conn.commit();
    res.json(state);
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  } finally {
    conn.release();
  }
});

router.patch("/:id/paid", requireRole("manager"), async (req, res) => {
  const id = validHisabId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid settlement id" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT s.id, s.hisab_id AS hisabId, s.from_user AS fromUser,
              s.to_user AS toUser, s.amount, s.is_paid AS isPaid
       FROM settlements s
       JOIN monthly_hisab h ON h.id = s.hisab_id
       WHERE s.id = ? AND h.tenant_id = ? AND h.status = 'finalized'
       FOR UPDATE`,
      [id, req.user.tenantId],
    );
    if (!rows.length) {
      const error = new Error("Settlement not found");
      error.status = 404;
      throw error;
    }

    const settlement = rows[0];
    if (!settlement.isPaid) {
      await conn.query("UPDATE settlements SET is_paid = 1 WHERE id = ?", [id]);
      await conn.query(
        `INSERT INTO audit_logs
         (tenant_id, user_id, action, entity_type, entity_id, details)
         VALUES (?, ?, 'settlement.paid', 'settlement', ?, ?)`,
        [
          req.user.tenantId,
          req.user.userId,
          id,
          JSON.stringify({
            hisabId: Number(settlement.hisabId),
            fromUser: Number(settlement.fromUser),
            toUser: Number(settlement.toUser),
            amount: Number(settlement.amount),
          }),
        ],
      );
    }

    await conn.commit();
    res.json({ id, isPaid: true });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = router;
