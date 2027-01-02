/* كتالوج صَرح — المصدر الوحيد لبيانات الأنظمة في الموقع والسلة والمساعد.
   ما يُضاف أو يُعدّل من لوحة الإدارة يصل من قاعدة البيانات ويُدمج فوق هذه القائمة.
*/
(() => {
  "use strict";
  const shot = (app, list) => list.map(([file, title, text]) => ({ src: `assets/shots/${app}/${file}.webp`, title, text }));
  const F = (title, text) => ({ title, text });
  const Q = (q, a) => ({ q, a });

  const items = [
    {
      slug: "khizana", kind: "app", name: "خِزانة", en: "Khizana", enTagline: "Your money, circles, property and zakat in one place", category: "finance",
      video: { src: "assets/video/khizana-phone.mp4", poster: "assets/video/khizana-phone.jpg", chapters: [[0.0, "كل مالك في نظرة", "الدخل والمصروف وما بقي لهذا الشهر"], [1.8, "سجّل بجملة", "اكتبها كما تقولها، ويفهم المبلغ والفئة"], [14.4, "المستقبل", "رصيدك المتوقع بعد سنة"], [22.4, "الجمعيات", "من دفع، ومن يستلم هذا الشهر"]] },
      tagline: "اعرف أين يذهب مالك",
      description: "محافظك ومصروفك وجمعياتك وعقاراتك وزكاتك في شاشة واحدة، بالدينار أو بعملة بلدك.",
      price: 45000, bundle: true, status: "published", accent: "#0f4a3a", glow: "#d9b45f", url: "https://khizana.vercel.app/",
      shots: shot("khizana", [
        ["home", "الرئيسية", "مجموع أموالك ودخل الشهر ومصروفه، وتنبيه واحد هو الأهم الآن."],
        ["future", "المستقبل", "رصيدك المتوقع بعد سنة، وماذا يحدث لو زاد دخلك أو اشتريت."],
        ["goals", "الأهداف", "كم جمعت لكل هدف، ومتى تصل بمعدل ادخارك."],
        ["jam", "الجمعيات", "من دفع ومن لم يدفع، ومن يستلم هذا الشهر."],
        ["prop", "العقارات", "كل وحدة وحالتها: مستلَمة أو متأخرة أو شاغرة."],
        ["zakat", "الزكاة", "النصاب والحول القمري والمبلغ الواجب والمتبقي."],
        ["cats", "الفئات", "أين ذهب مصروفك، مقارنة بآخر ستة أشهر."],
        ["reports", "التقارير", "اختر الأقسام والفترة، وصدّر PDF أو Excel."],
      ]),
      features: [
        F("سجّل بجملة", "اكتب «صرفت 15 ألف غداء» فيفهم المبلغ والفئة، ويسجّل بعد موافقتك."),
        F("جمعيات بعقد وتوقيع", "رابط لكل عضو فيه العقد وشهر استلامه، وقرعة تختار الترتيب."),
        F("عقارات وإيجارات", "الوحدات والمستأجرون والعقود، وما وصل وما تأخر."),
        F("زكاة بالحول القمري", "تحسب من أموالك الزكوية وتذكّرك قبل الموعد."),
        F("كل العملات", "الدينار والدولار وأي عملة تضيف سعر صرفها."),
        F("تقارير جاهزة", "PDF وExcel لأي قسم ولأي فترة."),
      ],
      audience: ["من يريد أن يعرف أين يذهب راتبه", "من يشارك في جمعية أو يديرها", "من يملك عقاراً أو يؤجر وحدات", "عائلة تريد متابعة مصروفها معاً"],
      steps: ["افتح خِزانة واكتب بريدك، ثم الرمز الذي يصلك.", "اختر بلدك وعملتك، واكتب ما معك الآن وراتبك.", "سجّل أول حركة من زر الإضافة أسفل الشاشة."],
      faq: [
        Q("هل تناسب المبتدئ؟", "نعم. ابدأ بالراتب والمصروف فقط، وافتح بقية الأقسام متى احتجتها دون أن تفقد بياناتك."),
        Q("هل تحتاج إلى ربط حسابي البنكي؟", "لا. تسجّل حركاتك بنفسك، ولا تطلب خِزانة أي بيانات مصرفية."),
        Q("كيف أحفظ نسخة من بياناتي؟", "من الإعدادات تأخذ نسخة احتياطية على جهازك وتستعيدها متى شئت."),
        Q("هل حساب الزكاة فتوى؟", "لا. هو حساب مبني على ما تدخله من أرقام، وراجع أهل العلم في حالتك الخاصة."),
      ],
      keys: "خزانه خزينه مال اموال فلوس مصروف مصاريف راتب ميزانيه ادخار توفير جمعيه جمعيات سلفه عقار عقارات ايجار ايجارات زكاه ديون قسط محفظه khizana money budget",
    },
    {
      slug: "dhura", kind: "app", name: "ذُرى", en: "Dhura", enTagline: "A guided path through Islamic learning", category: "learning",
      video: { src: "assets/video/dhura-phone.mp4", poster: "assets/video/dhura-phone.jpg", chapters: [[0.0, "ورد اليوم", "التاريخ ووردك وخاطرة اليوم"], [3.6, "مساري", "كل مستوى يفتح الذي بعده"], [7.2, "المكتبة", "كتب مرتبة على المستويات"], [10.8, "اختباراتي", "أسئلة مما درسته فقط"]] },
      tagline: "تعلّم دينك بترتيب واضح",
      description: "مسار متدرج في العلوم الشرعية، مع المصحف ومكتبة كتب ومراجعة لما درسته.",
      price: 35000, bundle: true, status: "soon", accent: "#1a2350", glow: "#e7c15c", url: "",
      shots: shot("dhura", [
        ["today", "ورد اليوم", "التاريخ الهجري ووردك وخاطرة اليوم في صفحة واحدة."],
        ["path", "مساري", "مستويات متدرجة، كل مستوى يفتح الذي بعده."],
        ["quran", "المصحف", "قراءة وتلوين لأحكام المدود واستماع."],
        ["library", "المكتبة", "كتب مرتبة على المستويات، وكل كتاب بعد الذي قبله."],
        ["tests", "اختباراتي", "أسئلة مما درسته فقط، وما أخطأت فيه يعود إليك."],
      ]),
      features: [
        F("مسار واحد متدرج", "تبدأ من مستواك وتتقدم خطوة بعد خطوة."),
        F("المصحف في التطبيق", "تقرأ وتستمع وتحفظ موضع وقوفك."),
        F("مكتبة مرتبة", "الكتب موزعة على المستويات بدل قائمة طويلة."),
        F("مراجعة ذكية", "ما أخطأت فيه يتكرر حتى يثبت."),
        F("ملف لكل فرد", "تعلّم مستقل لكل واحد من العائلة على الجهاز نفسه."),
      ],
      audience: ["من يريد أن يتعلم بترتيب بدل المقاطع المتفرقة", "من يعلّم أفراد عائلته", "من يريد المصحف والكتب في مكان واحد"],
      steps: ["أنشئ ملف المتعلم واختر نقطة البداية.", "افتح «مساري» وابدأ أول درس.", "راجع أسئلتك من «اختباراتي» بعد كل درس."],
      faq: [
        Q("هل المحتوى مكتمل؟", "التطبيق في مرحلة تجريبية، والمحتوى ما زال يُراجع ويُحسّن."),
        Q("هل يحتاج إلى حساب؟", "لا، يحفظ تقدمك على جهازك."),
        Q("هل يغني عن المعلّم؟", "لا. هو وسيلة لترتيب التعلم، والسؤال في المسائل الخاصة لأهل العلم."),
      ],
      keys: "ذري ذرى دين شرعي قران مصحف حديث فقه سيره متون تجويد علم dhura quran islamic",
    },
    {
      slug: "mihwer", kind: "app", name: "نَيْسَب", en: "Naysab", enTagline: "Tasks, habits and focus on one calm screen", category: "planning",
      video: { src: "assets/video/mihwer-phone.mp4", poster: "assets/video/mihwer-phone.jpg", chapters: [[0.0, "ملخص اليوم", "نسبة إنجازك ومهام يومك"], [3.6, "المهام", "ما بقي وما أُنجز، والأولويات أولاً"], [7.2, "العادات", "تسجّل العادة بلمسة"], [10.8, "التركيز", "مؤقت مرتبط بمهمة أو عادة"], [14.4, "تقدّمي", "وقتك وإنجازك حسب الفترة"]] },
      tagline: "يومك كله في شاشة هادئة",
      description: "مهامك وعاداتك وجلسات تركيزك ويومياتك في مكان واحد، من اليوم إلى السنة.",
      price: 17500, bundle: true, status: "published", accent: "#0c4555", glow: "#f5b04d", url: "https://naysab.vercel.app/",
      shots: shot("mihwer", [
        ["today", "اليوم", "ملخص يومك ونسبة إنجازك."],
        ["tasks", "المهام", "ما بقي وما أُنجز، والأولويات أولاً."],
        ["habits", "العادات", "تسجّل العادة بلمسة وتراها مكتملة."],
        ["focus", "التركيز", "مؤقت مرتبط بمهمة أو عادة."],
        ["reports", "تقدّمي", "وقتك وإنجازك حسب الفترة والمشروع."],
      ]),
      features: [
        F("اليوم والأسبوع والشهر والسنة", "المنظور نفسه لكل فترة."),
        F("مهام وعادات معاً", "لا تنتقل بين تطبيقين."),
        F("جلسات تركيز", "وقت محدد يُحسب في تقدمك."),
        F("يوميات قصيرة", "سطور قليلة تحفظ ما مرّ بك."),
      ],
      audience: ["من تتوزع مهامه بين تطبيقات كثيرة", "من يريد تثبيت عادة", "من يريد أن يرى أين يذهب وقته"],
      steps: ["سجّل الدخول وافتح صفحة اليوم.", "أضف مهمة وعادة واحدة فقط لتبدأ.", "شغّل جلسة تركيز وأنجز المهمة."],
      faq: [
        Q("هل أحتاج إلى حساب؟", "النسخة المتصلة تطلب حساباً حتى تحفظ بياناتك."),
        Q("هل يعمل على الهاتف؟", "نعم، يفتح من المتصفح ويمكن إضافته إلى الشاشة الرئيسية."),
        Q("هل الصور من النسخة الحالية؟", "اللقطات من نسخة سابقة ببيانات تجريبية، وقد تختلف قليلاً عن الواجهة الحالية."),
      ],
      keys: "نيسب naysab محور مهام مهمه عادات عاده تنظيم وقت تركيز يوميات خطه mihwer tasks habits planner",
    },
    {
      /* المعرّف التقني يبقى myschool لأن التطبيق يعرّف به نفسه لخادم التراخيص. */
      slug: "myschool", page: "kurras", kind: "app", name: "كُرّاس", en: "Kurras", enTagline: "One app for the teacher, the student and the guardian", category: "study",
      video: { src: "assets/video/kurras-phone.mp4", poster: "assets/video/kurras-phone.jpg", chapters: [[0.0, "رئيسية الطالب", "من أين تبدأ، وكم أنجزت"], [7.7, "السبورة", "يد تكتب وترسم وتشرح"], [22.4, "المشهد المجسم", "تديره بإصبعك خطوة خطوة"], [32.4, "الابتدائية", "مواد الصف الأول بصور كبيرة"], [36.1, "المعلم", "صفوفه ودرجاتهم وترتيبهم"]] },
      tagline: "المعلم والطالب وولي الأمر في دفتر واحد",
      description: "للطالب منهجه مشروحاً على السبورة وأسئلته وخطة امتحانه. وللمعلم درجات صفوفه وحضورها وتقاريرها. ولولي الأمر صورة واضحة عن ابنه.",
      price: 65000, bundle: true, status: "published", accent: "#1a2550", glow: "#d3a94e", url: "https://kurras-rose.vercel.app/",
      shots: shot("kurras", [
        ["board", "يد تكتب وتشرح", "ترى الفكرة تُكتب وتُرسم أمامك مع الصوت."],
        ["voice", "تكلّم، فينفّذ", "اسأل بصوتك، أو قل: افتح الرياضيات الدرس الثالث."],
        ["scale", "ميزان المستوى", "يتوقع معدلك من صفوفك كلها، ويقول ما يرفعه."],
        ["solve", "الحل خطوة خطوة", "المسألة تُحل بالقلم، ومع كل خطوة سببها واختصارها."],
        ["battle", "التاريخ على خريطة حقيقية", "من خارطة العالم إلى المكان نفسه، محطة بعد محطة وبالمسافات."],
        ["bmap", "والخريطة بالرسم", "اليد ترسم خارطة العالم ثم المنطقة وتشرحها."],
        ["game", "لعبة من الدرس نفسه", "أسئلة الموضوع ومفاهيمه تصير لعبة قصيرة."],
        ["scene", "مشهد مجسم", "تديره بإصبعك: ليزر وذرة وقلب وبركان."],
        ["home", "رئيسية الطالب", "من أين تبدأ اليوم، وكم أنجزت."],
        ["path", "طريق المادة", "فصول ومحطات، وكل محطة تخضرّ حين تتقنها."],
        ["topic", "الموضوع", "من الحياة، ثم خطوة خطوة، ثم الخطأ الشائع."],
        ["primary", "الابتدائية", "المواد أولاً، والدرس التالي جاهز، واللعب مكافأة قصيرة."],
        ["kids", "الصف الأول", "مواد بصور كبيرة وصوت."],
        ["family", "للأهل", "تختار المواد التي تظهر لطفلك وعدد الألعاب في اليوم."],
        ["guide", "دليل لكل صف", "يوم مقترح، وكيف تُدرس كل مادة، مكتوباً ومسموعاً."],
        ["map", "خريطة العراق", "المحافظات والتضاريس والأنهار والمعارك."],
        ["plan", "الخطة", "تُقسّم المواضيع على أيامك حتى الامتحان."],
        ["subjects", "المواد", "كتب صفك وتقدمك في كل مادة."],
        ["teacher", "رئيسية المعلم", "معدل صفوفك ومن يحتاج متابعة اليوم."],
        ["classes", "الصف", "معدله ونسبة نجاحه وصدارته في صفحة واحدة."],
        ["grades", "الدرجات", "تُحفظ مباشرة، والمجموع يُحسب وحده."],
        ["race", "التنافس", "ترتيب من الدرجات والحضور، لا من التقدير."],
        ["reports", "التقارير", "PDF وExcel وWord، أو حزمة كاملة للصف."],
      ]),
      features: [
        F("شرح باليد والصوت", "يد تكتب وترسم على السبورة مع صوت يشرح، لكل موضوع في كل صف."),
        F("ميزان يتوقع معدلك", "يجمع إجاباتك ودرجات سنواتك السابقة، فيتوقع معدلك ودرجة كل مادة، ويدلك على الأساس الضعيف من صف سابق."),
        F("مرشد تكلمه فينفّذ", "يسمعك بالفصحى واللهجة العراقية: يفتح الدرس ويشغّل الشرح ويختبرك ويبدأ وقت التركيز."),
        F("للأهل كلمة", "في الابتدائية تحدد المواد الظاهرة وعدد الألعاب، واللعب لا يُفتح إلا بعد درس."),
        F("دليل لكل صف", "13 دليلاً: يوم مقترح، وطريقة دراسة كل مادة، ونصائح تلك السنة."),
        F("حل يشرح نفسه", "المعطى والمطلوب والقانون، ثم كل خطوة وسببها، والشطب والاختصار، والتحقق في النهاية."),
        F("التاريخ والجغرافية بطريقتين", "الدرس نفسه على السبورة، أو على خريطة مجسمة تديرها وتتبع عليها الأحداث."),
        F("مشغل دروس مريح", "فصول للدرس وسرعة ونص مكتوب، ويكمل من حيث توقفت وينتقل إلى الدرس التالي."),
        F("156 مشهداً مجسماً", "ذرة وقلب ودائرة كهربائية وبركان: تديرها بإصبعك وترى ما لا يظهر في الكتاب."),
        F("خطة حتى الامتحان", "شهري أو فصلي أو وزاري: يوزّع المواضيع على الأيام ويترك وقتاً للمراجعة."),
        F("أسئلة وزارية وأسئلة الكتاب", "تدريب مع تصحيح، أو اختبار بوقت."),
        F("سجل المعلم كاملاً", "درجات شهرية وسنوية وحضور وقاعات وجداول، مع طباعة جاهزة."),
        F("مختبر الأسئلة", "يبني المعلم امتحانه من بنك المنهج ويطبعه بعدة نماذج."),
        F("بوابة برمز", "الطالب وولي أمره يريان ما ينشره المعلم فقط."),
        F("حساب للمدرسة", "تجربة 30 يوماً بخمسين مقعداً، والطلاب والمعلمون يدخلون برمز المدرسة."),
      ],
      audience: ["طالب يستعد لامتحان الشهر أو الوزاري", "معلم يسجّل درجات صفوفه على الورق أو Excel", "ولي أمر يريد أن يعرف مستوى ابنه", "إدارة مدرسة تريد سجلاً واحداً"],
      steps: ["اختر من أنت: معلم، أو طالب أو ولي أمر.", "الطالب يختار صفه فتُفتح مواده. والمعلم يكتب صفوفه ويضيف طلابه أو يستوردهم من Excel.", "الطالب يضع خطة لأقرب امتحان، والمعلم يدخل أول درجات."],
      faq: [
        Q("ما الصفوف المتاحة للطالب؟", "من الأول الابتدائي إلى السادس الإعدادي بفرعيه. مواد فرعي السادس كلها مشروحة، وفرنسي الثاني المتوسط أساسيات عامة غير مرتبة على الكتاب."),
        Q("أين ذهب دَرْب ونظام درجاتي؟", "اجتمعا في كُرّاس: دَرْب صار جانب الطالب وولي الأمر، ونظام درجاتي صار جانب المعلم."),
        Q("هل يشرح الحل أم يعطي الجواب فقط؟", "يشرحه. كل خطوة يُكتب معها سببها، والاختصار يُشطب أمامك، وينتهي الحل بالتحقق حيث يمكن."),
        Q("هل يرى الطالب كل ما عند المعلم؟", "لا. يرى ما ينشره المعلم فقط، وبرمز خاص به."),
        Q("هل الأسئلة الوزارية تسريب؟", "لا. هي من امتحانات سابقة، والغاية التدريب والفهم."),
        Q("هل يناسب مدرسة كاملة؟", "نعم. ينشئ المدير حساب المدرسة ويجرّبه 30 يوماً بخمسين مقعداً، ثم اكتب لنا لعرض يناسب عددكم."),
        Q("هل يفهم كلامي بالعراقي؟", "نعم، الأوامر والأسئلة الشائعة بالفصحى واللهجة. تحويل الكلام إلى نص يجري في متصفحك ويحتاج إلى اتصال، وبعض المتصفحات لا تدعمه."),
        Q("كيف أقلّل الألعاب لطفلي؟", "من ركن الأهل: قليلة أو عادية أو بلا ألعاب. والمبدئي في الابتدائية لعبتان في اليوم بعد إنهاء درس."),
        Q("هل يحتاج الصوت إلى إنترنت؟", "يُنزّل ملف الصوت مرة واحدة (145 ميغابايت) ثم يعمل بلا إنترنت. والصوت مولّد آلياً."),
        Q("هل المحتوى يغني عن الكتاب؟", "لا. هو شرح لمنهج الكتاب، ومراجعة معلم المادة لمحتواه ما زالت مستمرة."),
      ],
      keys: "كراس كراسه درب درجاتي درجات مدرستي مدرسه دراسه طالب معلم مدرس صف حضور غياب شهاده سجل جدول سادس وزاري وزاريه امتحان اسئله منهج فيزياء كيمياء رياضيات احياء ابني kurras darb myschool grades teacher school exam study",
    },
    {
      slug: "rukhba", kind: "app", name: "رُكبة", en: "Rukba", enTagline: "A seven-level patellar tendon programme", category: "health",
      video: { src: "assets/video/rukhba-phone.mp4", poster: "assets/video/rukhba-phone.jpg", chapters: [[0.0, "جلسة اليوم", "تمارين مستواك جاهزة"], [5.1, "المسار", "سبعة مستويات، وشرط واضح للانتقال"], [15.0, "تقدّمي", "الألم والخطوات والوزن عبر الوقت"], [21.1, "المختبر", "المس أي جزء من الركبة لتعرف وظيفته"]] },
      tagline: "برنامج الوتر الرضفي",
      description: "سبعة مستويات متدرجة في البيت أو الجيم، ومجسّم ثلاثي الأبعاد يشرح كل تمرين، ومتابعة للألم والتقدم.",
      price: null, bundle: false, status: "soon", accent: "#2f5bff", glow: "#a9bcff", url: "https://rukhba.vercel.app/",
      notice: "محتوى تعليمي، ولا يغني عن فحص مختص.",
      shots: shot("rukhba", [
        ["today", "اليوم", "جلسة واحدة جاهزة بتمارين مستواك."],
        ["road", "المسار", "سبعة مستويات، وشرط واضح للانتقال."],
        ["lab", "المختبر", "المس أي جزء من الركبة لتعرف وظيفته."],
        ["prog", "تقدّمي", "الألم والخطوات والوزن عبر الوقت."],
        ["ask", "اسأل", "إجابات مع مصادرها."],
      ]),
      features: [
        F("شرح بالحركة", "كل تمرين على مجسّم تديره بإصبعك."),
        F("مستويات لا تواريخ", "تنتقل عندما تحقق الشرط، لا عندما يمر أسبوع."),
        F("متابعة الألم", "تسجّل كل يوم وترى الاتجاه."),
        F("بيت أو جيم", "بدائل للتمرين حسب مكانك."),
      ],
      audience: ["من يعاني اعتلال الوتر الرضفي ويتابع مع مختص", "رياضي يريد فهم ما يفعله ولماذا"],
      steps: ["افتح رُكبة وخذ اختبار الركبة.", "ابدأ جلسة اليوم.", "سجّل ألمك بعد كل جلسة."],
      faq: [
        Q("هل هو بديل عن الطبيب؟", "لا. المحتوى تعليمي، والتشخيص وتعديل البرنامج لمختص يفحصك."),
        Q("كم سعره؟", "لم يُحدد بعد. تستطيع فتح التطبيق الآن من صفحته."),
      ],
      keys: "ركبه وتر رضفي اصابه تاهيل تمارين الم رياضه rukba knee tendon",
    },
  ];
  items.splice(2, 2, items[3], items[2]); // الترتيب نفسه في القاعدة، فلا تتبدل الأماكن بعد التحميل
  items.forEach((item, index) => { item.order = (index + 1) * 10; item.builtin = true; item.final = item.price; item.buyable = item.status === "published" && item.price > 0; });

  /* ما يُجرَّب داخل الموقع: التطبيق نفسه ببيانات تجريبية، واسم مساعده، وأسئلة يجيب عنها بأرقام */
  const LIVE = {
    khizana: { bot: "رفيق", ask: ["أين ذهب راتبي هذا الشهر؟", "كم أستطيع أن أدخر؟", "ما أكبر مصروف عندي؟"], best: [0, 1, 3] },
    mihwer: { bot: "رفيق نَيْسَب", ask: ["كيف كان أسبوعي؟", "ماذا بقي اليوم؟", "ما أفضل عادة عندي؟"], best: [0, 1, 2] },
    myschool: { bot: "مرشد كُرّاس", ask: ["ما أضعف مادة عندي؟", "ماذا أدرس اليوم؟", "اشرح لي قانون نيوتن الثاني"], best: [0, 1, 3] },
    rukhba: { bot: "مساعد رُكبة", ask: ["لماذا يؤلمني الوتر صباحاً؟", "كيف أعرف أني أتحسن؟", "متى أنتقل إلى المستوى التالي؟"], best: [0, 1, 2] },
  };
  for (const item of items) { if (LIVE[item.slug] && item.url) item.live = LIVE[item.slug]; if (item.slug !== "dhura") item.icon = `assets/brand/apps/${item.page || item.slug}.webp`; }

  const shipped = [...items]; // نظام أُخفي ثم أُعيد نشره يرجع بمحتواه
  const bundle = { slug: "bundle", name: "الباقة الكاملة", en: "Full bundle", price: 115000, final: 115000 };
  const categories = { finance: "المال", learning: "التعلّم", study: "الدراسة", planning: "تنظيم اليوم", health: "الصحة", books: "الكتب" };
  const safeUrl = (value) => {
    if (typeof value !== "string" || !value.trim()) return "";
    if (/^[a-z0-9][a-z0-9/_. -]*$/i.test(value) && !value.includes("..")) return value;
    try { const url = new URL(value); return url.protocol === "https:" ? url.href : ""; } catch { return ""; }
  };

  /* يدمج صفوف get_store_catalog(): الأسعار من القاعدة دائماً، والنصوص منها فقط إن كُتبت. */
  function merge(rows) {
    if (!Array.isArray(rows) || !rows.length) return;
    const seen = new Set();
    for (const row of rows) {
      seen.add(row.slug);
      if (row.slug === "bundle") { bundle.price = row.price_iqd; bundle.final = row.final_price_iqd; bundle.saleLabel = row.sale_label || ""; bundle.saleEnds = row.sale_ends_at || ""; continue; }
      let item = items.find((x) => x.slug === row.slug); if (!item) { item = shipped.find((x) => x.slug === row.slug); if (item) items.push(item); }
      if (!item) { item = { slug: row.slug, builtin: false, bundle: false, shots: [], features: [], audience: [], faq: [], steps: [], keys: "", glow: "#f2d79b" }; items.push(item); }
      const text = (key, from = key) => { if (typeof row[from] === "string" && row[from].trim()) item[key] = row[from].trim().replaceAll("مِحوَر", "نَيْسَب"); }; // الاسم القديم ما زال في صف القاعدة
      ["name", "tagline", "description", "author"].forEach((key) => text(key));
      if (row.category) item.category = row.category; else if (!item.category) item.category = row.kind === "book" ? "books" : "planning";
      if (!item.builtin || !item.accent) item.accent = /^#[0-9a-f]{6}$/i.test(row.accent) ? row.accent : "#24408e";
      item.kind = row.kind || item.kind || "app"; item.status = row.status || "published"; item.pages = row.pages || item.pages;
      item.price = Number(row.price_iqd) || null; item.final = Number(row.final_price_iqd) || item.price; item.buyable = row.buyable === true;
      item.saleLabel = row.sale_label || ""; item.saleEnds = row.sale_ends_at || ""; item.order = Number(row.sort_order) || item.order || 100;
      if (safeUrl(row.app_url)) item.url = safeUrl(row.app_url);
      if (safeUrl(row.image_url)) item.cover = safeUrl(row.image_url);
      if (safeUrl(row.video_url)) item.video = { src: safeUrl(row.video_url), title: item.name };
      if (row.gallery?.length) item.shots = row.gallery.map((g) => ({ src: safeUrl(g.src), title: g.title || item.name, text: g.text || "" })).filter((g) => g.src);
      if (row.features?.length) item.features = row.features;
      if (row.audience?.length) item.audience = row.audience.map((a) => a.text || a);
      if (row.faq?.length) item.faq = row.faq;
    }
    for (let i = items.length - 1; i >= 0; i--) if (!seen.has(items[i].slug)) items.splice(i, 1);
    items.sort((a, b) => a.order - b.order);
    window.SarhCatalog.live = true; // من هنا الأسعار أسعار الإدارة
    if (typeof document !== "undefined") document.documentElement.classList.add("priced");
  }

  const BUNDLE_SIZE = items.filter((item) => item.bundle).length;
  /* قريباً: لم يُنشر بعد ولا رابط له. يظهر مكانه واسمه فقط، بلا صفحة تفاصيل ولا سلة. */
  const waiting = (item) => item?.status === "soon" && !item.url;
  const listed = () => items.filter((item) => !waiting(item));
  /* الباقة تُعرض حين تكون كل أنظمتها متاحة وسعرها أقل من مجموعها */
  const bundleOpen = () => { const parts = items.filter((item) => item.bundle && item.buyable); return parts.length === BUNDLE_SIZE && bundle.final < parts.reduce((total, item) => total + (item.final || 0), 0); };
  const get = (slug) => items.find((item) => item.slug === slug);
  const pageOf = (item) => item.builtin ? `products/${item.page || item.slug}.html` : `product.html?p=${encodeURIComponent(item.slug)}`;
  const coverOf = (item) => item.cover || item.shots?.[0]?.src || "assets/brand/arch.webp";

  const iconOf = (item) => item.icon || coverOf(item);

  /* حساب السلة: أنظمة الباقة معاً تُحسب بسعرها إن كانت أوفر، وأي منتج آخر يضاف بسعره. */
  function quote(slugs) {
    const chosen = [...new Set(slugs)].map(get).filter((item) => item?.buyable);
    const inBundle = items.filter((item) => item.bundle && item.buyable);
    const picked = chosen.filter((item) => item.bundle);
    const cheaper = bundleOpen();
    const complete = cheaper && picked.length === BUNDLE_SIZE;
    const rest = chosen.filter((item) => !item.bundle);
    const sum = (list, key) => list.reduce((total, item) => total + (item[key] || 0), 0);
    const list = sum(chosen, "price");
    const subtotal = complete ? bundle.final + sum(rest, "final") : sum(chosen, "final");
    const missing = inBundle.filter((item) => !picked.includes(item));
    return {
      items: chosen, complete, list, subtotal, saving: Math.max(0, list - subtotal), missing,
      /* إضافة ما تبقى من الباقة لا تكلف إلا هذا الفرق */
      upgrade: cheaper && !complete && picked.length >= 2 ? bundle.final - sum(picked, "final") : null,
      payload: complete ? ["bundle", ...rest.map((item) => item.slug)] : chosen.map((item) => item.slug),
    };
  }

  window.SarhCatalog = { items, bundle, categories, merge, get, pageOf, coverOf, iconOf, quote, safeUrl, waiting, listed, bundleOpen };
})();
