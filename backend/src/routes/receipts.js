const express = require("express");
const pool = require("../db");
const {
  authenticate,
  requireTenant,
  requireRole,
} = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, requireTenant, requireRole("member", "manager"));

router.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id))
    return res.status(400).json({ error: "Invalid receipt id" });

  // tenant_id diye filter, tai onno mess-er receipt dekha jay na (FR-13)
  const [rows] = await pool.query(
    "SELECT mime_type, data FROM receipt_files WHERE id = ? AND tenant_id = ?",
    [id, req.user.tenantId],
  );
  if (!rows.length) return res.status(404).json({ error: "Receipt not found" });

  res.set({
    "Content-Type": rows[0].mime_type,
    "Content-Disposition": "inline",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=3600",
  });
  res.send(rows[0].data);
});

module.exports = router;
