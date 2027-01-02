/* سلة صَرح: تُحفظ على الجهاز، وتعمل في كل الصفحات. الأسعار من الكتالوج، والقرار النهائي للخادم. */
(() => {
  "use strict";
  const { el, icon, t, money, src, nameOf, vars, toast, base } = window.SarhUI;
  const C = window.SarhCatalog, KEY = "sarh-cart-v2";
  let slugs = [], coupon = null, user = null, busy = false, lastFocus = null;
  try { const saved = JSON.parse(localStorage.getItem(KEY) || "[]"); if (Array.isArray(saved)) slugs = saved.filter((x) => typeof x === "string").slice(0, 30); } catch { slugs = []; }

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(slugs)); } catch { /* وضع التصفح الخاص */ } };
  const has = (slug) => slugs.includes(slug);
  function changed() { coupon = null; save(); render(); document.dispatchEvent(new Event("sarh:cart")); }
  function add(...list) {
    const fresh = list.filter((slug) => C.get(slug)?.buyable && !has(slug));
    if (fresh.length) { slugs.push(...fresh); changed(); }
    open();
  }
  function remove(slug) { slugs = slugs.filter((x) => x !== slug); changed(); }
  function addBundle() { add(...C.items.filter((item) => item.bundle && item.buyable).map((item) => item.slug)); }

  const veil = el("div", { class: "veil", onclick: close });
  const body = el("div", { class: "in" }), foot = el("footer");
  const drawer = el("aside", { class: "drawer", role: "dialog", "aria-modal": "true", "aria-label": t("السلة", "Cart") },
    el("header", {}, el("h2", { text: t("سلتك", "Your cart"), style: { "font-size": "24px" } }), el("button", { class: "ib", type: "button", "aria-label": t("إغلاق", "Close"), onclick: close }, icon("close"))), body, foot);
  document.body.append(veil, drawer);

  function open() { lastFocus = document.activeElement; veil.classList.add("on"); drawer.classList.add("on"); drawer.querySelector("header button").focus(); }
  function close() { veil.classList.remove("on"); drawer.classList.remove("on"); lastFocus?.focus?.(); }
  addEventListener("keydown", (event) => {
    if (!drawer.classList.contains("on")) return;
    if (event.key === "Escape") return close();
    if (event.key === "Tab") {
      const nodes = [...drawer.querySelectorAll("a,button:not(:disabled),input")].filter((node) => node.offsetParent);
      const first = nodes[0], last = nodes.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  document.addEventListener("click", (event) => { if (event.target.closest("[data-cart-open]")) open(); });

  function render() {
    const q = C.quote(slugs);
    document.querySelectorAll("[data-cart-count]").forEach((node) => { node.textContent = String(q.items.length); node.hidden = !q.items.length; });
    foot.hidden = !q.items.length;
    if (!q.items.length) {
      body.replaceChildren(el("div", { class: "empty" }, el("img", { src: `${base}assets/brand/arch.webp`, alt: "" }), el("p", { text: t("سلتك فارغة. اختر نظاماً وسيظهر هنا.", "Your cart is empty. Pick an app and it will appear here.") }),
        el("a", { class: "btn", href: `${base}index.html#systems`, text: t("تصفّح الأنظمة", "Browse apps"), onclick: close })));
      return;
    }
    const lines = q.items.map((item) => el("div", { class: "cartline" }, el("span", { class: "th", style: vars(item) }, el("img", { src: src(C.iconOf(item)), alt: "" })),
      el("div", {}, el("b", { text: nameOf(item) }), el("small", { text: item.kind === "book" ? t("كتاب رقمي", "Digital book") : t("ترخيص دائم لحسابك", "Lifetime licence") }), el("button", { type: "button", text: t("إزالة", "Remove"), "aria-label": `${t("إزالة", "Remove")} ${nameOf(item)}`, onclick: () => remove(item.slug) })),
      el("div", { class: "num" }, item.final < item.price && el("s", { text: money(item.price) }), el("div", { text: money(item.final) }))));
    const hint = q.upgrade == null ? null : el("div", { class: "hint" },
      el("p", { text: q.upgrade <= 0 ? t(`الباقة الكاملة أوفر من سلتك${q.upgrade < 0 ? ` بـ ${money(-q.upgrade)}` : ""}، وفيها ${q.missing.map(nameOf).join(" و")} أيضاً.`, `The full bundle costs ${money(-q.upgrade)} less than this cart and adds ${q.missing.map(nameOf).join(", ")}.`)
        : t(`أضف ${q.missing.map(nameOf).join(" و")} مقابل ${money(q.upgrade)} فقط لتكتمل الباقة.`, `Add ${q.missing.map(nameOf).join(", ")} for only ${money(q.upgrade)} to complete the bundle.`) }),
      el("button", { class: "btn sm", type: "button", text: t("خذ الباقة الكاملة", "Take the full bundle"), onclick: addBundle }));
    body.replaceChildren(...lines, ...(hint ? [hint] : []));

    const enabled = window.SarhStore?.isCheckoutEnabled?.() === true;
    const applied = coupon?.key === [...q.payload].sort().join(",") ? coupon : null;
    const total = applied ? applied.total_iqd : q.subtotal, free = Boolean(applied) && total === 0;
    const say = el("p", { class: "say", role: "status", "aria-live": "polite" });
    const input = el("input", { id: "couponCode", placeholder: t("كود الخصم", "Discount code"), "aria-label": t("كود الخصم", "Discount code"), maxLength: 40, autocomplete: "off", dir: "ltr", value: applied?.code || kept() });
    const apply = el("button", { class: "btn line sm", type: "submit", text: t("تطبيق", "Apply") });
    const form = el("form", { class: "coupon", onsubmit: async (event) => {
      event.preventDefault();
      if (!input.value.trim()) { say.textContent = t("اكتب الكود أولاً.", "Enter a code first."); say.dataset.state = "error"; return; }
      apply.disabled = true; say.textContent = t("جارٍ التحقق…", "Checking…"); say.dataset.state = "";
      try {
        const result = await window.SarhStore.validateCoupon(input.value, q.payload);
        if (!result?.valid && !user) keep(input.value.trim());
        if (!result?.valid) throw new Error(result?.message || t("الكود غير صالح.", "This code is not valid."));
        if (result.subtotal_iqd !== q.subtotal || result.total_iqd !== result.subtotal_iqd - result.discount_iqd) throw new Error(t("تغيّرت الأسعار. حدّث الصفحة ثم أعد المحاولة.", "Prices changed. Refresh and try again."));
        coupon = { ...result, key: [...q.payload].sort().join(",") }; render();
      } catch (error) { say.textContent = error.message; say.dataset.state = "error"; } finally { apply.disabled = false; }
    } }, input, apply);
    const pay = el("button", { class: "btn wide", type: "button", id: "checkoutBtn", disabled: (!enabled && !free) || busy, text: free ? (user ? t("خذها مجاناً", "Get it free") : t("سجّل الدخول لتأخذها", "Sign in to get it")) : !enabled ? t("الشراء يُفتح قريباً", "Checkout opens soon") : user ? t("المتابعة إلى الدفع", "Continue to payment") : t("سجّل الدخول للشراء", "Sign in to buy"), onclick: () => (free ? claim(q, applied) : checkout(q, applied, say)) });
    foot.replaceChildren(form, say,
      ...(q.saving ? [el("p", { class: "kv ok" }, el("span", { text: q.complete ? t("توفير الباقة", "Bundle saving") : t("توفير الخصم", "Sale saving") }), el("span", { class: "num", text: `− ${money(q.saving)}` }))] : []),
      ...(applied ? [el("p", { class: "kv ok" }, el("span", { text: `${t("كود", "Code")} ${applied.code}` }), el("span", { class: "num", text: `− ${money(applied.discount_iqd)}` }))] : []),
      el("p", { class: "kv big" }, el("span", { text: t("المجموع", "Total") }), el("span", { class: "num", id: "cartTotal", text: free ? t("مجاناً", "Free") : money(total) })), pay,
      ...(enabled || free ? [] : [el("p", { class: "say", style: { "text-align": "center" }, text: t("سلتك محفوظة على هذا الجهاز إلى أن يُفتح الشراء.", "Your cart stays on this device until checkout opens.") })]));
  }

  /* كود يغطي السلة كلها: لا دفع ولا بوابة، تنفتح الأنظمة في الحساب مباشرة */
  const kept = () => { try { return sessionStorage.getItem("sarh-coupon") || ""; } catch { return ""; } }, keep = (code) => { try { code ? sessionStorage.setItem("sarh-coupon", code) : sessionStorage.removeItem("sarh-coupon"); } catch { /* التخزين مغلق */ } };
  async function claim(q, applied) {
    if (!user) { keep(applied.code); location.assign(`${base}account.html?return=index.html`); return; }
    busy = true; render();
    try {
      const cart = `free|${[...q.payload].sort().join(",")}|${applied.code}`;
      let saved = null; try { saved = JSON.parse(sessionStorage.getItem("sarh-free-request")); } catch { /* لا طلب سابق */ }
      const key = saved?.cart === cart ? saved.key : crypto.randomUUID(); sessionStorage.setItem("sarh-free-request", JSON.stringify({ cart, key }));
      await window.SarhStore.claimFree(q.payload, applied.code, key);
      sessionStorage.removeItem("sarh-free-request"); keep(""); slugs = []; coupon = null; save(); location.assign(`${base}account.html#purchases`);
    } catch (error) { toast(error.message || t("تعذّر إكمال الطلب.", "Could not complete the order.")); }
    finally { busy = false; render(); }
  }

  async function checkout(q, applied, say) {
    if (!user) { keep(applied?.code || ""); location.assign(`${base}account.html?return=index.html`); return; }
    busy = true; render();
    try {
      const before = q.subtotal; C.merge(await window.SarhStore.getStoreCatalog()); const now = C.quote(slugs);
      if (now.subtotal !== before || now.payload.join() !== q.payload.join()) { coupon = null; toast(t(`تغيّر السعر من ${money(before)} إلى ${money(now.subtotal)}. راجع سلتك ثم أكمل.`, `The price changed from ${money(before)} to ${money(now.subtotal)}. Review your cart, then continue.`)); return; }
      // مفتاح الطلب يخص هذه السلة وحدها: إن تغيّرت الأنظمة أو كود الخصم أو المجموع بدأ طلب جديد بمبلغه الصحيح.
      const cart = [...q.payload].sort().join(",") + "|" + (applied?.code || "") + "|" + (applied ? applied.total_iqd : q.subtotal);
      let saved = null; try { saved = JSON.parse(sessionStorage.getItem("sarh-checkout-request")); } catch { /* صيغة قديمة */ }
      const key = saved?.cart === cart && saved.key ? saved.key : crypto.randomUUID();
      sessionStorage.setItem("sarh-checkout-request", JSON.stringify({ cart, key }));
      const order = await window.SarhStore.createCheckout(q.payload, applied?.code || "", key, applied ? applied.total_iqd : q.subtotal);
      const url = new URL(order.checkoutUrl);
      if (url.protocol !== "https:" || url.hostname !== "checkout.thewayl.com") throw new Error(t("وصل رابط دفع غير موثوق فلم نفتحه.", "Received an untrusted payment link; it was not opened."));
      location.assign(url.href);
    } catch (error) {
      if (/انتهت صلاحية/.test(error.message || "")) sessionStorage.removeItem("sarh-checkout-request");
      toast(error.message || t("تعذّر بدء الدفع.", "Could not start checkout."));
    } finally { busy = false; render(); }
  }

  /* زر موحّد يعرف حالة المنتج */
  function button(item, cls = "btn") {
    if (!item.buyable) return item.url ? el("a", { class: cls, href: item.url, target: "_blank", rel: "noopener noreferrer", text: t("افتح التطبيق", "Open the app") }) : null;
    const node = el("button", { class: cls, type: "button", "data-add": item.slug, onclick: () => (has(item.slug) ? open() : add(item.slug)) });
    const sync = () => { node.textContent = has(item.slug) ? t("في سلتك، افتحها", "In your cart") : t("أضف إلى السلة", "Add to cart"); };
    sync(); document.addEventListener("sarh:cart", sync); return node;
  }

  const given = (new URLSearchParams(location.search).get("coupon") || "").toUpperCase(); if (/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(given)) keep(given);
  if (new URLSearchParams(location.search).get("payment") === "return") {
    slugs = []; save(); sessionStorage.removeItem("sarh-checkout-request");
    toast(t("رجعت من صفحة الدفع. تابع حالة طلبك من حسابك.", "Back from payment. Track the order in your account."));
  }
  render();
  document.addEventListener("sarh:catalog", render);
  if (window.SarhStore?.isConfigured()) window.SarhStore.currentUser().then((session) => { user = session?.user || null; render(); if (user) window.SarhStore.recordStoreVisit().catch(() => {}); }).catch(() => {});
  window.SarhCart = { add, remove, has, open, close, addBundle, button, slugs: () => [...slugs] };
})();
