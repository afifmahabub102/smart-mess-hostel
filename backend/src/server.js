require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

const pool = require('./db');
app.get('/api/db-check', async (req, res) => {
  const [rows] = await pool.query('SELECT 1 AS ok');
  res.json(rows[0]);
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));