/* تثبيت البريد الجديد من رابط الرسالة. الرمز في الجزء بعد # فلا يصل إلى سجلات الخادم. */
(() => {
  "use strict";
  const { el, t } = window.SarhUI, box = document.getElementById("confirmBox"), button = document.getElementById("confirmBtn"), say = document.getElementById("confirmSay");
  const token = new URLSearchParams(location.hash.slice(1)).get("token") || location.hash.slice(1); history.replaceState(null, "", location.pathname);
  const wrong = (text) => { say.dataset.state = "error"; say.textContent = text; };
  if (!/^[0-9a-f]{64}$/.test(token)) { button.hidden = true; wrong(t("الرابط ناقص. افتحه من الرسالة نفسها، أو انسخه كاملاً.", "This link is incomplete. Open it from the email.")); return; }
  button.addEventListener("click", async () => {
    button.disabled = true; say.dataset.state = ""; say.textContent = t("لحظة…", "One moment…");
    try {
      const done = await window.SarhStore.confirmEmail(token); await window.SarhStore.signOut().catch(() => {});
      box.replaceChildren(el("p", { class: "lead" }, t("تم. بريد حسابك الآن ", "Done. Your account email is now "), el("bdi", { text: done.email })), el("a", { class: "btn", href: "account.html", text: t("ادخل بالبريد الجديد", "Sign in with the new email") }));
    } catch (error) { button.disabled = false; wrong(/[\u0600-\u06FF]/.test(error?.message || "") ? error.message : t("تعذّر التثبيت الآن. أعد المحاولة بعد قليل.", "Could not confirm now. Try again shortly.")); }
  });
})();
