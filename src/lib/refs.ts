/** Địa chỉ ô trong công thức: dời theo dòng, cột chèn hay xoá và đổi theo tên trang tính mới. */
export interface Move { id: string; type: 'row' | 'column'; at: number; n: number } // n âm là xoá

const num = (s: string) => [...s].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1
const name = (i: number): string => (i > 25 ? name(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))

/** Đoạn [a, b] sau khi chèn hay xoá; null nếu đoạn đã bị xoá hết */
export function moveSpan(a: number, b: number, m: Pick<Move, 'at' | 'n'>): [number, number] | null {
  if (m.n >= 0) return [a >= m.at ? a + m.n : a, b >= m.at ? b + m.n : b]
  const end = m.at - m.n
  if (a >= m.at && b < end) return null
  return [a < m.at ? a : a < end ? m.at : a + m.n, b < m.at ? b : b < end ? m.at - 1 : b + m.n]
}
const PRE = `(?:(?:'(?:[^']|'')+'|[A-Za-z_\\u00C0-\\uFFFF][\\w.\\u00C0-\\uFFFF]*)!)?`
const REF = new RegExp(`"(?:[^"]|"")*"|(?<![\\w.$'!])(${PRE})(?:(\\$?)([A-Z]{1,3})(\\$?)(\\d{1,7})(?::(\\$?)([A-Z]{1,3})(\\$?)(\\d{1,7}))?|(\\$?)([A-Z]{1,3}):(\\$?)([A-Z]{1,3})|(\\$?)(\\d{1,7}):(\\$?)(\\d{1,7}))(?![\\w.(!])`, 'g')
const bare = (s: string) => (s.startsWith("'") ? s.slice(1, -2).replace(/''/g, "'") : s.slice(0, -1)).toLowerCase()

/** own: trang chứa công thức; target: trang vừa chèn, xoá. Phần đã bị xoá thành #REF! */
export function moveRefs(f: string, own: string, target: string, m: Pick<Move, 'type' | 'at' | 'n'>) {
  const row = m.type === 'row', t = target.toLowerCase()
  return f.replace(REF, (all, ...g: (string | undefined)[]) => {
    const pre = g[0]
    if (pre === undefined || (pre ? bare(pre) : own.toLowerCase()) !== t) return all
    const [d1, c1, d2, r1, d3, c2, d4, r2, e1, a1, e2, a2, h1, b1, h2, b2] = g.slice(1)
    if (c1) {
      const x = row ? [num(c1), num(c2 ?? c1)] : moveSpan(num(c1), num(c2 ?? c1), m), y = row ? moveSpan(+r1! - 1, +(r2 ?? r1)! - 1, m) : [+r1! - 1, +(r2 ?? r1)! - 1]
      return x && y ? pre + d1 + name(x[0]) + d2 + (y[0] + 1) + (c2 ? ':' + d3 + name(x[1]) + d4 + (y[1] + 1) : '') : pre + '#REF!'
    }
    if (a1) { const x = row ? null : moveSpan(num(a1), num(a2!), m); return row ? all : x ? pre + e1 + name(x[0]) + ':' + e2 + name(x[1]) : pre + '#REF!' }
    const y = row ? moveSpan(+b1! - 1, +b2! - 1, m) : null
    return !row ? all : y ? `${pre}${h1}${y[0] + 1}:${h2}${y[1] + 1}` : pre + '#REF!'
  })
}
/** Dãy vùng cách nhau bằng dấu cách (sqref); rỗng nếu mọi vùng đã bị xoá */
export const moveSqref = (s: string, m: Pick<Move, 'type' | 'at' | 'n'>) => s.split(/\s+/).map((x) => moveRefs(x, 'x', 'x', m)).filter((x) => x && !x.includes('#REF!')).join(' ')

export function renameRefs(f: string, from: string, to: string) {
  const w = from.toLowerCase(), out = /^[A-Za-z_\u00C0-\uFFFF][\w.\u00C0-\uFFFF]*$/.test(to) && !/^([A-Z]{1,3}\d+|R\d*C\d*)$/i.test(to) ? to + '!' : `'${to.replace(/'/g, "''")}'!`
  return f.replace(/"(?:[^"]|"")*"|'(?:[^']|'')+'!|(?<![\w.'\u00C0-\uFFFF])[A-Za-z_\u00C0-\uFFFF][\w.\u00C0-\uFFFF]*!/g, (x) => (x[0] !== '"' && bare(x) === w ? out : x))
}
