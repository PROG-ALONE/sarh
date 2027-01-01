/* التجربة الحية: شعار التطبيق واسمه، ثم خطوة الدخول، ثم التطبيق نفسه يعمل ببيانات تجريبية داخل هاتف.
   التطبيق في إطار من نطاقه، ولا يتبادل مع الموقع إلا رسائل: سؤال للمساعد، أو «صرت جاهزاً». */
(() => {
  "use strict";
  const { el, t, icon, nameOf, taglineOf, logo, vars, base, toast } = window.SarhUI, C = window.SarhCatalog;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, LOCAL = location.hostname === "127.0.0.1" ? window.SARH_DEMO || {} : {};
  const urlOf = (item) => LOCAL[item.slug] || item.url, wait = (ms) => new Promise((r) => setTimeout(r, calm ? Math.min(ms, 120) : ms));

  function mount(box, { onApp } = {}) {
    let now = null, run = 0, ready = false, frame = null, queue = [], beat = 0;
    const screen = el("div", { class: "live-screen" }), device = el("div", { class: "live-phone" }, screen), bar = el("div", { class: "live-bar" });
    box.replaceChildren(device, bar);
    const track = (e) => now && window.SarhTrack?.(now.slug, e);

    addEventListener("message", (e) => {
      if (!frame || e.source !== frame.contentWindow || e.origin !== new URL(urlOf(now), location.href).origin) return;
      if (e.data?.type === "sarh:ready") { ready = true; device.dispatchEvent(new Event("ready")); queue.splice(0).forEach(post); }
    });
    const post = (msg) => frame?.contentWindow.postMessage(msg, new URL(urlOf(now), location.href).origin);
    const send = (msg) => { if (ready) post(msg); else queue.push(msg); };

    /* 1. الشعار والاسم */
    function splash(item) {
      const node = el("div", { class: "live-splash", style: vars(item) }, logo(item, 92), el("b", { text: nameOf(item) }), el("span", { text: taglineOf(item) }));
      screen.replaceChildren(node); return node;
    }
    /* 2. الدخول كما يراه صاحب الحساب، ببريد ورمز تجريبيين */
    function signIn(item) {
      const mail = el("span", { class: "live-mail", dir: "ltr" }), boxes = el("span", { class: "live-code", dir: "ltr" }, Array.from({ length: 6 }, () => el("i")));
      const go = el("button", { class: "btn", type: "button", text: t("ادخل وجرّب", "Enter and try"), onclick: () => enter(item) });
      const node = el("div", { class: "live-in", style: vars(item) }, logo(item, 64), el("b", { text: t(`ادخل إلى ${item.name}`, `Sign in to ${nameOf(item)}`) }),
        el("label", {}, el("small", { text: t("بريدك", "Your email") }), mail), el("label", {}, el("small", { text: t("الرمز الذي يصلك", "The code we send") }), boxes), go,
        el("small", { class: "live-fine", text: t("حساب تجريبي. لا نطلب منك شيئاً.", "A sample account. We ask you for nothing.") }));
      screen.append(node); requestAnimationFrame(() => node.classList.add("in"));
      return { node, go, async type(id) { for (const ch of "sara@example.com") { if (id !== run) return; mail.textContent += ch; await wait(34); } for (const [i, cell] of [...boxes.children].entries()) { if (id !== run) return; cell.textContent = "482915"[i]; await wait(95); } } };
    }
    /* 3. التطبيق نفسه */
    function load(item) {
      ready = false; queue = []; frame?.remove();
      frame = el("iframe", { class: "live-app", title: t(`${item.name}، نسخة تجريبية تعمل`, `${nameOf(item)}, a working sample`), src: urlOf(item).replace(/#.*$/, "") + "#demo", allow: "autoplay", referrerPolicy: "origin" });
      frame.tabIndex = -1; screen.prepend(frame);
    }
    async function enter(item, auto) {
      const id = ++run; if (!frame || frame.dataset.slug !== item.slug) { load(item); frame.dataset.slug = item.slug; }
      const veil = screen.querySelector(".live-in"); veil?.querySelector(".btn")?.replaceWith(el("span", { class: "live-wait", role: "status", text: t("نفتح التطبيق…", "Opening…") }));
      if (!ready) await new Promise((done) => { const end = () => { clearTimeout(timer); device.removeEventListener("ready", end); done(); }, timer = setTimeout(end, 15000); device.addEventListener("ready", end); });
      if (id !== run) return;
      if (!ready) { veil?.querySelector(".live-wait")?.replaceWith(el("span", { class: "live-wait", text: t("اتصالك بطيء الآن.", "Your connection is slow.") }), el("a", { class: "btn", href: urlOf(item) + "#demo", target: "_blank", rel: "noopener", text: t("افتحه في صفحته", "Open it on its own page") })); return; }
      screen.querySelectorAll(".live-splash,.live-in").forEach((n) => { n.classList.add("out"); setTimeout(() => n.remove(), calm ? 0 : 420); });
      frame.tabIndex = 0; device.classList.add("on"); track("demo"); clearInterval(beat); beat = setInterval(() => { if (!document.hidden && device.classList.contains("on")) track("beat"); }, 60000);
      if (!auto) frame.focus({ preventScroll: true });
    }
    async function open(item, start) {
      const id = ++run; clearInterval(beat); ready = false; frame?.remove(); frame = null; queue = []; now = item; device.classList.remove("on"); onApp?.(item); chrome(item);
      splash(item); if (start) { load(item); frame.dataset.slug = item.slug; }
      await wait(start ? 1000 : 1500); if (id !== run) return;
      const form = signIn(item); await wait(260); await form.type(id); if (id !== run) return;
      if (start) { await wait(350); if (id === run) enter(item, true); }
    }
    function chrome(item) {
      bar.replaceChildren(el("button", { class: "link", type: "button", text: t("أعد من البداية", "Start over"), onclick: () => open(item, true) }), el("a", { class: "link", href: urlOf(item) + "#demo", target: "_blank", rel: "noopener", text: t("كبّر الشاشة", "Full screen") }), el("button", { class: "link", type: "button", text: t("قل رأيك فيه", "Give feedback"), onclick: () => { ask(null, { type: "sarh:voice" }); } }));
    }
    function ask(text, msg = { type: "sarh:ask", text }) {
      const on = device.classList.contains("on"); if (text) track("ask");
      if (!frame) { load(now); frame.dataset.slug = now.slug; } send(msg); if (!on) enter(now, true);
      const r = device.getBoundingClientRect(); if (r.top < 60 || r.top > innerHeight * .45) device.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    }
    return { open, ask, get app() { return now; } };
  }

  /* ما يتغير مع كل تطبيق: أفضل ما فيه، ومحادثة مساعده، والسعر */
  function panel(box, live) {
    return (item) => {
      const input = el("input", { type: "text", maxLength: 200, placeholder: t("اكتب سؤالك هنا", "Type your question"), "aria-label": t(`اسأل ${item.live.bot}`, `Ask the ${nameOf(item)} assistant`), autocomplete: "off" });
      const say = (q) => { if (!q.trim()) return input.focus(); live.ask(q.trim()); input.value = ""; };
      box.replaceChildren(el("h3", {}, logo(item, 44), nameOf(item)), el("p", { text: t(item.description, item.enTagline) }),
        el("ul", { class: "live-best" }, item.live.best.map((i) => item.features[i]).filter(Boolean).map((f) => el("li", {}, el("b", { text: f.title }), el("span", { text: f.text })))),
        el("div", { class: "live-chat" }, el("b", {}, icon("chat"), t(`تكلّم مع ${item.live.bot}`, `Talk to the ${nameOf(item)} assistant`)), el("p", { text: t("يقرأ بيانات هذه التجربة ويجيبك بأرقامها على شاشة الهاتف.", "It reads the sample data and answers on the phone screen.") }),
          el("div", { class: "live-chips" }, item.live.ask.map((q) => el("button", { type: "button", text: q, onclick: () => say(q) }))),
          el("form", { onsubmit: (e) => { e.preventDefault(); say(input.value); } }, input, el("button", { class: "btn sm", type: "submit", "aria-label": t("أرسل", "Send") }, icon("send")))),
        el("div", { class: "live-buy" }, window.SarhUI.priceNode(item), el("div", { class: "row" }, item.buyable && window.SarhCart.button(item, "btn"), el("a", { class: "btn line", href: base + C.pageOf(item), text: t("كل التفاصيل", "All details") }))), item.notice ? el("p", { class: "note", text: item.notice }) : "");
      for (const [k, v] of Object.entries(vars(item))) box.style.setProperty(k, v);
    };
  }
  window.SarhLive = { mount, panel };
})();
