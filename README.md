# Habit Tracker with Streaks

A habit tracker where streaks are measured in the **user's own local calendar day**,
not in elapsed hours. Built with Node.js/Express/SQLite on the backend and plain
HTML/CSS/JS on the frontend (no build step, so it's easy to run and understand).

## How local days are modeled (the part the assignment cares about most)

1. **Every user has an IANA timezone** (e.g. `Asia/Kolkata`), chosen at signup and
   stored on the `users` row.
2. **Every check-in stores two things**: the raw UTC instant it was written
   (`checked_at_utc`) and the **local calendar day it counts for**
   (`local_date`, a plain `YYYY-MM-DD` string). The local day is computed once,
   at write time, using the user's timezone — never recomputed on the fly from
   the instant, so it can't drift if the user later changes timezone.
3. **Uniqueness is enforced at the database level**: `UNIQUE(habit_id, local_date)`
   on the `check_ins` table. Even if two requests race each other, SQLite
   guarantees only one row per habit per local day can exist. The app layer
   also checks this first to return a friendly `409` error, but the database
   is the real backstop.
4. **Streaks are computed from `local_date` strings only** — see
   `backend/src/streaks.js`. It's pure logic with no database or HTTP mixed in,
   which makes it trivial to unit test. The test file
   (`backend/tests/streaks.test.js`) verifies it against the exact worked
   example from the assignment (check-ins A–D in `Asia/Kolkata`), including the
   case where two check-ins 20 hours apart land on the same local day and
   correctly do **not** advance the streak.
5. **Current streak counts backwards from today, or yesterday if today isn't
   logged yet** — so a streak isn't considered broken just because the user
   hasn't checked in yet today. It only resets to 0 once a full day is missed.
6. **The frontend never decides if a streak is alive.** It only ever displays
   `currentStreak` / `longestStreak` numbers returned by the API.

## Project structure

```
habit-tracker/
├── backend/
│   ├── src/
│   │   ├── server.js       # Express app entry point
│   │   ├── db.js           # SQLite schema + connection
│   │   ├── authMiddleware.js
│   │   ├── streaks.js      # pure local-day + streak logic (the important file)
│   │   └── routes/
│   │       ├── auth.js     # signup, login
│   │       └── habits.js   # habit CRUD, check-in, history
│   ├── tests/
│   │   └── streaks.test.js
│   ├── package.json
│   └── .env.example
└── frontend/
    ├── index.html
    ├── style.css
    └── app.js
```

## Setup

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
# open .env and set JWT_SECRET to any long random string
npm run dev
```

The API runs at `http://localhost:4000`. A SQLite file (`habit-tracker.db`) is
created automatically on first run — nothing else to install.

Run the unit tests:

```bash
npm test
```

### 2. Frontend

No build step needed — it's plain HTML/CSS/JS. Just open `frontend/index.html`
with a local server (needed so `fetch` calls work reliably), e.g. with VS Code's
**Live Server** extension, or:

```bash
cd frontend
npx serve .
```

Then visit the URL it prints (e.g. `http://localhost:3000`).

## API summary

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/signup` | – | `{ email, password, timezone }` |
| POST | `/api/auth/login` | – | `{ email, password }` |
| GET | `/api/habits` | ✓ | List caller's habits with computed streaks |
| POST | `/api/habits` | ✓ | `{ name, description? }` |
| DELETE | `/api/habits/:id` | ✓ | Delete a habit (and its check-ins) |
| GET | `/api/habits/:id/history` | ✓ | Full check-in history for one habit |
| POST | `/api/habits/:id/checkin` | ✓ | `{}` for today, or `{ date: "YYYY-MM-DD" }` to backfill |

Validation enforced server-side on check-in: no duplicate local day, no future
local dates, no dates before the habit's creation date, and habits belonging
to another user return `404`.

## What's intentionally left as a next step (bonus items)

- Docker Compose for one-command startup
- Pagination on history
- Handling a user changing their timezone after historical check-ins exist
- CI workflow running `npm test` on push
- Daylight-saving edge case tests (luxon handles DST-aware timezones correctly
  already, since it uses the IANA tz database, but no test currently exercises
  a spring-forward/fall-back boundary explicitly)
