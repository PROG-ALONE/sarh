"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const context = vm.createContext({ window: {}, URL, console });
for (const file of ["catalog.js", "assistant.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, file), "utf8"), context);
(context.window.SarhCatalog).live = true; // كأن أسعار الإدارة وصلت
const { answer } = context.window.SarhAssistant;
const cases = [
  ["كم سعر خزانة؟", "price", "khizana"], ["بيش كراس", "price", "myschool"], ["كم سعر درب", "price", "myschool"], ["شكد سعر الباقه", "bundle"], ["كم الاسعار", "price"], ["how much is khizana", "price", "khizana"],
  ["كيف افعل النظام بعد الشراء", "activate"], ["عندي كود وما يشتغل", "codefail"], ["الكود لا يعمل", "codefail"], ["رمز التفعيل خطأ", "codefail"], ["ما وصلني الرمز", "codelost"], ["لم يصلني الكود", "codelost"], ["ضاع كود التفعيل", "codelost"],
  ["عندي كود خصم وين اكتبه", "coupon"], ["هل يوجد تخفيض", "coupon"], ["اريد اتواصل مع المالك", "human"], ["اريد احجي ويا صاحب الموقع", "human"],
  ["كيف اشتري", "buy"], ["متى يفتح الشراء", "buy"], ["تقبلون زين كاش", "buy"], ["هل استطيع استرجاع المبلغ", "refund"], ["هل يوجد اشتراك شهري", "subscription"],
  ["ممكن اجرب قبل الشراء", "trial"], ["كيف انزل التطبيق على الايفون", "install"], ["هل يعمل بدون انترنت", "offline"], ["على كم جهاز يشتغل", "devices"], ["كيف اسجل دخول", "login"], ["نسيت كلمة المرور", "login"],
  ["هل بياناتي آمنة", "privacy"], ["عندي مدرسة واريد نسخ لعدة اجهزة", "business"], ["ساعدني اختار", "choose"], ["ما هي الانظمة المتوفرة", "list"], ["السلام عليكم", "hi"], ["شكرا جزيلا", "thanks"],
  ["اريد برنامج للجمعيات والسلف", "product", "khizana"], ["ابني سادس علمي عنده وزاري", "product", "myschool"], ["اريد انظم مهامي", "product", "mihwer"], ["عندي وجع بوتر الركبة", "product", "rukhba"],
  ["هل حساب الزكاة فتوى", "faq", "khizana"], ["هل يحتاج ربط حسابي البنكي", "faq", "khizana", "khizana"], ["ما الصفوف المتاحة في كراس", "faq", "myschool"], ["وين راح درب", "faq", "myschool"], ["لمن يناسب محور", "audience", "mihwer"], ["كيف ابدأ استخدام كراس", "steps", "myschool"],
  ["ماذا يعني صرح؟", "meaning"], ["شنو معنى اسم صرح", "meaning"], ["ابني في السادس ولا يفهم الفيزياء", "need", "myschool"], ["راتبي ينتهي قبل آخر الشهر", "need", "khizana"], ["وين تروح فلوسي", "need", "khizana"], ["يومي فوضى ولا ألتزم بشيء", "need", "mihwer"],
  ["ما عاصمة فرنسا", "unknown"], ["من سيفوز بالمباراة اليوم", "unknown"],
];
for (const [question, id, slug, ctx] of cases) test(`assistant: ${question}`, () => {
  const r = answer(question, { slug: ctx || "" }); assert.equal(r.id, id, r.text); if (slug) assert.equal(r.slug, slug); assert.equal(r.known, id !== "unknown");
});
test("assistant remembers the product under discussion", () => { const r = answer("كم سعره", { slug: "mihwer" }); assert.match(r.text, /17,500/); });
test("assistant never promises open checkout or a price for rukhba", () => {
  assert.match(answer("كيف اشتري خزانة").text, /مغلق حالياً/); assert.match(answer("كم سعر ركبة").text, /لم يُ(علن|حدد)/);
  assert.ok(!answer("كم سعر ركبة").chips.some((c) => c.action === "add"));
});
test("assistant uses merged database prices", () => {
  const c = context.window.SarhCatalog; const rows = c.items.map((i) => ({ slug: i.slug, kind: i.kind, status: i.price ? "published" : i.status, price_iqd: i.price || 0, final_price_iqd: i.slug === "khizana" ? 36000 : i.price || 0, buyable: !!i.price, sort_order: i.order }));
  rows.push({ slug: "atr", kind: "book", status: "published", name: "كتاب العطر", tagline: "اختر عطرك بمعرفة", description: "كتاب عملي.", price_iqd: 15000, final_price_iqd: 15000, buyable: true, sort_order: 90, accent: "#7a3b1d", app_url: "javascript:alert(1)", gallery: [{ src: "data:text/html,x" }] });
  c.merge(rows); assert.match(answer("كم سعر خزانة").text, /36,000 د\.ع بدل 45,000/);
  const book = answer("كم سعر كتاب العطر"); assert.equal(book.slug, "atr"); assert.match(book.text, /15,000/);
  assert.equal(c.get("atr").url, undefined); assert.equal(c.get("atr").shots.length, 0); assert.equal(c.pageOf(c.get("atr")), "product.html?p=atr");
  assert.equal(c.quote([...c.items.filter((i) => i.bundle).map((i) => i.slug), "atr"]).subtotal, 130000);
});
