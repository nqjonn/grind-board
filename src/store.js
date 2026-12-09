// Simple JSON-file database. One file, saved after every change.
// On Railway, point DATA_DIR at a mounted volume so data survives redeploys.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { AsyncLocalStorage } from "async_hooks";

const DIR = process.env.DATA_DIR || "./data";
const FILE = path.join(DIR, "data.json");
export const UPLOADS = path.join(DIR, "uploads");
fs.mkdirSync(UPLOADS, { recursive: true });

const PAL = ["#ff5a1f", "#2ee67a", "#4f8cff", "#c55cff", "#ffc93c", "#ff3b8d", "#20d3c2", "#ff8a3d"];
export const MAX_RULES = 20;

// The original server (NqJonn's Community). Anything that doesn't name a server runs as this one,
// so the original setup behaves exactly as it did before servers were split.
export const HOME = process.env.GUILD_ID || "home";

const blank = (gid = HOME) => ({
  config: gid === HOME ? {
    channelId: process.env.CHANNEL_ID || null,
    winsChannelId: process.env.WINS_CHANNEL_ID || null,
    lossesChannelId: process.env.LOSSES_CHANNEL_ID || null,
    breakevenChannelId: process.env.BREAKEVEN_CHANNEL_ID || null,
    checkinTime: process.env.CHECKIN_TIME || "15:30",
    boardTime: process.env.BOARD_TIME || "21:00",
    tz: process.env.TIMEZONE || "America/Chicago",
    length: Number(process.env.ROUND_DAYS || 30),
  } : { channelId: null, winsChannelId: null, lossesChannelId: null, breakevenChannelId: null, checkinTime: "11:00", boardTime: "20:00", tz: "America/New_York", length: 30 },
  round: null,
  users: {},
  checkins: {}, // { "YYYY-MM-DD": { userId: { done:[i], total, at, posted } } }
  proofs: [],
  trades: [], // every logged trade: { id, userId, date, result, title, pnl, pnlNum, at }
  feed: [],
  history: [],
});

// One file holds every server: { v: 2, guilds: { [guildId]: <that server's data> } }.
// Older files (one server, no "guilds") become the home server's data, untouched.
let root;
try {
  root = JSON.parse(fs.readFileSync(FILE, "utf8"));
} catch {
  root = null;
}
if (!root) root = { v: 2, guilds: { [HOME]: blank(HOME) } };
else if (!root.guilds) {
  try { fs.copyFileSync(FILE, path.join(DIR, "data.v1-backup.json")); } catch {}
  root = { v: 2, guilds: { [HOME]: root } };
}

// Safety net: if GUILD_ID isn't set, the original data sits under "home". The first real server
// the bot sees is the original one (it was only ever in one), so that ID is linked to "home".
const norm = (gid) => (gid && HOME === "home" && root.homeId === gid ? "home" : gid);
function claimHome(gid) {
  if (HOME === "home" && !root.homeId && gid && gid !== "home" && !root.guilds[gid]) { root.homeId = gid; save(); return true; }
  return false;
}

// Which server the current request / interaction / job is for.
const ctx = new AsyncLocalStorage();
export const guildId = () => ctx.getStore() || HOME;
export const withGuild = (gid, fn) => { gid = norm(gid); return ctx.run(gid && root.guilds[gid] ? gid : HOME, fn); };
export const hasGuild = (gid) => Boolean(gid && root.guilds[norm(gid)]);
export const guildIds = () => Object.keys(root.guilds);
// The Discord ID of a server key ("home" maps back to the real ID once known).
export const discordId = (gid = guildId()) => (gid === "home" ? root.homeId || process.env.GUILD_ID || null : gid);
// Add a server the first time the bot joins it (never touches an existing one).
export function ensureGuild(gid, name) {
  if (!gid) return null;
  if (claimHome(gid)) return root.guilds.home;
  gid = norm(gid);
  if (!root.guilds[gid]) { root.guilds[gid] = blank(gid); save(); }
  if (name && root.guilds[gid].config.name !== name && gid !== HOME) { root.guilds[gid].config.name = name; save(); }
  return root.guilds[gid];
}
// Find the server a personal login key belongs to.
export function guildOfKey(k) {
  if (!k) return null;
  for (const [gid, g] of Object.entries(root.guilds)) if (Object.values(g.users).some((u) => u.key === k)) return gid;
  return null;
}
const D = () => root.guilds[guildId()] || root.guilds[HOME];

export function save() {
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(root));
  fs.renameSync(tmp, FILE);
}
export const data = () => D();
// The name shown on cards and pages.
export const serverName = () => D().config.name || (guildId() === HOME ? "NqJonn's Community" : "Kept");

// ---------- server settings (admins change these from the site or /setup) ----------
const okTime = (t) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t || "");
const okTz = (z) => { try { new Intl.DateTimeFormat("en-US", { timeZone: z }); return true; } catch { return false; } };
export const publicConfig = () => { const c = D().config; return { name: serverName(), checkinTime: c.checkinTime, boardTime: c.boardTime, tz: c.tz, length: c.length, channelId: c.channelId || null, skips: skipsAllowed(), offDays: Object.entries(D().offDays || {}).filter(([d]) => d >= today()).sort().map(([date, why]) => ({ date, why })) }; };
export function setConfig(b) {
  const c = D().config;
  if (b.name != null) { const n = String(b.name).trim().slice(0, 40); if (n) c.name = n; }
  if (b.checkinTime != null) { if (!okTime(b.checkinTime)) throw new Error("Times need to look like 11:00 (24-hour)."); c.checkinTime = b.checkinTime; }
  if (b.boardTime != null) { if (!okTime(b.boardTime)) throw new Error("Times need to look like 21:00 (24-hour)."); c.boardTime = b.boardTime; }
  if (b.tz != null) { if (!okTz(b.tz)) throw new Error("That time zone isn't recognized."); c.tz = b.tz; }
  if (b.length != null) { const n = Math.round(Number(b.length)); if (!(n >= 7 && n <= 90)) throw new Error("Rounds can be 7 to 90 days."); c.length = n; }
  if (b.skips != null) { const n = Math.round(Number(b.skips)); if (!(n >= 0 && n <= 10)) throw new Error("Skip days can be 0 to 10 a round."); c.skips = n; }
  save();
  return publicConfig();
}

// Wipe this server's people, rules, trades, check-ins and photos, but keep its channel settings.
export function wipeAll() {
  const gid = guildId(), keep = D().config;
  const files = new Set([...D().proofs.map((p) => p.file), ...D().trades.map((t) => t.img), ...Object.values(D().users).flatMap((u) => [u.photo, u.cardBg, u.cardVid])].filter(Boolean));
  const offd = D().offDays; root.guilds[gid] = blank(gid); root.guilds[gid].config = keep; if (offd) root.guilds[gid].offDays = offd;
  if (gid === HOME && guildIds().length === 1) { for (const f of fs.readdirSync(UPLOADS)) { try { fs.unlinkSync(path.join(UPLOADS, f)); } catch {} } }
  else for (const f of files) { try { fs.unlinkSync(path.join(UPLOADS, f)); } catch {} }
  save();
}

// ---------- dates (always in the crew's timezone) ----------
export function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: D().config.tz, year: "numeric", month: "2-digit", day: "2-digit",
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
// A server's own time label: the home server keeps its ET label; others show their own zone (like "11:00 AM EST").
export function fmtLocal(hhmm) {
  if (guildId() === HOME) return fmtET(hhmm);
  let z = "";
  try { z = new Intl.DateTimeFormat("en-US", { timeZone: D().config.tz, timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value || ""; } catch {}
  return fmt12(hhmm) + (z ? " " + z : "");
}

// ---------- rounds ----------
export function ensureRound() {
  if (!D().round) {
    D().round = { number: 1, start: today(), length: D().config.length };
    save();
  }
  return D().round;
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
  D().history.push({ number: r.number, start: r.start, results: leaderboard() });
  D().round = { number: r.number + 1, start: today(), length: D().config.length };
  for (const u of Object.values(D().users)) u.since = today();
  save();
  return D().round;
}

// ---------- days off: weekends, US market holidays, days the owner marks off, and personal skips ----------
// NYSE holiday calendar (nyse.com/markets/hours-calendars). Futures follow the same closures.
export const HOLIDAYS = {
  "2026-01-01": "New Year's Day", "2026-01-19": "MLK Day", "2026-02-16": "Presidents' Day", "2026-04-03": "Good Friday", "2026-05-25": "Memorial Day",
  "2026-06-19": "Juneteenth", "2026-07-03": "Independence Day", "2026-09-07": "Labor Day", "2026-11-26": "Thanksgiving", "2026-12-25": "Christmas",
  "2027-01-01": "New Year's Day", "2027-01-18": "MLK Day", "2027-02-15": "Presidents' Day", "2027-03-26": "Good Friday", "2027-05-31": "Memorial Day",
  "2027-06-18": "Juneteenth", "2027-07-05": "Independence Day", "2027-09-06": "Labor Day", "2027-11-25": "Thanksgiving", "2027-12-24": "Christmas",
  "2028-01-17": "MLK Day", "2028-02-21": "Presidents' Day", "2028-04-14": "Good Friday", "2028-05-29": "Memorial Day", "2028-06-19": "Juneteenth",
  "2028-07-04": "Independence Day", "2028-09-04": "Labor Day", "2028-11-23": "Thanksgiving", "2028-12-25": "Christmas",
};
const dow = (d) => new Date(d + "T12:00:00Z").getUTCDay();
// Why the whole server is off on a date ("Weekend", "Thanksgiving", the owner's reason), or null.
export function serverOff(d) {
  const o = (D().offDays || {})[d];
  if (o != null) return o || "Day off";
  if (dow(d) === 0 || dow(d) === 6) return "Weekend";
  return HOLIDAYS[d] || null;
}
export const skipsAllowed = () => (D().config.skips == null ? 2 : D().config.skips);
const skipSet = (uid) => ((D().skips ||= {})[uid] ||= []);
export const skipped = (uid, d) => (D().skips?.[uid] || []).includes(d);
// Why this person is off on a date, or null.
export const offFor = (uid, d) => serverOff(d) || (uid && skipped(uid, d) ? "Skip day" : null);
export function skipsUsed(uid) { const ds = new Set(roundDates()); return (D().skips?.[uid] || []).filter((d) => ds.has(d)).length; }
// Use one of your skip days for today (or take it back the same day).
export function setSkip(uid, on) {
  const t = today(), list = skipSet(uid);
  if (on) {
    if (serverOff(t)) throw new Error("Today is already a day off.");
    if (list.includes(t)) return list;
    if (skipsUsed(uid) >= skipsAllowed()) throw new Error(skipsAllowed() ? `You've used all ${skipsAllowed()} skip days this round.` : "Skip days are turned off on this server.");
    list.push(t);
  } else { const i = list.indexOf(t); if (i >= 0) list.splice(i, 1); }
  save();
  return list;
}
// Owner marks a date off for everyone (or takes it back).
export function setOffDay(d, why, on = true) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) throw new Error("Pick a date.");
  D().offDays ||= {};
  if (on) D().offDays[d] = String(why || "Day off").trim().slice(0, 40) || "Day off"; else delete D().offDays[d];
  save();
}
// The last trading day of this round (the final board posts then).
export function lastOnDay() {
  const r = ensureRound();
  for (let i = r.length - 1; i >= 0; i--) { const d = addDays(r.start, i); if (!serverOff(d)) return d; }
  return addDays(r.start, r.length - 1);
}
export const SESSIONS = ["asia", "london", "ny"];
// Thrown when someone tries to check in on a day off. (Trades are allowed any day.)
export function assertOn(uid) { const why = offFor(uid, today()); if (why) { const e = new Error(why === "Skip day" ? "You're taking today off. Undo your skip day to check in." : `Day off today (${why}). Check-ins and trades open on the next trading day.`); e.off = true; throw e; } }

// ---------- users ----------
export function user(id, name, avatar) {
  let u = D().users[id];
  if (!u) {
    u = D().users[id] = {
      id, name, avatar: avatar || null, photo: null, rules: [],
      key: crypto.randomBytes(16).toString("hex"),
      joined: true, since: today(), first: today(),
      color: PAL[Object.keys(D().users).length % PAL.length],
    };
    save();
  }
  if (name && u.name !== name) u.name = name;
  if (avatar) u.avatar = avatar;
  return u;
}
export const members = () => Object.values(D().users).filter((u) => u.joined);
export const byKey = (k) => (k ? Object.values(D().users).find((u) => u.key === k) : null);

// ---------- check-ins ----------
export const getCheckin = (uid, date = today()) => D().checkins[date]?.[uid];
export function setCheckin(uid, done, date = today()) {
  const u = D().users[uid];
  const prev = getCheckin(uid, date);
  const clean = [...new Set(done.map(Number))].filter((i) => i >= 0 && i < u.rules.length).sort((a, b) => a - b);
  (D().checkins[date] ||= {})[uid] = { ...prev, done: clean, total: u.rules.length, at: Date.now(), posted: prev?.posted ?? -1 };
  save();
  return D().checkins[date][uid];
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
  D().trades ||= [];
  const t = { id: crypto.randomBytes(6).toString("hex"), userId: uid, date, result, title: (title || "").slice(0, 60), pnl: (pnl || "").slice(0, 20), pnlNum: parsePnl(pnl, result), at: Date.now() };
  D().trades.push(t);
  save();
  return t;
}
// Trading result for the day: "win" | "loss" | "be" | "none". Win/loss/be also logs a trade for the P&L board.
export function setResult(uid, result, pnl, note, date = today(), log = true) {
  if (!getCheckin(uid, date)) setCheckin(uid, [], date);
  Object.assign(D().checkins[date][uid], { result, pnl: (pnl || "").slice(0, 20), note: (note || "").slice(0, 200) });
  if (log && result !== "none") addTrade(uid, result, note, pnl, date);
  save();
  return D().checkins[date][uid];
}
const roundTrades = (uid) => { const ds = new Set(roundDates()); return (D().trades || []).filter((t) => t.userId === uid && ds.has(t.date)); };
export function record(uid) {
  const r = { w: 0, l: 0, be: 0 };
  for (const t of roundTrades(uid)) { if (t.result === "win") r.w++; else if (t.result === "loss") r.l++; else if (t.result === "be") r.be++; }
  return r;
}
// What a trade counts as: one account's P&L × how many accounts copied it, unless the owner shows one account.
export const accts = (t) => Math.max(1, Math.min(50, parseInt(t.accounts) || 1));
export function eff(t) {
  if (t.pnlNum == null) return null;
  const u = D().users[t.userId];
  return Math.round(t.pnlNum * (u?.pnlShow === "one" ? 1 : accts(t)) * 100) / 100;
}
export const pnlTotal = (uid) => Math.round(roundTrades(uid).reduce((a, t) => a + (eff(t) || 0), 0) * 100) / 100;

export function pctFor(uid, date) {
  const u = D().users[uid];
  if (u && date < u.since) return null;
  const c = getCheckin(uid, date);
  if (offFor(uid, date) && !(c && date < today())) return null;
  if (!c) return date >= today() ? null : 0; // no check-in on a past day = missed
  return c.total ? Math.round((c.done.length / c.total) * 100) : 0;
}
export function streak(uid) {
  const ds = roundDates();
  let i = ds.length - 1;
  if (pctFor(uid, ds[i]) !== 100) i--; // today isn't over yet
  let s = 0;
  for (; i >= 0; i--) {
    const p = pctFor(uid, ds[i]);
    if (p === 100) s++;
    else if (p == null && offFor(uid, ds[i])) continue; // days off don't break it
    else break;
  }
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
export function joinWaitlist(uid) { D().waitlist ||= []; if (!D().waitlist.includes(uid)) { D().waitlist.push(uid); save(); } return D().waitlist.length; }

// ---------- feed + proof ----------
// key lets a feed line be taken back or reworded later (a deleted trade, a perfect day that's no longer perfect).
export function unfeed(key) { const n = D().feed.length; D().feed = D().feed.filter((f) => f.key !== key); if (D().feed.length !== n) save(); }
export function refeed(key, text) { const f = D().feed.find((x) => x.key === key); if (f) { f.text = text; save(); } }
export function feed(uid, text, key) {
  D().feed.unshift({ userId: uid, text, at: Date.now(), ...(key ? { key } : {}) });
  D().feed = D().feed.slice(0, 40);
  save();
}
export function addProof(uid, file, caption) {
  const p = { id: crypto.randomBytes(6).toString("hex"), userId: uid, file, caption: (caption || "").slice(0, 140), date: today(), at: Date.now() };
  D().proofs.push(p);
  save();
  return p;
}
export const proofOut = (p) => ({ id: p.id, userId: p.userId, caption: p.caption, url: "uploads/" + p.file, at: p.at });

// ---------- all-time stats (every round since someone joined) ----------
const roundsList = () => [...(D().history || []).map((h) => ({ number: h.number, start: h.start })), { number: ensureRound().number, start: ensureRound().start }].sort((a, b) => (a.start < b.start ? -1 : 1));
function roundOf(date, rs) { let r = rs[0]; for (const x of rs) if (x.start <= date) r = x; return r; }
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
function firstDate(u) {
  if (u.first) return u.first;
  let f = u.since || today();
  for (const d of Object.keys(D().checkins)) if (D().checkins[d][u.id] && d < f) f = d;
  for (const t of D().trades || []) if (t.userId === u.id && t.date < f) f = t.date;
  return f;
}
export function allTime(uid) {
  const u = D().users[uid], t = today(), rs = roundsList(), first = firstDate(u);
  const tr = (D().trades || []).filter((x) => x.userId === uid);
  const rec = { w: 0, l: 0, be: 0 }; let pnl = 0; const byDate = {};
  const years = {}; const Y = (d) => (years[d.slice(0, 4)] ||= { pnl: 0, w: 0, l: 0, be: 0, perfect: 0, sum: 0, n: 0 });
  for (const x of tr) { if (x.result === "win") rec.w++; else if (x.result === "loss") rec.l++; else if (x.result === "be") rec.be++; pnl += eff(x) || 0; byDate[x.date] = (byDate[x.date] || 0) + (eff(x) || 0);
    const y = Y(x.date); y.pnl += eff(x) || 0; if (x.result === "win") y.w++; else if (x.result === "loss") y.l++; else if (x.result === "be") y.be++; }
  const perRound = {}; rs.forEach((r) => (perRound[r.number] = { number: r.number, pnl: 0, sum: 0, n: 0 }));
  let sum = 0, n = 0, perfect = 0, run = 0, best = 0;
  for (let d = first; d <= t; d = addDays(d, 1)) {
    const c = getCheckin(uid, d);
    const p = c ? (c.total ? Math.round((c.done.length / c.total) * 100) : 0) : d < t && !offFor(uid, d) ? 0 : null;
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
  const tr = (D().trades || []).filter((t) => t.userId === uid).sort((a, b) => a.at - b.at);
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
// Every trade one person ever logged, newest first (for the trade history screen).
export function myTrades(uid) {
  const ds = roundDates();
  return (D().trades || []).filter((t) => t.userId === uid).sort((a, b) => b.at - a.at)
    .map((t) => ({ id: t.id, date: t.date, day: ds.indexOf(t.date) + 1 || null, result: t.result, title: t.title, pnl: t.pnl, pnlNum: eff(t), pnlOne: t.pnlNum, accounts: accts(t), at: t.at, img: tradeImg(t), grade: t.grade || null, mood: t.mood || null, rr: t.rr || null, side: t.side || null, session: t.session || null }));
}
function tradeImg(t) {
  if (t.img) return "uploads/" + t.img;
  const p = D().proofs.find((p) => p.userId === t.userId && Math.abs(p.at - t.at) < 60000);
  return p ? "uploads/" + p.file : null;
}

// ---------- what the dashboard reads ----------
export function state(key) {
  const r = ensureRound();
  const t = today();
  const me = byKey(key);
  return {
    round: { number: r.number, start: r.start, length: r.length, day: Math.max(1, Math.min(dayNum(), r.length)), off: Array.from({ length: r.length }, (_, i) => serverOff(addDays(r.start, i))) },
    skips: skipsAllowed(),
    roundsPlayed: roundsList().length,
    checkinTime: fmtLocal(D().config.checkinTime),
    server: { id: guildId(), name: serverName(), home: guildId() === HOME },
    members: members().map((u) => ({
      id: u.id,
      name: u.name,
      color: u.color,
      avatar: u.photo ? "uploads/" + u.photo : u.avatar ? "av/" + u.id + (guildId() === HOME ? "" : "?g=" + guildId()) : null,
      cardBg: u.cardBg ? "uploads/" + u.cardBg : null,
      cardVid: u.cardVid ? "uploads/" + u.cardVid : null,
      rules: u.rules,
      days: roundDates().map((d) => pctFor(u.id, d)),
      skipDays: roundDates().map((d, i) => (skipped(u.id, d) ? i : -1)).filter((i) => i >= 0),
      skipsLeft: Math.max(0, skipsAllowed() - skipsUsed(u.id)),
      today: { done: getCheckin(u.id, t)?.done || [], result: getCheckin(u.id, t)?.result || null, pnl: getCheckin(u.id, t)?.pnl || "", title: getCheckin(u.id, t)?.note || "" },
      results: roundDates().map((d) => getCheckin(u.id, d)?.result || null),
      record: record(u.id),
      allTime: allTime(u.id),
      badges: badges(u.id),
      accounts: u.accounts || 1,
      pnlShow: u.pnlShow === "one" ? "one" : "total",
      trades: roundTrades(u.id).map((t) => ({ id: t.id, day: roundDates().indexOf(t.date) + 1, result: t.result, title: t.title, pnl: t.pnl, pnlNum: eff(t), pnlOne: t.pnlNum, accounts: accts(t), at: t.at, img: tradeImg(t), grade: t.grade || null, mood: t.mood || null, rr: t.rr || null, side: t.side || null, session: t.session || null, posted: Boolean(t.msgId) })),
    })),
    proofs: D().proofs.slice(-300).map(proofOut),
    feed: D().feed.slice(0, 20),
    waitlist: { count: (D().waitlist || []).length, me: Boolean(me && (D().waitlist || []).includes(me.id)) },
    me: me?.id || null,
    login: Boolean(process.env.CLIENT_ID && process.env.CLIENT_SECRET),
  };
}
