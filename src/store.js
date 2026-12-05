// Simple JSON-file database. One file, saved after every change.
// On Railway, point DATA_DIR at a mounted volume so data survives redeploys.
import fs from "fs";
import path from "path";
import crypto from "crypto";

const DIR = process.env.DATA_DIR || "./data";
const FILE = path.join(DIR, "data.json");
export const UPLOADS = path.join(DIR, "uploads");
fs.mkdirSync(UPLOADS, { recursive: true });

const PAL = ["#ff5a1f", "#2ee67a", "#4f8cff", "#c55cff", "#ffc93c", "#ff3b8d", "#20d3c2", "#ff8a3d"];
export const MAX_RULES = 20;

const blank = () => ({
  config: {
    channelId: process.env.CHANNEL_ID || null,
    winsChannelId: process.env.WINS_CHANNEL_ID || null,
    lossesChannelId: process.env.LOSSES_CHANNEL_ID || null,
    breakevenChannelId: process.env.BREAKEVEN_CHANNEL_ID || null,
    checkinTime: process.env.CHECKIN_TIME || "15:30",
    boardTime: process.env.BOARD_TIME || "21:00",
    tz: process.env.TIMEZONE || "America/Chicago",
    length: Number(process.env.ROUND_DAYS || 30),
  },
  round: null,
  users: {},
  checkins: {}, // { "YYYY-MM-DD": { userId: { done:[i], total, at, posted } } }
  proofs: [],
  trades: [], // every logged trade: { id, userId, date, result, title, pnl, pnlNum, at }
  feed: [],
  history: [],
});

let db;
try {
  db = JSON.parse(fs.readFileSync(FILE, "utf8"));
} catch {
  db = blank();
}

export function save() {
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
}
export const data = () => db;

// Wipe everything (people, rules, trades, check-ins, photos) but keep channel settings.
export function wipeAll() {
  const keep = db.config;
  db = blank(); db.config = keep;
  for (const f of fs.readdirSync(UPLOADS)) { try { fs.unlinkSync(path.join(UPLOADS, f)); } catch {} }
  save();
}

// ---------- dates (always in the crew's timezone) ----------
export function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: db.config.tz, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}
export function addDays(d, n) {
  const t = new Date(d + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
const diff = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);

export function fmt12(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// Eastern time label (the crew runs on ET; Central is always one hour behind).
export function fmtET(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return fmt12(`${(h + 1) % 24}:${String(m).padStart(2, "0")}`) + " ET";
}

// ---------- rounds ----------
export function ensureRound() {
  if (!db.round) {
    db.round = { number: 1, start: today(), length: db.config.length };
    save();
  }
  return db.round;
}
export const dayNum = () => diff(ensureRound().start, today()) + 1;
export const roundOver = () => dayNum() > ensureRound().length;
export function roundDates() {
  const r = ensureRound();
  const n = Math.max(1, Math.min(dayNum(), r.length));
  return Array.from({ length: n }, (_, i) => addDays(r.start, i));
}
export function startNewRound() {
  const r = ensureRound();
  db.history.push({ number: r.number, start: r.start, results: leaderboard() });
  db.round = { number: r.number + 1, start: today(), length: db.config.length };
  for (const u of Object.values(db.users)) u.since = today();
  save();
  return db.round;
}

// ---------- users ----------
export function user(id, name, avatar) {
  let u = db.users[id];
  if (!u) {
    u = db.users[id] = {
      id, name, avatar: avatar || null, photo: null, rules: [],
      key: crypto.randomBytes(16).toString("hex"),
      joined: true, since: today(), first: today(),
      color: PAL[Object.keys(db.users).length % PAL.length],
    };
    save();
  }
  if (name && u.name !== name) u.name = name;
  if (avatar) u.avatar = avatar;
  return u;
}
export const members = () => Object.values(db.users).filter((u) => u.joined);
export const byKey = (k) => (k ? Object.values(db.users).find((u) => u.key === k) : null);

// ---------- check-ins ----------
export const getCheckin = (uid, date = today()) => db.checkins[date]?.[uid];
export function setCheckin(uid, done, date = today()) {
  const u = db.users[uid];
  const prev = getCheckin(uid, date);
  const clean = [...new Set(done.map(Number))].filter((i) => i >= 0 && i < u.rules.length).sort((a, b) => a - b);
  (db.checkins[date] ||= {})[uid] = { ...prev, done: clean, total: u.rules.length, at: Date.now(), posted: prev?.posted ?? -1 };
  save();
  return db.checkins[date][uid];
}
// "+$450" -> 450, "-120" -> -120, "1.2k" -> 1200, "+2R" -> null (R isn't dollars)
export function parsePnl(s, result) {
  const str = String(s || "").replace(/,/g, "").trim();
  if (!str || (/\dR\b/i.test(str) && !str.includes("$"))) return null;
  const m = str.match(/([+-])?\s*\$?\s*(\d+(?:\.\d+)?)\s*(k)?/i);
  if (!m) return null;
  let v = parseFloat(m[2]) * (m[3] ? 1000 : 1);
  if (m[1] === "-" || (result === "loss" && m[1] !== "+")) v = -Math.abs(v);
  return Math.round(v * 100) / 100;
}
export function addTrade(uid, result, title, pnl, date = today()) {
  db.trades ||= [];
  const t = { id: crypto.randomBytes(6).toString("hex"), userId: uid, date, result, title: (title || "").slice(0, 60), pnl: (pnl || "").slice(0, 20), pnlNum: parsePnl(pnl, result), at: Date.now() };
  db.trades.push(t);
  save();
  return t;
}
// Trading result for the day: "win" | "loss" | "be" | "none". Win/loss/be also logs a trade for the P&L board.
export function setResult(uid, result, pnl, note, date = today(), log = true) {
  if (!getCheckin(uid, date)) setCheckin(uid, [], date);
  Object.assign(db.checkins[date][uid], { result, pnl: (pnl || "").slice(0, 20), note: (note || "").slice(0, 200) });
  if (log && result !== "none") addTrade(uid, result, note, pnl, date);
  save();
  return db.checkins[date][uid];
}
const roundTrades = (uid) => { const ds = new Set(roundDates()); return (db.trades || []).filter((t) => t.userId === uid && ds.has(t.date)); };
export function record(uid) {
  const r = { w: 0, l: 0, be: 0 };
  for (const t of roundTrades(uid)) { if (t.result === "win") r.w++; else if (t.result === "loss") r.l++; else if (t.result === "be") r.be++; }
  return r;
}
// What a trade counts as: one account's P&L × how many accounts copied it, unless the owner shows one account.
export const accts = (t) => Math.max(1, Math.min(50, parseInt(t.accounts) || 1));
export function eff(t) {
  if (t.pnlNum == null) return null;
  const u = db.users[t.userId];
  return Math.round(t.pnlNum * (u?.pnlShow === "one" ? 1 : accts(t)) * 100) / 100;
}
export const pnlTotal = (uid) => Math.round(roundTrades(uid).reduce((a, t) => a + (eff(t) || 0), 0) * 100) / 100;

export function pctFor(uid, date) {
  const u = db.users[uid];
  if (u && date < u.since) return null;
  const c = getCheckin(uid, date);
  if (!c) return date >= today() ? null : 0; // no check-in on a past day = missed
  return c.total ? Math.round((c.done.length / c.total) * 100) : 0;
}
export function streak(uid) {
  const ds = roundDates();
  let i = ds.length - 1;
  if (pctFor(uid, ds[i]) !== 100) i--; // today isn't over yet
  let s = 0;
  for (; i >= 0 && pctFor(uid, ds[i]) === 100; i--) s++;
  return s;
}
export function avg(uid) {
  const vals = roundDates().map((d) => pctFor(uid, d)).filter((v) => v != null);
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
}
export const leaderboard = () =>
  members()
    .map((u) => ({ id: u.id, name: u.name, avg: avg(u.id), streak: streak(u.id) }))
    .sort((a, b) => b.avg - a.avg || b.streak - a.streak);

// ---------- "Notify me" list for upcoming features ----------
export function joinWaitlist(uid) { db.waitlist ||= []; if (!db.waitlist.includes(uid)) { db.waitlist.push(uid); save(); } return db.waitlist.length; }

// ---------- feed + proof ----------
// key lets a feed line be taken back or reworded later (a deleted trade, a perfect day that's no longer perfect).
export function unfeed(key) { const n = db.feed.length; db.feed = db.feed.filter((f) => f.key !== key); if (db.feed.length !== n) save(); }
export function refeed(key, text) { const f = db.feed.find((x) => x.key === key); if (f) { f.text = text; save(); } }
export function feed(uid, text, key) {
  db.feed.unshift({ userId: uid, text, at: Date.now(), ...(key ? { key } : {}) });
  db.feed = db.feed.slice(0, 40);
  save();
}
export function addProof(uid, file, caption) {
  const p = { id: crypto.randomBytes(6).toString("hex"), userId: uid, file, caption: (caption || "").slice(0, 140), date: today(), at: Date.now() };
  db.proofs.push(p);
  save();
  return p;
}
export const proofOut = (p) => ({ id: p.id, userId: p.userId, caption: p.caption, url: "uploads/" + p.file, at: p.at });

// ---------- all-time stats (every round since someone joined) ----------
const roundsList = () => [...(db.history || []).map((h) => ({ number: h.number, start: h.start })), { number: ensureRound().number, start: ensureRound().start }].sort((a, b) => (a.start < b.start ? -1 : 1));
function roundOf(date, rs) { let r = rs[0]; for (const x of rs) if (x.start <= date) r = x; return r; }
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
function firstDate(u) {
  if (u.first) return u.first;
  let f = u.since || today();
  for (const d of Object.keys(db.checkins)) if (db.checkins[d][u.id] && d < f) f = d;
  for (const t of db.trades || []) if (t.userId === u.id && t.date < f) f = t.date;
  return f;
}
export function allTime(uid) {
  const u = db.users[uid], t = today(), rs = roundsList(), first = firstDate(u);
  const tr = (db.trades || []).filter((x) => x.userId === uid);
  const rec = { w: 0, l: 0, be: 0 }; let pnl = 0; const byDate = {};
  const years = {}; const Y = (d) => (years[d.slice(0, 4)] ||= { pnl: 0, w: 0, l: 0, be: 0, perfect: 0, sum: 0, n: 0 });
  for (const x of tr) { if (x.result === "win") rec.w++; else if (x.result === "loss") rec.l++; else if (x.result === "be") rec.be++; pnl += eff(x) || 0; byDate[x.date] = (byDate[x.date] || 0) + (eff(x) || 0);
    const y = Y(x.date); y.pnl += eff(x) || 0; if (x.result === "win") y.w++; else if (x.result === "loss") y.l++; else if (x.result === "be") y.be++; }
  const perRound = {}; rs.forEach((r) => (perRound[r.number] = { number: r.number, pnl: 0, sum: 0, n: 0 }));
  let sum = 0, n = 0, perfect = 0, run = 0, best = 0;
  for (let d = first; d <= t; d = addDays(d, 1)) {
    const c = getCheckin(uid, d);
    const p = c ? (c.total ? Math.round((c.done.length / c.total) * 100) : 0) : d < t ? 0 : null;
    if (p == null) continue;
    sum += p; n++; const pr = perRound[roundOf(d, rs).number]; pr.sum += p; pr.n++;
    const yy = Y(d); yy.sum += p; yy.n++; if (p === 100) yy.perfect++;
    if (p === 100) { perfect++; run++; best = Math.max(best, run); } else if (d < t) run = 0;
  }
  for (const [d, v] of Object.entries(byDate)) perRound[roundOf(d, rs).number].pnl += v;
  let bestDay = null;
  for (const [d, v] of Object.entries(byDate)) if (v > 0 && (!bestDay || v > bestDay.pnl)) { const r = roundOf(d, rs); bestDay = { pnl: Math.round(v), round: r.number, day: daysBetween(r.start, d) + 1 }; }
  return {
    pnl: Math.round(pnl), record: rec, rate: rec.w + rec.l ? Math.round((rec.w / (rec.w + rec.l)) * 100) : 0,
    rules: n ? Math.round(sum / n) : 0, perfect, days: n, bestStreak: best, bestDay, since: first,
    years: Object.fromEntries(Object.entries(years).map(([k, y]) => [k, { pnl: Math.round(y.pnl), record: { w: y.w, l: y.l, be: y.be }, rate: y.w + y.l ? Math.round((y.w / (y.w + y.l)) * 100) : 0, perfect: y.perfect, days: y.n, rules: y.n ? Math.round(y.sum / y.n) : 0 }])),
    rounds: Object.values(perRound).filter((r) => r.n || r.pnl).map((r) => ({ number: r.number, pnl: Math.round(r.pnl), rules: r.n ? Math.round(r.sum / r.n) : 0 })),
  };
}

// ---------- badges (all time, small and earned) ----------
const weekKey = (d) => { const x = new Date(d + "T12:00:00Z"); const k = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - k); return x.toISOString().slice(0, 10); };
export function badges(uid, at = allTime(uid)) {
  const tr = (db.trades || []).filter((t) => t.userId === uid).sort((a, b) => a.at - b.at);
  const out = [];
  let run = 0, sniper = false;
  for (const t of tr) { if (t.result === "win") { run++; if (run >= 5) sniper = true; } else if (t.result === "loss") run = 0; }
  if (sniper) out.push("sniper");
  if (at.bestStreak >= 7) out.push("iron");
  const wk = {}; for (const t of tr) wk[weekKey(t.date)] = (wk[weekKey(t.date)] || 0) + (eff(t) || 0);
  const ws = Object.keys(wk).sort(); if (ws.some((w, i) => i && wk[ws[i - 1]] < 0 && wk[w] > 0)) out.push("comeback");
  if (tr.some((t) => (eff(t) || 0) >= 1000)) out.push("bigwin");
  if (tr.length >= 50) out.push("grinder");
  return out;
}

// The screenshot logged with a trade (older trades: the proof photo posted within a minute of it).
function tradeImg(t) {
  if (t.img) return "uploads/" + t.img;
  const p = db.proofs.find((p) => p.userId === t.userId && Math.abs(p.at - t.at) < 60000);
  return p ? "uploads/" + p.file : null;
}

// ---------- what the dashboard reads ----------
export function state(key) {
  const r = ensureRound();
  const t = today();
  const me = byKey(key);
  return {
    round: { number: r.number, start: r.start, length: r.length, day: Math.max(1, Math.min(dayNum(), r.length)) },
    roundsPlayed: roundsList().length,
    checkinTime: fmtET(db.config.checkinTime),
    members: members().map((u) => ({
      id: u.id,
      name: u.name,
      color: u.color,
      avatar: u.photo ? "uploads/" + u.photo : u.avatar ? "av/" + u.id : null,
      cardBg: u.cardBg ? "uploads/" + u.cardBg : null,
      cardVid: u.cardVid ? "uploads/" + u.cardVid : null,
      rules: u.rules,
      days: roundDates().map((d) => pctFor(u.id, d)),
      today: { done: getCheckin(u.id, t)?.done || [], result: getCheckin(u.id, t)?.result || null, pnl: getCheckin(u.id, t)?.pnl || "", title: getCheckin(u.id, t)?.note || "" },
      results: roundDates().map((d) => getCheckin(u.id, d)?.result || null),
      record: record(u.id),
      allTime: allTime(u.id),
      badges: badges(u.id),
      accounts: u.accounts || 1,
      pnlShow: u.pnlShow === "one" ? "one" : "total",
      trades: roundTrades(u.id).map((t) => ({ id: t.id, day: roundDates().indexOf(t.date) + 1, result: t.result, title: t.title, pnl: t.pnl, pnlNum: eff(t), pnlOne: t.pnlNum, accounts: accts(t), at: t.at, img: tradeImg(t), grade: t.grade || null, mood: t.mood || null, rr: t.rr || null, side: t.side || null, posted: Boolean(t.msgId) })),
    })),
    proofs: db.proofs.slice(-300).map(proofOut),
    feed: db.feed.slice(0, 20),
    waitlist: { count: (db.waitlist || []).length, me: Boolean(me && (db.waitlist || []).includes(me.id)) },
    me: me?.id || null,
    login: Boolean(process.env.CLIENT_ID && process.env.CLIENT_SECRET),
  };
}
