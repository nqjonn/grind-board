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
  // Phones only load a video once it's in the page and told to play, so do both, then wait for the first frame.
  function prepVideo(src) {
    return new Promise((res, rej) => {
      const v = document.createElement("video");
      v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = "auto";
      v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "");
      if (!src.startsWith("blob:")) v.crossOrigin = "anonymous";
      v.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1";
      document.body.appendChild(v);
      let done = false;
      const ok = () => { if (done || v.readyState < 2) return; done = true; res(v); };
      const fail = (msg) => { if (done) return; done = true; v.remove(); rej(new Error(msg)); };
      ["loadeddata", "canplay", "playing", "timeupdate"].forEach((e) => v.addEventListener(e, ok));
      v.addEventListener("error", () => fail("This phone can't play that video format. Try a different clip (MP4 works best)."));
      v.src = src; v.load();
      const p = v.play(); if (p && p.catch) p.catch(() => {});
      setTimeout(() => (v.readyState >= 2 ? ok() : fail("That video didn't load. Try again, or try a different clip.")), 25000);
    });
  }
  const vidCache = {};
  const loadVid = (src) => src ? (vidCache[src] ||= prepVideo(src).catch(() => null)) : Promise.resolve(null);
  const coverDraw = (x, el, w, h) => { const iw = el.videoWidth || el.width || el.displayWidth, ih = el.videoHeight || el.height || el.displayHeight; if (!iw || !ih) return; const sc = Math.max(w / iw, h / ih); x.drawImage(el, (w - iw * sc) / 2, (h - ih * sc) / 2, iw * sc, ih * sc); };
  // Draw a video, holding its last good frame so loops never flash black.
  const frameCache = new WeakMap();
  function vidFrame(v) {
    let c = frameCache.get(v);
    if (!c) { c = document.createElement("canvas"); frameCache.set(v, c); }
    if (v.readyState >= 2 && !v.seeking && v.videoWidth) { if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; } c.getContext("2d").drawImage(v, 0, 0); }
    return c.width ? c : null;
  }
  const fontsReady = () => Promise.all(["400 200px Anton", "700 40px Outfit", "800 40px Outfit", "600 30px Outfit"].map((f) => document.fonts.load(f))).catch(() => {});
  const F = (w, s) => `${w} ${s}px Outfit, Inter, sans-serif`, A = (s) => `400 ${s}px Anton, Impact, sans-serif`;

  // ---------- animated backgrounds (each loops every 4s) ----------
  // C = { col, rgb, up } ; t = seconds
  const mk = (n, seed, f) => { const r = seeded(seed); return Array.from({ length: n }, () => f(r)); };
  const FX = {}; // built-in animated styles were removed; people use their own photo or video instead
  const ORDER = ["classic", "photo", "video"];

  // ---------- the card on top of a style ----------
  async function setup(m, t) {
    await fontsReady();
    const v = t ? t.pnlNum || 0 : GB.pnl(m);
    const res = t ? t.result : v > 0 ? "win" : v < 0 ? "loss" : "be";
    const C = { up: res !== "loss", res, v, col: res === "win" ? "#2ee88a" : res === "loss" ? "#ff4d5e" : "#c9c9cf", rgb: res === "win" ? "46,232,138" : res === "loss" ? "255,77,94" : "201,201,207", tile: res === "win" ? "#16c172" : res === "loss" ? "#f0414d" : "#3a3a40" };
    C.avatar = await loadImg(m.avatar);
    C.photo = await loadImg(m.cardBg || null);
    C.vid = await loadVid(m.cardVid || null);
    C.state = {};
    return C;
  }
  function drawCard(x, style, t, m, tr, C, noBg) {
    const R = GB.state().round;
    // background
    if (noBg) {}
    else if (style === "video") { const f = C.vid && vidFrame(C.vid); if (f) coverDraw(x, f, W, H); else { x.fillStyle = "#0b0b0c"; x.fillRect(0, 0, W, H); } }
    else if (style === "photo" && C.photo) { const im = C.photo, sc = Math.max(W / im.width, H / im.height); x.drawImage(im, (W - im.width * sc) / 2, (H - im.height * sc) / 2, im.width * sc, im.height * sc); }
    else { x.fillStyle = "#0b0b0c"; x.fillRect(0, 0, W, H); }
    // readability: dark at the top and behind the panel
    if (!noBg) {
      let g = x.createLinearGradient(0, 0, 0, 380); g.addColorStop(0, "rgba(0,0,0,.7)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, 380);
      g = x.createLinearGradient(0, 640, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.85)"); x.fillStyle = g; x.fillRect(0, 640, W, H - 640);
    }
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
  // Instagram story size: 1080x1920. Your photo/video fills the whole screen; the card sits in the safe middle.
  const SH = 1920, OFF = (SH - H) / 2;
  function drawStory(x, style, t, m, tr, C) {
    if (style === "classic") {
      x.fillStyle = "#000"; x.fillRect(0, 0, W, SH);
      const g = x.createRadialGradient(W / 2, SH / 2, 0, W / 2, SH / 2, 900); g.addColorStop(0, `rgba(${C.rgb},.22)`); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, SH);
      if (C.classicImg) x.drawImage(C.classicImg, 0, OFF, W, H);
      return;
    }
    const src = style === "video" ? (C.vid && vidFrame(C.vid)) : C.photo;
    if (src) coverDraw(x, src, W, SH); else { x.fillStyle = "#0b0b0c"; x.fillRect(0, 0, W, SH); }
    x.fillStyle = "rgba(0,0,0,.15)"; x.fillRect(0, 0, W, SH);
    // one smooth shade top to bottom: dark behind the name, clear in the middle, dark behind the panel
    const g = x.createLinearGradient(0, 0, 0, SH);
    g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop((OFF + 330) / SH, "rgba(0,0,0,.35)"); g.addColorStop((OFF + 560) / SH, "rgba(0,0,0,0)");
    g.addColorStop((OFF + 700) / SH, "rgba(0,0,0,.25)"); g.addColorStop(1, "rgba(0,0,0,.75)");
    x.fillStyle = g; x.fillRect(0, 0, W, SH);
    x.save(); x.translate(0, OFF); drawCard(x, style, t, m, tr, C, true); x.restore();
  }
  async function recordVideo(style, m, tr, C, onProgress, story) {
    const mime = pickMime(); if (!mime) return null;
    const cv = document.createElement("canvas"); cv.width = 720; cv.height = story ? 1280 : 900; const x = cv.getContext("2d"); const k = 720 / W;
    const draw = (tt) => story ? drawStory(x, style, tt, m, tr, C) : drawCard(x, style, tt, m, tr, C);
    const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 7e6 }), chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((res) => (rec.onstop = res));
    const DUR = 5;
    x.setTransform(k, 0, 0, k, 0, 0); draw(0);
    rec.start(200);
    const t0 = performance.now();
    await new Promise((res) => { const step = () => { const t = (performance.now() - t0) / 1000; x.setTransform(k, 0, 0, k, 0, 0); draw(Math.min(t, DUR)); onProgress && onProgress(Math.min(1, t / DUR)); if (t < DUR) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
    rec.stop(); await done; stream.getTracks().forEach((tk) => tk.stop());
    return new Blob(chunks, { type: mime.split(";")[0] });
  }

  // Turn any video/GIF into a 5-second 720x900 clip (small, plays everywhere).
  async function shrinkClip(file, onProgress) {
    const mime = pickMime(); const DUR = 5;
    const cv = document.createElement("canvas"); cv.width = 720; cv.height = 900; const x = cv.getContext("2d");
    let drawFrame, cleanup = () => {}, len = DUR;
    if (file.type === "image/gif") {
      if (!("ImageDecoder" in window)) throw new Error("GIFs aren't supported on this device. Try a video instead.");
      const dec = new ImageDecoder({ data: await file.arrayBuffer(), type: "image/gif" }); await dec.tracks.ready;
      const n = dec.tracks.selectedTrack.frameCount, frames = [];
      for (let i = 0; i < n && i < 300; i++) { const { image } = await dec.decode({ frameIndex: i }); frames.push({ img: image, d: (image.duration || 100000) / 1e6 }); }
      const total = frames.reduce((a, f) => a + f.d, 0) || 1;
      drawFrame = (t) => { let tt = t % total, i = 0; while (i < frames.length - 1 && tt > frames[i].d) { tt -= frames[i].d; i++; } coverDraw(x, frames[i].img, 720, 900); };
      cleanup = () => frames.forEach((f) => f.img.close && f.img.close());
    } else {
      const url = URL.createObjectURL(file);
      const v = await prepVideo(url);
      v.currentTime = 0; await v.play().catch(() => {});
      len = DUR; // short clips loop to fill 5 seconds
      drawFrame = () => { const f = vidFrame(v); if (f) coverDraw(x, f, 720, 900); };
      cleanup = () => { v.pause(); v.remove(); URL.revokeObjectURL(url); };
    }
    if (!mime) { cleanup(); return file.size < 11e6 && /video\/(mp4|webm)/.test(file.type) ? file : null; }
    x.fillStyle = "#000"; x.fillRect(0, 0, 720, 900); drawFrame(0);
    const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4e6 }), chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((res) => (rec.onstop = res));
    rec.start(200);
    const t0 = performance.now();
    await new Promise((res) => { const step = () => { const t = (performance.now() - t0) / 1000; drawFrame(t); onProgress && onProgress(Math.min(1, t / len)); if (t < len) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
    rec.stop(); await done; stream.getTracks().forEach((tk) => tk.stop()); cleanup();
    return new Blob(chunks, { type: mime.split(";")[0] });
  }

  // ---------- the picker ----------
  GB.showPnlCard = async (m, tr) => {
    const me = GB.me(), mine = me && me.id === m.id;
    let style = store.get("gb_card_style") || "classic";
    if (!ORDER.includes(style)) style = "classic";
    if (style === "photo" && !m.cardBg) style = "classic";
    if (style === "video" && !m.cardVid) style = "classic";
    GB.modal(`<h3 class="gb-h">${tr ? "Trade card" : esc(m.name) + "'s P&L card"}</h3><p class="gb-mut">Use the classic card, or put your own photo or video behind it.</p>
      <div class="gbc-prev" id="gbcPrev"><span class="gb-mut">Making your card…</span></div>
      <div class="gbc-edit" id="gbcEdit" hidden><button class="gb-btn gb-ghost" id="gbcChange"></button><button class="gb-btn gb-ghost" id="gbcRemove">🗑 Remove</button></div>
      <div class="gbc-styles" id="gbcStyles"></div>
      <input type="file" accept="image/*" id="gbcFile" hidden>
      <input type="file" accept="video/*,image/gif" id="gbcVid" hidden>
      <div class="gbc-actions"><button class="gb-btn" id="gbcSave">Save image</button><button class="gb-btn gbc-story" id="gbcStory">📲 Story</button></div>
      <p class="gb-mut gb-sm" id="gbcHint"></p>`);
    const C = await setup(m, tr);
    const prev = document.getElementById("gbcPrev"), list = document.getElementById("gbcStyles"), saveB = document.getElementById("gbcSave"), hint = document.getElementById("gbcHint");
    const classicURL = await GB.pnlCard(m, tr); // the original green/red tile card
    const isAnim = (s) => !!FX[s] || (s === "video" && !!C.vid);
    // style chips with little previews
    list.innerHTML = ORDER.filter((s) => (s !== "photo" || mine || m.cardBg) && (s !== "video" || mine || m.cardVid)).map((s) => `<button class="gbc-chip" data-s="${s}" aria-label="${s === "classic" ? "Classic" : s === "photo" ? "Your photo" : s === "video" ? "Your video" : s}"><canvas width="135" height="169"></canvas><span>${s === "classic" ? "Classic" : s === "photo" ? (m.cardBg ? "Your photo" : "＋ Photo") : s === "video" ? (m.cardVid ? "Your video" : "＋ Video") : s}</span>${isAnim(s) ? '<i>▶</i>' : ""}</button>`).join("");
    const classicImg = await loadImg(classicURL); C.classicImg = classicImg;
    list.querySelectorAll(".gbc-chip").forEach((b) => {
      const s = b.dataset.s, cx = b.querySelector("canvas").getContext("2d"); cx.setTransform(135 / W, 0, 0, 135 / W, 0, 0);
      if (s === "classic") cx.drawImage(classicImg, 0, 0, W, H);
      else if ((s === "photo" && !C.photo) || (s === "video" && !C.vid)) { cx.fillStyle = "#141416"; cx.fillRect(0, 0, W, H); cx.fillStyle = "#8b8b92"; cx.font = A(300); cx.textAlign = "center"; cx.fillText("+", W / 2, H / 2 + 100); }
      else drawCard(cx, s, 2.2, m, tr, C);
      b.onclick = () => {
        if (s === "photo" && mine && !C.photo) return document.getElementById("gbcFile").click();
        if (s === "video" && mine && !C.vid) return document.getElementById("gbcVid").click();
        pick(s);
      };
    });
    document.getElementById("gbcFile").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const im = await loadImg(URL.createObjectURL(f)); if (!im) return GB.toast("Couldn't read that image.", true);
      const sc = Math.min(1, 1600 / Math.max(im.width, im.height)), cv = document.createElement("canvas"); cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
      const data = cv.toDataURL("image/jpeg", 0.88);
      try { const r = await GB.api("card-bg", { image: data }); m.cardBg = r.url || data; } catch (err) { return GB.toast(err.message, true); }
      C.photo = await loadImg(data);
      const chip = list.querySelector('[data-s="photo"]'); chip.querySelector("span").textContent = "Your photo"; const cx = chip.querySelector("canvas").getContext("2d"); cx.setTransform(135 / W, 0, 0, 135 / W, 0, 0); drawCard(cx, "photo", 2.2, m, tr, C);
      pick("photo"); GB.toast("Photo saved. It's your card background now."); e.target.value = "";
    };
    // your own video or GIF: trim to 5s and shrink on the phone, then upload a small MP4
    document.getElementById("gbcVid").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const chip = list.querySelector('[data-s="video"]'), lab = chip.querySelector("span");
      lab.textContent = "Loading…";
      try {
        const blob = await shrinkClip(f, (p) => (lab.textContent = `Prepping ${Math.round(p * 100)}%`));
        if (!blob) throw new Error("This phone can't process that clip. Try a different video.");
        lab.textContent = "Uploading…";
        const r = await GB.api("card-vid", { data: await blobToData(blob) });
        const src = r.url || URL.createObjectURL(blob);
        m.cardVid = src; delete vidCache[src];
        C.vid = await loadVid(src);
        lab.textContent = "Your video";
        const cx = chip.querySelector("canvas").getContext("2d"); cx.setTransform(135 / W, 0, 0, 135 / W, 0, 0); drawCard(cx, "video", 2.2, m, tr, C);
        pick("video"); GB.toast("Video saved. It's your card background now.");
      } catch (err) { lab.textContent = m.cardVid ? "Your video" : "＋ Video"; GB.toast(err.message || "Couldn't use that video.", true); }
      e.target.value = "";
    };
    // live preview
    let raf = 0;
    function pick(s) {
      style = s; store.set("gb_card_style", s);
      list.querySelectorAll(".gbc-chip").forEach((b) => b.classList.toggle("on", b.dataset.s === s));
      cancelAnimationFrame(raf);
      if (s === "video" && C.vid) { C.vid.play().catch(() => {}); }
      if (C.vid) setTimeout(() => { const ch = list.querySelector('[data-s="video"] canvas'); if (ch && C.vid.readyState >= 2) { const cx = ch.getContext("2d"); cx.setTransform(135 / W, 0, 0, 135 / W, 0, 0); drawCard(cx, "video", 2.2, m, tr, C); } }, 400);
      if (s === "classic") { prev.innerHTML = `<img src="${classicURL}" alt="P&L card">`; }
      else {
        prev.innerHTML = `<canvas width="${W}" height="${H}"></canvas>`;
        const cv = prev.querySelector("canvas"), x = cv.getContext("2d"), t0 = performance.now();
        const loop = () => { if (!cv.isConnected) return; const t = (performance.now() - t0) / 1000; drawCard(x, s, isAnim(s) ? t : 9, m, tr, C); if (isAnim(s)) raf = requestAnimationFrame(loop); };
        loop();
      }
      const edit = document.getElementById("gbcEdit"), own = mine && ((s === "photo" && C.photo) || (s === "video" && C.vid));
      edit.hidden = !own;
      if (own) document.getElementById("gbcChange").textContent = s === "photo" ? "🔁 Change photo" : "🔁 Change video";
      const vid = isAnim(s) && pickMime();
      saveB.textContent = vid ? "Save video" : "Save image";
      hint.textContent = s === "video" && mine ? "Your first 5 seconds are used." : s === "photo" && mine ? "" : vid ? "Saves a 5-second video. Post it to your story." : GB.inDiscord ? "Opens it in your browser. Press and hold, then tap Save." : 'On a phone, tap Save, then choose "Save Image" or "Save to Photos".';
    }
    document.getElementById("gbcChange").onclick = () => document.getElementById(style === "photo" ? "gbcFile" : "gbcVid").click();
    document.getElementById("gbcRemove").onclick = async () => {
      const kind = style;
      try { await GB.api("card-bg/remove", { kind }); } catch (err) { return GB.toast(err.message, true); }
      const chip = list.querySelector(`[data-s="${kind}"]`);
      if (kind === "photo") { m.cardBg = null; C.photo = null; chip.querySelector("span").textContent = "＋ Photo"; }
      else { if (C.vid) C.vid.pause(); m.cardVid = null; C.vid = null; chip.querySelector("span").textContent = "＋ Video"; const i = chip.querySelector("i"); if (i) i.remove(); }
      const cx = chip.querySelector("canvas").getContext("2d"); cx.setTransform(135 / W, 0, 0, 135 / W, 0, 0); cx.fillStyle = "#141416"; cx.fillRect(0, 0, W, H); cx.fillStyle = "#8b8b92"; cx.font = A(300); cx.textAlign = "center"; cx.fillText("+", W / 2, H / 2 + 100); cx.textAlign = "left";
      pick("classic"); GB.toast(kind === "photo" ? "Photo removed." : "Video removed.");
    };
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
    // 📲 Story: full-screen 9:16 version, straight to the share menu (pick Instagram, then Story)
    const storyB = document.getElementById("gbcStory");
    storyB.onclick = async () => {
      storyB.disabled = true; const label = storyB.textContent;
      try {
        let blob;
        if (isAnim(style) && pickMime()) blob = await recordVideo(style, m, tr, C, (p) => (storyB.textContent = `${Math.round(p * 100)}%`), true);
        else { const cv = document.createElement("canvas"); cv.width = W; cv.height = SH; drawStory(cv.getContext("2d"), style, 9, m, tr, C); blob = await new Promise((r) => cv.toBlob(r, "image/png")); }
        storyB.textContent = "Opening…";
        if (blob) await saveBlob(blob, `${fname}-story.${blob.type.includes("mp4") ? "mp4" : blob.type.includes("webm") ? "webm" : "png"}`);
      } catch (e) { console.error(e); GB.toast("Couldn't make the story. Try again.", true); }
      finally { storyB.disabled = false; storyB.textContent = label; }
    };
    pick(style);
  };
})();
