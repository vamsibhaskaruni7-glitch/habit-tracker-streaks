const test = require('node:test');
const assert = require('node:assert');
const {
  utcToLocalDate,
  computeCurrentStreak,
  computeLongestStreak,
} = require('../src/streaks');

test('utcToLocalDate matches the assignment worked example (Asia/Kolkata)', () => {
  // Check-in A: 2026-03-10T14:30Z -> local 2026-03-10
  assert.strictEqual(
    utcToLocalDate('2026-03-10T14:30:00Z', 'Asia/Kolkata'),
    '2026-03-10'
  );
  // Check-in B: 2026-03-11T10:30Z -> local 2026-03-11
  assert.strictEqual(
    utcToLocalDate('2026-03-11T10:30:00Z', 'Asia/Kolkata'),
    '2026-03-11'
  );
  // Check-in C: 2026-03-11T21:30Z -> local 2026-03-12
  assert.strictEqual(
    utcToLocalDate('2026-03-11T21:30:00Z', 'Asia/Kolkata'),
    '2026-03-12'
  );
  // Check-in D: 2026-03-12T17:30Z -> local 2026-03-12 (SAME as C -> duplicate)
  assert.strictEqual(
    utcToLocalDate('2026-03-12T17:30:00Z', 'Asia/Kolkata'),
    '2026-03-12'
  );
});

test('duplicate local day does not increase the streak', () => {
  // A, B, C, D from the worked example -> local days: 03-10, 03-11, 03-12, 03-12
  const localDates = ['2026-03-10', '2026-03-11', '2026-03-12', '2026-03-12'];
  assert.strictEqual(computeLongestStreak(localDates), 3);
});

test('current streak counts from today if today is logged', () => {
  const dates = ['2026-03-10', '2026-03-11', '2026-03-12'];
  assert.strictEqual(computeCurrentStreak(dates, '2026-03-12'), 3);
});

test('current streak counts from yesterday if today is not logged yet', () => {
  const dates = ['2026-03-10', '2026-03-11', '2026-03-12'];
  // "today" is 03-13 but user hasn't checked in yet -> streak should still be 3
  assert.strictEqual(computeCurrentStreak(dates, '2026-03-13'), 3);
});

test('current streak is 0 if neither today nor yesterday is logged', () => {
  const dates = ['2026-03-10', '2026-03-11', '2026-03-12'];
  assert.strictEqual(computeCurrentStreak(dates, '2026-03-20'), 0);
});

test('a gap resets the run when computing longest streak', () => {
  const dates = ['2026-03-01', '2026-03-02', '2026-03-05', '2026-03-06', '2026-03-07'];
  assert.strictEqual(computeLongestStreak(dates), 3); // 03-05,06,07
});
