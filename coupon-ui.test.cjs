"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { JSDOM } = require("jsdom");
const read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
const settle = (ms = 40) => new Promise((ok) => setTimeout(ok, ms));
const coupon = (over = {}) => ({ code: "EID10", discount_type: "percent", discount_value: 10, active: true, valid_from: null, valid_until: null, min_subtotal_iqd: 0, max_redemptions: 50, redeemed_count: 3, reserved_count: 0, products: ["khizana"], ...over });

async function harness(hash, over = {}) {
  const dom = new JSDOM(read("admin.html").replace(/<script[^>]*><\/script>/g, ""), { url: `https://sarh-site.vercel.app/admin.html#${hash}`, runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window, saved = [];
  w.matchMedia = () => ({ matches: false, addEventListener() {} }); w.scrollTo = () => {}; w.structuredClone = structuredClone; w.CSS ??= {};
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); }; w.HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  const product = (slug, name, price) => ({ slug, name, kind: "app", status: "published", price_iqd: price, store_price_iqd: price, final_price_iqd: price, accent: "#24408e", sale: null, faq: [] });
  const store = { isConfigured: () => true, currentUser: async () => ({ user: { id: "u" } }), getStoreCatalog: async () => [], adminCatalog: async () => [product("khizana", "خِزانة", 45000), product("dhura", "ذُرى", 35000)],
    getAdminCoupons: async () => [coupon()], getCouponEvents: async () => [{ code: "EID10", action: "created", created_at: "2026-12-01T10:00:00Z" }], adminCodes: async () => [],
    saveAdminCoupon: async (p) => { saved.push(p); return { code: p.p_code, action: "updated" }; }, ...over };
  w.SarhStore = store;
  for (const f of ["catalog.js", "site.js", "admin-reports.js", "admin.js"]) w.eval(read(f));
  await settle();
  const button = (text, root = w.document) => [...root.querySelectorAll("button")].find((b) => b.textContent.trim() === text);
  return { w, d: w.document, saved, store, button };
}

test("the dashboard renders coupons with their value, usage and audit trail", async () => {
  const { d } = await harness("coupons"); const text = d.getElementById("view").textContent;
  assert.equal(d.getElementById("view").hidden, false);
  for (const part of ["EID10", "10%", "3 من 50", "سجل أكواد الخصم", "أُنشئ", "لا تمنح تراخيص"]) assert.ok(text.includes(part), part);
});

test("saving a coupon sends an explicit active flag and the selected products", async () => {
  const { w, d, saved, button } = await harness("coupons");
  button("كود خصم جديد").click(); const form = d.querySelector("#dialog form"), f = form.elements;
  f.code.value = "EID-25"; f.type.value = "percent"; f.value.value = "25"; f.min.value = "50000";
  form.querySelector('[name=products][value=khizana]').checked = true; form.querySelector('[name=products][value=bundle]').checked = true;
  form.dispatchEvent(new w.Event("submit", { cancelable: true })); await settle();
  assert.equal(saved.length, 1); const p = saved[0];
  assert.deepEqual([p.p_code, p.p_discount_type, p.p_discount_value, p.p_active, p.p_min_subtotal_iqd, p.p_max_redemptions], ["EID-25", "percent", 25, true, 50000, null]);
  assert.deepEqual([...p.p_products], ["khizana", "bundle"]); assert.equal(d.getElementById("dialog").open, false, "form closes after save");
});

test("toggling a coupon keeps its policy and flips only the active state", async () => {
  const { saved, button } = await harness("coupons"); button("تعطيل").click(); await settle();
  assert.equal(saved.length, 1); assert.equal(saved[0].p_code, "EID10"); assert.equal(saved[0].p_active, false); assert.equal(saved[0].p_discount_value, 10); assert.equal(saved[0].p_max_redemptions, 50); assert.deepEqual([...saved[0].p_products], ["khizana"]);
});

test("activation codes are generated for the chosen product and shown once", async () => {
  let sent; const { w, d, button } = await harness("codes", { adminGenerateCodes: async (c) => { sent = c; return { codes: ["SARH-AAAA-BBBB-CCCC-DDDD"] }; } });
  button("ولّد أكواداً").click(); const form = d.querySelector("#dialog form"); form.elements.product.value = "dhura"; form.elements.count.value = "1";
  form.dispatchEvent(new w.Event("submit", { cancelable: true })); await settle();
  assert.equal(sent.product, "dhura"); assert.equal(sent.count, 1); assert.equal(sent.maxUses, 1);
  assert.ok(d.getElementById("dialog").textContent.includes("SARH-AAAA-BBBB-CCCC-DDDD"));
});

test("a book cannot be published without its file", async () => {
  let saved = 0; const { w, d, button } = await harness("catalog", { adminSaveItem: async () => { saved++; } });
  button("كتاب جديد").click(); const form = d.querySelector("#dialog form"), f = form.elements; f.name.value = "كتاب"; f.slug.value = "my-book"; f.status.value = "published"; f.price.value = "5000";
  form.dispatchEvent(new w.Event("submit", { cancelable: true })); await settle();
  assert.equal(saved, 0); assert.match(form.querySelector(".say").textContent, /ارفع ملف الكتاب/);
});

test("a visitor without admin rights sees no data", async () => {
  const { d } = await harness("overview", { adminCatalog: async () => { throw new Error("غير مصرح."); } });
  assert.equal(d.getElementById("view").hidden, true); assert.equal(d.getElementById("loginLink").hidden, false); assert.match(d.getElementById("status").textContent, /لا يملك صلاحية/);
});

test("demo data can never load on the production host", async () => {
  const run = (url) => { const { window: w } = new JSDOM("", { url, runScripts: "outside-only" }); w.structuredClone = structuredClone; w.eval(read("catalog.js")); w.eval(read("admin-demo.js")); return !!w.SarhDemoStore; };
  assert.equal(run("https://sarh-site.vercel.app/admin.html?demo=1"), false); assert.equal(run("https://sarh.com/admin.html?demo=1"), false); assert.equal(run("http://localhost/admin.html"), false); assert.equal(run("http://localhost/admin.html?demo=1"), true);
});

test("before the database update the owner is sent to the previous dashboards", async () => {
  const { d } = await harness("overview", { adminCatalog: async () => { throw new Error("Could not find the function public.sarh_admin_catalog without parameters in the schema cache"); } });
  assert.match(d.getElementById("status").textContent, /تنتظر تحديث قاعدة البيانات/); assert.equal(d.getElementById("view").hidden, true);
  for (const f of ["admin-classic.html", "platform-admin-classic.html"]) { assert.ok(d.querySelector(`#gatekeeper a[href="${f}"]`), f); assert.ok(fs.existsSync(path.join(__dirname, f)), f); }
});

test("a report shows real zeros as such, for all apps and for one", async () => {
  const day = (i) => new Date(Date.UTC(2026, 11, 26) - i * 864e5).toISOString().slice(0, 10), series = (d) => Array.from({ length: d }, (_, i) => ({ day: day(d - 1 - i), visitors: 0, active: 0, revenue: 0, orders: 0, views: 0, installs: 0 }));
  const over = { adminOverview: async (d) => ({ totals: { revenue_iqd: 0, orders_paid: 0, visitors: 0, accounts: 3, accounts_new: 0, licenses: 0, active_devices: 0 }, series: series(d), products: [{ slug: "khizana", name: "خِزانة", status: "published", revenue_iqd: 0, views: 0, sold: 0, active_devices: 0, installs: 0 }] }), adminAppStats: async (_p, d) => ({ series: series(d), platforms: {}, installs: 0, active_7: 0, active_30: 0, revenue_iqd: 0, sold: 0, page_visitors: 0, installs_period: 0 }) };
  const all = await harness("reports/all", over); assert.match(all.d.querySelector(".sheet").textContent, /تقرير شهري، كل الأنظمة/); assert.doesNotMatch(all.d.querySelector(".sheet").textContent, /NaN|undefined|Infinity/); assert.equal(all.d.querySelectorAll(".sheet table").length, 0);
  const one = await harness("reports/khizana", over); assert.match(one.d.querySelector(".sheet").textContent, /لا يصل استخدامه بعد/); assert.doesNotMatch(one.d.querySelector(".sheet").textContent, /NaN|undefined|Infinity/);
});
