// Kept: the "Log a trade" pop-up. Opens in the middle of the screen.
// Left: your glass card, live. Right, top to bottom: your trade, today's rules, and the card customizer.
// "Lock it in" posts the trade, then the reveal plays with the card exactly as you styled it.
(() => {
  const GB = window.GB; if (!GB || !GB._kept) return;
  const K = GB._kept, esc = GB.esc;
  const parse = (pnl, result) => { const s = String(pnl || "").replace(/,/g, ""); if (/\dR\b/i.test(s) && !s.includes("$")) return null; const m = s.match(/([+-])?\s*\$?\s*(\d+(?:\.\d+)?)\s*(k)?/i); if (!m) return null; let v = parseFloat(m[2]) * (m[3] ? 1000 : 1); if (m[1] === "-" || (result === "loss" && m[1] !== "+")) v = -Math.abs(v); return v; };
  const css = `
.kl{position:fixed;inset:0;z-index:390;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;padding:clamp(0px,2vw,24px);font-family:Poppins,Outfit,system-ui,sans-serif;color:#fff;--rc:46,232,138;perspective:1600px}
.kl[data-r=loss]{--rc:255,77,94}.kl[data-r=be]{--rc:190,190,200}
.kl .bk{position:absolute;inset:0;background:radial-gradient(60% 60% at 50% 50%,rgba(var(--rc),.16),transparent 70%),rgba(3,3,5,.82);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);opacity:0;animation:klFade .4s forwards;transition:background .6s}
.kl .bk:before,.kl .bk:after{content:"";position:absolute;left:50%;top:50%;width:40vmax;height:40vmax;margin:-20vmax;border-radius:50%;border:2px solid rgba(var(--rc),.5);opacity:0;animation:klRing 1.1s .05s cubic-bezier(.2,.8,.3,1) forwards}
.kl .bk:after{animation-delay:.18s;border-color:rgba(var(--rc),.3)}
.kl .dl{position:relative;width:min(1080px,100%);height:min(820px,100%);display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);border-radius:30px;background:linear-gradient(160deg,rgba(28,28,32,.92),rgba(12,12,14,.96));border:1px solid rgba(255,255,255,.1);box-shadow:0 50px 120px -30px rgba(0,0,0,.9),0 0 0 1px rgba(var(--rc),.12),0 0 80px -20px rgba(var(--rc),.35);overflow:clip;
 transform:translateY(60px) rotateX(18deg) scale(.86);filter:blur(10px);opacity:0;animation:klPop .9s .08s cubic-bezier(.16,1.25,.3,1) forwards;transition:box-shadow .6s}
.kl .dl:before{content:"";position:absolute;inset:-1px;border-radius:inherit;padding:1.5px;background:conic-gradient(from var(--ka,0deg),transparent 0 60%,rgba(var(--rc),.95) 72%,#fff 76%,rgba(var(--rc),.95) 80%,transparent 92%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);pointer-events:none;animation:klSpin 5s linear infinite;opacity:.9}
@property --ka{syntax:"<angle>";inherits:false;initial-value:0deg}
.kl .lc{position:relative;padding:28px;display:flex;flex-direction:column;gap:16px;background:repeating-conic-gradient(rgba(255,255,255,.025) 0 25%,transparent 0 50%) 0 0/22px 22px;border-right:1px solid rgba(255,255,255,.07)}
.kl .hd{display:flex;align-items:center;justify-content:space-between;gap:10px}
.kl .hd b{font:700 24px/1.1 Poppins,sans-serif;letter-spacing:-.02em}.kl .hd small{display:block;font:500 13px Poppins,sans-serif;color:#8b8b92;margin-top:2px}
.kl .x{flex:none;width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);color:#d4d4d8;font-size:18px;cursor:pointer}
.kl .kpv{position:relative;animation:klCard 1s .45s cubic-bezier(.16,1.3,.3,1) both;transform-origin:50% 100%}
.kl .kpv canvas{display:block;width:100%;height:auto;filter:drop-shadow(0 30px 40px rgba(0,0,0,.55)) drop-shadow(0 0 40px rgba(var(--rc),.22));transition:filter .5s}
.kl .kpv i{position:absolute;inset:0;border-radius:6%;overflow:hidden;pointer-events:none}
.kl .kpv i:before{content:"";position:absolute;top:-20%;bottom:-20%;width:30%;left:-50%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.5),transparent);transform:skewX(-18deg);animation:klShine 1.2s 1.1s ease-in-out}
.kl .kpv canvas.bump{animation:klBump .45s cubic-bezier(.3,1.6,.5,1)}
.kl .go{position:relative;min-height:62px;border-radius:999px;border:0;background:rgb(var(--rc));color:#06130b;font:700 19px Poppins,sans-serif;cursor:pointer;box-shadow:0 20px 44px -14px rgba(var(--rc),.85);transition:background .4s,box-shadow .4s,transform .15s;overflow:hidden;opacity:0;transform:translateY(16px);animation:klUp .5s .8s cubic-bezier(.2,1.3,.3,1) forwards}
.kl[data-r=loss] .go{color:#fff}.kl .go:active{transform:scale(.98)}
.kl .go:before{content:"";position:absolute;top:0;bottom:0;left:-40%;width:30%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-18deg);animation:klSh 2.8s 1.6s infinite}
.kl .go:disabled{opacity:.7}
.kl .err{min-height:18px;margin:-6px 0 0;color:#ff6b79;font:600 13px Poppins,sans-serif;text-align:center}
.kl .note{margin:0;color:#6b6b72;font:500 12px Poppins,sans-serif;text-align:center}
.kl .rc{min-height:0;overflow-y:auto;overflow-x:hidden;padding:22px 22px 28px;display:grid;gap:16px;align-content:start;overscroll-behavior:contain}
.kl .ksec{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);border-radius:22px;padding:16px;display:grid;gap:12px;opacity:0;transform:translateX(24px);animation:klIn .6s cubic-bezier(.2,1,.3,1) forwards}
.kl .ksec h3{margin:0;display:flex;align-items:center;justify-content:space-between;font:700 16px Poppins,sans-serif}.kl .ksec h3 span{font:600 12px Poppins,sans-serif;color:#8b8b92}
.kl .rs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.kl .rs button{min-height:58px;border-radius:16px;border:1.5px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#e4e4e7;font:700 14px Poppins,sans-serif;cursor:pointer;display:grid;place-items:center;gap:1px;transition:all .25s}
.kl .rs button i{font-style:normal;font-size:18px;line-height:1}
.kl .rs button.on{transform:translateY(-2px)}
.kl .rs button.on.win{background:rgba(46,232,138,.16);border-color:#2ee88a;color:#2ee88a;box-shadow:0 10px 30px -10px rgba(46,232,138,.6)}
.kl .rs button.on.loss{background:rgba(255,77,94,.16);border-color:#ff4d5e;color:#ff6b79;box-shadow:0 10px 30px -10px rgba(255,77,94,.6)}
.kl .rs button.on.be{background:rgba(255,255,255,.12);border-color:#d4d4d8;color:#fff}
.kl label.fl{display:grid;gap:5px;font:500 12px Poppins,sans-serif;color:#a1a1aa}
.kl input.in{width:100%;min-height:48px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.25);color:#fff;padding:0 14px;font:500 16px Poppins,sans-serif;outline:none;transition:border-color .2s}
.kl input.in:focus{border-color:rgb(var(--rc))}
.kl input.big{font:700 22px Poppins,sans-serif;letter-spacing:-.02em}
.kl .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
.kl .kseg{display:flex;gap:8px}.kl .kss button{font-size:13px;padding:0 4px}.kl .krg button{font-size:13px;padding:0 6px}.kl .krs{margin-top:8px}.kl .krs button{font-size:12px;padding:0 4px}.kl .kseg button{flex:1;min-height:44px;border-radius:13px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#d4d4d8;font:600 14px Poppins,sans-serif;cursor:pointer;transition:all .2s}
.kl .kseg button.on{background:#fff;color:#000;border-color:#fff}
.kl .acc{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:54px;padding:0 6px 0 14px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.25);font:600 14px Poppins,sans-serif}
.kl .acc small{display:block;font:500 11px Poppins,sans-serif;color:#8b8b92}
.kl .kst{display:flex;align-items:center;gap:6px}.kl .kst button{width:42px;height:42px;border-radius:12px;border:0;background:rgba(255,255,255,.1);color:#fff;font:700 20px Poppins,sans-serif;cursor:pointer}.kl .kst b{min-width:28px;text-align:center;font:700 18px Poppins,sans-serif}
.kl .lab{font:600 12px Poppins,sans-serif;color:#a1a1aa;margin-bottom:-6px}
.kl .gr{display:flex;gap:6px}.kl .gr button{flex:1;min-height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#d4d4d8;font:800 16px Poppins,sans-serif;cursor:pointer}
.kl .gr button.on{background:rgb(var(--rc));color:#06130b;border-color:transparent}
.kl .md{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.kl .md button{min-height:56px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#d4d4d8;font:600 11px Poppins,sans-serif;cursor:pointer;display:grid;place-items:center;gap:1px}.kl .md button span{font-size:19px}
.kl .md button.on{border-color:#fff;background:rgba(255,255,255,.14);color:#fff}
.kl .shot{position:relative;display:grid;place-items:center;min-height:74px;border-radius:16px;border:1.5px dashed rgba(255,255,255,.22);color:#a1a1aa;font:600 14px Poppins,sans-serif;cursor:pointer;overflow:hidden;text-align:center;padding:10px}
.kl .shot.hov{border-color:rgb(var(--rc));color:#fff}.kl .shot img{display:block;width:100%;max-height:200px;object-fit:cover;border-radius:10px}
.kl .shot .rm{position:absolute;top:8px;right:8px;width:34px;height:34px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;font-size:16px;cursor:pointer}
.kl .krl{display:grid;gap:6px}
.kl .krl button{display:flex;align-items:center;gap:10px;min-height:46px;padding:0 12px;border-radius:13px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.22);color:#d4d4d8;font:500 14px Poppins,sans-serif;text-align:left;cursor:pointer;transition:all .2s}
.kl .krl button i{flex:none;width:22px;height:22px;border-radius:7px;border:1.5px solid rgba(255,255,255,.25);display:grid;place-items:center;font-style:normal;font-size:13px;color:transparent;transition:all .2s}
.kl .krl button.y{border-color:rgba(46,232,138,.5);background:rgba(46,232,138,.1);color:#fff}.kl .krl button.y i{background:#2ee88a;border-color:#2ee88a;color:#04170c;transform:scale(1.08)}
.kl .kpb{height:8px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}.kl .kpb b{display:block;height:100%;background:#2ee88a;border-radius:99px;transition:width .5s cubic-bezier(.2,1.2,.4,1)}
.kl .pre{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
.kl .pre button{min-height:50px;border-radius:13px;border:2px solid transparent;cursor:pointer;font:600 11px Poppins,sans-serif;display:flex;align-items:flex-end;padding:5px 7px;text-align:left}
.kl .pre button[aria-pressed=true]{border-color:#fff}
.kl .wh{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.kl .wh label{display:grid;justify-items:center;gap:5px;font:500 11px Poppins,sans-serif;color:#8b8b92;cursor:pointer}
.kl .wh input{width:48px;height:48px;border:0;border-radius:50%;padding:0;background:none;cursor:pointer}
.kl .wh input::-webkit-color-swatch-wrapper{padding:0}.kl .wh input::-webkit-color-swatch{border:3px solid #2a2a2e;border-radius:50%}.kl .wh input::-moz-color-swatch{border:3px solid #2a2a2e;border-radius:50%}
.kl .sl{display:grid;grid-template-columns:64px minmax(0,1fr) 40px;align-items:center;gap:10px;font:500 13px Poppins,sans-serif;color:#a1a1aa}.kl .sl input{width:100%;accent-color:#2ee88a}.kl .sl b{color:#fff;text-align:right;font-weight:600}
.kl .ups{display:flex;gap:8px;flex-wrap:wrap}.kl .ups label,.kl .ups button{min-height:40px;display:inline-flex;align-items:center;padding:0 14px;border-radius:999px;border:1px dashed rgba(255,255,255,.3);background:none;color:#e4e4e7;cursor:pointer;font:600 13px Poppins,sans-serif}.kl .ups input{display:none}
.kl .bkb{display:block;margin:0 0 6px;padding:4px 0;border:0;background:none;color:#a1a1aa;font:600 13px Poppins,sans-serif;cursor:pointer}.kl .bkb:hover{color:#fff}
.kl .go2{width:100%;min-height:50px;margin-top:10px;border-radius:16px;border:1px solid transparent;background:linear-gradient(#18181b,#18181b) padding-box,conic-gradient(from 200deg,#2ee88a,#60a5fa,#f472b6,#facc15,#2ee88a) border-box;color:#fff;font:600 16px Poppins,sans-serif;cursor:pointer}
.kl.tr .dl{display:flex;flex-direction:column;width:min(580px,100%);height:auto;max-height:min(860px,100%)}
.kl.tr .lc{display:contents}.kl.tr .hd{order:0;padding:22px 22px 6px}.kl.tr .rc{order:1;flex:1 1 auto;min-height:0;overflow:auto}
.kl.tr .kpv,.kl.tr .cz,.kl.tr .note{display:none}.kl.tr .err{order:2;margin:0 22px}.kl.tr .go{order:3;margin:6px 22px 0;width:auto}.kl.tr .go2{order:4;margin:10px 22px 22px;width:auto}.kl .kcrop{display:grid;gap:8px;padding:12px;border-radius:14px;border:1px solid rgba(46,232,138,.35);background:rgba(46,232,138,.06)}.kl .kcrop[hidden]{display:none}.kl .kcrop p{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0;font:500 12px Poppins,sans-serif;color:#a1a1aa}.kl .kcrop p button{min-height:32px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:none;color:#e4e4e7;font:600 12px Poppins,sans-serif;cursor:pointer}.kl .kpv canvas.crop{cursor:grab;touch-action:none}.kl .kpv canvas.crop:active{cursor:grabbing}.kl .ups .von{border-style:solid;border-color:#2ee88a;color:#2ee88a}#klVw{display:contents}
.kl .off{display:grid;place-items:center;text-align:center;gap:6px;padding:26px 10px;color:#a1a1aa}.kl .off b{font:700 20px Poppins,sans-serif;color:#fff}
.kl.out .dl{animation:klAway .32s forwards}.kl.out .bk{animation:klFade .3s reverse forwards}
@keyframes klFade{from{opacity:0}to{opacity:1}}
@keyframes klRing{0%{opacity:.9;transform:scale(.15)}100%{opacity:0;transform:scale(1.4)}}
@keyframes klPop{to{transform:none;filter:none;opacity:1}}
@keyframes klCard{from{transform:translateY(30px) rotateX(35deg) scale(.9);opacity:0}to{transform:none;opacity:1}}@keyframes klUp{to{opacity:1;transform:none}}@keyframes klIn{to{opacity:1;transform:none}}
@keyframes klShine{from{left:-50%}to{left:130%}}@keyframes klSh{0%{left:-40%}40%,100%{left:130%}}
@keyframes klSpin{to{--ka:360deg}}@keyframes klBump{40%{transform:scale(1.025)}}
@keyframes klAway{to{opacity:0;transform:scale(.94) translateY(20px);filter:blur(6px)}}
@media (max-width:820px){.kl{padding:0}.kl .dl{grid-template-columns:minmax(0,1fr);height:100%;border-radius:0;overflow-y:auto;align-content:start}.kl .dl>.err{margin:0 16px}.kl .lc{border-right:0;padding:16px 16px 6px}.kl .rc{overflow:visible;padding:6px 16px 16px}.kl .go{position:sticky;bottom:max(12px,env(safe-area-inset-bottom));z-index:5;margin:0 16px 12px;order:9}.kl .note{display:none}.kl .hd b{font-size:20px}}
@media (prefers-reduced-motion:reduce){.kl *,.kl *:before,.kl *:after{animation:none!important;transition:none!important}.kl .bk,.kl .dl,.kl .kpv,.kl .go,.kl .ksec{opacity:1;transform:none;filter:none}}`;
  let styled = false;
  const BGKEY = "kept_bg";
  GB.keptBg = () => { try { return localStorage.getItem(BGKEY) || null; } catch (e) { return null; } };

  GB.openLog = async (opts = {}) => {
    const me = GB.me(); if (!me) return GB.openProfile();
    if (!styled) { const s = document.createElement("style"); s.textContent = css; document.head.append(s); styled = true; }
    document.querySelector(".kl")?.remove();
    const d = { result: "win", title: "", pnl: "", rr: "", side: null, session: (() => { try { return localStorage.getItem("kept_session") || null; } catch (e) { return null; } })(), accounts: me.accounts || 1, grade: null, mood: null, img: null };
    try { Object.assign(d, JSON.parse(sessionStorage.getItem("kept_log_draft") || "{}"), { img: null }); } catch (e) {}
    const saveDraft = () => { try { const { img, ...rest } = d; sessionStorage.setItem("kept_log_draft", JSON.stringify(rest)); } catch (e) {} };
    let st = { ...K.getStyle() }; st.c = [...st.c];
    const off = GB.offToday && GB.offToday(me), card = !!opts.card;
    const cs = { range: opts.range || "round", accounts: opts.accounts || null, session: opts.session || null };
    const delay = (i) => `style="animation-delay:${0.35 + i * 0.09}s"`;
    const el = document.createElement("div"); el.className = card ? "kl" : "kl tr"; el.dataset.r = d.result; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Log a trade");
    const prev = (p) => p.pho ? `background:linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.25)),url(${esc(GB.keptBg() || me.cardBg || me.avatar || "")}) 50% 55%/cover,#333;color:#fff` : `background:radial-gradient(circle at 15% 10%,${p.c[0]},transparent 62%),radial-gradient(circle at 90% 100%,${p.c[1]},transparent 62%),radial-gradient(circle at 70% 0,${p.c[2]},transparent 55%),${p.b};color:${p.ink === "dark" ? "#0b0b0c" : "#fff"}`;
    el.innerHTML = `<div class="bk"></div><div class="dl">
<div class="lc"><div class="hd"><div><button class="bkb" data-k="back">← Back</button><b>${card ? "Your card" : "Log a trade"}</b><small>${card ? "Pick what it shows, then make it yours." : off ? `${off === "Skip day" ? "Skip day" : esc(off)}. Logging is optional and nothing counts against you.` : "Fill it in, check your rules, lock it in."}</small></div><button class="x" data-k="close" aria-label="Close">✕</button></div>
  <div class="kpv"><canvas width="${K.W}" height="${K.H}" aria-label="Your card, live preview"></canvas><i></i></div>
  ${card ? `<button class="go" data-k="save">Save card</button>` : `<p class="err" id="klE"></p><button class="go" data-k="go">Lock it in</button><button class="go2" data-k="tocard">💵 P&amp;L card</button>`}
  <p class="note">${card ? "Shows on your story or IG post. " : "Posts to your wins, losses or break-even channel. "}Card style is saved for next time.</p></div>
<div class="rc">
${card ? `<section class="ksec" ${delay(1)}><h3>Card</h3><div class="kseg krg" role="group" aria-label="What the card shows">${Object.entries(K.RANGES).map(([k, l]) => `<button data-rg="${k}" class="${cs.range === k ? "on" : ""}" aria-pressed="${cs.range === k}">${l}</button>`).join("")}</div><div class="kseg krs" role="group" aria-label="Which session">${[["", "All sessions"], ...(GB.SESSIONS || [])].map(([k, l]) => `<button data-sx="${k}" class="${(cs.session || "") === k ? "on" : ""}" aria-pressed="${(cs.session || "") === k}">${l}</button>`).join("")}</div><div class="acc"><span>Accounts<small>Shows on the card. Your P&amp;L is multiplied by it.</small></span><span class="kst" id="klCA"><button data-a="-" aria-label="Fewer accounts">−</button><b id="klCAn">1</b><button data-a="+" aria-label="More accounts">+</button></span></div></section>` + (``) + `<div hidden>${""}</div>`.slice(0,0) + `<div class="ksec off" style="display:none" ${delay(0)}><span style="font-size:40px">🌴</span><b>${off === "Skip day" ? "You're taking today off" : off === "Weekend" ? "It's the weekend" : esc(off)}</b><span>${off === "Skip day" ? "Undo your skip day to log a trade." : "Trades and check-ins open on the next trading day."}</span></div>` : `
  ${`<section class="ksec" ${delay(0)}><h3>Your trade</h3>
    <div class="rs" role="group" aria-label="Result">${[["win", "🟢", "Win"], ["loss", "🔴", "Loss"], ["be", "⚪", "Break-even"]].map(([k, i, l]) => `<button class="${k} ${d.result === k ? "on" : ""}" data-r="${k}" aria-pressed="${d.result === k}"><i>${i}</i>${l}</button>`).join("")}</div>
    <label class="fl">Trade<input class="in" id="klT" maxlength="40" placeholder="NQ long" value="${esc(d.title)}" autocomplete="off"></label>
    <div class="two"><label class="fl">P&amp;L<input class="in big" id="klP" maxlength="20" inputmode="decimal" placeholder="+450" value="${esc(d.pnl)}" autocomplete="off"></label><label class="fl">R:R<input class="in big" id="klR" maxlength="12" placeholder="2R" value="${esc(d.rr)}" autocomplete="off"></label></div>
    <div class="kseg" role="group" aria-label="Long or short">${[["long", "📈 Long"], ["short", "📉 Short"]].map(([k, l]) => `<button data-s="${k}" class="${d.side === k ? "on" : ""}" aria-pressed="${d.side === k}">${l}</button>`).join("")}</div>
    <span class="lab">Session</span><div class="kseg kss" role="group" aria-label="Session">${(GB.SESSIONS || []).map(([k, l]) => `<button data-ss="${k}" class="${d.session === k ? "on" : ""}" aria-pressed="${d.session === k}">${l}</button>`).join("")}</div>
    <div class="acc"><span>Accounts<small>Copy trading? It multiplies your P&amp;L.</small></span><span class="kst"><button data-a="-" aria-label="Fewer accounts">−</button><b id="klA">${d.accounts}</b><button data-a="+" aria-label="More accounts">+</button></span></div>
    <span class="lab">Grade it</span><div class="gr" role="group" aria-label="Trade grade">${"ABCDF".split("").map((g) => `<button data-g="${g}" class="${d.grade === g ? "on" : ""}" aria-pressed="${d.grade === g}">${g}</button>`).join("")}</div>
    <span class="lab">How did you feel?</span><div class="md" role="group" aria-label="Mood">${Object.entries(GB.MOODS || {}).map(([k, [e, l]]) => `<button data-m="${k}" class="${d.mood === k ? "on" : ""}" aria-pressed="${d.mood === k}"><span>${e}</span>${l}</button>`).join("")}</div>
    <label class="shot" id="klS"><input type="file" accept="image/*" hidden id="klF"><span>📎 Add a chart screenshot <span style="opacity:.6">(optional)</span><br><small style="opacity:.6">It goes on the proof wall</small></span></label>
  </section>
  ${off ? `<div class="ksec off" ${delay(1)}><span style="font-size:30px">🌴</span><b>${off === "Skip day" ? "You're taking today off" : off === "Weekend" ? "It's the weekend" : esc(off)}</b><span>No rules today. Trades you log still count toward your P&amp;L, and skipping never hurts your streak.</span></div>` : `<section class="ksec" ${delay(1)}><h3>Today's rules <span id="klRp"></span></h3><div class="kpb"><b id="klRb"></b></div><div class="krl" id="klRl"></div></section>`}`}`}
  <section class="ksec cz" ${delay(2)}><h3>Customize your card</h3>
    <div class="pre" id="klPre">${K.PRESETS.map((p, i) => `<button data-i="${i}" aria-pressed="${p.n === st.n}" style="${prev(p)}">${p.n}</button>`).join("")}</div>
    <div class="wh">${["Glow 1", "Glow 2", "Glow 3", "Base"].map((l, i) => `<label><input type="color" data-c="${i}" value="${i < 3 ? st.c[i] : st.b}" aria-label="${l}">${l}</label>`).join("")}</div>
    <div class="sl"><span>Glow</span><input type="range" min="0" max="100" data-s="glow" value="${st.glow}"><b>${st.glow}%</b></div>
    <div class="sl"><span>Frost</span><input type="range" min="0" max="100" data-s="frost" value="${st.frost}"><b>${st.frost}%</b></div>
    <div class="sl"><span>Photo</span><input type="range" min="0" max="100" data-s="pho" value="${st.pho}"><b>${st.pho}%</b></div>
    <div class="kcrop" id="klCrop" hidden><div class="sl"><span>Zoom</span><input type="range" min="-100" max="100" id="klZ" value="0"><b>100%</b></div><p><span id="klCt">Drag the card to pick what shows.</span><button data-k="crst">Reset</button></p></div>
    <div class="kseg" role="group" aria-label="Text color">${[["dark", "Dark text"], ["light", "Light text"]].map(([k, l]) => `<button data-ink="${k}" class="${st.ink === k ? "on" : ""}" aria-pressed="${st.ink === k}">${l}</button>`).join("")}</div>
    <div class="ups"><label>🖼 Background photo<input type="file" accept="image/*" id="klBg"></label>${GB.keptBg() ? `<button data-k="bgclr">Use my profile photo</button>` : ""}${card && GB._vid ? `<span id="klVw"></span>` : ""}</div>
  </section>
</div></div>`;
    document.body.append(el);
    if (card && matchMedia("(max-width:820px)").matches) { const g = el.querySelector(".go"); if (g) { const e2 = el.querySelector(".err"); if (e2) el.querySelector(".dl").append(e2); el.querySelector(".dl").append(g); } }
    const cv = el.querySelector(".kpv canvas"), pv = el.querySelector(".kpv");
    const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 320); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); }; document.addEventListener("keydown", onKey);
    el.querySelector("[data-k=close]").onclick = close;
    el.querySelector(".bk").onclick = close;
    el.querySelector("[data-k=back]").onclick = () => { K.setStyle(st); close(); if (opts.from === "trade") setTimeout(() => GB.openLog(), 330); };
    el.querySelector("[data-k=tocard]")?.addEventListener("click", () => { saveDraft(); close(); setTimeout(() => GB.openLog({ card: true, from: "trade" }), 330); });

    // ---- the live card ----
    const avatar = await K.load(me.avatar);
    let photo = await K.load(GB.keptBg() || me.cardBg || me.avatar), bg = K.background(st, photo), raf = 0, bgRaf = 0;
    const draw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      if (card) { const det = K.details(me, { range: cs.range, accounts: cs.accounts, session: cs.session }); const n = el.querySelector("#klCAn"); if (n) n.textContent = det.accounts; return K.paint(cv, bg, st, det, avatar, 1, 1); }
      const one = parse(d.pnl, d.result), num = one == null ? null : one * (me.pnlShow === "one" ? 1 : d.accounts);
      const det = K.details(me, { result: d.result, title: d.title || "Your trade", pnl: d.pnl, pnlNum: num, rr: d.rr || null, accounts: d.accounts });
      if (num == null) det.pnl = d.result === "be" ? "$0" : d.pnl || "+$0";
      K.paint(cv, bg, st, det, avatar, 1, 1);
    }); };
    let vid = null, useVid = false, vraf = 0;
    const restyle = () => { cancelAnimationFrame(bgRaf); bgRaf = requestAnimationFrame(() => { if (!useVid) bg = K.background(st, photo); K.setStyle(st); draw(); }); };
    const vloop = () => { cancelAnimationFrame(vraf); if (!el.isConnected || !useVid || !vid) return; bg = K.videoBg(st, vid); draw(); vraf = requestAnimationFrame(vloop); };
    try { await document.fonts.load("600 60px Poppins"); } catch (e) {}
    draw();
    const bump = () => { cv.classList.remove("bump"); void cv.offsetWidth; cv.classList.add("bump"); };

    // ---- customize ----
    const pre = el.querySelector("#klPre");
    const syncCtl = () => {
      el.querySelectorAll(".wh input").forEach((i) => (i.value = +i.dataset.c < 3 ? st.c[+i.dataset.c] : st.b));
      el.querySelectorAll(".sl input[data-s]").forEach((i) => { i.value = st[i.dataset.s]; i.nextElementSibling.textContent = st[i.dataset.s] + "%"; });
      el.querySelectorAll("[data-ink]").forEach((b) => { b.classList.toggle("on", b.dataset.ink === st.ink); b.setAttribute("aria-pressed", b.dataset.ink === st.ink); });
      pre.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", K.PRESETS[+b.dataset.i].n === st.n));
    };
    pre.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const p = K.PRESETS[+b.dataset.i]; st = { ...p, c: [...p.c] }; syncCtl(); restyle(); updCrop(); bump(); };
    el.querySelectorAll(".wh input").forEach((i) => (i.oninput = () => { const k = +i.dataset.c; if (k < 3) st.c[k] = i.value; else st.b = i.value; st.n = "Custom"; if (st.glow < 40 && k < 3) st.glow = 60; syncCtl(); restyle(); }));
    el.querySelectorAll(".sl input[data-s]").forEach((i) => (i.oninput = () => { st[i.dataset.s] = +i.value; i.nextElementSibling.textContent = i.value + "%"; restyle(); if (i.dataset.s === "pho") updCrop(); }));
    el.querySelectorAll("[data-ink]").forEach((b) => (b.onclick = () => { st.ink = b.dataset.ink; syncCtl(); restyle(); }));
    // Crop: zoom + drag the card to move the photo or video under it.
    const crop = el.querySelector("#klCrop"), kz = el.querySelector("#klZ"), media = () => (useVid && vid ? ["v", vid.videoWidth, vid.videoHeight] : photo && st.pho > 0 ? ["p", photo.width, photo.height] : null);
    const s2z = (v) => (v < 0 ? 1 + v / 200 : 1 + v / 50), z2s = (z) => Math.round(z < 1 ? (z - 1) * 200 : (z - 1) * 50);
    const updCrop = () => { const md = media(); crop.hidden = !md; cv.classList.toggle("crop", !!md); if (!md) return; const f = K.getFrame(md[0]); kz.value = z2s(f.z); kz.nextElementSibling.textContent = Math.round(f.z * 100) + "%"; el.querySelector("#klCt").textContent = md[0] === "v" ? "Drag the card to pick what part of your video shows." : "Drag the card to pick what part of your photo shows."; };
    const reframe = (md) => { if (md[0] === "p") restyle(); else if (!vraf) draw(); };
    kz.oninput = () => { const md = media(); if (!md) return; const f = K.getFrame(md[0]); if (Math.abs(+kz.value) < 6) kz.value = 0; f.z = s2z(+kz.value); K.setFrame(md[0], f); kz.nextElementSibling.textContent = Math.round(f.z * 100) + "%"; reframe(md); };
    el.querySelector("[data-k=crst]").onclick = () => { const md = media(); if (!md) return; localStorage.removeItem("kept_frame_" + md[0]); updCrop(); reframe(md); };
    let drag = null;
    cv.addEventListener("pointerdown", (e) => { const md = media(); if (!md) return; drag = { md, x: e.clientX, y: e.clientY, f: K.getFrame(md[0]), w: cv.getBoundingClientRect().width }; cv.setPointerCapture(e.pointerId); e.preventDefault(); });
    cv.addEventListener("pointermove", (e) => { if (!drag) return; const { md, f } = drag, [sx, sy] = K.slack(md[1], md[2], f), H0 = drag.w * (632 / 946);
      const nf = { ...f, x: Math.abs(sx) > 0.002 ? Math.max(-1, Math.min(1, f.x - (2 * (e.clientX - drag.x)) / drag.w / sx)) : 0, y: Math.abs(sy) > 0.002 ? Math.max(-1, Math.min(1, f.y - (2 * (e.clientY - drag.y)) / H0 / sy)) : 0 };
      K.setFrame(md[0], nf); reframe(md); });
    const endDrag = () => { drag = null; }; cv.addEventListener("pointerup", endDrag); cv.addEventListener("pointercancel", endDrag);
    updCrop();
    const bgIn = el.querySelector("#klBg");
    bgIn.onchange = async () => { const f = bgIn.files[0]; if (!f || !f.type.startsWith("image/")) return; try { const url = await GB.shrink(f, 900); try { localStorage.setItem(BGKEY, url); } catch (e) {} photo = await K.load(url); localStorage.removeItem("kept_frame_p"); if (st.pho < 40) st.pho = 80; syncCtl(); restyle(); updCrop(); bump(); } catch (e) { GB.toast("Couldn't read that image.", true); } };
    el.querySelector("[data-k=bgclr]")?.addEventListener("click", async (e) => { try { localStorage.removeItem(BGKEY); } catch (x) {} photo = await K.load(me.cardBg || me.avatar); e.target.remove(); restyle(); updCrop(); });

    if (card && GB._vid) {
      const vw = el.querySelector("#klVw");
      const vui = () => { vw.innerHTML = me.cardVid ? `<button data-k="vtg" class="${useVid ? "von" : ""}" aria-pressed="${useVid}">🎬 Video ${useVid ? "on" : "off"}</button><label>Change video<input type="file" accept="video/*,image/gif" id="klVid"></label>` : `<label>🎬 Video background<input type="file" accept="video/*,image/gif" id="klVid"></label>`;
        vw.querySelector("#klVid").onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; const lab = e.target.parentElement, was = lab.firstChild.textContent;
          try { const src = await GB._vid.upload(f, (t) => (lab.firstChild.textContent = t)); if (!src) { lab.firstChild.textContent = was; return; } vid = await GB._vid.loadVid(src); localStorage.removeItem("kept_frame_v"); await setVid(true); GB.toast("Video saved. It's your card background now."); } catch (err) { lab.firstChild.textContent = was; GB.toast(err.message || "Couldn't use that video.", true); } };
        const tg = vw.querySelector("[data-k=vtg]"); if (tg) tg.onclick = () => setVid(!useVid); };
      const setVid = async (on) => { if (on && !vid && me.cardVid) vid = await GB._vid.loadVid(me.cardVid); useVid = !!(on && vid); K.setVidOn(useVid);
        if (useVid) { try { vid.play(); } catch (e) {} if (st.pho < 40) { st.pho = 100; syncCtl(); K.setStyle(st); } vloop(); } else { cancelAnimationFrame(vraf); bg = K.background(st, photo); draw(); }
        vui(); updCrop(); bump(); };
      vui(); if (K.vidOn() && me.cardVid) setVid(true);
    }
    if (card) {
      el.querySelector(".krg").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; cs.range = b.dataset.rg; el.querySelectorAll(".krg button").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); draw(); bump(); };
      el.querySelector(".krs").onclick = (e) => { const b = e.target.closest("button[data-sx]"); if (!b) return; cs.session = b.dataset.sx || null; el.querySelectorAll(".krs button").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); draw(); bump(); };
      el.querySelector("#klCA").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const cur = +el.querySelector("#klCAn").textContent || 1; cs.accounts = Math.max(1, Math.min(50, cur + (b.dataset.a === "+" ? 1 : -1))); draw(); };
      el.querySelector("[data-k=save]").onclick = () => { K.setStyle(st); close(); setTimeout(() => GB.keptPop({ range: cs.range, accounts: cs.accounts, session: cs.session, video: useVid }, me), 280); };
      return;
    }

    // ---- your trade ----
    const set = (k, v) => { d[k] = v; saveDraft(); draw(); };
    el.querySelector(".rs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return;
      const pi = el.querySelector("#klP"); if (b.dataset.r === "loss" && /^\s*\+/.test(d.pnl)) d.pnl = d.pnl.replace(/^\s*\+/, "-"); else if (b.dataset.r === "win" && /^\s*-/.test(d.pnl)) d.pnl = d.pnl.replace(/^\s*-/, "+"); else if (b.dataset.r === "be") d.pnl = ""; pi.value = d.pnl;
      set("result", b.dataset.r); el.dataset.r = d.result; bump();
      el.querySelectorAll(".rs button").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); };
    el.querySelector("#klT").oninput = (e) => set("title", e.target.value);
    el.querySelector("#klP").oninput = (e) => set("pnl", e.target.value);
    el.querySelector("#klR").oninput = (e) => set("rr", e.target.value);
    el.querySelector(".rc .kseg").onclick = (e) => { const b = e.target.closest("button[data-s]"); if (!b) return; const v = d.side === b.dataset.s ? null : b.dataset.s; set("side", v); el.querySelectorAll(".rc .kseg button[data-s]").forEach((x) => { x.classList.toggle("on", x.dataset.s === v); x.setAttribute("aria-pressed", x.dataset.s === v); }); };
    el.querySelector(".kss").onclick = (e) => { const b = e.target.closest("button[data-ss]"); if (!b) return; d.session = d.session === b.dataset.ss ? null : b.dataset.ss; try { d.session ? localStorage.setItem("kept_session", d.session) : localStorage.removeItem("kept_session"); } catch (x) {} el.querySelectorAll(".kss button").forEach((x) => { x.classList.toggle("on", x.dataset.ss === d.session); x.setAttribute("aria-pressed", x.dataset.ss === d.session); }); };
    el.querySelector(".kst").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; set("accounts", Math.max(1, Math.min(50, d.accounts + (b.dataset.a === "+" ? 1 : -1)))); el.querySelector("#klA").textContent = d.accounts; };
    el.querySelector(".gr").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const v = d.grade === b.dataset.g ? null : b.dataset.g; set("grade", v); el.querySelectorAll(".gr button").forEach((x) => x.classList.toggle("on", x.dataset.g === v)); };
    el.querySelector(".md").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const v = d.mood === b.dataset.m ? null : b.dataset.m; set("mood", v); el.querySelectorAll(".md button").forEach((x) => x.classList.toggle("on", x.dataset.m === v)); };
    const shot = el.querySelector("#klS"), fi = el.querySelector("#klF");
    const showShot = () => { shot.querySelectorAll("img,.rm").forEach((x) => x.remove()); shot.querySelector("span").hidden = !!d.img; if (d.img) { shot.insertAdjacentHTML("beforeend", `<img src="${d.img}" alt="Your chart screenshot"><button type="button" class="rm" aria-label="Remove screenshot">✕</button>`); shot.querySelector(".rm").onclick = (e) => { e.preventDefault(); d.img = null; showShot(); }; } };
    const takeFile = async (f) => { if (!f || !f.type.startsWith("image/")) return; try { d.img = await GB.shrink(f, 1400); showShot(); } catch (e) { GB.toast("Couldn't read that image.", true); } };
    fi.onchange = () => takeFile(fi.files[0]);
    shot.ondragover = (e) => { e.preventDefault(); shot.classList.add("hov"); }; shot.ondragleave = () => shot.classList.remove("hov"); shot.ondrop = (e) => { e.preventDefault(); shot.classList.remove("hov"); takeFile(e.dataTransfer.files[0]); };

    // ---- today's rules (same check-in as the board; saves on every tap) ----
    const rl = el.querySelector("#klRl"), me0 = me;
    const drawRules = () => {
      const me = GB.me() || me0;
      const n = me.rules.length, done = me.today.done.length, p = n ? Math.round((done / n) * 100) : 0;
      el.querySelector("#klRp").textContent = n ? `${done} of ${n} · ${p}%` : "";
      el.querySelector("#klRb").style.width = p + "%";
      rl.innerHTML = n ? me.rules.map((r, k) => `<button class="${me.today.done.includes(k) ? "y" : ""}" data-k="${k}" aria-pressed="${me.today.done.includes(k)}"><i>✓</i>${esc(r)}</button>`).join("") : `<p class="note" style="text-align:left">No rules yet. Add them in your profile.</p>`;
    };
    if (rl) drawRules();
    if (rl) rl.onclick = (e) => { const b = e.target.closest("button[data-k]"); if (!b) return; GB.toggleRule(+b.dataset.k); drawRules(); };

    // ---- lock it in ----
    const go = el.querySelector("[data-k=go]"), err = el.querySelector("#klE");
    go.onclick = async () => {
      const title = d.title.trim();
      if (!title) { err.textContent = "Add a short title, like NQ long."; el.querySelector("#klT").focus(); return; }
      err.textContent = ""; go.disabled = true; go.textContent = "Posting…"; K.setStyle(st);
      try {
        await GB.logTrade(d.result, title, d.pnl.trim(), d.img, d.grade, d.mood, { side: d.side, session: d.session, rr: d.rr.trim(), accounts: d.accounts });
        try { sessionStorage.removeItem("kept_log_draft"); } catch (e) {}
        close();
      } catch (e) { err.textContent = e.message || "Couldn't post it. Try again."; go.disabled = false; go.textContent = "Lock it in"; }
    };
    if (matchMedia("(min-width:821px)").matches) setTimeout(() => el.querySelector("#klT")?.focus({ preventScroll: true }), 700);
  };
})();
