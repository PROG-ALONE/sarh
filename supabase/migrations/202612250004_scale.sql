-- أداء ودقة عند آلاف المستخدمين. لا يحذف بيانات، ويعيد تعريف دوال قراءة الإدارة.
begin;
create index if not exists store_orders_paid_idx on public.store_orders (paid_at desc) where status in ('paid', 'partially_refunded');
create index if not exists store_orders_expiry_idx on public.store_orders (checkout_expires_at) where status = 'pending';
create index if not exists store_order_items_product_idx on public.store_order_items (product_slug, order_id);
create index if not exists sarh_requests_updated_idx on public.sarh_requests (updated_at desc);
create index if not exists sarh_messages_created_idx on public.sarh_messages (created_at desc);
create index if not exists sarh_messages_contact_idx on public.sarh_messages (lower(contact), created_at desc);

-- 1) الملخص: مرور واحد على جدول الاستخدام بدل مرور لكل يوم ولكل نظام
create or replace function public.sarh_admin_overview(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' set jit = off as $$
declare v_days integer := greatest(7, least(coalesce(p_days, 30), 365)); v_today date := (now() at time zone 'Asia/Baghdad')::date; v_since date; v_from timestamptz; v_out jsonb;
begin
  perform sarh_private.require_platform_admin();
  v_since := v_today - (v_days - 1); v_from := v_since::timestamp at time zone 'Asia/Baghdad';
  with use as materialized (select product_slug, day, device_id, views, opens from public.sarh_app_daily where day >= v_since),
  by_day as (select day, count(*) filter (where product_slug = 'sarh') as visitors, count(distinct device_id) filter (where product_slug <> 'sarh' and opens > 0) as active from use group by day),
  by_app as (select product_slug, count(*) filter (where o) as active, count(*) filter (where v) as views from (select product_slug, device_id, bool_or(opens > 0) as o, bool_or(views > 0) as v from use group by 1, 2) x group by 1),
  pay as materialized (select (paid_at at time zone 'Asia/Baghdad')::date as day, count(*) as orders, sum(total_iqd) as revenue from public.store_orders where status in ('paid', 'partially_refunded') and paid_at >= v_from group by 1),
  sold as (select product_slug, count(*) as sold, round(sum(net_iqd)) as revenue from sarh_private.sold_items(v_from) group by 1),
  inst as (select product_slug, count(*) as installs from public.sarh_app_devices where installed_at is not null group by 1),
  lic as (select product_slug, count(*) as licenses from public.sarh_licenses where status = 'active' group by 1)
  select jsonb_build_object('days', v_days,
    'totals', jsonb_build_object(
      'revenue_iqd', (select coalesce(sum(revenue), 0) from pay), 'orders_paid', (select coalesce(sum(orders), 0) from pay),
      'orders_pending', (select count(*) from public.store_orders where status = 'pending'),
      'accounts', (select count(*) from public.profiles), 'accounts_new', (select count(*) from public.profiles where created_at >= v_from),
      'visitors', (select count(distinct device_id) from use where product_slug = 'sarh'),
      'active_devices', (select count(distinct device_id) from use where product_slug <> 'sarh' and opens > 0),
      'installs', (select count(*) from public.sarh_app_devices where installed_at >= v_from),
      'licenses', (select coalesce(sum(licenses), 0) from lic),
      'messages_new', (select count(*) from public.sarh_messages where status = 'new'),
      'reviews_pending', (select count(*) from public.store_reviews where status = 'pending'),
      'refunds_open', (select count(*) from public.store_refund_requests where status in ('submitted', 'approved')),
      'requests_open', (select count(*) from public.sarh_requests where status in ('new', 'open')),
      'mail_failed', (select count(*) from public.store_activation_email_outbox where status in ('failed', 'failed_final'))),
    'series', (select jsonb_agg(jsonb_build_object('day', d::date, 'visitors', coalesce(b.visitors, 0), 'active', coalesce(b.active, 0), 'revenue', coalesce(p.revenue, 0), 'orders', coalesce(p.orders, 0)) order by d)
      from generate_series(v_since, v_today, interval '1 day') d left join by_day b on b.day = d::date left join pay p on p.day = d::date),
    'products', coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name, 'kind', p.kind, 'status', p.status,
        'active_devices', coalesce(a.active, 0), 'installs', coalesce(i.installs, 0), 'views', coalesce(a.views, 0), 'licenses', coalesce(l.licenses, 0), 'sold', coalesce(s.sold, 0), 'revenue_iqd', coalesce(s.revenue, 0)) order by p.sort_order, p.slug)
      from public.platform_products p left join by_app a on a.product_slug = p.slug left join inst i on i.product_slug = p.slug left join lic l on l.product_slug = p.slug left join sold s on s.product_slug = p.slug where p.slug <> 'bundle'), '[]'::jsonb)) into v_out;
  return v_out;
end $$;

-- 2) المبيعات محسوبة من كل الطلبات
create or replace function public.sarh_admin_sales(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' set jit = off as $$
declare v_days integer := greatest(7, least(coalesce(p_days, 30), 365)); v_today date := (now() at time zone 'Asia/Baghdad')::date; v_from timestamptz; v_wide date; v_out jsonb;
begin
  perform sarh_private.require_platform_admin();
  v_from := (v_today - (v_days - 1))::timestamp at time zone 'Asia/Baghdad'; v_wide := v_today - (2 * v_days - 1);
  with good as materialized (select o.id, o.user_id, o.total_iqd, o.discount_iqd, o.coupon_code, o.paid_at, (o.paid_at at time zone 'Asia/Baghdad')::date as day from public.store_orders o
      where o.status in ('paid', 'partially_refunded') and o.paid_at >= v_wide::timestamp at time zone 'Asia/Baghdad'),
  cur as materialized (select * from good where paid_at >= v_from),
  buyers as materialized (select user_id, count(*) as n, sum(total_iqd) as total from cur group by 1),
  baskets as (select items, count(*) as n, sum(total_iqd) as total from (select c.total_iqd, (select string_agg(i.label, ' + ' order by i.label) from public.store_order_items i where i.order_id = c.id) as items from cur c) x group by 1)
  select jsonb_build_object('days', v_days,
    'revenue_iqd', (select coalesce(sum(total_iqd), 0) from cur), 'paid', (select count(*) from cur), 'discount_iqd', (select coalesce(sum(discount_iqd), 0) from cur),
    'tried', (select count(*) from public.store_orders where coalesce(paid_at, created_at) >= v_from),
    'buyers', (select count(*) from buyers), 'returning', (select count(*) from buyers where n > 1),
    'series', (select jsonb_agg(jsonb_build_object('day', d::date, 'revenue', coalesce(g.r, 0), 'orders', coalesce(g.n, 0), 'discount', coalesce(g.x, 0)) order by d) from generate_series(v_wide, v_today, interval '1 day') d
      left join (select day, sum(total_iqd) r, count(*) n, sum(discount_iqd) x from good group by day) g on g.day = d::date),
    'top_buyers', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'orders', b.n, 'total_iqd', b.total) order by b.total desc) from (select * from buyers order by total desc limit 8) b join auth.users u on u.id = b.user_id), '[]'::jsonb),
    'baskets', coalesce((select jsonb_agg(jsonb_build_object('items', items, 'orders', n, 'total_iqd', total) order by total desc) from (select * from baskets order by total desc limit 7) b), '[]'::jsonb),
    'coupons', coalesce((select jsonb_agg(jsonb_build_object('code', coupon_code, 'orders', n, 'total_iqd', total) order by total desc) from (select coupon_code, count(*) n, sum(total_iqd) total from cur where coupon_code is not null group by 1 order by 3 desc limit 20) c), '[]'::jsonb)) into v_out;
  return v_out;
end $$;

-- 3) البحث في الطلبات والحسابات يجري في القاعدة، فيصل إلى الأقدم أيضاً
drop function if exists public.sarh_admin_orders(text, integer);
create or replace function public.sarh_admin_orders(p_product text default null, p_limit integer default 100, p_query text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(btrim(left(coalesce(p_query, ''), 80))), ''); v_like text;
begin
  perform sarh_private.require_admin();
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select o.id, o.status, o.subtotal_iqd, o.discount_iqd, o.total_iqd, o.coupon_code, o.wayl_reference_id as reference, o.created_at, o.paid_at, u.email,
      (select jsonb_agg(i.label order by i.label) from public.store_order_items i where i.order_id = o.id) as items
    from public.store_orders o join auth.users u on u.id = o.user_id
    where (p_product is null or exists (select 1 from public.store_order_items i where i.order_id = o.id and i.product_slug = p_product))
      and (v_q is null or lower(u.email) like v_like or lower(o.wayl_reference_id) like v_like or lower(coalesce(o.coupon_code, '')) like v_like or o.id::text like v_like)
    order by o.created_at desc limit greatest(1, least(coalesce(p_limit, 100), 500))) x), '[]'::jsonb);
end $$;

drop function if exists public.sarh_admin_list_users();
create or replace function public.sarh_admin_list_users(p_query text default null, p_limit integer default 200)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(btrim(left(coalesce(p_query, ''), 80))), ''); v_like text;
begin
  perform sarh_private.require_platform_admin();
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'username', u.username,
      'roles', coalesce((select jsonb_agg(r.role_slug) from public.platform_user_roles r where r.user_id = u.id), '[]'::jsonb),
      'is_store_admin', exists (select 1 from public.store_admins sa where sa.user_id = u.id),
      'spent_iqd', (select coalesce(sum(o.total_iqd), 0) from public.store_orders o where o.user_id = u.id and o.status in ('paid', 'partially_refunded'))) order by u.staff desc, u.created_at desc)
    from (select a.id, a.email, a.created_at, p.username, (exists (select 1 from public.platform_user_roles r where r.user_id = a.id) or exists (select 1 from public.store_admins s where s.user_id = a.id)) as staff
      from auth.users a left join public.profiles p on p.id = a.id
      where v_q is null or lower(a.email) like v_like or lower(coalesce(p.username, '')) like v_like
      order by staff desc, a.created_at desc limit greatest(1, least(coalesce(p_limit, 200), 10000))) u), '[]'::jsonb);
end $$;

-- 4) ملف العميل كامل من مصدره
CREATE OR REPLACE FUNCTION public.sarh_admin_customer(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid;
begin
  perform sarh_private.require_platform_admin();
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  return jsonb_build_object('user_id', v_user,
    'licenses', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'product_slug', l.product_slug, 'kind', l.kind, 'status', l.status, 'issued_at', l.issued_at) order by l.issued_at desc) from public.sarh_licenses l where l.user_id = v_user), '[]'::jsonb),
    'codes', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'product_slug', e.product_slug, 'status', e.status, 'preview', e.activation_code_preview, 'issued_at', e.issued_at,
      'mail', (select q.status from public.store_activation_email_outbox q where q.entitlement_id = e.id)) order by e.issued_at desc) from public.store_entitlements e where e.user_id = v_user), '[]'::jsonb),
    'user', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'username', p.username,
        'roles', coalesce((select jsonb_agg(r.role_slug) from public.platform_user_roles r where r.user_id = u.id), '[]'::jsonb), 'is_store_admin', exists (select 1 from public.store_admins a where a.user_id = u.id))
      from auth.users u left join public.profiles p on p.id = u.id where u.id = v_user),
    'orders', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select o.id, o.status, o.total_iqd, o.created_at, (select jsonb_agg(i.label order by i.label) from public.store_order_items i where i.order_id = o.id) as items
      from public.store_orders o where o.user_id = v_user order by o.created_at desc limit 12) x), '[]'::jsonb),
    'paid_iqd', (select coalesce(sum(total_iqd), 0) from public.store_orders where user_id = v_user and status in ('paid', 'partially_refunded')),
    'paid_count', (select count(*) from public.store_orders where user_id = v_user and status in ('paid', 'partially_refunded')),
    'messages', (select count(*) from public.sarh_messages where lower(contact) = lower(btrim(p_email))),
    'requests', (select count(*) from public.sarh_requests where user_id = v_user),
    'last_active', (select max(created_at) from public.sarh_license_events where user_id = v_user));
end $function$;

-- 5) ما ينتظر رداً يسبق المنتهي، فلا يختفي خلف حد القائمة
CREATE OR REPLACE FUNCTION public.sarh_admin_requests()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform sarh_private.require_platform_admin();
  return coalesce((select jsonb_agg(x.j order by x.live desc, x.updated_at desc) from (
    select r.updated_at, r.status in ('new', 'open') as live, sarh_private.request_json(r.id) || jsonb_build_object('proof', r.proof - 'account_id', 'email', coalesce(u.email, r.current_email), 'user_id', r.user_id,
      'username', (select username from public.profiles where id = r.user_id),
      'license', (select l.status from public.sarh_licenses l where l.user_id = r.user_id and l.product_slug = r.product_slug order by (l.status = 'active') desc limit 1),
      'link_sent', exists (select 1 from sarh_private.email_changes c where c.request_id = r.id and c.used_at is null and c.expires_at > now())) as j
    from public.sarh_requests r left join auth.users u on u.id = r.user_id order by r.status in ('new', 'open') desc, r.updated_at desc limit 300) x), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.sarh_admin_messages(p_status text DEFAULT NULL::text, p_product text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform sarh_private.require_platform_admin();
  return coalesce((select jsonb_agg(to_jsonb(m) order by (m.status <> 'done') desc, m.created_at desc) from (
    select id, name, contact, topic, product_slug, message, status, note, created_at from public.sarh_messages
    where (p_status is null or status = p_status) and (p_product is null or product_slug = p_product) order by (status <> 'done') desc, created_at desc limit 300) m), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.get_store_activation_email_statuses()
 RETURNS TABLE(entitlement_id uuid, order_id uuid, product_slug text, license_status text, delivery_status text, attempts integer, last_attempt_at timestamp with time zone, last_error text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if auth.uid() is null or not exists (
    select 1 from public.store_admins where user_id = auth.uid()
  ) then
    raise exception 'غير مصرح.' using errcode = '42501';
  end if;
  return query
  select e.id, e.order_id, e.product_slug, e.status, coalesce(q.status, 'not_queued'),
         coalesce(q.attempts, 0), q.last_attempt_at, q.last_error
  from public.store_entitlements e
  left join public.store_activation_email_outbox q on q.entitlement_id = e.id
  order by (e.status <> 'revoked' and coalesce(q.status, '') in ('failed', 'failed_final')) desc, e.issued_at desc limit 100;
end;
$function$;

-- 6) إحصاء التطبيق
CREATE OR REPLACE FUNCTION public.sarh_admin_app_stats(p_product text, p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET jit TO off
AS $function$
declare v_days integer := greatest(7, least(coalesce(p_days, 30), 365)); v_today date := (now() at time zone 'Asia/Baghdad')::date; v_since date;
begin
  perform sarh_private.require_platform_admin();
  if not exists (select 1 from public.platform_products where slug = p_product) then raise exception 'المنتج غير موجود.' using errcode = '22023'; end if;
  v_since := v_today - (v_days - 1);
  return jsonb_build_object('product_slug', p_product, 'days', v_days,
    'active_today', (select count(*) from public.sarh_app_daily where product_slug = p_product and opens > 0 and day = v_today),
    'active_7', (select count(distinct device_id) from public.sarh_app_daily where product_slug = p_product and opens > 0 and day > v_today - 7),
    'active_30', (select count(distinct device_id) from public.sarh_app_daily where product_slug = p_product and opens > 0 and day > v_today - 30),
    'installs', (select count(*) from public.sarh_app_devices where product_slug = p_product and installed_at is not null),
    'installs_period', (select count(*) from public.sarh_app_devices where product_slug = p_product and installed_at >= v_since),
    'downloads', (select count(*) from public.sarh_app_devices where product_slug = p_product and downloaded_at is not null),
    'page_visitors', (select count(distinct device_id) from public.sarh_app_daily where product_slug = p_product and views > 0 and day >= v_since),
    'trials', (select count(*) from public.sarh_trials where product_slug = p_product),
    'trials_active', (select count(*) from public.sarh_trials t where t.product_slug = p_product and t.started_at > now() - interval '48 hours'),
    'licenses', (select count(*) from public.sarh_licenses where product_slug = p_product and status = 'active'),
    'licenses_paid', (select count(*) from public.sarh_licenses where product_slug = p_product and status = 'active' and kind = 'paid'),
    'sold', (select count(*) from sarh_private.sold_items(v_since) where product_slug = p_product),
    'revenue_iqd', (select coalesce(round(sum(net_iqd)), 0) from sarh_private.sold_items(v_since) where product_slug = p_product),
    'rating', (select coalesce(round(avg(rating), 1), 0) from public.store_reviews where product_slug = p_product and status = 'approved'),
    'reviews', (select count(*) from public.store_reviews where product_slug = p_product and status = 'approved'),
    'codes_ready', (select count(*) from sarh_private.gift_codes where product_slug = p_product and not disabled and use_count < max_uses and (expires_at is null or expires_at > now())),
    'codes_used', (select coalesce(sum(use_count), 0) from sarh_private.gift_codes where product_slug = p_product),
    'platforms', (select coalesce(jsonb_object_agg(platform, n), '{}'::jsonb) from (select platform, count(*) n from public.sarh_app_devices where product_slug = p_product and last_seen >= v_since group by platform) x),
    'series', (select jsonb_agg(jsonb_build_object('day', d::date, 'active', coalesce(a.active, 0), 'views', coalesce(a.views, 0), 'installs', coalesce(x.n, 0)) order by d) from generate_series(v_since, v_today, interval '1 day') d
      left join (select day, count(*) filter (where opens > 0) as active, count(*) filter (where views > 0) as views from public.sarh_app_daily where product_slug = p_product and day >= v_since group by day) a on a.day = d::date
      left join (select (installed_at at time zone 'Asia/Baghdad')::date as day, count(*) as n from public.sarh_app_devices where product_slug = p_product and installed_at is not null group by 1) x on x.day = d::date));
end $function$;

-- 7) من دفع بعد انتهاء مهلة الطلب دفع فعلاً: يصدر كوده ولا يُهمل ماله.
--    كل شروط المطابقة (المرجع والمبلغ والعملة وحالة Wayl) باقية.
CREATE OR REPLACE FUNCTION public.complete_store_order(p_reference_id text, p_wayl_link_id text, p_wayl_code text, p_wayl_status text, p_total_iqd integer, p_currency text, p_completed_at timestamp with time zone, p_entitlements jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare
  v_order public.store_orders%rowtype;
  v_expected integer;
  v_received integer;
  v_expected_slugs text[];
  v_coupon_code text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'الطلب غير مصرح به.' using errcode = '42501';
  end if;
  select * into v_order
  from public.store_orders
  where wayl_reference_id = p_reference_id
  for update;
  if not found then
    raise exception 'لم يُعثر على الطلب.' using errcode = 'P0002';
  end if;
  if v_order.status = 'paid' then
    return jsonb_build_object('completed', true, 'duplicate', true, 'order_id', v_order.id);
  end if;
  if v_order.status not in ('pending', 'cancelled')
     or p_wayl_status <> 'Complete'
     or p_currency <> 'IQD'
     or p_total_iqd <> v_order.total_iqd
     or p_completed_at is null then
    raise exception 'بيانات الدفع لا تطابق الطلب المعلّق.' using errcode = '22023';
  end if;

  select array_agg(distinct s) into v_expected_slugs
  from (
    select i.product_slug as s from public.store_order_items i
    where i.order_id = v_order.id and i.product_slug <> 'bundle'
    union all
    select unnest(array['dhura', 'khizana', 'mihwer', 'myschool'])
    where exists (select 1 from public.store_order_items i
                  where i.order_id = v_order.id and i.product_slug = 'bundle')
  ) expected;
  v_expected := coalesce(cardinality(v_expected_slugs), 0);
  select count(distinct e ->> 'product_slug')
  into v_received
  from jsonb_array_elements(coalesce(p_entitlements, '[]'::jsonb)) as e;
  if v_received <> v_expected
     or exists (
       select 1
       from unnest(v_expected_slugs) as expected(product_slug)
       where not exists (
         select 1 from jsonb_array_elements(coalesce(p_entitlements, '[]'::jsonb)) as e
         where e ->> 'product_slug' = expected.product_slug
       )
     )
     or exists (
       select 1
       from jsonb_array_elements(coalesce(p_entitlements, '[]'::jsonb)) as e
       where not (e ->> 'product_slug' = any(v_expected_slugs))
     )
     or exists (
       select 1
       from jsonb_array_elements(coalesce(p_entitlements, '[]'::jsonb)) as e
       where coalesce(e ->> 'product_slug', '') = ''
          or coalesce(e ->> 'activation_code_hash', '') !~ '^[0-9a-f]{64}$'
          or coalesce(e ->> 'activation_code_ciphertext', '') = ''
          or coalesce(e ->> 'activation_code_iv', '') = ''
          or coalesce(e ->> 'activation_code_preview', '') = ''
     ) then
    raise exception 'بيانات أكواد التفعيل غير مكتملة.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_entitlements, '[]'::jsonb)) as e
    where not exists (
      select 1 from public.store_products p
      where p.slug = e ->> 'product_slug' and p.active and p.slug <> 'bundle'
    )
  ) then
    raise exception 'كود تفعيل لمنتج غير صالح.' using errcode = '22023';
  end if;

  update public.store_orders
  set status = 'paid',
      wayl_link_id = p_wayl_link_id,
      wayl_code = p_wayl_code,
      wayl_status = p_wayl_status,
      paid_at = p_completed_at,
      updated_at = now()
  where id = v_order.id;

  if v_order.coupon_code is not null then
    update public.store_coupons
    set reserved_count = greatest(0, reserved_count - 1),
        redeemed_count = redeemed_count + 1
    where code = v_order.coupon_code;
  end if;

  insert into public.store_entitlements (
    user_id, order_id, product_slug, activation_code_hash,
    activation_code_ciphertext, activation_code_iv, activation_code_preview
  )
  select v_order.user_id, v_order.id, e ->> 'product_slug',
         e ->> 'activation_code_hash', e ->> 'activation_code_ciphertext',
         e ->> 'activation_code_iv', e ->> 'activation_code_preview'
  from jsonb_array_elements(p_entitlements) as e
  on conflict (order_id, product_slug) do nothing;

  return jsonb_build_object('completed', true, 'duplicate', false, 'order_id', v_order.id);
end;
$function$;

-- 8) إغراق الرسائل من زوار مجهولين لا يمنع أصحاب الحسابات من المراسلة
CREATE OR REPLACE FUNCTION public.submit_contact_message(p_name text, p_contact text, p_topic text, p_message text, p_product text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_name text := btrim(coalesce(p_name, '')); v_contact text := btrim(coalesce(p_contact, '')); v_message text := btrim(coalesce(p_message, ''));
begin
  if char_length(v_name) not between 2 and 80 then raise exception 'اكتب اسمك.' using errcode = '22023'; end if;
  if char_length(v_contact) not between 3 and 120 then raise exception 'اكتب وسيلة نردّ عليك بها.' using errcode = '22023'; end if;
  if char_length(v_message) not between 5 and 2000 then raise exception 'اكتب رسالتك في 5 إلى 2000 حرف.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sarh-contact', 0));
  if (select count(*) from public.sarh_messages where lower(contact) = lower(v_contact) and created_at > now() - interval '1 hour') >= 4
     or (auth.uid() is null and (select count(*) from public.sarh_messages where user_id is null and created_at > now() - interval '1 hour') >= 200) then
    raise exception 'وصلت رسائل كثيرة خلال ساعة. أعد المحاولة لاحقاً.' using errcode = '22023'; end if;
  insert into public.sarh_messages (user_id, name, contact, topic, message, product_slug)
  values (auth.uid(), v_name, v_contact, case when p_topic in ('buy', 'activation', 'problem', 'business') then p_topic else 'other' end, v_message,
    (select slug from public.platform_products where slug = p_product)) returning id into v_id;
  return jsonb_build_object('reference', upper(left(replace(v_id::text, '-', ''), 8)));
end $function$;

revoke all on function public.sarh_admin_sales(integer), public.sarh_admin_orders(text, integer, text), public.sarh_admin_list_users(text, integer) from public, anon;
grant execute on function public.sarh_admin_sales(integer), public.sarh_admin_orders(text, integer, text), public.sarh_admin_list_users(text, integer) to authenticated;
-- 9) دوال الخادم لا تُستدعى من المتصفح أصلاً (كانت ترفض من داخلها، والآن من بابها)
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('create_store_order', 'complete_store_order', 'cancel_store_order', 'claim_store_activation_email', 'finish_store_activation_email') loop
    execute format('revoke all on function %s from public, anon, authenticated', f); execute format('grant execute on function %s to service_role', f);
  end loop; end $$;
commit;
