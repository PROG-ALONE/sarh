/* خصوصية وشروط كل تطبيق، من المصدر نفسه الذي تعدّله الإدارة وتقرؤه التطبيقات. */
(() => {
  "use strict";
  const { el, t, lang, nameOf } = window.SarhUI, C = window.SarhCatalog, box = document.querySelector("[data-policies]"), list = box?.querySelector(".pols"); if (!box) return;
  const kind = box.dataset.policies, when = (v) => new Date(v).toLocaleDateString(lang === "en" ? "en-GB" : "ar-IQ-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
  window.SarhStore.getPolicies().then((rows) => {
    const mine = rows.filter((p) => p.kind === kind && !C.waiting(C.get(p.product_slug))); if (!mine.length) { box.remove(); document.querySelector('.toc a[href="#per-app"]')?.remove(); return; }
    list.replaceChildren(...mine.map((p) => { const item = C.get(p.product_slug); return el("details", { class: "pol", id: `app-${p.product_slug}` }, el("summary", {}, el("b", { text: item ? nameOf(item) : p.name }), el("small", { text: t(`آخر تحديث ${when(p.updated_at)}`, `Updated ${when(p.updated_at)}`) })), p.change_note && el("p", { class: "note", text: p.change_note }), String(p.body).split(/\n{2,}/).map((x) => el("p", { text: x }))); }));
    const show = () => { const at = location.hash.startsWith("#app-") && document.getElementById(location.hash.slice(1)); if (at) { at.open = true; at.scrollIntoView({ block: "center" }); } }; show(); addEventListener("hashchange", show);
  }).catch((error) => { console.error(error); list.replaceChildren(el("p", { class: "lead", text: t("تعذّر تحميل النصوص الآن. أعد تحميل الصفحة.", "Could not load this now. Reload the page.") })); });
})();
