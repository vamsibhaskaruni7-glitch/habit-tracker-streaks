// streaks.js
// This file is deliberately "pure" — no database, no Express, no HTTP.
// That makes it trivial to unit test (see tests/streaks.test.js) and it
// guarantees the frontend never has to make streak decisions itself.

const { DateTime } = require('luxon');

/**
 * Convert a UTC instant into the "local day" string (YYYY-MM-DD) for a
 * given IANA timezone. This is the single source of truth for turning
 * "when a check-in happened" into "which day it counts for".
 */
function utcToLocalDate(utcISOString, timezone) {
  return DateTime.fromISO(utcISOString, { zone: 'utc' })
    .setZone(timezone)
    .toISODate();
}

/**
 * "What is today, in the user's timezone, right now?"
 */
function todayInTimezone(timezone) {
  return DateTime.now().setZone(timezone).toISODate();
}

/**
 * Given an array of local-day strings (possibly unsorted, possibly with
 * duplicates), return the longest run of consecutive calendar days.
 */
function computeLongestStreak(localDates) {
  const unique = [...new Set(localDates)].sort(); // ISO strings sort correctly
  if (unique.length === 0) return 0;

  let longest = 1;
  let run = 1;

  for (let i = 1; i < unique.length; i++) {
    const prev = DateTime.fromISO(unique[i - 1]);
    const curr = DateTime.fromISO(unique[i]);
    const diffDays = curr.diff(prev, 'days').days;

    if (diffDays === 1) {
      run += 1;
    } else {
      run = 1; // reset — there was a gap
    }
    longest = Math.max(longest, run);
  }

  return longest;
}

/**
 * The current streak counts backwards from "today" if today is logged,
 * or from "yesterday" if today isn't logged yet (so a streak isn't
 * considered broken just because the user hasn't checked in yet today).
 * If neither today nor yesterday is logged, the streak is 0.
 */
function computeCurrentStreak(localDates, todayStr) {
  const set = new Set(localDates);
  const yesterdayStr = DateTime.fromISO(todayStr).minus({ days: 1 }).toISODate();

  let cursor;
  if (set.has(todayStr)) {
    cursor = todayStr;
  } else if (set.has(yesterdayStr)) {
    cursor = yesterdayStr;
  } else {
    return 0;
  }

  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = DateTime.fromISO(cursor).minus({ days: 1 }).toISODate();
  }
  return streak;
}

/**
 * Convenience wrapper: computes both streaks in one call, given the raw
 * local_date column values from the check-ins table and the user's timezone.
 */
function computeStreaksForHabit(localDates, timezone) {
  const today = todayInTimezone(timezone);
  return {
    currentStreak: computeCurrentStreak(localDates, today),
    longestStreak: computeLongestStreak(localDates),
  };
}

module.exports = {
  utcToLocalDate,
  todayInTimezone,
  computeLongestStreak,
  computeCurrentStreak,
  computeStreaksForHabit,
};
