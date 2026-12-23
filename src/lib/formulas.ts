/** Các hàm Excel hay dùng mà bộ tính của thư viện thiếu hoặc tính sai. Lỗi là giá trị (Error) để IFERROR bắt được. */
type V = unknown
type Fn = (p: V[]) => V
interface Parser { setFunction: (name: string, fn: Fn) => Parser }

const err = (s: string) => new Error(s), NA = '#N/A'
const list = (a: V): V[] => (Array.isArray(a) ? (a as V[]).flat(Infinity) : [a])
const table = (a: V): V[][] => (Array.isArray(a) ? (Array.isArray(a[0]) ? (a as V[][]) : [a as V[]]) : [[a]])
const blank = (v: V) => v === undefined || v === null || v === ''
const same = (want: V, v: V, wild = false): boolean => {
  if (typeof want !== 'string') return blank(want) ? blank(v) : v === want
  if (typeof v !== 'string') return false
  if (wild && /[*?]/.test(want)) return new RegExp('^' + want.replace(/~([*?~])|([*?])|[.+^${}()|[\]\\]/g, (m, esc, w) => (esc ? '\\' + esc : w ? (w === '*' ? '[\\s\\S]*' : '[\\s\\S]') : '\\' + m)) + '$', 'i').test(v)
  return v.toLocaleLowerCase('vi') === want.toLocaleLowerCase('vi')
}
const cmp = (a: V, b: V) => (typeof a === 'number' && typeof b === 'number' ? a - b : typeof a === 'string' && typeof b === 'string' ? a.localeCompare(b, 'vi', { sensitivity: 'accent' }) : NaN)
/** Vị trí khớp đúng, hoặc giá trị lớn nhất không vượt quá (dãy xếp tăng dần) */
const find = (want: V, keys: V[], near: boolean) => { if (!near) return keys.findIndex((k) => same(want, k, true)); let at = -1; keys.forEach((k, i) => { if (cmp(k, want) <= 0) at = i }); return at }
const on = (v: V, def: boolean) => (v === undefined || v === null ? def : !!v)
const cell = (v: V) => (blank(v) ? 0 : v)

export const formulas = (format: (fmt: string, v: number) => string): Record<string, Fn> => ({
  IFERROR: ([v, alt]) => (v instanceof Error || (typeof v === 'number' && !Number.isFinite(v)) ? alt ?? '' : v ?? 0),
  IFNA: ([v, alt]) => (v instanceof Error && v.message === NA ? alt ?? '' : v ?? 0),
  ISERROR: ([v]) => v instanceof Error,
  VLOOKUP: ([want, t, col, near]) => {
    if (want instanceof Error) return want
    const rows = table(t), c = Math.trunc(Number(col)), i = find(want, rows.map((r) => r[0]), on(near, true))
    return !(c >= 1) ? err('#VALUE!') : c > rows[0].length ? err('#REF!') : i < 0 ? err(NA) : cell(rows[i][c - 1])
  },
  HLOOKUP: ([want, t, row, near]) => {
    if (want instanceof Error) return want
    const rows = table(t), r = Math.trunc(Number(row)), i = find(want, rows[0], on(near, true))
    return !(r >= 1) ? err('#VALUE!') : r > rows.length ? err('#REF!') : i < 0 ? err(NA) : cell(rows[r - 1][i])
  },
  XLOOKUP: ([want, keys, out, none, mode]) => {
    const k = list(keys), v = list(out), m = Number(mode ?? 0)
    if (k.length !== v.length) return err('#VALUE!')
    let i = k.findIndex((x) => same(want, x, m === 2))
    if (i < 0 && Math.abs(m) === 1) k.forEach((x, j) => { const d = cmp(x, want) * m; if (d > 0 && (i < 0 || cmp(x, k[i]) * m < 0)) i = j })
    return i >= 0 ? cell(v[i]) : blank(none) ? err(NA) : none
  },
  TEXT: ([v, f]) => (v instanceof Error ? v : typeof v === 'string' && (v.trim() === '' || isNaN(+v)) ? v : (() => { try { return format(String(f ?? ''), Number(v ?? 0)) } catch { return err('#VALUE!') } })()),
})
export const setup = <P extends Parser>(p: P, ssf: { format: (f: string, v: number) => string }): P => { const f = formulas(ssf.format); for (const k in f) p.setFunction(k, f[k]); return p }
