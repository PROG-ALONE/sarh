/* تراخيص الحساب: تفعيل كود لأي نظام، والمكتبة، وربط نَيْسَب، وإعادة التحقق عند انتهاء التجربة. */
(() => {
  "use strict";
  const byId = (id) => document.getElementById(id);
  const en = () => window.SarhUI?.lang === "en";
  const t = (ar, eng) => (en() ? eng : ar);
  const labels = { loading: "…", lifetime: t("ترخيص دائم", "Lifetime licence"), trial_not_started: t("غير مفعّل بعد", "Not activated"), trial_active: t("تجربة فعالة", "Trial active"), trial_expired: t("انتهت التجربة، وبياناتك محفوظة", "Trial ended, your data is kept"), revoked: t("الترخيص مسحوب", "Licence revoked") };
  const actions = { redeem: t("محاولة تفعيل", "Activation attempt"), account_linked: t("ربط حساب", "Account linked"), redeem_throttled: t("توقف مؤقت بعد محاولات كثيرة", "Paused after many attempts"), refund_revocation: t("سحب بعد استرجاع", "Revoked after refund"), gift_redeemed: t("تفعيل هدية", "Gift activated"), paid_redeemed: t("تفعيل شراء", "Purchase activated") };
  const results = { granted: t("نجح", "succeeded"), rejected: t("لم يُقبل", "rejected"), linked: t("تم", "done"), revoked: t("تم", "done") };
  let owned = new Set(), userId = null, generation = 0, linkAttempt = null, linkTimer = null, trialTimer = null;
  const request = (action, payload) => window.SarhStore.licenseRequest(action, payload);
  const status = (message, error = false) => { byId("centralLicenseStatus").textContent = message; byId("centralLicenseStatus").dataset.state = error ? "error" : message ? "success" : ""; };
  const text = (parent, tag, value) => { const node = document.createElement(tag); node.textContent = value; parent.append(node); return node; };
  const when = (value) => new Date(value).toLocaleString(en() ? "en-GB" : "ar-IQ-u-nu-latn", { dateStyle: "medium", timeStyle: "short" });

  function clearLink() { if (linkTimer) clearInterval(linkTimer); linkTimer = null; linkAttempt?.popup?.close(); linkAttempt = null; }
  function reset() {
    userId = null; generation++; clearLink();
    if (trialTimer !== null) clearTimeout(trialTimer);
    trialTimer = null; ["centralLicenses", "centralLicenseEvents"].forEach((id) => byId(id).replaceChildren());
    byId("centralActivationCode").value = ""; status("");
  }
  async function operate(node, action) {
    const version = generation; node.disabled = true;
    try { await action(); } catch (error) { if (version === generation) status(error.message || t("تعذّر تنفيذ الطلب.", "The request failed."), true); } finally { node.disabled = false; }
  }

  function card(product) {
    const ui = window.SarhUI, item = window.SarhCatalog?.get(product.product_slug), name = item ? ui.nameOf(item) : product.name || product.product_slug || "";
    let line = labels[product.status] || product.status;
    if (product.status === "trial_active" && product.trial_expires_at) line += t(`، حتى ${when(product.trial_expires_at)}`, `, until ${when(product.trial_expires_at)}`);
    if (ui && item && product.status === "trial_not_started") line = item.buyable ? ui.money(item.final ?? item.price) : t("قريباً", "Coming soon");
    if (product.frozen) line = t("متوقف حمايةً لك", "Locked for your protection");
    if (!ui) return Object.assign(document.createElement("p"), { textContent: `${name} ${line}` });
    const { el } = ui, on = ["lifetime", "trial_active"].includes(product.status), url = item?.url || window.SarhCatalog.safeUrl(product.app_url);
    const book = product.file_path && el("button", { class: "btn sm", type: "button", text: t("تنزيل الكتاب", "Download the book"), onclick: (event) => operate(event.currentTarget, async () => { window.SarhTrack?.(product.product_slug, "download"); location.assign(await window.SarhStore.bookLink(product.file_path)); }) });
    const soon = !on && item && window.SarhCatalog.waiting(item), enter = on && !product.file_path && url, page = item && !soon && window.SarhCatalog.pageOf(item);
    const entered = () => window.dispatchEvent(new CustomEvent("sarh:app-entered", { detail: product.product_slug }));
    const target = enter ? { href: url, target: "_blank", rel: "noopener noreferrer", onclick: entered } : page && { href: page };
    const node = el("article", { class: `own${on ? " on" : soon ? " soon" : ""}`, style: item ? ui.vars(item) : {} }, el(target ? "a" : "span", { class: "own-logo", ...target, "aria-label": enter ? t(`افتح ${name}`, `Open ${name}`) : name }, item && ui.logo(item, 96)),
      el("b", { text: name }), el("small", { text: line }), book || (enter ? el("a", { class: "btn light sm", ...target, text: t("ادخل", "Enter") }) : page && el("a", { class: "link", href: page, text: on ? t("صفحته", "Its page") : t("جرّبه", "Try it") })));
    return node;
  }

  /* بطاقات بلا حالة تملأ المكان إلى أن تصل المكتبة */
  function preview() { if (!byId("centralLicenses").children.length) byId("centralLicenses").replaceChildren(...window.SarhCatalog.listed().filter((i) => i.builtin).map((i) => { const node = card({ product_slug: i.slug, status: "loading" }); node.setAttribute("aria-busy", "true"); return node; })); }

  async function load(expectedUserId, given = null) {
    if (userId !== expectedUserId) { reset(); userId = expectedUserId; }
    const version = generation;
    if (trialTimer !== null) clearTimeout(trialTimer);
    trialTimer = null;
    const account = given || await request("account");
    if (version !== generation || userId !== expectedUserId) return;
    const receivedAt = window.performance.now();
    const rank = { lifetime: 0, trial_active: 1 };
    const soon = (p) => { const item = window.SarhCatalog?.get(p.product_slug); return item && window.SarhCatalog.waiting(item) ? 1 : 0; };
    const products = [...account.products].sort((a, b) => (rank[a.status] ?? 2 + soon(a)) - (rank[b.status] ?? 2 + soon(b)));
    byId("centralLicenses").replaceChildren(...products.map(card));
    owned = new Set(products.filter((p) => p.status === "lifetime").map((p) => p.product_slug));
    const events = byId("centralLicenseEvents"); events.replaceChildren();
    if (!account.events.length) text(events, "p", t("لا توجد عمليات بعد.", "Nothing yet."));
    for (const event of account.events) {
      const item = window.SarhCatalog?.get(event.product_slug);
      text(events, "p", [actions[event.action] || event.action, item?.name, results[event.result] || event.result, when(event.created_at)].filter(Boolean).join("، "));
    }
    byId("linkMihwarBtn").hidden = !window.SarhStore.getProductUrl("mihwer");
    const remaining = account.products.filter((product) => product.status === "trial_active").map((product) => {
      const duration = Date.parse(product.trial_expires_at) - Date.parse(product.server_now) - Math.max(0, window.performance.now() - receivedAt);
      if (!Number.isFinite(duration)) { const message = t("تعذر التحقق من توقيت التجربة من الخادم.", "Could not verify the trial time."); status(message, true); throw new Error(message); }
      return duration;
    });
    if (remaining.length) trialTimer = setTimeout(() => {
      trialTimer = null;
      if (version === generation && userId === expectedUserId) load(expectedUserId).catch((error) => { if (version === generation) status(error.message, true); });
    }, Math.max(100, Math.min(2_147_483_647, Math.min(...remaining) + 100)));
    return account;
  }

  byId("centralRedeemForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const owner = userId, version = generation, input = byId("centralActivationCode");
    operate(event.submitter || event.target.querySelector("button"), async () => {
      const code = input.value.trim(); if (!code) { input.focus(); return; }
      status(t("جارٍ التفعيل…", "Activating…"));
      const result = await request("redeem", { code });
      if (version !== generation) return;
      if (!result.valid && result.why !== "other" && await window.SarhStore.codeRetired?.(code).catch(() => false)) throw new Error(t("هذا الكود أُلغي وصدر بدله كود جديد. تجده في مشترياتك وفي بريدك.", "This code was replaced. The new one is in your purchases and email."));
      if (!result.valid) throw new Error(result.message || t("الكود غير صحيح.", "This code is not valid."));
      const granted = result.granted || [result.product_slug], had = result.already === true;
      input.value = ""; await load(owner); window.dispatchEvent(new Event("sarh:licence-changed"));
      if (version !== generation) return;
      const items = granted.map((slug) => window.SarhCatalog?.get(slug)).filter(Boolean), names = items.map((i) => i.name).join(" و");
      status(had ? t(`${names}: مفعّل في حسابك من قبل، فلم نستعمل الكود. أعطه لغيرك إن شئت.`, `${names} is already active, so this code was not used.`) : t(`فُتح لك ${names}. ادخله بالبريد نفسه فتجده مفعّلاً، وبياناتك كما تركتها.`, `${names} is open. Sign in with the same email and your data is there.`));
      const first = items.find((i) => i.url); if (first) byId("centralLicenseStatus").append(" ", window.SarhUI.el("a", { class: "btn sm", href: first.url, target: "_blank", rel: "noopener noreferrer", text: t(`افتح ${first.name}`, `Open ${window.SarhUI.nameOf(first)}`) }));
    });
  });

  byId("linkMihwarBtn").addEventListener("click", (event) => {
    if (!userId) return;
    const owner = userId, version = generation;
    operate(event.currentTarget, async () => {
      clearLink();
      const url = new URL("sarh-link.html", window.SarhStore.getProductUrl("mihwer"));
      const popup = window.open("about:blank", "sarh-mihwar-link", "popup,width=560,height=760");
      if (!popup) throw new Error(t("اسمح بالنافذة المنبثقة ثم أعد المحاولة.", "Allow pop-ups and try again."));
      try {
        // قاعدة نيسب تسأل خادم التراخيص عن هذا الحساب بنفسها، فلا نرسل إليها إلا إثبات الجلسة، وإلى عنوان نيسب وحده.
        const proof = await window.SarhStore.sessionProof();
        if (version !== generation || owner !== userId) { popup.close(); return; }
        linkAttempt = { popup, origin: url.origin, userId: owner, generation: version };
        popup.location.replace(url.href);
        const started = Date.now();
        linkTimer = setInterval(() => {
          if (!linkAttempt || popup.closed || Date.now() - started > 600000) { linkAttempt = null; clearLink(); status(t("أُغلقت نافذة الربط. يمكنك المحاولة ثانية.", "The linking window closed; try again.")); return; }
          popup.postMessage({ type: "sarh:session", token: proof }, url.origin);
        }, 750);
        status(t("سجّل الدخول إلى نَيْسَب في النافذة الجديدة، ثم وافق على الربط.", "Sign in to Naysab in the new window, then approve."));
      } catch (error) { popup.close(); throw error; }
    });
  });
  window.addEventListener("message", (event) => {
    const pending = linkAttempt;
    if (!pending || event.origin !== pending.origin || event.source !== pending.popup || event.data?.type !== "mihwer:linked" || pending.userId !== userId || pending.generation !== generation) return;
    if (linkTimer) clearInterval(linkTimer);
    linkTimer = null; linkAttempt = null; // النافذة تبقى مفتوحة ليرى المستخدم النتيجة ويغلقها
    status(event.data.licence === "lifetime" ? t("ارتبط حساب نَيْسَب، وهو مفعّل لك.", "Naysab is linked and active.") : t("ارتبط حساب نَيْسَب. عند تفعيله هنا أعد الربط.", "Naysab is linked. Link again after activating it here."));
  });
  window.addEventListener("pagehide", clearLink);
  window.SarhLicensingUI = Object.freeze({ load, reset, preview });
})();
