/* الدخول والحساب. خطوة واحدة للجديد والقديم: بريد ثم رمز، أو Google. */
(() => {
  "use strict";
  const { el, t, money, lang } = window.SarhUI, store = window.SarhStore, $ = (id) => document.getElementById(id);
  const ready = store?.isConfigured() === true;
  const entry = $("entry"), dash = $("accountDashboard"), status = $("accountStatus"), scene = $("scene"), device = scene.querySelector(".device"), stars = [...scene.querySelectorAll(".stars i")];
  const otp = $("accountOtp"), cells = document.querySelector(".cells"), identity = $("accountIdentity"), password = $("accountPassword");
  const keep = { get: () => { try { return sessionStorage.getItem("sarh-return"); } catch { return null; } }, set: (v) => { try { v ? sessionStorage.setItem("sarh-return", v) : sessionStorage.removeItem("sarh-return"); } catch { /* التخزين مغلق */ } } };
  const arrival = window.SARH_ARRIVAL || {}, returnTo = (new URLSearchParams(location.search).get("return") || (arrival.back && keep.get())) === "index.html" ? "index.html" : null;
  const emailCode = window.SARH_CONFIG?.emailCodeReady === true;
  const usePassword = location.hash === "#password"; // لمن لديه كلمة مرور قديمة: account.html#password
  let currentUser = null, generation = 0, wait = 0, waitTimer = 0, autoTimer = 0;

  const say = (message, state = "") => { status.textContent = message; status.dataset.state = state; if (state === "error") { scene.classList.remove("bad"); void scene.offsetWidth; scene.classList.add("bad"); } };
  const human = (error, fallback) => {
    const m = String(error?.message || "");
    if (/not authorized/i.test(m)) return t("الدخول بالبريد غير متاح الآن. ادخل بحساب Google.", "Email sign-in is unavailable. Use Google.");
    if (/rate limit|security purposes|too many/i.test(m)) return t("طلبت رموزاً كثيرة. انتظر دقيقة ثم أعد المحاولة.", "Too many requests. Wait a minute and try again.");
    if (/expired|invalid.*(token|otp)|otp/i.test(m)) return t("الرمز غير صحيح أو انتهت مدته. اطلب رمزاً جديداً.", "The code is wrong or expired. Request a new one.");
    if (/invalid login credentials/i.test(m)) return t("البريد أو كلمة المرور غير صحيحين. تستطيع الدخول برمز بدلاً منها.", "Wrong email or password. You can use a code instead.");
    if (/fetch|network/i.test(m)) return t("تعذّر الاتصال. تحقق من الإنترنت ثم أعد المحاولة.", "Connection failed. Check your internet and try again.");
    return /[\u0600-\u06FF]/.test(m) ? m : fallback;
  };

  function setup() {
    const form = emailCode || usePassword;
    $("identityForm").hidden = !form; document.querySelector(".or").hidden = !form; $("passwordField").hidden = !usePassword;
    if (!emailCode) $("googleBtn").classList.remove("line"); // البريد لا يرسل رموزاً بعد، فيبقى Google وحده
    $("identityBtn").textContent = usePassword ? t("دخول", "Sign in") : t("أرسل الرمز", "Send my code");
    $("entryLead").textContent = emailCode ? t("بريدك ورمز يصلك عليه، حتى لو كان أول دخول لك.", "Your email and the code we send it, even on your first visit.")
      : t("بضغطة واحدة تدخل. أول مرة هنا؟ حسابك يُنشأ معها.", "One tap and you are in. First time? Your account is created with it.");
  }

  /* الهاتف: يعرض الأنظمة تعمل، ويظهر شعار صَرح حين ننتظر الرمز. السماء تقترب من النهار مع كل خطوة. */
  const apps = window.SarhCatalog.listed().filter((i) => i.builtin && i.video), clip = $("sceneClip"), line = $("sceneLine"), picks = $("scenePicks"), cover = $("sceneCover"), brand = () => el("img", { src: "assets/brand/arch.webp", alt: "" });
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let shown = -1, tour = 0, swap = 0;
  const sky = (value) => scene.style.setProperty("--day", value);
  const caption = (title, textValue) => { line.children[0].textContent = title; line.children[1].textContent = textValue; };
  function visit(index) {
    if (index === shown && device.classList.contains("open")) return;
    shown = index; const item = apps[index]; device.classList.remove("open"); cover.replaceChildren(window.SarhUI.logo(item, 120)); clearTimeout(swap);
    [...picks.children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
    caption(window.SarhUI.nameOf(item), window.SarhUI.taglineOf(item));
    swap = setTimeout(() => {
      for (const [k, v] of Object.entries(window.SarhUI.vars(item))) device.style.setProperty(k, v);
      clip.poster = item.video.poster; clip.src = item.video.src; if (!calm) clip.play().catch(() => {});
      device.classList.add("open");
    }, calm ? 60 : 1100);
  }
  const stopTour = () => { clearInterval(tour); tour = 0; };
  picks.append(...apps.map((item, i) => el("button", { type: "button", "aria-pressed": "false", "aria-label": window.SarhUI.nameOf(item), title: window.SarhUI.nameOf(item), onclick: () => { stopTour(); visit(i); } }, window.SarhUI.logo(item, 48))));
  function shut(title, textValue) { stopTour(); clearTimeout(swap); device.classList.remove("open"); cover.replaceChildren(brand()); clip.pause(); shown = -1; picks.hidden = true; caption(title, textValue); }
  function lobby() { picks.hidden = false; sky(0); visit(0); stopTour(); if (!calm) tour = setInterval(() => { if (!document.hidden) visit((shown + 1) % apps.length); }, 7500); }
  identity.addEventListener("focus", stopTour);
  identity.addEventListener("input", () => sky(identity.value.includes("@") && identity.checkValidity() ? 0.25 : 0));

  /* ست نجوم، تضيء كل واحدة مع رقم */
  function paint() {
    otp.value = otp.value.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/\D/g, "").slice(0, 8);
    const value = otp.value, count = Math.max(6, value.length);
    cells.replaceChildren(...Array.from({ length: count }, (_, i) => el("i", { class: `${value[i] ? "full" : ""}${i === value.length && document.activeElement === otp ? " now" : ""}`, text: value[i] || "" })));
    stars.forEach((star, i) => star.classList.toggle("lit", i < value.length));
    if (!$("verifyForm").hidden) sky(0.3 + Math.min(value.length, 6) * 0.08);
  }
  otp.addEventListener("input", () => { paint(); clearTimeout(autoTimer); if (otp.value.length >= 6) autoTimer = setTimeout(() => $("verifyForm").requestSubmit(), 150); });
  ["focus", "blur"].forEach((name) => otp.addEventListener(name, paint));

  function cooldown() {
    clearInterval(waitTimer); wait = 60; const b = $("resendOtpBtn");
    const tick = () => { b.disabled = wait > 0; b.textContent = wait > 0 ? t(`إعادة الإرسال بعد ${wait} ثانية`, `Resend in ${wait}s`) : t("إعادة إرسال الرمز", "Resend code"); if (wait-- <= 0) clearInterval(waitTimer); };
    tick(); waitTimer = setInterval(tick, 1000);
  }
  function showOtp() {
    window.SarhTrack?.("sarh", "signup_start");
    shut(t("بقي الرمز وحده", "Just the code now"), t("كل رقم يضيء نجمة", "Each digit lights a star"));
    const mail = { "gmail.com": ["Gmail", "https://mail.google.com/"], "outlook.com": ["Outlook", "https://outlook.live.com/mail/"], "hotmail.com": ["Outlook", "https://outlook.live.com/mail/"], "yahoo.com": ["Yahoo", "https://mail.yahoo.com/"] }[identity.value.trim().toLowerCase().split("@")[1]];
    $("entryLead").hidden = true; $("openMail").hidden = !mail; if (mail) { $("openMail").href = mail[1]; $("openMail").textContent = t(`افتح ${mail[0]}`, `Open ${mail[0]}`); }
    $("identityStep").hidden = true; $("verifyForm").hidden = false; $("verifyHint").textContent = t(`أرسلنا رمزاً إلى ${identity.value.trim()}`, `We sent a code to ${identity.value.trim()}`);
    otp.value = ""; paint(); cooldown(); otp.focus();
    say(t("لم يصل؟ راجع البريد غير المرغوب.", "Not there? Check your spam folder."));
  }
  function showIdentity() { clearTimeout(autoTimer); $("identityStep").hidden = false; $("verifyForm").hidden = true; $("entryLead").hidden = false; stars.forEach((s) => s.classList.remove("lit")); say(""); lobby(); if (emailCode && matchMedia("(pointer: fine)").matches) identity.focus({ preventScroll: true }); }
  $("backToIdentity").addEventListener("click", showIdentity);

  async function busy(button, label, task) {
    const before = button.textContent; button.disabled = true; button.setAttribute("aria-busy", "true"); button.textContent = label;
    try { return await task(); } finally { button.disabled = false; button.removeAttribute("aria-busy"); button.textContent = before; }
  }
  $("identityForm").addEventListener("submit", async (event) => {
    event.preventDefault(); if (!ready) return;
    if (!identity.value.trim() || !identity.checkValidity()) { say(t("اكتب بريداً صحيحاً، مثل name@example.com", "Enter a valid email, like name@example.com"), "error"); identity.focus(); return; }
    await busy($("identityBtn"), t("لحظة…", "One moment…"), async () => {
      try {
        if (usePassword) { fresh.set(true); await signedIn(await store.signInWithPassword(identity.value, password.value, "email")); return; }
        await store.requestOtp(identity.value, "", "email"); showOtp();
      } catch (error) { console.error(error); say(human(error, t("تعذّر إرسال الرمز. أعد المحاولة بعد قليل.", "Could not send the code. Try again shortly.")), "error"); }
    });
  });
  $("verifyForm").addEventListener("submit", async (event) => {
    event.preventDefault(); clearTimeout(autoTimer); if ($("verifyOtpBtn").disabled) return;
    if (otp.value.length < 6) { say(t("الرمز ستة أرقام على الأقل.", "The code has at least six digits."), "error"); otp.focus(); return; }
    await busy($("verifyOtpBtn"), t("نتحقق…", "Checking…"), async () => {
      try { const user = await store.verifyOtp(otp.value); clip.removeAttribute("src"); clip.removeAttribute("poster"); clip.load(); sky(1); caption(t("أهلاً بك", "Welcome"), ""); say(t("أهلاً بك", "Welcome"), "success"); await new Promise((ok) => setTimeout(ok, calm ? 0 : 450)); fresh.set(true); await signedIn(user); }
      catch (error) { console.error(error); otp.value = ""; paint(); say(human(error, t("تعذّر تأكيد الرمز.", "Could not confirm the code.")), "error"); otp.focus(); }
    });
  });
  $("resendOtpBtn").addEventListener("click", async () => {
    try { await store.resendOtp(); cooldown(); otp.value = ""; paint(); otp.focus(); say(t("أرسلنا رمزاً جديداً.", "A new code is on its way."), "success"); }
    catch (error) { say(human(error, t("تعذّرت إعادة الإرسال.", "Could not resend.")), "error"); }
  });
  const freeGoogle = () => { $("googleBtn").disabled = !ready; $("googleBtn").querySelector("span").textContent = t("المتابعة بحساب Google", "Continue with Google"); };
  addEventListener("pageshow", (event) => { if (event.persisted) freeGoogle(); }); // رجع من صفحة Google بزر الرجوع
  $("googleBtn").addEventListener("click", async () => {
    const label = $("googleBtn").querySelector("span"); $("googleBtn").disabled = true; label.textContent = t("نفتح Google…", "Opening Google…"); keep.set(returnTo);
    fresh.set(true); try { await store.signInWithGoogle(); } catch (error) { console.error(error); say(t("تعذّر فتح Google الآن. أعد المحاولة بعد قليل.", "Could not open Google. Try again shortly."), "error"); freeGoogle(); }
  });

  /* ---- الحساب بعد الدخول ---- */
  const STATUS = { pending: t("بانتظار الدفع", "Awaiting payment"), paid: t("مدفوع", "Paid"), partially_refunded: t("استُرجع جزء منه", "Partly refunded"), cancelled: t("ملغي", "Cancelled"), failed: t("لم يكتمل الدفع", "Payment failed"), refunded: t("مسترجع", "Refunded") };
  const REFUND = { submitted: t("بانتظار المراجعة", "Under review"), approved: t("معتمد، قيد التنفيذ", "Approved, in progress"), rejected: t("مرفوض", "Rejected"), completed: t("اكتمل", "Completed") };
  const day = (value) => new Date(value).toLocaleDateString(lang === "en" ? "en-GB" : "ar-IQ-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });

  /* بطاقة كل تطبيق اشتراه: الكود وحالته وما يستطيع فعله به */
  function ticket(l, access) {
    const item = window.SarhCatalog.get(l.product_slug), name = item ? window.SarhUI.nameOf(item) : l.product_slug, live = access?.status === "lifetime", frozen = access?.frozen === true, ready = l.status !== "activated" && !live;
    const copy = el("button", { class: "link", type: "button", text: t("انسخ", "Copy"), onclick: async () => { try { await navigator.clipboard.writeText(l.activation_code); copy.textContent = t("نُسخ", "Copied"); } catch { copy.textContent = t("حدده وانسخه يدوياً", "Copy it manually"); } } });
    const mail = el("button", { class: "link", type: "button", text: t("أرسله إلى بريدي", "Email it to me"), onclick: async () => { mail.disabled = true; try { await store.resendActivationEmail(l.id); mail.textContent = t("أُرسل إلى بريدك", "Sent"); } catch (error) { mail.disabled = false; window.SarhUI.toast(human(error, t("تعذّر الإرسال.", "Could not send."))); } } });
    const url = item?.url, use = el("button", { class: "btn sm", type: "button", text: t("فعّله الآن", "Activate now"), onclick: () => { $("centralActivationCode").value = l.activation_code; $("centralRedeemForm").requestSubmit(); $("centralRedeemForm").scrollIntoView({ block: "center" }); } });
    if (!l.activation_code) { copy.disabled = true; use.disabled = true; }
    return el("article", { class: "ticket", style: item ? window.SarhUI.vars(item) : {} }, el("span", { class: "pic" }, item && window.SarhUI.logo(item, 64)),
      el("div", { class: "what" }, el("h3", { text: name }), el("p", { class: `state ${frozen ? "bad" : live ? "ok" : "warn"}`, text: frozen ? t("متوقف حتى تنتهي مراجعة طلبك", "Locked while we review your request") : live ? t("مفعّل في حسابك", "Active in your account") : t("جاهز للتفعيل", "Ready to activate") }), el("small", { text: t(`صدر ${day(l.issued_at)}`, `Issued ${day(l.issued_at)}`) })),
      el("div", { class: "code" }, el("small", { text: t("كود التفعيل", "Activation code") }), el("code", { text: l.activation_code || (l.failed ? t("تعذّر عرضه. اضغط «تحديث»", "Could not load. Press Refresh") : "SARH-····-····-····") }), el("div", { class: "row" }, copy, mail)),
      el("div", { class: "do" }, ready && !frozen ? use : live && url ? el("a", { class: "btn sm", href: url, target: "_blank", rel: "noopener noreferrer", text: t("ادخل", "Enter"), onclick: () => dispatchEvent(new CustomEvent("sarh:app-entered", { detail: l.product_slug })) }) : null, el("button", { class: "link", type: "button", text: t("استبدل الكود", "Replace code"), onclick: () => window.SarhSupport.show("code", { product: l.product_slug }) })));
  }
  function codes(account, licensing) {
    const access = Object.fromEntries((licensing?.products || []).map((p) => [p.product_slug, p])), list = (account.orders || []).flatMap((o) => o.entitlements || []), seen = new Set(list.map((l) => l.product_slug));
    const gifts = (licensing?.licenses || []).filter((l) => l.status !== "revoked" && !seen.has(l.product_slug) && window.SarhCatalog.get(l.product_slug));
    $("accountCodes").replaceChildren(...list.map((l) => ticket(l, access[l.product_slug])), ...gifts.map((l) => { const item = window.SarhCatalog.get(l.product_slug), frozen = access[l.product_slug]?.frozen; return el("article", { class: "ticket", style: window.SarhUI.vars(item) }, el("span", { class: "pic" }, window.SarhUI.logo(item, 64)), el("div", { class: "what" }, el("h3", { text: window.SarhUI.nameOf(item) }), el("p", { class: `state ${frozen ? "bad" : "ok"}`, text: frozen ? t("متوقف حتى تنتهي مراجعة طلبك", "Locked while we review your request") : t("مفعّل في حسابك", "Active in your account") }), el("small", { text: t("فُتح بكود وصلك من الإدارة", "Opened with a code from us") })), el("div", { class: "do" }, item.url && !frozen && el("a", { class: "btn sm", href: item.url, target: "_blank", rel: "noopener noreferrer", text: t("ادخل", "Enter") }), el("button", { class: "link", type: "button", text: t("ضاع جهازي", "I lost my device"), onclick: () => window.SarhSupport.show("code", { product: l.product_slug }) }))); }),
      ...(list.length || gifts.length ? [] : [el("p", { class: "lead", text: t("حين تشتري تطبيقاً تجد بطاقته وكوده هنا، ونسخة منهما في بريدك.", "Your apps and their codes will appear here, with a copy in your email.") }), el("a", { class: "btn line sm", href: "index.html#systems", text: t("تصفّح الأنظمة", "Browse the apps") })]));
  }
  function refundForm(order, done) {
    const amount = Math.max(0, Math.floor(Number(order.total_iqd) * 7 / 10) - done); if (!amount) return null;
    const reason = el("textarea", { required: true, minLength: 10, maxLength: 1500, rows: 3 }), send = el("button", { class: "btn sm", type: "submit", text: t("أرسل الطلب", "Send request") });
    return el("details", {}, el("summary", { class: "link", text: t("طلب استرجاع", "Request a refund") }), el("form", { class: "form", style: { "margin-top": "12px" }, onsubmit: async (event) => { event.preventDefault(); send.disabled = true; try { await store.submitRefundRequest(order.id, reason.value); window.SarhUI.toast(t("وصل طلبك وسيُراجع.", "Request received.")); await load(); } catch (error) { window.SarhUI.toast(human(error, t("تعذّر إرسال الطلب.", "Could not send."))); send.disabled = false; } } },
      el("p", { text: t(`المبلغ المقترح ${money(amount)}، أي 70% من المدفوع. يُراجع الطلب يدوياً.`, `Suggested amount ${money(amount)}, 70% of the payment. Reviewed manually.`) }), el("label", { class: "field" }, el("span", { text: t("السبب", "Reason") }), reason), send));
  }
  function orders(account) {
    const list = Array.isArray(account.orders) ? account.orders : [];
    if (!list.length) { $("accountOrders").replaceChildren(el("p", { class: "lead", text: t("لا طلبات بعد.", "No orders yet.") })); return; }
    $("accountOrders").replaceChildren(...list.map((order) => {
      const refunds = order.refund_requests || [], done = refunds.filter((r) => r.status === "completed").reduce((a, r) => a + Number(r.actual_amount_iqd || 0), 0), open = refunds.some((r) => ["submitted", "approved"].includes(r.status));
      let pay = null; try { const u = new URL(order.checkout_url); if (order.status === "pending" && u.protocol === "https:" && u.hostname === "checkout.thewayl.com") pay = el("a", { class: "btn sm", href: u.href, target: "_blank", rel: "noopener noreferrer", text: t("أكمل الدفع", "Complete payment") }); } catch { /* لا رابط */ }
      return el("article", { class: "order" }, el("header", {}, el("span", { text: (order.items || []).map((i) => i.label).join("، ") }), el("span", { class: "num", text: Number(order.total_iqd) ? money(order.total_iqd) : t("مجاناً", "Free") })), el("small", { text: [order.status === "paid" && !Number(order.total_iqd) ? t("هدية من صَرح", "A gift from Sarh") : STATUS[order.status] || order.status, day(order.paid_at || order.created_at), `${t("رقم الطلب", "Order")} ${String(order.id).slice(0, 8).toUpperCase()}`, Number(order.discount_iqd) > 0 && `${t("خصم", "Discount")} ${money(order.discount_iqd)}`].filter(Boolean).join("، ") }), pay,
        refunds.map((r) => el("p", { text: `${t("الاسترجاع", "Refund")}: ${REFUND[r.status] || r.status}${r.review_note ? `. ${r.review_note}` : ""}` })), ["paid", "partially_refunded"].includes(order.status) && !open && refundForm(order, done));
    }));
  }
  const HOURS = [[4, "dawn", "صباح الخير", "Good morning"], [11, "noon", "نهارك سعيد", "Good afternoon"], [16, "dusk", "مساء الخير", "Good evening"], [19, "night", "مساء الخير", "Good evening"]];
  function greet() { const hour = new Date().getHours(), now = HOURS.findLast(([from]) => hour >= from) || HOURS[3]; $("home").dataset.sky = now[1]; $("accountGreeting").textContent = t(`${now[2]}،`, `${now[3]},`); }
  const nameNow = (saved) => { const meta = currentUser?.user_metadata || {}; return saved && saved !== "مستخدم" ? saved : meta.full_name || meta.name || String(currentUser?.email || "").split("@")[0]; };
  function showName(name) { $("accountDisplayName").textContent = name.split(/\s+/)[0]; $("cardName").textContent = name; $("accountFace").textContent = [...name.trim()][0] || "ص"; $("accountUsername").value = name; }
  function facts(account, licensing) {
    const list = account.orders || [], owned = new Set((licensing?.products || []).filter((p) => ["lifetime", "trial_active"].includes(p.status)).map((p) => p.product_slug)), sold = window.SarhCatalog.items.filter((i) => i.buyable);
    const spent = list.filter((o) => ["paid", "partially_refunded"].includes(o.status)).reduce((a, o) => a + Number(o.total_iqd || 0), 0), code = list.flatMap((o) => o.entitlements || []).find((l) => l.status !== "activated" && !owned.has(l.product_slug)), pending = list.find((o) => o.status === "pending" && o.checkout_url);
    const rows = [[t("الدخول", "Sign-in"), currentUser?.app_metadata?.provider === "google" ? "Google" : t("البريد", "Email")], [t("عضو منذ", "Member since"), day(currentUser?.created_at || Date.now())], [t("مجموع مشترياتك", "Total spent"), money(spent)]];
    $("accountFacts").replaceChildren(...rows.flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]));
    const codeName = code && (window.SarhCatalog.get(code.product_slug)?.name || code.product_slug);
    $("homeNext").textContent = code ? t(`كود ${codeName} جاهز في مشترياتك. فعّله بضغطة.`, `Your ${codeName} code is ready in your orders.`)
      : pending ? t("لديك طلب ينتظر الدفع، تجده في طلباتك.", "An order is waiting for payment.")
      : !owned.size ? t("جرّب أي نظام هنا، ثم افتح ما يناسبك.", "Try any app here, then open what suits you.")
      : owned.size < sold.length ? t("أنظمتك أولاً. اضغط وادخل.", "Your apps come first. Tap one to enter.") : t("كل الأنظمة مفتوحة لك.", "Every app is open to you.");
  }
  const fresh = { get: () => { try { return sessionStorage.getItem("sarh-fresh") === "1"; } catch { return false; } }, set: (on) => { try { on ? sessionStorage.setItem("sarh-fresh", "1") : sessionStorage.removeItem("sarh-fresh"); } catch { /* التخزين مغلق */ } } };
  async function load() {
    const user = currentUser?.id, mine = ++generation;
    const { licensing, ...account } = await store.myHome();
    if (currentUser?.id !== user || mine !== generation) return;
    if (account.is_admin && fresh.get() && !returnTo) { fresh.set(false); location.replace("admin.html"); return; } // المدير يصل إلى لوحته من أول دخول، ويعود إلى حسابه متى شاء
    fresh.set(false); await window.SarhLicensingUI.load(user, licensing);
    if (currentUser?.id !== user || mine !== generation) return;
    showName(nameNow(account.profile?.username));
    $("accountAdminLink").hidden = !account.is_admin;
    codes(account, licensing); orders(account); facts(account, licensing); window.SarhSupport.load({ email: currentUser.email || "", owned: [...new Set([...(account.orders || []).flatMap((o) => o.entitlements || []), ...(licensing?.licenses || []).filter((l) => l.status !== "revoked")].map((l) => l.product_slug))] }); window.SarhHome.render({ user: currentUser, account, licensing, named: !!account.profile?.username && account.profile.username !== "مستخدم", edit: () => { editing(true); location.hash = "#security"; setTimeout(() => $("accountUsername").focus(), 60); } }); store.recordStoreVisit().catch(() => {}); window.SarhVoice.load(currentUser, licensing, nameNow(account.profile?.username));
    if (!account.full && (account.orders || []).some((o) => o.entitlements?.length)) reveal(account, licensing, user, mine);
  }
  /* نص الكود لا يخرج إلا من الخادم، فيصل بعد الصفحة لا قبلها */
  async function reveal(account, licensing, user, mine) {
    let full = null; for (let i = 0; i < 2 && !full; i++) { try { full = await store.getMyAccount(); } catch (error) { console.error(error); } }
    if (currentUser?.id !== user || mine !== generation) return;
    const known = Object.fromEntries((full?.orders || []).flatMap((o) => o.entitlements || []).map((e) => [e.id, e.activation_code]));
    for (const o of account.orders) for (const e of o.entitlements || []) { e.activation_code = known[e.id]; e.failed = !known[e.id]; }
    codes(account, licensing);
  }
  function editing(on) { $("nameForm").hidden = !on; $("editName").hidden = on; if (on) $("accountUsername").focus(); }
  $("editName").addEventListener("click", () => editing(true)); $("cancelName").addEventListener("click", () => editing(false));
  $("nameForm").addEventListener("submit", (event) => { event.preventDefault(); const name = $("accountUsername").value.trim(); if (name.length < 2) return $("accountUsername").focus();
    busy($("saveNameBtn"), t("لحظة…", "One moment…"), async () => { try { await store.updateUsername(name); showName(name); editing(false); load().catch(() => {}); window.SarhUI.toast(t("حُفظ اسمك.", "Name saved.")); } catch (error) { window.SarhUI.toast(human(error, t("تعذّر الحفظ.", "Could not save."))); } }); });
  /* أقسام الحساب: لكل قسم رابطه، فيصل إليه البريد والمساعد مباشرة */
  const PANES = ["today", "purchases", "voice", "requests", "security"];
  function pane(move) {
    const name = location.hash.slice(1), at = PANES.includes(name) ? name : name === "licenses" || !name ? "today" : "today";
    PANES.forEach((p) => { $(`pane-${p}`).hidden = p !== at; }); $("accNav").querySelectorAll("a").forEach((a) => { const on = a.hash === `#${at}`; a.toggleAttribute("aria-current", on); if (on) a.setAttribute("aria-current", "page"); });
    if (at === "requests") window.SarhSupport.seen(); if (at === "voice") window.SarhVoice.open();
    if (move && PANES.includes(name)) { const top = $("accNav").parentElement.getBoundingClientRect().top + scrollY - 71; if (scrollY > top || at !== "today") scrollTo({ top, behavior: "instant" }); }
  }
  addEventListener("hashchange", () => { if (currentUser) pane(true); });
  async function signedIn(user) {
    clearTimeout(slow); document.documentElement.classList.remove("arriving"); keep.set(null); if (returnTo) { location.replace(returnTo); return; }
    currentUser = user; if (Date.now() - Date.parse(user.created_at || 0) < 600000) window.SarhTrack?.("sarh", "signup"); stopTour(); clip.pause(); greet(); document.querySelectorAll("[data-account-link] span").forEach((a) => { a.textContent = t("حسابي", "Account"); }); showName(nameNow("")); entry.hidden = true; dash.hidden = false; document.body.classList.add("in"); pane(true);
    $("accountIdentityDisplay").textContent = user.email || user.phone || ""; $("accountOrders").replaceChildren(el("p", { class: "lead", text: t("جارٍ التحميل…", "Loading…") }));
    const mine = generation + 1;
    window.SarhLicensingUI.preview();
    try { await load(); dispatchEvent(new Event("sarh:signed-in")); }
    catch (error) { if (currentUser?.id !== user.id || mine !== generation) return; console.error(error); $("accountOrders").replaceChildren(el("p", { class: "lead", text: t("تعذّر تحميل طلباتك الآن. اضغط «تحديث» بعد قليل.", "Could not load your orders. Press Refresh shortly.") })); }
  }
  function signedOut(message = "", state = "") { currentUser = null; generation++; window.SarhLicensingUI.reset(); window.SarhHome.reset(); window.SarhSupport.reset(); window.SarhVoice.reset(); dash.hidden = true; entry.hidden = false; document.body.classList.remove("in"); showIdentity(); say(message, state); }
  $("signOutBtn").addEventListener("click", () => busy($("signOutBtn"), t("لحظة…", "One moment…"), async () => { try { await store.signOut(); signedOut(t("خرجت من حسابك.", "Signed out."), "success"); } catch (error) { window.SarhUI.toast(human(error, t("تعذّر الخروج.", "Could not sign out."))); } }));
  $("refreshAccountBtn").addEventListener("click", () => busy($("refreshAccountBtn"), t("لحظة…", "One moment…"), async () => { try { await load(); } catch (error) { window.SarhUI.toast(human(error, t("تعذّر التحديث.", "Could not refresh."))); } }));

  document.querySelectorAll("[data-en-label]").forEach((n) => { if (lang === "en") n.setAttribute("aria-label", n.dataset.enLabel); });
  const arriving = document.documentElement.classList.contains("arriving"); let slow = 0;
  /* لا جلسة في الطريق، أو تأخرت: يعود النموذج ومعه السبب */
  function landed(message) { clearTimeout(slow); document.documentElement.classList.remove("arriving"); if (currentUser) return; lobby(); if (message) say(message, "error"); }
  const missed = () => t("لم يكتمل الدخول بحساب Google. أعد المحاولة، أو ادخل ببريدك ورمز.", "Google sign-in did not finish. Try again, or use your email and a code.");
  setup(); paint();
  if (!arriving || !ready) landed(arrival.error === "access_denied" ? t("أُلغي الدخول بحساب Google.", "Google sign-in was cancelled.") : arrival.error ? missed() : ""); else slow = setTimeout(() => landed(t("الاتصال بطيء. انتظر قليلاً، أو ادخل من جديد.", "The connection is slow. Wait a moment, or sign in again.")), 9000);
  /* حين تعود إلى الصفحة بعد غياب: نقرأ الجديد، كرد الإدارة أو كود بديل */
  let away = 0; document.addEventListener("visibilitychange", () => { if (document.hidden) away = Date.now(); else if (currentUser && away && Date.now() - away > 30000 && !document.querySelector("dialog[open]") && !/^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName)) load().catch((error) => console.error(error)); });
  addEventListener("sarh:licence-changed", () => { if (currentUser) load().catch((error) => console.error(error)); });
  if (!ready) { $("accountConfigNote").hidden = false; ["identityBtn", "googleBtn"].forEach((id) => { $(id).disabled = true; }); return; }
  addEventListener("sarh:session-expired", () => signedOut(t("انتهت جلستك. ادخل من جديد.", "Your session ended. Sign in again."), "error"));
  addEventListener("sarh:session-cleanup-failed", () => signedOut(t("أعد تحميل الصفحة ثم ادخل من جديد.", "Reload the page, then sign in again."), "error"));
  store.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" && currentUser) signedOut();
    else if (event === "SIGNED_IN" && currentUser && session?.user && currentUser.id !== session.user.id) { generation++; window.SarhLicensingUI.reset(); setTimeout(() => signedIn(session.user), 0); }
  });
  store.currentUser().then((session) => { if (session?.user && !currentUser) return signedIn(session.user); if (!currentUser && arriving) landed(arrival.back ? missed() : ""); }).catch((error) => { console.error(error); landed(human(error, t("تعذّرت استعادة جلستك. ادخل من جديد.", "Could not restore your session."))); });
})();
