-- Thư viện, ý tưởng, mục tiêu, review tuần. Phải chạy trước khi phát hành app có các mục này.
alter table public.records drop constraint records_type_check;
alter table public.records add constraint records_type_check
  check (type in ('task', 'project', 'habit', 'log', 'sheet', 'media', 'idea', 'goal', 'review', 'settings'));

-- Ảnh tách khỏi records: kéo thay đổi vẫn nhẹ, ảnh chỉ tải khi cần xem.
create table public.images (
  user_id    uuid not null references auth.users (id) on delete cascade,
  id         text not null check (id ~ '^[0-9a-f-]{36}$'),
  data       text not null check (length(data) <= 420000 and data ~ '^data:image/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$'),
  used_at    timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.images enable row level security;
revoke all on public.images from anon, authenticated;
grant select on public.images to authenticated;
create policy "chỉ xem ảnh của mình" on public.images for select to authenticated using (user_id = (select auth.uid()));

create function public.save_image(p_id text, p_data text) returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended('images' || uid::text, 0));
  if (select count(*) from public.images where user_id = uid) >= 150 then raise exception 'đã đủ 150 ảnh' using errcode = '54000'; end if;
  insert into public.images (user_id, id, data) values (uid, p_id, p_data) on conflict do nothing;
end $$;

-- Ảnh không còn bản ghi nào dùng trong 35 ngày thì xoá: dài hơn thùng rác và bản sao lưu.
create function public.clean_images() returns void language sql security definer set search_path = '' as $$
  update public.images i set used_at = now() where exists (
    select 1 from public.records r where r.user_id = i.user_id and r.type in ('idea', 'goal', 'media') and not r.purged
      and i.id in (r.data ->> 'image', r.data ->> 'cover'));
  delete from public.images where used_at < now() - interval '35 days';
$$;

revoke all on function public.save_image(text, text), public.clean_images() from public, anon, authenticated;
grant execute on function public.save_image(text, text) to authenticated;
grant execute on function public.clean_images() to service_role;
