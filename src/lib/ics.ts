import { addDays, addMonths, daysInMonth, diffDays, dow, nowTime, toDay, ymd } from './dates'

/** Một lần diễn ra của sự kiện, đã đổi sang giờ của máy. Sự kiện cả ngày không có giờ. */
export interface Occ { id: string; title: string; place: string; day: string; time: string | null; min: number }

// --- Múi giờ: Google, Apple dùng tên IANA; Outlook dùng tên của Windows
const WIN: Record<string, string> = { 'SE Asia Standard Time': 'Asia/Bangkok', 'Singapore Standard Time': 'Asia/Singapore', 'Tokyo Standard Time': 'Asia/Tokyo', 'Korea Standard Time': 'Asia/Seoul', 'China Standard Time': 'Asia/Shanghai', 'Taipei Standard Time': 'Asia/Taipei', 'India Standard Time': 'Asia/Kolkata', 'AUS Eastern Standard Time': 'Australia/Sydney', 'E. Australia Standard Time': 'Australia/Brisbane', 'GMT Standard Time': 'Europe/London', 'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris', 'Central Europe Standard Time': 'Europe/Budapest', 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver', 'Pacific Standard Time': 'America/Los_Angeles', UTC: 'UTC', 'Greenwich Standard Time': 'UTC' }
const fmts = new Map<string, Intl.DateTimeFormat | null>()
const fmt = (tz: string) => {
  if (!fmts.has(tz)) { let f = null; try { f = new Intl.DateTimeFormat('en-US', { timeZone: WIN[tz] ?? tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) } catch { /* không phải tên IANA */ } fmts.set(tz, f) }
  return fmts.get(tz)!
}
const shift = (ms: number, f: Intl.DateTimeFormat) => { const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms }

interface When { day: string; hm: string; utc: boolean; tz: string | null; date: boolean }
type Zones = Map<string, { name?: string; off?: number }>
function instantOf(w: When, zones: Zones): number {
  const wall = Date.parse(`${w.day}T${w.hm}Z`)
  if (w.utc) return wall
  const z = w.tz ? zones.get(w.tz) : undefined, f = w.tz ? (fmt(w.tz) ?? (z?.name ? fmt(z.name) : null)) : null
  if (f) { const a = wall - shift(wall, f); return wall - shift(a, f) }
  if (z?.off !== undefined) return wall - z.off
  return new Date(`${w.day}T${w.hm}`).getTime() // không ghi múi giờ: theo giờ của máy
}
const when = (v: string, tz: string | null): When | null => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(v.trim()); return m && { day: `${m[1]}-${m[2]}-${m[3]}`, hm: `${m[4] ?? '00'}:${m[5] ?? '00'}:${m[6] ?? '00'}`, utc: !!m[7], tz, date: !m[4] } }
const offset = (v: string) => { const m = /^([+-])(\d\d)(\d\d)/.exec(v); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) * 60000 : undefined }
const length = (v: string) => { const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim()); return m && m[1] !== '-' ? ((+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * 1440 + +(m[4] ?? 0) * 60 + +(m[5] ?? 0)) : null }
const plain = (s: string) => s.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? ' ' : c)).trim().slice(0, 300)

interface Ev { uid: string; title: string; place: string; start: When | null; end: When | null; dur: number | null; rule: string; ex: When[]; rid: When | null; off: boolean }
function read(text: string) {
  const evs: Ev[] = [], zones: Zones = new Map(), stack: string[] = []
  let e: Ev | null = null, z: { id: string; name?: string; off?: number } | null = null
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = /^([A-Za-z0-9-]+)((?:;[^=:;]+=(?:"[^"]*"|[^":;]*))*):(.*)$/.exec(line)
    if (!m) continue
    const k = m[1].toUpperCase(), v = m[3], tz = /;TZID="?([^":;]+)"?/i.exec(m[2])?.[1] ?? null
    if (k === 'BEGIN') { stack.push(v.toUpperCase()); if (v === 'VEVENT') e = { uid: '', title: '', place: '', start: null, end: null, dur: null, rule: '', ex: [], rid: null, off: false }; if (v === 'VTIMEZONE') z = { id: '' }; continue }
    if (k === 'END') { stack.pop(); if (v === 'VEVENT' && e) { if (e.start) evs.push(e); e = null } if (v === 'VTIMEZONE' && z) { zones.set(z.id, z); z = null } continue }
    const top = stack.at(-1)
    if (z) { if (k === 'TZID') z.id = v; else if (k === 'X-LIC-LOCATION') z.name = v; else if (k === 'TZOFFSETTO' && (top === 'STANDARD' || z.off === undefined)) z.off = offset(v) }
    if (!e || top !== 'VEVENT') continue
    if (k === 'UID') e.uid = v; else if (k === 'SUMMARY') e.title = plain(v); else if (k === 'LOCATION') e.place = plain(v)
    else if (k === 'DTSTART') e.start = when(v, tz); else if (k === 'DTEND') e.end = when(v, tz); else if (k === 'DURATION') e.dur = length(v)
    else if (k === 'RRULE') e.rule = v.toUpperCase(); else if (k === 'EXDATE') e.ex.push(...v.split(',').map((x) => when(x, tz)).filter((x) => !!x))
    else if (k === 'RECURRENCE-ID') e.rid = when(v, tz); else if (k === 'STATUS') e.off = v.toUpperCase() === 'CANCELLED'
  }
  return { evs, zones }
}

const DOW = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
/** Các ngày lặp trong [from, to], theo RFC 5545 (phần hay gặp: ngày, tuần, tháng, năm, BYDAY, BYMONTHDAY, BYMONTH, BYSETPOS, COUNT). UNTIL do nơi gọi so theo thời điểm. */
export function repeatDays(start: string, rule: string, from: string, to: string): string[] {
  const r = Object.fromEntries(rule.split(';').map((x) => x.split('=') as [string, string])), list = (k: string) => (r[k] ? r[k].split(',') : [])
  const every = Math.max(1, +(r.INTERVAL ?? 1) || 1), count = r.COUNT ? +r.COUNT : Infinity, pos = list('BYSETPOS').map(Number), months = list('BYMONTH').map(Number), mdays = list('BYMONTHDAY').map(Number)
  const by = list('BYDAY').map((x) => { const m = /^([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)$/.exec(x); return m && { n: +(m[1] ?? 0), d: DOW.indexOf(m[2]) + 1 } }).filter((x) => !!x)
  const wk = (d: string) => { const s = r.WKST ? DOW.indexOf(r.WKST) + 1 : 1; return addDays(d, -((dow(d) - s + 7) % 7)) }
  const inMonth = (y: number, m: number) => {
    const n = daysInMonth(y, m), all = Array.from({ length: n }, (_, i) => ymd(y, m, i + 1))
    if (!mdays.length && !by.length) return all.filter((d) => d.slice(8) === start.slice(8))
    return all.filter((d) => { const k = +d.slice(8); return (!mdays.length || mdays.includes(k) || mdays.includes(k - n - 1)) && (!by.length || by.some((b) => b.d === dow(d) && (!b.n || (b.n > 0 ? Math.ceil(k / 7) === b.n : Math.ceil((n - k + 1) / 7) === -b.n)))) })
  }
  const period = (i: number): string[] => {
    if (r.FREQ === 'DAILY') { const d = addDays(start, i * every); return (!by.length || by.some((b) => b.d === dow(d))) && (!mdays.length || mdays.includes(+d.slice(8))) ? [d] : [] }
    if (r.FREQ === 'WEEKLY') { const w = addDays(wk(start), i * every * 7); return Array.from({ length: 7 }, (_, k) => addDays(w, k)).filter((d) => (by.length ? by.some((b) => b.d === dow(d)) : dow(d) === dow(start))) }
    if (r.FREQ === 'MONTHLY') { const d = addMonths(start.slice(0, 8) + '01', i * every); return inMonth(+d.slice(0, 4), +d.slice(5, 7)) }
    if (r.FREQ === 'YEARLY') { const y = +start.slice(0, 4) + i * every; return (months.length ? [...months].sort((a, b) => a - b) : [+start.slice(5, 7)]).flatMap((m) => inMonth(y, m)) }
    return i ? [] : [start]
  }
  const out: string[] = []
  // Không đếm số lần thì nhảy thẳng tới gần khoảng cần xem
  let i = count === Infinity && from > start ? Math.max(0, Math.floor(diffDays(from, start) / (every * ({ DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[r.FREQ] ?? 1e9))) - 1) : 0
  for (let n = 0, guard = 0; guard < 20000; guard++, i++) {
    let set = period(i)
    if (r.FREQ !== 'YEARLY' && months.length) set = set.filter((d) => months.includes(+d.slice(5, 7)))
    if (pos.length) set = set.filter((_, k) => pos.includes(k + 1) || pos.includes(k - set.length))
    for (const d of set) { if (d < start) continue; if (++n > count || d > to) return out; if (d >= from) out.push(d) }
    const near = r.FREQ === 'DAILY' ? addDays(start, i * every) : r.FREQ === 'WEEKLY' ? addDays(wk(start), i * every * 7) : r.FREQ === 'MONTHLY' ? addMonths(start.slice(0, 8) + '01', i * every) : r.FREQ === 'YEARLY' ? ymd(+start.slice(0, 4) + i * every, 1, 1) : '9999-12-31'
    if (near > to) return out
  }
  return out
}

/** Mọi sự kiện diễn ra trong [from, to] theo ngày của máy này */
export function readIcs(text: string, from: string, to: string): Occ[] {
  const { evs, zones } = read(text), out: Occ[] = [], key = (w: When) => (w.date ? w.day : String(instantOf(w, zones)))
  const moved = new Map<string, Set<string>>()
  for (const e of evs) if (e.rid) { const s = moved.get(e.uid) ?? new Set(); s.add(key(e.rid)); moved.set(e.uid, s) }
  for (const e of evs) {
    if (e.off) continue
    const s = e.start!, t0 = instantOf(s, zones), days = s.date ? Math.max(1, e.end ? diffDays(e.end.day, s.day) : Math.ceil((e.dur ?? 1440) / 1440)) : 0
    const min = s.date ? 0 : Math.max(0, e.end ? Math.round((instantOf(e.end, zones) - t0) / 60000) : (e.dur ?? 0)), span = s.date ? days : Math.ceil(min / 1440) + 1
    const u = /UNTIL=([^;]+)/.exec(e.rule)?.[1], until = u ? when(u, s.tz) : null, last = until && (until.date || s.date ? Infinity : instantOf(until, zones))
    const list = e.rule && !e.rid ? repeatDays(s.day, e.rule, addDays(from, -span - 1), addDays(to, 1)) : [s.day], skip = new Set([...e.ex.map(key), ...(e.rid ? [] : (moved.get(e.uid) ?? []))])
    for (const d of list) {
      const w = { ...s, day: d }
      if (until && d > addDays(until.day, 1)) break
      if (until && (until.date || s.date) && d > until.day) break
      if (skip.has(key(w))) continue
      if (s.date) { for (let i = 0; i < days; i++) { const day = addDays(d, i); if (day >= from && day <= to) out.push({ id: e.uid + d, title: e.title, place: e.place, day, time: null, min: 0 }) } continue }
      const ms = instantOf(w, zones); if (last !== null && ms > last) break
      const at = new Date(ms), day = toDay(at)
      if (day >= from && day <= to) out.push({ id: e.uid + ms, title: e.title, place: e.place, day, time: nowTime(at), min })
      // Kéo qua nửa đêm: phần còn lại hiện từ 00:00 của các ngày sau
      else if (day < from && min) { const end = new Date(ms + min * 60000), ed = toDay(end), a = new Date(`${from}T00:00`).getTime(); if (ed >= from && end.getTime() > a) out.push({ id: e.uid + ms, title: e.title, place: e.place, day: from, time: '00:00', min: Math.round((end.getTime() - a) / 60000) }) }
    }
  }
  return out.sort((a, b) => (a.day + (a.time ?? '') < b.day + (b.time ?? '') ? -1 : 1))
}

// --- Việc → "Thêm vào Google Calendar"
const z = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')
export function googleLink(x: { title: string; note: string; dueDate: string | null; dueTime: string | null; planDate: string | null; planTime: string | null; duration: number | null }): string | null {
  const day = x.planTime && x.planDate ? x.planDate : (x.dueDate ?? x.planDate), time = x.planTime && x.planDate ? x.planTime : x.dueDate ? x.dueTime : null
  if (!day) return null
  const a = time ? new Date(`${day}T${time}`) : null, dates = a ? `${z(a)}/${z(new Date(a.getTime() + (x.duration ?? 30) * 60000))}` : `${day.replaceAll('-', '')}/${addDays(day, 1).replaceAll('-', '')}`
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: x.title, dates, ...(x.note ? { details: x.note.slice(0, 1000) } : {}) })
}

const HOSTS = /^https:\/\/(calendar\.google\.com\/calendar\/ical\/|outlook\.(office365|office|live)\.com\/(owa\/)?calendar\/|p\d+-[a-z]+\.icloud\.com\/)/i
/** Link iCal của Google, Apple, Outlook; null nếu không phải */
export const icalUrl = (s: string) => { const u = s.trim().replace(/^webcal:\/\//i, 'https://'); return HOSTS.test(u) && u.length <= 2000 ? u : null }
