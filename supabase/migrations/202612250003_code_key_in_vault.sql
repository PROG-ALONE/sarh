-- مفتاح تشفير أكواد التفعيل: تولّده القاعدة مرة واحدة ويُحفظ في Supabase Vault. لا يظهر في نص ولا في لوحة.
-- لا تحذف هذا السر: بدونه لا تُقرأ الأكواد المحفوظة.
begin;
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'sarh_code_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'sarh_code_key', 'SARH activation code encryption key');
  end if;
end $$;
create or replace function public.sarh_support_code_key()
returns text language plpgsql stable security definer set search_path = '' as $$
begin perform sarh_private.require_service(); return (select decrypted_secret from vault.decrypted_secrets where name = 'sarh_code_key'); end $$;
revoke all on function public.sarh_support_code_key() from public, anon, authenticated;
grant execute on function public.sarh_support_code_key() to service_role;
commit;
