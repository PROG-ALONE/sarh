/* صفحة المنتج: قالب واحد لكل تطبيق وكتاب، من الكتالوج. */
(() => {
  "use strict";
  const { logo, el, icon, t, lang, src, base, nameOf, taglineOf, vars, priceNode, toast } = window.SarhUI;
  const C = window.SarhCatalog, main = document.querySelector("main");
  const slug = document.body.dataset.product || new URLSearchParams(location.search).get("p") || "";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let timer = 0;

  function phone(item, images, live = true) {
    return el("div", { class: "phone" }, images.map((s, i) => el("img", { src: src(s.src), alt: live ? `${nameOf(item)}: ${s.title}` : "", class: i ? "" : "on", loading: i ? "lazy" : "eager" })));
  }
  function tour(item) {
    const frame = phone(item, item.shots), images = [...frame.children]; let index = 0;
    const tabs = item.shots.map((s, i) => el("button", { type: "button", role: "tab", "aria-selected": String(!i), tabIndex: i ? -1 : 0, onclick: () => { clearInterval(timer); pick(i); } }, el("b", { text: s.title }), el("span", { text: s.text })));
    const pick = (i, focus) => { index = i; images.forEach((n, k) => n.classList.toggle("on", k === i)); tabs.forEach((n, k) => { n.setAttribute("aria-selected", String(k === i)); n.tabIndex = k === i ? 0 : -1; }); if (focus) tabs[i].focus(); };
    const list = el("div", { role: "tablist", "aria-label": t("شاشات النظام", "Screens"), "aria-orientation": "vertical", onkeydown: (event) => { const d = { ArrowDown: 1, ArrowUp: -1 }[event.key]; if (!d) return; event.preventDefault(); clearInterval(timer); pick((index + d + tabs.length) % tabs.length, true); } }, tabs);
    const node = el("div", { class: "tour" }, frame, list);
    if (!calm && tabs.length > 1) new IntersectionObserver(([entry], watch) => { if (!entry.isIntersecting) return; watch.disconnect(); timer = setInterval(() => { if (!document.hidden) pick((index + 1) % tabs.length); }, 4200); }, { threshold: 0.4 }).observe(node);
    ["pointerenter", "focusin"].forEach((name) => node.addEventListener(name, () => clearInterval(timer)));
    return node;
  }
  const section = (cls, ...kids) => el("section", { class: `sec ${cls}` }, el("div", { class: "wrap" }, ...kids));

  function film(item) {
    const video = el("video", { src: src(item.video.src), poster: item.video.poster ? src(item.video.poster) : null, preload: "none", playsInline: true });
    const box = el("div", { class: "film", style: { "margin-top": "28px" } }, video, el("button", { class: "play", type: "button", "aria-label": t("تشغيل الفيديو", "Play video"), onclick: (event) => { event.currentTarget.remove(); video.controls = true; video.play().catch(() => {}); } }, el("span", {}, icon("play")), el("em", { text: item.video.title || nameOf(item) })));
    return box;
  }

  /* شاشة هاتف حقيقية تعمل، وبجانبها ما يظهر فيها الآن */
  function reel(item) {
    const v = item.video, video = el("video", { src: src(v.src), poster: src(v.poster), preload: "none", playsInline: true, muted: true, loop: true, "aria-label": `${nameOf(item)}: ${t("تسجيل من الهاتف", "phone recording")}` });
    const play = el("button", { class: "play", type: "button", "aria-label": t("تشغيل الفيديو", "Play video"), onclick: () => video.play().catch(() => {}) }, el("span", {}, icon("play")));
    const marks = v.chapters.map(([at, title, text]) => el("li", {}, el("button", { type: "button", onclick: () => { video.currentTime = at + 0.05; video.play().catch(() => {}); } }, el("b", { text: title }), el("span", { text }))));
    const mark = () => { const now = video.currentTime, i = v.chapters.findLastIndex(([at]) => at <= now + 0.05); marks.forEach((m, k) => m.firstChild.setAttribute("aria-current", String(k === Math.max(0, i)))); };
    video.addEventListener("timeupdate", mark); video.addEventListener("play", () => { play.hidden = true; }); video.addEventListener("pause", () => { play.hidden = false; }); video.addEventListener("click", () => video.pause()); mark();
    if (!calm) new IntersectionObserver(([e]) => { if (e.isIntersecting) video.play().catch(() => {}); else video.pause(); }, { threshold: 0.45 }).observe(video);
    return el("div", { class: "reel" }, el("div", { class: "phone" }, video, play), el("ol", {}, marks));
  }

  /* نظام لم يُنشر بعد: شعاره واسمه، وكلمة واحدة. */
  function waitingPage(item) {
    document.title = `${nameOf(item)} | Sarh`; for (const [k, v] of Object.entries(vars(item))) main.style.setProperty(k, v);
    main.replaceChildren(el("section", { class: "ph waiting" }, el("div", { class: "wrap" }, logo(item, 120),
      el("h1", { text: nameOf(item) }), el("p", { class: "tag", text: t("قريباً", "Coming soon") }), el("a", { class: "btn light", href: `${base}index.html#systems`, text: t("شاهد الأنظمة المتاحة", "See what is ready") }))));
  }

  /* التطبيق نفسه يعمل هنا. يبقى مكانه حين تصل الأسعار فلا يبدأ من جديد. */
  let box = null; function liveBox(item) { if (!box) { box = el("div", { class: "live" }); const live = window.SarhLive.mount(box); queueMicrotask(() => live.open(item)); } return box; }
  function render() {
    clearInterval(timer);
    const item = C.get(slug);
    if (!item) {
      main.replaceChildren(section("", el("div", { class: "empty" }, el("img", { src: `${base}assets/brand/arch.webp`, alt: "" }), el("h1", { text: t("هذا المنتج غير معروض", "This product is not listed") }), el("a", { class: "btn", href: `${base}index.html#systems`, text: t("تصفّح الأنظمة", "Browse apps") }))));
      return;
    }
    if (C.waiting(item)) { waitingPage(item); return; }
    document.title = `${nameOf(item)} | Sarh`;
    for (const [k, v] of Object.entries(vars(item))) main.style.setProperty(k, v);
    const book = item.kind === "book", cover = [{ src: C.coverOf(item), title: item.name }];
    const buy = () => window.SarhCart.button(item, "btn light"), open = item.url && item.buyable ? el("a", { class: "btn onnight", href: item.url, target: "_blank", rel: "noopener noreferrer", text: t("افتح التطبيق", "Open the app") }) : null;
    const others = C.listed().filter((x) => x.slug !== slug).slice(0, 4);
    main.replaceChildren(
      el("section", { class: "ph" }, el("div", { class: "wrap" },
        el("div", { class: "copy" }, el("h1", { class: "with-logo" }, item.kind === "app" && logo(item, 72), nameOf(item)), el("p", { class: "tag", text: taglineOf(item) }), el("p", { class: "lead", text: item.description }),
          book && (item.author || item.pages) && el("p", { class: "note", text: [item.author, item.pages && `${item.pages} ${t("صفحة", "pages")}`].filter(Boolean).join("، ") }),
          el("div", { style: { "margin-top": "22px" } }, priceNode(item)), el("div", { class: "row" }, buy(), open), item.notice && el("p", { class: "note", text: item.notice })),
        item.live ? liveBox(item) : el("div", { class: `portal${book ? " book" : ""}` }, phone(item, book || !item.shots.length ? cover : item.shots.slice(0, 1), false)))),
      ...(item.shots.length ? [section("", el("h2", { text: book ? t("من داخل الكتاب", "Inside the book") : t("شاشاته كما هي", "Its real screens") }), el("p", { class: "lead", text: book ? "" : t("لقطات حقيقية ببيانات تجريبية.", "Real captures with sample data.") }), tour(item))] : []),
      ...(item.features.length ? [section("sunk", el("h2", { text: book ? t("ما ستجده فيه", "What you will find") : t("ما يفعله لك", "What it does for you") }), el("div", { class: "feats" }, item.features.map((f) => el("article", {}, el("h3", { text: f.title }), el("p", { text: f.text })))))] : []),
      ...(item.video ? [section("", el("h2", { text: t("شاهده يعمل", "See it work") }), item.video.chapters ? reel(item) : film(item))] : []),
      ...(item.audience.length || item.steps?.length ? [section("", el("div", { class: "two" },
        item.audience.length ? el("div", {}, el("h2", { text: t("لمن هو", "Who it is for") }), el("ul", { class: "list", style: { "margin-top": "14px" } }, item.audience.map((a) => el("li", { text: a })))) : null,
        item.steps?.length ? el("div", {}, el("h2", { text: t("كيف تبدأ", "How to start") }), el("ol", { class: "list n", style: { "margin-top": "14px" } }, item.steps.map((s) => el("li", {}, el("span", { text: s }))))) : null))] : []),
      section("sunk", el("h2", { text: t(`أسئلة عن ${item.name}`, `Questions about ${nameOf(item)}`) }), el("div", { class: "faq", style: { "margin-top": "18px" } }, item.faq.map((f, i) => el("details", { open: !i }, el("summary", { text: f.q }), el("p", { text: f.a })))),
        el("div", { class: "row", style: { "margin-top": "26px" } }, el("button", { class: "btn", type: "button", "data-bot-open": "", text: t("اسأل المساعد", "Ask the assistant") }), el("a", { class: "btn line", href: `${base}contact.html?p=${encodeURIComponent(slug)}`, text: t("راسل المالك", "Message the owner") }), el("a", { class: "btn line", href: `${base}help.html`, text: t("المساعدة", "Help") }))),
      reviews(item),
      section("", el("h2", { text: t("أنظمة أخرى", "Other apps") }), el("div", { class: "shelf" }, others.map((x) => el("a", { class: "item", href: base + C.pageOf(x), style: vars(x) }, el("span", { class: "pic" }, el("img", { src: src(C.coverOf(x)), alt: "", loading: "lazy" })), el("b", { text: nameOf(x) }), el("small", { text: taglineOf(x) }))))),
      ...(item.buyable ? [el("div", { class: "buybar" }, el("b", { class: "num", text: window.SarhUI.money(item.final) }), window.SarhCart.button(item, "btn sm"))] : []));
  }

  /* تقييمات المشترين المعتمدة فقط. لا يظهر القسم إن لم توجد. */
  function reviews(item) {
    const slot = el("section", { class: "sec", hidden: true });
    if (window.SarhStore?.isConfigured()) window.SarhStore.getApprovedReviews(item.slug).then((rows) => {
      if (!rows?.length) return;
      const average = rows.reduce((sum, r) => sum + Number(r.rating), 0) / rows.length;
      slot.append(el("div", { class: "wrap" }, el("h2", { text: t("من اشترى يقول", "From buyers") }), el("p", { class: "lead", text: t(`${average.toFixed(1)} من 5، من ${rows.length} تقييم`, `${average.toFixed(1)} of 5 from ${rows.length} reviews`) }),
        el("div", { class: "feats" }, rows.slice(0, 6).map((r) => el("article", {}, el("p", { "aria-label": `${r.rating} / 5`, text: "★".repeat(r.rating), style: { color: "var(--gold)" } }), el("p", { text: r.comment }))))));
      slot.hidden = false;
    }).catch(() => {});
    return slot;
  }

  /* السعر لمحركات البحث يأتي من القاعدة أيضاً */
  const offer = () => { const item = C.get(slug), node = document.querySelector('script[type="application/ld+json"]'); if (!item?.buyable || !node) return; try { node.textContent = JSON.stringify({ ...JSON.parse(node.textContent), offers: { "@type": "Offer", price: item.final, priceCurrency: "IQD" } }); } catch { /* بلا بيانات */ } }; document.addEventListener("sarh:catalog", offer); if (C.live) offer();
  if (C.get(slug)) render(); else window.SarhReady.then(render);
  document.addEventListener("sarh:catalog", render);
  if (C.get(slug)) window.SarhTrack?.(slug, "view"); else window.SarhReady.then(() => C.get(slug) && window.SarhTrack?.(slug, "view"));
})();
