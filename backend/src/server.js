require("dotenv").config();
const http = require("http");
const express = require("express");
const cors = require("cors");
const pool = require("./db");
const { initSocket } = require("./socket");

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:3000" }));
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.get("/api/db-check", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT 1 AS ok");
    res.json(rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Database connection failed" });
  }
});

app.use("/api", require("./routes"));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Server error" });
});

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);
app.set("io", initSocket(server));
server.listen(PORT, () =>
  console.log(`API running on http://localhost:${PORT}`),
);
