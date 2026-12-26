// بطاقات البريد: ترحيب بالتطبيق ومعه الكود، ورسائل متابعة الطلبات. جداول وألوان صريحة لأن برامج البريد لا تفهم غيرها.
export interface MailCard { subject: string; text: string; html: string }
export interface AppInfo { slug: string; name: string; accent?: string; app_url?: string | null; kind?: string; tagline?: string }

export const esc = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const color = (value: unknown, fallback = "#24408e") => /^#[0-9a-f]{6}$/i.test(String(value ?? "")) ? String(value) : fallback;
const FONT = "'IBM Plex Sans Arabic',Tahoma,'Segoe UI',Arial,sans-serif";

/* الترحيب وأول ثلاث خطوات لكل تطبيق. الجديد منها يأخذ النص العام. */
const WELCOME: Record<string, { hello: string; steps: string[]; accent?: string }> = {
  khizana: { accent: "#0f4a3a", hello: "أهلاً بك في خِزانة. من اليوم تعرف أين يذهب مالك.", steps: ["سجّل راتبك أو دخلك الأول.", "اكتب مصروف اليوم فور حدوثه.", "خذ نسخة احتياطية من الإعدادات مرة كل أسبوع."] },
  dhura: { accent: "#1a2350", hello: "أهلاً بك في ذُرى. بيت واحد كل يوم يبني حفظاً يبقى.", steps: ["اختر المتن الذي تبدأ به.", "احفظ ورد اليوم ثم اسمعه.", "ارجع غداً للمراجعة قبل الجديد."] },
  mihwer: { accent: "#3b2f73", hello: "أهلاً بك في نَيْسَب. يومك كله في مكان واحد.", steps: ["اكتب ثلاث مهام لليوم فقط.", "أضف عادة واحدة تريد تثبيتها.", "اختم يومك بمراجعة من دقيقة."] },
  myschool: { accent: "#1a2550", hello: "أهلاً بك في كُرّاس. الدرس والدرجة في صفحة واحدة.", steps: ["اختر دورك: معلم أو طالب أو ولي أمر.", "أضف صفك أو موادك.", "افتح أول درس وجرّب أسئلته."] },
  rukhba: { accent: "#2f5bff", hello: "أهلاً بك في رُكبة. خطوة هادئة كل يوم.", steps: ["اقرأ مرحلتك قبل التمرين.", "سجّل مستوى الألم بعد كل جلسة.", "راجع مختصاً إن زاد الألم."] },
};
const general = (app: AppInfo) => ({
  hello: `أهلاً بك مع ${app.name}. سعدنا بانضمامك.`,
  steps: app.kind === "book" ? ["فعّل الكود في حسابك.", "نزّل نسختك من مكتبتك.", "عد إليها متى شئت من أي جهاز."] : ["فعّل الكود في حسابك.", "افتح التطبيق من بابه في مكتبتك.", "أضفه إلى شاشة هاتفك."],
});

function button(href: string, label: string, background: string, ink = "#ffffff") {
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td style="border-radius:12px;background:${background}"><a href="${esc(href)}" style="display:inline-block;padding:14px 30px;font:bold 16px ${FONT};color:${ink};text-decoration:none">${esc(label)}</a></td></tr></table>`;
}
function shell(preview: string, inside: string, site: string) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>صَرح</title></head>
<body style="margin:0;padding:0;background:#eceff8;color:#141c38;font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eceff8"><tr><td align="center" style="padding:26px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:26px;overflow:hidden">${inside}</table>
<p style="margin:18px 0 0;font:13px/1.9 ${FONT};color:#67718f">صَرح، أنظمة عربية بدفعة واحدة<br><a href="${esc(site)}contact.html" style="color:#67718f">راسلنا</a> &nbsp; <a href="https://www.instagram.com/sarh.1448/" style="color:#67718f">إنستغرام</a></p>
</td></tr></table></body></html>`;
}

export function activationCard(input: { app: AppInfo; code: string; orderId: string; site: string; replaced?: boolean }): MailCard {
  const { app, code, site } = input, known = Object.hasOwn(WELCOME, app.slug), w = known ? WELCOME[app.slug] : general(app), accent = color(known ? WELCOME[app.slug].accent : app.accent);
  const account = `${site}account.html#purchases`, reference = input.orderId.slice(0, 8).toUpperCase();
  const hello = input.replaced ? `هذا كودك الجديد لـ${app.name}. الكود القديم أُلغي ولم يعد يفتح شيئاً.` : w.hello;
  const steps = input.replaced ? ["ادخل إلى حسابك في صَرح.", "اكتب الكود الجديد في خانة التفعيل.", `افتح ${app.name} من جهازك الجديد.`] : w.steps;
  const rows = steps.map((step, i) => `<tr><td valign="top" width="34" style="padding:7px 0"><div style="width:24px;height:30px;border-radius:12px 12px 3px 3px;background:${accent};color:#ffffff;font:bold 14px/30px ${FONT};text-align:center">${i + 1}</div></td><td style="padding:9px 10px 7px 0;font:16px/1.7 ${FONT};color:#2a3454">${esc(step)}</td></tr>`).join("");
  const inside = `<tr><td style="background:${accent};line-height:0"><img src="${esc(site)}assets/mail/${known ? app.slug : "sarh"}.jpg" width="520" alt="${esc(app.name)}" style="display:block;width:100%;max-width:520px;height:auto;border:0;color:#ffffff;font:bold 30px/150px ${FONT};text-align:center"></td></tr>
<tr><td align="center" style="padding:28px 28px 4px"><h1 style="margin:0;font:bold 25px/1.5 ${FONT};color:#141c38">${esc(input.replaced ? `كود جديد لـ${app.name}` : `${app.name} صار لك`)}</h1><p style="margin:8px 0 0;font:17px/1.8 ${FONT};color:#46517a">${esc(hello)}</p></td></tr>
<tr><td style="padding:20px 24px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdf3dc;border:2px dashed #d5ad5b;border-radius:18px"><tr><td align="center" style="padding:16px 10px 18px"><div style="font:14px/1.6 ${FONT};color:#7a5a14">كود التفعيل</div><div dir="ltr" style="margin-top:4px;font:bold 21px/1.6 'Courier New',Consolas,monospace;letter-spacing:1px;color:#141c38;word-break:break-word">${esc(code)}</div></td></tr></table></td></tr>
<tr><td style="padding:16px 24px 6px">${button(account, "افتح حسابي وفعّله", accent)}</td></tr>
<tr><td style="padding:16px 28px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>
<tr><td style="padding:12px 28px 26px"><p style="margin:0;padding-top:16px;border-top:1px solid #e4e8f3;font:14px/1.9 ${FONT};color:#67718f">الكود لحسابك وحدك، وتجده دائماً في مشترياتك. إن ضاع هاتفك أو وصل الكود لغيرك فاطلب من حسابك كوداً بديلاً.<br>رقم الطلب <span dir="ltr">${esc(reference)}</span></p></td></tr>`;
  const text = [hello, "", `كود التفعيل: ${code}`, "", ...steps.map((s, i) => `${i + 1}. ${s}`), "", `حسابك: ${account}`, `رقم الطلب: ${reference}`, "الكود لحسابك وحدك، فلا ترسله لأحد."].join("\n");
  return { subject: input.replaced ? `كودك الجديد لـ${app.name}` : `${app.name} صار لك، وهذا كود التفعيل`, text, html: shell(hello, inside, site) };
}

/* رسالة قصيرة: عنوان، نص، زر اختياري */
export function noteCard(input: { subject: string; title: string; body: string; site: string; action?: { label: string; href: string }; foot?: string }): MailCard {
  const inside = `<tr><td align="center" style="background:#141f4d;padding:22px"><img src="${esc(input.site)}assets/mail/mark.png" width="54" height="51" alt="صَرح" style="display:block;border:0;color:#fbe8bd;font:bold 22px ${FONT}"></td></tr>
<tr><td style="padding:28px 28px 6px"><h1 style="margin:0;font:bold 23px/1.5 ${FONT};color:#141c38">${esc(input.title)}</h1><p style="margin:12px 0 0;font:16px/1.95 ${FONT};color:#2a3454">${esc(input.body).replace(/\n/g, "<br>")}</p></td></tr>
${input.action ? `<tr><td style="padding:20px 28px 6px">${button(input.action.href, input.action.label, "#24408e")}</td></tr>` : ""}
<tr><td style="padding:14px 28px 28px"><p style="margin:0;font:14px/1.9 ${FONT};color:#67718f">${esc(input.foot ?? "")}</p></td></tr>`;
  return { subject: input.subject, text: [input.title, "", input.body, input.action ? `\n${input.action.label}: ${input.action.href}` : "", input.foot ?? ""].join("\n"), html: shell(input.title, inside, input.site) };
}
