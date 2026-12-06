// Kept: the pop-up that plays after you log a trade.
// Sequence: the ring draws and the check lands (or a red tick for a loss), a shockwave and a burst of sparks,
// then the frosted-glass P&L card flips up out of the ring, the number counts up, and the stats drop in.
// The card is drawn on a canvas, so "Save card" saves exactly what you see.
(() => {
  const GB = window.GB; if (!GB) return;
  const W = 946, H = 632, RAD = 52;
  const QR = new Image(); QR.src = "/kept-qr.png?v=1"; // scans to the Kept page
  const PRESETS = [
    { n: "Photo", c: ["#2ee88a", "#ffffff", "#ffffff"], b: "#1a1a1d", ink: "light", glow: 22, frost: 45, pho: 100 },
    { n: "Mint", c: ["#2ee88a", "#60a5fa", "#f9a8d4"], b: "#eef3f1", ink: "dark", glow: 80, frost: 35, pho: 0 },
    { n: "Sunset", c: ["#fb923c", "#f472b6", "#a78bfa"], b: "#f6efea", ink: "dark", glow: 80, frost: 35, pho: 0 },
    { n: "Ocean", c: ["#38bdf8", "#2dd4bf", "#818cf8"], b: "#ecf2f7", ink: "dark", glow: 80, frost: 35, pho: 0 },
    { n: "Lilac", c: ["#c084fc", "#f9a8d4", "#93c5fd"], b: "#f2eef7", ink: "dark", glow: 80, frost: 35, pho: 0 },
    { n: "Gold", c: ["#facc15", "#fb923c", "#fde68a"], b: "#f6f2e8", ink: "dark", glow: 80, frost: 35, pho: 0 },
    { n: "Mono", c: ["#d4d4d8", "#a1a1aa", "#e4e4e7"], b: "#f1f1f1", ink: "dark", glow: 80, frost: 35, pho: 0 },
    { n: "Night", c: ["#2ee88a", "#1b6bff", "#a855f7"], b: "#0c0c10", ink: "light", glow: 65, frost: 12, pho: 0 },
    { n: "Glass", c: ["#2ee88a", "#ffffff", "#ffffff"], b: "#1a1a1d", ink: "light", glow: 22, frost: 45, pho: 0 },
    { n: "Carbon", c: ["#3f3f46", "#27272a", "#52525b"], b: "#09090b", ink: "light", glow: 55, frost: 8, pho: 0 },
    { n: "Frost", c: ["#e0f2fe", "#f1f5f9", "#dbeafe"], b: "#f8fafc", ink: "dark", glow: 70, frost: 55, pho: 0 },
    { n: "Navy", c: ["#38bdf8", "#1e3a8a", "#22d3ee"], b: "#0b1224", ink: "light", glow: 40, frost: 18, pho: 0 },
  ];
  const KEY = "kept_style";
  const getStyle = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.c) return v; } catch (e) {} return { ...PRESETS[0] }; };
  const setStyle = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} };
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const esc = GB.esc || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]));
  const load = (src) => new Promise((r) => { if (!src) return r(null); const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

  // ---------- card renderer ----------
  function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  // Crop: where the photo or video sits in the card. x/y -1..1 (0 = centered), z = zoom 1..3.
  const frameKey = (k) => "kept_frame_" + k;
  const getFrame = (k) => { try { const f = JSON.parse(localStorage.getItem(frameKey(k))); if (f && f.z) return f; } catch (e) {} return { x: 0, y: k === "p" ? 0.24 : 0, z: 1 }; };
  const setFrame = (k, f) => { try { localStorage.setItem(frameKey(k), JSON.stringify(f)); } catch (e) {} };
  const cover = (iw, ih, cw, ch, f) => { const r = Math.max(cw / iw, ch / ih) * (f.z || 1), dw = iw * r, dh = ih * r; return [(cw - dw) * (1 + f.x) / 2, (ch - dh) * (1 + f.y) / 2, dw, dh]; };
  const slack = (iw, ih, f) => { const [, , dw, dh] = cover(iw, ih, W, H, f); return [(dw - W) / W, (dh - H) / H]; };
  function blurred(img, amt) {
    const r = Math.max(W / img.width, H / img.height), sw = W / r, sh = H / r;
    let c = document.createElement("canvas"); c.width = W; c.height = H; c.getContext("2d").drawImage(img, ...cover(img.width, img.height, W, H, getFrame("p")));
    const o = document.createElement("canvas"); o.width = W; o.height = H; const z = o.getContext("2d");
    if ("filter" in z) { z.filter = `blur(${amt * 2.2}px)`; if (z.filter !== "none") { z.drawImage(c, -20, -20, W + 40, H + 40); return o; } }
    let w = W, h = H; for (let i = 0; i < Math.max(1, Math.round(Math.log2(amt))); i++) { const n = document.createElement("canvas"); n.width = Math.max(2, w / 2); n.height = Math.max(2, h / 2); n.getContext("2d").drawImage(c, 0, 0, n.width, n.height); c = n; w = n.width; h = n.height; }
    return c;
  }
  // Background layer (slow part) is built once; text is drawn per frame on top.
  function background(st, photo, over) {
    const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"), dark = st.ink === "dark";
    x.save(); rr(x, 0, 0, W, H, RAD); x.clip(); if (!over) { x.fillStyle = st.b; x.fillRect(0, 0, W, H); }
    if (!over && st.pho > 0 && photo) { x.globalAlpha = st.pho / 100; x.drawImage(blurred(photo, 1 + st.frost / 7), 0, 0, W, H); x.globalAlpha = 1; }
    const g = st.glow / 100;
    [[-40, -60, 420, st.c[0]], [W + 30, H + 60, 420, st.c[1]], [W - 260, -80, 300, st.c[2]]].forEach(([bx, by, r, col], k) => { const gr = x.createRadialGradient(bx, by, 0, bx, by, r * 1.6); gr.addColorStop(0, hexA(col, g * (k === 2 ? 0.7 : 0.85))); gr.addColorStop(0.55, hexA(col, g * 0.35)); gr.addColorStop(1, hexA(col, 0)); x.fillStyle = gr; x.fillRect(0, 0, W, H); });
    const f = st.frost / 100; x.fillStyle = dark ? `rgba(255,255,255,${f * 0.55})` : `rgba(255,255,255,${f * 0.16})`; x.fillRect(0, 0, W, H);
    const sh = x.createLinearGradient(0, 0, W * 0.55, H); sh.addColorStop(0, `rgba(255,255,255,${0.18 + f * 0.3})`); sh.addColorStop(0.45, "rgba(255,255,255,.04)"); sh.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = sh; x.fillRect(0, 0, W, H);
    x.globalAlpha = 0.05; for (let i = 0; i < 5000; i++) { x.fillStyle = Math.random() < 0.5 ? "#000" : "#fff"; x.fillRect(Math.random() * W, Math.random() * H, 1.6, 1.6); } x.globalAlpha = 1;
    x.restore();
    rr(x, 1.5, 1.5, W - 3, H - 3, RAD - 1); x.lineWidth = 3; const rim = x.createLinearGradient(0, 0, W, H); rim.addColorStop(0, "rgba(255,255,255,.95)"); rim.addColorStop(0.5, "rgba(255,255,255,.35)"); rim.addColorStop(1, "rgba(255,255,255,.7)"); x.strokeStyle = rim; x.stroke();
    rr(x, 9, 9, W - 18, H - 18, RAD - 8); x.lineWidth = 1.5; x.strokeStyle = "rgba(255,255,255,.18)"; x.stroke();
    return c;
  }
  // Video background: the clip, softly blurred, under the same glass. The glass layer is cached per style.
  const ov = { k: null, c: null }; let vbC = null, smC = null;
  function videoBg(st, v) {
    const k = JSON.stringify(st); if (ov.k !== k) { ov.k = k; ov.c = background(st, null, true); }
    if (!vbC) { vbC = document.createElement("canvas"); vbC.width = W; vbC.height = H; smC = document.createElement("canvas"); }
    const x = vbC.getContext("2d"); x.clearRect(0, 0, W, H); x.save(); rr(x, 0, 0, W, H, RAD); x.clip(); x.fillStyle = st.b; x.fillRect(0, 0, W, H);
    if (v && v.videoWidth && st.pho > 0) {
      const d = 2 + st.frost / 9, sw = Math.max(16, Math.round(W / d)), sh = Math.max(10, Math.round(H / d)); if (smC.width !== sw) { smC.width = sw; smC.height = sh; }
      const z = smC.getContext("2d"); z.clearRect(0, 0, sw, sh); z.drawImage(v, ...cover(v.videoWidth, v.videoHeight, sw, sh, getFrame("v")));
      x.globalAlpha = st.pho / 100; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(smC, 0, 0, W, H); x.globalAlpha = 1;
      x.fillStyle = st.ink === "dark" ? "rgba(255,255,255,.28)" : "rgba(0,0,0,.3)"; x.fillRect(0, 0, W, H);
    }
    x.restore(); x.drawImage(ov.c, 0, 0); return vbC;
  }
  // A 5-second video of the card: the number counts up over the moving background.
  async function recordCard(st, d, avatar, v, onP) {
    const V = GB._vid; if (!V || !V.pickMime()) return null;
    // MP4 has no see-through corners, so the card floats on a soft, dark blur of the same clip.
    const OW = 2048, OH = 1440, CW = 1800, CH = Math.round((CW * H) / W), CX = (OW - CW) / 2, CY = (OH - CH) / 2;
    const off = document.createElement("canvas"); off.width = W; off.height = H;
    const sm = document.createElement("canvas"); sm.width = 48; sm.height = 34; const sz = sm.getContext("2d");
    try { v.currentTime = 0; v.play(); } catch (e) {}
    return V.record((x, t) => {
      const p = Math.min(1, t / 1.3), s = Math.max(0, Math.min(1, (t - 0.7) / 0.9));
      x.fillStyle = st.b; x.fillRect(0, 0, OW, OH);
      if (v.videoWidth) { sz.drawImage(v, ...cover(v.videoWidth, v.videoHeight, sm.width, sm.height, getFrame("v"))); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(sm, -40, -40, OW + 80, OH + 80); }
      x.fillStyle = "rgba(0,0,0,.42)"; x.fillRect(0, 0, OW, OH);
      paint(off, videoBg(st, v), st, d, avatar, p, s);
      x.save(); x.shadowColor = "rgba(0,0,0,.55)"; x.shadowBlur = 70; x.shadowOffsetY = 26; x.fillStyle = "#000"; rr(x, CX + 6, CY + 6, CW - 12, CH - 12, RAD * (CW / W)); x.fill(); x.restore();
      x.drawImage(off, CX, CY, CW, CH);
    }, OW, OH, onP, 16e6);
  }

  const vidOn = () => { try { return localStorage.getItem("kept_vid") === "1"; } catch (e) { return false; } };
  const setVidOn = (v) => { try { localStorage.setItem("kept_vid", v ? "1" : "0"); } catch (e) {} };
  function mark(x, ax, ay, ink, base) {
    x.save(); x.translate(ax, ay); x.scale(0.6, 0.6); x.lineCap = "round"; x.lineWidth = 11; x.strokeStyle = ink;
    x.globalAlpha = 0.22; x.beginPath(); x.arc(50, 50, 36, 0, 7); x.stroke(); x.globalAlpha = 1; x.beginPath(); x.arc(50, 50, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.84); x.stroke();
    x.fillStyle = base; x.beginPath(); x.arc(23, 22, 17, 0, 7); x.fill(); x.fillStyle = "#2ee88a"; x.beginPath(); x.arc(23, 22, 12.5, 0, 7); x.fill();
    x.strokeStyle = "#0b0b0c"; x.lineWidth = 3.8; x.lineJoin = "round"; x.beginPath(); x.moveTo(17.5, 22.3); x.lineTo(21.5, 26.3); x.lineTo(28.9, 18.5); x.stroke(); x.restore();
  }
  // p: 0..1 how far the count-up is; s: 0..1 how far the stats have dropped in.
  function paint(cv, bg, st, d, avatar, p = 1, s = 1) {
    const x = cv.getContext("2d"), dark = st.ink === "dark", ink = dark ? "#0b0b0c" : "#ffffff", sub = dark ? "rgba(11,11,12,.55)" : "rgba(255,255,255,.66)";
    x.clearRect(0, 0, W, H); x.drawImage(bg, 0, 0);
    mark(x, 48, 48, ink, st.b); x.fillStyle = ink; x.font = "600 36px Poppins"; x.textBaseline = "middle"; x.fillText("Kept", 112, 80);
    { const kx = 112 + x.measureText("Kept").width + 20; x.fillStyle = sub; x.fillRect(kx, 62, 2, 36); x.font = "500 22px Poppins"; x.fillText("Day trading journal", kx + 20, 81); }
    x.font = "500 24px Poppins"; x.fillStyle = sub; x.textAlign = "right"; x.fillText(d.top, W - 56, 80); x.textAlign = "left"; x.textBaseline = "alphabetic";
    x.fillText(d.title, 56, 182);
    const val = d.num == null ? d.pnl : GB.money(Math.round(d.num * (1 - Math.pow(1 - p, 3))));
    x.fillStyle = d.result === "loss" && !dark ? "#ffd1d6" : ink; let fs = 120; x.font = `600 ${fs}px Poppins`; while (x.measureText(d.pnl).width > 600 && fs > 60) { fs -= 6; x.font = `600 ${fs}px Poppins`; }
    if ("letterSpacing" in x) x.letterSpacing = "-4px"; x.fillText(val, 50, 300); if ("letterSpacing" in x) x.letterSpacing = "0px";
    if (d.accounts) { const t = `Accounts: ${d.accounts}`; x.font = "600 22px Poppins"; const w = x.measureText(t).width + 32; rr(x, 56, 330, w, 42, 21); x.fillStyle = dark ? "rgba(0,0,0,.08)" : "rgba(255,255,255,.14)"; x.fill(); x.fillStyle = ink; x.fillText(t, 72, 359); }
    if (d.badge) { x.font = "600 24px Poppins"; const w = x.measureText(d.badge).width + 40, col = d.result === "loss" ? "#ff4d5e" : d.result === "be" ? "#a1a1aa" : "#2ee88a";
      rr(x, W - 56 - w, 226, w, 50, 25); x.fillStyle = dark ? hexA(col, 0.25) : "rgba(0,0,0,.42)"; x.fill(); x.fillStyle = dark && d.result === "win" ? "#0f8a4f" : col; x.fillText(d.badge, W - 56 - w + 20, 260); }
    if (QR.complete && QR.naturalWidth) { const q = 150, qx = W - 56 - q, qy = 296; x.save(); x.shadowColor = "rgba(0,0,0,.25)"; x.shadowBlur = 18; x.shadowOffsetY = 6; x.drawImage(QR, qx, qy, q, q); x.restore(); }
    d.stats.forEach(([v, l], k) => { const t = Math.max(0, Math.min(1, s * 3 - k)), e = 1 - Math.pow(1 - t, 3); x.globalAlpha = e; const ax = 56 + k * 150, dy = (1 - e) * 24;
      x.fillStyle = ink; x.font = "600 38px Poppins"; x.fillText(v, ax, H - 90 + dy); x.fillStyle = sub; x.font = "500 22px Poppins"; x.fillText(l, ax, H - 56 + dy); });
    x.globalAlpha = s; x.font = "600 26px Poppins"; const hw = x.measureText(d.handle).width; x.fillStyle = ink; x.fillText(d.handle, W - 56 - hw, H - 66);
    if (avatar) { const cx = W - 56 - hw - 34, cy = H - 75, m = Math.min(avatar.width, avatar.height); x.save(); x.beginPath(); x.arc(cx, cy, 26, 0, 7); x.clip(); x.drawImage(avatar, (avatar.width - m) / 2, (avatar.height - m) / 2, m, m, cx - 26, cy - 26, 52, 52); x.restore(); }
    else { const cx = W - 56 - hw - 34, cy = H - 75; x.fillStyle = dark ? "rgba(0,0,0,.12)" : "rgba(255,255,255,.2)"; x.beginPath(); x.arc(cx, cy, 26, 0, 7); x.fill(); x.fillStyle = ink; x.font = "700 24px Poppins"; x.textAlign = "center"; x.fillText((d.handle.replace("@", "")[0] || "?").toUpperCase(), cx, cy + 9); x.textAlign = "left"; }
    x.globalAlpha = 1;
  }
  // Which trades a card covers: one trade, today, this week (from Monday), this month, or the whole round.
  const RANGES = { day: "Today", week: "Week", month: "Month", round: "Round" };
  const startOf = (k) => { const d = new Date(); d.setHours(0, 0, 0, 0); if (k === "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); if (k === "month") d.setDate(1); return d.getTime(); };
  const one = (t) => (t.pnlOne != null ? t.pnlOne : t.pnlNum != null ? t.pnlNum / (t.accounts || 1) : null);
  const fmtD = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  function details(m, t) {
    const S = GB.state(), handle = "@" + String(m.name || "").replace(/^@/, "").toLowerCase().replace(/\s+/g, "");
    const range = t && (t.range || (t.summary ? "round" : null));
    if (range) {
      const from = range === "round" ? 0 : startOf(range), list = (m.trades || []).filter((x) => range === "round" || (x.at || 0) >= from);
      const accs = list.map((x) => x.accounts || 1), common = accs.length ? accs.sort((a, b) => accs.filter((v) => v === b).length - accs.filter((v) => v === a).length)[0] : m.accounts || 1;
      const acc = t.accounts || common, v = Math.round(t.accounts ? list.reduce((a, x) => a + (one(x) || 0), 0) * acc : list.reduce((a, x) => a + (x.pnlNum || 0), 0));
      const w = list.filter((x) => x.result === "win").length, l = list.filter((x) => x.result === "loss").length, best = list.reduce((b, x) => Math.max(b, x.pnlNum || 0), 0);
      const now = new Date(), wk = new Date(startOf("week"));
      const top = range === "day" ? now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : range === "week" ? `${fmtD(wk)} – ${fmtD(new Date(wk.getTime() + 6 * 864e5))}` : range === "month" ? now.toLocaleDateString("en-US", { month: "long", year: "numeric" }) : `Round ${S.round.number} · Day ${S.round.day}`;
      const title = range === "day" ? "Today's P&L" : range === "week" ? "This week's P&L" : range === "month" ? now.toLocaleDateString("en-US", { month: "long" }) + " P&L" : "P&L this round";
      return { result: v < 0 ? "loss" : "win", num: v, pnl: GB.money(v), title, top, badge: `${w}W · ${l}L`, handle, accounts: acc, range,
        stats: [[(w + l ? Math.round((w / (w + l)) * 100) : 0) + "%", "Win rate"], [String(list.length), list.length === 1 ? "Trade" : "Trades"], [best > 0 ? GB.money(best) : "—", "Best trade"]] };
    }
    const num = t.pnlNum, res = t.result || "win";
    const badge = t.rr ? `${res === "loss" ? "▼" : "▲"} ${t.rr}` : res === "win" ? "▲ Win" : res === "loss" ? "▼ Loss" : "• Break-even";
    return { result: res, num: typeof num === "number" ? num : null, pnl: typeof num === "number" ? GB.money(num) : t.pnl || (res === "be" ? "$0" : "—"), title: t.title || "Trade", top: `Round ${S.round.number} · Day ${S.round.day}`, badge, handle, accounts: t.accounts || 1,
      stats: [[GB.winRate(m) + "%", "Win rate"], [`${m.today.done.length}/${m.rules.length || 0}`, "Rules"], ["🔥 " + GB.streak(m), "Streak"]] };
  }


  // ---------- the pop-up ----------
  const css = `
.kr{position:fixed;inset:0;z-index:400;display:grid;place-items:center;padding:16px;font-family:Poppins,Outfit,system-ui,sans-serif;color:#fff}
.kr .bk{position:absolute;inset:0;background:radial-gradient(60% 60% at 50% 45%,rgba(var(--rc),.18),rgba(0,0,0,.92) 70%);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);opacity:0;transition:opacity .35s}
.kr.on .bk{opacity:1}
.kr .fx{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.kr .ring{position:absolute;left:50%;top:44%;width:180px;height:180px;margin:-90px 0 0 -90px;pointer-events:none}
.kr .ring circle.p{stroke-dasharray:440;stroke-dashoffset:440;animation:krDraw .7s .15s cubic-bezier(.65,0,.35,1) forwards}
.kr .ring .ck{stroke-dasharray:90;stroke-dashoffset:90;animation:krDraw .32s .78s cubic-bezier(.3,1.6,.5,1) forwards}
.kr .ring .dot{transform-origin:90px 90px;transform:scale(0);animation:krPop .35s .72s cubic-bezier(.3,1.8,.5,1) forwards}
.kr .ring.out{animation:krOut .5s cubic-bezier(.7,0,.3,1) forwards}
.kr .wave{position:absolute;left:50%;top:44%;width:180px;height:180px;margin:-90px 0 0 -90px;border-radius:50%;border:3px solid rgb(var(--rc));opacity:0;pointer-events:none}
.kr.boom .wave{animation:krWave .9s cubic-bezier(.2,.8,.3,1) forwards}.kr.boom .wave.w2{animation-delay:.12s}
.kr .st{position:relative;width:min(560px,100%);perspective:1400px;opacity:0}
.kr.card .st{opacity:1}
.kr .cw{transform-origin:50% 100%;transform:translateY(140px) rotateX(75deg) scale(.6);filter:blur(6px);transition:transform 1s cubic-bezier(.16,1.3,.3,1),filter .6s}
.kr.card .cw{transform:none;filter:none}
.kr canvas.krc{display:block;width:100%;height:auto;filter:drop-shadow(0 40px 60px rgba(0,0,0,.55)) drop-shadow(0 0 50px rgba(var(--rc),.25))}
.kr .shine{position:absolute;inset:0;border-radius:6%;overflow:hidden;pointer-events:none}
.kr .shine:before{content:"";position:absolute;top:-20%;bottom:-20%;width:35%;left:-60%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-18deg)}
.kr.card .shine:before{animation:krShine 1.1s .55s ease-in-out}
.kr .hd{text-align:center;margin:0 0 14px;opacity:0;transform:translateY(-10px);transition:all .5s .2s}
.kr.card .hd{opacity:1;transform:none}
.kr .hd b{display:block;font:700 clamp(22px,4vw,30px)/1.1 Poppins,sans-serif;letter-spacing:-.02em}.kr .hd span{color:#a1a1aa;font-size:14px}
.kr .ctl{margin-top:16px;display:grid;gap:12px;opacity:0;transform:translateY(12px);transition:all .5s 1.1s}
.kr.card .ctl{opacity:1;transform:none}
.kr .sw{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.kr .sw button{width:38px;height:38px;border-radius:12px;border:2px solid rgba(255,255,255,.15);cursor:pointer;padding:0}
.kr .sw button[aria-pressed=true]{border-color:#fff;transform:scale(1.08)}
.kr .sw label{width:38px;height:38px;border-radius:12px;border:2px dashed rgba(255,255,255,.35);display:grid;place-items:center;cursor:pointer;position:relative;overflow:hidden;font-size:18px}
.kr .sw input{position:absolute;inset:0;opacity:0;cursor:pointer}
.kr .bt{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.kr .bt button{min-height:46px;padding:0 18px;white-space:nowrap;border-radius:999px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#fff;font:600 15px Poppins,sans-serif;cursor:pointer}
.kr .bt .pri{background:#2ee88a;border-color:#2ee88a;color:#03140a}
.kr .skip{position:absolute;top:14px;right:14px;min-height:40px;padding:0 14px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15);color:#d4d4d8;font:600 13px Poppins,sans-serif;cursor:pointer}
@keyframes krDraw{to{stroke-dashoffset:0}}@keyframes krPop{to{transform:scale(1)}}
@keyframes krOut{to{transform:scale(2.2);opacity:0}}
@keyframes krWave{0%{opacity:.9;transform:scale(.9)}100%{opacity:0;transform:scale(4.5)}}
@keyframes krShine{from{left:-60%}to{left:130%}}
@media (prefers-reduced-motion:reduce){.kr *{animation:none!important;transition:none!important}.kr .ring{display:none}.kr .st,.kr .hd,.kr .ctl{opacity:1;transform:none}.kr .cw{transform:none;filter:none}}`;
  let styled = false;
  GB._kept = { getFrame, setFrame, slack, details, background, videoBg, recordCard, vidOn, setVidOn, paint, getStyle, setStyle, PRESETS, W, H, load, RANGES, css: () => css };

  // Tap your P&L card: the same show, with your round totals.
  GB.keptRound = (m = GB.me()) => m && (GB.openLog && m === GB.me() ? GB.openLog({ card: true }) : GB.keptPop({ summary: true }, m));
  GB.keptPop = async (t, m = GB.me()) => {
    if (!m || !t) return;
    if (!styled) { const s = document.createElement("style"); s.textContent = css; document.head.append(s); styled = true; }
    document.querySelector(".kr")?.remove();
    try { await Promise.all([document.fonts.load("600 60px Poppins"), document.fonts.load("500 22px Poppins")]); } catch (e) {}
    const d = details(m, t), res = t.result === "be" ? "be" : d.result, rc = res === "loss" ? "255,77,94" : res === "be" ? "161,161,170" : "46,232,138";
    let st = getStyle();
    const mine = GB.me() && GB.me().id === m.id, [photo, avatar] = await Promise.all([load((mine && GB.keptBg && GB.keptBg()) || m.cardBg || m.avatar), load(m.avatar)]);
    const vid = t.video && m.cardVid && GB._vid ? await GB._vid.loadVid(m.cardVid) : null; if (vid) try { vid.play(); } catch (e) {}
    let bg = vid ? videoBg(st, vid) : background(st, photo);
    const el = document.createElement("div"); el.className = "kr"; el.style.setProperty("--rc", rc); el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Trade logged");
    const head = (t.summary || t.range) ? [t.summary ? (d.num >= 0 ? "Your round so far." : "Round's not over.") : d.title + ".", `${d.badge} · ${d.stats[0][0]} win rate`] : t.preview ? ["Looking good.", "This is your card."] : res === "win" ? ["Win locked in.", "Posted to your wins channel."] : res === "loss" ? ["Loss taken clean.", "Rules first. Posted to your losses channel."] : ["Break-even. Logged.", "Capital kept."];
    el.innerHTML = `<div class="bk"></div><canvas class="fx"></canvas><div class="wave"></div><div class="wave w2"></div>
<svg class="ring" viewBox="0 0 180 180" aria-hidden="true"><circle cx="90" cy="90" r="70" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="14"/><circle class="p" cx="90" cy="90" r="70" fill="none" stroke="rgb(${rc})" stroke-width="14" stroke-linecap="round" transform="rotate(-90 90 90)"/><g class="dot"><circle cx="90" cy="90" r="40" fill="rgb(${rc})"/></g>${res === "loss" ? `<path class="ck" d="M74 74l32 32M106 74l-32 32" fill="none" stroke="#0b0b0c" stroke-width="9" stroke-linecap="round"/>` : res === "be" ? `<path class="ck" d="M72 90h36" fill="none" stroke="#0b0b0c" stroke-width="9" stroke-linecap="round"/>` : `<path class="ck" d="M72 91l13 13 25-27" fill="none" stroke="#0b0b0c" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`}</svg>
<div class="st"><div class="hd"><b>${head[0]}</b><span>${esc(head[1])}</span></div><div class="cw"><canvas class="krc" width="${W}" height="${H}" aria-label="Your P&L card"></canvas><div class="shine"></div></div>
<div class="ctl"><div class="sw">${PRESETS.map((p, i) => `<button data-i="${i}" title="${p.n}" aria-label="${p.n} colors" aria-pressed="${p.n === st.n}" style="background:${p.pho ? `url(${esc(m.cardBg || m.avatar || "")}) 50% 50%/cover,#333` : `radial-gradient(circle at 15% 10%,${p.c[0]},transparent 65%),radial-gradient(circle at 90% 100%,${p.c[1]},transparent 65%),${p.b}`}"></button>`).join("")}<label title="Pick your own color" aria-label="Pick your own color">🎨<input type="color" value="${st.c[0]}"></label></div>
<div class="bt"><button class="pri" data-k="save">${vid && GB._vid.pickMime() ? "Save video" : "Save card"}</button>${t.summary || t.range ? `<button data-k="more">Edit card</button>` : ""}<button data-k="done">Done</button></div></div></div>
<button class="skip" data-k="done">Close</button>`;
    document.body.append(el);
    const cv = el.querySelector("canvas.krc"), fx = el.querySelector("canvas.fx"), ring = el.querySelector(".ring");
    let alive = true; const close = () => { alive = false; el.style.transition = "opacity .25s"; el.style.opacity = "0"; setTimeout(() => el.remove(), 260); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); }; document.addEventListener("keydown", onKey);
    paint(cv, bg, st, d, avatar, calm ? 1 : 0, calm ? 1 : 0);
    requestAnimationFrame(() => el.classList.add("on"));

    // sparks
    const sparks = () => {
      const r = el.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); fx.width = r.width * dpr; fx.height = r.height * dpr; const g = fx.getContext("2d"); g.scale(dpr, dpr);
      const cx = r.width / 2, cy = r.height * 0.44, cols = res === "win" ? ["#2ee88a", "#ffffff", "#a7f3d0", "#facc15"] : res === "loss" ? ["#ff4d5e", "#ffffff", "#fda4af"] : ["#e4e4e7", "#a1a1aa"];
      const n = res === "win" ? 150 : 60, P = Array.from({ length: n }, () => { const a = Math.random() * Math.PI * 2, v = (res === "win" ? 6 : 3.5) + Math.random() * (res === "win" ? 10 : 5); return { x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, s: 2 + Math.random() * 4, c: cols[(Math.random() * cols.length) | 0], life: 1, rot: Math.random() * 6, streak: Math.random() < 0.4 }; });
      const step = () => { if (!alive) return; g.clearRect(0, 0, r.width, r.height); let any = false;
        P.forEach((p) => { if (p.life <= 0) return; any = true; p.x += p.vx; p.y += p.vy; p.vx *= 0.96; p.vy = p.vy * 0.96 + 0.22; p.life -= 0.012; p.rot += 0.2;
          g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.c; g.strokeStyle = p.c;
          if (p.streak) { g.lineWidth = p.s * 0.6; g.lineCap = "round"; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 2.4, p.y - p.vy * 2.4); g.stroke(); }
          else { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.s / 2, -p.s, p.s, p.s * 2); g.restore(); } });
        g.globalAlpha = 1; if (any) requestAnimationFrame(step); };
      step();
    };
    // count-up + stats
    const countUp = () => { const t0 = performance.now(), dur = 1300; const step = (now) => { if (!alive) return; const p = Math.min(1, (now - t0) / dur), s = Math.max(0, Math.min(1, (now - t0 - 700) / 900)); if (vid) bg = videoBg(st, vid); paint(cv, bg, st, d, avatar, p, s); if (p < 1 || s < 1) requestAnimationFrame(step); else if (vid) loop(); }; requestAnimationFrame(step); };
    const loop = () => { if (!alive || !vid) return; bg = videoBg(st, vid); paint(cv, bg, st, d, avatar, 1, 1); requestAnimationFrame(loop); };

    if (calm) { el.classList.add("card"); if (vid) loop(); }
    else {
      setTimeout(() => { if (!alive) return; el.classList.add("boom"); sparks(); if (navigator.vibrate) try { navigator.vibrate(res === "win" ? [20, 40, 30] : 25); } catch (e) {} }, 1050);
      setTimeout(() => { if (!alive) return; ring.classList.add("out"); el.classList.add("card"); countUp(); }, 1250);
    }

    const redraw = () => { bg = vid ? videoBg(st, vid) : background(st, photo); paint(cv, bg, st, d, avatar, 1, 1); };
    el.querySelector(".sw").addEventListener("click", (e) => { const b = e.target.closest("button[data-i]"); if (!b) return; st = { ...PRESETS[+b.dataset.i] }; setStyle(st); el.querySelectorAll(".sw button").forEach((x) => x.setAttribute("aria-pressed", x === b)); redraw(); });
    el.querySelector(".sw input").addEventListener("input", (e) => { const c = e.target.value; st = { ...st, n: "Custom", c: [c, st.c[1] === "#ffffff" ? c : st.c[1], st.c[2]], glow: Math.max(st.glow, 60) }; setStyle(st); el.querySelectorAll(".sw button").forEach((x) => x.setAttribute("aria-pressed", "false")); redraw(); });
    el.addEventListener("click", async (e) => {
      const k = e.target.closest("[data-k]")?.dataset.k; if (!k) { if (e.target.classList.contains("bk")) close(); return; }
      if (k === "done") return close();
      if (k === "more") { close(); return GB.openLog ? GB.openLog({ card: true, range: t.range, accounts: t.accounts }) : GB.showPnlCard && GB.showPnlCard(m); }
      if (k === "save" && vid && GB._vid.pickMime()) { const b = e.target.closest("button"); b.disabled = true; try { const blob = await recordCard(st, d, avatar, vid, (p) => (b.textContent = `Recording… ${Math.round(p * 100)}%`)); b.textContent = "Opening…"; if (blob) await GB._vid.saveBlob(blob, `kept-${(d.title || "pnl").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${blob.type.includes("mp4") ? "mp4" : "webm"}`); } catch (err) { GB.toast("Couldn't save the video. Try again.", true); } finally { b.disabled = false; b.textContent = "Save video"; } return; }
      if (k === "save") { const b = e.target.closest("button"); b.textContent = "Opening…"; paint(cv, bg, st, d, avatar, 1, 1); try { await GB.saveImage(cv.toDataURL("image/png"), `kept-${(d.title || "trade").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`); } finally { b.textContent = "Save card"; } }
    });
  };
})();
