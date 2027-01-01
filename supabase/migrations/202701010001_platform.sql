-- صَرح 2027-01-01: تفعيل يصل إلى التطبيق نفسه، وحذف الحساب بموافقة الإدارة، وطلب المميزات، والتقييمات، والإحصاءات الكاملة.
-- إضافة فقط: لا يُحذف سجل ولا يتغير رقم سابق.
begin;

-- ============ 0. الجداول ============
create table if not exists sarh_private.suspended (user_id uuid primary key references auth.users(id) on delete cascade, reason text not null default '', actor uuid, at timestamptz not null default now());
-- أثر بلا هوية: يحفظ الأعداد التاريخية ولا يحفظ صاحبها
create table if not exists sarh_private.deleted_accounts (id uuid primary key default gen_random_uuid(), joined_at timestamptz, deleted_at timestamptz not null default now(), products text[] not null default '{}', paid_iqd bigint not null default 0, buyer boolean not null default false, kept_orders integer not null default 0, reference text);
alter table sarh_private.suspended enable row level security; alter table sarh_private.deleted_accounts enable row level security;
revoke all on sarh_private.suspended, sarh_private.deleted_accounts from public, anon, authenticated;

-- مستخدمو التطبيقات كما يعرّفهم خادم كل تطبيق (يتحقق صَرح من جلسة التطبيق قبل أي كتابة هنا)
create table if not exists sarh_private.app_users (
  product_slug text not null references public.store_products(slug), subject uuid not null, email text not null, name text not null default '',
  joined_at timestamptz, first_seen timestamptz not null default now(), last_seen timestamptz not null default now(), seconds bigint not null default 0,
  trial_start timestamptz, trial_end timestamptz, plan text not null default '', kind text, os text, browser text, primary key (product_slug, subject));
create index if not exists app_users_email on sarh_private.app_users(email); create index if not exists app_users_seen on sarh_private.app_users(last_seen desc);
create table if not exists sarh_private.app_user_daily (product_slug text not null, subject uuid not null, day date not null, seconds integer not null default 0, primary key (product_slug, subject, day));
create table if not exists sarh_private.app_admins (product_slug text not null references public.store_products(slug), email text not null, granted_by uuid, granted_at timestamptz not null default now(), primary key (product_slug, email));
create table if not exists sarh_private.points (id bigint generated always as identity primary key, email text not null, product_slug text, amount integer not null check (amount between -10000 and 10000), reason text not null default '', source text, source_id text, actor uuid, at timestamptz not null default now(), unique (source, source_id));
create index if not exists points_email on sarh_private.points(email);
create table if not exists public.sarh_feedback (
  id uuid primary key default gen_random_uuid(), reference text not null unique default 'F-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 7)), product_slug text not null references public.store_products(slug),
  kind text not null check (kind in ('problem', 'idea', 'review')), rating smallint check (rating between 1 and 5), target jsonb not null default '{}'::jsonb, email text not null, name text not null default '', user_id uuid references auth.users(id) on delete set null, subject uuid, title text not null, fields jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new', 'accepted', 'quoted', 'agreed', 'building', 'done', 'declined')), cost_once integer not null default 0, cost_month integer not null default 0, pay text not null default '', reply text not null default '', device text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), seen_at timestamptz);
create index if not exists sarh_feedback_email on public.sarh_feedback(email, created_at desc);
alter table sarh_private.app_users enable row level security; alter table sarh_private.app_user_daily enable row level security; alter table sarh_private.app_admins enable row level security; alter table sarh_private.points enable row level security; alter table public.sarh_feedback enable row level security;
revoke all on sarh_private.app_users, sarh_private.app_user_daily, sarh_private.app_admins, sarh_private.points, public.sarh_feedback from public, anon, authenticated;
alter table sarh_private.gift_codes add column if not exists hidden boolean not null default false, add column if not exists for_email text;

-- ============ 1. الأكواد ============
create table if not exists sarh_private.app_activations (
  product_slug text not null references public.store_products(slug),
  subject uuid not null,
  email text,
  code_id uuid references sarh_private.gift_codes(id),
  entitlement_id uuid references public.store_entitlements(id),
  source text not null default 'code' check (source in ('code', 'account', 'admin')),
  granted_by uuid,
  stopped_at timestamptz,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (product_slug, subject)
);
create index if not exists app_activations_code on sarh_private.app_activations(code_id);
create index if not exists app_activations_ent on sarh_private.app_activations(entitlement_id);
alter table sarh_private.app_activations enable row level security;
revoke all on sarh_private.app_activations from public, anon, authenticated;

-- أرقام عربية، أو فراغات، أو رسالة كاملة ملصقة، أو كود بلا «SARH» في أوله: كلها تؤدي إلى الكود نفسه.
create or replace function sarh_private.code_hash(p_code text) returns text language plpgsql immutable set search_path = '' as $$
declare v text := upper(translate(left(coalesce(p_code, ''), 256), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')); m text;
begin
  m := substring(v from 'SARH[^A-Z0-9]*(?:[A-Z0-9][^A-Z0-9]*){16}');
  v := regexp_replace(coalesce(m, v), '[^A-Z0-9]', '', 'g');
  if length(v) = 16 and left(v, 4) <> 'SARH' then v := 'SARH' || v; end if;
  return encode(extensions.digest(v, 'sha256'), 'hex');
end $$;
create or replace function sarh_private.parts(p_slug text) returns text[] language sql stable set search_path = '' as $$
  select case when p_slug = 'bundle' then array['khizana', 'dhura', 'mihwer', 'myschool'] else array[p_slug] end $$;

create or replace function public.sarh_redeem_license(p_code text, p_product text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  principal uuid := sarh_private.require_user(); h text := sarh_private.code_hash(p_code); gift sarh_private.gift_codes%rowtype; ent public.store_entitlements%rowtype;
  paid jsonb; attempt_id bigint; v_grants text[]; v_need text[]; g text;
  fail constant jsonb := jsonb_build_object('valid', false);
begin
  if p_product is not null and not exists (select 1 from public.store_products where slug = p_product) then
    raise exception 'unsupported_product' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sarh-redeem:' || principal, 0));
  if (select count(*) from public.sarh_license_events where user_id = principal and action = 'redeem' and result = 'rejected'
      and created_at > now() - interval '15 minutes') >= 5 then
    insert into public.sarh_license_events (user_id, product_slug, action, result) values (principal, p_product, 'redeem_throttled', 'rejected');
    return fail || jsonb_build_object('why', 'wait', 'message', 'محاولات كثيرة؛ انتظر 15 دقيقة.');
  end if;
  insert into public.sarh_license_events (user_id, product_slug, action, result) values (principal, p_product, 'redeem', 'rejected') returning id into attempt_id;
  select * into gift from sarh_private.gift_codes where code_hash = h for update;
  if found then
    v_grants := sarh_private.parts(gift.product_slug);
    select coalesce(array_agg(x), '{}') into v_need from unnest(v_grants) x
      where not exists (select 1 from public.sarh_licenses l where l.user_id = principal and l.product_slug = x and l.status = 'active');
    if gift.disabled then return fail || jsonb_build_object('why', 'disabled', 'message', 'هذا الكود أوقفته الإدارة. اكتب لنا لنصدر لك بديلاً.'); end if;
    if p_product is not null and p_product <> all(v_grants) then return fail || jsonb_build_object('why', 'other', 'message', 'هذا الكود لنظام آخر.'); end if;
    -- يملك ما يفتحه الكود: لا نستهلك الكود ولا نكرر الترخيص
    if cardinality(v_need) = 0 then
      update public.sarh_license_events set action = 'redeem_owned', result = 'granted', product_slug = gift.product_slug where id = attempt_id;
      return jsonb_build_object('valid', true, 'already', true, 'product_slug', gift.product_slug, 'granted', to_jsonb(v_grants), 'access', sarh_private.access_state(principal, coalesce(p_product, v_grants[1])));
    end if;
    if exists (select 1 from sarh_private.gift_redemptions where code_id = gift.id and user_id = principal) then
      return fail || jsonb_build_object('why', 'used', 'message', 'استعملت هذا الكود من قبل، وترخيصه متوقف الآن. اكتب لنا من حسابك.'); end if;
    if gift.expires_at is not null and gift.expires_at <= clock_timestamp() then return fail || jsonb_build_object('why', 'expired', 'message', 'انتهت مدة هذا الكود.'); end if;
    if gift.use_count >= gift.max_uses then return fail || jsonb_build_object('why', 'used', 'message', 'استُعمل هذا الكود من قبل.'); end if;
    insert into sarh_private.gift_redemptions (code_id, user_id) values (gift.id, principal);
    update sarh_private.gift_codes set use_count = use_count + 1 where id = gift.id;
    foreach g in array v_need loop
      insert into public.sarh_licenses (user_id, product_slug, kind, source_key)
      values (principal, g, case when gift.kind = 'sale' then 'paid' else 'gift' end, 'gift:' || gift.id || ':' || principal || case when gift.product_slug = 'bundle' then ':' || g else '' end);
    end loop;
    update public.sarh_license_events set result = 'granted', product_slug = gift.product_slug where id = attempt_id;
    return jsonb_build_object('valid', true, 'product_slug', gift.product_slug, 'granted', to_jsonb(v_grants), 'access', sarh_private.access_state(principal, coalesce(p_product, v_grants[1])));
  end if;
  select * into ent from public.store_entitlements where activation_code_hash = h;
  if not found then return fail || jsonb_build_object('why', 'bad', 'message', 'لا يوجد كود بهذه الأحرف. انسخه كما وصلك والصقه كاملاً.'); end if;
  if p_product is not null and p_product <> ent.product_slug then return fail || jsonb_build_object('why', 'other', 'message', 'هذا الكود لنظام آخر.'); end if;
  if ent.user_id <> principal then return fail || jsonb_build_object('why', 'account', 'message', 'اشتُري هذا الكود بحساب آخر. ادخل بالبريد الذي اشتريت به.'); end if;
  if ent.status = 'revoked' then return fail || jsonb_build_object('why', 'disabled', 'message', 'أُلغي هذا الكود.'); end if;
  paid := public.redeem_store_activation_code(regexp_replace(upper(translate(coalesce(p_code, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789')), '[^A-Z0-9]', '', 'g'), ent.product_slug);
  if paid ->> 'valid' = 'true' then
    update public.sarh_license_events set result = 'granted', product_slug = ent.product_slug where id = attempt_id;
    return jsonb_build_object('valid', true, 'already', ent.status = 'activated', 'product_slug', ent.product_slug, 'granted', jsonb_build_array(ent.product_slug), 'access', sarh_private.access_state(principal, ent.product_slug));
  end if;
  return fail || jsonb_build_object('why', 'bad', 'message', coalesce(paid ->> 'message', 'تعذّر التفعيل.'));
end $$;

-- التفعيل من داخل التطبيق: قاعدة التطبيق تسأل صَرح عن الكود. الكود نفسه هو الإثبات (80 بت)، ولكل استعمال حساب واحد في التطبيق.
create or replace function public.sarh_app_activate(p_code text, p_product text, p_subject uuid, p_email text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare h text := sarh_private.code_hash(p_code); gift sarh_private.gift_codes%rowtype; ent public.store_entitlements%rowtype; prior sarh_private.app_activations%rowtype;
  v_mail text := nullif(lower(btrim(left(coalesce(p_email, ''), 160))), ''); v_user uuid; v_take uuid; v_new boolean := false; g text;
  ok constant jsonb := jsonb_build_object('ok', true, 'licence', 'lifetime');
begin
  if p_subject is null or p_product is null or p_code is null then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  perform pg_advisory_xact_lock(hashtextextended('sarh-app:' || h, 0));
  select * into gift from sarh_private.gift_codes where code_hash = h for update;
  if not found then
    select * into ent from public.store_entitlements where activation_code_hash = h for update;
    if not found then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  end if;
  select * into prior from sarh_private.app_activations where product_slug = p_product and subject = p_subject;
  if ent.id is not null then
    if ent.product_slug <> p_product then return jsonb_build_object('ok', false, 'why', 'other'); end if;
    if ent.status = 'revoked' or not exists (select 1 from public.store_orders where id = ent.order_id and status in ('paid', 'partially_refunded')) then return jsonb_build_object('ok', false, 'why', 'disabled'); end if;
    if prior.entitlement_id = ent.id then return ok; end if;
    if exists (select 1 from sarh_private.app_activations where entitlement_id = ent.id) then return jsonb_build_object('ok', false, 'why', 'used'); end if;
    insert into sarh_private.app_activations (product_slug, subject, email, entitlement_id, user_id) values (p_product, p_subject, v_mail, ent.id, ent.user_id)
      on conflict (product_slug, subject) do update set entitlement_id = excluded.entitlement_id, code_id = null, user_id = excluded.user_id, email = excluded.email;
    update public.store_entitlements set status = 'activated', activated_at = coalesce(activated_at, now()) where id = ent.id and status = 'issued';
    insert into public.sarh_license_events (user_id, product_slug, action, result) values (ent.user_id, p_product, 'redeem_app', 'granted');
    return ok;
  end if;
  if p_product <> all(sarh_private.parts(gift.product_slug)) then return jsonb_build_object('ok', false, 'why', 'other'); end if;
  if gift.disabled then return jsonb_build_object('ok', false, 'why', 'disabled'); end if;
  if prior.code_id = gift.id then return ok; end if;
  select id into v_user from auth.users where lower(email) = v_mail and email_confirmed_at is not null;
  -- فعّله في صَرح بالبريد نفسه، أو فتح به نظاماً آخر من الباقة: استعماله محسوب من قبل
  select r.user_id into v_take from sarh_private.gift_redemptions r where r.code_id = gift.id and r.user_id = v_user
    and not exists (select 1 from sarh_private.app_activations a where a.code_id = gift.id and a.product_slug = p_product and a.user_id = r.user_id);
  if v_take is null and v_mail is not null and exists (select 1 from sarh_private.app_activations a where a.code_id = gift.id and a.email = v_mail and a.product_slug <> p_product)
     and not exists (select 1 from sarh_private.app_activations a where a.code_id = gift.id and a.email = v_mail and a.product_slug = p_product) then v_take := v_user;
  elsif v_take is null then
    if gift.use_count < gift.max_uses then
      if gift.expires_at is not null and gift.expires_at <= clock_timestamp() then return jsonb_build_object('ok', false, 'why', 'expired'); end if;
      v_new := true; v_take := v_user;
    else
      -- فُعّل في صَرح ببريد آخر، ولم يُفتح به هذا النظام بعد
      select r.user_id into v_take from sarh_private.gift_redemptions r where r.code_id = gift.id
        and not exists (select 1 from sarh_private.app_activations a where a.code_id = gift.id and a.product_slug = p_product and a.user_id = r.user_id) order by r.redeemed_at limit 1;
      if v_take is null then return jsonb_build_object('ok', false, 'why', 'used'); end if;
    end if;
  end if;
  insert into sarh_private.app_activations (product_slug, subject, email, code_id, user_id) values (p_product, p_subject, v_mail, gift.id, v_take)
    on conflict (product_slug, subject) do update set code_id = excluded.code_id, entitlement_id = null, user_id = excluded.user_id, email = excluded.email;
  if v_new then
    update sarh_private.gift_codes set use_count = use_count + 1 where id = gift.id;
    if v_user is not null then
      insert into sarh_private.gift_redemptions (code_id, user_id) values (gift.id, v_user) on conflict do nothing;
      foreach g in array sarh_private.parts(gift.product_slug) loop
        insert into public.sarh_licenses (user_id, product_slug, kind, source_key)
        select v_user, g, case when gift.kind = 'sale' then 'paid' else 'gift' end, 'gift:' || gift.id || ':' || v_user || case when gift.product_slug = 'bundle' then ':' || g else '' end
        where not exists (select 1 from public.sarh_licenses l where l.user_id = v_user and l.product_slug = g and l.status = 'active') on conflict (source_key) do nothing;
      end loop;
    end if;
  end if;
  if v_take is not null then insert into public.sarh_license_events (user_id, product_slug, action, result) values (v_take, p_product, 'redeem_app', 'granted'); end if;
  return ok;
end $$;
-- هل ما زال التفعيل قائماً؟ تسأله قاعدة التطبيق بنفسها، فلا يستطيع المتصفح تزويره.
create or replace function sarh_private.app_live(p_product text, p_subject uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select case when a.stopped_at is not null or coalesce(g.disabled, false) or e.status = 'revoked' or exists (select 1 from sarh_private.suspended s where s.user_id = a.user_id)
      or (a.source = 'account' and not exists (select 1 from public.sarh_licenses l where l.user_id = a.user_id and l.product_slug = p_product and l.status = 'active')) then 'revoked' else 'active' end
    from sarh_private.app_activations a left join sarh_private.gift_codes g on g.id = a.code_id left join public.store_entitlements e on e.id = a.entitlement_id
    where a.product_slug = p_product and a.subject = p_subject), 'none') $$;
create or replace function public.sarh_app_status(p_product text, p_subject uuid) returns jsonb language sql stable security definer set search_path = '' as $$ select jsonb_build_object('status', sarh_private.app_live(p_product, p_subject)) $$;

-- ============ 2. إيقاف الحساب وحذفه ============
create or replace function sarh_private.require_user() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare principal uuid := auth.uid();
begin
  if principal is null then raise exception 'unauthenticated' using errcode='42501'; end if;
  if exists (select 1 from sarh_private.suspended where user_id = principal) then raise exception 'هذا الحساب موقوف. اكتب لنا من صفحة التواصل.' using errcode = '42501'; end if;
  return principal;
end $$;

create or replace function public.sarh_admin_suspend(p_email text, p_on boolean, p_reason text default '') returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); v_user uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null then raise exception 'لا يوجد حساب بهذا البريد.' using errcode = '22023'; end if;
  if v_user = v_actor or sarh_private.is_owner(v_user) then raise exception 'حساب المالك لا يوقف ولا يحذف.' using errcode = '42501'; end if;
  if p_on then insert into sarh_private.suspended (user_id, reason, actor) values (v_user, left(btrim(coalesce(p_reason, '')), 300), v_actor) on conflict (user_id) do update set reason = excluded.reason;
  else delete from sarh_private.suspended where user_id = v_user; end if;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, case when p_on then 'account_suspended' else 'account_restored' end, 'account', v_user::text, jsonb_build_object('reason', left(coalesce(p_reason, ''), 300)));
  return jsonb_build_object('suspended', p_on);
end $$;

alter table public.sarh_requests drop constraint if exists sarh_requests_kind_check;
alter table public.sarh_requests add constraint sarh_requests_kind_check check (kind in ('code', 'email', 'question', 'delete'));

-- الحذف لا يقع إلا من هنا، بعد موافقة الإدارة على طلب صاحب الحساب
create or replace function public.sarh_admin_delete_account(p_request uuid, p_confirm text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); r public.sarh_requests%rowtype; u auth.users%rowtype; v_orders integer; v_paid bigint; v_mail text; v_products text[];
begin
  select * into r from public.sarh_requests where id = p_request and kind = 'delete' and status in ('new', 'open', 'waiting') for update;
  if not found then raise exception 'لا يوجد طلب حذف مفتوح بهذا الرقم.' using errcode = '22023'; end if;
  select * into u from auth.users where id = r.user_id for update;
  if not found then raise exception 'الحساب غير موجود.' using errcode = '22023'; end if;
  v_mail := lower(u.email);
  if lower(btrim(coalesce(p_confirm, ''))) <> v_mail then raise exception 'اكتب بريد الحساب كما هو لتأكيد الحذف.' using errcode = '22023'; end if;
  if u.id = v_actor or sarh_private.is_owner(u.id) or exists (select 1 from public.platform_user_roles where user_id = u.id) then raise exception 'حساب إداري: اسحب دوره أولاً.' using errcode = '42501'; end if;
  if exists (select 1 from public.store_refund_requests where user_id = u.id and status in ('submitted', 'approved')) then raise exception 'له طلب استرجاع مفتوح. أنهِه قبل الحذف.' using errcode = '22023'; end if;
  if exists (select 1 from public.store_orders where user_id = u.id and status = 'pending' and wayl_link_id is not null and coalesce(checkout_expires_at, now() + interval '1 hour') > now()) then raise exception 'له عملية دفع معلقة. انتظر نتيجتها أو انتهاءها.' using errcode = '22023'; end if;
  select count(*), coalesce(sum(total_iqd) filter (where status in ('paid', 'partially_refunded')), 0) into v_orders, v_paid from public.store_orders where user_id = u.id;
  select coalesce(array_agg(distinct product_slug), '{}') into v_products from public.sarh_licenses where user_id = u.id;
  insert into sarh_private.deleted_accounts (joined_at, products, paid_iqd, buyer, kept_orders, reference) values (u.created_at, v_products, v_paid, v_paid > 0, v_orders, r.reference);
  update sarh_private.app_activations set email = null, user_id = null where user_id = u.id or email = v_mail;
  delete from public.sarh_messages where user_id = u.id or lower(contact) = v_mail; delete from sarh_private.points where email = v_mail; delete from public.sarh_feedback where email = v_mail;
  delete from sarh_private.app_user_daily d using sarh_private.app_users a where a.email = v_mail and d.product_slug = a.product_slug and d.subject = a.subject; delete from sarh_private.app_users where email = v_mail;
  delete from public.sarh_request_messages where request_id in (select id from public.sarh_requests where user_id = u.id);
  update public.sarh_requests set current_email = null, new_email = null, proof = '{}'::jsonb, status = case when id = r.id then 'done' when status in ('new', 'open', 'waiting') then 'cancelled' else status end, updated_at = now() where user_id = u.id;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, 'account_deleted', 'account', r.reference, jsonb_build_object('orders_kept', v_orders, 'anonymised', v_orders > 0));
  if v_orders > 0 then
    -- سجل الدفع يبقى للمحاسبة، والهوية تُمحى منه
    update public.sarh_requests set user_id = null where user_id = u.id;
    delete from public.profiles where id = u.id; delete from public.store_reviews where user_id = u.id; delete from public.sarh_trials where user_id = u.id; delete from public.sarh_account_links where user_id = u.id;
    delete from public.store_site_visits where user_id = u.id; delete from public.store_product_views where user_id = u.id; delete from public.store_product_interactions where user_id = u.id; delete from public.sarh_license_events where user_id = u.id;
    delete from sarh_private.suspended where user_id = u.id;
    update public.store_entitlements set status = 'revoked' where user_id = u.id and status <> 'revoked';
    delete from public.sarh_license_events where user_id = u.id;
    update public.sarh_licenses set status = 'revoked', revoked_at = coalesce(revoked_at, now()) where user_id = u.id and status <> 'revoked';
    delete from auth.identities where user_id = u.id; delete from auth.sessions where user_id = u.id;
    update auth.users set email = 'deleted-' || u.id || '@deleted.invalid', phone = null, raw_user_meta_data = '{}'::jsonb, encrypted_password = '', banned_until = now() + interval '100 years' where id = u.id;
  else
    delete from auth.users where id = u.id;
  end if;
  return jsonb_build_object('deleted', true, 'orders_kept', v_orders);
end $$;

-- ============ 3. الآراء: مشكلة أو اقتراح، بحقول مرتبة ونقاط ============
create or replace function sarh_private.feedback_add(p_email text, p_name text, p_user uuid, p_subject uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_kind text := p ->> 'kind'; v_title text := btrim(left(coalesce(p ->> 'title', ''), 90)); v_fields jsonb := '{}'::jsonb; v_target jsonb := '{}'::jsonb; v_rate smallint; k text; v text; f public.sarh_feedback%rowtype;
begin
  if v_kind is null or v_kind not in ('problem', 'idea', 'review') then raise exception 'اختر تقييماً أو مشكلة أو اقتراحاً.' using errcode = '22023'; end if;
  if not exists (select 1 from public.store_products where slug = p ->> 'product' and slug <> 'bundle') then raise exception 'اختر النظام.' using errcode = '22023'; end if;
  if char_length(v_title) < 3 then raise exception 'اكتب عنواناً من 3 أحرف على الأقل.' using errcode = '22023'; end if;
  foreach k in array case v_kind when 'problem' then array['where', 'happened', 'expected', 'steps', 'often'] when 'review' then array['liked', 'missing'] else array['need', 'how', 'example'] end loop
    v := btrim(left(coalesce(p -> 'fields' ->> k, ''), 1200)); if v <> '' then v_fields := v_fields || jsonb_build_object(k, v); end if; end loop;
  foreach k in array array['view', 'text', 'path', 'tag'] loop v := btrim(left(coalesce(p -> 'target' ->> k, ''), 240)); if v <> '' then v_target := v_target || jsonb_build_object(k, v); end if; end loop;
  v_rate := case when p ->> 'rating' ~ '^[1-5]$' then (p ->> 'rating')::smallint end;
  if v_kind = 'review' and v_rate is null then raise exception 'اختر عدد النجوم.' using errcode = '22023'; end if;
  if v_kind <> 'review' and v_fields = '{}'::jsonb then raise exception 'أجب عن سؤال واحد على الأقل.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sarh-fb:' || p_email, 0));
  if (select count(*) from public.sarh_feedback where email = p_email and created_at > now() - interval '1 day') >= 15 then raise exception 'وصلتنا منك رسائل كثيرة اليوم. أكمل غداً.' using errcode = '22023'; end if;
  insert into public.sarh_feedback (product_slug, kind, email, name, user_id, subject, title, fields, target, rating, pay, device) values (p ->> 'product', v_kind, p_email, left(coalesce(p_name, ''), 60), p_user, p_subject, v_title, v_fields, v_target, v_rate, case when p ->> 'pay' in ('yes', 'no', 'unsure') then p ->> 'pay' else '' end, left(coalesce(p ->> 'device', ''), 60)) returning * into f;
  return to_jsonb(f) - 'subject' - 'user_id';
end $$;
create or replace function public.sarh_feedback_send(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user(); begin
  return sarh_private.feedback_add((select lower(email) from auth.users where id = v_user), (select username from public.profiles where id = v_user), v_user, null, p); end $$;
create or replace function public.sarh_my_voice() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user(); v_mail text := (select lower(email) from auth.users where id = v_user); r jsonb; begin
  r := jsonb_build_object('points', (select coalesce(sum(amount), 0) from sarh_private.points where email = v_mail),
    'history', coalesce((select jsonb_agg(jsonb_build_object('amount', amount, 'reason', reason, 'product_slug', product_slug, 'at', at) order by at desc) from (select * from sarh_private.points where email = v_mail order by at desc limit 50) q), '[]'::jsonb),
    'feedback', coalesce((select jsonb_agg(to_jsonb(f) - 'subject' - 'user_id' || jsonb_build_object('fresh', f.reply <> '' and (f.seen_at is null or f.seen_at < f.updated_at)) order by f.created_at desc) from (select * from public.sarh_feedback where email = v_mail order by created_at desc limit 100) f), '[]'::jsonb),
    'reviews', public.sarh_my_reviews());
  update public.sarh_feedback set seen_at = now() where email = v_mail and (seen_at is null or seen_at < updated_at);
  return r; end $$;
create or replace function public.sarh_feedback_agree(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user(); begin
  update public.sarh_feedback set status = 'agreed', updated_at = now(), seen_at = now() where id = p_id and status = 'quoted' and email = (select lower(email) from auth.users where id = v_user);
  if not found then raise exception 'لا يوجد عرض ينتظر موافقتك.' using errcode = '22023'; end if;
  return jsonb_build_object('status', 'agreed'); end $$;
create or replace function public.sarh_admin_feedback(p_id uuid, p_status text, p_reply text default '', p_points integer default 0, p_once integer default 0, p_month integer default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); f public.sarh_feedback%rowtype; begin
  if p_status is null or p_status not in ('new', 'accepted', 'quoted', 'building', 'done', 'declined') then raise exception 'حالة غير معروفة.' using errcode = '22023'; end if;
  if coalesce(p_once, 0) not between 0 and 100000000 or coalesce(p_month, 0) not between 0 and 10000000 then raise exception 'راجع مبلغ التكلفة.' using errcode = '22023'; end if;
  select * into f from public.sarh_feedback where id = p_id for update; if not found then raise exception 'غير موجود.' using errcode = '22023'; end if;
  if p_status = 'quoted' and coalesce(p_once, 0) + coalesce(p_month, 0) = 0 then raise exception 'اكتب التكلفة التي تعرضها.' using errcode = '22023'; end if;
  -- ما له تكلفة لا يُنفذ قبل أن يقبلها صاحب الطلب
  if p_status in ('building', 'done') and f.cost_once + f.cost_month > 0 and f.status not in ('agreed', 'building', 'done') then raise exception 'لم يقبل صاحب الطلب التكلفة بعد.' using errcode = '22023'; end if;
  update public.sarh_feedback set status = p_status, reply = case when btrim(coalesce(p_reply, '')) <> '' then left(btrim(p_reply), 1000) else reply end, cost_once = case when p_status = 'quoted' then coalesce(p_once, 0) else cost_once end, cost_month = case when p_status = 'quoted' then coalesce(p_month, 0) else cost_month end, updated_at = now() where id = p_id;
  if coalesce(p_points, 0) > 0 then perform sarh_private.give_points(v_actor, f.email, f.product_slug, p_points, case f.kind when 'problem' then 'بلاغ مفيد: ' when 'review' then 'شكراً على تقييمك: ' else 'اقتراح مفيد: ' end || f.title, 'feedback', p_id::text); end if;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, 'feedback_' || p_status, 'feedback', f.reference, jsonb_build_object('points', p_points));
  return jsonb_build_object('status', p_status); end $$;
create or replace function sarh_private.give_points(p_actor uuid, p_email text, p_product text, p_amount integer, p_reason text, p_source text, p_id text) returns void language plpgsql security definer set search_path = '' as $$ begin
  if p_amount not between 1 and 1000 then raise exception 'النقاط من 1 إلى 1000.' using errcode = '22023'; end if;
  insert into sarh_private.points (email, product_slug, amount, reason, source, source_id, actor) values (lower(p_email), p_product, p_amount, left(p_reason, 160), p_source, p_id, p_actor) on conflict (source, source_id) do update set amount = excluded.amount, actor = excluded.actor; end $$;
create or replace function public.sarh_admin_points(p_user uuid, p_product text, p_amount integer) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); v_mail text := (select lower(email) from auth.users where id = p_user); begin
  if v_mail is null or not exists (select 1 from public.store_reviews where user_id = p_user and product_slug = p_product) then raise exception 'التقييم غير موجود.' using errcode = '22023'; end if;
  perform sarh_private.give_points(v_actor, v_mail, p_product, p_amount, 'شكراً على تقييمك', 'review', p_user || ':' || p_product); return jsonb_build_object('points', p_amount); end $$;
create or replace function public.sarh_request_delete_account(p_reason text default '') returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user(); v_id uuid;
begin
  if sarh_private.is_owner(v_user) then raise exception 'حساب المالك لا يُحذف من هنا.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sarh-request:' || v_user, 0));
  select id into v_id from public.sarh_requests where user_id = v_user and kind = 'delete' and status in ('new', 'open', 'waiting');
  if v_id is null then
    insert into public.sarh_requests (user_id, kind, reason, current_email) values (v_user, 'delete', 'other', (select lower(email) from auth.users where id = v_user)) returning id into v_id;
    perform sarh_private.request_note(v_id, 'user', coalesce(nullif(left(btrim(coalesce(p_reason, '')), 1000), ''), 'أطلب حذف حسابي.'));
  end if;
  return sarh_private.request_json(v_id);
end $$;

-- ============ 4. التقييمات ============
create or replace function public.submit_store_review(p_product_slug text, p_rating smallint, p_comment text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid;
begin
  if auth.uid() is null then raise exception 'سجّل الدخول لإرسال تقييم.' using errcode = '42501'; end if;
  v_user_id := sarh_private.require_user();
  if p_rating is null or p_rating not between 1 and 5 or char_length(btrim(coalesce(p_comment, ''))) not between 3 and 1000 then raise exception 'أدخل تقييماً من نجمة إلى خمس ونصاً من 3 إلى 1000 حرف.' using errcode = '22023'; end if;
  -- من يملك النظام يقيّمه، سواء اشتراه أو وصله كود من الإدارة
  if not exists (select 1 from public.sarh_licenses where user_id = v_user_id and product_slug = p_product_slug and status = 'active')
     and not exists (select 1 from public.store_entitlements e join public.store_orders o on o.id = e.order_id and o.status in ('paid', 'partially_refunded') where e.user_id = v_user_id and e.product_slug = p_product_slug and e.status in ('issued', 'activated')) then
    raise exception 'يمكن التقييم بعد شراء المنتج أو تفعيله.' using errcode = '42501'; end if;
  insert into public.store_reviews (user_id, product_slug, rating, comment, status) values (v_user_id, p_product_slug, p_rating, btrim(p_comment), 'pending')
  on conflict (user_id, product_slug) do update set rating = excluded.rating, comment = excluded.comment, status = 'pending', updated_at = now();
  return jsonb_build_object('submitted', true, 'status', 'pending');
end $$;
create or replace function sarh_private.good_reviews() returns table (product_slug text, rating smallint, comment text, at timestamptz, name text) language sql stable security definer set search_path = '' as $$
  select r.product_slug, r.rating, r.comment, r.created_at, nullif(split_part(btrim(coalesce(p.username, '')), ' ', 1), '') from public.store_reviews r left join public.profiles p on p.id = r.user_id where r.status = 'approved'
  union all select f.product_slug, f.rating, concat_ws(E'\n', f.title, f.fields ->> 'liked'), f.created_at, nullif(split_part(btrim(f.name), ' ', 1), '') from public.sarh_feedback f where f.kind = 'review' and f.status in ('accepted', 'done') $$;
create or replace function public.get_public_reviews() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'apps', coalesce((select jsonb_agg(jsonb_build_object('product_slug', s, 'average', a, 'count', c, 'stars', st)) from (select product_slug s, round(avg(rating), 1) a, count(*) c, jsonb_build_array(count(*) filter (where rating = 1), count(*) filter (where rating = 2), count(*) filter (where rating = 3), count(*) filter (where rating = 4), count(*) filter (where rating = 5)) st from sarh_private.good_reviews() group by 1) x), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(to_jsonb(r) order by r.at desc) from (select * from sarh_private.good_reviews() order by at desc limit 200) r), '[]'::jsonb)) $$;
create or replace function public.sarh_my_reviews() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('product_slug', product_slug, 'rating', rating, 'comment', comment, 'status', status)), '[]'::jsonb) from public.store_reviews where user_id = auth.uid() $$;
-- ============ 5. القياس ============
alter table public.sarh_app_devices add column if not exists kind text, add column if not exists os text, add column if not exists browser text, add column if not exists signup_started_at timestamptz, add column if not exists signed_up_at timestamptz, add column if not exists demo_at timestamptz;
alter table public.sarh_app_daily add column if not exists asks integer not null default 0;
create table if not exists public.sarh_section_daily (product_slug text not null, day date not null, section text not null, device_id uuid not null, hits integer not null default 1, primary key (product_slug, day, section, device_id));
alter table public.sarh_section_daily enable row level security; revoke all on public.sarh_section_daily from public, anon, authenticated;

create or replace function public.sarh_track(p jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_product text := p ->> 'product'; v_event text := p ->> 'event'; v_dev uuid; v_sec text := left(btrim(coalesce(p ->> 'section', '')), 40); v_ok boolean; v_day date := (now() at time zone 'Asia/Baghdad')::date;
  v_kind text := case when p ->> 'kind' in ('phone', 'tablet', 'laptop', 'computer') then p ->> 'kind' end; v_os text := case when p ->> 'os' in ('iOS', 'iPadOS', 'Android', 'Windows', 'macOS', 'Linux', 'ChromeOS') then p ->> 'os' end;
  v_br text := case when p ->> 'browser' in ('Chrome', 'Safari', 'Edge', 'Firefox', 'Samsung', 'Opera') then p ->> 'browser' end;
begin
  if p is null or length(p::text) > 600 or coalesce(p ->> 'device', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  if v_event is null or v_event not in ('view', 'open', 'install', 'download', 'signup_start', 'signup', 'section', 'ask', 'demo', 'beat') then return false; end if;
  v_dev := (p ->> 'device')::uuid;
  if v_event = 'beat' then update public.sarh_app_devices set last_seen = now() where product_slug = v_product and device_id = v_dev; return found; end if;
  v_ok := public.track_app_event(v_product, case when v_event in ('open', 'install', 'download') then v_event else 'view' end, v_dev, case when v_os in ('iOS', 'iPadOS') then 'ios' when v_os = 'Android' then 'android' when v_os is not null then 'desktop' else 'other' end);
  if not coalesce(v_ok, false) then return false; end if;
  if v_event not in ('view', 'open', 'install', 'download') then update public.sarh_app_daily set views = greatest(views - 1, case when opens > 0 then 0 else 1 end), asks = least(asks + (v_event = 'ask')::integer, 500) where product_slug = v_product and day = v_day and device_id = v_dev; end if;
  update public.sarh_app_devices set kind = coalesce(v_kind, kind), os = coalesce(v_os, os), browser = coalesce(v_br, browser),
    signup_started_at = case when v_event in ('signup_start', 'signup') then coalesce(signup_started_at, now()) else signup_started_at end,
    signed_up_at = case when v_event = 'signup' then coalesce(signed_up_at, now()) else signed_up_at end, demo_at = case when v_event = 'demo' then coalesce(demo_at, now()) else demo_at end
    where product_slug = v_product and device_id = v_dev;
  if v_event in ('section', 'demo') and v_sec ~ '^[a-z0-9_-]{1,40}$' and (select count(*) from public.sarh_section_daily where product_slug = v_product and day = v_day and device_id = v_dev) < 60 then
    insert into public.sarh_section_daily as t (product_slug, day, section, device_id) values (v_product, v_day, v_sec, v_dev) on conflict (product_slug, day, section, device_id) do update set hits = least(t.hits + 1, 500); end if;
  return true;
end $$;

-- ============ 6. الأشخاص والأكواد والإحصاءات ============
-- سطر لكل شخص في كل نظام، من صَرح ومن التطبيق معاً، يجمعهما البريد. كل الأعداد تخرج من هنا فلا تتناقض صفحتان.
create or replace function sarh_private.access_rows() returns table (email text, product_slug text, user_id uuid, subject uuid, trial_start timestamptz, trial_end timestamptz, paid boolean, live boolean, off boolean, activated_at timestamptz, seconds bigint, last_seen timestamptz, in_app boolean, kind text, os text, browser text, name text, joined_at timestamptz) language sql stable security definer set search_path = '' as $$
  with u as (select id, lower(email::text) as email from auth.users where email is not null and email not like 'deleted-%@deleted.invalid'),
  raw as (
    select u.email, l.product_slug, u.id as uid, null::uuid as subject, null::timestamptz as ts, null::timestamptz as te, l.kind = 'paid' and l.status = 'active' as paid, l.status = 'active' as live, l.status <> 'active' as off, l.issued_at as act, 0::bigint as secs, null::timestamptz as seen, false as in_app, null::text as kind, null::text as os, null::text as br, '' as nm, null::timestamptz as jn from public.sarh_licenses l join u on u.id = l.user_id
    union all select u.email, t.product_slug, u.id, null, t.started_at, t.started_at + interval '48 hours', false, false, false, null, 0, null, false, null, null, null, '', null from public.sarh_trials t join u on u.id = t.user_id
    union all select a.email, a.product_slug, u.id, a.subject, a.trial_start, a.trial_end, false, a.plan = 'paid', a.plan = 'stopped', null, a.seconds, a.last_seen, true, a.kind, a.os, a.browser, a.name, a.joined_at from sarh_private.app_users a left join u on u.email = a.email
    union all select coalesce(x.email, u.email), x.product_slug, u.id, x.subject, null, null, sarh_private.app_live(x.product_slug, x.subject) = 'active' and (coalesce(g.kind, '') = 'sale' or coalesce(o.total_iqd, 0) > 0), sarh_private.app_live(x.product_slug, x.subject) = 'active', sarh_private.app_live(x.product_slug, x.subject) = 'revoked', x.created_at, 0, null, false, null, null, null, '', null
      from sarh_private.app_activations x left join u on u.id = x.user_id left join sarh_private.gift_codes g on g.id = x.code_id left join public.store_entitlements e on e.id = x.entitlement_id left join public.store_orders o on o.id = e.order_id where coalesce(x.email, u.email) is not null)
  select r.email, r.product_slug, (array_agg(r.uid) filter (where r.uid is not null))[1], (array_agg(r.subject) filter (where r.subject is not null))[1], min(r.ts), max(r.te), coalesce(bool_or(r.paid), false), coalesce(bool_or(r.live), false), coalesce(bool_or(r.off), false), min(r.act), sum(r.secs)::bigint, max(r.seen), bool_or(r.in_app),
    (array_agg(r.kind) filter (where r.kind is not null))[1], (array_agg(r.os) filter (where r.os is not null))[1], (array_agg(r.br) filter (where r.br is not null))[1], max(r.nm), min(r.jn) from raw r group by 1, 2 $$;

-- تاريخ التجربة والتفعيل والدقائق لكل شخص
create or replace function sarh_private.people(p_product text default null) returns table (email text, id uuid, name text, joined_at timestamptz, last_seen timestamptz, state text, apps jsonb, n_apps integer, kind text, access text, paid_iqd bigint, seconds bigint, points bigint, staff boolean, online boolean) language sql stable security definer set search_path = '' as $$
  with ar as materialized (select * from sarh_private.access_rows()),
  who as (select lower(u.email::text) as email, u.id, u.created_at as jn, u.last_sign_in_at as seen from auth.users u where u.email is not null and u.email not like 'deleted-%@deleted.invalid' union all select distinct on (a.email) a.email, null::uuid, a.joined_at, null::timestamptz from ar a where a.user_id is null order by email),
  app as (select a.email, max(a.last_seen) as seen, min(a.joined_at) as jn, sum(a.seconds)::bigint as secs, max(a.name) as nm, count(*)::integer as c, bool_or(a.paid) as paid, bool_or(a.live) as live, bool_or(a.off) as off, max(a.trial_end) as te,
      jsonb_agg(jsonb_build_object('slug', a.product_slug, 'subject', a.subject, 'access', case when a.live then 'active' when a.trial_end > now() then 'trial' when a.off then 'stopped' when a.trial_end is not null then 'ended' else 'none' end, 'paid', a.paid, 'trial_start', a.trial_start, 'trial_end', a.trial_end, 'activated_at', a.activated_at, 'minutes', round(a.seconds / 60.0), 'last_seen', a.last_seen, 'device', concat_ws(' ', a.kind, a.os, a.browser)) order by a.seconds desc) as j
    from ar a where p_product is null or a.product_slug = p_product group by 1),
  pay as (select o.user_id, sum(o.total_iqd)::bigint as iqd from public.store_orders o where o.status in ('paid', 'partially_refunded') and o.total_iqd > 0 and (p_product is null or exists (select 1 from public.store_order_items i where i.order_id = o.id and i.product_slug in (p_product, 'bundle'))) group by 1)
  select w.email, w.id, coalesce(nullif(p.username, ''), nullif(a.nm, ''), ''), least(w.jn, a.jn), x.seen,
    case when exists (select 1 from sarh_private.suspended s where s.user_id = w.id) then 'suspended' when x.seen > now() - interval '30 days' then 'active' else 'inactive' end,
    coalesce(a.j, '[]'::jsonb), coalesce(a.c, 0), case when y.iqd > 0 then 'buyer' when a.paid then 'sold' when a.live or a.off then 'gifted' when a.te is not null then 'trial' else 'none' end,
    case when a.live then 'active' when a.te > now() then 'trial' when a.off then 'stopped' when a.te is not null then 'ended' else 'none' end, coalesce(y.iqd, 0), coalesce(a.secs, 0), coalesce((select sum(amount) from sarh_private.points q where q.email = w.email), 0),
    exists (select 1 from public.store_admins s where s.user_id = w.id) or exists (select 1 from public.platform_user_roles r where r.user_id = w.id), coalesce(a.seen > now() - interval '100 seconds', false)
  from who w left join app a on a.email = w.email left join public.profiles p on p.id = w.id left join pay y on y.user_id = w.id
  cross join lateral (select greatest(w.seen, a.seen, w.jn, (select max(v.first_seen_at) from public.store_site_visits v where v.user_id = w.id), (select max(e.created_at) from public.sarh_license_events e where e.user_id = w.id)) as seen) x
  where p_product is null or a.email is not null $$;

create or replace function public.sarh_admin_people(p_product text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$ begin
  perform sarh_private.require_platform_admin();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.last_seen desc nulls last) from (select * from sarh_private.people(p_product) order by last_seen desc nulls last limit 5000) x), '[]'::jsonb); end $$;

create or replace function public.sarh_admin_online() returns jsonb language plpgsql stable security definer set search_path = '' as $$ begin
  perform sarh_private.require_platform_admin();
  return jsonb_build_object('site', (select count(*) from public.sarh_app_devices where product_slug = 'sarh' and last_seen > now() - interval '100 seconds'), 'people', (select count(distinct email) from sarh_private.app_users where last_seen > now() - interval '100 seconds'),
    'apps', (select coalesce(jsonb_object_agg(product_slug, c), '{}'::jsonb) from (select product_slug, count(*) c from sarh_private.app_users where last_seen > now() - interval '100 seconds' group by 1) x),
    'who', coalesce((select jsonb_agg(jsonb_build_object('email', email, 'name', name, 'slug', product_slug, 'kind', kind)) from (select * from sarh_private.app_users where last_seen > now() - interval '100 seconds' order by last_seen desc limit 60) x), '[]'::jsonb)); end $$;

-- تفعيل مباشر من الإدارة: شخص أو مجموعة، بلا شراء. يُحسب مجانياً، ولا يدخل في المبيعات.
create or replace function sarh_private.grant_one(p_actor uuid, p_product text, p_email text) returns text language plpgsql security definer set search_path = '' as $$
declare v_mail text := lower(btrim(p_email)); v_user uuid; a record; g text; v_did boolean := false; begin
  if v_mail !~ '^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$' then return 'bad'; end if;
  select id into v_user from auth.users where lower(email) = v_mail;
  foreach g in array sarh_private.parts(p_product) loop
    if v_user is not null and not exists (select 1 from public.sarh_licenses where user_id = v_user and product_slug = g and status = 'active') then
      insert into public.sarh_licenses (user_id, product_slug, kind, source_key) values (v_user, g, 'gift', 'admin:' || gen_random_uuid());
      insert into public.sarh_license_events (user_id, product_slug, action, result) values (v_user, g, 'admin_grant', 'granted'); v_did := true;
    end if;
    for a in select * from sarh_private.app_users where product_slug = g and email = v_mail loop
      if sarh_private.app_live(g, a.subject) <> 'active' then
        insert into sarh_private.app_activations (product_slug, subject, email, source, granted_by, user_id) values (g, a.subject, v_mail, 'admin', p_actor, v_user)
          on conflict (product_slug, subject) do update set source = 'admin', granted_by = excluded.granted_by, code_id = null, entitlement_id = null, stopped_at = null, user_id = excluded.user_id, created_at = now(); v_did := true; end if;
    end loop;
    if v_user is null and not exists (select 1 from sarh_private.app_users where product_slug = g and email = v_mail) then
      -- لم يسجل بعد: ينتظره التفعيل ويعمل لحظة دخوله بهذا البريد
      insert into sarh_private.waiting_grants (email, product_slug, actor) values (v_mail, g, p_actor) on conflict do nothing; v_did := true; end if;
  end loop;
  return case when v_did then 'done' else 'had' end; end $$;
create table if not exists sarh_private.waiting_grants (email text not null, product_slug text not null references public.store_products(slug), actor uuid, at timestamptz not null default now(), primary key (email, product_slug));
alter table sarh_private.waiting_grants enable row level security; revoke all on sarh_private.waiting_grants from public, anon, authenticated;
create or replace function public.sarh_admin_grant(p_product text, p_emails text[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); m text; r text; d integer := 0; h integer := 0; b integer := 0; begin
  if not exists (select 1 from public.store_products where slug = p_product) then raise exception 'المنتج غير موجود.' using errcode = '22023'; end if;
  if cardinality(p_emails) not between 1 and 1000 then raise exception 'اختر من شخص إلى 1000.' using errcode = '22023'; end if;
  for m in select distinct lower(btrim(x)) from unnest(p_emails) x loop r := sarh_private.grant_one(v_actor, p_product, m); if r = 'done' then d := d + 1; elsif r = 'had' then h := h + 1; else b := b + 1; end if; end loop;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, 'access_granted', 'product', p_product, jsonb_build_object('people', d, 'had', h, 'emails', to_jsonb(p_emails[1:50])));
  return jsonb_build_object('done', d, 'had', h, 'bad', b); end $$;
create or replace function public.sarh_admin_stop_access(p_product text, p_email text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); v_mail text := lower(btrim(p_email)); n integer; k integer; begin
  update sarh_private.app_activations set stopped_at = now() where product_slug = p_product and stopped_at is null and (email = v_mail or user_id = (select id from auth.users where lower(email) = v_mail)); get diagnostics n = row_count;
  update public.sarh_licenses set status = 'revoked', revoked_at = now() where product_slug = p_product and status = 'active' and kind <> 'owner' and source_key not like 'paid:%' and user_id = (select id from auth.users where lower(email) = v_mail); get diagnostics k = row_count;
  delete from sarh_private.waiting_grants where email = v_mail and product_slug = p_product;
  if n + k = 0 then raise exception 'لا يوجد تفعيل يمكن إيقافه. المشتراة من المتجر تُلغى من صفحة الطلبات.' using errcode = '22023'; end if;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, 'access_stopped', 'product', p_product, jsonb_build_object('email', v_mail)); return jsonb_build_object('stopped', n + k); end $$;
create or replace function public.sarh_admin_delegate(p_product text, p_email text, p_on boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_admin(); v_mail text := lower(btrim(p_email)); begin
  if v_mail !~ '^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$' or not exists (select 1 from public.store_products where slug = p_product) then raise exception 'راجع البريد والنظام.' using errcode = '22023'; end if;
  if p_on then insert into sarh_private.app_admins (product_slug, email, granted_by) values (p_product, v_mail, v_actor) on conflict do nothing; else delete from sarh_private.app_admins where product_slug = p_product and email = v_mail; end if;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, case when p_on then 'app_admin_added' else 'app_admin_removed' end, 'product', p_product, jsonb_build_object('email', v_mail)); return jsonb_build_object('on', p_on); end $$;
create or replace function public.sarh_admin_delegates() returns jsonb language plpgsql stable security definer set search_path = '' as $$ begin perform sarh_private.require_platform_admin(); return coalesce((select jsonb_agg(jsonb_build_object('product_slug', product_slug, 'email', email, 'at', granted_at)) from sarh_private.app_admins), '[]'::jsonb); end $$;

-- كل ما كتبه الناس في مكان واحد: تقييم ومشكلة واقتراح ورسالة
create or replace function public.sarh_admin_voice() returns jsonb language plpgsql stable security definer set search_path = '' as $$ begin
  perform sarh_private.require_platform_admin();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.at desc) from (
    select 'feedback' as source, f.id::text as id, f.kind, f.product_slug, f.reference, f.title, f.fields, f.target, f.rating, f.email, f.name, f.status, f.cost_once, f.cost_month, f.pay, f.reply, f.device, f.created_at as at, (select amount from sarh_private.points p where p.source = 'feedback' and p.source_id = f.id::text) as points, null::uuid as user_id from public.sarh_feedback f
    union all select 'review', r.user_id || ':' || r.product_slug, 'review', r.product_slug, '', r.comment, '{}'::jsonb, '{}'::jsonb, r.rating, u.email::text, coalesce(p.username, ''), case r.status when 'pending' then 'new' when 'approved' then 'accepted' else 'declined' end, 0, 0, '', '', '', r.updated_at, (select amount from sarh_private.points q where q.source = 'review' and q.source_id = r.user_id || ':' || r.product_slug), r.user_id from public.store_reviews r join auth.users u on u.id = r.user_id left join public.profiles p on p.id = r.user_id
    union all select 'message', m.id::text, 'message', m.product_slug, '', m.topic, jsonb_build_object('message', m.message), '{}'::jsonb, null, m.contact, m.name, case m.status when 'done' then 'done' when 'open' then 'accepted' else 'new' end, 0, 0, '', m.note, '', m.created_at, null, m.user_id from public.sarh_messages m) x), '[]'::jsonb); end $$;

-- مسح من الإدارة. ما له أثر في الحساب يُخفى ويُعطّل، وغيره يُمحى، وكلاهما يُسجَّل.
create or replace function public.sarh_admin_erase(p_what text, p_ids text[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); n integer := 0; h integer := 0; begin
  if p_ids is null or cardinality(p_ids) not between 1 and 500 then raise exception 'اختر من عنصر إلى 500.' using errcode = '22023'; end if;
  if p_what = 'feedback' then delete from public.sarh_feedback where id::text = any(p_ids); get diagnostics n = row_count;
  elsif p_what = 'review' then delete from public.store_reviews where user_id || ':' || product_slug = any(p_ids); get diagnostics n = row_count;
  elsif p_what = 'message' then delete from public.sarh_messages where id::text = any(p_ids); get diagnostics n = row_count;
  elsif p_what = 'code' then
    update sarh_private.gift_codes set hidden = true, disabled = case when use_count < max_uses and use_count > 0 then disabled else true end where id::text = any(p_ids) and use_count > 0 and not hidden; get diagnostics h = row_count;
    delete from sarh_private.gift_codes where id::text = any(p_ids) and use_count = 0; get diagnostics n = row_count;
  elsif p_what = 'coupon' then
    update public.store_coupons k set active = false where k.code = any(p_ids) and (k.redeemed_count + k.reserved_count > 0 or exists (select 1 from public.store_orders o where o.coupon_code = k.code)); get diagnostics h = row_count;
    delete from public.store_coupons k where k.code = any(p_ids) and k.redeemed_count + k.reserved_count = 0 and not exists (select 1 from public.store_orders o where o.coupon_code = k.code); get diagnostics n = row_count;
  else raise exception 'لا يمكن مسح هذا النوع.' using errcode = '22023'; end if;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, 'erased', p_what, left(p_ids[1], 80), jsonb_build_object('erased', n, 'hidden', h)); return jsonb_build_object('erased', n, 'hidden', h); end $$;

create or replace function public.sarh_admin_code_log(p_product text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$ begin
  perform sarh_private.require_platform_admin(); return sarh_private.code_log(p_product); end $$;
create or replace function sarh_private.code_log(p_product text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
    select g.id, 'manual' as source, g.product_slug, g.preview, g.kind, g.note, g.created_at, g.expires_at, g.max_uses, g.use_count, 0 as discount_iqd, null::text as coupon,
      case when g.disabled then 'disabled' when g.use_count >= g.max_uses then 'used' when g.expires_at is not null and g.expires_at <= now() then 'expired' when g.use_count > 0 then 'partly' else 'ready' end as state,
      (select email::text from auth.users where id = g.created_by) as by_email, least((select min(redeemed_at) from sarh_private.gift_redemptions where code_id = g.id), (select min(created_at) from sarh_private.app_activations where code_id = g.id)) as used_at,
      coalesce((select jsonb_agg(distinct m) from (select u.email::text as m from sarh_private.gift_redemptions r join auth.users u on u.id = r.user_id where r.code_id = g.id union select a.email from sarh_private.app_activations a where a.code_id = g.id and a.email is not null) z), '[]'::jsonb) as to_emails
    from sarh_private.gift_codes g where not g.hidden and (p_product is null or g.product_slug in (p_product, 'bundle'))
    union all select e.id, 'order', e.product_slug, e.activation_code_preview, case when o.total_iqd = 0 then 'gift' else 'sale' end, '', e.issued_at, null, 1, (e.status = 'activated')::integer, o.discount_iqd, o.coupon_code,
      case e.status when 'revoked' then 'disabled' when 'activated' then 'used' else 'ready' end, null, e.activated_at, jsonb_build_array(u.email) from public.store_entitlements e join public.store_orders o on o.id = e.order_id join auth.users u on u.id = e.user_id where p_product is null or e.product_slug = p_product
    order by 7 desc limit 3000) x $$;

create or replace function sarh_private.stats(p_from timestamptz, p_to timestamptz, p_product text) returns jsonb language sql stable security definer set search_path = '' set jit = off as $$
  with d as (select (p_from at time zone 'Asia/Baghdad')::date as a, ((p_to - interval '1 second') at time zone 'Asia/Baghdad')::date as z),
  use as materialized (select t.* from public.sarh_app_daily t, d where t.day between d.a and d.z), site as (select device_id, count(*) as days from use where product_slug = 'sarh' group by 1),
  dev as (select v.*, s.days from public.sarh_app_devices v join site s on s.device_id = v.device_id where v.product_slug = 'sarh'),
  mins as (select * from sarh_private.app_user_daily t, d where t.day between d.a and d.z and (p_product is null or t.product_slug = p_product)),
  ord as materialized (select o.* from public.store_orders o where o.status in ('paid', 'partially_refunded') and o.paid_at >= p_from and o.paid_at < p_to and (p_product is null or exists (select 1 from public.store_order_items i where i.order_id = o.id and i.product_slug = p_product)))
  select jsonb_build_object(
    'accounts_new', (select count(*) from sarh_private.people(p_product) where joined_at >= p_from and joined_at < p_to) + case when p_product is null then (select count(*) from sarh_private.deleted_accounts where joined_at >= p_from and joined_at < p_to) else 0 end,
    'accounts_deleted', (select count(*) from sarh_private.deleted_accounts where deleted_at >= p_from and deleted_at < p_to),
    'visitors', (select count(*) from site), 'visitors_new', (select count(*) from dev where first_seen >= p_from), 'visitors_back', (select count(*) from dev where first_seen < p_from or days > 1),
    'signup_started', (select count(*) from dev where signup_started_at >= p_from and signup_started_at < p_to), 'signup_done', (select count(*) from dev where signed_up_at >= p_from and signed_up_at < p_to), 'demo', (select count(*) from dev where demo_at >= p_from and demo_at < p_to),
    'trials_started', (select count(*) from sarh_private.access_rows() r where r.trial_start >= p_from and r.trial_start < p_to and (p_product is null or r.product_slug = p_product)),
    'activations', (select count(*) from sarh_private.access_rows() r where r.activated_at >= p_from and r.activated_at < p_to and (p_product is null or r.product_slug = p_product)),
    'orders', (select count(*) from ord where total_iqd > 0), 'orders_free', (select count(*) from ord where total_iqd = 0), 'buyers', (select count(distinct user_id) from ord where total_iqd > 0),
    'revenue_iqd', case when p_product is null then (select coalesce(sum(total_iqd), 0) from ord) else (select coalesce(round(sum(net_iqd)), 0) from sarh_private.sold_items(p_from) where product_slug = p_product and sold_at < p_to) end,
    'discount_iqd', (select coalesce(sum(discount_iqd), 0) from ord where total_iqd > 0), 'gifted_iqd', (select coalesce(sum(discount_iqd), 0) from ord where total_iqd = 0), 'coupon_users', (select count(distinct user_id) from ord where coupon_code is not null),
    'refunded_iqd', (select coalesce(sum(r.actual_amount_iqd), 0) from public.store_refund_requests r where r.status = 'completed' and r.completed_at >= p_from and r.completed_at < p_to and (p_product is null or exists (select 1 from public.store_order_items i where i.order_id = r.order_id and i.product_slug = p_product))),
    'active_devices', (select count(distinct device_id) from use where product_slug <> 'sarh' and opens > 0 and (p_product is null or product_slug = p_product)), 'app_people', (select count(distinct (product_slug, subject)) from mins), 'minutes', (select coalesce(round(sum(seconds) / 60.0), 0) from mins),
    'asks', (select coalesce(sum(asks), 0) from use where (p_product is null or product_slug = p_product)), 'askers', (select count(distinct device_id) from use where asks > 0 and (p_product is null or product_slug = p_product)),
    'voice', (select count(*) from public.sarh_feedback where created_at >= p_from and created_at < p_to and (p_product is null or product_slug = p_product)) + (select count(*) from public.store_reviews where created_at >= p_from and created_at < p_to and (p_product is null or product_slug = p_product))) $$;

create or replace function public.sarh_admin_stats(p_from date, p_to date, p_product text default null) returns jsonb language plpgsql stable security definer set search_path = '' set jit = off as $$
declare a timestamptz; z timestamptz; n integer; v_today date := (now() at time zone 'Asia/Baghdad')::date; r jsonb;
begin
  perform sarh_private.require_platform_admin();
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then raise exception 'راجع تاريخي البداية والنهاية.' using errcode = '22023'; end if;
  if p_product is not null and not exists (select 1 from public.store_products where slug = p_product) then raise exception 'المنتج غير موجود.' using errcode = '22023'; end if;
  n := p_to - p_from + 1; a := p_from::timestamp at time zone 'Asia/Baghdad'; z := (p_to + 1)::timestamp at time zone 'Asia/Baghdad';
  with ppl as materialized (select * from sarh_private.people(p_product)), ar as materialized (select * from sarh_private.access_rows()), ap as materialized (select * from ar where p_product is null or product_slug = p_product),
  tr as (select *, trial_end as ends, paid and activated_at >= trial_start as bought from ap where trial_end is not null),
  gc as materialized (select g.*, case when g.disabled then 'disabled' when g.use_count >= g.max_uses then 'used' when g.expires_at is not null and g.expires_at <= now() then 'expired' else 'ready' end as st from sarh_private.gift_codes g where p_product is null or g.product_slug = p_product),
  en as materialized (select e.*, o.total_iqd from public.store_entitlements e join public.store_orders o on o.id = e.order_id where p_product is null or e.product_slug = p_product),
  use as materialized (select product_slug, day, device_id, opens, views, asks from public.sarh_app_daily where day between p_from and p_to),
  md as materialized (select * from sarh_private.app_user_daily where day between p_from and p_to),
  dv as materialized (select coalesce(kind, case platform when 'desktop' then 'computer' when 'android' then 'phone' when 'ios' then 'phone' else 'unknown' end) as kind, coalesce(os, case platform when 'android' then 'Android' when 'ios' then 'iOS' else 'unknown' end) as os, coalesce(browser, 'unknown') as browser from public.sarh_app_devices where p_product is null and product_slug = 'sarh' and device_id in (select device_id from use where product_slug = 'sarh')
    union all select coalesce(kind, 'unknown'), coalesce(os, 'unknown'), coalesce(browser, 'unknown') from sarh_private.app_users where product_slug = p_product and last_seen >= a and first_seen < z)
  select jsonb_build_object('from', p_from, 'to', p_to, 'days', n, 'product', p_product, 'now', sarh_private.stats(a, z, p_product), 'was', sarh_private.stats(a - n * interval '1 day', a, p_product),
    'users', (select jsonb_build_object('total', count(*), 'active', count(*) filter (where state = 'active'), 'inactive', count(*) filter (where state = 'inactive'), 'suspended', count(*) filter (where state = 'suspended'), 'multi', count(*) filter (where n_apps > 1), 'no_app', count(*) filter (where n_apps = 0),
      'buyer', count(*) filter (where kind = 'buyer'), 'sold', count(*) filter (where kind = 'sold'), 'gifted', count(*) filter (where kind = 'gifted'), 'trial', count(*) filter (where kind = 'trial'), 'none', count(*) filter (where kind = 'none'), 'minutes', coalesce(round(sum(seconds) / 60.0), 0), 'deleted', (select count(*) from sarh_private.deleted_accounts where p_product is null or p_product = any(products))) from ppl),
    'visits', jsonb_build_object('all', (select count(*) from public.sarh_app_devices where product_slug = 'sarh'), 'today', (select count(distinct device_id) from public.sarh_app_daily where product_slug = 'sarh' and day = v_today), 'week', (select count(distinct device_id) from public.sarh_app_daily where product_slug = 'sarh' and day > v_today - 7), 'month', (select count(distinct device_id) from public.sarh_app_daily where product_slug = 'sarh' and day > v_today - 30), 'since', (select min(first_seen) from public.sarh_app_devices where product_slug = 'sarh')),
    'devices', jsonb_build_object('kind', (select coalesce(jsonb_object_agg(k, c), '{}'::jsonb) from (select kind k, count(*) c from dv group by 1) x), 'os', (select coalesce(jsonb_object_agg(k, c), '{}'::jsonb) from (select os k, count(*) c from dv group by 1) x), 'browser', (select coalesce(jsonb_object_agg(k, c), '{}'::jsonb) from (select browser k, count(*) c from dv group by 1) x)),
    'trials', (select jsonb_build_object('all', count(*), 'active', count(*) filter (where ends > now()), 'ended', count(*) filter (where ends <= now()), 'ended_bought', count(*) filter (where ends <= now() and bought), 'ended_not', count(*) filter (where ends <= now() and not bought), 'bought', count(*) filter (where bought)) from tr),
    'codes', jsonb_build_object('all', (select count(*) from gc) + (select count(*) from en), 'used', (select count(*) from gc where st = 'used') + (select count(*) from en where status = 'activated'), 'ready', (select count(*) from gc where st = 'ready') + (select count(*) from en where status = 'issued'), 'expired', (select count(*) from gc where st = 'expired'), 'disabled', (select count(*) from gc where st = 'disabled') + (select count(*) from en where status = 'revoked'),
      'store_sold', (select count(*) from en where total_iqd > 0), 'store_free', (select count(*) from en where total_iqd = 0), 'manual', (select count(*) from gc), 'manual_gift', (select count(*) from gc where kind = 'gift'), 'manual_sale', (select count(*) from gc where kind = 'sale'), 'uses', (select coalesce(sum(use_count), 0) from gc) + (select count(*) from en where status = 'activated'), 'direct', (select count(*) from sarh_private.app_activations x where x.source = 'admin' and x.stopped_at is null and (p_product is null or x.product_slug = p_product))),
    'subs', (select jsonb_build_object('active', count(*) filter (where live), 'paid', count(*) filter (where live and paid), 'free', count(*) filter (where live and not paid), 'stopped', count(*) filter (where off and not live)) from ap),
    'series', (select jsonb_agg(jsonb_build_object('day', g::date, 'visitors', coalesce(v.c, 0), 'accounts', coalesce(u.c, 0), 'active', coalesce(v.act, 0), 'asks', coalesce(v.q, 0), 'revenue', coalesce(o.iqd, 0), 'orders', coalesce(o.c, 0), 'activations', coalesce(l.c, 0), 'trials', coalesce(t.c, 0), 'minutes', coalesce(m.c, 0), 'people', coalesce(m.p, 0)) order by g)
      from generate_series(p_from, p_to, interval '1 day') g
      left join (select day, count(*) filter (where product_slug = 'sarh') c, count(distinct device_id) filter (where product_slug <> 'sarh' and opens > 0 and (p_product is null or product_slug = p_product)) act, sum(asks) filter (where p_product is null or product_slug = p_product) q from use group by 1) v on v.day = g::date
      left join (select day, round(sum(seconds) / 60.0) c, count(distinct subject) p from md where p_product is null or product_slug = p_product group by 1) m on m.day = g::date
      left join (select (joined_at at time zone 'Asia/Baghdad')::date d, count(*) c from ppl group by 1) u on u.d = g::date
      left join (select (o.paid_at at time zone 'Asia/Baghdad')::date d, count(*) filter (where o.total_iqd > 0) c, sum(o.total_iqd) iqd from public.store_orders o where o.status in ('paid', 'partially_refunded') and (p_product is null or exists (select 1 from public.store_order_items i where i.order_id = o.id and i.product_slug = p_product)) group by 1) o on o.d = g::date
      left join (select (activated_at at time zone 'Asia/Baghdad')::date d, count(*) c from ap where activated_at is not null group by 1) l on l.d = g::date left join (select (trial_start at time zone 'Asia/Baghdad')::date d, count(*) c from ap where trial_start is not null group by 1) t on t.d = g::date),
    'apps', coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name, 'users', q.users, 'active', q.act, 'paid', q.paid, 'free', q.free, 'trial', q.tri, 'ended', q.ended, 'tried', q.tried, 'kept', q.kept, 'left', q.lft, 'minutes', coalesce((select round(sum(seconds) / 60.0) from md where product_slug = p.slug), 0),
        'views', (select count(distinct device_id) from use where product_slug = p.slug and views > 0), 'devices', (select count(distinct device_id) from use where product_slug = p.slug and opens > 0), 'installs', (select count(*) from public.sarh_app_devices where product_slug = p.slug and installed_at is not null), 'asks', (select coalesce(sum(asks), 0) from use where product_slug = p.slug),
        'revenue_iqd', (select coalesce(round(sum(net_iqd)), 0) from sarh_private.sold_items(a) s where s.product_slug = p.slug and s.sold_at < z), 'sold', (select count(*) from sarh_private.sold_items(a) s where s.product_slug = p.slug and s.sold_at < z and s.net_iqd > 0),
        'rating', (select round(avg(rating), 1) from sarh_private.good_reviews() w where w.product_slug = p.slug), 'reviews', (select count(*) from sarh_private.good_reviews() w where w.product_slug = p.slug), 'voice', (select count(*) from public.sarh_feedback where product_slug = p.slug), 'connected', q.conn) order by p.sort_order, p.slug)
      from public.platform_products p cross join lateral (select count(*) as users, count(*) filter (where last_seen > now() - interval '30 days') as act, count(*) filter (where live and ar.paid) as paid, count(*) filter (where live and not ar.paid) as free, count(*) filter (where not live and trial_end > now()) as tri, count(*) filter (where not live and trial_end <= now()) as ended, count(*) filter (where trial_end is not null or in_app) as tried,
        count(*) filter (where in_app and last_seen > now() - interval '14 days' and joined_at < now() - interval '2 days') as kept, count(*) filter (where in_app and last_seen <= now() - interval '14 days') as lft, coalesce(bool_or(in_app), false) as conn from ar where ar.product_slug = p.slug) q where p.slug <> 'bundle' and p.active and p.status <> 'draft'), '[]'::jsonb),
    'sections', coalesce((select jsonb_agg(to_jsonb(x)) from (select product_slug, section, count(distinct device_id) as people, sum(hits) as hits from public.sarh_section_daily where day between p_from and p_to and (p_product is null or product_slug = p_product) group by 1, 2 order by 3 desc, 4 desc limit 14) x), '[]'::jsonb),
    'baskets', coalesce((select jsonb_agg(to_jsonb(x)) from (select case when o.total_iqd = 0 then 'free' when exists (select 1 from public.store_order_items i where i.order_id = o.id and i.product_slug = 'bundle') then 'bundle' when o.coupon_code is not null then 'coupon' else 'full' end as kind, count(*) as orders, sum(o.total_iqd) as iqd from public.store_orders o where o.status in ('paid', 'partially_refunded') and o.paid_at >= a and o.paid_at < z group by 1) x), '[]'::jsonb)) into r;
  return r;
end $$;

-- ============ 6ب. ما يستدعيه خادم صَرح باسم التطبيق، بعد أن يتحقق من جلسة صاحبه ============
create or replace function public.sarh_app_hello(p_product text, p_subject uuid, p_email text, p_name text, p_joined timestamptz, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_mail text := lower(btrim(p_email)); v_user uuid; o sarh_private.app_users%rowtype; v_add integer := 0; v_st text; v_src text; v_day date := (now() at time zone 'Asia/Baghdad')::date; begin
  perform sarh_private.require_service();
  if v_mail is null or v_mail !~ '@' or not exists (select 1 from public.store_products where slug = p_product and slug <> 'bundle') then return jsonb_build_object('status', 'none'); end if;
  select * into o from sarh_private.app_users where product_slug = p_product and subject = p_subject for update;
  -- الدقائق يحسبها الخادم من تتابع النبضات، فلا يستطيع جهاز أن يضخمها
  if found and now() - o.last_seen < interval '100 seconds' then v_add := least(100, extract(epoch from now() - o.last_seen)::integer); end if;
  insert into sarh_private.app_users as a (product_slug, subject, email, name, joined_at, seconds, trial_start, trial_end, plan, kind, os, browser) values (p_product, p_subject, v_mail, left(coalesce(p_name, ''), 60), p_joined, 0,
      case when p ->> 'trial_end' ~ '^\d{4}-' then coalesce(p_joined, now()) end, case when p ->> 'trial_end' ~ '^\d{4}-' then least((p ->> 'trial_end')::timestamptz, now() + interval '30 days') end, case when p ->> 'plan' in ('trial', 'paid', 'ended', 'stopped') then p ->> 'plan' else '' end,
      case when p ->> 'kind' in ('phone', 'tablet', 'laptop', 'computer') then p ->> 'kind' end, left(p ->> 'os', 12), left(p ->> 'browser', 12))
    on conflict (product_slug, subject) do update set email = excluded.email, name = case when excluded.name <> '' then excluded.name else a.name end, last_seen = now(), seconds = a.seconds + v_add, joined_at = coalesce(excluded.joined_at, a.joined_at), trial_start = coalesce(a.trial_start, excluded.trial_start), trial_end = coalesce(excluded.trial_end, a.trial_end), plan = case when excluded.plan <> '' then excluded.plan else a.plan end, kind = coalesce(excluded.kind, a.kind), os = coalesce(excluded.os, a.os), browser = coalesce(excluded.browser, a.browser);
  insert into sarh_private.app_user_daily as d (product_slug, subject, day, seconds) values (p_product, p_subject, v_day, v_add) on conflict (product_slug, subject, day) do update set seconds = d.seconds + v_add;
  v_st := sarh_private.app_live(p_product, p_subject); select id into v_user from auth.users where lower(email) = v_mail and email_confirmed_at is not null;
  if v_st <> 'active' then
    -- البريد نفسه مفعّل في صَرح، أو منحته الإدارة قبل أن يسجل: يُفتح له هنا بلا كود ولا ربط
    if v_user is not null and exists (select 1 from public.sarh_licenses where user_id = v_user and product_slug = p_product and status = 'active') and not exists (select 1 from sarh_private.suspended where user_id = v_user) then v_src := 'account';
    elsif exists (select 1 from sarh_private.waiting_grants where email = v_mail and product_slug = p_product) then v_src := 'admin'; end if;
    if v_src is not null then
      insert into sarh_private.app_activations (product_slug, subject, email, source, granted_by, user_id) values (p_product, p_subject, v_mail, v_src, (select actor from sarh_private.waiting_grants where email = v_mail and product_slug = p_product), v_user)
        on conflict (product_slug, subject) do update set source = excluded.source, granted_by = excluded.granted_by, code_id = null, entitlement_id = null, stopped_at = null, user_id = excluded.user_id, created_at = now();
      delete from sarh_private.waiting_grants where email = v_mail and product_slug = p_product; v_st := 'active'; end if;
  end if;
  return jsonb_build_object('status', v_st, 'admin', sarh_private.app_admin(p_product, v_mail), 'points', (select coalesce(sum(amount), 0) from sarh_private.points where email = v_mail),
    'replies', (select count(*) from public.sarh_feedback where email = v_mail and reply <> '' and (seen_at is null or seen_at < updated_at))); end $$;
create or replace function sarh_private.app_admin(p_product text, p_email text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from sarh_private.app_admins where product_slug = p_product and email = lower(p_email)) or exists (select 1 from auth.users u where lower(u.email) = lower(p_email) and u.email_confirmed_at is not null and (exists (select 1 from public.store_admins s where s.user_id = u.id) or exists (select 1 from public.platform_user_roles r where r.user_id = u.id and r.role_slug in ('owner', 'admin')))) $$;
create or replace function public.sarh_app_voice(p_product text, p_subject uuid, p_email text, p_name text, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$ begin
  perform sarh_private.require_service();
  if p ->> 'do' = 'mine' then update public.sarh_feedback set seen_at = now() where email = lower(p_email) and (seen_at is null or seen_at < updated_at);
    return jsonb_build_object('points', (select coalesce(sum(amount), 0) from sarh_private.points where email = lower(p_email)), 'feedback', coalesce((select jsonb_agg(to_jsonb(f) - 'subject' - 'user_id' - 'email' order by f.created_at desc) from (select * from public.sarh_feedback where email = lower(p_email) and product_slug = p_product order by created_at desc limit 50) f), '[]'::jsonb)); end if;
  return sarh_private.feedback_add(lower(p_email), p_name, (select id from auth.users where lower(email) = lower(p_email) and email_confirmed_at is not null), p_subject, p || jsonb_build_object('product', p_product)); end $$;
-- لوحة الأدمن داخل التطبيق نفسه: لمالك صَرح ومن يخوّله لهذا النظام
create or replace function public.sarh_app_admin(p_product text, p_email text, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_do text := p ->> 'do'; v_mail text := lower(p_email); v_actor uuid := (select id from auth.users where lower(email) = lower(p_email)); v jsonb; r text; begin
  perform sarh_private.require_service();
  if not sarh_private.app_admin(p_product, v_mail) then raise exception 'غير مصرح.' using errcode = '42501'; end if;
  if v_do = 'home' then return jsonb_build_object('people', coalesce((select jsonb_agg(to_jsonb(x) - 'id' - 'paid_iqd') from (select * from sarh_private.people(p_product) order by last_seen desc nulls last limit 2000) x), '[]'::jsonb), 'codes', sarh_private.code_log(p_product), 'online', (select count(*) from sarh_private.app_users where product_slug = p_product and last_seen > now() - interval '100 seconds'),
      'voice', coalesce((select jsonb_agg(to_jsonb(f) - 'user_id' - 'subject' order by f.created_at desc) from (select * from public.sarh_feedback where product_slug = p_product order by created_at desc limit 500) f), '[]'::jsonb));
  elsif v_do = 'grant' then r := sarh_private.grant_one(v_actor, p_product, p ->> 'email');
    insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, 'access_granted', 'product', p_product, jsonb_build_object('by', v_mail, 'email', p ->> 'email', 'from', 'app')); return jsonb_build_object('result', r);
  elsif v_do = 'code' then
    if coalesce((p ->> 'count')::integer, 1) not between 1 and 50 then raise exception 'من كود إلى 50.' using errcode = '22023'; end if;
    return jsonb_build_object('codes', sarh_private.make_codes(coalesce(v_actor, (select user_id from public.store_admins order by created_at limit 1)), p_product, coalesce((p ->> 'count')::integer, 1), 'من داخل التطبيق: ' || v_mail));
  end if; raise exception 'طلب غير معروف.' using errcode = '22023'; end $$;
create or replace function sarh_private.make_codes(p_actor uuid, p_product text, p_count integer, p_note text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; b bytea; s text; o jsonb := '[]'; begin
  for i in 1..p_count loop b := extensions.gen_random_bytes(16); s := 'SARH'; for j in 0..15 loop if j % 4 = 0 then s := s || '-'; end if; s := s || substr(c, get_byte(b, j) % 32 + 1, 1); end loop;
    insert into sarh_private.gift_codes (code_hash, product_slug, max_uses, created_by, kind, note, batch_id, preview) values (encode(extensions.digest(replace(s, '-', ''), 'sha256'), 'hex'), p_product, 1, p_actor, 'gift', left(p_note, 120), gen_random_uuid(), right(s, 4)); o := o || to_jsonb(s); end loop;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (p_actor, 'codes_generated', 'product', p_product, jsonb_build_object('count', p_count, 'note', p_note)); return o; end $$;

-- ============ 7. الصلاحيات والنسخة ============
do $$ declare f record; begin
  for f in select p.oid::regprocedure as s, p.proname as n, ns.nspname as ns from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace where (ns.nspname = 'sarh_private' and p.proname in ('code_hash', 'parts', 'app_live', 'require_user', 'feedback_add', 'give_points', 'good_reviews', 'access_rows', 'people', 'grant_one', 'code_log', 'stats', 'app_admin', 'make_codes'))
      or (ns.nspname = 'public' and p.proname in ('sarh_admin_suspend', 'sarh_admin_delete_account', 'sarh_request_delete_account', 'sarh_feedback_send', 'sarh_my_voice', 'sarh_feedback_agree', 'sarh_admin_feedback', 'sarh_admin_points', 'sarh_my_reviews', 'sarh_admin_people', 'sarh_admin_online', 'sarh_admin_grant', 'sarh_admin_stop_access', 'sarh_admin_delegate', 'sarh_admin_delegates', 'sarh_admin_voice', 'sarh_admin_erase', 'sarh_admin_code_log', 'sarh_admin_stats', 'submit_store_review', 'sarh_redeem_license',
        'sarh_app_activate', 'sarh_app_status', 'get_public_reviews', 'sarh_track', 'sarh_app_hello', 'sarh_app_voice', 'sarh_app_admin')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    if f.ns = 'public' then
      if f.n in ('sarh_app_hello', 'sarh_app_voice', 'sarh_app_admin') then execute format('grant execute on function %s to service_role', f.s);
      elsif f.n in ('sarh_app_activate', 'sarh_app_status', 'get_public_reviews', 'sarh_track') then execute format('grant execute on function %s to anon, authenticated, service_role', f.s);
      else execute format('grant execute on function %s to authenticated', f.s); end if; end if;
  end loop; end $$;
commit;
