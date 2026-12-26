/* مركز المساعدة: دليل كل نظام شاشة شاشة، وبحث واحد في الدليل وأسئلة المتجر. */
(() => {
  "use strict";
  const { el, t, nameOf, vars, src } = window.SarhUI, C = window.SarhCatalog, box = document.getElementById("appFaq"), input = document.getElementById("helpQuery"), page = document.querySelector(".doctext"); let app = "", ready = false;
  const found = el("section", { id: "found", hidden: true, "aria-live": "polite" }); page.prepend(found);
  const entry = ([q, a, , link], open) => el("details", { open }, el("summary", { text: q }), el("p", { text: a }), link && el("a", { class: "link", href: link, target: "_blank", rel: "noopener noreferrer", text: t("المصدر", "Source") }));
  function draw() {
    const apps = C.listed().filter((i) => i.faq?.length || window.SarhKnowledge?.[i.slug]); app = apps.some((i) => i.slug === app) ? app : apps[0]?.slug; const item = C.get(app); if (!item) return;
    const sections = Object.entries(window.SarhKnowledge?.[app] || {}), list = el("div", { class: "guide" });
    list.append(...sections.map(([name, rows]) => el("details", { class: "part" }, el("summary", {}, el("b", { text: name }), el("small", { class: "num", text: String(rows.length) })), el("div", { class: "faq" }, rows.map((r) => entry(r))))), ...(item.faq?.length ? [el("details", { class: "part", open: !sections.length }, el("summary", {}, el("b", { text: t("أسئلة عامة", "General questions") }), el("small", { class: "num", text: String(item.faq.length) })), el("div", { class: "faq" }, item.faq.map((f) => entry([f.q, f.a]))))] : []));
    box.replaceChildren(el("div", { class: "app-tabs", role: "group", "aria-label": t("اختر النظام", "Choose an app") }, apps.map((i) => el("button", { type: "button", "aria-pressed": String(i.slug === app), style: vars(i), onclick: () => { app = i.slug; draw(); } }, el("i", {}, el("img", { src: src(C.coverOf(i)), alt: "" })), el("b", { text: nameOf(i) })))), list);
  }
  const norm = (s) => window.SarhWords.norm(s);
  function filter() {
    const q = input.value.trim(), on = q.length > 1; found.hidden = !on; [...page.children].forEach((s) => { if (s !== found) s.hidden = on; }); document.querySelector(".toc")?.classList.toggle("off", on); if (!on) return;
    const words = norm(q).split(" ").filter((w) => w.length > 2), store = [...page.querySelectorAll("section:not(#found):not(#apps) details")].filter((d) => words.length && words.every((w) => norm(d.textContent).includes(w.replace(/^ال/, "")))).slice(0, 5);
    const guide = (window.SarhBrain?.search(q, "", 24) || []).filter((x) => x.score > 0.42).slice(0, 10);
    found.replaceChildren(el("h2", { text: store.length || guide.length ? t("وجدنا لك", "Found") : t("لا نتيجة بهذه الكلمات", "Nothing matches") }),
      store.length || guide.length ? el("div", { class: "faq" }, store.map((d) => { const n = d.cloneNode(true); n.open = false; return n; }), guide.map((x, i) => { const n = entry([x.doc.title, x.doc.text, "", x.doc.link], !store.length && !i); n.firstChild.append(el("small", { text: C.get(x.doc.app) ? nameOf(C.get(x.doc.app)) : "" })); return n; })) : el("p", { text: t("جرّب كلمة واحدة، أو اسأل المساعد بجملتك كما هي.", "Try one word, or ask the assistant.") }),
      el("button", { class: "btn line sm", type: "button", text: t("اسأل المساعد هذا السؤال", "Ask the assistant"), onclick: () => window.SarhAsk(q) }));
  }
  draw(); document.addEventListener("sarh:catalog", draw); window.SarhThink().then(() => { ready = true; draw(); filter(); });
  input.addEventListener("input", filter); document.getElementById("helpFind").addEventListener("submit", (event) => { event.preventDefault(); if (input.value.trim()) window.SarhAsk(input.value.trim()); else window.SarhAsk(""); });
})();
