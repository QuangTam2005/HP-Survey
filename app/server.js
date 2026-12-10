'use strict';
/**
 * Web khảo sát "AI or Human Presenter?" — máy chủ tự vận hành (Node.js + SQLite)
 * Nhóm 4 anh em siu nhân — FPTU
 *
 * QUYỀN RIÊNG TƯ: không ghi IP, user-agent đầy đủ hay thông tin nhận dạng vào cơ sở dữ liệu hoặc log.
 * IP chỉ được dùng tạm trong bộ nhớ, dưới dạng băm với khóa ngẫu nhiên đổi mỗi lần khởi động,
 * để giới hạn tần suất gọi; không bao giờ ghi ra đĩa.
 */
const express = require('express');
const Database = require('better-sqlite3');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const rawPort = Number(process.env.PORT || 3000);
const PORT = Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const rawAdmin = ('/' + String(process.env.ADMIN_PATH || 'quan-tri').replace(/^\/+|\/+$/g, '')).replace(/[^a-zA-Z0-9/_-]/g, '');
const ADMIN_PATH = rawAdmin && rawAdmin !== '/' ? rawAdmin : '/quan-tri';
const INITIAL_PASSWORD = process.env.ADMIN_PASSWORD || '';
const INITIAL_USER = String(process.env.ADMIN_USER || 'admin').trim();
const SEED_DIR = process.env.SEED_DIR || path.join(__dirname, 'seed-videos');
const rawMaxMb = Number(process.env.MAX_VIDEO_MB || 300);
const MAX_VIDEO_MB = Number.isFinite(rawMaxMb) && rawMaxMb > 0 ? rawMaxMb : 300;
const VIDEO_DIR = path.join(DATA_DIR, 'videos');
fs.mkdirSync(VIDEO_DIR, { recursive: true });

/* ================= Database ================= */
const db = new Database(path.join(DATA_DIR, 'survey.db'));
db.pragma('journal_mode = WAL');
db.pragma('secure_delete = ON'); // ghi đè dữ liệu đã xóa (vd. email bốc thăm) thay vì để sót trên đĩa

const ROUTES = { 1: ['VH', 'UH'], 2: ['UH', 'VH'], 3: ['VA', 'UA'], 4: ['UA', 'VA'] };
const P2 = ['Pos7', 'F1', 'Neg8', 'Pos11', 'Neg9', 'F2', 'Pos12', 'Neg10', 'Pos17', 'F3', 'Neg15', 'Pos18', 'Neg19'];
const SPEC = (() => {
  const s = { A1: [1, 5], A2: [1, 5], E2: [1, 4], E3: [1, 6], A6: [1, 5], A7: [1, 5] };
  P2.forEach(c => s[c] = [1, 5]);
  ['B1', 'B2', 'B3', 'B8', 'B9', 'B10', 'B4', 'B5', 'B6', 'B7'].forEach(c => s[c] = [1, 7]);
  Object.assign(s, { B11: [1, 4], TECH1V: [1, 3], TECH1A: [1, 3] });
  ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'].forEach(c => s[c] = [1, 7]);
  Object.assign(s, { C8: [1, 4], TECH2V: [1, 3], TECH2A: [1, 3] });
  ['TR1', 'TR2', 'TR3', 'EX1', 'EX2', 'EX3', 'D3', 'D4', 'D5', 'ER1', 'HI1'].forEach(c => s[c] = [1, 7]);
  Object.assign(s, { D6: [1, 8], E1: [1, 4] });
  return s;
})();
// Chỉ ở đợt pilot: độ đủ của minh chứng (ESUF) cho video thứ nhất và thứ hai
const SPEC_PILOT = { B4b: [1, 7], C4b: [1, 7] };
// Thứ tự cột theo bảng hỏi chốt 09/12 (56 câu). Bốn cột cuối (B6a, C6a, VC1, VC2) chỉ còn để giữ dữ liệu pilot 1, bài mới để trống.
const ANSWER_COLS = ['A1', 'A2', 'E2', 'E3', ...P2, 'A6', 'A7',
  'B1', 'B2', 'B3', 'B8', 'B9', 'B10', 'TECH1V', 'TECH1A',
  'C1', 'C2', 'C3', 'TECH2V', 'TECH2A',
  'DG1', 'D6', 'D6_other', 'D3', 'D4', 'D5', 'TR1', 'TR2', 'TR3', 'EX1', 'EX2', 'EX3', 'ER1', 'HI1',
  'B4', 'B4b', 'B5', 'B6', 'B7', 'B11', 'C4', 'C4b', 'C5', 'C6', 'C7', 'C8', 'E1',
  'B6a', 'C6a', 'VC1', 'VC2'];
const META_COLS = ['timestamp', 'response_id', 'mode', 'round', 'is_test', 'route', 'assigned_at', 'presenter', 'video1_claim', 'video2_claim',
  'duration_sec', 't_p1', 't_p2', 't_v1', 't_v2', 't_p5', 't_p6', 't_p7', 't_p8', 't_review',
  'v1_watch_sec', 'v1_completed', 'v1_interrupts', 'v2_watch_sec', 'v2_completed', 'v2_interrupts', 'part2_order', 'device', 'answers_hash'];
const TIME_COLS = ['t_p1', 't_p2', 't_v1', 't_v2', 't_p5', 't_p6', 't_p7', 't_p8', 't_review'];
const RESP_COLS = [...META_COLS, ...ANSWER_COLS];
const q = c => '"' + c + '"';
const TEXT_COLS = ['timestamp', 'mode', 'assigned_at', 'answers_hash', 'presenter', 'video1_claim', 'video2_claim', 'part2_order', 'device', 'DG1', 'D6_other'];

db.exec(`
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS assignments (response_id TEXT PRIMARY KEY, timestamp TEXT NOT NULL, is_test INTEGER NOT NULL, route INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS screenouts (response_id TEXT PRIMARY KEY, timestamp TEXT NOT NULL, is_test INTEGER NOT NULL, reason TEXT NOT NULL, A1 INTEGER, A2 INTEGER, A7 INTEGER);
CREATE TABLE IF NOT EXISTS responses (${RESP_COLS.map(c => q(c) + (c === 'response_id' ? ' TEXT PRIMARY KEY' : TEXT_COLS.includes(c) ? ' TEXT' : ' INTEGER')).join(', ')});
-- Email bốc thăm: không thời gian, không mã phản hồi; WITHOUT ROWID nên không lưu thứ tự chèn
CREATE TABLE IF NOT EXISTS draw (email TEXT PRIMARY KEY) WITHOUT ROWID;
-- Vé bốc thăm: chỉ lưu bản băm của vé, không lưu email; vé dùng xong bị xóa (tok = NULL)
CREATE TABLE IF NOT EXISTS draw_tickets (response_id TEXT PRIMARY KEY, tok TEXT, exp INTEGER, used INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
`);
// Nâng cấp bảng cũ nếu thiếu cột mới
for (const t of ['assignments', 'screenouts']) { const h = db.prepare(`PRAGMA table_info(${t})`).all().map(r => r.name);
  if (!h.includes('mode')) db.exec(`ALTER TABLE ${t} ADD COLUMN mode TEXT`); if (!h.includes('round')) db.exec(`ALTER TABLE ${t} ADD COLUMN round INTEGER`); }
{ const have = db.prepare('PRAGMA table_info(responses)').all().map(r => r.name);
  for (const c of RESP_COLS) if (!have.includes(c)) db.exec(`ALTER TABLE responses ADD COLUMN ${q(c)} ${TEXT_COLS.includes(c) ? 'TEXT' : 'INTEGER'}`); }
const getS = k => { const r = db.prepare('SELECT v FROM settings WHERE k=?').get(k); return r ? JSON.parse(r.v) : undefined; };
const setS = (k, v) => db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v));
const defaultConfig = () => ({ videos: { VH: '', UH: '', VA: '', UA: '' }, files: { VH: null, UH: null, VA: null, UA: null }, minSec: 40, open: true, target: 0, aspect: '16:9' });
const config = () => { const c = Object.assign(defaultConfig(), getS('config') || {}); c.videos = Object.assign(defaultConfig().videos, c.videos); c.files = Object.assign(defaultConfig().files, c.files); return c; };
const now = () => new Date().toISOString();

/* ================= Password ================= */
function hashPw(pw, salt) { return crypto.scryptSync(String(pw), Buffer.from(salt, 'hex'), 64, { N: 16384, r: 8, p: 1 }).toString('hex'); }
function checkUser(u) { const a = Buffer.from(String(u || '').trim().toLowerCase()), b = Buffer.from(String(getS('admin_user') || '').toLowerCase()); return a.length === b.length && crypto.timingSafeEqual(a, b); }
function setPassword(pw) { const salt = crypto.randomBytes(16).toString('hex'); setS('pw', { salt, hash: hashPw(pw, salt) }); }
function checkPassword(pw) {
  const s = getS('pw'); if (!s) return false;
  const a = Buffer.from(hashPw(String(pw || ''), s.salt), 'hex'), b = Buffer.from(s.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
if (!getS('pw')) {
  if (!INITIAL_PASSWORD || INITIAL_PASSWORD.length < 10) { console.error('Thiếu ADMIN_PASSWORD (ít nhất 10 ký tự) cho lần chạy đầu.'); process.exit(1); }
  setPassword(INITIAL_PASSWORD);
}
if (!getS('admin_user')) {
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(INITIAL_USER)) { console.error('ADMIN_USER không hợp lệ.'); process.exit(1); }
  setS('admin_user', INITIAL_USER);
}
if (!getS('config')) setS('config', defaultConfig());
/* ---- Chế độ và đợt khảo sát (test / pilot / main). Reset = mở đợt mới; dữ liệu đợt cũ giữ nguyên trong cơ sở dữ liệu ---- */
const MODES = { test: 'Chạy thử', pilot: 'Pilot', main: 'Chính thức' };
if (!getS('phase')) { const p = { mode: 'test', round: 1, startedAt: new Date().toISOString(), note: 'Đợt đầu', allowPrevious: true }; setS('phase', p); setS('rounds', [p]); }
const phase = () => getS('phase');
// Gắn đợt cho dữ liệu cũ (nếu nâng cấp từ bản trước)
for (const t of ['assignments', 'screenouts', 'responses']) db.prepare(`UPDATE ${t} SET mode = COALESCE(mode, 'test'), round = COALESCE(round, 1)`).run();
const SEED_VERSION = '2026-12-10-phu-de'; // đổi chuỗi này khi thay bộ video trong seed-videos/
/* ---- Nạp sẵn video từ thư mục seed (VH.mp4, UH.mp4, VA.mp4, UA.mp4) nếu chưa từng nạp ---- */
try {
  const c = config(), seeded = getS('seed_loaded') || {};
  let changed = false, seedChanged = false;
  for (const k of ['VH', 'UH', 'VA', 'UA']) {
    if (c.files[k]) { if (!seeded[k]) { seeded[k] = true; seedChanged = true; } continue; }
    const src = path.join(SEED_DIR, k + '.mp4');
    if (!seeded[k] && fs.existsSync(src)) {
      const name = crypto.randomBytes(16).toString('hex') + '.mp4';
      fs.copyFileSync(src, path.join(VIDEO_DIR, name));
      c.files[k] = { name, size: fs.statSync(src).size }; changed = true;
      seeded[k] = true; seedChanged = true;
      console.log('Đã nạp video ' + k);
    }
  }
  if (changed) { if (!getS('aspect_set')) { c.aspect = '9:16'; setS('aspect_set', true); } setS('config', c); if (!getS('seed_version')) setS('seed_version', SEED_VERSION); }
  if (seedChanged) setS('seed_loaded', seeded);
} catch (e) { console.error('Không nạp được video seed:', e.message); }
/* ---- Bộ video seed mới (có phụ đề, 10/12/2026): thay 1 lần cho các máy chủ đã nạp bộ cũ ----
   Chỉ chạy khi phiên bản ghi trong cơ sở dữ liệu khác SEED_VERSION và đủ cả 4 file seed.
   Sau khi thay, video tải lên từ trang quản trị sẽ không bị ghi đè ở các lần khởi động sau. */
try {
  const ks = ['VH', 'UH', 'VA', 'UA'], c = config();
  if (getS('seed_version') !== SEED_VERSION && ks.every(k => fs.existsSync(path.join(SEED_DIR, k + '.mp4')))) {
    for (const k of ks) {
      const src = path.join(SEED_DIR, k + '.mp4'), name = crypto.randomBytes(16).toString('hex') + '.mp4';
      fs.copyFileSync(src, path.join(VIDEO_DIR, name));
      const old = c.files[k] && c.files[k].name;
      c.files[k] = { name, size: fs.statSync(src).size };
      if (old && /^[0-9a-f]{32}\.mp4$/.test(old)) { try { fs.unlinkSync(path.join(VIDEO_DIR, old)); } catch (e) { /* file cũ đã mất thì bỏ qua */ } }
    }
    setS('config', c); setS('seed_version', SEED_VERSION);
    console.log('Đã thay 4 video bằng bộ seed ' + SEED_VERSION);
  }
} catch (e) { console.error('Không thay được bộ video seed mới:', e.message); }

/* ================= In-memory helpers (không ghi ra đĩa) ================= */
const IP_KEY = crypto.randomBytes(32); // đổi mỗi lần khởi động → không thể đảo ngược hay ghép qua các lần chạy
const ipTag = req => crypto.createHmac('sha256', IP_KEY).update(String(req.ip || '')).digest('hex').slice(0, 16);
const buckets = new Map();
function limited(key, max, windowMs) {
  const t = Date.now(), b = buckets.get(key);
  if (!b || t > b.reset) { buckets.set(key, { n: 1, reset: t + windowMs }); return false; }
  b.n++; return b.n > max;
}
setInterval(() => { const t = Date.now(); for (const [k, b] of buckets) if (t > b.reset) buckets.delete(k); }, 60000).unref();
function rate(req, name, perIpPerMin, globalPerMin) {
  if (limited('g:' + name, globalPerMin, 60000) || limited(name + ':' + ipTag(req), perIpPerMin, 60000)) {
    const e = new Error('Hệ thống đang bận, vui lòng thử lại sau ít phút.'); e.status = 429; throw e;
  }
}
const sessions = new Map(); // phiên admin
setInterval(() => { const t = Date.now(); for (const [k, s] of sessions) if (t > s.exp || t - s.seen > 30 * 60000) sessions.delete(k); }, 60000).unref();

/* ================= Validation ================= */
const validId = id => typeof id === 'string' && /^[a-z0-9]{16}$/.test(id);
const int = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
const cleanText = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const noFormula = v => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) ? "'" + v : v;
const bad = (msg, status = 400) => { const e = new Error(msg); e.status = status; return e; };

/* ================= App ================= */
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback, uniquelocal'); // nhận IP thật từ Caddy, chỉ để giới hạn tần suất

const CSP_SURVEY = ["default-src 'self'", "script-src 'self' https://www.youtube.com https://s.ytimg.com", "style-src 'self' 'unsafe-inline'",
  "font-src 'self'", "img-src 'self' data: https://i.ytimg.com", "media-src 'self' https:", "connect-src 'self'",
  "frame-src https://www.youtube-nocookie.com https://drive.google.com", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'", "object-src 'none'"].join('; ');
const CSP_ADMIN = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data:",
  "media-src 'self' https:", "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'", "object-src 'none'"].join('; ');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Referrer-Policy': 'strict-origin-when-cross-origin' // YouTube nhúng cần biết trang gốc
  });
  next();
});
const pub = p => path.join(__dirname, 'public', p);
app.get('/', (req, res) => { res.set('Content-Security-Policy', CSP_SURVEY); res.set('Cache-Control', 'no-cache'); res.sendFile(pub('index.html')); });
app.get(ADMIN_PATH, (req, res) => { res.set('Content-Security-Policy', CSP_ADMIN); res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' }); res.sendFile(pub('admin.html')); });
app.get(['/favicon.png', '/favicon.ico'], (req, res) => { res.set('Cache-Control', 'public, max-age=604800'); res.type('image/png').sendFile(pub('favicon.png')); });
app.get('/robots.txt', (req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));
app.use('/fonts', express.static(pub('fonts'), { maxAge: '30d', immutable: true }));
app.get(['/app.js', '/admin.js'], (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(pub(req.path.slice(1))); });
// Video tự lưu: tên tệp ngẫu nhiên, không lộ điều kiện; hỗ trợ tua (Range)
app.get('/media/:id', (req, res) => {
  if (!/^[a-f0-9]{32}\.(mp4|webm)$/.test(req.params.id)) return res.sendStatus(404);
  res.set('Cache-Control', 'private, max-age=3600');
  res.sendFile(path.join(VIDEO_DIR, req.params.id), err => { if (err && !res.headersSent) res.sendStatus(404); });
});

const json = express.json({ limit: '32kb' });
const api = express.Router();
api.use(json);
// Chỉ nhận yêu cầu từ chính trang (chống CSRF / gọi chéo site)
api.use((req, res, next) => {
  if (req.method !== 'GET') {
    const origin = req.get('origin'), host = req.get('host');
    let okOrigin = true; if (origin) { try { okOrigin = new URL(origin).host === host; } catch (e) { okOrigin = false; } }
    if (req.get('x-requested-with') !== 'survey' || !okOrigin) return next(bad('Yêu cầu không hợp lệ.', 403));
  }
  res.set('Cache-Control', 'no-store');
  next();
});

/* ---------- Participant API ---------- */
api.get('/config', (req, res) => { const c = config(), p = phase(); res.json({ open: c.open !== false, minSec: c.minSec, aspect: c.aspect, round: p.round, allowPrevious: !!p.allowPrevious, pilot: p.mode === 'pilot' }); });
const videoUrl = (c, k) => c.files[k] ? '/media/' + c.files[k].name : (c.videos[k] || '');

const assignTx = db.transaction((id, isTest) => {
  const ex = db.prepare('SELECT route FROM assignments WHERE response_id=?').get(id);
  if (ex) return ex.route;
  const p = phase(), key = (isTest ? 'block_test_r' : 'block_r') + p.round;
  let block = getS(key) || [];
  if (!block.length) { block = [1, 2, 3, 4]; for (let i = 3; i > 0; i--) { const j = crypto.randomInt(i + 1); [block[i], block[j]] = [block[j], block[i]]; } }
  const route = block.shift(); setS(key, block);
  db.prepare('INSERT INTO assignments(response_id,timestamp,is_test,route,mode,round) VALUES(?,?,?,?,?,?)').run(id, now(), isTest ? 1 : 0, route, p.mode, p.round);
  return route;
});
api.post('/assign', (req, res) => {
  const { response_id, is_test } = req.body || {};
  if (!validId(response_id)) throw bad('Yêu cầu không hợp lệ.');
  const c = config(); if (c.open === false) throw bad('Khảo sát đã đóng.', 403);
  rate(req, 'asg', 40, 600);
  const route = assignTx(response_id, !!is_test), pair = ROUTES[route];
  res.json({ route, types: pair, videos: [videoUrl(c, pair[0]), videoUrl(c, pair[1])], minSec: c.minSec, aspect: c.aspect });
});

api.post('/screenout', (req, res) => {
  const d = req.body || {};
  if (!validId(d.response_id) || !['A1_under18', 'A2_never', 'A7_fail'].includes(d.reason)) throw bad('Yêu cầu không hợp lệ.');
  rate(req, 'scr', 40, 600);
  const p = phase();
  db.prepare('INSERT OR IGNORE INTO screenouts(response_id,timestamp,is_test,reason,A1,A2,A7,mode,round) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(d.response_id, now(), d.is_test ? 1 : 0, d.reason, int(d.A1, 1, 5), int(d.A2, 1, 5), int(d.A7, 1, 5), p.mode, p.round);
  res.json({ ok: true });
});

const insertResp = db.prepare(`INSERT INTO responses(${RESP_COLS.map(q).join(',')}) VALUES(${RESP_COLS.map(() => '?').join(',')})`);
// Vé bốc thăm lưu trong cơ sở dữ liệu (không mất khi khởi động lại máy chủ), chỉ lưu bản băm.
// Mỗi bài nộp có tối đa 1 vé còn hiệu lực; gửi lại thì cấp vé mới thay vé cũ; vé đã dùng thì báo drawUsed.
function issueTicket(rid) {
  const cur = db.prepare('SELECT used FROM draw_tickets WHERE response_id=?').get(rid);
  if (cur && cur.used) return { drawUsed: true };
  const ticket = crypto.randomBytes(16).toString('hex');
  db.prepare('INSERT INTO draw_tickets(response_id, tok, exp, used) VALUES(?,?,?,0) ON CONFLICT(response_id) DO UPDATE SET tok=excluded.tok, exp=excluded.exp')
    .run(rid, crypto.createHash('sha256').update(ticket).digest('hex'), Date.now() + 24 * 3600000);
  return { drawTicket: ticket };
}
api.post('/submit', (req, res) => {
  const d = req.body || {};
  if (!validId(d.response_id)) throw bad('Yêu cầu không hợp lệ.');
  rate(req, 'sub', 40, 600);
  const a = db.prepare('SELECT route, is_test, timestamp, mode, round FROM assignments WHERE response_id=?').get(d.response_id);
  if (!a) throw bad('Phiên khảo sát không hợp lệ.');
  if (db.prepare('SELECT 1 FROM responses WHERE response_id=?').get(d.response_id)) return res.json(Object.assign({ ok: true, duplicate: true }, issueTicket(d.response_id)));
  const pair = ROUTES[a.route];
  const row = { timestamp: now(), response_id: d.response_id, mode: a.mode, round: a.round, is_test: a.is_test, route: a.route, assigned_at: a.timestamp,
    presenter: pair[0][1], video1_claim: pair[0][0], video2_claim: pair[1][0],
    duration_sec: int(d.duration_sec, 0, 86400), v1_watch_sec: int(d.v1_watch_sec, 0, 3600), v1_completed: int(d.v1_completed, 0, 1),
    v2_watch_sec: int(d.v2_watch_sec, 0, 3600), v2_completed: int(d.v2_completed, 0, 1), device: d.device === 'mobile' ? 'mobile' : 'desktop',
    v1_interrupts: int(d.v1_interrupts, 0, 1000), v2_interrupts: int(d.v2_interrupts, 0, 1000) };
  for (const c of TIME_COLS) row[c] = int(d[c], 0, 86400);
  const P2A = P2.concat(['A7']);
  const order = String(d.part2_order || '').split(' ').filter(c => P2A.includes(c));
  row.part2_order = new Set(order).size === P2A.length ? order.join(' ') : null;
  const missing = [];
  for (const c of Object.keys(SPEC)) { const v = int(d[c], SPEC[c][0], SPEC[c][1]); if (v === null) missing.push(c); else row[c] = v; }
  if (a.mode === 'pilot') for (const c of Object.keys(SPEC_PILOT)) { const v = int(d[c], SPEC_PILOT[c][0], SPEC_PILOT[c][1]); if (v === null) missing.push(c); else row[c] = v; }
  if (missing.length) throw bad('Thiếu hoặc sai câu trả lời: ' + missing.join(', '));
  // Dấu vân câu trả lời: băm toàn bộ câu đóng, dùng để phát hiện bài nộp trùng y hệt (không chứa thông tin nhận dạng)
  row.answers_hash = crypto.createHash('sha256').update(Object.keys(SPEC).map(c => row[c]).join(',')).digest('hex').slice(0, 16);
  row.DG1 = cleanText(d.DG1, 1500); row.D6_other = row.D6 === 8 ? cleanText(d.D6_other, 200) : '';
  insertResp.run(...RESP_COLS.map(c => row[c] === undefined ? null : row[c]));
  res.json(Object.assign({ ok: true }, issueTicket(d.response_id)));
});

api.post('/draw', (req, res) => {
  const email = String((req.body || {}).email || '').trim().toLowerCase(), ticket = (req.body || {}).ticket;
  if (!/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(email) || email.length > 120) throw bad('Email không hợp lệ.');
  rate(req, 'draw', 20, 300);
  if (typeof ticket !== 'string' || !/^[0-9a-f]{32}$/.test(ticket)) throw bad('Phiên bốc thăm không hợp lệ. Vui lòng tải lại trang.');
  const tok = crypto.createHash('sha256').update(ticket).digest('hex');
  const r = db.prepare('SELECT response_id, exp FROM draw_tickets WHERE tok=?').get(tok);
  if (!r) throw bad('Email cho bài khảo sát này đã được ghi nhận trước đó.');
  if (Date.now() > r.exp) throw bad('Phiên bốc thăm đã quá 24 giờ.');
  const t = db.prepare('SELECT is_test FROM assignments WHERE response_id=?').get(r.response_id);
  // Xóa vé trước rồi mới lưu email: email và mã phản hồi không bao giờ nằm cùng một dòng
  db.transaction(() => {
    db.prepare('UPDATE draw_tickets SET tok=NULL, exp=NULL, used=1 WHERE response_id=?').run(r.response_id);
    if (!(t && t.is_test)) db.prepare('INSERT OR IGNORE INTO draw(email) VALUES(?)').run(email);
  })();
  res.json({ ok: true });
});

/* ---------- Admin API ---------- */
const COOKIE = '__Host-sv_admin';
function cookieVal(req) { const m = (req.get('cookie') || '').match(/(?:^|;\s*)__Host-sv_admin=([a-f0-9]{64})/); return m && m[1]; }
function auth(req, res, next) {
  const t = cookieVal(req), s = t && sessions.get(t), n = Date.now();
  if (!s || n > s.exp || n - s.seen > 30 * 60000) { if (t) sessions.delete(t); return next(bad('AUTH', 401)); }
  s.seen = n; next();
}
const setCookie = (res, v, maxAge) => res.set('Set-Cookie', `${COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`);

api.post('/admin/login', (req, res) => {
  const key = 'loginfail:' + ipTag(req), b = buckets.get(key), g = buckets.get('loginfail:g'), t = Date.now();
  if ((b && t < b.reset && b.n >= 5) || (g && t < g.reset && g.n >= 50)) throw bad('Đăng nhập sai quá nhiều lần. Thử lại sau 15 phút.', 429);
  const okUser = checkUser((req.body || {}).username), okPw = checkPassword((req.body || {}).password);
  if (!okUser || !okPw) {
    limited(key, 5, 15 * 60000); limited('loginfail:g', 50, 15 * 60000);
    return setTimeout(() => res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' }), 1000);
  }
  buckets.delete(key);
  const tok = crypto.randomBytes(32).toString('hex');
  sessions.set(tok, { exp: t + 2 * 3600000, seen: t });
  setCookie(res, tok, 7200);
  res.json({ ok: true });
});
api.post('/admin/logout', (req, res) => { const t = cookieVal(req); if (t) sessions.delete(t); setCookie(res, '', 0); res.json({ ok: true }); });

const table = (sql, cols) => ({ headers: cols, rows: db.prepare(sql).raw().all().map(r => r.map(v => v == null ? '' : String(v))) });
api.get('/admin/data', auth, (req, res) => {
  const c = config(), host = req.get('host');
  res.json({
    responses: table(`SELECT ${RESP_COLS.map(q).join(',')} FROM responses ORDER BY timestamp`, RESP_COLS),
    screenouts: table('SELECT timestamp,response_id,mode,round,is_test,reason,A1,A2,A7 FROM screenouts ORDER BY timestamp', ['timestamp', 'response_id', 'mode', 'round', 'is_test', 'reason', 'A1', 'A2', 'A7']),
    assignments: table('SELECT timestamp,response_id,mode,round,is_test,route FROM assignments ORDER BY timestamp', ['timestamp', 'response_id', 'mode', 'round', 'is_test', 'route']),
    phase: phase(), rounds: getS('rounds') || [], modes: MODES, adminUser: getS('admin_user'),
    drawCount: db.prepare('SELECT COUNT(*) n FROM draw').get().n,
    config: { videos: c.videos, files: Object.fromEntries(Object.entries(c.files).map(([k, f]) => [k, f && { url: '/media/' + f.name, size: f.size }])), minSec: c.minSec, open: c.open, target: c.target, aspect: c.aspect },
    webUrl: 'https://' + host + '/', adminUrl: 'https://' + host + ADMIN_PATH
  });
});
api.get('/admin/draw', auth, (req, res) => res.json(db.prepare('SELECT email FROM draw').raw().all().map(r => r[0])));
api.post('/admin/draw/clear', auth, (req, res) => { db.prepare('DELETE FROM draw').run(); db.exec('VACUUM'); res.json({ ok: true }); });
api.post('/admin/config', auth, (req, res) => {
  const b = req.body || {}, c = config(), v = b.videos || {};
  for (const k of ['VH', 'UH', 'VA', 'UA']) {
    const u = String(v[k] || '').trim().slice(0, 500);
    if (u && !/^https:\/\//i.test(u)) throw bad('Link video phải bắt đầu bằng https:// (' + k + ').');
    c.videos[k] = u;
  }
  c.minSec = Math.max(0, Math.min(600, Number(b.minSec) || 0));
  c.open = !!b.open; c.target = Math.max(0, Math.min(100000, Number(b.target) || 0));
  c.aspect = b.aspect === '9:16' ? '9:16' : '16:9';
  setS('config', c); res.json({ ok: true });
});
api.post('/admin/password', auth, (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!checkPassword(oldPassword)) throw bad('Mật khẩu cũ không đúng.');
  const n = String(newPassword || '');
  if (n.length < 10) throw bad('Mật khẩu mới cần ít nhất 10 ký tự.');
  setPassword(n);
  const cur = cookieVal(req); for (const k of sessions.keys()) if (k !== cur) sessions.delete(k); // đăng xuất các phiên khác
  res.json({ ok: true });
});
api.post('/admin/round', auth, (req, res) => {
  const b = req.body || {}, mode = String(b.mode || '');
  if (!MODES[mode]) throw bad('Chế độ không hợp lệ.');
  if (b.confirm !== 'RESET') throw bad('Thiếu xác nhận.');
  const old = phase(), rounds = getS('rounds') || [];
  const t = now(); if (rounds.length) rounds[rounds.length - 1].endedAt = t;
  const p = { mode, round: old.round + 1, startedAt: t, note: cleanText(b.note, 200), allowPrevious: !!b.allowPrevious };
  rounds.push(p); setS('rounds', rounds); setS('phase', p);
  res.json({ ok: true, phase: p });
});
api.post('/admin/video/:key/clear', auth, (req, res) => {
  const k = req.params.key; if (!ROUTES[1].concat(ROUTES[3]).includes(k)) throw bad('Sai mã video.');
  const c = config(); if (c.files[k]) fs.rm(path.join(VIDEO_DIR, c.files[k].name), () => {}); c.files[k] = null; setS('config', c); res.json({ ok: true });
});
app.use('/api', api);

// Tải video lên (luồng nhị phân, không qua JSON)
app.post('/api/admin/video/:key', (req, res, next) => {
  if (req.get('x-requested-with') !== 'survey') return next(bad('Yêu cầu không hợp lệ.', 403));
  auth(req, res, err => {
    if (err) return next(err);
    const k = req.params.key; if (!['VH', 'UH', 'VA', 'UA'].includes(k)) return next(bad('Sai mã video.'));
    const type = (req.get('content-type') || '').split(';')[0];
    const ext = type === 'video/mp4' ? 'mp4' : type === 'video/webm' ? 'webm' : null;
    if (!ext) return next(bad('Chỉ nhận video .mp4 hoặc .webm.'));
    const len = Number(req.get('content-length') || 0);
    if (len > MAX_VIDEO_MB * 1048576) return next(bad('Video quá lớn (tối đa ' + MAX_VIDEO_MB + ' MB).', 413));
    const name = crypto.randomBytes(16).toString('hex') + '.' + ext, tmp = path.join(VIDEO_DIR, name + '.part');
    const out = fs.createWriteStream(tmp, { flags: 'wx' }); let size = 0, settled = false, head = Buffer.alloc(0);
    const cleanup = () => { req.unpipe(out); out.destroy(); fs.rm(tmp, () => {}); };
    const fail = err => { if (settled) return; settled = true; cleanup(); if (!res.headersSent) next(err); };
    req.on('aborted', () => { if (!settled) { settled = true; cleanup(); } });
    req.on('error', e => fail(e));
    res.on('close', () => { if (!settled && !res.writableEnded) { settled = true; cleanup(); } });
    req.on('data', ch => {
      if (settled) return;
      size += ch.length;
      if (head.length < 16) head = Buffer.concat([head, ch]).subarray(0, 16);
      if (size > MAX_VIDEO_MB * 1048576) fail(bad('Video quá lớn.', 413));
    });
    req.pipe(out);
    out.on('finish', () => {
      if (settled) return;
      const okMagic = ext === 'mp4' ? head.subarray(4, 8).toString() === 'ftyp' : head.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
      if (!okMagic) return fail(bad('Tệp không phải video hợp lệ.'));
      try {
        fs.renameSync(tmp, path.join(VIDEO_DIR, name));
        const c = config(); if (c.files[k]) fs.rm(path.join(VIDEO_DIR, c.files[k].name), () => {});
        c.files[k] = { name, size }; setS('config', c);
        settled = true;
        res.json({ ok: true, url: '/media/' + name, size });
      } catch (e) { fail(e); }
    });
    out.on('error', e => fail(e));
  });
});

app.use((req, res) => res.status(404).type('text/plain').send('Không tìm thấy.'));
// Lỗi: không lộ chi tiết nội bộ, không ghi log dữ liệu người dùng
app.use((err, req, res, next) => {
  const status = err.status || (err.type === 'entity.too.large' ? 413 : err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500) console.error('Lỗi máy chủ:', err.message);
  const msg = status >= 500 ? 'Lỗi máy chủ, vui lòng thử lại.' : status === 413 && err.type ? 'Dữ liệu gửi lên quá lớn.' : status === 400 && err.type ? 'Dữ liệu không hợp lệ.' : err.message;
  res.status(status).json({ error: msg });
});

const server = app.listen(PORT, () => console.log(`Khảo sát chạy ở cổng ${PORT}. Trang admin: ${ADMIN_PATH}`));
server.requestTimeout = 30 * 60 * 1000;
