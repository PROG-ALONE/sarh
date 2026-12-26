const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const ctx = vm.createContext({ window: {}, console, navigator: { userAgent: "" } }); ctx.window.window = ctx.window;
for (const f of ["catalog.js", "assistant-agent.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, f), "utf8"), Object.assign(ctx, ctx.window));
ctx.window.SarhCatalog.live = true;
const { match } = ctx.window.SarhAgent, norm = (s) => s.toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
for (const [q, want] of [
  ["انسرق هاتفي", "phone"], ["ضاع موبايلي شسوي", "phone"], ["سُرق جهازي اليوم", "phone"], ["انسرق حسابي", "hacked"], ["حسابي مخترق", "hacked"], ["انسرق ايميلي", "mail"], ["ما اقدر ادخل على بريدي", "mail"],
  ["شخص اخذ كود التفعيل مالي", "leak"], ["اريد كود بديل", "leak"], ["استبدل كودي", "leak"], ["اريد تغيير بريدي", "email"], ["غير اسمي", "rename"], ["اطلع حسابي من كل الاجهزة", "signout"],
  ["لم يصلني الكود", "mycode"], ["وين كودي", "mycode"], ["وين وصل طلبي", "status"], ["اريد استرجاع فلوسي", "refund"], ["التطبيق ما يفتح", "trouble"], ["خزانة معلق", "trouble"], ["ساعدني أختار", "choose"], ["كيف أثبت خزانة على الهاتف", "install"], ["SARH-ABCD-EFGH-JKLM-NPQR", "redeem"],
  ["كم سعر خزانة", null], ["هل يعمل خزانة بدون نت", null], ["ما كود التفعيل؟", null], ["عندي كود خصم", null], ["نصبت التطبيق على الهاتف", null], ["ما سياسة الاسترجاع؟", null], ["كيف أفعّل النظام؟", null], ["متى يُفتح الشراء؟", null], ["كم جهاز يعمل عليه الترخيص", null],
]) test(`agent: ${q}`, () => assert.equal(match(norm(q), q), want));
