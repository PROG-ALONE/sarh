// وصل التطبيقات بصَرح. التطبيق يرسل جلسة صاحبه، وصَرح يسأل خادم التطبيق نفسه عنها، فلا يُصدَّق بريد كتبه المتصفح.
// عنوان كل تطبيق ثابت هنا. المفتاح العام يأتي مع الطلب لأنه عام أصلاً ولا يفتح شيئاً وحده.
import webpush from "npm:web-push@3.6.7";
const HOSTS: Record<string, string> = {
  sarh: Deno.env.get("SUPABASE_URL")!, khizana: "https://mvwvozsxgofppjjdcavt.supabase.co", mihwer: "https://dyklkyllobqmrxocofmr.supabase.co",
  myschool: "https://atvtavawyolvfxpszjfk.supabase.co", rukhba: "https://ldfnrizwmnqepvmcwqmm.supabase.co",
};
const ORIGINS = ["https://khizana.vercel.app", "https://naysab.vercel.app", "https://kurras-rose.vercel.app", "https://rukhba.vercel.app", "https://rukba-v2.vercel.app", "https://sarh-site.vercel.app"];
const extra = (Deno.env.get("SARH_ALLOWED_ORIGINS") ?? "").split(",").map((o) => o.trim()).filter(Boolean);
const test = Deno.env.get("SARH_APPS_TEST_URL") ?? ""; // للاختبار المحلي وحده
const BASE = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

type User = { id: string; email?: string; email_confirmed_at?: string; created_at?: string; user_metadata?: Record<string, unknown> };
const seen = new Map<string, { user: User; until: number }>(); // جلسة تحققنا منها قبل قليل لا نسأل عنها كل دقيقة

async function who(product: string, token: string, apikey: string): Promise<User | null> {
  const k = product + token, hit = seen.get(k);
  if (hit && hit.until > Date.now()) return hit.user;
  const host = product !== "sarh" && /^http:\/\/127\.0\.0\.1:\d+$/.test(test) ? test : HOSTS[product];
  const r = await fetch(host + "/auth/v1/user", { headers: { Authorization: "Bearer " + token, apikey }, signal: AbortSignal.timeout(7000) });
  if (!r.ok) { await r.body?.cancel(); return null; }
  const user = await r.json() as User;
  if (!user?.id || !user.email || !user.email_confirmed_at) return null;
  if (seen.size > 2000) seen.clear();
  seen.set(k, { user, until: Date.now() + 240000 });
  return user;
}
async function rpc(name: string, args: unknown) {
  const r = await fetch(BASE + "/rest/v1/rpc/" + name, { method: "POST", headers: { "Content-Type": "application/json", apikey: KEY, Authorization: "Bearer " + KEY }, body: JSON.stringify(args), signal: AbortSignal.timeout(9000) });
  const data = await r.json().catch(() => null);
  return { ok: r.ok, data };
}

// إشعارات الهاتف: المفتاحان يولَّدان مرة واحدة ويبقيان في قاعدة البيانات، والخاص لا يخرج من هنا
let keys: { pub: string; priv: string } | null = null;
async function vapid() {
  if (keys) return keys;
  let d = (await rpc("sarh_push_key", {})).data;
  if (!d?.pub) { const k = webpush.generateVAPIDKeys(); d = (await rpc("sarh_push_key", { p_pub: k.publicKey, p_priv: k.privateKey })).data; }
  return keys = d?.pub ? d : null;
}
// خدمات الإشعار المعروفة وحدها، حتى لا يجعلنا أحد نرسل إلى عنوان يختاره
const PUSH = /^https:\/\/([\w-]+\.)*(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com)\//;
const okPush = (e: string) => PUSH.test(e) || (/^http:\/\/127\.0\.0\.1:\d+$/.test(test) && e.startsWith("http://127.0.0.1:"));
async function flush() {
  try {
    const list = (await rpc("sarh_push_take", {})).data; if (!Array.isArray(list) || !list.length) return;
    const k = await vapid(); if (!k) return; const gone: string[] = [];
    await Promise.allSettled(list.map(async (n) => {
      if (!okPush(n.endpoint)) return gone.push(n.endpoint);
      const url = n.app === "sarh" ? "/" + n.link : "/#sarh-notices";
      const q = webpush.generateRequestDetails({ endpoint: n.endpoint, keys: { p256dh: n.p256dh, auth: n.auth } }, JSON.stringify({ sarh: 1, title: n.title, body: n.body, tag: "sarh-" + n.id, url }), { vapidDetails: { subject: "https://sarh-site.vercel.app", publicKey: k.pub, privateKey: k.priv }, TTL: 86400 });
      const r = await fetch(q.endpoint, { method: "POST", headers: q.headers as Record<string, string>, body: new Uint8Array(q.body as Uint8Array), signal: AbortSignal.timeout(8000) }); await r.body?.cancel();
      if (r.status === 404 || r.status === 410) gone.push(n.endpoint);
    }));
    if (gone.length) await rpc("sarh_push_gone", { p_endpoints: gone });
  } catch (e) { console.error("push_failed", e instanceof Error ? e.name : "unknown"); }
}
const later = (p: Promise<unknown>) => { const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime; if (rt) rt.waitUntil(p); };

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "", head: Record<string, string> = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Vary: "Origin", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400" };
  if (ORIGINS.includes(origin) || extra.includes(origin)) head["Access-Control-Allow-Origin"] = origin;
  const say = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: head });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: head });
  if (req.method !== "POST") return say({ error: "POST" }, 405);
  try {
    const text = await req.text();
    if (text.length > 16384) return say({ error: "الطلب أكبر من المسموح." }, 413);
    const b = JSON.parse(text), product = String(b?.product ?? ""), token = b?.token, key = String(b?.key ?? "");
    if (!Object.hasOwn(HOSTS, product) || typeof token !== "string" || token.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) || !/^[\w.-]{20,600}$/.test(key)) return say({ error: "طلب غير صالح." }, 400);
    const u = await who(product, token, key);
    if (!u) return say({ error: "انتهت الجلسة. ادخل من جديد." }, 401);
    const m = u.user_metadata ?? {}, name = String(b.name || m.full_name || m.name || m.username || "").slice(0, 60), p = b.data && typeof b.data === "object" && !Array.isArray(b.data) ? b.data : {};
    const own = { p_product: product, p_subject: u.id, p_email: u.email };
    let r;
    if (b.action === "notices") r = await rpc("sarh_app_notices", { p_product: product, p_email: u.email, p_read: p.read === true });
    else if (b.action === "push") {
      if (p.key) { const k = await vapid(); r = { ok: !!k, data: { key: k?.pub } }; }
      else { const e = String(p.endpoint ?? ""); if (e.length > 900 || !okPush(e)) return say({ error: "متصفحك لا يدعم هذه الإشعارات." }, 400);
        r = await rpc("sarh_push_sub", { p_product: product, p_email: u.email, p_endpoint: e, p_p256dh: p.off ? null : String(p.p256dh ?? "").slice(0, 200), p_auth: p.off ? null : String(p.auth ?? "").slice(0, 100) }); }
    }
    else if (b.action === "flush") r = { ok: true, data: { ok: true } };
    else if (product === "sarh") return say({ error: "عملية غير مدعومة." }, 400);
    else if (b.action === "hello") {
      const [a, n] = await Promise.all([rpc("sarh_app_hello", { ...own, p_name: name, p_joined: u.created_at ?? null, p }), rpc("sarh_app_notices", { p_product: product, p_email: u.email, p_read: false })]);
      r = a; if (a.ok && n.ok) a.data.notices = { unread: n.data.unread, last: n.data.items[0] ?? null };
    }
    else if (b.action === "redeem") r = await rpc("sarh_app_activate", { ...own, p_code: String(p.code ?? "").slice(0, 256) });
    else if (b.action === "voice") r = await rpc("sarh_app_voice", { ...own, p_name: name, p });
    else if (b.action === "admin") r = await rpc("sarh_app_admin", { p_product: product, p_email: u.email, p });
    else return say({ error: "عملية غير مدعومة." }, 400);
    later(flush());
    if (r.ok) return say(r.data);
    const code = r.data?.code;
    return say({ error: code === "22023" || code === "42501" ? r.data.message : "تعذّر تنفيذ الطلب." }, code === "42501" ? 403 : code === "22023" ? 400 : 503);
  } catch (e) {
    console.error("sarh_apps_failed", e instanceof Error ? e.name : "unknown");
    return say({ error: e instanceof SyntaxError ? "طلب غير صالح." : "الخدمة مشغولة. أعد المحاولة." }, e instanceof SyntaxError ? 400 : 503);
  }
});
