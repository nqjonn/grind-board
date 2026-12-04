// Grind Board P&L card styles: Classic (the green/red tile), your own photo, and animated styles that save as a video.
(() => {
  const GB = window.GB;
  if (!GB) return;
  const W = 1080, H = 1350, LOOP = 4; // every animation repeats cleanly every 4 seconds
  const TAU = Math.PI * 2;
  const esc = GB.esc;
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

  // ---------- helpers ----------
  const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rr = (x, a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
  const ease = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 4);
  const imgCache = {};
  const loadImg = (src) => src ? (imgCache[src] ||= new Promise((res) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; })) : Promise.resolve(null);
  const fontsReady = () => Promise.all(["400 200px Anton", "700 40px Outfit", "800 40px Outfit", "600 30px Outfit"].map((f) => document.fonts.load(f))).catch(() => {});
  const F = (w, s) => `${w} ${s}px Outfit, Inter, sans-serif`, A = (s) => `400 ${s}px Anton, Impact, sans-serif`;

  // ---------- animated backgrounds (each loops every 4s) ----------
  // C = { col, rgb, up } ; t = seconds
  const mk = (n, seed, f) => { const r = seeded(seed); return Array.from({ length: n }, () => f(r)); };
  const FX = {
    candles: { name: "Candles", init: (C) => { const r = seeded(11); const N = 48; const f = (i) => 60 * Math.sin((TAU * i * 2) / N) + 22 * Math.sin((TAU * i * 5) / N) + (C.up ? 1 : -1) * 18 * Math.sin((TAU * i) / N); const cs = []; for (let i = 0; i < N; i++) { const o = f(i), c = f(i + 1) + (r() - 0.5) * 8; cs.push({ o, c, h: Math.max(o, c) + 3 + r() * 6, l: Math.min(o, c) - 3 - r() * 6 }); } const lo = Math.min(...cs.map((k) => k.l)), hi = Math.max(...cs.map((k) => k.h)); return { cs, lo, hi }; },
      draw: (x, t, C, s) => { x.fillStyle = "#07090c"; x.fillRect(0, 0, W, H); x.strokeStyle = "rgba(255,255,255,.05)"; x.lineWidth = 2; for (let i = 0; i < W; i += 90) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); } for (let j = 0; j < H; j += 90) { x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
        const cw = 45, N = s.cs.length, span = N * cw, off = (t / LOOP) * span; const y = (v) => 330 + (1 - (v - s.lo) / (s.hi - s.lo)) * 420;
        for (let rep = 0; rep < 2; rep++) s.cs.forEach((k, i) => { const cx = i * cw - off + rep * span + cw / 2; if (cx < -cw || cx > W + cw) return; const g = k.c >= k.o; x.strokeStyle = x.fillStyle = g ? "rgba(46,232,138,.8)" : "rgba(255,77,94,.8)"; x.lineWidth = 3; x.beginPath(); x.moveTo(cx, y(k.h)); x.lineTo(cx, y(k.l)); x.stroke(); x.fillRect(cx - cw * 0.32, y(Math.max(k.o, k.c)), cw * 0.64, Math.max(4, Math.abs(y(k.o) - y(k.c)))); }); } },
    money: { name: "Money rain", init: () => ({ p: mk(46, 21, (r) => ({ x: r() * W, ph: r(), k: [1, 2][Math.floor(r() * 2)], s: 40 + r() * 70, rot: r() * TAU, rs: (r() - 0.5) * 2, a: 0.35 + r() * 0.6 })) }),
      draw: (x, t, C, s) => { x.fillStyle = "#050806"; x.fillRect(0, 0, W, H); for (const q of s.p) { const y = ((q.ph + (t / LOOP) * q.k) % 1) * (H + 240) - 120; x.save(); x.translate(q.x, y); x.rotate(q.rot + Math.sin((t / LOOP) * TAU) * q.rs); x.globalAlpha = q.a; x.font = A(q.s); x.fillStyle = C.col; x.shadowColor = C.col; x.shadowBlur = 20; x.textAlign = "center"; x.fillText("$", 0, 0); x.restore(); } } },
    embers: { name: "Embers", init: () => ({ p: mk(90, 31, (r) => ({ x: r() * W, ph: r(), k: [1, 2][Math.floor(r() * 2)], r: 2 + r() * 6, w: 10 + r() * 40, m: 1 + Math.floor(r() * 2) })) }),
      draw: (x, t, C, s) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#030303"); g.addColorStop(1, `rgba(${C.rgb},.22)`); x.fillStyle = "#000"; x.fillRect(0, 0, W, H); x.fillStyle = g; x.fillRect(0, 0, W, H);
        for (const q of s.p) { const pr = (q.ph + (t / LOOP) * q.k) % 1, y = H + 40 - pr * (H + 120), xx = q.x + Math.sin((t / LOOP) * TAU * q.m + q.ph * 9) * q.w; x.globalAlpha = Math.sin(pr * Math.PI) * 0.9; x.fillStyle = C.col; x.shadowColor = C.col; x.shadowBlur = 24; x.beginPath(); x.arc(xx, y, q.r, 0, TAU); x.fill(); } x.globalAlpha = 1; x.shadowBlur = 0; } },
    matrix: { name: "Ticker rain", init: () => { const r = seeded(41); return { cols: Array.from({ length: 22 }, (_, i) => ({ x: 24 + i * 49, ph: r(), k: [1, 2][Math.floor(r() * 2)], ch: Array.from({ length: 16 }, () => "0123456789+-$.▲▼"[Math.floor(r() * 16)]) })) }; },
      draw: (x, t, C, s) => { x.fillStyle = "#020403"; x.fillRect(0, 0, W, H); x.font = "700 34px Consolas, monospace"; x.textAlign = "center"; for (const c of s.cols) { const head = ((c.ph + (t / LOOP) * c.k) % 1) * (H + 700) - 100; c.ch.forEach((ch, j) => { const y = head - j * 44; if (y < -40 || y > H + 40) return; x.globalAlpha = j === 0 ? 1 : Math.max(0, 0.75 - j * 0.05); x.fillStyle = j === 0 ? "#fff" : C.col; x.fillText(ch, c.x, y); }); } x.globalAlpha = 1; } },
    pulse: { name: "Pulse", init: () => ({}),
      draw: (x, t, C) => { x.fillStyle = "#000"; x.fillRect(0, 0, W, H); const ph = (t / LOOP) * TAU, cx = W / 2, cy = 470; const g = x.createRadialGradient(cx, cy, 0, cx, cy, 520 + 60 * Math.sin(ph * 2)); g.addColorStop(0, `rgba(${C.rgb},.55)`); g.addColorStop(1, `rgba(${C.rgb},0)`); x.fillStyle = g; x.fillRect(0, 0, W, H);
        for (let i = 0; i < 4; i++) { const p = ((t / LOOP) * 2 + i / 4) % 1; x.strokeStyle = `rgba(${C.rgb},${(1 - p) * 0.8})`; x.lineWidth = 6; x.beginPath(); x.arc(cx, cy, 60 + p * 760, 0, TAU); x.stroke(); } } },
    synth: { name: "Neon grid", init: () => ({}),
      draw: (x, t, C) => { const hz = 560; const sky = x.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, "#030308"); sky.addColorStop(1, `rgba(${C.rgb},.35)`); x.fillStyle = "#000"; x.fillRect(0, 0, W, H); x.fillStyle = sky; x.fillRect(0, 0, W, hz);
        x.save(); x.beginPath(); x.arc(W / 2, hz, 230, Math.PI, TAU); x.clip(); const sg = x.createLinearGradient(0, hz - 230, 0, hz); sg.addColorStop(0, "#fff"); sg.addColorStop(1, C.col); x.fillStyle = sg; x.fillRect(0, 0, W, hz); x.fillStyle = "#000"; for (let i = 0; i < 6; i++) x.fillRect(0, hz - 30 - i * 32, W, 6 + i * 1.5); x.restore();
        x.strokeStyle = C.col; x.shadowColor = C.col; x.shadowBlur = 16; x.lineWidth = 3; for (let i = -12; i <= 12; i++) { x.beginPath(); x.moveTo(W / 2 + i * 18, hz); x.lineTo(W / 2 + i * 260, H); x.stroke(); }
        for (let i = 0; i < 14; i++) { const p = ((i + (t / LOOP) * 2) % 14) / 14, y = hz + (H - hz) * p * p; x.globalAlpha = p; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); } x.globalAlpha = 1; x.shadowBlur = 0; } },
    warp: { name: "Warp speed", init: () => ({ p: mk(220, 51, (r) => ({ a: r() * TAU, ph: r(), k: [1, 2][Math.floor(r() * 2)] })) }),
      draw: (x, t, C, s) => { x.fillStyle = "#000"; x.fillRect(0, 0, W, H); const cx = W / 2, cy = 480; x.lineCap = "round"; for (const q of s.p) { const z = (q.ph + (t / LOOP) * q.k) % 1, z0 = Math.max(0, z - 0.06); const r1 = z * z * 1100, r0 = z0 * z0 * 1100; x.strokeStyle = z > 0.7 ? "#fff" : C.col; x.globalAlpha = Math.min(1, z * 1.6); x.lineWidth = 1 + z * 6; x.beginPath(); x.moveTo(cx + Math.cos(q.a) * r0, cy + Math.sin(q.a) * r0); x.lineTo(cx + Math.cos(q.a) * r1, cy + Math.sin(q.a) * r1); x.stroke(); } x.globalAlpha = 1; } },
    rays: { name: "Spotlight", init: () => ({}),
      draw: (x, t, C) => { x.fillStyle = "#000"; x.fillRect(0, 0, W, H); const cx = W / 2, cy = 470, n = 16, rot = (t / LOOP) * (TAU / n) * 2; for (let i = 0; i < n; i++) { const a = rot + (i * TAU) / n; x.fillStyle = `rgba(${C.rgb},${i % 2 ? 0.05 : 0.16})`; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, 1600, a, a + TAU / n); x.closePath(); x.fill(); }
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, 420); g.addColorStop(0, `rgba(${C.rgb},.5)`); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H); } },
    waves: { name: "Flow", init: () => ({}),
      draw: (x, t, C) => { x.fillStyle = "#020304"; x.fillRect(0, 0, W, H); const ph = (t / LOOP) * TAU; for (let i = 0; i < 14; i++) { x.strokeStyle = i % 3 === 0 ? "#fff" : C.col; x.globalAlpha = 0.15 + (i % 4) * 0.12; x.lineWidth = 3; x.beginPath(); for (let px = 0; px <= W; px += 12) { const y = 140 + i * 48 + Math.sin(px / 140 + ph + i * 0.5) * 50 + Math.sin(px / 60 - ph * 2) * 12; px ? x.lineTo(px, y) : x.moveTo(px, y); } x.stroke(); } x.globalAlpha = 1; } },
    confetti: { name: "Confetti", init: (C) => ({ p: mk(120, 61, (r) => ({ x: r() * W, ph: r(), k: [1, 2][Math.floor(r() * 2)], w: 12 + r() * 16, h: 20 + r() * 22, rot: r() * TAU, spin: (r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * 2)), c: C.up ? ["#2ee88a", "#ffffff", "#ffd54a", "#16c172"][Math.floor(r() * 4)] : ["#ff4d5e", "#ffffff", "#8b8b92", "#f0414d"][Math.floor(r() * 4)] })) }),
      draw: (x, t, C, s) => { x.fillStyle = "#040404"; x.fillRect(0, 0, W, H); for (const q of s.p) { const y = ((q.ph + (t / LOOP) * q.k) % 1) * (H + 200) - 100, a = q.rot + (t / LOOP) * TAU * q.spin; x.save(); x.translate(q.x + Math.sin(a) * 30, y); x.rotate(a); x.scale(1, Math.cos(a * 1.5)); x.fillStyle = q.c; x.fillRect(-q.w / 2, -q.h / 2, q.w, q.h); x.restore(); } } },
    aurora: { name: "Aurora", init: () => ({}),
      draw: (x, t, C) => { x.fillStyle = "#020205"; x.fillRect(0, 0, W, H); const ph = (t / LOOP) * TAU; const blobs = [[C.rgb, 0.55, 0], ["90,120,255", 0.35, 2], ["255,255,255", 0.12, 4], [C.rgb, 0.4, 3]]; blobs.forEach(([rgb, a, o], i) => { const cx = W / 2 + Math.cos(ph + o) * 300, cy = 420 + Math.sin(ph * (i % 2 ? 1 : 2) + o) * 200; const g = x.createRadialGradient(cx, cy, 0, cx, cy, 560); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(0, 0, W, H); }); } },
    tape: { name: "Ticker tape", init: (C) => ({ txt: C.up ? "NQ ▲ 21,475.25   ES ▲ 6,045.50   YM ▲ 44,210   RTY ▲ 2,388.4   GC ▲ 2,671.2   " : "NQ ▼ 21,212.75   ES ▼ 5,998.25   YM ▼ 43,880   RTY ▼ 2,341.6   GC ▼ 2,642.8   " }),
      draw: (x, t, C, s) => { x.fillStyle = "#030303"; x.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) { const y = 120 + i * 92, big = i === 3; x.font = big ? A(86) : A(58); x.fillStyle = big ? C.col : "rgba(255,255,255,.12)"; x.globalAlpha = 1; const tw = x.measureText(s.txt).width, dir = i % 2 ? 1 : -1, off = ((t / LOOP) * tw * (big ? 1 : 0.5 + (i % 3) * 0.25)) % tw; for (let k = -1; k < 3; k++) x.fillText(s.txt, dir > 0 ? -off + k * tw : off - tw + k * tw, y); } } },
  };
  const ORDER = ["classic", "photo", "candles", "money", "embers", "confetti", "pulse", "synth", "warp", "rays", "tape", "matrix", "waves", "aurora"];

  // ---------- the card on top of a style ----------
  async function setup(m, t) {
    await fontsReady();
    const v = t ? t.pnlNum || 0 : GB.pnl(m);
    const res = t ? t.result : v > 0 ? "win" : v < 0 ? "loss" : "be";
    const C = { up: res !== "loss", res, v, col: res === "win" ? "#2ee88a" : res === "loss" ? "#ff4d5e" : "#c9c9cf", rgb: res === "win" ? "46,232,138" : res === "loss" ? "255,77,94" : "201,201,207", tile: res === "win" ? "#16c172" : res === "loss" ? "#f0414d" : "#3a3a40" };
    C.avatar = await loadImg(m.avatar);
    C.photo = await loadImg(m.cardBg || null);
    C.state = {};
    return C;
  }
  function drawCard(x, style, t, m, tr, C) {
    const R = GB.state().round;
    // background
    if (style === "photo" && C.photo) { const im = C.photo, sc = Math.max(W / im.width, H / im.height); x.drawImage(im, (W - im.width * sc) / 2, (H - im.height * sc) / 2, im.width * sc, im.height * sc); }
    else { const fx = FX[style] || FX.pulse; C.state[style] ||= fx.init(C); x.save(); fx.draw(x, t, C, C.state[style]); x.restore(); }
    // readability: dark at the top and behind the panel
    let g = x.createLinearGradient(0, 0, 0, 380); g.addColorStop(0, "rgba(0,0,0,.7)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, 380);
    g = x.createLinearGradient(0, 640, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.85)"); x.fillStyle = g; x.fillRect(0, 640, W, H - 640);
    // top row
    x.textAlign = "left"; x.fillStyle = "#fff"; x.font = F(800, 38); x.fillText("🔥 Grind Board", 70, 112);
    x.fillStyle = "rgba(255,255,255,.75)"; x.font = F(600, 30); x.textAlign = "right"; x.fillText(tr ? `Day ${tr.day} of ${R.length}` : `Round ${R.number} · Day ${R.day} of ${R.length}`, W - 70, 112); x.textAlign = "left";
    // person
    const ax = 130, ay = 230, ar = 56;
    x.save(); x.beginPath(); x.arc(ax, ay, ar, 0, TAU); x.fillStyle = "#1f1f23"; x.fill(); x.clip();
    if (C.avatar) x.drawImage(C.avatar, ax - ar, ay - ar, ar * 2, ar * 2); else { x.fillStyle = "#fff"; x.font = F(800, 56); x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(m.name[0].toUpperCase(), ax, ay + 3); x.textAlign = "left"; x.textBaseline = "alphabetic"; }
    x.restore(); x.strokeStyle = "#fff"; x.lineWidth = 5; x.beginPath(); x.arc(ax, ay, ar, 0, TAU); x.stroke();
    x.fillStyle = "#fff"; let s = 58; x.font = F(800, s); while (x.measureText(m.name).width > 700 && s > 30) { s -= 4; x.font = F(800, s); } x.fillText(m.name, ax + 84, ay - 4);
    x.fillStyle = "rgba(255,255,255,.85)"; x.font = F(700, 30); x.fillText(`🔥 ${GB.streak(m)}-day streak`, ax + 84, ay + 40);
    // the coloured panel slides up, then the number counts up
    const intro = ease(t / 0.8), py = 760 + (1 - intro) * 120, ph = 470, px = 60, pw = W - 120;
    x.save(); x.globalAlpha = intro; x.shadowColor = `rgba(${C.rgb},.6)`; x.shadowBlur = 80; x.shadowOffsetY = 20; x.fillStyle = C.tile; rr(x, px, py, pw, ph, 56); x.fill(); x.restore();
    x.save(); x.globalAlpha = intro; rr(x, px, py, pw, ph, 56); x.clip(); const sh = x.createLinearGradient(0, py, 0, py + 160); sh.addColorStop(0, "rgba(255,255,255,.16)"); sh.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = sh; x.fillRect(px, py, pw, 160);
    // a shine sweeps across the panel once per loop
    const sw = ((t % LOOP) / LOOP) * (pw + 600) - 300; const sg = x.createLinearGradient(px + sw - 150, 0, px + sw + 150, 0); sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.5, "rgba(255,255,255,.13)"); sg.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = sg; x.fillRect(px, py, pw, ph);
    const label = tr ? (tr.title || (C.res === "win" ? "Win" : "Loss")) : "P&L this round";
    x.fillStyle = "#fff"; let ls = 44; x.font = F(700, ls); while (x.measureText(label).width > pw - 120 && ls > 24) { ls -= 2; x.font = F(700, ls); } x.fillText(label, px + 56, py + 86);
    const cnt = ease((t - 0.25) / 1.0), shown = tr && !tr.pnlNum ? (C.res === "win" ? "WIN" : C.res === "loss" ? "LOSS" : "BREAKEVEN") : GB.money(Math.round(C.v * cnt));
    const full = tr && !tr.pnlNum ? shown : GB.money(C.v);
    let bs = 250; x.font = A(bs); while (x.measureText(full).width > pw - 110 && bs > 80) { bs -= 8; x.font = A(bs); }
    x.fillText(shown, px + 50, py + 100 + bs * 0.98);
    if (tr) { const pt = C.res === "win" ? "W" : C.res === "loss" ? "L" : "BE", pw2 = 110, yy = py + ph - 150; x.fillStyle = "#fff"; rr(x, px + 56, yy, pw2, 64, 32); x.fill(); x.fillStyle = C.tile; x.font = F(800, 36); x.textAlign = "center"; x.fillText(pt, px + 56 + pw2 / 2, yy + 45); x.textAlign = "left"; }
    const rc = GB.rec(m), wl = `${rc.w} ${rc.w === 1 ? "win" : "wins"} · ${rc.l} ${rc.l === 1 ? "loss" : "losses"} · ${GB.winRate(m)}% win rate`;
    x.fillStyle = "#fff"; x.font = F(700, 34); x.textAlign = tr ? "right" : "left"; x.fillText(tr ? `Round ${GB.money(GB.pnl(m))}` : wl, tr ? px + pw - 56 : px + 56, py + ph - 56); x.textAlign = "left";
    x.restore();
    // footer
    x.fillStyle = "rgba(255,255,255,.6)"; x.font = F(600, 28); x.textAlign = "center"; x.fillText(tr ? `${wl}  ·  NqJonn's Community` : "NqJonn's Community", W / 2, H - 40); x.textAlign = "left";
  }

  // ---------- saving ----------
  const blobToData = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
  async function saveBlob(blob, name) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    if (!GB.demo) {
      try {
        const r = await GB.api("card-media", { data: await blobToData(blob) });
        if (GB.inDiscord && GB.openExternal) { await GB.openExternal(r.full); return; }
        if (window.open(r.full, "_blank")) return;
      } catch (e) { console.error(e); if (GB.inDiscord) { GB.toast("Couldn't open it. Try again.", true); return; } }
    }
    if (GB.inDiscord) return;
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  }
  const pickMime = () => window.MediaRecorder ? ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) : null;
  async function recordVideo(style, m, tr, C, onProgress) {
    const mime = pickMime(); if (!mime) return null;
    const cv = document.createElement("canvas"); cv.width = 720; cv.height = 900; const x = cv.getContext("2d"); const k = 720 / W;
    const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 7e6 }), chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((res) => (rec.onstop = res));
    const DUR = 5;
    x.setTransform(k, 0, 0, k, 0, 0); drawCard(x, style, 0, m, tr, C);
    rec.start(200);
    const t0 = performance.now();
    await new Promise((res) => { const step = () => { const t = (performance.now() - t0) / 1000; x.setTransform(k, 0, 0, k, 0, 0); drawCard(x, style, Math.min(t, DUR), m, tr, C); onProgress && onProgress(Math.min(1, t / DUR)); if (t < DUR) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
    rec.stop(); await done; stream.getTracks().forEach((tk) => tk.stop());
    return new Blob(chunks, { type: mime.split(";")[0] });
  }

  // ---------- the picker ----------
  GB.showPnlCard = async (m, tr) => {
    const me = GB.me(), mine = me && me.id === m.id;
    let style = store.get("gb_card_style") || "classic";
    if (style === "photo" && !m.cardBg) style = "classic";
    GB.modal(`<h3 class="gb-h">${tr ? "Trade card" : esc(m.name) + "'s P&L card"}</h3><p class="gb-mut">Pick a style. Animated styles save as a video for your story.</p>
      <div class="gbc-prev" id="gbcPrev"><span class="gb-mut">Making your card…</span></div>
      <div class="gbc-styles" id="gbcStyles"></div>
      <input type="file" accept="image/*" id="gbcFile" hidden>
      <button class="gb-btn gb-wide" id="gbcSave">Save image</button>
      <p class="gb-mut gb-sm" id="gbcHint"></p>`);
    const C = await setup(m, tr);
    const prev = document.getElementById("gbcPrev"), list = document.getElementById("gbcStyles"), saveB = document.getElementById("gbcSave"), hint = document.getElementById("gbcHint");
    const classicURL = await GB.pnlCard(m, tr); // the original green/red tile card
    const isAnim = (s) => !!FX[s];
    // style chips with little previews
    list.innerHTML = ORDER.filter((s) => s !== "photo" || mine || m.cardBg).map((s) => `<button class="gbc-chip" data-s="${s}" aria-label="${s === "classic" ? "Classic" : s === "photo" ? "Your photo" : FX[s].name}"><canvas width="135" height="169"></canvas><span>${s === "classic" ? "Classic" : s === "photo" ? (m.cardBg ? "Your photo" : "＋ Photo") : FX[s].name}</span>${isAnim(s) ? '<i>▶</i>' : ""}</button>`).join("");
    const classicImg = await loadImg(classicURL);
    list.querySelectorAll(".gbc-chip").forEach((b) => {
      const s = b.dataset.s, cx = b.querySelector("canvas").getContext("2d"); cx.setTransform(135 / W, 0, 0, 135 / W, 0, 0);
      if (s === "classic") cx.drawImage(classicImg, 0, 0, W, H);
      else if (s === "photo" && !C.photo) { cx.fillStyle = "#141416"; cx.fillRect(0, 0, W, H); cx.fillStyle = "#8b8b92"; cx.font = A(300); cx.textAlign = "center"; cx.fillText("+", W / 2, H / 2 + 100); }
      else drawCard(cx, s, 2.2, m, tr, C);
      b.onclick = () => { if (s === "photo" && mine) { if (!C.photo || b.classList.contains("on")) return document.getElementById("gbcFile").click(); } pick(s); };
    });
    document.getElementById("gbcFile").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const im = await loadImg(URL.createObjectURL(f)); if (!im) return GB.toast("Couldn't read that image.", true);
      const sc = Math.min(1, 1600 / Math.max(im.width, im.height)), cv = document.createElement("canvas"); cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
      const data = cv.toDataURL("image/jpeg", 0.88);
      try { const r = await GB.api("card-bg", { image: data }); m.cardBg = r.url || data; } catch (err) { return GB.toast(err.message, true); }
      C.photo = await loadImg(data);
      const chip = list.querySelector('[data-s="photo"]'); chip.querySelector("span").textContent = "Your photo"; const cx = chip.querySelector("canvas").getContext("2d"); cx.setTransform(135 / W, 0, 0, 135 / W, 0, 0); drawCard(cx, "photo", 2.2, m, tr, C);
      pick("photo"); GB.toast("Photo saved. It's your card background now.");
    };
    // live preview
    let raf = 0;
    function pick(s) {
      style = s; store.set("gb_card_style", s);
      list.querySelectorAll(".gbc-chip").forEach((b) => b.classList.toggle("on", b.dataset.s === s));
      cancelAnimationFrame(raf);
      if (s === "classic") { prev.innerHTML = `<img src="${classicURL}" alt="P&L card">`; }
      else {
        prev.innerHTML = `<canvas width="${W}" height="${H}"></canvas>`;
        const cv = prev.querySelector("canvas"), x = cv.getContext("2d"), t0 = performance.now();
        const loop = () => { if (!cv.isConnected) return; const t = (performance.now() - t0) / 1000; drawCard(x, s, isAnim(s) ? t : 9, m, tr, C); if (isAnim(s)) raf = requestAnimationFrame(loop); };
        loop();
      }
      const vid = isAnim(s) && pickMime();
      saveB.textContent = vid ? "Save video" : "Save image";
      hint.textContent = s === "photo" && mine ? "Tap Your photo again to change it." : vid ? "Saves a 5-second video. Post it to your story." : GB.inDiscord ? "Opens it in your browser. Press and hold, then tap Save." : 'On a phone, tap Save, then choose "Save Image" or "Save to Photos".';
    }
    const fname = `${m.name.replace(/[^\w-]/g, "")}-${tr ? "trade" : "pnl"}`;
    saveB.onclick = async () => {
      saveB.disabled = true;
      try {
        if (style === "classic") { saveB.textContent = "Opening…"; await GB.saveImage(classicURL, fname + ".png"); }
        else if (isAnim(style) && pickMime()) {
          const blob = await recordVideo(style, m, tr, C, (p) => (saveB.textContent = `Recording… ${Math.round(p * 100)}%`));
          saveB.textContent = "Opening…";
          if (blob) await saveBlob(blob, fname + (blob.type.includes("mp4") ? ".mp4" : ".webm"));
        } else { const cv = document.createElement("canvas"); cv.width = W; cv.height = H; drawCard(cv.getContext("2d"), style, 9, m, tr, C); saveB.textContent = "Opening…"; await GB.saveImage(cv.toDataURL("image/png"), fname + ".png"); }
      } catch (e) { console.error(e); GB.toast("Couldn't save it. Try again.", true); }
      finally { saveB.disabled = false; pick(style); }
    };
    pick(style);
  };
})();
