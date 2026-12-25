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
  addEventListener("sarh:app-entered", (event) => { if (!key) return; const log = read(); write({ ...log, last: { slug: event.detail, at: Date.now() }, days: [...new Set([...(log.days || []), stamp()])].slice(-60) }); setTimeout(() => state && draw(state), 400); });

  const ago = (at) => { const d = Math.round((new Date(stamp()) - new Date(stamp(new Date(at)))) / DAY); return d <= 0 ? t("اليوم", "today") : d === 1 ? t("أمس", "yesterday") : d === 2 ? t("قبل يومين", "2 days ago") : t(`قبل ${n(d)} ${d < 11 ? "أيام" : "يوماً"}`, `${n(d)} days ago`); };
  let state = null;

  /* ملخص واحد يُقرأ بنظرة: أبوابك، ثم ما دفعته وما وفّرته، ثم أسبوعك */
  function tally({ owned, paid, sold, user, all }) {
    const mine = new Set(owned.map((p) => p.product_slug)), held = new Set([...mine, ...paid.flatMap((o) => (o.entitlements || []).map((l) => l.product_slug))]), worth = [...held].reduce((a, s) => a + Number(C.get(s)?.price || 0), 0), spent = paid.reduce((a, o) => a + Number(o.total_iqd || 0), 0), saved = paid.reduce((a, o) => a + Number(o.discount_iqd || 0), 0), age = Math.max(1, Math.floor((Date.now() - new Date(user.created_at || Date.now())) / DAY) + 1);
    const doors = [...sold, ...all.filter((i) => mine.has(i.slug) && !sold.includes(i))];
    $("homeTally").replaceChildren(
      el("div", { class: "sum-doors" }, el("h2", { text: t("أبوابك", "Your doors") }), el("div", { class: "mini" }, doors.map((i) => el("a", { href: C.pageOf(i), class: mine.has(i.slug) ? "on" : "", style: vars(i), title: `${nameOf(i)}${mine.has(i.slug) ? t("، مفتوح", ", open") : ""}` }, el("i", {}, mine.has(i.slug) && el("img", { src: src(C.coverOf(i)), alt: "" })), el("small", { text: nameOf(i) })))), el("p", { text: mine.size ? t(`فتحت ${n(mine.size)} من ${n(doors.length)}`, `${n(mine.size)} of ${n(doors.length)} open`) : t("لم تفتح باباً بعد", "None open yet") })),
      el("div", { class: "sum-money" }, el("h2", { text: t("قيمة مكتبتك", "Library value") }), el("b", { class: "num", text: money(worth) }), spent || saved ? [el("div", { class: "split", role: "img", "aria-label": t(`دفعت ${money(spent)} ووفّرت ${money(saved)}`, `Paid ${money(spent)}, saved ${money(saved)}`) }, el("i", { style: { flex: String(Math.max(spent, 1)) } }), saved > 0 && el("i", { class: "save", style: { flex: String(saved) } })), el("p", {}, t(`دفعت ${money(spent)}`, `Paid ${money(spent)}`), saved > 0 && el("span", { text: t(` ووفّرت ${money(saved)}`, `, saved ${money(saved)}`) }))] : el("p", { text: t("تكبر مع كل باب تفتحه", "Grows with every door") })),
      el("div", { class: "sum-week", id: "homeWeek" }));
    week(age);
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
  function week(age) {
    const seen = new Set(read().days || []), names = lang === "en" ? ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] : ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
    const days = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * DAY)), count = days.filter((d) => seen.has(stamp(d))).length;
    $("homeWeek").replaceChildren(el("h2", { text: t("أسبوعك", "Your week") }), el("div", { class: "week" }, days.map((d) => { const on = seen.has(stamp(d)); return el("span", { class: on ? "on" : "", title: day(d) }, el("i", { "aria-hidden": "true" }), el("small", { text: names[d.getDay()] }), on && el("span", { class: "sr", text: t("دخلت", "opened") })); })),
      el("p", { text: count ? t(`دخلت أنظمتك في ${n(count)} من 7 أيام. أنت معنا منذ ${n(age)} ${age < 11 && age > 2 ? "أيام" : "يوماً"}.`, `Opened on ${n(count)} of 7 days. ${n(age)} days with us.`) : t("يضيء اليوم الذي تدخل فيه نظاماً من بابه هنا.", "A day lights up when you open an app from here.") }));
  }
  /* تغيّر في خصوصية أو شروط تطبيق يملكه، أو رد من الإدارة */
  async function news({ owned, user }) {
    const box = $("homeNews"), list = $("policyList"), mine = new Set(owned.map((p) => p.product_slug)); if (!window.SarhStore?.getPolicies) return;
    let all = []; try { all = (await window.SarhStore.getPolicies()).filter((p) => mine.has(p.product_slug)); } catch { return; }
    if (state?.user.id !== user.id) return;
    const log = read(), known = log.policies || {}, name = (p) => { const item = C.get(p.product_slug); return `${p.kind === "privacy" ? t("خصوصية", "Privacy of") : t("شروط", "Terms of")} ${item ? nameOf(item) : p.name}`; };
    const changed = all.filter((p) => p.version > 1 && (known[`${p.product_slug}:${p.kind}`] || 0) < p.version), keep = () => write({ ...read(), policies: Object.fromEntries(all.map((p) => [`${p.product_slug}:${p.kind}`, p.version])) });
    if (!log.policies) keep();
    box.hidden = !changed.length || !log.policies; if (!box.hidden) box.replaceChildren(el("div", {}, changed.map((p) => el("p", {}, el("b", { text: t(`تحدّثت ${name(p)}. `, `Updated: ${name(p)}. `) }), p.change_note))), el("div", { class: "row" }, el("a", { class: "btn sm", href: `privacy.html#app-${changed[0].product_slug}`, text: t("اقرأ التغيير", "Read it") }), el("button", { class: "link", type: "button", text: t("علمت", "Got it"), onclick: () => { keep(); box.hidden = true; } })));
    list.hidden = !all.length; if (all.length) list.replaceChildren(el("h2", { text: t("شروط وخصوصية تطبيقاتك", "Your apps' terms and privacy") }), el("div", { class: "pol" }, all.map((p) => el("a", { href: `${p.kind === "privacy" ? "privacy" : "terms"}.html#app-${p.product_slug}` }, el("b", { text: name(p) }), el("small", { text: t(`آخر تحديث ${day(p.updated_at)}`, `Updated ${day(p.updated_at)}`) })))));
  }
  function steps({ owned, named, edit }) {
    const list = [[true, t("أنشأت حسابك", "Created your account")], [named, t("اكتب اسمك", "Add your name"), edit], [owned.length > 0, t("افتح أول باب بكود", "Open your first door"), () => { location.hash = "#purchases"; setTimeout(() => $("centralActivationCode").focus(), 60); }], [!!read().last, t("ادخل نظاماً من بابه", "Enter an app from its door"), () => $("licenses").scrollIntoView({ behavior: "smooth", block: "center" })]];
    const done = list.filter((s) => s[0]).length, box = $("homeSteps"); box.hidden = done === list.length; if (box.hidden) return;
    box.replaceChildren(el("h2", { text: t("خطواتك الأولى", "First steps") }), el("p", { class: "sub", text: t(`أنجزت ${n(done)} من ${n(list.length)}`, `${n(done)} of ${n(list.length)} done`) }), el("ol", { class: "steps-me" }, list.map(([ok, text, go]) => el("li", { class: ok ? "ok" : "" }, el("i", { "aria-hidden": "true" }), ok || !go ? el("span", { text }) : el("button", { class: "link", type: "button", text, onclick: go }), ok && el("span", { class: "sr", text: t("تم", "done") })))));
  }
  function journey({ user, orders, events }) {
    const names = (o) => (o.items || []).map((i) => i.label).join("، "), of = (slug) => { const item = C.get(slug); return item ? nameOf(item) : slug || ""; };
    const rows = [user.created_at && { at: user.created_at, text: t("انضممت إلى صَرح", "You joined Sarh"), kind: "star" },
      ...orders.filter((o) => o.paid_at).map((o) => ({ at: o.paid_at, text: t(`اشتريت ${names(o)}`, `Bought ${names(o)}`), more: money(o.total_iqd), kind: "buy" })),
      ...orders.flatMap((o) => (o.refund_requests || []).filter((r) => r.completed_at).map((r) => ({ at: r.completed_at, text: t("اكتمل استرجاع", "Refund completed"), more: money(r.actual_amount_iqd) }))),
      ...events.map((e) => ({ at: e.created_at, kind: ["granted", "replaced"].includes(e.result) ? "open" : "", text: e.result === "frozen" ? t(`توقف ${of(e.product_slug)} حمايةً لك`, `Locked ${of(e.product_slug)}`) : e.result === "replaced" ? t(`كود جديد لـ${of(e.product_slug)}`, `New code for ${of(e.product_slug)}`) : e.result === "granted" ? t(`فُتح باب ${of(e.product_slug)}`, `Opened ${of(e.product_slug)}`) : e.result === "linked" ? t(`ربطت حساب ${of(e.product_slug)}`, `Linked ${of(e.product_slug)}`) : e.result === "revoked" ? t(`أُغلق باب ${of(e.product_slug)}`, `Closed ${of(e.product_slug)}`) : t("كود لم يُقبل", "A code was rejected") }))].filter(Boolean).sort((a, b) => new Date(b.at) - new Date(a.at));
    const show = (all) => $("homeJourney").replaceChildren(el("ol", { class: "trail" }, rows.slice(0, all ? 60 : 6).map((r) => el("li", { class: r.kind || "" }, el("b", { text: r.text }), el("small", { text: [r.more, day(r.at)].filter(Boolean).join("، ") })))), !all && rows.length > 6 ? el("button", { class: "link", type: "button", text: t("اعرض الكل", "Show all"), onclick: () => show(true) }) : "");
    show(false);
  }
  function bundle({ owned, sold }) {
    const box = $("homeBundle"), full = sold.filter((i) => i.bundle).reduce((a, i) => a + i.price, 0), price = C.bundle?.price; box.hidden = owned.length > 0 || !price || price >= full; if (box.hidden) return;
    box.replaceChildren(el("div", {}, el("b", { text: t(`كل الأبواب بـ${money(price)}`, `Every door for ${money(price)}`) }), el("p", { text: t(`بدل ${money(full)} لو اشتريتها منفردة. توفّر ${money(full - price)}.`, `Instead of ${money(full)} separately. You save ${money(full - price)}.`) })), el("a", { class: "btn sm", href: "index.html#bundle", text: t("شاهد الباقة", "See the bundle") }));
  }
  function draw(next) { state = next; tally(next); resume(next); tip(next); steps(next); journey(next); bundle(next); news(next); }
  window.SarhHome = Object.freeze({
    render({ user, account, licensing, named, edit }) {
      key = `sarh-home-${user.id}`; const orders = account.orders || [];
      draw({ user, orders, named, edit, events: licensing?.events || [], owned: (licensing?.products || []).filter((p) => ["lifetime", "trial_active"].includes(p.status)), paid: orders.filter((o) => ["paid", "partially_refunded"].includes(o.status)), sold: C.items.filter((i) => i.buyable), all: C.items });
    },
    reset() { state = null; key = ""; offset = 0; },
  });
})();
