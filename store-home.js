/* الصفحة الرئيسية: الشعارات والتجربة الحية، والباقة، والأسئلة. */
(() => {
  "use strict";
  const { el, t, icon, logo, money, src, base, nameOf, taglineOf, vars } = window.SarhUI;
  const C = window.SarhCatalog, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (id) => document.getElementById(id);

  /* سماء الغسق: نجوم الشعار الرباعية */
  const sky = $("sky"), g = sky.getContext("2d");
  let stars = [], raf = 0;
  function drawSky(now = 0) {
    const w = sky.width, h = sky.height; g.clearRect(0, 0, w, h);
    for (const s of stars) {
      const a = s.a * (calm ? 1 : 0.62 + 0.38 * Math.sin(now / s.v + s.p)), r = s.r;
      g.globalAlpha = a; g.fillStyle = s.gold ? "#e6c679" : "#dfe7ff"; g.beginPath();
      if (s.gold) { g.moveTo(s.x, s.y - r * 4); g.quadraticCurveTo(s.x, s.y, s.x + r * 3, s.y); g.quadraticCurveTo(s.x, s.y, s.x, s.y + r * 4); g.quadraticCurveTo(s.x, s.y, s.x - r * 3, s.y); g.quadraticCurveTo(s.x, s.y, s.x, s.y - r * 4); }
      else g.arc(s.x, s.y, r, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    if (!calm && !document.hidden) raf = requestAnimationFrame(drawSky);
  }
  function sizeSky() {
    const d = Math.min(devicePixelRatio || 1, 2); sky.width = sky.clientWidth * d; sky.height = sky.clientHeight * d;
    const n = Math.round(sky.clientWidth / 11);
    stars = Array.from({ length: n }, (_, i) => { const y = Math.random() ** 1.7; return { x: Math.random() * sky.width, y: y * sky.height * 0.8, r: (0.5 + Math.random() * 0.9) * d * (i % 14 ? 1 : 1.7), a: (1 - y) * 0.85, v: 700 + Math.random() * 1600, p: Math.random() * 6, gold: i % 14 === 0 }; });
    cancelAnimationFrame(raf); drawSky();
  }
  new ResizeObserver(sizeSky).observe(sky);
  new IntersectionObserver(([entry]) => { cancelAnimationFrame(raf); if (entry.isIntersecting && !calm) raf = requestAnimationFrame(drawSky); }).observe(sky);

  /* الشعارات، والتجربة الحية */
  const live = window.SarhLive.mount($("live"), { onApp: (item) => { paint(item); document.querySelectorAll("#dock button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.slug === item.slug))); } }), paint = window.SarhLive.panel($("livePanel"), live);
  let drawn = "";
  function dock() {
    const apps = C.items.filter((item) => item.kind === "app"), key = apps.map((i) => i.slug + !!i.live + i.final + i.buyable).join(); if (key === drawn) return;
    apps.sort((a, b) => !!b.live - !!a.live);
    $("dock").replaceChildren(...apps.map((item) => item.live
      ? el("button", { type: "button", "data-slug": item.slug, "aria-pressed": "false", onclick: () => { live.open(item, true); if (innerWidth < 900) $("live").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" }); } }, logo(item, 72), el("b", { text: nameOf(item) }))
      : C.waiting(item) ? el("span", { class: "soon" }, logo(item, 72), el("b", { text: nameOf(item) }), el("small", { text: t("قريباً", "Soon") })) : el("a", { href: base + C.pageOf(item) }, logo(item, 72), el("b", { text: nameOf(item) }))));
    const first = live.app && C.get(live.app.slug) || apps.find((i) => i.live); if (!drawn && first) live.open(first); else if (first) { paint(first); document.querySelector(`#dock [data-slug="${first.slug}"]`)?.setAttribute("aria-pressed", "true"); }
    drawn = key;
  }

  function shelf() {
    const extra = C.listed().filter((item) => item.kind === "book" || !item.builtin);
    $("moreBlock").hidden = !extra.length;
    $("shelf").replaceChildren(...extra.map((item) => el("a", { class: "item", href: base + C.pageOf(item), style: vars(item) }, el("span", { class: "pic" }, el("img", { src: src(C.coverOf(item)), alt: "", loading: "lazy" })), el("b", { text: nameOf(item) }), el("small", { text: item.author || taglineOf(item) }), item.price && el("span", { class: "num", text: money(item.final) }))));
  }

  function bundle() {
    const parts = C.items.filter((item) => item.bundle && item.buyable), list = parts.reduce((sum, item) => sum + item.price, 0);
    $("sum").replaceChildren(...parts.map((item) => el("li", {}, el("span", { text: nameOf(item) }), el("span", { class: "num", text: money(item.price) }))),
      el("li", { class: "tot" }, el("span", { text: t("مجموعها منفردة", "Bought separately") }), el("s", { class: "num", text: money(list) })));
    $("bundlePrice").textContent = money(C.bundle.final);
    $("bundleSave").textContent = t(`توفّر ${money(list - C.bundle.final)}`, `You save ${money(list - C.bundle.final)}`);
    $("bundle").hidden = !C.bundleOpen();
    const [ar, en] = C.bundleOpen() ? ["أضف نظاماً واحداً أو الباقة كاملة إلى سلتك.", "Add one app or the full bundle to your cart."] : ["أضف ما تحتاجه إلى سلتك، نظاماً واحداً أو أكثر.", "Add what you need to your cart, one app or more."];
    $("howPick").textContent = t(ar, en);
  }
  $("takeBundle").addEventListener("click", () => window.SarhCart.addBundle());

  const TOPICS = [
    ["الشراء والدفع", "Buying", [
      ["هل أدفع كل شهر؟", "لا. تدفع مرة واحدة لكل نظام، بلا اشتراك. الاستثناء الوحيد ميزة تطلبها أنت وتحتاج خدمة مدفوعة من غيرنا، ونخبرك بتكلفتها قبل تشغيلها.", "Do I pay every month?", "No. One payment per app. The only exception is an optional feature you request that needs a paid outside service; you see its cost before it starts."],
      ["متى يُفتح الشراء؟", "الشراء مغلق إلى أن تعتمد «ويل» حسابنا. جهّز سلتك الآن وتبقى محفوظة على جهازك.", "When does checkout open?", "Once Wayl approves our account. You can prepare your cart now; it stays on your device."],
      ["من يستلم بطاقتي؟", "لا نحن. تكتب بطاقتك في صفحة «ويل»، ولا يصلنا منها رقم. يصلنا خبر الدفع ورقم الطلب فقط.", "Who sees my card?", "Not us. You type it on Wayl’s page. We only receive the payment result and order number."],
      ["هل أستعيد المبلغ؟", "تقدّم الطلب من حسابك ويُراجع يدوياً. الشروط النهائية تُنشر قبل فتح الشراء.", "Can I get a refund?", "Request it from your account; it is reviewed manually. Final terms are published before checkout opens."],
      ["هل أشتري نظاماً واحداً فقط؟", "نعم، كل نظام يُشترى وحده.", "Can I buy one app?", "Yes, each app is sold on its own."],
    ]],
    ["التجربة والتفعيل", "Trial", [
      ["كم مدة التجربة؟", "48 ساعة من أول دخول إلى التطبيق، بكل مميزاته.", "How long is the trial?", "48 hours from your first sign-in, with everything open."],
      ["ماذا يحدث لبياناتي بعد انتهائها؟", "تبقى في حسابك. يطلب التطبيق رمز التفعيل، وحين تكتبه يفتح على ما تركته.", "What happens to my data after it ends?", "It stays in your account. The app asks for a code, then opens where you left off."],
      ["أين أكتب الرمز؟", "داخل التطبيق نفسه، أو في حسابك هنا. الاثنان يفتحان الشيء نفسه إذا كان البريد واحداً.", "Where do I enter the code?", "Inside the app or in your account here. Both work when the email is the same."],
      ["على كم جهاز يعمل؟", "جهاز نشط واحد لكل نظام، ويُنقل إلى جهاز آخر بعد التحقق منك.", "How many devices?", "One active device per app, transferable after we verify you."],
    ]],
    ["حسابك وبياناتك", "Your data", [
      ["كيف أدخل؟", "ببريدك ورمز يصلك عليه، أو بحساب Google. لا كلمة مرور تحفظها.", "How do I sign in?", "With your email and a code, or Google. No password."],
      ["هل ترون ما أكتبه في التطبيق؟", "لوحتنا تعرض عدد المستخدمين والدقائق ونوع الجهاز، لا مالك ولا درجاتك ولا مهامك.", "Do you see what I write?", "Our dashboard shows counts, minutes and device type, never your money, grades or tasks."],
      ["كيف أحذف حسابي؟", "من «الإعدادات» في حسابك تطلب الحذف. تراجعه الإدارة ثم تنفذه، ولا يعود بعدها.", "How do I delete my account?", "Ask from Settings in your account. We review it, then delete it for good."],
    ]],
  ];
  const card = el("dialog", { class: "qa", "aria-labelledby": "qaT", onclick: (e) => { if (e.target === card) card.close(); } }); document.body.append(card);
  const answer = (q, a) => { card.replaceChildren(el("button", { class: "ib", type: "button", "aria-label": t("إغلاق", "Close"), onclick: () => card.close() }, icon("close")), el("h3", { id: "qaT", text: q }), el("p", { text: a }), el("button", { class: "link", type: "button", "data-bot-open": "", text: t("عندي سؤال آخر", "I have another question"), onclick: () => card.close() })); card.showModal(); };
  function faq(key = 0) {
    const apps = C.listed().filter((item) => item.faq?.length), groups = [...TOPICS.map(([ar, en, list]) => [t(ar, en), list.map(([q, a, eq, ea]) => [t(q, eq), t(a, ea)])]), ...apps.map((item) => [nameOf(item), item.faq.map((f) => [f.q, f.a])])];
    $("faqPills").replaceChildren(...groups.map(([label], i) => el("button", { class: "pill", type: "button", "aria-pressed": String(i === key), text: label, onclick: () => faq(i) })));
    $("faqList").replaceChildren(...groups[key][1].map(([q, a]) => el("button", { type: "button", "aria-haspopup": "dialog", text: q, onclick: () => answer(q, a) })));
  }

  const all = () => { dock(); shelf(); bundle(); faq(); };
  all();
  document.addEventListener("sarh:catalog", () => { all(); });

  /* إعلان يكتبه المالك من لوحة الإدارة */
  if (window.SarhStore?.isConfigured()) window.SarhStore.getPlatformPageSections("home").then((rows) => {
    const note = (rows || []).find((s) => s.section_key === "announcement" && s.visible !== false && s.title);
    if (note) document.querySelector("main").prepend(el("p", { class: "announce", role: "note" }, el("b", { text: note.title }), " ", note.body || ""));
  }).catch(() => {});
})();
