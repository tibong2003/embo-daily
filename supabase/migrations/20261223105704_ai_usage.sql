-- Hạn mức trợ lý AI: đếm lượt theo ngày (giờ Việt Nam). Không lưu nội dung hỏi hay trả lời.
create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  n       int  not null default 0,
  primary key (user_id, day)
);
create index ai_usage_day on public.ai_usage (day);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Trả về số lượt còn lại; -1: người này hết lượt; -2: cả app hết lượt hôm nay
create function public.claim_ai(p_user uuid, p_limit int, p_total int) returns int language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; r int;
begin
  perform pg_advisory_xact_lock(hashtextextended('ai', 0));
  delete from public.ai_usage where user_id = p_user and day < d - 30;
  if coalesce((select n from public.ai_usage where user_id = p_user and day = d), 0) >= p_limit then return -1; end if;
  if (select coalesce(sum(n), 0) from public.ai_usage where day = d) >= p_total then return -2; end if;
  insert into public.ai_usage as u (user_id, day, n) values (p_user, d, 1) on conflict (user_id, day) do update set n = u.n + 1 returning u.n into r;
  return p_limit - r;
end $$;
create function public.refund_ai(p_user uuid) returns void language sql security definer set search_path = '' as $$
  update public.ai_usage set n = greatest(n - 1, 0) where user_id = p_user and day = (now() at time zone 'Asia/Ho_Chi_Minh')::date
$$;
revoke all on function public.claim_ai(uuid, int, int), public.refund_ai(uuid) from public, anon, authenticated;
grant execute on function public.claim_ai(uuid, int, int), public.refund_ai(uuid) to service_role;
