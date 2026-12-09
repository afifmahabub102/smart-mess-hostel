const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { monthRange } = require("../utils/month");
const { todayDhaka, addDays, daysBetween } = require("../utils/time");
const { calculateMonthlyHisab } = require("../utils/hisab");
const { calculateBazarForecast } = require("../utils/planner");

const router = express.Router();
router.use(authenticate, requireTenant, requireRole("manager"));

router.get("/", async (req, res) => {
  const range = monthRange(req.query.month);
  const today = todayDhaka();
  if (!range)
    return res.status(400).json({ error: "month must be a valid YYYY-MM" });
  if (range.month > today.slice(0, 7))
    return res.status(400).json({ error: "Cannot forecast a future month" });

  const daysInMonth = daysBetween(range.from, range.to);
  const daysElapsed =
    range.month < today.slice(0, 7)
      ? daysInMonth
      : daysBetween(range.from, today) + 1;
  const throughDate = range.month < today.slice(0, 7) ? range.to : addDays(today, 1);

  const [members] = await pool.query(
    `SELECT m.user_id AS userId, u.name,
            DATE_FORMAT(m.joined_at, '%Y-%m-%d') AS joinedDate,
            1 AS countDefaults
     FROM memberships m
     JOIN users u ON u.id = m.user_id
     WHERE m.tenant_id = ? AND m.status = 'active'
     ORDER BY m.user_id`,
    [req.user.tenantId],
  );
  const [meals] = await pool.query(
    `SELECT user_id AS userId, DATE_FORMAT(meal_date, '%Y-%m-%d') AS date,
            breakfast, lunch, dinner
     FROM meals
     WHERE tenant_id = ? AND meal_date >= ? AND meal_date < ?`,
    [req.user.tenantId, range.from, throughDate],
  );
  const [bazarEntries] = await pool.query(
    `SELECT bought_by AS userId, total_amount AS amount
     FROM bazar_entries
     WHERE tenant_id = ? AND bazar_date >= ? AND bazar_date < ?`,
    [req.user.tenantId, range.from, throughDate],
  );
  const [expenses] = await pool.query(
    `SELECT created_by AS userId, amount
     FROM expenses
     WHERE tenant_id = ? AND expense_date >= ? AND expense_date < ?`,
    [req.user.tenantId, range.from, throughDate],
  );

  const actual = calculateMonthlyHisab({
    from: range.from,
    to: range.to,
    today,
    members,
    meals,
    bazarEntries,
    expenses,
    payments: [],
  });
  res.json({
    month: range.month,
    ...calculateBazarForecast({
      totalBazar: actual.totalBazar,
      totalExpense: actual.totalExpense,
      totalMeals: actual.totalMeals,
      daysElapsed,
      daysInMonth,
    }),
  });
});

module.exports = router;
