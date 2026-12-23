-- Sao lưu mỗi đêm, khôi phục trong 30 ngày.
-- Mỗi lượt chỉ chép những bản ghi đã đổi kể từ lượt trước, nên tốn ít chỗ và chạy nhanh.

create table public.backups (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null,
  kind    text not null check (kind in ('daily', 'before')),
  rev     bigint not null,   -- đã chép tới rev này
  changed int not null
);
create index backups_user on public.backups (user_id, at);
create table public.record_versions (
  user_id uuid not null references auth.users (id) on delete cascade,
  type    text not null,
  id      text not null,
  at      timestamptz not null,
  data    jsonb not null,
  purged  boolean not null,
  primary key (user_id, type, id, at)
);
-- Máy khách không đọc thẳng hai bảng này, chỉ qua các hàm bên dưới.
alter table public.backups enable row level security;
alter table public.record_versions enable row level security;
revoke all on public.backups, public.record_versions from anon, authenticated;

-- Chép trong đúng một câu lệnh: mọi phần nhìn cùng một ảnh chụp, không cần khoá người đang ghi.
create function public.backup_user(p_user uuid, p_kind text) returns void language sql security definer set search_path = '' as $$
  with now_at as (select clock_timestamp() as at),
  last as (select coalesce(max(b.rev), 0) as rev from public.backups b where b.user_id = p_user),
  src as materialized (select r.* from public.records r, last where r.user_id = p_user and r.rev > last.rev),
  ins as (
    insert into public.record_versions (user_id, type, id, at, data, purged)
    select p_user, src.type, src.id, now_at.at, src.data, src.purged from src, now_at)
  insert into public.backups (user_id, at, kind, rev, changed)
  select p_user, (select at from now_at), p_kind, max(src.rev), count(*)::int from src having count(*) > 0
$$;

-- Giữ 30 ngày. Với mỗi người, lượt mới nhất trước mốc 30 ngày được giữ làm gốc, bản cũ hơn đã bị thay thì xoá.
create function public.prune_backups() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.backups b where b.at < now() - interval '30 days'
    and exists (select 1 from public.backups n where n.user_id = b.user_id and n.at > b.at and n.at <= now() - interval '30 days');
  delete from public.record_versions v using (select user_id, min(at) as at from public.backups group by user_id) base
  where v.user_id = base.user_id and v.at < base.at
    and exists (select 1 from public.record_versions n where n.user_id = v.user_id and n.type = v.type and n.id = v.id and n.at > v.at and n.at <= base.at);
end $$;

create function public.backup_all() returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  for u in select r.user_id from public.records r group by r.user_id
    having max(r.rev) > coalesce((select max(b.rev) from public.backups b where b.user_id = r.user_id), 0)
  loop perform public.backup_user(u, 'daily'); end loop;
  perform public.prune_backups();
end $$;

create function public.list_backups() returns table (id bigint, at timestamptz, kind text, changed int)
language sql stable security definer set search_path = '' as $$
  select b.id, b.at, b.kind, b.changed from public.backups b where b.user_id = auth.uid() order by b.at desc limit 100
$$;

-- Đưa mọi bản ghi về như lúc sao lưu. Thứ tạo sau lúc đó vào Thùng rác. Trả về mã bản chụp ngay trước khi khôi phục, để quay lại được.
create function public.restore_backup(p_id bigint) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); b public.backups; undo bigint; r record; d jsonb; ms text; t text;
  now_ms text := lpad((extract(epoch from clock_timestamp()) * 1000)::bigint::text, 15, '0');
  iso text := to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if uid is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0)); -- cùng khoá với push_changes
  select * into b from public.backups where id = p_id and user_id = uid;
  if b.id is null then raise exception 'không có bản sao lưu này' using errcode = 'P0002'; end if;
  if (select count(*) from public.backups where user_id = uid and kind = 'before' and at > now() - interval '1 day') >= 20 then
    raise exception 'khôi phục quá nhiều lần' using errcode = '54000'; end if;
  perform public.backup_user(uid, 'before');
  select id into undo from public.backups where user_id = uid order by at desc limit 1;

  for r in
    select c.type, c.id, c.data, c.clocks, c.hlc, c.purged, v.data as old, coalesce(v.purged, true) as gone
    from public.records c left join lateral (
      select x.data, x.purged from public.record_versions x
      where x.user_id = uid and x.type = c.type and x.id = c.id and x.at <= b.at order by x.at desc limit 1) v on true
    where c.user_id = uid
  loop
    if r.gone then
      if r.purged or r.type = 'settings' or r.data ->> 'deletedAt' is not null then continue; end if;
      d := r.data || jsonb_build_object('deletedAt', iso);
    else
      if not r.purged and r.data = r.old then continue; end if;
      d := r.old;
    end if;
    -- Mốc mới hơn mọi lần sửa trước, để máy nào còn giữ bản cũ cũng nhận bản khôi phục
    ms := now_ms;
    if r.hlc is not null and (left(r.hlc, 15) collate "C") >= (now_ms collate "C") then ms := lpad((left(r.hlc, 15)::bigint + 1)::text, 15, '0'); end if;
    t := ms || '-0000-server';
    update public.records set data = d, purged = false, hlc = t, rev = nextval('public.records_rev'), updated_at = now(),
      clocks = (select jsonb_object_agg(k, t) from (select jsonb_object_keys(d) as k union select jsonb_object_keys(r.clocks)) ks)
    where user_id = uid and type = r.type and id = r.id;
  end loop;
  return undo;
end $$;

revoke all on function public.backup_user(uuid, text), public.prune_backups(), public.backup_all(), public.list_backups(), public.restore_backup(bigint) from public, anon, authenticated;
grant execute on function public.list_backups(), public.restore_backup(bigint) to authenticated;
