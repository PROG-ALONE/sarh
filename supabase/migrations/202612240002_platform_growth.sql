-- صَرح — توسعة المنصة: كتالوج يُدار من اللوحة (تطبيقات وكتب)، خصومات على السعر،
-- أكواد تفعيل لكل منتج، قياس الاستخدام والتنزيلات، ورسائل التواصل.
-- لا يحذف هذا الملف أي بيانات. الصلاحيات كلها تُفحص داخل الخادم.
begin;

-- ===========================================================================
-- 1) الكتالوج
-- ===========================================================================
alter table public.platform_products
  add column if not exists kind text not null default 'app',
  add column if not exists status text not null default 'published',
  add column if not exists tagline text not null default '',
  add column if not exists category text not null default '',
  add column if not exists accent text not null default '#24408e',
  add column if not exists app_url text,
  add column if not exists video_url text,
  add column if not exists author text not null default '',
  add column if not exists pages integer,
  add column if not exists gallery jsonb not null default '[]'::jsonb,
  add column if not exists features jsonb not null default '[]'::jsonb,
  add column if not exists audience jsonb not null default '[]'::jsonb,
  add column if not exists faq jsonb not null default '[]'::jsonb,
  add column if not exists file_path text;

alter table public.platform_products
  drop constraint if exists platform_products_kind_check,
  drop constraint if exists platform_products_status_check,
  drop constraint if exists platform_products_accent_check;
alter table public.platform_products
  add constraint platform_products_kind_check check (kind in ('app', 'book')),
  add constraint platform_products_status_check check (status in ('draft', 'soon', 'published')),
  add constraint platform_products_accent_check check (accent ~ '^#[0-9a-fA-F]{6}$');

-- البذرة القديمة وضعت المعرّف مكان الاسم.
update public.platform_products p set name = n.name
from (values ('khizana', 'خِزانة'), ('dhura', 'ذُرى'), ('darb', 'دَرْب'), ('mihwer', 'مِحوَر'), ('bundle', 'الباقة الكاملة')) as n(slug, name)
where p.slug = n.slug and p.name = p.slug;

-- كُرّاس يجمع دَرْب ونظام درجاتي. المعرّف التقني يبقى myschool لأن التطبيق يرسله إلى خادم التراخيص.
update public.platform_products set name = 'كُرّاس', price_iqd = 65000, accent = '#1a2550', updated_at = now() where slug = 'myschool';
update public.store_products set price_iqd = 65000, active = true where slug = 'myschool';
update public.platform_products set active = false, updated_at = now() where slug = 'darb';
update public.store_products set active = false where slug = 'darb';
insert into public.sarh_licenses (user_id, product_slug, kind, source_key, issued_at)
select l.user_id, 'myschool', l.kind, 'merge:' || l.id, l.issued_at from public.sarh_licenses l
where l.product_slug = 'darb' and l.status = 'active' on conflict (source_key) do nothing;
update public.platform_products p set sort_order = o.n
from (values ('khizana', 10), ('dhura', 20), ('myschool', 30), ('mihwer', 40), ('bundle', 90)) as o(slug, n)
where p.slug = o.slug and p.sort_order = 0;

insert into public.platform_products (slug, name, price_iqd, active, status, sort_order, accent)
values ('rukhba', 'رُكبة', 0, true, 'soon', 60, '#2f5bff')
on conflict (slug) do nothing;
insert into public.store_products (slug, price_iqd, active) values ('rukhba', 0, false)
on conflict (slug) do nothing;

-- ===========================================================================
-- 2) خصم على سعر المنتج نفسه (بلا كود)
-- ===========================================================================
create table if not exists public.store_product_sales (
  product_slug text primary key references public.store_products (slug) on delete cascade,
  sale_type text not null check (sale_type in ('percent', 'fixed')),
  sale_value integer not null check (sale_value > 0),
  label text not null default '' check (char_length(label) <= 60),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (sale_type <> 'percent' or sale_value <= 90),
  check (starts_at is null or ends_at is null or ends_at > starts_at)
);
alter table public.store_product_sales enable row level security;
revoke all on public.store_product_sales from public, anon, authenticated;

create or replace function sarh_private.effective_price(p_slug text)
returns integer language sql stable security definer set search_path = '' as $$
  select case
    when s.product_slug is null then p.price_iqd
    when s.sale_type = 'percent' then greatest(least(p.price_iqd, 1000), p.price_iqd - floor(p.price_iqd * s.sale_value / 100.0)::integer)
    else greatest(least(p.price_iqd, 1000), p.price_iqd - s.sale_value)
  end
  from public.store_products p
  left join public.store_product_sales s on s.product_slug = p.slug and s.active
    and (s.starts_at is null or s.starts_at <= now())
    and (s.ends_at is null or s.ends_at > now())
  where p.slug = p_slug
$$;
revoke all on function sarh_private.effective_price(text) from public, anon, authenticated;

create or replace function public.validate_store_coupon(p_code text, p_products text[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_products text[];
  v_product_count integer;
  v_subtotal integer;
  v_coupon public.store_coupons%rowtype;
  v_discount integer;
begin
  if v_code = '' then
    return jsonb_build_object('valid', false, 'message', 'اكتب كود الخصم أولاً.');
  end if;

  select array_agg(distinct btrim(product_slug))
  into v_products
  from unnest(coalesce(p_products, array[]::text[])) as products(product_slug)
  where btrim(product_slug) <> '';

  if coalesce(cardinality(v_products), 0) = 0 then
    return jsonb_build_object('valid', false, 'message', 'اختر منتجاً واحداً على الأقل.');
  end if;

  select count(*), coalesce(sum(sarh_private.effective_price(slug)), 0)
  into v_product_count, v_subtotal
  from public.store_products
  where slug = any(v_products) and active;

  if v_product_count <> cardinality(v_products) then
    return jsonb_build_object('valid', false, 'message', 'تعذّر التحقق من المنتجات المحددة.');
  end if;

  select *
  into v_coupon
  from public.store_coupons
  where code = v_code;

  if not found or not v_coupon.active then
    return jsonb_build_object('valid', false, 'message', 'كود الخصم غير صالح أو غير مفعّل.');
  end if;
  if v_coupon.valid_from is not null and v_coupon.valid_from > now() then
    return jsonb_build_object('valid', false, 'message', 'لم يبدأ تفعيل هذا الكود بعد.');
  end if;
  if v_coupon.valid_until is not null and v_coupon.valid_until <= now() then
    return jsonb_build_object('valid', false, 'message', 'انتهت صلاحية كود الخصم.');
  end if;
  if v_coupon.max_redemptions is not null and v_coupon.redeemed_count >= v_coupon.max_redemptions then
    return jsonb_build_object('valid', false, 'message', 'اكتمل عدد مرات استخدام هذا الكود.');
  end if;
  if v_subtotal < v_coupon.min_subtotal_iqd then
    return jsonb_build_object('valid', false, 'message', 'السلة لا تحقق الحد الأدنى لهذا الكود.');
  end if;
  if exists (select 1 from public.store_coupon_products where code = v_code)
    and exists (
      select 1
      from unnest(v_products) as selected(product_slug)
      where not exists (
        select 1
        from public.store_coupon_products
        where code = v_code and product_slug = selected.product_slug
      )
    ) then
    return jsonb_build_object('valid', false, 'message', 'هذا الكود لا ينطبق على كل المنتجات المحددة.');
  end if;

  v_discount := case
    when v_coupon.discount_type = 'percent'
      then floor(v_subtotal * least(v_coupon.discount_value, 100)::numeric / 100)::integer
    else least(v_subtotal, v_coupon.discount_value)
  end;

  return jsonb_build_object(
    'valid', true,
    'code', v_code,
    'subtotal_iqd', v_subtotal,
    'discount_iqd', v_discount,
    'total_iqd', greatest(0, v_subtotal - v_discount)
  );
end;
$$;

create or replace function public.create_store_order(
  p_user_id uuid,
  p_product_slugs text[],
  p_coupon_code text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_products text[];
  v_all_products text[] := array['dhura', 'khizana', 'mihwer', 'myschool'];
  v_product_count integer;
  v_subtotal integer;
  v_discount integer := 0;
  v_total integer;
  v_code text := nullif(upper(btrim(coalesce(p_coupon_code, ''))), '');
  v_coupon public.store_coupons%rowtype;
  v_order public.store_orders%rowtype;
  v_order_id uuid;
  v_reference_id text;
  v_items jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'الطلب غير مصرح به.' using errcode = '42501';
  end if;
  if p_user_id is null or p_idempotency_key is null then
    raise exception 'بيانات الطلب غير مكتملة.' using errcode = '22023';
  end if;
  with expired as (
    update public.store_orders
    set status = 'cancelled', updated_at = now()
    where status = 'pending' and checkout_expires_at <= now()
    returning coupon_code
  ), released as (
    select coupon_code, count(*)::integer as amount
    from expired
    where coupon_code is not null
    group by coupon_code
  )
  update public.store_coupons c
  set reserved_count = greatest(0, c.reserved_count - released.amount)
  from released
  where c.code = released.coupon_code;

  perform pg_advisory_xact_lock(hashtext(p_user_id::text || p_idempotency_key::text));
  select * into v_order
  from public.store_orders
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    select coalesce(jsonb_agg(jsonb_build_object(
      'product_slug', i.product_slug,
      'label', i.label,
      'unit_price_iqd', i.unit_price_iqd,
      'quantity', i.quantity
    ) order by i.label), '[]'::jsonb)
    into v_items
    from public.store_order_items i where i.order_id = v_order.id;
    return jsonb_build_object(
      'id', v_order.id,
      'reference_id', v_order.wayl_reference_id,
      'status', v_order.status,
      'checkout_url', v_order.checkout_url,
      'subtotal_iqd', v_order.subtotal_iqd,
      'discount_iqd', v_order.discount_iqd,
      'total_iqd', v_order.total_iqd,
      'coupon_code', v_order.coupon_code,
      'items', v_items
    );
  end if;

  if coalesce(cardinality(p_product_slugs), 0) = 0 then
    raise exception 'اختر منتجاً واحداً على الأقل.' using errcode = '22023';
  end if;
  if cardinality(p_product_slugs) <> (
    select count(distinct btrim(s)) from unnest(p_product_slugs) as input(s) where btrim(s) <> ''
  ) then
    raise exception 'قائمة المنتجات تحتوي على تكرار أو قيمة فارغة.' using errcode = '22023';
  end if;
  select array_agg(distinct btrim(s) order by btrim(s))
  into v_products
  from unnest(p_product_slugs) as input(s)
  where btrim(s) <> '';

  -- أنظمة الباقة معاً تساوي سعرها، حتى لو كان في السلة كتاب أو تطبيق آخر.
  if v_products @> v_all_products then
    v_products := array['bundle'] || array(
      select x from unnest(v_products) as x
      where x <> all(v_all_products) and x <> 'bundle' order by x);
  elsif 'bundle' = any(v_products) and v_products && v_all_products then
    raise exception 'لا يمكن جمع الباقة مع أحد منتجاتها.' using errcode = '22023';
  end if;

  select count(*), coalesce(sum(sarh_private.effective_price(slug)), 0)
  into v_product_count, v_subtotal
  from public.store_products
  where slug = any(v_products) and active;
  if v_product_count <> cardinality(v_products) then
    raise exception 'تعذّر التحقق من المنتجات المحددة.' using errcode = '22023';
  end if;

  if v_code is not null then
    select * into v_coupon
    from public.store_coupons
    where code = v_code
    for update;
    if not found or not v_coupon.active then
      raise exception 'كود الخصم غير صالح أو غير مفعّل.' using errcode = '22023';
    end if;
    if (v_coupon.valid_from is not null and v_coupon.valid_from > now())
       or (v_coupon.valid_until is not null and v_coupon.valid_until <= now())
       or v_subtotal < v_coupon.min_subtotal_iqd
       or (v_coupon.max_redemptions is not null and v_coupon.redeemed_count + v_coupon.reserved_count >= v_coupon.max_redemptions) then
      raise exception 'كود الخصم منتهي أو لا ينطبق على السلة.' using errcode = '22023';
    end if;
    if exists (select 1 from public.store_coupon_products where code = v_code)
       and exists (
         select 1
         from unnest(v_products) as selected(product_slug)
         where not exists (
           select 1 from public.store_coupon_products cp
           where cp.code = v_code and cp.product_slug = selected.product_slug
         )
       ) then
      raise exception 'كود الخصم لا ينطبق على كل المنتجات المحددة.' using errcode = '22023';
    end if;
    v_discount := case
      when v_coupon.discount_type = 'percent'
        then floor(v_subtotal * least(v_coupon.discount_value, 100)::numeric / 100)::integer
      else least(v_subtotal, v_coupon.discount_value)
    end;
  end if;
  v_total := greatest(0, v_subtotal - v_discount);
  if v_total < 1000 then
    raise exception 'قيمة الدفع أقل من الحد الأدنى لـWayl.' using errcode = '22023';
  end if;

  v_order_id := gen_random_uuid();
  v_reference_id := 'SARH-' || upper(replace(v_order_id::text, '-', ''));
  insert into public.store_orders (
    id, user_id, idempotency_key, status, subtotal_iqd, discount_iqd, total_iqd,
    coupon_code, wayl_reference_id, checkout_expires_at
  ) values (
    v_order_id, p_user_id, p_idempotency_key, 'pending', v_subtotal, v_discount, v_total,
    v_code, v_reference_id, now() + interval '24 hours'
  );
  insert into public.store_order_items (order_id, product_slug, label, unit_price_iqd)
  select v_order_id, p.slug,
    case when p.slug = 'bundle' then 'الباقة الكاملة'
      else coalesce((select pp.name from public.platform_products pp where pp.slug = p.slug), p.slug) end,
    sarh_private.effective_price(p.slug)
  from public.store_products p
  where p.slug = any(v_products) and p.active;

  if v_code is not null then
    update public.store_coupons
    set reserved_count = reserved_count + 1
    where code = v_code;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'product_slug', i.product_slug,
    'label', i.label,
    'unit_price_iqd', i.unit_price_iqd,
    'quantity', i.quantity
  ) order by i.label), '[]'::jsonb)
  into v_items
  from public.store_order_items i where i.order_id = v_order_id;
  return jsonb_build_object(
    'id', v_order_id,
    'reference_id', v_reference_id,
    'status', 'pending',
    'subtotal_iqd', v_subtotal,
    'discount_iqd', v_discount,
    'total_iqd', v_total,
    'coupon_code', v_code,
    'items', v_items
  );
end;
$$;

create or replace function public.complete_store_order(
  p_reference_id text,
  p_wayl_link_id text,
  p_wayl_code text,
  p_wayl_status text,
  p_total_iqd integer,
  p_currency text,
  p_completed_at timestamptz,
  p_entitlements jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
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
  if v_order.status <> 'pending'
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
$$;

create or replace function public.get_store_catalog()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', p.slug, 'kind', p.kind, 'status', p.status, 'name', p.name,
    'tagline', p.tagline, 'description', p.description, 'category', p.category,
    'accent', p.accent, 'app_url', p.app_url, 'video_url', p.video_url,
    'author', p.author, 'pages', p.pages, 'image_url', p.image_url,
    'gallery', p.gallery, 'features', p.features, 'audience', p.audience, 'faq', p.faq,
    'featured', p.featured, 'sort_order', p.sort_order,
    'buyable', coalesce(sp.active, false) and coalesce(sp.price_iqd, 0) >= 1000 and p.status = 'published',
    'price_iqd', coalesce(sp.price_iqd, p.price_iqd),
    'final_price_iqd', coalesce(sarh_private.effective_price(p.slug), p.price_iqd),
    'sale_label', case when sarh_private.effective_price(p.slug) < sp.price_iqd then s.label end,
    'sale_ends_at', case when sarh_private.effective_price(p.slug) < sp.price_iqd then s.ends_at end
  ) order by p.sort_order, p.slug), '[]'::jsonb)
  from public.platform_products p
  left join public.store_products sp on sp.slug = p.slug
  left join public.store_product_sales s on s.product_slug = p.slug
  where p.active and p.status <> 'draft'
$$;

create or replace function sarh_private.require_platform_admin()
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.sarh_is_platform_admin() then
    raise exception 'غير مصرح.' using errcode = '42501';
  end if;
  return auth.uid();
end $$;
create or replace function sarh_private.is_owner(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.store_admins where user_id = p_user)
      or exists (select 1 from public.platform_user_roles where user_id = p_user and role_slug = 'owner')
$$;
-- مسار داخل الموقع، أو رابط https فقط: يمنع javascript: وdata:
create or replace function sarh_private.safe_url(p_value text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := nullif(btrim(coalesce(p_value, '')), '');
begin
  if v is null then return null; end if;
  if char_length(v) > 600 or v !~* '^(https://[a-z0-9.-]+(:[0-9]+)?(/[^\s"<>]*)?|[a-z0-9][a-z0-9/_. -]*)$' or v ~ '\.\.' then
    raise exception 'الرابط غير صالح: استخدم رابطاً يبدأ بـ https.' using errcode = '22023';
  end if;
  return v;
end $$;
create or replace function sarh_private.clean_list(p_value jsonb, p_keys text[], p_max integer)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare v_out jsonb := '[]'; v_item jsonb; v_row jsonb; k text;
begin
  if p_value is null or jsonb_typeof(p_value) <> 'array' then return '[]'; end if;
  if jsonb_array_length(p_value) > p_max then raise exception 'القائمة أطول من المسموح.' using errcode = '22023'; end if;
  for v_item in select value from jsonb_array_elements(p_value) loop
    v_row := '{}';
    foreach k in array p_keys loop
      v_row := v_row || jsonb_build_object(k, left(btrim(coalesce(v_item ->> k, '')), 1200));
    end loop;
    if v_row ->> p_keys[1] <> '' then v_out := v_out || jsonb_build_array(v_row); end if;
  end loop;
  return v_out;
end $$;

create or replace function public.sarh_admin_catalog()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform sarh_private.require_platform_admin();
  return coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object(
      'store_price_iqd', sp.price_iqd, 'store_active', coalesce(sp.active, false),
      'final_price_iqd', sarh_private.effective_price(p.slug),
      'sale', case when s.product_slug is null then null else to_jsonb(s) - 'updated_by' end
    ) order by p.sort_order, p.slug)
    from public.platform_products p
    left join public.store_products sp on sp.slug = p.slug
    left join public.store_product_sales s on s.product_slug = p.slug), '[]'::jsonb);
end $$;

create or replace function public.sarh_admin_save_item(p_item jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := sarh_private.require_platform_admin();
  v_slug text := lower(btrim(coalesce(p_item ->> 'slug', '')));
  v_name text := btrim(coalesce(p_item ->> 'name', ''));
  v_kind text := coalesce(p_item ->> 'kind', 'app');
  v_status text := coalesce(p_item ->> 'status', 'draft');
  v_accent text := coalesce(nullif(p_item ->> 'accent', ''), '#24408e');
  v_price integer; v_pages integer; v_gallery jsonb; v_row jsonb; v_existed boolean; v_file text;
begin
  if v_slug !~ '^[a-z][a-z0-9_-]{1,31}$' then raise exception 'معرّف المنتج: أحرف إنجليزية صغيرة وأرقام وشرطة، ويبدأ بحرف.' using errcode = '22023'; end if;
  if char_length(v_name) not between 1 and 120 then raise exception 'اكتب اسم المنتج.' using errcode = '22023'; end if;
  if v_kind not in ('app', 'book') or v_status not in ('draft', 'soon', 'published') then raise exception 'نوع المنتج أو حالته غير صالحة.' using errcode = '22023'; end if;
  if v_accent !~ '^#[0-9a-fA-F]{6}$' then raise exception 'لون غير صالح.' using errcode = '22023'; end if;
  begin
    v_price := coalesce(nullif(p_item ->> 'price_iqd', '')::integer, 0);
    v_pages := nullif(p_item ->> 'pages', '')::integer;
  exception when others then raise exception 'السعر وعدد الصفحات أرقام صحيحة.' using errcode = '22023'; end;
  if v_price < 0 or v_price > 10000000 then raise exception 'السعر غير صالح.' using errcode = '22023'; end if;
  if v_status = 'published' and v_price < 1000 then raise exception 'السعر المنشور لا يقل عن 1,000 د.ع. اختر «قريباً» إن لم يُحدد بعد.' using errcode = '22023'; end if;
  v_gallery := sarh_private.clean_list(p_item -> 'gallery', array['src', 'title', 'text'], 12);
  for v_row in select value from jsonb_array_elements(v_gallery) loop perform sarh_private.safe_url(v_row ->> 'src'); end loop;
  v_file := nullif(btrim(coalesce(p_item ->> 'file_path', '')), '');
  if v_file is not null and v_file !~ ('^' || v_slug || '/[A-Za-z0-9._-]{1,120}$') then raise exception 'مسار الملف غير صالح.' using errcode = '22023'; end if;

  v_existed := exists (select 1 from public.platform_products where slug = v_slug);
  insert into public.platform_products as t (slug, name, kind, status, tagline, description, category, accent, price_iqd,
    active, featured, sort_order, image_url, app_url, video_url, author, pages, gallery, features, audience, faq, file_path)
  values (v_slug, v_name, v_kind, v_status, left(coalesce(p_item ->> 'tagline', ''), 200), left(coalesce(p_item ->> 'description', ''), 4000),
    left(coalesce(p_item ->> 'category', ''), 40), v_accent, v_price, coalesce((p_item ->> 'active')::boolean, true),
    coalesce((p_item ->> 'featured')::boolean, false), coalesce(nullif(p_item ->> 'sort_order', '')::integer, 100),
    sarh_private.safe_url(p_item ->> 'image_url'), sarh_private.safe_url(p_item ->> 'app_url'), sarh_private.safe_url(p_item ->> 'video_url'),
    left(coalesce(p_item ->> 'author', ''), 120), v_pages, v_gallery,
    sarh_private.clean_list(p_item -> 'features', array['title', 'text'], 16),
    sarh_private.clean_list(p_item -> 'audience', array['text'], 12),
    sarh_private.clean_list(p_item -> 'faq', array['q', 'a'], 30), v_file)
  on conflict (slug) do update set name = excluded.name, kind = excluded.kind, status = excluded.status, tagline = excluded.tagline,
    description = excluded.description, category = excluded.category, accent = excluded.accent, price_iqd = excluded.price_iqd,
    active = excluded.active, featured = excluded.featured, sort_order = excluded.sort_order, image_url = excluded.image_url,
    app_url = excluded.app_url, video_url = excluded.video_url, author = excluded.author, pages = excluded.pages,
    gallery = excluded.gallery, features = excluded.features, audience = excluded.audience, faq = excluded.faq,
    file_path = coalesce(excluded.file_path, t.file_path), updated_at = now();
  insert into public.store_products (slug, price_iqd, active)
  values (v_slug, v_price, v_status = 'published' and coalesce((p_item ->> 'active')::boolean, true))
  on conflict (slug) do update set price_iqd = excluded.price_iqd, active = excluded.active;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail)
  values (v_actor, case when v_existed then 'updated' else 'created' end, 'product', v_slug,
    jsonb_build_object('name', v_name, 'kind', v_kind, 'status', v_status, 'price_iqd', v_price));
  return jsonb_build_object('slug', v_slug, 'action', case when v_existed then 'updated' else 'created' end);
end $$;

-- كان الحذف القديم يُخفي المنتج من الكتالوج ويتركه قابلاً للشراء في المتجر.
create or replace function public.sarh_admin_delete_product(p_slug text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid := auth.uid();
  v_slug text := lower(btrim(coalesce(p_slug, '')));
begin
  if v_actor is null or not public.sarh_is_platform_admin() then
    raise exception 'غير مصرح.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.platform_products where slug = v_slug) then
    raise exception 'المنتج غير موجود.' using errcode = '22023';
  end if;
  update public.store_products set active = false where slug = v_slug;
  delete from public.platform_products where slug = v_slug;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail)
  values (v_actor, 'deleted', 'product', v_slug, '{}'::jsonb);
  return jsonb_build_object('slug', v_slug, 'deleted', true);
end $$;

create or replace function public.sarh_admin_save_sale(p_product text, p_type text, p_value integer, p_label text default '',
  p_starts timestamptz default null, p_ends timestamptz default null, p_active boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_admin(); v_price integer;
begin
  select price_iqd into v_price from public.store_products where slug = p_product;
  if not found then raise exception 'المنتج غير موجود.' using errcode = '22023'; end if;
  if p_type is null or p_type not in ('percent', 'fixed') or p_value is null or p_value < 1
     or (p_type = 'percent' and p_value > 90) or (p_type = 'fixed' and p_value >= v_price) then
    raise exception 'قيمة الخصم غير صالحة: النسبة من 1 إلى 90، والمبلغ أقل من السعر.' using errcode = '22023'; end if;
  if p_starts is not null and p_ends is not null and p_ends <= p_starts then raise exception 'نهاية الخصم يجب أن تكون بعد بدايته.' using errcode = '22023'; end if;
  insert into public.store_product_sales (product_slug, sale_type, sale_value, label, starts_at, ends_at, active, updated_by, updated_at)
  values (p_product, p_type, p_value, left(btrim(coalesce(p_label, '')), 60), p_starts, p_ends, coalesce(p_active, true), v_actor, now())
  on conflict (product_slug) do update set sale_type = excluded.sale_type, sale_value = excluded.sale_value, label = excluded.label,
    starts_at = excluded.starts_at, ends_at = excluded.ends_at, active = excluded.active, updated_by = v_actor, updated_at = now();
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail)
  values (v_actor, 'sale_saved', 'product', p_product, jsonb_build_object('type', p_type, 'value', p_value, 'active', p_active));
  return jsonb_build_object('product_slug', p_product, 'price_iqd', v_price, 'final_price_iqd', sarh_private.effective_price(p_product));
end $$;

-- ===========================================================================
-- 3) أكواد التفعيل لكل منتج
-- ===========================================================================
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'sarh_private.gift_codes'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%mihwer%' loop
    execute format('alter table sarh_private.gift_codes drop constraint %I', c.conname);
  end loop;
end $$;
alter table sarh_private.gift_codes
  add column if not exists kind text not null default 'gift' check (kind in ('gift', 'sale')),
  add column if not exists note text not null default '' check (char_length(note) <= 120),
  add column if not exists batch_id uuid,
  add column if not exists preview text not null default '';
create index if not exists gift_codes_product_idx on sarh_private.gift_codes (product_slug, created_at desc);
alter table public.sarh_license_events alter column product_slug drop not null;

create or replace function public.sarh_admin_generate_codes(p_product text, p_count integer default 1, p_max_uses integer default 1,
  p_expires_at timestamptz default null, p_note text default '', p_kind text default 'gift')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := sarh_private.require_admin();
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_batch uuid := gen_random_uuid(); v_codes jsonb := '[]'; v_raw text; v_bytes bytea; i integer; j integer;
begin
  if not exists (select 1 from public.store_products where slug = p_product) then raise exception 'المنتج غير موجود.' using errcode = '22023'; end if;
  if p_count is null or p_count not between 1 and 200 then raise exception 'عدد الأكواد من 1 إلى 200 في الدفعة.' using errcode = '22023'; end if;
  if p_max_uses is null or p_max_uses not between 1 and 1000 then raise exception 'عدد مرات الاستخدام من 1 إلى 1000.' using errcode = '22023'; end if;
  if p_expires_at is not null and p_expires_at <= clock_timestamp() then raise exception 'تاريخ الانتهاء يجب أن يكون في المستقبل.' using errcode = '22023'; end if;
  if p_kind is null or p_kind not in ('gift', 'sale') then raise exception 'نوع الكود غير صالح.' using errcode = '22023'; end if;
  for i in 1..p_count loop
    v_bytes := extensions.gen_random_bytes(16); v_raw := 'SARH';
    for j in 0..15 loop
      if j % 4 = 0 then v_raw := v_raw || '-'; end if;
      v_raw := v_raw || substr(v_alphabet, get_byte(v_bytes, j) % 32 + 1, 1);
    end loop;
    insert into sarh_private.gift_codes (code_hash, product_slug, max_uses, created_by, expires_at, kind, note, batch_id, preview)
    values (encode(extensions.digest(replace(v_raw, '-', ''), 'sha256'), 'hex'), p_product, p_max_uses, v_actor, p_expires_at,
      p_kind, left(btrim(coalesce(p_note, '')), 120), v_batch, right(v_raw, 4));
    v_codes := v_codes || to_jsonb(v_raw);
  end loop;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail)
  values (v_actor, 'codes_generated', 'product', p_product, jsonb_build_object('batch', v_batch, 'count', p_count, 'max_uses', p_max_uses, 'kind', p_kind));
  return jsonb_build_object('batch_id', v_batch, 'product_slug', p_product, 'codes', v_codes);
end $$;

create or replace function public.sarh_admin_codes(p_product text default null, p_limit integer default 200)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform sarh_private.require_admin();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select g.id, g.product_slug, g.kind, g.note, g.batch_id, g.preview, g.max_uses, g.use_count, g.disabled, g.expires_at, g.created_at,
      case when g.disabled then 'disabled' when g.expires_at is not null and g.expires_at <= now() then 'expired'
           when g.use_count >= g.max_uses then 'used' else 'ready' end as state
    from sarh_private.gift_codes g where p_product is null or g.product_slug = p_product
    order by g.created_at desc limit greatest(1, least(coalesce(p_limit, 200), 1000))) x), '[]'::jsonb);
end $$;

create or replace function public.sarh_admin_set_code(p_id uuid, p_disabled boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_admin(); v_slug text;
begin
  update sarh_private.gift_codes set disabled = coalesce(p_disabled, true) where id = p_id returning product_slug into v_slug;
  if not found then raise exception 'الكود غير موجود.' using errcode = '22023'; end if;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail)
  values (v_actor, case when p_disabled then 'code_disabled' else 'code_enabled' end, 'product', v_slug, jsonb_build_object('code_id', p_id));
  return jsonb_build_object('id', p_id, 'disabled', p_disabled);
end $$;

create or replace function public.sarh_redeem_license(p_code text, p_product text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  principal uuid := sarh_private.require_user(); normalized text; h text; gift sarh_private.gift_codes%rowtype;
  paid jsonb; attempt_id bigint; v_target text; v_grants text[]; g text;
  v_fail constant jsonb := jsonb_build_object('valid', false, 'message', 'الكود غير صحيح أو مستخدم أو منتهٍ. تأكد منه وأعد المحاولة.');
begin
  if p_product is not null and not exists (select 1 from public.store_products where slug = p_product) then
    raise exception 'unsupported_product' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sarh-redeem:' || principal, 0));
  if (select count(*) from public.sarh_license_events where user_id = principal and action = 'redeem' and result = 'rejected'
      and created_at > now() - interval '15 minutes') >= 5 then
    insert into public.sarh_license_events (user_id, product_slug, action, result) values (principal, p_product, 'redeem_throttled', 'rejected');
    return jsonb_build_object('valid', false, 'message', 'محاولات كثيرة؛ انتظر 15 دقيقة.');
  end if;
  insert into public.sarh_license_events (user_id, product_slug, action, result) values (principal, p_product, 'redeem', 'rejected') returning id into attempt_id;
  if p_code is null or length(p_code) > 256 then return v_fail; end if;
  normalized := regexp_replace(upper(btrim(p_code)), '[^A-Z0-9]', '', 'g');
  h := encode(extensions.digest(normalized, 'sha256'), 'hex');
  select * into gift from sarh_private.gift_codes where code_hash = h for update;
  if found then
    v_grants := case when gift.product_slug = 'bundle' then array['khizana', 'dhura', 'mihwer', 'myschool'] else array[gift.product_slug] end;
    if gift.disabled or (p_product is not null and p_product <> all(v_grants)) or gift.use_count >= gift.max_uses
      or (gift.expires_at is not null and gift.expires_at <= clock_timestamp())
      or exists (select 1 from sarh_private.gift_redemptions where code_id = gift.id and user_id = principal) then return v_fail; end if;
    insert into sarh_private.gift_redemptions (code_id, user_id) values (gift.id, principal);
    update sarh_private.gift_codes set use_count = use_count + 1 where id = gift.id;
    foreach g in array v_grants loop
      insert into public.sarh_licenses (user_id, product_slug, kind, source_key)
      values (principal, g, case when gift.kind = 'sale' then 'paid' else 'gift' end, 'gift:' || gift.id || ':' || principal || case when gift.product_slug = 'bundle' then ':' || g else '' end);
    end loop;
    update public.sarh_license_events set result = 'granted', product_slug = gift.product_slug where id = attempt_id;
    return jsonb_build_object('valid', true, 'product_slug', gift.product_slug, 'granted', to_jsonb(v_grants),
      'access', sarh_private.access_state(principal, coalesce(p_product, v_grants[1])));
  end if;
  select product_slug into v_target from public.store_entitlements where activation_code_hash = h;
  if v_target is null or (p_product is not null and p_product <> v_target) then return v_fail; end if;
  paid := public.redeem_store_activation_code(p_code, v_target);
  if paid ->> 'valid' = 'true' then
    update public.sarh_license_events set result = 'granted', product_slug = v_target where id = attempt_id;
    return jsonb_build_object('valid', true, 'product_slug', v_target, 'granted', jsonb_build_array(v_target), 'access', sarh_private.access_state(principal, v_target));
  end if;
  return v_fail;
end $$;

create or replace function sarh_private.sync_paid_license()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'activated' and exists (select 1 from public.store_orders where id = new.order_id and user_id = new.user_id and status in ('paid', 'partially_refunded')) then
    insert into public.sarh_licenses (user_id, product_slug, kind, source_key)
    values (new.user_id, new.product_slug, 'paid', 'paid:' || new.id) on conflict (source_key) do nothing;
  elsif new.status = 'revoked' then
    update public.sarh_licenses set status = 'revoked', revoked_at = coalesce(revoked_at, now()) where source_key = 'paid:' || new.id and status <> 'revoked';
    if found then insert into public.sarh_license_events (user_id, product_slug, action, result) values (new.user_id, new.product_slug, 'refund_revocation', 'revoked'); end if;
  end if;
  return new;
end $$;

create or replace function public.sarh_license_account()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare principal uuid := sarh_private.require_user();
begin
  return jsonb_build_object(
    'products', coalesce((select jsonb_agg(sarh_private.access_state(principal, p.slug) || jsonb_build_object(
        'name', p.name, 'kind', p.kind, 'app_url', p.app_url,
        'file_path', case when exists (select 1 from public.sarh_licenses l where l.user_id = principal and l.product_slug = p.slug and l.status = 'active') then p.file_path end)
      order by p.sort_order, p.slug) from public.platform_products p where p.active and p.slug <> 'bundle' and p.status <> 'draft'), '[]'::jsonb),
    'licenses', coalesce((select jsonb_agg(to_jsonb(l) - 'source_key') from public.sarh_licenses l where user_id = principal), '[]'),
    'events', coalesce((select jsonb_agg(to_jsonb(e)) from (select action, result, product_slug, created_at from public.sarh_license_events where user_id = principal order by id desc limit 50) e), '[]'),
    'owner_requested', exists (select 1 from public.sarh_owner_requests where user_id = principal),
    'is_admin', exists (select 1 from public.store_admins where user_id = principal));
end $$;

-- ربط الحساب والتحقق من الوصول كانا يسجلان كل تطبيق على أنه مِحوَر.
drop function if exists public.sarh_link_verified_account(uuid, uuid, text);
create function public.sarh_link_verified_account(p_user uuid, p_subject uuid, p_nonce text, p_product text default 'mihwer')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare challenge_id uuid;
begin
  if p_user is null or p_subject is null or p_nonce is null or p_nonce !~ '^[0-9a-fA-F]{64}$'
     or not exists (select 1 from public.store_products where slug = p_product and slug <> 'bundle') then
    raise exception 'identity_or_challenge_required' using errcode = '22023'; end if;
  select id into challenge_id from sarh_private.link_challenges
    where user_id = p_user and nonce_hash = encode(extensions.digest(lower(p_nonce), 'sha256'), 'hex')
      and consumed_at is null and expires_at > statement_timestamp() for update;
  if not found then raise exception 'link_challenge_invalid_or_expired' using errcode = '42501'; end if;
  update sarh_private.link_challenges set consumed_at = statement_timestamp() where id = challenge_id;
  perform pg_advisory_xact_lock(hashtextextended('sarh-link:' || p_user, 0));
  if exists (select 1 from public.sarh_account_links where user_id = p_user and product_slug = p_product and product_subject = p_subject) then
    return jsonb_build_object('status', 'linked'); end if;
  insert into public.sarh_account_links (user_id, product_slug, product_subject) values (p_user, p_product, p_subject);
  insert into public.sarh_license_events (user_id, product_slug, action, result) values (p_user, p_product, 'account_linked', 'linked');
  return jsonb_build_object('status', 'linked');
end $$;
drop function if exists public.sarh_product_access(uuid);
create function public.sarh_product_access(p_subject uuid, p_product text default 'mihwer')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare principal uuid;
begin
  select user_id into principal from public.sarh_account_links where product_slug = p_product and product_subject = p_subject;
  if not found then return jsonb_build_object('status', 'link_required'); end if;
  insert into public.sarh_trials (user_id, product_slug) values (principal, p_product) on conflict do nothing;
  return sarh_private.access_state(principal, p_product) || jsonb_build_object('product_subject', p_subject, 'sarh_user_id', principal, 'verified_at', statement_timestamp());
end $$;

-- ===========================================================================
-- 4) قياس الاستخدام: معرّف جهاز عشوائي، بلا اسم ولا عنوان IP
-- ===========================================================================
create table if not exists public.sarh_app_devices (
  product_slug text not null, device_id uuid not null,
  platform text not null default 'other' check (platform in ('ios', 'android', 'desktop', 'other')),
  first_seen timestamptz not null default now(), last_seen timestamptz not null default now(),
  installed_at timestamptz, downloaded_at timestamptz,
  primary key (product_slug, device_id)
);
create table if not exists public.sarh_app_daily (
  product_slug text not null, day date not null, device_id uuid not null,
  views integer not null default 0, opens integer not null default 0,
  primary key (product_slug, day, device_id)
);
create index if not exists sarh_app_daily_day_idx on public.sarh_app_daily (day, product_slug);
create index if not exists sarh_app_devices_first_idx on public.sarh_app_devices (product_slug, first_seen);
alter table public.sarh_app_devices enable row level security;
alter table public.sarh_app_daily enable row level security;
revoke all on public.sarh_app_devices, public.sarh_app_daily from public, anon, authenticated;

create or replace function public.track_app_event(p_product text, p_event text, p_device uuid, p_platform text default 'other')
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'Asia/Baghdad')::date; v_platform text := case when p_platform in ('ios', 'android', 'desktop') then p_platform else 'other' end;
begin
  if p_device is null or p_event is null or p_event not in ('view', 'open', 'install', 'download') then return false; end if;
  if p_product <> 'sarh' and not exists (select 1 from public.platform_products where slug = p_product) then return false; end if;
  -- حد أعلى للأجهزة الجديدة يومياً لكل منتج، يوقف تضخيم الأرقام آلياً.
  if not exists (select 1 from public.sarh_app_devices where product_slug = p_product and device_id = p_device)
     and (select count(*) from public.sarh_app_devices where product_slug = p_product and first_seen > now() - interval '1 day') >= 20000 then return false; end if;
  insert into public.sarh_app_devices as d (product_slug, device_id, platform, installed_at, downloaded_at)
  values (p_product, p_device, v_platform, case when p_event = 'install' then now() end, case when p_event = 'download' then now() end)
  on conflict (product_slug, device_id) do update set last_seen = now(), platform = excluded.platform,
    installed_at = coalesce(d.installed_at, excluded.installed_at), downloaded_at = coalesce(d.downloaded_at, excluded.downloaded_at);
  insert into public.sarh_app_daily as t (product_slug, day, device_id, views, opens)
  values (p_product, v_day, p_device, (p_event = 'view')::integer, (p_event = 'open')::integer)
  on conflict (product_slug, day, device_id) do update
    set views = least(t.views + excluded.views, 500), opens = least(t.opens + excluded.opens, 500);
  return true;
end $$;

-- ===========================================================================
-- 5) رسائل التواصل وأسئلة المساعد
-- ===========================================================================
create table if not exists public.sarh_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 2 and 80),
  contact text not null check (char_length(contact) between 3 and 120),
  product_slug text, topic text not null default 'other' check (topic in ('buy', 'activation', 'problem', 'business', 'other')),
  message text not null check (char_length(message) between 5 and 2000),
  status text not null default 'new' check (status in ('new', 'open', 'done')),
  note text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists sarh_messages_status_idx on public.sarh_messages (status, created_at desc);
create table if not exists public.sarh_assistant_gaps (
  question text primary key check (char_length(question) between 3 and 200),
  hits integer not null default 1, last_at timestamptz not null default now(), resolved boolean not null default false
);
alter table public.sarh_messages enable row level security;
alter table public.sarh_assistant_gaps enable row level security;
revoke all on public.sarh_messages, public.sarh_assistant_gaps from public, anon, authenticated;

create or replace function public.submit_contact_message(p_name text, p_contact text, p_topic text, p_message text, p_product text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text := btrim(coalesce(p_name, '')); v_contact text := btrim(coalesce(p_contact, '')); v_message text := btrim(coalesce(p_message, ''));
begin
  if char_length(v_name) not between 2 and 80 then raise exception 'اكتب اسمك.' using errcode = '22023'; end if;
  if char_length(v_contact) not between 3 and 120 then raise exception 'اكتب وسيلة نردّ عليك بها.' using errcode = '22023'; end if;
  if char_length(v_message) not between 5 and 2000 then raise exception 'اكتب رسالتك في 5 إلى 2000 حرف.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sarh-contact', 0));
  if (select count(*) from public.sarh_messages where lower(contact) = lower(v_contact) and created_at > now() - interval '1 hour') >= 4
     or (select count(*) from public.sarh_messages where created_at > now() - interval '1 hour') >= 200 then
    raise exception 'وصلت رسائل كثيرة خلال ساعة. أعد المحاولة لاحقاً.' using errcode = '22023'; end if;
  insert into public.sarh_messages (user_id, name, contact, topic, message, product_slug)
  values (auth.uid(), v_name, v_contact, case when p_topic in ('buy', 'activation', 'problem', 'business') then p_topic else 'other' end, v_message,
    (select slug from public.platform_products where slug = p_product)) returning id into v_id;
  return jsonb_build_object('reference', upper(left(replace(v_id::text, '-', ''), 8)));
end $$;

create or replace function public.log_assistant_gap(p_question text)
returns void language plpgsql security definer set search_path = '' as $$
declare v text := btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p_question, ''), '\S+@\S+', '', 'g'), '[0-9٠-٩+]{5,}', '', 'g'), '\s+', ' ', 'g'));
begin
  if v ~* 'sarh-' or char_length(v) not between 3 and 200 then return; end if;
  if not exists (select 1 from public.sarh_assistant_gaps where question = v)
     and (select count(*) from public.sarh_assistant_gaps where last_at > now() - interval '1 hour') >= 100 then return; end if;
  insert into public.sarh_assistant_gaps as g (question) values (v)
  on conflict (question) do update set hits = g.hits + 1, last_at = now(), resolved = false;
end $$;

create or replace function public.sarh_admin_messages(p_status text default null, p_product text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform sarh_private.require_platform_admin();
  return coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at desc) from (
    select id, name, contact, topic, product_slug, message, status, note, created_at from public.sarh_messages
    where (p_status is null or status = p_status) and (p_product is null or product_slug = p_product) order by created_at desc limit 300) m), '[]'::jsonb);
end $$;
create or replace function public.sarh_admin_update_message(p_id uuid, p_status text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform sarh_private.require_platform_admin();
  if p_status is null or p_status not in ('new', 'open', 'done') then raise exception 'حالة غير صالحة.' using errcode = '22023'; end if;
  update public.sarh_messages set status = p_status, note = coalesce(left(p_note, 1000), note), updated_at = now() where id = p_id;
  if not found then raise exception 'الرسالة غير موجودة.' using errcode = '22023'; end if;
  return jsonb_build_object('id', p_id, 'status', p_status);
end $$;
create or replace function public.sarh_admin_assistant_gaps()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform sarh_private.require_platform_admin();
  return coalesce((select jsonb_agg(to_jsonb(g) order by g.hits desc, g.last_at desc) from (select * from public.sarh_assistant_gaps where not resolved order by hits desc limit 100) g), '[]'::jsonb);
end $$;
create or replace function public.sarh_admin_resolve_gap(p_question text)
returns void language plpgsql security definer set search_path = '' as $$
begin perform sarh_private.require_platform_admin(); update public.sarh_assistant_gaps set resolved = true where question = p_question; end $$;

-- ===========================================================================
-- 6) إحصاءات اللوحة
-- ===========================================================================
create or replace function sarh_private.sold_items(p_since timestamptz)
returns table (product_slug text, sold_at timestamptz, net_iqd numeric)
language sql stable security definer set search_path = '' as $$
  select i.product_slug, o.paid_at, i.unit_price_iqd * o.total_iqd::numeric / greatest(o.subtotal_iqd, 1)
  from public.store_order_items i join public.store_orders o on o.id = i.order_id
  where o.status in ('paid', 'partially_refunded') and o.paid_at >= p_since
$$;

create or replace function public.sarh_admin_overview(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_days integer := greatest(7, least(coalesce(p_days, 30), 365)); v_today date := (now() at time zone 'Asia/Baghdad')::date; v_since date; 
begin
  perform sarh_private.require_platform_admin();
  v_since := v_today - (v_days - 1);
  return jsonb_build_object(
    'days', v_days,
    'totals', jsonb_build_object(
      'revenue_iqd', (select coalesce(sum(total_iqd), 0) from public.store_orders where status in ('paid', 'partially_refunded') and paid_at >= v_since),
      'orders_paid', (select count(*) from public.store_orders where status in ('paid', 'partially_refunded') and paid_at >= v_since),
      'orders_pending', (select count(*) from public.store_orders where status = 'pending'),
      'accounts', (select count(*) from public.profiles),
      'accounts_new', (select count(*) from public.profiles where created_at >= v_since),
      'visitors', (select count(distinct device_id) from public.sarh_app_daily where product_slug = 'sarh' and day >= v_since),
      'active_devices', (select count(distinct device_id) from public.sarh_app_daily where product_slug <> 'sarh' and opens > 0 and day >= v_since),
      'installs', (select count(*) from public.sarh_app_devices where installed_at >= v_since),
      'licenses', (select count(*) from public.sarh_licenses where status = 'active'),
      'messages_new', (select count(*) from public.sarh_messages where status = 'new'),
      'reviews_pending', (select count(*) from public.store_reviews where status = 'pending'),
      'refunds_open', (select count(*) from public.store_refund_requests where status in ('submitted', 'approved'))),
    'series', (select jsonb_agg(jsonb_build_object('day', d::date,
        'visitors', (select count(distinct a.device_id) from public.sarh_app_daily a where a.product_slug = 'sarh' and a.day = d::date),
        'active', (select count(distinct a.device_id) from public.sarh_app_daily a where a.product_slug <> 'sarh' and a.opens > 0 and a.day = d::date),
        'revenue', (select coalesce(sum(o.total_iqd), 0) from public.store_orders o where o.status in ('paid', 'partially_refunded') and (o.paid_at at time zone 'Asia/Baghdad')::date = d::date)
      ) order by d) from generate_series(v_since, v_today, interval '1 day') d),
    'products', coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name, 'kind', p.kind, 'status', p.status,
        'active_devices', (select count(distinct a.device_id) from public.sarh_app_daily a where a.product_slug = p.slug and a.opens > 0 and a.day >= v_since),
        'installs', (select count(*) from public.sarh_app_devices x where x.product_slug = p.slug and x.installed_at is not null),
        'views', (select count(distinct a.device_id) from public.sarh_app_daily a where a.product_slug = p.slug and a.views > 0 and a.day >= v_since),
        'licenses', (select count(*) from public.sarh_licenses l where l.product_slug = p.slug and l.status = 'active'),
        'sold', (select count(*) from sarh_private.sold_items(v_since) s where s.product_slug = p.slug),
        'revenue_iqd', (select coalesce(round(sum(s.net_iqd)), 0) from sarh_private.sold_items(v_since) s where s.product_slug = p.slug)
      ) order by p.sort_order, p.slug) from public.platform_products p where p.slug <> 'bundle'), '[]'::jsonb));
end $$;

create or replace function public.sarh_admin_app_stats(p_product text, p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
    'series', (select jsonb_agg(jsonb_build_object('day', d::date,
        'active', (select count(*) from public.sarh_app_daily a where a.product_slug = p_product and a.opens > 0 and a.day = d::date),
        'views', (select count(*) from public.sarh_app_daily a where a.product_slug = p_product and a.views > 0 and a.day = d::date),
        'installs', (select count(*) from public.sarh_app_devices x where x.product_slug = p_product and (x.installed_at at time zone 'Asia/Baghdad')::date = d::date)
      ) order by d) from generate_series(v_since, v_today, interval '1 day') d));
end $$;

create or replace function public.sarh_admin_orders(p_product text default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform sarh_private.require_admin();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select o.id, o.status, o.subtotal_iqd, o.discount_iqd, o.total_iqd, o.coupon_code, o.wayl_reference_id as reference, o.created_at, o.paid_at, u.email,
      (select jsonb_agg(i.label order by i.label) from public.store_order_items i where i.order_id = o.id) as items
    from public.store_orders o join auth.users u on u.id = o.user_id
    where p_product is null or exists (select 1 from public.store_order_items i where i.order_id = o.id and i.product_slug = p_product)
    order by o.created_at desc limit greatest(1, least(coalesce(p_limit, 100), 500))) x), '[]'::jsonb);
end $$;

-- ===========================================================================
-- 7) الأدوار: دور المالك لا يمنحه ولا يسحبه إلا مالك
-- ===========================================================================
create or replace function sarh_private.guard_owner_role()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and coalesce(new.role_slug, old.role_slug) = 'owner' and not sarh_private.is_owner(auth.uid()) then
    raise exception 'دور المالك يديره المالك فقط.' using errcode = '42501'; end if;
  return coalesce(new, old);
end $$;
drop trigger if exists platform_owner_role_guard on public.platform_user_roles;
create trigger platform_owner_role_guard before insert or update or delete on public.platform_user_roles
for each row execute function sarh_private.guard_owner_role();

-- ===========================================================================
-- 8) الملفات: صور عامة، وملفات الكتب لأصحاب الترخيص فقط
-- ===========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-media', 'product-media', true, 52428800, array['image/png', 'image/jpeg', 'image/webp', 'video/mp4']),
  ('product-files', 'product-files', false, 104857600, array['application/pdf', 'application/epub+zip'])
on conflict (id) do nothing;
drop policy if exists "sarh admins manage product files" on storage.objects;
create policy "sarh admins manage product files" on storage.objects for all to authenticated
  using (bucket_id in ('product-media', 'product-files') and (select public.sarh_is_platform_admin()))
  with check (bucket_id in ('product-media', 'product-files') and (select public.sarh_is_platform_admin()));
drop policy if exists "licensed users read their books" on storage.objects;
create policy "licensed users read their books" on storage.objects for select to authenticated
  using (bucket_id = 'product-files' and exists (select 1 from public.sarh_licenses l
    where l.user_id = (select auth.uid()) and l.status = 'active' and l.product_slug = (storage.foldername(name))[1]));

-- ===========================================================================
-- 9) الصلاحيات
-- ===========================================================================
do $$
declare f record;
begin
  for f in select p.oid::regprocedure::text as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'sarh_private' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
  for f in select p.oid::regprocedure::text as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('sarh_admin_catalog', 'sarh_admin_save_item', 'sarh_admin_delete_product', 'sarh_admin_save_sale', 'sarh_admin_generate_codes',
      'sarh_admin_codes', 'sarh_admin_set_code', 'sarh_redeem_license', 'sarh_license_account', 'sarh_admin_messages', 'sarh_admin_update_message',
      'sarh_admin_assistant_gaps', 'sarh_admin_resolve_gap', 'sarh_admin_overview', 'sarh_admin_app_stats', 'sarh_admin_orders') loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
  for f in select p.oid::regprocedure::text as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('sarh_link_verified_account', 'sarh_product_access') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
  for f in select p.oid::regprocedure::text as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('get_store_catalog', 'track_app_event', 'submit_contact_message', 'log_assistant_gap') loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated', f.sig);
  end loop;
end $$;

commit;
