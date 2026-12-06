// Kept: the full-screen "Log a trade" screen. Your glass card sits on top and fills in live as you type;
// pick Win / Loss / Break-even and the whole screen takes that colour. "Lock it in" posts it, then the reveal plays.
(() => {
  const GB = window.GB; if (!GB || !GB._kept) return;
  const K = GB._kept, esc = GB.esc;
  const parse = (pnl, result) => { const s = String(pnl || "").replace(/,/g, ""); if (/\dR\b/i.test(s) && !s.includes("$")) return null; const m = s.match(/([+-])?\s*\$?\s*(\d+(?:\.\d+)?)\s*(k)?/i); if (!m) return null; let v = parseFloat(m[2]) * (m[3] ? 1000 : 1); if (m[1] === "-" || (result === "loss" && m[1] !== "+")) v = -Math.abs(v); return v; };
  const css = `
.kl{position:fixed;inset:0;z-index:390;display:flex;justify-content:center;font-family:Poppins,Outfit,system-ui,sans-serif;color:#fff;--rc:46,232,138}
.kl[data-r=loss]{--rc:255,77,94}.kl[data-r=be]{--rc:161,161,170}
.kl .bk{position:absolute;inset:0;background:radial-gradient(70% 50% at 50% 0%,rgba(var(--rc),.22),transparent 70%),rgba(4,4,6,.94);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);transition:background .5s;opacity:0;animation:klIn .35s forwards}
.kl .sc{position:relative;width:min(560px,100%);height:100%;overflow-y:auto;padding:16px 16px 120px;overscroll-behavior:contain}
.kl .top{display:flex;align-items:center;justify-content:space-between;margin:2px 2px 12px}.kl .top b{font:700 20px Poppins,sans-serif;letter-spacing:-.02em}
.kl .x{min-height:40px;padding:0 14px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);color:#d4d4d8;font:600 13px Poppins,sans-serif;cursor:pointer}
.kl .pv{position:sticky;top:-16px;z-index:2;padding:4px 0 12px;background:linear-gradient(rgba(4,4,6,.0),rgba(4,4,6,.0));transform:translateY(-24px) scale(.94);opacity:0;animation:klCard .7s .1s cubic-bezier(.16,1.3,.3,1) forwards}
.kl .pv canvas{display:block;width:100%;height:auto;filter:drop-shadow(0 24px 40px rgba(0,0,0,.55)) drop-shadow(0 0 40px rgba(var(--rc),.2));transition:filter .5s}
.kl .f{display:grid;gap:12px}
.kl .f>*{opacity:0;transform:translateY(14px);animation:klUp .5s cubic-bezier(.2,1,.3,1) forwards}
.kl .rs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.kl .rs button{min-height:64px;border-radius:18px;border:1.5px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#e4e4e7;font:700 15px Poppins,sans-serif;cursor:pointer;display:grid;place-items:center;gap:2px;transition:all .25s}
.kl .rs button i{font-style:normal;font-size:20px;line-height:1}
.kl .rs button.on{transform:translateY(-2px)}
.kl .rs button.on.win{background:rgba(46,232,138,.16);border-color:#2ee88a;color:#2ee88a;box-shadow:0 10px 30px -10px rgba(46,232,138,.6)}
.kl .rs button.on.loss{background:rgba(255,77,94,.16);border-color:#ff4d5e;color:#ff6b79;box-shadow:0 10px 30px -10px rgba(255,77,94,.6)}
.kl .rs button.on.be{background:rgba(255,255,255,.12);border-color:#d4d4d8;color:#fff}
.kl label.fl{display:grid;gap:6px;font:500 12px Poppins,sans-serif;color:#a1a1aa}
.kl input.in{width:100%;min-height:50px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#fff;padding:0 14px;font:500 16px Poppins,sans-serif;outline:none;transition:border-color .2s,background .2s}
.kl input.in:focus{border-color:rgb(var(--rc));background:rgba(255,255,255,.08)}
.kl input.big{min-height:64px;font:700 28px Poppins,sans-serif;letter-spacing:-.02em}
.kl .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
.kl .seg{display:flex;gap:8px}.kl .seg button{flex:1;min-height:46px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#d4d4d8;font:600 14px Poppins,sans-serif;cursor:pointer;transition:all .2s}
.kl .seg button.on{background:#fff;color:#000;border-color:#fff}
.kl .acc{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:56px;padding:0 8px 0 14px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);font:600 14px Poppins,sans-serif}
.kl .acc small{display:block;font:500 11px Poppins,sans-serif;color:#8b8b92}
.kl .st{display:flex;align-items:center;gap:6px}.kl .st button{width:42px;height:42px;border-radius:12px;border:0;background:rgba(255,255,255,.1);color:#fff;font:700 20px Poppins,sans-serif;cursor:pointer}.kl .st b{min-width:30px;text-align:center;font:700 18px Poppins,sans-serif}
.kl .gr{display:flex;gap:6px}.kl .gr button{flex:1;min-height:46px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#d4d4d8;font:800 16px Poppins,sans-serif;cursor:pointer}
.kl .gr button.on{background:rgb(var(--rc));color:#06130b;border-color:transparent}
.kl .md{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.kl .md button{min-height:58px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#d4d4d8;font:600 11px Poppins,sans-serif;cursor:pointer;display:grid;place-items:center;gap:2px}.kl .md button span{font-size:20px}
.kl .md button.on{border-color:#fff;background:rgba(255,255,255,.14);color:#fff}
.kl .shot{position:relative;display:grid;place-items:center;min-height:84px;border-radius:16px;border:1.5px dashed rgba(255,255,255,.22);color:#a1a1aa;font:600 14px Poppins,sans-serif;cursor:pointer;overflow:hidden;text-align:center;padding:10px}
.kl .shot.hov{border-color:rgb(var(--rc));color:#fff}
.kl .shot img{display:block;width:100%;max-height:220px;object-fit:cover;border-radius:10px}
.kl .shot .rm{position:absolute;top:8px;right:8px;width:34px;height:34px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;font-size:16px;cursor:pointer}
.kl .lab{font:600 12px Poppins,sans-serif;color:#a1a1aa;margin:2px 2px -4px}
.kl .err{min-height:18px;margin:0;color:#ff6b79;font:600 13px Poppins,sans-serif;text-align:center}
.kl .go{position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translate(-50%,30px);opacity:0;width:min(528px,calc(100% - 32px));min-height:60px;border-radius:999px;border:0;background:rgb(var(--rc));color:#06130b;font:700 18px Poppins,sans-serif;cursor:pointer;box-shadow:0 18px 40px -12px rgba(var(--rc),.8);animation:klGo .5s .45s cubic-bezier(.2,1.3,.3,1) forwards;transition:background .4s,box-shadow .4s;overflow:hidden}
.kl[data-r=loss] .go{color:#fff}
.kl .go:before{content:"";position:absolute;top:0;bottom:0;left:-40%;width:30%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-18deg);animation:klSh 2.6s 1.2s infinite}
.kl .go:disabled{opacity:.7}
.kl .off{display:grid;place-items:center;text-align:center;gap:6px;min-height:50vh;color:#a1a1aa}.kl .off b{font:700 22px Poppins,sans-serif;color:#fff}
.kl.out{animation:klOut .3s forwards}
@keyframes klIn{to{opacity:1}}@keyframes klCard{to{transform:none;opacity:1}}@keyframes klUp{to{opacity:1;transform:none}}
@keyframes klGo{to{transform:translate(-50%,0);opacity:1}}@keyframes klSh{0%{left:-40%}40%,100%{left:130%}}@keyframes klOut{to{opacity:0;transform:scale(.98)}}
@media (prefers-reduced-motion:reduce){.kl *{animation:none!important;transition:none!important}.kl .bk,.kl .pv,.kl .f>*{opacity:1;transform:none}.kl .go{opacity:1;transform:translate(-50%,0)}}`;
  let styled = false;

  GB.openLog = async () => {
    const me = GB.me(); if (!me) return GB.openProfile();
    if (!styled) { const s = document.createElement("style"); s.textContent = css; document.head.append(s); styled = true; }
    document.querySelector(".kl")?.remove();
    const d = { result: "win", title: "", pnl: "", rr: "", side: null, accounts: me.accounts || 1, grade: null, mood: null, img: null };
    try { Object.assign(d, JSON.parse(sessionStorage.getItem("kept_log_draft") || "{}"), { img: null }); } catch (e) {}
    const saveDraft = () => { try { const { img, ...rest } = d; sessionStorage.setItem("kept_log_draft", JSON.stringify(rest)); } catch (e) {} };
    const el = document.createElement("div"); el.className = "kl"; el.dataset.r = d.result; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Log a trade");
    const off = GB.offToday && GB.offToday(me);
    const delay = (i) => `style="animation-delay:${0.18 + i * 0.05}s"`;
    el.innerHTML = `<div class="bk"></div><div class="sc"><div class="top"><b>Log a trade</b><button class="x" data-k="close">Close</button></div>
${off ? `<div class="off"><span style="font-size:42px">🌴</span><b>${off === "Skip day" ? "You're taking today off" : "Day off"}</b><span>${off === "Skip day" ? "Undo your skip day to log a trade." : "Markets are closed, so trades are off today."}</span></div>` : `
<div class="pv"><canvas width="${K.W}" height="${K.H}" aria-label="Card preview"></canvas></div>
<div class="f">
  <div class="rs" role="group" aria-label="Result" ${delay(0)}>${[["win", "🟢", "Win"], ["loss", "🔴", "Loss"], ["be", "⚪", "Break-even"]].map(([k, i, l]) => `<button class="${k} ${d.result === k ? "on" : ""}" data-r="${k}" aria-pressed="${d.result === k}"><i>${i}</i>${l}</button>`).join("")}</div>
  <label class="fl" ${delay(1)}>Trade<input class="in" id="klT" maxlength="40" placeholder="NQ long" value="${esc(d.title)}" autocomplete="off"></label>
  <div class="two" ${delay(2)}><label class="fl">P&amp;L<input class="in big" id="klP" maxlength="20" inputmode="decimal" placeholder="+450" value="${esc(d.pnl)}" autocomplete="off"></label><label class="fl">R:R<input class="in big" id="klR" maxlength="12" placeholder="2R" value="${esc(d.rr)}" autocomplete="off"></label></div>
  <div class="seg" role="group" aria-label="Long or short" ${delay(3)}>${[["long", "📈 Long"], ["short", "📉 Short"]].map(([k, l]) => `<button data-s="${k}" class="${d.side === k ? "on" : ""}" aria-pressed="${d.side === k}">${l}</button>`).join("")}</div>
  <div class="acc" ${delay(4)}><span>Accounts<small>Copy trading? It multiplies your P&amp;L.</small></span><span class="st"><button data-a="-" aria-label="Fewer accounts">−</button><b id="klA">${d.accounts}</b><button data-a="+" aria-label="More accounts">+</button></span></div>
  <span class="lab" ${delay(5)}>Grade it</span><div class="gr" role="group" aria-label="Trade grade" ${delay(5)}>${"ABCDF".split("").map((g) => `<button data-g="${g}" class="${d.grade === g ? "on" : ""}" aria-pressed="${d.grade === g}">${g}</button>`).join("")}</div>
  <span class="lab" ${delay(6)}>How did you feel?</span><div class="md" role="group" aria-label="Mood" ${delay(6)}>${Object.entries(GB.MOODS || {}).map(([k, [e, l]]) => `<button data-m="${k}" class="${d.mood === k ? "on" : ""}" aria-pressed="${d.mood === k}"><span>${e}</span>${l}</button>`).join("")}</div>
  <label class="shot" id="klS" ${delay(7)}><input type="file" accept="image/*" hidden id="klF"><span>📎 Add a chart screenshot <span style="opacity:.6">(optional)</span><br><small style="opacity:.6">It goes on the proof wall</small></span></label>
  <p class="err" id="klE"></p>
</div>
<button class="go" data-k="go">Lock it in</button>`}</div>`;
    document.body.append(el);
    const cv = el.querySelector(".pv canvas");
    const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 280); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); }; document.addEventListener("keydown", onKey);
    el.querySelector("[data-k=close]").onclick = close;
    if (off) return;

    // live card preview
    let st = K.getStyle(); const [photo, avatar] = await Promise.all([K.load(me.cardBg || me.avatar), K.load(me.avatar)]); const bg = K.background(st, photo);
    let raf = 0;
    const draw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const one = parse(d.pnl, d.result), num = one == null ? null : one * (me.pnlShow === "one" ? 1 : d.accounts);
      const t = { result: d.result, title: d.title || "Your trade", pnl: d.pnl, pnlNum: num, rr: d.rr || null, accounts: d.accounts };
      const det = K.details(me, t); if (num == null) det.pnl = d.result === "be" ? "$0" : d.pnl || "+$0";
      K.paint(cv, bg, st, det, avatar, 1, 1);
    }); };
    try { await document.fonts.load("600 60px Poppins"); } catch (e) {}
    draw();

    const set = (k, v) => { d[k] = v; saveDraft(); draw(); };
    el.querySelector(".rs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const pi = el.querySelector("#klP"); if (b.dataset.r === "loss" && /^\s*\+/.test(d.pnl)) d.pnl = d.pnl.replace(/^\s*\+/, "-"); else if (b.dataset.r === "win" && /^\s*-/.test(d.pnl)) d.pnl = d.pnl.replace(/^\s*-/, "+"); else if (b.dataset.r === "be") d.pnl = ""; pi.value = d.pnl;
      set("result", b.dataset.r); el.dataset.r = d.result; el.querySelectorAll(".rs button").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); };
    el.querySelector("#klT").oninput = (e) => set("title", e.target.value);
    el.querySelector("#klP").oninput = (e) => set("pnl", e.target.value);
    el.querySelector("#klR").oninput = (e) => set("rr", e.target.value);
    el.querySelector(".seg").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const v = d.side === b.dataset.s ? null : b.dataset.s; set("side", v); el.querySelectorAll(".seg button").forEach((x) => { x.classList.toggle("on", x.dataset.s === v); x.setAttribute("aria-pressed", x.dataset.s === v); }); };
    el.querySelector(".st").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; set("accounts", Math.max(1, Math.min(50, d.accounts + (b.dataset.a === "+" ? 1 : -1)))); el.querySelector("#klA").textContent = d.accounts; };
    el.querySelector(".gr").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const v = d.grade === b.dataset.g ? null : b.dataset.g; set("grade", v); el.querySelectorAll(".gr button").forEach((x) => x.classList.toggle("on", x.dataset.g === v)); };
    el.querySelector(".md").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const v = d.mood === b.dataset.m ? null : b.dataset.m; set("mood", v); el.querySelectorAll(".md button").forEach((x) => x.classList.toggle("on", x.dataset.m === v)); };
    const shot = el.querySelector("#klS"), fi = el.querySelector("#klF");
    const showShot = () => { shot.querySelectorAll("img,.rm").forEach((x) => x.remove()); shot.querySelector("span").hidden = !!d.img; if (d.img) { shot.insertAdjacentHTML("beforeend", `<img src="${d.img}" alt="Your chart screenshot"><button type="button" class="rm" aria-label="Remove screenshot">✕</button>`); shot.querySelector(".rm").onclick = (e) => { e.preventDefault(); d.img = null; showShot(); }; } };
    const takeFile = async (f) => { if (!f || !f.type.startsWith("image/")) return; try { d.img = await GB.shrink(f, 1400); showShot(); } catch (e) { GB.toast("Couldn't read that image.", true); } };
    fi.onchange = () => takeFile(fi.files[0]);
    shot.ondragover = (e) => { e.preventDefault(); shot.classList.add("hov"); }; shot.ondragleave = () => shot.classList.remove("hov"); shot.ondrop = (e) => { e.preventDefault(); shot.classList.remove("hov"); takeFile(e.dataTransfer.files[0]); };

    const go = el.querySelector("[data-k=go]"), err = el.querySelector("#klE");
    go.onclick = async () => {
      const title = d.title.trim();
      if (!title) { err.textContent = "Add a short title, like NQ long."; el.querySelector("#klT").focus(); return; }
      err.textContent = ""; go.disabled = true; go.textContent = "Posting…";
      try {
        await GB.logTrade(d.result, title, d.pnl.trim(), d.img, d.grade, d.mood, { side: d.side, rr: d.rr.trim(), accounts: d.accounts });
        try { sessionStorage.removeItem("kept_log_draft"); } catch (e) {}
        close(); // the reveal starts right after logTrade returns
      } catch (e) { err.textContent = e.message || "Couldn't post it. Try again."; go.disabled = false; go.textContent = "Lock it in"; }
    };
    setTimeout(() => el.querySelector("#klT")?.focus({ preventScroll: true }), 500);
  };
})();
