-- خصم 100%: يُحسب المستفيد عميلاً وله ترخيص وطلب بصفر، ولا يخرج أي طلب إلى Wayl.
begin;
-- 1) الطلب المجاني مسموح بصفر تماماً، وما بين 1 و999 يبقى مرفوضاً
alter table public.store_orders drop constraint if exists store_orders_total_iqd_check;
alter table public.store_orders add constraint store_orders_total_iqd_check
  check (total_iqd >= 1000 or (total_iqd = 0 and coupon_code is not null));
alter table public.store_orders drop constraint if exists store_orders_free_no_gateway;
alter table public.store_orders add constraint store_orders_free_no_gateway
  check (total_iqd > 0 or (wayl_link_id is null and checkout_url is null));
-- كود لشخص واحد، وكود إهداء تولده اللوحة لنفسها ولا يظهر بين أكواد الخصم
alter table public.store_coupons add column if not exists only_email text check (only_email is null or only_email = lower(only_email));
alter table public.store_coupons add column if not exists gift boolean not null default false;

-- 2) بناء الطلب في مكان واحد: يستعمله الخادم، ويستعمله أخذ المجاني
create or replace function sarh_private.make_order(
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

  -- أنظمة الباقة معاً بسعرها إن كان أوفر من مجموعها، حتى لو كان في السلة كتاب أو تطبيق آخر.
  if v_products @> v_all_products
     and sarh_private.effective_price('bundle') < (select sum(sarh_private.effective_price(x)) from unnest(v_all_products) as x)
     and exists (select 1 from public.store_products where slug = 'bundle' and active) then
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
  if v_coupon.only_email is not null and not exists (
    select 1 from auth.users u where u.id = p_user_id and lower(u.email) = v_coupon.only_email) then
    raise exception 'هذا الكود لشخص آخر. ادخل بالبريد الذي وصلك عليه.' using errcode = '22023';
  end if;
  v_total := greatest(0, v_subtotal - v_discount);
  if v_total > 0 and v_total < 1000 or v_total = 0 and v_code is null then
    raise exception 'قيمة الدفع أقل من الحد الأدنى لـWayl.' using errcode = '22023';
  end if;
  -- المجاني لا يُصرف على ما هو مفتوح أصلاً في الحساب
  if v_total = 0 and not exists (
    select 1 from unnest(case when 'bundle' = any(v_products) then v_products || v_all_products else v_products end) as x(slug)
    where x.slug <> 'bundle' and not exists (
      select 1 from public.sarh_licenses l where l.user_id = p_user_id and l.product_slug = x.slug and l.status = 'active')
      and not exists (select 1 from public.store_entitlements e join public.store_orders o on o.id = e.order_id
        where e.user_id = p_user_id and e.product_slug = x.slug and e.status <> 'revoked' and o.status in ('paid', 'partially_refunded'))) then
    raise exception 'هذا النظام مفتوح في الحساب من قبل.' using errcode = '22023';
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
revoke all on function sarh_private.make_order(uuid, text[], text, uuid) from public, anon, authenticated;
create or replace function public.create_store_order(p_user_id uuid, p_product_slugs text[], p_coupon_code text, p_idempotency_key uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'الطلب غير مصرح به.' using errcode = '42501'; end if;
  return sarh_private.make_order(p_user_id, p_product_slugs, p_coupon_code, p_idempotency_key);
end $$;
revoke all on function public.create_store_order(uuid, text[], text, uuid) from public, anon, authenticated;
grant execute on function public.create_store_order(uuid, text[], text, uuid) to service_role;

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
  if v_coupon.only_email is not null and not exists (
    select 1 from auth.users u where u.id = auth.uid() and lower(u.email) = v_coupon.only_email) then
    return jsonb_build_object('valid', false, 'message', case when auth.uid() is null
      then 'هذا الكود لشخص محدد. سجّل الدخول أولاً ثم طبّقه.' else 'هذا الكود لشخص آخر. ادخل بالبريد الذي وصلك عليه.' end);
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

-- 3) المشتري يأخذ سلته التي صارت بصفر: طلب مكتمل وترخيص مفتوح فوراً، بلا بوابة دفع
create or replace function public.sarh_claim_free(p_products text[], p_coupon text, p_key uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user(); v jsonb; v_id uuid; v_slugs text[];
begin
  if nullif(btrim(coalesce(p_coupon, '')), '') is null then raise exception 'اكتب كود الخصم أولاً.' using errcode = '22023'; end if;
  v := sarh_private.make_order(v_user, p_products, p_coupon, p_key); v_id := (v ->> 'id')::uuid;
  if (v ->> 'total_iqd')::integer <> 0 then raise exception 'هذا الكود لا يجعل السلة مجانية.' using errcode = '22023'; end if;
  if v ->> 'status' = 'paid' then return jsonb_build_object('order_id', v_id, 'reference', v ->> 'reference_id', 'duplicate', true); end if;
  if v ->> 'status' <> 'pending' then raise exception 'انتهت صلاحية هذا الطلب. أعد المحاولة.' using errcode = '22023'; end if;
  update public.store_orders set status = 'paid', wayl_status = 'Free', paid_at = now(), checkout_expires_at = null, updated_at = now() where id = v_id;
  update public.store_coupons set reserved_count = greatest(0, reserved_count - 1), redeemed_count = redeemed_count + 1 where code = v ->> 'coupon_code';
  select array_agg(distinct s) into v_slugs from (
    select i.product_slug as s from public.store_order_items i where i.order_id = v_id and i.product_slug <> 'bundle'
    union all select unnest(array['dhura', 'khizana', 'mihwer', 'myschool']) where exists (select 1 from public.store_order_items i where i.order_id = v_id and i.product_slug = 'bundle')) x;
  insert into public.sarh_licenses (user_id, product_slug, kind, source_key) select v_user, s, 'gift', 'free:' || v_id || ':' || s from unnest(v_slugs) as s;
  insert into public.sarh_license_events (user_id, product_slug, action, result) select v_user, s, 'redeem', 'granted' from unnest(v_slugs) as s;
  return jsonb_build_object('order_id', v_id, 'reference', v ->> 'reference_id', 'products', to_jsonb(v_slugs), 'duplicate', false);
end $$;
revoke all on function public.sarh_claim_free(text[], text, uuid) from public, anon;
grant execute on function public.sarh_claim_free(text[], text, uuid) to authenticated;

-- 4) الإدارة: كود إهداء لبريد واحد ومرة واحدة وربع ساعة، يستعمله «بيع يدوي» الموجود فيصدر الكود والبطاقة
create or replace function public.sarh_admin_gift_code(p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); v_email text := lower(btrim(coalesce(p_email, ''))); v_code text := 'GIFT-' || upper(substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 24));
begin
  if v_email !~ '^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'اكتب بريد الشخص صحيحاً.' using errcode = '22023'; end if;
  insert into public.store_coupons (code, discount_type, discount_value, active, valid_until, max_redemptions, only_email, gift)
    values (v_code, 'percent', 100, true, now() + interval '15 minutes', 1, v_email, true);
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, 'gift_started', 'store', v_email, '{}'::jsonb);
  return v_code;
end $$;
revoke all on function public.sarh_admin_gift_code(text) from public, anon;
grant execute on function public.sarh_admin_gift_code(text) to authenticated;

-- حفظ كود الخصم مع صاحبه في خطوة واحدة
create or replace function public.sarh_admin_save_coupon(p_code text, p_discount_type text, p_discount_value integer, p_active boolean,
  p_valid_from timestamptz, p_valid_until timestamptz, p_min_subtotal_iqd integer, p_max_redemptions integer, p_products text[], p_only_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_email text := nullif(lower(btrim(coalesce(p_only_email, ''))), '');
begin
  if v_email is not null and v_email !~ '^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'اكتب بريد صاحب الكود صحيحاً.' using errcode = '22023'; end if;
  if exists (select 1 from public.store_coupons where code = upper(btrim(p_code)) and gift) or upper(btrim(p_code)) like 'GIFT-%' then raise exception 'الأكواد التي تبدأ بـ GIFT محجوزة للإهداء.' using errcode = '22023'; end if;
  if p_discount_type = 'percent' and p_discount_value = 100 and p_max_redemptions is null and v_email is null then
    raise exception 'خصم 100%% يحتاج حداً لعدد الاستخدامات أو بريد صاحبه.' using errcode = '22023'; end if;
  v := public.sarh_admin_save_coupon(p_code, p_discount_type, p_discount_value, p_active, p_valid_from, p_valid_until, p_min_subtotal_iqd, p_max_redemptions, p_products);
  update public.store_coupons set only_email = v_email where code = v ->> 'code';
  return v || jsonb_build_object('only_email', v_email);
end $$;
revoke all on function public.sarh_admin_save_coupon(text, text, integer, boolean, timestamptz, timestamptz, integer, integer, text[], text) from public, anon;
grant execute on function public.sarh_admin_save_coupon(text, text, integer, boolean, timestamptz, timestamptz, integer, integer, text[], text) to authenticated;

create or replace function public.sarh_admin_list_coupons()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not exists (
    select 1 from public.store_admins where user_id = v_actor
  ) then
    raise exception 'غير مصرح.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'code', c.code,
        'discount_type', c.discount_type,
        'discount_value', c.discount_value,
        'active', c.active,
        'valid_from', c.valid_from,
        'valid_until', c.valid_until,
        'min_subtotal_iqd', c.min_subtotal_iqd,
        'max_redemptions', c.max_redemptions,
        'redeemed_count', c.redeemed_count,
        'reserved_count', c.reserved_count,
        'only_email', c.only_email,
        'created_at', c.created_at,
        'updated_at', c.updated_at,
        'products', coalesce((
          select jsonb_agg(p.product_slug order by p.product_slug)
          from public.store_coupon_products p
          where p.code = c.code
        ), '[]'::jsonb)
      )
      order by c.created_at desc
    )
    from public.store_coupons c
    where not c.gift
  ), '[]'::jsonb);
end;
$$;

-- 5) ترخيص الهدية نوعه «هدية» لا «مدفوع»، وإلغاؤها يغلقه، والأرقام تعدّها على حدة
create or replace function sarh_private.sync_paid_license()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'activated' and exists (select 1 from public.store_orders where id = new.order_id and user_id = new.user_id and status in ('paid', 'partially_refunded')) then
    insert into public.sarh_licenses (user_id, product_slug, kind, source_key)
    values (new.user_id, new.product_slug, case when (select total_iqd from public.store_orders where id = new.order_id) = 0 then 'gift' else 'paid' end, 'paid:' || new.id)
    on conflict (source_key) do update set status = 'active', revoked_at = null
      where public.sarh_licenses.status = 'revoked' and tg_op = 'UPDATE' and old.status = 'issued';
  elsif new.status = 'revoked' then
    update public.sarh_licenses set status = 'revoked', revoked_at = coalesce(revoked_at, now()) where source_key = 'paid:' || new.id and status <> 'revoked';
    if found then insert into public.sarh_license_events (user_id, product_slug, action, result) values (new.user_id, new.product_slug, 'refund_revocation', 'revoked'); end if;
  end if;
  return new;
end $$;

create or replace function public.sarh_admin_void_sale(p_order uuid, p_reason text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); o public.store_orders%rowtype;
begin
  select * into o from public.store_orders where id = p_order for update;
  if not found then raise exception 'لا يوجد طلب بهذا الرقم.' using errcode = 'P0002'; end if;
  if o.status = 'cancelled' and o.wayl_status = 'Voided' then return jsonb_build_object('voided', true, 'duplicate', true); end if;
  if o.wayl_link_id is not null then raise exception 'هذا الطلب دُفع ببوابة الدفع. استعمل الاسترجاع.' using errcode = '22023'; end if;
  if o.status <> 'paid' then raise exception 'لا يُلغى إلا بيع يدوي مدفوع.' using errcode = '22023'; end if;
  if exists (select 1 from public.store_refund_requests r where r.order_id = o.id and r.status in ('submitted', 'approved', 'completed')) then
    raise exception 'لهذا الطلب طلب استرجاع. أكمله من صفحة الاسترجاع.' using errcode = '22023'; end if;
  update public.store_orders set status = 'cancelled', wayl_status = 'Voided', updated_at = now() where id = o.id;
  update public.store_entitlements set status = 'revoked' where order_id = o.id and status <> 'revoked';
  update public.sarh_licenses set status = 'revoked', revoked_at = now() where source_key like 'free:' || o.id || ':%' and status <> 'revoked';
  update public.store_activation_email_outbox q set status = 'failed_final', last_error = null, lease_id = null, lease_expires_at = null
    from public.store_entitlements e where e.id = q.entitlement_id and e.order_id = o.id and q.status in ('pending', 'failed');
  if o.coupon_code is not null then update public.store_coupons set redeemed_count = greatest(0, redeemed_count - 1) where code = o.coupon_code; end if;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail)
    values (v_actor, 'sale_voided', 'store', o.wayl_reference_id, jsonb_build_object('total_iqd', o.total_iqd, 'reason', left(btrim(coalesce(p_reason, '')), 200)));
  return jsonb_build_object('voided', true, 'duplicate', false);
end $$;

create or replace function public.sarh_admin_overview(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' set jit = off as $$
declare v_days integer := greatest(7, least(coalesce(p_days, 30), 365)); v_today date := (now() at time zone 'Asia/Baghdad')::date; v_since date; v_from timestamptz; v_out jsonb;
begin
  perform sarh_private.require_platform_admin();
  v_since := v_today - (v_days - 1); v_from := v_since::timestamp at time zone 'Asia/Baghdad';
  with use as materialized (select product_slug, day, device_id, views, opens from public.sarh_app_daily where day >= v_since),
  by_day as (select day, count(*) filter (where product_slug = 'sarh') as visitors, count(distinct device_id) filter (where product_slug <> 'sarh' and opens > 0) as active from use group by day),
  by_app as (select product_slug, count(*) filter (where o) as active, count(*) filter (where v) as views from (select product_slug, device_id, bool_or(opens > 0) as o, bool_or(views > 0) as v from use group by 1, 2) x group by 1),
  pay as materialized (select (paid_at at time zone 'Asia/Baghdad')::date as day, count(*) as orders, sum(total_iqd) as revenue, count(*) filter (where total_iqd = 0) as free from public.store_orders where status in ('paid', 'partially_refunded') and paid_at >= v_from group by 1),
  sold as (select product_slug, count(*) as sold, round(sum(net_iqd)) as revenue from sarh_private.sold_items(v_from) group by 1),
  inst as (select product_slug, count(*) as installs from public.sarh_app_devices where installed_at is not null group by 1),
  lic as (select product_slug, count(*) as licenses from public.sarh_licenses where status = 'active' group by 1)
  select jsonb_build_object('days', v_days,
    'totals', jsonb_build_object(
      'revenue_iqd', (select coalesce(sum(revenue), 0) from pay), 'orders_paid', (select coalesce(sum(orders), 0) from pay),
      'orders_free', (select coalesce(sum(free), 0) from pay), 'orders_pending', (select count(*) from public.store_orders where status = 'pending'),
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
    'revenue_iqd', (select coalesce(sum(total_iqd), 0) from cur), 'paid', (select count(*) from cur), 'free', (select count(*) from cur where total_iqd = 0), 'gifted_iqd', (select coalesce(sum(discount_iqd), 0) from cur where total_iqd = 0), 'discount_iqd', (select coalesce(sum(discount_iqd), 0) from cur),
    'tried', (select count(*) from public.store_orders where coalesce(paid_at, created_at) >= v_from and wayl_status is distinct from 'Voided'),
    'buyers', (select count(*) from buyers), 'returning', (select count(*) from buyers where n > 1),
    'series', (select jsonb_agg(jsonb_build_object('day', d::date, 'revenue', coalesce(g.r, 0), 'orders', coalesce(g.n, 0), 'discount', coalesce(g.x, 0)) order by d) from generate_series(v_wide, v_today, interval '1 day') d
      left join (select day, sum(total_iqd) r, count(*) n, sum(discount_iqd) x from good group by day) g on g.day = d::date),
    'top_buyers', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'orders', b.n, 'total_iqd', b.total) order by b.total desc) from (select * from buyers order by total desc limit 8) b join auth.users u on u.id = b.user_id), '[]'::jsonb),
    'baskets', coalesce((select jsonb_agg(jsonb_build_object('items', items, 'orders', n, 'total_iqd', total) order by total desc) from (select * from baskets order by total desc limit 7) b), '[]'::jsonb),
    'coupons', coalesce((select jsonb_agg(jsonb_build_object('code', coupon_code, 'orders', n, 'total_iqd', total) order by total desc) from (select coupon_code, count(*) n, sum(total_iqd) total from cur where coupon_code is not null and not exists (select 1 from public.store_coupons k where k.code = cur.coupon_code and k.gift) group by 1 order by 3 desc limit 20) c), '[]'::jsonb)) into v_out;
  return v_out;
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
    'free', (select count(*) from public.store_orders o where o.total_iqd = 0 and o.status = 'paid' and o.paid_at >= v_since and exists (select 1 from public.store_order_items i where i.order_id = o.id and i.product_slug = p_product)),
    'revenue_iqd', (select coalesce(round(sum(net_iqd)), 0) from sarh_private.sold_items(v_since) where product_slug = p_product),
    'rating', (select coalesce(round(avg(rating), 1), 0) from public.store_reviews where product_slug = p_product and status = 'approved'),
    'reviews', (select count(*) from public.store_reviews where product_slug = p_product and status = 'approved'),
    'codes_ready', (select count(*) from sarh_private.gift_codes where product_slug = p_product and not disabled and use_count < max_uses and (expires_at is null or expires_at > now())),
    'codes_used', (select coalesce(sum(use_count), 0) from sarh_private.gift_codes where product_slug = p_product),
    'platforms', (select coalesce(jsonb_object_agg(platform, n), '{}'::jsonb) from (select platform, count(*) n from public.sarh_app_devices where product_slug = p_product and last_seen >= v_since group by platform) x),
    'series', (select jsonb_agg(jsonb_build_object('day', d::date, 'active', coalesce(a.active, 0), 'views', coalesce(a.views, 0), 'installs', coalesce(x.n, 0)) order by d) from generate_series(v_since, v_today, interval '1 day') d
      left join (select day, count(*) filter (where opens > 0) as active, count(*) filter (where views > 0) as views from public.sarh_app_daily where product_slug = p_product and day >= v_since group by day) a on a.day = d::date
      left join (select (installed_at at time zone 'Asia/Baghdad')::date as day, count(*) as n from public.sarh_app_devices where product_slug = p_product and installed_at is not null group by 1) x on x.day = d::date));
end $$;
commit;
notify pgrst, 'reload schema';
