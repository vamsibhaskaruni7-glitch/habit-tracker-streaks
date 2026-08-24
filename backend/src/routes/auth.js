const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { DateTime } = require('luxon');
const db = require('../db');

const router = express.Router();

// A short allow-list check for IANA timezones using luxon itself —
// avoids depending on a separate timezone-name package.
function isValidTimezone(tz) {
  return typeof tz === 'string' && DateTime.local().setZone(tz).isValid;
}

router.post('/signup', (req, res) => {
  const { email, password, timezone } = req.body;

  if (!email || !password || !timezone) {
    return res.status(400).json({ error: 'email, password, and timezone are required' });
  }
  if (!isValidTimezone(timezone)) {
    return res.status(400).json({ error: `"${timezone}" is not a valid IANA timezone (e.g. Asia/Kolkata)` });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'password must be at least 8 characters' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with that email already exists' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare('INSERT INTO users (email, password_hash, timezone) VALUES (?, ?, ?)')
    .run(email, passwordHash, timezone);

  const user = { id: result.lastInsertRowid, email, timezone };
  const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '7d' });

  res.status(201).json({ token, user });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const user = { id: row.id, email: row.email, timezone: row.timezone };
  const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '7d' });

  res.json({ token, user });
});

module.exports = router;
