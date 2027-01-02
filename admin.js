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
  const coverOf = (p) => C.get(p.slug)?.icon ? src(C.get(p.slug).icon) : src((C.safeUrl(p.image_url) || "") || (C.get(p.slug) ? C.coverOf(C.get(p.slug)) : "assets/brand/arch.webp"));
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
  const say = (error, fallback = "تعذّر تنفيذ الطلب.") => { console.error(error); const m = String(error?.message || ""); if (error?.code === "PGRST202") return "هذه الصفحة تنتظر تحديث قاعدة البيانات، ثم تعمل من نفسها."; return /[\u0600-\u06FF]/.test(m) ? m : fallback; };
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
  function bars(rows, fmt = n) { const max = Math.max(...rows.map((r) => r[1]), 1); return el("div", { class: "bars" }, rows.map(([label, v]) => el("div", { class: "bar", title: `${label}: ${fmt(v)}` }, el("span", { text: label }), el("span", {}, el("i", { style: { width: `${(v / max) * 100}%` } })), el("span", { class: "num", text: fmt(v) })))); }
  const kpis = (list) => el("div", { class: "kpis", style: { "--n": String(list.length === 8 ? 4 : list.length) } }, list.map(([label, value, sub]) => el("div", { class: "kpi" }, el("b", { class: "num", text: value }), el("span", { text: label }), sub && el("small", { text: sub }))));
  /* مقياس تختاره فيتبدل الرسم تحته، مع المدة السابقة بخط متقطع. metrics: [المفتاح, الاسم, القيمة, تنسيق, now[], was[], شرح] */
  const NS = "http://www.w3.org/2000/svg", svgEl = (tagName, attrs, text) => { const e = document.createElementNS(NS, tagName); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
  const total = (list) => list.reduce((a, v) => a + v, 0);
  function delta(now, was) {
    const a = total(now), b = total(was); if (!b) return el("em", { class: "chg flat", text: a ? "جديد" : "لا حركة" });
    const c = Math.round((a - b) / b * 100); return el("em", { class: `chg ${c > 0 ? "up" : c < 0 ? "down" : "flat"}`, title: "مقارنة بالمدة السابقة نفسها", text: c === 0 ? "كما كان" : `${c > 0 ? "زاد" : "نقص"} ${n(Math.abs(c))}%` });
  }
  function spark(values) { const W = 110, H = 30, max = Math.max(...values, 1), svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "spark", "aria-hidden": "true", preserveAspectRatio: "none" }), at = (v, i) => `${(i * W / Math.max(1, values.length - 1)).toFixed(1)},${(H - 2 - v / max * (H - 5)).toFixed(1)}`; svg.append(svgEl("polyline", { points: values.map(at).join(" ") })); return svg; }
  let metricNow = "";
  function trend(metrics, dates, key = "") {
    const box = el("div", { class: "plot" }), strip = el("div", { class: "metrics", role: "group", "aria-label": "اختر المقياس" });
    const draw = (id) => {
      const [, label, , fmt, now, was] = metrics.find((m) => m[0] === id) || metrics[0]; metricNow = id;
      const W = Math.max(300, Math.min(1060, innerWidth - (innerWidth > 900 ? 370 : 74))), H = innerWidth < 600 ? 220 : 270, L = 46, B = 26, T = 14, peak = Math.max(...now, ...was, 0), raw = Math.max(peak, 4) / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((v) => v >= raw && (p > 1 || Number.isInteger(v))) || 10 * p, max = step * 4;
      const x = (i) => L + i * (W - L - 8) / Math.max(1, now.length - 1), y = (v) => T + (1 - v / max) * (H - T - B), line = (list) => list.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
      const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${label} خلال ${now.length} يوماً، أعلى قيمة ${fmt(peak)}` });
      for (let i = 0; i <= 4; i++) { const v = step * i; svg.append(svgEl("line", { class: "grid", x1: L, x2: W - 8, y1: y(v), y2: y(v) }), svgEl("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, v >= 1e6 ? `${v / 1e6}M` : v >= 1e3 ? `${v / 1e3}K` : n(v))); }
      const every = Math.ceil(now.length / (W < 500 ? 5 : 8)); dates.forEach((d, i) => { if (i % every === 0) svg.append(svgEl("text", { x: x(i), y: H - 4, "text-anchor": "middle" }, `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`)); });
      if (was.some(Boolean)) svg.append(svgEl("path", { class: "old", d: line(was) }));
      svg.append(svgEl("path", { class: "ar", d: `${line(now)}L${x(now.length - 1)},${y(0)}L${x(0)},${y(0)}Z` }), svgEl("path", { class: "ln", d: line(now) }));
      const cross = svgEl("line", { class: "cross", y1: T, y2: y(0), visibility: "hidden" }), dot = svgEl("circle", { class: "dot", r: 5, visibility: "hidden" }), tip = el("div", { class: "tip", hidden: true }); svg.append(cross, dot);
      const at = (i) => { cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(now[i])); [cross, dot].forEach((e) => e.setAttribute("visibility", "visible")); tip.hidden = false; tip.replaceChildren(el("b", { class: "num", text: fmt(now[i]) }), day(dates[i]), el("small", { text: `قبلها: ${fmt(was[i] || 0)}` })); tip.style.left = `${Math.min(88, Math.max(14, x(i) / W * 100))}%`; };
      const chart = el("div", { class: "chart", style: { "--h": `${H}px` }, onpointermove: (e) => { const q = svg.getBoundingClientRect(); at(Math.max(0, Math.min(now.length - 1, Math.round(((e.clientX - q.left) / q.width * W - L) / ((W - L - 8) / Math.max(1, now.length - 1)))))); }, onpointerleave: () => { tip.hidden = true; [cross, dot].forEach((e) => e.setAttribute("visibility", "hidden")); } }, svg, tip);
      box.replaceChildren(...(peak ? [chart, el("div", { class: "legend2" }, el("span", {}, el("i"), `آخر ${n(now.length)} يوماً`), was.some(Boolean) && el("span", {}, el("i", { class: "old" }), `${n(now.length)} يوماً قبلها`), el("details", {}, el("summary", { text: "الأرقام في جدول" }), table(["اليوم", label, "قبلها"], dates.map((d, i) => el("tr", {}, td(day(d)), td(fmt(now[i]), "n"), td(fmt(was[i] || 0), "n"))).reverse(), "")))] : [none("لا حركة في هذه المدة بعد. يبدأ الرسم مع أول رقم.")]));
      strip.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.key === id)));
    };
    strip.append(...metrics.map(([id, label, value, , now, was, hint]) => el("button", { type: "button", "data-key": id, onclick: () => draw(id) }, el("span", { class: "lbl", text: label }), el("b", { class: "num", text: value }), el("span", { class: "under" }, delta(now, was), hint && el("small", { text: hint })), spark(now))));
    draw(metrics.some((m) => m[0] === (key || metricNow)) ? key || metricNow : metrics[0][0]); return el("section", { class: "panel trend" }, strip, box);
  }
  const strip = (list) => el("dl", { class: "strip" }, list.filter(Boolean).map(([label, value, sub]) => el("div", {}, el("dt", { text: label }), el("dd", {}, el("b", { class: "num", text: value }), sub && el("small", { text: sub })))));
  /* مراحل متناقصة، ونسبة كل مرحلة من التي قبلها */
  function funnel(rows) { const top = Math.max(rows[0][1], 1); return el("ol", { class: "funnel" }, rows.map(([label, v], i) => el("li", {}, el("i", { style: { height: `${Math.max(6, Math.min(100, v / top * 100))}%` } }), el("b", { class: "num", text: n(v) }), el("span", { text: label }), el("small", { text: i ? rows[i - 1][1] ? `${Math.round(v / rows[i - 1][1] * 100)}% ممن قبلهم` : "" : "البداية" })))); }
  const cut = (series, key) => { const all = series.map((d) => Number(d[key]) || 0); return [all.slice(-days), all.slice(-2 * days, -days)]; };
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
  function couponForm(c, slug, pre = {}) {
    const picked = new Set(c?.products || (slug ? [slug] : []));
    form(c ? `تعديل ${c.code}` : "كود خصم جديد", [
      el("div", { class: "g2" }, field("الكود", input("code", { id: "couponCode", value: c?.code || pre.code || "", required: true, maxLength: 40, dir: "ltr", readOnly: !!c, pattern: "[A-Za-z0-9][A-Za-z0-9_\\-]{2,39}", placeholder: "EID10" }), "أحرف إنجليزية وأرقام. كود 100% بلا بريد: 10 أحرف على الأقل"), el("div", { class: "g2" }, field("نوع الخصم", select("type", [["percent", "نسبة %"], ["fixed", "مبلغ د.ع"]], c?.discount_type)), field("القيمة", input("value", { type: "number", min: 1, max: 1000000, value: c?.discount_value || pre.value || 10, required: true })))),
      el("div", { class: "g2" }, field("أقل قيمة للسلة (د.ع)", input("min", { type: "number", min: 0, value: c?.min_subtotal_iqd || 0 })), field("أقصى عدد استخدامات", input("max", { type: "number", min: 1, value: c?.max_redemptions ?? "" }), "اتركه فارغاً بلا حد")),
      el("div", { class: "g2" }, field("يبدأ", input("from", { type: "datetime-local", value: local(c?.valid_from) })), field("ينتهي", input("until", { type: "datetime-local", value: local(c?.valid_until) }))),
      field("لشخص واحد (اختياري)", input("only", { type: "email", dir: "ltr", value: c?.only_email || pre.email || "", placeholder: "name@example.com" }), "لا يعمل الكود إلا في حساب هذا البريد"),
      !c && btn("ولّد كوداً يصعب تخمينه", () => { const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; $("couponCode").value = `SR-${[...crypto.getRandomValues(new Uint8Array(10))].map((x) => A[x % A.length]).join("")}`; }, "link"),
      el("p", { class: "sub", text: "خصم 100% لا يمر على Wayl. يأخذ المشتري سلته مجاناً، ويُحسب عميلاً في الأرقام." }),
      el("fieldset", {}, el("legend", { text: "ينطبق على" }), el("div", { class: "checks" }, slugOptions().map(([s, text]) => el("label", {}, input("products", { type: "checkbox", value: s, checked: picked.has(s) }), text))), el("small", { text: "إن لم تختر شيئاً شمل الكود كل الأنظمة." })),
      el("div", { class: "checks" }, el("label", {}, input("active", { type: "checkbox", checked: c ? c.active : true }), "الكود يعمل")),
    ], "احفظ الكود", async (d) => { const r = await S.saveAdminCoupon({ p_code: d.get("code"), p_discount_type: d.get("type"), p_discount_value: Number(d.get("value")), p_active: d.get("active") === "on", p_valid_from: iso(d.get("from")), p_valid_until: iso(d.get("until")), p_min_subtotal_iqd: Number(d.get("min") || 0), p_max_redemptions: d.get("max") === "" ? null : Number(d.get("max")), p_products: d.getAll("products"), p_only_email: d.get("only") || "" }); await done(`حُفظ كود ${r.code}.`); });
  }
  const couponToggle = (c) => S.saveAdminCoupon({ p_code: c.code, p_discount_type: c.discount_type, p_discount_value: Number(c.discount_value), p_active: !c.active, p_valid_from: c.valid_from || null, p_valid_until: c.valid_until || null, p_min_subtotal_iqd: Number(c.min_subtotal_iqd || 0), p_max_redemptions: c.max_redemptions ?? null, p_products: c.products || [], p_only_email: c.only_email || "" });
  function couponState(c) { if (!c.active) return tag("bad", "معطّل"); if (c.valid_until && new Date(c.valid_until) <= Date.now()) return tag("warn", "منتهٍ"); if (c.max_redemptions != null && c.redeemed_count >= c.max_redemptions) return tag("warn", "استُهلك"); if (c.valid_from && new Date(c.valid_from) > Date.now()) return tag("info", "لم يبدأ"); return tag("ok", "يعمل"); }
  function couponsPanel(all, slug) {
    const rows = all.filter((c) => !slug || !c.products?.length || c.products.includes(slug));
    return panel("أكواد الخصم", btn("كود خصم جديد", () => couponForm(null, slug)), table(["الكود", "الخصم", "الحالة", "الاستخدام", "ينطبق على", "ينتهي", ""], rows.map((c) => el("tr", {}, td(el("b", { class: "num", text: c.code }), c.only_email && el("small", { dir: "ltr", text: c.only_email })), td(c.discount_type === "percent" ? `${n(c.discount_value)}%` : money(c.discount_value), "n"), td(couponState(c)), td(c.max_redemptions == null ? n(c.redeemed_count) : `${n(c.redeemed_count)} من ${n(c.max_redemptions)}`, "n"), td(c.products?.length ? c.products.map(nameOf).join("، ") : "كل الأنظمة"), td(c.valid_until ? day(c.valid_until) : "بلا انتهاء"),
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
      price && p.status === "published" ? el("p", { class: "sub", text: `هذا هو المبلغ الذي يُرسل إلى Wayl عند الشراء. يتغير فور حفظك سعراً أو خصماً جديداً.` }) : "",
      saleOn(p) ? el("p", { class: "sub", text: `قبل الخصم ${money(price)}${p.sale.label ? `، ${p.sale.label}` : ""}${p.sale.ends_at ? `، حتى ${day(p.sale.ends_at)}` : ""}` }) : price ? el("p", { class: "sub", text: p.sale?.active && p.sale.starts_at && new Date(p.sale.starts_at) > Date.now() ? `خصم مجدول يبدأ ${moment(p.sale.starts_at)}` : "لا يوجد خصم على السعر الآن." }) : "",
      price ? el("div", { class: "row" }, btn(p.sale?.active ? "عدّل الخصم" : "حدد خصماً", () => saleForm(p)), p.sale?.active && btn("أوقف الخصم", (e) => run(e.currentTarget, async () => { const s = p.sale; await S.adminSaveSale({ product: p.slug, type: s.sale_type, value: s.sale_value, label: s.label, starts: s.starts_at, ends: s.ends_at, active: false }); toast("توقف الخصم."); await render(); }), "btn line sm")) : "");
  }

  /* ---- أدوات مشتركة ---- */
  const PAID = ["paid", "partially_refunded"], paidOf = (rows) => rows.filter((o) => PAID.includes(o.status)), sumOf = (rows, key = "total_iqd") => rows.reduce((a, o) => a + Number(o[key] || 0), 0);
  /* نسخة كاملة في ملف واحد. الأكواد فيها مشفرة، لكنها تحمل أسماء وبريد العملاء */
  async function backup(button) {
    await run(button, async () => {
      const data = await S.adminBackup(), url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
      el("a", { href: url, download: `sarh-backup-${new Date().toISOString().slice(0, 10)}.json` }).click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      try { localStorage.setItem("sarh-backup-at", String(Date.now())); } catch { /* التخزين مغلق */ }
      toast("نُزّلت النسخة. احفظها في مكان خاص، ففيها بريد عملائك.");
    });
  }
  const backupNote = () => { let at = 0; try { at = Number(localStorage.getItem("sarh-backup-at")); } catch { /* مغلق */ } const days = at ? Math.floor((Date.now() - at) / 864e5) : null; return `${days === null ? "لم تأخذ نسخة من هذا الجهاز بعد." : days < 1 ? "أخذت نسخة اليوم." : `آخر نسخة من هذا الجهاز قبل ${days} ${days < 11 ? "أيام" : "يوماً"}.`} خذ واحدة كل أسبوع.`; };
  function csv(name, cols, rows) {
    const cell = (v) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; }; // العلامة تمنع Excel من تنفيذ النص كمعادلة
    const url = URL.createObjectURL(new Blob([`\ufeff${[cols, ...rows].map((r) => r.map(cell).join(",")).join("\n")}`], { type: "text/csv" }));
    el("a", { href: url, download: `sarh-${name}-${new Date().toISOString().slice(0, 10)}.csv` }).click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const since = (v) => { const m = Math.max(1, Math.round((Date.now() - new Date(v)) / 6e4)); const ago = (c, one, two, few, many) => `قبل ${c === 1 ? one : c === 2 ? two : `${n(c)} ${c < 11 ? few : many}`}`;
    return m < 60 ? ago(m, "دقيقة", "دقيقتين", "دقائق", "دقيقة") : m < 1440 ? ago(Math.round(m / 60), "ساعة", "ساعتين", "ساعات", "ساعة") : m < 43200 ? ago(Math.round(m / 1440), "يوم", "يومين", "أيام", "يوماً") : day(v); };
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
  const isGift = (o) => Number(o.total_iqd) === 0, codeName = (code) => /^GIFT-[0-9A-F]{24}$/.test(code || "") ? "إهداء" : `كود ${code}`, paidText = (o) => isGift(o) ? "مجاناً" : money(o.total_iqd), stateTag = (o) => o.status === "paid" && isGift(o) ? tag("info", "هدية") : tag(...(ORDER[o.status] || ["", o.status]));
  const voidBox = (o) => { const node = form(isGift(o) ? "إلغاء هدية" : "إلغاء بيع يدوي", [el("p", { text: `يتوقف ${(o.items || []).join("، ")} عند ${o.email}${isGift(o) ? "" : `، ويخرج مبلغ ${money(o.total_iqd)} من إيرادك`}. يبقى الطلب في القائمة ملغى. لا يمكن التراجع.` }), field("السبب", input("reason", { maxLength: 200, placeholder: "مثال: سُجّل مرتين" }))],
    isGift(o) ? "ألغِ الهدية" : "ألغِ البيع", async (d) => { await S.adminVoidSale(o.id, d.get("reason")); await done(isGift(o) ? "أُلغيت الهدية وتوقف ترخيصها." : "أُلغي البيع وتوقف كوده."); }); node.querySelector(".btn.line").textContent = "أبقِه"; };
  const orderRows = (rows) => table(["الطلب", "المشتري", "الأنظمة", "الحالة", "المبلغ", "التاريخ"], rows.map((o) => el("tr", {}, td(btn(String(o.reference || o.id).slice(0, 17), () => orderBox(o), "link num")), td(btn(o.email, () => customer(o.email), "link")), td((o.items || []).join("، ")), td(stateTag(o)), td(el("span", {}, paidText(o), o.coupon_code && el("small", { text: codeName(o.coupon_code) })), "n"), td(new Date(o.paid_at || o.created_at).toLocaleDateString("en-GB"), "when"))), "لا توجد طلبات بعد. تظهر هنا فور تفعيل الدفع.");
  const orderBox = (o) => open("تفاصيل الطلب", el("div", { class: "form" }, el("div", {}, stateTag(o)), el("dl", { class: "facts" }, [["المرجع", o.reference || o.id], ["المشتري", o.email], ["الأنظمة", (o.items || []).join("، ")], ["قبل الخصم", money(o.subtotal_iqd ?? o.total_iqd)], ["الخصم", Number(o.discount_iqd) ? `${money(o.discount_iqd)}${o.coupon_code ? `، ${codeName(o.coupon_code)}` : ""}` : "لا يوجد"], ["المدفوع", paidText(o)], ["أُنشئ", moment(o.created_at)], ["دُفع", o.paid_at ? moment(o.paid_at) : "لم يُدفع"]].flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })])), el("div", { class: "row", style: { "margin-top": "0" } }, btn("ملف العميل", () => customer(o.email)), o.can_void && btn(isGift(o) ? "ألغِ الهدية" : "ألغِ هذا البيع", () => voidBox(o), "btn line sm"), btn("إغلاق", () => dialog.close(), "btn line sm"))));
  const CAP = 200, later = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  function ordersPanel(rows, title = "كل الطلبات", slug = null) {
    const first = rows, full = rows.length >= CAP; let turn = 0;
    const reach = later(async () => { const mine = ++turn; try { const got = q ? await S.adminOrders(slug, q) : first; if (mine === turn) { rows = got; draw(); } } catch { /* يبقى ما وُجد في القائمة */ } });
    let state = "all", q = ""; const body = el("div", {}), hit = () => rows.filter((o) => (state === "all" || o.status === state) && `${o.email} ${o.reference} ${(o.items || []).join(" ")} ${o.coupon_code || ""}`.toLowerCase().includes(q));
    const used = Object.keys(ORDER).filter((k) => rows.some((o) => o.status === k)), segs = el("div", { class: "segs" }, ["all", ...used].map((k) => el("button", { type: "button", "data-f": k, text: `${k === "all" ? "الكل" : ORDER[k][1]} ${n(k === "all" ? rows.length : rows.filter((o) => o.status === k).length)}`, onclick: () => { state = k; draw(); } })));
    const draw = () => { const shown = hit(); body.replaceChildren(rows.length && !shown.length ? none("لا طلب يطابق بحثك.") : orderRows(shown)); segs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === state))); }; draw();
    return panel(title, rows.length ? btn("تنزيل Excel", () => csv("orders", ["المرجع", "المشتري", "الأنظمة", "الحالة", "قبل الخصم", "الخصم", "المدفوع", "الكود", "أُنشئ", "دُفع"], hit().map((o) => [o.reference, o.email, (o.items || []).join("، "), ORDER[o.status]?.[1] || o.status, o.subtotal_iqd, o.discount_iqd, o.total_iqd, o.coupon_code, o.created_at, o.paid_at])), "btn line sm") : null, rows.length ? el("div", { class: "tools" }, segs, finder("ابحث ببريد أو مرجع أو نظام", (v) => { q = v; draw(); if (full) reach(); })) : null, body, full ? el("p", { class: "sub", text: `القائمة لآخر ${CAP} طلب، والبحث يصل إلى كل الطلبات.` }) : null);
  }
  /* بيع استلمت ثمنه خارج بوابة الدفع: يصدر كوده وبطاقته كأي شراء */
  function saleBox(email = "") {
    const key = crypto.randomUUID();
    form("بيع يدوي", [el("p", { class: "sub", text: "سجّله بعد أن تستلم المبلغ. يصدر الكود، وتصل بطاقته إلى بريد المشتري، ويظهر في مشترياته. إن لم يكن له حساب أُنشئ له." }),
      el("div", { class: "g2" }, field("بريد المشتري", input("email", { type: "email", required: true, dir: "ltr", value: email })), field("اسمه (اختياري)", input("name", { maxLength: 60 }))),
      el("fieldset", {}, el("legend", { text: "ماذا اشترى؟" }), el("div", { class: "checks" }, slugOptions().filter(([s]) => s === "bundle" || catalog.find((p) => p.slug === s)?.store_active).map(([s, text]) => el("label", {}, input("products", { type: "checkbox", value: s }), text)))),
      el("div", { class: "g2" }, field("كود خصم (اختياري)", input("coupon", { maxLength: 40, dir: "ltr" })), field("ملاحظة لك", input("note", { maxLength: 200, placeholder: "مثال: استلمت نقداً" }))), el("div", { class: "checks" }, el("label", {}, input("sure", { type: "checkbox", required: true }), "استلمت المبلغ"))],
    "سجّل وأرسل الكود", async (d) => { if (!d.getAll("products").length) throw new Error("اختر نظاماً واحداً على الأقل."); const r = await S.support("manual-sale", { email: d.get("email"), products: d.getAll("products"), key, name: d.get("name"), coupon: d.get("coupon"), note: d.get("note") }); await done(`سُجّل البيع ${r.reference} بمبلغ ${money(r.total_iqd)}. ${r.mailed ? "خرجت البطاقة إلى بريد المشتري." : "الكود في حسابه، والبريد لم يُرسل بعد."}`); });
  }
  /* هدية: خصم 100% لشخص بعينه. له حساب وكود وبطاقة، وطلب بصفر، ولا علاقة لها ببوابة الدفع */
  function giftBox(email = "") {
    const key = crypto.randomUUID();
    form("إهداء بخصم 100%", [el("p", { class: "sub", text: "يصله الكود ببطاقة على بريده، ويُحسب عميلاً وترخيصاً في أرقامك بإيراد صفر. لا يُرسل شيء إلى Wayl. إن لم يكن له حساب أُنشئ له." }),
      el("div", { class: "g2" }, field("بريده", input("email", { type: "email", required: true, dir: "ltr", value: email })), field("اسمه (اختياري)", input("name", { maxLength: 60 }))),
      el("fieldset", {}, el("legend", { text: "ماذا تهديه؟" }), el("div", { class: "checks" }, slugOptions().filter(([s]) => s === "bundle" || catalog.find((p) => p.slug === s)?.store_active).map(([s, text]) => el("label", {}, input("products", { type: "checkbox", value: s }), text)))),
      field("ملاحظة لك (اختياري)", input("note", { maxLength: 200, placeholder: "مثال: ساعدني في التجربة" }))],
    "أهدِه الآن", async (d) => { const products = d.getAll("products"); if (!products.length) throw new Error("اختر نظاماً واحداً على الأقل."); const coupon = await S.adminGiftCode(d.get("email")), r = await S.support("manual-sale", { email: d.get("email"), products, key, name: d.get("name"), coupon, note: `هدية. ${d.get("note") || ""}`.trim() }); if (Number(r.total_iqd) !== 0) throw new Error("لم تُسجّل الهدية بصفر. راجع الطلبات."); await done(`وصلت الهدية إلى ${d.get("email")}. ${r.mailed ? "خرجت البطاقة إلى بريده." : "الكود في حسابه، والبريد لم يُرسل بعد."}`); });
  }
  const policyForm = (p, kind, text, r) => form(`${text}، ${p.name}`, [field("النص", el("textarea", { name: "body", required: true, minLength: 10, maxLength: 12000, rows: 11, value: r?.body || "" }), "اترك سطراً فارغاً بين الفقرات"), field("ما الذي تغيّر؟", input("note", { maxLength: 300, value: "", placeholder: "سطر واحد يراه من يملك التطبيق" })), el("div", { class: "checks" }, el("label", {}, input("published", { type: "checkbox", checked: r ? r.published : true }), "منشور"))], "احفظ وانشر", async (d) => { await S.adminSavePolicy({ product: p.slug, kind, body: d.get("body"), note: d.get("note"), published: d.get("published") === "on" }); await done("حُفظ النص، وتغيّر في الموقع والتطبيقات المربوطة."); });
  /* ---- طلبات العملاء ---- */
  const ASK = { code: "استبدال كود", email: "تغيير بريد", question: "رسالة" }, ASKED = { new: ["warn", "جديد"], open: ["info", "قيد المتابعة"], waiting: ["info", "ينتظر العميل"], done: ["ok", "انتهى"], rejected: ["bad", "مرفوض"], cancelled: ["", "ألغاه العميل"] }, WHY = { phone_lost: "ضاع الهاتف أو سُرق", code_leaked: "وصل الكود لغيره", device_changed: "غيّر جهازه", email_changed: "يريد بريداً آخر", email_stolen: "سُرق البريد أو اختُرق", problem: "مشكلة", other: "" };
  const needsMe = (r) => r.status === "new" || (r.status === "open" && r.messages.at(-1)?.author === "user"); let askAt = "";
  const mailNote = (r, ok) => toast(r.mailed === false ? `${ok} البريد لم يُرسل، وسيراه العميل في حسابه.` : ok);
  function askView(r) {
    const over = ["done", "rejected", "cancelled"].includes(r.status), text = el("textarea", { class: "inp", rows: 3, maxLength: 2000, "aria-label": "ردّك", placeholder: "اكتب ردّك. يصل إلى حسابه وبريده." }), act = (task, ok) => async (e) => run(e.currentTarget, async () => { mailNote(await task() || {}, ok); await render(); });
    const send = (state) => async (e) => { if (!text.value.trim()) return text.focus(); await run(e.currentTarget, async () => { mailNote(await S.support("reply", { request: r.id, body: text.value, status: state }), "وصل ردّك."); await render(); }); };
    const p = r.proof || {}, checks = r.kind !== "email" || !Object.keys(p).length ? null : el("div", { class: "proof" }, el("b", { text: "ما يؤكد أن الحساب له" }), el("ul", {}, [["account", "البريد القديم مسجّل في صَرح"], ["order_ok", `رقم الطلب${p.order ? ` (${p.order})` : ""} يطابق مشترياته`], ["tail_ok", `آخر أربع خانات${p.tail ? ` (${p.tail})` : ""} تطابق كوده`], ["name", "الاسم الذي كتبه"]].filter(([k]) => p[k] != null).map(([k, label]) => typeof p[k] === "boolean" ? el("li", { class: p[k] ? "yes" : (k === "order_ok" && !p.order) || (k === "tail_ok" && !p.tail) ? "" : "no", text: p[k] ? label : `${label}: ${(k === "order_ok" && !p.order) || (k === "tail_ok" && !p.tail) ? "لم يكتبه" : "لا"}` }) : el("li", { text: `${label}: ${p[k]}` }))), p.account === false && el("p", { class: "sub", text: "لا حساب بهذا البريد القديم، فلا يمكن نقل شيء. اسأله عن بريد آخر." }));
    const main = over ? null : r.kind === "code" ? btn("استبدل الكود وأرسله", () => confirmBox("استبدال الكود؟", `يُلغى كود ${nameOf(r.product_slug)} القديم فوراً، وتصل بطاقة الكود الجديد إلى ${r.email}.`, "استبدله", async () => { mailNote(await S.support("replace-code", { request: r.id }), "صدر الكود الجديد."); await render(); })) : r.kind === "email" && (r.user_id || p.account) ? btn(r.link_sent ? "أعد إرسال رابط التثبيت" : "وافق وأرسل رابط التثبيت", () => confirmBox("الموافقة على تغيير البريد؟", `يصل رابط إلى ${r.new_email}. بعد فتحه ينتقل الحساب بمشترياته إليه، ويتوقف البريد القديم. وافق فقط إن تأكدت أنه صاحب الحساب.`, "وافق وأرسل", async () => { mailNote(await S.support("approve-email", { request: r.id }), "أُرسل رابط التثبيت."); await render(); })) : null;
    return el("article", {}, el("header", {}, el("div", {}, el("h2", { text: `${ASK[r.kind]}${r.product_slug ? `، ${nameOf(r.product_slug)}` : ""}` }), el("p", { class: "sub" }, el("bdi", { text: r.reference }), `، ${moment(r.created_at)}`)), tag(...(ASKED[r.status] || ["", r.status]))),
      el("dl", { class: "facts" }, [["العميل", r.user_id ? btn(r.email, () => customer(r.email), "link") : el("bdi", { text: r.email || "غير معروف" })], WHY[r.reason] && ["السبب", WHY[r.reason]], r.new_email && ["البريد الجديد", el("bdi", { text: r.new_email })], r.kind === "code" && ["الترخيص", r.frozen ? "أوقفه العميل، وينتظر كوداً جديداً" : r.license === "active" ? "فعّال" : r.license === "frozen" ? "متوقف" : "لم يُفعّل بعد"]].filter(Boolean).flatMap(([k, v]) => [el("dt", { text: k }), el("dd", {}, v)])), checks,
      el("div", { class: "thread2" }, r.messages.map((m) => el("div", { class: `by-${m.author}` }, el("p", { text: m.body }), el("small", { text: `${{ admin: "أنت", user: "العميل", system: "النظام" }[m.author]}، ${moment(m.at)}` })))),
      r.status === "cancelled" ? null : el("div", { class: "reply2" }, text, el("div", { class: "row", style: { "margin-top": "0" } }, main, btn("أرسل الرد", send(null), main ? "btn line sm" : "btn sm"), !over && r.kind === "question" && btn("ردّ وأنهِ", send("done"), "btn line sm"), !over && btn(r.kind === "question" ? "أنهِ بلا رد" : "ارفض الطلب", r.kind === "question" ? act(() => S.support("reply", { request: r.id, status: "done" }), "انتهى الطلب.") : () => form("رفض الطلب", [el("p", { text: r.frozen ? "يعود الترخيص للعمل ويصل السبب إلى العميل." : "يصل السبب إلى العميل." }), field("السبب", el("textarea", { name: "why", required: true, maxLength: 1000 }))], "ارفض", async (d) => { await S.support("reply", { request: r.id, body: d.get("why"), status: "rejected" }); await done("رُفض الطلب ووصل السبب."); }), "link"))));
  }
  /* تراخيص العميل وأكواده، مع الإيقاف والاستبدال */
  function held(email, file) {
    const slugs = [...new Set([...file.licenses, ...file.codes].map((l) => l.product_slug))]; if (!slugs.length) return el("p", { class: "sub", text: "لا يملك ترخيصاً ولا كوداً." });
    const act = (task, ok) => (e) => run(e.currentTarget, async () => { mailNote(await task() || {}, ok); await customer(email); });
    return el("div", {}, el("h3", { text: "تطبيقاته" }), slugs.map((s) => { const l = file.licenses.find((x) => x.product_slug === s && x.status !== "revoked") || file.licenses.find((x) => x.product_slug === s), c = file.codes.find((x) => x.product_slug === s && x.status !== "revoked"), state = l?.status === "frozen" ? ["bad", "متوقف"] : l?.status === "active" ? ["ok", l.kind === "trial" ? "تجربة" : "فعّال"] : c ? ["warn", "كود لم يُفعّل"] : ["", "مسحوب"];
      return el("div", { class: "prow" }, el("div", {}, el("b", { text: nameOf(s) }), " ", tag(...state), c && el("small", {}, el("bdi", { class: "num", text: `SARH-…-${c.preview || "????"}` }), c.mail && `، البريد: ${{ sent: "وصل", pending: "في الانتظار", failed: "لم يصل", failed_final: "لم يصل" }[c.mail] || "لم يُطلب"}`)), el("div", { class: "acts2" }, l && ["active", "frozen"].includes(l.status) && btn(l.status === "frozen" ? "أعد تشغيله" : "أوقفه", act(() => S.adminFreeze(email, s, l.status !== "frozen"), l.status === "frozen" ? "عاد الترخيص." : "توقف الترخيص."), "link"), c && btn("أرسل البطاقة", act(async () => { const r = await S.resendActivationEmail(c.id); return { mailed: r.status === "sent" }; }, "أُرسلت البطاقة."), "link"), c && btn("استبدل الكود", act(() => S.support("replace-code", { entitlement: c.id }), "صدر كود جديد وأُلغي القديم."), "link"))); }));
  }
  async function customer(email) {
    open("ملف العميل", none("جارٍ التحميل…"));
    try {
      const file = await S.adminCustomer(email), u = file.user, mine = file.orders || [];
      if (!dialog.open) return;
      open(u?.username && u.username !== "مستخدم" ? u.username : email, el("div", { class: "form" }, strip([["المدفوع", money(file.paid_iqd)], ["طلبات مدفوعة", n(file.paid_count)], ["طلبات خدمة", n(file.requests)]]), el("dl", { class: "facts" }, [["البريد", email], ["انضم", u ? day(u.created_at) : "غير معروف"], ["آخر طلب", mine[0] ? day(mine[0].created_at) : "لا يوجد"], ["آخر نشاط", file.last_active ? moment(file.last_active) : "لا يوجد"], ["رسائله", n(file.messages)]].flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })])),
        held(email, file),
        el("h3", { text: "طلبات الشراء" }), mine.length ? el("div", {}, mine.slice(0, 12).map((o) => el("div", { class: "bar line3" }, el("span", { text: (o.items || []).join("، ") }), stateTag(o), el("span", { class: "num", text: paidText(o) })))) : none("لم يطلب شيئاً بعد."), el("div", { class: "row", style: { "margin-top": "0" } }, el("a", { class: "btn sm", href: `mailto:${encodeURIComponent(email)}`, text: "راسله بالبريد" }), u && btn("بيع يدوي له", () => saleBox(email), "btn line sm"), u && btn("أهدِه نظاماً", () => giftBox(email), "btn line sm"), u && btn("أدواره", () => roles(u, ROLE), "btn line sm"))));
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
      el("div", { class: "g2" }, field("التصنيف", input("category", { value: p?.category || "", maxLength: 40, placeholder: book ? "كتب" : "دراسة، مال، صحة" })), el("div", { class: "g2" }, field("لون التطبيق", input("accent", { type: "color", value: p?.accent || "#24408e" })), field("الترتيب", input("sort", { type: "number", value: p?.sort_order ?? 100 })))),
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
  /* أرقام الصفحة الأولى تُطلب مع فتح اللوحة، لا بعد الكتالوج */
  let warm = null; const overviewData = async () => Promise.all([S.adminOverview(days), S.adminOverview(days * 2), S.adminOrders(null, null, 20).catch(() => []), S.adminMessages().catch(() => []), S.listPlatformUsers(null, 20).catch(() => []), S.adminRequests().catch(() => []), S.getActivationEmailStatuses().catch(() => [])]);
  /* باقة أغلى من أنظمتها تختفي من المتجر، فننبّه إليها هنا */
  function bundleNote() {
    const b = catalog.find((p) => p.slug === "bundle"), parts = catalog.filter((p) => C.get(p.slug)?.bundle && p.store_active), cost = Number(b?.final_price_iqd || b?.store_price_iqd || 0), sum = parts.reduce((t, p) => t + Number(p.final_price_iqd || 0), 0);
    return b && cost && parts.length > 1 && cost >= sum ? el("p", { class: "demo-flag" }, `الباقة بـ${money(cost)}، وأنظمتها منفردة بـ${money(sum)}. أخفيناها من المتجر حتى تصير أوفر.`, btn("عدّل سعر الباقة", () => productForm(b))) : null;
  }
  const reportPage = window.SarhReports?.({ el, S, n, money, coverOf, products, delta, svgEl, btn, head, vars, C, toast });
  const plus = !demo && window.SarhAdminPlus ? window.SarhAdminPlus({ el, S, n, money, day, moment, products, nameOf, coverOf, btn, head, panel, none, form, confirmBox, open, field, input, select, csv, toast, say, run, done, trend, vars, dialog, rerender: () => render() }) : null;
  const pages = {
    ...(plus?.pages || {}),
    async reports(arg) { return reportPage(arg, render); },
    async overview() {
      const data = warm || overviewData(); warm = null; const [o, wide, orders, messages, users, asks, mails] = await data, x = o.totals;
      const fresh = asks.length >= 300 ? Number(x.requests_open) || 0 : asks.filter(needsMe).length, stuck = Number(x.mail_failed ?? (mails || []).filter((m) => ["failed", "failed_final"].includes(m.delivery_status)).length); badges = { requests: fresh, messages: x.messages_new, reviews: x.reviews_pending, refunds: x.refunds_open, orders: stuck }; nav();
      const live = o.products.filter((p) => catalog.find((c) => c.slug === p.slug)?.active !== false), waits = [["requests", fresh, "طلبات عملاء تنتظر ردك"], ["messages", x.messages_new, "رسائل جديدة"], ["refunds", x.refunds_open, "طلبات استرجاع"], ["reviews", x.reviews_pending, "تقييمات تنتظر النشر"], ["orders", stuck, "بطاقات تفعيل لم تصل"]].filter((w) => Number(w[1]));
      const feed = [...asks.map((r) => ({ at: r.updated_at, to: () => { location.hash = `requests/${r.id}`; }, text: `${ASK[r.kind]} من ${r.username || r.email}`, more: ASKED[r.status]?.[1], k: "warn" })), ...orders.map((r) => ({ at: r.paid_at || r.created_at, to: () => orderBox(r), text: isGift(r) && r.status === "paid" ? `وصلت هدية إلى ${r.email}: ${(r.items || []).join("، ")}` : PAID.includes(r.status) ? `اشترى ${r.email} ${(r.items || []).join("، ")}` : `طلب ${r.email}: ${ORDER[r.status]?.[1] || r.status}`, more: paidText(r), k: PAID.includes(r.status) ? "ok" : "warn" })), ...messages.map((m) => ({ at: m.created_at, to: () => { location.hash = "messages"; }, text: `رسالة من ${m.name}`, more: String(m.message).slice(0, 60), k: "info" })), ...users.map((u) => ({ at: u.created_at, to: () => customer(u.email), text: `حساب جديد: ${u.email}`, more: "", k: "" }))].sort((p, q) => new Date(q.at) - new Date(p.at)).slice(0, 7);
      const hour = new Date().getHours(), todo = readiness(live), [ordNow, ordWas] = cut(wide.series, "orders"), dates = wide.series.slice(-days).map((d) => d.day), rank = [...live].sort((p, q) => q.revenue_iqd - p.revenue_iqd || q.active_devices - p.active_devices || q.views - p.views), best = Math.max(...rank.map((p) => Number(p.revenue_iqd)), 0), busy = Math.max(...rank.map((p) => Number(p.active_devices)), 1);
      return [head(hour >= 4 && hour < 12 ? "صباح الخير" : "مساء الخير", new Date().toLocaleDateString("ar-IQ-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }), period()),
        waits.length ? el("nav", { class: "waits", "aria-label": "ينتظر قرارك" }, waits.map(([to, count, text]) => el("a", { href: `#${to}` }, el("b", { class: "num", text: n(count) }), el("span", { text })))) : el("p", { class: "calm", text: "لا شيء ينتظرك الآن. كل الطلبات والرسائل مُجابة." }),
        trend([["revenue", "الإيراد", money(x.revenue_iqd), money, ...cut(wide.series, "revenue")], ["orders", "الطلبات المكتملة", n(x.orders_paid), n, ordNow, ordWas], ["visitors", "زوار الموقع", n(x.visitors), n, ...cut(wide.series, "visitors")], ["active", "الأجهزة النشطة", n(x.active_devices), n, ...cut(wide.series, "active")]], dates),
        el("div", { class: "cols" }, panel("ترتيب الأنظمة", el("span", { class: "sub", text: best ? "حسب الإيراد" : "حسب الأجهزة النشطة" }), el("ol", { class: "rank" }, rank.map((p) => { const c = catalog.find((r) => r.slug === p.slug) || {}, w = best ? p.revenue_iqd / best : p.active_devices / busy; return el("li", { style: vars({ accent: c.accent || "#24408e", glow: C.get(p.slug)?.glow }) }, el("a", { href: `#app/${p.slug}` }, el("span", { class: "ic" }, el("img", { src: coverOf({ ...c, slug: p.slug }), alt: "" })), el("span", { class: "mid" }, el("span", { class: "nm" }, el("b", { text: p.name }), p.status !== "published" && tag(...(STATUS[p.status] || ["", p.status]))), el("i", {}, el("u", { style: { width: `${Math.max(1.5, w * 100)}%` } })), el("small", { text: `${n(p.sold)} بيع، ${n(p.active_devices)} جهاز نشط، ${n(p.views)} زائر` })), el("b", { class: "num amt", text: Number(p.revenue_iqd) ? money(p.revenue_iqd) : "لا إيراد" }))); }))),
          panel("من الزيارة إلى الشراء", null, funnel([["زار الموقع", Number(x.visitors)], ["أنشأ حساباً", Number(x.accounts_new)], ["اشترى", Number(x.orders_paid)]]), strip([["كل الحسابات", n(x.accounts)], ["تراخيص فعالة", n(x.licenses)], ["متوسط الطلب", x.orders_paid - (x.orders_free || 0) > 0 ? money(Math.round(x.revenue_iqd / (x.orders_paid - (x.orders_free || 0)))) : "لا يوجد"], ["هدايا", n(x.orders_free || 0)], ["تثبيتات جديدة", n(x.installs)]]))),
        el("div", { class: "cols" }, panel("آخر ما حدث", btn("حدّث", render, "link"), feed.length ? el("ol", { class: "feed" }, feed.map((f) => el("li", { class: f.k }, el("button", { type: "button", onclick: f.to }, el("span", { text: f.text }), el("small", { text: [f.more, since(f.at)].filter(Boolean).join("، ") }))))) : none("يظهر هنا كل طلب ورسالة وحساب جديد.")),
          el("div", { class: "stack" }, panel("أفعال سريعة", null, el("div", { class: "quick" }, btn("سجّل بيعاً يدوياً", () => saleBox()), btn("أهدِ نظاماً", () => giftBox(), "btn line sm"), btn("ولّد أكواداً", () => generate(), "btn line sm"), btn("كود خصم", () => couponForm(null), "btn line sm"), btn("أضف تطبيقاً أو كتاباً", addChoice, "btn line sm"))), todo.length ? panel("ما ينقص المنصة", null, el("ul", { class: "todo" }, todo.map(([text, why, go, act]) => el("li", {}, el("div", {}, el("b", { text }), el("small", { text: why })), go && el("a", { class: "link", href: go, text: act }))))) : null))];
    },
    async requests(arg) {
      const rows = await S.adminRequests(); badges.requests = rows.filter(needsMe).length; nav(); if (arg) askAt = arg; if (!rows.some((r) => r.id === askAt)) askAt = (rows.find(needsMe) || rows[0])?.id || "";
      let f = rows.some(needsMe) ? "mine" : "all", q = ""; const list = el("div", { class: "asklist" }), side2 = el("div", { class: "askview" }), F = { mine: ["تنتظرك", needsMe], code: ["استبدال كود", (r) => r.kind === "code"], email: ["تغيير بريد", (r) => r.kind === "email"], question: ["أسئلة", (r) => r.kind === "question"], all: ["الكل", () => true] };
      const segs = el("div", { class: "segs" }, Object.entries(F).map(([k, [text, test]]) => el("button", { type: "button", "data-f": k, text: `${text} ${n(rows.filter(test).length)}`, onclick: () => { f = k; draw(); } })));
      const draw = () => { const shown = rows.filter((r) => F[f][1](r) && `${r.reference} ${r.email} ${r.username || ""} ${r.new_email || ""} ${nameOf(r.product_slug)}`.toLowerCase().includes(q)); if (arg && !shown.some((r) => r.id === arg)) { f = "all"; arg = ""; return draw(); }
        list.replaceChildren(...(shown.length ? shown.map((r) => el("button", { type: "button", "aria-pressed": String(r.id === askAt), onclick: () => { askAt = r.id; draw(); if (innerWidth <= 1080) side2.scrollIntoView({ block: "start" }); } }, el("span", {}, el("b", { text: `${ASK[r.kind]}${r.product_slug ? `، ${nameOf(r.product_slug)}` : ""}` }), el("small", { text: r.username && r.username !== "مستخدم" ? r.username : r.email })), el("span", {}, tag(...(ASKED[r.status] || ["", r.status])), el("small", { text: since(r.updated_at) })))) : [none(f === "mine" ? "لا طلب ينتظرك." : "لا طلبات هنا.")])); const at = rows.find((r) => r.id === askAt); side2.replaceChildren(at ? askView(at) : none("اختر طلباً لترى تفاصيله.")); segs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === f))); };
      draw(); return [head("طلبات العملاء", "استبدال الأكواد، وتغيير البريد، والمحادثات. كل رد يصل إلى حساب العميل وبريده."), el("div", { class: "tools" }, segs, finder("ابحث برقم أو بريد أو اسم", (v) => { q = v; draw(); })), el("div", { class: "asks" }, el("section", { class: "panel" }, list), el("section", { class: "panel" }, side2))];
    },
    async policies() {
      const rows = await S.adminPolicies(), at = (slug, kind) => rows.find((r) => r.product_slug === slug && r.kind === kind);
      return [head("الخصوصية والشروط", "تعدّل النص هنا مرة واحدة، فيتغير في صفحات صَرح وفي كل تطبيق أضفت إليه سطر الربط، ويظهر تنبيه لمن يملك التطبيق."), el("div", { class: "pgrid" }, products().map((p) => panel(p.name, null, el("div", {}, [["privacy", "الخصوصية"], ["terms", "الشروط"]].map(([kind, text]) => { const r = at(p.slug, kind); return el("div", { class: "prow" }, el("div", {}, el("b", { text }), el("small", { text: r ? `${r.published ? "منشور" : "مخفي"}، نسخة ${n(r.version)}، ${day(r.updated_at)}` : "لم يُكتب بعد" })), btn(r ? "عدّل" : "اكتبه", () => policyForm(p, kind, text, r), "link")); }))))),
        panel("ربط التطبيق", null, el("p", { class: "sub", text: "أضف هذين السطرين إلى صفحة الخصوصية أو الشروط داخل التطبيق، وبدّل اسم التطبيق. تعمل بلا إنترنت بآخر نص محفوظ." }), el("code", { class: "snip", dir: "ltr", text: '<div data-sarh-policy="privacy"></div>\n<script src="https://sarh-site.vercel.app/sarh-policy.js" data-product="khizana" defer></script>' }))];
    },
    async sales() {
      const [v, orders] = await Promise.all([S.adminSales(days), S.adminOrders()]), start = Date.now() - days * 864e5, rows = orders.filter((o) => new Date(o.paid_at || o.created_at) >= start);
      return [head("المبيعات", `آخر ${days} يوماً`, period(), btn("أهدِ نظاماً", () => giftBox(), "btn line sm"), btn("سجّل بيعاً يدوياً", () => saleBox())), trend([["revenue", "الإيراد", money(v.revenue_iqd), money, ...cut(v.series, "revenue")], ["orders", "الطلبات المكتملة", n(v.paid), n, ...cut(v.series, "orders")], ["discount", "خصومات منحتها", money(v.discount_iqd), money, ...cut(v.series, "discount")]], v.series.slice(-days).map((d) => d.day)),
        el("div", { class: "cols" }, panel("مؤشرات البيع", null, strip([["متوسط الطلب", v.paid - (v.free || 0) > 0 ? money(Math.round(v.revenue_iqd / (v.paid - (v.free || 0)))) : "لا يوجد"], ["هدايا", n(v.free || 0), Number(v.gifted_iqd) ? `قيمتها ${money(v.gifted_iqd)}` : ""], ["اكتمل دفعه", v.tried ? `${Math.round(v.paid / v.tried * 100)}%` : "0%", `من ${n(v.tried)} طلب`], ["مشترون", n(v.buyers)], ["عادوا للشراء", n(v.returning)]])), panel("ماذا يشترون", null, v.baskets.length ? bars(v.baskets.map((b) => [b.items, Number(b.total_iqd)]), money) : none("لا مبيعات في هذه المدة."))),
        el("div", { class: "cols" }, panel("أكثر المشترين", null, table(["العميل", "طلبات", "المدفوع"], v.top_buyers.map((b) => el("tr", {}, td(btn(b.email, () => customer(b.email), "link")), td(n(b.orders), "n"), td(money(b.total_iqd), "n"))), "لا مشترين في هذه المدة.")), panel("أثر أكواد الخصم", null, table(["الكود", "طلبات", "الإيراد"], v.coupons.map((c) => el("tr", {}, td(el("b", { class: "num", text: c.code })), td(n(c.orders), "n"), td(money(c.total_iqd), "n"))), "لم يُستعمل كود خصم في هذه المدة."))),
        ordersPanel(rows, "طلبات هذه المدة")];
    },
    async app(slug) {
      const p = catalog.find((x) => x.slug === slug); if (!p) return [head("غير موجود", "هذا النظام ليس في الكتالوج.")];
      const [s, wide, codes, coupons, orders, messages] = await Promise.all([S.adminAppStats(slug, days), S.adminAppStats(slug, days * 2), S.adminCodes(slug), S.getAdminCoupons(), S.adminOrders(slug), S.adminMessages(slug)]);
      const item = C.get(slug), url = C.safeUrl(p.app_url) || item?.url, platforms = Object.entries(s.platforms || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => [PLATFORM[k] || k, v]);
      return [el("div", { class: "apphead", style: vars({ accent: p.accent, glow: item?.glow }) }, el("span", { class: "ic" }, el("img", { src: coverOf(p), alt: "" })), el("div", { class: "grow" }, el("h1", { text: p.name }), el("p", { text: `${p.kind === "book" ? "كتاب" : "تطبيق"}، ${(STATUS[p.status] || [])[1] || p.status}` })), el("div", { class: "row", style: { "margin-top": "0" } }, btn("تعديل", () => productForm(p), "btn light sm"), url && el("a", { class: "btn onnight sm", href: url, target: "_blank", rel: "noopener noreferrer", text: "افتح التطبيق" }), el("a", { class: "btn onnight sm", href: C.pageOf(item || { slug }), target: "_blank", text: "صفحته في المتجر" }))),
        el("div", { class: "h" }, el("p", { text: `الأرقام لآخر ${days} يوماً ما لم يُذكر غير ذلك` }), period()),
        trend([["active", "أجهزة نشطة", n(s.active_30), n, ...cut(wide.series, "active"), `${n(s.active_today)} اليوم`], ["views", "زوار صفحته", n(s.page_visitors), n, ...cut(wide.series, "views")], ["installs", "تثبيتات", n(s.installs_period), n, ...cut(wide.series, "installs"), `${n(s.installs)} في المجموع`]], wide.series.slice(-days).map((d) => d.day)),
        el("section", { class: "panel" }, strip([["المبيعات", n(s.sold), `${money(s.revenue_iqd)}${Number(s.free) ? `، منها ${n(s.free)} هدية` : ""}`], ["تراخيص فعالة", n(s.licenses), `${n(s.licenses_paid)} مدفوع`], ["تجارب بدأت", n(s.trials), `${n(s.trials_active)} فعالة الآن`], p.kind === "book" ? ["تنزيلات الكتاب", n(s.downloads)] : ["أكواد جاهزة", n(s.codes_ready), `${n(s.codes_used)} مستخدم`], ["التقييم", s.reviews ? `${s.rating} من 5` : "لا يوجد", s.reviews ? `${n(s.reviews)} تقييم` : ""]])),
        ...tabs([["sum", "الملخص", () => [el("div", { class: "cols", style: { margin: "0" } }, panel("من الزيارة إلى الشراء", null, funnel([["زار صفحته", Number(s.page_visitors) || 0], ["ثبّته", Number(s.installs_period) || 0], ["اشتراه", Number(s.sold) || 0]])), el("div", { class: "stack" }, salePanel(p), panel("الأجهزة", null, platforms.length ? bars(platforms) : none("لا توجد بيانات بعد."))))]],
          ["codes", "أكواد التفعيل", () => codesPanel(codes, slug), codes.filter((c) => c.state === "ready").length], ["coupons", "الخصومات", () => [salePanel(p), couponsPanel(coupons, slug)]], ["orders", "الطلبات", () => ordersPanel(orders, "طلبات هذا النظام", slug), orders.length], ["messages", "الرسائل", () => panel("رسائل عن هذا النظام", null, messageList(messages)), messages.filter((m) => m.status !== "done").length], ["link", "الربط", () => trackHelp(slug, s)]], tabFor === slug ? tabNow : (tabFor = slug, "sum"))];
    },
    async codes() { return [head("أكواد التفعيل", "كود التفعيل يفتح النظام لصاحبه. كود الخصم شيء آخر، وله صفحته."), codesPanel(await S.adminCodes())]; },
    async coupons(arg = "") {
      // رابط من إدارة كُرّاس: #coupons/الكود~النسبة~البريد يفتح النموذج مملوءاً، والحفظ بيد المدير
      if (arg.includes("~")) { const [code, value, email] = arg.split("~"); history.replaceState(null, "", "#coupons"); setTimeout(() => couponForm(null, "myschool", { code: /^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code) ? code : "", value: Math.min(100, Math.max(1, Number(value) || 10)), email: /^\S+@\S+$/.test(email || "") ? email : "" }), 300); }
      const [list, events] = await Promise.all([S.getAdminCoupons(), S.getCouponEvents()]), act = { created: "أُنشئ", updated: "عُدّل", enabled: "فُعّل", disabled: "عُطّل" };
      return [head("الخصومات", "خصم على السعر يراه كل زائر، أو كود يكتبه المشتري في السلة."), el("div", { class: "stack" }, panel("خصم مباشر على السعر", null, table(["النظام", "السعر", "بعد الخصم", "ينتهي", ""], catalog.filter((p) => (p.store_price_iqd || p.price_iqd) > 0).map((p) => el("tr", {}, td(el("b", { text: p.name })), td(money(p.store_price_iqd || p.price_iqd), "n"), td(saleOn(p) ? money(p.final_price_iqd) : "بلا خصم", "n"), td(saleOn(p) && p.sale.ends_at ? day(p.sale.ends_at) : ""), td(btn(p.sale?.active ? "عدّل" : "حدد خصماً", () => saleForm(p), "link")))), "حدد سعراً لنظام أولاً.")), couponsPanel(list), panel("سجل أكواد الخصم", null, el("p", { class: "sub", text: "أكواد الخصم لا تمنح تراخيص، وتُنقص السعر فقط." }), table(["الكود", "العملية", "الوقت"], events.slice(0, 40).map((e) => el("tr", {}, td(el("b", { text: e.code })), td(act[e.action] || e.action), td(moment(e.created_at)))), "لا توجد تغييرات بعد.")))];
    },
    async orders() {
      const [orders, mails] = await Promise.all([S.adminOrders(), S.getActivationEmailStatuses()]), st = { not_queued: ["", "لم يُطلب"], pending: ["warn", "في الانتظار"], sent: ["ok", "أُرسل"], failed: ["bad", "فشل"], failed_final: ["bad", "فشل نهائياً"] }, why = { email_unavailable: "لا يوجد بريد موثّق", configuration: "إعداد البريد غير مكتمل", delivery_failed: "تعذّر التسليم" };
      const stuck = (mails || []).filter((m) => ["pending", "failed"].includes(m.delivery_status)).length;
      return [head("طلبات الشراء", "كل شراء يصدر كوده تلقائياً ويرسل بطاقته إلى المشتري.", btn("سجّل بيعاً يدوياً", () => saleBox())), el("div", { class: "stack" }, ordersPanel(orders), panel("بطاقات التفعيل المرسلة", stuck ? btn(`أعد إرسال ما تعذّر ${n(stuck)}`, (e) => run(e.currentTarget, async () => { const r = await S.support("flush-mail"); toast(r.failed ? `وصل ${n(r.sent)}، وتعذّر ${n(r.failed)}. راجع إعداد البريد.` : `أُرسل ${n(r.sent)}.`); await render(); }), "btn line sm") : null, table(["النظام", "الترخيص", "البريد", "المحاولات", ""], (mails || []).map((m) => el("tr", {}, td(nameOf(m.product_slug)), td({ issued: "صادر", activated: "مفعّل", revoked: "مسحوب" }[m.license_status] || m.license_status), td(el("span", {}, tag(...(st[m.delivery_status] || ["", m.delivery_status])), m.last_error && el("small", { text: why[m.last_error] || "تعذّر الإرسال" }))), td(n(m.attempts), "n"), td(m.license_status !== "revoked" ? btn("أعد الإرسال", (e) => run(e.currentTarget, async () => { const r = await S.resendActivationEmail(m.entitlement_id); toast(r.status === "sent" ? "أُرسل الكود." : "طلب الإرسال قيد المعالجة."); await render(); }), "link") : ""))), "لا توجد رسائل بعد.")))];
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
    async catalog() { await loadCatalog(); return [head("التطبيقات والكتب", "ما تنشره هنا يظهر في المتجر بصفحته وسلته ومساعده.", btn("كتاب جديد", () => productForm(null, "book"), "btn line sm"), btn("تطبيق جديد", () => productForm(null, "app"))), bundleNote(), panel("الكتالوج", null, table(["الاسم", "النوع", "الحالة", "السعر", "الترتيب", ""], catalog.map((p) => el("tr", {}, td(p.slug === "bundle" ? el("b", { text: p.name }) : el("a", { href: `#app/${p.slug}` }, el("b", { text: p.name }))), td(p.kind === "book" ? "كتاب" : "تطبيق"), td(p.active === false ? tag("bad", "موقوف") : tag(...(STATUS[p.status] || ["", p.status]))), td((p.store_price_iqd || p.price_iqd) ? money(p.final_price_iqd || p.price_iqd) : "لم يُحدد", "n"), td(n(p.sort_order), "n"), td(el("div", { class: "acts2" }, btn("تعديل", () => productForm(p), "link"), p.slug !== "bundle" && btn("حذف", () => remove(p), "link"))))), "أضف أول تطبيق أو كتاب."))]; },
    async content() {
      const rows = await S.listPlatformSections(null), a = rows.find((s) => s.page_slug === "home" && s.section_key === "announcement"), bar = el("form", { class: "form", onsubmit: (e) => { e.preventDefault(); const d = new FormData(bar); run(e.submitter, async () => { await S.savePlatformSection({ page_slug: "home", section_key: "announcement", title: d.get("title"), body: d.get("body"), sort_order: 0, visible: d.get("visible") === "on" }); toast("حُفظ الإعلان."); await render(); }); } }, el("div", { class: "g2" }, field("العنوان", input("title", { value: a?.title || "", maxLength: 120, required: true })), field("النص", input("body", { value: a?.body || "", maxLength: 200 }))), el("div", { class: "checks" }, el("label", {}, input("visible", { type: "checkbox", checked: a ? a.visible : true }), "ظاهر للزوار")), el("div", {}, el("button", { class: "btn sm", type: "submit", text: "احفظ الإعلان" })));
      return [head("إعلان الموقع", "شريط يظهر أعلى الصفحة الرئيسية."), panel("نص الإعلان", null, bar)];
    },
    async users() {
      let rows = await S.listPlatformUsers(), q = "", turn = 0; const first = rows, full = rows.length >= CAP, total = full ? (await S.adminOverview(7)).totals.accounts : rows.length;
      const reach = later(async () => { const mine = ++turn; try { const got = q ? await S.listPlatformUsers(q) : first; if (mine === turn) { rows = got; draw(); } } catch { /* يبقى ما وُجد في القائمة */ } });
      const body = el("div", {}), draw = () => body.replaceChildren(table(["المستخدم", "انضم", "اشترى بـ", "الأدوار", ""], rows.filter((u) => `${u.email} ${u.username}`.toLowerCase().includes(q)).slice(0, 200).map((u) => el("tr", {}, td(el("span", {}, el("b", { text: u.username || "بلا اسم" }), el("small", { text: u.email }))), td(day(u.created_at)), td(Number(u.spent_iqd) ? money(u.spent_iqd) : "لم يشترِ", "n"), td([...(u.roles || []).map((r) => ROLE[r] || r), u.is_store_admin && "إدارة المتجر"].filter(Boolean).join("، ") || "مشترٍ"), td(el("div", { class: "acts2" }, btn("ملفه", () => customer(u.email), "link"), btn("الأدوار", () => roles(u, ROLE), "link"))))), "لا يوجد مستخدم بهذا الاسم.")); draw();
      return [head("المستخدمون", full ? `${n(total)} حساب، يظهر أحدث ${CAP} والبحث يصل إلى الجميع` : `${n(total)} حساب، اشترى منهم ${n(rows.filter((u) => Number(u.spent_iqd)).length)}`, btn("تنزيل Excel", (e) => run(e.currentTarget, async () => { const all = full ? await S.listPlatformUsers(null, 10000) : first; csv("users", ["الاسم", "البريد", "انضم", "المدفوع"], all.map((u) => [u.username, u.email, u.created_at, u.spent_iqd || 0])); }), "btn line sm")), panel("الحسابات", el("input", { class: "inp", type: "search", placeholder: "ابحث بالاسم أو البريد", "aria-label": "بحث", style: { width: "min(100%,280px)" }, oninput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); if (full) reach(); } }), body)];
    },
    async audit() { const act = { erased: "مسح", access_granted: "فعّل نظاماً", access_stopped: "أوقف نظاماً", account_deleted: "حذف حساباً", account_suspended: "علّق حساباً", feedback_accepted: "قبل رأياً", feedback_done: "أنهى رأياً", feedback_quoted: "عرض تكلفة", feedback_declined: "اعتذر عن رأي", backup_taken: "أخذ نسخة احتياطية", created: "أضاف", updated: "عدّل", deleted: "حذف", sale_saved: "حدّث خصم", codes_generated: "ولّد أكواد", code_disabled: "عطّل كود", code_enabled: "فعّل كود", role_assigned: "منح دوراً", role_revoked: "سحب دوراً", request_done: "أنهى طلباً", request_rejected: "رفض طلباً", license_freeze: "أوقف ترخيصاً", license_unfreeze: "أعاد ترخيصاً", policy_saved: "حدّث نص سياسة", manual_sale: "سجّل بيعاً يدوياً", sale_voided: "ألغى بيعاً أو هدية", gift_started: "أهدى نظاماً إلى", code_replaced: "استبدل كوداً", email_change_approved: "وافق على تغيير بريد", email_changed: "ثُبّت بريد جديد" }, rows = await S.listPlatformAudit(200); return [panel("نسخة احتياطية", btn("نزّل النسخة الآن", (e) => backup(e.currentTarget)), el("p", { class: "sub", text: backupNote() })), head("سجل العمليات", "كل تغيير في اللوحة مسجّل بمن نفّذه ومتى."), panel("آخر العمليات", null, table(["العملية", "على", "الوقت"], rows.map((a) => el("tr", {}, td(act[a.action] || a.action), td(a.entity_type === "product" ? nameOf(a.entity_id) : a.entity_id), td(moment(a.created_at)))), "لا توجد عمليات بعد."))]; },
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
    const hash = decodeURIComponent(location.hash.slice(1)) || "overview", here = hash.startsWith("app/") ? hash : hash.split("/")[0], go = (id, text) => el("a", { class: "go", href: `#${id}`, "aria-current": here === id ? "page" : null }, text, badges[id] ? el("em", { class: "num", text: n(badges[id]) }) : null);
    side.replaceChildren(el("a", { class: "brand", href: "index.html" }, el("img", { src: "assets/brand/arch.webp", alt: "", width: 42, height: 40 }), el("span", { lang: "en", text: "Sarh" })), plus?.live, go("overview", "نظرة عامة"), plus && go("stats", "الإحصاءات"), go("reports", "التقارير"), go("requests", "طلبات العملاء"),
      el("h2", { text: "الأنظمة" }), ...products().map((p) => el("a", { class: "go", href: `#app/${p.slug}`, "aria-current": here === `app/${p.slug}` ? "page" : null, style: vars(p) }, el("i", {}, el("img", { src: coverOf(p), alt: "" })), p.name)), go("catalog", "إضافة وتعديل"),
      el("h2", { text: "البيع" }), go("sales", "المبيعات"), go("orders", "طلبات الشراء"), go("codes", "أكواد التفعيل"), plus && go("codelog", "سجل الأكواد"), go("coupons", "الخصومات"), go("refunds", "الاسترجاع"),
      el("h2", { text: "الناس" }), plus && go("people", "المستخدمون والتفعيل"), plus && go("voice", "الآراء والطلبات"), plus && go("delegates", "المخوّلون"), go("users", plus ? "أدوار الإدارة" : "المستخدمون"), go("messages", "الرسائل"), go("reviews", "التقييمات"), go("assistant", "أسئلة المساعد"),
      el("h2", { text: "الموقع" }), go("policies", "الخصوصية والشروط"), go("content", "الإعلان"), go("audit", "سجل العمليات"),
      el("div", { class: "foot-nav" }, el("a", { class: "go", href: "account.html", text: "حسابي كمشترٍ" }), el("button", { class: "go", type: "button", text: "خروج", onclick: async (e) => { await run(e.currentTarget, () => S.signOut()); location.replace("account.html"); } })));
  }
  let catalogAt = 0; async function loadCatalog(okFor = 0) { if (okFor && Date.now() - catalogAt < okFor) return; catalog = await S.adminCatalog(); catalogAt = Date.now(); }
  async function render() {
    const mine = ++turn, [name, arg] = decodeURIComponent(location.hash.slice(1) || "overview").split("/"), page = Object.hasOwn(pages, name) ? pages[name] : pages.overview; nav(); view.setAttribute("aria-busy", "true");
    try { if (["app", "coupons", "overview", "policies", "reports"].includes(name)) await loadCatalog(3000); if (name !== "app") tabFor = ""; const nodes = await page(arg); if (mine === turn) view.replaceChildren(...[demo && el("p", { class: "demo-flag", text: "بيانات تجريبية: الأرقام والأسماء والأكواد هنا غير حقيقية، ولا يُحفظ شيء." }), ...nodes].filter(Boolean)); }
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
      if (["", "overview"].includes(location.hash.slice(1))) { warm = overviewData(); warm.catch(() => {}); }
      await loadCatalog();
    } catch (error) { return fail(/غير مصرح/.test(error?.message) ? "هذا الحساب لا يملك صلاحية الإدارة." : /schema cache|does not exist|Could not find/i.test(error?.message) ? (status.after(el("div", { class: "row" }, el("a", { class: "btn", href: "admin-classic.html", text: "اللوحة السابقة: طلبات وخصومات" }), el("a", { class: "btn line", href: "platform-admin-classic.html", text: "اللوحة السابقة: أنظمة ومستخدمون" }))), "اللوحة الجديدة تنتظر تحديث قاعدة البيانات. استعمل اللوحة السابقة إلى ذلك الحين.") : say(error, "تعذّر فتح اللوحة. أعد المحاولة.")); }
    $("gatekeeper").hidden = true; view.hidden = false;
    document.body.append(el("button", { class: "ib menu-btn", type: "button", "aria-label": "القائمة", "aria-controls": "side", onclick: () => side.classList.toggle("open") }, icon("menu"))); plus?.start(); await render();
  })();
})();
