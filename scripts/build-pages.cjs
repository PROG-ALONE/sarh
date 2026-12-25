/* يولّد صفحات الأنظمة المدمجة من الكتالوج: node scripts/build-pages.cjs
   الصفحة تحمل العنوان والوصف والسعر نصاً (لمحركات البحث وبلا JavaScript)، ويكمل product-page.js العرض. */
"use strict";
const fs = require("node:fs"), path = require("node:path"); const root = path.join(__dirname, "..");
global.window = global.window || {}; require("../catalog.js"); const C = window.SarhCatalog;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const page = (item, b) => {
  const title = item ? `${item.name} | صَرح` : "صَرح"; const text = item ? item.description : "منتج من صَرح.";
  const url = item && `https://sarh-site.vercel.app/products/${item.page || item.slug}.html`;
  const ld = item?.price && { "@context": "https://schema.org", "@type": "SoftwareApplication", name: item.name, applicationCategory: "WebApplication", operatingSystem: "Web", description: item.description, offers: { "@type": "Offer", price: item.price, priceCurrency: "IQD", availability: "https://schema.org/PreOrder" } };
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="${item?.accent || "#0c1738"}">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(text)}">
  <meta property="og:title" content="${esc(item ? `${item.name}: ${item.tagline}` : title)}">
  <meta property="og:description" content="${esc(text)}">
  <meta property="og:image" content="https://sarh-site.vercel.app/assets/brand/og.jpg">${url ? `\n  <link rel="canonical" href="${url}">` : ""}
  <link rel="icon" href="${b}assets/brand/arch.webp">
  <link rel="stylesheet" href="${b}assets/site.css">
  <script src="${b}theme-mode.js"></script>${ld ? `\n  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body class="product"${b ? ` data-base="${b}"` : ""}${item ? ` data-product="${item.slug}"` : ""}>
  <header data-header></header>
  <main>${item ? `
    <section class="sec"><div class="wrap">
      <h1>${esc(item.name)}</h1><p class="lead">${esc(item.description)}</p>
      <p>${item.price ? `<span data-price="${item.price}">${item.price.toLocaleString("en-US")} د.ع</span>، دفعة واحدة` : "السعر يُعلن لاحقاً"}</p>
      <ul>${item.features.map((f) => `<li><strong>${esc(f.title)}</strong>: ${esc(f.text)}</li>`).join("")}</ul>
      <p><a href="${b}index.html#systems">كل الأنظمة</a>، <a href="${b}help.html">المساعدة</a></p>
    </div></section>
  ` : ""}</main>
  <footer data-footer></footer>
${["assets/vendor/supabase.js", "supabase-config.js", "store-backend.js", "catalog.js", "sarh-track.js", "site.js", "store-cart.js", "account-support.js", "assistant-agent.js", "assistant.js", "product-page.js"].map((s) => `  <script src="${b}${s}" defer></script>`).join("\n")}
</body>
</html>
`; };
const files = Object.fromEntries(C.items.map((item) => [`products/${item.page || item.slug}.html`, page(item, "../")])); files["product.html"] = page(null, "");
/* دَرْب ونظام درجاتي اجتمعا في كُرّاس: الروابط القديمة تصل إليه. */
for (const old of ["darb", "myschool"]) files[`products/${old}.html`] = `<!doctype html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كُرّاس | صَرح</title><meta http-equiv="refresh" content="0; url=kurras.html"><link rel="canonical" href="https://sarh-site.vercel.app/products/kurras.html"></head><body><p>انتقل دَرْب ونظام درجاتي إلى <a href="kurras.html">كُرّاس</a>.</p></body></html>\n`;
/* المساعدة والسياسات */
for (const [file, d] of Object.entries(require("./pages-content.cjs"))) files[file] = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#0c1738">
  <title>${d.title} | صَرح</title>${d.noindex ? '\n  <meta name="robots" content="noindex">\n  <meta name="referrer" content="no-referrer">' : ""}
  <meta name="description" content="${esc(d.lead)}">
  <meta property="og:title" content="${d.title} | صَرح">
  <meta property="og:image" content="https://sarh-site.vercel.app/assets/brand/og.jpg">
  <link rel="canonical" href="https://sarh-site.vercel.app/${file}">
  <link rel="icon" href="assets/brand/arch.webp">
  <link rel="stylesheet" href="assets/site.css">
  <script src="theme-mode.js"></script>
</head>
<body class="doc" data-page="${file.replace(".html", "")}">
  <header data-header></header>
  <main>
    <section class="dochead"><div class="wrap"><h1 data-en="${d.en}">${d.title}</h1><p>${d.lead}</p>${d.tools ? `
      <form class="find" id="helpFind" role="search"><input class="inp" type="search" id="helpQuery" aria-label="ابحث في المساعدة" placeholder="اكتب سؤالك، مثل: كيف أفعّل الكود؟"><button class="btn light" type="submit" data-bot-open>اسأل المساعد</button></form>` : ""}</div></section>
    <div class="wrap docbody">${d.sections.length > 2 ? `
      <nav class="toc" aria-label="في هذه الصفحة">${d.sections.map(([id, t]) => `<a href="#${id}">${t}</a>`).join("")}${d.tools ? '<a href="#apps">أسئلة كل نظام</a>' : ""}${d.policy ? '<a href="#per-app">كل تطبيق على حدة</a>' : ""}</nav>` : ""}
      <div class="doctext">${d.contact ? `
        <div class="talk">
          <section class="box"><h2>رسالة إلى إدارة صَرح</h2><p>تصل إلى صندوق الرسائل في لوحة الإدارة، ونردّ عليك بالوسيلة التي تكتبها.</p><div data-contact-form></div></section>
          <section class="box iga"><img src="assets/brand/arch.webp" alt=""><h2>صَرح على Instagram</h2><bdi dir="ltr">@sarh.1448</bdi><p>جديد الأنظمة وشروحها، وردّ على الرسائل.</p>
            <a class="btn light" href="https://ig.me/m/sarh.1448" target="_blank" rel="noopener noreferrer">راسلنا على Instagram</a>
            <a class="btn onnight" href="https://www.instagram.com/sarh.1448/" target="_blank" rel="noopener noreferrer">افتح الصفحة</a>
            <button class="link" type="button" data-copy="https://www.instagram.com/sarh.1448/">انسخ رابط الصفحة</button></section>
        </div>` : d.sections.map(([id, t, html]) => `
        <section id="${id}"><h2>${t}</h2>${html}</section>`).join("")}${d.policy ? `\n        <section id="per-app" data-policies="${d.policy}"><h2>${d.policy === "privacy" ? "خصوصية كل تطبيق" : "شروط كل تطبيق"}</h2><p>هذا النص هو المعتمد لكل تطبيق. حين يتغير، يظهر هنا وفي حساب من يملك التطبيق.</p><div class="pols" aria-live="polite"><p class="lead">جارٍ التحميل…</p></div></section>` : ""}${d.tools ? '\n        <section id="apps"><h2>أسئلة كل نظام</h2><div id="appFaq"></div></section>' : ""}
      </div>
    </div>
  </main>
  <footer data-footer></footer>
${["assets/vendor/supabase.js", "supabase-config.js", "store-backend.js", "catalog.js", "sarh-track.js", "site.js", "store-cart.js", "account-support.js", "assistant-agent.js", "assistant.js", ...(d.tools ? ["help.js"] : []), ...(d.policy ? ["policies.js"] : []), ...(d.script ? [d.script] : [])].map((s) => `  <script src="${s}" defer></script>`).join("\n")}
</body>
</html>
`;
files["platform-admin.html"] = `<!doctype html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>لوحة إدارة صَرح</title><meta http-equiv="refresh" content="0; url=admin.html"></head><body><p>انتقلت الإدارة إلى <a href="admin.html">اللوحة الموحدة</a>.</p></body></html>\n`;
const today = "2026-12-24", locs = ["", "help.html", "contact.html", "refund.html", "privacy.html", "terms.html", ...C.items.map((i) => `products/${i.page || i.slug}.html`)];
files["sitemap.xml"] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs.map((l) => `  <url><loc>https://sarh-site.vercel.app/${l}</loc><lastmod>${today}</lastmod></url>`).join("\n")}\n</urlset>\n`;
module.exports = { files };
if (require.main === module) for (const [file, html] of Object.entries(files)) fs.writeFileSync(path.join(root, file), html);
