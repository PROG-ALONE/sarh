"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const ctx = vm.createContext({ window: {}, URL, console });
for (const f of ["catalog.js", "assistant.js", "assistant-knowledge.js", "assistant-tools.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, f), "utf8"), ctx);
ctx.window.SarhCatalog.live = true; const B = ctx.window.SarhBrain, { answer } = ctx.window.SarhAssistant, plain = (x) => JSON.parse(JSON.stringify(x));
/* بنك أسئلة كما يكتبها الناس: [السؤال، ما يجب أن يظهر في الجواب، النظام؟] */
const bank = fs.readFileSync(path.join(__dirname, "assistant-questions.txt"), "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => l.split("::").map((x) => x.trim()));
const run = ([q, want, slug]) => { const r = answer(q, {}); const hit = want.startsWith("=") ? r.id === want.slice(1) : new RegExp(want).test(r.text); return { q, r, ok: hit && (!slug || r.slug === slug) }; };
test("question bank", () => { const wrong = bank.map(run).filter((x) => !x.ok); if (process.env.SHOW) for (const x of wrong) console.log(`${x.q} => [${x.r.id}/${x.r.slug || ""}] ${x.r.text.slice(0, 110).replace(/\n/g, " ")}`); console.log(`bank: ${bank.length - wrong.length}/${bank.length}`); assert.ok(wrong.length <= bank.length * 0.03, wrong.map((x) => x.q).join("\n")); });
test("Arabic amounts and durations", () => {
  for (const [q, v] of [["750 الف", 750000], ["مليون ونصف", 1500000], ["مليونين", 2000000], ["٣ ملايين", 3000000], ["مليون و200 الف", 1200000], ["1,250,000 دينار", 1250000], ["ثلاثة ملايين", 3000000], ["1.5 مليون", 1500000], ["خمسمية", 0]]) assert.equal(B.money(q), v, q);
  for (const [q, d] of [["خلال 10 اشهر", 300], ["بعد 20 يوم", 20], ["خلال شهرين", 60], ["بعد اسبوع", 7], ["ثلاثة اسابيع", 21], ["خلال سنة", 365], ["كم سعره", 0]]) assert.equal(B.span(q), d, q);
});
test("money maths adds up", () => {
  for (const n of [500000, 733000, 1000000, 1234567]) { const b = B.budget(n); assert.ok(Math.abs(b.need + b.want + b.save - n) <= 125); }
  assert.deepEqual(plain(B.goal(3e6, 300)), { month: 300000, week: 70000, day: 10000 }); assert.deepEqual(plain(B.zakat(20e6, 100000)), { floor: 8500000, due: 500000 }); assert.equal(B.zakat(5e6, 100000).due, 0); assert.equal(B.zakat(5e6, 0).due, 0);
});
test("a study plan never loses or repeats a day", () => { for (let d = 2; d <= 90; d++) for (let n = 1; n <= 8; n++) { const p = B.study(d, Array.from({ length: n }, (_, i) => `m${i}`)); assert.equal(p.plan.reduce((a, x) => a + x.days, 0) + p.review, d); } });
test("religious rulings always carry a source", () => { for (const [title, , , link] of ctx.window.SarhKnowledge.khizana["عن الزكاة"]) assert.match(link || "", /^https:/, title); });
test("health answers send people to a specialist", () => { for (const [title, text] of ctx.window.SarhKnowledge.rukhba["الركبة"]) assert.match(text, /مختص|الطبيب|طبيب/, title); });
test("two questions in one message are both answered", () => { const r = answer("كم سعر خزانة؟ وكيف أفعلها؟", {}); assert.equal(r.id, "multi"); assert.match(r.text, /45,000/); assert.match(r.text, /خطوات التفعيل/); });
test("no answer sells or details an app that is not ready", () => { for (const q of ["كم سعر ذرى", "كيف ابدا مع ذرى", "الباقة", "كم الاسعار", "ما الانظمة"]) { const r = answer(q, {}); assert.ok(!/35,000|115,000/.test(r.text), r.text); assert.ok(!(r.chips || []).some((c) => c.value === "dhura" || c.action === "bundle"), q); } });
