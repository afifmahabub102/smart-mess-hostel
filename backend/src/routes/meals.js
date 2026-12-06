const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const {
  CUTOFF_HOUR,
  todayDhaka,
  isValidDate,
  addDays,
  daysBetween,
  cutoffFor,
  isLocked,
} = require("../utils/time");

const router = express.Router();
router.use(authenticate, requireTenant, requireRole("member", "manager"));

const DEFAULT_MEALS = { breakfast: false, lunch: true, dinner: true };
const KEYS = ["breakfast", "lunch", "dinner"];

// Amar meal (range). Row na thakle default dekhay.
router.get("/", async (req, res) => {
  const today = todayDhaka();
  const from = req.query.from || addDays(today, 1);
  const to = req.query.to || addDays(from, 6);

  if (!isValidDate(from) || !isValidDate(to) || to < from) {
    return res.status(400).json({
      error: "from and to must be valid dates (YYYY-MM-DD), to >= from",
    });
  }
  if (daysBetween(from, to) > 62) {
    return res.status(400).json({ error: "Range can be at most 63 days" });
  }

  const [rows] = await pool.query(
    `SELECT DATE_FORMAT(meal_date, '%Y-%m-%d') AS date, breakfast, lunch, dinner
     FROM meals WHERE tenant_id = ? AND user_id = ? AND meal_date BETWEEN ? AND ?`,
    [req.user.tenantId, req.user.userId, from, to],
  );
  const byDate = new Map(rows.map((r) => [r.date, r]));

  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const r = byDate.get(d);
    days.push({
      date: d,
      breakfast: r ? !!r.breakfast : DEFAULT_MEALS.breakfast,
      lunch: r ? !!r.lunch : DEFAULT_MEALS.lunch,
      dinner: r ? !!r.dinner : DEFAULT_MEALS.dinner,
      isDefault: !r,
      locked: isLocked(d),
      cutoff: cutoffFor(d).toISOString(),
    });
  }
  res.json({
    today,
    serverNow: new Date().toISOString(),
    cutoffHour: CUTOFF_HOUR,
    days,
  });
});

// Manager: shob member-er aaj ar kal-er meal
router.get("/sheet", requireRole("manager"), async (req, res) => {
  const { tenantId } = req.user;
  const today = todayDhaka();
  const tomorrow = addDays(today, 1);

  const [members] = await pool.query(
    `SELECT u.id, u.name
     FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.tenant_id = ? AND m.status = 'active' AND m.role IN ('member', 'manager')
     ORDER BY u.name`,
    [tenantId],
  );
  const [rows] = await pool.query(
    `SELECT user_id, DATE_FORMAT(meal_date, '%Y-%m-%d') AS date, breakfast, lunch, dinner
     FROM meals WHERE tenant_id = ? AND meal_date IN (?, ?)`,
    [tenantId, today, tomorrow],
  );
  const saved = new Map(rows.map((r) => [`${r.user_id}|${r.date}`, r]));
  const pick = (userId, date) => {
    const r = saved.get(`${userId}|${date}`);
    return {
      breakfast: r ? !!r.breakfast : DEFAULT_MEALS.breakfast,
      lunch: r ? !!r.lunch : DEFAULT_MEALS.lunch,
      dinner: r ? !!r.dinner : DEFAULT_MEALS.dinner,
    };
  };

  const totals = { today: 0, tomorrow: 0 };
  const list = members.map((m) => {
    const t = pick(m.id, today);
    const n = pick(m.id, tomorrow);
    totals.today += KEYS.filter((k) => t[k]).length;
    totals.tomorrow += KEYS.filter((k) => n[k]).length;
    return { userId: m.id, name: m.name, today: t, tomorrow: n };
  });
  res.json({ today, tomorrow, totals, members: list });
});

// Ekta date-er meal set kora
router.put("/:date", async (req, res) => {
  const date = req.params.date;
  if (!isValidDate(date))
    return res.status(400).json({ error: "Invalid date, use YYYY-MM-DD" });
  if (date > addDays(todayDhaka(), 30)) {
    return res
      .status(400)
      .json({ error: "You can set meals up to 30 days ahead" });
  }
  if (isLocked(date)) {
    return res.status(423).json({
      error: `Meals for this date are locked (cutoff was ${CUTOFF_HOUR}:00 the night before)`,
      code: "LOCKED",
      cutoff: cutoffFor(date).toISOString(),
    });
  }

  const after = {};
  for (const k of KEYS) {
    if (typeof req.body[k] !== "boolean") {
      return res.status(400).json({ error: `${k} must be true or false` });
    }
    after[k] = req.body[k];
  }

  const { tenantId, userId } = req.user;
  const [prev] = await pool.query(
    "SELECT breakfast, lunch, dinner FROM meals WHERE tenant_id = ? AND user_id = ? AND meal_date = ?",
    [tenantId, userId, date],
  );
  const before = prev.length
    ? {
        breakfast: !!prev[0].breakfast,
        lunch: !!prev[0].lunch,
        dinner: !!prev[0].dinner,
      }
    : { ...DEFAULT_MEALS };

  await pool.query(
    `INSERT INTO meals (tenant_id, user_id, meal_date, breakfast, lunch, dinner, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE breakfast = VALUES(breakfast), lunch = VALUES(lunch),
                             dinner = VALUES(dinner), updated_by = VALUES(updated_by)`,
    [
      tenantId,
      userId,
      date,
      after.breakfast,
      after.lunch,
      after.dinner,
      userId,
    ],
  );

  if (KEYS.some((k) => before[k] !== after[k])) {
    await pool.query(
      `INSERT INTO audit_logs (tenant_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'meal.updated', 'meal', NULL, ?)`,
      [tenantId, userId, JSON.stringify({ date, before, after })],
    );

    const [who] = await pool.query("SELECT name FROM users WHERE id = ?", [
      userId,
    ]);
    req.app
      .get("io")
      ?.to(`tenant:${tenantId}`)
      .emit("meal:updated", {
        userId,
        name: who[0]?.name || null,
        date,
        before,
        after,
        at: new Date().toISOString(),
      });
  }
  res.json({ date, ...after, locked: false });
});

module.exports = router;
