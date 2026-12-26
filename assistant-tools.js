/* عقل المساعد: بحث في معرفة الأنظمة، وفهم الأرقام والمدد، وأدوات يحسب بها ويقارن ويخطط.
   كله يعمل على جهاز الزائر بلا خدمة خارجية. الدوال الصافية هنا يختبرها assistant-brain.test.cjs، والبطاقات أسفلها. */
(() => {
  "use strict";
  const C = window.SarhCatalog, K = () => window.SarhKnowledge || {};
  const { norm, tokens, stem, near } = window.SarhWords;

  /* ---- البحث ---- */
  const SAME = ["اضيف اضف اسجل سجل ادخل اكتب", "احذف امسح الغي ازيل حذف مسح", "اعدل تعديل اغير تغيير غير", "نسخه احتياطيه باكب backup", "استرجع استعيد استرجاع استعاده ارجع", "تقرير كشف تقارير", "اطبع طباعه", "اصدر تصدير pdf اكسل excel", "تنبيه تذكير اشعار ذكرني", "مصروف صرف صرفت اصرف مصاريف", "راتب معاش دخل", "درجه درجات علامات", "غياب حضور دوام", "امتحان اختبار", "افهم شرح فهم", "هدف اهداف", "زكاه زكاتي", "دين ديون سلف", "قسط اقساط", "بطاقه كارت", "زوجتي زوجي عائله عائلتي", "وجع الم يوجع يوجعني", "حقنه ابره", "ملعب كره مباراه", "جديد جديده"]
    .map((g) => g.split(" ").map((w) => stem(norm(w))));
  const wide = (w) => { const group = SAME.find((g) => g.includes(w)); return group || [w]; };
  let docs = null, rare = null, from = null;
  function build() {
    if (docs && from === window.SarhKnowledge) return; from = window.SarhKnowledge; docs = []; const add = (app, section, title, text, more = "", link = "") => docs.push({ app, section, title, text, link, t: [...new Set(tokens(title))], x: [...new Set(tokens(more.split("؛")[0]))], k: [...new Set(tokens(`${more.split("؛")[1] || ""} ${section}`))], b: [...new Set(tokens(text))] });
    for (const [app, sections] of Object.entries(K())) for (const [section, rows] of Object.entries(sections)) for (const [title, text, more, link] of rows) add(app, section, title, text, more, link);
    for (const item of C.listed()) { for (const f of item.faq || []) add(item.slug, "أسئلة", f.q, f.a); for (const f of item.features || []) add(item.slug, "الميزات", f.title, f.text); }
    const seen = new Map(); for (const d of docs) for (const w of new Set([...d.t, ...d.x, ...d.k, ...d.b])) seen.set(w, (seen.get(w) || 0) + 1);
    rare = (w) => Math.log(1 + docs.length / (1 + (seen.get(w) || 0)));
  }
  const best = (word, list) => { let top = 0; for (const w of wide(word)) for (const x of list) { const n = near(w, x) * (w === word ? 1 : 0.85); if (n > top) top = n; if (top === 1) return 1; } return top; };
  const FILL = new Set(["كيف", "اين", "متي", "لماذا", "يوجد", "استطيع", "اقدر", "يمكن", "يمكنني", "يصير", "اسوي", "اعمل", "طريقه", "عن", "حول", "داخل", "تطبيق", "برنامج", "نظام", "موقع", "شنو", "عندي", "انني", "الان", "اعرف", "غلط", "يحتاج", "احتاج", "مال", "ويا", "اطلع", "اسم", "صرح"].map((w) => stem(norm(w))));
  function search(question, slug = "", limit = 1, lean = "") {
    build(); const own = new Set(C.items.flatMap((i) => tokens(`${i.name} ${i.slug} ${i.en || ""}`)));
    const words = [...new Set(tokens(question))].filter((w) => ![w, /^[بلوف]/.test(w) ? w.slice(1) : w].some((x) => own.has(x) || FILL.has(x))); if (!words.length) return limit === 1 ? null : [];
    const weight = words.map(rare), all = weight.reduce((a, b) => a + b, 0), out = [];
    for (const d of docs) {
      if (slug && d.app !== slug) continue; let s = 0, hit = 0;
      words.forEach((w, i) => { const v = Math.max(best(w, d.t), best(w, d.x), best(w, d.k) * 0.8, best(w, d.b) * 0.62); if (v >= 0.5) { s += v * weight[i]; hit += 1; } });
      if (!hit) continue; const title = Math.max(d.t.length ? d.t.filter((x) => words.some((w) => near(w, x) >= 0.8)).length / d.t.length : 0, words.filter((w) => d.x.includes(w)).length / words.length);
      out.push({ doc: d, score: s / all + title * 0.22 + (lean && d.app === lean ? 0.12 : 0), hits: hit, words: words.length });
    }
    out.sort((a, b) => b.score - a.score); return limit === 1 ? out[0] || null : out.slice(0, limit);
  }

  /* ---- أرقام ومدد بالعربية ---- */
  const ONES = { واحد: 1, واحده: 1, اثنين: 2, اثنان: 2, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7, ثمان: 8, ثمانيه: 8, ثماني: 8, تسع: 9, تسعه: 9, عشر: 10, عشره: 10, عشرين: 20, ثلاثين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, ثمانين: 80, تسعين: 90, ميه: 100, مايه: 100, ميتين: 200 };
  const plain = (q) => ` ${String(q).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/(\d)[,٬،](?=\d{3})/g, "$1").replace(/٫/g, ".").replace(/(\d)\.(\d)/g, "$1#$2").split(/\s+/).map((w) => norm(w.replace("#", "نقطه0نقطه")).replace("نقطه0نقطه", ".")).join(" ")} `;
  const numberAt = (w) => (/^\d+(\.\d+)?$/.test(w) ? Number(w) : ONES[w] ?? null);
  function amounts(question) {
    const words = plain(question).trim().split(" "), out = []; let i = 0;
    while (i < words.length) {
      let total = 0, found = false; const start = i;
      for (;;) {
        let w = words[i] || ""; if (found && /^و./.test(w)) w = w.slice(1); if (found && w === "و") { i += 1; w = words[i] || ""; }
        let n = numberAt(w), unit = words[i + 1] || "", step = 0;
        if (/^مليون(ين|ان)$/.test(w)) { n = 2; total += 2e6; step = 1; } else if (/^الف(ين|ان)$/.test(w)) { total += 2e3; step = 1; } else if (w === "مليون") { total += 1e6; step = 1; }
        else if (found && w === "نصف" || found && w === "نص") { total += total >= 1e6 ? 5e5 : 500; step = 1; } else if (found && w === "ربع") { total += total >= 1e6 ? 25e4 : 250; step = 1; }
        else if (n !== null && /^(مليون|ملايين)$/.test(unit)) { total += n * 1e6; step = 2; } else if (n !== null && /^(الف|الاف|الفا)$/.test(unit)) { total += n * 1e3; step = 2; }
        else if (n !== null && !found) { total = n; i += 1; found = true; break; }
        if (!step) break; found = true; i += step;
      }
      if (found) out.push({ value: total, unit: words[i] || "" }); if (i === start) i += 1;
    }
    return out;
  }
  const money = (question) => Math.max(0, ...amounts(question).filter((a) => !/^(يوم|ايام|شهر|اشهر|شهور|سنه|سنين|سنوات|اسبوع|اسابيع|ماده|مواد|درس|دروس|غرام|جهاز|اجهزه)/.test(a.unit)).map((a) => a.value));
  /* المدة بالأيام */
  function span(question) {
    const p = plain(question), U = [[/^(يوم|ايام)/, 1], [/^(اسبوع|اسابيع)/, 7], [/^(شهر|اشهر|شهور)/, 30], [/^(سنه|سنين|سنوات|عام)/, 365]];
    if (/ (شهرين|شهران) /.test(p)) return 60; if (/ (اسبوعين|اسبوعان) /.test(p)) return 14; if (/ (يومين|يومان) /.test(p)) return 2; if (/ (سنتين|سنتان|عامين) /.test(p)) return 730;
    for (const a of amounts(question)) { const u = U.find(([re]) => re.test(a.unit)); if (u && a.value > 0) return Math.round(a.value * u[1]); }
    const one = p.match(/ (?:خلال|بعد|في|ب|باقي|بقي) (يوم|اسبوع|شهر|سنه|عام) /); return one ? U.find(([re]) => re.test(one[1]))[1] : 0;
  }
  function named(question) {
    const p = ` ${norm(question)} `, out = [];
    for (const item of C.items) if ([item.name, item.en, item.slug].some((n) => n && new RegExp(` (?:و|ل|ب|ال|لل)?${norm(n)} `).test(p))) out.push(item);
    return out;
  }

  /* ---- أي أداة يطلبها السؤال؟ ---- */
  function detect(question) {
    const t = ` ${norm(question)} `, items = named(question), sum = money(question), days = span(question);
    if (/(انتحر|انتحار|اقتل نفسي|انهي حياتي|اوذي نفسي|ما اريد اعيش|لا اريد ان اعيش|لا اريد العيش|suicide|kill myself)/.test(t)) return { id: "care" };
    if (items.length >= 2 && /(فرق|قارن|مقارنه|افضل|احسن|ايهما|ايهم| ام | لو | vs |compare)/.test(t)) return { id: "compare", items: items.slice(0, 3) };
    if (items.length >= 2 && /(سعر|كم|بكم|بيش|شكد|شقد|مجموع|معا|سوي|احسب|price)/.test(t)) return { id: "total", items };
    if (/(احسب|كم) .*زكا|زكا.*(احسب|كم) /.test(t) && (sum >= 10000 || /(زكاتي|زكاه مالي|زكاه اموالي|احسب)/.test(t)) && !/نصاب/.test(t)) return { id: "zakat", sum };
    if (/(راتب|معاش|دخلي|دخل )/.test(t) && /(اقسم|تقسيم|اوزع|توزيع|ارتب|ميزانيه|خطه|كيف اصرف|ادير|نسبه)/.test(t)) return { id: "budget", sum };
    if (/(اجمع|ادخر|اوفر|اوصل|احتاج)/.test(t) && sum >= 10000) return { id: "goal", sum, days };
    if (/(امتحان|وزاري|اختبار|مراجعه|ادرس|دراسه| ماده | مواد )/.test(t) && (/(خطه|جدول|اقسم|ارتب|رتب|نظم|كيف ادرس|كيف استعد|وزع)/.test(t) || days) && !/(معلم|طلابي|كلف|سعر)/.test(t)) return { id: "study", days, subjects: Math.min(12, amounts(question).find((a) => /^(ماده|مواد)/.test(a.unit))?.value || 0) };
    if (/(الانظمه|التطبيقات|المنصه|السيرفر|الخادم|الموقع|صرح)/.test(t) && /(تعمل|شغال|واقع|متوقف|طافي|حاله|عطل|يستجيب)/.test(t) && !/(بدون|بلا|كيف|لماذا|طلب)/.test(t)) return { id: "health" };
    return null;
  }

  /* ---- الحساب ---- */
  const round = (n, to = 250) => Math.round(n / to) * to;
  const budget = (sum) => ({ need: round(sum * 0.5), want: round(sum * 0.3), save: round(sum) - round(sum * 0.5) - round(sum * 0.3) });
  const goal = (sum, days) => { const months = Math.max(1, days / 30); return { month: Math.ceil(sum / months / 250) * 250, week: Math.ceil((sum / Math.max(1, days / 7)) / 250) * 250, day: Math.ceil(sum / Math.max(1, days) / 250) * 250 }; };
  const zakat = (sum, gram) => { const floor = gram * 85; return { floor, due: sum >= floor && floor > 0 ? Math.round(sum * 0.025) : 0 }; };
  function study(days, subjects) {
    const review = Math.max(1, Math.round(days * 0.2)), learn = Math.max(0, days - review), n = subjects.length || 1, plan = []; let at = 1;
    subjects.forEach((name, i) => { const share = Math.floor(learn / n) + (i < learn % n ? 1 : 0); plan.push({ name, days: share, from: share ? at : 0, to: share ? at + share - 1 : 0 }); at += share; });
    return { learn, review, plan, tight: learn < n };
  }
  window.SarhBrain = Object.freeze({ search, detect, amounts, money, span, named, budget, goal, zakat, study });
  if (!window.SarhUI) return;

  /* ---- البطاقات ---- */
  const { el, t, money: iqd, nameOf, vars, src, base } = window.SarhUI;
  const num = (label, value, on, attrs = {}) => { const input = el("input", { class: "inp num", type: "text", inputMode: "numeric", value: value ? Number(value).toLocaleString("en-US") : "", "aria-label": label, oninput: () => { const n = Number(plain(input.value).replace(/[^\d.]/g, "")) || 0; on(n); }, onblur: () => { const n = Number(plain(input.value).replace(/[^\d.]/g, "")) || 0; if (n) input.value = n.toLocaleString("en-US"); }, ...attrs }); return el("label", { class: "field" }, el("span", { text: label }), input); };
  const line = (label, value, cls = "") => el("li", { class: cls }, el("span", { text: label }), el("b", { class: "num", text: value }));
  const card = (title, ...kids) => el("div", { class: "tool" }, el("h3", { text: title }), ...kids);
  const CARDS = {
    compare({ items }) {
      const rows = [[t("السعر", "Price"), (i) => i.buyable ? iqd(i.final) : C.waiting(i) ? t("قريباً", "Soon") : t("يُعلن لاحقاً", "To be announced")], [t("لأجل", "For"), (i) => i.tagline], [t("أول ما تفعله", "First step"), (i) => i.steps?.[1] || i.steps?.[0] || ""], [t("يناسب", "Suits"), (i) => i.audience?.[0] || ""], [t("يفتح الآن", "Opens now"), (i) => i.url ? t("نعم", "Yes") : t("بعد التفعيل", "After activation")]];
      return card(items.map(nameOf).join(t(" و", " and ")), el("div", { class: "cmp-wrap" }, el("table", { class: "cmp" }, el("thead", {}, el("tr", {}, el("td"), items.map((i) => el("th", { scope: "col", style: vars(i) }, C.waiting(i) ? el("i", { class: "lock" }) : el("img", { src: src(C.coverOf(i)), alt: "" }), nameOf(i))))), el("tbody", {}, rows.map(([label, get]) => el("tr", {}, el("th", { scope: "row", text: label }), items.map((i) => el("td", { text: get(i) || "" }))))))));
    },
    total({ items }) {
      const on = new Set(items.filter((i) => i.buyable).map((i) => i.slug)), out = el("ul", { class: "lines" }), add = el("button", { class: "btn sm", type: "button", text: t("أضف المحدد إلى السلة", "Add selected to cart"), onclick: () => { window.SarhCart.add(...on); window.SarhCart.open(); } });
      const draw = () => { const q = C.quote([...on]); add.disabled = !on.size; out.replaceChildren(line(t("المجموع", "Total"), iqd(q.subtotal), "sum"), ...(q.saving ? [line(t("توفّر", "You save"), iqd(q.saving))] : [])); };
      const list = C.items.filter((i) => i.buyable).map((i) => el("label", { class: "tick" }, el("input", { type: "checkbox", checked: on.has(i.slug), onchange: (e) => { e.target.checked ? on.add(i.slug) : on.delete(i.slug); draw(); } }), el("span", { text: nameOf(i) }), el("b", { class: "num", text: iqd(i.final) })));
      draw(); return card(t("احسب ما تحتاجه", "Work out your total"), el("div", { class: "ticks-in" }, list), out, add);
    },
    budget({ sum }) {
      let value = sum || 0; const bar = el("div", { class: "split3", "aria-hidden": "true" }, el("i"), el("i"), el("i")), out = el("ul", { class: "lines" });
      const draw = () => { const b = budget(value); out.replaceChildren(line(t("احتياجات: سكن وطعام وفواتير، 50%", "Needs, 50%"), iqd(b.need), "a"), line(t("رغبات: خروج وتسوق، 30%", "Wants, 30%"), iqd(b.want), "b"), line(t("ادخار وسداد ديون، 20%", "Savings and debt, 20%"), iqd(b.save), "c")); };
      draw(); return card(t("قسّم راتبك", "Split your salary"), num(t("راتبك الشهري", "Monthly salary"), value, (n) => { value = n; draw(); }), bar, out, el("small", { text: t("قاعدة عامة تبدأ منها، وعدّلها على ظروفك. في خِزانة تختارها فتتابع كل قسم وحده.", "A starting rule; adjust it to your life.") }));
    },
    goal({ sum, days }) {
      let value = sum, months = days ? Math.max(1, Math.round(days / 30)) : 12, exact = days || 360; const out = el("ul", { class: "lines" });
      const draw = () => { const g = goal(value, exact); out.replaceChildren(line(t("كل شهر", "Monthly"), iqd(g.month), "sum"), line(t("أو كل أسبوع", "Or weekly"), iqd(g.week)), line(t("أو كل يوم", "Or daily"), iqd(g.day))); };
      draw(); return card(t("طريقك إلى المبلغ", "Reach your amount"), el("div", { class: "pair" }, num(t("المبلغ", "Amount"), value, (n) => { value = n; draw(); }), num(t("خلال كم شهر", "Months"), months, (n) => { months = Math.max(1, n); exact = months * 30; draw(); })), out);
    },
    zakat({ sum }) {
      let value = sum || 0, gram = 0; const out = el("ul", { class: "lines" }), note = el("p", { class: "note" });
      const draw = () => { const z = zakat(value, gram); out.replaceChildren(...(gram ? [line(t("النصاب اليوم، قيمة 85 غراماً", "Nisab, 85 g of gold"), iqd(z.floor)), line(t("الواجب، 2.5%", "Due, 2.5%"), iqd(z.due), "sum")] : [])); note.textContent = !gram ? t("اكتب سعر غرام الذهب الخالص (عيار 24) اليوم، فالنصاب يتغير معه.", "Enter today's price of a gram of 24k gold.") : value < z.floor ? t("المبلغ أقل من نصاب الذهب، فلا زكاة فيه بهذا التقدير. ومن أهل العلم من يقدّر النقود بنصاب الفضة، وهو أقل.", "Below the gold nisab. Some scholars use the silver nisab, which is lower.") : t("بشرط أن يمر على المال حول قمري. هذا حساب لا فتوى، وراجع أهل العلم في حالتك.", "Provided a lunar year has passed. This is arithmetic, not a ruling."); };
      draw(); return card(t("احسب زكاة مالك", "Zakat on money"), el("div", { class: "pair" }, num(t("المبلغ", "Amount"), value, (n) => { value = n; draw(); }), num(t("سعر غرام الذهب", "Gold per gram"), 0, (n) => { gram = n; draw(); })), out, note, el("a", { class: "link", href: "https://dorar.net/feqhia/2153", target: "_blank", rel: "noopener noreferrer", text: t("المصدر: الدرر السنية", "Source: Dorar") }));
    },
    study({ days, subjects }) {
      let d = Math.min(365, days || 21), names = Array.from({ length: subjects || 4 }, (_, i) => t(`المادة ${i + 1}`, `Subject ${i + 1}`)); const out = el("ol", { class: "plan-days" });
      const when = (n) => new Date(Date.now() + (n - 1) * 864e5).toLocaleDateString(document.documentElement.lang === "en" ? "en-GB" : "ar-IQ-u-nu-latn", { day: "numeric", month: "long" });
      const draw = () => { const p = study(d, names); out.replaceChildren(...p.plan.map((x) => el("li", {}, el("b", { text: x.name }), el("span", { text: x.days ? `${x.days === 1 ? t("يوم واحد", "1 day") : x.days === 2 ? t("يومان", "2 days") : t(`${x.days} ${x.days < 11 ? "أيام" : "يوماً"}`, `${x.days} days`)}، ${x.from === x.to ? when(x.from) : t(`من ${when(x.from)} إلى ${when(x.to)}`, `${when(x.from)} to ${when(x.to)}`)}` : t("اجمعها مع مادة أخرى", "Pair with another subject") }))), el("li", { class: "sum" }, el("b", { text: t("مراجعة وأسئلة وزارية", "Review and past papers") }), el("span", { text: t(`آخر ${p.review === 1 ? "يوم" : p.review === 2 ? "يومين" : `${p.review} ${p.review < 11 ? "أيام" : "يوماً"}`}`, `Last ${p.review} days`) }))); };
      const box = el("input", { class: "inp", value: subjects ? names.join("، ") : "", placeholder: t("رياضيات، فيزياء، كيمياء، أحياء", "Maths, Physics, Chemistry"), "aria-label": t("المواد", "Subjects"), maxLength: 200, oninput: () => { names = box.value.split(/[،,\n]| و(?=\S{3})/).map((x) => x.trim()).filter(Boolean).slice(0, 12); if (!names.length) names = [t("المادة", "Subject")]; draw(); } });
      draw(); return card(t("خطتك حتى الامتحان", "Plan until the exam"), num(t("كم يوماً بقي؟", "Days left"), d, (n) => { d = Math.min(365, Math.max(2, Math.round(n) || 2)); draw(); }), el("label", { class: "field" }, el("span", { text: t("موادك، بينها فاصلة", "Subjects, separated by commas") }), box), out);
    },
    async health({ ui }) {
      const apps = C.items.filter((i) => i.url), plan = ui.plan([t("قاعدة بيانات صَرح", "Sarh database"), ...apps.map(nameOf)]); let down = 0;
      const db = await window.SarhStore.getStoreCatalog().then((r) => Array.isArray(r), () => false); db ? plan.tick() : (plan.fail(), down += 1);
      for (const i of apps) { const ok = await window.SarhStore.reach(i.url).catch(() => false); ok ? plan.tick() : (plan.fail(), down += 1); }
      ui.say(!navigator.onLine ? t("جهازك غير متصل بالإنترنت الآن.", "You are offline.") : down ? t("ما عليه علامة خطأ لم يستجب من جهازك. جرّب شبكة أخرى، وإن بقي فأبلغ الإدارة.", "Items marked failed did not respond from your device.") : t("كلها تستجيب من جهازك الآن.", "Everything responds from your device."));
    },
  };
  window.SarhTools = CARDS;
})();
