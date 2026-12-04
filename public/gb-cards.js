// Grind Board P&L card styles:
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
    x.textAlign = "right"; x.fillStyle = "#fff"; x.font = F(800, 29); x.fillText("🔥 Grind Board", W - 72, 292);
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
    x.textAlign = "center"; x.fillStyle = "rgba(255,255,255,.55)"; x.font = F(600, 25); x.fillText("NqJonn's Community", W / 2, 1830); x.textAlign = "left";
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
    const R = GB.state().round, cx = 60, cy = 160, cw = W - 120, ch = 1020;
    x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    x.fillStyle = "#f4f4f5"; x.font = F(800, 38); x.fillText("🔥 Grind Board", 70, 112);
    x.fillStyle = "#8b8b92"; x.font = F(600, 30); x.textAlign = "right"; x.fillText(tr ? `Day ${tr.day} of ${R.length}` : `Round ${R.number} · Day ${R.day} of ${R.length}`, W - 70, 112); x.textAlign = "left";
    x.save(); x.shadowColor = `rgba(${C.rgb},.5)`; x.shadowBlur = 90; x.shadowOffsetY = 30; x.fillStyle = C.tile; rr(x, cx, cy, cw, ch, 60); x.fill(); x.restore();
    x.save(); rr(x, cx, cy, cw, ch, 60); x.clip();
    const sh = x.createLinearGradient(0, cy, 0, cy + 220); sh.addColorStop(0, "rgba(255,255,255,.14)"); sh.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = sh; x.fillRect(cx, cy, cw, 220);
    if (C.ghost) { const gw = cw + 80, gh = gw * C.ghost.height / C.ghost.width; x.globalAlpha = 0.3; x.drawImage(C.ghost, cx - 40, cy + 190 + Math.max(0, (640 - gh) / 2), gw, Math.min(gh, 760)); x.globalAlpha = 1; }
    x.restore();
    avatar(x, m, C, cx + 110, cy + 120, 56);
    x.fillStyle = "#fff"; fitFont(x, m.name, 640, 58, (n) => F(800, n)); x.fillText(m.name, cx + 194, cy + 116);
    x.fillStyle = "rgba(255,255,255,.88)"; x.font = F(700, 30); x.fillText(`🔥 ${GB.streak(m)}-day streak`, cx + 194, cy + 160);
    const k = ease(t / 0.7);
    x.save(); x.globalAlpha = Math.max(k, 0.001);
    x.fillStyle = "#fff"; fitFont(x, label(tr, C), cw - 260, 48, (n) => F(700, n)); x.fillText(label(tr, C), cx + 56, cy + 520);
    if (tr) { const lw = x.measureText(label(tr, C)).width; pill(x, C.res === "win" ? "W" : C.res === "loss" ? "L" : "BE", cx + 56 + lw + 22, cy + 474, "#fff", C.tile); x.fillStyle = "#fff"; }
    const size = fitFont(x, fullText(tr, C), cw - 110, 290, A); x.fillText(bigText(tr, C, ease((t - 0.2) / 1.0)), cx + 50, cy + 540 + size * 0.95);
    x.fillStyle = "#fff"; x.font = F(700, 36); x.fillText(tr ? `Round ${GB.money(GB.pnl(m))}` : statLine(m), cx + 56, cy + ch - 70);
    x.restore();
    x.fillStyle = "#6b6b72"; x.font = F(600, 28); x.textAlign = tr ? "right" : "center"; x.fillText("NqJonn's Community", tr ? W - 70 : W / 2, 1262);
    if (tr) { x.textAlign = "left"; x.fillText(statLine(m), 70, 1262); } x.textAlign = "left";
  }

  // ---------- one place that decides size + drawing ----------
  const isTall = (s) => s === "photo" || s === "video";       // photo/video cards are always story size
  const sizeOf = (s, story) => [W, isTall(s) || story ? SH : H];
  function render(x, s, t, m, tr, C, story) {
    if (isTall(s)) return drawClean(x, s, t, m, tr, C);
    const card = (xx) => (s === "trade" ? drawTradeFade(xx, t, m, tr, C) : C.classicImg && xx.drawImage(C.classicImg, 0, 0, W, H));
    if (!story) return card(x);
    x.fillStyle = "#000"; x.fillRect(0, 0, W, SH);
    const g = x.createRadialGradient(W / 2, SH / 2, 0, W / 2, SH / 2, 900); g.addColorStop(0, `rgba(${C.rgb},.2)`); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, SH);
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
  // Your clip becomes a 5-second 1080x1920 file on the phone (full story quality, plays everywhere). Short clips loop.
  async function shrinkClip(file, onProgress) {
    let drawFrame, cleanup = () => {};
    if (file.type === "image/gif") {
      if (!("ImageDecoder" in window)) throw new Error("GIFs aren't supported on this device. Try a video instead.");
      const dec = new ImageDecoder({ data: await file.arrayBuffer(), type: "image/gif" }); await dec.tracks.ready;
      const n = dec.tracks.selectedTrack.frameCount, frames = [];
      for (let i = 0; i < n && i < 300; i++) { const { image } = await dec.decode({ frameIndex: i }); frames.push({ img: image, d: (image.duration || 100000) / 1e6 }); }
      const total = frames.reduce((a, f) => a + f.d, 0) || 1;
      drawFrame = (x, t) => { let tt = t % total, i = 0; while (i < frames.length - 1 && tt > frames[i].d) { tt -= frames[i].d; i++; } coverDraw(x, frames[i].img, 0, 0, 1080, 1920); };
      cleanup = () => frames.forEach((f) => f.img.close && f.img.close());
    } else {
      const url = URL.createObjectURL(file), v = await prepVideo(url);
      v.currentTime = 0; await v.play().catch(() => {});
      drawFrame = (x) => { const f = vidFrame(v); if (f) coverDraw(x, f, 0, 0, 1080, 1920); };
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
    const NAMES = { classic: "Classic", photo: "Your photo", video: "Your video", trade: "Trade fade" };
    const EMPTY = { photo: "＋ Photo", video: "＋ Video" };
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
      const im = await loadImg(URL.createObjectURL(f)); if (!im) return GB.toast("Couldn't read that image.", true);
      const sc = Math.min(1, 1920 / Math.max(im.width, im.height)), cv = document.createElement("canvas"); cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
      const data = cv.toDataURL("image/jpeg", 0.9);
      try { const r = await GB.api("card-bg", { image: data }); m.cardBg = r.url || data; } catch (err) { return GB.toast(err.message, true); }
      C.photo = await loadImg(data); thumb("photo"); pick("photo"); GB.toast("Photo saved. It's your card background now."); e.target.value = "";
    };
    document.getElementById("gbcVid").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const lab = list.querySelector('[data-s="video"] span'); lab.textContent = "Loading…";
      try {
        const blob = await shrinkClip(f, (p) => (lab.textContent = `Prepping ${Math.round(p * 100)}%`));
        if (!blob) throw new Error("This phone can't process that clip. Try a different video.");
        lab.textContent = "Uploading…";
        const r = await GB.api("card-vid", { data: await blobToData(blob) });
        const src = r.url || URL.createObjectURL(blob);
        if (C.vid) { C.vid.pause(); C.vid.remove(); }
        m.cardVid = src; delete vidCache[src]; C.vid = await loadVid(src);
        thumb("video"); pick("video"); GB.toast("Video saved. It's your card background now.");
      } catch (err) { thumb("video"); GB.toast(err.message || "Couldn't use that video.", true); }
      e.target.value = "";
    };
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
})();
