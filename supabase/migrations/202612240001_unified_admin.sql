-- SARH — حساب إدارة موحّد يُعيَّن ببريده المؤكد. البريد يُضاف في القاعدة مباشرة ولا يُكتب في المستودع.
create table if not exists public.platform_admin_emails (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
alter table public.platform_admin_emails enable row level security;
revoke all on public.platform_admin_emails from public, anon, authenticated;

create or replace function public.sarh_grant_admin_by_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null
     and exists (select 1 from public.platform_admin_emails e where e.email = lower(new.email)) then
    insert into public.store_admins (user_id) values (new.id) on conflict do nothing;
    if to_regclass('public.platform_user_roles') is not null then
      insert into public.platform_user_roles (user_id, role_slug, granted_by) values (new.id, 'owner', new.id) on conflict do nothing;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.sarh_grant_admin_by_email() from public, anon, authenticated;
drop trigger if exists sarh_grant_admin_by_email on auth.users;
create trigger sarh_grant_admin_by_email after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.sarh_grant_admin_by_email();
