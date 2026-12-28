import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import db, { transaction, jwtSecret } from './db.js';
import { renderReport } from './report.js';
import { failureLimiter } from './rateLimit.js';

const SECRET = jwtSecret();
const app = express();
app.use(express.json({ limit: '200kb' }));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const STATUSES = ['todo', 'in_progress', 'done'];

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const wrap = (fn) => (req, res, next) => {
  try { fn(req, res, next); } catch (e) { next(e); }
};
const str = (v, max, field, required = true) => {
  if (v == null || v === '') {
    if (required) throw new HttpError(400, `${field} is required`);
    return '';
  }
  if (typeof v !== 'string') throw new HttpError(400, `${field} must be a string`);
  const s = v.trim();
  if (required && !s) throw new HttpError(400, `${field} is required`);
  if (s.length > max) throw new HttpError(400, `${field} is too long`);
  return s;
};
const validDate = (s) => {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};

// ---------- auth ----------
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, dateFormat: u.date_format });
const DATE_FORMATS = ['auto', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'D MMM YYYY'];
const sign = (u) => jwt.sign({ sub: u.id }, SECRET, { expiresIn: '30d' });

function auth(req, _res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  try {
    const { sub } = jwt.verify(token, SECRET);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(sub);
    if (!user) throw new Error('no user');
    req.user = user;
    next();
  } catch {
    next(new HttpError(401, 'Not authenticated'));
  }
}

app.post('/api/auth/register', wrap((req, res) => {
  const email = str(req.body.email, 200, 'Email').toLowerCase();
  const name = str(req.body.name, 100, 'Name');
  const password = req.body.password;
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Invalid email');
  if (typeof password !== 'string' || password.length < 8 || password.length > 200)
    throw new HttpError(400, 'Password must be at least 8 characters');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email))
    throw new HttpError(409, 'Email already registered');
  const hash = bcrypt.hashSync(password, 10);
  const r = db.prepare('INSERT INTO users (email, name, password_hash) VALUES (?,?,?)').run(email, name, hash);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid);
  res.json({ token: sign(user), user: publicUser(user) });
}));

// Failed logins only. The per-account limit is scoped to the caller's IP so that
// someone else cannot lock a user out; the per-IP limit covers trying many emails.
const WINDOW_MS = 15 * 60 * 1000;
const accountFailures = failureLimiter({ max: 5, windowMs: WINDOW_MS });
const ipFailures = failureLimiter({ max: 20, windowMs: WINDOW_MS });

app.post('/api/auth/login', wrap((req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const key = `${req.ip} ${email.slice(0, 200)}`;
  const wait = Math.max(accountFailures.retryAfter(key), ipFailures.retryAfter(req.ip));
  if (wait) {
    res.setHeader('Retry-After', wait);
    const mins = Math.ceil(wait / 60);
    throw new HttpError(429, `Too many failed sign-in attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`);
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(String(req.body.password || ''), user.password_hash)) {
    accountFailures.fail(key);
    ipFailures.fail(req.ip);
    throw new HttpError(401, 'Invalid email or password');
  }
  accountFailures.reset(key);
  res.json({ token: sign(user), user: publicUser(user) });
}));

app.get('/api/me', auth, wrap((req, res) => res.json({ user: publicUser(req.user) })));

app.patch('/api/me/preferences', auth, wrap((req, res) => {
  const f = req.body.dateFormat;
  if (!DATE_FORMATS.includes(f)) throw new HttpError(400, 'Unknown date format');
  db.prepare('UPDATE users SET date_format = ? WHERE id = ?').run(f, req.user.id);
  res.json({ ok: true });
}));

// ---------- board access ----------
function roleFor(boardId, userId) {
  const b = db.prepare('SELECT owner_id FROM boards WHERE id = ?').get(boardId);
  if (!b) return null;
  if (b.owner_id === userId) return 'owner';
  const m = db.prepare('SELECT role FROM board_members WHERE board_id = ? AND user_id = ?').get(boardId, userId);
  return m ? m.role : null;
}
// Loads :id / :boardId, checks the caller's role, attaches req.board / req.role
const ROLE_RANK = { viewer: 1, editor: 2, owner: 3 };
const needBoard = (min) => (req, _res, next) => {
  const id = Number(req.params.id);
  const role = Number.isInteger(id) ? roleFor(id, req.user.id) : null;
  if (!role) return next(new HttpError(404, 'Board not found'));
  if (ROLE_RANK[role] < ROLE_RANK[min]) return next(new HttpError(403, 'Insufficient permissions'));
  req.boardId = id;
  req.role = role;
  next();
};

const loadBoard = (boardId, userId) => {
  const board = db.prepare(`SELECT b.id, b.name, b.owner_id, b.skip_weekends, u.name AS owner_name
    FROM boards b JOIN users u ON u.id = b.owner_id WHERE b.id = ?`).get(boardId);
  const categories = db.prepare('SELECT id, name, color FROM categories WHERE board_id = ? ORDER BY id').all(boardId);
  const tasks = db.prepare(`SELECT id, category_id, title, description, start_date, end_date, status, position
    FROM tasks WHERE board_id = ? ORDER BY position, id`).all(boardId);
  const members = db.prepare(`SELECT u.id, u.name, u.email, m.role FROM board_members m
    JOIN users u ON u.id = m.user_id WHERE m.board_id = ? ORDER BY u.name`).all(boardId);
  return { board, categories, tasks, members, role: roleFor(boardId, userId) };
};

// ---------- boards ----------
app.get('/api/boards', auth, wrap((req, res) => {
  const rows = db.prepare(`
    SELECT b.id, b.name, b.owner_id, u.name AS owner_name,
      CASE WHEN b.owner_id = ?1 THEN 'owner' ELSE m.role END AS role,
      (SELECT COUNT(*) FROM tasks t WHERE t.board_id = b.id) AS task_count,
      (SELECT MIN(start_date) FROM tasks t WHERE t.board_id = b.id) AS start_date,
      (SELECT MAX(end_date) FROM tasks t WHERE t.board_id = b.id) AS end_date
    FROM boards b JOIN users u ON u.id = b.owner_id
    LEFT JOIN board_members m ON m.board_id = b.id AND m.user_id = ?1
    WHERE b.owner_id = ?1 OR m.user_id = ?1 ORDER BY b.name`).all(req.user.id);
  res.json({ boards: rows });
}));

app.post('/api/boards', auth, wrap((req, res) => {
  const name = str(req.body.name, 100, 'Name');
  const id = transaction(() => {
    const r = db.prepare('INSERT INTO boards (name, owner_id) VALUES (?,?)').run(name, req.user.id);
    db.prepare('INSERT INTO categories (board_id, name, color) VALUES (?,?,?)').run(r.lastInsertRowid, 'General', '#6366f1');
    return Number(r.lastInsertRowid);
  });
  res.status(201).json({ id });
}));

app.get('/api/boards/:id', auth, needBoard('viewer'), wrap((req, res) => {
  res.json(loadBoard(req.boardId, req.user.id));
}));

app.patch('/api/boards/:id', auth, needBoard('owner'), wrap((req, res) => {
  db.prepare('UPDATE boards SET name = ? WHERE id = ?').run(str(req.body.name, 100, 'Name'), req.boardId);
  res.json({ ok: true });
}));

// Separate from renaming so that editors can change it too.
app.patch('/api/boards/:id/settings', auth, needBoard('editor'), wrap((req, res) => {
  const v = req.body.skip_weekends;
  if (typeof v !== 'boolean') throw new HttpError(400, 'skip_weekends must be true or false');
  db.prepare('UPDATE boards SET skip_weekends = ? WHERE id = ?').run(v ? 1 : 0, req.boardId);
  res.json({ ok: true });
}));

app.delete('/api/boards/:id', auth, needBoard('owner'), wrap((req, res) => {
  db.prepare('DELETE FROM boards WHERE id = ?').run(req.boardId);
  res.json({ ok: true });
}));

// ---------- sharing ----------
const checkRole = (r) => {
  if (r !== 'editor' && r !== 'viewer') throw new HttpError(400, 'Role must be editor or viewer');
  return r;
};

app.post('/api/boards/:id/members', auth, needBoard('owner'), wrap((req, res) => {
  const email = str(req.body.email, 200, 'Email').toLowerCase();
  const role = checkRole(req.body.role || 'editor');
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (!user) throw new HttpError(404, 'No user with that email. They need to register first.');
  if (user.id === req.user.id) throw new HttpError(400, 'You already own this board');
  db.prepare(`INSERT INTO board_members (board_id, user_id, role) VALUES (?,?,?)
    ON CONFLICT(board_id, user_id) DO UPDATE SET role = excluded.role`).run(req.boardId, user.id, role);
  res.json({ ok: true });
}));

app.patch('/api/boards/:id/members/:userId', auth, needBoard('owner'), wrap((req, res) => {
  const r = db.prepare('UPDATE board_members SET role = ? WHERE board_id = ? AND user_id = ?')
    .run(checkRole(req.body.role), req.boardId, Number(req.params.userId));
  if (!r.changes) throw new HttpError(404, 'Member not found');
  res.json({ ok: true });
}));

// Owner can remove anyone; a member can remove themselves (leave).
app.delete('/api/boards/:id/members/:userId', auth, needBoard('viewer'), wrap((req, res) => {
  const uid = Number(req.params.userId);
  if (req.role !== 'owner' && uid !== req.user.id) throw new HttpError(403, 'Insufficient permissions');
  db.prepare('DELETE FROM board_members WHERE board_id = ? AND user_id = ?').run(req.boardId, uid);
  res.json({ ok: true });
}));

// ---------- categories ----------
const color = (c) => {
  if (typeof c !== 'string' || !COLOR_RE.test(c)) throw new HttpError(400, 'Color must be a hex value like #3b82f6');
  return c.toLowerCase();
};

app.post('/api/boards/:id/categories', auth, needBoard('editor'), wrap((req, res) => {
  const r = db.prepare('INSERT INTO categories (board_id, name, color) VALUES (?,?,?)')
    .run(req.boardId, str(req.body.name, 60, 'Name'), color(req.body.color || '#6366f1'));
  res.status(201).json({ id: Number(r.lastInsertRowid) });
}));

app.patch('/api/boards/:id/categories/:cid', auth, needBoard('editor'), wrap((req, res) => {
  const cat = db.prepare('SELECT * FROM categories WHERE id = ? AND board_id = ?').get(Number(req.params.cid), req.boardId);
  if (!cat) throw new HttpError(404, 'Category not found');
  const name = req.body.name !== undefined ? str(req.body.name, 60, 'Name') : cat.name;
  const col = req.body.color !== undefined ? color(req.body.color) : cat.color;
  db.prepare('UPDATE categories SET name = ?, color = ? WHERE id = ?').run(name, col, cat.id);
  res.json({ ok: true });
}));

app.delete('/api/boards/:id/categories/:cid', auth, needBoard('editor'), wrap((req, res) => {
  db.prepare('DELETE FROM categories WHERE id = ? AND board_id = ?').run(Number(req.params.cid), req.boardId);
  res.json({ ok: true });
}));

// ---------- tasks ----------
function taskFields(body, existing, boardId) {
  const t = {
    title: body.title !== undefined ? str(body.title, 200, 'Title') : existing.title,
    description: body.description !== undefined ? str(body.description, 5000, 'Description', false) : existing.description,
    start_date: body.start_date ?? existing.start_date,
    end_date: body.end_date ?? existing.end_date,
    status: body.status ?? existing.status,
    category_id: body.category_id !== undefined ? body.category_id : existing.category_id,
  };
  if (!validDate(t.start_date) || !validDate(t.end_date)) throw new HttpError(400, 'Dates must be valid YYYY-MM-DD');
  if (t.end_date < t.start_date) throw new HttpError(400, 'End date cannot be before start date');
  if (!STATUSES.includes(t.status)) throw new HttpError(400, 'Invalid status');
  if (t.category_id !== null && t.category_id !== undefined) {
    t.category_id = Number(t.category_id);
    if (!db.prepare('SELECT 1 FROM categories WHERE id = ? AND board_id = ?').get(t.category_id, boardId))
      throw new HttpError(400, 'Invalid category');
  } else t.category_id = null;
  return t;
}

const today = () => new Date().toISOString().slice(0, 10);

app.post('/api/boards/:id/tasks', auth, needBoard('editor'), wrap((req, res) => {
  const d = today();
  const t = taskFields(req.body, { title: '', description: '', start_date: d, end_date: d, status: 'todo', category_id: null }, req.boardId);
  const pos = db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM tasks WHERE board_id = ?').get(req.boardId).p;
  const r = db.prepare(`INSERT INTO tasks (board_id, category_id, title, description, start_date, end_date, status, position)
    VALUES (?,?,?,?,?,?,?,?)`).run(req.boardId, t.category_id, t.title, t.description, t.start_date, t.end_date, t.status, pos);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
}));

app.patch('/api/boards/:id/tasks/:tid', auth, needBoard('editor'), wrap((req, res) => {
  const cur = db.prepare('SELECT * FROM tasks WHERE id = ? AND board_id = ?').get(Number(req.params.tid), req.boardId);
  if (!cur) throw new HttpError(404, 'Task not found');
  const t = taskFields(req.body, cur, req.boardId);
  db.prepare(`UPDATE tasks SET category_id=?, title=?, description=?, start_date=?, end_date=?, status=? WHERE id=?`)
    .run(t.category_id, t.title, t.description, t.start_date, t.end_date, t.status, cur.id);
  res.json({ ok: true });
}));

app.delete('/api/boards/:id/tasks/:tid', auth, needBoard('editor'), wrap((req, res) => {
  db.prepare('DELETE FROM tasks WHERE id = ? AND board_id = ?').run(Number(req.params.tid), req.boardId);
  res.json({ ok: true });
}));

// Deletes several tasks at once. Ids already gone (or on another board) are ignored.
app.post('/api/boards/:id/tasks/delete', auth, needBoard('editor'), wrap((req, res) => {
  const ids = req.body.ids;
  if (!Array.isArray(ids) || !ids.length || !ids.every(Number.isInteger))
    throw new HttpError(400, 'ids must be a non-empty array of task ids');
  const del = db.prepare('DELETE FROM tasks WHERE id = ? AND board_id = ?');
  const deleted = transaction(() => ids.reduce((n, id) => n + Number(del.run(id, req.boardId).changes), 0));
  res.json({ deleted });
}));

// Body: { ids: [taskId, ...] } the new priority order (top = highest priority)
app.put('/api/boards/:id/tasks/order', auth, needBoard('editor'), wrap((req, res) => {
  const ids = req.body.ids;
  if (!Array.isArray(ids) || !ids.every(Number.isInteger)) throw new HttpError(400, 'ids must be an array of task ids');
  const existing = db.prepare('SELECT id FROM tasks WHERE board_id = ?').all(req.boardId).map((r) => r.id);
  if (ids.length !== existing.length || new Set(ids).size !== ids.length || !ids.every((i) => existing.includes(i)))
    throw new HttpError(409, 'Task list is out of date; refresh and try again');
  const upd = db.prepare('UPDATE tasks SET position = ? WHERE id = ? AND board_id = ?');
  transaction(() => ids.forEach((id, i) => upd.run(i + 1, id, req.boardId)));
  res.json({ ok: true });
}));

// ---------- report ----------
app.get('/api/boards/:id/report', auth, needBoard('viewer'), wrap((req, res) => {
  const data = loadBoard(req.boardId, req.user.id);
  const html = renderReport(data, req.user);
  const fname = data.board.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'board';
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${fname}-report.html"`);
  res.send(html);
}));

// ---------- static client (production) ----------
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));
app.use((err, _req, res, _next) => {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message });
});

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
