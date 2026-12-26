-- إلغاء بيع يدوي سُجّل بالخطأ: يوقف كوده وترخيصه، ويخرجه من الأرقام، ويبقيه في السجل
begin;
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
  update public.store_activation_email_outbox q set status = 'failed_final', last_error = null, lease_id = null, lease_expires_at = null
    from public.store_entitlements e where e.id = q.entitlement_id and e.order_id = o.id and q.status in ('pending', 'failed');
  if o.coupon_code is not null then update public.store_coupons set redeemed_count = greatest(0, redeemed_count - 1) where code = o.coupon_code; end if;
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail)
    values (v_actor, 'sale_voided', 'store', o.wayl_reference_id, jsonb_build_object('total_iqd', o.total_iqd, 'reason', left(btrim(coalesce(p_reason, '')), 200)));
  return jsonb_build_object('voided', true, 'duplicate', false);
end $$;
revoke all on function public.sarh_admin_void_sale(uuid, text) from public, anon;
grant execute on function public.sarh_admin_void_sale(uuid, text) to authenticated;

-- الملغى لا يُحسب محاولة شراء لم تكتمل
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
    'tried', (select count(*) from public.store_orders where coalesce(paid_at, created_at) >= v_from and wayl_status is distinct from 'Voided'),
    'buyers', (select count(*) from buyers), 'returning', (select count(*) from buyers where n > 1),
    'series', (select jsonb_agg(jsonb_build_object('day', d::date, 'revenue', coalesce(g.r, 0), 'orders', coalesce(g.n, 0), 'discount', coalesce(g.x, 0)) order by d) from generate_series(v_wide, v_today, interval '1 day') d
      left join (select day, sum(total_iqd) r, count(*) n, sum(discount_iqd) x from good group by day) g on g.day = d::date),
    'top_buyers', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'orders', b.n, 'total_iqd', b.total) order by b.total desc) from (select * from buyers order by total desc limit 8) b join auth.users u on u.id = b.user_id), '[]'::jsonb),
    'baskets', coalesce((select jsonb_agg(jsonb_build_object('items', items, 'orders', n, 'total_iqd', total) order by total desc) from (select * from baskets order by total desc limit 7) b), '[]'::jsonb),
    'coupons', coalesce((select jsonb_agg(jsonb_build_object('code', coupon_code, 'orders', n, 'total_iqd', total) order by total desc) from (select coupon_code, count(*) n, sum(total_iqd) total from cur where coupon_code is not null group by 1 order by 3 desc limit 20) c), '[]'::jsonb)) into v_out;
  return v_out;
end $$;

-- وتعرف اللوحة أي طلب يمكن إلغاؤه
create or replace function public.sarh_admin_orders(p_product text default null, p_limit integer default 100, p_query text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(btrim(left(coalesce(p_query, ''), 80))), ''); v_like text;
begin
  perform sarh_private.require_admin();
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select o.id, o.status, o.subtotal_iqd, o.discount_iqd, o.total_iqd, o.coupon_code, o.wayl_reference_id as reference, o.created_at, o.paid_at, u.email,
      (o.status = 'paid' and o.wayl_link_id is null) as can_void,
      (select jsonb_agg(i.label order by i.label) from public.store_order_items i where i.order_id = o.id) as items
    from public.store_orders o join auth.users u on u.id = o.user_id
    where (p_product is null or exists (select 1 from public.store_order_items i where i.order_id = o.id and i.product_slug = p_product))
      and (v_q is null or lower(u.email) like v_like or lower(o.wayl_reference_id) like v_like or lower(coalesce(o.coupon_code, '')) like v_like or o.id::text like v_like)
    order by o.created_at desc limit greatest(1, least(coalesce(p_limit, 100), 500))) x), '[]'::jsonb);
end $$;
commit;
