-- وظائف الخادم (store-account وcreate-store-checkout وwayl-webhook وstore-activation-email) تعمل بالدور service_role.
-- لم يكن لهذا الدور أي صلاحية على الجداول، فكانت تعيد خطأ 500. هذه أقل صلاحية تحتاجها، ولا تمس anon ولا authenticated ولا RLS.
-- التراجع: revoke select on ... from service_role; revoke update (checkout_url, wayl_link_id, wayl_code, wayl_status, updated_at) on public.store_orders from service_role;
grant usage on schema public to service_role;
grant select on public.profiles, public.store_admins, public.store_orders, public.store_order_items,
  public.store_entitlements, public.store_refund_requests to service_role;
grant update (checkout_url, wayl_link_id, wayl_code, wayl_status, updated_at) on public.store_orders to service_role;
