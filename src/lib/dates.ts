// Mọi ngày trong app là chuỗi 'YYYY-MM-DD' theo giờ địa phương, để không lệch múi giờ khi đồng bộ.
const DAY = 86400000
const pad = (n: number) => String(n).padStart(2, '0')
const utc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
export const toDay = (d: Date) => ymd(d.getFullYear(), d.getMonth() + 1, d.getDate())
export const today = () => toDay(new Date())
export const nowTime = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
export const addDays = (d: string, n: number) => fromUtc(utc(d) + n * DAY)
/** a - b, tính theo ngày */
export const diffDays = (a: string, b: string) => Math.round((utc(a) - utc(b)) / DAY)
/** 1 = thứ Hai … 7 = Chủ nhật */
export const dow = (d: string) => new Date(utc(d)).getUTCDay() || 7
export const weekStart = (d: string) => addDays(d, 1 - dow(d))
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
export function addMonths(d: string, n: number, day = +d.slice(8, 10)) {
  const total = +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1) + n
  const y = Math.floor(total / 12), m = (total % 12) + 1
  return ymd(y, m, Math.min(day, daysInMonth(y, m)))
}
export const validDate = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
export const isDay = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && validDate(+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10))
export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
/** Thời điểm tuyệt đối (ISO, UTC) của một ngày giờ địa phương */
export const instant = (d: string, time: string) =>
  new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), +time.slice(0, 2), +time.slice(3, 5)).toISOString()
export const minutes = (time: string) => +time.slice(0, 2) * 60 + +time.slice(3, 5)
export const fromMinutes = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`
export const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
export const dmy = (d: string) => `${dm(d)}/${d.slice(0, 4)}`
