// Kept P&L card styles:
//   Classic     – the green/red tile (4:5 post, plus a story version)
//   Your photo  – "Clean": your photo full screen (9:16), big glowing number, no box covering it
//   Your video  – same "Clean" layout over your own clip, saves as a 5s MP4
//   Trade fade  – the classic tile with your trade screenshot faded into it
(() => {
  const GB = window.GB;
  if (!GB) return;
  const W = 1080, H = 1350, SH = 1920, OFF = (SH - H) / 2, DUR = 5, TAU = Math.PI * 2;
  const esc = GB.esc;
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

  // ---------- helpers ----------
  const rr = (x, a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
  const ease = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 4);
  const F = (w, s) => `${w} ${s}px Outfit, Inter, sans-serif`, A = (s) => `400 ${s}px Anton, Impact, sans-serif`;
  const fontsReady = () => Promise.all(["400 200px Anton", "600 30px Outfit", "700 40px Outfit", "800 40px Outfit"].map((f) => document.fonts.load(f))).catch(() => {});
  const imgCache = {};
  const loadImg = (src) => src ? (imgCache[src] ||= new Promise((res) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; })) : Promise.resolve(null);
  const coverDraw = (x, el, X, Y, w, h) => { const iw = el.videoWidth || el.naturalWidth || el.width, ih = el.videoHeight || el.naturalHeight || el.height; if (!iw || !ih) return; const s = Math.max(w / iw, h / ih); x.drawImage(el, X + (w - iw * s) / 2, Y + (h - ih * s) / 2, iw * s, ih * s); };
  const fitFont = (x, txt, max, size, font) => { let s = size; x.font = font(s); while (x.measureText(txt).width > max && s > 40) { s -= 6; x.font = font(s); } return s; };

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
  // Hold a video's last good frame so loops never flash black.
  const frameCache = new WeakMap();
  function vidFrame(v) {
    if (!v) return null;
    let c = frameCache.get(v);
    if (!c) { c = document.createElement("canvas"); frameCache.set(v, c); }
    if (v.readyState >= 2 && !v.seeking && v.videoWidth) { if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; } c.getContext("2d").drawImage(v, 0, 0); }
    return c.width ? c : null;
  }

  // ---------- data for one card ----------
  async function setup(m, tr) {
    await fontsReady();
    const v = tr ? tr.pnlNum || 0 : GB.pnl(m);
    const res = tr ? tr.result : v > 0 ? "win" : v < 0 ? "loss" : "be";
    const C = {
      res, v,
      col: res === "win" ? "#2ee88a" : res === "loss" ? "#ff4d5e" : "#e4e4e7",
      rgb: res === "win" ? "46,232,138" : res === "loss" ? "255,77,94" : "228,228,231",
      tile: res === "win" ? "#16c172" : res === "loss" ? "#f0414d" : "#3a3a40",
    };
    // the trade's screenshot (trade card), or your most recent trade screenshot (round card)
    const shot = tr ? tr.img : [...(m.trades || [])].reverse().find((t) => t.img)?.img;
    [C.avatar, C.photo, C.vid, C.shot] = await Promise.all([loadImg(m.avatar), loadImg(m.cardBg || null), loadVid(m.cardVid || null), loadImg(shot || null)]);
    C.ghost = C.shot ? makeGhost(C.shot) : null;
    return C;
  }
  const label = (tr, C) => tr ? (tr.title || (C.res === "win" ? "Win" : "Loss")) : "P&L this round";
  const bigText = (tr, C, cnt = 1) => tr && !tr.pnlNum ? (C.res === "win" ? "WIN" : C.res === "loss" ? "LOSS" : "BREAKEVEN") : GB.money(Math.round(C.v * cnt));
  const fullText = (tr, C) => bigText(tr, C, 1);
  const statLine = (m) => { const rc = GB.rec(m); return `${rc.w} ${rc.w === 1 ? "win" : "wins"} · ${rc.l} ${rc.l === 1 ? "loss" : "losses"} · ${GB.winRate(m)}% win rate`; };
  function avatar(x, m, C, cx, cy, r) {
    x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fillStyle = "#1f1f23"; x.fill(); x.clip();
    if (C.avatar) x.drawImage(C.avatar, cx - r, cy - r, r * 2, r * 2); else { x.fillStyle = "#fff"; x.font = F(800, r); x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(m.name[0].toUpperCase(), cx, cy + 3); }
    x.restore(); x.strokeStyle = "#fff"; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); x.textAlign = "left"; x.textBaseline = "alphabetic";
  }
  function pill(x, txt, X, Y, bg, fg) { x.font = F(800, 34); const w = Math.max(96, x.measureText(txt).width + 50); x.fillStyle = bg; rr(x, X, Y, w, 62, 31); x.fill(); x.fillStyle = fg; x.textAlign = "center"; x.fillText(txt, X + w / 2, Y + 44); x.textAlign = "left"; return w; }

  // ---------- CLEAN (your photo / your video): 1080x1920 ----------
  function drawClean(x, style, t, m, tr, C) {
    const R = GB.state().round;
    const src = style === "video" ? vidFrame(C.vid) : C.photo;
    x.fillStyle = "#0b0b0c"; x.fillRect(0, 0, W, SH);
    if (src) coverDraw(x, src, 0, 0, W, SH);
    // light shading only where the text sits, so your clip stays visible
    let g = x.createLinearGradient(0, 0, 0, 520); g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, 520);
    g = x.createLinearGradient(0, 1080, 0, SH); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.45, "rgba(0,0,0,.45)"); g.addColorStop(1, "rgba(0,0,0,.82)"); x.fillStyle = g; x.fillRect(0, 1080, W, SH - 1080);
    // header (kept below Instagram's top bar)
    x.save(); x.shadowColor = "rgba(0,0,0,.55)"; x.shadowBlur = 16;
    avatar(x, m, C, 128, 300, 48);
    x.fillStyle = "#fff"; let s = fitFont(x, m.name, 520, 50, (n) => F(800, n)); x.fillText(m.name, 196, 296);
    x.fillStyle = "rgba(255,255,255,.88)"; x.font = F(700, 27); x.fillText(`🔥 ${GB.streak(m)}-day streak`, 196, 336);
    x.textAlign = "right"; x.fillStyle = "#fff"; x.font = F(800, 29); x.fillText("✓ Kept", W - 72, 292);
    x.fillStyle = "rgba(255,255,255,.75)"; x.font = F(600, 23); x.fillText(tr ? `Day ${tr.day} of ${R.length}` : `Round ${R.number} · Day ${R.day} of ${R.length}`, W - 72, 330); x.textAlign = "left"; x.restore();
    // the bottom block slides up, the number counts up
    const k = ease(t / 0.7), dy = (1 - k) * 60, X = 80;
    x.save(); x.globalAlpha = k; x.translate(0, dy);
    x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = 14;
    x.fillStyle = "#fff"; x.font = F(700, 36); x.fillText(label(tr, C), X, 1392);
    if (tr) { x.font = F(700, 36); const lw = x.measureText(label(tr, C)).width; x.shadowBlur = 0; pill(x, C.res === "win" ? "W" : C.res === "loss" ? "L" : "BE", X + lw + 20, 1350, C.tile, "#fff"); x.shadowBlur = 14; }
    const size = fitFont(x, fullText(tr, C), W - 160, 290, A);
    x.font = A(size); x.shadowColor = `rgba(${C.rgb},.55)`; x.shadowBlur = 36; x.fillStyle = C.col;
    x.fillText(bigText(tr, C, ease((t - 0.2) / 1.0)), X - 6, 1400 + size * 0.95);
    x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = 12; x.fillStyle = "rgba(255,255,255,.92)"; x.font = F(700, 32);
    x.fillText(tr ? `${statLine(m)}  ·  Round ${GB.money(GB.pnl(m))}` : statLine(m), X, 1400 + size * 0.95 + 70);
    x.restore();
    x.textAlign = "center"; x.fillStyle = "rgba(255,255,255,.55)"; x.font = F(600, 25); x.fillText(GB.serverName(), W / 2, 1830); x.textAlign = "left";
  }

  // ---------- TRADE FADE: classic tile with your chart faded in, 1080x1350 ----------
  // Turn the screenshot into soft white lines (dark charts and light charts both work), fading out at the edges.
  function makeGhost(img) {
    const gw = 1000, gh = Math.round(gw * img.height / img.width), c = document.createElement("canvas"); c.width = gw; c.height = gh; const x = c.getContext("2d");
    x.drawImage(img, 0, 0, gw, gh);
    const d = x.getImageData(0, 0, gw, gh), p = d.data; let sum = 0;
    for (let i = 0; i < p.length; i += 4) sum += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
    const light = sum / (p.length / 4) > 128; // light theme: candles are the dark pixels
    for (let i = 0; i < p.length; i += 4) { const l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11, a = Math.max(0, Math.min(255, ((light ? 255 - l : l) - 40) * 1.8)); p[i] = p[i + 1] = p[i + 2] = 255; p[i + 3] = a; }
    x.putImageData(d, 0, 0);
    x.globalCompositeOperation = "destination-in";
    let g = x.createLinearGradient(0, 0, gw, 0); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.18, "#000"); g.addColorStop(0.82, "#000"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, gw, gh);
    g = x.createLinearGradient(0, 0, 0, gh); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.2, "#000"); g.addColorStop(0.8, "#000"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, gw, gh);
    return c;
  }
  function drawTradeFade(x, t, m, tr, C) {
    const R = GB.state().round, P = 84;
    x.clearRect(0, 0, W, H); x.save(); rr(x, 0, 0, W, H, 72); x.clip();
    x.fillStyle = C.tile; x.fillRect(0, 0, W, H);
    if (C.ghost) { const gw = W + 120, gh = gw * C.ghost.height / C.ghost.width; x.globalAlpha = 0.3; x.drawImage(C.ghost, -60, 360 + Math.max(0, (700 - gh) / 2), gw, Math.min(gh, 800)); x.globalAlpha = 1; }
    x.fillStyle = "rgba(255,255,255,.92)"; x.font = F(800, 34); x.fillText("✓ Kept", P, 118);
    x.fillStyle = "rgba(255,255,255,.75)"; x.font = F(600, 30); x.textAlign = "right"; x.fillText(tr ? `Day ${tr.day} of ${R.length}` : `Round ${R.number} · Day ${R.day} of ${R.length}`, W - P, 118); x.textAlign = "left";
    avatar(x, m, C, P + 62, 270, 62);
    x.fillStyle = "#fff"; fitFont(x, m.name, 700, 62, (n) => F(800, n)); x.fillText(m.name, P + 154, 266);
    x.fillStyle = "rgba(255,255,255,.88)"; x.font = F(700, 32); x.fillText(`🔥 ${GB.streak(m)}-day streak`, P + 154, 312);
    const k = ease(t / 0.7);
    x.save(); x.globalAlpha = Math.max(k, 0.001);
    x.fillStyle = "#fff"; fitFont(x, label(tr, C), W - P * 2 - 180, 52, (n) => F(700, n)); x.fillText(label(tr, C), P, 600);
    if (tr) { const lw = x.measureText(label(tr, C)).width; pill(x, C.res === "win" ? "W" : C.res === "loss" ? "L" : "BE", P + lw + 24, 554, "#fff", C.tile); x.fillStyle = "#fff"; }
    const size = fitFont(x, fullText(tr, C), W - P * 2 + 10, 340, A); x.fillText(bigText(tr, C, ease((t - 0.2) / 1.0)), P - 6, 630 + size * 0.98);
    x.restore();
    x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(P, 1150, W - P * 2, 3);
    x.fillStyle = "#fff"; x.font = F(700, 38); x.fillText(tr ? `Round P&L ${GB.money(GB.pnl(m))}` : statLine(m), P, 1226);
    x.fillStyle = "rgba(255,255,255,.75)"; x.font = F(600, 30); x.fillText(tr ? statLine(m) : GB.serverName(), P, 1280);
    if (tr) { x.textAlign = "right"; x.fillText(GB.serverName(), W - P, 1280); x.textAlign = "left"; }
    x.restore();
  }

  // ---------- one place that decides size + drawing ----------
  const isTall = (s) => s === "photo" || s === "video";       // photo/video cards are always story size
  const sizeOf = (s, story) => [W, isTall(s) || story ? SH : H];
  function render(x, s, t, m, tr, C, story) {
    if (isTall(s)) return drawClean(x, s, t, m, tr, C);
    const card = (xx) => (s === "trade" ? drawTradeFade(xx, t, m, tr, C) : C.classicImg && (xx.clearRect(0, 0, W, H), xx.drawImage(C.classicImg, 0, 0, W, H)));
    if (!story) return card(x);
    x.clearRect(0, 0, W, SH);
    x.save(); x.translate(0, OFF); card(x); x.restore();
  }

  // ---------- saving ----------
  const blobToData = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
  // Phones: share sheet if allowed (has "Save Video"/"Save Image"). Inside Discord that's blocked, so the card
  // is uploaded and opened on our save page in the phone's browser, which has one big Save button.
  const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  GB.savePage = (full) => full.replace(/\/uploads\//, "/save?f=");
  async function saveBlob(blob, name) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    if (!GB.demo && (GB.inDiscord || isPhone)) {
      try {
        const r = await GB.api("card-media", { data: await blobToData(blob) });
        const url = GB.savePage(r.full || location.origin + r.url);
        if (GB.inDiscord && GB.openExternal) { await GB.openExternal(url); return; }
        if (window.open(url, "_blank")) return;
        location.href = url; return;
      } catch (e) { console.error(e); GB.toast(/big/.test(e.message || "") ? e.message : "Couldn't open it. Try again.", true); return; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  }
  const pickMime = () => window.MediaRecorder ? ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) : null;
  async function record(drawAt, w, h, onProgress, bitrate = 14e6) {
    const mime = pickMime(); if (!mime) return null;
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const x = cv.getContext("2d");
    const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate }), chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((res) => (rec.onstop = res));
    drawAt(x, 0); rec.start(200);
    const t0 = performance.now();
    await new Promise((res) => { const step = () => { const t = (performance.now() - t0) / 1000; drawAt(x, Math.min(t, DUR)); onProgress && onProgress(Math.min(1, t / DUR)); if (t < DUR) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
    rec.stop(); await done; stream.getTracks().forEach((tk) => tk.stop());
    return new Blob(chunks, { type: mime.split(";")[0] });
  }
  // Small GIF decoder for phones without ImageDecoder (iPhone Safari, Discord on iOS). Returns full frames as canvases.
  function decodeGif(buf) {
    const b = new Uint8Array(buf); let p = 0;
    const u16 = () => b[p++] | (b[p++] << 8);
    if (String.fromCharCode(b[0], b[1], b[2]) !== "GIF") throw new Error("That isn't a GIF.");
    p = 6; const W = u16(), H = u16(), f = b[p++]; p += 2;
    const readCT = (n) => { const t = []; for (let i = 0; i < n; i++) t.push([b[p++], b[p++], b[p++]]); return t; };
    const gct = f & 0x80 ? readCT(1 << ((f & 7) + 1)) : null;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const cx = cv.getContext("2d");
    const frames = []; let delay = 100, trans = -1, disp = 0;
    const subBlocks = () => { const out = []; let n; while ((n = b[p++])) { for (let i = 0; i < n; i++) out.push(b[p + i]); p += n; } return out; };
    while (p < b.length) {
      const k = b[p++];
      if (k === 0x3b) break;
      if (k === 0x21) { const l = b[p++]; if (l === 0xf9) { p++; const pk = b[p++]; disp = (pk >> 2) & 7; delay = (u16() || 10) * 10; trans = pk & 1 ? b[p] : -1; p += 2; } else subBlocks(); continue; }
      if (k !== 0x2c) break;
      const fx = u16(), fy = u16(), fw = u16(), fh = u16(), pk = b[p++];
      const lct = pk & 0x80 ? readCT(1 << ((pk & 7) + 1)) : null, ct = lct || gct, inter = pk & 0x40;
      const minCode = b[p++], data = subBlocks();
      // LZW
      const px = new Uint8Array(fw * fh); let clear = 1 << minCode, eoi = clear + 1, size = minCode + 1, mask = (1 << size) - 1, next = eoi + 1;
      const pre = new Int32Array(4096), suf = new Uint8Array(4096), stack = new Uint8Array(4097); let prev = -1, first = 0, o = 0, bits = 0, acc = 0, i = 0;
      for (let c = 0; c < clear; c++) suf[c] = c;
      while (o < px.length) {
        while (bits < size && i < data.length) { acc |= data[i++] << bits; bits += 8; }
        if (bits < size) break;
        let code = acc & mask; acc >>= size; bits -= size;
        if (code === clear) { size = minCode + 1; mask = (1 << size) - 1; next = eoi + 1; prev = -1; continue; }
        if (code === eoi) break;
        if (prev === -1) { px[o++] = suf[code]; prev = code; first = code; continue; }
        let sp = 0, cur = code;
        if (code >= next) { stack[sp++] = first; cur = prev; }
        while (cur >= clear) { stack[sp++] = suf[cur]; cur = pre[cur]; }
        first = suf[cur]; stack[sp++] = first;
        while (sp && o < px.length) px[o++] = stack[--sp];
        if (next < 4096) { pre[next] = prev; suf[next] = first; next++; if (next > mask && size < 12) { size++; mask = (1 << size) - 1; } }
        prev = code;
      }
      const before = disp === 3 ? cx.getImageData(0, 0, W, H) : null;
      const img = cx.getImageData(fx, fy, fw, fh), d = img.data;
      const rows = inter ? [...Array(fh).keys()].filter((y) => y % 8 === 0).concat([...Array(fh).keys()].filter((y) => y % 8 === 4), [...Array(fh).keys()].filter((y) => y % 4 === 2), [...Array(fh).keys()].filter((y) => y % 2 === 1)) : null;
      for (let r = 0; r < fh; r++) { const y = rows ? rows[r] : r; for (let x = 0; x < fw; x++) { const v = px[r * fw + x]; if (v === trans || !ct || !ct[v]) continue; const q = (y * fw + x) * 4; d[q] = ct[v][0]; d[q + 1] = ct[v][1]; d[q + 2] = ct[v][2]; d[q + 3] = 255; } }
      cx.putImageData(img, fx, fy);
      const fr = document.createElement("canvas"); fr.width = W; fr.height = H; fr.getContext("2d").drawImage(cv, 0, 0);
      frames.push({ img: fr, d: delay / 1000 });
      if (disp === 2) cx.clearRect(fx, fy, fw, fh); else if (disp === 3 && before) cx.putImageData(before, 0, 0);
      delay = 100; trans = -1; disp = 0;
      if (frames.length >= 300) break;
    }
    if (!frames.length) throw new Error("Couldn't read that GIF.");
    return frames;
  }
  // Your clip becomes a 5-second 1080x1920 file on the phone (full story quality, plays everywhere). Short clips loop.
  // Pick which part of a video to use (up to 5 seconds). Resolves {start, len}, or null if they cancel.
  function trimVideo(file) {
    return new Promise(async (resolve) => {
      const url = URL.createObjectURL(file);
      let v; try { v = await prepVideo(url); } catch (e) { URL.revokeObjectURL(url); return resolve({ start: 0, len: DUR }); }
      const dur = v.duration || 0;
      if (!isFinite(dur) || dur <= 1.5) { v.pause(); v.remove(); URL.revokeObjectURL(url); return resolve({ start: 0, len: Math.min(DUR, dur || DUR) }); }
      v.pause(); v.remove();
      let len = Math.min(DUR, dur), start = 0;
      const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
      const w = document.createElement("div"); w.className = "gb-ov2";
      w.innerHTML = `<div class="gb-ovin" role="dialog" aria-label="Trim your video"><h3 class="gb-h">Trim your video</h3><p class="gb-mut gb-sm">Slide to pick the part you want. Cards use up to 5 seconds.</p>
        <video class="gb-trimv" src="${url}" muted playsinline autoplay></video>
        <div class="gb-trim"><div class="gb-trimbar"><i class="win"></i><b class="ph"></b></div><input type="range" min="0" max="${Math.max(0, dur - len).toFixed(2)}" step="0.05" value="0" aria-label="Start time"></div>
        <div class="gb-trimrow"><span class="gb-trimt"></span><div class="gb-trimlen" role="group" aria-label="Length">${[2, 3, 4, 5].filter((n) => n <= Math.ceil(dur)).map((n) => `<button data-l="${n}" class="${Math.min(n, dur) === len ? "on" : ""}">${n}s</button>`).join("")}</div></div>
        <div class="gb-ovbtns"><button class="gb-btn gb-ghost" data-x="no">Cancel</button><button class="gb-btn" data-x="ok">Use this part</button></div></div>`;
      document.body.append(w); requestAnimationFrame(() => w.classList.add("on"));
      const pv = w.querySelector("video"), rg = w.querySelector('input[type=range]'), win = w.querySelector(".win"), ph = w.querySelector(".ph"), tt = w.querySelector(".gb-trimt");
      const show = () => { win.style.left = (start / dur) * 100 + "%"; win.style.width = (len / dur) * 100 + "%"; tt.textContent = `${fmt(start)} – ${fmt(start + len)}`; };
      const seek = () => { try { pv.currentTime = start; pv.play().catch(() => {}); } catch (e) {} };
      let raf = 0; const tick = () => { if (pv.currentTime >= start + len || pv.currentTime < start - 0.3) { pv.currentTime = start; } ph.style.left = (pv.currentTime / dur) * 100 + "%"; raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick);
      rg.oninput = () => { start = +rg.value; show(); seek(); };
      w.querySelectorAll("[data-l]").forEach((b) => (b.onclick = () => { len = Math.min(+b.dataset.l, dur); rg.max = Math.max(0, dur - len).toFixed(2); start = Math.min(start, +rg.max); rg.value = start; w.querySelectorAll("[data-l]").forEach((x) => x.classList.toggle("on", x === b)); show(); seek(); }));
      const end = (val) => { cancelAnimationFrame(raf); pv.pause(); w.classList.remove("on"); setTimeout(() => { w.remove(); URL.revokeObjectURL(url); }, 200); resolve(val); };
      w.querySelector('[data-x="no"]').onclick = () => end(null);
      w.querySelector('[data-x="ok"]').onclick = () => end({ start, len });
      show(); seek();
    });
  }
  async function shrinkClip(file, onProgress, cut = { start: 0, len: DUR }) {
    let drawFrame, cleanup = () => {};
    if (file.type === "image/gif") {
      let frames = [];
      if ("ImageDecoder" in window) {
        try { const dec = new ImageDecoder({ data: await file.arrayBuffer(), type: "image/gif" }); await dec.tracks.ready;
          const n = dec.tracks.selectedTrack.frameCount;
          for (let i = 0; i < n && i < 300; i++) { const { image } = await dec.decode({ frameIndex: i }); frames.push({ img: image, d: (image.duration || 100000) / 1e6 }); } } catch (e) { frames = []; }
      }
      if (!frames.length) frames = decodeGif(await file.arrayBuffer());
      const total = frames.reduce((a, f) => a + f.d, 0) || 1;
      drawFrame = (x, t) => { let tt = t % total, i = 0; while (i < frames.length - 1 && tt > frames[i].d) { tt -= frames[i].d; i++; } coverDraw(x, frames[i].img, 0, 0, 1080, 1920); };
      cleanup = () => frames.forEach((f) => f.img.close && f.img.close());
    } else {
      const url = URL.createObjectURL(file), v = await prepVideo(url);
      v.currentTime = cut.start; await new Promise((r) => { const ok = () => { v.removeEventListener("seeked", ok); r(); }; v.addEventListener("seeked", ok); setTimeout(ok, 800); }); await v.play().catch(() => {});
      drawFrame = (x) => { if (v.currentTime >= cut.start + cut.len) v.currentTime = cut.start; const f = vidFrame(v); if (f) coverDraw(x, f, 0, 0, 1080, 1920); };
      cleanup = () => { v.pause(); v.remove(); URL.revokeObjectURL(url); };
    }
    if (!pickMime()) { cleanup(); return file.size < 19e6 && /video\/(mp4|webm)/.test(file.type) ? file : null; }
    const blob = await record((x, t) => { x.fillStyle = "#000"; x.fillRect(0, 0, 1080, 1920); drawFrame(x, t); }, 1080, 1920, onProgress, 12e6);
    cleanup(); return blob;
  }

  // ---------- the picker ----------
  GB.showPnlCard = async (m, tr) => {
    const me = GB.me(), mine = !!(me && me.id === m.id);
    GB.modal(`<h3 class="gb-h">${tr ? "Trade card" : esc(m.name) + "'s P&L card"}</h3><p class="gb-mut">Classic, your own photo or video, or your trade faded into the card.</p>
      <div class="gbc-prev" id="gbcPrev"><span class="gb-mut">Making your card…</span></div>
      <div class="gbc-edit" id="gbcEdit" hidden><button class="gb-btn gb-ghost" id="gbcChange"></button><button class="gb-btn gb-ghost" id="gbcRemove">🗑 Remove</button></div>
      <div class="gbc-styles" id="gbcStyles"></div>
      <input type="file" accept="image/*" id="gbcFile" hidden><input type="file" accept="video/*,image/gif" id="gbcVid" hidden>
      <div class="gbc-actions"><button class="gb-btn" id="gbcSave">Save image</button><button class="gb-btn gbc-story" id="gbcStory">📲 Story</button></div>
      <p class="gb-mut gb-sm" id="gbcHint"></p>`);
    const C = await setup(m, tr);
    const classicURL = await GB.pnlCard(m, tr);
    C.classicImg = await loadImg(classicURL);
    const prev = document.getElementById("gbcPrev"), list = document.getElementById("gbcStyles"), saveB = document.getElementById("gbcSave"), storyB = document.getElementById("gbcStory"), hint = document.getElementById("gbcHint");
    const has = { photo: () => !!C.photo, video: () => !!C.vid, trade: () => !!C.ghost };
    const NAMES = { classic: "Classic", photo: "Your photo", video: "Video / GIF", trade: "Trade fade" };
    const EMPTY = { photo: "＋ Photo", video: "＋ Video / GIF" };
    const styles = ["classic", "photo", "video", "trade"].filter((s) => s === "classic" || (s === "trade" ? has.trade() : mine || has[s]()));
    const moving = (s) => s === "video" && has.video();
    let style = store.get("gb_card_style") || "classic";
    if (!styles.includes(style) || (style !== "classic" && !has[style]())) style = "classic";

    list.innerHTML = styles.map((s) => `<button class="gbc-chip" data-s="${s}" aria-label="${NAMES[s]}"><canvas width="135" height="169"></canvas><span></span></button>`).join("");
    const thumb = (s) => {
      const b = list.querySelector(`[data-s="${s}"]`); if (!b) return;
      b.querySelector("span").textContent = EMPTY[s] && !has[s]() ? EMPTY[s] : NAMES[s];
      b.querySelector("i")?.remove(); if (moving(s)) b.insertAdjacentHTML("beforeend", "<i>▶</i>");
      const cx = b.querySelector("canvas").getContext("2d"); cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, 135, 169);
      if (EMPTY[s] && !has[s]()) { cx.fillStyle = "#141416"; cx.fillRect(0, 0, 135, 169); cx.fillStyle = "#8b8b92"; cx.font = A(54); cx.textAlign = "center"; cx.fillText("+", 67, 104); return; }
      const k = 135 / W, [, h] = sizeOf(s); cx.setTransform(k, 0, 0, k, 0, (169 - h * k) / 2); render(cx, s, 9, m, tr, C);
    };
    styles.forEach(thumb);
    list.querySelectorAll(".gbc-chip").forEach((b) => (b.onclick = () => {
      const s = b.dataset.s;
      if (s === "photo" && !has.photo()) return mine && document.getElementById("gbcFile").click();
      if (s === "video" && !has.video()) return mine && document.getElementById("gbcVid").click();
      pick(s);
    }));

    let raf = 0;
    function pick(s) {
      style = s; store.set("gb_card_style", s);
      list.querySelectorAll(".gbc-chip").forEach((b) => b.classList.toggle("on", b.dataset.s === s));
      cancelAnimationFrame(raf);
      if (s === "video" && C.vid) C.vid.play().catch(() => {});
      const [w, h] = sizeOf(s);
      prev.innerHTML = `<canvas width="${w}" height="${h}" class="${h === SH ? "tall" : ""}"></canvas>`;
      const cv = prev.querySelector("canvas"), x = cv.getContext("2d"), t0 = performance.now();
      const loop = () => { if (!cv.isConnected) return; render(x, s, moving(s) ? (performance.now() - t0) / 1000 : 9, m, tr, C); if (moving(s)) raf = requestAnimationFrame(loop); };
      loop();
      const edit = document.getElementById("gbcEdit"), own = mine && (s === "photo" || s === "video") && has[s]();
      edit.hidden = !own;
      if (own) document.getElementById("gbcChange").textContent = s === "photo" ? "🔁 Change photo" : "🔁 Change video";
      const vid = moving(s) && pickMime();
      saveB.textContent = vid ? "Save video" : "Save image";
      hint.textContent = s === "video" ? (GB.inDiscord ? "Saves a 5-second 1080p video. Opens in your browser, then tap Save video." : "Saves a 5-second 1080p video, story size.") : s === "photo" ? "Story size, ready for Instagram." : s === "trade" ? (tr ? "Uses the screenshot from this trade." : "Uses your latest trade screenshot.") : GB.inDiscord ? "Opens in your browser, then tap Save image." : "";
    }

    // uploads
    document.getElementById("gbcFile").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.type === "image/gif") { e.target.value = ""; return useClip(f); }
      e.target.value = "";
      const data = await GB.cropImage(f, { aspect: 1080 / 1920, round: false, out: 1080, title: "Crop your card photo" }); if (!data) return;
      try { const r = await GB.api("card-bg", { image: data }); m.cardBg = r.url || data; } catch (err) { return GB.toast(err.message, true); }
      C.photo = await loadImg(data); thumb("photo"); pick("photo"); GB.toast("Photo saved. It's your card background now."); e.target.value = "";
    };
    document.getElementById("gbcVid").onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) await useClip(f); };
    async function useClip(f) {
      const lab = list.querySelector('[data-s="video"] span');
      let cut = { start: 0, len: DUR };
      if (f.type !== "image/gif") { cut = await trimVideo(f); if (!cut) return; }
      lab.textContent = "Loading…";
      try {
        const blob = await shrinkClip(f, (p) => (lab.textContent = `Prepping ${Math.round(p * 100)}%`), cut);
        if (!blob) throw new Error("This phone can't process that clip. Try a different video.");
        lab.textContent = "Uploading…";
        const r = await GB.api("card-vid", { data: await blobToData(blob) });
        const src = r.url || URL.createObjectURL(blob);
        if (C.vid) { C.vid.pause(); C.vid.remove(); }
        m.cardVid = src; delete vidCache[src]; C.vid = await loadVid(src);
        thumb("video"); pick("video"); GB.toast(f.type === "image/gif" ? "GIF saved. It's your card background now." : "Video saved. It's your card background now.");
      } catch (err) { thumb("video"); GB.toast(err.message || "Couldn't use that video.", true); }
    }
    document.getElementById("gbcChange").onclick = () => document.getElementById(style === "photo" ? "gbcFile" : "gbcVid").click();
    document.getElementById("gbcRemove").onclick = async () => {
      const kind = style;
      try { await GB.api("card-bg/remove", { kind }); } catch (err) { return GB.toast(err.message, true); }
      if (kind === "photo") { m.cardBg = null; C.photo = null; } else { if (C.vid) { C.vid.pause(); C.vid.remove(); } m.cardVid = null; C.vid = null; }
      thumb(kind); pick("classic"); GB.toast(kind === "photo" ? "Photo removed." : "Video removed.");
    };

    // save + story
    const fname = `${m.name.replace(/[^\w-]/g, "")}-${tr ? "trade" : "pnl"}`;
    async function make(story, onProgress) {
      const [w, h] = sizeOf(style, story);
      if (moving(style) && pickMime()) return record((x, t) => render(x, style, t, m, tr, C, story), w, h, onProgress);
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h; render(cv.getContext("2d"), style, 9, m, tr, C, story);
      return new Promise((r) => cv.toBlob(r, "image/png"));
    }
    const ext = (b) => (b.type.includes("mp4") ? "mp4" : b.type.includes("webm") ? "webm" : "png");
    saveB.onclick = async () => {
      saveB.disabled = true;
      try {
        if (style === "classic") { saveB.textContent = "Opening…"; await GB.saveImage(classicURL, fname + ".png"); }
        else { const b = await make(false, (p) => (saveB.textContent = `Recording… ${Math.round(p * 100)}%`)); saveB.textContent = "Opening…"; if (b) await saveBlob(b, `${fname}.${ext(b)}`); }
      } catch (e) { console.error(e); GB.toast("Couldn't save it. Try again.", true); }
      finally { saveB.disabled = false; pick(style); }
    };
    storyB.onclick = async () => {
      storyB.disabled = true; const lab = storyB.textContent;
      try { const b = await make(true, (p) => (storyB.textContent = `${Math.round(p * 100)}%`)); storyB.textContent = "Opening…"; if (b) await saveBlob(b, `${fname}-story.${ext(b)}`); }
      catch (e) { console.error(e); GB.toast("Couldn't make the story. Try again.", true); }
      finally { storyB.disabled = false; storyB.textContent = lab; }
    };
    pick(style);
  };
  // Shared with the Kept card menu: pick a clip, trim it, shrink it, upload it.
  GB._vid = { record, pickMime, loadVid, saveBlob, DUR,
    async upload(f, onStep) {
      let cut = { start: 0, len: DUR };
      if (f.type !== "image/gif") { cut = await trimVideo(f); if (!cut) return null; }
      const blob = await shrinkClip(f, (p) => onStep && onStep(`Prepping ${Math.round(p * 100)}%`), cut);
      if (!blob) throw new Error("This phone can't process that clip. Try a different video.");
      onStep && onStep("Uploading…");
      const r = await GB.api("card-vid", { data: await blobToData(blob) });
      const src = r.url || URL.createObjectURL(blob), m = GB.me(); if (m) m.cardVid = src; delete vidCache[src];
      return src;
    } };
})();
