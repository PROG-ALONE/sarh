# تقرير مرحلة: منصة صَرح، 2026-12-24

**1. القرار:** B. TECHNICALLY COMPLETE — OWNER ACTIONS REMAIN. الواجهة جاهزة، ولوحة الإدارة الجديدة تنتظر تطبيق تحديث القاعدة.

**2. النطاق والتفويض:** إعادة تصميم المتجر والدخول والحساب، لوحة إدارة موحدة، سلة، مساعد، فيديو، إضافة تطبيقات وكتب، واستبدال درب ومدرستي بـ«كُرّاس». فوّض المالك العمل على Vercel وGitHub وSupabase. الشراء مغلق بقراره.

**3. ما فُحص:** كل ملفات الموقع، الهجرات العشر السابقة، وظائف Edge، والقاعدة الحية بقراءة عامة فقط.

**4. الملفات:** `git diff --stat 84e468a..redesign/platform-2026-12-24`.

**5. التنفيذ**
- المتجر: `index.html`, `products/*`, `catalog.js`, `store-cart.js`, `assistant.js`, `site.js`.
- الحساب: `account.html`, `account.js`, `account-licensing.js`.
- الإدارة: `admin.html`, `admin.js`, `admin-demo.js` (بيانات تجريبية بـ `?demo=1`، ممنوعة على نطاق الإنتاج).
- اللوحتان السابقتان باقيتان: `admin-classic.html`, `platform-admin-classic.html`.
- القاعدة: `202612240002_platform_growth.sql`، وتعديل `sarh-licensing` و`wayl-webhook`.
- الصفحات المولدة: تُعدّل من `catalog.js` و`scripts/pages-content.cjs` ثم `npm run build:pages`.

**6. الاختبارات**
| الفحص | النتيجة | البيئة |
|---|---|---|
| `npm test` | PASS 100/100 | محلي |
| SQL: `platform_growth.test.sql` | PASS 59/59 | Postgres 16 محلي |
| 17 صفحة × هاتف وحاسوب × فاتح وداكن: أخطاء وملفات ناقصة وتجاوز عرض وCSP | PASS | Chromium محلي |
| السلة والباقة والحفظ بعد التحديث | PASS | Chromium محلي |
| توليد أكواد وإضافة تطبيق من اللوحة | PASS ببيانات تجريبية | محلي |
| الدخول برمز بريد حقيقي، والتفعيل بكود حقيقي | UNVERIFIED | يحتاج القاعدة المحدّثة |
| وظائف Edge المعدلة | مراجعة كود فقط، UNVERIFIED تشغيلاً | |
| أجهزة iPhone وAndroid فعلية | UNVERIFIED | |

**7. الأمان:** أُصلح: منتج محذوف كان يبقى قابلاً للبيع، ومدير كان يستطيع سحب دور المالك، وكل ربط كان يُسجّل باسم مِحوَر. أضيفت ترويسات CSP وغيرها، وحُجبت `docs/` و`supabase/` والاختبارات عن الموقع المنشور. الأكواد تُخزّن بصمتها فقط.

**8. Git:** الفرع `redesign/platform-2026-12-24`، مدموج فيه `84e468a` (التراجع عن تعيين الإدارة بالبريد محترم). لا force push ولا تعديل تاريخ.

**9. النشر:** PASS. الإنتاج `dpl_HnS6DMn7oqMqs73KeDkrbXbuoxMK` من الالتزام `ec28c4e`، وفُحص حياً على sarh-site.vercel.app. نقطة التراجع: `dpl_HNeuZprSVCC8pqbTfedvwbWqd1YA` (الالتزام `0a93685`).

**10. القاعدة `skdnerwznbdvmzxofngv`:** لم تُغيّر. BLOCKED: الحساب المتصل لا يملك هذا المشروع. الهجرات حتى `202612150001` مطبقة، و`202612240002` غير مطبقة.

**11. العوائق:** وصول Supabase، وتحقق Wayl، ونطاق خاص.

**12. مطلوب من المالك**
1. نسخة احتياطية للقاعدة، ثم تشغيل `supabase/migrations/202612240002_platform_growth.sql` كاملاً في SQL Editor. الملف معاملة واحدة، فإن فشل جزء منه لا يتغير شيء.
2. نشر الوظيفتين: `supabase functions deploy sarh-licensing --project-ref skdnerwznbdvmzxofngv` و`supabase functions deploy wayl-webhook --project-ref skdnerwznbdvmzxofngv` بإعداد التحقق من JWT نفسه الموجود الآن.
3. تأكيد سعر كُرّاس (65,000 اقتراح مؤقت: مجموع سعري درب ومدرستي).
4. وضع سطر `sarh-track.js` في كل تطبيق ليبدأ العدّ، والسطر جاهز في صفحة كل نظام.

**13. ما لم يتغير:** القاعدة الحية، إعدادات Auth والبريد والدفع، متغيرات Vercel ونطاقاته، مستودعات التطبيقات، ومستودع ذُرى لم يُفتح.
