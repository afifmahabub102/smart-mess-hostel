const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");
const { sendReceipt } = require("../utils/receipts");

const router = express.Router();
router.use(
  authenticate,
  requireTenant,
  requireRole("member", "manager"),
);

router.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id))
    return res.status(400).json({ error: "Invalid receipt id" });

  // tenant_id diye filter, tai onno mess-er receipt dekha jay na (FR-13)
  const [rows] = await pool.query(
    `SELECT rf.mime_type, rf.data
     FROM receipt_files rf
     WHERE rf.id = ? AND rf.tenant_id = ?
       AND (
         EXISTS (
           SELECT 1 FROM bazar_entries b
           WHERE b.receipt_id = rf.id AND b.tenant_id = rf.tenant_id
         )
         OR EXISTS (
           SELECT 1 FROM expenses e
           WHERE e.receipt_id = rf.id AND e.tenant_id = rf.tenant_id
         )
         OR EXISTS (
           SELECT 1
           FROM rent_payment_submissions rps
           JOIN rent_payments rp ON rp.id = rps.rent_payment_id
           JOIN seats s ON s.id = rp.seat_id
           JOIN rooms r ON r.id = s.room_id
           WHERE rps.receipt_id = rf.id AND r.tenant_id = rf.tenant_id
             AND rps.submitted_by = ?
         )
       )`,
    [id, req.user.tenantId, req.user.userId],
  );
  if (!rows.length) return res.status(404).json({ error: "Receipt not found" });

  sendReceipt(res, rows[0]);
});

module.exports = router;
