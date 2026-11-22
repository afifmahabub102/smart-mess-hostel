const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../db");
const { authenticate } = require("../middleware/auth");
const { getMemberships } = require("../utils/memberships");

const router = express.Router();

const signToken = (user) =>
  jwt.sign(
    { userId: user.id, isSuperAdmin: !!user.is_super_admin },
    process.env.JWT_SECRET,
    { expiresIn: "7d" },
  );

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email || null,
  phone: u.phone || null,
  isSuperAdmin: !!u.is_super_admin,
  language: u.language || "en",
});

router.post("/register", async (req, res) => {
  const { name, password } = req.body;
  const email = req.body.email ? req.body.email.trim().toLowerCase() : null;
  const phone = req.body.phone ? req.body.phone.trim() : null;

  if (!name || !password || (!email && !phone)) {
    return res
      .status(400)
      .json({ error: "Name, password and email or phone are required" });
  }
  if (password.length < 8) {
    return res
      .status(400)
      .json({ error: "Password must be at least 8 characters" });
  }

  const [exists] = await pool.query(
    "SELECT id FROM users WHERE email = ? OR phone = ?",
    [email, phone],
  );
  if (exists.length) {
    return res.status(409).json({ error: "Email or phone already registered" });
  }

  const hash = await bcrypt.hash(password, 10);
  const [result] = await pool.query(
    "INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)",
    [name.trim(), email, phone, hash],
  );
  const user = {
    id: result.insertId,
    name: name.trim(),
    email,
    phone,
    is_super_admin: 0,
  };
  res
    .status(201)
    .json({ token: signToken(user), user: publicUser(user), messes: [] });
});

router.post("/login", async (req, res) => {
  const { identifier, password } = req.body;
  if (!identifier || !password) {
    return res
      .status(400)
      .json({ error: "Identifier and password are required" });
  }
  const ident = identifier.trim().toLowerCase();
  const [rows] = await pool.query(
    "SELECT * FROM users WHERE email = ? OR phone = ?",
    [ident, identifier.trim()],
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "Invalid credentials" });
  }
  res.json({
    token: signToken(user),
    user: publicUser(user),
    messes: await getMemberships(user.id),
  });
});

router.get("/me", authenticate, async (req, res) => {
  const [rows] = await pool.query("SELECT * FROM users WHERE id = ?", [
    req.user.userId,
  ]);
  if (!rows.length) return res.status(401).json({ error: "User not found" });
  res.json({
    user: publicUser(rows[0]),
    messes: await getMemberships(req.user.userId),
  });
});

module.exports = router;
