/* لوحة إدارة صَرح: نظرة عامة، وصفحة لكل نظام، والأكواد والخصومات والطلبات والرسائل والمحتوى. */
(() => {
  "use strict";
  const { el, icon, money, toast, vars, src } = window.SarhUI, C = window.SarhCatalog, demo = !!window.SarhDemoStore, S = window.SarhDemoStore || window.SarhStore;
  const $ = (id) => document.getElementById(id), side = $("side"), view = $("view"), dialog = $("dialog"), status = $("status");
  const n = (v) => Number(v || 0).toLocaleString("en-US"), day = (v) => v ? new Date(v).toLocaleDateString("ar-IQ-u-nu-latn", { day: "numeric", month: "short", year: "numeric" }) : "", moment = (v) => v ? new Date(v).toLocaleString("ar-IQ-u-nu-latn", { dateStyle: "medium", timeStyle: "short" }) : "";
  const iso = (v) => { if (!v) return null; const d = new Date(v); if (Number.isNaN(d.getTime())) throw new Error("التاريخ غير صالح."); return d.toISOString(); };
  const local = (v) => { if (!v) return ""; const d = new Date(v); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  let catalog = [], days = 30, turn = 0, badges = {}, tabNow = "", tabFor = "";

  const nameOf = (slug) => slug === "bundle" ? "الباقة الكاملة" : catalog.find((p) => p.slug === slug)?.name || C.get(slug)?.name || slug || "عام";
  const coverOf = (p) => src((C.safeUrl(p.image_url) || "") || (C.get(p.slug) ? C.coverOf(C.get(p.slug)) : "assets/brand/arch.webp"));
  const products = () => catalog.filter((p) => p.slug !== "bundle" && p.active !== false);
  const tag = (kind, text) => el("span", { class: `tag2 ${kind}`, text });
  const btn = (text, onclick, cls = "btn sm") => el("button", { type: "button", class: cls, text, onclick });
  const head = (title, sub, ...tools) => el("div", { class: "h" }, el("div", {}, el("h1", { text: title }), sub && el("p", { text: sub })), el("div", { class: "row", style: { "margin-top": "0" } }, tools));
  const panel = (title, tools, ...body) => el("section", { class: "panel" }, el("header", {}, el("h2", { text: title }), tools), body);
  const none = (text) => el("p", { class: "none", text });
  const table = (cols, rows, empty) => rows.length ? el("div", { class: "tw" }, el("table", {}, el("thead", {}, el("tr", {}, cols.map((c) => el("th", { scope: "col", text: c })))), el("tbody", {}, rows))) : none(empty);
  const td = (value, cls) => el("td", { class: cls }, value instanceof Node ? value : String(value ?? ""));
  const field = (label, input, hint) => el("label", { class: "field" }, el("span", { text: label }), input, hint && el("small", { text: hint }));
  const input = (name, props = {}) => el("input", { name, ...props });
  const select = (name, options, value) => { const node = el("select", { name }, options.map(([v, text]) => el("option", { value: v, text }))); if (value != null) node.value = value; return node; };
  const say = (error, fallback = "تعذّر تنفيذ الطلب.") => { console.error(error); const m = String(error?.message || ""); return /[\u0600-\u06FF]/.test(m) ? m : fallback; };
  async function run(button, task) { button.disabled = true; try { return await task(); } catch (error) { toast(say(error)); } finally { button.disabled = false; } }

  /* ---- نافذة ونماذج ---- */
  function open(title, body) {
    dialog.replaceChildren(el("header", {}, el("h2", { id: "dialogTitle", text: title }), el("button", { class: "ib", type: "button", "aria-label": "إغلاق", onclick: () => dialog.close() }, icon("close"))), body);
    if (!dialog.open) dialog.showModal(); dialog.scrollTop = 0;
  }
  function form(title, parts, label, submit) {
    const note = el("p", { class: "say", role: "alert" }), go = el("button", { class: "btn", type: "submit", text: label });
    const node = el("form", { class: "form", onsubmit: async (event) => {
      event.preventDefault(); go.disabled = true; note.textContent = "";
      try { await submit(new FormData(node), node); } catch (error) { note.textContent = say(error, "تعذّر الحفظ."); note.dataset.state = "error"; } finally { go.disabled = false; }
    } }, parts, note, el("div", { class: "row", style: { "margin-top": "0" } }, go, btn("إلغاء", () => dialog.close(), "btn line")));
    open(title, node); return node;
  }
  function confirmBox(title, text, label, task) {
    const go = btn(label, () => run(go, async () => { await task(); dialog.close(); }), "btn");
    open(title, el("div", { class: "form" }, el("p", { text }), el("div", { class: "row", style: { "margin-top": "0" } }, go, btn("إلغاء", () => dialog.close(), "btn line"))));
  }
  const done = async (message) => { dialog.close(); toast(message); await render(); };

  /* ---- رسوم ---- */
  function lineChart(series, options) {
    const box = el("div", {}), segs = el("div", { class: "segs", role: "group", "aria-label": "المقياس" });
    const draw = (key, label, fmt = n) => {
      const W = Math.min(760, Math.max(300, innerWidth - 90)), H = 240, L = 50, B = 26, T = 12, values = series.map((d) => Number(d[key]) || 0), peak = Math.max(...values, 0);
      const step = (() => { const raw = Math.max(peak, 4) / 4, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw && (p > 1 || Number.isInteger(s))) || 10 * p; })(), max = step * 4;
      const x = (i) => L + (i * (W - L - 10)) / Math.max(1, values.length - 1), y = (v) => T + (1 - v / max) * (H - T - B), NS = "http://www.w3.org/2000/svg";
      const s = (tagName, attrs, text) => { const e = document.createElementNS(NS, tagName); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
      const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${label} خلال ${series.length} يوماً، أعلى قيمة ${fmt(peak)}` });
      for (let i = 0; i <= 4; i++) { const v = step * i; svg.append(s("line", { class: "grid", x1: L, x2: W - 10, y1: y(v), y2: y(v) }), s("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, v >= 1e6 ? `${v / 1e6}M` : v >= 1e4 ? `${v / 1e3}K` : n(v))); }
      const every = Math.ceil(series.length / 6);
      series.forEach((d, i) => { if (i % every === 0) svg.append(s("text", { x: x(i), y: H - 4, "text-anchor": "middle" }, `${Number(d.day.slice(8))}/${Number(d.day.slice(5, 7))}`)); });
      const path = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
      svg.append(s("path", { class: "ar", d: `${path}L${x(values.length - 1)},${y(0)}L${x(0)},${y(0)}Z` }), s("path", { class: "ln", d: path }));
      const cross = s("line", { class: "cross", y1: T, y2: y(0), visibility: "hidden" }), dot = s("circle", { class: "dot", r: 5, visibility: "hidden" }), tip = el("div", { class: "tip", hidden: true }); svg.append(cross, dot);
      const at = (i) => { cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(values[i])); [cross, dot].forEach((e) => e.setAttribute("visibility", "visible")); tip.hidden = false; tip.replaceChildren(el("b", { class: "num", text: fmt(values[i]) }), day(series[i].day)); tip.style.left = `${Math.min(90, Math.max(12, (x(i) / W) * 100))}%`; };
      const chart = el("div", { class: "chart", onpointermove: (e) => { const r = svg.getBoundingClientRect(); at(Math.max(0, Math.min(values.length - 1, Math.round((((e.clientX - r.left) / r.width) * W - L) / ((W - L - 10) / Math.max(1, values.length - 1)))))); }, onpointerleave: () => { tip.hidden = true; [cross, dot].forEach((e) => e.setAttribute("visibility", "hidden")); } }, svg, tip);
      box.replaceChildren(peak ? chart : none("لا توجد بيانات في هذه المدة بعد."), peak ? el("details", {}, el("summary", { class: "sub", text: "عرض كجدول" }), table(["اليوم", label], series.map((d, i) => el("tr", {}, td(day(d.day)), td(fmt(values[i]), "n"))).reverse(), "")) : "");
      segs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.key === key)));
    };
    options.forEach(([key, label, fmt]) => segs.append(el("button", { type: "button", "data-key": key, text: label, onclick: () => draw(key, label, fmt) }))); draw(...options[0]);
    return [segs, box];
  }
  function bars(rows, fmt = n) { const max = Math.max(...rows.map((r) => r[1]), 1); return el("div", { class: "bars" }, rows.map(([label, v]) => el("div", { class: "bar", title: `${label}: ${fmt(v)}` }, el("span", { text: label }), el("span", {}, el("i", { style: { width: `${(v / max) * 100}%` } })), el("span", { class: "num", text: fmt(v) })))); }
  const kpis = (list) => el("div", { class: "kpis", style: { "--n": String(list.length === 8 ? 4 : list.length) } }, list.map(([label, value, sub]) => el("div", { class: "kpi" }, el("b", { class: "num", text: value }), el("span", { text: label }), sub && el("small", { text: sub }))));
  const period = () => el("div", { class: "segs", role: "group", "aria-label": "المدة" }, [[7, "7 أيام"], [30, "30 يوماً"], [90, "90 يوماً"]].map(([d, text]) => el("button", { type: "button", text, "aria-pressed": String(days === d), onclick: () => { days = d; render(); } })));

  /* ---- أكواد التفعيل ---- */
  const CODE = { ready: ["ok", "جاهز"], used: ["info", "مستخدم"], expired: ["warn", "منتهٍ"], disabled: ["bad", "معطّل"] };
  const slugOptions = (bundle = true) => [...products().map((p) => [p.slug, p.name]), ...(bundle ? [["bundle", "الباقة الكاملة"]] : [])];
  function generate(slug) {
    form("توليد أكواد تفعيل", [
      el("div", { class: "g2" }, field("النظام", select("product", slugOptions(), slug || products()[0]?.slug)), field("عدد الأكواد", input("count", { type: "number", min: 1, max: 200, value: 10, required: true }), "حتى 200 في المرة")),
      el("div", { class: "g2" }, field("مرات استخدام كل كود", input("uses", { type: "number", min: 1, max: 1000, value: 1, required: true })), field("ينتهي في (اختياري)", input("expires", { type: "datetime-local" }))),
      el("div", { class: "g2" }, field("النوع", select("kind", [["sale", "بيع"], ["gift", "هدية"]])), field("ملاحظة لك", input("note", { maxLength: 120, placeholder: "مثال: معرض الكتاب" }))),
    ], "ولّد الأكواد", async (data) => {
      const product = data.get("product"), result = await S.adminGenerateCodes({ product, count: Number(data.get("count")), maxUses: Number(data.get("uses")), expires: iso(data.get("expires")), kind: data.get("kind"), note: data.get("note") });
      showCodes(result.codes, product); render();
    });
  }
  function showCodes(list, slug) {
    const all = list.join("\n"), copy = btn("انسخ الكل", async () => { try { await navigator.clipboard.writeText(all); toast("نُسخت الأكواد."); } catch { toast("حدد الأكواد وانسخها يدوياً."); } });
    const save = btn("تنزيل CSV", () => { const url = URL.createObjectURL(new Blob([`\ufeffالنظام,الكود\n${list.map((c) => `${nameOf(slug)},${c}`).join("\n")}`], { type: "text/csv" })); el("a", { href: url, download: `sarh-${slug}-codes.csv` }).click(); setTimeout(() => URL.revokeObjectURL(url), 2000); }, "btn line sm");
    open(`${n(list.length)} كود لـ${nameOf(slug)}`, el("div", { class: "form" }, el("p", {}, el("b", { text: "احفظها الآن. " }), "نخزّن بصمة الكود فقط، ولا يمكن عرضه كاملاً مرة أخرى."), el("div", { class: "codes" }, list.map((c) => el("code", { text: c }))), el("div", { class: "row", style: { "margin-top": "0" } }, copy, save)));
  }
  function codesPanel(rows, slug) {
    let filter = "all"; const body = el("div", {});
    const draw = () => { const shown = rows.filter((c) => filter === "all" || c.state === filter);
      body.replaceChildren(table(["الكود", ...(slug ? [] : ["النظام"]), "الحالة", "الاستخدام", "ينتهي", "ملاحظة", ""], shown.map((c) => el("tr", {}, td(el("bdi", { class: "num", dir: "ltr", text: `SARH-…-${c.preview || "????"}` })), !slug && td(nameOf(c.product_slug)), td(tag(...(CODE[c.state] || ["", c.state]))), td(`${n(c.use_count)} من ${n(c.max_uses)}`, "n"), td(c.expires_at ? day(c.expires_at) : "بلا انتهاء"), td(el("span", {}, c.note || (c.kind === "gift" ? "هدية" : "بيع"), el("small", { text: day(c.created_at) }))),
        td(["ready", "disabled"].includes(c.state) && btn(c.disabled ? "تفعيل" : "تعطيل", (e) => run(e.currentTarget, async () => { await S.adminSetCode(c.id, !c.disabled); toast(c.disabled ? "عاد الكود للعمل." : "عُطّل الكود."); await render(); }), "link") || ""))), "لا توجد أكواد بهذه الحالة. ولّد أول دفعة من الزر أعلاه."));
      segs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === filter))); };
    const segs = el("div", { class: "segs" }, [["all", "الكل"], ...Object.entries(CODE).map(([k, v]) => [k, v[1]])].map(([f, text]) => el("button", { type: "button", "data-f": f, text: `${text} ${n(f === "all" ? rows.length : rows.filter((c) => c.state === f).length)}`, onclick: () => { filter = f; draw(); } })));
    draw(); return panel("أكواد التفعيل", btn("ولّد أكواداً", () => generate(slug)), segs, body);
  }

  /* ---- أكواد الخصم ---- */
  function couponForm(c, slug) {
    const picked = new Set(c?.products || (slug ? [slug] : []));
    form(c ? `تعديل ${c.code}` : "كود خصم جديد", [
      el("div", { class: "g2" }, field("الكود", input("code", { id: "couponCode", value: c?.code || "", required: true, maxLength: 40, dir: "ltr", readOnly: !!c, pattern: "[A-Za-z0-9][A-Za-z0-9_\\-]{2,39}", placeholder: "EID10" }), "أحرف إنجليزية وأرقام"), el("div", { class: "g2" }, field("نوع الخصم", select("type", [["percent", "نسبة %"], ["fixed", "مبلغ د.ع"]], c?.discount_type)), field("القيمة", input("value", { type: "number", min: 1, max: 1000000, value: c?.discount_value || 10, required: true })))),
      el("div", { class: "g2" }, field("أقل قيمة للسلة (د.ع)", input("min", { type: "number", min: 0, value: c?.min_subtotal_iqd || 0 })), field("أقصى عدد استخدامات", input("max", { type: "number", min: 1, value: c?.max_redemptions ?? "" }), "اتركه فارغاً بلا حد")),
      el("div", { class: "g2" }, field("يبدأ", input("from", { type: "datetime-local", value: local(c?.valid_from) })), field("ينتهي", input("until", { type: "datetime-local", value: local(c?.valid_until) }))),
      el("fieldset", {}, el("legend", { text: "ينطبق على" }), el("div", { class: "checks" }, slugOptions().map(([s, text]) => el("label", {}, input("products", { type: "checkbox", value: s, checked: picked.has(s) }), text))), el("small", { text: "إن لم تختر شيئاً شمل الكود كل الأنظمة." })),
      el("div", { class: "checks" }, el("label", {}, input("active", { type: "checkbox", checked: c ? c.active : true }), "الكود يعمل")),
    ], "احفظ الكود", async (d) => { const r = await S.saveAdminCoupon({ p_code: d.get("code"), p_discount_type: d.get("type"), p_discount_value: Number(d.get("value")), p_active: d.get("active") === "on", p_valid_from: iso(d.get("from")), p_valid_until: iso(d.get("until")), p_min_subtotal_iqd: Number(d.get("min") || 0), p_max_redemptions: d.get("max") === "" ? null : Number(d.get("max")), p_products: d.getAll("products") }); await done(`حُفظ كود ${r.code}.`); });
  }
  const couponToggle = (c) => S.saveAdminCoupon({ p_code: c.code, p_discount_type: c.discount_type, p_discount_value: Number(c.discount_value), p_active: !c.active, p_valid_from: c.valid_from || null, p_valid_until: c.valid_until || null, p_min_subtotal_iqd: Number(c.min_subtotal_iqd || 0), p_max_redemptions: c.max_redemptions ?? null, p_products: c.products || [] });
  function couponState(c) { if (!c.active) return tag("bad", "معطّل"); if (c.valid_until && new Date(c.valid_until) <= Date.now()) return tag("warn", "منتهٍ"); if (c.max_redemptions != null && c.redeemed_count >= c.max_redemptions) return tag("warn", "استُهلك"); if (c.valid_from && new Date(c.valid_from) > Date.now()) return tag("info", "لم يبدأ"); return tag("ok", "يعمل"); }
  function couponsPanel(all, slug) {
    const rows = all.filter((c) => !slug || !c.products?.length || c.products.includes(slug));
    return panel("أكواد الخصم", btn("كود خصم جديد", () => couponForm(null, slug)), table(["الكود", "الخصم", "الحالة", "الاستخدام", "ينطبق على", "ينتهي", ""], rows.map((c) => el("tr", {}, td(el("b", { class: "num", text: c.code })), td(c.discount_type === "percent" ? `${n(c.discount_value)}%` : money(c.discount_value), "n"), td(couponState(c)), td(c.max_redemptions == null ? n(c.redeemed_count) : `${n(c.redeemed_count)} من ${n(c.max_redemptions)}`, "n"), td(c.products?.length ? c.products.map(nameOf).join("، ") : "كل الأنظمة"), td(c.valid_until ? day(c.valid_until) : "بلا انتهاء"),
      td(el("div", { class: "acts2" }, btn("تعديل", () => couponForm(c), "link"), btn(c.active ? "تعطيل" : "تفعيل", (e) => run(e.currentTarget, async () => { await couponToggle(c); toast(c.active ? `عُطّل ${c.code}.` : `فُعّل ${c.code}.`); await render(); }), "link"))))), "لا توجد أكواد خصم لهذا النظام."));
  }

  /* ---- خصم السعر ---- */
  function saleForm(p) {
    const s = p.sale, price = p.store_price_iqd || p.price_iqd, out = el("p", { class: "lead", style: { margin: "0" } });
    const node = form(`خصم على ${p.name}`, [
      el("div", { class: "g2" }, field("نوع الخصم", select("type", [["percent", "نسبة %"], ["fixed", "مبلغ د.ع"]], s?.sale_type)), field("القيمة", input("value", { type: "number", min: 1, value: s?.sale_value || 10, required: true }))), out,
      field("عبارة تظهر مع السعر", input("label", { maxLength: 60, value: s?.label || "", placeholder: "مثال: خصم بداية الدراسة" })),
      el("div", { class: "g2" }, field("يبدأ", input("from", { type: "datetime-local", value: local(s?.starts_at) }), "فارغ: يبدأ الآن"), field("ينتهي", input("until", { type: "datetime-local", value: local(s?.ends_at) }), "فارغ: حتى توقفه")),
    ], "طبّق الخصم", async (d) => { await S.adminSaveSale({ product: p.slug, type: d.get("type"), value: Number(d.get("value")), label: d.get("label"), starts: iso(d.get("from")), ends: iso(d.get("until")), active: true }); await done(`طُبّق الخصم على ${p.name}.`); });
    const show = () => { const v = Number(node.elements.value.value) || 0, final = node.elements.type.value === "percent" ? Math.round(price * (100 - v) / 100) : price - v; out.textContent = final > 0 && final < price ? `السعر ${money(price)} يصبح ${money(final)}` : "قيمة الخصم غير صالحة لهذا السعر."; };
    node.addEventListener("input", show); show();
  }
  const saleOn = (p) => p.sale?.active && (p.final_price_iqd ?? p.price_iqd) < (p.store_price_iqd || p.price_iqd);
  function salePanel(p) {
    const price = p.store_price_iqd || p.price_iqd;
    return panel("السعر والخصم", null, price ? el("p", { style: { font: "700 30px var(--display)" }, class: "num", text: money(saleOn(p) ? p.final_price_iqd : price) }) : none("لم يُحدد سعر بعد."),
      saleOn(p) ? el("p", { class: "sub", text: `قبل الخصم ${money(price)}${p.sale.label ? `، ${p.sale.label}` : ""}${p.sale.ends_at ? `، حتى ${day(p.sale.ends_at)}` : ""}` }) : price ? el("p", { class: "sub", text: p.sale?.active && p.sale.starts_at && new Date(p.sale.starts_at) > Date.now() ? `خصم مجدول يبدأ ${moment(p.sale.starts_at)}` : "لا يوجد خصم على السعر الآن." }) : "",
      price ? el("div", { class: "row" }, btn(p.sale?.active ? "عدّل الخصم" : "حدد خصماً", () => saleForm(p)), p.sale?.active && btn("أوقف الخصم", (e) => run(e.currentTarget, async () => { const s = p.sale; await S.adminSaveSale({ product: p.slug, type: s.sale_type, value: s.sale_value, label: s.label, starts: s.starts_at, ends: s.ends_at, active: false }); toast("توقف الخصم."); await render(); }), "btn line sm")) : "");
  }

  /* ---- أدوات مشتركة ---- */
  const PAID = ["paid", "partially_refunded"], paidOf = (rows) => rows.filter((o) => PAID.includes(o.status)), sumOf = (rows, key = "total_iqd") => rows.reduce((a, o) => a + Number(o[key] || 0), 0);
  function csv(name, cols, rows) {
    const cell = (v) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; }; // العلامة تمنع Excel من تنفيذ النص كمعادلة
    const url = URL.createObjectURL(new Blob([`\ufeff${[cols, ...rows].map((r) => r.map(cell).join(",")).join("\n")}`], { type: "text/csv" }));
    el("a", { href: url, download: `sarh-${name}-${new Date().toISOString().slice(0, 10)}.csv` }).click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const since = (v) => { const m = Math.max(1, Math.round((Date.now() - new Date(v)) / 6e4)); return m < 60 ? `قبل ${n(m)} دقيقة` : m < 1440 ? `قبل ${n(Math.round(m / 60))} ساعة` : m < 43200 ? `قبل ${n(Math.round(m / 1440))} يوم` : day(v); };
  function tabs(list, start) {
    const body = el("div", { class: "stack" }), bar = el("div", { class: "tabs", role: "tablist" });
    const show = (id) => { const [, , make] = list.find((x) => x[0] === id) || list[0]; tabNow = id; body.replaceChildren(...[make()].flat().filter(Boolean)); [...bar.children].forEach((b) => { const on = b.dataset.id === id; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }); };
    bar.append(...list.map(([id, text, , count]) => el("button", { type: "button", role: "tab", "data-id": id, onclick: () => show(id) }, text, count ? el("em", { class: "num", text: n(count) }) : null)));
    bar.addEventListener("keydown", (e) => { const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (!step) return; const all = [...bar.children], next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length]; next.focus(); next.click(); });
    show(list.some((x) => x[0] === start) ? start : list[0][0]); return [bar, body];
  }
  const finder = (placeholder, onInput) => el("input", { class: "inp find", type: "search", placeholder, "aria-label": placeholder, oninput: (e) => onInput(e.target.value.trim().toLowerCase()) });

  /* ---- طلبات ورسائل وتقييمات ---- */
  const ORDER = { pending: ["warn", "بانتظار الدفع"], paid: ["ok", "مدفوع"], partially_refunded: ["info", "استُرجع جزء"], refunded: ["info", "مسترجع"], cancelled: ["bad", "ملغي"], failed: ["bad", "لم يكتمل"] };
  const orderRows = (rows) => table(["الطلب", "المشتري", "الأنظمة", "الحالة", "المبلغ", "التاريخ"], rows.map((o) => el("tr", {}, td(btn(String(o.reference || o.id).slice(0, 17), () => orderBox(o), "link num")), td(btn(o.email, () => customer(o.email), "link")), td((o.items || []).join("، ")), td(tag(...(ORDER[o.status] || ["", o.status]))), td(el("span", {}, money(o.total_iqd), o.coupon_code && el("small", { text: `كود ${o.coupon_code}` })), "n"), td(day(o.paid_at || o.created_at)))), "لا توجد طلبات بعد. تظهر هنا فور تفعيل الدفع.");
  const orderBox = (o) => open("تفاصيل الطلب", el("div", { class: "form" }, el("div", {}, tag(...(ORDER[o.status] || ["", o.status]))), el("dl", { class: "facts" }, [["المرجع", o.reference || o.id], ["المشتري", o.email], ["الأنظمة", (o.items || []).join("، ")], ["قبل الخصم", money(o.subtotal_iqd ?? o.total_iqd)], ["الخصم", Number(o.discount_iqd) ? `${money(o.discount_iqd)}${o.coupon_code ? `، كود ${o.coupon_code}` : ""}` : "لا يوجد"], ["المدفوع", money(o.total_iqd)], ["أُنشئ", moment(o.created_at)], ["دُفع", o.paid_at ? moment(o.paid_at) : "لم يُدفع"]].flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })])), el("div", { class: "row", style: { "margin-top": "0" } }, btn("ملف العميل", () => customer(o.email)), btn("إغلاق", () => dialog.close(), "btn line sm"))));
  function ordersPanel(rows, title = "كل الطلبات") {
    let state = "all", q = ""; const body = el("div", {}), hit = () => rows.filter((o) => (state === "all" || o.status === state) && `${o.email} ${o.reference} ${(o.items || []).join(" ")} ${o.coupon_code || ""}`.toLowerCase().includes(q));
    const used = Object.keys(ORDER).filter((k) => rows.some((o) => o.status === k)), segs = el("div", { class: "segs" }, ["all", ...used].map((k) => el("button", { type: "button", "data-f": k, text: `${k === "all" ? "الكل" : ORDER[k][1]} ${n(k === "all" ? rows.length : rows.filter((o) => o.status === k).length)}`, onclick: () => { state = k; draw(); } })));
    const draw = () => { const shown = hit(); body.replaceChildren(rows.length && !shown.length ? none("لا طلب يطابق بحثك.") : orderRows(shown)); segs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === state))); }; draw();
    return panel(title, rows.length ? btn("تنزيل Excel", () => csv("orders", ["المرجع", "المشتري", "الأنظمة", "الحالة", "قبل الخصم", "الخصم", "المدفوع", "الكود", "أُنشئ", "دُفع"], hit().map((o) => [o.reference, o.email, (o.items || []).join("، "), ORDER[o.status]?.[1] || o.status, o.subtotal_iqd, o.discount_iqd, o.total_iqd, o.coupon_code, o.created_at, o.paid_at])), "btn line sm") : null, rows.length ? el("div", { class: "tools" }, segs, finder("ابحث ببريد أو مرجع أو نظام", (v) => { q = v; draw(); })) : null, body);
  }
  async function customer(email) {
    open("ملف العميل", none("جارٍ التحميل…"));
    try {
      const [users, orders, messages] = await Promise.all([S.listPlatformUsers().catch(() => []), S.adminOrders(), S.adminMessages()]), u = users.find((x) => x.email === email), mine = orders.filter((o) => o.email === email), paid = paidOf(mine), wrote = messages.filter((m) => String(m.contact || "").trim().toLowerCase() === String(email).toLowerCase());
      if (!dialog.open) return;
      open(u?.username && u.username !== "مستخدم" ? u.username : email, el("div", { class: "form" }, kpis([["المدفوع", money(sumOf(paid))], ["طلبات مدفوعة", n(paid.length)], ["كل الطلبات", n(mine.length)]]), el("dl", { class: "facts" }, [["البريد", email], ["انضم", u ? day(u.created_at) : "غير معروف"], ["آخر طلب", mine[0] ? day(mine[0].created_at) : "لا يوجد"], ["رسائله", n(wrote.length)]].flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })])),
        mine.length ? el("div", {}, mine.slice(0, 12).map((o) => el("div", { class: "bar line3" }, el("span", { text: (o.items || []).join("، ") }), tag(...(ORDER[o.status] || ["", o.status])), el("span", { class: "num", text: money(o.total_iqd) })))) : none("لم يطلب شيئاً بعد."), el("div", { class: "row", style: { "margin-top": "0" } }, el("a", { class: "btn sm", href: `mailto:${encodeURIComponent(email)}`, text: "راسله بالبريد" }), u && btn("أدواره", () => roles(u, ROLE), "btn line sm"))));
    } catch (error) { open("ملف العميل", none(say(error, "تعذّر تحميل الملف."))); }
  }
  const TOPIC = { buy: "شراء", activation: "تفعيل", problem: "مشكلة", business: "مدرسة أو شركة", other: "أخرى" }, MSG = { new: ["warn", "جديدة"], open: ["info", "قيد المتابعة"], done: ["ok", "انتهت"] };
  function replyLink(contact) { const v = String(contact || "").trim(), phone = v.replace(/[^\d+]/g, ""); if (/^\S+@\S+\.\S+$/.test(v)) return `mailto:${encodeURIComponent(v)}`; if (/^\+?\d{10,15}$/.test(phone)) return `https://wa.me/${phone.replace(/^\+/, "").replace(/^0/, "964")}`; return ""; }
  const messageList = (rows) => rows.length ? el("div", {}, rows.map((m) => { const href = replyLink(m.contact), set = (value) => (e) => run(e.currentTarget, async () => { await S.adminUpdateMessage(m.id, value); await render(); });
    return el("article", { class: "msgc" }, el("header", {}, el("b", { text: m.name }), tag(...(MSG[m.status] || ["", m.status]))), el("small", { class: "sub", text: [TOPIC[m.topic], m.product_slug && nameOf(m.product_slug), moment(m.created_at)].filter(Boolean).join("، ") }), el("p", { text: m.message }), m.note && el("p", { class: "sub", text: `ملاحظتك: ${m.note}` }),
      el("div", { class: "acts2", style: { "justify-content": "flex-start" } }, href ? el("a", { class: "link", href, target: "_blank", rel: "noopener noreferrer", text: `ردّ على ${m.contact}` }) : el("bdi", { text: m.contact }), m.status !== "open" && btn("قيد المتابعة", set("open"), "link"), m.status !== "done" && btn("أنهِها", set("done"), "link"), btn("أضف ملاحظة", () => form(`ملاحظة على رسالة ${m.name}`, [field("الملاحظة", el("textarea", { name: "note", maxLength: 1000, value: m.note || "" }))], "احفظ", async (d) => { await S.adminUpdateMessage(m.id, m.status, d.get("note")); await done("حُفظت الملاحظة."); }), "link"))); })) : none("لا توجد رسائل.");
  const reviewList = (rows) => rows.length ? el("div", {}, rows.map((r) => el("article", { class: "msgc" }, el("header", {}, el("b", { text: nameOf(r.product_slug) }), el("span", { "aria-label": `${r.rating} من 5`, text: "★".repeat(r.rating) + "☆".repeat(5 - r.rating) })), el("p", { text: r.comment }), el("small", { class: "sub", text: day(r.created_at) }), el("div", { class: "row", style: { "margin-top": "0" } }, [["انشر", "approved", "btn sm"], ["ارفض", "rejected", "btn line sm"]].map(([text, state, cls]) => btn(text, (e) => run(e.currentTarget, async () => { await S.moderateReview(r.user_id, r.product_slug, state); toast(state === "approved" ? "نُشر التقييم." : "رُفض التقييم."); await render(); }), cls)))))) : none("لا توجد تقييمات تنتظر المراجعة.");

  /* ---- إضافة أو تعديل نظام أو كتاب ---- */
  function repeater(title, keys, rows, max, big) {
    const list = el("div", { class: "rows" }), add = (row = {}) => { if (list.children.length >= max) return toast(`الحد ${max}.`); const line = el("div", { class: `rw${keys.length === 1 ? " one" : ""}` }, keys.map(([k, ph]) => big === k ? el("textarea", { "data-k": k, "aria-label": ph, placeholder: ph, rows: 2, value: row[k] || "", maxLength: 1200 }) : el("input", { "data-k": k, "aria-label": ph, placeholder: ph, value: row[k] || "", maxLength: 300 })), el("button", { type: "button", class: "ib", "aria-label": "احذف السطر", onclick: () => line.remove() }, icon("close"))); list.append(line); };
    (rows?.length ? rows : []).forEach(add);
    const node = el("fieldset", {}, el("legend", { text: title }), list, btn("أضف سطراً", () => add(), "link"));
    node.read = () => [...list.children].map((line) => Object.fromEntries([...line.querySelectorAll("[data-k]")].map((f) => [f.dataset.k, f.value.trim()]))).filter((r) => r[keys[0][0]]);
    return node;
  }
  function productForm(p, kind = "app") {
    const k = p?.kind || kind, book = k === "book", builtin = C.get(p?.slug)?.builtin, slug = input("slug", { value: p?.slug || "", required: true, readOnly: !!p, dir: "ltr", pattern: "[a-z][a-z0-9_\\-]{1,31}", placeholder: book ? "my-book" : "my-app" });
    let cover = p?.image_url || "", file = p?.file_path || "", shots = structuredClone(p?.gallery || []);
    const check = () => { const value = slug.value.trim(); if (!/^[a-z][a-z0-9_-]{1,31}$/.test(value)) { slug.focus(); throw new Error("اكتب المعرّف بالإنجليزية أولاً، ثم ارفع الملفات."); } return value; };
    const picker = (label, accept, multiple, max, task) => { const f = el("input", { type: "file", accept, multiple, hidden: true, onchange: async () => { const files = [...f.files]; f.value = ""; b.disabled = true; b.textContent = "جارٍ الرفع…"; try { const s = check(); for (const x of files) { if (x.size > max * 1048576) throw new Error(`${x.name} أكبر من ${max} ميغابايت.`); await task(s, x); } } catch (error) { toast(say(error, "تعذّر رفع الملف.")); } finally { b.disabled = false; b.textContent = label; } } }), b = btn(label, () => f.click(), "btn line sm"); return el("span", {}, b, f); };
    const pv = el("div", { class: "pv" }), row = el("div", { class: "shotsrow" }), fileName = el("span", { class: "sub" });
    const paint = () => { pv.replaceChildren(cover ? el("img", { src: src(cover), alt: "الغلاف" }) : ""); fileName.textContent = file ? "الملف مرفوع، ولا ينزّله إلا من يملك ترخيصاً." : "PDF أو EPUB حتى 100 ميغابايت."; row.replaceChildren(...shots.map((s, i) => el("figure", {}, el("img", { src: src(s.src), alt: s.title || "" }), el("input", { class: "inp", "aria-label": "عنوان الصورة", placeholder: "عنوان", value: s.title || "", style: { "min-height": "36px", padding: "4px 7px", "font-size": "14px" }, oninput: (e) => { s.title = e.target.value; } }), btn("احذف", () => { shots.splice(i, 1); paint(); }, "link")))); }; paint();
    const features = repeater(book ? "ماذا في الكتاب" : "المزايا", [["title", "العنوان"], ["text", "الشرح في سطر"]], p?.features, 16, "text"), audience = repeater("لمن هو", [["text", "مثال: طالب السادس العلمي"]], p?.audience, 12), faq = repeater("أسئلة وأجوبة", [["q", "السؤال"], ["a", "الجواب"]], p?.faq, 30, "a");
    const names = [["draft", "مسودة، لا تظهر لأحد"], ["soon", "قريباً، تظهر بلا شراء"], ["published", "منشور ومتاح للسلة"]];
    form(p ? `تعديل ${p.name}` : book ? "كتاب جديد" : "تطبيق جديد", [
      builtin && el("p", { class: "sub", text: "الحقول الفارغة تُبقي النص الموجود الآن في صفحة هذا النظام." }),
      el("div", { class: "g2" }, field("الاسم", input("name", { value: p?.name || "", required: true, maxLength: 120 })), field("المعرّف بالإنجليزية", slug, "يظهر في الرابط ولا يتغير لاحقاً")),
      field("جملة تعريف قصيرة", input("tagline", { value: p?.tagline || "", maxLength: 200 })), field("الوصف", el("textarea", { name: "description", maxLength: 4000, value: p?.description || "" })),
      el("div", { class: "g2" }, field("الحالة", select("status", names, p?.status || "draft")), field("السعر (د.ع)", input("price", { type: "number", min: 0, max: 10000000, step: 250, value: p?.store_price_iqd ?? p?.price_iqd ?? 0 }))),
      el("div", { class: "g2" }, field("التصنيف", input("category", { value: p?.category || "", maxLength: 40, placeholder: book ? "كتب" : "دراسة، مال، صحة" })), el("div", { class: "g2" }, field("لون الباب", input("accent", { type: "color", value: p?.accent || "#24408e" })), field("الترتيب", input("sort", { type: "number", value: p?.sort_order ?? 100 })))),
      book ? el("div", { class: "g2" }, field("المؤلف", input("author", { value: p?.author || "", maxLength: 120 })), field("عدد الصفحات", input("pages", { type: "number", min: 1, value: p?.pages ?? "" }))) : el("div", { class: "g2" }, field("رابط التطبيق", input("app_url", { type: "url", value: p?.app_url || "", dir: "ltr", placeholder: "https://" })), field("رابط فيديو (اختياري)", input("video_url", { value: p?.video_url || "", dir: "ltr", placeholder: "https://…mp4" }))),
      el("fieldset", {}, el("legend", { text: "الغلاف" }), el("div", { class: "up" }, pv, picker("ارفع غلافاً", "image/png,image/jpeg,image/webp", false, 8, async (s, x) => { cover = await S.adminUpload(s, x); paint(); }))),
      el("fieldset", {}, el("legend", { text: book ? "صفحات للمعاينة" : "صور من التطبيق" }), row, picker("أضف صوراً", "image/png,image/jpeg,image/webp", true, 8, async (s, x) => { if (shots.length >= 12) throw new Error("الحد 12 صورة."); shots.push({ src: await S.adminUpload(s, x), title: "", text: "" }); paint(); })),
      book && el("fieldset", {}, el("legend", { text: "ملف الكتاب" }), fileName, picker("ارفع الملف", "application/pdf,application/epub+zip", false, 100, async (s, x) => { file = await S.adminUpload(s, x, "file"); paint(); })),
      features, audience, faq,
      el("div", { class: "checks" }, el("label", {}, input("featured", { type: "checkbox", checked: !!p?.featured }), "مميّز في الصفحة الرئيسية")),
    ].filter(Boolean), "احفظ", async (d) => {
      const s = check(), g = (key) => String(d.get(key) || "").trim();
      if (!p && catalog.some((x) => x.slug === s)) throw new Error("هذا المعرّف مستخدم. اختر غيره.");
      if (book && g("status") === "published" && !file) throw new Error("ارفع ملف الكتاب قبل نشره.");
      await S.adminSaveItem({ slug: s, name: g("name"), kind: k, status: g("status"), tagline: g("tagline"), description: g("description"), category: g("category"), accent: g("accent"), price_iqd: Number(g("price") || 0), sort_order: Number(g("sort") || 100), app_url: g("app_url"), video_url: g("video_url"), author: g("author"), pages: g("pages") || null, image_url: cover, gallery: shots, file_path: file || null, features: features.read(), audience: audience.read(), faq: faq.read(), featured: d.get("featured") === "on", active: true });
      await loadCatalog(); dialog.close(); toast(`حُفظ ${g("name")}.`); location.hash === `#app/${s}` ? render() : (location.hash = `#app/${s}`);
    });
  }
  const remove = (p) => confirmBox(`حذف ${p.name}؟`, "يختفي من المتجر ولا يمكن شراؤه، ولا يمكن التراجع من هنا. تراخيص من اشتراه تبقى في سجل القاعدة. إن أردت إخفاءه مؤقتاً فاجعل حالته «مسودة».", "احذفه نهائياً", async () => { await S.deletePlatformProduct(p.slug); await loadCatalog(); toast("حُذف."); location.hash = "#catalog"; });

  const ROLE = { owner: "مالك", admin: "مدير", editor: "محرر", viewer: "مشاهد" };
  /* ما ينقص المنصة، من إعداداتها وبيانات الكتالوج الحية */
  function readiness(live) {
    const cfg = window.SARH_CONFIG || {}, list = [], app = (p) => catalog.find((c) => c.slug === p.slug) || {};
    if (!cfg.checkoutEnabled) list.push(["الشراء مغلق", "يفتح بعد قبول حساب Wayl وتجربة دفعة حقيقية واحدة."]);
    if (!cfg.emailCodeReady) list.push(["رمز الدخول بالبريد متوقف", "ينتظر ضبط خادم البريد في Supabase. الدخول الآن بحساب Google."]);
    for (const p of live) {
      const c = app(p), id = `#app/${p.slug}`;
      if (p.status === "published" && !(c.store_price_iqd || c.price_iqd)) list.push([`${p.name} بلا سعر`, "منشور ولا يمكن شراؤه.", id, "افتحه"]);
      if (c.kind !== "book" && !C.safeUrl(c.app_url) && !C.get(p.slug)?.url) list.push([`${p.name} بلا رابط`, "من يفعّله لا يجد زر الدخول إليه.", id, "أضف الرابط"]);
    }
    const blind = live.filter((p) => app(p).kind !== "book" && !Number(p.active_devices) && !Number(p.installs)).map((p) => p.name);
    if (blind.length) list.push([`لا تصل إحصاءات من ${blind.join("، ")}`, "أضف سطر الربط إلى التطبيق، تجده في تبويب «الربط» في صفحته."]);
    return list;
  }

  /* ---- الصفحات ---- */
  const STATUS = { published: ["ok", "منشور"], soon: ["warn", "قريباً"], draft: ["", "مسودة"] }, PLATFORM = { ios: "iPhone وiPad", android: "Android", desktop: "حاسوب", other: "أخرى" };
  const pages = {
    async overview() {
      const [o, orders, messages, users] = await Promise.all([S.adminOverview(days), S.adminOrders().catch(() => []), S.adminMessages().catch(() => []), S.listPlatformUsers().catch(() => [])]), x = o.totals; badges = { messages: x.messages_new, reviews: x.reviews_pending, refunds: x.refunds_open, orders: x.orders_pending }; nav();
      const live = o.products.filter((p) => catalog.find((c) => c.slug === p.slug)?.active !== false), waits = [["messages", x.messages_new, "رسائل جديدة"], ["refunds", x.refunds_open, "طلبات استرجاع مفتوحة"], ["reviews", x.reviews_pending, "تقييمات تنتظر النشر"], ["orders", x.orders_pending, "طلبات بانتظار الدفع"]].filter((w) => w[1]);
      const feed = [...orders.map((r) => ({ at: r.paid_at || r.created_at, to: () => orderBox(r), text: PAID.includes(r.status) ? `اشترى ${r.email} ${(r.items || []).join("، ")}` : `طلب ${r.email}: ${ORDER[r.status]?.[1] || r.status}`, more: money(r.total_iqd), k: PAID.includes(r.status) ? "ok" : "warn" })), ...messages.map((m) => ({ at: m.created_at, to: () => { location.hash = "messages"; }, text: `رسالة من ${m.name}`, more: String(m.message).slice(0, 60), k: "info" })), ...users.map((u) => ({ at: u.created_at, to: () => customer(u.email), text: `حساب جديد: ${u.email}`, more: "", k: "" }))].sort((p, q) => new Date(q.at) - new Date(p.at)).slice(0, 8);
      const hour = new Date().getHours(), todo = readiness(live);
      return [head(hour >= 4 && hour < 12 ? "صباح الخير" : "مساء الخير", `${new Date().toLocaleDateString("ar-IQ-u-nu-latn", { weekday: "long", day: "numeric", month: "long" })}. الأرقام لآخر ${days} يوماً.`, period()),
        el("div", { class: "quick" }, btn("ولّد أكواد تفعيل", () => generate()), btn("كود خصم", () => couponForm(null), "btn line sm"), btn("أضف تطبيقاً أو كتاباً", addChoice, "btn line sm"), el("a", { class: "btn line sm", href: "#content", text: "إعلان الموقع" }), btn("حدّث الأرقام", render, "btn line sm")),
        kpis([["الإيراد بالدينار", n(x.revenue_iqd), `${n(x.orders_paid)} طلب مدفوع`], ["متوسط الطلب", n(x.orders_paid ? Math.round(x.revenue_iqd / x.orders_paid) : 0), "دينار"], ["زوار المنصة", n(x.visitors), x.visitors ? `اشترى ${(x.orders_paid / x.visitors * 100).toFixed(1)}% منهم` : "لم يُسجّل زائر بعد"], ["أجهزة نشطة", n(x.active_devices), "في كل الأنظمة"], ["تثبيتات جديدة", n(x.installs)], ["الحسابات", n(x.accounts), `${n(x.accounts_new)} جديد`], ["تراخيص فعالة", n(x.licenses), "منذ البداية"], ["ينتظر قرارك", n(waits.reduce((s, w) => s + Number(w[1]), 0)), waits.length ? "التفاصيل أدناه" : "لا شيء الآن"]]),
        el("div", { class: "cols" }, el("div", { class: "stack" }, panel("الحركة اليومية", null, ...lineChart(o.series, [["visitors", "زوار المنصة"], ["active", "أجهزة نشطة"], ["revenue", "الإيراد", money]])), panel("آخر ما حدث", null, feed.length ? el("ol", { class: "feed" }, feed.map((f) => el("li", { class: f.k }, el("button", { type: "button", onclick: f.to }, el("span", { text: f.text }), el("small", { text: [f.more, since(f.at)].filter(Boolean).join("، ") }))))) : none("يظهر هنا كل طلب ورسالة وحساب جديد."))), el("div", { class: "stack" }, ...[waits.length ? panel("يحتاج منك", null, el("div", {}, waits.map(([to, count, text]) => el("a", { class: "bar need", href: `#${to}` }, el("b", { class: "num", text: n(count) }), el("span", { text }), el("span", { class: "link", text: "افتح" }))))) : null, todo.length ? panel("ما ينقص المنصة", el("span", { class: "sub", text: `${n(todo.length)} نقاط` }), el("ul", { class: "todo" }, todo.map(([text, why, go, act]) => el("li", {}, el("div", {}, el("b", { text }), el("small", { text: why })), go && el("a", { class: "link", href: go, text: act }))))) : null].filter(Boolean))),
        panel("أداء الأنظمة", null, el("div", { class: "appgrid" }, live.map((p) => { const c = catalog.find((r) => r.slug === p.slug) || {}; return el("a", { class: "appcard", href: `#app/${p.slug}`, style: vars({ accent: c.accent || "#24408e", glow: C.get(p.slug)?.glow }) }, el("span", { class: "ic" }, el("img", { src: coverOf({ ...c, slug: p.slug }), alt: "" })), el("b", { text: p.name }), tag(...(STATUS[p.status] || ["", p.status])), el("dl", {}, [["نشط", n(p.active_devices)], ["زوار", n(p.views)], ["تثبيتات", n(p.installs)], ["تراخيص", n(p.licenses)], ["بيع", n(p.sold)], ["إيراد", n(p.revenue_iqd)]].flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { class: "num", text: v })]))); })))];
    },
    async sales() {
      const all = await S.adminOrders(), start = Date.now() - days * 864e5, rows = all.filter((o) => new Date(o.paid_at || o.created_at) >= start), paid = paidOf(rows), group = (list, keys) => { const m = new Map(); for (const o of list) for (const k of keys(o)) { const v = m.get(k) || [0, 0]; m.set(k, [v[0] + Number(o.total_iqd || 0), v[1] + 1]); } return [...m].sort((p, q) => q[1][0] - p[1][0]); };
      const tried = rows.length, coupons = group(paid.filter((o) => o.coupon_code), (o) => [o.coupon_code]), buyers = group(paid, (o) => [o.email]), baskets = group(paid, (o) => [(o.items || []).join(" + ")]);
      const series = Array.from({ length: days }, (_, i) => { const d = new Date(Date.now() - (days - 1 - i) * 864e5), key = d.toLocaleDateString("en-CA", { timeZone: "Asia/Baghdad" }), hit = paid.filter((o) => new Date(o.paid_at || o.created_at).toLocaleDateString("en-CA", { timeZone: "Asia/Baghdad" }) === key); return { day: key, revenue: sumOf(hit), orders: hit.length }; });
      return [head("المبيعات", `آخر ${days} يوماً`, period()), kpis([["الإيراد بالدينار", n(sumOf(paid)), `${n(paid.length)} طلب مدفوع`], ["متوسط الطلب", n(paid.length ? Math.round(sumOf(paid) / paid.length) : 0), "دينار"], ["اكتمل دفعه", tried ? `${Math.round(paid.length / tried * 100)}%` : "0%", `من ${n(tried)} طلب`], ["خصومات منحتها", n(sumOf(paid, "discount_iqd")), "دينار"], ["مشترون", n(buyers.length), `${n(buyers.filter((b) => b[1][1] > 1).length)} اشترى أكثر من مرة`]]),
        el("div", { class: "cols" }, panel("الإيراد اليومي", null, ...lineChart(series, [["revenue", "الإيراد", money], ["orders", "الطلبات"]])), panel("ماذا يشترون", null, baskets.length ? bars(baskets.slice(0, 7).map(([k, v]) => [k, v[0]]), money) : none("لا مبيعات في هذه المدة."))),
        el("div", { class: "cols" }, panel("أكثر المشترين", null, table(["العميل", "طلبات", "المدفوع"], buyers.slice(0, 8).map(([email, v]) => el("tr", {}, td(btn(email, () => customer(email), "link")), td(n(v[1]), "n"), td(money(v[0]), "n"))), "لا مشترين في هذه المدة.")), panel("أثر أكواد الخصم", null, table(["الكود", "طلبات", "الإيراد"], coupons.map(([code, v]) => el("tr", {}, td(el("b", { class: "num", text: code })), td(n(v[1]), "n"), td(money(v[0]), "n"))), "لم يُستعمل كود خصم في هذه المدة."))),
        ordersPanel(rows, "طلبات هذه المدة"), all.length >= 200 ? el("p", { class: "sub", text: "تُحسب هذه الصفحة من آخر 200 طلب." }) : null].filter(Boolean);
    },
    async app(slug) {
      const p = catalog.find((x) => x.slug === slug); if (!p) return [head("غير موجود", "هذا النظام ليس في الكتالوج.")];
      const [s, codes, coupons, orders, messages] = await Promise.all([S.adminAppStats(slug, days), S.adminCodes(slug), S.getAdminCoupons(), S.adminOrders(slug), S.adminMessages(slug)]);
      const item = C.get(slug), url = C.safeUrl(p.app_url) || item?.url, platforms = Object.entries(s.platforms || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => [PLATFORM[k] || k, v]);
      return [el("div", { class: "apphead", style: vars({ accent: p.accent, glow: item?.glow }) }, el("span", { class: "ic" }, el("img", { src: coverOf(p), alt: "" })), el("div", { class: "grow" }, el("h1", { text: p.name }), el("p", { text: `${p.kind === "book" ? "كتاب" : "تطبيق"}، ${(STATUS[p.status] || [])[1] || p.status}` })), el("div", { class: "row", style: { "margin-top": "0" } }, btn("تعديل", () => productForm(p), "btn light sm"), url && el("a", { class: "btn onnight sm", href: url, target: "_blank", rel: "noopener noreferrer", text: "افتح التطبيق" }), el("a", { class: "btn onnight sm", href: C.pageOf(item || { slug }), target: "_blank", text: "صفحته في المتجر" }))),
        el("div", { class: "h" }, el("p", { text: `الأرقام لآخر ${days} يوماً ما لم يُذكر غير ذلك` }), period()),
        kpis([["نشطون اليوم", n(s.active_today), `${n(s.active_7)} في 7 أيام، ${n(s.active_30)} في 30`], p.kind === "book" ? ["تنزيلات الكتاب", n(s.downloads), "منذ البداية"] : ["التثبيتات", n(s.installs), `${n(s.installs_period)} جديد`], ["زوار صفحته", n(s.page_visitors)], ["تجارب بدأت", n(s.trials), `${n(s.trials_active)} فعالة الآن`], ["تراخيص فعالة", n(s.licenses), `${n(s.licenses_paid)} مدفوع`], ["المبيعات", n(s.sold), money(s.revenue_iqd)], ["التقييم", s.reviews ? `${s.rating} من 5` : "لا يوجد", s.reviews ? `${n(s.reviews)} تقييم` : ""], ["أكواد جاهزة", n(s.codes_ready), `${n(s.codes_used)} مستخدم`]]),
        ...tabs([["sum", "الملخص", () => [el("div", { class: "cols", style: { margin: "0" } }, panel("الاستخدام اليومي", null, ...lineChart(s.series, [["active", "أجهزة نشطة"], ["views", "زوار الصفحة"], ["installs", "تثبيتات"]])), el("div", { class: "stack" }, salePanel(p), panel("الأجهزة", null, platforms.length ? bars(platforms) : none("لا توجد بيانات بعد.")))), panel("من الزيارة إلى الشراء", null, bars([["زار صفحته", Number(s.page_visitors) || 0], ["ثبّته", Number(s.installs_period) || 0], ["اشتراه", Number(s.sold) || 0]]))]],
          ["codes", "أكواد التفعيل", () => codesPanel(codes, slug), codes.filter((c) => c.state === "ready").length], ["coupons", "الخصومات", () => [salePanel(p), couponsPanel(coupons, slug)]], ["orders", "الطلبات", () => ordersPanel(orders, "طلبات هذا النظام"), orders.length], ["messages", "الرسائل", () => panel("رسائل عن هذا النظام", null, messageList(messages)), messages.filter((m) => m.status !== "done").length], ["link", "الربط", () => trackHelp(slug, s)]], tabFor === slug ? tabNow : (tabFor = slug, "sum"))];
    },
    async codes() { return [head("أكواد التفعيل", "كود التفعيل يفتح النظام لصاحبه. كود الخصم شيء آخر، وله صفحته."), codesPanel(await S.adminCodes())]; },
    async coupons() {
      const [list, events] = await Promise.all([S.getAdminCoupons(), S.getCouponEvents()]), act = { created: "أُنشئ", updated: "عُدّل", enabled: "فُعّل", disabled: "عُطّل" };
      return [head("الخصومات", "خصم على السعر يراه كل زائر، أو كود يكتبه المشتري في السلة."), el("div", { class: "stack" }, panel("خصم مباشر على السعر", null, table(["النظام", "السعر", "بعد الخصم", "ينتهي", ""], catalog.filter((p) => (p.store_price_iqd || p.price_iqd) > 0).map((p) => el("tr", {}, td(el("b", { text: p.name })), td(money(p.store_price_iqd || p.price_iqd), "n"), td(saleOn(p) ? money(p.final_price_iqd) : "بلا خصم", "n"), td(saleOn(p) && p.sale.ends_at ? day(p.sale.ends_at) : ""), td(btn(p.sale?.active ? "عدّل" : "حدد خصماً", () => saleForm(p), "link")))), "حدد سعراً لنظام أولاً.")), couponsPanel(list), panel("سجل أكواد الخصم", null, el("p", { class: "sub", text: "أكواد الخصم لا تمنح تراخيص، وتُنقص السعر فقط." }), table(["الكود", "العملية", "الوقت"], events.slice(0, 40).map((e) => el("tr", {}, td(el("b", { text: e.code })), td(act[e.action] || e.action), td(moment(e.created_at)))), "لا توجد تغييرات بعد.")))];
    },
    async orders() {
      const [orders, mails] = await Promise.all([S.adminOrders(), S.getActivationEmailStatuses()]), st = { not_queued: ["", "لم يُطلب"], pending: ["warn", "في الانتظار"], sent: ["ok", "أُرسل"], failed: ["bad", "فشل"], failed_final: ["bad", "فشل نهائياً"] }, why = { email_unavailable: "لا يوجد بريد موثّق", configuration: "إعداد البريد غير مكتمل", delivery_failed: "تعذّر التسليم" };
      return [head("الطلبات"), el("div", { class: "stack" }, ordersPanel(orders), panel("رسائل كود التفعيل", null, table(["النظام", "الترخيص", "البريد", "المحاولات", ""], (mails || []).map((m) => el("tr", {}, td(nameOf(m.product_slug)), td({ issued: "صادر", activated: "مفعّل", revoked: "مسحوب" }[m.license_status] || m.license_status), td(el("span", {}, tag(...(st[m.delivery_status] || ["", m.delivery_status])), m.last_error && el("small", { text: why[m.last_error] || "تعذّر الإرسال" }))), td(n(m.attempts), "n"), td(m.license_status !== "revoked" ? btn("أعد الإرسال", (e) => run(e.currentTarget, async () => { const r = await S.resendActivationEmail(m.entitlement_id); toast(r.status === "sent" ? "أُرسل الكود." : "طلب الإرسال قيد المعالجة."); await render(); }), "link") : ""))), "لا توجد رسائل بعد.")))];
    },
    async refunds() {
      const rows = await S.getRefundRequests(), st = { submitted: ["warn", "ينتظر قرارك"], approved: ["info", "معتمد، نفّذه"], rejected: ["bad", "مرفوض"], completed: ["ok", "اكتمل"] };
      const decide = (r, d) => form(d === "approved" ? "اعتماد الاسترجاع" : "رفض الاسترجاع", [el("p", { text: d === "approved" ? "الاعتماد لا يحوّل المال. نفّذ التحويل من لوحة Wayl ثم سجّل مرجعه هنا." : "يرى المشتري سبب الرفض في حسابه." }), field(d === "approved" ? "ملاحظة (اختياري)" : "سبب الرفض", el("textarea", { name: "note", required: d === "rejected", maxLength: 1000 }))], d === "approved" ? "اعتمد" : "ارفض", async (data) => { await S.reviewRefundRequest(r.id, d, data.get("note") || ""); await done("سُجّل القرار."); });
      const finish = (r) => form("تسجيل استرجاع مكتمل", [el("p", { text: "سجّله بعد أن تتأكد من نجاح التحويل في لوحة Wayl. إذا بلغ المبلغ سقف الاسترجاع يُسحب الترخيص." }), field("المبلغ المُعاد (د.ع)", input("amount", { type: "number", min: 1, max: r.requested_amount_iqd, value: r.requested_amount_iqd, required: true })), field("مرجع العملية في Wayl", input("ref", { required: true, maxLength: 160, dir: "ltr" })), el("div", { class: "checks" }, el("label", {}, input("sure", { type: "checkbox", required: true }), "تأكدت من وصول المبلغ"))], "سجّل", async (d) => { await S.completeRefundRequest(r.id, d.get("amount"), d.get("ref")); await done("سُجّل الاسترجاع."); });
      return [head("الاسترجاع"), panel("طلبات الاسترجاع", null, rows.length ? el("div", {}, rows.map((r) => el("article", { class: "msgc" }, el("header", {}, el("b", { class: "num", text: money(r.requested_amount_iqd) }), tag(...(st[r.status] || ["", r.status]))), el("small", { class: "sub", text: [`من طلب قيمته ${money(r.order_total_iqd)}`, r.reference_id, day(r.created_at)].join("، ") }), el("p", { text: r.reason }), r.review_note && el("p", { class: "sub", text: `ملاحظتك: ${r.review_note}` }), r.manual_reference && el("p", { class: "sub", text: `أُعيد ${money(r.actual_amount_iqd)}، المرجع ${r.manual_reference}` }), el("div", { class: "row", style: { "margin-top": "0" } }, r.status === "submitted" && [btn("اعتمد", () => decide(r, "approved")), btn("ارفض", () => decide(r, "rejected"), "btn line sm")], r.status === "approved" && btn("سجّل التحويل", () => finish(r)))))) : none("لا توجد طلبات استرجاع."))];
    },
    async reviews() { return [head("التقييمات", "لا يظهر تقييم في المتجر قبل أن تنشره."), panel("بانتظار المراجعة", null, reviewList((await S.adminAnalytics()).pending_review_items || []))]; },
    async messages() { const rows = await S.adminMessages(); let f = "active"; const body = el("div", {}), segs = el("div", { class: "segs" }, [["active", "المفتوحة"], ["done", "المنتهية"]].map(([k, text]) => el("button", { type: "button", "data-f": k, text, onclick: () => { f = k; draw(); } }))); const draw = () => { body.replaceChildren(messageList(rows.filter((m) => (m.status === "done") === (f === "done")))); segs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === f))); }; draw(); return [head("الرسائل", "من صفحة التواصل ومن المساعد.", segs), panel("الوارد", null, body)]; },
    async assistant() { const rows = await S.adminAssistantGaps(); return [head("أسئلة المساعد", "أسئلة لم يجد لها جواباً. أضف جوابها إلى أسئلة النظام فيجيب عنها."), panel("بلا جواب", null, table(["السؤال", "تكرر", "آخر مرة", ""], rows.map((g) => el("tr", {}, td(g.question), td(n(g.hits), "n"), td(day(g.last_at)), td(el("div", { class: "acts2" }, btn("أجب عنه", () => answerGap(g), "link"), btn("تجاهله", (e) => run(e.currentTarget, async () => { await S.adminResolveGap(g.question); await render(); }), "link"))))), "المساعد أجاب عن كل ما سُئل."))]; },
    async catalog() { await loadCatalog(); return [head("التطبيقات والكتب", "ما تنشره هنا يظهر في المتجر بصفحته وسلته ومساعده.", btn("كتاب جديد", () => productForm(null, "book"), "btn line sm"), btn("تطبيق جديد", () => productForm(null, "app"))), panel("الكتالوج", null, table(["الاسم", "النوع", "الحالة", "السعر", "الترتيب", ""], catalog.map((p) => el("tr", {}, td(p.slug === "bundle" ? el("b", { text: p.name }) : el("a", { href: `#app/${p.slug}` }, el("b", { text: p.name }))), td(p.kind === "book" ? "كتاب" : "تطبيق"), td(p.active === false ? tag("bad", "موقوف") : tag(...(STATUS[p.status] || ["", p.status]))), td((p.store_price_iqd || p.price_iqd) ? money(p.final_price_iqd || p.price_iqd) : "لم يُحدد", "n"), td(n(p.sort_order), "n"), td(el("div", { class: "acts2" }, btn("تعديل", () => productForm(p), "link"), p.slug !== "bundle" && btn("حذف", () => remove(p), "link"))))), "أضف أول تطبيق أو كتاب."))]; },
    async content() {
      const rows = await S.listPlatformSections(null), a = rows.find((s) => s.page_slug === "home" && s.section_key === "announcement"), bar = el("form", { class: "form", onsubmit: (e) => { e.preventDefault(); const d = new FormData(bar); run(e.submitter, async () => { await S.savePlatformSection({ page_slug: "home", section_key: "announcement", title: d.get("title"), body: d.get("body"), sort_order: 0, visible: d.get("visible") === "on" }); toast("حُفظ الإعلان."); await render(); }); } }, el("div", { class: "g2" }, field("العنوان", input("title", { value: a?.title || "", maxLength: 120, required: true })), field("النص", input("body", { value: a?.body || "", maxLength: 200 }))), el("div", { class: "checks" }, el("label", {}, input("visible", { type: "checkbox", checked: a ? a.visible : true }), "ظاهر للزوار")), el("div", {}, el("button", { class: "btn sm", type: "submit", text: "احفظ الإعلان" })));
      return [head("إعلان الموقع", "شريط يظهر أعلى الصفحة الرئيسية."), panel("نص الإعلان", null, bar)];
    },
    async users() {
      const rows = await S.listPlatformUsers(), orders = await S.adminOrders().catch(() => []), spent = new Map(); for (const o of paidOf(orders)) spent.set(o.email, (spent.get(o.email) || 0) + Number(o.total_iqd)); let q = "";
      const body = el("div", {}), draw = () => body.replaceChildren(table(["المستخدم", "انضم", "اشترى بـ", "الأدوار", ""], rows.filter((u) => `${u.email} ${u.username}`.toLowerCase().includes(q)).slice(0, 200).map((u) => el("tr", {}, td(el("span", {}, el("b", { text: u.username || "بلا اسم" }), el("small", { text: u.email }))), td(day(u.created_at)), td(spent.has(u.email) ? money(spent.get(u.email)) : "لم يشترِ", "n"), td([...(u.roles || []).map((r) => ROLE[r] || r), u.is_store_admin && "إدارة المتجر"].filter(Boolean).join("، ") || "مشترٍ"), td(el("div", { class: "acts2" }, btn("ملفه", () => customer(u.email), "link"), btn("الأدوار", () => roles(u, ROLE), "link"))))), "لا يوجد مستخدم بهذا الاسم.")); draw();
      return [head("المستخدمون", `${n(rows.length)} حساب، اشترى منهم ${n(spent.size)}`, btn("تنزيل Excel", () => csv("users", ["الاسم", "البريد", "انضم", "المدفوع"], rows.map((u) => [u.username, u.email, u.created_at, spent.get(u.email) || 0])), "btn line sm")), panel("الحسابات", el("input", { class: "inp", type: "search", placeholder: "ابحث بالاسم أو البريد", "aria-label": "بحث", style: { width: "min(100%,280px)" }, oninput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); } }), body)];
    },
    async audit() { const act = { created: "أضاف", updated: "عدّل", deleted: "حذف", sale_saved: "حدّث خصم", codes_generated: "ولّد أكواد", code_disabled: "عطّل كود", code_enabled: "فعّل كود", role_assigned: "منح دوراً", role_revoked: "سحب دوراً" }, rows = await S.listPlatformAudit(200); return [head("سجل العمليات", "كل تغيير في اللوحة مسجّل بمن نفّذه ومتى."), panel("آخر العمليات", null, table(["العملية", "على", "الوقت"], rows.map((a) => el("tr", {}, td(act[a.action] || a.action), td(a.entity_type === "product" ? nameOf(a.entity_id) : a.entity_id), td(moment(a.created_at)))), "لا توجد عمليات بعد."))]; },
  };
  const addChoice = () => open("ماذا تضيف؟", el("div", { class: "form" }, el("div", { class: "g2" }, btn("تطبيق", () => productForm(null, "app"), "btn"), btn("كتاب", () => productForm(null, "book"), "btn line"))));
  function trackHelp(slug, s) {
    const snippet = `<script src="https://sarh-site.vercel.app/sarh-track.js" data-product="${slug}" defer></script>`;
    return panel("ربط الإحصاءات", null, el("p", { class: "sub", text: s.devices || s.active_30 ? "التطبيق مربوط ويرسل بياناته." : "أضف هذا السطر إلى صفحة التطبيق ليبدأ عدّ النشطين والتثبيتات. لا يجمع أسماء ولا عناوين." }), el("div", { class: "row" }, el("code", { dir: "ltr", style: { "overflow-wrap": "anywhere" }, text: snippet }), btn("انسخ", async () => { try { await navigator.clipboard.writeText(snippet); toast("نُسخ السطر."); } catch { toast("حدده وانسخه يدوياً."); } }, "link")));
  }
  const answerGap = (g) => form("أضف الجواب", [field("السؤال", input("q", { value: g.question, required: true, maxLength: 200 })), field("الجواب", el("textarea", { name: "a", required: true, maxLength: 1200 })), field("يُضاف إلى أسئلة", select("product", slugOptions(false)))], "احفظ الجواب", async (d) => {
    await loadCatalog(); const p = catalog.find((x) => x.slug === d.get("product")); await S.adminSaveItem({ ...p, price_iqd: p.store_price_iqd ?? p.price_iqd, faq: [...(p.faq || []), { q: d.get("q"), a: d.get("a") }] }); await S.adminResolveGap(g.question); await loadCatalog(); await done("أُضيف الجواب.");
  });
  function roles(u, names) {
    open(`أدوار ${u.username || u.email}`, el("div", { class: "form" }, el("p", { class: "sub", text: "المدير يدير كل شيء عدا المالك. دور المالك لا يمنحه ولا يسحبه إلا مالك." }), el("div", { class: "rows" }, Object.entries(names).map(([r, text]) => { const has = u.roles?.includes(r); return el("div", { class: "bar", style: { "grid-template-columns": "1fr auto" } }, el("span", {}, text, has && el("small", { class: "sub", text: "  لديه الآن" })), btn(has ? "اسحب" : "امنح", (e) => run(e.currentTarget, async () => { await (has ? S.revokePlatformRole : S.assignPlatformRole)(u.id, r); await done(has ? "سُحب الدور." : "مُنح الدور."); }), has ? "btn line sm" : "btn sm")); }))));
  }

  /* ---- التنقل ---- */
  function nav() {
    const here = decodeURIComponent(location.hash.slice(1)) || "overview", go = (id, text) => el("a", { class: "go", href: `#${id}`, "aria-current": here === id ? "page" : null }, text, badges[id] ? el("em", { class: "num", text: n(badges[id]) }) : null);
    side.replaceChildren(el("a", { class: "brand", href: "index.html" }, el("img", { src: "assets/brand/arch.webp", alt: "", width: 42, height: 40 }), el("span", { text: "صَرح" })), go("overview", "نظرة عامة"),
      el("h2", { text: "الأنظمة" }), ...products().map((p) => el("a", { class: "go", href: `#app/${p.slug}`, "aria-current": here === `app/${p.slug}` ? "page" : null, style: vars(p) }, el("i", {}, el("img", { src: coverOf(p), alt: "" })), p.name)), go("catalog", "إضافة وتعديل"),
      el("h2", { text: "البيع" }), go("sales", "المبيعات"), go("orders", "الطلبات"), go("codes", "أكواد التفعيل"), go("coupons", "الخصومات"), go("refunds", "الاسترجاع"),
      el("h2", { text: "الناس" }), go("users", "المستخدمون"), go("messages", "الرسائل"), go("reviews", "التقييمات"), go("assistant", "أسئلة المساعد"),
      el("h2", { text: "الموقع" }), go("content", "الإعلان"), go("audit", "سجل العمليات"),
      el("div", { class: "foot-nav" }, el("a", { class: "go", href: "account.html", text: "حسابي كمشترٍ" }), el("button", { class: "go", type: "button", text: "خروج", onclick: async (e) => { await run(e.currentTarget, () => S.signOut()); location.replace("account.html"); } })));
  }
  async function loadCatalog() { catalog = await S.adminCatalog(); }
  async function render() {
    const mine = ++turn, [name, arg] = decodeURIComponent(location.hash.slice(1) || "overview").split("/"), page = Object.hasOwn(pages, name) ? pages[name] : pages.overview; nav(); view.setAttribute("aria-busy", "true");
    try { if (["app", "coupons", "overview"].includes(name)) await loadCatalog(); if (name !== "app") tabFor = ""; const nodes = await page(arg); if (mine === turn) view.replaceChildren(...[demo && el("p", { class: "demo-flag", text: "بيانات تجريبية: الأرقام والأسماء والأكواد هنا غير حقيقية، ولا يُحفظ شيء." }), ...nodes].filter(Boolean)); }
    catch (error) { if (mine === turn) view.replaceChildren(head("تعذّر التحميل", say(error, "تحقق من الاتصال ثم أعد المحاولة.")), btn("أعد المحاولة", render)); }
    finally { if (mine === turn) view.removeAttribute("aria-busy"); }
  }
  addEventListener("hashchange", () => { side.classList.remove("open"); dialog.open && dialog.close(); scrollTo(0, 0); render(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog && !dialog.querySelector("form")) dialog.close(); });

  (async () => {
    const fail = (text) => { status.textContent = text; $("loginLink").hidden = !!document.querySelector("#gatekeeper .row"); side.hidden = true; document.body.style.gridTemplateColumns = "1fr"; };
    if (!S?.isConfigured()) return fail("إعداد القاعدة غير مكتمل.");
    try {
      const session = await S.currentUser(); if (!session?.user) return fail("ادخل بالحساب الذي يملك صلاحية الإدارة.");
      await loadCatalog();
    } catch (error) { return fail(/غير مصرح/.test(error?.message) ? "هذا الحساب لا يملك صلاحية الإدارة." : /schema cache|does not exist|Could not find/i.test(error?.message) ? (status.after(el("div", { class: "row" }, el("a", { class: "btn", href: "admin-classic.html", text: "اللوحة السابقة: طلبات وخصومات" }), el("a", { class: "btn line", href: "platform-admin-classic.html", text: "اللوحة السابقة: أنظمة ومستخدمون" }))), "اللوحة الجديدة تنتظر تحديث قاعدة البيانات. استعمل اللوحة السابقة إلى ذلك الحين.") : say(error, "تعذّر فتح اللوحة. أعد المحاولة.")); }
    $("gatekeeper").hidden = true; view.hidden = false;
    document.body.append(el("button", { class: "ib menu-btn", type: "button", "aria-label": "القائمة", "aria-controls": "side", onclick: () => side.classList.toggle("open") }, icon("menu"))); await render();
  })();
})();
