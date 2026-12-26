/* كم يعود إليك: السقف 70% من المدفوع فعلاً. */
(() => {
  "use strict";
  const { el, t, money, nameOf } = window.SarhUI, C = window.SarhCatalog, box = document.getElementById("refundCalc"); if (!box) return;
  let paid = 45000; const out = el("b", { class: "num" }), bar = el("i"), input = el("input", { class: "inp num", inputMode: "numeric", "aria-label": t("المبلغ الذي دفعته", "Amount you paid") });
  const draw = () => { out.textContent = money(Math.floor((paid * 7) / 10)); bar.style.width = paid ? "70%" : "0"; };
  const set = (n) => { paid = n; input.value = n.toLocaleString("en-US"); draw(); };
  input.addEventListener("input", () => { paid = Math.min(1e8, Number(input.value.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/\D/g, "")) || 0); draw(); }); input.addEventListener("blur", () => set(paid));
  const picks = el("div", { class: "chips" }), fill = () => picks.replaceChildren(...C.items.filter((i) => i.buyable).map((i) => el("button", { class: "chip", type: "button", text: nameOf(i), onclick: () => set(i.final) })));
  box.append(el("label", { class: "field" }, el("span", { text: t("دفعت", "You paid") }), input), picks, el("div", { class: "back" }, el("span", { text: t("يعود إليك حتى", "Up to") }), out), el("div", { class: "bar70", "aria-hidden": "true" }, bar));
  fill(); document.addEventListener("sarh:catalog", fill); set(paid);
})();
