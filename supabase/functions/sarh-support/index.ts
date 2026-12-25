/* طلبات العملاء: استبدال الكود، تغيير البريد، الردود، والبيع اليدوي. كل إجراء إداري يُفحص بهوية صاحبه في القاعدة. */
import { encryptActivationCode, generateActivationCode, hashActivationCode } from "../_shared/activation-code.ts";
import { processActivationEmail, processOrderActivationEmails } from "../_shared/activation-email.ts";
import { bearerToken, jsonResponse, optionsResponse } from "../_shared/http.ts";
import { noteCard } from "../_shared/mail-card.ts";
import { adminAddress, sendCard, siteUrl } from "../_shared/mailer.ts";
import { authenticatedUser, publicClient, serviceClient } from "../_shared/supabase.ts";

class Refused extends Error { constructor(message: string, readonly status = 400) { super(message); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUNDLE = ["dhura", "khizana", "mihwer", "myschool"];
const KIND: Record<string, string> = { code: "استبدال كود", email: "تغيير بريد", question: "رسالة" };
const id = (value: unknown) => { if (typeof value !== "string" || !UUID.test(value)) throw new Refused("معرّف غير صالح."); return value; };
const words = (value: unknown, max = 2000) => typeof value === "string" ? value.trim().slice(0, max) : "";
/* أخطاء القاعدة التي كُتبت للمستخدم رمزها 22023 أو 42501، وما عداها داخلي */
function unwrap<T>(result: { data: T; error: { code?: string; message: string } | null }): T {
  if (result.error) { if (["22023", "42501", "P0001"].includes(result.error.code ?? "") && /[\u0600-\u06FF]/.test(result.error.message)) throw new Refused(result.error.message, result.error.code === "42501" ? 403 : 400); throw new Error(result.error.message); }
  return result.data;
}
const sha256 = async (value: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))].map((b) => b.toString(16).padStart(2, "0")).join("");
/* البريد مساعد: فشله لا يُلغي ما نُفّذ، ونخبر المدير به */
async function mail(task: () => Promise<void>): Promise<boolean> { try { await task(); return true; } catch (error) { console.error("sarh_support_mail_failed", error instanceof Error ? error.message : ""); return false; } }
async function newCode() {
  const code = generateActivationCode(), sealed = await encryptActivationCode(code);
  return { hash: await hashActivationCode(code), ciphertext: sealed.ciphertext, iv: sealed.iv, preview: code.slice(-4) };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return optionsResponse(request);
  if (request.method !== "POST") return jsonResponse(request, { error: "الطريقة غير مدعومة." }, 405);
  try {
    const raw = await request.text(); if (raw.length > 16384) throw new Refused("الطلب أكبر من المسموح.", 413);
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); } catch { throw new Refused("طلب غير صالح."); }
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Refused("طلب غير صالح.");
    const service = serviceClient(), action = body.action;

    /* رابط التثبيت يُفتح من البريد الجديد بلا دخول، والرمز نفسه هو الدليل */
    if (action === "confirm-email") {
      if (typeof body.token !== "string" || !/^[0-9a-f]{64}$/.test(body.token)) throw new Refused("الرابط ناقص. افتحه من الرسالة نفسها.");
      const found = unwrap(await service.rpc("sarh_support_email_token", { p_token_hash: await sha256(body.token) }));
      if (!found?.user_id) throw new Refused("انتهت مدة الرابط أو استُخدم من قبل. اطلب رابطاً جديداً.", 410);
      const changed = await service.auth.admin.updateUserById(found.user_id, { email: found.new_email, email_confirm: true });
      if (changed.error) throw new Refused(/already|exists|registered/i.test(changed.error.message) ? "البريد الجديد مستخدم في حساب آخر." : "تعذّر تثبيت البريد الآن. أعد المحاولة بعد قليل.", 409);
      unwrap(await service.rpc("sarh_support_email_done", { p_request: found.request_id, p_user: found.user_id }));
      await mail(() => sendCard(found.old_email, noteCard({ subject: "تغيّر بريد حسابك في صَرح", title: "تغيّر بريد حسابك", body: "لم يعد هذا البريد يفتح حسابك في صَرح، وخرج الحساب من كل الأجهزة.", foot: "إن لم تطلب ذلك فراسلنا فوراً من صفحة التواصل.", site: siteUrl() })));
      return jsonResponse(request, { email: found.new_email });
    }
    if (action === "recover") {
      const opened = unwrap(await service.rpc("sarh_recovery_open", { p_old_email: words(body.old_email, 200), p_new_email: words(body.new_email, 200), p_name: words(body.name, 80), p_order: words(body.order, 60) || null, p_code_tail: words(body.tail, 20) || null, p_message: words(body.message) || null }));
      await mail(() => sendCard(adminAddress(), noteCard({ subject: `طلب استعادة حساب ${opened.reference}`, title: "طلب استعادة حساب", body: "شخص فقد بريده ويطلب نقل حسابه إلى بريد آخر. راجع الأدلة في لوحة الإدارة قبل الموافقة.", action: { label: "افتح الطلب", href: `${siteUrl()}admin.html#requests` }, site: siteUrl() })));
      return jsonResponse(request, opened);
    }

    const token = bearerToken(request); if (!token) throw new Refused("سجّل الدخول أولاً.", 401);
    let user; try { user = await authenticatedUser(token); } catch { throw new Refused("انتهت جلسة الدخول. ادخل من جديد.", 401); }
    const mine = publicClient(token);

    if (action === "notify") {
      const target = id(body.id), info = unwrap(await service.rpc("sarh_support_mail_info", { p_request: target }));
      if (!info || info.user_id !== user.id) throw new Refused("الطلب غير موجود.", 404);
      if (unwrap(await service.rpc("sarh_support_claim_notice", { p_request: target }))) {
        const last = [...info.messages].reverse().find((m: { author: string }) => m.author === "user");
        await mail(() => sendCard(adminAddress(), noteCard({ subject: `${KIND[info.kind]} ${info.reference}${info.product_name ? `، ${info.product_name}` : ""}`, title: `${KIND[info.kind]} من ${user.email}`, body: `${info.frozen ? "جُمّد الترخيص مؤقتاً.\n" : ""}${last?.body ?? "بلا رسالة."}`, action: { label: "افتح الطلب", href: `${siteUrl()}admin.html#requests` }, site: siteUrl() })));
      }
      return jsonResponse(request, { ok: true });
    }

    if (unwrap(await mine.rpc("sarh_is_platform_admin")) !== true) throw new Refused("هذه العملية للإدارة.", 403);

    if (action === "replace-code") {
      const code = await newCode();
      const done = unwrap(await service.rpc("sarh_support_replace_code", { p_actor: user.id, p_request: body.request == null ? null : id(body.request), p_entitlement: body.entitlement == null ? null : id(body.entitlement), p_hash: code.hash, p_ciphertext: code.ciphertext, p_iv: code.iv, p_preview: code.preview }));
      let mailed = false;
      if (done.mode === "code") mailed = await mail(async () => { if (await processActivationEmail(service, done.entitlement_id) !== "sent") throw new Error("not sent"); });
      else {
        const { data } = await service.auth.admin.getUserById(done.user_id);
        mailed = await mail(() => sendCard(data.user!.email!, noteCard({ subject: "عاد ترخيصك للعمل", title: "فُصل جهازك القديم", body: "لم يعد الجهاز القديم يفتح التطبيق. ادخل من جهازك الجديد بحسابك في صَرح.", action: { label: "افتح حسابي", href: `${siteUrl()}account.html` }, site: siteUrl() })));
      }
      return jsonResponse(request, { mode: done.mode, mailed });
    }
    if (action === "approve-email") {
      const secret = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const ok = unwrap(await service.rpc("sarh_support_approve_email", { p_actor: user.id, p_request: id(body.request), p_token_hash: await sha256(secret) }));
      const mailed = await mail(() => sendCard(ok.new_email, noteCard({ subject: "ثبّت بريدك الجديد في صَرح", title: "وافقنا على تغيير بريدك", body: "اضغط الزر لتثبيت هذا البريد على حسابك. بعده يخرج الحساب من كل الأجهزة، وتدخل بهذا البريد.", action: { label: "ثبّت بريدي", href: `${siteUrl()}confirm.html#${secret}` }, foot: "يعمل الرابط 24 ساعة ومرة واحدة. إن لم تطلب هذا التغيير فتجاهل الرسالة.", site: siteUrl() })));
      return jsonResponse(request, { mailed });
    }
    if (action === "reply") {
      const status = body.status == null ? null : String(body.status), text = words(body.body);
      const result = unwrap(await mine.rpc("sarh_admin_request_reply", { p_id: id(body.request), p_body: text || null, p_status: status }));
      const info = unwrap(await service.rpc("sarh_support_mail_info", { p_request: result.id }));
      const title = status === "rejected" ? "لم نتمكن من قبول طلبك" : status === "done" && !text ? "اكتمل طلبك" : "وصلك رد من صَرح";
      const mailed = text || status === "rejected" || status === "done" ? await mail(() => sendCard(info.email, noteCard({ subject: `${title}، ${info.reference}`, title, body: text || (status === "rejected" ? "راجعنا طلبك ولم نجد ما يكفي لتأكيده. تستطيع إرسال طلب جديد بتفاصيل أكثر." : "أُغلق الطلب بعد إنجازه."), ...(info.user_id ? { action: { label: "افتح المحادثة", href: `${siteUrl()}account.html#requests` } } : {}), foot: info.user_id ? "" : "تستطيع الرد من صفحة التواصل بذكر رقم الطلب.", site: siteUrl() }))) : null;
      return jsonResponse(request, { mailed });
    }
    /* بيع خارج بوابة الدفع: المدير يؤكد أنه استلم المبلغ، فيصدر الطلب وكوده وبطاقته كأي شراء */
    if (action === "manual-sale") {
      const email = words(body.email, 200).toLowerCase(), products = Array.isArray(body.products) ? body.products.map(String) : [];
      if (!/^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) throw new Refused("اكتب بريد المشتري صحيحاً.");
      if (!products.length || products.length > 10) throw new Refused("اختر نظاماً واحداً على الأقل.");
      let buyer = unwrap(await service.rpc("sarh_support_user_by_email", { p_email: email }));
      if (!buyer) {
        const made = await service.auth.admin.createUser({ email, email_confirm: true, user_metadata: words(body.name, 60) ? { username: words(body.name, 60) } : {} });
        if (made.error || !made.data.user) throw new Refused("تعذّر إنشاء حساب للمشتري. تأكد من بريده.");
        buyer = made.data.user.id;
      }
      const order = unwrap(await service.rpc("create_store_order", { p_user_id: buyer, p_product_slugs: products, p_coupon_code: words(body.coupon, 40) || null, p_idempotency_key: id(body.key) }));
      if (order.status === "pending") {
        const slugs = [...new Set((order.items as { product_slug: string }[]).flatMap((i) => i.product_slug === "bundle" ? BUNDLE : [i.product_slug]))];
        const entitlements = await Promise.all(slugs.map(async (slug) => { const c = await newCode(); return { product_slug: slug, activation_code_hash: c.hash, activation_code_ciphertext: c.ciphertext, activation_code_iv: c.iv, activation_code_preview: c.preview }; }));
        unwrap(await service.rpc("complete_store_order", { p_reference_id: order.reference_id, p_wayl_link_id: null, p_wayl_code: null, p_wayl_status: "Complete", p_total_iqd: order.total_iqd, p_currency: "IQD", p_completed_at: new Date().toISOString(), p_entitlements: entitlements }));
        await service.rpc("sarh_support_log", { p_actor: user.id, p_action: "manual_sale", p_entity: order.reference_id, p_detail: { total_iqd: order.total_iqd, note: words(body.note, 200) } });
      }
      let mailed = false;
      try { await processOrderActivationEmails(service, order.id); } catch { /* يُعاد من «أعد إرسال ما تعذّر» */ }
      const left = unwrap(await mine.rpc("get_store_activation_email_statuses")) as { order_id: string; delivery_status: string }[];
      mailed = left.filter((x) => x.order_id === order.id).every((x) => x.delivery_status === "sent");
      return jsonResponse(request, { reference: order.reference_id, total_iqd: order.total_iqd, mailed });
    }
    if (action === "flush-mail") {
      let sent = 0, failed = 0;
      for (let i = 0; i < 20; i++) { const r = await processActivationEmail(service); if (r === "not_due") break; r === "sent" ? sent++ : failed++; }
      return jsonResponse(request, { sent, failed });
    }
    throw new Refused("عملية غير مدعومة.");
  } catch (error) {
    if (error instanceof Refused) return jsonResponse(request, { error: error.message }, error.status);
    console.error("sarh_support_failed", error instanceof Error ? error.message : "");
    return jsonResponse(request, { error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." }, 500);
  }
});
