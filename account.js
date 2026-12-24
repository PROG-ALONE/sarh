/* الدخول والحساب: رمز على البريد أولاً، وكلمة المرور لمن لديه حساب قديم بها، وGoogle. */
(() => {
  "use strict";
  const { el, t, money, lang } = window.SarhUI, store = window.SarhStore, $ = (id) => document.getElementById(id);
  const ready = store?.isConfigured() === true;
  const entry = $("entry"), dash = $("accountDashboard"), status = $("accountStatus"), scene = $("scene"), door = scene.querySelector(".bigdoor"), stars = [...scene.querySelectorAll(".stars i")];
  const otp = $("accountOtp"), cells = document.querySelector(".cells"), identity = $("accountIdentity"), password = $("accountPassword"), username = $("accountUsername");
  const returnTo = new URLSearchParams(location.search).get("return") === "index.html" ? "index.html" : null;
  const emailCode = window.SARH_CONFIG?.emailCodeReady === true;
  let view = "login", usePassword = false, currentUser = null, generation = 0, wait = 0, waitTimer = 0, autoTimer = 0;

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

  function setView(next) {
    view = next; if (next === "register") usePassword = false;
    document.querySelectorAll("[data-auth-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.authView === next)));
    $("nameField").hidden = next !== "register"; $("passwordField").hidden = !usePassword; $("passwordToggle").hidden = next === "register";
    if (!emailCode) { // البريد لا يرسل رموزاً بعد: Google، أو كلمة مرور لمن لديه واحدة
      document.querySelector(".seg").hidden = true; document.querySelector(".or").hidden = !usePassword;
      $("nameField").hidden = true; $("passwordToggle").hidden = false; identity.closest(".field").hidden = !usePassword; $("identityBtn").hidden = !usePassword;
    }
    $("passwordToggle").textContent = !emailCode && usePassword ? t("إخفاء", "Hide") : usePassword ? t("أرسل لي رمزاً بدلاً منها", "Email me a code instead") : t("لديّ كلمة مرور", "Use a password instead");
    $("identityBtn").textContent = usePassword ? t("دخول", "Sign in") : next === "register" ? t("أنشئ حسابي", "Create my account") : t("أرسل رمز الدخول", "Email me a code");
    say("");
  }
  document.querySelectorAll("[data-auth-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.authView)));
  $("passwordToggle").addEventListener("click", () => { usePassword = !usePassword; setView("login"); (usePassword && emailCode ? password : !emailCode && !usePassword ? $("googleBtn") : identity).focus(); });

  /* ست نجوم فوق الباب، تضيء كل واحدة مع رقم */
  function paint() {
    otp.value = otp.value.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/\D/g, "").slice(0, 8);
    const value = otp.value, count = Math.max(6, value.length);
    cells.replaceChildren(...Array.from({ length: count }, (_, i) => el("i", { class: `${value[i] ? "full" : ""}${i === value.length && document.activeElement === otp ? " now" : ""}`, text: value[i] || "" })));
    stars.forEach((star, i) => star.classList.toggle("lit", i < value.length));
  }
  otp.addEventListener("input", () => { paint(); clearTimeout(autoTimer); if (otp.value.length >= 6) autoTimer = setTimeout(() => $("verifyForm").requestSubmit(), 700); });
  ["focus", "blur"].forEach((name) => otp.addEventListener(name, paint));

  function cooldown() {
    clearInterval(waitTimer); wait = 60; const b = $("resendOtpBtn");
    const tick = () => { b.disabled = wait > 0; b.textContent = wait > 0 ? t(`إعادة الإرسال بعد ${wait} ثانية`, `Resend in ${wait}s`) : t("إعادة إرسال الرمز", "Resend code"); if (wait-- <= 0) clearInterval(waitTimer); };
    tick(); waitTimer = setInterval(tick, 1000);
  }
  function showOtp() {
    $("identityStep").hidden = true; $("verifyForm").hidden = false; $("verifyHint").textContent = t(`أرسلنا رمزاً إلى ${identity.value.trim()}`, `We sent a code to ${identity.value.trim()}`);
    otp.value = ""; paint(); cooldown(); otp.focus();
    say(t("لم يصل؟ راجع البريد غير المرغوب.", "Not there? Check your spam folder."));
  }
  function showIdentity() { clearTimeout(autoTimer); $("identityStep").hidden = false; $("verifyForm").hidden = true; stars.forEach((s) => s.classList.remove("lit")); say(""); identity.focus(); }
  $("backToIdentity").addEventListener("click", showIdentity);

  async function busy(button, label, task) {
    const before = button.textContent; button.disabled = true; button.setAttribute("aria-busy", "true"); button.textContent = label;
    try { return await task(); } finally { button.disabled = false; button.removeAttribute("aria-busy"); button.textContent = before; }
  }
  $("identityForm").addEventListener("submit", async (event) => {
    event.preventDefault(); if (!ready) return;
    if (!identity.value.trim() || !identity.checkValidity()) { say(t("اكتب بريداً صحيحاً، مثل name@example.com", "Enter a valid email, like name@example.com"), "error"); identity.focus(); return; }
    if (view === "register" && username.value.trim().length < 2) { say(t("اكتب اسمك، حرفين على الأقل.", "Enter your name, two letters or more."), "error"); username.focus(); return; }
    await busy($("identityBtn"), t("لحظة…", "One moment…"), async () => {
      try {
        if (usePassword) { await signedIn(await store.signInWithPassword(identity.value, password.value, "email")); return; }
        await store.requestOtp(identity.value, view === "register" ? username.value : "", "email"); showOtp();
      } catch (error) { console.error(error); say(human(error, t("تعذّر إرسال الرمز. أعد المحاولة بعد قليل.", "Could not send the code. Try again shortly.")), "error"); }
    });
  });
  $("verifyForm").addEventListener("submit", async (event) => {
    event.preventDefault(); clearTimeout(autoTimer); if ($("verifyOtpBtn").disabled) return;
    if (otp.value.length < 6) { say(t("الرمز ستة أرقام على الأقل.", "The code has at least six digits."), "error"); otp.focus(); return; }
    await busy($("verifyOtpBtn"), t("نتحقق…", "Checking…"), async () => {
      try { const user = await store.verifyOtp(otp.value); door.classList.add("open"); say(t("أهلاً بك", "Welcome"), "success"); await new Promise((ok) => setTimeout(ok, 1100)); await signedIn(user); }
      catch (error) { console.error(error); otp.value = ""; paint(); say(human(error, t("تعذّر تأكيد الرمز.", "Could not confirm the code.")), "error"); otp.focus(); }
    });
  });
  $("resendOtpBtn").addEventListener("click", async () => {
    try { await store.resendOtp(); cooldown(); otp.value = ""; paint(); otp.focus(); say(t("أرسلنا رمزاً جديداً.", "A new code is on its way."), "success"); }
    catch (error) { say(human(error, t("تعذّرت إعادة الإرسال.", "Could not resend.")), "error"); }
  });
  $("googleBtn").addEventListener("click", async () => {
    $("googleBtn").disabled = true;
    try { await store.signInWithGoogle(); } catch (error) { console.error(error); say(t("الدخول بحساب Google غير متاح الآن. استخدم بريدك.", "Google sign-in is unavailable. Use your email."), "error"); $("googleBtn").disabled = false; }
  });

  /* ---- الحساب بعد الدخول ---- */
  const STATUS = { pending: t("بانتظار الدفع", "Awaiting payment"), paid: t("مدفوع", "Paid"), partially_refunded: t("استُرجع جزء منه", "Partly refunded"), cancelled: t("ملغي", "Cancelled"), failed: t("لم يكتمل الدفع", "Payment failed"), refunded: t("مسترجع", "Refunded") };
  const REFUND = { submitted: t("بانتظار المراجعة", "Under review"), approved: t("معتمد، قيد التنفيذ", "Approved, in progress"), rejected: t("مرفوض", "Rejected"), completed: t("اكتمل", "Completed") };
  const day = (value) => new Date(value).toLocaleDateString(lang === "en" ? "en-GB" : "ar-IQ", { dateStyle: "medium" });

  function licence(l) {
    const copy = el("button", { class: "link", type: "button", text: t("نسخ", "Copy"), onclick: async () => { try { await navigator.clipboard.writeText(l.activation_code); copy.textContent = t("نُسخ", "Copied"); } catch { copy.textContent = t("حدده وانسخه يدوياً", "Copy it manually"); } } });
    const mail = el("button", { class: "link", type: "button", text: t("أرسله إلى بريدي", "Email it to me"), onclick: async () => { mail.disabled = true; try { await store.resendActivationEmail(l.id); mail.textContent = t("أُرسل", "Sent"); } catch (error) { mail.disabled = false; window.SarhUI.toast(human(error, t("تعذّر الإرسال.", "Could not send."))); } } });
    return el("div", { class: "lic" }, el("span", { text: window.SarhCatalog.get(l.product_slug)?.name || l.product_slug }), el("code", { text: l.activation_code }), copy, mail, el("small", { text: l.status === "activated" ? t("مفعّل", "Activated") : t("جاهز للتفعيل", "Ready") }));
  }
  function refundForm(order, done) {
    const amount = Math.max(0, Math.floor(Number(order.total_iqd) * 7 / 10) - done); if (!amount) return null;
    const reason = el("textarea", { required: true, minLength: 10, maxLength: 1500, rows: 3 }), send = el("button", { class: "btn sm", type: "submit", text: t("أرسل الطلب", "Send request") });
    return el("details", {}, el("summary", { class: "link", text: t("طلب استرجاع", "Request a refund") }), el("form", { class: "form", style: { "margin-top": "12px" }, onsubmit: async (event) => { event.preventDefault(); send.disabled = true; try { await store.submitRefundRequest(order.id, reason.value); window.SarhUI.toast(t("وصل طلبك وسيُراجع.", "Request received.")); await load(); } catch (error) { window.SarhUI.toast(human(error, t("تعذّر إرسال الطلب.", "Could not send."))); send.disabled = false; } } },
      el("p", { text: t(`المبلغ المقترح ${money(amount)}، أي 70% من المدفوع. يُراجع الطلب يدوياً.`, `Suggested amount ${money(amount)}, 70% of the payment. Reviewed manually.`) }), el("label", { class: "field" }, el("span", { text: t("السبب", "Reason") }), reason), send));
  }
  function orders(account) {
    const list = Array.isArray(account.orders) ? account.orders : [];
    if (!list.length) { $("accountOrders").replaceChildren(el("p", { class: "lead", text: t("لا توجد طلبات بعد. ما تشتريه يظهر هنا مع أكواده.", "No orders yet. Purchases and their codes will appear here.") })); return; }
    $("accountOrders").replaceChildren(...list.map((order) => {
      const refunds = order.refund_requests || [], done = refunds.filter((r) => r.status === "completed").reduce((a, r) => a + Number(r.actual_amount_iqd || 0), 0), open = refunds.some((r) => ["submitted", "approved"].includes(r.status));
      let pay = null; try { const u = new URL(order.checkout_url); if (order.status === "pending" && u.protocol === "https:" && u.hostname === "checkout.thewayl.com") pay = el("a", { class: "btn sm", href: u.href, target: "_blank", rel: "noopener noreferrer", text: t("أكمل الدفع", "Complete payment") }); } catch { /* لا رابط */ }
      return el("article", { class: "order" }, el("header", {}, el("span", { text: (order.items || []).map((i) => i.label).join("، ") }), el("span", { class: "num", text: money(order.total_iqd) })), el("small", { text: [STATUS[order.status] || order.status, day(order.paid_at || order.created_at), Number(order.discount_iqd) > 0 && `${t("خصم", "Discount")} ${money(order.discount_iqd)}`].filter(Boolean).join("، ") }), pay,
        (order.entitlements || []).map(licence), refunds.map((r) => el("p", { text: `${t("الاسترجاع", "Refund")}: ${REFUND[r.status] || r.status}${r.review_note ? `. ${r.review_note}` : ""}` })), ["paid", "partially_refunded"].includes(order.status) && !open && refundForm(order, done));
    }));
  }
  async function load() {
    const user = currentUser?.id, mine = ++generation;
    const [account] = await Promise.all([store.getMyAccount(), window.SarhLicensingUI.load(user)]);
    if (currentUser?.id !== user || mine !== generation) return;
    $("accountDisplayName").textContent = account.profile?.username || "";
    $("accountAdminLink").hidden = !account.is_admin;
    orders(account); store.recordStoreVisit().catch(() => {});
  }
  async function signedIn(user) {
    currentUser = user; entry.hidden = true; dash.hidden = false; document.body.classList.add("in");
    $("accountIdentityDisplay").textContent = user.email || user.phone || ""; $("accountOrders").replaceChildren(el("p", { class: "lead", text: t("جارٍ التحميل…", "Loading…") }));
    const mine = generation + 1;
    try { await load(); if (returnTo) location.replace(returnTo); }
    catch (error) { if (currentUser?.id !== user.id || mine !== generation) return; console.error(error); $("accountOrders").replaceChildren(el("p", { class: "lead", text: t("تعذّر تحميل طلباتك الآن. اضغط «تحديث» بعد قليل.", "Could not load your orders. Press Refresh shortly.") })); }
  }
  function signedOut(message = "", state = "") { currentUser = null; generation++; window.SarhLicensingUI.reset(); dash.hidden = true; entry.hidden = false; document.body.classList.remove("in"); door.classList.remove("open"); showIdentity(); say(message, state); }
  $("signOutBtn").addEventListener("click", () => busy($("signOutBtn"), t("لحظة…", "One moment…"), async () => { try { await store.signOut(); signedOut(t("خرجت من حسابك.", "Signed out."), "success"); } catch (error) { window.SarhUI.toast(human(error, t("تعذّر الخروج.", "Could not sign out."))); } }));
  $("refreshAccountBtn").addEventListener("click", () => busy($("refreshAccountBtn"), t("لحظة…", "One moment…"), async () => { try { await load(); } catch (error) { window.SarhUI.toast(human(error, t("تعذّر التحديث.", "Could not refresh."))); } }));

  setView(location.hash === "#register" ? "register" : "login"); paint();
  if (!ready) { $("accountConfigNote").hidden = false; ["identityBtn", "googleBtn"].forEach((id) => { $(id).disabled = true; }); return; }
  addEventListener("sarh:session-expired", () => signedOut(t("انتهت جلستك. ادخل من جديد.", "Your session ended. Sign in again."), "error"));
  addEventListener("sarh:session-cleanup-failed", () => signedOut(t("أعد تحميل الصفحة ثم ادخل من جديد.", "Reload the page, then sign in again."), "error"));
  store.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" && currentUser) signedOut();
    else if (event === "SIGNED_IN" && currentUser && session?.user && currentUser.id !== session.user.id) { generation++; window.SarhLicensingUI.reset(); setTimeout(() => signedIn(session.user), 0); }
  });
  store.currentUser().then((session) => { if (session?.user && !currentUser) return signedIn(session.user); }).catch((error) => { console.error(error); say(human(error, t("تعذّرت استعادة جلستك. ادخل من جديد.", "Could not restore your session.")), "error"); });
})();
