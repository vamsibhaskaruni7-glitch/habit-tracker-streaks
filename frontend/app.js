const API_BASE = 'http://localhost:4000/api';

let token = localStorage.getItem('token');
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');
let historyHabitId = null;

// ---------- API helper ----------
async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try { data = await res.json(); } catch (_) { /* no body, e.g. 204 */ }

  if (!res.ok) {
    throw new Error((data && data.error) || `Request failed (${res.status})`);
  }
  return data;
}

// ---------- View switching ----------
function showApp() {
  document.getElementById('authView').classList.add('hidden');
  document.getElementById('appView').classList.remove('hidden');
  document.getElementById('userBox').classList.remove('hidden');
  document.getElementById('userEmail').textContent = currentUser.email;
  loadHabits();
}

function showAuth() {
  document.getElementById('authView').classList.remove('hidden');
  document.getElementById('appView').classList.add('hidden');
  document.getElementById('userBox').classList.add('hidden');
}

// ---------- Auth ----------
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const isLogin = btn.dataset.tab === 'login';
    document.getElementById('loginForm').classList.toggle('hidden', !isLogin);
    document.getElementById('signupForm').classList.toggle('hidden', isLogin);
  });
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  const errEl = document.getElementById('loginError');
  errEl.textContent = '';
  try {
    const data = await api('/auth/login', {
      method: 'POST',
      body: { email: form.get('email'), password: form.get('password') },
    });
    onAuthSuccess(data);
  } catch (err) {
    errEl.textContent = err.message;
  }
});

document.getElementById('signupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  const errEl = document.getElementById('signupError');
  errEl.textContent = '';
  try {
    const data = await api('/auth/signup', {
      method: 'POST',
      body: {
        email: form.get('email'),
        password: form.get('password'),
        timezone: form.get('timezone').trim(),
      },
    });
    onAuthSuccess(data);
  } catch (err) {
    errEl.textContent = err.message;
  }
});

function onAuthSuccess(data) {
  token = data.token;
  currentUser = data.user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(currentUser));
  showApp();
}

document.getElementById('logoutBtn').addEventListener('click', () => {
  token = null;
  currentUser = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  showAuth();
});

// ---------- Habits ----------
async function loadHabits() {
  const errEl = document.getElementById('globalError');
  errEl.textContent = '';
  try {
    const { habits, today } = await api('/habits');
    document.getElementById('todayLabel').textContent =
      `Today is ${today} (${currentUser.timezone})`;
    renderHabits(habits);
  } catch (err) {
    errEl.textContent = err.message;
  }
}

function renderHabits(habits) {
  const list = document.getElementById('habitList');
  const empty = document.getElementById('emptyState');
  list.innerHTML = '';

  if (habits.length === 0) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  habits.forEach((h) => {
    const card = document.createElement('div');
    card.className = 'habit-card';
    card.innerHTML = `
      <div class="habit-main">
        <p class="habit-name">${escapeHtml(h.name)}</p>
        ${h.description ? `<p class="habit-desc">${escapeHtml(h.description)}</p>` : ''}
        <button class="link-btn" data-history="${h.id}" data-name="${escapeHtml(h.name)}">View history / backfill</button>
      </div>
      <div class="streaks">
        <div class="streak-stat">
          <div class="streak-num">${h.currentStreak}</div>
          <div class="streak-label">Current</div>
        </div>
        <div class="streak-stat">
          <div class="streak-num leaf">${h.longestStreak}</div>
          <div class="streak-label">Longest</div>
        </div>
      </div>
      <div class="habit-actions">
        <button class="checkin-btn" data-checkin="${h.id}" ${h.checkedInToday ? 'disabled' : ''}>
          ${h.checkedInToday ? '✓ Done today' : 'Check in'}
        </button>
        <button class="link-btn" data-delete="${h.id}">Delete</button>
      </div>
    `;
    list.appendChild(card);
  });

  list.querySelectorAll('[data-checkin]').forEach((btn) => {
    btn.addEventListener('click', () => checkIn(btn.dataset.checkin));
  });
  list.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', () => deleteHabit(btn.dataset.delete));
  });
  list.querySelectorAll('[data-history]').forEach((btn) => {
    btn.addEventListener('click', () => openHistory(btn.dataset.history, btn.dataset.name));
  });
}

async function checkIn(habitId) {
  const errEl = document.getElementById('globalError');
  errEl.textContent = '';
  try {
    await api(`/habits/${habitId}/checkin`, { method: 'POST', body: {} });
    loadHabits();
  } catch (err) {
    errEl.textContent = err.message;
  }
}

async function deleteHabit(habitId) {
  if (!confirm('Delete this habit and all of its history?')) return;
  try {
    await api(`/habits/${habitId}`, { method: 'DELETE' });
    loadHabits();
  } catch (err) {
    document.getElementById('globalError').textContent = err.message;
  }
}

// ---------- New habit modal ----------
const newHabitModal = document.getElementById('newHabitModal');
document.getElementById('newHabitBtn').addEventListener('click', () => newHabitModal.classList.remove('hidden'));
document.getElementById('cancelNewHabit').addEventListener('click', () => newHabitModal.classList.add('hidden'));

document.getElementById('newHabitForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  try {
    await api('/habits', {
      method: 'POST',
      body: { name: form.get('name'), description: form.get('description') || undefined },
    });
    newHabitModal.classList.add('hidden');
    e.target.reset();
    loadHabits();
  } catch (err) {
    document.getElementById('globalError').textContent = err.message;
  }
});

// ---------- History / backfill modal ----------
const historyModal = document.getElementById('historyModal');
document.getElementById('closeHistory').addEventListener('click', () => historyModal.classList.add('hidden'));

async function openHistory(habitId, name) {
  historyHabitId = habitId;
  document.getElementById('historyHabitName').textContent = name;
  document.getElementById('historyError').textContent = '';
  historyModal.classList.remove('hidden');
  await refreshHistory();
}

async function refreshHistory() {
  try {
    const { history } = await api(`/habits/${historyHabitId}/history`);
    const el = document.getElementById('historyDates');
    el.innerHTML = history.length
      ? history.map((h) => `<div class="history-row"><span>${h.local_date}</span></div>`).join('')
      : '<p class="muted">No check-ins yet.</p>';
  } catch (err) {
    document.getElementById('historyError').textContent = err.message;
  }
}

document.getElementById('backfillForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  const errEl = document.getElementById('historyError');
  errEl.textContent = '';
  try {
    await api(`/habits/${historyHabitId}/checkin`, {
      method: 'POST',
      body: { date: form.get('date') },
    });
    e.target.reset();
    await refreshHistory();
    loadHabits();
  } catch (err) {
    errEl.textContent = err.message;
  }
});

// ---------- Utils ----------
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---------- Boot ----------
if (token && currentUser) {
  showApp();
} else {
  showAuth();
}
