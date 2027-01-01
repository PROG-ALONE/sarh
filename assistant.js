/* مساعد صَرح — يجيب من معلومات الكتالوج والسياسات على الجهاز، بلا خدمة خارجية، وينفّذ المهام عبر assistant-agent.js.
   ما لا يعرفه لا يخترعه: يعرض التواصل مع المالك ويسجّل السؤال (بلا بيانات شخصية) ليُضاف جوابه. */
(() => {
  "use strict";
  const C = window.SarhCatalog;
  const norm = (text) => String(text || "").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/[پ]/g, "ب").replace(/[گک]/g, "ك").replace(/چ/g, "ج").replace(/ڤ/g, "ف").replace(/ی/g, "ي")
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const STOP = new Set("في من على عن الى هل ما ماذا هو هي انا انت هذا هذه ذلك التي الذي مع او ثم لو اذا كل بعد قبل عند لي لك لنا يا اي شي شيء ان لا نعم اريد ممكن لو سمحت the a an is are do does i you to of in for my it can how what".split(" "));
  const stem = (w) => { if (/^(ال)?مالك$/.test(w)) return "مالك"; let x = w.replace(/^(وال|بال|كال|فال|لل|ال)(?=.{3})/, "").replace(/^[وفبلك](?=.{4})/, ""); x = x.replace(/(هما|كما|ها|هم|كم|نا|ات|ون|ين|يه|ته|تي|ك|ه|ي)$/, (m) => (x.length - m.length >= 3 ? "" : m)); return x; };
  const DIALECT = { وين: "اين", راح: "ذهب", شكد: "كم", شقد: "كم", بيش: "سعر", منو: "من", ليش: "لماذا", شلون: "كيف", اكو: "يوجد", هسه: "الان", ماكو: "لا" };
  const tokens = (text) => norm(text).split(" ").map((w) => DIALECT[w] || w).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
  const near = (a, b) => { if (a === b) return 1; if (a.length < 4 || b.length < 4) return 0; if (a.startsWith(b) || b.startsWith(a)) return 0.8; if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return 0;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let prev = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const cur = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; } } return row[b.length] <= 1 ? 0.7 : 0; };
  const money = (n) => `${Number(n).toLocaleString("en-US")} د.ع`;
  const has = (list, words) => words.split(" ").map((w) => stem(norm(w))).reduce((best, w) => Math.max(best, ...list.map((x) => near(x, w)), 0), 0);

  window.SarhWords = { norm, tokens, stem, near };

  function product(list, text) {
    let best = null, score = 0;
    const plain = ` ${norm(text)} `;
    for (const item of C.items) {
      let s = 0;
      for (const name of [item.name, item.en, item.slug]) if (name && (plain.includes(` ${norm(name)} `) || plain.includes(` ل${norm(name)} `) || plain.includes(` ب${norm(name)} `) || plain.includes(` و${norm(name)} `))) s += 6;
      if (!C.waiting(item)) for (const key of (item.keys || "").split(" ")) if (key) { const k = stem(norm(key)); s += Math.max(0, ...list.map((x) => near(x, k))) * 1.1; }
      if (s > score) { score = s; best = item; }
    }
    return score >= 1 ? { item: best, score } : null;
  }

  const go = (label, href) => ({ label, href });
  const say = (label, text = label) => ({ label, say: text });
  const act = (label, action, value) => ({ label, action, value });
  const page = (item) => C.pageOf(item);
  const priceText = (item) => C.waiting(item) ? `${item.name} قريباً. لم يُفتح بعد.` : !C.live ? "لم تصلني الأسعار الآن. تجد السعر في صفحة النظام." : !item.price ? `سعر ${item.name} لم يُعلن بعد.` : item.final < item.price ? `سعر ${item.name} الآن ${money(item.final)} بدل ${money(item.price)}، دفعة واحدة بلا اشتراك.` : `سعر ${item.name} ${money(item.price)}، دفعة واحدة بلا اشتراك.`;
  const bundleText = () => { if (!C.live) return "لم تصلني الأسعار الآن. تجد سعر الباقة في الصفحة الرئيسية."; if (!C.bundleOpen()) return "الباقة غير متاحة الآن، لأن أحد أنظمتها لم يُنشر بعد. كل نظام متاح تشتريه وحده."; const five = C.items.filter((x) => x.bundle), sum = five.reduce((a, x) => a + (x.price || 0), 0); return `الباقة الكاملة ${money(C.bundle.final)} وتشمل ${five.map((x) => x.name).join(" و")}. مجموعها منفردة ${money(sum)}، فتوفّر ${money(sum - C.bundle.final)}.`; };
  const productChips = (item) => C.waiting(item) ? [say("ما المتاح الآن؟", "ما الانظمة")] : [...(item.buyable ? [act("أضفه إلى السلة", "add", item.slug)] : []), go(`صفحة ${item.name}`, page(item)), say("كم سعره؟", `كم سعر ${item.name}`), say("لمن يناسب؟", `لمن يناسب ${item.name}`)];

  /* النوايا: كلمات قوية وكلمات مساندة */
  const INTENTS = [
    { id: "human", w: "مالك تواصل اتواصل موظف انسان بشري اكلم احجي راسل مراسله شكوي اقتراح صاحب contact human owner", x: "رقم واتساب هاتف ايميل بريد", r: () => ({ text: "أوصل رسالتك إلى المالك مباشرة. اكتب اسمك ووسيلة الرد عليك وما تحتاجه.", form: true }) },
    { id: "coupon", pri: 1, w: "خصم كوبون تخفيض عروض عرض coupon discount", x: "كود رمز", r: () => ({ text: "إن كان لديك كود خصم فاكتبه داخل السلة ثم اضغط «تطبيق»، ويتغير المجموع مباشرة.\nوالخصومات المعلنة تظهر على سعر النظام نفسه دون كود.\nكود الخصم يخفّض السعر فقط، أما كود التفعيل فيفتح النظام بعد الشراء.", chips: [act("افتح السلة", "cart"), say("ما كود التفعيل؟")] }) },
    { id: "activate", pri: 0.6, w: "تفعيل افعل فعل ترخيص مفتاح سيريال activate activation license", x: "كود رمز ادخل", r: (item) => ({ text: `خطوات التفعيل${item ? ` لـ${item.name}` : ""}:\n1. ادخل إلى حسابك في صَرح بالبريد نفسه الذي اشتريت به.\n2. اكتب الكود في خانة «لديك كود تفعيل؟»، وهو يبدأ بـ SARH.\n3. يظهر النظام ضمن تراخيصك، ثم افتحه وسجّل الدخول.\nيقبل الكود الأحرف الصغيرة والكبيرة، مع الشرطات أو دونها.`, chips: [go("افتح حسابي", "account.html#licenses"), say("الكود لا يعمل"), say("لم يصلني الكود")] }) },
    { id: "codefail", w: "", need: ["كود رمز تفعيل code", "يعمل يشتغل يقبل خطا غلط مرفوض صالح مستخدم منتهي مشكله رفض invalid"], neg: "لا ما مو خطا غلط مرفوض رفض مشكله منتهي مستخدم invalid not", bonus: 4, r: () => ({ text: "جرّب بالترتيب:\n1. تأكد أنه كود تفعيل يبدأ بـ SARH، وليس كود خصم.\n2. انسخه كاملاً بلا مسافة في أوله أو آخره.\n3. تأكد أنك داخل بالحساب الذي اشتريت به، فالكود مرتبط به.\n4. بعد خمس محاولات خاطئة ينتظر النظام 15 دقيقة حمايةً لك.\nإن بقيت المشكلة فراسل المالك ولا تكتب الكود كاملاً، يكفي آخر أربعة أحرف.", chips: [act("راسل المالك", "contact", "activation"), go("حسابي", "account.html#licenses")] }) },
    { id: "codelost", w: "", need: ["كود رمز بريد ايميل رساله code email", "الاقي اجد احصل القي وصل يصل وصلني يصلني استلم استلمت ضاع فقدت نسيت receive lost"], bonus: 3.5, r: () => ({ text: "رمز الدخول: انتظر دقيقة، ثم راجع البريد غير المرغوب، ثم اضغط «إعادة إرسال الرمز».\nكود التفعيل: لا يضيع، فهو محفوظ في حسابك ضمن الطلب ويمكنك نسخه أو إعادة إرساله إلى بريدك.", chips: [go("افتح حسابي", "account.html"), act("راسل المالك", "contact", "activation")] }) },
    { id: "refund", w: "استرجاع استرداد ارجاع ارجع استرد الغاء refund", x: "مبلغ فلوس", r: () => ({ text: "تقدّم طلب الاسترجاع من حسابك، أسفل الطلب المدفوع، وتكتب السبب. يُراجع يدوياً وتظهر لك نتيجته هناك.\nالشروط النهائية تُنشر قبل فتح الشراء.", chips: [go("سياسة الاسترجاع", "refund.html"), go("حسابي", "account.html")] }) },
    { id: "buy", w: "شراء اشتري اشتريه ادفع دفع دفعه سله طلب ماستر فيزا زين كاش wayl وايل buy pay checkout", x: "كيف طريقه متي", r: (item) => ({ text: `${item?.buyable ? `${priceText(item)}\n` : ""}الشراء مغلق حالياً إلى أن يكتمل اعتماد بوابة الدفع. تستطيع تجهيز سلتك الآن وتبقى محفوظة على جهازك.\nلا تحوّل مبلغاً إلى أي حساب شخصي؛ الدفع سيكون من صفحة الدفع الرسمية داخل الموقع فقط.`, chips: [...(item?.buyable ? [act(`أضف ${item.name}`, "add", item.slug)] : []), act("افتح السلة", "cart"), act("راسل المالك", "contact", "buy")] }) },
    { id: "bundle", pri: 0.6, w: "باقه حزمه مجموعه بندل كلها bundle", r: () => ({ text: bundleText(), chips: [...(C.bundleOpen() ? [act("أضف الباقة", "bundle")] : []), say("كم سعر كل نظام؟")] }) },
    { id: "price", w: "سعر اسعار كم بكم بيش شكد شقد يكلف تكلفه ثمن price cost much", r: (item) => item ? { text: priceText(item) + (item.bundle && C.bundleOpen() ? `\nوضمن الباقة الكاملة: أربعة أنظمة معاً ${money(C.bundle.final)}.` : ""), chips: productChips(item).filter((c) => c.label !== "كم سعره؟") } : { text: `${C.items.map((x) => `${x.name}: ${C.waiting(x) ? "قريباً" : x.price ? money(x.final) : "يُعلن لاحقاً"}`).join("\n")}${C.bundleOpen() ? `\n\n${bundleText()}` : "\n\nدفعة واحدة لكل نظام، بلا اشتراك."}`, chips: [...(C.bundleOpen() ? [act("أضف الباقة", "bundle")] : []), say("احسب لي المجموع", "كم مجموع خزانة ونيسب"), say("ساعدني أختار")] } },
    { id: "subscription", w: "اشتراك شهر شهري سنوي subscription monthly", r: () => ({ text: "لا يوجد اشتراك. تدفع مرة واحدة لكل نظام، ويبقى الترخيص على حسابك.", chips: [say("كم الأسعار؟")] }) },
    { id: "trial", pri: 0.3, w: "تجربه تجريبي اجرب جرب مجاني مجانا ببلاش trial free demo", r: (item) => ({ text: `سياسة التجربة 48 ساعة لكل نظام، تبدأ من أول دخول داخل النظام بعد ربطه بحسابك في صَرح، وتُفعّل مع فتح المتجر.\n${item?.url ? `وتستطيع الآن فتح ${item.name} ومشاهدته بنفسك.` : "ويمكنك الآن مشاهدة الشاشات الحقيقية في صفحة كل نظام."}\nوبياناتك تبقى محفوظة بعد انتهاء المدة.`, chips: item?.url ? [go(`افتح ${item.name}`, item.url), go("تفاصيله", page(item))] : [go("تصفّح الأنظمة", "index.html#systems")] }) },
    { id: "install", w: "تثبيت اثبت تنزيل انزل نزل تحميل احمل حمل ستور ابل بلاي ايفون اندرويد ايباد install download iphone android", x: "كيف شاشه تطبيق", r: (item) => ({ text: "الأنظمة تعمل من المتصفح، ولا تحتاج إلى متجر تطبيقات. ولإضافتها إلى شاشتك:\nآيفون وآيباد: افتح النظام في Safari، ثم زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية».\nأندرويد: افتحه في Chrome، ثم القائمة، ثم «تثبيت التطبيق».\nالحاسوب: أيقونة التثبيت في شريط العنوان.", chips: item?.url ? [go(`افتح ${item.name}`, item.url)] : C.items.filter((x) => x.url).slice(0, 4).map((x) => go(`افتح ${x.name}`, x.url)) }) },
    { id: "offline", w: "انترنت اوفلاين نت offline", x: "بدون بلا يعمل", r: (item) => ({ text: `${item ? `${item.name}: ` : ""}تختلف قابلية العمل دون إنترنت من نظام إلى آخر. أول فتح والدخول والتفعيل والمزامنة تحتاج اتصالاً، وما يُحفظ على جهازك تستطيع الرجوع إليه.`, chips: item ? [go(`صفحة ${item.name}`, page(item))] : [] }) },
    { id: "devices", w: "جهاز اجهزه جهازين هاتف موبايل انقل نقل device devices", x: "كم اكثر تغيير", r: () => ({ text: "الترخيص على حسابك، ومعه جهاز نشط واحد لكل نظام. إذا غيّرت جهازك فادخل بالحساب نفسه، ويُنقل الترخيص بعد التحقق منك. وإن ضاع الجهاز القديم أوقف لك الترخيص وأطلب كوداً بديلاً من هنا.\nللمدارس والمكاتب التي تحتاج عدة أجهزة، راسل المالك لعرض خاص.", chips: [act("راسل المالك", "contact", "business")] }) },
    { id: "login", w: "دخول ادخل تسجيل اسجل حساب باسورد كلمه مرور login sign account password", x: "انشاء كيف", r: () => ({ text: "افتح صفحة الدخول واكتب بريدك ثم الرمز الذي يصلك، أو تابع بحساب Google. إن لم يكن لديك حساب أُنشئ لك في الخطوة نفسها.\nلا نطلب كلمة مرورك في محادثة أو رسالة أبداً.", chips: [go("صفحة الدخول", "account.html")] }) },
    { id: "privacy", w: "خصوصيه امان امن بيانات بياناتي سريه تجسس تبيعون privacy data secure", r: () => ({ text: "بياناتك لك. ما تكتبه داخل كل نظام لا يظهر لنا في لوحة المتجر، ولا نبيع بيانات ولا نعرض إعلانات.\nنقيس عدد الزوار والأجهزة النشطة بمعرّف عشوائي بلا اسم.", chips: [go("سياسة الخصوصية", "privacy.html")] }) },
    { id: "business", pri: 0.6, w: "مدارس نسخ شركه شركات مكتب موسسه جهه فروع موظفين business school company", r: () => ({ text: "نوفر للمدارس والمكاتب نسخاً لعدة أجهزة مع تفعيل جماعي وتدريب على الاستخدام. اكتب لنا عدد الأجهزة والنظام المطلوب ليصلك عرض.", chips: [act("اطلب عرضاً", "contact", "business")] }) },
    { id: "choose", w: "اختار اختر يناسبني تنصحني انصح افضل احسن محتار فرق مقارنه recommend choose best", r: () => ({ text: "ما أكثر شيء تريد ترتيبه الآن؟", chips: [say("مالي ومصروفي", "نظام المصروف والمال"), say("دراسة وامتحان", "طالب وزاري"), say("مهامي وعاداتي", "تنظيم المهام والعادات"), say("درجات طلابي", "معلم درجات صف"), say("ألم وتر الركبة", "وتر الركبة")] }) },
    { id: "list", w: "انظمه تطبيقات برامج منتجات apps products list", x: "ما كل", r: () => ({ text: `لدينا الآن:\n${C.items.map((x) => `${x.name}: ${C.waiting(x) ? "قريباً" : x.tagline}`).join("\n")}`, chips: C.listed().slice(0, 6).map((x) => say(x.name)) }) },
    { id: "who", w: "صرح شركتكم انتم منو من انتم sarh about", r: () => ({ text: "صَرح منصة أنظمة عربية. كل نظام فيها يحل مشكلة واحدة: المال، أو الدراسة، أو تنظيم اليوم، أو إدارة المدرسة. تدفع مرة واحدة ولا يوجد اشتراك.", chips: [say("ما الأنظمة؟"), say("ساعدني أختار")] }) },
    { id: "hi", w: "مرحبا سلام هلا هلو اهلا السلام شلونك صباح مساء hello hi", r: () => ({ text: "أهلاً بك. اسألني عن أي نظام أو سعره أو طريقة تفعيله، أو اختر من هنا:", chips: START() }) },
    { id: "thanks", w: "شكرا ممتاز تسلم مشكور رائع thanks thank", r: () => ({ text: "على الرحب والسعة. هل تحتاج شيئاً آخر؟", chips: [say("ساعدني أختار"), act("راسل المالك", "contact", "other")] }) },
  ];
  const START = () => [say("ساعدني أختار"), say("كم الأسعار؟"), say("قسّم راتبي", "كيف اقسم راتبي"), say("خطة لامتحاني", "رتب لي خطة امتحان"), say("كيف أفعّل النظام؟"), say("ضاع هاتفي أو كودي", "ضاع هاتفي"), act("راسل المالك", "contact", "other")];
  /* ما يجيب عنه المتجر قبل دليل التطبيقات */
  const STORE = new Set(["human", "coupon", "codefail", "codelost", "refund", "buy", "bundle", "price", "subscription", "trial", "business", "choose", "hi", "thanks", "activate", "devices", "login"]);
  const TOOL_SAY = { care: "ما تمر به ثقيل، ولا يجب أن تحمله وحدك. أنا مساعد متجر ولا أستطيع أن أكون معك كما ينبغي، فكلّم الآن شخصاً تثق به وابقَ قريباً منه. وإن شعرت أنك في خطر فاتصل بالإسعاف أو الشرطة في بلدك فوراً.", compare: "هذه مقارنة بينهما:", total: "حدّد ما تريد ويُحسب المجموع:", budget: "اكتب راتبك وأقسّمه لك:", goal: "هذا ما تحتاج أن تضعه جانباً:", zakat: "أحسبها معك:", study: "وزّعت أيامك، والخُمس الأخير للمراجعة. عدّل الأيام والمواد:", health: "أفحصها الآن من جهازك:" };
  const TOOL_NEXT = { budget: "khizana", goal: "khizana", zakat: "khizana", study: "myschool" };

  /* وصف مشكلة لا اسم نظام: نرشّح النظام ونقول لماذا */
  const MONEY = "راتب|راتبي|معاش|فلوس|فلوسي|مصروف|مصروفي|دخل|مالي", STUDY = "ابني|بنتي|ابنتي|اخي|اختي|درس|دروس|دروسي|ماده|فيزياء|كيمياء|رياضيات|احياء|منهج|سادس";
  const NEEDS = [
    { slug: "myschool", re: new RegExp(`(${STUDY})(?=.*(لا يفهم|ما يفهم|لا افهم|ما افهم|ما تفهم|لا تفهم|صعب|ضعيف|راسب|يشرح|شرح))`), text: "كُرّاس يناسبه. يبدأ بالسؤال الذي جاء الدرس ليحلّه، ثم يرسم الشرح على السبورة خطوة بعد خطوة، ومعه مجسّم يديره بيده ويغيّر قيمه.\nوبعدها أسئلة الكتاب وأسئلة وزارية يعرف منها أين يقف." },
    { slug: "khizana", re: new RegExp(`(${MONEY})(?=.*(يخلص|تخلص|ينتهي|تنتهي|يكفي|تكفي|يروح|تروح|يذهب|تذهب|يضيع|تضيع|يختفي|ما يبق|لا يبق|وين|اين|نهايه الشهر|اخر الشهر))|(وين|اين) .*(${MONEY})`), text: "خِزانة تجيب عن هذا بالضبط. اكتب «صرفت 15 ألف غداء» فتعرف المبلغ والفئة وتسجّلها.\nثم ترى أين ذهب المال هذا الشهر، وكم سيبقى معك بعد سنة إن بقيت على الطريقة نفسها." },
    { slug: "khizana", re: /(محل|محلات|شقه|شقق|بيوت|بيت|عماره|عقار).*(ماجر|مستاجر|ايجار|اجرت|موجر|اوجر)|(ماجر|موجر|اوجر).*(محل|شقه|شقق|بيت|عماره)/, text: "خِزانة فيها قسم للعقارات: كل وحدة ومستأجرها وعقدها ويوم استحقاقها.\nلون المربع يقول لك من سلّم ومن تأخر، والإيجار الذي تستلمه يدخل محفظتك مباشرة." },
    { slug: "mihwer", re: /فوضي|التزم|ملتزم|تسويف|اؤجل|اوجل|اجل مهام|انسي مهام|انسي موعد|يضيع وقتي|يضيع يومي|وقتي يضيع|يومي يضيع|مشتت/, text: "جرّب نَيْسَب. يضع يومك على طريق واحد: صلاتك ومهامك وعاداتك، كلٌّ في وقته.\nتمشي محطة بعد محطة، وما فاتك يبقى ظاهراً حتى تعود إليه." },
  ];

  /* الجواب: { text, chips, form, known } — دالة نقية يختبرها assistant.test.cjs */
  function answer(question, context = {}) {
    const list = tokens(question); if (!list.length) return { text: "اكتب سؤالك بكلمات قليلة، مثل: كم سعر خِزانة؟", chips: START(), known: true, id: "empty" };
    const B = window.SarhBrain, parts = context.part ? [] : question.split(/[؟?\n]+|\s+و(?=(?:كم|بكم|كيف|هل|متى|اين|أين|وين|شلون|ما|شنو)\s)/).map((x) => x.trim()).filter((x) => tokens(x).length);
    if (parts.length > 1 && parts.length <= 4 && !B?.detect(question)) { let slug = context.slug; const all = parts.map((x) => { const r = answer(x, { slug, part: true }); slug = r.slug || slug; return { q: x, ...r }; }); if (all.filter((r) => r.known).length > 1) return { id: "multi", known: true, slug, text: all.map((r) => `${r.q}؟\n${r.known ? r.text : "هذه لا أملك جوابها، وأوصلها إلى المالك إن أردت."}`).join("\n\n"), chips: [...all.flatMap((r) => r.chips || []).filter((c, i, l) => l.findIndex((x) => x.label === c.label) === i).slice(0, 4)] }; }
    const tool = B?.detect(question); if (tool) { const app = C.get(TOOL_NEXT[tool.id]); return { id: tool.id, known: true, tool, text: TOOL_SAY[tool.id], chips: tool.id === "care" ? [] : app?.buyable ? [say(`كيف يساعدني ${app.name}؟`, app.name), ...(app.url ? [go(`افتح ${app.name}`, app.url)] : [])] : [] }; }
    const found = product(list, question), named = found?.score >= 5 ? found.item : null;
    const item = found?.item || (context.slug ? C.get(context.slug) : null);

    if (/(معني|يعني|تعني|لماذا سمي|ليش سمي|سبب التسميه|سبب الاسم)/.test(norm(question)) && /(صرح|اسم|sarh)/.test(norm(question))) return { id: "meaning", known: true, text: "الصَّرح في العربية هو القصر، وكل بناء عالٍ. ومن أصله «صرّح بما في نفسه»، أي أظهره بوضوح.\nلذلك نريده بناءً واحداً يجمع شؤونك: مالك، ودراستك، ويومك، وصحتك.", chips: [say("ما الأنظمة؟"), say("ساعدني أختار")] };
    const need = !/(سعر|بكم|كم سعر|كود|تفعيل|استرجاع)/.test(norm(question)) && NEEDS.find((n) => n.re.test(norm(question))), fit = need && C.get(need.slug);
    if (named && C.waiting(named)) return { id: "soon", known: true, slug: named.slug, text: `${named.name} قريباً على صَرح. لم يُفتح بعد، وسيظهر في مكانه حين يجهز.`, chips: productChips(named) };
    if (fit && (!named || named === fit)) return { id: "need", known: true, slug: fit.slug, text: need.text, chips: productChips(fit) };

    /* صيغ لا تحتمل معنى آخر */
    const sure1 = [["subscription", /(ادفع|دفع|اشتراك).*(كل شهر|شهري)/], ["login", /(اسجل|تسجيل|ادخل|حساب جديد|انشي حساب).*(موقع|صرح|منصه)/], ["buy", /(رقم حساب|احول .*(عليه|لكم|فلوس|مبلغ)|حواله)/], ["business", /(نسخ|اجهزه|عرض).*(مدرس|مدارس|شرك|مكتب|موظف)/]].find(([, re]) => re.test(norm(question)) && !/(استرجع|استعيد|احتياط|نادي|انترنت|ذكرني|تذكير)/.test(norm(question)));
    if (sure1 && !named) { const it = INTENTS.find((x) => x.id === sure1[0]); return { id: it.id, known: true, slug: item?.slug, ...it.r(null) }; }

    let intent = null, top = 0;
    for (const it of INTENTS) {
      let s = 0;
      if (it.need) { const hit = it.need.map((group) => has(list, group)); if (hit.every((h) => h >= 0.7) && (!it.neg || norm(question).split(" ").some((w) => norm(it.neg).split(" ").includes(w.replace(/^و(?=ما$|لا$|مو$)/, ""))))) s = it.bonus; }
      else { for (const w of new Set(it.w.split(" "))) { const k = stem(norm(w)); const m = Math.max(0, ...list.map((x) => near(x, k))); if (m) s = Math.max(s, 2 * m) + (s ? 0.25 : 0); } if (s && it.x) for (const w of it.x.split(" ")) if (list.some((x) => near(x, stem(norm(w))) === 1)) s += 0.5; }
      /* «كم» و«اسجل» وحدهما لا يكفيان: كم صرفت؟ وكيف أسجل ديناً؟ ليسا سؤالاً عن السعر ولا الدخول */
      if (s && it.id === "price" && list.filter((x) => !tokens(named?.name || "").includes(x)).length > 1 && !/(سعر|اسعار|بكم|بيش|شكد|شقد|تكلف|ثمن|price|cost|much)/.test(norm(question))) s = 0.9;
      if (s && it.id === "subscription" && (!/(اشتراك|كل شهر|شهريا|subscription|monthly)/.test(norm(question)) || /(ذكرني|تذكير|تجديد|يتجدد)/.test(norm(question)))) s = 0;
      if (s && it.id === "business" && !/(نسخ|شركه|شركات|مكتب|موسسه|جهه|جمله|فروع|موظفين|عندي مدرسه|اجهزه|business|company|school)/.test(norm(question))) s = 0;
      if (s && it.id === "login" && (!/(دخول|ادخل|حساب|باسورد|كلمه|موقع|صرح|login|sign|account|password)/.test(norm(question)) || /(بدون|بلا|دون) حساب/.test(norm(question)))) s = 0;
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
    /* دليل الاستعمال داخل الأنظمة */
    const wide = B?.search(question, named?.slug || "", 1, found?.item.slug || ""), close = !named && item && B?.search(question, item.slug), kb = close && close.score >= (wide?.score || 0) * 0.82 ? close : wide, sure = kb && (kb.hits >= 2 || kb.words === 1) ? kb.score : (kb?.score || 0) * 0.7;
    const guide = () => { const app = C.get(kb.doc.app), more = B.search(question, kb.doc.app, 4).filter((x) => x.doc !== kb.doc && x.score >= 0.4).slice(0, 2); return { id: "guide", known: true, slug: kb.doc.app, text: `${kb.doc.title}، في ${app?.name || ""}:\n${kb.doc.text}`, chips: [...more.map((x) => say(x.doc.title, `${x.doc.title} ${app?.name || ""}`)), ...(kb.doc.link ? [go("المصدر", kb.doc.link)] : []), ...(app?.url ? [go(`افتح ${app.name}`, app.url)] : [])] }; };
    const own = kb && ["أسئلة", "الميزات"].includes(kb.doc.section);
    if (kb && !own && sure >= (faqScore >= 1.3 ? 0.8 : 0.6) && !(intent && STORE.has(intent.id) && top >= 1.9 && sure < (named ? 0.9 : 1.02))) return guide();
    if (item && /(لمن|يناسب مين|مناسب لمن|يفيد من)/.test(norm(question))) return { id: "audience", known: true, slug: item.slug, text: `${item.name} يناسب:\n${item.audience.map((a) => `• ${a}`).join("\n")}`, chips: productChips(item).filter((c) => c.label !== "لمن يناسب؟") };
    if (item && /(ابدا|بدايه|استخدم|استعمل|طريقه الاستخدام|اول مره)/.test(norm(question)) && item.steps?.length && !["activate", "buy", "install"].includes(intent?.id)) return { id: "steps", known: true, slug: item.slug, text: `للبدء مع ${item.name}:\n${item.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`, chips: [...(item.url ? [go(`افتح ${item.name}`, item.url)] : []), go("التفاصيل", page(item))] };
    if (faq && faqScore >= 1.3 && faqScore >= top * 0.75) return { id: "faq", known: true, slug: faq.item.slug, text: faq.a, chips: productChips(faq.item) };
    if (intent && top >= 1.4 && !(named && ["who", "list", "hi"].includes(intent.id)) && !(found && found.score >= 1 && ["list", "business", "who"].includes(intent.id) && top < 2.4)) { const r = intent.r(item); return { id: intent.id, known: true, slug: item?.slug, ...r }; }
    if (kb && sure >= 0.46) return guide();
    if (found) return { id: "product", known: true, slug: found.item.slug, text: `${found.item.name}: ${found.item.description}\n${priceText(found.item)}${found.item.notice ? `\n${found.item.notice}` : ""}`, chips: productChips(found.item) };
    return { id: "unknown", known: false, text: "لا أملك جواباً موثوقاً عن هذا، ولن أخمّن. أستطيع إيصال سؤالك إلى المالك ليجيبك بنفسه، أو اختر موضوعاً:", chips: [act("أرسل سؤالي إلى المالك", "contact", "other"), ...START().slice(0, 4)] };
  }
  window.SarhAssistant = { answer };
  if (!window.SarhUI) return;

  /* ---- نموذج التواصل، تستخدمه صفحة «تواصل» والمساعد ---- */
  const { el, icon, t, base, src, nameOf } = window.SarhUI;
  function contactForm({ topic = "other", product: slug = "", message = "", fixed = false, keep: old = {}, onDone } = {}) {
    const status = el("p", { class: "say", role: "status" });
    const name = el("input", { required: true, minLength: 2, maxLength: 80, autocomplete: "name" }), contact = el("input", { required: true, minLength: 3, maxLength: 120, dir: "auto" }), text = el("textarea", { required: true, minLength: 5, maxLength: 2000, value: message });
    const kind = el("select", {}, [["buy", t("شراء أو سعر", "Buying")], ["activation", t("كود أو تفعيل", "Activation")], ["problem", t("مشكلة في نظام", "A problem")], ["business", t("عرض لمدرسة أو شركة", "Schools and companies")], ["other", t("أمر آخر", "Something else")]].map(([v, l]) => el("option", { value: v, text: l, selected: v === topic })));
    const which = el("select", {}, el("option", { value: "", text: t("لا يخص نظاماً محدداً", "No specific app") }), C.listed().map((i) => el("option", { value: i.slug, text: nameOf(i), selected: i.slug === slug })));
    /* حقل واحد زائد حسب الموضوع، يوفّر رسالة ثانية بينكما */
    const MORE = { problem: [t("على أي جهاز؟", "Which device?"), t("مثال: آيفون 13، Safari", "e.g. iPhone 13, Safari"), "الجهاز"], activation: [t("آخر أربعة أحرف من الكود", "Last four characters of the code"), t("مثال: 7K2Q. لا تكتب الكود كاملاً", "Never the full code"), "آخر الكود"], business: [t("كم جهازاً أو طالباً تقريباً؟", "Roughly how many devices or students?"), t("مثال: 12 معلماً و400 طالب", "e.g. 12 teachers, 400 students"), "العدد"] };
    const slot = el("div"); let extra = null; const adapt = () => { const m = MORE[kind.value]; extra = m ? el("input", { class: "", maxLength: kind.value === "activation" ? 4 : 120, dir: "auto" }) : null; slot.replaceChildren(...(m ? [field(m[0], extra, m[1])] : [])); };
    if (old.name) name.value = old.name; if (old.contact) contact.value = old.contact; kind.addEventListener("change", adapt);
    const send = el("button", { class: "btn", type: "submit", text: t("أرسل الرسالة", "Send message") });
    const field = (label, node, hint) => el("label", { class: "field" }, el("span", { text: label }), node, hint && el("small", { text: hint }));
    const form = el("form", { class: "form", onsubmit: async (event) => {
      event.preventDefault(); send.disabled = true; status.dataset.state = ""; status.textContent = t("جارٍ الإرسال…", "Sending…");
      try {
        const result = await window.SarhStore.sendContactMessage({ name: name.value, contact: contact.value, topic: kind.value, message: `${text.value}${extra?.value.trim() ? `\n\n${MORE[kind.value][2]}: ${extra.value.trim()}` : ""}`.slice(0, 2000), product: which.value });
        const done = t(`وصلت رسالتك. رقمها ${result.reference}. نردّ عليك عبر الوسيلة التي كتبتها.`, `Received. Reference ${result.reference}. We will reply using the contact you gave.`);
        if (onDone) onDone(done); else { form.reset(); adapt(); status.dataset.state = "success"; status.textContent = done; }
      } catch (error) {
        const known = /[\u0600-\u06FF]/.test(error?.message || "") && !/schema cache|Supabase/i.test(error.message);
        status.dataset.state = "error"; status.replaceChildren(known ? error.message : t("تعذّر الإرسال الآن. راسلنا على إنستغرام ", "Could not send right now. Message us on Instagram "), ...(known ? [] : [el("a", { href: "https://www.instagram.com/sarh.1448/", target: "_blank", rel: "noopener noreferrer", text: "@sarh.1448" })]));
      } finally { send.disabled = false; }
    } }, field(t("اسمك", "Your name"), name), field(t("كيف نردّ عليك؟", "How do we reply?"), contact, t("بريد أو هاتف أو حساب إنستغرام", "Email, phone or Instagram")), fixed ? null : field(t("الموضوع", "Topic"), kind), kind.value === "business" || fixed && topic === "other" ? null : field(t("النظام", "App"), which), slot, field(t("رسالتك", "Message"), text, t("لا تكتب كلمة مرور ولا كوداً كاملاً", "Do not include passwords or full codes")), send, status);
    adapt(); return form;
  }
  window.SarhContactForm = contactForm;

  /* ---- نافذة المحادثة ---- */
  const context = { slug: document.body.dataset.product || "" };
  let panel = null, log = null, hints = null, lastQuestion = "";
  /* المعرفة والأدوات تُحمّل عند أول فتح، فلا تُثقل الصفحة على من لا يحتاجها */
  let brain = null; const load = (file) => new Promise((ok, no) => document.head.append(el("script", { src: src(file), onload: ok, onerror: no })));
  /* كُرّاس ينشر وصف مزاياه العام في ملف، فيعرف المساعد الجديد منه دون نسخه هنا. نص فقط، بلا حسابات ولا بيانات، وإن تعذّر بقيت المعرفة المكتوبة */
  const feed = async () => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 2500);
    try {
      const answer = await fetch("https://kurras-rose.vercel.app/assistant.json", { signal: stop.signal, credentials: "omit", referrerPolicy: "no-referrer" }), { app, facts } = await answer.json(), base = window.SarhKnowledge, next = {};
      if (!answer.ok || app !== "kurras" || !facts || typeof facts !== "object") return;
      const clean = (x, n) => typeof x === "string" ? x.replace(/[<>]/g, "").slice(0, n).trim() : "";
      for (const [name, rows] of Object.entries(facts).slice(0, 12)) if (Array.isArray(rows)) next[clean(name, 40)] = rows.slice(0, 30).filter(Array.isArray).map((r) => [clean(r[0], 80), clean(r[1], 500), clean(r[2], 200)]).filter((r) => r[0] && r[1]);
      const known = new Set(Object.values(next).flat().map((r) => r[0]));
      for (const [name, rows] of Object.entries(base.myschool)) next[name] = [...(next[name] || []), ...rows.filter((r) => !known.has(r[0]))];
      window.SarhKnowledge = { ...base, myschool: next };
    } catch { /* المعرفة المكتوبة تكفي */ } finally { clearTimeout(timer); }
  };
  const think = () => (brain ||= window.SarhBrain ? Promise.resolve() : load("assistant-knowledge.js").then(feed).then(() => load("assistant-tools.js")).catch(() => { brain = null; }));
  window.SarhThink = think;
  /* المحادثة تنتقل معك بين الصفحات في التبويب نفسه، بلا بريد ولا أرقام طويلة. ما يُقرأ من حسابك لا يُحفظ. */
  const clean = (x) => x.replace(/\S+@\S+/g, "[بريد]").replace(/\d{7,}/g, "[رقم]"), past = () => { try { return JSON.parse(sessionStorage.getItem("sarh-chat")) || []; } catch { return []; } };
  const keep = (me, x) => { try { sessionStorage.setItem("sarh-chat", JSON.stringify([...past(), { me, x: clean(x) }].slice(-24))); } catch { /* التخزين مغلق */ } };
  /* لمن يكتب بالإنجليزية */
  const LABEL = { "حسابي": "My account", "افتح حسابي": "Open my account", "سياسة الاسترجاع": "Refund policy", "سياسة الخصوصية": "Privacy policy", "افتح السلة": "Open cart", "أضفه إلى السلة": "Add to cart", "راسل المالك": "Message the owner", "صفحة الدخول": "Sign in", "أرسل سؤالي إلى المالك": "Send my question to the owner", "تصفّح الأنظمة": "Browse apps" };
  const EN = { price: (i) => i ? (i.price ? `${i.en} is ${window.SarhUI.money(i.final)}, one payment, no subscription.` : `The price of ${i.en} is not announced yet.`) : C.listed().filter((x) => x.price).map((x) => `${x.en || x.name}: ${window.SarhUI.money(x.final)}`).join("\n"), buy: () => "Checkout is closed until the payment gateway is approved. You can prepare your cart now. Never send money to a personal account.", activate: () => "Sign in with the email you bought with, enter the code that starts with SARH, and the app opens in your library.", refund: () => "Request it from your account, under the paid order. It is reviewed manually, up to 70% of what you paid.", trial: () => "48 hours per app, starting from your first sign-in inside it. It opens with the store.", login: () => "Type your email and the code we send, or continue with Google. No password.", privacy: () => "Your data is yours. We do not see what you write inside the apps, sell data or show ads.", devices: () => "One active device per app, transferable after we verify you.", install: () => "The apps run in the browser. On iPhone use Safari, Share, Add to Home Screen. On Android use Chrome, then Install app.", subscription: () => "There is no subscription. One payment per app.", human: () => "Write to the owner here. Add your name and how to reach you.", list: () => C.listed().map((x) => `${x.en || x.name}: ${x.enTagline || x.tagline}`).join("\n"), hi: () => "Welcome. Ask about any app, its price or how to activate it.", thanks: () => "You are welcome.", soon: (i) => `${i.en} is coming soon.`, unknown: () => "I do not have a reliable answer, and I will not guess. I can send your question to the owner." };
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
  /* إجابة معلومات: من الكتالوج أو دليل الأنظمة، أو أداة تحسب وتخطط */
  function reply(question, shown, mine) {
    const r = answer(question, context); if (r.slug) context.slug = r.slug;
    lastQuestion = r.known ? "" : shown; const english = !/[\u0600-\u06FF]/.test(question), item = r.slug && C.get(r.slug), text = english && EN[r.id] ? EN[r.id](item) : english && r.id === "product" ? `${item.en || item.name}: ${item.enTagline || item.tagline}. ${EN.price(item)}` : r.text;
    if (!r.known) gap(shown);
    log.append(el("div", { class: "msg", text })); keep(0, text);
    if (r.tool) { const make = window.SarhTools?.[r.tool.id], node = make && make({ ...r.tool, ui }); if (node instanceof Node) log.append(node); }
    if (["guide", "faq", "need", "multi"].includes(r.id)) log.append(rate(shown));
    const list = english ? (r.chips || []).map((c) => ({ ...c, label: LABEL[c.label] || (item && c.href === C.pageOf(item) ? `${item.en} page` : item && c.href === item.url ? `Open ${item.en}` : "") })).filter((c) => c.label && !c.say) : r.chips;
    if (list?.length) log.append(chips(list)); if (r.form) form("other");
    if (mine) scroll(mine); return r;
  }
  const gap = (x) => window.SarhStore?.isConfigured() && window.SarhStore.logAssistantGap(clean(x)).catch(() => {});
  function rate(question) {
    const box = el("div", { class: "rate" }, el("span", { text: t("هل أفادك؟", "Helpful?") }), el("button", { type: "button", text: t("نعم", "Yes"), onclick: () => box.replaceChildren(t("سعيد بذلك.", "Glad to hear it.")) }), el("button", { type: "button", text: t("لا", "No"), onclick: () => { gap(`لم يُفد: ${question}`); lastQuestion = question; box.replaceChildren(t("سجّلت ذلك لنحسّن الجواب. ", "Noted, we will improve it. "), el("button", { type: "button", text: t("اسأل المالك", "Ask the owner"), onclick: () => form("other") })); } }));
    return box;
  }
  async function ask(question, shown = question) {
    const hidden = mask(shown), mine = el("div", { class: "msg me-say", text: hidden });
    if (waiting?.kind === "input") { log.append(mine); const wrong = waiting.check?.(question.trim()); if (wrong) return void talk(wrong); return settle(question.trim()); }
    if (waiting?.kind === "choice") { const q = norm(question), yes = /^(نعم|اي|اكيد|موافق|تمام|نفذ|yes|ok)/.test(q), no = /^(لا|كلا|تراجع|الغ|no)/.test(q), hit = waiting.options.find(([label, value]) => (value === true && yes) || (value === false && no) || norm(label) === q || (q.length > 2 && norm(label).includes(q)) || (norm(label).length > 2 && q.includes(norm(label)))); if (hit) { log.append(mine); return settle(hit[1]); } settle(); }
    log.querySelectorAll(".chips").forEach((node) => node.remove()); log.append(mine); keep(1, hidden); hints?.replaceChildren(); await think();
    const urgent = window.SarhAgent?.match(norm(question), question), tool = window.SarhBrain?.detect(question), task = tool && !["redeem", "phone", "mail", "hacked", "leak", "signout"].includes(urgent) ? null : urgent, found = product(tokens(question), question);
    if (task === "owner" && !(await agent()?.isOwner())) return void reply(question, hidden, mine);
    if (task && agent()) {
      /* الزائر يستحق الجواب أولاً، ثم الدخول إن أراد التنفيذ */
      if (["mycode", "refund"].includes(task) && !(await window.SarhStore.currentUser().catch(() => null))?.user) { reply(question, hidden, mine); return; }
      return perform(task, question, found?.score >= 5 ? found.item : task === "install" && context.slug ? C.get(context.slug) : null);
    }
    reply(question, hidden, mine);
  }
  function start() {
    const item = context.slug && C.get(context.slug), known = item && !C.waiting(item);
    log.append(el("div", { class: "msg", text: known ? t(`أهلاً بك. اسألني كيف تعمل أي شاشة في ${item.name}، أو عن أي نظام آخر في صَرح.`, `Welcome. Ask me anything about ${item.en || item.name}.`) : t("أهلاً بك في صَرح. أشرح لك أي نظام، وأحسب معك راتبك وهدفك وزكاتك، وأضع خطة امتحانك، وأحمي حسابك إن ضاع هاتفك.", "Welcome to Sarh. I explain the apps, plan budgets and exams, and help secure your account.") }),
      chips(known ? [say("لمن يناسب؟", `لمن يناسب ${item.name}`), say("كم سعره؟", `كم سعر ${item.name}`), say("كيف أبدأ؟", `كيف ابدأ استخدام ${item.name}`), act("راسل المالك", "contact", "other")] : START()));
  }
  function build() {
    const input = el("input", { class: "inp", placeholder: t("اكتب سؤالك", "Type your question (Arabic works best)"), "aria-label": t("سؤالك", "Your question"), maxLength: 600, enterkeyhint: "send" });
    log = el("div", { class: "log", role: "log", "aria-live": "polite" }); hints = el("div", { class: "hints" });
    /* اقتراحات أثناء الكتابة من عناوين الدليل والأسئلة الشائعة */
    let wait = 0; input.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(() => { const q = input.value.trim(), list = q.length > 2 && !waiting && window.SarhBrain ? window.SarhBrain.search(q, "", 6).filter((x) => x.score > 0.35) : []; hints.replaceChildren(...list.slice(0, 3).map((x) => el("button", { type: "button", onclick: () => { input.value = ""; ask(`${x.doc.title} ${C.get(x.doc.app)?.name || ""}`, x.doc.title); } }, el("b", { text: x.doc.title }), el("small", { text: C.get(x.doc.app)?.name || "" })))); }, 160); });
    panel = el("section", { class: "bot", role: "dialog", "aria-label": t("مساعد صَرح", "Sarh assistant"), hidden: true },
      el("header", {}, el("img", { src: src("assets/brand/arch.webp"), alt: "" }), el("div", {}, el("b", { text: t("مساعد صَرح", "Sarh assistant") }), el("small", { text: t("يشرح ويحسب ويخطط وينفّذ معك", "Explains, plans and acts for you") })), el("button", { class: "fresh", type: "button", text: t("من جديد", "Restart"), onclick: () => { settle(); try { sessionStorage.removeItem("sarh-chat"); } catch { /* مغلق */ } context.slug = document.body.dataset.product || ""; log.replaceChildren(); start(); greeted = false; greet(); } }), el("button", { class: "ib", type: "button", "aria-label": t("إغلاق", "Close"), onclick: close }, icon("close"))),
      log, hints, el("form", { class: "send", onsubmit: (event) => { event.preventDefault(); const v = input.value.trim(); if (v) { input.value = ""; ask(v); } } }, input, el("button", { class: "btn sm", type: "submit", "aria-label": t("إرسال", "Send") }, icon("send"))));
    document.body.append(panel);
    const old = past(); if (old.length) { log.append(...old.map((m) => el("div", { class: m.me ? "msg me-say" : "msg", text: m.x })), chips(START())); requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; }); } else start();
    panel.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  }
  function open() { think(); if (!panel) build(); panel.hidden = false; fab.hidden = true; panel.querySelector(".send input").focus({ preventScroll: true }); greet(); }
  /* يعرف من يكلمه: يحدّث الترحيب بما في الحساب، ويكمل مهمة توقفت عند الدخول */
  let greeted = false;
  async function greet() {
    if (greeted || !agent()) return; greeted = true;
    let task = ""; try { task = sessionStorage.getItem("sarh-agent") || ""; } catch { /* مغلق */ }
    const hello = await agent().hello(); if (!hello) { greeted = false; return; }
    if (task) { try { sessionStorage.removeItem("sarh-agent"); } catch { /* مغلق */ } put(el("div", { class: "msg", text: t("دخلت. لنكمل من حيث توقفنا.", "You are in. Let us continue.") })); return perform(task); }
    if (log.querySelector(".me-say")) return; if (hello.owner) hello.chips.unshift({ label: "ملخص المتجر", task: "owner" }); log.replaceChildren(el("div", { class: "msg", text: hello.text }), chips(hello.chips));
  }
  window.SarhAsk = (question) => { open(); if (question) ask(question); };
  addEventListener("sarh:signed-in", () => { let task = ""; try { task = sessionStorage.getItem("sarh-agent"); } catch { /* مغلق */ } if (task) { greeted = false; open(); } });
  function close() { panel.hidden = true; fab.hidden = false; fab.focus(); }
})();
