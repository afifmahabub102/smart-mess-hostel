const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, requireTenant, requireRole("manager"));

const MAX_QUANTITY = 99999999.99;

function parseQuantity(value) {
  if (value === null || value === undefined || String(value).trim() === "")
    return null;
  const amount = Number(value);
  if (
    !Number.isFinite(amount) ||
    Math.abs(amount) > MAX_QUANTITY ||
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

async function loadInventory(conn, tenantId) {
  const [items] = await conn.query(
    `SELECT id, name, unit, stock, alert_below AS alertBelow,
            stock <= alert_below AS isLow
     FROM inventory_items
     WHERE tenant_id = ?
     ORDER BY name, id`,
    [tenantId],
  );
  const [logs] = await conn.query(
    `SELECT sl.id, sl.item_id AS itemId, i.name AS itemName, i.unit AS itemUnit,
            sl.change_qty AS changeQty, sl.reason, u.name AS createdBy,
            DATE_FORMAT(sl.created_at, '%Y-%m-%d %H:%i:%s') AS createdAt
     FROM stock_logs sl
     JOIN inventory_items i ON i.id = sl.item_id
     LEFT JOIN users u ON u.id = sl.created_by
     WHERE i.tenant_id = ?
     ORDER BY sl.created_at DESC, sl.id DESC
     LIMIT 50`,
    [tenantId],
  );
  return {
    items: items.map((item) => ({
      ...item,
      stock: Number(item.stock),
      alertBelow: Number(item.alertBelow),
      isLow: Boolean(item.isLow),
    })),
    logs: logs.map((log) => ({
      ...log,
      itemId: Number(log.itemId),
      changeQty: Number(log.changeQty),
    })),
  };
}

router.get("/", async (req, res) => {
  res.json(await loadInventory(pool, req.user.tenantId));
});

router.post("/", async (req, res) => {
  const name = String(req.body.name ?? "").trim();
  const unit = String(req.body.unit ?? "").trim();
  const stock = parseQuantity(req.body.stock ?? 0);
  const alertBelow = parseQuantity(req.body.alertBelow ?? 0);
  if (!name || name.length > 80)
    return res.status(400).json({ error: "Name is required (max 80 characters)" });
  if (!unit || unit.length > 20)
    return res.status(400).json({ error: "Unit is required (max 20 characters)" });
  if (stock === null || stock < 0)
    return res.status(400).json({ error: "Stock must be a non-negative amount with at most 2 decimals" });
  if (alertBelow === null || alertBelow < 0)
    return res.status(400).json({ error: "Alert threshold must be a non-negative amount with at most 2 decimals" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO inventory_items (tenant_id, name, unit, stock, alert_below)
       VALUES (?, ?, ?, ?, ?)`,
      [req.user.tenantId, name, unit, stock, alertBelow],
    );
    if (stock > 0) {
      await conn.query(
        `INSERT INTO stock_logs (item_id, change_qty, reason, created_by)
         VALUES (?, ?, 'Initial stock', ?)`,
        [result.insertId, stock, req.user.userId],
      );
    }
    await conn.query(
      `INSERT INTO audit_logs
       (tenant_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'inventory.created', 'inventory_item', ?, ?)`,
      [
        req.user.tenantId,
        req.user.userId,
        result.insertId,
        JSON.stringify({ name, unit, stock, alertBelow }),
      ],
    );
    await conn.commit();
    res.status(201).json({
      id: result.insertId,
      name,
      unit,
      stock,
      alertBelow,
      isLow: stock <= alertBelow,
    });
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY")
      return res.status(409).json({ error: "An inventory item with this name already exists" });
    throw err;
  } finally {
    conn.release();
  }
});

router.patch("/:id", async (req, res) => {
  const id = validId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid inventory item id" });

  const name = String(req.body.name ?? "").trim();
  const unit = String(req.body.unit ?? "").trim();
  const alertBelow = parseQuantity(req.body.alertBelow);
  if (!name || name.length > 80)
    return res.status(400).json({ error: "Name is required (max 80 characters)" });
  if (!unit || unit.length > 20)
    return res.status(400).json({ error: "Unit is required (max 20 characters)" });
  if (alertBelow === null || alertBelow < 0)
    return res.status(400).json({ error: "Alert threshold must be a non-negative amount with at most 2 decimals" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [items] = await conn.query(
      `SELECT id FROM inventory_items
       WHERE id = ? AND tenant_id = ? FOR UPDATE`,
      [id, req.user.tenantId],
    );
    if (!items.length) {
      const error = new Error("Inventory item not found");
      error.status = 404;
      throw error;
    }
    await conn.query(
      `UPDATE inventory_items
       SET name = ?, unit = ?, alert_below = ?
       WHERE id = ? AND tenant_id = ?`,
      [name, unit, alertBelow, id, req.user.tenantId],
    );
    await conn.query(
      `INSERT INTO audit_logs
       (tenant_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'inventory.updated', 'inventory_item', ?, ?)`,
      [
        req.user.tenantId,
        req.user.userId,
        id,
        JSON.stringify({ name, unit, alertBelow }),
      ],
    );
    await conn.commit();
    res.json({ id, name, unit, alertBelow });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.code === "ER_DUP_ENTRY")
      return res.status(409).json({ error: "An inventory item with this name already exists" });
    throw err;
  } finally {
    conn.release();
  }
});

router.post("/:id/adjust", async (req, res) => {
  const id = validId(req.params.id);
  const changeQty = parseQuantity(req.body.changeQty);
  const reason = String(req.body.reason ?? "").trim();
  if (!id) return res.status(400).json({ error: "Invalid inventory item id" });
  if (changeQty === null || changeQty === 0)
    return res.status(400).json({ error: "Stock change must be non-zero with at most 2 decimals" });
  if (!reason || reason.length > 100)
    return res.status(400).json({ error: "Reason is required (max 100 characters)" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT stock FROM inventory_items
       WHERE id = ? AND tenant_id = ? FOR UPDATE`,
      [id, req.user.tenantId],
    );
    if (!rows.length) {
      const error = new Error("Inventory item not found");
      error.status = 404;
      throw error;
    }
    const stockCents = Math.round(Number(rows[0].stock) * 100);
    const changeCents = Math.round(changeQty * 100);
    const nextStockCents = stockCents + changeCents;
    if (nextStockCents < 0) {
      const error = new Error("Stock cannot be reduced below zero");
      error.status = 409;
      throw error;
    }
    if (nextStockCents > MAX_QUANTITY * 100) {
      const error = new Error("Stock exceeds the supported range");
      error.status = 400;
      throw error;
    }

    const nextStock = nextStockCents / 100;
    await conn.query("UPDATE inventory_items SET stock = ? WHERE id = ?", [
      nextStock,
      id,
    ]);
    await conn.query(
      `INSERT INTO stock_logs (item_id, change_qty, reason, created_by)
       VALUES (?, ?, ?, ?)`,
      [id, changeQty, reason, req.user.userId],
    );
    await conn.query(
      `INSERT INTO audit_logs
       (tenant_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'inventory.adjusted', 'inventory_item', ?, ?)`,
      [
        req.user.tenantId,
        req.user.userId,
        id,
        JSON.stringify({ changeQty, reason, stock: nextStock }),
      ],
    );
    await conn.commit();
    res.json({ id, stock: nextStock });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = router;
