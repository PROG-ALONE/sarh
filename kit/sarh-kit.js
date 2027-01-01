/* عدّة صَرح داخل كل تطبيق: النبض والتفعيل، ورأيك بتحديد المكان على الشاشة نفسها، وبطاقة صَرح، ووضع العرض داخل موقع صَرح.
   التطبيق يعرّف window.SARH_APP قبل هذا الملف أو بعده:
   { product, name, accent, token: async () => ({ token, key, name }) | null, view: () => "اسم الشاشة", demo, ask(q), trial: () => ({ trial_end, plan }), onAccess(status) } */
(() => {
  "use strict";
  if (window.SarhKit) return;
  const SITE = "https://sarh-site.vercel.app", local = location.hostname === "127.0.0.1", API = local && window.SARH_API || "https://skdnerwznbdvmzxofngv.supabase.co/functions/v1/sarh-apps";
  const PUB = "sb_publishable_qmt-HtXJcK_zAcSf6FOBwA_0FzSbE3h"; // مفتاح عام: يمرّر الطلب فقط، والهوية تُفحص بجلسة التطبيق
  const A = () => window.SARH_APP || {};
  const h = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === "text") n.textContent = v; else if (k === "html") n.innerHTML = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? "" : v); } n.append(...kids.flat().filter((x) => x != null && x !== false)); return n; };
  const ua = navigator.userAgent, pad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const device = { os: pad ? "iPadOS" : /iPhone|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /CrOS/.test(ua) ? "ChromeOS" : /Windows/.test(ua) ? "Windows" : /Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "",
    browser: /SamsungBrowser/.test(ua) ? "Samsung" : /Edg/.test(ua) ? "Edge" : /OPR|Opera/.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "",
    kind: pad || (/Android/.test(ua) && !/Mobile/.test(ua)) ? "tablet" : /iPhone|iPod|Android/.test(ua) ? "phone" : "computer" };
  if (device.kind === "computer" && navigator.getBattery) navigator.getBattery().then((b) => { if (!(b.charging && b.level === 1 && b.dischargingTime === Infinity)) device.kind = "laptop"; }).catch(() => {});

  /* ---- الوصل بصَرح ---- */
  async function call(action, data) {
    const who = await A().token?.(); if (!who?.token) throw new Error("سجّل الدخول أولاً.");
    let r; try { r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", apikey: PUB, Authorization: `Bearer ${PUB}` }, body: JSON.stringify({ action, product: A().product, token: who.token, key: who.key, name: who.name || "", data }) }); } catch { throw new Error("لا اتصال الآن. أعد المحاولة بعد لحظة."); }
    const body = await r.json().catch(() => ({})); if (!r.ok) throw new Error(body.error || "تعذّر الإرسال."); return body;
  }
  let last = "", state = null, busy = false;
  async function hello() {
    if (busy || document.hidden || A().demo || !A().product || A().product === "sarh") return state; busy = true;
    try { state = await call("hello", { ...device, ...(A().trial?.() || {}) }); if (state.status !== last) { last = state.status; A().onAccess?.(state.status, state); } document.documentElement.toggleAttribute("data-sarh-admin", !!state.admin); dispatchEvent(new CustomEvent("sarh-kit:state", { detail: state })); nudge(state); } catch { /* التطبيق يعمل بلا صَرح */ } finally { busy = false; }
    return state;
  }
  setTimeout(hello, 2500); setInterval(hello, 60000); document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(hello, 800); });

  /* ---- الواجهة ---- */
  const CSS = `:host{all:initial;position:fixed;inset:0;z-index:2147483000;pointer-events:none;--a:var(--sarh-accent,#24408e);--g:#c9a04f;--bg:#fff;--ink:#16213f;--mut:#5d6784;--ln:#dfe3ee;--soft:#f4f6fb;font:16px/1.7 var(--sarh-font,system-ui),"Segoe UI",Tahoma,sans-serif;color:var(--ink);direction:rtl}
:host([dark]){--bg:#131b33;--ink:#eef1fa;--mut:#a8b2cf;--ln:#2b3658;--soft:#1b2544}
*{box-sizing:border-box;margin:0;font:inherit;color:inherit}button{cursor:pointer;border:0;background:none;text-align:start}button:focus-visible,textarea:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid var(--g);outline-offset:2px}
.veil{position:absolute;inset:0;background:rgba(8,13,30,.55);pointer-events:auto;display:grid;place-items:end center}
.card:focus{outline:0}.card{background:var(--bg);width:min(560px,100%);max-height:min(92dvh,820px);overflow:auto;border-radius:22px 22px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom));animation:up .28s cubic-bezier(.2,.8,.2,1)}
@media(min-width:640px){.veil{place-items:center}.card{border-radius:22px;padding:28px}}@keyframes up{from{transform:translateY(40px);opacity:0}}
.top{display:flex;justify-content:space-between;align-items:start;gap:12px;margin-bottom:16px}h2{font-size:21px;font-weight:700;line-height:1.5}.x{width:44px;height:44px;flex:none;display:grid;place-items:center;border-radius:12px;background:var(--soft)}
p{color:var(--mut)}.kinds{display:grid;gap:10px}.kinds button{display:flex;gap:14px;align-items:center;padding:14px;border:1.5px solid var(--ln);border-radius:16px;width:100%}.kinds button:hover{border-color:var(--a)}.kinds b{display:block;font-weight:700}.kinds small{color:var(--mut);font-size:14px}
.ic{width:44px;height:44px;border-radius:13px;background:color-mix(in srgb,var(--a) 13%,var(--bg));color:var(--a);display:grid;place-items:center;flex:none}:host([dark]) .ic{color:var(--g)}.ic svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
form{display:grid;gap:16px}label{display:grid;gap:6px;font-weight:600}label small{font-weight:400;color:var(--mut);font-size:14px}input,textarea{width:100%;border:1.5px solid var(--ln);background:var(--soft);border-radius:12px;padding:11px 13px;font-weight:400;font-size:16px}textarea{min-height:76px;resize:vertical;line-height:1.7}input:focus,textarea:focus{border-color:var(--a);outline:0}
.spot{display:flex;gap:12px;align-items:center;border:1.5px dashed var(--a);border-radius:14px;padding:12px 14px;width:100%}.spot.ok{border-style:solid;background:color-mix(in srgb,var(--a) 8%,var(--bg))}.spot b{font-weight:600;display:block;overflow-wrap:anywhere}.spot small{color:var(--mut);font-size:14px}
.stars{display:flex;gap:6px;direction:ltr;justify-content:flex-end}.stars button{width:46px;height:46px}.stars svg{width:36px;height:36px;fill:var(--ln);transition:fill .15s,transform .15s}.stars .on svg{fill:var(--g)}.stars button:hover svg{transform:scale(1.1)}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chips button{border:1.5px solid var(--ln);border-radius:12px;padding:8px 14px;min-height:44px}.chips [aria-pressed=true]{background:var(--a);border-color:var(--a);color:#fff}
.go{background:var(--a);color:#fff;border-radius:14px;padding:13px 18px;font-weight:700;text-align:center;min-height:50px;width:100%;text-decoration:none;display:block}.go[disabled]{opacity:.55}.alt{color:var(--a);font-weight:600;padding:10px;text-align:center;width:100%}:host([dark]) .alt{color:var(--g)}.err{color:#b3261e;font-weight:600}:host([dark]) .err{color:#ffb4ab}
.pick{position:absolute;inset:0;pointer-events:auto;cursor:crosshair;touch-action:none}.ring{position:absolute;border:3px solid var(--g);border-radius:10px;box-shadow:0 0 0 9999px rgba(8,13,30,.42);pointer-events:none;transition:all .12s}
.tag{position:absolute;background:#131b33;color:#fff;border-radius:10px;padding:5px 12px;font-size:14px;max-width:min(300px,80vw);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none}
.bar{position:absolute;inset-inline:12px;bottom:calc(12px + env(safe-area-inset-bottom));margin:auto;width:min(520px,calc(100% - 24px));background:#131b33;color:#fff;border-radius:18px;padding:12px;display:grid;gap:10px;pointer-events:auto;box-shadow:0 12px 40px rgba(0,0,0,.35)}.bar p{color:#dfe5f6;font-size:15px;text-align:center}.bar div{display:flex;gap:8px}.bar button{flex:1;text-align:center;border-radius:12px;padding:11px;min-height:46px;background:#26325a;color:#fff;font-weight:600}.bar .m{background:#d9b45f;color:#1a1505}.bar.up{bottom:auto;top:calc(12px + env(safe-area-inset-top))}
.thx{text-align:center;display:grid;justify-items:center;gap:12px;padding:8px 0}.thx h2{font-size:25px}.thx p{max-width:36ch}.rose{width:170px;height:190px}.rose .p{transform-box:fill-box;transform-origin:50% 88%;animation:open 1s cubic-bezier(.2,.9,.25,1.15) both}.rose .stem{stroke-dasharray:120;animation:grow .7s ease-out both}.rose .leaf{transform-box:fill-box;transform-origin:0 100%;animation:open .6s .5s both}@keyframes open{from{transform:scale(0) rotate(-22deg);opacity:0}}@keyframes grow{from{stroke-dashoffset:120}}
.mine{display:grid;gap:10px}.mine article{border:1.5px solid var(--ln);border-radius:14px;padding:13px;display:grid;gap:6px}.mine b{font-weight:700}.mine .st{font-size:14px;color:var(--a);font-weight:600}:host([dark]) .mine .st{color:var(--g)}.mine .re{background:var(--soft);border-radius:10px;padding:9px 12px;color:var(--ink)}
.pts{display:flex;align-items:center;gap:12px;background:var(--soft);border-radius:14px;padding:12px 16px;margin-bottom:14px}.pts b{font-size:28px;font-weight:800;color:var(--a);line-height:1}:host([dark]) .pts b{color:var(--g)}
.nums{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px}.nums span{background:var(--soft);border-radius:14px;padding:10px 6px;text-align:center;font-size:14px;color:var(--mut)}.nums b{display:block;font-size:24px;font-weight:800;line-height:1.3;color:var(--ink)}.nums .on b{color:#1f9d55}.mine .on{display:inline-block;width:9px;height:9px;border-radius:50%;background:#25c46a;margin-inline-end:7px}.chips+.err{margin:10px 0;color:var(--a)}
.pop{position:absolute;inset-inline:12px;top:calc(12px + env(safe-area-inset-top));margin:auto;width:min(420px,calc(100% - 24px));display:flex;gap:12px;align-items:center;background:var(--bg);border:1px solid var(--ln);border-radius:18px;padding:12px 14px;box-shadow:0 14px 40px rgba(8,13,30,.28);pointer-events:auto;animation:dn .3s cubic-bezier(.2,.8,.2,1)}@keyframes dn{from{transform:translateY(-120%)}}.pop b,.nt b,.sw b{display:block;font-weight:700}.pop small,.nt small,.sw small{color:var(--mut);font-size:14px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.nt{display:flex;gap:12px;align-items:center}.nt .ic{width:38px;height:38px;border-radius:11px}.nw{border-color:var(--a)!important}.sw{display:flex;justify-content:space-between;align-items:center;gap:14px;width:100%;background:var(--soft);border-radius:16px;padding:13px 16px;margin-bottom:12px}.sw i{flex:none;width:50px;height:30px;border-radius:15px;background:#9aa3ba;position:relative;transition:background .15s}.sw i::after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:inset-inline-start .15s}.sw[aria-checked=true] i{background:#1f8a4c}.sw[aria-checked=true] i::after{inset-inline-start:23px}
.about{display:grid;gap:14px;justify-items:center;text-align:center}.about img{width:96px;height:96px;object-fit:contain}.about blockquote{border-block:1px solid var(--ln);padding:14px 4px;line-height:2;color:var(--ink)}.about cite{display:block;font-size:14px;color:var(--mut);font-style:normal}.about nav{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}.about nav a{border:1.5px solid var(--ln);border-radius:12px;padding:9px 16px;text-decoration:none;font-weight:600;min-height:44px}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`;
  const IC = { review: '<path d="M12 3l2.7 5.6 6.1.8-4.500 4.300 1.100 6.100L12 16.900 6.600 19.800l1.100-6.100L3.200 9.400l6.100-.8z"/>', problem: '<path d="M12 8v5M12 16.500v.01"/><path d="M10.300 4.200L2.800 17.500A2 2 0 0 0 4.500 20.500h15a2 2 0 0 0 1.700-3L13.700 4.200a2 2 0 0 0-3.400 0z"/>', idea: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.600 10.800c.7.600 1.100 1.300 1.100 2.200h5c0-.9.400-1.600 1.100-2.200A6 6 0 0 0 12 3z"/>', spot: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>', mail: '<path d="M4 6h16v12H4z"/><path d="M4 7l8 6 8-6"/>' };
  const ic = (k) => h("span", { class: "ic", html: `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>` });
  let host, root, back;
  function mount() {
    const top = [...document.querySelectorAll("dialog[open]")].pop() || document.body; // داخل النافذة المفتوحة، وإلا لا تُلمس
    if (!host) { host = h("div", { id: "sarh-kit" }); root = host.attachShadow({ mode: "open" }); root.append(h("style", { text: CSS })); host.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") close(); }); }
    for (const [k, v] of Object.entries({ position: 'fixed', inset: '0', 'z-index': '2147483000', visibility: 'visible', display: 'block', 'pointer-events': 'none', transform: 'none', opacity: '1' })) host.style.setProperty(k, v, 'important'); // التطبيق قد يخفي ما لا يعرفه
    if (host.parentNode !== top) top.append(host);
    host.style.setProperty("--sarh-accent", A().accent || "#24408e"); host.style.setProperty("--sarh-font", getComputedStyle(document.body).fontFamily);
    const m = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g)?.map(Number) || [255, 255, 255, 0]; const dark = (m[3] === undefined || m[3] > 0) ? (m[0] * .3 + m[1] * .59 + m[2] * .11) < 110 : matchMedia("(prefers-color-scheme:dark)").matches; host.toggleAttribute("dark", dark);
  }
  const clear = () => root && [...root.children].forEach((n) => n.tagName !== "STYLE" && n.remove());
  function close() { clear(); removeEventListener("scroll", follow, true); host?.remove(); back?.focus?.(); back = null; }
  function sheet(title, ...body) {
    mount(); clear(); const box = h("div", { class: "card", role: "dialog", "aria-modal": "true", "aria-label": title, tabindex: "-1" }, h("div", { class: "top" }, h("h2", { text: title }), h("button", { class: "x", type: "button", "aria-label": "إغلاق", text: "✕", onclick: close })), body);
    root.append(h("div", { class: "veil", onclick: (e) => e.target === e.currentTarget && close() }, box)); box.focus({ preventScroll: true }); return box;
  }

  /* ---- التحديد على الشاشة ---- */
  const KEEP = "button,a,input,select,textarea,label,img,canvas,video,svg,h1,h2,h3,h4,li,[role=button],[role=tab],[data-a],[data-act],article,section";
  const calm = (s) => String(s || "").replace(/\s+/g, " ").trim().replace(/[\d٠-٩][\d٠-٩.,٬٫]{2,}/g, "•••").replace(/\S+@\S+\.\S+/g, "•••").slice(0, 90); // لا نأخذ مبالغ ولا بريداً من شاشة المستخدم
  function describe(n) {
    const label = calm(n.getAttribute?.("aria-label") || n.labels?.[0]?.innerText || n.placeholder || n.alt || n.title || n.innerText || n.textContent) || { CANVAS: "رسم", IMG: "صورة", svg: "أيقونة", VIDEO: "فيديو" }[n.tagName] || "عنصر", path = [];
    for (let x = n; x && x !== document.body && path.length < 5; x = x.parentElement) { const d = [...x.attributes].find((a) => /^data-(a|act|v|view|tab|id|k)$/.test(a.name)); path.unshift(x.id ? `#${x.id}` : x.tagName.toLowerCase() + (d ? `[${d.name}=${d.value.slice(0, 24)}]` : x.classList[0] ? `.${x.classList[0]}` : "")); if (x.id) break; }
    const kind = { BUTTON: "زر", A: "رابط", INPUT: "خانة", TEXTAREA: "خانة", SELECT: "قائمة", IMG: "صورة", CANVAS: "رسم", H1: "عنوان", H2: "عنوان", H3: "عنوان" }[n.tagName] || (n.getAttribute?.("role") === "button" ? "زر" : "جزء");
    return { view: String(A().view?.() || document.title).slice(0, 80), text: `${kind}: ${label}`, path: path.join(" > "), tag: n.tagName.toLowerCase() };
  }
  let follow = () => {};
  function pick(done) {
    mount(); clear(); let node = null; const ring = h("div", { class: "ring", hidden: true }), tag = h("div", { class: "tag", hidden: true }), note = h("p", { text: "تنقّل في التطبيق إلى المكان، ثم اضغط «حدّد»." });
    const plane = h("div", { class: "pick", hidden: true }), a = h("button", { type: "button", class: "m", text: "حدّد" }), b = h("button", { type: "button", text: "رجوع" }), bar = h("div", { class: "bar" }, note, h("div", {}, a, b));
    const place = () => { if (!node?.isConnected) return; const r = node.getBoundingClientRect(); ring.hidden = tag.hidden = false; Object.assign(ring.style, { left: `${r.left - 5}px`, top: `${r.top - 5}px`, width: `${r.width + 10}px`, height: `${r.height + 10}px` }); tag.textContent = describe(node).text; Object.assign(tag.style, { left: `${Math.max(8, Math.min(r.left, innerWidth - 310))}px`, top: `${r.top > 48 ? r.top - 44 : Math.min(innerHeight - 40, r.bottom + 10)}px` }); bar.classList.toggle("up", r.top > innerHeight * .55); };
    follow = place;
    const under = (e) => { plane.style.pointerEvents = "none"; const raw = document.elementFromPoint(e.clientX, e.clientY); plane.style.pointerEvents = ""; if (!raw || raw === host || raw === document.body || raw === document.documentElement) return null; const k = raw.closest(KEEP); return k && k.getBoundingClientRect().height < innerHeight * .9 ? k : raw; };
    const browse = () => { plane.hidden = true; ring.hidden = tag.hidden = true; node = null; note.textContent = "تنقّل في التطبيق إلى المكان، ثم اضغط «حدّد»."; a.textContent = "حدّد"; b.textContent = "رجوع"; };
    plane.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !plane.dataset.set) { const n = under(e); if (n && n !== node) { node = n; place(); } } });
    plane.addEventListener("pointerup", (e) => { const n = under(e); if (!n) return; node = n; plane.dataset.set = "1"; place(); note.textContent = "هذا هو المكان؟ المس غيره لتغيّره."; a.textContent = "نعم، هذا"; b.textContent = "تنقّل"; });
    plane.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); });
    a.addEventListener("click", () => { if (plane.hidden) { plane.hidden = false; delete plane.dataset.set; note.textContent = "المس الزر أو الفقرة أو الصورة التي تقصدها."; a.textContent = "نعم، هذا"; b.textContent = "تنقّل"; return; } if (!node) { note.textContent = "المس مكاناً على الشاشة أولاً."; return; } const t = describe(node); removeEventListener("scroll", follow, true); done(t); });
    b.addEventListener("click", () => { if (!plane.hidden) return browse(); done(null); });
    addEventListener("scroll", follow, true); root.append(plane, ring, tag, bar); a.focus();
  }

  /* ---- النموذج ---- */
  const K = {
    review: { t: "تقييم", s: "كم نجمة، وما أعجبك وما ينقص", title: "رأيك في جملة", ph: "مثال: سهل وواضح", q: [["liked", "ما الذي أعجبك؟", ""], ["missing", "ما الذي ينقصه؟", ""]] },
    problem: { t: "مشكلة", s: "شيء لا يعمل، أو خطأ في المحتوى", title: "المشكلة في جملة", ph: "مثال: الزر لا يستجيب", q: [["happened", "ماذا حدث؟", "ما ضغطته، وما ظهر لك"], ["expected", "ماذا كان يجب أن يحدث؟", ""]], chips: ["often", "هل تتكرر؟", ["كل مرة", "أحياناً", "مرة واحدة"]] },
    idea: { t: "اقتراح", s: "مميزة تريدها، أو تعديل يحسّن شيئاً", title: "الاقتراح في جملة", ph: "مثال: تقرير أسبوعي", q: [["need", "ما الذي تحتاجه؟", "الموقف الذي احتجتها فيه"], ["how", "كيف تتخيلها؟", ""]], chips: ["pay", "لو كانت لها تكلفة شهرية مثل الذكاء الاصطناعي؟", [["yes", "أدفعها"], ["unsure", "حسب المبلغ"], ["no", "لا"]]] },
  };
  async function voice(kind, draft = { fields: {} }) {
    back ||= document.activeElement; const name = A().name || "التطبيق";
    if (!kind && !A().demo) { const ok = await A().token?.().catch(() => null); if (!ok?.token) return sheet(`رأيك في ${name}`, h("p", { text: "ادخل بحسابك أولاً، حتى نرد عليك وتصلك نقاطك." })); }
    if (!kind) return sheet(`ساعدنا نحسّن ${name}`, h("div", { class: "kinds" }, Object.entries(K).map(([k, v]) => h("button", { type: "button", onclick: () => voice(k) }, ic(k), h("span", {}, h("b", { text: v.t }), h("small", { text: v.s })))), !A().demo && h("button", { type: "button", onclick: notices }, ic("bell"), h("span", {}, h("b", { text: "إشعاراتي" }), h("small", { text: "الردود والتفعيل والنقاط، وتوصيلها إلى هاتفك" }))), h("button", { type: "button", onclick: mine }, ic("mail"), h("span", {}, h("b", { text: "رسائلي ونقاطي" }), h("small", { text: "ما أرسلته، والردود عليه" })))));
    const c = K[kind], err = h("p", { class: "err", role: "alert" }), send = h("button", { class: "go", type: "submit", text: "أرسل" }); let rate = draft.rating || 0;
    const read = () => { draft.title = f.elements.title.value; c.q.forEach(([k]) => { draft.fields[k] = f.elements[k].value; }); draft.rating = rate; };
    const spot = h("button", { type: "button", class: `spot${draft.target ? " ok" : ""}`, onclick: () => { read(); pick((t) => { if (t) draft.target = t; voice(kind, draft); }); } }, ic("spot"), h("span", {}, h("b", { text: draft.target ? draft.target.text : "حدّد المكان على الشاشة" }), h("small", { text: draft.target ? `في ${draft.target.view}. اضغط لتغييره` : "تتنقل في التطبيق وتلمس الزر أو الفقرة نفسها" })));
    const stars = kind === "review" && h("div", { class: "stars", role: "radiogroup", "aria-label": "عدد النجوم" }, [1, 2, 3, 4, 5].map((i) => h("button", { type: "button", role: "radio", "aria-checked": String(rate === i), "aria-label": `${i} من 5`, class: i <= rate ? "on" : "", html: '<svg viewBox="0 0 24 24"><path d="M12 2.500l2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.400l-5.900 3.100 1.200-6.500L2.500 9.400l6.600-.9z"/></svg>', onclick: (e) => { rate = i; stars.querySelectorAll("button").forEach((b, j) => { b.classList.toggle("on", j < i); b.setAttribute("aria-checked", String(j + 1 === i)); }); } })));
    const chips = c.chips && h("label", { as: "div" }, c.chips[1], h("div", { class: "chips" }, c.chips[2].map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o], now = () => c.chips[0] === "pay" ? draft.pay : draft.fields.often; return h("button", { type: "button", "aria-pressed": String(now() === v), text: t, onclick: (e) => { e.preventDefault(); if (c.chips[0] === "pay") draft.pay = v; else draft.fields.often = v; e.currentTarget.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget))); } }); })));
    const f = h("form", { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); read(); err.textContent = ""; if (kind === "review" && !rate) { err.textContent = "اختر عدد النجوم."; return; } if (draft.title.trim().length < 3) { err.textContent = "اكتب جملة قصيرة في الخانة الأولى."; f.elements.title.focus(); return; }
      if (kind !== "review" && !Object.values(draft.fields).some((v) => v?.trim())) { err.textContent = "أجب عن سؤال واحد على الأقل."; return; }
      send.disabled = true; send.textContent = "يُرسل…";
      try { const out = A().demo ? { reference: "" } : await call("voice", { kind, title: draft.title, fields: draft.fields, target: draft.target, rating: rate || undefined, pay: draft.pay, device: [device.kind, device.os, device.browser].filter(Boolean).join(" ") }); await thanks(kind, draft, out); } catch (x) { err.textContent = x.message; send.disabled = false; send.textContent = "أرسل"; } } },
      stars, h("label", {}, c.title, h("input", { name: "title", maxlength: "90", placeholder: c.ph, value: draft.title || "", autocomplete: "off" })), spot, c.q.map(([k, t, s]) => { const x = h("textarea", { name: k, maxlength: "1200", rows: "2" }); x.value = draft.fields[k] || ""; return h("label", {}, t, s && h("small", { text: s }), x); }), chips, err, send);
    sheet(`${c.t} عن ${name}`, f); if (!draft.target) f.elements.title.focus({ preventScroll: true });
  }
  /* وردة تتفتح باسمه */
  const petals = [[0, 1.0, "#a3123a"], [60, 1, "#b81a45"], [-60, 1, "#b81a45"], [115, .95, "#c62a53"], [-115, .95, "#c62a53"], [30, .72, "#d8406a"], [-35, .72, "#d8406a"], [180, .62, "#e0587d"], [80, .5, "#ea7595"], [-80, .5, "#ea7595"], [0, .34, "#f49db4"]];
  const rose = () => `<svg class="rose" viewBox="0 0 170 190" aria-hidden="true"><path class="stem" d="M85 96C84 128 80 152 88 186" fill="none" stroke="#3f7a4a" stroke-width="6" stroke-linecap="round"/><path class="leaf" d="M84 146c16-18 36-18 48-10-10 16-30 22-48 10z" fill="#4f9159"/><path class="leaf" d="M84 162c-14-16-32-15-43-8 9 14 27 20 43 8z" fill="#3f7a4a"/><g transform="translate(85 66)">${petals.map(([r, s, c], i) => `<g transform="rotate(${r}) scale(${s})"><path class="p" style="animation-delay:${(.45 + i * .09).toFixed(2)}s" d="M0 6C-34 2-40-34-16-48-8-53 8-53 16-48 40-34 34 2 0 6z" fill="${c}"/></g>`).join("")}</g></svg>`;
  async function thanks(kind, draft, out) {
    const who = A().demo ? "" : ((await A().token?.().catch(() => null))?.name || "").trim().split(/\s+/)[0], on = draft.target ? `«${draft.target.text.replace(/^[^:]+: /, "")}»` : `«${draft.title.trim()}»`;
    const line = { review: `رأيك ${on} وصلنا، وهو يهمنا. به نعرف ما نحافظ عليه وما نغيّره.`, problem: `شكراً لأنك أخبرتنا عن ${on}. سنراجع المكان الذي حددته ونصلحه.`, idea: `اقتراحك ${on} وصلنا. ندرسه ونرد عليك هنا، ولا تكلفة قبل موافقتك.` }[kind];
    sheet(who ? `شكراً يا ${who}` : "شكراً لك", h("div", { class: "thx", role: "status" }, h("div", { html: rose() }), h("p", { text: line }), h("p", { text: A().demo ? "هذا عرض تجريبي، فلم يُرسل شيء." : "إذا اعتمدته الإدارة تصلك نقاط في حسابك." }), h("button", { class: "go", type: "button", text: "تم", onclick: close }), !A().demo && h("button", { class: "alt", type: "button", text: "رسائلي ونقاطي", onclick: mine })));
  }
  const ST = { new: "وصلت", accepted: "مقبولة", quoted: "عُرضت عليك تكلفة", agreed: "وافقت على التكلفة", building: "يُعمل عليها", done: "نُفذت", declined: "لن تُنفذ" };
  async function mine() {
    const box = sheet("رسائلي ونقاطي", h("p", { text: "لحظة…" })), p = box.lastChild;
    try { const d = await call("voice", { do: "mine" }); p.replaceWith(h("div", {}, h("div", { class: "pts" }, h("b", { text: String(d.points) }), h("span", { text: "نقطة في حسابك" })), h("div", { class: "mine" }, d.feedback.length ? d.feedback.map((f) => h("article", {}, h("span", { class: "st", text: `${K[f.kind].t}، ${ST[f.status]}` }), h("b", { text: f.title }), f.reply && h("p", { class: "re", text: f.reply }), f.status === "quoted" && h("p", { text: `التكلفة: ${[f.cost_once && `${f.cost_once.toLocaleString("en-US")} د.ع مرة واحدة`, f.cost_month && `${f.cost_month.toLocaleString("en-US")} د.ع كل شهر`].filter(Boolean).join("، و")}. توافق أو ترفض من حسابك في صَرح.` }))) : h("p", { text: "لم ترسل شيئاً بعد." })), h("button", { class: "alt", type: "button", text: "رسالة جديدة", onclick: () => voice() }))); } catch (e) { p.textContent = e.message; }
  }

  /* ---- الإشعارات ---- */
  const NI = { access: '<path d="M5 11h14v10H5z"/><path d="M8 11V7a4 4 0 0 1 7.500-2"/>', points: IC.review, reply: IC.mail, request: IC.mail, message: IC.mail, admin: '<path d="M6 10a6 6 0 1 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7z"/><path d="M10 20a2 2 0 0 0 4 0"/>' };
  Object.assign(IC, { bell: NI.admin, ...Object.fromEntries(Object.entries(NI).map(([k, v]) => ["n_" + k, v])) });
  const ago = (t) => { const m = Math.round((Date.now() - Date.parse(t)) / 6e4); return m < 2 ? "الآن" : m < 60 ? `قبل ${m} د` : m < 1440 ? `قبل ${Math.round(m / 60)} س` : new Date(t).toLocaleDateString("ar-IQ-u-nu-latn", { day: "numeric", month: "long" }); };
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* */ } } };
  // إشعار جديد والتطبيق مفتوح: بطاقة صغيرة أعلى الشاشة، تختفي وحدها، ولا تقاطع نافذة مفتوحة
  function pop(n, act) {
    if (host?.isConnected || document.querySelector("dialog[open]")) return false; mount(); clear();
    const t = h("button", { type: "button", class: "pop", onclick: () => { close(); act(); } }, ic("n_" + n.kind in IC ? "n_" + n.kind : "bell"), h("span", {}, h("b", { text: n.title }), n.body && h("small", { text: n.body })));
    root.append(h("div", { role: "status" }, t)); setTimeout(() => { if (t.isConnected) close(); }, 7000); return true;
  }
  function nudge(st) {
    const n = st.notices?.last; if (n?.new && n.id > +(store.get("sarh.notice") || 0) && pop(n, notices)) { store.set("sarh.notice", n.id); return; }
    const end = Date.parse(A().trial?.()?.trial_end || ""), left = end - Date.now(), k = `sarh.end.${end}`;
    if (st.status !== "active" && left > 0 && left < 6 * 36e5 && !store.get(k) && pop({ kind: "access", title: `بقي ${Math.max(1, Math.round(left / 36e5))} س من تجربتك`, body: "بياناتك تبقى محفوظة، وتفتحها برمز التفعيل." }, () => window.open(`${SITE}/product.html?slug=${A().product}`, "_blank", "noopener"))) store.set(k, 1);
  }
  const canPush = () => "Notification" in window && "PushManager" in window && "serviceWorker" in navigator && !A().ownPush;
  const sub = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  const b64 = (v) => Uint8Array.from(atob(v.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - v.length % 4) % 4)), (c) => c.charCodeAt(0));
  async function pushOn() {
    if (await Notification.requestPermission() !== "granted") throw new Error("المتصفح يمنع الإشعارات. اسمح بها من إعدادات الموقع ثم أعد المحاولة.");
    const reg = await navigator.serviceWorker.ready, { key } = await call("push", { key: true });
    const s = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }), j = s.toJSON(); await call("push", { endpoint: s.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
  }
  async function pushOff() { const s = await sub(); if (s) { await call("push", { endpoint: s.endpoint, off: true }); await s.unsubscribe(); } }
  async function notices() {
    back ||= document.activeElement; const list = h("div", { class: "mine" }, h("p", { text: "لحظة…" })), sw = h("div", {}), err = h("p", { class: "err", role: "alert" }); sheet("إشعاراتي", sw, list);
    if (canPush()) { const draw = async () => { const on = Notification.permission === "granted" && !!await sub().catch(() => null); sw.replaceChildren(h("button", { type: "button", class: "sw", role: "switch", "aria-checked": String(on), onclick: async (e) => { const b = e.currentTarget; b.disabled = true; err.textContent = ""; try { await (on ? pushOff() : pushOn()); } catch (x) { err.textContent = x.message; } draw(); } }, h("span", {}, h("b", { text: "وصّلها إلى هذا الجهاز" }), h("small", { text: "حتى والتطبيق مغلق. للمهم فقط: تفعيل، رد، نقاط." })), h("i", {})), err); }; draw(); }
    else if (/iPhone|iPad/.test(ua) && !navigator.standalone && !A().ownPush) sw.append(h("p", { text: "لتصلك على الآيفون والتطبيق مغلق: أضف التطبيق إلى الشاشة الرئيسية وافتحه منها." }));
    try { const d = await call("notices", { read: true }); if (d.items[0]) store.set("sarh.notice", d.items[0].id);
      list.replaceChildren(...(d.items.length ? d.items.map((n) => h("article", { class: n.new ? "nw" : "" }, h("span", { class: "nt" }, ic("n_" + n.kind), h("span", {}, h("b", { text: n.title }), h("small", { text: ago(n.at) }))), n.body && h("p", { text: n.body }))) : [h("p", { text: "لا إشعارات بعد. يصلك هنا كل رد وتفعيل ونقاط." })])); } catch (x) { list.replaceChildren(h("p", { class: "err", text: x.message })); }
  }
  const atHash = () => { if (location.hash === "#sarh-notices") { history.replaceState(null, "", location.pathname); setTimeout(notices, 900); } }; atHash(); addEventListener("hashchange", atHash);

  if (window.top !== window) document.head.append(h("style", { text: "html,body,*{scrollbar-width:none}::-webkit-scrollbar{display:none}" })); // داخل الهاتف في موقع صَرح

  /* ---- سرعة الضغط: لا انتظار لنقرة ثانية، ورد فوري تحت الإصبع ---- */
  document.head.append(h("style", { text: "button,a,[role=button],[data-a],[data-act],label,summary{touch-action:manipulation;-webkit-tap-highlight-color:transparent}@media(hover:none){button:active,[role=button]:active,[data-act]:active{opacity:.72;transition:opacity 0s}}" }));

  /* ---- لوحة الإدارة داخل التطبيق: لمالك صَرح ببريده، ولمن خوّله لهذا النظام. الخادم يفحص الصلاحية في كل طلب ---- */
  let door = null;
  function manage(on) {
    if (!on || A().demo) { door?.remove(); door = null; return; } if (door?.isConnected) return;
    door = h("button", { type: "button", id: "sarh-manage", "aria-label": "إدارة التطبيق", text: "إدارة", onclick: () => admin() }); door.style.cssText = "position:fixed;inset-inline-start:10px;bottom:calc(92px + env(safe-area-inset-bottom));z-index:2147482000;min-height:44px;padding:8px 16px;border:0;border-radius:22px;background:#131b33;color:#f0cf8e;font:700 15px/1.2 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);visibility:visible!important"; document.body.append(door);
  }
  addEventListener("sarh-kit:state", (e) => manage(e.detail?.admin));
  const AC = { active: "مفعّل", trial: "في التجربة", ended: "انتهت تجربته", stopped: "موقوف", none: "لم يبدأ" }, CO = { ready: "جاهز", partly: "استُعمل بعضه", used: "استُعمل", expired: "انتهى", disabled: "معطّل" };
  const hm = (m) => m > 59 ? `${Math.floor(m / 60)} س ${Math.round(m % 60)} د` : `${Math.round(m)} د`;
  async function admin(tab = "people", q = "") {
    back ||= document.activeElement; const body = h("div", {}, h("p", { text: "لحظة…" })); sheet(`إدارة ${A().name}`, body);
    let d; try { d = await call("admin", { do: "home" }); } catch (x) { return body.replaceChildren(h("p", { class: "err", text: x.message })); }
    const err = h("p", { class: "err", role: "status" }), list = h("div", { class: "mine" }), one = (r) => r.apps?.[0] || {}, cnt = (k) => d.people.filter((r) => r.access === k).length;
    const grant = async (email, b) => { b.disabled = true; err.textContent = ""; try { await call("admin", { do: "grant", email }); err.textContent = `فُعّل لـ${email}.`; const r = d.people.find((x) => x.email === email); if (r) r.access = "active"; draw(); } catch (x) { err.textContent = x.message; b.disabled = false; } };
    const V = {
      people: () => { const f = h("input", { type: "search", placeholder: "اسم أو بريد، أو بريد جديد تفعّل له", value: q, dir: "auto", oninput: (e) => { q = e.target.value.trim().toLowerCase(); rows(); } }), box = h("div", { class: "mine" });
        const rows = () => { const l = d.people.filter((r) => !q || `${r.name} ${r.email}`.toLowerCase().includes(q)).slice(0, 80); box.replaceChildren(...l.map((r) => h("article", {}, h("b", {}, r.online ? h("i", { class: "on" }) : "", r.name || r.email), h("span", { class: "st", text: `${r.email}` }), h("p", { text: [AC[r.access], one(r).trial_end && r.access !== "active" && `التجربة إلى ${new Date(one(r).trial_end).toLocaleString("ar-IQ-u-nu-latn", { dateStyle: "medium", timeStyle: "short" })}`, `استعمله ${hm(r.seconds / 60)}`, one(r).device].filter(Boolean).join("، ") }), r.access !== "active" && h("button", { type: "button", class: "go", text: "فعّله الآن", onclick: (e) => grant(r.email, e.currentTarget) }))), /^\S+@\S+\.\S+$/.test(q) && !d.people.some((r) => r.email === q) ? h("button", { type: "button", class: "go", text: `فعّل لـ${q}`, onclick: (e) => grant(q, e.currentTarget) }) : l.length ? "" : h("p", { text: "لا أحد بهذا الاسم." })); }; rows(); return [f, box]; },
      codes: () => [h("button", { type: "button", class: "go", text: "ولّد 5 أكواد", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { const r = await call("admin", { do: "code", count: 5 }), t = (r.codes.codes || r.codes).join("\n"); b.replaceWith(h("textarea", { readonly: true, rows: 6, dir: "ltr", text: t })); await navigator.clipboard?.writeText(t).catch(() => {}); err.textContent = "نُسخت. احفظها، فلا تظهر كاملة مرة ثانية."; } catch (x) { err.textContent = x.message; b.disabled = false; } } }), ...d.codes.slice(0, 100).map((c) => h("article", {}, h("span", { class: "st", text: CO[c.state] }), h("b", { dir: "ltr", text: `SARH-…-${c.preview}` }), h("p", { text: [c.to_emails?.join("، "), c.used_at && new Date(c.used_at).toLocaleDateString("ar-IQ-u-nu-latn"), c.note].filter(Boolean).join("، ") || "لم يستعمله أحد" })))],
      voice: () => d.voice.length ? d.voice.slice(0, 120).map((f) => h("article", {}, h("span", { class: "st", text: `${K[f.kind].t}، ${ST[f.status]}${f.rating ? `، ${f.rating} من 5` : ""}` }), h("b", { text: f.title }), f.target?.text && h("p", { class: "re", text: `${f.target.view || ""}: ${f.target.text}` }), Object.values(f.fields || {}).map((v) => h("p", { text: v })), h("p", { text: f.name || f.email }))) : [h("p", { text: "لا آراء بعد." })],
    };
    const draw = () => { list.replaceChildren(...V[tab]()); tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.t === tab))); };
    const tabs = h("div", { class: "chips" }, [["people", `الناس ${d.people.length}`], ["codes", `الأكواد ${d.codes.length}`], ["voice", `الآراء ${d.voice.length}`]].map(([t, x]) => h("button", { type: "button", "data-t": t, text: x, onclick: () => { tab = t; draw(); } })));
    body.replaceChildren(h("div", { class: "nums" }, [[d.online, "متصل الآن", "on"], [cnt("active"), "مفعّل"], [cnt("trial"), "في التجربة"], [cnt("ended"), "انتهت"]].map(([v, t, c]) => h("span", { class: c || "" }, h("b", { text: String(v) }), t))), tabs, err, list, h("a", { class: "alt", href: `${SITE}/admin.html#stats`, target: "_blank", rel: "noopener", text: "اللوحة الكاملة في صَرح" })); draw();
  }

  /* ---- بطاقة صَرح في الإعدادات ---- */
  function about() {
    back ||= document.activeElement;
    sheet("عن صَرح", h("div", { class: "about" }, h("p", { text: `${A().name || "هذا التطبيق"} من صَرح: أنظمة عربية لمالك ودراستك ويومك، بدفعة واحدة وبلا اشتراك.` }),
      h("blockquote", {}, "إن نفعك هذا التطبيق فادعُ لمن بناه بظهر الغيب، ولك مثل ما دعوت.", h("cite", { text: "قال ﷺ: «دَعْوَةُ الْمَرْءِ الْمُسْلِمِ لِأَخِيهِ بِظَهْرِ الْغَيْبِ مُسْتَجَابَةٌ». صحيح مسلم 2733" })),
      !A().demo && h("button", { type: "button", class: "alt", text: "إشعاراتي", onclick: notices }),
      h("nav", {}, [["موقع صَرح", SITE], ["إنستغرام sarh.1448", "https://instagram.com/sarh.1448"], ["اكتب لنا", `${SITE}/contact.html`]].map(([t, u]) => h("a", { href: u, target: "_blank", rel: "noopener", text: t })))));
  }

  /* ---- العرض داخل موقع صَرح ---- */
  if (window.top !== window) addEventListener("message", (e) => {
    if (e.origin !== SITE && !(local && /^http:\/\/127\.0\.0\.1:\d+$/.test(e.origin))) return; const d = e.data || {};
    if (d.type === "sarh:ask" && typeof d.text === "string" && A().demo) A().ask?.(d.text.slice(0, 200));
    if (d.type === "sarh:voice" && A().demo) voice(); if (d.type === "sarh:go" && A().demo) A().go?.(String(d.view || ""));
  });
  const ready = () => { if (window.top !== window && A().demo) window.parent.postMessage({ type: "sarh:ready", product: A().product }, "*"); };
  addEventListener("sarh-app:ready", ready); window.SarhKit = { voice, about, notices, rose, mine, hello, call, close, ready, device, redeem: (code) => call("redeem", { code }), admin, get state() { return state; } };
})();
