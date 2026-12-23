// POST (kèm phiên đăng nhập): tải hộ các lịch iCal người dùng đã nối, vì trình duyệt không tự tải được từ Google, Apple, Outlook.
// GET ?k=<mã>: lịch việc của người dùng ở dạng iCal, để Google/Apple/Outlook đăng ký theo dõi.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { build, load } from './lib.ts'

const env = (k: string) => Deno.env.get(k) ?? ''
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method === 'GET' || req.method === 'HEAD') {
    const k = new URL(req.url).searchParams.get('k') ?? ''
    if (!/^[0-9a-f]{64}$/.test(k)) return new Response('not found', { status: 404 })
    const { data, error } = await db.rpc('calendar_export', { p_token: k })
    if (error) { console.error(error); return new Response('error', { status: 500 }) }
    if (!data) return new Response('not found', { status: 404 })
    return new Response(req.method === 'HEAD' ? null : build(data.tz, data.tasks), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=900', 'content-disposition': 'inline; filename="embo-daily.ics"' } })
  }
  if (req.method !== 'POST') return new Response('method', { status: 405, headers: CORS })
  const { data: { user } } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /i, ''))
  if (!user) return Response.json({ error: 'login' }, { status: 401, headers: CORS })
  const { data, error } = await db.rpc('claim_feeds', { p_user: user.id })
  if (error) { console.error(error); return Response.json({ error: 'db' }, { status: 500, headers: CORS }) }
  // Không ghi link vào nhật ký: ai có link là xem được lịch
  const feeds = await Promise.all((data as { id: string; name: string; url: string }[]).map(async (f) => {
    try { return { id: f.id, name: f.name, ics: await load(f.url) } } catch (e) { const m = (e as Error).message; console.error('feed', m.slice(0, 40)); return { id: f.id, name: f.name, error: /^(host|big|type|loop|http \d+)$/.test(m) ? m : 'net' } }
  }))
  return Response.json({ feeds }, { headers: CORS })
})
