// Chạy mỗi phút bởi pg_cron (xem supabase/schedule.sql). Lấy nhắc đến giờ rồi đẩy tới mọi thiết bị của người dùng.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { type Claim, message } from './message.ts'

const env = (k: string) => Deno.env.get(k) ?? ''
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })

interface Config { cron_secret?: string; vapid_public?: string; vapid_private?: string }
let cfg: Config = {}
const load = async (fn: string, args?: Record<string, string>) => {
  const { data, error } = await db.rpc(fn, args)
  if (error) throw error
  cfg = data as Config
}

Deno.serve(async (req) => {
  if (!cfg.cron_secret) await load('reminder_config')
  if (!cfg.cron_secret || req.headers.get('x-cron-secret') !== cfg.cron_secret) return new Response('forbidden', { status: 403 })
  // Lượt chạy đầu tiên tự sinh cặp khoá VAPID
  if (!cfg.vapid_private) { const k = webpush.generateVAPIDKeys(); await load('init_vapid', { p_public: k.publicKey, p_private: k.privateKey }) }
  const vapidDetails = { subject: env('VAPID_SUBJECT') || env('SUPABASE_URL'), publicKey: cfg.vapid_public!, privateKey: cfg.vapid_private! }
  const { data, error } = await db.rpc('claim_notifications')
  if (error) { console.error(error); return new Response('db', { status: 500 }) }
  const claims = (data ?? []) as Claim[]
  if (!claims.length) return Response.json({ sent: 0 })

  const { data: subs, error: e2 } = await db.from('push_subscriptions').select('*').in('user_id', [...new Set(claims.map((c) => c.user_id))])
  if (e2) console.error(e2)
  let sent = 0
  const one = async (c: Claim) => {
    const mine = (subs ?? []).filter((s) => s.user_id === c.user_id), body = JSON.stringify(message(c))
    const res = await Promise.all(mine.map(async (s) => {
      try {
        const r = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { vapidDetails, TTL: 3600, urgency: 'high' })
        const x = await fetch(r.endpoint, { method: 'POST', headers: r.headers as HeadersInit, body: r.body, signal: AbortSignal.timeout(10000) })
        await x.body?.cancel()
        if (x.status === 404 || x.status === 410) { await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint); return 'gone' }
        if (!x.ok) console.error('push', x.status, new URL(s.endpoint).host)
        return x.ok ? 'ok' : 'fail'
      } catch (err) { console.error('push', String(err)); return 'fail' }
    }))
    if (res.includes('ok')) sent++
    // Lỗi tạm thời ở mọi thiết bị: nhả ra để lượt sau thử lại
    else if (!mine.length || res.includes('fail')) await db.from('notification_log').delete().eq('user_id', c.user_id).eq('key', c.key)
  }
  for (let i = 0; i < claims.length; i += 25) await Promise.all(claims.slice(i, i + 25).map(one))
  return Response.json({ sent, claimed: claims.length })
})
