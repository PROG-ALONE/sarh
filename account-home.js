/* ما يراه المستخدم في حسابه بعد أبوابه: أرقامه، وفكرة اليوم، وأسبوعه، وخطواته، ورحلته. كله من بياناته الحقيقية. */
(() => {
  "use strict";
  const { el, t, money, lang, src, vars, nameOf } = window.SarhUI, C = window.SarhCatalog, $ = (id) => document.getElementById(id);
  const n = (v) => Number(v || 0).toLocaleString("en-US"), DAY = 864e5;
  const day = (v) => new Date(v).toLocaleDateString(lang === "en" ? "en-GB" : "ar-IQ-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
  const stamp = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  let key = "", offset = 0;
  /* سجل الدخول إلى الأنظمة من هذه الصفحة. يبقى على هذا الجهاز وحده. */
  const read = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const write = (value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* التخزين مغلق */ } };
  addEventListener("sarh:app-entered", (event) => { if (!key) return; const log = read(); write({ last: { slug: event.detail, at: Date.now() }, days: [...new Set([...(log.days || []), stamp()])].slice(-60) }); setTimeout(() => state && draw(state), 400); });

  const ago = (at) => { const d = Math.round((new Date(stamp()) - new Date(stamp(new Date(at)))) / DAY); return d <= 0 ? t("اليوم", "today") : d === 1 ? t("أمس", "yesterday") : d === 2 ? t("قبل يومين", "2 days ago") : t(`قبل ${n(d)} ${d < 11 ? "أيام" : "يوماً"}`, `${n(d)} days ago`); };
  let state = null;

  function tally({ owned, paid, sold, user }) {
    const worth = owned.reduce((a, p) => a + Number(C.get(p.product_slug)?.price || 0), 0), saved = paid.reduce((a, o) => a + Number(o.discount_iqd || 0), 0), age = Math.max(1, Math.floor((Date.now() - new Date(user.created_at || Date.now())) / DAY) + 1);
    const cells = [[t(`${owned.length} من ${Math.max(sold.length, owned.length)}`, `${owned.length} of ${Math.max(sold.length, owned.length)}`), t("أبواب مفتوحة لك", "open doors")], [money(worth), t("قيمة مكتبتك", "library value")], saved ? [money(saved), t("وفّرتها بالخصومات", "saved with discounts")] : [n(paid.length), t("طلبات مكتملة", "completed orders")], [n(age), t(age === 1 ? "يومك الأول مع صَرح" : age < 11 ? "أيام مع صَرح" : "يوماً مع صَرح", age === 1 ? "first day with Sarh" : "days with Sarh")]];
    $("homeTally").replaceChildren(...cells.map(([value, label]) => el("div", {}, el("b", { class: "num", text: value }), el("span", { text: label }))));
  }
  function resume({ owned }) {
    const last = read().last, own = last && owned.some((p) => p.product_slug === last.slug), item = own ? C.get(last.slug) : null, box = $("homeResume");
    box.hidden = !item?.url; if (box.hidden) return;
    box.replaceChildren(el("a", { class: "btn light", href: item.url, target: "_blank", rel: "noopener noreferrer", onclick: () => dispatchEvent(new CustomEvent("sarh:app-entered", { detail: item.slug })), text: t(`تابع في ${nameOf(item)}`, `Continue in ${nameOf(item)}`) }), el("small", { text: t(`آخر دخول ${ago(last.at)}`, `Last opened ${ago(last.at)}`) }));
  }
  function tip({ owned }) {
    const mine = owned.map((p) => C.get(p.product_slug)).filter(Boolean), pool = (mine.length ? mine : C.items.filter((i) => i.builtin)).flatMap((item) => (item.shots || []).filter((s) => s.text).map((s) => ({ item, ...s })));
    const box = $("homeTip"); box.hidden = !pool.length; if (!pool.length) return;
    const pick = pool[(Math.floor(Date.now() / DAY) * 7 + offset * 3 + offset) % pool.length], has = mine.includes(pick.item);
    box.style.setProperty("--accent", pick.item.accent); box.style.setProperty("--glow", pick.item.glow);
    box.replaceChildren(el("div", { class: "tip-shot" }, el("img", { src: src(pick.src), alt: "", loading: "lazy" })), el("div", {}, el("h2", { text: has ? t("جرّب هذا اليوم", "Try this today") : t("هل رأيت هذا؟", "Have you seen this?") }), el("h3", { text: `${pick.title}، ${nameOf(pick.item)}` }), el("p", { text: pick.text }),
      el("div", { class: "row" }, has && pick.item.url ? el("a", { class: "btn light sm", href: pick.item.url, target: "_blank", rel: "noopener noreferrer", onclick: () => dispatchEvent(new CustomEvent("sarh:app-entered", { detail: pick.item.slug })), text: t("جرّبه الآن", "Try it now") }) : el("a", { class: "btn light sm", href: C.pageOf(pick.item), text: t("شاهده يعمل", "See it working") }), el("button", { class: "btn onnight sm", type: "button", text: t("فكرة أخرى", "Another one"), onclick: () => { offset++; tip(state); } }))));
  }
  function week() {
    const seen = new Set(read().days || []), names = lang === "en" ? ["S", "M", "T", "W", "T", "F", "S"] : ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
    const days = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * DAY)), count = days.filter((d) => seen.has(stamp(d))).length;
    $("homeWeek").replaceChildren(el("h2", { text: t("أسبوعك", "Your week") }), el("p", { class: "sub", text: count ? t(`دخلت أنظمتك في ${n(count)} من 7 أيام`, `You opened your apps on ${n(count)} of 7 days`) : t("يضيء يومك حين تدخل نظاماً من أبوابك هنا.", "A day lights up when you open an app from here.") }),
      el("div", { class: "week" }, days.map((d) => { const on = seen.has(stamp(d)); return el("span", { class: on ? "on" : "", title: day(d) }, el("i", { "aria-hidden": "true" }), el("small", { text: names[d.getDay()] }), on && el("span", { class: "sr", text: t("دخلت", "opened") })); })), el("small", { class: "sub", text: t("محفوظ على هذا الجهاز فقط.", "Kept on this device only.") }));
  }
  function steps({ owned, named, edit }) {
    const list = [[true, t("أنشأت حسابك", "Created your account")], [named, t("اكتب اسمك", "Add your name"), edit], [owned.length > 0, t("افتح أول باب بكود", "Open your first door"), () => $("centralActivationCode").focus()], [!!read().last, t("ادخل نظاماً من بابه", "Enter an app from its door"), () => $("licenses").scrollIntoView({ behavior: "smooth", block: "center" })]];
    const done = list.filter((s) => s[0]).length, box = $("homeSteps"); box.hidden = done === list.length; if (box.hidden) return;
    box.replaceChildren(el("h2", { text: t("خطواتك الأولى", "First steps") }), el("p", { class: "sub", text: t(`أنجزت ${n(done)} من ${n(list.length)}`, `${n(done)} of ${n(list.length)} done`) }), el("ol", { class: "steps-me" }, list.map(([ok, text, go]) => el("li", { class: ok ? "ok" : "" }, el("i", { "aria-hidden": "true" }), ok || !go ? el("span", { text }) : el("button", { class: "link", type: "button", text, onclick: go }), ok && el("span", { class: "sr", text: t("تم", "done") })))));
  }
  function journey({ user, orders, events }) {
    const names = (o) => (o.items || []).map((i) => i.label).join("، "), of = (slug) => { const item = C.get(slug); return item ? nameOf(item) : slug || ""; };
    const rows = [user.created_at && { at: user.created_at, text: t("انضممت إلى صَرح", "You joined Sarh"), kind: "star" },
      ...orders.filter((o) => o.paid_at).map((o) => ({ at: o.paid_at, text: t(`اشتريت ${names(o)}`, `Bought ${names(o)}`), more: money(o.total_iqd), kind: "buy" })),
      ...orders.flatMap((o) => (o.refund_requests || []).filter((r) => r.completed_at).map((r) => ({ at: r.completed_at, text: t("اكتمل استرجاع", "Refund completed"), more: money(r.actual_amount_iqd) }))),
      ...events.map((e) => ({ at: e.created_at, kind: e.result === "granted" ? "open" : "", text: e.result === "granted" ? t(`فُتح باب ${of(e.product_slug)}`, `Opened ${of(e.product_slug)}`) : e.result === "linked" ? t(`ربطت حساب ${of(e.product_slug)}`, `Linked ${of(e.product_slug)}`) : e.result === "revoked" ? t(`أُغلق باب ${of(e.product_slug)}`, `Closed ${of(e.product_slug)}`) : t("كود لم يُقبل", "A code was rejected") }))].filter(Boolean).sort((a, b) => new Date(b.at) - new Date(a.at));
    const show = (all) => $("homeJourney").replaceChildren(el("ol", { class: "trail" }, rows.slice(0, all ? 60 : 6).map((r) => el("li", { class: r.kind || "" }, el("b", { text: r.text }), el("small", { text: [r.more, day(r.at)].filter(Boolean).join("، ") })))), !all && rows.length > 6 ? el("button", { class: "link", type: "button", text: t("اعرض الكل", "Show all"), onclick: () => show(true) }) : "");
    show(false);
  }
  function bundle({ owned, sold }) {
    const box = $("homeBundle"), full = sold.filter((i) => i.bundle).reduce((a, i) => a + i.price, 0), price = C.bundle?.price; box.hidden = owned.length > 0 || !price || price >= full; if (box.hidden) return;
    box.replaceChildren(el("div", {}, el("b", { text: t(`كل الأبواب بـ${money(price)}`, `Every door for ${money(price)}`) }), el("p", { text: t(`بدل ${money(full)} لو اشتريتها منفردة. توفّر ${money(full - price)}.`, `Instead of ${money(full)} separately. You save ${money(full - price)}.`) })), el("a", { class: "btn sm", href: "index.html#bundle", text: t("شاهد الباقة", "See the bundle") }));
  }
  function draw(next) { state = next; tally(next); resume(next); tip(next); week(); steps(next); journey(next); bundle(next); }
  window.SarhHome = Object.freeze({
    render({ user, account, licensing, named, edit }) {
      key = `sarh-home-${user.id}`; const orders = account.orders || [];
      draw({ user, orders, named, edit, events: licensing?.events || [], owned: (licensing?.products || []).filter((p) => ["lifetime", "trial_active"].includes(p.status)), paid: orders.filter((o) => ["paid", "partially_refunded"].includes(o.status)), sold: C.items.filter((i) => i.buyable) });
    },
    reset() { state = null; key = ""; offset = 0; },
  });
})();
