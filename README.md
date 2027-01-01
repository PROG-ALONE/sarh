<div align="center">

<a href="https://sarh-site.vercel.app"><img src="docs/readme/hero.webp" alt="صَرح: استخدمه قبل أن تشتريه" width="100%"></a>

# Sarh

### [ادخل المنصة](https://sarh-site.vercel.app) &nbsp;&nbsp; [المساعدة](https://sarh-site.vercel.app/help.html) &nbsp;&nbsp; [Instagram](https://www.instagram.com/sarh.1448/)

</div>

<div dir="rtl">

الصَّرح في العربية هو القصر، وكل بناء عالٍ. وهذه منصة أنظمة عربية لمالك ودراستك ويومك. تجرّب التطبيق نفسه داخل الموقع، ثم تدفع مرة واحدة ويبقى لك.

## الأنظمة

</div>

<table>
<tr>
<td width="50%"><a href="https://sarh-site.vercel.app/products/khizana.html"><img src="docs/readme/khizana.webp" alt="خِزانة: اعرف أين يذهب مالك"></a></td>
<td width="50%"><a href="https://sarh-site.vercel.app/products/kurras.html"><img src="docs/readme/kurras.webp" alt="كُرّاس: المعلم والطالب وولي الأمر في دفتر واحد"></a></td>
</tr>
<tr>
<td><a href="https://sarh-site.vercel.app/products/mihwer.html"><img src="docs/readme/naysab.webp" alt="نَيْسَب: يومك كله في شاشة هادئة"></a></td>
<td><a href="https://sarh-site.vercel.app/products/rukhba.html"><img src="docs/readme/rukhba.webp" alt="رُكبة: برنامج الوتر الرضفي"></a></td>
</tr>
</table>

<div dir="rtl">

وذُرى قريباً.

## المساعد

يشرح كل شاشة في كل نظام، ويقسّم راتبك، ويقارن، ويضع خطة امتحانك، ويحسب المجموع. وإن دخلت إلى حسابك نفّذ معك: يوقف ترخيصك إن ضاع هاتفك، ويطلب كوداً بديلاً، ويفحص المشكلة. يعمل بقواعد مكتوبة، ومحادثته تبقى في المتصفح.

</div>

<img src="docs/readme/assistant.webp" alt="ثلاث محادثات: تقسيم الراتب، ومقارنة نظامين، وخطة امتحان" width="100%">

<table>
<tr>
<td width="50%"><img src="docs/readme/contact.webp" alt="صفحة التواصل بخمسة مواضيع"></td>
<td width="50%"><img src="docs/readme/help.webp" alt="مركز المساعدة والبحث في أدلة الأنظمة"></td>
</tr>
</table>

<div dir="rtl">

## من الشراء إلى الدخول

</div>

```mermaid
flowchart RL
  A["يختار النظام"] --> B["يدخل ببريده ورمز"]
  B --> C{"كود 100%؟"}
  C -- "نعم" --> E["طلب بصفر"]
  C -- "لا" --> D["صفحة الدفع الرسمية"]
  D --> E2["إشعار دفع موقّع"]
  E --> F["كود تفعيل"]
  E2 --> F
  F --> G["بطاقة على بريده"]
  F --> H["يُفتح في حسابه وفي التطبيق"]
```

<div dir="rtl">

الشراء مغلق حالياً إلى أن تُعتمد بوابة الدفع. الإهداء وأكواد 100% تعمل.

## الإدارة

</div>

<img src="docs/readme/admin.webp" alt="لوحة الإدارة ببيانات تجريبية" width="100%">

<div dir="rtl">

## كيف بُنيت

</div>

```mermaid
flowchart LR
  U["المتصفح<br/>HTML + JS"] -->|"RLS + RPC"| S[("Supabase<br/>Postgres")]
  U --> F["Edge Functions"]
  F --> S
  F --> M["بريد Resend"]
  W["Wayl"] -->|"إشعار موقّع"| F
  A["التطبيقات"] -->|"ترخيص ودخول"| F
```

<div dir="rtl">

| المكان | المحتوى |
|---|---|
| `index.html`، `products/` | الواجهة، وصفحة لكل نظام |
| `catalog.js` | بيانات الأنظمة. الأسعار من القاعدة دائماً |
| `assistant*.js` | المساعد: الفهم، والأدوات، ومعرفة الأنظمة، والتنفيذ في الحساب |
| `account*.js` | حساب المستخدم ومكتبته وطلباته |
| `admin*.js` | لوحة الإدارة |
| `scripts/pages-content.cjs` | نصوص المساعدة والسياسات. بعد التعديل: `node scripts/build-pages.cjs` |
| `supabase/migrations`، `supabase/functions` | القاعدة ودوال الخادم |

<details>
<summary><b>الحماية</b></summary>

- كل جدول عليه RLS، وكل دالة إدارة تفحص الصلاحية في الخادم.
- السعر والخصم يُحسبان في القاعدة، ولا يُقبل رقم من المتصفح.
- حدّ لكل اتصال على تخمين الأكواد وإغراق الرسائل والإحصاءات. العنوان لا يُحفظ، بل بصمة مملّحة تُحذف.
- أكواد التفعيل مشفّرة، وتُلغى ويصدر بديلها عند السرقة.
- لا مفتاح سري في المستودع. المفتاح الموجود في `supabase-config.js` عام بطبيعته، وصلاحياته تحددها RLS.

</details>

<details>
<summary><b>الفحص</b></summary>

```bash
npm ci
npm test
```

</details>

</div>
