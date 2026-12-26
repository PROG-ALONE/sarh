-- حساب المستخدم في طلب واحد مباشر من القاعدة، بدل انتظار وظيفتين. الأكواد نفسها لا تخرج من هنا؛ تبقى عند store-account.
begin;
create or replace function public.sarh_my_account()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := sarh_private.require_user();
begin
  return jsonb_build_object(
    'profile', jsonb_build_object('username', coalesce((select p.username from public.profiles p where p.id = v_user), '')),
    'is_admin', exists (select 1 from public.store_admins a where a.user_id = v_user),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'status', o.status, 'currency', o.currency, 'subtotal_iqd', o.subtotal_iqd, 'discount_iqd', o.discount_iqd, 'total_iqd', o.total_iqd,
        'coupon_code', o.coupon_code, 'checkout_url', o.checkout_url, 'created_at', o.created_at, 'paid_at', o.paid_at,
        'items', coalesce((select jsonb_agg(jsonb_build_object('order_id', i.order_id, 'product_slug', i.product_slug, 'label', i.label, 'unit_price_iqd', i.unit_price_iqd, 'quantity', i.quantity) order by i.id) from public.store_order_items i where i.order_id = o.id), '[]'::jsonb),
        'entitlements', case when o.status in ('paid', 'partially_refunded') then coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'order_id', e.order_id, 'product_slug', e.product_slug, 'status', e.status,
            'activation_code_preview', e.activation_code_preview, 'issued_at', e.issued_at, 'activated_at', e.activated_at) order by e.issued_at desc) from public.store_entitlements e where e.order_id = o.id and e.user_id = v_user and e.status <> 'revoked'), '[]'::jsonb) else '[]'::jsonb end,
        'refund_requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'order_id', r.order_id, 'reason', r.reason, 'requested_amount_iqd', r.requested_amount_iqd, 'actual_amount_iqd', r.actual_amount_iqd, 'status', r.status,
            'review_note', r.review_note, 'created_at', r.created_at, 'reviewed_at', r.reviewed_at, 'completed_at', r.completed_at) order by r.created_at desc) from public.store_refund_requests r where r.order_id = o.id and r.user_id = v_user), '[]'::jsonb)) order by o.created_at desc)
      from (select * from public.store_orders where user_id = v_user order by created_at desc limit 50) o), '[]'::jsonb),
    'licensing', public.sarh_license_account());
end $$;
revoke all on function public.sarh_my_account() from public, anon;
grant execute on function public.sarh_my_account() to authenticated;
commit;
