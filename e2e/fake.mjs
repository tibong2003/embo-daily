// Máy chủ Supabase giả, đủ cho đăng nhập sẵn, đồng bộ và các hàm phụ. Bản build phải đặt VITE_SUPABASE_URL=https://fake.supabase.co
import { ctxOf } from './lib.mjs'
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 864000
const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'thu@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, role: 'authenticated', exp })}.x`
export function fakeServer(extra = {}) {
  const rows = new Map(); let rev = 0
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
  const push = (changes) => { for (const c of changes) { const k = c.type + '|' + c.id, r = rows.get(k) ?? { type: c.type, id: c.id, data: {}, clocks: {}, purged: false, rev: 0 }; for (const [f, x] of Object.entries(c.fields)) if (!(r.clocks[f] > x.t)) { r.data[f] = x.v; r.clocks[f] = x.t } r.rev = ++rev; rows.set(k, r) } }
  const handle = async (route) => {
    const q = route.request(), u = new URL(q.url()), body = q.postDataJSON?.bind(q), send = (x, status = 200) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: x === undefined ? '' : JSON.stringify(x) })
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const p = u.pathname
    for (const k in extra) if (p.endsWith(k)) { const r = await extra[k](q.method() === 'POST' ? body() : null, u, q); return send(r?.body ?? r ?? null, r?.status ?? 200) }
    if (p.endsWith('/push_changes')) { push(body().changes); return send(null) }
    if (p.endsWith('/pull_changes')) { const { since, lim } = body(); return send([...rows.values()].filter((r) => r.rev > since).sort((a, b) => a.rev - b.rev).slice(0, lim)) }
    if (p.includes('/auth/v1/user')) return send(user)
    return send(p.startsWith('/rest/') ? [] : {})
  }
  const put = (type, id, data) => rows.set(type + '|' + id, { type, id, data, clocks: {}, purged: false, rev: ++rev })
  return { rows, user, put, async open(b, name, base, extra) {
    const c = await ctxOf(b, name, extra)
    await c.route('https://fake.supabase.co/**', handle); await c.routeWebSocket(/fake\.supabase\.co/, () => {})
    await c.addInitScript(([user, token, exp]) => { if (window !== top) return; localStorage.setItem('embo-daily:account', JSON.stringify({ id: user.id, email: user.email })); localStorage.setItem('sb-fake-auth-token', JSON.stringify({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 864000, expires_at: exp, user })) }, [user, token, exp])
    const p = await c.newPage(); p.setDefaultTimeout(8000); await p.goto(base); await p.locator('main').waitFor(); return p
  } }
}
export const nav = async (p, u) => { await p.evaluate((u) => { history.pushState(null, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u); await p.waitForTimeout(150) }
/** Không tràn ngang, và mọi nút đủ 44px */
export const fits = async (p, T, m) => {
  const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); T(o <= 0, `${m}: không tràn ngang (${o})`)
  const d = await p.evaluate(() => { const x = document.querySelector('dialog[open]'); return x ? Math.max(0, ...[x, ...x.querySelectorAll('*')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => e.scrollWidth - e.clientWidth)) : 0 }); T(d <= 0, `${m}: bảng không tràn ngang (${d})`)
  const l = await p.evaluate(() => [...document.querySelectorAll('main button, dialog button, dialog summary, dialog a')].filter((e) => e.offsetParent && !e.closest('.absolute')).map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label') ?? e.innerText.slice(0, 20), Math.round(r.width), Math.round(r.height)] }).filter((x) => x[1] < 43 || x[2] < 43)); T(!l.length, `${m}: vùng chạm đủ 44px ${JSON.stringify(l.slice(0, 4))}`)
}
