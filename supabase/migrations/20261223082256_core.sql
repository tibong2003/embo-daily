-- Embo Daily: lưu trữ, gộp theo từng trường, cách ly dữ liệu theo người dùng.
-- Một bảng "records" cho mọi loại (task, project, habit, log, settings): app bản cũ không làm rơi trường của bản mới,
-- và hàm gộp chỉ phải viết đúng một lần.

create sequence public.records_rev;

create table public.records (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  type       text        not null check (type in ('task', 'project', 'habit', 'log', 'settings')),
  id         text        not null check (length(id) between 1 and 120),
  data       jsonb       not null default '{}',
  clocks     jsonb       not null default '{}',
  hlc        text,
  purged     boolean     not null default false,
  rev        bigint      not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, type, id)
);
create index records_pull on public.records (user_id, rev);
create index records_remind on public.records (((data ->> 'remindAt') collate "C")) where type = 'task' and not purged;

alter table public.records enable row level security;
revoke all on public.records from anon, authenticated;
grant select on public.records to authenticated;
create policy "chỉ đọc dữ liệu của mình" on public.records for select to authenticated using (user_id = (select auth.uid()));
-- Không có policy ghi: mọi thay đổi đi qua push_changes().

create function public.push_changes(changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  now_ms text := lpad((extract(epoch from clock_timestamp()) * 1000)::bigint::text, 15, '0');
  max_ms text := lpad((extract(epoch from clock_timestamp()) * 1000 + 60000)::bigint::text, 15, '0');
  c jsonb; k text; f jsonb; t text; r public.records; changed boolean;
begin
  if uid is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  if jsonb_typeof(changes) <> 'array' or jsonb_array_length(changes) > 1000 then raise exception 'gói thay đổi không hợp lệ'; end if;
  -- Tuần tự hoá theo người dùng: rev được cấp và commit đúng thứ tự, nên máy khác kéo về không sót dòng nào.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  for c in select * from jsonb_array_elements(changes) loop
    insert into public.records (user_id, type, id, rev) values (uid, c ->> 'type', c ->> 'id', 0) on conflict do nothing;
    select * into r from public.records where user_id = uid and type = c ->> 'type' and id = c ->> 'id' for update;
    if r.purged then continue; end if;
    changed := r.rev = 0;
    for k, f in select * from jsonb_each(c -> 'fields') loop
      t := f ->> 't';
      if t is null or t !~ '^\d{15}-[0-9a-z]{4}-[0-9a-z]{1,20}$' or length(k) > 40 then raise exception 'thay đổi không hợp lệ'; end if;
      -- Máy có đồng hồ chạy nhanh không được "thắng" mãi
      if (left(t, 15) collate "C") > (max_ms collate "C") then t := now_ms || substr(t, 16); end if;
      if r.clocks ->> k is null or (t collate "C") > ((r.clocks ->> k) collate "C") then
        r.data := jsonb_set(r.data, array[k], coalesce(f -> 'v', 'null'));
        r.clocks := jsonb_set(r.clocks, array[k], to_jsonb(t));
        if r.hlc is null or (t collate "C") > (r.hlc collate "C") then r.hlc := t; end if;
        changed := true;
      end if;
    end loop;
    if not changed then continue; end if;
    if octet_length(r.data::text) > 300000 then raise exception 'bản ghi quá lớn'; end if;
    if r.data -> 'purge' = 'true'::jsonb then r.purged := true; r.data := '{}'; r.clocks := '{}'; end if;
    update public.records set data = r.data, clocks = r.clocks, hlc = r.hlc, purged = r.purged,
      rev = nextval('public.records_rev'), updated_at = now()
    where user_id = uid and type = r.type and id = r.id;
  end loop;
end $$;

create function public.pull_changes(since bigint, lim int default 500)
returns table (type text, id text, data jsonb, rev bigint, purged boolean, hlc text)
language sql stable security invoker set search_path = '' as $$
  select r.type, r.id, r.data, r.rev, r.purged, r.hlc from public.records r
  where r.user_id = auth.uid() and r.rev > since order by r.rev limit least(lim, 1000)
$$;

-- Thùng rác giữ 30 ngày; giữ lại "bia mộ" để máy offline lâu ngày không làm sống lại bản đã xoá.
create function public.purge_trash() returns void language sql security definer set search_path = '' as $$
  update public.records set data = '{}', clocks = '{}', purged = true, rev = nextval('public.records_rev'), updated_at = now()
  where not purged and type <> 'settings'
    and ((data ->> 'deletedAt') collate "C") < to_char((now() - interval '30 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

create function public.delete_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.push_changes(jsonb), public.pull_changes(bigint, int), public.purge_trash(), public.delete_account() from public, anon, authenticated;
grant execute on function public.push_changes(jsonb), public.pull_changes(bigint, int), public.delete_account() to authenticated;
grant execute on function public.purge_trash() to service_role;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.records;
  end if;
end $$;
