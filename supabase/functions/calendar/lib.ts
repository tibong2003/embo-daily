// Phần thuần của hàm calendar, thử được bằng vitest (tests/calendar.test.ts).
const HOSTS = /^(calendar\.google\.com|outlook\.(office365|office|live)\.com|p\d+-[a-z]+\.icloud\.com)$/
export const MAX = 3_000_000
/** Chỉ https, cổng mặc định, đúng máy chủ lịch: để không ai mượn hàm này gọi tới nơi khác */
export const allowed = (s: string) => { try { const u = new URL(s); return u.protocol === 'https:' && !u.port && !u.username && !u.password && HOSTS.test(u.hostname) } catch { return false } }

export async function load(url: string, get: typeof fetch = fetch): Promise<string> {
  for (let i = 0; i < 4; i++) {
    if (!allowed(url)) throw new Error('host')
    const r = await get(url, { redirect: 'manual', headers: { accept: 'text/calendar' }, signal: AbortSignal.timeout(12000) })
    if (r.status >= 300 && r.status < 400) { await r.body?.cancel(); url = new URL(r.headers.get('location') ?? '', url).href; continue }
    if (!r.ok || !r.body) { await r.body?.cancel(); throw new Error('http ' + r.status) }
    const parts: Uint8Array[] = [], rd = r.body.getReader(); let n = 0
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > MAX) { await rd.cancel(); throw new Error('big') } parts.push(value) }
    const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length }
    const s = new TextDecoder().decode(all).replace(/^\uFEFF/, '')
    if (!s.startsWith('BEGIN:VCALENDAR')) throw new Error('type')
    return s
  }
  throw new Error('loop')
}

export interface Item { id: string; title: string; dueDate: string | null; dueTime: string | null; planDate: string | null; planTime: string | null; duration: number | null; done: boolean }
const pad = (s: string) => s.replace(/[-:]/g, '')
const next = (d: string) => new Date(Date.parse(d + 'T00:00Z') + 864e5).toISOString().slice(0, 10)
const esc = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/[\\;,]/g, '\\$&')
/** Mỗi dòng tối đa 75 byte, không cắt giữa một chữ có dấu */
export const foldLine = (s: string) => { const out: string[] = []; let cur = '', n = 0; for (const c of s) { const k = new TextEncoder().encode(c).length; if (n + k > 74) { out.push(cur); cur = ''; n = 0 } cur += c; n += k } out.push(cur); return out.join('\r\n ') }
/** Giờ địa phương của người dùng → UTC, để lịch nào cũng hiểu */
export function utc(day: string, hm: string, tz: string) {
  const wall = Date.parse(`${day}T${hm}:00Z`)
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    const off = (ms: number) => { const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms }
    return wall - off(wall - off(wall))
  } catch { return wall }
}
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '')
export function build(tz: string, tasks: Item[], now = Date.now()): string {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Embo Daily//VI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Embo Daily', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H']
  const D = /^\d{4}-\d\d-\d\d$/, H = /^\d\d:\d\d$/
  for (const x of tasks) {
    const own = !!x.planDate && !!x.planTime, day = own ? x.planDate! : (x.dueDate ?? x.planDate ?? ''), hm = own ? x.planTime : x.dueDate ? x.dueTime : null
    if (!D.test(day) || Number.isNaN(Date.parse(day))) continue
    L.push('BEGIN:VEVENT', `UID:${esc(x.id)}@embo-daily`, `DTSTAMP:${stamp(now)}`)
    if (hm && H.test(hm) && !Number.isNaN(utc(day, hm, tz))) { const a = utc(day, hm, tz); L.push(`DTSTART:${stamp(a)}`, `DTEND:${stamp(a + Math.min(1440, Math.max(5, Number(x.duration) || 30)) * 60000)}`) }
    else L.push(`DTSTART;VALUE=DATE:${pad(day)}`, `DTEND;VALUE=DATE:${pad(next(day))}`, 'TRANSP:TRANSPARENT')
    L.push('SUMMARY:' + esc((x.done ? '✓ ' : '') + String(x.title ?? '').slice(0, 300)), 'END:VEVENT')
  }
  return [...L, 'END:VCALENDAR', ''].map(foldLine).join('\r\n')
}
