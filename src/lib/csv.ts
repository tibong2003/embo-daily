import { isDay, isTime, validDate, ymd } from './dates'
import { fold } from './text'

/** Đọc CSV/TSV: có ngoặc kép, xuống dòng trong ô; tự đoán dấu phân cách (dán từ Google Sheet là tab). */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^\uFEFF/, '')
  const line = text.slice(0, (text.indexOf('\n') + 1 || text.length + 1) - 1).replace(/"[^"]*"/g, '')
  const sep = ['\t', ';', ','].map((s) => [s, line.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c }
    else if (c === '"' && !cell) q = true
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim()))
}
/** Chặn công thức chạy khi mở tệp bằng Excel/Sheets */
const guard = (s: string) => (/^[=+\-@\t\r]/.test(s) ? "'" + s : s)
export const unguard = (s: string) => (/^'[=+\-@]/.test(s) ? s.slice(1) : s)
export const toCsv = (rows: (string | number | null)[][]) =>
  '\uFEFF' + rows.map((r) => r.map((c) => { const s = guard(String(c ?? '')); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }).join(',')).join('\r\n')

export type Field = 'title' | 'project' | 'status' | 'priority' | 'startDate' | 'dueDate' | 'dueTime' | 'duration' | 'nextStep' | 'note' | 'link' | 'labels'
export const FIELDS: [Field, string, RegExp][] = [
  ['title', 'Tên việc', /ten|cong viec|task|title|viec|name/], ['project', 'Dự án', /du an|project|khach|client/],
  ['status', 'Trạng thái', /trang thai|status|tinh trang/], ['priority', 'Ưu tiên', /uu tien|priority|muc do/],
  ['startDate', 'Ngày bắt đầu', /bat dau|start|ngay lam/], ['dueDate', 'Hạn', /deadline|han|due|den han|ket thuc|ngay/],
  ['dueTime', 'Giờ', /^gio|time/], ['duration', 'Thời lượng', /thoi luong|duration|phut/], ['nextStep', 'Bước tiếp theo', /buoc|next/],
  ['note', 'Ghi chú', /ghi chu|note|mo ta/], ['link', 'Link', /link|url/], ['labels', 'Nhãn', /nhan|label|tag/],
]
export function guessMapping(header: string[]): Record<number, Field> {
  const out: Record<number, Field> = {}, used = new Set<Field>()
  // Khớp cụm cụ thể trước (bước tiếp theo, ngày bắt đầu…) rồi mới tới cụm chung ("ngày", "việc")
  const order: Field[] = ['nextStep', 'startDate', 'status', 'priority', 'project', 'dueTime', 'duration', 'dueDate', 'note', 'link', 'labels', 'title']
  for (const f of order) {
    const re = FIELDS.find((x) => x[0] === f)![2]
    const i = header.findIndex((h, j) => !out[j] && re.test(fold(h).trim()))
    if (i >= 0 && !used.has(f)) { out[i] = f; used.add(f) }
  }
  return out
}
/** Bảng thật hay có dòng tên bảng ở trên và cột trống: lấy dòng giống tiêu đề nhất trong 20 dòng đầu, bỏ cột trống. */
export function tidyTable(rows: string[][]): string[][] {
  const score = rows.slice(0, 20).map((r) => Object.keys(guessMapping(r)).length), best = Math.max(0, ...score)
  const body = rows.slice(best > 1 ? score.indexOf(best) : 0), used = (body[0] ?? []).map((_, i) => body.some((r) => r[i]?.trim()))
  return body.map((r) => r.filter((_, i) => used[i] ?? true))
}
export function readDate(s: string, year = new Date().getFullYear()): string | null {
  s = s.trim()
  if (isDay(s.slice(0, 10))) return s.slice(0, 10)
  const m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?/.exec(s)
  if (!m) return null
  const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : year
  return validDate(y, +m[2], +m[1]) ? ymd(y, +m[2], +m[1]) : null
}
export const readTime = (s: string) => { const m = /(\d{1,2})[:h](\d{2})?/.exec(s); const v = m ? `${m[1].padStart(2, '0')}:${m[2] ?? '00'}` : ''; return isTime(v) ? v : null }
export const readStatus = (s: string) => {
  const f = fold(s)
  return /xong|done|hoan thanh|complete|true/.test(f) && !/chua/.test(f) ? 'done' : /dang|doing|progress/.test(f) ? 'doing' : /cho|wait/.test(f) ? 'waiting' : 'todo'
}
export const readPriority = (s: string) => { const f = fold(s); return /cao|high|gap|khan|^1/.test(f) ? 1 : /vua|trung|medium|^2/.test(f) ? 2 : /thap|low|^3/.test(f) ? 3 : null }
