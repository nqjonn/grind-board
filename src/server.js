// The website: serves the dashboard, "Log in with Discord", and the API it saves to.
// Every change on the site is saved to the server right away (auto-save).
import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import * as S from "./store.js";
import { announce, syncCheckin, announceJoin, postProofFromWeb, postResult, unpostTrade, isOwner, isAdmin, clearChannels, postWelcome, client, schedule } from "./bot.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "30mb" }));

const DASH = (process.env.DASHBOARD_URL || "").replace(/\/$/, "");
const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;
const GUILD_ID = process.env.GUILD_ID;
const REDIRECT = `${DASH}/auth/callback`;
const COOKIE = "gb_session";

// ---------- sessions ----------
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").map((c) => c.trim().split("=").map(decodeURIComponent)).filter((p) => p[0]));
}
function setSession(res, key) {
  res.setHeader("Set-Cookie", `${COOKIE}=${encodeURIComponent(key)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 180}${DASH.startsWith("https") ? "; Secure" : ""}`);
}
// ---------- which server is this for? ----------
// The page link (?g=), the Discord Activity's server (x-gb-guild), or whoever's login key it is.
// Nothing at all means the original server, so its links work exactly as before.
function pickGuild(req) {
  const g = String(req.headers["x-gb-guild"] || req.query.g || "");
  if (g) {
    if (S.hasGuild(g)) return g;
    if (client.guilds?.cache?.has(g)) { S.ensureGuild(g, client.guilds.cache.get(g)?.name); return g; }
    if (g === S.HOME) return g;
    return { unknown: g };
  }
  const k = req.headers["x-gb-key"] || cookies(req)[COOKIE] || req.body?.key || req.query?.key || req.query?.k;
  return S.guildOfKey(k) || S.HOME;
}
app.use((req, res, next) => {
  const g = pickGuild(req);
  if (typeof g === "object") {
    if (req.path.startsWith("/api/") && !/^\/api\/(config|client-log)$/.test(req.path)) return res.status(409).json({ error: "Kept isn't set up in this server yet. Ask an admin to add the Kept bot and run /setup.", notSetup: true });
    return S.withGuild(S.HOME, next);
  }
  S.withGuild(g, next);
});
const meOf = (req) => S.byKey(req.headers["x-gb-key"]) || S.byKey(cookies(req)[COOKIE]) || S.byKey(req.body?.key || req.query?.key);
function auth(req, res) {
  const u = meOf(req);
  if (!u) res.status(401).json({ error: "Log in with Discord first." });
  return u;
}

// ---------- Log in with Discord ----------
const states = new Map();
app.get("/auth/login", (req, res) => {
  if (!CLIENT_ID || !CLIENT_SECRET || !DASH) return res.status(500).send("Discord login isn't set up yet. Add CLIENT_ID, CLIENT_SECRET and DASHBOARD_URL.");
  const st = crypto.randomBytes(12).toString("hex");
  states.set(st, { at: Date.now(), g: S.guildId() });
  const q = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: REDIRECT, response_type: "code", scope: "identify guilds.members.read", state: st, prompt: "none" });
  res.redirect(`https://discord.com/oauth2/authorize?${q}`);
});
app.get("/auth/callback", async (req, res) => {
  try {
    const { code, state } = req.query;
    if (!code || !states.has(state)) return res.redirect("/?login=failed");
    const g = states.get(state)?.g || S.HOME; states.delete(state);
    return S.withGuild(g, () => finishLogin(req, res, code, g));
  } catch (e) {
    console.error(e);
    res.redirect("/?login=failed");
  }
});
async function finishLogin(req, res, code, g) {
  const q = g === S.HOME ? "" : "g=" + encodeURIComponent(g) + "&";
  try {
    const tok = await (await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: "authorization_code", code, redirect_uri: REDIRECT }),
    })).json();
    if (!tok.access_token) return res.redirect(`/?${q}login=failed`);
    const H = { Authorization: `Bearer ${tok.access_token}` };
    const du = await (await fetch("https://discord.com/api/users/@me", { headers: H })).json();
    let name = du.global_name || du.username;
    const gid = S.discordId(g);
    if (gid) {
      const mr = await fetch(`https://discord.com/api/users/@me/guilds/${gid}/member`, { headers: H });
      if (!mr.ok) return res.redirect(`/?${q}login=notmember`); // only people in that server can make a profile
      const mem = await mr.json();
      name = mem.nick || name;
    }
    const avatar = du.avatar ? `https://cdn.discordapp.com/avatars/${du.id}/${du.avatar}.png?size=256` : null;
    const isNew = !S.data().users[du.id]?.joined;
    const u = S.user(du.id, name, avatar);
    u.joined = true; S.save();
    if (isNew) announceJoin(u.id);
    setSession(res, u.key);
    res.redirect(`/?${q}welcome=1#k=` + encodeURIComponent(u.key)); // the page keeps it so phones stay logged in
  } catch (e) {
    console.error(e);
    res.redirect(`/?${q}login=failed`);
  }
}
// ---------- Running inside Discord (Activity) ----------
app.get("/api/config", (req, res) => res.json({ clientId: CLIENT_ID || null }));
app.post("/api/client-log", (req, res) => { console.log("[activity]", JSON.stringify(req.body).slice(0, 400)); res.json({ ok: true }); });
// The Activity gets a one-time code from Discord; we swap it for a token and a Kept session.
app.post("/api/activity-token", async (req, res) => {
  try {
    const tok = await (await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: "authorization_code", code: req.body.code }),
    })).json();
    if (!tok.access_token) return res.status(401).json({ error: "Discord login failed." });
    const H = { Authorization: `Bearer ${tok.access_token}` };
    const du = await (await fetch("https://discord.com/api/users/@me", { headers: H })).json();
    let name = du.global_name || du.username;
    const gid = S.discordId();
    if (gid) {
      const mr = await fetch(`https://discord.com/api/users/@me/guilds/${gid}/member`, { headers: H });
      if (mr.ok) { const mem = await mr.json(); name = mem.nick || name; }
    }
    const isNew = !S.data().users[du.id]?.joined;
    const u = S.user(du.id, name, du.avatar ? `https://cdn.discordapp.com/avatars/${du.id}/${du.avatar}.png?size=256` : null);
    u.joined = true; S.save();
    if (isNew) announceJoin(u.id);
    res.json({ access_token: tok.access_token, key: u.key });
  } catch (e) { console.error(e); res.status(500).json({ error: "Discord login failed." }); }
});
// Discord's SDK, served from our own server (Activities can't load scripts from other sites).
const require = createRequire(import.meta.url);
let sdkDir = null, sdkEntry = null;
try {
  const pj = require.resolve("@discord/embedded-app-sdk/package.json");
  sdkDir = path.dirname(pj);
  const meta = JSON.parse(fs.readFileSync(pj, "utf8"));
  sdkEntry = meta.module || meta.exports?.["."]?.import || meta.main;
  if (typeof sdkEntry === "object") sdkEntry = sdkEntry.default || Object.values(sdkEntry)[0];
} catch (e) { console.warn("Discord SDK not installed; the Activity won't load until it is."); }
if (sdkDir) {
  app.get("/sdk.mjs", (req, res) => res.redirect(`/sdk/${sdkEntry.replace(/^\.\//, "")}`));
  app.use("/sdk", express.static(sdkDir, { setHeaders: (r, f) => { if (f.endsWith(".mjs") || f.endsWith(".js")) r.setHeader("Content-Type", "text/javascript"); } }));
}
// Profile pictures pass through our server so they show up inside Discord too.
app.get("/av/:id", async (req, res) => {
  const u = S.data().users[req.params.id];
  if (!u?.avatar) return res.status(404).end();
  try { const r = await fetch(u.avatar); res.setHeader("Content-Type", r.headers.get("content-type") || "image/png"); res.setHeader("Cache-Control", "public, max-age=86400"); res.end(Buffer.from(await r.arrayBuffer())); }
  catch { res.status(404).end(); }
});

// The /mylink link from Discord also logs you in.
app.get("/auth/key", (req, res) => {
  const u = S.byKey(req.query.k);
  if (u) setSession(res, u.key);
  res.redirect("/");
});
app.post("/api/logout", (req, res) => {
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; Max-Age=0`);
  res.json({ ok: true });
});

// ---------- data ----------
function saveImage(dataUrl, prefix) {
  const m = /^data:image\/(png|jpeg|webp|gif);base64,(.+)$/.exec(dataUrl || "");
  if (!m) return null;
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 10 * 1024 * 1024) return null;
  const file = `${Date.now()}-${prefix}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
  fs.writeFileSync(path.join(S.UPLOADS, file), buf);
  return file;
}

app.get("/api/state", async (req, res) => {
  const me = meOf(req), st = S.state(me?.key);
  st.admin = me ? await isAdmin(me.id).catch(() => false) : false;
  if (st.admin) st.config = S.publicConfig();
  res.json(st);
});
// Admins: this server's settings (name, round length, times, time zone).
app.post("/api/admin/config", async (req, res) => {
  const u = auth(req, res); if (!u) return;
  if (!(await isAdmin(u.id))) return res.status(403).json({ error: "Only server admins can change this." });
  try { const c = S.setConfig(req.body || {}); schedule(S.guildId()); res.json({ ok: true, config: c }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

// Check off rules (auto-saved on every tap). Score is rules only: a losing trade doesn't lower it.
app.post("/api/checkin", (req, res) => {
  const u = auth(req, res); if (!u) return;
  if (!Array.isArray(req.body.done)) return res.status(400).json({ error: "Bad request." });
  try { S.assertOn(u.id); } catch (e) { return res.status(409).json({ error: e.message, off: true }); }
  const c = S.setCheckin(u.id, req.body.done);
  res.json({ ok: true, done: c.done });
  syncCheckin(u.id);
});

// Use one of your skip days for today, or undo it.
app.post("/api/skip", (req, res) => {
  const u = auth(req, res); if (!u) return;
  try { S.setSkip(u.id, req.body.on !== false); } catch (e) { return res.status(400).json({ error: e.message }); }
  if (req.body.on !== false) S.feed(u.id, "is taking a skip day 🌴", `skip:${S.today()}`); else S.unfeed(`skip:${S.today()}`);
  res.json({ ok: true });
  syncCheckin(u.id);
});
// Admins: mark a date off for the whole server (or take it back).
app.post("/api/admin/offday", async (req, res) => {
  const u = auth(req, res); if (!u) return;
  if (!(await isAdmin(u.id))) return res.status(403).json({ error: "Only server admins can change this." });
  try { S.setOffDay(String(req.body.date || ""), req.body.why, req.body.on !== false); res.json({ ok: true, config: S.publicConfig() }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

// Replace your rule list (auto-saved). Today's check-offs follow the rule text, so editing doesn't wipe them.
app.post("/api/rules", (req, res) => {
  const u = auth(req, res); if (!u) return;
  const list = (Array.isArray(req.body.rules) ? req.body.rules : []).map((r) => String(r).trim().slice(0, 70)).filter(Boolean).slice(0, S.MAX_RULES);
  const c = S.getCheckin(u.id);
  const doneText = c ? c.done.map((i) => u.rules[i]) : [];
  u.rules = list; u.joined = true; S.save();
  if (c) S.setCheckin(u.id, list.map((r, i) => (doneText.includes(r) ? i : -1)).filter((i) => i >= 0));
  res.json({ ok: true, rules: u.rules, done: S.getCheckin(u.id)?.done || [] });
  syncCheckin(u.id);
});

// Log a trade: title + win/loss + optional P&L. Posts to #wins or #losses.
app.post("/api/trade", async (req, res) => {
  const u = auth(req, res); if (!u) return;
  const { result, title, pnl } = req.body;
  if (!["win", "loss", "be"].includes(result)) return res.status(400).json({ error: "Pick Win, Loss or Break-even." });
  if (!String(title || "").trim()) return res.status(400).json({ error: "Add a short title, like NQ long." });
  // Trades can be logged any day. On a day off (weekend, holiday, skip day) the trade counts toward P&L
  // but no check-in is made, so that day never counts against rules or streaks.
  const off = S.offFor(u.id, S.today());
  if (off) S.addTrade(u.id, result, String(title).trim(), String(pnl || ""));
  else S.setResult(u.id, result, String(pnl || ""), String(title).trim());
  const t = S.data().trades.at(-1);
  if (S.SESSIONS.includes(req.body.session)) t.session = req.body.session;
  if ("ABCDF".includes(req.body.grade) && req.body.grade) t.grade = req.body.grade;
  if (["calm", "neutral", "nervous", "tilted"].includes(req.body.mood)) t.mood = req.body.mood;
  if (["long", "short"].includes(req.body.side)) t.side = req.body.side;
  if (String(req.body.rr || "").trim()) t.rr = String(req.body.rr).trim().slice(0, 12);
  t.accounts = S.accts({ accounts: req.body.accounts }); u.accounts = t.accounts;
  S.save();
  S.feed(u.id, `${result === "win" ? "🟢 WIN" : result === "loss" ? "🔴 L" : "⚪ BE"} · ${t.title}${t.pnl ? " " + t.pnl : ""}`, `t:${t.id}`);
  // Optional screenshot: saved to the proof wall and attached to the #wins / #losses post.
  let proof = null, file = null;
  if (req.body.image) {
    file = saveImage(req.body.image, u.id);
    if (file) { proof = S.addProof(u.id, file, t.title + (t.pnl ? " " + t.pnl : "")); t.img = file; S.save(); }
  }
  res.json({ ok: true, trade: { ...t, pnlNum: S.eff(t), pnlOne: t.pnlNum, accounts: S.accts(t) }, proof: proof ? S.proofOut(proof) : null });
  postResult(u.id, result, { title: t.title, pnl: t.pnl, grade: t.grade, mood: t.mood, rr: t.rr, side: t.side, session: t.session, trade: t, file, buf: file ? fs.readFileSync(path.join(S.UPLOADS, file)) : null }).catch(console.error);
});
app.post("/api/settings", (req, res) => {
  const u = auth(req, res); if (!u) return;
  if (["total", "one"].includes(req.body.pnlShow)) u.pnlShow = req.body.pnlShow;
  S.save(); res.json({ ok: true, pnlShow: u.pnlShow || "total" });
});
app.post("/api/trade/delete", (req, res) => {
  const u = auth(req, res); if (!u) return;
  const d = S.data();
  const i = (d.trades || []).findIndex((t) => t.id === req.body.id && t.userId === u.id);
  if (i < 0) return res.status(404).json({ error: "Trade not found." });
  const [t] = d.trades.splice(i, 1);
  // Its screenshot leaves the proof wall too.
  const gone = d.proofs.filter((p) => p.userId === u.id && (t.img ? p.file === t.img : Math.abs(p.at - t.at) < 60000)).map((p) => p.id);
  d.proofs = d.proofs.filter((p) => !gone.includes(p.id));
  S.unfeed(`t:${t.id}`);
  // Today's result follows whatever trades are left today.
  const c = S.getCheckin(u.id, t.date);
  if (c) { const left = d.trades.filter((x) => x.userId === u.id && x.date === t.date).at(-1); Object.assign(c, left ? { result: left.result, pnl: left.pnl, note: left.title } : { result: null, pnl: "", note: "" }); }
  S.save();
  res.json({ ok: true, proofs: gone });
  unpostTrade(t).then(() => S.save()).catch(console.error);
});
// Delete one of your own proof photos (the server owner can remove any).
app.post("/api/proof/delete", async (req, res) => {
  const u = auth(req, res); if (!u) return;
  const d = S.data(), p = d.proofs.find((x) => x.id === req.body.id);
  if (!p) return res.status(404).json({ error: "Photo not found." });
  if (p.userId !== u.id && !(await isOwner(u.id))) return res.status(403).json({ error: "You can only delete your own photos." });
  d.proofs = d.proofs.filter((x) => x !== p);
  for (const t of d.trades || []) if (t.img === p.file) t.img = null;
  S.save(); res.json({ ok: true });
});
// Your whole trade history, every round, so past trades can be edited too.
app.get("/api/trades/mine", (req, res) => {
  const u = auth(req, res); if (!u) return;
  res.json({ trades: S.myTrades(u.id), today: S.today() });
});
// Edit a trade: change anything. Today's trade gets a fresh Discord post; past trades just update the board and stats.
app.post("/api/trade/edit", async (req, res) => {
  const u = auth(req, res); if (!u) return;
  const t = (S.data().trades || []).find((x) => x.id === req.body.id && x.userId === u.id);
  if (!t) return res.status(404).json({ error: "Trade not found." });
  const b = req.body;
  if (!["win", "loss", "be"].includes(b.result)) return res.status(400).json({ error: "Pick Win, Loss or Break-even." });
  if (!String(b.title || "").trim()) return res.status(400).json({ error: "Add a short title, like NQ long." });
  t.result = b.result; t.title = String(b.title).trim().slice(0, 60); t.pnl = String(b.pnl || "").slice(0, 20); t.pnlNum = S.parsePnl(t.pnl, t.result);
  t.grade = "ABCDF".includes(b.grade) && b.grade ? b.grade : null;
  t.mood = ["calm", "neutral", "nervous", "tilted"].includes(b.mood) ? b.mood : null;
  t.side = ["long", "short"].includes(b.side) ? b.side : null;
  t.session = S.SESSIONS.includes(b.session) ? b.session : null;
  t.rr = String(b.rr || "").trim().slice(0, 12) || null;
  t.accounts = S.accts({ accounts: b.accounts });
  let proof = null;
  if (b.image) {
    const file = saveImage(b.image, u.id);
    if (file) {
      const old = S.data().proofs.find((p) => p.userId === u.id && t.img && p.file === t.img);
      if (old) { old.file = file; old.caption = t.title + (t.pnl ? " " + t.pnl : ""); proof = old; }
      else proof = S.addProof(u.id, file, t.title + (t.pnl ? " " + t.pnl : ""));
      t.img = file;
    }
  } else if (b.removeImage) t.img = null;
  // Keep that day's check-in in step when this was the day's last trade.
  const c = S.getCheckin(u.id, t.date), last = (S.data().trades || []).filter((x) => x.userId === u.id && x.date === t.date).sort((x, y) => x.at - y.at).at(-1);
  if (c && last === t) Object.assign(c, { result: t.result, pnl: t.pnl, note: t.title });
  const repost = t.date === S.today();
  S.refeed(`t:${t.id}`, `${t.result === "win" ? "🟢 WIN" : t.result === "loss" ? "🔴 L" : "⚪ BE"} · ${t.title}${t.pnl ? " " + t.pnl : ""}`);
  S.save();
  res.json({ ok: true, reposted: repost, trade: { ...t, pnlNum: S.eff(t), pnlOne: t.pnlNum, accounts: S.accts(t) }, proof: proof ? S.proofOut(proof) : null });
  if (!repost) return;
  (async () => {
    await unpostTrade(t);
    const buf = t.img && fs.existsSync(path.join(S.UPLOADS, t.img)) ? fs.readFileSync(path.join(S.UPLOADS, t.img)) : null;
    await postResult(u.id, t.result, { title: t.title, pnl: t.pnl, grade: t.grade, mood: t.mood, rr: t.rr, side: t.side, session: t.session, trade: t, file: buf ? t.img : null, buf });
  })().catch(console.error);
});

// Fonts are served from this site, because Discord Activities block Google Fonts.
let outfitFont = null;
app.get("/fonts/outfit.woff2", async (req, res) => {
  try {
    if (!outfitFont) {
      const css = await (await fetch("https://fonts.googleapis.com/css2?family=Outfit:wght@400..800&display=swap", { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36" } })).text();
      const latin = css.split("/*").find((b) => b.trim().startsWith("latin */")) || css;
      const url = latin.match(/url\((https:[^)]+\.woff2)\)/)[1];
      outfitFont = Buffer.from(await (await fetch(url)).arrayBuffer());
    }
    res.setHeader("Content-Type", "font/woff2");
    res.setHeader("Cache-Control", "public, max-age=2592000");
    res.end(outfitFont);
  } catch (e) { console.error("font", e.message); res.status(502).end(); }
});

// Owner-only fresh start: clear the Discord channels, then wipe all board data.
app.post("/api/admin/wipe", async (req, res) => {
  const u = auth(req, res); if (!u) return;
  if (!(await isOwner(u.id))) return res.status(403).json({ error: "Only the server owner can do this." });
  const channels = req.body?.channels ? await clearChannels() : null;
  S.wipeAll();
  console.log("[admin] wiped by", u.id, JSON.stringify(channels));
  res.json({ ok: true, channels });
});

app.post("/api/admin/welcome", async (req, res) => {
  const u = auth(req, res); if (!u) return;
  if (!(await isAdmin(u.id))) return res.status(403).json({ error: "Only server admins can do this." });
  try { res.json(await postWelcome()); } catch (e) { res.status(500).json({ error: e.message }); }
});

// P&L card: your own background photo, and saving card videos/images so phones can open them.
app.post("/api/card-bg", (req, res) => {
  const u = auth(req, res); if (!u) return;
  const file = saveImage(req.body.image, "bg-" + u.id);
  if (!file) return res.status(400).json({ error: "Couldn't save that photo." });
  u.cardBg = file; S.save();
  res.json({ url: "uploads/" + file });
});
app.post("/api/card-vid", (req, res) => {
  const u = auth(req, res); if (!u) return;
  const m = /^data:video\/(mp4|webm)(;[^,]*)?;base64,(.+)$/.exec(req.body.data || "");
  if (!m) return res.status(400).json({ error: "Couldn't save that video." });
  const buf = Buffer.from(m[3], "base64");
  if (buf.length > 20 * 1024 * 1024) return res.status(400).json({ error: "That video is too big." });
  const file = `${Date.now()}-vid-${u.id}.${m[1]}`;
  fs.writeFileSync(path.join(S.UPLOADS, file), buf);
  u.cardVid = file; S.save();
  res.json({ url: "uploads/" + file });
});
app.post("/api/card-bg/remove", (req, res) => {
  const u = auth(req, res); if (!u) return;
  if (req.body.kind === "video") u.cardVid = null; else u.cardBg = null;
  S.save(); res.json({ ok: true });
});
app.post("/api/card-media", (req, res) => {
  const u = auth(req, res); if (!u) return;
  const m = /^data:(video\/(mp4|webm)|image\/png)(;[^,]*)?;base64,(.+)$/.exec(req.body.data || "");
  if (!m) return res.status(400).json({ error: "Couldn't save that file." });
  const buf = Buffer.from(m[4], "base64");
  if (buf.length > 20 * 1024 * 1024) return res.status(400).json({ error: "That file is too big." });
  const file = `${Date.now()}-card-${u.id}.${m[2] || "png"}`;
  fs.writeFileSync(path.join(S.UPLOADS, file), buf);
  res.json({ url: "/uploads/" + file, full: DASH + "/uploads/" + file });
});

// Save page: opened in the phone's browser from Discord. One big button saves the card straight to Photos.
const okFile = (f) => /^[\w.-]+\.(png|jpg|mp4|webm)$/.test(f || "") && fs.existsSync(path.join(S.UPLOADS, f));
app.get("/dl/:f", (req, res) => {
  const f = req.params.f; if (!okFile(f)) return res.status(404).send("Not found");
  res.download(path.join(S.UPLOADS, f), "kept-" + f.replace(/^\d+-/, ""));
});
app.get("/save", (req, res) => {
  const f = String(req.query.f || ""); if (!okFile(f)) return res.status(404).send("This card has expired. Make it again in Kept.");
  const vid = /\.(mp4|webm)$/.test(f), src = "/uploads/" + f, type = vid ? (f.endsWith(".mp4") ? "video/mp4" : "video/webm") : f.endsWith(".jpg") ? "image/jpeg" : "image/png";
  const name = "kept-" + f.replace(/^\d+-/, "");
  res.setHeader("Cache-Control", "no-store");
  res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Save your card</title>
<style>@font-face{font-family:Anton;src:url(/fonts/Anton-Regular.ttf)}*{box-sizing:border-box}html,body{margin:0;background:#000;color:#fff;font-family:-apple-system,system-ui,sans-serif;min-height:100%}
main{max-width:460px;margin:0 auto;padding:20px 18px 40px;display:flex;flex-direction:column;align-items:center;gap:16px}
h1{font-family:Anton,Impact,sans-serif;font-weight:400;letter-spacing:.02em;font-size:26px;margin:4px 0 0}
.m{width:100%;max-height:62vh;object-fit:contain;border-radius:18px;background:#0b0b0c;box-shadow:0 0 60px rgba(34,197,94,.18)}
button,a.b{display:block;width:100%;padding:17px;border-radius:14px;border:0;font-size:17px;font-weight:700;text-align:center;text-decoration:none;cursor:pointer}
#save{background:#22c55e;color:#000}#save[disabled]{opacity:.6}a.b{background:#18181b;color:#fff}
p{color:#8b8b92;font-size:14px;line-height:1.45;text-align:center;margin:0}</style></head><body><main>
<h1>SAVE YOUR CARD</h1>
${vid ? `<video class="m" src="${src}" autoplay muted loop playsinline controls></video>` : `<img class="m" src="${src}" alt="Your P&L card">`}
<button id="save" disabled>Loading…</button>
<a class="b" href="/dl/${f}" download="${name}">Download file</a>
<p id="tip">Tap <b>Save</b>, then pick <b>${vid ? "Save Video" : "Save Image"}</b>. It goes straight to your Photos at full quality.</p>
</main><script>
let file; const b=document.getElementById("save");
fetch("${src}").then(r=>r.blob()).then(bl=>{file=new File([bl],"${name}",{type:"${type}"});
  if(navigator.canShare&&navigator.canShare({files:[file]})){b.disabled=false;b.textContent="${vid ? "Save video" : "Save image"}";}
  else{b.remove();document.getElementById("tip").innerHTML="Tap <b>Download file</b>. ${vid ? "It saves to your phone at full quality." : "Or press and hold the image, then tap Save."}";}
}).catch(()=>{b.textContent="Try Download file below";});
b.onclick=()=>{navigator.share({files:[file]}).catch(e=>{if(e.name!=="AbortError")location.href="/dl/${f}";});};
</script></body></html>`);
});

app.post("/api/notify", (req, res) => {
  const u = auth(req, res); if (!u) return;
  res.json({ count: S.joinWaitlist(u.id) });
});
app.post("/api/proof", (req, res) => {
  const u = auth(req, res); if (!u) return;
  const file = saveImage(req.body.image, u.id);
  if (!file) return res.status(400).json({ error: "That image couldn't be saved. Try a smaller png or jpg." });
  const p = S.addProof(u.id, file, req.body.caption);
  S.feed(u.id, "posted proof 📸");
  res.json({ proof: S.proofOut(p) });
  postProofFromWeb(u.id, file, p.caption).catch(console.error);
});

// Recap card images get a real link, so phones can press-and-hold to save them.
app.post("/api/recap-image", (req, res) => {
  const file = saveImage(req.body.image, "recap");
  if (!file) return res.status(400).json({ error: "Couldn't save the image." });
  res.json({ url: "/uploads/" + file, full: (DASH || "").replace(/\/$/, "") + "/uploads/" + file });
});

app.post("/api/avatar", (req, res) => {
  const u = auth(req, res); if (!u) return;
  const file = saveImage(req.body.image, "av-" + u.id);
  if (!file) return res.status(400).json({ error: "That image couldn't be saved." });
  u.photo = file; S.save();
  res.json({ url: "uploads/" + file });
});

// DESIGN picks the live look: noir (black), rings, broadcast or tape. Without it, "/" shows the design picker.
const DESIGN = (process.env.DESIGN || "").toLowerCase();
if (["broadcast", "tape", "rings", "noir"].includes(DESIGN)) app.get("/", (req, res) => { res.setHeader("Cache-Control", "no-cache"); res.sendFile(path.join(here, "..", "public", DESIGN + ".html")); });
app.get(["/get", "/get/"], (req, res) => { res.setHeader("Cache-Control", "no-cache"); res.sendFile(path.join(here, "..", "public", "get.html")); });
app.use("/uploads", express.static(S.UPLOADS, { maxAge: "7d" }));
app.use(express.static(path.join(here, "..", "public"), { setHeaders: (r, f) => { if (f.endsWith(".mjs")) r.setHeader("Content-Type", "text/javascript"); if (/\.(html|js|mjs|css)$/.test(f)) r.setHeader("Cache-Control", "no-cache"); if (/\.(ttf|woff2)$/.test(f)) r.setHeader("Cache-Control", "public, max-age=2592000"); } }));

export function startServer() {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => console.log(`Dashboard on port ${port}`));
}
