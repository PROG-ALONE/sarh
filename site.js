/* هيكل الموقع: الرأس والتذييل واللغة والمظهر والعناصر المشتركة. */
(() => {
  "use strict";
  const C = window.SarhCatalog;
  const base = document.body.dataset.base || "";
  const lang = window.SarhPrefs?.getLang?.() === "en" ? "en" : "ar";
  const t = (ar, en) => (lang === "en" ? en : ar);
  const el = (tag, props = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "style") for (const [k, v] of Object.entries(value)) node.style.setProperty(k, v);
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (key in node && !key.startsWith("aria") && key !== "list" && key !== "role") node[key] = value;
      else node.setAttribute(key, value === true ? "" : value);
    }
    node.append(...kids.flat().filter((kid) => kid != null && kid !== false));
    return node;
  };
  const ICONS = {
    cart: "M3 4h2l2.3 10.6a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 2-1.5L21 8H6.2M10 20.2h.01M17 20.2h.01", menu: "M4 7h16M4 12h16M4 17h16", close: "M6 6l12 12M18 6L6 18",
    sun: "M12 4V2m0 20v-2M4 12H2m20 0h-2M6.3 6.3 4.9 4.9m14.2 14.2-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
    moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z", play: "M8 5.5v13l10.5-6.5z", user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 20c.8-3.4 3.500-5 7-5s6.200 1.600 7 5", chat: "M4 5.500h16v11H11l-4.500 3.500v-3.500H4z", camera: "M7 3.500h10A3.500 3.500 0 0 1 20.500 7v10a3.500 3.500 0 0 1-3.500 3.500H7A3.500 3.500 0 0 1 3.500 17V7A3.500 3.500 0 0 1 7 3.500ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM17 7h.01", send: "M20 4 3.500 11l6.500 2.600L12.500 20z",
  };
  const icon = (name) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("fill", name === "play" ? "currentColor" : "none");
    svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "1.9"); svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", ICONS[name]); svg.append(path);
    return svg;
  };
  const money = (value) => `${Math.round(Number(value) || 0).toLocaleString("en-US")} ${t("د.ع", "IQD")}`;
  const src = (path) => /^https:/.test(path) ? path : base + path;
  const nameOf = (item) => t(item.name, item.en || item.name);
  const taglineOf = (item) => t(item.tagline || "", item.enTagline || item.tagline || "");
  /* شعار التطبيق: صورته، أو أول حرف من اسمه على لونه */
  const logo = (item, size = 64) => item.icon ? el("img", { class: "logo", src: src(item.icon), alt: "", width: size, height: size }) : item.cover && item.kind !== "app" ? el("img", { class: "logo", src: src(item.cover), alt: "", width: size, height: size }) : el("span", { class: "logo", "aria-hidden": "true", style: { "--accent": item.accent, "--glow": item.glow || "#f2d79b" }, text: nameOf(item).replace(/[\u064B-\u0652]/g, "")[0] });
  const vars = (item) => ({ "--accent": item.accent, "--glow": item.glow || "#f2d79b" });
  let toastTimer;
  function toast(message) {
    document.querySelector(".toast")?.remove();
    const node = el("div", { class: "toast", role: "status", text: message });
    document.body.append(node); clearTimeout(toastTimer); toastTimer = setTimeout(() => node.remove(), 3200);
  }

  function priceNode(item) {
    if (!item.price) return el("p", { class: "price" }, el("b", { text: t("السعر يُعلن لاحقاً", "Price to be announced") }));
    const sale = item.final < item.price;
    const ends = sale && item.saleEnds ? new Date(item.saleEnds) : null;
    return el("div", {},
      sale && el("span", { class: "saletag", text: item.saleLabel || t("خصم", "Sale") }),
      el("p", { class: "price" }, el("b", { class: "num", text: money(item.final) }), sale && el("s", { class: "num", text: money(item.price) }), el("small", { text: t("دفعة واحدة", "One payment") })),
      ends && !Number.isNaN(ends.getTime()) && el("small", { text: `${t("ينتهي الخصم", "Ends")} ${ends.toLocaleDateString(lang === "en" ? "en-GB" : "ar-IQ", { day: "numeric", month: "long" })}` }));
  }

  /* معنى الاسم: علامة استفهام بجانبه. المعنى من «الصحاح» للجوهري: الصرح القصر وكل بناء عالٍ، وصرّح بما في نفسه أظهره. */
  function meaning(id) {
    const card = el("div", { class: "mean", id, hidden: true, role: "note" },
      el("div", { class: "mean-word" }, el("img", { src: `${base}assets/brand/arch.webp`, alt: "" }), el("b", { lang: "ar", dir: "rtl", text: "صَرْح" }), el("span", { lang: "en", dir: "ltr", text: "Sarh" })),
      el("p", {}, el("b", { text: t("البناء العالي", "A towering building") }), t("الصَّرح في العربية هو القصر، وكل بناء عالٍ.", "In Arabic, a sarh is a palace, or any tall building.")),
      el("p", {}, el("b", { text: t("والوضوح", "And clarity") }), t("ومن أصله «صرّح بما في نفسه»، أي أظهره ولم يُخفِ منه شيئاً.", "The same root gives “to say it plainly”, with nothing hidden.")),
      el("p", { class: "mean-end", text: t("لذلك نريده بناءً واحداً يجمع شؤونك، واضحاً في سعره وما يفعله.", "So we want one building for everything you manage, clear about its price and what it does.") }),
      el("small", { text: t("المعنى اللغوي من معجم «الصحاح» للجوهري", "Meaning from al-Jawhari’s dictionary, as-Sihah") }));
    const mark = el("button", { class: "why", type: "button", "aria-label": t("ما معنى اسم صَرح؟", "What does Sarh mean?"), "aria-expanded": "false", "aria-controls": id, text: t("؟", "?"), onclick: () => show(card.hidden) });
    const show = (open) => { card.hidden = !open; mark.setAttribute("aria-expanded", String(open)); };
    document.addEventListener("click", (event) => { if (!card.hidden && !box.contains(event.target)) show(false); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !card.hidden) { show(false); mark.focus(); } });
    const box = el("span", { class: "why-box" }, mark, card); return box;
  }
  document.querySelectorAll("[data-meaning]").forEach((slot, i) => slot.replaceWith(meaning(`meaning${i}`)));

  /* الرأس */
  const header = document.querySelector("[data-header]");
  if (header) {
    header.className = "top";
    const packLink = el("a", { href: `${base}index.html#bundle`, text: t("الباقة", "Bundle"), hidden: !C.bundleOpen() }); document.addEventListener("sarh:catalog", () => { packLink.hidden = !C.bundleOpen(); });
    const nav = el("nav", { id: "siteNav", "aria-label": t("التنقل", "Navigation") },
      el("a", { href: `${base}index.html#systems`, text: t("الأنظمة", "Apps") }), packLink,
      el("a", { href: `${base}index.html#how`, text: t("كيف تشتري", "How it works") }), el("a", { href: `${base}index.html#faq`, text: t("الأسئلة", "Questions") }),
      el("a", { href: `${base}reviews.html`, text: t("الآراء", "Reviews") }), el("a", { href: `${base}contact.html`, text: t("تواصل", "Contact") }));
    const burger = el("button", { class: "ib burger", type: "button", "aria-label": t("القائمة", "Menu"), "aria-expanded": "false", "aria-controls": "siteNav",
      onclick: () => burger.setAttribute("aria-expanded", String(nav.classList.toggle("open"))) }, icon("menu"));
    nav.addEventListener("click", () => { nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); });
    const theme = el("button", { class: "ib", type: "button", "aria-label": t("تبديل المظهر", "Toggle theme"), onclick: () => {
      window.SarhPrefs?.setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"); theme.replaceChildren(icon(document.documentElement.dataset.theme === "dark" ? "sun" : "moon")); } },
      icon(document.documentElement.dataset.theme === "dark" ? "sun" : "moon"));
    const cart = el("button", { class: "ib", type: "button", "data-cart-open": "", "aria-label": t("السلة", "Cart") }, icon("cart"), el("span", { class: "badge num", "data-cart-count": "", hidden: true, text: "0" }));
    header.append(el("div", { class: "wrap" },
      el("a", { class: "brand", href: `${base}index.html` }, el("img", { src: `${base}assets/brand/arch.webp`, alt: "", width: 42, height: 40 }), el("span", { lang: "en", text: "Sarh" })), meaning("brandMeaning"),
      nav, theme,
      el("button", { class: "ib lang", type: "button", "aria-label": t("English", "العربية"), text: t("EN", "ع"), onclick: () => window.SarhPrefs?.setLang(lang === "en" ? "ar" : "en") }),
      cart, el("a", { class: "me", href: `${base}account.html`, "data-short": t("حسابي", "Account"), "data-account-link": "" }, el("span", { text: t("دخول", "Sign in") })), burger));
    const stuck = () => header.classList.toggle("stuck", scrollY > 40);
    stuck(); addEventListener("scroll", stuck, { passive: true });
  }

  document.querySelectorAll("[data-print]").forEach((node) => node.addEventListener("click", () => print()));
  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy]"); if (!button) return;
    try { await navigator.clipboard.writeText(button.dataset.copy); toast(t("نُسخ الرابط", "Link copied")); } catch { toast(button.dataset.copy); }
  });

  /* التذييل */
  const footer = document.querySelector("[data-footer]");
  function renderFooter() {
    if (!footer) return;
    footer.className = "foot";
    const link = (href, text) => el("a", { href: /^https/.test(href) ? href : base + href, text, ...( /^https/.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {}) });
    const ig = "https://www.instagram.com/sarh.1448/";
    footer.replaceChildren(el("div", { class: "wrap" },
      el("div", { class: "foot-top" },
        el("a", { class: "brand", href: `${base}index.html` }, el("img", { src: `${base}assets/brand/arch.webp`, alt: "", width: 42, height: 40 }), el("span", { lang: "en", text: "Sarh" })),
        el("div", { class: "foot-talk" }, el("a", { href: `${base}contact.html` }, icon("chat"), el("span", { text: t("راسل الإدارة", "Message us") })), el("a", { href: ig, target: "_blank", rel: "noopener noreferrer" }, icon("camera"), el("span", { dir: "ltr", text: "@sarh.1448" })))),
      el("nav", { class: "foot-apps", "aria-label": t("الأنظمة", "Apps") }, C.listed().slice(0, 10).map((item) => el("a", { href: base + C.pageOf(item), style: vars(item) }, logo(item, 40), el("span", { text: nameOf(item) })))),
      el("div", { class: "foot-end" }, link("help.html", t("المساعدة", "Help")), link("terms.html", t("الشروط", "Terms")), link("privacy.html", t("الخصوصية", "Privacy")), link("refund.html", t("الاسترجاع", "Refunds")), link("pay.html", t("كيف تدفع", "Paying")), link("reviews.html", t("الآراء", "Reviews")),
        el("a", { href: "#", text: t("English", "العربية"), onclick: (event) => { event.preventDefault(); window.SarhPrefs?.setLang(lang === "en" ? "ar" : "en"); } }))));
  }
  renderFooter();

  /* نصوص الصفحة الثابتة: data-en يحمل الترجمة */
  if (lang === "en") document.querySelectorAll("[data-en]").forEach((node) => { node.textContent = node.dataset.en; });

  /* فيديو يعمل عند الضغط فقط */
  document.querySelectorAll("[data-film]").forEach((film) => film.querySelector(".play")?.addEventListener("click", (event) => {
    const video = film.querySelector("video"); event.currentTarget.remove(); video.controls = true; video.play().catch(() => {});
  }));

  window.SarhUI = { logo, el, icon, t, lang, base, src, money, nameOf, taglineOf, vars, priceNode, toast };

  /* الكتالوج الحي: إن لم تصل القاعدة تبقى البيانات المدمجة. */
  if (!window.SarhStore?.isConfigured?.()) { C.live = true; document.documentElement.classList.add("priced"); } // معاينة بلا قاعدة
  window.SarhReady = (async () => {
    if (window.SarhStore?.isConfigured()) {
      /* آخر نسخة وصلت تظهر فوراً، ثم تُحدَّث من القاعدة. إن تعطلت القاعدة بقي الموقع بآخر أسعار صحيحة. */
      const KEY = "sarh-catalog-1", apply = (rows) => { C.merge(rows); renderFooter(); document.dispatchEvent(new Event("sarh:catalog")); };
      let kept = ""; try { const box = JSON.parse(localStorage.getItem(KEY)); if (box && Date.now() - box.at < 864e5) { kept = JSON.stringify(box.rows); apply(box.rows); } } catch { /* بلا نسخة محفوظة */ }
      try {
        const rows = await Promise.race([window.SarhStore.getStoreCatalog(), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 8000))]);
        if (JSON.stringify(rows) !== kept) apply(rows);
        if (Array.isArray(rows) && rows.length) try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), rows })); } catch { /* التخزين مغلق */ }
      } catch (error) { console.info("تُعرض بيانات الكتالوج المدمجة.", error?.message || ""); }
      window.SarhStore.currentUser().then((session) => {
        if (session?.user) document.querySelectorAll("[data-account-link] span").forEach((node) => { node.textContent = t("حسابي", "Account"); });
      }).catch(() => {});
    }
  })();
  window.SarhTrack?.("sarh", "view");
})();
