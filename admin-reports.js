/* تقارير صَرح: ورقة مرئية لكل الأنظمة أو لنظام واحد، تُحفظ PDF. الأرقام كلها من القاعدة، وما لا رقم له يُقال إنه لم يصل. */
window.SarhReports = (kit) => {
  "use strict";
  const { el, S, n, money, coverOf, products, delta, svgEl, btn, head, vars, C, toast } = kit;
  const HUE = { khizana: "#17845c", dhura: "#d99a1c", myschool: "#3458c4", mihwer: "#c2559a", rukhba: "#2aa7cf" }, SPARE = ["#7a5cd0", "#b5562f", "#5b7f2a"];
  const hueOf = (slug, i = 0) => HUE[slug] || SPARE[i % SPARE.length], sum = (l) => l.reduce((a, v) => a + v, 0), pct = (a, b) => b ? Math.min(100, Math.round(a / b * 100)) : 0;
  const SPANS = [[7, "أسبوع", "تقرير أسبوعي"], [30, "شهر", "تقرير شهري"], [90, "3 أشهر", "تقرير ربع سنوي"], [365, "سنة", "تقرير سنوي"]];
  const PLATFORM = { ios: "iPhone وiPad", android: "Android", desktop: "حاسوب", other: "أخرى" };
  let span = 30;

  const long = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("ar-IQ-u-nu-latn", { day: "numeric", month: "long" }), full = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("ar-IQ-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
  const split = (series, key) => { const all = series.map((d) => Number(d[key]) || 0); return [all.slice(-span), span === 365 ? [] : all.slice(-2 * span, -span)]; };
  const change = (now, was) => span === 365 ? null : delta(now, was);

  /* ---- أشكال ---- */
  /* أيام المدة، أو أسابيعها حين تطول */
  function buckets(values, dates) {
    const size = span > 90 ? 14 : span > 30 ? 7 : 1, out = [];
    for (let i = values.length; i > 0; i -= size) { const a = Math.max(0, i - size); out.unshift([sum(values.slice(a, i)), dates[a]]); }
    return out;
  }
  function columns(values, dates, fmt = n) {
    const list = buckets(values, dates), top = Math.max(...list.map((b) => b[0]), 0), W = 240, H = 46, gap = list.length > 20 ? 2 : 4, w = (W - gap * (list.length - 1)) / list.length;
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "r-cols", preserveAspectRatio: "none", "aria-hidden": "true" });
    list.forEach(([v, d], i) => { const h = top ? Math.max(2, v / top * H) : 2, r = svgEl("rect", { x: i * (w + gap), y: H - h, width: w, height: h, rx: Math.min(2, w / 3), class: v && v === top ? "peak" : v ? "" : "nil" }); r.append(svgEl("title", {}, `${long(d)}: ${fmt(v)}`)); svg.append(r); });
    return svg;
  }
  function wave(values) {
    const W = 600, H = 120, top = Math.max(...values, 0); if (!top) return el("div", { class: "r-flat", "aria-hidden": "true" });
    const at = (v, i) => `${(i * W / Math.max(1, values.length - 1)).toFixed(1)},${(H - 4 - v / top * (H - 14)).toFixed(1)}`, line = values.map(at).join("L"), svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "r-wave", preserveAspectRatio: "none", "aria-hidden": "true" });
    svg.append(svgEl("path", { class: "a", d: `M${line}L${W},${H}L0,${H}Z` }), svgEl("path", { class: "l", d: `M${line}` })); return svg;
  }
  /* نصف قوس يمتلئ، بشكل باب صَرح */
  function gate(value, big, small) {
    const R = 74, len = Math.PI * R, svg = svgEl("svg", { viewBox: "0 0 180 100", class: "r-gate", role: "img", "aria-label": `${big} ${small}` }), d = `M16,92A${R},${R} 0 0 1 164,92`;
    svg.append(svgEl("path", { class: "t", d }), svgEl("path", { class: "v", d, "stroke-dasharray": `${(len * value / 100).toFixed(1)} 400`, visibility: value ? "visible" : "hidden" }));
    return el("div", { class: "r-gatebox" }, svg, el("b", { class: "num", text: big }), el("span", { text: small }));
  }
  function donut(rows) {
    const all = sum(rows.map((r) => r[1])), R = 40, len = 2 * Math.PI * R, svg = svgEl("svg", { viewBox: "0 0 110 110", class: "r-donut", "aria-hidden": "true" }); let at = 0;
    svg.append(svgEl("circle", { cx: 55, cy: 55, r: R, class: "t" }));
    rows.forEach(([, v, color]) => { const part = v / all * len, gap = rows.length > 1 ? 2.5 : 0; svg.append(svgEl("circle", { cx: 55, cy: 55, r: R, stroke: color, "stroke-dasharray": `${Math.max(1, part - gap)} ${len}`, "stroke-dashoffset": -at, transform: "rotate(-90 55 55)" })); at += part; });
    return el("div", { class: "r-share" }, svg, el("ul", {}, rows.map(([label, v, color]) => el("li", { style: { "--k": color } }, el("span", { text: label }), el("b", { class: "num", text: `${pct(v, all)}%` })))));
  }
  /* الرواق: باب لكل نظام، ارتفاعه حصته */
  function gallery(rows, fmt) {
    const top = Math.max(...rows.map((r) => r.v), 0), all = sum(rows.map((r) => r.v));
    return el("ol", { class: "r-gallery" }, rows.map((r) => el("li", { style: { "--k": r.color } }, el("small", { class: "num", text: all ? `${pct(r.v, all)}%` : "" }), el("i", { style: { height: `${top ? Math.max(9, r.v / top * 100) : 9}%` }, class: r.v ? "" : "nil" }), el("img", { src: r.img, alt: "" }), el("b", { text: r.name }), el("span", { class: "num", text: r.v ? fmt(r.v) : "لا شيء بعد" }))));
  }
  function steps(rows) { const top = Math.max(...rows.map((r) => r[1]), 1); return el("ol", { class: "r-steps" }, rows.map(([label, v], i) => el("li", {}, el("i", { style: { height: `${Math.max(7, v / top * 100)}%` }, class: v ? "" : "nil" }), el("b", { class: "num", text: n(v) }), el("span", { text: label }), el("small", { text: i && rows[i - 1][1] ? `${Math.round(v / rows[i - 1][1] * 100)}%` : "" })))); }
  /* أي أيام الأسبوع أنشط: متوسط كل يوم */
  function week(values, dates) {
    const names = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"], bag = names.map(() => []); values.forEach((v, i) => bag[new Date(`${dates[i]}T12:00:00`).getDay()].push(v));
    const mean = bag.map((l) => l.length ? sum(l) / l.length : 0), top = Math.max(...mean, 0);
    return el("ol", { class: "r-week" }, names.map((name, i) => el("li", { class: top && mean[i] === top ? "peak" : "", title: `${name}: ${mean[i].toFixed(1)} في المتوسط` }, el("i", { style: { height: `${top ? Math.max(8, mean[i] / top * 100) : 8}%` }, class: mean[i] ? "" : "nil" }), el("span", { text: name }))));
  }

  /* ---- بطاقات ---- */
  const card = (cls, title, ...body) => el("section", { class: `r-card ${cls}` }, title && el("h3", { text: title }), body);
  const stat = (title, value, now, was, dates, fmt) => card("w3 r-stat", title, el("b", { class: "num big", text: value }), change(now, was) || el("em", { class: "chg flat", text: "خلال السنة" }), columns(now, dates, fmt));
  const note = (tone, title, line) => el("section", { class: `r-card w4 r-note ${tone}` }, el("i", { "aria-hidden": "true" }), el("div", {}, el("small", { text: title }), el("b", { text: line })));
  const cover = (style, title, dates, big, bigLabel, chg, values, art, side) => el("section", { class: "r-card w8 r-cover", style }, el("div", { class: "r-top" }, art, el("div", {}, el("h2", { text: title }), el("p", { text: `${long(dates[0])} إلى ${full(dates[dates.length - 1])}` }))), el("div", { class: "r-hero" }, el("div", {}, el("span", { text: bigLabel }), el("b", { class: "num", text: big }), chg), side), wave(values));
  const sheet = (...cards) => el("article", { class: "sheet" }, cards, el("p", { class: "r-foot" }, el("span", { text: "صَرح" }), el("span", { text: `صدر ${new Date().toLocaleDateString("ar-IQ-u-nu-latn", { day: "numeric", month: "long", year: "numeric" })}` })));
  const bestDay = (values, dates) => { const top = Math.max(...values, 0); return top ? [dates[values.lastIndexOf(top)], top] : null; };

  /* ---- كل الأنظمة ---- */
  async function overall() {
    const [o, wide] = await Promise.all([S.adminOverview(span), span === 365 ? null : S.adminOverview(span * 2)]), x = o.totals, series = (wide || o).series, dates = series.slice(-span).map((d) => d.day);
    const [rev, revWas] = split(series, "revenue"), [ord, ordWas] = split(series, "orders"), [vis, visWas] = split(series, "visitors"), [act, actWas] = split(series, "active");
    const known = new Set(products().map((p) => p.slug)), apps = o.products.filter((p) => known.has(p.slug)), paid = Number(x.revenue_iqd) > 0, used = !paid && sum(apps.map((p) => Number(p.active_devices))) > 0;
    const measure = paid ? ["revenue_iqd", "الإيراد حسب النظام", money] : used ? ["active_devices", "الأجهزة النشطة حسب النظام", n] : ["views", "زوار صفحة كل نظام", n];
    const rows = apps.map((p, i) => ({ slug: p.slug, name: p.name, v: Number(p[measure[0]]) || 0, color: hueOf(p.slug, i), img: coverOf(products().find((c) => c.slug === p.slug) || p) })), lead = [...rows].sort((a, b) => b.v - a.v)[0], best = paid ? bestDay(rev, dates) : bestDay(vis, dates);
    const silent = apps.filter((p) => !Number(p.active_devices) && !Number(p.installs) && p.status === "published"), idle = apps.filter((p) => Number(p.views) >= 20 && !Number(p.sold) && p.status === "published").sort((a, b) => b.views - a.views)[0], rate = Number(x.visitors) ? Number(x.orders_paid) / Number(x.visitors) * 100 : 0;
    return sheet(
      cover({}, `${SPANS.find((s) => s[0] === span)[2]}، كل الأنظمة`, dates, money(x.revenue_iqd), "الإيراد", change(rev, revWas), paid ? rev : vis, el("img", { class: "r-logo", src: "assets/brand/arch.webp", alt: "" }), el("dl", {}, [["عملية بيع", n(x.orders_paid)], ["متوسط الطلب", x.orders_paid - (x.orders_free || 0) > 0 ? money(Math.round(x.revenue_iqd / (x.orders_paid - (x.orders_free || 0)))) : "لا يوجد"], ["ترخيص فعّال", n(x.licenses)]].map(([k, v]) => el("div", {}, el("dd", { class: "num", text: v }), el("dt", { text: k }))))),
      card("w4 r-mid", "من الزيارة إلى الشراء", gate(Math.min(100, rate), `${rate ? rate.toFixed(rate < 10 ? 1 : 0) : 0}%`, "من الزوار اشتروا")),
      stat("زوار الموقع", n(x.visitors), vis, visWas, dates), stat("مبيعات", n(x.orders_paid), ord, ordWas, dates), stat("أجهزة نشطة", n(x.active_devices), act, actWas, dates),
      card("w3 r-stat r-people", "الحسابات", el("b", { class: "num big", text: n(x.accounts) }), el("em", { class: `chg ${Number(x.accounts_new) ? "up" : "flat"}`, text: Number(x.accounts_new) ? `${n(x.accounts_new)} جديد` : "لا جديد" }), el("div", { class: "r-split", role: "img", "aria-label": `${n(x.accounts_new)} جديد من ${n(x.accounts)}` }, el("i", { style: { width: `${pct(x.accounts_new, x.accounts)}%` } }))),
      card("w8", measure[1], gallery(rows, measure[2])), card("w4", "أنشط أيام الأسبوع", week(vis, dates)),
      note("good", "الأقوى في هذه المدة", lead?.v ? `${lead.name}، ${measure[2](lead.v)}${paid ? "" : used ? " جهاز" : " زائر"}` : "لا فائز بعد"), note("", paid ? "أفضل يوم بيع" : "أفضل يوم زيارات", best ? `${long(best[0])}، ${paid ? money(best[1]) : `${n(best[1])} زائر`}` : "لا حركة بعد"),
      note("warn", "يحتاج انتباهك", silent.length ? silent.length > 2 ? `${n(silent.length)} أنظمة لا ترسل استخدامها` : `${silent.map((p) => p.name).join(" و")}: لا يصل استخدامه` : idle ? `${idle.name}: ${n(idle.views)} زائر بلا بيع` : "لا شيء"));
  }

  /* ---- نظام واحد ---- */
  async function single(p) {
    const [s, wide] = await Promise.all([S.adminAppStats(p.slug, span), span === 365 ? null : S.adminAppStats(p.slug, span * 2)]), series = (wide || s).series, dates = series.slice(-span).map((d) => d.day), revenue = Number(s.revenue_iqd), sold = Number(s.sold);
    const [act, actWas] = split(series, "active"), [vis, visWas] = split(series, "views"), [ins, insWas] = split(series, "installs"), before = wide ? Number(wide.revenue_iqd) - revenue : 0, installs = Number(s.installs), back = pct(s.active_7, installs), heard = installs || Number(s.active_30);
    const kinds = Object.entries(s.platforms || {}).map(([k, v]) => [PLATFORM[k] || k, Number(v)]).filter((r) => r[1]).sort((a, b) => b[1] - a[1]), shades = ["var(--k)", "color-mix(in srgb,var(--k) 62%,#fff)", "color-mix(in srgb,var(--k) 36%,#fff)", "#b9c1d6"], best = bestDay(sum(act) ? act : vis, dates), stars = Number(s.rating);
    const page = sheet(
      cover(vars({ accent: p.accent || "#24408e", glow: C.get(p.slug)?.glow || "#f2d79b" }), `${SPANS.find((q) => q[0] === span)[2]}، ${p.name}`, dates, money(revenue), "الإيراد", span === 365 ? null : delta([revenue], [before]), sum(act) ? act : vis, el("span", { class: "r-arch" }, el("img", { src: coverOf(p), alt: "" })), el("dl", {}, [["نسخة بيعت", n(sold)], ["ترخيص فعّال", n(s.licenses)], ["كود جاهز", n(s.codes_ready)]].map(([k, v]) => el("div", {}, el("dd", { class: "num", text: v }), el("dt", { text: k }))))),
      card("w4 r-mid", "عادوا إليه هذا الأسبوع", heard ? gate(back, `${back}%`, `${n(s.active_7)} من ${n(installs)} جهاز`) : gate(0, "؟", "لا يصل استخدامه بعد")),
      stat("زوار صفحته", n(s.page_visitors), vis, visWas, dates), stat("تثبيتات جديدة", n(s.installs_period), ins, insWas, dates), stat(span < 30 ? "نشطون هذا الأسبوع" : "نشطون آخر 30 يوماً", n(span < 30 ? s.active_7 : s.active_30), act, actWas, dates),
      card("w3 r-stat", "التقييم", el("b", { class: "num big", text: stars ? stars.toFixed(1) : "بلا" }), el("em", { class: "chg flat", text: Number(s.reviews) ? `من ${n(s.reviews)} تقييم` : "لم يُقيّم بعد" }), el("div", { class: "r-stars", role: "img", "aria-label": `${stars} من 5` }, [1, 2, 3, 4, 5].map((i) => el("i", { style: { "--f": `${Math.max(0, Math.min(1, stars - i + 1)) * 100}%` } })))),
      card("w5", "رحلته في هذه المدة", steps([["زار صفحته", Number(s.page_visitors)], ["ثبّته", Number(s.installs_period)], ["اشتراه", sold]])), card("w3 r-dev", "الأجهزة", kinds.length ? donut(kinds.map((r, i) => [...r, shades[Math.min(i, 3)]])) : el("p", { class: "r-none", text: "لم يصل نوع أي جهاز بعد" })), card("w4", "أنشط أيام الأسبوع", week(sum(act) ? act : vis, dates)),
      note("good", sum(act) ? "أكثر يوم استخداماً" : "أكثر يوم زيارة", best ? `${long(best[0])}، ${n(best[1])} ${sum(act) ? "جهاز" : "زائر"}` : "لا حركة بعد"), note("", "التجارب المجانية", Number(s.trials) ? `${n(s.trials)} منذ البداية، ${n(s.trials_active)} الآن` : "لم يجرّبه أحد بعد"),
      note("warn", "يحتاج انتباهك", !heard && p.status === "published" ? "التطبيق لا يرسل استخدامه إلى صَرح" : !p.app_url && p.kind !== "book" && p.status === "published" && !C.get(p.slug)?.url ? "بلا رابط دخول" : Number(s.page_visitors) >= 20 && !sold && p.status === "published" ? `${n(s.page_visitors)} زائر بلا بيع` : "لا شيء"));
    page.style.setProperty("--k", hueOf(p.slug)); return page;
  }

  /* ---- PDF ---- */
  function print(name) {
    const title = document.title, theme = document.documentElement.dataset.theme; document.title = `تقرير ${name} ${new Date().toISOString().slice(0, 10)}`; document.documentElement.dataset.theme = "light"; document.body.classList.add("printing");
    let over = false; const back = () => { if (over) return; over = true; document.title = title; document.documentElement.dataset.theme = theme; document.body.classList.remove("printing"); };
    addEventListener("afterprint", back, { once: true }); window.print(); setTimeout(back, 60000);
  }
  const ready = (box) => Promise.all([document.fonts?.ready, ...[...box.querySelectorAll("img")].map((i) => i.decode?.().catch(() => {}))]);

  return async function page(arg, render) {
    const list = products(), p = list.find((x) => x.slug === arg) || null, box = el("div", { class: "sheets" }); box.append(p ? await single(p) : await overall());
    const chip = (slug, text, img) => el("a", { href: `#reports/${slug}`, "aria-current": (p?.slug || "all") === slug ? "true" : null }, img && el("img", { src: img, alt: "" }), text);
    const save = btn("احفظ PDF", async () => { await ready(box); print(p ? p.name : "صَرح"); });
    const every = !p && btn("PDF بصفحة لكل نظام", async (e) => { const b = e.currentTarget; b.disabled = true; try { const more = await Promise.all(list.map(single)); box.replaceChildren(box.firstElementChild, ...more); await ready(box); print("صَرح الكامل"); } catch (error) { console.error(error); toast("تعذّر جمع الصفحات. أعد المحاولة."); } finally { b.disabled = false; } }, "btn line sm");
    return [head("التقارير", "اختر النظام والمدة، ثم احفظ الورقة أو أرسلها.", save, every),
      el("nav", { class: "r-pick", "aria-label": "النظام" }, chip("all", "كل الأنظمة", "assets/brand/arch.webp"), list.map((x) => chip(x.slug, x.name, coverOf(x)))),
      el("div", { class: "segs r-span", role: "group", "aria-label": "المدة" }, SPANS.map(([d, text]) => el("button", { type: "button", text, "aria-pressed": String(span === d), onclick: () => { span = d; render(); } }))), box];
  };
};
