const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { monthRange } = require("../utils/month");
const { todayDhaka } = require("../utils/time");
const { calculateMonthlyHisab } = require("../utils/hisab");

const router = express.Router();
router.use(
  authenticate,
  requireTenant,
  requireRole("member", "manager"),
);

function requestedRange(month) {
  const range = monthRange(month);
  if (!range) return null;
  if (range.month > todayDhaka().slice(0, 7)) return null;
  return range;
}

async function loadCalculation(conn, tenantId, range, hisabId) {
  const [members] = await conn.query(
    `SELECT m.user_id AS userId, u.name,
            DATE_FORMAT(m.joined_at, '%Y-%m-%d') AS joinedDate,
            1 AS countDefaults
     FROM memberships m
     JOIN users u ON u.id = m.user_id
     WHERE m.tenant_id = ? AND m.status = 'active'
     ORDER BY m.user_id`,
    [tenantId],
  );
  const [meals] = await conn.query(
    `SELECT user_id AS userId, DATE_FORMAT(meal_date, '%Y-%m-%d') AS date,
            breakfast, lunch, dinner
     FROM meals
     WHERE tenant_id = ? AND meal_date >= ? AND meal_date < ?`,
    [tenantId, range.from, range.to],
  );
  const [bazarEntries] = await conn.query(
    `SELECT bought_by AS userId, total_amount AS amount
     FROM bazar_entries
     WHERE tenant_id = ? AND bazar_date >= ? AND bazar_date < ?`,
    [tenantId, range.from, range.to],
  );
  const [expenses] = await conn.query(
    `SELECT created_by AS userId, amount
     FROM expenses
     WHERE tenant_id = ? AND expense_date >= ? AND expense_date < ?`,
    [tenantId, range.from, range.to],
  );

  let existingMembers = [];
  let payments = [];
  if (hisabId) {
    [existingMembers] = await conn.query(
      "SELECT user_id AS userId FROM hisab_members WHERE hisab_id = ?",
      [hisabId],
    );
    [payments] = await conn.query(
      `SELECT user_id AS userId, amount
       FROM payments
       WHERE hisab_id = ? AND status = 'confirmed'
       ORDER BY created_at, id`,
      [hisabId],
    );
  }

  const memberById = new Map(
    members.map((member) => [Number(member.userId), member]),
  );
  const sourceIds = [
    ...meals.map((row) => row.userId),
    ...bazarEntries.map((row) => row.userId),
    ...expenses.map((row) => row.userId),
    ...existingMembers.map((row) => row.userId),
    ...payments.map((row) => row.userId),
  ];
  for (const rawId of sourceIds) {
    const userId = Number(rawId);
    if (!memberById.has(userId)) {
      memberById.set(userId, {
        userId,
        name: `Member ${userId}`,
        joinedDate: range.from,
        countDefaults: false,
      });
    }
  }

  return calculateMonthlyHisab({
    from: range.from,
    to: range.to,
    today: todayDhaka(),
    members: [...memberById.values()],
    meals,
    bazarEntries,
    expenses,
    payments,
  });
}

async function getSavedHisab(conn, tenantId, range) {
  const [rows] = await conn.query(
    `SELECT id, DATE_FORMAT(month, '%Y-%m') AS month, total_bazar AS totalBazar,
            total_expense AS totalExpense, total_meals AS totalMeals,
            meal_rate AS mealRate, status,
            DATE_FORMAT(finalized_at, '%Y-%m-%d %H:%i:%s') AS finalizedAt
     FROM monthly_hisab WHERE tenant_id = ? AND month = ?`,
    [tenantId, range.from],
  );
  if (!rows.length) return null;

  const hisab = rows[0];
  const [members] = await conn.query(
    `SELECT hm.user_id AS userId, u.name, hm.meals, hm.cost, hm.paid, hm.balance
     FROM hisab_members hm JOIN users u ON u.id = hm.user_id
     WHERE hm.hisab_id = ? ORDER BY u.name, hm.user_id`,
    [hisab.id],
  );
  return {
    ...hisab,
    totalBazar: Number(hisab.totalBazar),
    totalExpense: Number(hisab.totalExpense),
    totalMeals: Number(hisab.totalMeals),
    mealRate: Number(hisab.mealRate),
    members: members.map((member) => ({
      ...member,
      meals: Number(member.meals),
      cost: Number(member.cost),
      paid: Number(member.paid),
      balance: Number(member.balance),
    })),
  };
}

function visibleHisab(hisab, role, userId) {
  if (role === "manager") return hisab;
  return {
    ...hisab,
    members: hisab.members.filter((member) => Number(member.userId) === userId),
  };
}

router.get("/", async (req, res) => {
  const range = requestedRange(req.query.month);
  if (!range)
    return res
      .status(400)
      .json({ error: "month must be a valid YYYY-MM not in the future" });

  const saved = await getSavedHisab(pool, req.user.tenantId, range);
  if (saved) return res.json(visibleHisab(saved, req.user.role, req.user.userId));

  if (req.user.role !== "manager") {
    return res.json({ month: range.month, status: "not_generated", members: [] });
  }
  const preview = await loadCalculation(pool, req.user.tenantId, range, null);
  res.json({ id: null, month: range.month, status: "preview", ...preview });
});

router.post(
  "/generate",
  requireRole("manager"),
  async (req, res) => {
    const range = requestedRange(req.body.month);
    if (!range)
      return res
        .status(400)
        .json({ error: "month must be a valid YYYY-MM not in the future" });

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        `INSERT INTO monthly_hisab (tenant_id, month)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
        [req.user.tenantId, range.from],
      );
      const [[hisab]] = await conn.query(
        `SELECT id, status FROM monthly_hisab
         WHERE tenant_id = ? AND month = ? FOR UPDATE`,
        [req.user.tenantId, range.from],
      );
      if (hisab.status === "finalized") {
        const error = new Error("Finalized hisab cannot be regenerated");
        error.status = 409;
        throw error;
      }

      const calculation = await loadCalculation(
        conn,
        req.user.tenantId,
        range,
        hisab.id,
      );
      if (!calculation.totalMeals && calculation.totalBazar + calculation.totalExpense > 0) {
        const error = new Error(
          "Cannot generate a meal rate because the month has costs but no meals",
        );
        error.status = 409;
        throw error;
      }

      await conn.query(
        `UPDATE monthly_hisab
         SET total_bazar = ?, total_expense = ?, total_meals = ?, meal_rate = ?
         WHERE id = ? AND tenant_id = ?`,
        [
          calculation.totalBazar,
          calculation.totalExpense,
          calculation.totalMeals,
          calculation.mealRate,
          hisab.id,
          req.user.tenantId,
        ],
      );
      await conn.query("DELETE FROM hisab_members WHERE hisab_id = ?", [
        hisab.id,
      ]);
      if (calculation.members.length) {
        await conn.query(
          `INSERT INTO hisab_members (hisab_id, user_id, meals, cost, paid, balance)
           VALUES ?`,
          [
            calculation.members.map((member) => [
              hisab.id,
              member.userId,
              member.meals,
              member.cost,
              member.paid,
              member.balance,
            ]),
          ],
        );
      }
      await conn.query(
        `INSERT INTO audit_logs
         (tenant_id, user_id, action, entity_type, entity_id, details)
         VALUES (?, ?, 'hisab.generated', 'monthly_hisab', ?, ?)`,
        [
          req.user.tenantId,
          req.user.userId,
          hisab.id,
          JSON.stringify({ month: range.month, totalMeals: calculation.totalMeals }),
        ],
      );
      await conn.commit();
      res.json({
        id: hisab.id,
        month: range.month,
        status: "open",
        ...calculation,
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

router.post(
  "/:id/finalize",
  requireRole("manager"),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1)
      return res.status(400).json({ error: "Invalid hisab id" });

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query(
        `SELECT id, DATE_FORMAT(month, '%Y-%m') AS month, status
         FROM monthly_hisab WHERE id = ? AND tenant_id = ? FOR UPDATE`,
        [id, req.user.tenantId],
      );
      if (!rows.length) {
        const error = new Error("Monthly hisab not found");
        error.status = 404;
        throw error;
      }
      const hisab = rows[0];
      if (hisab.status === "finalized") {
        const error = new Error("Monthly hisab is already finalized");
        error.status = 409;
        throw error;
      }

      const range = monthRange(hisab.month);
      if (todayDhaka() < range.to) {
        const error = new Error("A month can only be finalized after it ends");
        error.status = 409;
        throw error;
      }
      const [[{ pendingCount }]] = await conn.query(
        "SELECT COUNT(*) AS pendingCount FROM payments WHERE hisab_id = ? AND status = 'pending'",
        [id],
      );
      if (Number(pendingCount)) {
        const error = new Error("Resolve pending payments before finalizing");
        error.status = 409;
        throw error;
      }

      await conn.query(
        "UPDATE monthly_hisab SET status = 'finalized', finalized_at = CURRENT_TIMESTAMP WHERE id = ?",
        [id],
      );
      await conn.query(
        `INSERT INTO audit_logs
         (tenant_id, user_id, action, entity_type, entity_id, details)
         VALUES (?, ?, 'hisab.finalized', 'monthly_hisab', ?, ?)`,
        [
          req.user.tenantId,
          req.user.userId,
          id,
          JSON.stringify({ month: hisab.month }),
        ],
      );
      await conn.commit();
      res.json({ id, month: hisab.month, status: "finalized" });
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
