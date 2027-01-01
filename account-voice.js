/* آرائي ونقاطي: تقييم أو مشكلة أو طلب ميزة لأي نظام، وما رد به صاحب المنصة، والموافقة على التكلفة. ومعها الإشعارات وطلب حذف الحساب. */
(() => {
  "use strict";
  const { el, t, logo, nameOf, money, toast } = window.SarhUI, C = window.SarhCatalog, $ = (id) => document.getElementById(id), rpc = (n, p) => window.SarhStore.call(n, p);
  const ST = { new: t("وصلت", "Received"), accepted: t("مقبولة", "Accepted"), quoted: t("تنتظر موافقتك", "Awaiting you"), agreed: t("وافقت على التكلفة", "Cost agreed"), building: t("يُعمل عليها", "In progress"), done: t("نُفذت", "Done"), declined: t("لن تُنفذ", "Declined") };
  const KIND = {
    idea: { n: t("ميزة أو اقتراح", "Feature"), title: t("ما الذي تريده؟", "What do you want?"), ph: t("مثال: أصوّر حلّي فيطابقه مع النموذجي", "e.g. check my photographed answer"), q: [["need", t("لماذا تحتاجه؟", "Why do you need it?")], ["how", t("كيف تتخيله؟", "How do you picture it?")]] },
    problem: { n: t("مشكلة", "Problem"), title: t("المشكلة في جملة", "The problem in one line"), ph: t("مثال: الزر لا يستجيب", "e.g. the button does nothing"), q: [["where", t("أين حدثت؟", "Where did it happen?")], ["happened", t("ماذا حدث؟", "What happened?")], ["expected", t("ماذا كان يجب أن يحدث؟", "What should have happened?")]] },
    review: { n: t("تقييم", "Review"), title: t("رأيك في جملة", "Your view in one line"), ph: t("مثال: سهل وواضح", "e.g. simple and clear"), q: [["liked", t("ما الذي أعجبك؟", "What did you like?")], ["missing", t("ما الذي ينقصه؟", "What is missing?")]] },
  };
  let user = null, owned = new Set(), name = "", app = "", kind = "idea", rate = 0, pay = "", data = null;
  const day = (v) => new Date(v).toLocaleDateString("ar-IQ-u-nu-latn", { day: "numeric", month: "long" });

  function form() {
    const k = KIND[kind], apps = C.listed().filter((i) => i.kind === "app"); app ||= apps.find((i) => owned.has(i.slug))?.slug || apps[0]?.slug;
    const pick = (fn) => () => { fn(); form(); }, err = el("p", { class: "say", role: "alert" }), send = el("button", { class: "btn", type: "submit", text: t("أرسل", "Send") });
    const f = el("form", { class: "say-form", onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ""; const title = f.elements.title.value.trim(), fields = Object.fromEntries(k.q.map(([q]) => [q, f.elements[q].value.trim()]));
      if (kind === "review" && !rate) return void (err.textContent = t("اختر عدد النجوم.", "Pick the stars.")); if (title.length < 3) { err.textContent = t("اكتب جملة قصيرة في الخانة الأولى.", "Write a short line first."); return f.elements.title.focus(); }
      if (kind !== "review" && !Object.values(fields).some(Boolean)) return void (err.textContent = t("أجب عن سؤال واحد على الأقل.", "Answer at least one question."));
      send.disabled = true;
      try { await rpc("sarh_feedback_send", { p: { product: app, kind, title, fields, rating: rate || null, pay, device: "web" } }); thanks(title); rate = 0; pay = ""; await load(); } catch (x) { err.textContent = x.message; send.disabled = false; }
    } }, kind === "review" && el("div", { class: "stars5", role: "radiogroup", "aria-label": t("عدد النجوم", "Stars") }, [1, 2, 3, 4, 5].map((i) => el("button", { type: "button", role: "radio", "aria-checked": String(i === rate), "aria-label": `${i} / 5`, class: i <= rate ? "on" : "", text: "★", onclick: (e) => { rate = i; [...e.currentTarget.parentNode.children].forEach((b, n) => { b.className = n < i ? "on" : ""; b.setAttribute("aria-checked", String(n + 1 === i)); }); } }))),
      el("label", { class: "field" }, el("span", { text: k.title }), el("input", { name: "title", maxLength: 90, placeholder: k.ph, autocomplete: "off" })), k.q.map(([q, text]) => el("label", { class: "field" }, el("span", { text }), el("textarea", { name: q, maxLength: 1200, rows: 2 }))),
      kind === "idea" && el("div", {}, el("small", { text: t("لو احتاجت خدمة مدفوعة من غيرنا كالذكاء الاصطناعي، فهل تدفع كلفتها الشهرية؟ نخبرك بالمبلغ قبل أي شيء.", "If it needs a paid outside service, would you cover its monthly cost? We tell you the amount first.") }), el("div", { class: "pills", style: { "margin-block": "8px 0" } }, [["yes", t("نعم", "Yes")], ["unsure", t("حسب المبلغ", "Depends")], ["no", t("لا", "No")]].map(([v, text]) => el("button", { class: "pill", type: "button", "aria-pressed": String(pay === v), text, onclick: (e) => { pay = v; [...e.currentTarget.parentNode.children].forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget))); } })))), err, send,
      el("small", { text: t("تريد أن تحدد الزر أو المكان نفسه؟ افتح التطبيق، ومن إعداداته اختر «قيّم أو أبلغ أو اقترح».", "Want to point at the exact spot? Open the app and use “Rate or report” in its settings.") }));
    $("voiceNew").replaceChildren(el("div", { class: "say-to" }, el("div", { class: "say-app", role: "group", "aria-label": t("النظام", "App") }, apps.map((i) => el("button", { type: "button", "aria-pressed": String(i.slug === app), onclick: pick(() => { app = i.slug; }) }, logo(i, 40), nameOf(i)))),
      el("div", { class: "say-kind", role: "group", "aria-label": t("النوع", "Type") }, Object.entries(KIND).map(([v, x]) => el("button", { type: "button", "aria-pressed": String(v === kind), text: x.n, onclick: pick(() => { kind = v; }) }))), f));
  }
  function thanks(title) {
    const d = el("dialog", { class: "qa", "aria-labelledby": "thxT" }); document.body.append(d);
    d.append(el("div", { class: "rose-slot" }), el("h3", { id: "thxT", text: name ? t(`شكراً يا ${name.split(/\s+/)[0]}`, `Thank you, ${name.split(/\s+/)[0]}`) : t("شكراً لك", "Thank you") }), el("p", { text: t(`وصلنا «${title}»، ورأيك يهمنا. نرد عليك هنا، وإن اعتمدناه وصلتك نقاط.`, `We got “${title}”. We reply here, and you earn points if we accept it.`) }), el("button", { class: "btn", type: "button", text: t("تم", "Done"), onclick: () => d.close() }));
    const r = window.SarhKit?.rose?.(); if (r) d.firstChild.innerHTML = r; d.addEventListener("close", () => d.remove()); d.showModal();
  }
  function list() {
    $("voicePoints").replaceChildren(el("b", { class: "num", text: String(data.points) }), el("div", {}, el("h2", { text: t("نقطة في حسابك", "points") }), el("p", { text: t("تزيد حين نعتمد بلاغاً أو اقتراحاً أو تقييماً منك.", "They grow when we accept what you send.") })), data.history.length ? el("ol", {}, data.history.slice(0, 3).map((h) => el("li", { text: `+${h.amount}  ${h.reason}` }))) : "");
    $("voiceList").replaceChildren(data.feedback.length ? el("div", { class: "sent" }, data.feedback.map((f) => { const item = C.get(f.product_slug), cost = [f.cost_once > 0 && t(`${money(f.cost_once)} مرة واحدة`, `${money(f.cost_once)} once`), f.cost_month > 0 && t(`${money(f.cost_month)} كل شهر`, `${money(f.cost_month)} monthly`)].filter(Boolean).join(t(" و", " and "));
      return el("article", {}, el("header", {}, item && logo(item, 40), el("div", {}, el("b", { text: f.title }), el("br"), el("small", { text: `${KIND[f.kind].n}، ${day(f.created_at)}` })), el("em", { text: ST[f.status] })), f.reply && el("p", { class: "re", text: f.reply }),
        cost && el("div", { class: "cost" }, el("span", { text: t(`التكلفة عليك: ${cost}`, `Your cost: ${cost}`) }), f.status === "quoted" && el("button", { class: "btn sm", type: "button", text: t("أوافق على التكلفة", "I agree"), onclick: async (e) => { e.currentTarget.disabled = true; try { await rpc("sarh_feedback_agree", { p_id: f.id }); toast(t("وصلت موافقتك. لا تدفع شيئاً الآن.", "Agreed. Nothing to pay now.")); load(); } catch (x) { toast(x.message); } } }))); })) : el("p", { class: "lead", text: t("لم ترسل شيئاً بعد.", "Nothing yet.") }));
  }
  async function load() { const id = user?.id; if (!id) return; try { const d = await rpc("sarh_my_voice", {}); if (user?.id !== id) return; data = d; $("voiceBadge").hidden = true; list(); } catch (x) { $("voiceList").replaceChildren(el("p", { class: "lead", text: x.message })); } }

  /* الإشعارات: العدّة نفسها التي تعمل داخل التطبيقات */
  async function bell() { try { const d = await rpc("sarh_my_notices", {}); $("bellCount").textContent = d.unread; $("bellCount").hidden = !d.unread; const fresh = d.items.some((n) => n.new && /voice/.test(n.link)); $("voiceBadge").hidden = !fresh; if (fresh) $("voiceBadge").textContent = "1"; } catch { /* بلا اتصال */ } }
  $("bell").addEventListener("click", () => { $("bellCount").hidden = true; window.SarhKit?.notices(); });
  window.SARH_APP = { product: "sarh", name: "صَرح", accent: "#2743a6", view: () => document.title, token: async () => user ? { token: await window.SarhStore.sessionProof(), key: window.SARH_CONFIG.supabaseAnonKey, name } : null };
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  $("askDelete").addEventListener("click", async (e) => {
    const b = e.currentTarget, say = $("deleteSay"); if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = t("نعم، اطلب حذف حسابي", "Yes, request deletion"); say.textContent = t("لا رجعة بعد التنفيذ. اضغط مرة ثانية لترسل الطلب.", "This cannot be undone once done. Press again to send."); return; }
    b.disabled = true; try { const r = await rpc("sarh_request_delete_account", { p_reason: "" }); say.textContent = t(`وصل طلبك برقم ${r.reference}. تستطيع إلغاءه من «طلباتي» قبل تنفيذه.`, `Request ${r.reference} received. You can cancel it in Requests before we act.`); } catch (x) { say.textContent = x.message; b.disabled = false; }
  });
  window.SarhVoice = Object.freeze({
    load(u, licensing, n) { user = u; name = n || ""; owned = new Set((licensing?.products || []).filter((p) => ["lifetime", "trial_active"].includes(p.status)).map((p) => p.product_slug)); bell(); if (!$("pane-voice").hidden) this.open(); },
    open() { if (!user) return; if (!$("voiceNew").children.length) form(); load(); }, reset() { user = null; data = null; app = ""; $("voiceNew").replaceChildren(); $("voiceList").replaceChildren(); },
  });
})();
