/* مركز المساعدة: أسئلة كل نظام من الكتالوج، والبحث في الصفحة. */
(() => {
  "use strict";
  const { el, nameOf } = window.SarhUI, C = window.SarhCatalog, box = document.getElementById("appFaq"), input = document.getElementById("helpQuery");
  const draw = () => box.replaceChildren(...C.items.filter((i) => i.faq?.length).map((i) => el("div", { class: "faq", id: `app-${i.slug}` }, el("h3", { text: nameOf(i) }), i.faq.map((f) => el("details", {}, el("summary", { text: f.q }), el("p", { text: f.a }))))));
  const norm = (s) => s.toLowerCase().replace(/[\u064B-\u065F\u0670]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[؟?!.,،]/g, " ");
  function filter() {
    const words = norm(input.value).split(/\s+/).filter((w) => w.length > 2);
    document.querySelectorAll(".doctext section").forEach((section) => {
      const items = [...section.querySelectorAll("details")]; let shown = 0;
      items.forEach((d) => { const hit = !words.length || words.every((w) => norm(d.textContent).includes(w)); d.hidden = !hit; d.open = !!words.length && hit && items.length < 40; shown += hit; });
      section.querySelectorAll(".faq").forEach((f) => { f.hidden = ![...f.querySelectorAll("details")].some((d) => !d.hidden); });
      section.hidden = !!words.length && !shown && !(items.length === 0 && words.every((w) => norm(section.textContent).includes(w)));
    });
    let none = document.getElementById("helpNone"), empty = [...document.querySelectorAll(".doctext section")].every((s) => s.hidden);
    if (empty && !none) document.querySelector(".doctext").prepend(el("p", { id: "helpNone", class: "lead", text: "لا نتيجة بهذه الكلمات. جرّب كلمة واحدة، أو اسأل المساعد." })); else if (!empty) none?.remove();
  }
  draw(); document.addEventListener("sarh:catalog", () => { draw(); filter(); }); input.addEventListener("input", filter);
  document.getElementById("helpFind").addEventListener("submit", (e) => e.preventDefault());
})();
