-- صَرح 2027-01-01: مركز الإشعارات. كل حدث يهم صاحب الحساب يصل مرة واحدة: داخل صَرح، وداخل التطبيق، وعلى الهاتف لمن أذن.
-- إضافة فقط: المشغلات تكتب في جدول جديد، ولا تغيّر ما كان.
begin;
create table if not exists sarh_private.notices (
  id bigint generated always as identity primary key, email text not null, product_slug text, kind text not null check (kind in ('access', 'points', 'reply', 'request', 'message', 'admin')),
  title text not null, body text not null default '', link text not null default 'account.html', created_at timestamptz not null default now(), read_at timestamptz, pushed_at timestamptz);
create index if not exists notices_mail on sarh_private.notices(email, id desc);
create index if not exists notices_push on sarh_private.notices(id) where pushed_at is null;
create table if not exists sarh_private.push_subs (endpoint text primary key, email text not null, product_slug text not null, p256dh text not null, auth text not null, fails integer not null default 0, created_at timestamptz not null default now());
create index if not exists push_subs_mail on sarh_private.push_subs(email);
create table if not exists sarh_private.push_keys (one boolean primary key default true check (one), pub text not null, priv text not null);
do $$ declare t text; begin foreach t in array array['notices', 'push_subs', 'push_keys'] loop execute format('alter table sarh_private.%I enable row level security', t); execute format('revoke all on sarh_private.%I from public, anon, authenticated', t); end loop; end $$;

create or replace function sarh_private.app_name(p_product text) returns text language sql stable security definer set search_path = '' as $$ select case p_product when 'khizana' then 'خِزانة' when 'mihwer' then 'نَيْسَب' when 'myschool' then 'كُرّاس' when 'rukhba' then 'رُكبة' when 'dhura' then 'ذُرى' when 'bundle' then 'الحزمة' else 'صَرح' end $$;
-- الحدث نفسه خلال عشر دقائق لا يصل مرتين. وفشل الإشعار لا يوقف العملية التي سببته.
create or replace function sarh_private.notify(p_email text, p_product text, p_kind text, p_title text, p_body text, p_link text default 'account.html') returns void language plpgsql security definer set search_path = '' as $$ begin
  if coalesce(p_email, '') !~ '@' then return; end if;
  if exists (select 1 from sarh_private.notices where email = lower(p_email) and kind = p_kind and title = left(p_title, 90) and body = left(coalesce(p_body, ''), 300) and created_at > now() - interval '10 minutes') then return; end if;
  insert into sarh_private.notices (email, product_slug, kind, title, body, link) values (lower(p_email), p_product, p_kind, left(p_title, 90), left(coalesce(p_body, ''), 300), p_link);
exception when others then raise warning 'notice: %', sqlerrm; end $$;
create or replace function sarh_private.notify_admins(p_product text, p_title text, p_body text, p_link text) returns void language plpgsql security definer set search_path = '' as $$ declare m text; begin
  for m in select lower(u.email) from auth.users u join public.store_admins a on a.user_id = u.id where u.email_confirmed_at is not null union select lower(u.email) from auth.users u join public.platform_user_roles r on r.user_id = u.id and r.role_slug in ('owner', 'admin') where u.email_confirmed_at is not null union select email from sarh_private.app_admins where product_slug = p_product
  loop perform sarh_private.notify(m, p_product, 'admin', p_title, p_body, p_link); end loop; end $$;

create or replace function sarh_private.on_points() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if tg_op = 'UPDATE' and new.amount = old.amount then return new; end if;
  perform sarh_private.notify(new.email, new.product_slug, 'points', 'وصلتك ' || new.amount || ' نقطة', new.reason, 'account.html#voice'); return new; end $$;
create or replace function sarh_private.on_feedback() returns trigger language plpgsql security definer set search_path = '' as $$ declare v text := sarh_private.app_name(new.product_slug); begin
  if tg_op = 'INSERT' then perform sarh_private.notify_admins(new.product_slug, case new.kind when 'problem' then 'مشكلة في ' when 'idea' then 'اقتراح لـ' else 'تقييم لـ' end || v, new.title, 'admin.html#voice'); return new; end if;
  if new.status = 'agreed' and old.status <> 'agreed' then perform sarh_private.notify_admins(new.product_slug, 'وافق صاحب الاقتراح على التكلفة', new.title, 'admin.html#voice');
  elsif new.status is distinct from old.status or new.reply is distinct from old.reply then
    perform sarh_private.notify(new.email, new.product_slug, 'reply', case new.status when 'accepted' then 'قبلنا ما أرسلته عن ' when 'quoted' then 'عرضنا عليك تكلفة مميزة في ' when 'building' then 'نعمل على طلبك في ' when 'done' then 'نُفذ طلبك في ' else 'رد على ما أرسلته عن ' end || v, case when new.reply <> '' then new.reply else new.title end, 'account.html#voice'); end if;
  return new; end $$;
create or replace function sarh_private.on_access() returns trigger language plpgsql security definer set search_path = '' as $$ declare v_mail text; begin
  if tg_table_name = 'app_activations' then v_mail := new.email; if new.stopped_at is not null then return new; end if;
  else if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then return new; end if; select lower(email) into v_mail from auth.users where id = new.user_id; end if;
  perform sarh_private.notify(v_mail, new.product_slug, 'access', 'فُتح لك ' || sarh_private.app_name(new.product_slug), 'كل شيء مفتوح الآن، وبياناتك كما تركتها.', 'account.html#library'); return new; end $$;
create or replace function sarh_private.on_request() returns trigger language plpgsql security definer set search_path = '' as $$ declare r public.sarh_requests%rowtype; begin
  select * into r from public.sarh_requests where id = new.request_id;
  if new.author = 'user' then perform sarh_private.notify_admins(null, case r.kind when 'delete' then 'طلب حذف حساب' else 'طلب مساعدة جديد' end, new.body, 'admin.html#requests');
  else perform sarh_private.notify((select email from auth.users where id = r.user_id), null, 'request', 'جديد في طلبك', new.body, 'help.html'); end if; return new; end $$;
create or replace function sarh_private.on_message() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform sarh_private.notify_admins(null, 'رسالة جديدة من الموقع', '', 'admin.html#messages'); return new; end $$;
drop trigger if exists sarh_notice on sarh_private.points; create trigger sarh_notice after insert or update on sarh_private.points for each row execute function sarh_private.on_points();
drop trigger if exists sarh_notice on public.sarh_feedback; create trigger sarh_notice after insert or update on public.sarh_feedback for each row execute function sarh_private.on_feedback();
drop trigger if exists sarh_notice on sarh_private.app_activations; create trigger sarh_notice after insert or update on sarh_private.app_activations for each row execute function sarh_private.on_access();
drop trigger if exists sarh_notice on public.sarh_licenses; create trigger sarh_notice after insert or update on public.sarh_licenses for each row execute function sarh_private.on_access();
drop trigger if exists sarh_notice on public.sarh_request_messages; create trigger sarh_notice after insert on public.sarh_request_messages for each row execute function sarh_private.on_request();
drop trigger if exists sarh_notice on public.sarh_messages; create trigger sarh_notice after insert on public.sarh_messages for each row execute function sarh_private.on_message();

-- ما يراه صاحب الحساب. داخل التطبيق يرى إشعارات ذلك التطبيق وما يخص حسابه عموماً.
create or replace function sarh_private.notice_list(p_email text, p_product text, p_read boolean) returns jsonb language plpgsql security definer set search_path = '' as $$ declare v jsonb; begin
  select jsonb_build_object('unread', (select count(*) from sarh_private.notices where email = lower(p_email) and read_at is null and (p_product is null or product_slug = p_product or product_slug is null)),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'product', n.product_slug, 'title', n.title, 'body', n.body, 'link', n.link, 'at', n.created_at, 'new', n.read_at is null) order by n.id desc) from (select * from sarh_private.notices where email = lower(p_email) and (p_product is null or product_slug = p_product or product_slug is null) order by id desc limit 40) n), '[]'::jsonb)) into v;
  if p_read then update sarh_private.notices set read_at = now() where email = lower(p_email) and read_at is null and (p_product is null or product_slug = p_product or product_slug is null); end if;
  return v; end $$;
create or replace function public.sarh_my_notices(p_read boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$ declare v uuid := sarh_private.require_user(); begin return sarh_private.notice_list((select email from auth.users where id = v), null, p_read); end $$;
create or replace function public.sarh_app_notices(p_product text, p_email text, p_read boolean) returns jsonb language plpgsql security definer set search_path = '' as $$ begin perform sarh_private.require_service(); return sarh_private.notice_list(p_email, nullif(p_product, 'sarh'), p_read); end $$;
create or replace function public.sarh_push_key(p_pub text default null, p_priv text default null) returns jsonb language plpgsql security definer set search_path = '' as $$ begin perform sarh_private.require_service();
  if p_pub is not null and p_priv is not null then insert into sarh_private.push_keys (pub, priv) values (p_pub, p_priv) on conflict do nothing; end if; return (select jsonb_build_object('pub', pub, 'priv', priv) from sarh_private.push_keys); end $$;
create or replace function public.sarh_push_sub(p_product text, p_email text, p_endpoint text, p_p256dh text default null, p_auth text default null) returns jsonb language plpgsql security definer set search_path = '' as $$ begin perform sarh_private.require_service();
  if p_p256dh is null then delete from sarh_private.push_subs where endpoint = p_endpoint and email = lower(p_email); return jsonb_build_object('on', false); end if;
  insert into sarh_private.push_subs (endpoint, email, product_slug, p256dh, auth) values (p_endpoint, lower(p_email), p_product, p_p256dh, p_auth) on conflict (endpoint) do update set email = excluded.email, product_slug = excluded.product_slug, p256dh = excluded.p256dh, auth = excluded.auth, fails = 0;
  delete from sarh_private.push_subs where endpoint in (select endpoint from sarh_private.push_subs where email = lower(p_email) order by created_at desc offset 20); return jsonb_build_object('on', true); end $$;
-- يأخذ ما لم يُرسل مرة واحدة، ولو عملت نسختان معاً. ما مضى عليه يوم لا يزعج أحداً متأخراً.
create or replace function public.sarh_push_take() returns jsonb language plpgsql security definer set search_path = '' as $$ declare v jsonb; begin perform sarh_private.require_service();
  with t as (select id from sarh_private.notices where pushed_at is null order by id limit 100 for update skip locked), d as (update sarh_private.notices n set pushed_at = now() from t where n.id = t.id returning n.*)
  -- جهاز فيه أكثر من تطبيق: إشعار التطبيق يصل من تطبيقه إن أذن له، وإلا فمن صَرح
  select coalesce(jsonb_agg(jsonb_build_object('title', d.title, 'body', d.body, 'link', d.link, 'kind', d.kind, 'id', d.id, 'app', s.product_slug, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb) into v from d join sarh_private.push_subs s on s.email = d.email
    where d.created_at > now() - interval '1 day' and (s.product_slug = d.product_slug and d.kind <> 'admin' or s.product_slug = 'sarh' and (d.kind = 'admin' or d.product_slug is null or not exists (select 1 from sarh_private.push_subs x where x.email = d.email and x.product_slug = d.product_slug)));
  return v; end $$;
create or replace function public.sarh_push_gone(p_endpoints text[]) returns void language plpgsql security definer set search_path = '' as $$ begin perform sarh_private.require_service(); delete from sarh_private.push_subs where endpoint = any(p_endpoints); end $$;
-- حذف الحساب يأخذ معه إشعاراته وأجهزته
create or replace function sarh_private.on_account_gone() returns trigger language plpgsql security definer set search_path = '' as $$ begin delete from sarh_private.notices where email = lower(old.email); delete from sarh_private.push_subs where email = lower(old.email); return old; exception when others then return old; end $$;
do $$ begin execute 'drop trigger if exists sarh_notice_gone on auth.users'; execute 'create trigger sarh_notice_gone after delete on auth.users for each row execute function sarh_private.on_account_gone()'; exception when insufficient_privilege then raise notice 'auth.users trigger skipped'; end $$;
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, ns.nspname ns, p.proname n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace where (ns.nspname = 'sarh_private' and p.proname in ('app_name', 'notify', 'notify_admins', 'on_points', 'on_feedback', 'on_access', 'on_request', 'on_message', 'notice_list', 'on_account_gone')) or (ns.nspname = 'public' and p.proname in ('sarh_my_notices', 'sarh_app_notices', 'sarh_push_key', 'sarh_push_sub', 'sarh_push_take', 'sarh_push_gone')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    if f.n = 'sarh_my_notices' then execute format('grant execute on function %s to authenticated', f.s); elsif f.ns = 'public' then execute format('grant execute on function %s to service_role', f.s); end if; end loop; end $$;
commit;
