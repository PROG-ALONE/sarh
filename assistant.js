/* مساعد صَرح — يجيب من معلومات الكتالوج والسياسات على الجهاز، بلا خدمة خارجية، وينفّذ المهام عبر assistant-agent.js.
   ما لا يعرفه لا يخترعه: يعرض التواصل مع المالك ويسجّل السؤال (بلا بيانات شخصية) ليُضاف جوابه. */
(() => {
  "use strict";
  const C = window.SarhCatalog;
  const norm = (text) => String(text || "").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const STOP = new Set("في من على عن الى هل ما ماذا هو هي انا انت هذا هذه ذلك التي الذي مع او ثم لو اذا كل بعد قبل عند لي لك لنا يا اي شي شيء ان لا نعم اريد ممكن لو سمحت the a an is are do does i you to of in for my it can how what".split(" "));
  const stem = (w) => { let x = w.replace(/^(وال|بال|كال|فال|لل|ال)(?=.{3})/, "").replace(/^[وفبلك](?=.{4})/, ""); x = x.replace(/(هما|كما|ها|هم|كم|نا|ات|ون|ين|يه|ته|تي|ك|ه|ي)$/, (m) => (x.length - m.length >= 3 ? "" : m)); return x; };
  const DIALECT = { وين: "اين", راح: "ذهب", شكد: "كم", شقد: "كم", بيش: "سعر", منو: "من", ليش: "لماذا", شلون: "كيف", اكو: "يوجد", هسه: "الان", ماكو: "لا" };
  const tokens = (text) => norm(text).split(" ").map((w) => DIALECT[w] || w).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
  const near = (a, b) => { if (a === b) return 1; if (a.length < 4 || b.length < 4) return 0; if (a.startsWith(b) || b.startsWith(a)) return 0.8; if (Math.abs(a.length - b.length) > 1) return 0;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let prev = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const cur = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; } } return row[b.length] <= 1 ? 0.7 : 0; };
  const money = (n) => `${Number(n).toLocaleString("en-US")} د.ع`;
  const has = (list, words) => words.split(" ").map((w) => stem(norm(w))).reduce((best, w) => Math.max(best, ...list.map((x) => near(x, w)), 0), 0);

  function product(list, text) {
    let best = null, score = 0;
    const plain = ` ${norm(text)} `;
    for (const item of C.items) {
      let s = 0;
      for (const name of [item.name, item.en, item.slug]) if (name && (plain.includes(` ${norm(name)} `) || plain.includes(` ل${norm(name)} `) || plain.includes(` ب${norm(name)} `) || plain.includes(` و${norm(name)} `))) s += 6;
      for (const key of (item.keys || "").split(" ")) if (key) { const k = stem(norm(key)); s += Math.max(0, ...list.map((x) => near(x, k))) * 1.1; }
      if (s > score) { score = s; best = item; }
    }
    return score >= 1 ? { item: best, score } : null;
  }

  const go = (label, href) => ({ label, href });
  const say = (label, text = label) => ({ label, say: text });
  const act = (label, action, value) => ({ label, action, value });
  const page = (item) => C.pageOf(item);
  const priceText = (item) => !C.live ? "لم تصلني الأسعار الآن. تجد السعر في صفحة النظام." : !item.price ? `سعر ${item.name} لم يُعلن بعد.` : item.final < item.price ? `سعر ${item.name} الآن ${money(item.final)} بدل ${money(item.price)}، دفعة واحدة بلا اشتراك.` : `سعر ${item.name} ${money(item.price)}، دفعة واحدة بلا اشتراك.`;
  const bundleText = () => { if (!C.live) return "لم تصلني الأسعار الآن. تجد سعر الباقة في الصفحة الرئيسية."; const five = C.items.filter((x) => x.bundle), sum = five.reduce((a, x) => a + (x.price || 0), 0); if (sum <= C.bundle.final) return `الباقة الكاملة ${money(C.bundle.final)} وتشمل ${five.map((x) => x.name).join(" و")}.`; return `الباقة الكاملة ${money(C.bundle.final)} وتشمل ${five.map((x) => x.name).join(" و")}. مجموعها منفردة ${money(sum)}، فتوفّر ${money(sum - C.bundle.final)}.`; };
  const productChips = (item) => [...(item.buyable ? [act("أضفه إلى السلة", "add", item.slug)] : []), go(`صفحة ${item.name}`, page(item)), say("كم سعره؟", `كم سعر ${item.name}`), say("لمن يناسب؟", `لمن يناسب ${item.name}`)];

  /* النوايا: كلمات قوية وكلمات مساندة */
  const INTENTS = [
    { id: "human", w: "مالك تواصل اتواصل موظف انسان بشري اكلم احجي راسل مراسله شكوي اقتراح صاحب contact human owner", x: "رقم واتساب هاتف ايميل بريد", r: () => ({ text: "أوصل رسالتك إلى المالك مباشرة. اكتب اسمك ووسيلة الرد عليك وما تحتاجه.", form: true }) },
    { id: "coupon", pri: 1, w: "خصم كوبون تخفيض عروض عرض coupon discount", x: "كود رمز", r: () => ({ text: "إن كان لديك كود خصم فاكتبه داخل السلة ثم اضغط «تطبيق»، ويتغير المجموع مباشرة.\nوالخصومات المعلنة تظهر على سعر النظام نفسه دون كود.\nكود الخصم يخفّض السعر فقط، أما كود التفعيل فيفتح النظام بعد الشراء.", chips: [act("افتح السلة", "cart"), say("ما كود التفعيل؟")] }) },
    { id: "activate", pri: 0.6, w: "تفعيل افعل فعل ترخيص مفتاح سيريال activate activation license", x: "كود رمز ادخل", r: (item) => ({ text: `خطوات التفعيل${item ? ` لـ${item.name}` : ""}:\n1. ادخل إلى حسابك في صَرح بالبريد نفسه الذي اشتريت به.\n2. اكتب الكود في خانة «لديك كود تفعيل؟»، وهو يبدأ بـ SARH.\n3. يظهر النظام ضمن تراخيصك، ثم افتحه وسجّل الدخول.\nيقبل الكود الأحرف الصغيرة والكبيرة، مع الشرطات أو دونها.`, chips: [go("افتح حسابي", "account.html#licenses"), say("الكود لا يعمل"), say("لم يصلني الكود")] }) },
    { id: "codefail", w: "", need: ["كود رمز تفعيل code", "يعمل يشتغل يقبل خطا غلط مرفوض صالح مستخدم منتهي مشكله رفض invalid"], neg: "لا ما مو خطا غلط مرفوض رفض مشكله منتهي مستخدم invalid not", bonus: 4, r: () => ({ text: "جرّب بالترتيب:\n1. تأكد أنه كود تفعيل يبدأ بـ SARH، وليس كود خصم.\n2. انسخه كاملاً بلا مسافة في أوله أو آخره.\n3. تأكد أنك داخل بالحساب الذي اشتريت به، فالكود مرتبط به.\n4. بعد خمس محاولات خاطئة ينتظر النظام 15 دقيقة حمايةً لك.\nإن بقيت المشكلة فراسل المالك ولا تكتب الكود كاملاً، يكفي آخر أربعة أحرف.", chips: [act("راسل المالك", "contact", "activation"), go("حسابي", "account.html#licenses")] }) },
    { id: "codelost", w: "", need: ["كود رمز بريد ايميل رساله code email", "وصل يصل وصلني يصلني استلم استلمت ضاع فقدت نسيت receive lost"], bonus: 3.5, r: () => ({ text: "رمز الدخول: انتظر دقيقة، ثم راجع البريد غير المرغوب، ثم اضغط «إعادة إرسال الرمز».\nكود التفعيل: لا يضيع، فهو محفوظ في حسابك ضمن الطلب ويمكنك نسخه أو إعادة إرساله إلى بريدك.", chips: [go("افتح حسابي", "account.html"), act("راسل المالك", "contact", "activation")] }) },
    { id: "refund", w: "استرجاع استرداد ارجاع ارجع استرد الغاء refund", x: "مبلغ فلوس", r: () => ({ text: "تقدّم طلب الاسترجاع من حسابك، أسفل الطلب المدفوع، وتكتب السبب. يُراجع يدوياً وتظهر لك نتيجته هناك.\nالشروط النهائية تُنشر قبل فتح الشراء.", chips: [go("سياسة الاسترجاع", "refund.html"), go("حسابي", "account.html")] }) },
    { id: "buy", w: "شراء اشتري اشتريه ادفع دفع دفعه سله طلب ماستر فيزا زين كاش wayl وايل buy pay checkout", x: "كيف طريقه متي", r: (item) => ({ text: `${item?.buyable ? `${priceText(item)}\n` : ""}الشراء مغلق حالياً إلى أن يكتمل اعتماد بوابة الدفع. تستطيع تجهيز سلتك الآن وتبقى محفوظة على جهازك.\nلا تحوّل مبلغاً إلى أي حساب شخصي؛ الدفع سيكون من صفحة الدفع الرسمية داخل الموقع فقط.`, chips: [...(item?.buyable ? [act(`أضف ${item.name}`, "add", item.slug)] : []), act("افتح السلة", "cart"), act("راسل المالك", "contact", "buy")] }) },
    { id: "bundle", pri: 0.6, w: "باقه حزمه مجموعه بندل كلها bundle", r: () => ({ text: bundleText(), chips: [act("أضف الباقة", "bundle"), say("كم سعر كل نظام؟")] }) },
    { id: "price", w: "سعر اسعار كم بكم بيش شكد شقد يكلف تكلفه ثمن price cost much", r: (item) => item ? { text: priceText(item) + (item.bundle ? `\nوضمن الباقة الكاملة: أربعة أنظمة معاً ${money(C.bundle.final)}.` : ""), chips: productChips(item).filter((c) => c.label !== "كم سعره؟") } : { text: `${C.items.map((x) => `${x.name}: ${x.price ? money(x.final) : "يُعلن لاحقاً"}`).join("\n")}\n\n${bundleText()}`, chips: [act("أضف الباقة", "bundle"), say("ساعدني أختار")] } },
    { id: "subscription", w: "اشتراك شهري سنوي subscription monthly", r: () => ({ text: "لا يوجد اشتراك. تدفع مرة واحدة لكل نظام، ويبقى الترخيص على حسابك.", chips: [say("كم الأسعار؟")] }) },
    { id: "trial", w: "تجربه تجريبي اجرب جرب مجاني مجانا ببلاش trial free demo", r: (item) => ({ text: `سياسة التجربة 48 ساعة لكل نظام، تبدأ من أول دخول داخل النظام بعد ربطه بحسابك في صَرح، وتُفعّل مع فتح المتجر.\n${item?.url ? `وتستطيع الآن فتح ${item.name} ومشاهدته بنفسك.` : "ويمكنك الآن مشاهدة الشاشات الحقيقية في صفحة كل نظام."}\nوبياناتك تبقى محفوظة بعد انتهاء المدة.`, chips: item?.url ? [go(`افتح ${item.name}`, item.url), go("تفاصيله", page(item))] : [go("تصفّح الأنظمة", "index.html#systems")] }) },
    { id: "install", w: "تثبيت اثبت تنزيل انزل نزل تحميل احمل حمل ستور ابل بلاي ايفون اندرويد ايباد install download iphone android", x: "كيف شاشه تطبيق", r: (item) => ({ text: "الأنظمة تعمل من المتصفح، ولا تحتاج إلى متجر تطبيقات. ولإضافتها إلى شاشتك:\nآيفون وآيباد: افتح النظام في Safari، ثم زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية».\nأندرويد: افتحه في Chrome، ثم القائمة، ثم «تثبيت التطبيق».\nالحاسوب: أيقونة التثبيت في شريط العنوان.", chips: item?.url ? [go(`افتح ${item.name}`, item.url)] : C.items.filter((x) => x.url).slice(0, 4).map((x) => go(`افتح ${x.name}`, x.url)) }) },
    { id: "offline", w: "انترنت اوفلاين نت offline", x: "بدون بلا يعمل", r: (item) => ({ text: `${item ? `${item.name}: ` : ""}تختلف قابلية العمل دون إنترنت من نظام إلى آخر. أول فتح والدخول والتفعيل والمزامنة تحتاج اتصالاً، وما يُحفظ على جهازك تستطيع الرجوع إليه.`, chips: item ? [go(`صفحة ${item.name}`, page(item))] : [] }) },
    { id: "devices", w: "جهاز اجهزه جهازين هاتف موبايل انقل نقل device devices", x: "كم اكثر تغيير", r: () => ({ text: "الترخيص على حسابك، ومعه جهاز نشط واحد لكل نظام. إذا غيّرت جهازك فادخل بالحساب نفسه، ويُنقل الترخيص بعد التحقق منك. وإن ضاع الجهاز القديم أوقف لك الترخيص وأطلب كوداً بديلاً من هنا.\nللمدارس والمكاتب التي تحتاج عدة أجهزة، راسل المالك لعرض خاص.", chips: [act("راسل المالك", "contact", "business")] }) },
    { id: "login", w: "دخول ادخل تسجيل اسجل حساب باسورد كلمه مرور login sign account password", x: "انشاء كيف", r: () => ({ text: "افتح صفحة الدخول واكتب بريدك ثم الرمز الذي يصلك، أو تابع بحساب Google. إن لم يكن لديك حساب أُنشئ لك في الخطوة نفسها.\nلا نطلب كلمة مرورك في محادثة أو رسالة أبداً.", chips: [go("صفحة الدخول", "account.html")] }) },
    { id: "privacy", w: "خصوصيه امان امن بيانات بياناتي سريه تجسس تبيعون privacy data secure", r: () => ({ text: "بياناتك لك. ما تكتبه داخل كل نظام لا يظهر لنا في لوحة المتجر، ولا نبيع بيانات ولا نعرض إعلانات.\nنقيس عدد الزوار والأجهزة النشطة بمعرّف عشوائي بلا اسم.", chips: [go("سياسة الخصوصية", "privacy.html")] }) },
    { id: "business", pri: 0.6, w: "مدارس نسخ شركه شركات مكتب موسسه جهه جمله فروع موظفين business school company", r: () => ({ text: "نوفر للمدارس والمكاتب نسخاً لعدة أجهزة مع تفعيل جماعي وتدريب على الاستخدام. اكتب لنا عدد الأجهزة والنظام المطلوب ليصلك عرض.", chips: [act("اطلب عرضاً", "contact", "business")] }) },
    { id: "choose", w: "اختار اختر يناسبني تنصحني انصح افضل احسن محتار فرق مقارنه recommend choose best", r: () => ({ text: "ما أكثر شيء تريد ترتيبه الآن؟", chips: [say("مالي ومصروفي", "نظام المصروف والمال"), say("دراسة وامتحان", "طالب وزاري"), say("مهامي وعاداتي", "تنظيم المهام والعادات"), say("درجات طلابي", "معلم درجات صف"), say("تعلّم ديني", "تعلم العلوم الشرعية"), say("ألم وتر الركبة", "وتر الركبة")] }) },
    { id: "list", w: "انظمه تطبيقات برامج منتجات apps products list", x: "ما كل", r: () => ({ text: `لدينا الآن:\n${C.items.map((x) => `${x.name}: ${x.tagline}`).join("\n")}`, chips: C.items.slice(0, 6).map((x) => say(x.name)) }) },
    { id: "who", w: "صرح شركتكم انتم منو من انتم sarh about", r: () => ({ text: "صَرح منصة أنظمة عربية. كل نظام فيها يحل مشكلة واحدة: المال، أو الدراسة، أو تنظيم اليوم، أو إدارة المدرسة. تدفع مرة واحدة ولا يوجد اشتراك.", chips: [say("ما الأنظمة؟"), say("ساعدني أختار")] }) },
    { id: "hi", w: "مرحبا سلام هلا هلو اهلا السلام شلونك صباح مساء hello hi", r: () => ({ text: "أهلاً بك. اسألني عن أي نظام أو سعره أو طريقة تفعيله، أو اختر من هنا:", chips: START() }) },
    { id: "thanks", w: "شكرا ممتاز تسلم مشكور رائع thanks thank", r: () => ({ text: "على الرحب والسعة. هل تحتاج شيئاً آخر؟", chips: [say("ساعدني أختار"), act("راسل المالك", "contact", "other")] }) },
  ];
  const START = () => [say("ساعدني أختار"), say("كم الأسعار؟"), say("كيف أفعّل النظام؟"), say("ضاع هاتفي أو كودي", "ضاع هاتفي"), say("متى يُفتح الشراء؟"), act("راسل المالك", "contact", "other")];

  /* وصف مشكلة لا اسم نظام: نرشّح النظام ونقول لماذا */
  const MONEY = "راتب|راتبي|معاش|فلوس|فلوسي|مصروف|مصروفي|دخل|مالي", STUDY = "ابني|بنتي|ابنتي|اخي|اختي|درس|دروس|دروسي|ماده|فيزياء|كيمياء|رياضيات|احياء|منهج|سادس";
  const NEEDS = [
    { slug: "myschool", re: new RegExp(`(${STUDY})(?=.*(لا يفهم|ما يفهم|لا افهم|ما افهم|ما تفهم|لا تفهم|صعب|ضعيف|راسب|يشرح|شرح))`), text: "كُرّاس يناسبه. يبدأ بالسؤال الذي جاء الدرس ليحلّه، ثم يرسم الشرح على السبورة خطوة بعد خطوة، ومعه مجسّم يديره بيده ويغيّر قيمه.\nوبعدها أسئلة الكتاب وأسئلة وزارية يعرف منها أين يقف." },
    { slug: "khizana", re: new RegExp(`(${MONEY})(?=.*(يخلص|تخلص|ينتهي|تنتهي|يكفي|تكفي|يروح|تروح|يذهب|تذهب|يضيع|تضيع|يختفي|ما يبق|لا يبق|وين|اين|نهايه الشهر|اخر الشهر))|(وين|اين) .*(${MONEY})`), text: "خِزانة تجيب عن هذا بالضبط. اكتب «صرفت 15 ألف غداء» فتعرف المبلغ والفئة وتسجّلها.\nثم ترى أين ذهب المال هذا الشهر، وكم سيبقى معك بعد سنة إن بقيت على الطريقة نفسها." },
    { slug: "mihwer", re: /فوضي|التزم|ملتزم|تسويف|اؤجل|اوجل|اجل مهام|انسي مهام|انسي موعد|يضيع وقتي|يضيع يومي|وقتي يضيع|يومي يضيع|مشتت/, text: "جرّب نَيْسَب. يضع يومك على طريق واحد: صلاتك ومهامك وعاداتك، كلٌّ في وقته.\nتمشي محطة بعد محطة، وما فاتك يبقى ظاهراً حتى تعود إليه." },
  ];

  /* الجواب: { text, chips, form, known } — دالة نقية يختبرها assistant.test.cjs */
  function answer(question, context = {}) {
    const list = tokens(question); if (!list.length) return { text: "اكتب سؤالك بكلمات قليلة، مثل: كم سعر خِزانة؟", chips: START(), known: true, id: "empty" };
    const found = product(list, question), named = found?.score >= 5 ? found.item : null;
    const item = found?.item || (context.slug ? C.get(context.slug) : null);

    if (/(معني|يعني|تعني|لماذا سمي|ليش سمي|سبب التسميه|سبب الاسم)/.test(norm(question)) && /(صرح|اسم|sarh)/.test(norm(question))) return { id: "meaning", known: true, text: "الصَّرح في العربية هو القصر، وكل بناء عالٍ. ومن أصله «صرّح بما في نفسه»، أي أظهره بوضوح.\nلذلك هو بناء واحد، ولكل شأن في يومك باب فيه: مالك، ودراستك، ويومك، وصحتك.", chips: [say("ما الأنظمة؟"), say("ساعدني أختار")] };
    const need = !/(سعر|بكم|كم سعر|كود|تفعيل|استرجاع)/.test(norm(question)) && NEEDS.find((n) => n.re.test(norm(question))), fit = need && C.get(need.slug);
    if (fit && (!named || named === fit)) return { id: "need", known: true, slug: fit.slug, text: need.text, chips: productChips(fit) };

    let intent = null, top = 0;
    for (const it of INTENTS) {
      let s = 0;
      if (it.need) { const hit = it.need.map((group) => has(list, group)); if (hit.every((h) => h >= 0.7) && (!it.neg || norm(question).split(" ").some((w) => norm(it.neg).split(" ").includes(w.replace(/^و(?=ما$|لا$|مو$)/, ""))))) s = it.bonus; }
      else { for (const w of new Set(it.w.split(" "))) { const k = stem(norm(w)); const m = Math.max(0, ...list.map((x) => near(x, k))); if (m) s = Math.max(s, 2 * m) + (s ? 0.25 : 0); } if (s && it.x) for (const w of it.x.split(" ")) if (list.some((x) => near(x, stem(norm(w))) === 1)) s += 0.5; }
      if (s && it.pri) s += it.pri;
      if (s > top) { top = s; intent = it; }
    }

    /* أسئلة النظام نفسه: أقرب سؤال شائع أو ميزة */
    let faq = null, faqScore = 0;
    for (const it of item ? [item] : []) {
      for (const entry of [...it.faq, ...it.features.map((f) => ({ q: f.title, a: `${f.title}: ${f.text}` })), ...it.shots.map((s) => ({ q: s.title, a: s.text }))]) {
        const q = [...new Set(tokens(entry.q))]; if (!q.length) continue;
        const own = new Set(tokens(`${it.name} ${it.slug}`)); const asked = list.filter((x) => !own.has(x)); if (!asked.length) continue;
        const hits = asked.reduce((sum, x) => sum + Math.max(0, ...q.map((y) => near(x, y))), 0); const s = hits * (hits / Math.max(q.length, asked.length) + 0.5);
        if (hits >= 1 && s > faqScore) { faqScore = s; faq = { ...entry, item: it }; }
      }
    }
    if (item && /(لمن|يناسب مين|مناسب لمن|يفيد من)/.test(norm(question))) return { id: "audience", known: true, slug: item.slug, text: `${item.name} يناسب:\n${item.audience.map((a) => `• ${a}`).join("\n")}`, chips: productChips(item).filter((c) => c.label !== "لمن يناسب؟") };
    if (item && /(ابدا|بدايه|استخدم|استعمل|طريقه الاستخدام|اول مره)/.test(norm(question)) && item.steps?.length && !["activate", "buy", "install"].includes(intent?.id)) return { id: "steps", known: true, slug: item.slug, text: `للبدء مع ${item.name}:\n${item.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`, chips: [...(item.url ? [go(`افتح ${item.name}`, item.url)] : []), go("التفاصيل", page(item))] };
    if (faq && faqScore >= 1.3 && faqScore >= top * 0.75) return { id: "faq", known: true, slug: faq.item.slug, text: faq.a, chips: productChips(faq.item) };
    if (intent && top >= 1.4 && !(named && ["who", "list", "hi"].includes(intent.id)) && !(found && found.score >= 1 && ["list", "business", "who"].includes(intent.id) && top < 2.4)) { const r = intent.r(item); return { id: intent.id, known: true, slug: item?.slug, ...r }; }
    if (found) return { id: "product", known: true, slug: found.item.slug, text: `${found.item.name}: ${found.item.description}\n${priceText(found.item)}${found.item.notice ? `\n${found.item.notice}` : ""}`, chips: productChips(found.item) };
    return { id: "unknown", known: false, text: "لا أملك جواباً موثوقاً عن هذا، ولن أخمّن. أستطيع إيصال سؤالك إلى المالك ليجيبك بنفسه، أو اختر موضوعاً:", chips: [act("أرسل سؤالي إلى المالك", "contact", "other"), ...START().slice(0, 4)] };
  }
  window.SarhAssistant = { answer };
  if (!window.SarhUI) return;

  /* ---- نموذج التواصل، تستخدمه صفحة «تواصل» والمساعد ---- */
  const { el, icon, t, base, src } = window.SarhUI;
  function contactForm({ topic = "other", product: slug = "", message = "", onDone } = {}) {
    const status = el("p", { class: "say", role: "status" });
    const name = el("input", { required: true, minLength: 2, maxLength: 80, autocomplete: "name" }), contact = el("input", { required: true, minLength: 3, maxLength: 120, dir: "auto" }), text = el("textarea", { required: true, minLength: 5, maxLength: 2000, value: message });
    const kind = el("select", {}, [["buy", t("شراء أو سعر", "Buying")], ["activation", t("كود أو تفعيل", "Activation")], ["problem", t("مشكلة في نظام", "A problem")], ["business", t("عرض لمدرسة أو شركة", "Schools and companies")], ["other", t("أمر آخر", "Something else")]].map(([v, l]) => el("option", { value: v, text: l, selected: v === topic })));
    const which = el("select", {}, el("option", { value: "", text: t("لا يخص نظاماً محدداً", "No specific app") }), C.items.map((i) => el("option", { value: i.slug, text: i.name, selected: i.slug === slug })));
    const send = el("button", { class: "btn", type: "submit", text: t("أرسل الرسالة", "Send message") });
    const field = (label, node, hint) => el("label", { class: "field" }, el("span", { text: label }), node, hint && el("small", { text: hint }));
    const form = el("form", { class: "form", onsubmit: async (event) => {
      event.preventDefault(); send.disabled = true; status.dataset.state = ""; status.textContent = t("جارٍ الإرسال…", "Sending…");
      try {
        const result = await window.SarhStore.sendContactMessage({ name: name.value, contact: contact.value, topic: kind.value, message: text.value, product: which.value });
        const done = t(`وصلت رسالتك. رقمها ${result.reference}. نردّ عليك عبر الوسيلة التي كتبتها.`, `Received. Reference ${result.reference}. We will reply using the contact you gave.`);
        if (onDone) onDone(done); else { form.reset(); status.dataset.state = "success"; status.textContent = done; }
      } catch (error) {
        const known = /[\u0600-\u06FF]/.test(error?.message || "") && !/schema cache|Supabase/i.test(error.message);
        status.dataset.state = "error"; status.replaceChildren(known ? error.message : t("تعذّر الإرسال الآن. راسلنا على إنستغرام ", "Could not send right now. Message us on Instagram "), ...(known ? [] : [el("a", { href: "https://www.instagram.com/sarh.1448/", target: "_blank", rel: "noopener noreferrer", text: "@sarh.1448" })]));
      } finally { send.disabled = false; }
    } }, field(t("اسمك", "Your name"), name), field(t("كيف نردّ عليك؟", "How do we reply?"), contact, t("بريد أو هاتف أو حساب إنستغرام", "Email, phone or Instagram")), field(t("الموضوع", "Topic"), kind), field(t("النظام", "App"), which), field(t("رسالتك", "Message"), text, t("لا تكتب كلمة مرور ولا كوداً كاملاً", "Do not include passwords or full codes")), send, status);
    return form;
  }
  window.SarhContactForm = contactForm;
  document.querySelectorAll("[data-contact-form]").forEach((slot) => slot.replaceChildren(contactForm({ topic: new URLSearchParams(location.search).get("topic") || "other", product: new URLSearchParams(location.search).get("p") || "" })));

  /* ---- نافذة المحادثة ---- */
  const context = { slug: document.body.dataset.product || "" };
  let panel = null, log = null, lastQuestion = "";
  const fab = el("button", { class: "bot-fab", type: "button", "aria-haspopup": "dialog", "aria-label": t("اسأل مساعد صَرح", "Ask Sarh's assistant"), onclick: open }, el("img", { src: src("assets/brand/arch.webp"), alt: "" }), el("b", { text: t("اسأل صَرح", "Ask Sarh") }));
  document.body.append(fab);
  document.addEventListener("click", (event) => { if (event.target.closest("[data-bot-open]")) open(); });

  const href = (url) => (/^https:/.test(url) ? url : base + url);
  const scroll = (node) => { log.scrollTop = node.offsetTop - 70; };
  function chips(list) {
    return el("div", { class: "chips" }, list.map((c) => c.href ? el("a", { class: "chip", href: href(c.href), text: c.label, ...(/^https:/.test(c.href) ? { target: "_blank", rel: "noopener noreferrer" } : {}) })
      : el("button", { class: `chip${c.action ? " go" : ""}`, type: "button", text: c.label, onclick: () => c.run ? c.run() : c.task ? (put(el("div", { class: "msg me-say", text: c.label })), perform(c.task)) : c.say ? ask(c.say, c.label) : run(c) })));
  }
  function run({ action, value }) {
    if (action === "add") { window.SarhCart.add(value); close(); }
    else if (action === "bundle") { window.SarhCart.addBundle(); close(); }
    else if (action === "cart") { close(); window.SarhCart.open(); }
    else if (action === "contact") form(value);
  }
  function form(topic) {
    const node = contactForm({ topic, product: context.slug, message: lastQuestion, onDone: (done) => { node.replaceWith(el("div", { class: "msg", text: done })); } });
    log.append(node); scroll(node); node.querySelector("input").focus({ preventScroll: true });
  }
  /* الأكواد والبريد لا تظهر في السجل ولا تُرسل ضمن الأسئلة غير المعروفة */
  const mask = (text) => text.replace(/SARH[\s-]*(?:[A-Z0-9]{4}[\s-]*){2,8}/gi, (m) => `SARH-…-${m.replace(/[^A-Z0-9]/gi, "").slice(-4).toUpperCase()}`);
  const put = (node) => { log.append(node); requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; }); return node; };
  const talk = (text) => put(el("div", { class: "msg", text }));
  let waiting = null, typing = null;
  const settle = (value) => { const w = waiting; waiting = null; w?.end?.(); if (w) value === undefined ? w.reject(new Error("cancelled")) : w.resolve(value); };
  /* أدوات المنفّذ: يتكلم، يعرض خطواته، ويسأل ثم ينتظر */
  const ui = {
    say: (text) => { typing?.remove(); typing = null; talk(text); }, card: (node) => put(node), close: () => close(), go: (url) => { location.href = base + url; if (location.pathname.endsWith(url.split("#")[0])) close(); },
    stuck: () => log.querySelectorAll(".plan li:not(.ok):not(.no)").forEach((li) => { if (li.closest(".plan") === [...log.querySelectorAll(".plan")].at(-1)) li.className = "no"; }),
    chips: (list) => put(chips(list)), contact: (topic, message, product) => { const node = contactForm({ topic, product, message, onDone: (done) => node.replaceWith(el("div", { class: "msg", text: done })) }); put(node); },
    plan(steps) {
      typing?.remove(); typing = null; const items = steps.map((text, i) => el("li", { class: i ? "" : "now", text })); put(el("ol", { class: "plan", "aria-label": t("ما أنفّذه الآن", "What I am doing") }, items));
      let at = 0; const next = (cls) => { if (items[at]) items[at].className = cls; at += 1; if (items[at]) items[at].className = "now"; };
      return { tick: () => next("ok"), fail: () => next("no"), skip: (why) => { if (items[at]) items[at].append(el("small", { text: why })); next("skip"); } };
    },
    choose(question, options) {
      settle(); this.say(question);
      return new Promise((resolve, reject) => { const row = put(el("div", { class: "chips" }, options.map(([label, value]) => el("button", { class: "chip", type: "button", text: label, onclick: () => { put(el("div", { class: "msg me-say", text: label })); settle(value); } })))); waiting = { kind: "choice", options, resolve, reject, end: () => row.remove() }; });
    },
    async confirm(question, yes) { return (await this.choose(question, [[yes, true], [t("لا، تراجع", "No"), false]])) === true; },
    input(question, check, placeholder = "") {
      settle(); this.say(question); const box = panel.querySelector(".send input"), old = box.placeholder; if (placeholder) box.placeholder = placeholder; box.focus({ preventScroll: true });
      return new Promise((resolve, reject) => { const row = put(el("div", { class: "chips" }, el("button", { class: "chip", type: "button", text: t("إلغاء", "Cancel"), onclick: () => { settle(); talk(t("ألغيت. لم أغيّر شيئاً.", "Cancelled.")); } }))); waiting = { kind: "input", check, resolve, reject, end: () => { row.remove(); box.placeholder = old; } }; });
    },
  };
  let worker = null;
  const agent = () => (worker ||= window.SarhAgent && window.SarhSupport && window.SarhStore?.isConfigured() ? window.SarhAgent.build(ui) : null);
  async function perform(task, question = "", item = null) {
    settle(); log.querySelectorAll(".chips").forEach((n) => n.remove()); if (!agent()) return form("other");
    typing = put(el("div", { class: "msg typing", "aria-label": t("لحظة", "One moment") }, el("i"), el("i"), el("i")));
    try { await agent().run(task, question, item); } finally { typing?.remove(); typing = null; }
  }
  /* إجابة معلومات عادية من الكتالوج */
  function reply(question, shown, mine) {
    const r = answer(question, context); if (r.slug) context.slug = r.slug;
    lastQuestion = r.known ? "" : shown;
    if (!r.known) window.SarhStore?.isConfigured() && window.SarhStore.logAssistantGap(shown.replace(/\S+@\S+/g, "[بريد]").replace(/\d{6,}/g, "[رقم]")).catch(() => {});
    log.append(el("div", { class: "msg", text: r.text })); if (r.chips?.length) log.append(chips(r.chips)); if (r.form) form("other");
    if (mine) scroll(mine); return r;
  }
  async function ask(question, shown = question) {
    const hidden = mask(shown), mine = el("div", { class: "msg me-say", text: hidden });
    if (waiting?.kind === "input") { log.append(mine); const wrong = waiting.check?.(question.trim()); if (wrong) return void talk(wrong); return settle(question.trim()); }
    if (waiting?.kind === "choice") { const q = norm(question), yes = /^(نعم|اي|اكيد|موافق|تمام|نفذ|yes|ok)/.test(q), no = /^(لا|كلا|تراجع|الغ|no)/.test(q), hit = waiting.options.find(([label, value]) => (value === true && yes) || (value === false && no) || norm(label) === q || (q.length > 2 && norm(label).includes(q)) || (norm(label).length > 2 && q.includes(norm(label)))); if (hit) { log.append(mine); return settle(hit[1]); } settle(); }
    log.querySelectorAll(".chips").forEach((node) => node.remove()); log.append(mine);
    const task = window.SarhAgent?.match(norm(question), question), found = product(tokens(question), question);
    if (task && agent()) {
      /* الزائر يستحق الجواب أولاً، ثم الدخول إن أراد التنفيذ */
      if (["mycode", "refund"].includes(task) && !(await window.SarhStore.currentUser().catch(() => null))?.user) { reply(question, hidden, mine); return; }
      return perform(task, question, found?.score >= 5 ? found.item : task === "install" && context.slug ? C.get(context.slug) : null);
    }
    reply(question, hidden, mine);
  }
  function build() {
    const input = el("input", { class: "inp", placeholder: t("اكتب سؤالك", "Type your question (Arabic works best)"), "aria-label": t("سؤالك", "Your question"), maxLength: 600, enterkeyhint: "send" });
    log = el("div", { class: "log", role: "log", "aria-live": "polite" });
    panel = el("section", { class: "bot", role: "dialog", "aria-label": t("مساعد صَرح", "Sarh assistant"), hidden: true },
      el("header", {}, el("img", { src: src("assets/brand/arch.webp"), alt: "" }), el("div", {}, el("b", { text: t("مساعد صَرح", "Sarh assistant") }), el("small", { text: t("يجيب وينفّذ معك: أكواد، حماية، وطلبات", "Answers, and acts on your account") })), el("button", { class: "ib", type: "button", "aria-label": t("إغلاق", "Close"), onclick: close }, icon("close"))),
      log, el("form", { class: "send", onsubmit: (event) => { event.preventDefault(); const v = input.value.trim(); if (v) { input.value = ""; ask(v); } } }, input, el("button", { class: "btn sm", type: "submit", "aria-label": t("إرسال", "Send") }, icon("send"))));
    document.body.append(panel);
    const item = context.slug && C.get(context.slug);
    log.append(el("div", { class: "msg", text: item ? `أهلاً بك. اسألني عن ${item.name}، أو عن أي نظام آخر في صَرح.` : "أهلاً بك في صَرح. اسألني عن أي نظام أو سعره أو طريقة تفعيله." }),
      chips(item ? [say("لمن يناسب؟", `لمن يناسب ${item.name}`), say("كم سعره؟", `كم سعر ${item.name}`), say("كيف أبدأ؟", `كيف ابدأ استخدام ${item.name}`), act("راسل المالك", "contact", "other")] : START()));
    panel.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  }
  function open() { if (!panel) build(); panel.hidden = false; fab.hidden = true; panel.querySelector(".send input").focus({ preventScroll: true }); greet(); }
  /* يعرف من يكلمه: يحدّث الترحيب بما في الحساب، ويكمل مهمة توقفت عند الدخول */
  let greeted = false;
  async function greet() {
    if (greeted || !agent()) return; greeted = true;
    let task = ""; try { task = sessionStorage.getItem("sarh-agent") || ""; } catch { /* مغلق */ }
    const hello = await agent().hello(); if (!hello) { greeted = false; return; }
    if (task) { try { sessionStorage.removeItem("sarh-agent"); } catch { /* مغلق */ } put(el("div", { class: "msg", text: t("دخلت. لنكمل من حيث توقفنا.", "You are in. Let us continue.") })); return perform(task); }
    if (log.querySelector(".me-say")) return; log.replaceChildren(el("div", { class: "msg", text: hello.text }), chips(hello.chips));
  }
  addEventListener("sarh:signed-in", () => { let task = ""; try { task = sessionStorage.getItem("sarh-agent"); } catch { /* مغلق */ } if (task) { greeted = false; open(); } });
  function close() { panel.hidden = true; fab.hidden = false; fab.focus(); }
})();
