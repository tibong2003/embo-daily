import { strFromU8, unzipSync } from 'fflate'

export type Sheet = { name: string; rows: string[][]; at?: number[] }
export type XlsxError = 'old' | 'big' | 'bad'
const MAX = 60e6

/** Đọc tệp Excel .xlsx ngay trên máy: chữ, số, ngày giờ và kết quả công thức; bỏ trang ẩn.
 * view: để xem, giữ dấu ngăn hàng nghìn, phần trăm, ô lỗi, số dòng gốc và không lặp lại ô gộp. */
export function parseXlsx(buf: Uint8Array, view = false): Sheet[] {
  // .xls đời cũ và .xlsx có mật khẩu cùng bắt đầu bằng D0 CF 11 E0
  if (buf[0] === 0xd0 && buf[1] === 0xcf) throw 'old' satisfies XlsxError
  let size = 0, zip: Record<string, Uint8Array>
  try { zip = unzipSync(buf, { filter: (f) => { if (!/\.(xml|rels)$/.test(f.name)) return false; if ((size += f.originalSize) > MAX) throw 'big'; return true } }) } catch (e) { throw e === 'big' ? e : 'bad' }
  const doc = (path: string) => { const f = zip[path]; return f ? new DOMParser().parseFromString(strFromU8(f), 'application/xml') : null }
  const els = (n: Document | Element | null, tag: string) => (n ? [...n.getElementsByTagNameNS('*', tag)] : [])
  // Bỏ phần phiên âm (rPh) của chuỗi có định dạng
  const text = (n: Element) => els(n, 't').filter((x) => x.parentElement?.localName !== 'rPh').map((x) => x.textContent).join('')

  const book = doc('xl/workbook.xml')
  if (!book) throw 'bad' satisfies XlsxError
  const target = new Map(els(doc('xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => { const p = r.getAttribute('Target')!; return [r.getAttribute('Id'), p.startsWith('/') ? p.slice(1) : 'xl/' + p] }))
  const strings = els(doc('xl/sharedStrings.xml'), 'si').map(text)
  const css = doc('xl/styles.xml'), custom = new Map(els(css, 'numFmt').map((f) => [f.getAttribute('numFmtId'), f.getAttribute('formatCode') ?? '']))
  const isDate = els(els(css, 'cellXfs')[0] ?? null, 'xf').map((x) => {
    const id = x.getAttribute('numFmtId') ?? '0', code = custom.get(id)
    if (code !== undefined) return /[ymdhs]/i.test(code.replace(/"[^"]*"|\\.|\[(?![hms]+\])[^\]]*\]/gi, ''))
    return (+id >= 14 && +id <= 22) || (+id >= 27 && +id <= 36) || (+id >= 45 && +id <= 47) || (+id >= 50 && +id <= 58)
  })
  const num = view ? els(els(css, 'cellXfs')[0] ?? null, 'xf').map((x) => {
    const id = +(x.getAttribute('numFmtId') ?? 0), code = custom.get(String(id)) ?? ({ 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 41: '#,##0', 42: '#,##0', 43: '#,##0.00', 44: '#,##0.00' } as Record<number, string>)[id] ?? ''
    const f = code.split(';')[0].replace(/"[^"]*"|\\.|\[[^\]]*\]/g, ''), pct = f.includes('%'), group = /[#0],[#0]/.test(f), d = /\.(0+)/.exec(f)?.[1].length ?? 0
    return pct || group ? new Intl.NumberFormat('vi-VN', { style: pct ? 'percent' : 'decimal', useGrouping: group, minimumFractionDigits: d, maximumFractionDigits: d }) : null
  }) : []
  const shift = /^(1|true)$/.test(els(book, 'workbookPr')[0]?.getAttribute('date1904') ?? '') ? 1462 : 0
  const stamp = (n: number) => {
    const iso = new Date(Date.UTC(1899, 11, 30) + Math.round((n + (n >= 1 ? shift : 0)) * 1440) * 60000).toISOString()
    return n < 1 ? iso.slice(11, 16) : iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso.slice(0, 16).replace('T', ' ')
  }
  const value = (c: Element) => {
    const type = c.getAttribute('t')
    if (type === 'inlineStr') return text(c)
    const v = els(c, 'v')[0]?.textContent ?? ''
    if (type === 's') return strings[+v] ?? ''
    if (type === 'b') return v === '1' ? 'TRUE' : 'FALSE'
    if (type === 'e') return view ? v : ''
    if (type === 'd') return v.replace('T', ' ').replace(/ 00:00.*$/, '').slice(0, 16)
    if (type === 'str' || v === '' || !isFinite(+v)) return v
    return isDate[+(c.getAttribute('s') ?? 0)] && +v >= 0 && +v < 2958466 ? stamp(+v) : num[+(c.getAttribute('s') ?? 0)]?.format(+v) ?? String(+(+v).toPrecision(15))
  }
  const at = (ref: string) => { const m = /^([A-Z]+)(\d+)/.exec(ref); return m ? { c: [...m[1]].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1, r: +m[2] - 1 } : null }

  const all = els(book, 'sheet'), shown = all.filter((s) => !s.getAttribute('state') || s.getAttribute('state') === 'visible')
  return (shown.length ? shown : all).flatMap((s) => {
    const id = [...s.attributes].find((a) => a.localName === 'id' && a.prefix)?.value ?? '', x = doc(target.get(id) ?? '')
    if (!x) return []
    const grid = new Map<number, string[]>()
    let next = 0
    for (const row of els(x, 'row')) {
      const r = +(row.getAttribute('r') ?? next + 1) - 1, out: string[] = []
      next = r + 1
      for (const c of els(row, 'c')) { const i = at(c.getAttribute('r') ?? '')?.c ?? out.length; if (i < 500) out[i] = value(c) }
      if (out.some((v) => v?.trim())) grid.set(r, out)
    }
    // Ô gộp dọc (hay gặp ở cột Dự án): các dòng có nội dung phía dưới nhận cùng giá trị
    if (!view) for (const m of els(x, 'mergeCell')) {
      const [a, b] = (m.getAttribute('ref') ?? '').split(':').map(at), v = a && grid.get(a.r)?.[a.c]
      if (!a || !b || a.c !== b.c || !v) continue
      for (const [r, out] of grid) if (r > a.r && r <= b.r) out[a.c] ||= v
    }
    const list = [...grid.values()], w = list.reduce((n, r) => Math.max(n, r.length), 0)
    return [{ name: s.getAttribute('name') ?? '', rows: list.map((r) => Array.from({ length: w }, (_, i) => r[i] ?? '')), ...(view && { at: [...grid.keys()].map((r) => r + 1) }) }]
  })
}
