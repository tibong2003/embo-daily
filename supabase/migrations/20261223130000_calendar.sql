-- Lịch vào: link iCal bí mật nằm ở máy chủ, không gửi lại cho máy khách và không vào bản sao lưu.
create table public.calendar_feeds (
  user_id    uuid not null references auth.users (id) on delete cascade,
  id         uuid not null default gen_random_uuid(),
  name       text not null check (length(name) between 1 and 60),
  url        text not null check (length(url) <= 2000 and url ~* '^https://(calendar\.google\.com/calendar/ical/|outlook\.(office365|office|live)\.com/(owa/)?calendar/|p\d+-[a-z]+\.icloud\.com/)'),
  fetched_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
-- Lịch ra: ai có mã thì xem được lịch, nên người dùng đổi hoặc tắt được bất cứ lúc nào.
create table public.calendar_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token   text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
alter table public.calendar_feeds enable row level security;
alter table public.calendar_tokens enable row level security;
revoke all on public.calendar_feeds, public.calendar_tokens from anon, authenticated;
grant select (user_id, id, name, created_at) on public.calendar_feeds to authenticated;
grant select on public.calendar_tokens to authenticated;
create policy "chỉ xem lịch của mình" on public.calendar_feeds for select to authenticated using (user_id = (select auth.uid()));
create policy "chỉ xem mã của mình" on public.calendar_tokens for select to authenticated using (user_id = (select auth.uid()));

create function public.save_calendar(p_name text, p_url text) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r uuid;
begin
  if uid is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended('cal' || uid::text, 0));
  if (select count(*) from public.calendar_feeds where user_id = uid) >= 5 then raise exception 'đã đủ 5 lịch' using errcode = '54000'; end if;
  insert into public.calendar_feeds (user_id, name, url) values (uid, p_name, p_url) returning id into r;
  return r;
end $$;
create function public.remove_calendar(p_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.calendar_feeds where user_id = auth.uid() and id = p_id $$;

-- p_on = true: tạo mã mới (mã cũ hết dùng được); false: tắt
create function public.calendar_link(p_on boolean) returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r text;
begin
  if uid is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  delete from public.calendar_tokens where user_id = uid;
  if p_on then insert into public.calendar_tokens (user_id) values (uid) returning token into r; end if;
  return r;
end $$;

-- Hai hàm dưới chỉ Edge Function calendar gọi. Mỗi lịch tải tối đa 30 giây một lần.
create function public.claim_feeds(p_user uuid) returns table (id uuid, name text, url text) language sql security definer set search_path = '' as $$
  update public.calendar_feeds f set fetched_at = now()
  where f.user_id = p_user and (f.fetched_at is null or f.fetched_at < now() - interval '30 seconds') returning f.id, f.name, f.url $$;
create function public.calendar_export(p_token text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'tz', coalesce((select data ->> 'tz' from public.records s where s.user_id = k.user_id and s.type = 'settings' limit 1), 'Asia/Ho_Chi_Minh'),
    'tasks', coalesce((select jsonb_agg(x.t) from (
      select jsonb_build_object('id', r.id, 'title', r.data ->> 'title', 'dueDate', r.data ->> 'dueDate', 'dueTime', r.data ->> 'dueTime', 'planDate', r.data ->> 'planDate',
        'planTime', r.data ->> 'planTime', 'duration', r.data -> 'duration', 'done', r.data ->> 'completedAt' is not null) as t
      from public.records r
      where r.user_id = k.user_id and r.type = 'task' and not r.purged and r.data ->> 'deletedAt' is null
        and coalesce(r.data ->> 'dueDate', r.data ->> 'planDate') >= to_char(now() - interval '60 days', 'YYYY-MM-DD')
      order by coalesce(r.data ->> 'dueDate', r.data ->> 'planDate') limit 1500) x), '[]'::jsonb))
  from public.calendar_tokens k where k.token = p_token $$;

revoke all on function public.save_calendar(text, text), public.remove_calendar(uuid), public.calendar_link(boolean), public.claim_feeds(uuid), public.calendar_export(text) from public, anon, authenticated;
grant execute on function public.save_calendar(text, text), public.remove_calendar(uuid), public.calendar_link(boolean) to authenticated;
grant execute on function public.claim_feeds(uuid), public.calendar_export(text) to service_role;
