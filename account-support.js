/* طلبات العميل: استبدال كود، تغيير بريد، ومحادثة مع الإدارة. تستخدمها صفحة الحساب والمساعد معاً. */
(() => {
  "use strict";
  const { el, t, lang, toast, nameOf, icon } = window.SarhUI, C = window.SarhCatalog, S = window.SarhStore, $ = (id) => document.getElementById(id);
  const KIND = { code: t("استبدال كود", "Code replacement"), email: t("تغيير البريد", "Email change"), question: t("رسالة للإدارة", "Message") };
  const STATE = { new: ["warn", t("وصل، ينتظر المراجعة", "Received")], open: ["info", t("قيد المتابعة", "In progress")], waiting: ["info", t("بانتظارك", "Waiting for you")], done: ["ok", t("انتهى", "Done")], rejected: ["bad", t("لم يُقبل", "Declined")], cancelled: ["", t("ألغيته", "Cancelled")] };
  const REASON = { phone_lost: t("ضاع هاتفي أو سُرق", "My phone was lost or stolen"), code_leaked: t("وصل كودي إلى غيري", "Someone else has my code"), device_changed: t("غيّرت جهازي", "I changed my device") };
  const when = (v) => new Date(v).toLocaleString(lang === "en" ? "en-GB" : "ar-IQ-u-nu-latn", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  const human = (error, fallback = t("تعذّر التنفيذ الآن. أعد المحاولة بعد قليل.", "Could not complete this now.")) => { console.error(error); const m = String(error?.message || ""); return /[\u0600-\u06FF]/.test(m) && !/schema cache/i.test(m) ? m : fallback; };
  const field = (label, node, hint) => el("label", { class: "field" }, el("span", { text: label }), node, hint && el("small", { text: hint }));
  const appName = (slug) => { const item = C.get(slug); return item ? nameOf(item) : slug || ""; };
  let requests = [], owned = [], email = "", open = "";

  /* يرسل الطلب ثم يُشعر الإدارة، ويعيد الطلب كما حُفظ */
  async function submit(q) { const saved = await S.openRequest(q); S.notifyRequest(saved.id); await refresh(); open = saved.id; draw(); return saved; }

  function shell(title, text, fields, label, task, danger) {
    const note = el("p", { class: "say", role: "status" }), go = el("button", { class: `btn${danger ? " danger" : ""}`, type: "submit", text: label });
    const node = el("form", { class: "form", onsubmit: async (event) => { event.preventDefault(); go.disabled = true; note.textContent = t("لحظة…", "One moment…"); note.dataset.state = ""; try { await task(new FormData(node)); note.textContent = ""; } catch (error) { note.textContent = human(error); note.dataset.state = "error"; } finally { go.disabled = false; } } },
      el("h3", { text: title }), text && el("p", { class: "sub", text }), fields, note, go);
    return node;
  }
  /* النماذج الثلاثة. onDone يستلم الطلب المحفوظ. */
  function codeForm({ product = "", reason = "phone_lost", onDone } = {}) {
    if (!owned.length) return el("p", { class: "lead", text: t("لا يوجد في حسابك كود لاستبداله.", "There is no code in your account to replace.") });
    return shell(t("كود بديل", "Replacement code"), t("يُلغى الكود القديم ويصلك كود جديد بعد موافقة الإدارة. بياناتك داخل التطبيق لا تُحذف.", "The old code is cancelled and you get a new one after approval. Your data stays."), [
      field(t("النظام", "App"), el("select", { name: "product" }, owned.map((s) => el("option", { value: s, text: appName(s), selected: s === product })))),
      field(t("ماذا حدث؟", "What happened?"), el("select", { name: "reason" }, Object.entries(REASON).map(([v, l]) => el("option", { value: v, text: l, selected: v === reason })))),
      el("label", { class: "check" }, el("input", { type: "checkbox", name: "freeze", checked: reason !== "device_changed" }), el("span", {}, el("b", { text: t("أوقف الترخيص الآن", "Lock the licence now") }), el("small", { text: t("يتوقف حتى تصلك الموافقة، ثم تفتحه بالكود الجديد. إن ألغيت الطلب عاد فوراً.", "It stays locked until approval. Cancel the request to restore it.") }))),
      field(t("تفاصيل (اختياري)", "Details (optional)"), el("textarea", { name: "message", maxLength: 2000, rows: 2 })),
    ], t("أرسل الطلب", "Send request"), async (d) => { const saved = await submit({ kind: "code", product: d.get("product"), reason: d.get("reason"), freeze: d.get("freeze") === "on", message: d.get("message") }); dispatchEvent(new Event("sarh:licence-changed")); onDone?.(saved); });
  }
  function emailForm({ onDone } = {}) {
    return shell(t("تغيير بريد حسابي", "Change my email"), t("تراجع الإدارة الطلب، ثم يصل رابط تثبيت إلى البريد الجديد. لا يتغير شيء قبل أن تفتحه.", "We review it, then send a confirmation link to the new address. Nothing changes before you open it."), [
      field(t("البريد الحالي", "Current email"), el("input", { value: email, readOnly: true, dir: "ltr" })), field(t("البريد الجديد", "New email"), el("input", { name: "email", type: "email", required: true, dir: "ltr", autocomplete: "email", placeholder: "name@example.com" })),
      field(t("السبب", "Reason"), el("select", { name: "reason" }, [["email_changed", t("أريد بريداً آخر", "I want another address")], ["email_stolen", t("سُرق بريدي أو اختُرق", "My email was stolen")]].map(([v, l]) => el("option", { value: v, text: l })))), field(t("تفاصيل (اختياري)", "Details (optional)"), el("textarea", { name: "message", maxLength: 2000, rows: 2 })),
    ], t("أرسل الطلب", "Send request"), async (d) => { onDone?.(await submit({ kind: "email", newEmail: d.get("email"), reason: d.get("reason"), message: d.get("message") })); });
  }
  function questionForm({ message = "", product = "", onDone } = {}) {
    return shell(t("رسالة للإدارة", "Message us"), t("تصل إلى الإدارة مباشرة، ويصلك الرد هنا وعلى بريدك.", "We reply here and by email."), [
      field(t("عن أي نظام؟", "About which app?"), el("select", { name: "product" }, el("option", { value: "", text: t("لا يخص نظاماً محدداً", "No specific app") }), C.items.map((i) => el("option", { value: i.slug, text: nameOf(i), selected: i.slug === product })))),
      field(t("رسالتك", "Message"), el("textarea", { name: "message", required: true, minLength: 3, maxLength: 2000, rows: 4, value: message }), t("لا تكتب كلمة مرور ولا كوداً كاملاً", "Do not include passwords or full codes")),
    ], t("أرسل", "Send"), async (d) => { onDone?.(await submit({ kind: "question", product: d.get("product"), reason: "other", message: d.get("message") })); });
  }
  /* لمن لا يستطيع الدخول لأن بريده ضاع */
  function lostEmailForm({ oldEmail = "", onDone } = {}) {
    return shell(t("استعادة حسابي ببريد آخر", "Move my account to another email"), t("اكتب ما تتذكره عن حسابك لنتأكد أنه لك. كلما زادت التفاصيل أسرعت الموافقة.", "Tell us what you remember so we can confirm the account is yours."), [
      field(t("بريدك القديم", "Old email"), el("input", { name: "old", type: "email", required: true, dir: "ltr", value: oldEmail })), field(t("بريد جديد نراسلك عليه", "New email"), el("input", { name: "new", type: "email", required: true, dir: "ltr" })), field(t("اسمك", "Your name"), el("input", { name: "name", required: true, minLength: 2, maxLength: 80 })),
      field(t("رقم طلب الشراء (اختياري)", "Order number (optional)"), el("input", { name: "order", dir: "ltr", maxLength: 60, placeholder: "A1B2C3D4" }), t("تجده في رسالة الشراء", "In your purchase email")), field(t("آخر 4 خانات من كود التفعيل (اختياري)", "Last 4 characters of a code (optional)"), el("input", { name: "tail", dir: "ltr", maxLength: 4 })), field(t("تفاصيل (اختياري)", "Details (optional)"), el("textarea", { name: "message", maxLength: 2000, rows: 2 })),
    ], t("أرسل الطلب", "Send request"), async (d) => {
      const q = { oldEmail: d.get("old"), newEmail: d.get("new"), name: d.get("name"), order: d.get("order"), tail: d.get("tail"), message: d.get("message") };
      let saved; try { saved = await S.support("recover", { old_email: q.oldEmail, new_email: q.newEmail, name: q.name, order: q.order, tail: q.tail, message: q.message }); } catch (error) { if (/[\u0600-\u06FF]/.test(error?.message || "") && !/سجّل الدخول|تعذّر/.test(error.message)) throw error; saved = await S.recoverAccount(q); }
      onDone?.(saved);
    });
  }

  function dialog(node) {
    const box = el("dialog", { class: "sheet", onclose: () => box.remove(), onclick: (e) => { if (e.target === box) box.close(); } }, el("button", { class: "ib", type: "button", "aria-label": t("إغلاق", "Close"), onclick: () => box.close() }, icon("close")), node);
    document.body.append(box); box.showModal(); return box;
  }
  const done = (saved) => saved.viaMessage ? t(`وصل طلبك إلى الإدارة برقم ${saved.reference}. تنفّذه يدوياً وتراسلك على بريدك.`, `Received as ${saved.reference}. We will handle it by hand and email you.`) : t(`وصل طلبك. رقمه ${saved.reference}.`, `Received. Reference ${saved.reference}.`);
  function show(kind, options = {}) {
    const make = { code: codeForm, email: emailForm, question: questionForm, lost: lostEmailForm }[kind]; let box;
    const node = make({ ...options, onDone: (saved) => { if (kind === "lost") box.replaceChildren(el("div", { class: "form" }, el("h3", { text: done(saved) }), el("p", { text: t("نراجع التفاصيل ثم نرسل رابط التثبيت إلى بريدك الجديد. احتفظ برقم الطلب.", "We will review it and send a link to your new email.") }), el("button", { class: "btn", type: "button", text: t("تم", "OK"), onclick: () => box.close() }))); else { box.close(); toast(done(saved)); if ($("pane-requests")) location.hash = "#requests"; } } });
    box = dialog(node); node.querySelector?.("select,input:not([readonly]),textarea")?.focus(); return box;
  }

  /* ---- قسم «طلباتي ورسائلي» ---- */
  function thread(r) {
    const [kind, label] = STATE[r.status] || ["", r.status], closed = ["rejected", "cancelled"].includes(r.status), body = el("textarea", { required: true, maxLength: 2000, rows: 2, "aria-label": t("ردّك", "Your reply"), placeholder: t("اكتب ردّك", "Write a reply") });
    const act = async (button, task, message) => { button.disabled = true; try { await task(); await refresh(); draw(); if (message) toast(message); dispatchEvent(new Event("sarh:licence-changed")); } catch (error) { button.disabled = false; toast(human(error)); } };
    const steps = r.kind === "question" ? null : el("ol", { class: "prog", "aria-label": t("مراحل الطلب", "Progress") }, [[t("وصل", "Received"), true], [r.kind === "email" ? t("وافقت الإدارة", "Approved") : t("راجعته الإدارة", "Reviewed"), ["waiting", "done"].includes(r.status) || (r.kind === "code" && r.status === "open")], [r.kind === "email" ? t("ثبّته من بريدك الجديد", "Confirm from the new email") : t("كودك الجديد جاهز", "New code ready"), r.status === "done"]].map(([text, on]) => el("li", { class: on && !closed ? "on" : "", text })));
    return el("details", { class: "thread", open: open === r.id, ontoggle: (e) => { if (e.currentTarget.open) open = r.id; } },
      el("summary", {}, el("span", {}, el("b", { text: `${KIND[r.kind]}${r.product_slug ? `، ${appName(r.product_slug)}` : ""}` }), el("small", {}, el("bdi", { text: r.reference }), el("bdi", { text: when(r.updated_at) }))), r.unread && el("em", { text: t("رد جديد", "New") }), el("span", { class: `state ${kind}`, text: label })),
      el("div", { class: "talk" }, steps, r.new_email && el("p", { class: "sub" }, t("البريد الجديد: ", "New email: "), el("bdi", { text: r.new_email })), r.frozen && el("p", { class: "lock", text: t("الترخيص متوقف الآن حمايةً لك.", "The licence is locked for your protection.") }),
        r.messages.map((m) => el("div", { class: `say-${m.author}` }, el("p", { text: m.body }), el("small", { text: `${m.author === "admin" ? t("الإدارة", "Sarh") : m.author === "user" ? t("أنت", "You") : t("النظام", "System")}، ${when(m.at)}` }))),
        !closed && el("form", { class: "reply", onsubmit: (e) => { e.preventDefault(); act(e.submitter, async () => { await S.replyRequest(r.id, body.value); S.notifyRequest(r.id); }, t("وصل ردّك.", "Reply sent.")); } }, body, el("button", { class: "btn sm", type: "submit", text: t("أرسل", "Send") })),
        r.status === "done" && r.kind === "code" && el("a", { class: "btn sm", href: "#purchases", text: t("شاهد الكود الجديد", "See the new code") }),
        ["new", "open", "waiting"].includes(r.status) && r.kind !== "question" && el("button", { class: "link", type: "button", text: t("ألغِ الطلب", "Cancel request"), onclick: (e) => act(e.currentTarget, () => S.cancelRequest(r.id), t("أُلغي الطلب.", "Cancelled.")) })));
  }
  const choice = (title, text, run, cls = "") => el("button", { type: "button", class: cls, onclick: run }, el("b", { text: title }), el("span", { text }));
  function draw() {
    const list = $("supportList"); if (!list) return;
    $("supportNew").replaceChildren(el("div", { class: "asks-me" }, choice(t("ضاع هاتفي أو وصل كودي لغيري", "Lost phone or leaked code"), t("أوقف الترخيص الآن واطلب كوداً بديلاً", "Lock the licence and get a new code"), () => show("code"), "hot"), choice(t("أريد تغيير بريدي", "Change my email"), t("طلب، ثم موافقة، ثم تثبيت", "Request, approval, confirmation"), () => show("email")), choice(t("عندي سؤال أو مشكلة", "I have a question"), t("محادثة مع الإدارة تُحفظ هنا", "A conversation kept here"), () => show("question"))));
    list.replaceChildren(...(requests.length ? requests.map(thread) : [el("p", { class: "lead", text: t("لا طلبات بعد. ما ترسله وما نرد به يبقى هنا.", "Nothing yet. Your requests and our replies stay here.") })]));
    const unread = requests.filter((r) => r.unread).length, badge = $("requestsBadge"); badge.hidden = !unread; badge.textContent = String(unread);
  }
  async function refresh() { requests = await S.myRequests(); return requests; }
  function security() {
    const box = $("securityActions"); if (!box) return;
    const all = choice(t("اخرج من كل الأجهزة", "Sign out everywhere"), t("يُغلق حسابك على أي هاتف أو حاسوب دخلت منه، ومنها هذا الجهاز", "Closes your account on every device, including this one"), async () => { all.disabled = true; try { await S.signOutEverywhere(); } catch (error) { all.disabled = false; toast(human(error)); } });
    box.replaceChildren(el("h2", { text: t("احمِ حسابك", "Protect your account") }), all, choice(t("ضاع هاتفي أو سُرق", "My phone was stolen"), t("أوقف الترخيص واطلب كوداً بديلاً", "Lock the licence and get a new code"), () => show("code"), "hot"), choice(t("غيّر بريد حسابي", "Change my email"), t("بعد موافقة الإدارة وتثبيته من البريد الجديد", "After approval and confirmation"), () => show("email")), el("p", { class: "sub", text: t("لا نطلب منك رمز الدخول ولا كود التفعيل كاملاً في رسالة أو محادثة.", "We never ask for your sign-in code or full activation code.") }));
  }
  document.querySelectorAll("[data-lost-email]").forEach((b) => b.addEventListener("click", () => show("lost", { oldEmail: $("accountIdentity")?.value || "" })));

  window.SarhSupport = Object.freeze({
    codeForm, emailForm, questionForm, lostEmailForm, show, refresh, submit, human, appName, KIND, STATE,
    get requests() { return requests; },
    context(next) { owned = next.owned; email = next.email; },
    async load(next) { this.context(next); security(); try { await refresh(); } catch (error) { console.error(error); requests = []; } draw(); },
    seen() { if (requests.some((r) => r.unread)) { S.requestsSeen().catch(() => {}); $("requestsBadge").hidden = true; } },
    reset() { requests = []; owned = []; email = ""; open = ""; },
  });
})();
