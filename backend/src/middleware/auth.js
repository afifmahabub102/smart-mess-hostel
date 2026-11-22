const jwt = require("jsonwebtoken");
const pool = require("../db");

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Login required" });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

// Token-e shudhu tenantId thake. Role ar status protibar DB theke ashe.
async function requireTenant(req, res, next) {
  if (!req.user.tenantId) {
    return res.status(400).json({ error: "Select a mess first" });
  }
  const [rows] = await pool.query(
    `SELECT m.role, t.status
     FROM memberships m JOIN tenants t ON t.id = m.tenant_id
     WHERE m.user_id = ? AND m.tenant_id = ? AND m.status = 'active'`,
    [req.user.userId, req.user.tenantId],
  );
  if (!rows.length) {
    return res
      .status(403)
      .json({ error: "You are not an active member of this mess" });
  }
  if (rows[0].status === "blocked") {
    return res.status(403).json({ error: "This mess is blocked" });
  }
  req.user.role = rows[0].role;
  next();
}

const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Not allowed for your role" });
    }
    next();
  };

async function requireSuperAdmin(req, res, next) {
  const [rows] = await pool.query(
    "SELECT is_super_admin FROM users WHERE id = ?",
    [req.user.userId],
  );
  if (!rows.length || !rows[0].is_super_admin) {
    return res.status(403).json({ error: "Super admin only" });
  }
  next();
}

module.exports = {
  authenticate,
  requireTenant,
  requireRole,
  requireSuperAdmin,
};
