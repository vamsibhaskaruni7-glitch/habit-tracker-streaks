const express = require('express');
const { DateTime } = require('luxon');
const db = require('../db');
const { requireAuth } = require('../authMiddleware');
const { todayInTimezone, computeStreaksForHabit } = require('../streaks');

const router = express.Router();
router.use(requireAuth); // every route below requires a valid token

function getHabitOwnedByUser(habitId, userId) {
  return db
    .prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?')
    .get(habitId, userId);
}

function localDatesForHabit(habitId) {
  return db
    .prepare('SELECT local_date FROM check_ins WHERE habit_id = ? ORDER BY local_date ASC')
    .all(habitId)
    .map((r) => r.local_date);
}

// GET /api/habits — list the caller's habits with computed streaks
router.get('/', (req, res) => {
  const habits = db
    .prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY created_at ASC')
    .all(req.user.id);

  const today = todayInTimezone(req.user.timezone);

  const withStreaks = habits.map((habit) => {
    const dates = localDatesForHabit(habit.id);
    const { currentStreak, longestStreak } = computeStreaksForHabit(dates, req.user.timezone);
    return {
      ...habit,
      currentStreak,
      longestStreak,
      checkedInToday: dates.includes(today),
    };
  });

  res.json({ habits: withStreaks, today });
});

// POST /api/habits — create a habit
router.post('/', (req, res) => {
  const { name, description } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'name is required' });
  }

  const result = db
    .prepare('INSERT INTO habits (user_id, name, description) VALUES (?, ?, ?)')
    .run(req.user.id, name.trim(), description || null);

  const habit = db.prepare('SELECT * FROM habits WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ habit: { ...habit, currentStreak: 0, longestStreak: 0, checkedInToday: false } });
});

// DELETE /api/habits/:id
router.delete('/:id', (req, res) => {
  const habit = getHabitOwnedByUser(req.params.id, req.user.id);
  if (!habit) return res.status(404).json({ error: 'Habit not found' });

  db.prepare('DELETE FROM habits WHERE id = ?').run(habit.id);
  res.status(204).send();
});

// GET /api/habits/:id/history — full check-in history for one habit
router.get('/:id/history', (req, res) => {
  const habit = getHabitOwnedByUser(req.params.id, req.user.id);
  if (!habit) return res.status(404).json({ error: 'Habit not found' });

  const history = db
    .prepare('SELECT local_date, checked_at_utc FROM check_ins WHERE habit_id = ? ORDER BY local_date DESC')
    .all(habit.id);

  res.json({ habit, history });
});

// POST /api/habits/:id/checkin
// Body: {} for "today", or { date: "YYYY-MM-DD" } to backfill a past date.
router.post('/:id/checkin', (req, res) => {
  const habit = getHabitOwnedByUser(req.params.id, req.user.id);
  if (!habit) return res.status(404).json({ error: 'Habit not found, or it is not yours' });

  const tz = req.user.timezone;
  const today = todayInTimezone(tz);
  const requestedDate = req.body && req.body.date ? req.body.date : today;

  // Basic shape check
  if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
    return res.status(400).json({ error: 'date must be in YYYY-MM-DD format' });
  }
  const requested = DateTime.fromISO(requestedDate, { zone: tz });
  if (!requested.isValid) {
    return res.status(400).json({ error: 'date is not a valid calendar date' });
  }

  // Reject dates in the user's local future
  if (requestedDate > today) {
    return res.status(400).json({ error: `date cannot be in the future (today is ${today} in ${tz})` });
  }

  // Reject dates before the habit's creation date (compared in the user's timezone)
  const habitCreatedLocalDate = DateTime.fromSQL(habit.created_at, { zone: 'utc' })
    .setZone(tz)
    .toISODate();
  if (requestedDate < habitCreatedLocalDate) {
    return res.status(400).json({
      error: `date cannot be before the habit was created (${habitCreatedLocalDate})`,
    });
  }

  const nowUtc = DateTime.utc().toISO();

  try {
    db.prepare(
      'INSERT INTO check_ins (habit_id, local_date, checked_at_utc) VALUES (?, ?, ?)'
    ).run(habit.id, requestedDate, nowUtc);
  } catch (err) {
    // UNIQUE(habit_id, local_date) violation = duplicate check-in for that day
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: `Already checked in for ${requestedDate}` });
    }
    throw err;
  }

  const dates = localDatesForHabit(habit.id);
  const { currentStreak, longestStreak } = computeStreaksForHabit(dates, tz);

  res.status(201).json({ localDate: requestedDate, currentStreak, longestStreak });
});

module.exports = router;
