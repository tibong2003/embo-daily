-- Chạy MỘT lần trong SQL Editor sau khi deploy hàm send-reminders. Thay <PROJECT_REF>.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('https://<PROJECT_REF>.supabase.co/functions/v1/send-reminders', 'reminders_url');
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret');

select cron.schedule('embo-daily-reminders', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_url'),
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 30000)
$$);
select cron.schedule('embo-daily-trash', '17 20 * * *', 'select public.purge_trash()');
select cron.schedule('embo-daily-notif-clean', '27 20 * * *', 'select public.clean_notifications()');

-- Đợi khoảng 2 phút rồi lấy khoá công khai để đặt vào VITE_VAPID_PUBLIC_KEY:
-- select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public';

-- Dọn ảnh không còn ai dùng (sau khi chạy migration library_ideas_goals)
select cron.schedule('embo-daily-images', '37 20 * * *', 'select public.clean_images()');

-- Sao lưu mỗi đêm, 0 giờ 10 giờ Việt Nam (sau khi chạy migration daily_backup)
select cron.schedule('embo-daily-backup', '10 17 * * *', 'select public.backup_all()');
