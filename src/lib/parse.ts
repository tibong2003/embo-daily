import type { Priority, Repeat } from '../data/types'
import { addDays, addMonths, dow, fromMinutes, isTime, minutes, nowTime, toDay, validDate, weekStart, ymd } from './dates'
import { fold } from './text'

export type ChipKind = 'date' | 'time' | 'project' | 'label' | 'priority' | 'remind' | 'duration' | 'repeat' | 'link'
export interface Parsed {
  title: string
  dueDate: string | null
  dueTime: string | null
  priority: Priority | null
  project: string | null
  labels: string[]
  remindBefore: number | null
  remindTime: string | null
  duration: number | null
  repeat: Repeat | null
  link: string | null
}

// Từ có dấu nằm trong cụm ngày giờ phải đúng chính tả ("mai" ≠ "mái", "tối" ≠ "tới"); gõ không dấu thì luôn chấp nhận.
const WORDS = new Set(('hôm nay mai ngày kia mốt thứ hai ba tư năm sáu bảy chủ nhật tuần sau tới này cuối tháng đầu sáng trưa chiều ' +
  'tối đêm giờ rưỡi phút tiếng nhắc tôi mình trước lúc hằng hàng mỗi lặp lại kể từ khi xong nữa trong vào đến và hạn cao vừa thấp').split(' '))
const L = '(?<![a-z0-9])', R = '(?![a-z0-9])'
const DAY = '(?:thu (?:hai|ba|tu|nam|sau|bay|[2-7])|t[2-7]|chu nhat|cn)'
const DAYS = `${DAY}(?:(?:, ?| va | )(?:${DAY}|[2-7](?![\\dh:/a-z]|\\s?(?:h|gio)(?![a-z]))))*`
const PRE = '(?:(?:han|truoc|vao|luc|den) )'
const NUM: Record<string, number> = { hai: 2, ba: 3, tu: 4, nam: 5, sau: 6, bay: 7 }
const dayNums = (s: string) => {
  const out = new Set<number>()
  for (const m of s.matchAll(/chu nhat|cn|(?:thu |t)?(hai|ba|tu|nam|sau|bay|[2-7])(?![a-z])/g))
    out.add(m[1] ? (NUM[m[1]] ?? +m[1]) - 1 : 7)
  return [...out].sort()
}
const UNIT: Record<string, number> = { phut: 1, ph: 1, p: 1, gio: 60, h: 60, tieng: 60, ngay: 1440, tuan: 10080 }

export function parseQuick(input: string, now = new Date(), ignore: ReadonlySet<ChipKind> = new Set()): Parsed {
  const src = input.normalize('NFC')
  const accented = fold(src) !== src.toLowerCase()
  let norm = fold(src)
  const cut: [number, number][] = []
  const t0 = toDay(now)
  const r: Parsed = {
    title: '', dueDate: null, dueTime: null, priority: null, project: null, labels: [], remindBefore: null,
    remindTime: null, duration: null, repeat: null, link: null,
  }

  const wordsOk = (s: number, e: number) =>
    (src.slice(s, e).toLowerCase().match(/[\p{L}]+/gu) ?? []).every((w) => {
      if (w === fold(w)) return !(accented && (w === 'sang' || w === 'toi'))
      return WORDS.has(w)
    })
  const mark = (s: number, e: number) => {
    cut.push([s, e])
    norm = norm.slice(0, s) + '\u0001'.repeat(e - s) + norm.slice(e)
  }
  /** Thử từng vị trí khớp; `fn` trả về false nghĩa là không nhận. */
  const take = (kind: ChipKind, body: string, fn: (m: RegExpExecArray) => boolean | void, o: { check?: boolean; all?: boolean } = {}) => {
    if (ignore.has(kind)) return false
    let hit = false
    for (const p of o.check === false ? [body] : [L + PRE + body, L + body]) {
      const re = new RegExp(p, 'g')
      let m: RegExpExecArray | null
      while ((m = re.exec(norm))) {
        const e = m.index + m[0].length
        if (o.check !== false && !wordsOk(m.index, e)) { re.lastIndex = m.index + 1; continue }
        if (fn(m) === false) { re.lastIndex = m.index + 1; continue }
        mark(m.index, e)
        hit = true
        if (!o.all) return true
      }
      if (hit) return true
    }
    return hit
  }
  const orig = (m: RegExpExecArray, skip = 0) => src.slice(m.index + skip, m.index + m[0].length)

  take('link', '(?:https?://|www\\.)[^\\s\u0001]+', (m) => { r.link = orig(m) }, { check: false })
  take('project', '(?<![^\\s\u0001])#[^\\s#!@\u0001]+', (m) => { r.project = orig(m, 1) }, { check: false })
  take('label', '(?<![^\\s\u0001])@[^\\s#!@\u0001]+', (m) => { r.labels.push(orig(m, 1)) }, { check: false, all: true })
  take('priority', `(?<![^\\s\u0001])!(cao|vua|thap|high|low|[1-3])${R}`, (m) => {
    r.priority = ({ cao: 1, high: 1, 1: 1, vua: 2, 2: 2, thap: 3, low: 3, 3: 3 } as const)[m[1] as 'cao']
  }, { check: false })

  // --- Nhắc
  take('remind', `nhac(?: (?:toi|minh))? truoc (\\d{1,3}) ?(phut|ph|p|gio|h|tieng|ngay|tuan)${R}`, (m) => {
    r.remindBefore = +m[1] * UNIT[m[2]]
  }) || take('remind', `nhac(?: (?:toi|minh))?(?: luc)? (\\d{1,2})(?: ?(?:h|gio) ?(\\d{2})?|:(\\d{2}))${R}`, (m) => {
    const v = clock(+m[1], +(m[2] ?? m[3] ?? 0), null, m[1])
    if (!v) return false
    r.remindTime = v
  })

  // --- Lặp lại
  const NOTHANG = '(?<!khach |cua |don |giao |nhap |ban |mua |mat |dat |ngan )'
  take('repeat', `(?:lap(?: lai)? )?sau (\\d{1,3}) ngay (?:ke )?(?:tu )?khi xong${R}`, (m) => { r.repeat = { freq: 'after', n: Math.max(1, +m[1]) } }) ||
  take('repeat', `lap(?: lai)? sau (\\d{1,3}) ngay${R}`, (m) => { r.repeat = { freq: 'after', n: Math.max(1, +m[1]) } }) ||
  take('repeat', `moi (${DAYS})(?: hang tuan)?${R}`, (m) => { r.repeat = { freq: 'weekly', days: dayNums(m[1]) } }) ||
  take('repeat', `(${DAYS}) (?:hang|moi) tuan${R}`, (m) => { r.repeat = { freq: 'weekly', days: dayNums(m[1]) } }) ||
  take('repeat', `ngay (\\d{1,2}) (?:hang|moi) thang${R}`, (m) => monthly(+m[1])) ||
  take('repeat', `${NOTHANG}(?:hang|moi) thang ngay (\\d{1,2})${R}`, (m) => monthly(+m[1])) ||
  take('repeat', `${NOTHANG}(?:hang|moi) thang${R}`, () => { r.repeat = { freq: 'monthly', day: 0 } }) ||
  take('repeat', `${NOTHANG}(?:hang|moi) tuan${R}`, () => { r.repeat = { freq: 'weekly', days: [] } }) ||
  take('repeat', `${NOTHANG}(?:hang|moi) ngay(?! (?:mai|kia|mot|\\d))${R}`, () => { r.repeat = { freq: 'daily' } })
  function monthly(day: number) {
    if (day < 1 || day > 31) return false
    r.repeat = { freq: 'monthly', day }
  }

  // --- Thời lượng
  take('duration', `(?:trong )?(\\d{1,2})(?:[.,](\\d))? ?tieng(?: (ruoi)| (\\d{1,2}) ?(?:phut|ph|p))?${R}`, (m) => {
    r.duration = Math.round((+m[1] + (m[2] ? +m[2] / 10 : 0) + (m[3] ? 0.5 : 0)) * 60) + +(m[4] ?? 0)
  }) || take('duration', `(?:trong )?(\\d{1,3}) ?(?:phut|ph|p)${R}`, (m) => {
    if (!+m[1]) return false
    r.duration = +m[1]
  })

  // --- Giờ
  let time: { h: number; m: number; part: string | null; raw: string } | null = null
  take('time', `(\\d{1,2})(?: ?(?:h|gio)(?: ?(\\d{2})(?![\\d/]))?|:(\\d{2}))(?: (ruoi))?(?: (sang|trua|chieu|toi|dem)(?! ?\\d))?${R}`, (m) => {
    const min = m[4] ? 30 : +(m[2] ?? m[3] ?? 0)
    if (!clock(+m[1], min, m[5] ?? null, m[1])) return false
    time = { h: +m[1], m: min, part: m[5] ?? null, raw: m[1] }
  })
  let part: string | null = null
  take('date', `(sang|trua|chieu|toi|dem)(?= (?:nay|mai|hom nay|ngay|${DAY})${R})`, (m) => {
    const w = src.slice(m.index, m.index + m[0].length).toLowerCase()
    if (w.includes('tới')) return false
    part = m[1]
  })

  // --- Ngày
  const set = (d: string) => { r.dueDate = d }
  const nextDate = (mo: number, d: number) => {
    const y = now.getFullYear()
    for (const yy of [y, y + 1]) if (validDate(yy, mo, d) && ymd(yy, mo, d) >= t0) return ymd(yy, mo, d)
    return null
  }
  const md = (mo: number, d: number, y?: string) => {
    if (y) {
      const yy = y.length === 2 ? 2000 + +y : +y
      if (!validDate(yy, mo, d)) return false
      return set(ymd(yy, mo, d))
    }
    const v = nextDate(mo, d)
    if (!v) return false
    set(v)
  }
  const relWeek = (n: number, rel?: string) => {
    if (rel === 'nay') return addDays(weekStart(t0), n - 1)
    if (rel) return addDays(weekStart(t0), 6 + n)
    return addDays(t0, (n - dow(t0) + 7) % 7 || 7)
  }
  take('date', `(?:ngay )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?(?![\\d/])${R}`, (m) => md(+m[2], +m[1], m[3])) ||
  take('date', `(?:ngay )?(\\d{1,2})-(\\d{1,2})-(\\d{4})${R}`, (m) => md(+m[2], +m[1], m[3])) ||
  take('date', `(?:ngay )?(\\d{1,2}) thang (\\d{1,2})(?: nam (\\d{4}))?${R}`, (m) => md(+m[2], +m[1], m[3])) ||
  take('date', `(\\d{1,2}) (ngay|tuan|thang) nua${R}`, (m) => {
    set(m[2] === 'thang' ? addMonths(t0, +m[1]) : addDays(t0, +m[1] * (m[2] === 'tuan' ? 7 : 1)))
  }) ||
  take('date', `(cuoi|dau) thang(?: (nay|sau|toi))?${R}`, (m) => {
    const first = t0.slice(0, 8) + '01'
    const next = m[2] === 'sau' || m[2] === 'toi'
    if (m[1] === 'dau') set(addMonths(first, 1))
    else set(addDays(addMonths(first, next ? 2 : 1), -1))
  }) ||
  take('date', `(cuoi|dau) tuan(?: (nay|sau|toi))?${R}`, (m) => {
    const next = m[2] === 'sau' || m[2] === 'toi'
    if (m[1] === 'dau') set(relWeek(1, 'sau'))
    else set(next ? relWeek(6, 'sau') : dow(t0) >= 6 ? t0 : relWeek(6, 'nay'))
  }) ||
  take('date', `ngay (\\d{1,2})(?: thang (nay|sau|toi))?(?! (?:ngay|thang))${R}`, (m) => {
    const d = +m[1]
    const base = m[2] && m[2] !== 'nay' ? addMonths(t0.slice(0, 8) + '01', 1) : t0
    for (let i = 0; i < 3; i++) {
      const b = addMonths(base.slice(0, 8) + '01', i), y = +b.slice(0, 4), mo = +b.slice(5, 7)
      if (validDate(y, mo, d) && ymd(y, mo, d) >= t0) return set(ymd(y, mo, d))
    }
    return false
  }) ||
  take('date', `(?<!lan )(${DAY})(?: (?:tuan )?(nay)| tuan (sau|toi))?${R}`, (m) => { set(relWeek(dayNums(m[1])[0], m[2] ?? m[3])) }) ||
  take('date', `(?:hom nay|today)${R}`, () => set(t0)) ||
  take('date', `ngay (mai|kia|mot)${R}`, (m) => set(addDays(t0, m[1] === 'mai' ? 1 : 2))) ||
  take('date', `(?:mai|tomorrow)${R}`, (m) => {
    // "chị Mai", "hoa mai", "khuyen mai" không phải ngày
    const w = src.slice(m.index, m.index + m[0].length)
    if (/^M/.test(w) && m.index > 0) return false
    if (/(?:^|\s)(chi|anh|em|co|ban|ba|chu|be|hoa|khuyen|banh)\s$/.test(fold(src.slice(0, m.index)))) return false
    set(addDays(t0, 1))
  }) ||
  take('date', `mot${R}`, (m) => src.slice(m.index, m.index + 3).toLowerCase() === 'mốt' ? set(addDays(t0, 2)) : false) ||
  take('date', `tuan (?:sau|toi)${R}`, () => set(relWeek(1, 'sau')))
  if (part && !r.dueDate) take('date', `nay${R}`, () => set(t0))

  if (time) {
    const c = time as { h: number; m: number; part: string | null; raw: string }
    r.dueTime = clock(c.h, c.m, c.part ?? part, c.raw)
  } else if (part && r.dueDate && !ignore.has('time')) r.dueTime = { sang: '09:00', trua: '12:00', chieu: '14:00', toi: '20:00', dem: '22:00' }[part as string]!

  // --- Suy ra phần còn thiếu
  const rp = r.repeat as Repeat | null
  if (rp && !ignore.has('date')) {
    if (rp.freq === 'weekly') {
      if (!rp.days.length) rp.days = [dow(r.dueDate ?? t0)]
      if (!r.dueDate) for (let i = 0; i < 7; i++) if (rp.days.includes(dow(addDays(t0, i)))) { r.dueDate = addDays(t0, i); break }
    } else if (rp.freq === 'monthly') {
      if (!rp.day) rp.day = +(r.dueDate ?? t0).slice(8)
      if (!r.dueDate) {
        const here = addMonths(t0.slice(0, 8) + '01', 0, rp.day)
        r.dueDate = here >= t0 ? here : addMonths(t0.slice(0, 8) + '01', 1, rp.day)
      }
    } else r.dueDate ??= t0
  } else if (rp?.freq === 'weekly' && !rp.days.length) rp.days = [dow(t0)]
  else if (rp?.freq === 'monthly' && !rp.day) rp.day = +t0.slice(8)
  if (r.dueTime && !r.dueDate && !ignore.has('date')) r.dueDate = minutes(r.dueTime) > minutes(nowTime(now)) ? t0 : addDays(t0, 1)
  if (r.remindTime && !r.dueDate && !ignore.has('date')) r.dueDate = r.remindTime > nowTime(now) ? t0 : addDays(t0, 1)

  let title = ''
  for (let i = 0; i < src.length; i++) title += cut.some(([s, e]) => i >= s && i < e) ? ' ' : src[i]
  r.title = title.replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').replace(/^[\s,;-]+|[\s,;-]+$/g, '')
  return r
}

/** "3h" không kèm buổi được hiểu là 15:00; "03h" hoặc "3h sáng" là 03:00. */
function clock(h: number, m: number, part: string | null, raw: string): string | null {
  if (h > 24 || m > 59) return null
  if (h === 24) h = 0
  if (part === 'sang') h = h === 12 ? 0 : h
  else if (part === 'trua') h = h < 10 ? h + 12 : h
  else if (part === 'chieu') h = h < 12 ? h + 12 : h
  else if (part === 'toi') h = h < 12 && h >= 4 ? h + 12 : h === 12 ? 0 : h
  else if (part === 'dem') h = h >= 6 && h < 12 ? h + 12 : h === 12 ? 0 : h
  else if (h >= 1 && h <= 6 && raw[0] !== '0') h += 12
  const v = fromMinutes(h * 60 + m)
  return isTime(v) ? v : null
}
