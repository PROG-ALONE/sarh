-- السعر من لوحة الإدارة وحدها: الباقة لا تُفرض على من اختار أنظمتها إن صار مجموعها أرخص منها
begin;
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
revoke all on function public.create_store_order(uuid, text[], text, uuid) from public, anon, authenticated;
grant execute on function public.create_store_order(uuid, text[], text, uuid) to service_role;
commit;
