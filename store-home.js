/* الصفحة الرئيسية: الرواق، والمستعرض، والباقة، والأسئلة. */
(() => {
  "use strict";
  const { el, t, money, src, base, nameOf, taglineOf, vars, priceNode } = window.SarhUI;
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

  /* الرواق */
  let drawn = "";
  function arcade() {
    if (drawn === C.items.map((item) => item.slug + C.waiting(item)).join()) return;
    const doors = C.items.filter((item) => item.kind === "app").slice(0, 6).map((item) => C.waiting(item)
      ? el("div", { class: "door shut", style: vars(item) }, el("span", { class: "arch" }, el("span", { class: "leaf r" }), el("span", { class: "leaf l" })), el("span", { class: "sill" }), el("b", { text: nameOf(item) }), el("small", { text: t("قريباً", "Coming soon") }))
      : el("a", { class: "door", href: base + C.pageOf(item), style: vars(item) },
        el("span", { class: "arch" }, el("img", { src: src(C.coverOf(item)), alt: "", width: 660, height: 1430 }), el("span", { class: "leaf r" }), el("span", { class: "leaf l" })), el("span", { class: "sill" }),
        el("b", { text: nameOf(item) }), el("small", { text: taglineOf(item) })));
    $("arcade").replaceChildren(...doors);
    doors.filter((door) => !door.classList.contains("shut")).forEach((door, i) => { if (drawn) door.classList.add("open"); else setTimeout(() => door.classList.add("open"), calm ? 0 : 350 + i * 190); });
    drawn = C.items.map((item) => item.slug + C.waiting(item)).join();
  }

  /* المستعرض */
  /* الطلب الواحد قد يقود إلى النظام نفسه من جهتين: الطالب والمعلم في كُرّاس */
  const WANTS = [["khizana", 0, "أين يذهب راتبي؟", "Where does my salary go?"], ["myschool", 0, "أستعد للامتحان الوزاري", "I am preparing for final exams"], ["mihwer", 0, "مهامي وعاداتي مبعثرة", "My tasks and habits are scattered"], ["myschool", 5, "درجات طلابي على الورق", "My students' grades are on paper"], ["dhura", 0, "أريد أن أتعلم ديني بترتيب", "I want to study Islam step by step"], ["rukhba", 0, "وتر ركبتي يؤلمني", "My patellar tendon hurts"]];
  let current = 0, asks = [], shotTimer = 0;
  function show(index, focus) {
    current = index; clearInterval(shotTimer); const { item, from } = asks[index];
    $("asks").querySelectorAll(".ask").forEach((node) => { const on = Number(node.dataset.i) === index; node.setAttribute("aria-selected", String(on)); node.tabIndex = on ? 0 : -1; if (on && focus) { node.focus(); node.scrollIntoView({ block: "nearest", inline: "center", behavior: calm ? "auto" : "smooth" }); } });
    const stage = $("stage"); for (const [k, v] of Object.entries(vars(item))) stage.style.setProperty(k, v);
    const images = item.shots.slice(from, from + 5).map((s, i) => el("img", { src: src(s.src), alt: `${nameOf(item)}: ${s.title}`, class: i ? "" : "on", loading: i ? "lazy" : "eager" }));
    stage.replaceChildren(el("div", {}, el("h3", { text: nameOf(item) }), el("p", { text: t(item.description, item.enTagline) }),
      el("ul", { class: "ticks" }, item.features.slice(0, 3).map((f) => el("li", { text: f.title }))), priceNode(item), item.notice && el("p", { class: "note", text: item.notice }),
      el("div", { class: "row" }, window.SarhCart.button(item, "btn light"), el("a", { class: "btn onnight", href: base + C.pageOf(item), text: t("التفاصيل", "Details") }))),
      el("div", { class: "phone" }, images));
    if (!calm && images.length > 1) { let i = 0; shotTimer = setInterval(() => { if (document.hidden) return; images[i].classList.remove("on"); i = (i + 1) % images.length; images[i].classList.add("on"); }, 3200); }
  }
  function finder() {
    asks = WANTS.map(([slug, from, ar, en]) => ({ item: C.get(slug), from, label: t(ar, en) })).filter((ask) => ask.item && !C.waiting(ask.item));
    C.items.filter((item) => item.kind === "app" && !item.builtin && !C.waiting(item)).slice(0, 4).forEach((item) => asks.push({ item, from: 0, label: taglineOf(item) || nameOf(item) }));
    if (!asks.length) return;
    $("asks").replaceChildren(...asks.map((ask, i) => el("button", { class: "ask", type: "button", role: "tab", "data-i": String(i), "aria-controls": "stage", text: ask.label, onclick: () => show(i) })));
    show(Math.min(current, asks.length - 1));
    $("asks").onkeydown = (event) => {
      const step = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: document.dir === "rtl" ? 1 : -1, ArrowRight: document.dir === "rtl" ? -1 : 1 }[event.key]; if (!step) return;
      event.preventDefault(); show((current + step + asks.length) % asks.length, true);
    };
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

  const GENERAL = [
    ["هل أدفع كل شهر؟", "لا. تدفع مرة واحدة لكل نظام، بلا اشتراك.", "Do I pay every month?", "No. One payment per app, no subscription."],
    ["متى يُفتح الشراء؟", "الشراء مغلق حالياً إلى أن يكتمل اعتماد بوابة الدفع. تستطيع تجهيز سلتك الآن وتبقى محفوظة على جهازك.", "When does checkout open?", "It is closed until the payment gateway is approved. You can prepare your cart now; it stays on your device."],
    ["كيف أفعّل النظام بعد الشراء؟", "يظهر كود يبدأ بـ SARH في حسابك. أدخله في خانة التفعيل فيرتبط الترخيص بك.", "How do I activate after buying?", "A code starting with SARH appears in your account. Enter it to attach the licence to you."],
    ["على كم جهاز يعمل الترخيص؟", "جهاز نشط واحد لكل نظام، ويمكن نقله إلى جهاز آخر بعد التحقق منك.", "How many devices?", "One active device per app, transferable after we verify you."],
    ["هل أشتري نظاماً واحداً فقط؟", "نعم، كل نظام يُشترى وحده.", "Can I buy one app?", "Yes, each app is sold on its own.", "والباقة أوفر لمن يحتاج أكثر من نظامين.", "The bundle is cheaper once you need more than two."],
    ["هل أستعيد المبلغ؟", "تقدّم الطلب من حسابك ويُراجع يدوياً. الشروط النهائية تُنشر قبل فتح الشراء.", "Can I get a refund?", "Request it from your account; it is reviewed manually. Final terms are published before checkout opens."],
  ];
  function faq(slug = "") {
    const list = slug ? C.get(slug).faq : GENERAL.map(([q, a, eq, ea, more, emore]) => ({ q: t(q, eq), a: t(a, ea) + (more && C.bundleOpen() ? ` ${t(more, emore)}` : "") }));
    $("faqPills").replaceChildren(...[["", t("الشراء والتفعيل", "Buying")], ...C.listed().filter((item) => item.faq?.length).map((item) => [item.slug, nameOf(item)])].map(([key, label]) => el("button", { class: "pill", type: "button", "aria-pressed": String(key === slug), text: label, onclick: () => faq(key) })));
    $("faqList").replaceChildren(...list.map((item, i) => el("details", { open: i === 0 }, el("summary", { text: item.q }), el("p", { text: item.a }))));
  }

  /* الرواق المصوّر: يُحمّل ويعمل مرة واحدة حين يصل إليه الزائر، واسم كل باب يضيء لحظة فتحه. */
  function walk() {
    const box = $("walk"); if (!box) return;
    const video = box.querySelector("video"), ctl = $("walkCtl"), STEP = 44 / 24, saver = navigator.connection?.saveData === true;
    const doors = ["khizana", "dhura", "mihwer", "myschool", "rukhba"].map((slug) => C.get(slug)).filter(Boolean).map((item) => C.waiting(item) ? el("span", { style: vars(item) }, el("b", { text: nameOf(item) }), el("small", { text: t("قريباً", "Coming soon") })) : el("a", { href: base + C.pageOf(item), style: vars(item) }, el("b", { text: nameOf(item) }), el("small", { text: taglineOf(item) })));
    $("walkDoors").replaceChildren(...doors);
    const label = () => { const [ar, en] = video.ended ? ["أعد المشهد", "Replay"] : video.paused ? ["تشغيل", "Play"] : ["إيقاف", "Pause"]; ctl.textContent = t(ar, en); };
    const light = () => { const at = video.ended || video.currentTime >= STEP * 5.2 ? -1 : Math.floor(video.currentTime / STEP); doors.forEach((d, i) => d.classList.toggle("on", i === at)); };
    const play = () => video.play().catch(() => {}); let asked = false;
    ["play", "pause", "ended"].forEach((name) => video.addEventListener(name, () => { label(); light(); })); video.addEventListener("timeupdate", light);
    ctl.addEventListener("click", () => { asked = true; if (video.paused) play(); else video.pause(); }); ctl.hidden = false; label();
    if (calm || saver) return;
    new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { if (!asked && !video.ended) play(); } else if (!video.paused) video.pause(); }, { threshold: 0.45 }).observe(box);
  }

  const all = () => { arcade(); finder(); shelf(); bundle(); faq(); };
  walk(); all();
  document.addEventListener("sarh:catalog", () => { all(); });

  /* إعلان يكتبه المالك من لوحة الإدارة */
  if (window.SarhStore?.isConfigured()) window.SarhStore.getPlatformPageSections("home").then((rows) => {
    const note = (rows || []).find((s) => s.section_key === "announcement" && s.visible !== false && s.title);
    if (note) document.querySelector("main").prepend(el("p", { class: "announce", role: "note" }, el("b", { text: note.title }), " ", note.body || ""));
  }).catch(() => {});
})();
