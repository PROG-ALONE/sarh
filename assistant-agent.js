/* مساعد صَرح المنفّذ: لا يكتفي بالجواب، بل يقرأ حسابك وينفّذ معك خطوة بخطوة. يعمل بقواعد مكتوبة، بلا خدمة ذكاء مدفوعة.
   كل ما يغيّر شيئاً يُؤكَّد أولاً، وكل صلاحية يفحصها الخادم. */
(() => {
  "use strict";
  const C = window.SarhCatalog, name = (slug) => C.get(slug)?.name || slug || "";
  const LOST = /(سرق|سروق|ضاع|ضايع|ضيع|فقد|انباك|باكو|باك |هكر|اختراق|خترق|احتيال|انصب|نصب علي)/, PHONE = /(هاتف|موبايل|جوال|تلفون|جهاز|ايفون|اندرويد|ايباد|لابتوب)/, MAIL = /(ايميل|بريد|جيميل|gmail|email)/, CODE = /(كود|اكواد|رمز|تفعيل|مفتاح)/;
  /* النص يصل بعد توحيد الحروف: بلا همزات ولا تشكيل */
  const RULES = [
    ["owner", (t) => /(مبيعات|كم بعت|كم بعنا|زوار الموقع|كم زاير|كم زائر|ملخص اليوم|ملخص المتجر|احصاييات المتجر|احصاييات المنصه|الطلبات الجديده|ايراد اليوم|ايرادات)/.test(t)],
    ["redeem", (t, raw) => /\bsarh[\s-]*[a-z0-9]{4}[\s-]*[a-z0-9]{4}/i.test(raw)],
    ["signout", (t) => /(خروج|اخرج|اطلع|سجل خروج)/.test(t) && /(كل|جميع|باقي)/.test(t) && /(اجهز|جهاز|مكان)/.test(t)],
    ["phone", (t) => LOST.test(t) && PHONE.test(t)],
    ["mail", (t) => (LOST.test(t) && MAIL.test(t) && !CODE.test(t)) || (/(ما|لا|مو) (اقدر|استطيع|اكدر)/.test(t) && /(ادخل|افتح)/.test(t) && MAIL.test(t))],
    ["hacked", (t) => LOST.test(t) && /حساب/.test(t)],
    ["leak", (t) => CODE.test(t) && (/(شاف|عرف|اخذ|استعمل|نشر|تسرب|وصل ل?غيري|سرق)/.test(t) || /(استبد|بديل|تبديل|بدل|الغي|الغاء|تغيير|اغير|غير لي|جديد)/.test(t)) && !/خصم/.test(t)],
    ["email", (t) => /(غير|تغيير|اغير|ابدل|تبديل|بدل|احول|انقل)/.test(t) && MAIL.test(t)],
    ["rename", (t) => /(غير|تغيير|اغير|عدل|تعديل)/.test(t) && /اسمي/.test(t)],
    ["mycode", (t) => CODE.test(t) && /(وصلني|يصل|وصل|وين|اين|ضاع|نسيت|فقدت|ارسل|ابعث|دز|اكوادي|كودي|شوف)/.test(t) && !/(خصم|دخول)/.test(t)],
    ["status", (t) => /(طلبي|طلباتي|مشترياتي|وين وصل|حاله الطلب|متابعه|تابع)/.test(t)],
    ["refund", (t) => /(استرجاع|استرداد|ارجع فلوس|ارجاع|رجعوا فلوس|استرد)/.test(t) && !/(سياسه|شروط|كيف|هل|كم)/.test(t)],
    ["trouble", (t) => /(يعمل|يشتغل|يفتح|شغال|معلق|علق|خطا|عطل|بطيء|بطيئ|اختفت|راحت|انمسح|فقدت بيانات|مشكله)/.test(t) && /( لا | ما | مو | لم |معلق|علق|خطا|عطل|بطي|اختفت|راحت|انمسح|مشكله)/.test(t) && !CODE.test(t) && !/(بدون|بلا) (نت|انترنت)/.test(t)],
    ["choose", (t) => /(ساعدني اختار|ساعدني اختر|محتار|تنصحني|انصحني|شنو يناسبني|ما يناسبني|ايهم افضل|اي نظام)/.test(t)],
    ["install", (t) => /(ثبت|تثبيت|انزل|تنزيل|تحميل|احمل|شاشه الهاتف|الشاشه الرييسيه)/.test(t) && !MAIL.test(t)],
  ];
  const match = (text, raw = text) => RULES.find(([, test]) => test(` ${text} `, raw))?.[0] || null;

  /* ما يلزم لاختيار النظام: حاجة ثم سؤال واحد يفصل */
  const NEEDS = [["المال", "khizana"], ["الدراسة أو التدريس", "myschool"], ["تنظيم يومي", "mihwer"], ["حفظ وعلم شرعي", "dhura"], ["ألم وتر الركبة", "rukhba"]];
  const platform = () => { const a = navigator.userAgent; return /iPhone|iPad|Macintosh.*Mobile/.test(a) || (navigator.maxTouchPoints > 1 && /Mac/.test(a)) ? "ios" : /Android/.test(a) ? "android" : "desktop"; };

  /* ---- المهام. ui يقدمها المساعد: say, plan, choose, input, confirm, chips, card ---- */
  function build(ui) {
    const S = window.SarhStore, H = window.SarhSupport;
    let cache = null;
    const session = async () => { try { return (await S.currentUser())?.user || null; } catch { return null; } };
    async function account(force) {
      const user = await session(); if (!user) return null;
      if (!force && cache && cache.user.id === user.id && Date.now() - cache.at < 45000) return cache;
      const [data, licence, requests] = await Promise.all([S.getMyAccount(), S.licenseRequest("account"), S.myRequests().catch(() => [])]);
      const codes = (data.orders || []).flatMap((o) => o.entitlements || []), access = Object.fromEntries((licence.products || []).map((p) => [p.product_slug, p])), held = [...new Set([...codes, ...(licence.licenses || []).filter((l) => l.status !== "revoked")].map((l) => l.product_slug))];
      cache = { at: Date.now(), user, data, licence, requests, codes, access, held }; H.context({ owned: held, email: user.email || "" }); return cache;
    }
    const changed = () => { cache = null; dispatchEvent(new Event("sarh:licence-changed")); };
    const track = (r) => [{ label: "تابع الطلب", href: "account.html#requests" }];
    /* إن لم يدخل: نحفظ المهمة، ونكملها معه بعد الدخول */
    async function need(task, why) {
      const me = await account().catch((error) => { ui.say(H.human(error, "تعذّر قراءة حسابك الآن. أعد المحاولة بعد قليل.")); throw new Error("stop"); });
      if (me) return me;
      try { sessionStorage.setItem("sarh-agent", task); } catch { /* التخزين مغلق */ }
      ui.say(`${why} ادخل إلى حسابك وأكمل معك من هنا مباشرة.`);
      ui.chips([{ label: "ادخل الآن", href: "account.html" }, { label: "لا أستطيع الدخول إلى بريدي", task: "mail" }]);
      throw new Error("stop");
    }
    const pick = async (question, slugs) => slugs.length === 1 ? slugs[0] : ui.choose(question, slugs.map((s) => [name(s), s]));

    async function replace(reason, freeze) {
      const me = await need(reason === "phone_lost" ? "phone" : "leak", "أستطيع إيقاف ترخيصك وطلب كود بديل.");
      if (!me.held.length) { ui.say("قرأت حسابك ولم أجد فيه تطبيقاً مشترى، فلا كود يحتاج استبدالاً."); if (reason === "phone_lost") await everywhere(); return; }
      const open = me.requests.find((r) => r.kind === "code" && ["new", "open", "waiting"].includes(r.status));
      const slug = await pick("أي تطبيق نستبدل كوده؟", me.held);
      if (open?.product_slug === slug) { ui.say(`طلبك ${open.reference} مفتوح لـ${name(slug)} وينتظر الإدارة. ${open.frozen ? "والترخيص متوقف الآن." : ""}`); ui.chips(track()); return; }
      const live = me.access[slug]?.status === "lifetime";
      if (!(await ui.confirm(freeze && live ? `سأوقف ترخيص ${name(slug)} الآن وأطلب له كوداً بديلاً. بياناتك لا تُحذف. موافق؟` : `سأطلب كوداً بديلاً لـ${name(slug)}، ويُلغى القديم بعد موافقة الإدارة. موافق؟`, "نعم، نفّذ"))) return ui.say("لم أغيّر شيئاً.");
      const plan = ui.plan([...(freeze && live ? [`إيقاف ترخيص ${name(slug)}`] : []), "إرسال الطلب إلى الإدارة", "إشعار الإدارة بالبريد"]);
      const saved = await S.openRequest({ kind: "code", reason, product: slug, freeze: freeze && live }); if (saved.viaMessage) { if (freeze && live) plan.skip("تتولاه الإدارة يدوياً"); plan.tick(); plan.tick(); ui.say(`وصل طلبك إلى الإدارة، ورقمه ${saved.reference}. لم يتوقف الترخيص بعد، وستوقفه الإدارة وتراسلك على بريدك بالكود الجديد.`); if (reason === "phone_lost") await everywhere(); return; } plan.tick(); if (freeze && live) plan.tick(); await S.notifyRequest(saved.id); plan.tick(); changed();
      ui.say(`تم. رقم طلبك ${saved.reference}.\nبعد موافقة الإدارة يصلك الكود الجديد في بريدك ومشترياتك، ويفتح التطبيق من جهازك الجديد.`); ui.chips([...track(), ...(me.held.length > 1 ? [{ label: "تطبيق آخر", task: reason === "phone_lost" ? "phone" : "leak" }] : [])]);
      if (reason === "phone_lost") await everywhere();
    }
    async function everywhere(ask = "هل أخرج حسابك من كل الأجهزة أيضاً؟ ستدخل من جديد على هذا الجهاز.") {
      if (!(await session())) return ui.say("لست داخلاً إلى حسابك هنا. ادخل أولاً، ثم أستطيع إخراجه من بقية الأجهزة."), ui.chips([{ label: "ادخل الآن", href: "account.html" }]);
      if (!(await ui.confirm(ask, "نعم، أخرجه من الكل"))) return;
      const plan = ui.plan(["إغلاق الجلسات على كل الأجهزة"]); await S.signOutEverywhere(); plan.tick(); cache = null;
      ui.say("خرج حسابك من كل الأجهزة. تدخل الآن برمز جديد يصل إلى بريدك وحدك.\nإن كان بريدك مفتوحاً على الهاتف الضائع فغيّر كلمة مروره من جهاز آخر الآن."); ui.chips([{ label: "أمان Google", href: "https://myaccount.google.com/security" }, { label: "ادخل من جديد", href: "account.html" }]);
    }
    const TASKS = {
      async phone() { ui.say("سلامتك. لنحمِ حسابك أولاً، ثم نطلب كوداً جديداً."); ui.say("ابدأ بقفل الهاتف نفسه من خدمة صاحبه، فنحن لا نستطيع مسح ما عليه عن بُعد."); ui.chips([{ label: "آيفون: Find My", href: "https://www.icloud.com/find" }, { label: "أندرويد: Find Hub", href: "https://www.google.com/android/find" }]); await replace("phone_lost", true); },
      async leak() { await replace("code_leaked", true); },
      async hacked() {
        const what = await ui.choose("ماذا فقدت بالضبط؟", [["الهاتف", "phone"], ["البريد", "mail"], ["الكود وصل لغيري", "leak"], ["أظن أن أحداً دخل حسابي", "signout"]]); await TASKS[what]();
      },
      async mail() {
        const user = await session();
        if (user) { ui.say("أنت داخل إلى حسابك الآن، وهذا يسهّل الأمر: نطلب نقل الحساب إلى بريد آخر."); return TASKS.email(); }
        ui.say("نستطيع نقل حسابك إلى بريد آخر بعد أن تتأكد الإدارة أنه لك. اكتب ما تتذكره:");
        ui.card(H.lostEmailForm({ onDone: (saved) => { ui.say(`وصل طلبك. رقمه ${saved.reference}، احتفظ به.\nتراجعه الإدارة، ثم يصل رابط التثبيت إلى بريدك الجديد. وبعد التثبيت يخرج الحساب من كل الأجهزة.`); } }));
      },
      async email() {
        const me = await need("email", "تغيير البريد يحتاج أن تكون داخل حسابك."), old = me.user.email;
        const next = await ui.input(`بريدك الحالي ${old}. اكتب البريد الجديد:`, (v) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v) ? v.toLowerCase() === String(old).toLowerCase() ? "هذا هو بريدك الحالي. اكتب بريداً آخر." : "" : "البريد غير مكتمل. مثال: name@example.com", "name@example.com");
        if (!(await ui.confirm(`أطلب تغيير بريدك إلى ${next}؟ لا يتغير شيء قبل موافقة الإدارة وتثبيتك له.`, "نعم، اطلب"))) return ui.say("لم أغيّر شيئاً.");
        const plan = ui.plan(["إرسال طلب التغيير", "إشعار الإدارة"]); const saved = await S.openRequest({ kind: "email", reason: "email_changed", newEmail: next }); plan.tick(); await S.notifyRequest(saved.id); plan.tick(); cache = null;
        ui.say(`وصل طلبك، ورقمه ${saved.reference}. بعد الموافقة يصل رابط التثبيت إلى ${next}.`); if (!saved.viaMessage) ui.chips(track());
      },
      async signout() { await everywhere("سأخرج حسابك من كل الأجهزة، ومنها هذا. موافق؟"); },
      async rename() {
        await need("rename", "الاسم محفوظ في حسابك."); const next = await ui.input("ما الاسم الذي تريده؟", (v) => v.trim().length >= 2 && v.trim().length <= 60 ? "" : "اكتب اسماً من حرفين إلى 60 حرفاً."); await S.updateUsername(next); changed(); ui.say(`صار اسمك في صَرح: ${next}.`);
      },
      async redeem(question) {
        const code = String(question).toUpperCase().match(/SARH[\s-]*(?:[A-Z0-9]{4}[\s-]*){2,8}/)?.[0]?.trim(); if (!code) return ui.say("الصق الكود كاملاً، ويبدأ بـ SARH.");
        await need("redeem", "الكود يُفعّل على حسابك."); if (!(await ui.confirm("هذا كود تفعيل. هل أفعّله على حسابك الآن؟", "نعم، فعّله"))) return ui.say("لم أستعمل الكود.");
        const plan = ui.plan(["فحص الكود وتفعيله"]), result = await S.licenseRequest("redeem", { code });
        if (!result.valid) { plan.fail(); const old = await S.codeRetired(code).catch(() => false); ui.say(old ? "هذا الكود أُلغي وصدر بدله كود جديد. تجده في مشترياتك وفي بريدك." : `${result.message || "الكود غير صحيح."}`); return ui.chips([{ label: "أرني أكوادي", task: "mycode" }, { label: "راسل الإدارة", task: "talk" }]); }
        plan.tick(); changed(); const got = result.granted || [result.product_slug]; ui.say(`فُتح ${got.map(name).join(" و")}. مبارك عليك.`); ui.chips(got.map((s) => C.get(s)?.url ? { label: `ادخل ${name(s)}`, href: C.get(s).url } : null).filter(Boolean).concat({ label: "مكتبتي", href: "account.html" }));
      },
      async mycode() {
        const me = await need("mycode", "أكوادك محفوظة في حسابك."); if (!me.codes.length) { ui.say(me.held.length ? `تطبيقاتك مفعّلة: ${me.held.map(name).join("، ")}. فُتحت بكود وصلك من الإدارة، ولا كود محفوظ لها هنا.` : "قرأت حسابك ولا يوجد فيه شراء مكتمل. إن دفعت ولم يظهر الكود فأخبر الإدارة وسأرفق حالة حسابك."); return ui.chips([{ label: "راسل الإدارة", task: "talk" }]); }
        const slug = await pick("كود أي تطبيق؟", [...new Set(me.codes.map((l) => l.product_slug))]), l = me.codes.find((x) => x.product_slug === slug), state = me.access[slug];
        ui.say(`كود ${name(slug)}: ${state?.frozen ? "متوقف حتى تنتهي مراجعة طلبك." : state?.status === "lifetime" ? "مفعّل في حسابك، ولا تحتاج إلى كتابته مرة أخرى." : "جاهز ولم يُفعّل بعد."}`);
        const go = await ui.choose("ماذا أفعل به؟", [...(state?.status !== "lifetime" && !state?.frozen ? [["فعّله الآن", "use"]] : []), ["أرسله إلى بريدي", "mail"], ["اعرضه في مشترياتي", "show"], ["استبدله", "swap"]]);
        if (go === "use") { const plan = ui.plan([`تفعيل ${name(slug)}`]); const r = await S.licenseRequest("redeem", { code: l.activation_code }); r.valid ? plan.tick() : plan.fail(); changed(); ui.say(r.valid ? `فُتح ${name(slug)}.` : r.message); if (r.valid && C.get(slug)?.url) ui.chips([{ label: `ادخل ${name(slug)}`, href: C.get(slug).url }]); }
        else if (go === "mail") { const plan = ui.plan([`إرسال الكود إلى ${me.user.email}`]); try { await S.resendActivationEmail(l.id); plan.tick(); ui.say("أُرسل. إن لم تجده فراجع البريد غير المرغوب."); } catch (error) { plan.fail(); ui.say(H.human(error, "تعذّر الإرسال الآن. الكود ظاهر في مشترياتك.")); ui.chips([{ label: "مشترياتي", href: "account.html#purchases" }]); } }
        else if (go === "show") ui.go("account.html#purchases"); else await TASKS.leak();
      },
      async status() {
        const me = await need("status", "طلباتك محفوظة في حسابك."), open = me.requests.filter((r) => ["new", "open", "waiting"].includes(r.status)), pending = (me.data.orders || []).filter((o) => o.status === "pending"), ready = me.codes.filter((l) => l.status !== "activated" && me.access[l.product_slug]?.status !== "lifetime");
        const lines = [...open.map((r) => `${H.KIND[r.kind]}${r.product_slug ? ` لـ${name(r.product_slug)}` : ""} (${r.reference}): ${H.STATE[r.status][1]}${r.unread ? "، وفيه رد جديد" : ""}.`), ...pending.map((o) => `شراء ${(o.items || []).map((i) => i.label).join("، ")}: بانتظار الدفع.`), ...ready.map((l) => `كود ${name(l.product_slug)} جاهز للتفعيل.`)];
        ui.say(lines.length ? `هذا ما وجدته في حسابك:\n${lines.map((x) => `• ${x}`).join("\n")}` : `لا شيء معلّق في حسابك. تطبيقاتك المفتوحة: ${me.held.length ? me.held.map(name).join("، ") : "لا يوجد بعد"}.`);
        ui.chips([{ label: "طلباتي", href: "account.html#requests" }, { label: "مشترياتي", href: "account.html#purchases" }]);
      },
      async refund() {
        const me = await need("refund", "الاسترجاع يكون على طلب من طلباتك."), paid = (me.data.orders || []).filter((o) => ["paid", "partially_refunded"].includes(o.status) && !(o.refund_requests || []).some((r) => ["submitted", "approved"].includes(r.status)));
        if (!paid.length) { ui.say("لا يوجد في حسابك طلب مدفوع يقبل الاسترجاع الآن."); return ui.chips([{ label: "سياسة الاسترجاع", href: "refund.html" }]); }
        const id = paid.length === 1 ? paid[0].id : await ui.choose("أي طلب؟", paid.map((o) => [(o.items || []).map((i) => i.label).join("، "), o.id])), order = paid.find((o) => o.id === id);
        const why = await ui.input("ما سبب الاسترجاع؟ اكتبه في جملة واضحة.", (v) => v.trim().length >= 10 ? "" : "اكتب السبب في 10 أحرف على الأقل.");
        if (!(await ui.confirm(`أرسل طلب استرجاع ${(order.items || []).map((i) => i.label).join("، ")}؟ السقف 70% من المدفوع، ويُراجع يدوياً.`, "نعم، أرسل"))) return ui.say("لم أرسل شيئاً.");
        const plan = ui.plan(["إرسال طلب الاسترجاع"]); await S.submitRefundRequest(order.id, why); plan.tick(); changed(); ui.say("وصل طلبك. تظهر نتيجته تحت الطلب نفسه في مشترياتك."); ui.chips([{ label: "مشترياتي", href: "account.html#purchases" }]);
      },
      async trouble(question, item) {
        const slug = item?.slug || await ui.choose("في أي تطبيق المشكلة؟", C.items.filter((i) => i.builtin).map((i) => [i.name, i.slug]).concat([["في موقع صَرح", "sarh"]]).filter(([, s]) => s === "sarh" || !C.waiting(C.get(s))));
        const kind = await ui.choose("ماذا يحدث؟", [["لا يفتح أو يعلّق", "open"], ["بياناتي اختفت", "data"], ["يطلب تفعيلاً وأنا اشتريته", "licence"], ["شيء آخر", "other"]]);
        const url = C.get(slug)?.url, plan = ui.plan(["اتصال جهازك بالإنترنت", ...(url ? [`وصول جهازك إلى ${name(slug)}`] : []), "حالة ترخيصك"]), found = [];
        const online = navigator.onLine; online ? plan.tick() : plan.fail(); found.push(online ? "الجهاز متصل" : "الجهاز غير متصل");
        if (url) { let reach = false; try { reach = await window.SarhStore.reach(url); } catch { reach = false; } reach ? plan.tick() : plan.fail(); found.push(reach ? "التطبيق يستجيب" : "التطبيق لا يستجيب"); }
        let me = null; try { me = await account(); } catch { /* تظهر في الخطة */ } const state = me?.access[slug]; me ? plan.tick() : plan.skip("لم تدخل إلى حسابك"); if (state) found.push(state.frozen ? "الترخيص متوقف" : state.status === "lifetime" ? "الترخيص فعّال" : "لا ترخيص دائم");
        const tip = !online ? "جهازك غير متصل الآن. أعد الاتصال ثم افتح التطبيق." : state?.frozen ? "الترخيص متوقف لأن لك طلب حماية مفتوحاً. يعود بعد استبدال الكود، أو إن ألغيت الطلب." : kind === "open" ? "التطبيق يستجيب من جهازك. أغلقه تماماً وافتحه من جديد، ثم حدّث الصفحة. إن بقي فجرّبه في نافذة خاصة لنعرف هل السبب بيانات قديمة. لا تحذف بيانات الموقع قبل أخذ نسخة احتياطية."
          : kind === "data" ? "لا تكتب شيئاً جديداً الآن. تأكد أنك تفتحه من المتصفح نفسه والحساب نفسه، لأن البيانات تُحفظ على الجهاز. وإن كانت عندك نسخة احتياطية فاستعدها من الإعدادات." : kind === "licence" ? (state?.status === "lifetime" ? "ترخيصك فعّال في صَرح. اخرج من التطبيق وادخل إليه بالبريد نفسه الذي اشتريت به." : me ? "لا أرى ترخيصاً مفعّلاً لهذا التطبيق في حسابك. إن كان عندك كود فألصقه هنا وأفعّله." : "ادخل إلى حسابك لأقرأ حالة ترخيصك.") : "";
        if (tip) ui.say(tip);
        const go = await ui.choose(tip ? "هل انحلّت؟" : "اكتب للإدارة ما يحدث، وأرفق نتيجة الفحص.", tip ? [["نعم، شكراً", "ok"], ["لا، أبلغ الإدارة", "tell"]] : [["أبلغ الإدارة", "tell"]]);
        if (go === "ok") return ui.say("ممتاز. أنا هنا إن احتجت."); await TASKS.talk(`مشكلة في ${slug === "sarh" ? "موقع صَرح" : name(slug)}`, C.get(slug), `\n\nنتيجة الفحص: ${found.join("، ")}. الجهاز: ${platform()}.`);
      },
      async talk(subject = "", item = null, extra = "") {
        const me = await account().catch(() => null), text = await ui.input("اكتب رسالتك، وأوصلها إلى الإدارة:", (v) => v.trim().length >= 3 ? "" : "اكتب جملة على الأقل.");
        if (!me) { ui.say("بقي أن نعرف كيف نرد عليك:"); return ui.contact("problem", `${subject ? `${subject}: ` : ""}${text}${extra}`, item?.slug || ""); }
        const plan = ui.plan(["إرسال الرسالة", "إشعار الإدارة"]), saved = await S.openRequest({ kind: "question", reason: subject ? "problem" : "other", product: item?.slug || null, message: `${subject ? `${subject}: ` : ""}${text}${extra}`.slice(0, 2000) }); plan.tick(); await S.notifyRequest(saved.id); plan.tick(); cache = null;
        ui.say(`وصلت رسالتك، ورقمها ${saved.reference}. يصلك الرد ${saved.viaMessage ? "على بريدك" : "في حسابك وعلى بريدك"}.`); if (!saved.viaMessage) ui.chips(track());
      },
      /* للمدير وحده، والخادم يفحص الصلاحية */
      async owner() {
        const me = await need("owner", "أرقام المتجر للإدارة."); if (!me.data.is_admin) return ui.say("أرقام المتجر تظهر للإدارة وحدها.");
        const o = await S.adminOverview(7), T = o.totals, last = o.series.at(-1) || {}, m = (v) => window.SarhUI.money(v), wait = [[T.requests_open, "طلباً ينتظرك", "requests"], [T.messages_new, "رسالة جديدة", "messages"], [T.refunds_open, "طلب استرجاع", "refunds"], [T.reviews_pending, "تقييماً ينتظر النشر", "reviews"], [T.mail_failed, "رسالة كود لم تصل", "orders"]].filter(([n]) => n > 0), top = [...o.products].sort((a, b) => b.views - a.views)[0];
        ui.say(`اليوم: ${last.visitors || 0} زائراً، و${last.orders || 0} طلباً بقيمة ${m(last.revenue || 0)}.\nآخر سبعة أيام: ${T.visitors} زائراً، ${T.accounts_new} حساباً جديداً، ${T.orders_paid} طلباً مكتملاً${T.orders_free ? ` منها ${T.orders_free} هدية` : ""}، والإيراد ${m(T.revenue_iqd)}.${top?.views ? `\nالأكثر مشاهدة: ${name(top.slug)}.` : ""}`);
        ui.say(wait.length ? `ينتظرك:\n${wait.map(([n, w]) => `• ${n} ${w}`).join("\n")}` : "لا شيء ينتظر قرارك الآن."); ui.chips([...wait.slice(0, 3).map(([, w, tab]) => ({ label: `افتح: ${w}`, href: `admin.html#${tab}` })), { label: "لوحة الإدارة", href: "admin.html" }]);
      },
      async choose() {
        const slug = await ui.choose("ما أكثر شيء تريد ترتيبه الآن؟", NEEDS.filter(([, s]) => C.get(s) && !C.waiting(C.get(s)))), item = C.get(slug); if (!item) return;
        const also = await ui.choose("هل تحتاج شيئاً آخر معه؟", [["لا، هذا يكفي", ""], ...NEEDS.filter(([, s]) => s !== slug && C.get(s)?.buyable)]), other = also && C.get(also), sold = C.items.filter((i) => i.bundle), total = item.final + (other?.final || 0), bundle = C.bundle?.final;
        ui.say(`أقترح ${item.name}: ${item.tagline}.${item.buyable ? ` سعره ${window.SarhUI.money(item.final)} مرة واحدة.` : " لم يُعلن سعره بعد."}${other ? `\nومعه ${other.name}: ${other.tagline}. المجموع ${window.SarhUI.money(total)}.${item.buyable && C.bundleOpen() && bundle - total < 40000 ? `\nالباقة الكاملة ${window.SarhUI.money(bundle)} وفيها ${sold.length} أنظمة، فقارن قبل أن تختار.` : ""}` : ""}`);
        ui.chips([...(item.buyable ? [{ label: other ? "أضفهما إلى السلة" : "أضفه إلى السلة", run: () => { window.SarhCart.add(slug); if (other?.buyable) window.SarhCart.add(other.slug); ui.close(); } }] : []), { label: `شاهد ${item.name}`, href: C.pageOf(item) }, ...(other && item.buyable && C.bundleOpen() ? [{ label: "الباقة الكاملة", run: () => { window.SarhCart.addBundle(); ui.close(); } }] : [])]);
      },
      async install(question, item) {
        const apps = C.items.filter((i) => i.url), slug = item?.url ? item.slug : await ui.choose("أي تطبيق تثبّت؟", apps.map((i) => [i.name, i.slug])), app = C.get(slug), on = platform();
        ui.say(`${on === "ios" ? "جهازك آيفون أو آيباد" : on === "android" ? "جهازك أندرويد" : "أنت على حاسوب"}. خطوات ${app.name}:\n${(on === "ios" ? ["افتحه في Safari من الزر أدناه.", "اضغط زر المشاركة أسفل الشاشة.", "اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»."] : on === "android" ? ["افتحه في Chrome من الزر أدناه.", "افتح قائمة النقاط الثلاث.", "اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»."] : ["افتحه من الزر أدناه في Chrome أو Edge.", "اضغط أيقونة التثبيت في آخر شريط العنوان.", "على الهاتف: افتح الرابط نفسه وأضفه إلى شاشتك."]).map((s, i) => `${i + 1}. ${s}`).join("\n")}`); ui.chips([{ label: `افتح ${app.name}`, href: app.url }]);
      },
    };
    return {
      async run(task, question, item) {
        try { await TASKS[task](question, item); }
        catch (error) { if (["stop", "cancelled"].includes(error?.message)) return; ui.stuck(); ui.say(H.human(error, "تعذّر إكمال هذه الخطوة الآن، ولم أؤكد نجاحها. أعد المحاولة بعد قليل.")); ui.chips([{ label: "أعد المحاولة", task }, { label: "راسل الإدارة", task: "talk" }]); }
      },
      isOwner: async () => (await account().catch(() => null))?.data.is_admin === true,
      /* عند الفتح: ما الذي ينتظرك فعلاً */
      async hello() {
        const me = await account().catch(() => null); if (!me) return null;
        const first = (me.data.profile?.username && me.data.profile.username !== "مستخدم" ? me.data.profile.username : me.user.user_metadata?.full_name || "").split(/\s+/)[0], unread = me.requests.filter((r) => r.unread).length, ready = me.codes.filter((l) => l.status !== "activated" && me.access[l.product_slug]?.status !== "lifetime" && !me.access[l.product_slug]?.frozen);
        return { owner: me.data.is_admin === true, text: `أهلاً${first ? ` ${first}` : ""}. ${unread ? "وصلك رد جديد من الإدارة. " : ""}${ready.length ? `كود ${ready.map((l) => name(l.product_slug)).join(" و")} جاهز للتفعيل. ` : ""}${unread || ready.length ? "" : "أقرأ حسابك وأنفّذ ما تحتاجه."}`.trim(), chips: [...(unread ? [{ label: "اقرأ الرد", href: "account.html#requests" }] : []), ...(ready.length ? [{ label: "فعّل الكود", task: "mycode" }] : []), { label: "ضاع هاتفي", task: "phone" }, { label: "طلباتي", task: "status" }, { label: "عندي مشكلة", task: "trouble" }, { label: "راسل الإدارة", task: "talk" }] };
      },
    };
  }
  window.SarhAgent = Object.freeze({ match, build });
})();
