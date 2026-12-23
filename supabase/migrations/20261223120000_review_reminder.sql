-- Thêm lời nhắc review tuần vào các nhắc đang có.
create or replace function public.claim_notifications()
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
    -- Chủ nhật, tới giờ đã chọn (mặc định 19:00), khi tuần này chưa review
    select st.user_id, 'review:' || x.d, 'review', null, '{}'::jsonb
    from st cross join lateral (select public.local_slot(st.data ->> 'tz', case when st.data ? 'reviewAt' then st.data ->> 'reviewAt' else '19:00' end) as d) x
    where x.d is not null and extract(isodow from x.d) = 7
      and not exists (select 1 from public.records v where v.user_id = st.user_id and v.type = 'review' and v.id = (x.d - 6)::text and v.data ->> 'finishedAt' is not null)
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
