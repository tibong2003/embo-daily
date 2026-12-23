-- Khoá của phần nhắc việc nằm trong Vault và do máy chủ tự sinh: không ai phải chép tay, không nằm trong mã nguồn.
create function public.reminder_config() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return (select coalesce(jsonb_object_agg(s.name, s.decrypted_secret), '{}') from vault.decrypted_secrets s
    where s.name in ('cron_secret', 'vapid_public', 'vapid_private'));
end $$;

-- Chỉ ghi khi chưa có: đổi khoá VAPID sẽ làm mọi thiết bị đã bật nhắc phải bật lại.
create function public.init_vapid(p_public text, p_private text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('vapid', 0));
  if not exists (select 1 from vault.secrets where name = 'vapid_private') then
    perform vault.create_secret(p_public, 'vapid_public');
    perform vault.create_secret(p_private, 'vapid_private');
  end if;
  return public.reminder_config();
end $$;

revoke all on function public.reminder_config(), public.init_vapid(text, text) from public, anon, authenticated;
grant execute on function public.reminder_config(), public.init_vapid(text, text) to service_role;
