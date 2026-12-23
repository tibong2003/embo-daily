// Trợ lý AI. Khoá nằm ở máy chủ (ANTHROPIC_API_KEY); chưa đặt khoá thì app ẩn mọi nút AI.
// Hạn mức: AI_PER_USER lượt mỗi người mỗi ngày (mặc định 20), AI_PER_DAY lượt cho cả app (mặc định 300).
import Anthropic from 'npm:@anthropic-ai/sdk@1.23.0'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { ask, clean } from './lib.ts'

const env = (k: string) => Deno.env.get(k) ?? ''
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
const key = env('ANTHROPIC_API_KEY'), limit = +env('AI_PER_USER') || 20, total = +env('AI_PER_DAY') || 300
const client = key ? new Anthropic({ apiKey: key, timeout: 50_000, maxRetries: 1 }) : null
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' }
const send = (x: unknown, status = 200) => Response.json(x, { status, headers: CORS })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return new Response('method', { status: 405, headers: CORS })
  const { data: { user } } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /i, ''))
  if (!user) return send({ error: 'login' }, 401)
  const body = await req.json().catch(() => null)
  if (body?.kind === 'status') return send({ on: !!client })
  if (!client) return send({ error: 'off' })
  const c = clean(body?.kind, body?.input ?? {})
  if (!c) return send({ error: 'bad' }, 400)
  const { data: left, error } = await db.rpc('claim_ai', { p_user: user.id, p_limit: limit, p_total: total })
  if (error) { console.error(error); return send({ error: 'db' }, 500) }
  if (left < 0) return send({ error: left === -1 ? 'limit' : 'busy' })
  try {
    // Không ghi nội dung của người dùng vào nhật ký
    const r = await ask((b) => client.beta.messages.create(b), c.kind, c.input, body.lang === 'en' ? 'en' : 'vi')
    if ('error' in r) console.error('assistant', c.kind, r.error)
    return send({ ...r, left })
  } catch (e) {
    await db.rpc('refund_ai', { p_user: user.id }) // không có kết quả thì không tính lượt
    if (e instanceof Anthropic.RateLimitError) { console.error('assistant: quá tải'); return send({ error: 'busy' }) }
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { console.error('assistant: khoá API không dùng được'); return send({ error: 'off' }) }
    if (e instanceof Anthropic.APIError) { console.error('assistant', e.status, e.name); return send({ error: 'busy' }) }
    throw e
  }
})
