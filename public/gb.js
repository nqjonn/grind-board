/* Kept shared engine: data, saving, the "My profile" drawer and recap cards.
   Each design page sets CSS variables (--d-*) and a recap theme, then calls GB.start(render). */
(function () {
  const GB = (window.GB = {});
  const esc = (GB.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
  GB.PAL = ["#ff5a1f", "#16c172", "#3d7bff", "#b45cff", "#ffb800", "#ff3d8b", "#12c2b5", "#ff8a3d"];
  let S = null, render = () => {};
  // Inside Discord (an Activity), Discord logs people in automatically and we send the session in a header.
  GB.inDiscord = new URLSearchParams(location.search).has("frame_id");
  // Which server this board is for. No ?g= means the original server, exactly as before.
  GB.guild = new URLSearchParams(location.search).get("g") || null;
  const KEY = () => (GB.guild ? "gb_key:" + GB.guild : "gb_key");
  // The login is also kept on the device, so phones and the Discord app stay logged in.
  let session = (() => { try { const h = new URLSearchParams(location.hash.slice(1)).get("k"); if (h) { localStorage.setItem(KEY(), h); history.replaceState(null, "", location.pathname + location.search); } return localStorage.getItem(KEY()); } catch (e) { return null; } })();
  const keep = (k) => { session = k; store.set(KEY(), k); };
  const hdr = () => ({ ...(session ? { "x-gb-key": session } : {}), ...(GB.guild ? { "x-gb-guild": GB.guild } : {}) });
  GB.q = (extra) => { const p = new URLSearchParams(extra || ""); if (GB.guild && !GB.inDiscord) p.set("g", GB.guild); const t = p.toString(); return t ? "?" + t : ""; };
  const clog = (step, msg) => fetch("api/client-log", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step, msg: String(msg).slice(0, 300) }) }).catch(() => {});
  let sdkP = null;
  const getSdk = () => (sdkP ||= (async () => { const cfg = await (await fetch("api/config")).json(); const { DiscordSDK } = await import("/discord-sdk.mjs"); const sdk = new DiscordSDK(cfg.clientId); await sdk.ready(); return { sdk, cfg }; })());
  async function discordLogin() {
    let step = "config";
    try {
      step = "import-sdk";
      const { sdk, cfg } = await getSdk();
      if (sdk.guildId) GB.guild = sdk.guildId; // the server the Activity was opened in
      step = "authorize";
      const { code } = await sdk.commands.authorize({ client_id: cfg.clientId, response_type: "code", state: "", prompt: "none", scope: ["identify", "guilds.members.read"] });
      step = "token";
      const r = await (await fetch("api/activity-token", { method: "POST", headers: { "Content-Type": "application/json", ...hdr() }, body: JSON.stringify({ code }) })).json();
      if (r.notSetup) { GB.notSetup = true; throw new Error(r.error); }
      if (!r.key) throw new Error(r.error || "login failed");
      session = r.key; // only for this Activity session; never saved, so each Discord account is itself
      step = "authenticate";
      await sdk.commands.authenticate({ access_token: r.access_token });
      clog("ok", "logged in");
    } catch (e) { console.error("Discord login", e); clog(step, e && (e.message || JSON.stringify(e))); }
  }
  GB.demo = false;

  // ---------- numbers ----------
  GB.pct = (m) => (m.rules.length ? Math.round((m.today.done.length / m.rules.length) * 100) : 0);
  // Days off: weekends, market holidays, days the owner marks off, and each person's own skip days.
  GB.offWhy = (m, i) => (S.round.off || [])[i] || (m && (m.skipDays || []).includes(i) ? "Skip day" : null);
  GB.offToday = (m) => GB.offWhy(m, S.round.day - 1);
  GB.dayVal = (m, i) => (i === S.round.day - 1 ? (m.today.done.length && !GB.offWhy(m, i) ? GB.pct(m) : null) : m.days[i]);
  GB.avg = (m) => { const v = m.days.map((_, i) => GB.dayVal(m, i)).filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0; };
  GB.streak = (m) => { const d = m.days.slice(0, S.round.day).map((_, i) => GB.dayVal(m, i)); if (d[d.length - 1] !== 100) d.pop(); let s = 0; for (let i = d.length - 1; i >= 0; i--) { if (d[i] === 100) s++; else if (d[i] == null && GB.offWhy(m, i)) continue; else break; } return s; };
  GB.best = (m) => { let b = 0, s = 0; m.days.forEach((_, i) => { const v = GB.dayVal(m, i); if (v == null && GB.offWhy(m, i)) return; s = v === 100 ? s + 1 : 0; b = Math.max(b, s); }); return b; };
  GB.pnl = (m) => Math.round((m.trades || []).reduce((a, t) => a + (t.pnlNum || 0), 0));
  GB.pnlDays = (m) => { const d = Array(S.round.day).fill(0); (m.trades || []).forEach((t) => { if (t.day >= 1 && t.day <= S.round.day) d[t.day - 1] += t.pnlNum || 0; }); return d; };
  GB.cum = (m) => { let c = 0; return GB.pnlDays(m).map((v) => (c += v)); };
  GB.rec = (m) => m.record || { w: 0, l: 0, be: 0 };
  GB.winRate = (m) => { const r = GB.rec(m); return r.w + r.l ? Math.round((r.w / (r.w + r.l)) * 100) : 0; };
  // ---------- streak flame, badges, grades, market clock, ticker ----------
  // Flame next to a name: white 1-2 days, orange 3+, blue 7+, gold 14+.
  GB.flameTier = (n) => (n >= 14 ? "gold" : n >= 7 ? "blue" : n >= 3 ? "fire" : n >= 1 ? "spark" : "");
  GB.flame = (m, big) => {
    const n = GB.streak(m), t = GB.flameTier(n); if (!t) return "";
    return `<span class="gb-fl ${t}${big ? " big" : ""}" title="${n}-day streak" aria-label="${n}-day streak"><svg viewBox="0 0 24 28" aria-hidden="true"><path class="o" d="M12 1.5c.7 3.4 2.8 5.3 4.7 7.6 2 2.4 3.8 4.9 3.8 8.7 0 4.9-3.8 8.7-8.5 8.7s-8.5-3.8-8.5-8.7c0-3.2 1.5-5.4 3.2-7.1.2 2.1 1.1 3.4 2.4 4C8.7 10.6 10.1 6 12 1.5z"/><path class="i" d="M12 13.2c1.9 2.4 4.2 4 4.2 7a4.2 4.2 0 0 1-8.4 0c0-1.7.8-2.9 1.9-3.8.2 1 .7 1.7 1.5 2-.1-2 .1-3.6.8-5.2z"/></svg><b>${n}</b></span>`;
  };
  const BI = { target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', shield: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>', trend: '<path d="M4 16l5-5 4 4 7-7"/><path d="M15 8h5v5"/>', bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', stack: '<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4"/><path d="M4 16l8 4 8-4"/>' };
  GB.BADGES = { sniper: ["Sniper", "5 wins in a row", "target"], iron: ["Iron Discipline", "Every rule, 7 days straight", "shield"], comeback: ["Comeback Kid", "Red week, then a green week", "trend"], bigwin: ["Big Bag", "A $1,000+ win", "bolt"], grinder: ["Grinder", "50 trades logged", "stack"] };
  GB.badgeIcon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${BI[GB.BADGES[k][2]]}</svg>`;
  GB.badgeRow = (m, labels) => {
    const b = (m.badges || []).filter((k) => GB.BADGES[k]); if (!b.length) return "";
    return `<span class="gb-bdg${labels ? " lab" : ""}">${b.map((k) => `<i title="${GB.BADGES[k][0]}: ${GB.BADGES[k][1]}">${GB.badgeIcon(k)}${labels ? `<em>${GB.BADGES[k][0]}</em>` : ""}</i>`).join("")}</span>`;
  };
  GB.MOODS = { calm: ["😎", "Calm"], neutral: ["😐", "Neutral"], nervous: ["😬", "Nervous"], tilted: ["😤", "Tilted"] };
  GB.gradeTag = (t) => (t.accounts > 1 ? ` <span class="gb-ac" title="${t.accounts} accounts">${t.accounts} accts</span>` : "") + (t.side ? ` <span class="gb-sd ${t.side}">${t.side === "long" ? "LONG" : "SHORT"}</span>` : "") + (t.rr ? ` <span class="gb-rr">${esc(t.rr)}</span>` : "") + (t.grade ? ` <span class="gb-gt g${t.grade}">${t.grade}</span>` : "") + (t.mood && GB.MOODS[t.mood] ? ` <span title="${GB.MOODS[t.mood][1]}">${GB.MOODS[t.mood][0]}</span>` : "");
  // What the grades and moods say, once there's enough to go on.
  GB.patterns = (trades) => {
    const g = trades.filter((t) => t.grade && (t.result === "win" || t.result === "loss"));
    const rate = (xs) => Math.round((xs.filter((t) => t.result === "win").length / xs.length) * 100);
    const out = [];
    const by = (k, f) => { const o = {}; g.forEach((t) => { if (t[k]) (o[t[k]] ||= []).push(t); }); return o; };
    const G = by("grade");
    const good = ["A", "B"].flatMap((k) => G[k] || []), bad = ["C", "D", "F"].flatMap((k) => G[k] || []);
    if (good.length >= 2) out.push({ up: true, t: `Your A and B trades win <b>${rate(good)}%</b> of the time.` });
    if (bad.length >= 2) out.push({ up: rate(bad) >= 50, t: `Your C, D and F trades ${rate(bad) >= 50 ? "win" : "lose"} <b>${rate(bad) >= 50 ? rate(bad) : 100 - rate(bad)}%</b> of the time.` });
    const M = by("mood"); let worst = null;
    for (const [k, xs] of Object.entries(M)) if (xs.length >= 2 && (!worst || rate(xs) < worst.r)) worst = { k, r: rate(xs), n: xs.length };
    if (worst && worst.r < 50) out.push({ up: false, t: `When you feel ${GB.MOODS[worst.k][1].toLowerCase()} ${GB.MOODS[worst.k][0]} you only win <b>${worst.r}%</b>.` });
    return { n: g.length, out };
  };
  // Recent trades for the ticker, newest first.
  GB.tape = (n = 14) => S.members.flatMap((m) => (m.trades || []).map((t) => ({ m, t }))).sort((a, b) => b.t.at - a.t.at).slice(0, n);

  GB.serverName = () => (S && S.server && S.server.name) || "NqJonn's Community";
  GB.money = (v, sign = true) => (v < 0 ? "-" : sign && v > 0 ? "+" : "") + "$" + Math.abs(Math.round(v)).toLocaleString("en-US");
  GB.ago = (t) => { const s = (Date.now() - t) / 1e3; return s < 3600 ? Math.max(1, Math.round(s / 60)) + "m" : s < 86400 ? Math.round(s / 3600) + "h" : Math.round(s / 86400) + "d"; };
  GB.byId = (id) => S.members.find((m) => m.id === id);
  GB.me = () => (S && S.me ? GB.byId(S.me) : null);
  GB.state = () => S;
  GB.count = (el, to, fmt = (v) => Math.round(v)) => {
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) { el.textContent = fmt(to); return; }
    const t0 = performance.now(), d = 1100;
    const f = (n) => { const k = Math.min(1, (n - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  };
  GB.avatar = (m, size, cls = "") => `<span class="gb-av ${cls}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px;--c:${m.color};${m.avatar ? `background-image:url('${esc(m.avatar)}')` : ""}">${m.avatar ? "" : esc(m.name[0])}</span>`;
  GB.ranked = () => [...S.members].sort((a, b) => GB.pct(b) - GB.pct(a) || GB.streak(b) - GB.streak(a));
  GB.byPnl = () => [...S.members].sort((a, b) => GB.pnl(b) - GB.pnl(a));

  // Run cb once an element scrolls into view.
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); e.target.classList.add("in"); e.target._cb && e.target._cb(e.target); } }), { threshold: 0.12 });
  GB.onView = (el, cb) => { if (!el) return; el._cb = cb; io.observe(el); };
  GB.reveal = (root = document) => root.querySelectorAll(".rv:not(.in)").forEach((e) => io.observe(e));

  // ---------- demo data (preview only) ----------
  function chartImg(seed, label, kind) {
    let r = seed; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280; let g;
    if (kind === "gym") g = `<rect width="400" height="300" fill="#1b1d22"/><circle cx="200" cy="140" r="74" fill="#262932"/><rect x="110" y="132" width="180" height="16" rx="8" fill="#a3a7b3"/><rect x="95" y="106" width="22" height="68" rx="6" fill="#ff5a1f"/><rect x="283" y="106" width="22" height="68" rx="6" fill="#ff5a1f"/><rect x="72" y="118" width="20" height="44" rx="6" fill="#ffb800"/><rect x="308" y="118" width="20" height="44" rx="6" fill="#ffb800"/>`;
    else { g = `<rect width="400" height="300" fill="#121418"/>`; let y = 160; for (let i = 0; i < 26; i++) { const o = y, c = o + (rnd() - (kind === "loss" ? 0.56 : 0.44)) * 40, h = Math.min(o, c) - rnd() * 14, l = Math.max(o, c) + rnd() * 14, x = 16 + i * 14.6, up = c < o; g += `<line x1="${x + 4}" x2="${x + 4}" y1="${h}" y2="${l}" stroke="${up ? "#16c172" : "#ff3d57"}"/><rect x="${x}" y="${Math.min(o, c)}" width="8" height="${Math.max(2, Math.abs(c - o))}" fill="${up ? "#16c172" : "#ff3d57"}"/>`; y = Math.max(50, Math.min(250, c)); } g += `<line x1="0" x2="400" y1="96" y2="96" stroke="#ffb800" stroke-dasharray="6 6"/>`; }
    g += `<text x="16" y="282" fill="#fff" font-family="Inter,sans-serif" font-size="15" font-weight="700">${label}</text>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">${g}</svg>`);
  }
  function demo() {
    const day = 12, now = Date.now(), H = 3600e3;
    const P = [
      ["NqJonn", ["Follow trading rules", "Post on socials", "Trade recap", "Raw live video", "Journal trades", "Exercise"], [100, 83, 100, 67, 100, 100, 83, 100, 50, 100, 100, null], [0, 1, 2, 4], [450, -120, 300, 0, 220, -80, 510, 0, -150, 380, 260, 450]],
      ["Friend1", ["Follow trading rules", "Max 3 trades", "Journal trades", "Read 10 pages", "Gym"], [100, 100, 100, 100, 80, 100, 100, 100, 100, 100, 80, null], [0, 1, 2, 3, 4], [200, 150, -60, 300, 0, 120, 180, -90, 240, 0, 160, 210]],
      ["Friend2", ["Follow trading rules", "Trade recap", "Journal trades", "No revenge trades"], [75, 50, 100, 0, 75, 100, 50, 75, 25, 100, 75, null], [0, 2], [-200, 400, -150, -300, 650, 0, -100, 220, -400, 900, -60, -120]],
      ["Friend3", ["Follow trading rules", "Post on socials", "Journal trades", "Exercise", "Sleep by 11"], [60, 0, 40, 80, 0, 60, 0, 100, 40, 0, 20, null], [], [0, -90, 0, 120, 0, -200, 0, 80, 0, 0, -50, 0]],
      ["Friend4", ["Follow trading rules", "Pre-market plan", "Journal trades"], [100, 100, 67, 100, 100, 33, 100, 100, 100, 67, 100, null], [0, 1, 2], [90, 60, -40, 130, 75, -150, 110, 95, 0, 40, 85, 120]],
    ];
    const titles = ["NQ long", "NQ short", "ES long", "ES short", "NQ ORB long", "Gap fill short", "VWAP reclaim"];
    const members = P.map(([n, rules, days, done, pnls], i) => {
      const trades = pnls.map((v, d) => (v === 0 ? null : { id: n + d, day: d + 1, result: v > 0 ? "win" : "loss", title: titles[(d + i) % titles.length], pnl: GB.money(v), pnlNum: v, at: now - (day - d - 1) * 24 * H, grade: v > 0 ? "AAB"[d % 3] : "CCBD"[d % 4], mood: v > 0 ? "calm" : ["tilted", "nervous", "neutral"][d % 3] })).filter(Boolean);
      const rec = { w: trades.filter((t) => t.result === "win").length, l: trades.filter((t) => t.result === "loss").length, be: 0 };
      const last = trades.find((t) => t.day === day);
      return { id: n.toLowerCase(), name: n, color: GB.PAL[i], avatar: null, badges: [["sniper", "iron", "comeback"], ["iron", "grinder"], ["bigwin", "comeback"], [], ["iron"]][i], rules, days, today: { done, result: last?.result || null, pnl: last?.pnl || "", title: last?.title || "" }, record: rec, trades };
    });
    const proofs = [["friend1", "NQ long off the open, +2R", "chart", 2], ["nqjonn", "Morning recap, 3 trades", "chart", 3], ["friend1", "Leg day done", "gym", 5], ["friend2", "Took the L, followed the plan", "loss", 8], ["nqjonn", "Gym before the open", "gym", 26], ["friend4", "Pre-market levels", "chart", 28], ["friend3", "Only took the A+", "chart", 30], ["friend2", "Big green day", "chart", 50]]
      .map(([u, c, k, ago], i) => ({ id: "d" + i, userId: u, caption: c, url: chartImg(i * 97 + 11, c, k), at: now - ago * H }));
    const feed = [["nqjonn", "🟢 WIN · NQ long +$450"], ["friend1", "hit 5/5 · perfect day 🔥"], ["friend2", "🔴 L · ES short -$120"], ["friend4", "hit 3/3 · perfect day 🔥"], ["friend1", "posted proof 📸"], ["nqjonn", "checked in 4/6"]].map(([u, t], i) => ({ userId: u, text: t, at: now - i * 40 * 60e3 }));
    return { round: { number: 1, start: "2026-12-04", length: 30, day, off: Array.from({ length: 30 }, (_, i) => { const d = new Date("2026-12-04T12:00:00"); d.setDate(d.getDate() + i); return d.getDay() % 6 === 0 ? "Weekend" : d.getMonth() === 11 && d.getDate() === 25 ? "Christmas" : null; }) }, skips: 2, members, proofs, feed, me: null, login: true, checkinTime: "3:30 PM CT" };
  }

  // ---------- load + save ----------
  async function load() {
    try { const r = await fetch("api/state", { cache: "no-store", credentials: "same-origin", headers: hdr() }); if (r.status === 409) { GB.notSetup = true; return showNotSetup(); } if (!r.ok) throw 0; S = await r.json(); GB.demo = false; }
    catch (e) { if (!S || !GB.demo) { S = demo(); S.me = store.get("gb_demo_me"); } GB.demo = true; }
    S.members.forEach((m, i) => { m.color = m.color || GB.PAL[i % GB.PAL.length]; m.trades ||= []; });
    render(S); drawer.refresh();
  }
  function showNotSetup() {
    if (document.getElementById("gbNotSetup")) return;
    const w = document.createElement("div"); w.id = "gbNotSetup"; w.className = "gb-ns";
    w.innerHTML = `<div><div class="gb-logo">🔥</div><h2>Kept isn't set up here yet</h2><p>An admin of this server needs to add the Kept bot and run <b>/setup</b>. It takes about a minute.</p></div>`;
    document.body.append(w);
  }
  async function api(path, body) {
    const r = await fetch("api/" + path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", ...hdr() }, body: JSON.stringify(body || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Couldn't save. Check your connection.");
    return j;
  }
  GB.api = (path, body) => (GB.demo ? Promise.resolve({ demo: true }) : api(path, body));
  GB.start = async (fn) => {
    render = fn;
    // Inside Discord, always ask Discord who's logged in (silent after the first approval), so switching accounts works.
    if (GB.inDiscord) { session = null; await discordLogin(); }
    const q = new URLSearchParams(location.search);
    if (q.get("welcome")) { setTimeout(() => { GB.toast("You're logged in. Your profile saves automatically."); drawer.open(); }, 600); history.replaceState(null, "", location.pathname + GB.q()); }
    if (q.get("login")) { setTimeout(() => GB.toast(q.get("login") === "notmember" ? "You need to be in the Discord server to log in." : "Login didn't work. Try again.", true), 600); history.replaceState(null, "", location.pathname + GB.q()); }
    load();
    setInterval(() => { if (!GB.demo && !document.hidden && !drawer.isOpen() && !GB.rulesPending() && !document.querySelector(".kl,.kr")) load(); }, 30000);
  };

  // ---------- status + toast + confetti ----------
  const ui = document.createElement("div");
  ui.innerHTML = `<div class="gb-toast" id="gbToast" role="status"></div><canvas class="gb-cf" id="gbCf"></canvas>`;
  document.addEventListener("DOMContentLoaded", () => document.body.append(...ui.children));
  let tt;
  GB.toast = (t, bad) => { const e = document.getElementById("gbToast"); if (!e) return; e.textContent = t; e.classList.toggle("bad", !!bad); e.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => e.classList.remove("on"), 2800); };
  GB.confetti = (n = 160, cols) => {
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const c = document.getElementById("gbCf"), x = c.getContext("2d"); c.width = innerWidth; c.height = innerHeight;
    const cs = cols || ["#ff5a1f", "#ffb800", "#16c172", "#3d7bff", "#ff3d8b"];
    const P = Array.from({ length: n }, () => ({ x: innerWidth / 2 + (Math.random() - 0.5) * 240, y: innerHeight * 0.4, vx: (Math.random() - 0.5) * 15, vy: -Math.random() * 15 - 4, r: Math.random() * 360, s: 6 + Math.random() * 7, c: cs[(Math.random() * cs.length) | 0] }));
    let f = 0; const step = () => { x.clearRect(0, 0, c.width, c.height); P.forEach((p) => { p.vy += 0.36; p.x += p.vx; p.y += p.vy; p.r += 9; x.save(); x.translate(p.x, p.y); x.rotate((p.r * Math.PI) / 180); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }); if (++f < 170) requestAnimationFrame(step); else x.clearRect(0, 0, c.width, c.height); }; step();
  };
  // Crop a photo before it's saved: drag to move, pinch / scroll / slider to zoom.
  // Resolves to a JPEG data URL, or null if they cancel.
  GB.cropImage = (file, { aspect = 1, round = true, out = 512, title = "Crop your photo" } = {}) => new Promise(async (resolve) => {
    const url = URL.createObjectURL(file);
    const im = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = url; });
    if (!im) { URL.revokeObjectURL(url); GB.toast("Couldn't read that image.", true); return resolve(null); }
    const w = document.createElement("div"); w.className = "gb-ov2";
    w.innerHTML = `<div class="gb-ovin" role="dialog" aria-label="${esc(title)}"><h3 class="gb-h">${esc(title)}</h3><p class="gb-mut gb-sm">Drag to move. Pinch or use the slider to zoom.</p>
      <div class="gb-crop ${round ? "round" : ""}" style="aspect-ratio:${aspect}"><canvas></canvas><i></i></div>
      <input type="range" class="gb-zoom" min="1" max="4" step="0.01" value="1" aria-label="Zoom">
      <div class="gb-ovbtns"><button class="gb-btn gb-ghost" data-x="no">Cancel</button><button class="gb-btn" data-x="ok">Save</button></div></div>`;
    document.body.append(w); requestAnimationFrame(() => w.classList.add("on"));
    const box = w.querySelector(".gb-crop"), cv = box.querySelector("canvas"), zs = w.querySelector(".gb-zoom"), x = cv.getContext("2d");
    let W = 0, H = 0, z = 1, ox = 0, oy = 0;
    const base = () => Math.max(W / im.width, H / im.height);
    const clamp = () => { const s = base() * z, iw = im.width * s, ih = im.height * s; ox = Math.min(0, Math.max(W - iw, ox)); oy = Math.min(0, Math.max(H - ih, oy)); };
    const draw = () => { clamp(); const s = base() * z; x.clearRect(0, 0, W, H); x.drawImage(im, ox, oy, im.width * s, im.height * s); };
    const size = () => { const r = box.getBoundingClientRect(), d = devicePixelRatio || 1; W = r.width * d; H = r.height * d; cv.width = W; cv.height = H; const s = base(); ox = (W - im.width * s) / 2; oy = (H - im.height * s) / 2; draw(); };
    const zoomTo = (nz, cx = W / 2, cy = H / 2) => { nz = Math.min(4, Math.max(1, nz)); const k = nz / z; ox = cx - (cx - ox) * k; oy = cy - (cy - oy) * k; z = nz; zs.value = z; draw(); };
    requestAnimationFrame(size);
    const pts = new Map(); let pinch = 0;
    box.addEventListener("pointerdown", (e) => { box.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
    box.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return; const d = devicePixelRatio || 1, [px, py] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomTo(z * dist / pinch); pinch = dist; return; }
      ox += (e.clientX - px) * d; oy += (e.clientY - py) * d; draw();
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
    box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
    box.addEventListener("wheel", (e) => { e.preventDefault(); const r = box.getBoundingClientRect(), d = devicePixelRatio || 1; zoomTo(z * (e.deltaY < 0 ? 1.08 : 0.93), (e.clientX - r.left) * d, (e.clientY - r.top) * d); }, { passive: false });
    zs.oninput = () => zoomTo(+zs.value);
    const end = (val) => { w.classList.remove("on"); setTimeout(() => w.remove(), 200); URL.revokeObjectURL(url); resolve(val); };
    w.querySelector('[data-x="no"]').onclick = () => end(null);
    w.querySelector('[data-x="ok"]').onclick = () => {
      const s = base() * z, oc = document.createElement("canvas"), oh = Math.round(out / aspect); oc.width = out; oc.height = oh;
      oc.getContext("2d").drawImage(im, -ox / s, -oy / s, W / s, H / s, 0, 0, out, oh);
      end(oc.toDataURL("image/jpeg", 0.9));
    };
  });
  GB.shrink = (file, max) => new Promise((res, rej) => { const fr = new FileReader(); fr.onerror = rej; fr.onload = () => { const im = new Image(); im.onerror = rej; im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL("image/jpeg", 0.86)); }; im.src = fr.result; }; fr.readAsDataURL(file); });

  // ---------- actions (all auto-save) ----------
  let saveT;
  function saving(state) { const e = document.getElementById("gbSave"); if (e) { e.textContent = state === 1 ? "Saving…" : state === 2 ? "Couldn't save. Retrying…" : "All changes saved ✓"; e.dataset.s = state; } }
  GB.toggleRule = async (k) => {
    const me = GB.me(); if (!me) return drawer.open();
    if (GB.offToday(me)) return GB.toast(GB.offToday(me) === "Skip day" ? "You're taking today off. Undo your skip day to check in." : `Day off today (${GB.offToday(me)}). Check-ins open on the next trading day.`, true);
    const was = GB.pct(me), d = new Set(me.today.done); d.has(k) ? d.delete(k) : d.add(k);
    me.today.done = [...d].sort((a, b) => a - b);
    // Redraw once per frame, not once per tap, so fast taps don't lag.
    if (!ruleRaf) ruleRaf = requestAnimationFrame(() => { ruleRaf = 0; render(S); if (drawer.isOpen()) drawer.refresh(); });
    if (GB.pct(me) === 100 && was < 100) { GB.confetti(); GB.toast("Perfect day. Every rule followed 🔥"); }
    if (GB.demo) return saving(0);
    // Save once you stop tapping, always the latest list, one request at a time (no out-of-order unchecks).
    saving(1); clearTimeout(ruleT); ruleT = setTimeout(flushRules, 400);
  };
  let ruleRaf = 0, ruleT = 0, ruleBusy = false, ruleAgain = false;
  GB.rulesPending = () => ruleBusy || !!ruleT;
  async function flushRules() {
    ruleT = 0; if (ruleBusy) { ruleAgain = true; return; }
    ruleBusy = true; const me = GB.me();
    try { await api("checkin", { done: me.today.done }); saving(0); } catch (e) { saving(2); GB.toast(e.message, true); }
    ruleBusy = false; if (ruleAgain) { ruleAgain = false; flushRules(); }
  }
  function saveRules(me) {
    render(S); clearTimeout(saveT); saving(1);
    saveT = setTimeout(async () => { if (GB.demo) return saving(0); try { const r = await api("rules", { rules: me.rules }); me.today.done = r.done; saving(0); render(S); } catch (e) { saving(2); GB.toast(e.message, true); } }, 500);
  }
  GB.SESSIONS = [["asia", "🌏 Asia"], ["london", "💂 London"], ["ny", "🗽 New York"]];
  GB.logTrade = async (result, title, pnl, img, grade, mood, extra = {}) => {
    const me = GB.me();
    const num = (() => { const s = String(pnl || "").replace(/,/g, ""); if (/\dR\b/i.test(s) && !s.includes("$")) return null; const m = s.match(/([+-])?\s*\$?\s*(\d+(?:\.\d+)?)\s*(k)?/i); if (!m) return null; let v = parseFloat(m[2]) * (m[3] ? 1000 : 1); if (m[1] === "-" || (result === "loss" && m[1] !== "+")) v = -Math.abs(v); return v; })();
    const acc = Math.max(1, extra.accounts || 1); me.accounts = acc;
    let t = { id: "t" + Date.now(), day: S.round.day, result, title, pnl, pnlOne: num, accounts: acc, pnlNum: num == null ? null : num * (me.pnlShow === "one" ? 1 : acc), at: Date.now(), grade: grade || null, mood: mood || null, side: extra.side || null, session: extra.session || null, rr: extra.rr || null };
    if (!GB.demo) { const r = await api("trade", { result, title, pnl, image: img || undefined, grade: grade || undefined, mood: mood || undefined, side: extra.side || undefined, session: extra.session || undefined, rr: extra.rr || undefined, accounts: acc }); t = r.trade; t.day = S.round.day; if (r.proof) S.proofs.unshift(r.proof); }
    else if (img) S.proofs.unshift({ id: "u" + Date.now(), userId: me.id, caption: title + (pnl ? " " + pnl : ""), url: img, at: Date.now() });
    me.trades.push(t); const r = (me.record ||= { w: 0, l: 0, be: 0 }); result === "win" ? r.w++ : result === "loss" ? r.l++ : r.be++;
    Object.assign(me.today, { result, title, pnl });
    S.feed.unshift({ userId: me.id, text: `${result === "win" ? "🟢 WIN" : result === "loss" ? "🔴 L" : "⚪ BE"} · ${title}${pnl ? " " + pnl : ""}`, at: Date.now() });
    render(S);
    if (GB.keptPop) setTimeout(() => GB.keptPop(t, me), 180);
    return t;
  };
  // Edit a trade you logged. Saving takes the old Discord post down and sends a fresh one.
  GB.editTrade = (id, given, after) => {
    const me = GB.me(), inRound = me && me.trades.find((x) => String(x.id) === String(id)), t = inRound || given; if (!me || !t) return;
    const past = !!(t.date ? t.date !== (GB._today || t.date) : t.day !== S.round.day);
    const d = { result: t.result, title: t.title || "", pnl: t.pnl || "", rr: t.rr || "", side: t.side, session: t.session || null, grade: t.grade, mood: t.mood, accounts: t.accounts || 1 };
    let img = null, removeImg = false;
    const shot = () => (img || (!removeImg && t.img));
    const draw = () => {
      modal(`<h3 class="gb-h">Edit trade</h3><p class="gb-mut gb-sm">${past ? `${t.date ? esc(new Date(t.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })) + ". " : ""}Updates your board and stats. The Discord post from that day stays as it was.` : "Saving replaces the post in Discord with the updated one."}</p>
        <div class="gb-edt">
        <input class="gb-in" id="etTitle" maxlength="40" placeholder="Title, like NQ long" value="${esc(d.title)}">
        <div class="gb-seg" role="group" aria-label="Result">${["win", "loss", "be"].map((r) => `<button class="gb-sg ${d.result === r ? "on " + r : ""}" data-e="res" data-v="${r}">${{ win: "🟢 Win", loss: "🔴 Loss", be: "⚪ Break-even" }[r]}</button>`).join("")}</div>
        <div class="gb-side" role="group" aria-label="Long or short">${[["long", "📈 Long"], ["short", "📉 Short"]].map(([k, l]) => `<button class="${d.side === k ? "on " + k : ""}" data-e="side" data-v="${k}" aria-pressed="${d.side === k}">${l}</button>`).join("")}</div>
        <div class="gb-side" role="group" aria-label="Session" style="grid-template-columns:repeat(3,minmax(0,1fr))">${GB.SESSIONS.map(([k, l]) => `<button class="${d.session === k ? "on long" : ""}" data-e="session" data-v="${k}" aria-pressed="${d.session === k}">${l}</button>`).join("")}</div>
        <div class="gb-two"><input class="gb-in" id="etPnl" maxlength="20" placeholder="P&L, like +450" value="${esc(d.pnl)}"><input class="gb-in" id="etRr" maxlength="12" placeholder="R:R, like 2R or 1:3" value="${esc(d.rr)}"></div>
        <div class="gb-acc"><span>Accounts <small>copy trading? it multiplies your P&L</small></span><div class="gb-step"><button data-e="accm" aria-label="Fewer accounts">−</button><b>${d.accounts}</b><button data-e="accp" aria-label="More accounts">+</button></div></div>
        <div class="gb-gm"><span class="gb-mut gb-sm">Grade it</span><div class="gb-grade" role="group" aria-label="Trade grade">${"ABCDF".split("").map((g) => `<button class="${d.grade === g ? "on g" + g : ""}" data-e="grade" data-v="${g}" aria-pressed="${d.grade === g}">${g}</button>`).join("")}</div></div>
        <div class="gb-gm"><span class="gb-mut gb-sm">How did you feel?</span><div class="gb-mood" role="group" aria-label="Mood">${Object.entries(GB.MOODS).map(([k, [e, l]]) => `<button class="${d.mood === k ? "on" : ""}" data-e="mood" data-v="${k}" aria-pressed="${d.mood === k}"><span>${e}</span>${l}</button>`).join("")}</div></div>
        <label class="gb-attach"><input type="file" accept="image/*" id="etImg" hidden>${shot() ? `<img src="${esc(shot())}" alt="Trade screenshot"><span>Change screenshot</span><button type="button" id="etClr" aria-label="Remove screenshot">✕</button>` : `<span>📎 Add a screenshot <span class="gb-mut">(optional)</span></span>`}</label>
        <p class="gb-err" id="etErr"></p>
        <button class="gb-btn gb-wide" id="etSave">${past ? "Save changes" : "Save and repost"}</button></div>`);
      const box = document.querySelector(".gb-edt");
      const keep = () => { d.title = box.querySelector("#etTitle").value; d.pnl = box.querySelector("#etPnl").value; d.rr = box.querySelector("#etRr").value; };
      box.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => { keep(); const k = b.dataset.e, v = b.dataset.v;
        if (k === "accm" || k === "accp") { d.accounts = Math.max(1, Math.min(50, d.accounts + (k === "accp" ? 1 : -1))); return draw(); } d[k] = k === "res" ? v : d[k] === v ? null : v; if (k === "res") d.result = v; draw(); }));
      box.querySelector("#etImg").onchange = async (e) => { const f = e.target.files[0]; if (!f || !f.type.startsWith("image/")) return; keep(); img = await GB.shrink(f, 1400); removeImg = false; draw(); };
      const clr = box.querySelector("#etClr"); clr && (clr.onclick = (e) => { e.preventDefault(); keep(); img = null; removeImg = true; draw(); });
      box.querySelector("#etSave").onclick = async () => {
        keep(); const err = box.querySelector("#etErr"), b = box.querySelector("#etSave");
        if (!d.title.trim()) return (err.textContent = "Add a short title, like NQ long.");
        b.disabled = true; b.textContent = "Saving…";
        try {
          const body = { id: t.id, result: d.result, title: d.title.trim(), pnl: d.pnl.trim(), rr: d.rr.trim(), side: d.side || "", session: d.session || "", grade: d.grade || "", mood: d.mood || "", accounts: d.accounts, image: img || undefined, removeImage: removeImg || undefined };
          if (!GB.demo) {
            const r = await api("trade/edit", body); Object.assign(t, r.trade, { day: t.day, img: r.trade.img ? "uploads/" + r.trade.img : null });
            if (r.proof) { const i = S.proofs.findIndex((p) => p.id === r.proof.id); i >= 0 ? (S.proofs[i] = r.proof) : S.proofs.unshift(r.proof); }
          } else {
            const num = parseFloat(String(d.pnl).replace(/[^0-9.]/g, "")); const one = isNaN(num) ? null : d.result === "loss" ? -num : num;
            Object.assign(t, { result: d.result, title: d.title.trim(), pnl: d.pnl.trim(), rr: d.rr.trim() || null, side: d.side, session: d.session, grade: d.grade, mood: d.mood, accounts: d.accounts, pnlOne: one, pnlNum: one == null ? null : one * (me.pnlShow === "one" ? 1 : d.accounts), img: shot() || null });
          }
          me.record = { w: me.trades.filter((x) => x.result === "win").length, l: me.trades.filter((x) => x.result === "loss").length, be: me.trades.filter((x) => x.result === "be").length };
          if (t.day === S.round.day) Object.assign(me.today, { result: t.result, title: t.title, pnl: t.pnl });
          closeModal(); render(S); drawer.refresh(); GB.toast(past ? "Trade updated." : "Trade updated. Reposted in Discord."); if (after) after(t);
        } catch (e) { err.textContent = e.message; b.disabled = false; b.textContent = past ? "Save changes" : "Save and repost"; }
      };
    };
    draw();
  };
  // Every trade you've ever logged, any round. Edit, delete or make a card from any of them.
  GB.tradeHistory = async () => {
    const me = GB.me(); if (!me) return drawer.open();
    modal(`<h3 class="gb-h">All my trades</h3><p class="gb-mut gb-sm">Loading…</p>`);
    let list = [];
    try {
      if (GB.demo) list = [...me.trades].sort((a, b) => b.at - a.at).map((t) => ({ ...t, date: t.date || new Date(t.at).toISOString().slice(0, 10) }));
      else { const r = await fetch("api/trades/mine", { cache: "no-store", credentials: "same-origin", headers: hdr() }); if (!r.ok) throw new Error("Couldn't load your trades."); const j = await r.json(); GB._today = j.today; list = j.trades.map((t) => ({ ...t, img: t.img ? "uploads/" + t.img : null })); }
    } catch (e) { return modal(`<h3 class="gb-h">All my trades</h3><p class="gb-err">${esc(e.message)}</p>`); }
    let q = "", show = 40, sure = null;
    const nice = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: d.slice(0, 4) === String(new Date().getFullYear()) ? undefined : "numeric" });
    const draw = () => {
      const f = list.filter((t) => !q || (t.title + " " + (t.pnl || "")).toLowerCase().includes(q)), shown = f.slice(0, show), by = {};
      shown.forEach((t) => (by[t.date] ||= []).push(t));
      modal(`<h3 class="gb-h">All my trades</h3><p class="gb-mut gb-sm">${list.length} trade${list.length === 1 ? "" : "s"} logged. Tap ✏️ to fix any of them, even old ones.</p>
        <input class="gb-in" id="thQ" placeholder="Search, like NQ or ES" value="${esc(q)}" style="margin:10px 0">
        <div class="gb-th">${Object.entries(by).map(([d, ts]) => `<h4 class="gb-thd">${esc(nice(d))}</h4><div class="gb-trades">${ts.map((t) => `<div class="gb-tr ${t.result}"><span>${t.result === "win" ? "🟢" : t.result === "loss" ? "🔴" : "⚪"} ${esc(t.title)}${GB.gradeTag(t)}</span><b>${t.pnlNum != null ? GB.money(t.pnlNum) : esc(t.pnl || "")}</b>${sure === t.id ? `<button data-th="del2" data-id="${esc(t.id)}" class="gb-thdel">Delete?</button>` : `<button data-th="ed" data-id="${esc(t.id)}" aria-label="Edit trade" title="Edit">✏️</button><button data-th="del" data-id="${esc(t.id)}" aria-label="Delete trade" title="Delete">🗑</button>`}</div>`).join("")}</div>`).join("") || `<p class="gb-mut">${q ? "No trades match that." : "No trades yet."}</p>`}</div>
        ${f.length > show ? `<button class="gb-btn gb-wide" data-th="more" style="margin-top:12px">Show older trades</button>` : ""}`);
      const qi = document.getElementById("thQ"); qi.oninput = () => { q = qi.value.trim().toLowerCase(); const pos = qi.selectionStart; draw(); const n = document.getElementById("thQ"); n.focus(); n.setSelectionRange(pos, pos); };
      document.querySelectorAll("[data-th]").forEach((b) => (b.onclick = async () => {
        const k = b.dataset.th, t = list.find((x) => String(x.id) === b.dataset.id);
        if (k === "more") { show += 40; return draw(); }
        if (k === "ed") return GB.editTrade(t.id, t, (nt) => { Object.assign(t, nt, { date: t.date }); GB.tradeHistory(); });
        if (k === "del") { sure = t.id; return draw(); }
        if (k === "del2") { b.disabled = true; b.textContent = "Deleting…";
          try { if (me.trades.some((x) => x.id === t.id)) await GB.deleteTrade(t.id); else if (!GB.demo) await api("trade/delete", { id: t.id }); list = list.filter((x) => x !== t); sure = null; draw(); GB.toast("Trade deleted."); }
          catch (e) { GB.toast(e.message, true); sure = null; draw(); } }
      }));
    };
    draw();
  };
  GB.deleteTrade = async (id) => {
    const me = GB.me(); const i = me.trades.findIndex((t) => t.id === id); if (i < 0) return;
    let gone = [];
    if (!GB.demo) gone = (await api("trade/delete", { id })).proofs || [];
    else { const tt = me.trades[i]; gone = S.proofs.filter((p) => p.userId === me.id && (tt.img ? p.url === tt.img : Math.abs(p.at - tt.at) < 60000)).map((p) => p.id); }
    S.proofs = S.proofs.filter((p) => !gone.includes(p.id));
    const [t] = me.trades.splice(i, 1);
    if (t.day === S.round.day) { const left = me.trades.filter((x) => x.day === S.round.day).at(-1); Object.assign(me.today, left ? { result: left.result, title: left.title, pnl: left.pnl } : { result: null, title: "", pnl: "" }); }
    S.feed = S.feed.filter((f) => !(f.userId === me.id && f.text.includes(" · " + t.title) && Math.abs(f.at - t.at) < 120000)); const r = me.record; if (r) t.result === "win" ? r.w-- : t.result === "loss" ? r.l-- : r.be--;
    render(S);
  };
  GB.postProof = async (img, caption) => {
    const me = GB.me();
    const p = GB.demo ? { id: "u" + Date.now(), userId: me.id, caption, url: img, at: Date.now() } : (await api("proof", { image: img, caption })).proof;
    S.proofs.unshift(p); S.feed.unshift({ userId: me.id, text: "posted proof 📸", at: Date.now() }); render(S);
  };
  GB.uploadProof = () => {
    if (!GB.me()) return drawer.open();
    let img = null;
    modal(`<h3 class="gb-h">Upload proof</h3><p class="gb-mut">Trade screenshot, recap, journal page, gym pic. It also posts in Discord.</p>
      <label class="gb-drop" id="gbDrop"><input type="file" accept="image/*" id="gbPf" hidden><b>Tap to choose a photo</b><span class="gb-mut">or drag it here</span><div id="gbPv"></div></label>
      <label class="gb-lbl" for="gbCap">Caption</label><input class="gb-in" id="gbCap" maxlength="140" placeholder="NQ long off the open">
      <p class="gb-err" id="gbPerr"></p><button class="gb-btn gb-wide" id="gbPsend">Post to the proof wall</button>`);
    const pick = async (f) => { if (!f || !f.type.startsWith("image/")) return (document.getElementById("gbPerr").textContent = "Choose an image file."); img = await GB.shrink(f, 1400); document.getElementById("gbPv").innerHTML = `<img src="${img}" alt="Preview">`; document.getElementById("gbPerr").textContent = ""; };
    document.getElementById("gbPf").onchange = (e) => pick(e.target.files[0]);
    const d = document.getElementById("gbDrop");
    d.ondragover = (e) => { e.preventDefault(); d.classList.add("hov"); }; d.ondragleave = () => d.classList.remove("hov");
    d.ondrop = (e) => { e.preventDefault(); d.classList.remove("hov"); pick(e.dataTransfer.files[0]); };
    document.getElementById("gbPsend").onclick = async () => {
      if (!img) return (document.getElementById("gbPerr").textContent = "Pick a photo first.");
      try { await GB.postProof(img, document.getElementById("gbCap").value.trim()); closeModal(); GB.confetti(70); GB.toast("Proof posted 📸"); } catch (e) { document.getElementById("gbPerr").textContent = e.message; }
    };
  };

  // ---------- modal ----------
  const mWrap = document.createElement("div"); mWrap.className = "gb-ov"; mWrap.innerHTML = `<div class="gb-md" role="dialog" aria-modal="true"></div>`;
  document.addEventListener("DOMContentLoaded", () => document.body.append(mWrap));
  GB.modal = (html) => modal(html);
  // Open a link in the phone's browser (inside Discord) or a new tab.
  GB.openExternal = async (url) => { if (GB.inDiscord) { const { sdk } = await getSdk(); return sdk.commands.openExternalLink({ url }); } window.open(url, "_blank"); };
  function modal(html) { mWrap.firstChild.innerHTML = `<button class="gb-x" aria-label="Close">×</button>` + html; mWrap.classList.add("on"); mWrap.querySelector(".gb-x").onclick = closeModal; }
  function closeModal() { mWrap.classList.remove("on"); }
  mWrap.addEventListener("click", (e) => { if (e.target === mWrap) closeModal(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") { closeModal(); drawer.close(); } });
  GB.modal = modal; GB.closeModal = closeModal;
  GB.lightbox = (pid) => { const p = S.proofs.find((x) => x.id === pid), m = GB.byId(p.userId) || { name: "?", color: "#888" }; modal(`<img class="gb-big" src="${esc(p.url)}" alt="${esc(p.caption || "Proof")}"><p><b style="color:${m.color}">${esc(m.name)}</b> <span class="gb-mut">· ${GB.ago(p.at)} ago</span></p><p>${esc(p.caption)}</p>${GB.me() && GB.me().id === p.userId ? `<button class="gb-btn gb-ghost gb-wide" id="gbDelProof">🗑 Delete this photo</button>` : ""}`);
    const del = document.getElementById("gbDelProof");
    del && (del.onclick = async () => {
      if (del.dataset.sure !== "1") { del.dataset.sure = "1"; del.textContent = "Tap again to delete it"; return; }
      del.disabled = true;
      try { if (!GB.demo) await api("proof/delete", { id: pid }); S.proofs = S.proofs.filter((x) => x.id !== pid); GB.me().trades.forEach((t) => { if (t.img === p.url) t.img = null; }); closeModal(); render(S); GB.toast("Photo deleted."); }
      catch (e) { del.disabled = false; GB.toast(e.message, true); }
    });
  };

  // ---------- "My profile" drawer ----------
  const drawer = (() => {
    const el = document.createElement("aside"); el.className = "gb-dr"; el.setAttribute("aria-label", "My profile");
    const bg = document.createElement("div"); bg.className = "gb-drbg";
    document.addEventListener("DOMContentLoaded", () => document.body.append(bg, el));
    bg.onclick = () => close();
    let open = false, editing = false, tradeImg = null;
    function close() { open = false; el.classList.remove("on"); bg.classList.remove("on"); }
    function draftGet() { try { return JSON.parse(store.get("gb_trade_draft") || "{}"); } catch (e) { return {}; } }
    function draftSet(d) { store.set("gb_trade_draft", JSON.stringify(d)); }
    function body() {
      if (!S) return "";
      const me = GB.me();
      if (!me) {
        return `<div class="gb-drh"><h3 class="gb-h">Your profile</h3><button class="gb-x" data-a="close" aria-label="Close">×</button></div>
          <div class="gb-login"><div class="gb-logo">🔥</div><h3 class="gb-h">Log in to track your goals</h3><p class="gb-mut">One click with your Discord account. Your rules, check-ins, trades and photos save automatically.</p>
          ${GB.demo ? `<button class="gb-btn gb-wide gb-dc" data-a="demo">Preview as NqJonn</button><p class="gb-mut gb-sm">Preview mode. On the live site this button says "Log in with Discord".</p>` : (GB.inDiscord ? `<p class="gb-mut">Couldn't log you in through Discord. Close and reopen the Activity.</p>` : `<a class="gb-btn gb-wide gb-dc" href="auth/login${GB.q()}">Log in with Discord</a>`)}</div>`;
      }
      const d = draftGet(), p = GB.pct(me), today = me.trades.filter((t) => t.day === S.round.day), off = GB.offToday(me), nxt = GB.nextOn();
      const offSec = off ? `<section class="gb-sec gb-off"><div class="gb-offic">🌴</div><h4>${off === "Skip day" ? "You're taking today off" : off === "Weekend" ? "It's the weekend" : esc(off)}</h4>
          <p class="gb-mut gb-sm">${off === "Skip day" ? "Today won't count for or against you, and your streak is safe." : "Markets are closed. Check-ins and trades are off today, and nobody's streak breaks."}${nxt ? ` Back on <b>${nxt}</b>.` : ""}</p>
          ${off === "Skip day" ? `<button class="gb-btn gb-ghost gb-wide" data-a="unskip">Undo skip day</button>` : ""}</section>` : "";
      const skipRow = !off && (S.skips ?? 2) > 0 ? `<button class="gb-skip" data-a="skip" ${me.skipsLeft === 0 ? "disabled" : ""}>🌴 Skip today <span>${me.skipsLeft ?? S.skips ?? 2} of ${S.skips ?? 2} left this round</span></button>` : "";
      return `<div class="gb-drh">${GB.avatar(me, 44)}<div><h3 class="gb-h">${esc(me.name)}${GB.flame(me)}</h3><span class="gb-save" id="gbSave" data-s="0">All changes saved ✓</span></div><button class="gb-x" data-a="close" aria-label="Close">×</button></div>
        ${offSec}${off ? `<div hidden>` : ""}<section class="gb-sec" id="gbSecRules"><div class="gb-row"><h4>Today's rules</h4><b class="gb-pc ${p === 100 ? "full" : ""}">${me.today.done.length}/${me.rules.length} · ${p}%</b></div>
          <p class="gb-mut gb-sm">Tap what you followed. A losing trade doesn't count against you, only your rules do.</p>
          ${me.rules.length ? me.rules.map((r, k) => `<button class="gb-rule ${me.today.done.includes(k) ? "y" : ""}" data-a="tick" data-k="${k}"><span class="gb-ck">✓</span>${esc(r)}</button>`).join("") : `<p class="gb-mut">No rules yet. Add some below.</p>`}
          ${skipRow}
        </section>
        <section class="gb-sec" id="gbSecLog"><h4>Log a trade</h4><p class="gb-mut gb-sm">Posts to your wins or losses channel. A screenshot also goes on the proof wall.</p>
          <button class="gb-btn gb-wide gb-logbig" data-a="openlog">＋ Log a trade</button>
          ${today.length && !off ? `<div class="gb-trades">${today.map((t) => `<div class="gb-tr ${t.result}"><span>${t.result === "win" ? "🟢" : t.result === "loss" ? "🔴" : "⚪"} ${esc(t.title)}${GB.gradeTag(t)}</span><b>${esc(t.pnl || "")}</b><button data-a="tcard" data-id="${esc(t.id)}" aria-label="Make a card for this trade" title="Trade card">📸</button><button data-a="edtrade" data-id="${esc(t.id)}" aria-label="Edit trade" title="Edit">✏️</button><button data-a="deltrade" data-id="${esc(t.id)}" aria-label="Delete trade">✕</button></div>`).join("")}</div>` : ""}
        </section>${off ? `</div>` : ""}
        <section class="gb-sec"><div class="gb-row"><h4>My rules</h4><button class="gb-link" data-a="edit">${editing ? "Done" : "Edit"}</button></div>
          ${editing ? me.rules.map((r, k) => `<div class="gb-ed"><input class="gb-in" data-k="${k}" value="${esc(r)}" maxlength="70" aria-label="Rule ${k + 1}"><button data-a="delrule" data-k="${k}" aria-label="Delete rule">🗑</button></div>`).join("") : me.rules.map((r, k) => `<div class="gb-li">${k + 1}. ${esc(r)}</div>`).join("")}
          <div class="gb-ed"><input class="gb-in" id="gbNew" maxlength="70" placeholder="Add a rule, like Journal every trade"><button class="gb-btn" data-a="addrule">Add</button></div>
        </section>
        ${S.admin && S.config ? `<section class="gb-sec gb-srv"><h4>Server settings <span class="gb-mut gb-sm">admins only</span></h4>
          <label>Name on cards<input class="gb-in" id="gbCfName" maxlength="40" value="${esc(S.config.name)}"></label>
          <div class="gb-two"><label>Check-in ping<input class="gb-in" type="time" id="gbCfCi" value="${esc(S.config.checkinTime)}"></label><label>Evening board<input class="gb-in" type="time" id="gbCfBt" value="${esc(S.config.boardTime)}"></label></div>
          <div class="gb-two"><label>Time zone<select class="gb-in" id="gbCfTz">${[["America/New_York", "Eastern"], ["America/Chicago", "Central"], ["America/Denver", "Mountain"], ["America/Phoenix", "Arizona"], ["America/Los_Angeles", "Pacific"], ["Europe/London", "UK"], ["Europe/Berlin", "Central Europe"], ["Asia/Dubai", "Gulf"], ["Asia/Kolkata", "India"], ["Australia/Sydney", "Australia East"], ["UTC", "UTC"]].concat([[S.config.tz, S.config.tz]]).filter((z, i, a) => a.findIndex((y) => y[0] === z[0]) === i).map(([v, l]) => `<option value="${esc(v)}" ${v === S.config.tz ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label><label>Round length (days)<input class="gb-in" type="number" min="7" max="90" id="gbCfLen" value="${S.config.length}"></label></div>
          <label>Skip days per person, each round<input class="gb-in" type="number" min="0" max="10" id="gbCfSkips" value="${S.config.skips ?? 2}"></label>
          <button class="gb-btn gb-wide" data-a="savecfg">Save server settings</button>
          <div class="gb-offd"><h4>Days off for everyone</h4><p class="gb-mut gb-sm">Weekends and US market holidays are already off. Add any other day, like a bank holiday.</p>
          ${(S.config.offDays || []).map((o) => `<div class="gb-offr"><span><b>${esc(GB.niceDate(o.date))}</b> ${esc(o.why)}</span><button data-a="offdel" data-d="${esc(o.date)}" aria-label="Remove this day off">✕</button></div>`).join("")}
          <div class="gb-two"><input class="gb-in" type="date" id="gbOffD" aria-label="Date"><input class="gb-in" id="gbOffW" maxlength="40" placeholder="Reason, like Bank holiday"></div>
          <button class="gb-btn gb-ghost gb-wide" data-a="offadd">Add day off</button></div></section>` : ""}
        <section class="gb-sec"><h4>P&L shows</h4><p class="gb-mut gb-sm">For trades copied across more than one account.</p>
          <div class="gb-seg" role="group" aria-label="P&L shows">${[["total", "All accounts added up"], ["one", "Just one account"]].map(([k, l]) => `<button class="gb-sg ${(me.pnlShow || "total") === k ? "on win" : ""}" data-a="pshow" data-v="${k}" aria-pressed="${(me.pnlShow || "total") === k}">${l}</button>`).join("")}</div>
        </section>
        <section class="gb-sec gb-grid2">
          <label class="gb-btn gb-ghost">🖼️ Profile photo<input type="file" accept="image/*" id="gbAv" hidden></label>
          <button class="gb-btn gb-ghost" data-a="recap">📱 My recap card</button>
          <button class="gb-btn gb-ghost" data-a="pnlcard">💵 My P&L card</button>
          <button class="gb-btn gb-ghost" data-a="logout">Log out</button>
        </section>`;
    }
    function keepTyped(d) { const v = (id) => el.querySelector(id)?.value; if (v("#gbTitle") != null) { d.title = v("#gbTitle"); d.pnl = v("#gbPnl"); d.rr = v("#gbRr"); } }
    function refresh() {
      if (!open) return;
      const y = el.scrollTop; el.innerHTML = body(); el.scrollTop = y; bind();
    }
    function bind() {
      const me = GB.me();
      el.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
        const a = b.dataset.a;
        if (a === "close") return close();
        if (a === "demo") { S.me = "nqjonn"; store.set("gb_demo_me", "nqjonn"); render(S); return refresh(); }
        if (a === "tick") { await GB.toggleRule(+b.dataset.k); return refresh(); }
        if (a === "skip" || a === "unskip") {
          b.disabled = true;
          if (GB.demo) { const i = S.round.day - 1; me.skipDays = a === "skip" ? [...(me.skipDays || []), i] : (me.skipDays || []).filter((x) => x !== i); me.skipsLeft = Math.max(0, (me.skipsLeft ?? 2) + (a === "skip" ? -1 : 1)); render(S); return refresh(); }
          try { await api("skip", { on: a === "skip" }); await load(); render(S); refresh(); GB.toast(a === "skip" ? "Skip day used 🌴 Your streak is safe." : "Skip day undone. You can check in now."); } catch (e) { GB.toast(e.message, true); b.disabled = false; }
          return;
        }
        if (a === "offadd" || a === "offdel") {
          const date = a === "offadd" ? el.querySelector("#gbOffD").value : b.dataset.d, why = a === "offadd" ? el.querySelector("#gbOffW").value : "";
          if (!date) return GB.toast("Pick a date first.", true);
          b.disabled = true;
          try { const r = await api("admin/offday", { date, why, on: a === "offadd" }); S.config = r.config; await load(); render(S); refresh(); GB.toast(a === "offadd" ? "Day off added. No ping or board that day." : "Day off removed."); } catch (e) { GB.toast(e.message, true); b.disabled = false; }
          return;
        }
        if (a === "res") { const d = draftGet(); keepTyped(d); d.result = b.dataset.r; draftSet(d); return refresh(); }
        if (a === "savecfg") {
          const v = (id) => el.querySelector(id).value;
          b.disabled = true;
          try { await api("admin/config", { name: v("#gbCfName"), checkinTime: v("#gbCfCi"), boardTime: v("#gbCfBt"), tz: v("#gbCfTz"), length: v("#gbCfLen"), skips: v("#gbCfSkips") }); await load(); GB.toast("Server settings saved. New length starts with the next round."); }
          catch (e) { GB.toast(e.message, true); }
          b.disabled = false; return;
        }
        if (a === "pshow") { const v = b.dataset.v; if ((me.pnlShow || "total") === v) return; me.pnlShow = v;
          me.trades.forEach((t) => { if (t.pnlOne != null) t.pnlNum = t.pnlOne * (v === "one" ? 1 : t.accounts || 1); });
          render(S); refresh(); if (!GB.demo) { try { await api("settings", { pnlShow: v }); await load(); render(S); refresh(); } catch (e) { GB.toast(e.message, true); } } GB.toast(v === "one" ? "Showing one account's P&L." : "Showing all accounts added up."); return; }
        if (a === "accm" || a === "accp") { const d = draftGet(); keepTyped(d); d.accounts = Math.max(1, Math.min(50, (d.accounts || me.accounts || 1) + (a === "accp" ? 1 : -1))); draftSet(d); return refresh(); }
        if (a === "side") { const d = draftGet(); keepTyped(d); d.side = d.side === b.dataset.v ? null : b.dataset.v; draftSet(d); return refresh(); }
        if (a === "grade") { const d = draftGet(); keepTyped(d); d.grade = d.grade === b.dataset.g ? null : b.dataset.g; draftSet(d); return refresh(); }
        if (a === "mood") { const d = draftGet(); keepTyped(d); d.mood = d.mood === b.dataset.m ? null : b.dataset.m; draftSet(d); return refresh(); }
        if (a === "openlog") { close(); return GB.openLog ? GB.openLog() : null; }
        if (a === "log") {
          const d = draftGet(), title = el.querySelector("#gbTitle").value.trim(), pnl = el.querySelector("#gbPnl").value.trim(), err = el.querySelector("#gbTerr");
          if (!title) return (err.textContent = "Add a short title, like NQ long.");
          if (!d.result) return (err.textContent = "Pick Win, Loss or Break-even.");
          try { b.disabled = true; b.textContent = "Posting…"; await GB.logTrade(d.result, title, pnl, tradeImg, d.grade, d.mood, { side: d.side, rr: el.querySelector("#gbRr").value.trim(), accounts: d.accounts || me.accounts || 1 }); tradeImg = null; draftSet({}); GB.toast(d.result === "win" ? "Win logged 🟢 Posted to #wins" : d.result === "loss" ? "Loss logged 🔴 Posted to #losses" : "Logged ⚪"); if (!GB.keptPop && d.result === "win") GB.confetti(90, ["#16c172", "#ffffff", "#ffb800"]); refresh(); } catch (e) { err.textContent = e.message; b.disabled = false; b.textContent = "Log trade"; }
          return;
        }
        if (a === "clrimg") { tradeImg = null; return refresh(); }
        if (a === "edtrade") return GB.editTrade(b.dataset.id);
        if (a === "deltrade") { try { await GB.deleteTrade(b.dataset.id); refresh(); } catch (e) { GB.toast(e.message, true); } return; }
        if (a === "edit") { editing = !editing; return refresh(); }
        if (a === "delrule") { const k = +b.dataset.k; me.rules.splice(k, 1); me.today.done = me.today.done.filter((x) => x !== k).map((x) => (x > k ? x - 1 : x)); saveRules(me); return refresh(); }
        if (a === "addrule") { const i = el.querySelector("#gbNew"); const v = i.value.trim(); if (!v) return i.focus(); if (me.rules.length >= 20) return GB.toast("Max 20 rules.", true); me.rules.push(v); saveRules(me); refresh(); el.querySelector("#gbNew").focus(); return; }
        if (a === "proof") return GB.uploadProof();
        if (a === "recap") return GB.showRecap(me);
        if (a === "pnlcard") { close(); return GB.keptRound ? GB.keptRound(me) : GB.showPnlCard(me); }
        if (a === "tcard") { const tr = me.trades.find((t) => String(t.id) === b.dataset.id); if (GB.keptPop && tr) { close(); return GB.keptPop(tr, me); } return GB.showPnlCard(me, tr); }
        if (a === "logout") { if (GB.demo) { S.me = null; store.set("gb_demo_me", null); } else { await api("logout"); keep(null); S.me = null; } render(S); return refresh(); }
      }));
      const t = el.querySelector("#gbTitle"), p = el.querySelector("#gbPnl");
      [t, p].forEach((i) => i && (i.oninput = () => { const d = draftGet(); d.title = t.value; d.pnl = p.value; draftSet(d); }));
      const ti = el.querySelector("#gbTimg");
      ti && (ti.onchange = async () => { const f = ti.files[0]; if (!f || !f.type.startsWith("image/")) return; tradeImg = await GB.shrink(f, 1400); refresh(); });
      const td = el.querySelector("#gbTdrop");
      td && (td.ondragover = (e) => { e.preventDefault(); td.classList.add("hov"); }, td.ondragleave = () => td.classList.remove("hov"), td.ondrop = async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && f.type.startsWith("image/")) { tradeImg = await GB.shrink(f, 1400); refresh(); } });
      const nw = el.querySelector("#gbNew"); nw && (nw.onkeydown = (e) => { if (e.key === "Enter") el.querySelector('[data-a="addrule"]').click(); });
      el.querySelectorAll(".gb-ed input[data-k]").forEach((i) => (i.oninput = () => { me.rules[+i.dataset.k] = i.value; saveRules(me); }));
      const av = el.querySelector("#gbAv");
      av && (av.onchange = async () => { const f = av.files[0]; av.value = ""; if (!f) return; const url = await GB.cropImage(f, { aspect: 1, round: true, out: 512, title: "Crop your profile photo" }); if (!url) return; try { me.avatar = GB.demo ? url : (await api("avatar", { image: url })).url; render(S); refresh(); GB.toast("Profile photo updated"); } catch (e) { GB.toast(e.message, true); } });
    }
    return { open(focus) { if (focus === "log" && GB.openLog && GB.me()) { if (open) close(); return GB.openLog(); } open = true; el.innerHTML = body(); bind(); el.classList.add("on"); bg.classList.add("on"); el.focus?.();
      if (focus) setTimeout(() => { const sec = el.querySelector(focus === "log" ? "#gbSecLog" : "#gbSecRules"); if (sec) el.scrollTop = sec.offsetTop - 12; if (focus === "log") el.querySelector("#gbTitle")?.focus({ preventScroll: true }); }, 60); }, close, refresh, isOpen: () => open };
  })();
  GB.niceDate = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  // The next trading day in this round, as "Mon, Dec 7".
  GB.nextOn = () => { const st = new Date(S.round.start + "T12:00:00"); for (let i = S.round.day; i < S.round.length; i++) if (!(S.round.off || [])[i]) { const d = new Date(st); d.setDate(d.getDate() + i); return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); } return null; };
  GB.openProfile = (focus) => drawer.open(typeof focus === "string" ? focus : undefined);
  // The + in the menu: one sheet with the two things you do every day.
  GB.quick = () => {
    const me = GB.me(); if (!me) return drawer.open();
    const old = document.querySelector(".gb-qs"); if (old) old.remove();
    const w = document.createElement("div"); w.className = "gb-qs";
    const p = GB.pct(me), today = me.trades.filter((t) => t.day === S.round.day).length, off = GB.offToday(me);
    if (off) return GB.openLog ? GB.openLog() : drawer.open();
    w.innerHTML = `<div class="gb-qsbg"></div><div class="gb-qsin" role="dialog" aria-label="Quick add"><i class="gb-qsgrab"></i>
      <button class="gb-qsb g" data-q="log"><span class="ic">＋</span><span>Log a trade<small>${today ? today + " logged today" : "Win, loss or break-even. Posts to Discord."}</small></span></button>
      <button class="gb-qsb" data-q="rules"><span class="ic">✓</span><span>Check off today's rules<small>${me.rules.length ? `${me.today.done.length} of ${me.rules.length} done · ${p}%` : "Add your rules first"}</small></span></button></div>`;
    document.body.append(w); requestAnimationFrame(() => w.classList.add("on"));
    const shut = () => { w.classList.remove("on"); setTimeout(() => w.remove(), 250); };
    w.querySelector(".gb-qsbg").onclick = shut;
    w.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { shut(); drawer.open(b.dataset.q); }));
  };

  // ---------- shareable recap card (1080x1920, Instagram Story size) ----------
  GB.recapTheme = { bg: "#0d0d10", ink: "#ffffff", mut: "#9aa0ad", acc: "#ff5a1f", good: "#16c172", bad: "#ff3d57", part: "#ffb800", emp: "#24262d", head: "Inter", body: "Inter", panel: "rgba(255,255,255,.06)" };
  GB.recap = async (m) => {
    const T = GB.recapTheme; await document.fonts.ready;
    const c = document.createElement("canvas"); c.width = 1080; c.height = 1920; const x = c.getContext("2d");
    x.fillStyle = T.bg; x.fillRect(0, 0, 1080, 1920);
    if (T.decor) T.decor(x);
    const f = (w, s, fam) => `${w} ${s}px "${fam}", Inter, sans-serif`;
    x.fillStyle = T.acc; x.font = f(700, 34, T.body); x.fillText(`ROUND ${S.round.number} · DAY ${S.round.day} OF ${S.round.length}`, 90, 150);
    // avatar
    const ax = 90, ay = 210, ar = 90;
    x.save(); x.beginPath(); x.arc(ax + ar, ay + ar, ar, 0, Math.PI * 2); x.closePath(); x.fillStyle = m.color; x.fill(); x.clip();
    if (m.avatar) { try { const im = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = rej; i.src = m.avatar; }); x.drawImage(im, ax, ay, ar * 2, ar * 2); } catch (e) {} }
    else { x.fillStyle = "#fff"; x.font = f(700, 90, T.head); x.textAlign = "center"; x.fillText(m.name[0], ax + ar, ay + ar + 32); x.textAlign = "left"; }
    x.restore();
    x.fillStyle = T.ink; x.font = f(700, 84, T.head); x.fillText(m.name, 310, 300);
    x.fillStyle = T.mut; x.font = f(500, 36, T.body); x.fillText(`🔥 ${GB.streak(m)}-day streak · best ${GB.best(m)}`, 310, 360);
    // big number
    x.fillStyle = T.mut; x.font = f(600, 38, T.body); x.fillText("RULES FOLLOWED", 90, 520);
    x.fillStyle = T.ink; x.font = f(700, 300, T.head); x.fillText(GB.avg(m) + "%", 80, 870);
    // stat tiles
    const tiles = [["P&L", GB.money(GB.pnl(m)), GB.pnl(m) >= 0 ? T.good : T.bad], ["W–L", `${GB.rec(m).w}–${GB.rec(m).l}`, T.ink], ["WIN RATE", GB.winRate(m) + "%", T.ink]];
    tiles.forEach(([l, v, col], i) => { const tx = 90 + i * 310, ty = 940; x.fillStyle = T.panel; roundRect(x, tx, ty, 280, 200, 28); x.fill(); x.fillStyle = T.mut; x.font = f(600, 28, T.body); x.fillText(l, tx + 30, ty + 60); x.fillStyle = col; x.font = f(700, 64, T.head); x.fillText(v, tx + 30, ty + 150); });
    // heat grid
    x.fillStyle = T.mut; x.font = f(600, 30, T.body); x.fillText("30-DAY HEAT MAP", 90, 1230);
    for (let i = 0; i < S.round.length; i++) { const col = i % 10, row = Math.floor(i / 10), v = i < S.round.day ? GB.dayVal(m, i) : null; x.fillStyle = i >= S.round.day || v == null ? T.emp : v >= 100 ? T.good : v <= 0 ? T.bad : T.part; roundRect(x, 90 + col * 92, 1260 + row * 92, 78, 78, 14); x.fill(); }
    // P&L line
    const cum = GB.cum(m), mx = Math.max(1, ...cum.map(Math.abs)), gx = 90, gy = 1640, gw = 900, gh = 150;
    x.fillStyle = T.mut; x.font = f(600, 30, T.body); x.fillText("EQUITY CURVE", 90, 1590);
    x.strokeStyle = T.emp; x.lineWidth = 3; x.beginPath(); x.moveTo(gx, gy + gh / 2); x.lineTo(gx + gw, gy + gh / 2); x.stroke();
    x.strokeStyle = GB.pnl(m) >= 0 ? T.good : T.bad; x.lineWidth = 8; x.lineJoin = "round"; x.beginPath();
    cum.forEach((v, i) => { const px = gx + (cum.length > 1 ? (i / (cum.length - 1)) * gw : 0), py = gy + gh / 2 - (v / mx) * (gh / 2); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke();
    x.fillStyle = T.mut; x.font = f(600, 30, T.body); x.fillText("KEPT", 90, 1860); x.textAlign = "right"; x.fillText(GB.serverName(), 990, 1860); x.textAlign = "left";
    return c.toDataURL("image/png");
  };
  function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  // Person popup: rules, stats, trades and photos.
  // Your profile: tap your picture anywhere. Change your photo, see your numbers for 30 days, this year or all time.
  GB.showMe = (range) => {
    const me = GB.me(); if (!me) return drawer.open();
    const R = range || "round", yr = String(new Date().getFullYear());
    const days = (me.days || []).filter((v) => v != null);
    const at = me.allTime || {}, Yd = (at.years || {})[yr] || { pnl: 0, record: { w: 0, l: 0, be: 0 }, rate: 0, perfect: 0, days: 0, rules: 0 };
    const rec = GB.rec(me);
    const d = R === "round"
      ? { pnl: GB.pnl(me), w: rec.w, l: rec.l, be: rec.be || 0, rate: GB.winRate(me), perfect: days.filter((v) => v === 100).length, rules: days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : 0, streak: GB.best(me), sub: `Round ${S.round.number} · day ${S.round.day} of ${S.round.length}` }
      : R === "year" ? { pnl: Yd.pnl, w: Yd.record.w, l: Yd.record.l, be: Yd.record.be, rate: Yd.rate, perfect: Yd.perfect, rules: Yd.rules, streak: null, sub: `${yr} so far` }
      : { pnl: at.pnl || 0, w: (at.record || {}).w || 0, l: (at.record || {}).l || 0, be: (at.record || {}).be || 0, rate: at.rate || 0, perfect: at.perfect || 0, rules: at.rules || 0, streak: at.bestStreak || 0, sub: at.since ? `Since ${new Date(at.since + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : "All time" };
    const tile = (l, v, s2) => `<div class="gb-mst"><span>${l}</span><b>${v}</b>${s2 ? `<small>${s2}</small>` : ""}</div>`;
    modal(`<div class="gb-me">
      <div class="gb-mehd"><label class="gb-meav" title="Change photo">${GB.avatar(me, 84)}<span class="gb-mecam" aria-hidden="true">📷</span><input type="file" accept="image/*" id="gbMeAv" hidden></label>
        <div><h3 class="gb-h">${esc(me.name)}${GB.flame(me)}</h3><span class="gb-mut gb-sm">Tap your photo to change it</span>${GB.badgeRow(me, true)}</div></div>
      <div class="gb-seg gb-merange" role="group" aria-label="Range">${[["round", "30 days"], ["year", "This year"], ["all", "All time"]].map(([k, l]) => `<button class="gb-sg ${R === k ? "on win" : ""}" data-r="${k}" aria-pressed="${R === k}">${l}</button>`).join("")}</div>
      <div class="gb-mepnl ${d.pnl < 0 ? "neg" : ""}"><span>P&L · ${esc(d.sub)}</span><b>${GB.money(d.pnl)}</b></div>
      <button class="gb-btn gb-wide" data-mehist style="margin:6px 0 10px">🗂 All my trades · edit any of them</button><div class="gb-megrid">${tile("W–L", `${d.w}–${d.l}`, `${d.rate}% win rate${d.be ? ` · ${d.be} BE` : ""}`)}${tile("Perfect days", d.perfect, `${d.rules}% avg rules`)}${tile("Trades", d.w + d.l + d.be)}${d.streak != null ? tile("Best streak", `${d.streak} 🔥`, "days in a row") : tile("Streak now", `${GB.streak(me)} 🔥`, "days in a row")}</div>
      <div class="gb-meact"><button class="gb-btn gb-ghost" id="gbMeCard">📸 P&L card</button><button class="gb-btn gb-ghost" id="gbMeSet">⚙️ Settings</button></div></div>`);
    document.querySelectorAll(".gb-merange [data-r]").forEach((b) => (b.onclick = () => GB.showMe(b.dataset.r)));
    document.querySelector("[data-mehist]").onclick = () => GB.tradeHistory();
    document.getElementById("gbMeCard").onclick = () => { if (GB.keptRound) { closeModal(); return GB.keptRound(me); } GB.showPnlCard(me); };
    document.getElementById("gbMeSet").onclick = () => { closeModal(); drawer.open(); };
    document.getElementById("gbMeAv").onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      const url = await GB.cropImage(f, { aspect: 1, round: true, out: 512, title: "Crop your profile photo" }); if (!url) return;
      try { me.avatar = GB.demo ? url : (await api("avatar", { image: url })).url; render(S); GB.showMe(R); GB.toast("Profile photo updated"); } catch (err) { GB.toast(err.message, true); }
    };
  };
  GB.showPerson = (id) => {
    if (GB.me() && String(id) === String(GB.me().id)) return GB.showMe();
    const m = GB.byId(id), ps = S.proofs.filter((p) => p.userId === id).sort((a, b) => b.at - a.at), tr = [...m.trades].sort((a, b) => b.at - a.at).slice(0, 6), mine = S.me === id;
    modal(`<div class="gb-drh" style="border:0">${GB.avatar(m, 64)}<div><h3 class="gb-h">${esc(m.name)}${GB.flame(m)}</h3><span class="gb-mut">${GB.streak(m)}-day streak · best ${GB.best(m)}</span>${GB.badgeRow(m, true)}</div></div>
      <div class="gb-grid2" style="grid-template-columns:repeat(4,minmax(0,1fr));margin:6px 0 4px">${[["Rules", GB.avg(m) + "%"], ["P&L", GB.money(GB.pnl(m))], ["W–L", GB.rec(m).w + "–" + GB.rec(m).l], ["Win rate", GB.winRate(m) + "%"]].map(([l, v]) => `<div class="gb-tr" style="display:block"><span class="gb-mut gb-sm">${l}</span><b style="display:block;font-size:20px">${v}</b></div>`).join("")}</div>
      <section class="gb-sec"><h4>Rules today · ${m.today.done.length}/${m.rules.length}</h4>${m.rules.map((r, k) => `<div class="gb-rule ${m.today.done.includes(k) ? "y" : ""}" style="cursor:default"><span class="gb-ck">✓</span>${esc(r)}</div>`).join("")}</section>
      ${tr.length ? `<section class="gb-sec"><h4>Recent trades</h4><div class="gb-trades">${tr.map((t) => `<div class="gb-tr ${t.result}"><span>${t.result === "win" ? "🟢" : t.result === "loss" ? "🔴" : "⚪"} ${esc(t.title)}${GB.gradeTag(t)} <span class="gb-mut gb-sm">· day ${t.day}</span></span><b>${esc(t.pnl || "")}</b><button data-tcard="${esc(t.id)}" aria-label="Make a card for this trade" title="Trade card">📸</button>${GB.me() && GB.me().id === m.id ? `<button data-edtrade="${esc(t.id)}" aria-label="Edit trade" title="Edit">✏️</button>` : ""}</div>`).join("")}</div></section>` : ""}
      ${ps.length ? `<section class="gb-sec"><h4>Proof</h4><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px">${ps.map((p) => `<img src="${esc(p.url)}" alt="${esc(p.caption)}" style="width:100%;border-radius:10px">`).join("")}</div></section>` : ""}
      <div class="gb-grid2" style="margin-top:16px"><button class="gb-btn" id="gbRcB">📱 Recap card</button><button class="gb-btn" id="gbPcB">💵 P&L card</button>${mine ? `<button class="gb-btn gb-ghost" id="gbEdB">Edit my profile</button>` : ""}</div>`);
    document.getElementById("gbRcB").onclick = () => GB.showRecap(m);
    document.getElementById("gbPcB").onclick = () => GB.showPnlCard(m);
    document.querySelectorAll("[data-tcard]").forEach((b) => (b.onclick = () => GB.showPnlCard(m, m.trades.find((t) => String(t.id) === b.dataset.tcard))));
    document.querySelectorAll("[data-edtrade]").forEach((b) => (b.onclick = () => GB.editTrade(b.dataset.edtrade)));
    const e = document.getElementById("gbEdB"); e && (e.onclick = () => { closeModal(); drawer.open(); });
  };
  // ---------- P&L card (1080x1350): big glowing number, green when up, red when down ----------
  GB.pnlCard = async (m, t) => {
    const T = GB.recapTheme, B = T.body || "Outfit", R = S.round;
    await Promise.all([document.fonts.load("400 200px Anton"), document.fonts.load(`700 40px ${B}`), document.fonts.load(`800 40px ${B}`)]).catch(() => {});
    const W = 1080, Ht = 1350, c = document.createElement("canvas"); c.width = W; c.height = Ht; const x = c.getContext("2d");
    const f = (w, s) => `${w} ${s}px ${B}, Outfit, Inter, sans-serif`, A = (s) => `400 ${s}px Anton, Impact, sans-serif`;
    const v = t ? t.pnlNum || 0 : GB.pnl(m);
    const res = t ? t.result : v > 0 ? "win" : v < 0 ? "loss" : "be";
    const bg = res === "win" ? "#16c172" : res === "loss" ? "#f0414d" : "#3a3a40", glow = res === "win" ? "22,193,114" : res === "loss" ? "240,65,77" : "90,90,96";
    // one full-bleed tile: no frame, made to post straight to IG
    x.save(); roundRect(x, 0, 0, W, Ht, 72); x.clip();
    x.fillStyle = bg; x.fillRect(0, 0, W, Ht);
    const P = 84;
    x.fillStyle = "rgba(255,255,255,.92)"; x.font = f(800, 34); x.fillText("✓ Kept", P, 118);
    x.fillStyle = "rgba(255,255,255,.75)"; x.font = f(600, 30); x.textAlign = "right"; x.fillText(t ? `Day ${t.day} of ${R.length}` : `Round ${R.number} · Day ${R.day} of ${R.length}`, W - P, 118); x.textAlign = "left";
    // person
    const ax = P + 62, ay = 270, ar = 62;
    x.save(); x.beginPath(); x.arc(ax, ay, ar, 0, Math.PI * 2); x.fillStyle = "rgba(0,0,0,.18)"; x.fill(); x.clip(); let ok = false;
    if (m.avatar) { try { const im = await new Promise((r2, j) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => r2(i); i.onerror = j; i.src = m.avatar; }); x.drawImage(im, ax - ar, ay - ar, ar * 2, ar * 2); ok = true; } catch (e) {} }
    if (!ok) { x.fillStyle = "#fff"; x.font = f(800, 60); x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(m.name[0].toUpperCase(), ax, ay + 3); x.textAlign = "left"; x.textBaseline = "alphabetic"; }
    x.restore(); x.strokeStyle = "#fff"; x.lineWidth = 5; x.beginPath(); x.arc(ax, ay, ar, 0, Math.PI * 2); x.stroke();
    x.fillStyle = "#fff"; let s = 62; x.font = f(800, s); while (x.measureText(m.name).width > 700 && s > 30) { s -= 4; x.font = f(800, s); } x.fillText(m.name, ax + 92, ay - 4);
    x.fillStyle = "rgba(255,255,255,.85)"; x.font = f(700, 32); x.fillText(`🔥 ${GB.streak(m)}-day streak`, ax + 92, ay + 42);
    // label + W/L pill
    const label = t ? (t.title || (res === "win" ? "Win" : "Loss")) : "P&L this round";
    x.fillStyle = "#fff"; let ls = 52; x.font = f(700, ls); while (x.measureText(label).width > W - P * 2 - 180 && ls > 26) { ls -= 2; x.font = f(700, ls); } x.fillText(label, P, 600);
    if (t) { const lw = x.measureText(label).width, pt = res === "win" ? "W" : res === "loss" ? "L" : "BE", pw = pt === "BE" ? 110 : 84; x.fillStyle = "#fff"; roundRect(x, P + lw + 24, 556, pw, 60, 30); x.fill(); x.fillStyle = bg; x.font = f(800, 36); x.textAlign = "center"; x.fillText(pt, P + lw + 24 + pw / 2, 599); x.textAlign = "left"; }
    // the big number in Anton
    const big = t && !t.pnlNum ? (res === "win" ? "WIN" : res === "loss" ? "LOSS" : "BREAKEVEN") : GB.money(v);
    let bs = 340; x.font = A(bs); while (x.measureText(big).width > W - P * 2 + 10 && bs > 90) { bs -= 8; x.font = A(bs); }
    x.fillStyle = "#fff"; x.fillText(big, P - 6, 630 + bs * 0.98);
    // bottom: stats + community
    const rc = GB.rec(m), wl = `${rc.w} ${rc.w === 1 ? "win" : "wins"} · ${rc.l} ${rc.l === 1 ? "loss" : "losses"} · ${GB.winRate(m)}% win rate`;
    x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(P, 1150, W - P * 2, 3);
    x.fillStyle = "#fff"; x.font = f(700, 38); x.fillText(t ? `Round P&L ${GB.money(GB.pnl(m))}` : wl, P, 1226);
    x.fillStyle = "rgba(255,255,255,.75)"; x.font = f(600, 30); x.fillText(t ? wl : GB.serverName(), P, 1280);
    if (t) { x.textAlign = "right"; x.fillText(GB.serverName(), W - P, 1280); x.textAlign = "left"; }
    x.restore();
    return c.toDataURL("image/png");
  };
  GB.showPnlCard = async (m, t) => {
    modal(`<h3 class="gb-h">${t ? "Trade card" : esc(m.name) + "'s P&L card"}</h3><p class="gb-mut">Green when you're up, red when you're down. Save it and post it.</p><div class="gb-rc" id="gbRc"><span class="gb-mut">Making your card…</span></div>`);
    try { const url = await GB.pnlCard(m, t); cardUI(url, t ? "Trade card" : m.name + " P&L card", `${m.name.replace(/[^\w-]/g, "")}-${t ? "trade" : "pnl"}.png`); }
    catch (e) { console.error(e); document.getElementById("gbRc").innerHTML = `<p class="gb-mut">Couldn't make the card. Try again.</p>`; }
  };
  // Save an image so it works on phones: share sheet first (has "Save Image"), then a real link, then a download.
  GB.saveImage = async (dataUrl, name) => {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    if (!GB.demo) {
      try {
        const r = await api("recap-image", { image: dataUrl });
        // Inside Discord: open the image in the phone's browser, where press-and-hold saves it. Never leave the Activity.
        const page = (r.full || location.origin + r.url).replace(/\/uploads\//, "/save?f=");
        if (GB.inDiscord) { const { sdk } = await getSdk(); await sdk.commands.openExternalLink({ url: page }); return; }
        if (window.open(page, "_blank")) return;
      } catch (e) { console.error("save image", e); if (GB.inDiscord) { GB.toast("Couldn't open the image. Try again.", true); return; } }
    }
    if (GB.inDiscord) return;
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  };
  function cardUI(url, alt, name) {
    document.getElementById("gbRc").innerHTML = `<img src="${url}" alt="${esc(alt)}"><button class="gb-btn gb-wide" id="gbSaveImg">Save image</button><p class="gb-mut gb-sm">${GB.inDiscord ? "Opens in your browser, then tap Save image." : 'On a phone, tap Save image, then choose "Save Image" or "Save to Photos".'}</p>`;
    document.getElementById("gbSaveImg").onclick = async () => { const b = document.getElementById("gbSaveImg"); b.textContent = "Opening…"; try { await GB.saveImage(url, name); } finally { b.textContent = "Save image"; } };
  }
  GB.showGroupRecap = async () => {
    if (!GB.groupRecap) return;
    modal(`<h3 class="gb-h">Crew recap card</h3><p class="gb-mut">Everyone on one card, story-sized. Post it to the group or your story.</p><div class="gb-rc" id="gbRc"><span class="gb-mut">Making the card…</span></div>`);
    try {
      const url = await GB.groupRecap();
      cardUI(url, "Crew recap card", `crew-recap-day-${S.round.day}.png`);
    } catch (e) { document.getElementById("gbRc").innerHTML = `<p class="gb-err">Couldn't make the card.</p>`; }
  };
  GB.showRecap = async (m) => {
    modal(`<h3 class="gb-h">${esc(m.name)}'s recap card</h3><p class="gb-mut">Story-sized (1080×1920). Save it and post it.</p><div class="gb-rc" id="gbRc"><span class="gb-mut">Making your card…</span></div>`);
    try {
      const url = await GB.recap(m);
      cardUI(url, m.name + " recap card", `${m.name.replace(/[^\w-]/g, "")}-recap.png`);
    } catch (e) { document.getElementById("gbRc").innerHTML = `<p class="gb-err">Couldn't make the card.</p>`; }
  };
})();
