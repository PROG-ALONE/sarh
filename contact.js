/* صفحة التواصل: خمسة أبواب. كل باب يعرض أسرع حل، ثم نموذجاً بحقوله هو. */
(() => {
  "use strict";
  const { el, t } = window.SarhUI, $ = (id) => document.getElementById(id), query = new URLSearchParams(location.search);
  const bot = (label, say) => el("button", { class: "btn line sm", type: "button", text: label, onclick: () => window.SarhAsk(say) }), go = (label, href) => el("a", { class: "btn line sm", href, text: label });
  const DOORS = [
    ["buy", t("شراء أو سعر", "Buying"), "#24408e", t("الشراء مغلق إلى أن تُعتمد بوابة الدفع. جهّز سلتك وتبقى محفوظة.", "Checkout is closed for now. Your cart is kept."), () => [bot(t("احسب المجموع", "Work out a total"), "كم مجموع خزانة ونيسب"), bot(t("ساعدني أختار", "Help me choose"), "ساعدني أختار")]],
    ["activation", t("كود أو تفعيل", "Code"), "#a8741a", t("كودك محفوظ في حسابك حتى لو ضاعت الرسالة. وإن انكشف لغيرك فاستبدله من هنا فوراً.", "Your code is kept in your account. If someone else saw it, replace it now."), () => [go(t("أكوادي", "My codes"), "account.html#purchases"), bot(t("ضاع هاتفي أو كودي", "Lost phone or code"), "ضاع هاتفي")]],
    ["problem", t("مشكلة في نظام", "A problem"), "#8a2f4e", t("المساعد يفحص اتصالك والتطبيق وترخيصك في ثوانٍ، ويرفق النتيجة برسالتك.", "The assistant checks your connection, the app and your licence in seconds."), () => [bot(t("افحص المشكلة الآن", "Check it now"), "عندي مشكلة، التطبيق لا يعمل"), bot(t("هل الأنظمة تعمل؟", "Are the apps up?"), "هل الأنظمة تعمل الآن")]],
    ["business", t("مدرسة أو شركة", "School or company"), "#17624a", t("نجهّز عرضاً لعدة أجهزة وتدريباً على الاستخدام. اكتب العدد والنظام.", "We prepare an offer for several devices, with training."), () => []],
    ["other", t("أمر آخر", "Something else"), "#4b3f8f", t("اقتراح أو شكر أو طلب حذف بياناتك. اكتب ما تريد.", "A suggestion, thanks, or a deletion request."), () => []],
  ];
  const gates = $("gates"), kept = {};
  function choose(id, focus) {
    const [key, , color, note, actions] = DOORS.find((d) => d[0] === id) || DOORS[4], old = $("talkForm").querySelector("form"); if (old) { const [a, b] = old.querySelectorAll("input"); kept.name = a.value; kept.contact = b.value; }
    $("talkBox").hidden = false; $("talkBox").style.setProperty("--door", color); $("quick").replaceChildren(el("p", { text: note }), el("div", { class: "row" }, actions()));
    $("talkForm").replaceChildren(window.SarhContactForm({ topic: key, fixed: true, product: query.get("p") || "", keep: kept }));
    if (focus && innerWidth < 820) $("talkBox").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
  const asked = DOORS.some((d) => d[0] === query.get("topic")) ? query.get("topic") : query.get("p") ? "buy" : "";
  gates.append(...DOORS.map(([id, label, color]) => el("label", { class: "gate-door", style: { "--accent": color, "--glow": "#e9c877" } }, el("input", { type: "radio", name: "gate", value: id, checked: id === asked, onchange: () => choose(id, true) }), el("span", { class: "door" }, el("span", { class: "arch" }, el("span", { class: "leaf r" }), el("span", { class: "leaf l" })), el("span", { class: "sill" })), el("b", { text: label }))));
  if (asked) choose(asked); else choose("other");
  if (!asked) gates.querySelector('[value="other"]').checked = true;
})();
