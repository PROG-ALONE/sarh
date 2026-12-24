-- اختبار سلوكي لتوسعة المنصة. يعمل على قاعدة محلية فقط، وينتهي بـ rollback.
\set ON_ERROR_STOP 1
begin;
create temp table r(name text, ok boolean);
grant all on r to anon, authenticated, service_role;
create function pg_temp.t(n text, b boolean) returns void language sql as $$ insert into r values (n, coalesce(b, false)) $$;
create function pg_temp.fails(n text, q text) returns void language plpgsql as $$
begin execute q; insert into r values (n, false); exception when others then insert into r values (n, true); end $$;
create function pg_temp.as_user(u text, ro text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u, ''), true); perform set_config('request.jwt.claim.role', ro, true); perform set_config('role', ro, true); end $$;
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-000000000001', 'owner@test'), ('00000000-0000-0000-0000-000000000002', 'buyer@test'),
 ('00000000-0000-0000-0000-000000000003', 'admin@test'), ('00000000-0000-0000-0000-000000000004', 'thief@test');
insert into public.store_admins(user_id) values ('00000000-0000-0000-0000-000000000001');
insert into public.platform_user_roles(user_id, role_slug) values ('00000000-0000-0000-0000-000000000001', 'owner'), ('00000000-0000-0000-0000-000000000003', 'admin');
create temp table k(name text, v jsonb); grant all on k to anon, authenticated, service_role;

-- الزائر
select pg_temp.as_user(null, 'anon');
select pg_temp.t('catalog is public: five apps + bundle', (select jsonb_array_length(public.get_store_catalog()) = 6));
select pg_temp.t('kurras replaces darb and darajati at 65,000', (select count(*) = 1 from jsonb_array_elements(public.get_store_catalog()) x where x ->> 'slug' in ('darb', 'myschool') and x ->> 'name' = 'كُرّاس' and (x ->> 'price_iqd')::int = 65000));
select pg_temp.t('rukhba is not buyable', (select (x ->> 'buyable')::boolean = false from jsonb_array_elements(public.get_store_catalog()) x where x ->> 'slug' = 'rukhba'));
select pg_temp.fails('anon cannot read overview', 'select public.sarh_admin_overview(30)');
select pg_temp.fails('anon cannot generate codes', $$select public.sarh_admin_generate_codes('khizana')$$);
select pg_temp.fails('anon cannot read messages table', 'select * from public.sarh_messages');
select pg_temp.fails('anon cannot read devices table', 'select * from public.sarh_app_devices');
select pg_temp.t('anon can contact', (public.submit_contact_message('سالم', '@salim', 'buy', 'أريد شراء خِزانة', 'khizana') ->> 'reference') ~ '^[0-9A-F]{8}$');
select pg_temp.fails('short message rejected', $$select public.submit_contact_message('س', '@x', 'buy', 'x')$$);
select public.submit_contact_message('سالم', '@salim', 'buy', 'رسالة ثانية') from generate_series(1, 3);
select pg_temp.fails('fifth message within an hour is throttled', $$select public.submit_contact_message('سالم', '@SALIM', 'buy', 'رسالة خامسة')$$);
select public.log_assistant_gap('هل يعمل على ساعة ذكية؟'), public.log_assistant_gap('هل يعمل على ساعة ذكية؟'), public.log_assistant_gap('كودي SARH-ABCD-EFGH لا يعمل');
select pg_temp.t('track install', public.track_app_event('khizana', 'install', '10000000-0000-0000-0000-000000000001', 'ios'));
select public.track_app_event('khizana', 'open', '10000000-0000-0000-0000-000000000001', 'ios') from generate_series(1, 3);
select public.track_app_event('khizana', 'open', '10000000-0000-0000-0000-000000000002', 'android'), public.track_app_event('sarh', 'view', '10000000-0000-0000-0000-000000000003', 'desktop');
select pg_temp.t('unknown product ignored', not public.track_app_event('nope', 'open', '10000000-0000-0000-0000-000000000002'));
select pg_temp.t('unknown event ignored', not public.track_app_event('khizana', 'hack', '10000000-0000-0000-0000-000000000002'));

-- مستخدم عادي
select pg_temp.as_user('00000000-0000-0000-0000-000000000004', 'authenticated');
select pg_temp.fails('user cannot save items', $$select public.sarh_admin_save_item('{"slug":"evil","name":"x"}')$$);
select pg_temp.fails('user cannot save sales', $$select public.sarh_admin_save_sale('khizana','percent',50)$$);
select pg_temp.fails('user cannot list codes', 'select public.sarh_admin_codes()');
select pg_temp.fails('user cannot call private helpers', $$select sarh_private.effective_price('khizana')$$);

-- المالك
select pg_temp.as_user('00000000-0000-0000-0000-000000000001', 'authenticated');
select pg_temp.t('add a book', public.sarh_admin_save_item('{"slug":"atr","kind":"book","status":"published","name":"كتاب العطر","price_iqd":15000,"author":"المؤلف","pages":120,"accent":"#7a3b1d","gallery":[{"src":"images/x.webp","title":"الغلاف"}],"features":[{"title":"فصل","text":"نص"}],"faq":[{"q":"س","a":"ج"}],"file_path":"atr/book.pdf"}') ->> 'action' = 'created');
select pg_temp.fails('javascript url rejected', $$select public.sarh_admin_save_item('{"slug":"bad1","name":"x","app_url":"javascript:alert(1)"}')$$);
select pg_temp.fails('javascript gallery rejected', $$select public.sarh_admin_save_item('{"slug":"bad2","name":"x","gallery":[{"src":"data:text/html,x"}]}')$$);
select pg_temp.fails('foreign file path rejected', $$select public.sarh_admin_save_item('{"slug":"bad3","name":"x","file_path":"atr/book.pdf"}')$$);
select pg_temp.fails('published needs a price', $$select public.sarh_admin_save_item('{"slug":"bad4","name":"x","status":"published","price_iqd":0}')$$);
select pg_temp.t('draft saved', public.sarh_admin_save_item('{"slug":"draft1","name":"مسودة","status":"draft"}') ->> 'action' = 'created');
select pg_temp.t('sale 20% on khizana = 36000', (public.sarh_admin_save_sale('khizana', 'percent', 20, 'عرض الافتتاح') ->> 'final_price_iqd')::int = 36000);
select pg_temp.fails('sale over 90% rejected', $$select public.sarh_admin_save_sale('khizana','percent',95)$$);
select pg_temp.fails('fixed sale above price rejected', $$select public.sarh_admin_save_sale('mihwer','fixed',17500)$$);
select public.sarh_admin_save_coupon('WELCOME10', 'percent', 10, true);
insert into k select 'codes', public.sarh_admin_generate_codes('khizana', 3, 1, null, 'دفعة');
insert into k select 'book', public.sarh_admin_generate_codes('atr', 1, 1, null, '', 'sale');
insert into k select 'bundle', public.sarh_admin_generate_codes('bundle', 1, 2);
select pg_temp.t('three unique codes in format', (select count(distinct c) = 3 and bool_and(c ~ '^SARH(-[2-9A-HJ-NP-Z]{4}){4}$') from k, jsonb_array_elements_text(v -> 'codes') c where name = 'codes'));
select pg_temp.fails('201 codes rejected', $$select public.sarh_admin_generate_codes('khizana', 201)$$);
select pg_temp.t('code list hides the code itself', (select bool_and(not (x ? 'code_hash') and not (x ? 'code')) from jsonb_array_elements(public.sarh_admin_codes()) x));

-- التفعيل
select pg_temp.as_user('00000000-0000-0000-0000-000000000002', 'authenticated');
select pg_temp.t('code for another product rejected', (select public.sarh_redeem_license(v -> 'codes' ->> 0, 'mihwer') ->> 'valid' = 'false' from k where name = 'codes'));
select pg_temp.t('redeem without naming the product, lower case', (select public.sarh_redeem_license(lower(v -> 'codes' ->> 0)) ->> 'product_slug' = 'khizana' from k where name = 'codes'));
select pg_temp.t('book code grants license', (select public.sarh_redeem_license(v -> 'codes' ->> 0) ->> 'valid' = 'true' from k where name = 'book'));
select pg_temp.t('bundle grants four', (select jsonb_array_length(public.sarh_redeem_license(v -> 'codes' ->> 0) -> 'granted') = 4 from k where name = 'bundle'));
select pg_temp.t('same bundle code twice rejected', (select public.sarh_redeem_license(v -> 'codes' ->> 0) ->> 'valid' = 'false' from k where name = 'bundle'));
select pg_temp.t('book file visible to its owner only', (select x ->> 'file_path' = 'atr/book.pdf' from jsonb_array_elements(public.sarh_license_account() -> 'products') x where x ->> 'slug' = 'atr' or x ->> 'product_slug' = 'atr'));
reset role; insert into storage.objects(bucket_id, name) values ('product-files', 'atr/book.pdf');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002', 'authenticated');
select pg_temp.t('storage: buyer reads the book', (select count(*) = 1 from storage.objects where bucket_id = 'product-files'));
select pg_temp.as_user('00000000-0000-0000-0000-000000000004', 'authenticated');
select pg_temp.t('storage: others do not', (select count(*) = 0 from storage.objects where bucket_id = 'product-files'));
select pg_temp.t('used code rejected for others', (select public.sarh_redeem_license(v -> 'codes' ->> 0) ->> 'valid' = 'false' from k where name = 'codes'));
select public.sarh_redeem_license('SARH-AAAA-AAAA-AAAA-AAAA') from generate_series(1, 5);
select pg_temp.t('guessing is throttled', (select public.sarh_redeem_license(v -> 'codes' ->> 1) ->> 'message' like 'محاولات%' from k where name = 'codes'));

-- دَرْب لم يعد يُباع
select pg_temp.as_user(null, 'service_role');
select pg_temp.fails('darb is retired from sale', $$select public.create_store_order('00000000-0000-0000-0000-000000000002', array['darb'], null, gen_random_uuid())$$);

-- الطلب والخصم
select pg_temp.as_user(null, 'anon');
select pg_temp.t('coupon applies on the sale price', (public.validate_store_coupon('WELCOME10', array['khizana']) ->> 'total_iqd')::int = 32400);
select pg_temp.fails('anon cannot create orders', $$select public.create_store_order('00000000-0000-0000-0000-000000000002', array['khizana'], null, gen_random_uuid())$$);
select pg_temp.as_user(null, 'service_role');
insert into k select 'o1', public.create_store_order('00000000-0000-0000-0000-000000000002', array['khizana', 'atr'], 'WELCOME10', gen_random_uuid());
insert into k select 'o2', public.create_store_order('00000000-0000-0000-0000-000000000002', array['khizana', 'dhura', 'mihwer', 'myschool', 'atr'], null, gen_random_uuid());
select pg_temp.t('order = (36000 + 15000) - 10%', (select (v ->> 'total_iqd')::int = 45900 from k where name = 'o1'));
select pg_temp.t('four apps + book = bundle + book', (select (v ->> 'total_iqd')::int = 130000 from k where name = 'o2'));
select pg_temp.t('order label uses the product name', (select v -> 'items' @> '[{"label":"كتاب العطر"}]' from k where name = 'o2'));
select pg_temp.fails('bundle plus its own item rejected', $$select public.create_store_order('00000000-0000-0000-0000-000000000002', array['bundle','khizana'], null, gen_random_uuid())$$);
select pg_temp.fails('paid order with a missing entitlement rejected', format($$select public.complete_store_order(%L, 'l', 'c', 'Complete', 130000, 'IQD', now(), '[]')$$, (select v ->> 'reference_id' from k where name = 'o2')));
select pg_temp.t('bundle + book completes with five entitlements', (select (public.complete_store_order(v ->> 'reference_id', 'l', 'c', 'Complete', 130000, 'IQD', now(),
  (select jsonb_agg(jsonb_build_object('product_slug', s, 'activation_code_hash', encode(extensions.digest(s, 'sha256'), 'hex'), 'activation_code_ciphertext', 'x', 'activation_code_iv', 'y', 'activation_code_preview', 'ABCD'))
   from unnest(array['khizana','dhura','mihwer','myschool','atr']) s)) ->> 'completed')::boolean from k where name = 'o2'));

-- الربط: المنتج الصحيح
select pg_temp.as_user('00000000-0000-0000-0000-000000000002', 'authenticated');
insert into k select 'nonce', public.sarh_create_link_challenge();
select pg_temp.fails('user cannot link directly', $$select public.sarh_link_verified_account(gen_random_uuid(), gen_random_uuid(), repeat('a', 64), 'khizana')$$);
select pg_temp.as_user(null, 'service_role');
select public.sarh_link_verified_account('00000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', (select v ->> 'nonce' from k where name = 'nonce'), 'khizana');
select pg_temp.t('khizana link is recorded as khizana', public.sarh_product_access('20000000-0000-0000-0000-000000000001', 'khizana') ->> 'product_slug' = 'khizana');
select pg_temp.t('and not as mihwer', public.sarh_product_access('20000000-0000-0000-0000-000000000001', 'mihwer') ->> 'status' = 'link_required');

-- الأدوار والإحصاءات
select pg_temp.as_user('00000000-0000-0000-0000-000000000003', 'authenticated');
select pg_temp.fails('admin cannot revoke the owner', $$select public.sarh_admin_revoke_role('00000000-0000-0000-0000-000000000001', 'owner')$$);
select pg_temp.fails('admin cannot grant owner', $$select public.sarh_admin_assign_role('00000000-0000-0000-0000-000000000003', 'owner')$$);
select pg_temp.fails('admin role cannot issue codes', $$select public.sarh_admin_generate_codes('khizana')$$);
insert into k select 'st', public.sarh_admin_app_stats('khizana', 30);
insert into k select 'ov', public.sarh_admin_overview(30);
select pg_temp.t('stats: active=2 installs=1 series=30', (select (v ->> 'active_30')::int = 2 and (v ->> 'installs')::int = 1 and jsonb_array_length(v -> 'series') = 30 from k where name = 'st'));
select pg_temp.t('stats: platforms', (select v -> 'platforms' = '{"ios":1,"android":1}'::jsonb from k where name = 'st'));
select pg_temp.t('overview: revenue, visitors, messages', (select (v -> 'totals' ->> 'revenue_iqd')::int = 130000 and (v -> 'totals' ->> 'visitors')::int = 1 and (v -> 'totals' ->> 'messages_new')::int = 4 from k where name = 'ov'));
select pg_temp.t('assistant gap counted, code never logged', (select jsonb_array_length(g) = 1 and (g -> 0 ->> 'hits')::int = 2 from public.sarh_admin_assistant_gaps() g));
select public.sarh_admin_delete_product('atr');
select pg_temp.as_user(null, 'service_role');
select pg_temp.fails('deleted product is not sellable', $$select public.create_store_order('00000000-0000-0000-0000-000000000002', array['atr'], null, gen_random_uuid())$$);
reset role;
\pset format unaligned
\pset tuples_only on
select 'FAIL: ' || name from r where not ok;
select count(*) filter (where ok) || ' passed, ' || count(*) filter (where not ok) || ' failed' from r;
rollback;
