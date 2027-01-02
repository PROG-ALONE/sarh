/* الصفحة الرئيسية: الشعارات والتجربة الحية، والباقة، والأسئلة. */
(() => {
  "use strict";
  const { el, t, lang, icon, logo, money, src, base, nameOf, taglineOf, vars } = window.SarhUI;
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

  /* ماذا تريد؟ إجابة واحدة بسببها، ثم التجربة */
  const NEEDS = [
    ["راتبي يختفي قبل آخر الشهر", "My salary vanishes", "khizana", "تكتب المصروف بجملة، فترى أين ذهب الراتب وكم بقي حتى آخر الشهر.", "Type an expense as a sentence and see where the salary went and what is left."],
    ["أدير جمعية", "I run a savings circle", "khizana", "عقد وتوقيع لكل عضو، وقرعة للترتيب، ومن دفع ومن تأخر هذا الشهر.", "A signed contract per member, a draw for the order, and who has paid."],
    ["ابني لا يفهم الدرس", "My child is stuck", "myschool", "يد تكتب الدرس على السبورة وصوت يشرحه، ثم أسئلة قصيرة. وأنت تحدد المواد الظاهرة وعدد الألعاب.", "A hand writes the lesson while a voice explains it. You choose the subjects and how many games."],
    ["عندي امتحان وزاري", "I have a ministerial exam", "myschool", "خطة توزع المنهج على أيامك حتى الامتحان، وأسئلة السنوات السابقة مع حلها.", "A plan across your days until the exam, with past questions and solutions."],
    ["أسجّل درجات صفوفي", "I keep class grades", "myschool", "الدرجات والحضور والتقارير في مكان واحد، وورقة امتحان من بنك المنهج.", "Grades, attendance and reports in one place, plus exam papers from the question bank."],
    ["يومي مبعثر", "My day is scattered", "mihwer", "مهامك وعاداتك وجلسات تركيزك في شاشة يوم واحدة.", "Tasks, habits and focus sessions on one day screen."],
    ["ركبتي تؤلمني عند القفز", "My knee hurts when I jump", "rukhba", "برنامج متدرج للوتر الرضفي مع متابعة الألم. معلومات تعليمية لا تغني عن الطبيب.", "A graded patellar tendon programme with pain tracking. Educational; it does not replace a doctor."],
  ];
  const tryIt = (item) => { live.open(item, true); document.querySelector(".hero").scrollIntoView({ behavior: calm ? "auto" : "smooth" }); if (innerWidth < 900) setTimeout(() => $("live").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" }), 60); };
  let needAt = 2;
  function need() {
    const list = NEEDS.filter((n) => C.get(n[2])?.live); $("need").hidden = !list.length; if (!list.length) return; const at = Math.min(needAt, list.length - 1), [, , slug, why, whyEn] = list[at], item = C.get(slug);
    $("needPills").replaceChildren(...list.map(([ar, en], i) => el("button", { class: "pill", type: "button", "aria-pressed": String(i === at), text: t(ar, en), onclick: () => { needAt = i; need(); $("needPills").children[i].focus(); } })));
    $("needOut").replaceChildren(el("div", { class: "need-card", style: vars(item) }, logo(item, 64), el("div", {}, el("h3", { text: nameOf(item) }), el("p", { text: t(why, whyEn) }), el("div", { class: "row" }, el("button", { class: "btn light", type: "button", text: t("جرّبه الآن", "Try it now"), onclick: () => tryIt(item) }), el("a", { class: "btn onnight", href: base + C.pageOf(item), text: t("كل التفاصيل", "Full details") })))));
  }

  /* أبرز الشاشات، من لقطات كل نظام */
  const BEST = [
    ["myschool", "board", "wide", "يد تكتب وصوت يشرح", "A hand writes, a voice explains", "كل درس في كل صف، على سبورة ترى عليها الفكرة وهي تُبنى.", "Every lesson in every grade, built in front of you."],
    ["myschool", "voice", "", "تكلّم، فينفّذ", "Speak and it acts", "«افتح الرياضيات الدرس الثالث»، فيفتحه. ويجيب عن سؤالك بصوته.", "“Open maths, lesson three”, and it does."],
    ["khizana", "home", "", "كل مالك في نظرة", "All your money at a glance", "ما دخل وما خرج وما بقي، بالدينار أو بعملتك.", "What came in, what went out and what is left."],
    ["myschool", "battle", "", "التاريخ على خريطة حقيقية", "History on a real map", "من خارطة العالم إلى المكان نفسه، محطة بعد محطة.", "From the world map to the very place, stop by stop."],
    ["khizana", "jam", "", "الجمعية بلا خلاف", "Savings circles, settled", "من دفع، ومن يستلم هذا الشهر.", "Who paid, and whose turn it is."],
    ["mihwer", "today", "", "يوم واحد، شاشة واحدة", "One day, one screen", "مهامك وعاداتك ونسبة إنجازك.", "Tasks, habits and progress."],
    ["rukhba", "lab", "", "المس الركبة لتعرفها", "Touch the knee to learn it", "مجسم يشرح كل جزء ووظيفته.", "A 3D model explains every part."],
  ];
  function best() {
    const list = BEST.map((b) => [C.get(b[0]), b]).filter(([item]) => item?.live); $("best").hidden = list.length < 3;
    $("bento").replaceChildren(...list.map(([item, [, file, cls, ar, en, text, textEn]]) => { const shot = item.shots.find((s) => s.src.endsWith(`/${file}.webp`)); return shot && el("button", { class: `tile ${cls}`, type: "button", style: vars(item), onclick: () => tryIt(item) }, el("span", { class: "tile-say" }, el("small", { text: nameOf(item) }), el("b", { text: t(ar, en) }), el("span", { text: t(text, textEn) })), el("span", { class: "tile-pic" }, el("img", { src: src(shot.src), alt: "", loading: "lazy", width: 660, height: 1430 }))); }).filter(Boolean));
  }

  function compare() {
    const apps = C.items.filter((item) => item.kind === "app" && item.live); $("compare").hidden = apps.length < 2; if (apps.length < 2) return;
    const row = (label, cell) => el("tr", {}, el("th", { scope: "row", text: label }), apps.map((item) => el("td", { "data-app": nameOf(item) }, cell(item))));
    $("cmp").replaceChildren(el("table", {}, el("thead", {}, el("tr", {}, el("td", {}), apps.map((item) => el("th", { scope: "col" }, logo(item, 52), el("span", { text: nameOf(item) }))))), el("tbody", {},
      row(t("يفيدك في", "Helps you with"), (item) => taglineOf(item)),
      row(t("يناسب", "Made for"), (item) => lang === "en" ? "—" : item.audience[0] || "—"),
      row(t("التجربة", "Trial"), () => t("48 ساعة بكل المزايا", "48 hours, everything open")),
      row(t("الدفع", "Payment"), (item) => item.buyable ? window.SarhUI.priceNode(item) : "—"),
      row("", (item) => el("a", { class: "link", href: base + C.pageOf(item), text: t("التفاصيل", "Details") })))));
  }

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

  const all = () => { dock(); need(); best(); compare(); shelf(); bundle(); faq(); };
  all();
  document.addEventListener("sarh:catalog", () => { all(); });

  /* إعلان يكتبه المالك من لوحة الإدارة */
  if (window.SarhStore?.isConfigured()) window.SarhStore.getPlatformPageSections("home").then((rows) => {
    const note = (rows || []).find((s) => s.section_key === "announcement" && s.visible !== false && s.title);
    if (note) document.querySelector("main").prepend(el("p", { class: "announce", role: "note" }, el("b", { text: note.title }), " ", note.body || ""));
  }).catch(() => {});
})();
