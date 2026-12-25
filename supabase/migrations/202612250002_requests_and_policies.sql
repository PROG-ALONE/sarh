-- صَرح — طلبات العملاء: استبدال كود، تغيير بريد، محادثة مع الإدارة. وبيع يدوي، وسياسات لكل تطبيق.
-- لا يحذف هذا الملف بيانات. كل صلاحية تُفحص داخل الخادم، والجداول مغلقة على الزوار والمستخدمين.
begin;

-- ===========================================================================
-- 1) الترخيص المجمّد: يوقف الوصول فوراً حين يُسرق الهاتف، ويعود إن رُفض الطلب
-- ===========================================================================
alter table public.sarh_licenses drop constraint if exists sarh_licenses_status_check;
alter table public.sarh_licenses add constraint sarh_licenses_status_check check (status in ('active', 'frozen', 'revoked'));

-- التطبيقات القديمة تعرف «revoked»، فالمجمّد يصلها موقوفاً، ومعه علامة frozen لصفحة الحساب.
create or replace function sarh_private.access_state(p_user uuid, p_product text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'product_slug', p_product,
    'status', case
      when exists (select 1 from public.sarh_licenses where user_id = p_user and product_slug = p_product and status = 'active') then 'lifetime'
      when exists (select 1 from public.sarh_licenses where user_id = p_user and product_slug = p_product and status in ('frozen', 'revoked')) then 'revoked'
      when t.started_at is null then 'trial_not_started'
      when t.started_at + interval '48 hours' > statement_timestamp() then 'trial_active'
      else 'trial_expired' end,
    'frozen', not exists (select 1 from public.sarh_licenses where user_id = p_user and product_slug = p_product and status = 'active')
      and exists (select 1 from public.sarh_licenses where user_id = p_user and product_slug = p_product and status = 'frozen'),
    'trial_started_at', t.started_at,
    'trial_expires_at', t.started_at + interval '48 hours',
    'server_now', statement_timestamp(),
    'linked', exists (select 1 from public.sarh_account_links where user_id = p_user and product_slug = p_product))
  from (select 1) dummy left join public.sarh_trials t on t.user_id = p_user and t.product_slug = p_product
$$;

-- تفعيل الكود الجديد يعيد الترخيص نفسه للعمل.
create or replace function sarh_private.sync_paid_license()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'activated' and exists (select 1 from public.store_orders where id = new.order_id and user_id = new.user_id and status in ('paid', 'partially_refunded')) then
    insert into public.sarh_licenses (user_id, product_slug, kind, source_key)
    values (new.user_id, new.product_slug, 'paid', 'paid:' || new.id)
    on conflict (source_key) do update set status = 'active', revoked_at = null
      where public.sarh_licenses.status = 'revoked' and tg_op = 'UPDATE' and old.status = 'issued';
  elsif new.status = 'revoked' then
    update public.sarh_licenses set status = 'revoked', revoked_at = coalesce(revoked_at, now()) where source_key = 'paid:' || new.id and status <> 'revoked';
    if found then insert into public.sarh_license_events (user_id, product_slug, action, result) values (new.user_id, new.product_slug, 'refund_revocation', 'revoked'); end if;
  end if;
  return new;
end $$;

-- ===========================================================================
-- 2) الطلبات ومحادثاتها
-- ===========================================================================
create table if not exists public.sarh_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('T-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 7))),
  user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('code', 'email', 'question')),
  reason text not null default 'other' check (reason in ('phone_lost', 'email_stolen', 'code_leaked', 'device_changed', 'email_changed', 'buy', 'activation', 'problem', 'business', 'other')),
  product_slug text references public.store_products (slug),
  entitlement_id uuid references public.store_entitlements (id),
  current_email text, new_email text, proof jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new', 'open', 'waiting', 'done', 'rejected', 'cancelled')),
  frozen boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  user_seen_at timestamptz not null default now(), admin_mail_at timestamptz
);
create index if not exists sarh_requests_user_idx on public.sarh_requests (user_id, created_at desc);
create index if not exists sarh_requests_status_idx on public.sarh_requests (status, updated_at desc);
create table if not exists public.sarh_request_messages (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.sarh_requests (id) on delete cascade,
  author text not null check (author in ('user', 'admin', 'system')),
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index if not exists sarh_request_messages_idx on public.sarh_request_messages (request_id, id);
-- بصمات الأكواد الملغاة: من يجرّب كوداً قديماً يعرف أنه أُلغي، ولا يفتح شيئاً.
create table if not exists sarh_private.retired_codes (
  code_hash text primary key, entitlement_id uuid not null, retired_at timestamptz not null default now(), tries integer not null default 0
);
create table if not exists sarh_private.email_changes (
  request_id uuid primary key references public.sarh_requests (id) on delete cascade,
  token_hash text not null unique, expires_at timestamptz not null, used_at timestamptz, approved_by uuid not null
);
do $$ declare t text; begin
  foreach t in array array['public.sarh_requests', 'public.sarh_request_messages', 'sarh_private.retired_codes', 'sarh_private.email_changes'] loop
    execute format('alter table %s enable row level security', t);
    execute format('revoke all on %s from public, anon, authenticated', t);
  end loop; end $$;

create or replace function sarh_private.request_note(p_request uuid, p_author text, p_body text)
returns void language sql security definer set search_path = '' as $$
  insert into public.sarh_request_messages (request_id, author, body) values (p_request, p_author, left(p_body, 3000));
$$;
create or replace function sarh_private.request_json(p_request uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(r) - 'user_id' - 'proof' - 'admin_mail_at' || jsonb_build_object(
    'unread', exists (select 1 from public.sarh_request_messages m where m.request_id = r.id and m.author <> 'user' and m.created_at > r.user_seen_at),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('author', m.author, 'body', m.body, 'at', m.created_at) order by m.id) from public.sarh_request_messages m where m.request_id = r.id), '[]'::jsonb))
  from public.sarh_requests r where r.id = p_request
$$;
create or replace function sarh_private.set_freeze(p_user uuid, p_product text, p_on boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.sarh_licenses set status = case when p_on then 'frozen' else 'active' end
  where user_id = p_user and product_slug = p_product and status = case when p_on then 'active' else 'frozen' end;
  if not found then return false; end if;
  insert into public.sarh_license_events (user_id, product_slug, action, result) values (p_user, p_product, case when p_on then 'freeze' else 'unfreeze' end, case when p_on then 'frozen' else 'granted' end);
  return true;
end $$;
create or replace function sarh_private.clean_email(p_email text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := lower(btrim(coalesce(p_email, '')));
begin
  if char_length(v) > 200 or v !~ '^[^\s@<>"'',;:()\\]+@[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'اكتب بريداً صحيحاً، مثل name@example.com' using errcode = '22023'; end if;
  return v;
end $$;

-- المستخدم الداخل إلى حسابه
create or replace function public.sarh_request_open(p_kind text, p_reason text default 'other', p_product text default null, p_new_email text default null, p_message text default null, p_freeze boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user(); v_id uuid; v_email text; v_new text; v_ent uuid; v_frozen boolean := false; v_text text := btrim(coalesce(p_message, ''));
begin
  if p_kind is null or p_kind not in ('code', 'email', 'question') then raise exception 'نوع الطلب غير معروف.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sarh-request:' || v_user, 0));
  select lower(email) into v_email from auth.users where id = v_user;
  if p_kind = 'code' then
    if p_product is null then raise exception 'اختر النظام.' using errcode = '22023'; end if;
    select e.id into v_ent from public.store_entitlements e where e.user_id = v_user and e.product_slug = p_product and e.status <> 'revoked' order by e.issued_at desc limit 1;
    if v_ent is null and not exists (select 1 from public.sarh_licenses where user_id = v_user and product_slug = p_product and status in ('active', 'frozen')) then
      raise exception 'لا يوجد ترخيص لهذا النظام في حسابك.' using errcode = '22023'; end if;
  elsif p_kind = 'email' then
    v_new := sarh_private.clean_email(p_new_email);
    if v_new = v_email then raise exception 'هذا هو بريدك الحالي.' using errcode = '22023'; end if;
  elsif char_length(v_text) not between 3 and 2000 then raise exception 'اكتب رسالتك في 3 إلى 2000 حرف.' using errcode = '22023'; end if;
  if p_kind <> 'question' then
    select id into v_id from public.sarh_requests where user_id = v_user and kind = p_kind and status in ('new', 'open', 'waiting')
      and (p_kind = 'email' or product_slug = p_product) order by created_at desc limit 1;
  end if;
  if v_id is null then
    if (select count(*) from public.sarh_requests where user_id = v_user and created_at > now() - interval '1 day') >= 10 then
      raise exception 'وصلت منك طلبات كثيرة اليوم. تابع طلباً مفتوحاً أو أعد المحاولة غداً.' using errcode = '22023'; end if;
    insert into public.sarh_requests (user_id, kind, reason, product_slug, entitlement_id, current_email, new_email)
    values (v_user, p_kind, case when p_reason in ('phone_lost', 'email_stolen', 'code_leaked', 'device_changed', 'email_changed', 'buy', 'activation', 'problem', 'business') then p_reason else 'other' end,
      (select slug from public.store_products where slug = p_product), v_ent, v_email, v_new) returning id into v_id;
  elsif p_kind = 'email' then
    update public.sarh_requests set new_email = v_new, status = 'new', updated_at = now() where id = v_id;
    delete from sarh_private.email_changes where request_id = v_id;
    perform sarh_private.request_note(v_id, 'user', 'غيّرت البريد المطلوب إلى ' || v_new);
  end if;
  if p_kind = 'code' and coalesce(p_freeze, false) then
    v_frozen := sarh_private.set_freeze(v_user, p_product, true);
    if v_frozen then
      update public.sarh_requests set frozen = true where id = v_id;
      perform sarh_private.request_note(v_id, 'system', 'جُمّد الترخيص بطلب صاحبه.');
    end if;
  end if;
  if char_length(v_text) > 0 then perform sarh_private.request_note(v_id, 'user', left(v_text, 2000)); update public.sarh_requests set updated_at = now() where id = v_id; end if;
  return sarh_private.request_json(v_id);
end $$;
create or replace function public.sarh_my_requests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user();
begin return coalesce((select jsonb_agg(sarh_private.request_json(r.id) order by r.updated_at desc) from (select id, updated_at from public.sarh_requests where user_id = v_user order by updated_at desc limit 40) r), '[]'::jsonb); end $$;
create or replace function public.sarh_request_reply(p_id uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user(); v_body text := btrim(coalesce(p_body, ''));
begin
  if char_length(v_body) not between 1 and 2000 then raise exception 'اكتب رسالتك في 2000 حرف أو أقل.' using errcode = '22023'; end if;
  perform 1 from public.sarh_requests where id = p_id and user_id = v_user and status not in ('rejected', 'cancelled') for update;
  if not found then raise exception 'هذا الطلب مغلق. افتح طلباً جديداً.' using errcode = '22023'; end if;
  if (select count(*) from public.sarh_request_messages where request_id = p_id and author = 'user' and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'رسائل كثيرة خلال ساعة. انتظر قليلاً.' using errcode = '22023'; end if;
  perform sarh_private.request_note(p_id, 'user', v_body);
  update public.sarh_requests set status = case when status in ('waiting', 'done') then 'open' else status end, updated_at = now(), user_seen_at = now(), admin_mail_at = null where id = p_id;
  return sarh_private.request_json(p_id);
end $$;
create or replace function public.sarh_request_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user(); r public.sarh_requests%rowtype;
begin
  select * into r from public.sarh_requests where id = p_id and user_id = v_user and status in ('new', 'open', 'waiting') for update;
  if not found then raise exception 'لا يمكن إلغاء هذا الطلب.' using errcode = '22023'; end if;
  if r.frozen then perform sarh_private.set_freeze(v_user, r.product_slug, false); end if;
  delete from sarh_private.email_changes where request_id = p_id;
  update public.sarh_requests set status = 'cancelled', frozen = false, updated_at = now() where id = p_id;
  perform sarh_private.request_note(p_id, 'system', 'ألغى صاحب الطلب طلبه.');
  return sarh_private.request_json(p_id);
end $$;
create or replace function public.sarh_requests_seen()
returns void language plpgsql security definer set search_path = '' as $$
begin update public.sarh_requests set user_seen_at = now() where user_id = sarh_private.require_user(); end $$;

-- من فقد بريده ولا يستطيع الدخول. لا نخبره إن كان الحساب موجوداً؛ الأدلة تظهر للإدارة وحدها.
create or replace function public.sarh_recovery_open(p_old_email text, p_new_email text, p_name text, p_order text default null, p_code_tail text default null, p_message text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_old text := sarh_private.clean_email(p_old_email); v_new text := sarh_private.clean_email(p_new_email); v_user uuid; v_ref text; v_id uuid;
  v_name text := left(btrim(coalesce(p_name, '')), 80); v_order text := upper(regexp_replace(coalesce(p_order, ''), '[^A-Za-z0-9]', '', 'g')); v_tail text := upper(regexp_replace(coalesce(p_code_tail, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if v_old = v_new then raise exception 'البريد الجديد هو نفسه القديم.' using errcode = '22023'; end if;
  if char_length(v_name) < 2 then raise exception 'اكتب اسمك.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sarh-recovery', 0));
  if (select count(*) from public.sarh_requests where kind = 'email' and (current_email = v_old or new_email = v_new) and created_at > now() - interval '1 day') >= 3
     or (select count(*) from public.sarh_requests where kind = 'email' and proof ? 'name' and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'وصل طلب لهذا البريد من قبل. انتظر رد الإدارة.' using errcode = '22023'; end if;
  select id into v_user from auth.users where lower(email) = v_old;
  v_tail := right(v_tail, 4);
  insert into public.sarh_requests (kind, reason, user_id, current_email, new_email, proof)
  values ('email', 'email_stolen', null, v_old, v_new, jsonb_build_object('name', v_name, 'order', left(p_order, 60), 'tail', v_tail, 'account_id', v_user,
    'account', v_user is not null,
    'order_ok', (char_length(v_order) >= 12 and exists (select 1 from public.store_orders o where o.user_id = v_user and regexp_replace(o.wayl_reference_id, '[^A-Z0-9]', '', 'g') like v_order || '%'))
      or (char_length(v_order) = 8 and exists (select 1 from public.store_orders o where o.user_id = v_user and upper(left(o.id::text, 8)) = v_order)),
    'tail_ok', char_length(v_tail) = 4 and exists (select 1 from public.store_entitlements e where e.user_id = v_user and upper(right(e.activation_code_preview, 4)) = v_tail)))
  returning id, reference into v_id, v_ref;
  if char_length(btrim(coalesce(p_message, ''))) > 0 then perform sarh_private.request_note(v_id, 'user', left(btrim(p_message), 2000)); end if;
  return jsonb_build_object('reference', v_ref);
end $$;

-- الإدارة
create or replace function public.sarh_admin_requests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform sarh_private.require_platform_admin();
  return coalesce((select jsonb_agg(x.j order by x.updated_at desc) from (
    select r.updated_at, sarh_private.request_json(r.id) || jsonb_build_object('proof', r.proof - 'account_id', 'email', coalesce(u.email, r.current_email), 'user_id', r.user_id,
      'username', (select username from public.profiles where id = r.user_id),
      'license', (select l.status from public.sarh_licenses l where l.user_id = r.user_id and l.product_slug = r.product_slug order by (l.status = 'active') desc limit 1),
      'link_sent', exists (select 1 from sarh_private.email_changes c where c.request_id = r.id and c.used_at is null and c.expires_at > now())) as j
    from public.sarh_requests r left join auth.users u on u.id = r.user_id order by r.updated_at desc limit 300) x), '[]'::jsonb);
end $$;
create or replace function public.sarh_admin_request_reply(p_id uuid, p_body text, p_status text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); r public.sarh_requests%rowtype; v_body text := btrim(coalesce(p_body, ''));
begin
  if p_status is not null and p_status not in ('open', 'waiting', 'done', 'rejected') then raise exception 'حالة غير صالحة.' using errcode = '22023'; end if;
  select * into r from public.sarh_requests where id = p_id for update;
  if not found then raise exception 'الطلب غير موجود.' using errcode = '22023'; end if;
  if char_length(v_body) > 0 then perform sarh_private.request_note(p_id, 'admin', left(v_body, 2000)); end if;
  if p_status in ('rejected', 'done') and r.frozen then
    perform sarh_private.set_freeze(r.user_id, r.product_slug, false);
    perform sarh_private.request_note(p_id, 'system', 'عاد الترخيص للعمل.');
  end if;
  if p_status = 'rejected' then delete from sarh_private.email_changes where request_id = p_id; end if;
  update public.sarh_requests set status = coalesce(p_status, case when status = 'new' then 'open' else status end), frozen = frozen and coalesce(p_status, '') not in ('rejected', 'done'), updated_at = now() where id = p_id;
  if p_status in ('done', 'rejected') then insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, 'request_' || p_status, 'request', r.reference, jsonb_build_object('kind', r.kind)); end if;
  return sarh_private.request_json(p_id);
end $$;
create or replace function public.sarh_admin_freeze(p_email text, p_product text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); v_user uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null or not sarh_private.set_freeze(v_user, p_product, p_on) then raise exception 'لا يوجد ترخيص بهذه الحالة.' using errcode = '22023'; end if;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id) values (v_actor, case when p_on then 'license_freeze' else 'license_unfreeze' end, 'license', p_product);
  return jsonb_build_object('frozen', p_on);
end $$;
create or replace function public.sarh_admin_customer(p_email text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid;
begin
  perform sarh_private.require_platform_admin();
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  return jsonb_build_object('user_id', v_user,
    'licenses', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'product_slug', l.product_slug, 'kind', l.kind, 'status', l.status, 'issued_at', l.issued_at) order by l.issued_at desc) from public.sarh_licenses l where l.user_id = v_user), '[]'::jsonb),
    'codes', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'product_slug', e.product_slug, 'status', e.status, 'preview', e.activation_code_preview, 'issued_at', e.issued_at,
      'mail', (select q.status from public.store_activation_email_outbox q where q.entitlement_id = e.id)) order by e.issued_at desc) from public.store_entitlements e where e.user_id = v_user), '[]'::jsonb),
    'last_active', (select max(created_at) from public.sarh_license_events where user_id = v_user));
end $$;

-- ===========================================================================
-- 3) ما ينفذه الخادم وحده بعد التحقق من هوية المدير (وظيفة sarh-support)
-- ===========================================================================
create or replace function sarh_private.require_service() returns void language plpgsql stable set search_path = '' as $$
begin if coalesce(auth.role(), '') <> 'service_role' then raise exception 'غير مصرح.' using errcode = '42501'; end if; end $$;

-- يلغي الكود القديم ويضع مكانه الجديد، ويفصل حساب التطبيق على الجهاز القديم.
create or replace function public.sarh_support_replace_code(p_actor uuid, p_request uuid, p_entitlement uuid, p_hash text, p_ciphertext text, p_iv text, p_preview text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.sarh_requests%rowtype; e public.store_entitlements%rowtype; v_user uuid; v_product text; v_mode text := 'code';
begin
  perform sarh_private.require_service();
  if p_request is not null then
    select * into r from public.sarh_requests where id = p_request and kind = 'code' and status in ('new', 'open', 'waiting') for update;
    if not found then raise exception 'هذا الطلب مغلق أو ليس طلب كود.' using errcode = '22023'; end if;
    v_user := r.user_id; v_product := r.product_slug;
  end if;
  select * into e from public.store_entitlements where id = coalesce(r.entitlement_id, p_entitlement) for update;
  if found then
    if e.status = 'revoked' or not exists (select 1 from public.store_orders o where o.id = e.order_id and o.status in ('paid', 'partially_refunded')) then raise exception 'طلب الشراء مسترجع أو ملغي، فلا يُصدر له كود.' using errcode = '22023'; end if;
    if p_hash !~ '^[0-9a-f]{64}$' or coalesce(p_ciphertext, '') = '' or coalesce(p_iv, '') = '' then raise exception 'بيانات الكود ناقصة.' using errcode = '22023'; end if;
    v_user := e.user_id; v_product := e.product_slug;
    insert into sarh_private.retired_codes (code_hash, entitlement_id) values (e.activation_code_hash, e.id) on conflict do nothing;
    update public.sarh_licenses set status = 'revoked', revoked_at = now() where source_key = 'paid:' || e.id and status <> 'revoked';
    update public.store_entitlements set activation_code_hash = p_hash, activation_code_ciphertext = p_ciphertext, activation_code_iv = p_iv, activation_code_preview = p_preview,
      status = 'issued', issued_at = now(), activated_at = null where id = e.id;
    insert into public.store_activation_email_outbox (entitlement_id) values (e.id)
      on conflict (entitlement_id) do update set status = 'pending', next_attempt_at = now(), lease_id = null, lease_expires_at = null, last_error = null;
  else
    -- ترخيص من كود هدية: لا كود محفوظ له. نعيده للعمل بعد فصل الجهاز القديم، ونعطّل الكود الذي استُخدم مرة واحدة.
    if v_user is null or v_product is null then raise exception 'لا يوجد ترخيص لاستبداله.' using errcode = '22023'; end if;
    v_mode := 'device';
    update sarh_private.gift_codes g set disabled = true where g.max_uses = 1 and exists (select 1 from public.sarh_licenses l where l.user_id = v_user and l.product_slug = v_product and l.source_key like 'gift:' || g.id || ':%');
    update public.sarh_licenses set status = 'active' where user_id = v_user and product_slug = v_product and status = 'frozen';
  end if;
  delete from public.sarh_account_links where user_id = v_user and product_slug = v_product;
  insert into public.sarh_license_events (user_id, product_slug, action, result) values (v_user, v_product, 'code_replaced', 'replaced');
  if p_request is not null then
    update public.sarh_requests set status = 'done', frozen = false, updated_at = now() where id = p_request;
    perform sarh_private.request_note(p_request, 'system', case v_mode when 'code' then 'أُلغي الكود القديم وصدر كود جديد. تجده في مشترياتك وفي بريدك.' else 'فُصل الجهاز القديم وعاد ترخيصك للعمل. ادخل من جهازك الجديد.' end);
  end if;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (p_actor, 'code_replaced', 'license', v_product, jsonb_build_object('request', r.reference, 'mode', v_mode));
  return jsonb_build_object('mode', v_mode, 'user_id', v_user, 'product_slug', v_product, 'entitlement_id', e.id);
end $$;

create or replace function public.sarh_support_approve_email(p_actor uuid, p_request uuid, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.sarh_requests%rowtype; v_user uuid;
begin
  perform sarh_private.require_service();
  select * into r from public.sarh_requests where id = p_request and kind = 'email' and status in ('new', 'open', 'waiting') for update;
  if not found then raise exception 'هذا الطلب مغلق أو ليس طلب تغيير بريد.' using errcode = '22023'; end if;
  v_user := coalesce(r.user_id, (select id from auth.users where lower(email) = r.current_email));
  if v_user is null then raise exception 'لا يوجد حساب بالبريد القديم.' using errcode = '22023'; end if;
  if exists (select 1 from auth.users where lower(email) = r.new_email and id <> v_user) then raise exception 'البريد الجديد مستخدم في حساب آخر.' using errcode = '22023'; end if;
  if exists (select 1 from public.store_admins where user_id = v_user) and v_user <> p_actor then raise exception 'بريد حساب الإدارة لا يُغيّر من هنا.' using errcode = '42501'; end if;
  insert into sarh_private.email_changes (request_id, token_hash, expires_at, approved_by) values (p_request, p_token_hash, now() + interval '24 hours', p_actor)
    on conflict (request_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at, used_at = null, approved_by = excluded.approved_by;
  update public.sarh_requests set status = 'waiting', updated_at = now() where id = p_request;
  perform sarh_private.request_note(p_request, 'system', 'وافقت الإدارة. أرسلنا رابط التثبيت إلى البريد الجديد، ويعمل 24 ساعة.');
  insert into public.platform_audit_log (actor, action, entity_type, entity_id) values (p_actor, 'email_change_approved', 'request', r.reference);
  return jsonb_build_object('new_email', r.new_email, 'old_email', r.current_email, 'reference', r.reference);
end $$;
-- خطوتان: التحقق من الرابط، ثم التثبيت بعد أن يغيّر الخادم البريد في نظام الدخول.
create or replace function public.sarh_support_email_token(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform sarh_private.require_service();
  select jsonb_build_object('request_id', r.id, 'user_id', coalesce(r.user_id, (select id from auth.users where lower(email) = r.current_email)), 'new_email', r.new_email, 'old_email', r.current_email) into v
  from sarh_private.email_changes c join public.sarh_requests r on r.id = c.request_id
  where c.token_hash = p_token_hash and c.used_at is null and c.expires_at > now() and r.status = 'waiting';
  return v;
end $$;
create or replace function public.sarh_support_email_done(p_request uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform sarh_private.require_service();
  update sarh_private.email_changes set used_at = now() where request_id = p_request and used_at is null;
  if not found then raise exception 'استُخدم هذا الرابط من قبل.' using errcode = '22023'; end if;
  update public.sarh_requests set status = 'done', user_id = coalesce(user_id, p_user), updated_at = now() where id = p_request;
  perform sarh_private.request_note(p_request, 'system', 'تثبّت البريد الجديد، وخرج الحساب من كل الأجهزة.');
  -- الدخول القديم بـGoogle والجلسات المفتوحة على الجهاز المسروق
  delete from auth.identities where user_id = p_user and provider <> 'email';
  delete from auth.sessions where user_id = p_user;
end $$;
create or replace function public.sarh_support_mail_info(p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform sarh_private.require_service();
  select sarh_private.request_json(r.id) || jsonb_build_object('user_id', r.user_id, 'email', coalesce(u.email, r.new_email), 'product_name', (select name from public.platform_products where slug = r.product_slug)) into v
  from public.sarh_requests r left join auth.users u on u.id = r.user_id where r.id = p_request;
  return v;
end $$;
-- إشعار واحد للإدارة لكل رسالة جديدة من العميل
create or replace function public.sarh_support_claim_notice(p_request uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform sarh_private.require_service();
  update public.sarh_requests set admin_mail_at = now() where id = p_request and admin_mail_at is null;
  return found;
end $$;
create or replace function public.sarh_support_products(p_slugs text[])
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform sarh_private.require_service();
  return coalesce((select jsonb_object_agg(slug, jsonb_build_object('name', name, 'accent', accent, 'app_url', app_url, 'kind', kind, 'tagline', tagline)) from public.platform_products where slug = any (p_slugs)), '{}'::jsonb); end $$;
create or replace function public.sarh_support_was_replaced(p_entitlement uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin perform sarh_private.require_service(); return exists (select 1 from sarh_private.retired_codes where entitlement_id = p_entitlement); end $$;
create or replace function public.sarh_support_user_by_email(p_email text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin perform sarh_private.require_service(); return (select id from auth.users where lower(email) = lower(btrim(p_email))); end $$;
create or replace function public.sarh_support_log(p_actor uuid, p_action text, p_entity text, p_detail jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin perform sarh_private.require_service(); insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (p_actor, p_action, 'store', p_entity, p_detail); end $$;

-- الكود الملغى: رسالة واضحة بدل «غير صحيح»
create or replace function public.sarh_code_retired(p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user();
begin
  update sarh_private.retired_codes set tries = tries + 1 where code_hash = encode(extensions.digest(regexp_replace(upper(btrim(left(coalesce(p_code, ''), 256))), '[^A-Z0-9]', '', 'g'), 'sha256'), 'hex');
  return found;
end $$;

-- ===========================================================================
-- 4) السياسات: تُكتب مرة هنا، وتظهر في صَرح وفي التطبيق نفسه
-- ===========================================================================
create table if not exists public.sarh_policies (
  product_slug text not null references public.store_products (slug),
  kind text not null check (kind in ('privacy', 'terms')),
  body text not null check (char_length(body) between 20 and 12000),
  change_note text not null default '' check (char_length(change_note) <= 300),
  version integer not null default 1, published boolean not null default true,
  updated_at timestamptz not null default now(), updated_by uuid,
  primary key (product_slug, kind)
);
create table if not exists public.sarh_policy_history (
  id bigint generated always as identity primary key, product_slug text not null, kind text not null, version integer not null, body text not null, change_note text not null, saved_at timestamptz not null default now()
);
alter table public.sarh_policies enable row level security; alter table public.sarh_policy_history enable row level security;
revoke all on public.sarh_policies, public.sarh_policy_history from public, anon, authenticated;
create or replace function public.get_policies(p_product text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('product_slug', p.product_slug, 'name', pp.name, 'kind', p.kind, 'body', p.body, 'change_note', p.change_note, 'version', p.version, 'updated_at', p.updated_at) order by pp.sort_order, p.kind), '[]'::jsonb)
  from public.sarh_policies p join public.platform_products pp on pp.slug = p.product_slug
  where p.published and pp.active and pp.status <> 'draft' and (p_product is null or p.product_slug = p_product)
$$;
create or replace function public.sarh_admin_policies()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform sarh_private.require_platform_admin(); return coalesce((select jsonb_agg(to_jsonb(p) - 'updated_by' order by p.product_slug, p.kind) from public.sarh_policies p), '[]'::jsonb); end $$;
create or replace function public.sarh_admin_save_policy(p_product text, p_kind text, p_body text, p_note text default '', p_published boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); v_body text := btrim(coalesce(p_body, '')); v public.sarh_policies%rowtype;
begin
  if p_kind is null or p_kind not in ('privacy', 'terms') or not exists (select 1 from public.platform_products where slug = p_product and slug <> 'bundle') then raise exception 'اختر النظام ونوع السياسة.' using errcode = '22023'; end if;
  if char_length(v_body) not between 20 and 12000 then raise exception 'اكتب النص في 20 إلى 12000 حرف.' using errcode = '22023'; end if;
  select * into v from public.sarh_policies where product_slug = p_product and kind = p_kind for update;
  if found and v.body <> v_body then insert into public.sarh_policy_history (product_slug, kind, version, body, change_note) values (v.product_slug, v.kind, v.version, v.body, v.change_note); end if;
  insert into public.sarh_policies as t (product_slug, kind, body, change_note, published, updated_by) values (p_product, p_kind, v_body, left(btrim(coalesce(p_note, '')), 300), coalesce(p_published, true), v_actor)
  on conflict (product_slug, kind) do update set body = excluded.body, change_note = case when t.body <> excluded.body then excluded.change_note else t.change_note end, published = excluded.published, updated_by = excluded.updated_by,
    version = t.version + (t.body <> excluded.body)::int, updated_at = case when t.body <> excluded.body then now() else t.updated_at end
  returning * into v;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, 'policy_saved', 'policy', p_product || ':' || p_kind, jsonb_build_object('version', v.version));
  return to_jsonb(v) - 'updated_by';
end $$;

-- نصوص البداية، مأخوذة مما هو مكتوب في صفحات الأنظمة. تُعدّل من لوحة الإدارة.
insert into public.sarh_policies (product_slug, kind, body)
select v.slug, v.kind, v.body from (values
  ('khizana', 'privacy', E'تسجّل حركاتك بنفسك، ولا تطلب خِزانة أي بيانات مصرفية ولا تتصل بحسابك البنكي.\n\nتُحفظ مصروفاتك وديونك وأهدافك على جهازك. وإن دخلت بحساب وفعّلت المزامنة، تُحفظ نسخة في حسابك لتصل إليها من أجهزتك.\n\nتستطيع أخذ نسخة احتياطية من الإعدادات واستعادتها متى شئت.'),
  ('khizana', 'terms', E'خِزانة أداة لتنظيم مالك، ولا تقدم نصيحة استثمارية.\n\nحساب الزكاة مبني على الأرقام التي تدخلها وليس فتوى. راجع أهل العلم في حالتك الخاصة.\n\nخذ نسخة احتياطية بين حين وآخر، فقد لا نستطيع استعادة ما حُذف من جهازك.'),
  ('dhura', 'privacy', E'يعمل ذُرى بلا حساب، ويحفظ تقدمك على جهازك.\n\nحذف بيانات المتصفح أو التطبيق يحذف التقدم المحفوظ معه.'),
  ('dhura', 'terms', E'محتوى ذُرى للتعلم والمراجعة، ولا يغني عن سؤال أهل العلم.\n\nالترخيص لحسابك وحدك، ولا يُباع كوده ولا يُشارك.'),
  ('mihwer', 'privacy', E'النسخة المتصلة تطلب حساباً لتحفظ مهامك وعاداتك وملاحظاتك وتصل إليها من أجهزتك.\n\nلا تظهر مهامك ولا ملاحظاتك في لوحة إدارة صَرح.'),
  ('mihwer', 'terms', E'مِحوَر أداة لتنظيم يومك. راجع مواعيدك المهمة بنفسك ولا تعتمد على التذكير وحده.\n\nالترخيص لحسابك وحدك، ولا يُباع كوده ولا يُشارك.'),
  ('myschool', 'privacy', E'يستخدم كُرّاس المعلم والطالب وولي الأمر. يرى كل واحد ما يخص دوره.\n\nأدخل من بيانات الطلاب ما تحتاجه للدرجات والمتابعة فقط، وبموافقة المدرسة أو ولي الأمر.\n\nلا تظهر درجات الطلاب في لوحة إدارة صَرح.'),
  ('myschool', 'terms', E'المعلم مسؤول عن صحة الدرجات التي يدخلها. الكشف الرسمي هو ما تعتمده المدرسة.\n\nالشرح والأسئلة للمراجعة، والمرجع هو الكتاب المقرر.'),
  ('rukhba', 'privacy', E'ما تسجله عن ركبتك من ألم وتمارين بيانات صحية تخصك. لا تظهر في لوحة إدارة صَرح ولا نشاركها مع أحد.\n\nالتقارير التي تصدّرها تبقى عندك، وأنت من يقرر مع من تشاركها.'),
  ('rukhba', 'terms', E'محتوى رُكبة تعليمي، ولا يغني عن فحص مختص.\n\nأوقف التمرين وراجع طبيباً أو معالجاً إن زاد الألم أو ظهر تورم أو عدم ثبات.')
) as v(slug, kind, body) where exists (select 1 from public.store_products s where s.slug = v.slug) and exists (select 1 from public.platform_products s where s.slug = v.slug)
on conflict do nothing;

-- ===========================================================================
-- 5) الصلاحيات
-- ===========================================================================
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text as sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'sarh_private' or (n.nspname = 'public' and (p.proname like 'sarh\_support\_%' or p.proname like 'sarh\_request%' or p.proname in ('sarh_my_requests', 'sarh_recovery_open', 'sarh_code_retired', 'get_policies',
      'sarh_admin_requests', 'sarh_admin_request_reply', 'sarh_admin_freeze', 'sarh_admin_customer', 'sarh_admin_policies', 'sarh_admin_save_policy'))) loop
    if f.proname = 'sarh_request_owner' then continue; end if;
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'sarh_private' then continue;
    elsif f.proname like 'sarh\_support\_%' then execute format('grant execute on function %s to service_role', f.sig);
    elsif f.proname in ('sarh_recovery_open', 'get_policies') then execute format('grant execute on function %s to anon, authenticated, service_role', f.sig);
    else execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop; end $$;
commit;
