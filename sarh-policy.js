/* خصوصية وشروط التطبيق من صَرح مباشرة: تعدّلها الإدارة مرة واحدة فتتغير في التطبيق وفي الموقع.
   في التطبيق:  <div data-sarh-policy="privacy"></div> <div data-sarh-policy="terms"></div>
                <script src="https://sarh-site.vercel.app/sarh-policy.js" data-product="khizana" defer></script>
   بلا إنترنت يعرض آخر نص حُفظ على الجهاز. لا يرسل أي بيانات عن المستخدم. */
(() => {
  "use strict";
  const product = document.currentScript?.dataset.product; if (!product) return;
  const KEY = "sb_publishable_qmt-HtXJcK_zAcSf6FOBwA_0FzSbE3h", CACHE = `sarh-policy-${product}`;
  const draw = (rows) => document.querySelectorAll("[data-sarh-policy]").forEach((box) => {
    const p = rows.find((r) => r.kind === box.dataset.sarhPolicy); if (!p) return;
    box.replaceChildren(...String(p.body).split(/\n{2,}/).map((x) => Object.assign(document.createElement("p"), { textContent: x })), Object.assign(document.createElement("small"), { textContent: `آخر تحديث ${new Date(p.updated_at).toLocaleDateString("ar-IQ-u-nu-latn", { day: "numeric", month: "long", year: "numeric" })}` }));
  });
  async function load() {
    try { const old = JSON.parse(localStorage.getItem(CACHE) || "[]"); if (Array.isArray(old)) draw(old); } catch { /* لا نسخة محفوظة */ }
    try {
      const r = await fetch("https://skdnerwznbdvmzxofngv.supabase.co/rest/v1/rpc/get_policies", { method: "POST", headers: { "Content-Type": "application/json", apikey: KEY }, body: JSON.stringify({ p_product: product }) }); if (!r.ok) return;
      const rows = await r.json(); draw(rows); try { localStorage.setItem(CACHE, JSON.stringify(rows)); } catch { /* التخزين مغلق */ }
    } catch { /* بلا اتصال: يبقى المحفوظ */ }
  }
  window.SarhPolicy = { load }; document.readyState === "loading" ? addEventListener("DOMContentLoaded", load) : load();
})();
