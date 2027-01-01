/* الآراء المعتمدة وحدها: متوسط كل نظام وعددها، ثم نصوصها. */
(() => {
  "use strict";
  const { el, t, logo, nameOf } = window.SarhUI, C = window.SarhCatalog, $ = (id) => document.getElementById(id);
  let data = { apps: [], reviews: [] }, only = "";
  const stars = (n) => el("span", { class: "st", role: "img", "aria-label": `${n} / 5`, text: "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n)) });
  function draw() {
    const apps = C.listed().filter((i) => i.kind === "app");
    $("rvApps").replaceChildren(...apps.map((i) => { const a = data.apps.find((x) => x.product_slug === i.slug); return el("button", { class: "rv-app", type: "button", "aria-pressed": String(only === i.slug), onclick: () => { only = only === i.slug ? "" : i.slug; draw(); } }, logo(i, 56), el("span", {}, el("b", { text: nameOf(i) }), a?.count ? [stars(a.average), el("br"), el("small", { text: t(`${Number(a.average).toFixed(1)} من ${a.count} تقييم`, `${Number(a.average).toFixed(1)} from ${a.count}`) })] : el("small", { text: t("لا تقييمات بعد", "No reviews yet") }))); }));
    const list = data.reviews.filter((r) => !only || r.product_slug === only);
    $("rvList").replaceChildren(...(list.length ? list.map((r) => { const i = C.get(r.product_slug); return el("article", {}, stars(r.rating), r.comment && el("p", { text: r.comment }), el("small", { text: [r.name, i && nameOf(i), new Date(r.at).toLocaleDateString("ar-IQ-u-nu-latn", { month: "long", year: "numeric" })].filter(Boolean).join("، ") })); }) : [el("p", { class: "lead", text: only ? t("لا رأي منشور عن هذا النظام بعد. كن أول من يكتب.", "Nothing published for this app yet.") : t("لم يُنشر رأي بعد. أول ما يُعتمد يظهر هنا.", "Nothing published yet.") })]));
  }
  const load = async () => { if (window.SarhStore?.isConfigured()) try { data = await window.SarhStore.publicReviews(); } catch { /* يبقى الفراغ */ } draw(); };
  window.SarhReady.then(load);
})();
