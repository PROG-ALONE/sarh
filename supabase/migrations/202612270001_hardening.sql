-- تحصين: حد لكل اتصال على ما يكتبه الزائر وعلى تخمين أكواد الخصم، ونزع صلاحيات زائدة، ونسخة احتياطية للمدير، وفهارس.
begin;
create function pg_temp.p(f regprocedure, variadic r text[]) returns void language plpgsql as $p$
declare d text := pg_get_functiondef(f); i int;
begin
  for i in 1 .. cardinality(r) / 2 loop
    if (length(d) - length(replace(d, r[2*i-1], ''))) <> length(r[2*i-1]) then raise exception 'anchor % in %', i, f; end if;
    d := replace(d, r[2*i-1], r[2*i]);
  end loop;
  execute d;
end $p$;

-- 1) عدّاد مؤقت لكل اتصال: بصمة مملّحة لا العنوان نفسه، وتُحذف خلال يوم
create unlogged table if not exists sarh_private.request_hits (key text not null, slot bigint not null, hits integer not null default 1, at timestamptz not null default now(), primary key (key, slot));
create index if not exists request_hits_at on sarh_private.request_hits (at);
create table if not exists sarh_private.hit_salt (one boolean primary key default true check (one), salt text not null default gen_random_uuid()::text || gen_random_uuid()::text);
insert into sarh_private.hit_salt default values on conflict do nothing;
alter table sarh_private.request_hits enable row level security;
alter table sarh_private.hit_salt enable row level security;
revoke all on sarh_private.request_hits, sarh_private.hit_salt from public, anon, authenticated;
create or replace function sarh_private.too_many(p_what text, p_max integer, p_seconds integer, p_add integer default 1)
returns boolean language plpgsql security definer set search_path = '' as $$
declare h json; ip text; k text; s bigint := floor(extract(epoch from now()) / p_seconds); n integer;
begin
  begin h := nullif(current_setting('request.headers', true), '')::json; exception when others then return false; end;
  ip := coalesce(nullif(h ->> 'cf-connecting-ip', ''), nullif(btrim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''));
  if ip is null then return false; end if;
  k := md5(p_what || '|' || ip || '|' || (select salt from sarh_private.hit_salt));
  if p_add = 0 then return coalesce((select hits from sarh_private.request_hits where key = k and slot = s), 0) >= p_max; end if;
  insert into sarh_private.request_hits as t (key, slot, hits) values (k, s, p_add) on conflict (key, slot) do update set hits = t.hits + p_add returning hits into n;
  if random() < 0.01 then delete from sarh_private.request_hits where ctid = any(array(select ctid from sarh_private.request_hits where at < now() - interval '1 day' limit 2000)); end if;
  return n > p_max;
end $$;
revoke all on function sarh_private.too_many(text, integer, integer, integer) from public, anon, authenticated;

-- 2) تخمين أكواد الخصم: 20 محاولة خاطئة لكل اتصال في عشر دقائق
select pg_temp.p('public.validate_store_coupon(text,text[])',
'select array_agg(distinct btrim(product_slug))', $r$if sarh_private.too_many('coupon', 20, 600, 0) then
    return jsonb_build_object('valid', false, 'message', 'محاولات كثيرة. انتظر عشر دقائق ثم أعد المحاولة.');
  end if;
  select array_agg(distinct btrim(product_slug))$r$,
'if not found or not v_coupon.active then', $r$if not found or not v_coupon.active then
    perform sarh_private.too_many('coupon', 20, 600);$r$);
select pg_temp.p('public.sarh_claim_free(text[],text,uuid)', 'v := sarh_private.make_order(', $r$if sarh_private.too_many('coupon', 20, 600, 0) then raise exception 'محاولات كثيرة. انتظر عشر دقائق ثم أعد المحاولة.' using errcode = '22023'; end if;
  if not exists (select 1 from public.store_coupons where code = upper(btrim(p_coupon)) and active) then
    perform sarh_private.too_many('coupon', 20, 600);
    return jsonb_build_object('error', 'كود الخصم غير صالح أو غير مفعّل.');
  end if;
  v := sarh_private.make_order($r$);
select pg_temp.p('public.sarh_admin_save_coupon(text,text,integer,boolean,timestamptz,timestamptz,integer,integer,text[],text)', 'v := public.sarh_admin_save_coupon(', $r$if p_discount_type = 'percent' and p_discount_value = 100 and v_email is null and p_active and char_length(btrim(p_code)) < 10 then
    raise exception 'كود 100%% بلا بريد يجب أن يكون 10 أحرف على الأقل حتى لا يُخمَّن. زد طوله أو اربطه ببريد.' using errcode = '22023'; end if;
  v := public.sarh_admin_save_coupon($r$);

-- الباقة لا تُباع وفيها نظام غير متاح، حتى بنداء مباشر للخادم
select pg_temp.p('sarh_private.make_order(uuid,text[],text,uuid)', 'select count(*), coalesce(sum(sarh_private.effective_price(slug)), 0)', $r$if 'bundle' = any(v_products) and (select count(*) from public.store_products where slug = any(v_all_products) and active) < cardinality(v_all_products) then
    raise exception 'الباقة غير متاحة الآن لأن أحد أنظمتها لم يُنشر بعد.' using errcode = '22023';
  end if;

  select count(*), coalesce(sum(sarh_private.effective_price(slug)), 0)$r$);

-- 3) الإغراق: رسائل وأسئلة وأجهزة وهمية من اتصال واحد لا توقف غيره
select pg_temp.p('public.submit_contact_message(text,text,text,text,text)', $r$perform pg_advisory_xact_lock(hashtextextended('sarh-contact', 0));$r$, $r$if sarh_private.too_many('contact', 8, 3600) then raise exception 'وصلت رسائل كثيرة من اتصالك خلال ساعة. أعد المحاولة لاحقاً.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sarh-contact', 0));$r$, '>= 200)', '>= 600)');
select pg_temp.p('public.log_assistant_gap(text)', $r$if not exists (select 1 from public.sarh_assistant_gaps where question = v)$r$, $r$if sarh_private.too_many('gap', 40, 3600) then return; end if;
  if not exists (select 1 from public.sarh_assistant_gaps where question = v)$r$);
select pg_temp.p('public.track_app_event(text,text,uuid,text)', $r$and (select count(*) from public.sarh_app_devices where product_slug = p_product and first_seen > now() - interval '1 day') >= 20000 then return false; end if;$r$, $r$and ((select count(*) from public.sarh_app_devices where product_slug = p_product and first_seen > now() - interval '1 day') >= 20000 or sarh_private.too_many('device', 400, 3600)) then return false; end if;$r$);

-- 4) دوال تحتاج دخولاً كانت قابلة للنداء من الزائر، وكانت ترفضه في داخلها. الآن لا تصل إليه أصلاً
do $d$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.prorettype = 'trigger'::regtype as is_trigger from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in
    ('create_store_profile', 'enforce_store_refund_policy', 'normalize_store_refund_order_status', 'revoke_store_entitlements_at_refund_limit', 'moderate_store_review', 'submit_store_review', 'get_store_admin_analytics',
     'submit_store_refund_request', 'review_store_refund_request', 'complete_store_refund_request', 'redeem_store_activation_code', 'get_store_refund_requests') loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.is_trigger then execute format('revoke all on function %s from authenticated', f.sig); else execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop; end $d$;

-- 5) نسخة احتياطية كاملة لبيانات العمل، للمدير وحده. الأكواد فيها مشفرة كما هي في القاعدة
create or replace function public.sarh_admin_backup()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := sarh_private.require_platform_admin(); t text; v jsonb; r jsonb := '{}'::jsonb;
begin
  foreach t in array array['platform_products', 'store_products', 'store_product_sales', 'platform_page_sections', 'platform_settings', 'sarh_policies', 'sarh_policy_history', 'store_coupons', 'store_coupon_products', 'profiles', 'store_admins', 'platform_user_roles',
    'store_orders', 'store_order_items', 'store_entitlements', 'sarh_licenses', 'sarh_trials', 'sarh_account_links', 'store_refund_requests', 'store_refund_status_history', 'store_reviews', 'sarh_messages', 'sarh_requests', 'sarh_request_messages', 'platform_audit_log'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into v; r := r || jsonb_build_object(t, v);
  end loop;
  r := r || jsonb_build_object('users', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email, 'created_at', created_at)), '[]'::jsonb) from auth.users));
  insert into public.platform_audit_log (actor, action, entity_type, entity_id, detail) values (v_actor, 'backup_taken', 'store', 'all', '{}'::jsonb);
  return jsonb_build_object('made_at', now(), 'project', 'sarh', 'tables', r);
end $$;
revoke all on function public.sarh_admin_backup() from public, anon;
grant execute on function public.sarh_admin_backup() to authenticated;

-- 6) فهارس للأعمدة التي يُبحث بها عند كثرة البيانات
create index if not exists store_refund_requests_user_idx on public.store_refund_requests (user_id);
create index if not exists sarh_messages_user_idx on public.sarh_messages (user_id);
create index if not exists sarh_requests_entitlement_idx on public.sarh_requests (entitlement_id);
create index if not exists store_orders_coupon_idx on public.store_orders (coupon_code) where coupon_code is not null;
create index if not exists store_entitlements_product_idx on public.store_entitlements (product_slug);
create index if not exists sarh_licenses_product_idx on public.sarh_licenses (product_slug, status);
create index if not exists store_reviews_product_idx on public.store_reviews (product_slug, status);
create index if not exists sarh_gift_redemptions_user_idx on sarh_private.gift_redemptions (user_id);
-- 7) الحالة الحالية للأنظمة: ذُرى لم يجهز بعد فيظهر مكانه فقط، ومِحوَر صار نَيْسَب
update public.platform_products set status = 'soon', updated_at = now() where slug = 'dhura' and status = 'published';
update public.store_products set active = false where slug = 'dhura';
update public.platform_products set name = 'نَيْسَب', updated_at = now() where slug = 'mihwer' and name = 'مِحوَر';
commit;
notify pgrst, 'reload schema';
