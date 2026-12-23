-- Nhắc việc bằng Web Push.

create table public.push_subscriptions (
  endpoint   text primary key check (length(endpoint) <= 1000 and endpoint like 'https://%'),
  user_id    uuid not null references auth.users (id) on delete cascade,
  p256dh     text not null check (length(p256dh) <= 200),
  auth       text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

create table public.notification_log (
  user_id   uuid not null references auth.users (id) on delete cascade,
  key       text not null,
  kind      text not null,
  record_id text,
  token     uuid not null unique default gen_random_uuid(),
  sent_at   timestamptz not null default now(),
  primary key (user_id, key)
);
create index notification_log_sent on public.notification_log (sent_at);
alter table public.notification_log enable row level security;
revoke all on public.notification_log from anon, authenticated;

-- Một trình duyệt = một endpoint; người đăng nhập sau cùng trên máy đó sở hữu nó (không gửi nhắc của người cũ).
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from public.push_subscriptions where user_id = auth.uid() and endpoint not in
    (select endpoint from public.push_subscriptions where user_id = auth.uid() order by created_at desc limit 20);
end $$;
create function public.remove_push(p_endpoint text) returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- Ngày địa phương nếu giờ địa phương đang nằm trong [hm, hm + 15 phút), ngược lại null. Dữ liệu hỏng của một người không làm hỏng cả lượt.
create function public.local_slot(tz text, hm text) returns date language plpgsql stable set search_path = '' as $$
declare l timestamp;
begin
  if tz is null or hm is null or hm !~ '^([01]\d|2[0-3]):[0-5]\d$' then return null; end if;
  l := now() at time zone tz;
  if l >= l::date + hm::time and l < l::date + hm::time + interval '15 minutes' then return l::date; end if;
  return null;
exception when others then return null;
end $$;

create function public.iso(ts timestamptz) returns text language sql stable set search_path = '' as $$
  select to_char(ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

-- Lấy các nhắc đến giờ và đánh dấu đã gửi trong cùng một lệnh, nên hai lượt chạy chồng nhau không gửi trùng.
create function public.claim_notifications()
returns table (user_id uuid, key text, kind text, record_id text, token uuid, info jsonb, lang text)
language sql security definer set search_path = '' as $$
  with subs as (select distinct s.user_id from public.push_subscriptions s),
  st as (select r.user_id, r.data from public.records r join subs using (user_id) where r.type = 'settings' and not r.purged),
  due as (
    select r.user_id, 'task:' || r.id || ':' || (r.data ->> 'remindAt') as key, 'task' as kind, r.id as record_id,
      jsonb_build_object('title', r.data ->> 'title', 'dueDate', r.data ->> 'dueDate', 'dueTime', r.data ->> 'dueTime', 'nextStep', r.data ->> 'nextStep') as info
    from public.records r join subs using (user_id)
    where r.type = 'task' and not r.purged and r.data ->> 'completedAt' is null and r.data ->> 'deletedAt' is null
      and ((r.data ->> 'remindAt') collate "C") <= public.iso(now()) and ((r.data ->> 'remindAt') collate "C") > public.iso(now() - interval '1 hour')
    union all
    select st.user_id, x.kind || ':' || x.d, x.kind, null,
      (select jsonb_build_object(
          'late',  count(*) filter (where r.data ->> 'dueDate' < x.d::text),
          'today', count(*) filter (where r.data ->> 'dueDate' = x.d::text or (r.data ->> 'planDate' <= x.d::text and coalesce(r.data ->> 'dueDate', '9999') >= x.d::text)))
        from public.records r where r.user_id = st.user_id and r.type = 'task' and not r.purged
          and r.data ->> 'completedAt' is null and r.data ->> 'deletedAt' is null)
    from st cross join lateral (values ('morning', public.local_slot(st.data ->> 'tz', st.data ->> 'morning')),
                                       ('evening', public.local_slot(st.data ->> 'tz', st.data ->> 'evening'))) x (kind, d)
    where x.d is not null
    union all
    select h.user_id, 'habit:' || h.id || ':' || x.d, 'habit', h.id, jsonb_build_object('title', h.data ->> 'name', 'icon', h.data ->> 'icon')
    from public.records h join st on st.user_id = h.user_id
      cross join lateral (select public.local_slot(st.data ->> 'tz', h.data ->> 'remindTime') as d) x
    where h.type = 'habit' and not h.purged and h.data ->> 'deletedAt' is null and x.d is not null
      and (h.data #>> '{freq,type}' is distinct from 'days' or h.data #> '{freq,days}' @> to_jsonb(extract(isodow from x.d)::int))
      and not exists (select 1 from public.records l where l.user_id = h.user_id and l.type = 'log' and l.id = h.id || ':' || x.d
        and (l.data -> 'skip' = 'true' or coalesce(l.data -> 'count', '0') >= coalesce(h.data -> 'target', '1')))
  ),
  ins as (
    insert into public.notification_log as n (user_id, key, kind, record_id)
    select d.user_id, d.key, d.kind, d.record_id from due d on conflict do nothing
    returning n.user_id, n.key, n.token
  )
  select d.user_id, d.key, d.kind, d.record_id, i.token, d.info, coalesce(st.data ->> 'lang', 'vi')
  from ins i join due d on d.user_id = i.user_id and d.key = i.key left join st on st.user_id = d.user_id
$$;

-- Nút Xong / Hoãn trên thông báo: chạy được cả khi app đóng, nhờ mã dùng cho đúng một nhắc trong 24 giờ.
create function public.notification_action(p_token uuid, p_action text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n public.notification_log; patch jsonb; t text;
begin
  select * into n from public.notification_log where token = p_token and kind = 'task' and sent_at > now() - interval '24 hours';
  if not found then return false; end if;
  patch := case p_action
    when 'done' then jsonb_build_object('completedAt', public.iso(now()), 'status', 'done')
    when 'snooze10' then jsonb_build_object('remindAt', public.iso(now() + interval '10 minutes'))
    when 'snooze60' then jsonb_build_object('remindAt', public.iso(now() + interval '1 hour')) end;
  if patch is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(n.user_id::text, 0));
  t := lpad((extract(epoch from clock_timestamp()) * 1000)::bigint::text, 15, '0') || '-0000-server';
  update public.records r set data = r.data || patch, hlc = greatest(r.hlc collate "C", t collate "C"),
    clocks = r.clocks || (select jsonb_object_agg(e.key, t) from jsonb_each(patch) e),
    rev = nextval('public.records_rev'), updated_at = now()
  where r.user_id = n.user_id and r.type = 'task' and r.id = n.record_id and not r.purged
    and r.data ->> 'completedAt' is null and r.data ->> 'deletedAt' is null;
  return found;
end $$;

create function public.clean_notifications() returns void language sql security definer set search_path = '' as $$
  delete from public.notification_log where sent_at < now() - interval '3 days'
$$;

revoke all on function public.save_push(text, text, text), public.remove_push(text), public.claim_notifications(),
  public.notification_action(uuid, text), public.clean_notifications(), public.local_slot(text, text), public.iso(timestamptz) from public, anon, authenticated;
grant execute on function public.save_push(text, text, text), public.remove_push(text) to authenticated;
grant execute on function public.notification_action(uuid, text) to anon, authenticated;
grant execute on function public.claim_notifications(), public.clean_notifications(), public.local_slot(text, text), public.iso(timestamptz) to service_role;
grant select, delete on public.push_subscriptions, public.notification_log to service_role;
