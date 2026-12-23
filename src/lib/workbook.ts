import { getBorderInfoCompute, update, type Cell, type Sheet } from '@fortune-sheet/core'
import { zipSync } from 'fflate'
import { all, declare, ensure, insert, kid, kids, make, pack, put, REL, relsPath, Rels, resolve, unzip, xml, type Zip } from './ooxml'
import { moveRefs, moveSpan, moveSqref, renameRefs, type Move } from './refs'

/** Excel ⇄ trình soạn bảng. Khi lưu chỉ sửa những ô đã đổi trong tệp gốc, nên biểu đồ, ảnh, định dạng có điều kiện… còn nguyên. */
export interface Book { zip: Zip; sheets: Sheet[]; paths: Map<string, string>; font: { size: number; name: string } }
type Style = Pick<Cell, 'bl' | 'it' | 'un' | 'cl' | 'fs' | 'ff' | 'fc' | 'bg' | 'ht' | 'vt' | 'tb'> & { fa?: string; border?: string }
type Side = { style: number | string; color: string }

const ORDER = ['sheetPr', 'dimension', 'sheetViews', 'sheetFormatPr', 'cols', 'sheetData', 'sheetCalcPr', 'sheetProtection', 'protectedRanges', 'scenarios', 'autoFilter', 'sortState', 'dataConsolidate', 'customSheetViews', 'mergeCells', 'phoneticPr', 'conditionalFormatting', 'dataValidations', 'hyperlinks', 'printOptions', 'pageMargins', 'pageSetup', 'headerFooter', 'rowBreaks', 'colBreaks', 'customProperties', 'cellWatches', 'ignoredErrors', 'smartTags', 'drawing', 'legacyDrawing', 'legacyDrawingHF', 'picture', 'oleObjects', 'controls', 'webPublishItems', 'tableParts', 'extLst']
const STYLE_ORDER = ['numFmts', 'fonts', 'fills', 'borders', 'cellStyleXfs', 'cellXfs', 'cellStyles', 'dxfs', 'tableStyles', 'colors', 'extLst']
const BOOK_ORDER = ['fileVersion', 'fileSharing', 'workbookPr', 'workbookProtection', 'bookViews', 'sheets', 'functionGroups', 'externalReferences', 'definedNames', 'calcPr', 'oleSize', 'customWorkbookViews', 'pivotCaches']
const FONT_ORDER = ['b', 'i', 'strike', 'condense', 'extend', 'outline', 'shadow', 'u', 'vertAlign', 'sz', 'color', 'name', 'family', 'charset', 'scheme']
const LINES = ['none', 'thin', 'hair', 'dotted', 'dashed', 'dashDot', 'dashDotDot', 'double', 'medium', 'mediumDashed', 'mediumDashDot', 'mediumDashDotDot', 'slantDashDot', 'thick']
const SIDES = [['left', 'l'], ['right', 'r'], ['top', 't'], ['bottom', 'b']] as const
const BUILTIN: Record<number, string> = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 12: '# ?/?', 13: '# ??/??', 14: 'dd/mm/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'dd/mm/yyyy h:mm', 37: '#,##0;(#,##0)', 38: '#,##0;[Red](#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;[Red](#,##0.00)', 41: '#,##0', 42: '#,##0', 43: '#,##0.00', 44: '#,##0.00', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss.0', 48: '##0.0E+0', 49: '@' }
const INDEXED = '000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333'.split(' ')
const isDate = (fa: string) => /[ymdhs]/i.test(fa.replace(/"[^"]*"|\\.|\[(?![hms]+\])[^\]]*\]/gi, '')) && fa !== 'General'

export const colName = (i: number): string => (i > 25 ? colName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
export const colIndex = (s: string) => [...s].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1
const at = (ref: string) => { const m = /^\$?([A-Z]+)\$?(\d+)/.exec(ref); return m ? { c: colIndex(m[1]), r: +m[2] - 1 } : null }
const range = (ref: string) => { const [a, b] = ref.split(':').map(at); return a ? { a, b: b ?? a } : null }
const addr = (r: number, c: number) => colName(c) + (r + 1)
const px = (pt: number) => Math.round((pt * 4) / 3), pt = (n: number) => Math.round(n * 75) / 100
const colPx = (w: number) => Math.round(w * 7 + 5), colW = (n: number) => Math.round(((n - 5) / 7) * 100) / 100

/** Công thức dùng chung: chỉ ô đầu có chữ, các ô sau dịch theo vị trí */
export function shiftFormula(f: string, dr: number, dc: number) {
  return f.replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'!|[A-Za-z_\\][\w.\\]*(?=\()|(?<![\w.$])(\$?)([A-Z]{1,3})(\$?)(\d{1,7})(?![\w.(!])/g, (m, a, col, b, row) => (col === undefined ? m : a + (a ? col : colName(Math.max(0, colIndex(col) + dc))) + b + (b ? row : Math.max(1, +row + dr))))
}
function tint(hex: string, t: number) {
  if (!t) return hex
  return hex.replace(/../g, (h) => { const v = parseInt(h, 16); return Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t).toString(16).padStart(2, '0') })
}
/** Mọi kiểu viết màu của trình soạn (#abc, #aabbcc, rgb()) về RRGGBB */
export function hex(s: string | undefined | null) {
  if (!s) return ''
  const m = /^rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/.exec(s)
  if (m) return m.slice(1, 4).map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase()
  const h = s.replace('#', '')
  return /^[0-9a-f]{3}$/i.test(h) ? [...h].map((x) => x + x).join('').toUpperCase() : /^[0-9a-f]{6}/i.test(h) ? h.slice(0, 6).toUpperCase() : ''
}

class Styles {
  doc: Document; root: Element; xfs: Element; list: Style[]; base: { size: number; name: string }
  private theme: string[]; private index = new Map<string, number>(); private fmts: Map<string, string>
  constructor(private zip: Zip) {
    this.doc = xml(zip, 'xl/styles.xml') ?? new DOMParser().parseFromString(BLANK['xl/styles.xml'], 'application/xml')
    this.root = this.doc.documentElement
    const scheme = all(xml(zip, 'xl/theme/theme1.xml'), 'clrScheme')[0], t = kids(scheme).map((x) => x.firstElementChild?.getAttribute('lastClr') ?? x.firstElementChild?.getAttribute('val') ?? '000000')
    // Excel đánh số màu nền, màu chữ của bộ màu ngược với thứ tự ghi trong tệp
    this.theme = [t[1] ?? 'FFFFFF', t[0] ?? '000000', t[3] ?? 'E7E6E6', t[2] ?? '44546A', ...t.slice(4)]
    this.fmts = new Map(all(kid(this.root, 'numFmts'), 'numFmt').map((f) => [f.getAttribute('numFmtId')!, f.getAttribute('formatCode') ?? '']))
    this.xfs = kid(this.root, 'cellXfs') ?? insert(this.root, make(this.root, 'cellXfs'), STYLE_ORDER)
    const f0 = kids(kid(this.root, 'fonts'))[0]
    this.base = { size: +(kid(f0, 'sz')?.getAttribute('val') ?? 11), name: kid(f0, 'name')?.getAttribute('val') ?? 'Calibri' }
    this.list = kids(this.xfs, 'xf').map((x) => this.read(x))
    this.list.forEach((s, i) => { const k = key(s); if (!this.index.has(k)) this.index.set(k, i) })
  }
  color(e: Element | undefined) {
    if (!e) return ''
    const rgb = e.getAttribute('rgb'), th = e.getAttribute('theme'), ix = e.getAttribute('indexed')
    const c = rgb ? rgb.slice(-6) : th !== null ? this.theme[+th] ?? '' : ix !== null ? INDEXED[+ix < 8 ? +ix : +ix - 8] ?? '' : ''
    return c && '#' + tint(c, +(e.getAttribute('tint') ?? 0)).toUpperCase()
  }
  private read(xf: Element): Style {
    const n = (k: string) => +(xf.getAttribute(k) ?? 0), s: Style = {}
    const on = (e: Element | undefined, tag: string) => { const x = kid(e, tag); return !!x && !/^(0|false|none)$/.test(x.getAttribute('val') ?? '') }
    const f = kids(kid(this.root, 'fonts'))[n('fontId')], fill = kid(kids(kid(this.root, 'fills'))[n('fillId')], 'patternFill'), b = kids(kid(this.root, 'borders'))[n('borderId')], a = kid(xf, 'alignment')
    if (on(f, 'b')) s.bl = 1
    if (on(f, 'i')) s.it = 1
    if (on(f, 'strike')) s.cl = 1
    if (on(f, 'u')) s.un = 1
    const size = +(kid(f, 'sz')?.getAttribute('val') ?? this.base.size), name = kid(f, 'name')?.getAttribute('val')
    s.fs = size
    if (name && name !== this.base.name) s.ff = name
    const fc = this.color(kid(f, 'color'))
    if (fc && fc !== '#000000') s.fc = fc
    if (fill && !/^(none|gray125)$/.test(fill.getAttribute('patternType') ?? 'none')) { const c = this.color(kid(fill, 'fgColor')); if (c) s.bg = c }
    const h = a?.getAttribute('horizontal'), v = a?.getAttribute('vertical')
    if (h && h !== 'general') s.ht = /center/i.test(h) ? 0 : h === 'right' ? 2 : 1
    if (v) s.vt = v === 'center' ? 0 : v === 'top' ? 1 : 2
    if (/^(1|true)$/.test(a?.getAttribute('wrapText') ?? '')) s.tb = '2'
    const id = xf.getAttribute('numFmtId') ?? '0', fa = this.fmts.get(id) ?? BUILTIN[+id]
    if (fa && fa !== 'General') s.fa = fa
    if (b) s.border = side(Object.fromEntries(SIDES.flatMap(([tag, k]) => { const e = kid(b, tag), i = LINES.indexOf(e?.getAttribute('style') ?? 'none'); return e && i > 0 ? [[k, { style: i, color: this.color(kid(e, 'color')) || '#000000' }]] : [] })))
    return s
  }
  /** Số hiệu kiểu cho ô: dùng lại kiểu có sẵn trong tệp nếu giống, không thì thêm kiểu mới dựa trên kiểu cũ của ô */
  id(s: Style, old: number | null): number {
    const k = key(s), o = old === null ? undefined : this.list[old]
    if (o && key(o) === k) return old!
    const hit = this.index.get(k)
    if (hit !== undefined) return hit
    const was = kids(this.xfs, 'xf')[old ?? 0], xf = was ? (was.cloneNode(true) as Element) : make(this.xfs, 'xf'), p = o ?? this.list[0] ?? {}
    const add = (list: string, e: Element) => { const l = ensure(this.root, list, STYLE_ORDER); l.append(e); l.setAttribute('count', String(kids(l).length)); return kids(l).length - 1 }
    const pick = (list: string, attr: string) => kids(kid(this.root, list))[+(xf.getAttribute(attr) ?? 0)]?.cloneNode(true) as Element | undefined
    if (key({ ...s, border: '', fa: '', bg: '', ht: 1, vt: 1, tb: '' }) !== key({ ...p, border: '', fa: '', bg: '', ht: 1, vt: 1, tb: '' })) {
      const f = pick('fonts', 'fontId') ?? make(this.root, 'font'), set = (tag: string, val: string | null, attr = 'val') => { kid(f, tag)?.remove(); if (val !== null) insert(f, make(f, tag, val ? { [attr]: val } : {}), FONT_ORDER) }
      set('b', s.bl ? '' : null); set('i', s.it ? '' : null); set('strike', s.cl ? '' : null); set('u', s.un ? '' : null); set('sz', String(s.fs || this.base.size))
      if (hex(s.fc) !== hex(p.fc)) set('color', 'FF' + (hex(s.fc) || '000000'), 'rgb')
      const name = String(s.ff || this.base.name)
      if (name !== String(p.ff || this.base.name)) { set('name', name); kid(f, 'scheme')?.remove() }
      xf.setAttribute('fontId', String(add('fonts', f))); xf.setAttribute('applyFont', '1')
    }
    if (hex(s.bg) !== hex(p.bg)) {
      const f = make(this.root, 'fill'), c = hex(s.bg), pf = make(this.root, 'patternFill', { patternType: c ? 'solid' : 'none' })
      if (c) pf.append(make(this.root, 'fgColor', { rgb: 'FF' + c }), make(this.root, 'bgColor', { indexed: 64 }))
      f.append(pf); xf.setAttribute('fillId', String(c ? add('fills', f) : 0)); xf.setAttribute('applyFill', '1')
    }
    if ((s.border ?? '') !== (p.border ?? '')) {
      const b = make(this.root, 'border'), v = JSON.parse(s.border || '{}') as Record<string, Side>
      for (const [tag, k] of SIDES) { const e = make(this.root, tag); if (v[k]) { e.setAttribute('style', LINES[+v[k].style] ?? 'thin'); e.append(make(this.root, 'color', { rgb: 'FF' + (hex(v[k].color) || '000000') })) } b.append(e) }
      b.append(make(this.root, 'diagonal')); xf.setAttribute('borderId', String(add('borders', b))); xf.setAttribute('applyBorder', '1')
    }
    if (s.ht !== p.ht || s.vt !== p.vt || (s.tb === '2') !== (p.tb === '2')) {
      const a = kid(xf, 'alignment') ?? make(xf, 'alignment'), set = (n: string, v: string | null) => (v === null ? a.removeAttribute(n) : a.setAttribute(n, v))
      set('horizontal', s.ht === undefined ? null : ['center', 'left', 'right'][+s.ht] ?? null); set('vertical', s.vt === undefined ? null : ['center', 'top', 'bottom'][+s.vt] ?? null); set('wrapText', s.tb === '2' ? '1' : null)
      if (!a.parentElement) xf.prepend(a)
      xf.setAttribute('applyAlignment', '1')
    }
    if ((s.fa ?? '') !== (p.fa ?? '')) {
      let id = s.fa ? [...this.fmts].find(([, v]) => v === s.fa)?.[0] ?? Object.keys(BUILTIN).find((i) => BUILTIN[+i] === s.fa) : '0'
      if (!id) { id = String(Math.max(163, ...[...this.fmts.keys()].map(Number)) + 1); this.fmts.set(id, s.fa!); add('numFmts', make(this.root, 'numFmt', { numFmtId: id, formatCode: s.fa! })) }
      xf.setAttribute('numFmtId', id); xf.setAttribute('applyNumberFormat', '1')
    }
    if (!was) for (const a of ['numFmtId', 'fontId', 'fillId', 'borderId', 'xfId']) if (!xf.hasAttribute(a)) xf.setAttribute(a, '0')
    this.xfs.append(xf)
    const n = kids(this.xfs, 'xf').length
    this.xfs.setAttribute('count', String(n)); this.list.push(s); this.index.set(k, n - 1)
    return n - 1
  }
  save() { put(this.zip, 'xl/styles.xml', this.doc) }
}
const side = (o: Record<string, Side | null | undefined>) => { const v = SIDES.flatMap(([, k]) => (o[k] && +o[k]!.style > 0 ? [[k, { style: +o[k]!.style, color: '#' + (hex(o[k]!.color) || '000000') }]] : [])); return v.length ? JSON.stringify(Object.fromEntries(v)) : '' }
const key = (s: Style) => JSON.stringify([+!!s.bl, +!!s.it, +!!s.un, +!!s.cl, s.fs || 0, s.ff || '', hex(s.fc) || '000000', hex(s.bg), s.ht ?? '', s.vt ?? '', s.tb === '2' ? 1 : 0, s.fa || '', s.border || ''])

const text = (n: Element) => all(n, 't').filter((x) => x.parentElement?.localName !== 'rPh').map((x) => x.textContent).join('')
const parts = (zip: Zip) => {
  const book = xml(zip, 'xl/workbook.xml')
  if (!book) throw 'bad'
  const rels = new Rels(zip, 'xl/workbook.xml')
  return { book, rels, list: kids(all(book, 'sheets')[0], 'sheet').flatMap((el) => { const path = rels.path(el.getAttributeNS(REL, 'id') ?? el.getAttribute('r:id')); return path && xml(zip, path) ? [{ el, path, id: el.getAttribute('sheetId') ?? '' }] : [] }) }
}

export function readBook(buf: Uint8Array): Book {
  const zip = unzip(buf), { book, list } = parts(zip), st = new Styles(zip), strings = all(xml(zip, 'xl/sharedStrings.xml'), 'si').map(text), active = +(all(book, 'workbookView')[0]?.getAttribute('activeTab') ?? 0)
  // Sổ tính ngày từ 1904 (Excel cho Mac đời cũ): chỉ cho xem để khỏi ghi lệch ngày
  if (/^(1|true)$/.test(all(book, 'workbookPr')[0]?.getAttribute('date1904') ?? '')) throw 'view'
  const paths = new Map<string, string>(), sheets = list.map(({ el, path, id }, order): Sheet => {
    paths.set(id, path)
    const ws = xml(zip, path)!.documentElement, rels = new Rels(zip, path), fmt = kid(ws, 'sheetFormatPr'), config: NonNullable<Sheet['config']> = { merge: {}, rowlen: {}, columnlen: {}, rowhidden: {}, colhidden: {}, customHeight: {}, customWidth: {}, borderInfo: [] }
    const celldata: NonNullable<Sheet['celldata']> = [], cells = new Map<string, Cell>(), shared = new Map<string, { f: string; r: number; c: number }>(), sheet: Sheet = { name: el.getAttribute('name') ?? '', id, order, status: order === active ? 1 : 0, hide: el.getAttribute('state') && el.getAttribute('state') !== 'visible' ? 1 : 0, config, celldata }
    let R = 0, C = 0, r = -1
    for (const c of kids(kid(ws, 'cols'), 'col')) for (let i = +c.getAttribute('min')! - 1; i < Math.min(+c.getAttribute('max')!, 200); i++) {
      if (c.getAttribute('width')) { config.columnlen![i] = colPx(+c.getAttribute('width')!); config.customWidth![i] = 1 }
      if (/^(1|true)$/.test(c.getAttribute('hidden') ?? '')) config.colhidden![i] = 0
    }
    for (const row of kids(kid(ws, 'sheetData'), 'row')) {
      r = row.hasAttribute('r') ? +row.getAttribute('r')! - 1 : r + 1
      if (row.getAttribute('ht')) { config.rowlen![r] = px(+row.getAttribute('ht')!); if (/^(1|true)$/.test(row.getAttribute('customHeight') ?? '')) config.customHeight![r] = 1 }
      if (/^(1|true)$/.test(row.getAttribute('hidden') ?? '')) config.rowhidden![r] = 0
      let c = -1
      for (const e of kids(row, 'c')) {
        c = at(e.getAttribute('r') ?? '')?.c ?? c + 1
        const { border, fa, ...s } = st.list[+(e.getAttribute('s') ?? 0)] ?? {}, cell: Cell = e.hasAttribute('s') ? { ...s } : {}, t = e.getAttribute('t'), raw = kid(e, 'v')?.textContent ?? '', f = kid(e, 'f')
        if (border) config.borderInfo!.push({ rangeType: 'cell', value: { row_index: r, col_index: c, ...JSON.parse(border) } })
        const v = t === 's' ? strings[+raw] ?? '' : t === 'inlineStr' ? text(e) : raw
        if (v !== '') {
          if (t === 's' || t === 'str' || t === 'inlineStr') Object.assign(cell, { v, m: v, ct: { fa: fa ?? 'General', t: fa === '@' ? 's' : 'g' } })
          else if (t === 'b') Object.assign(cell, { v: v === '1', m: v === '1' ? 'TRUE' : 'FALSE', ct: { fa: 'General', t: 'b' } })
          else if (t === 'e') Object.assign(cell, { v, m: v, ct: { fa: 'General', t: 'e' } })
          else if (isFinite(+v)) Object.assign(cell, { v: +v, m: String(show(fa ?? 'General', +v)), ct: { fa: fa ?? 'General', t: fa && isDate(fa) ? 'd' : 'n' } })
          else Object.assign(cell, { v, m: v, ct: { fa: fa ?? 'General', t: 'g' } })
          if (/\n/.test(v) && !cell.tb) cell.tb = '2'
        } else if (fa) cell.ct = { fa, t: fa === '@' ? 's' : isDate(fa) ? 'd' : 'n' }
        if (f) {
          const si = f.getAttribute('si'), src = si !== null ? shared.get(si) : undefined, own = f.textContent ?? ''
          if (own) { cell.f = '=' + own; if (si !== null) shared.set(si, { f: own, r, c }) } else if (src) cell.f = '=' + shiftFormula(src.f, r - src.r, c - src.c)
        }
        if (Object.keys(cell).length) { cells.set(r + '_' + c, cell); celldata.push({ r, c, v: cell }); R = Math.max(R, r); C = Math.max(C, c) }
      }
    }
    const grab = (r: number, c: number) => { let x = cells.get(r + '_' + c); if (!x) { x = {}; cells.set(r + '_' + c, x); celldata.push({ r, c, v: x }) } return x }
    for (const m of kids(kid(ws, 'mergeCells'), 'mergeCell')) {
      const g = range(m.getAttribute('ref') ?? '')
      if (!g) continue
      const mc = { r: g.a.r, c: g.a.c, rs: g.b.r - g.a.r + 1, cs: g.b.c - g.a.c + 1 }
      config.merge![mc.r + '_' + mc.c] = mc
      for (let i = g.a.r; i <= Math.min(g.b.r, g.a.r + 2000); i++) for (let j = g.a.c; j <= Math.min(g.b.c, g.a.c + 200); j++) grab(i, j).mc = i === mc.r && j === mc.c ? mc : { r: mc.r, c: mc.c }
      R = Math.max(R, g.b.r); C = Math.max(C, g.b.c)
    }
    const links: NonNullable<Sheet['hyperlink']> = {}
    for (const h of kids(kid(ws, 'hyperlinks'), 'hyperlink')) {
      const g = range(h.getAttribute('ref') ?? ''), rel = rels.get(h.getAttributeNS(REL, 'id')), loc = h.getAttribute('location')
      // Chỉ nhận link web và link trong tệp; loại khác vẫn nằm yên trong tệp gốc nếu không ai sửa link
      if (!g || (!rel && !loc) || (rel && !/^(https?:|mailto:|tel:)/i.test(rel.target))) continue
      links[g.a.r + '_' + g.a.c] = rel ? { linkType: 'webpage', linkAddress: rel.target + (loc ? '#' + loc : '') } : { linkType: 'cellrange', linkAddress: loc! }
      grab(g.a.r, g.a.c).hl = { r: g.a.r, c: g.a.c, id }
    }
    if (Object.keys(links).length) sheet.hyperlink = links
    const pane = all(kid(ws, 'sheetViews'), 'pane')[0]
    if (pane && /^frozen/.test(pane.getAttribute('state') ?? '')) { const x = +(pane.getAttribute('xSplit') ?? 0), y = +(pane.getAttribute('ySplit') ?? 0); if (x || y) sheet.frozen = { type: x && y ? 'rangeBoth' : y ? 'rangeRow' : 'rangeColumn', range: { row_focus: y - 1, column_focus: x - 1 } } }
    if (/^(0|false)$/.test(all(ws, 'sheetView')[0]?.getAttribute('showGridLines') ?? '')) sheet.showGridLines = 0
    const color = st.color(all(kid(ws, 'sheetPr'), 'tabColor')[0]); if (color) sheet.color = color
    if (fmt?.getAttribute('defaultRowHeight')) sheet.defaultRowHeight = px(+fmt.getAttribute('defaultRowHeight')!)
    sheet.defaultColWidth = fmt?.getAttribute('defaultColWidth') ? colPx(+fmt.getAttribute('defaultColWidth')!) : 69
    // Danh sách ô công thức: thiếu nó thì trình soạn không tính lại công thức khi sửa ô khác
    sheet.calcChain = celldata.filter((x) => x.v?.f).map((x) => ({ r: x.r, c: x.c, id })) as Sheet['calcChain']
    sheet.row = Math.max(R + 20, 60); sheet.column = Math.max(C + 4, 26)
    return sheet
  })
  if (!sheets.length) throw 'bad'
  if (sheets.every((s) => !s.status || s.hide)) (sheets.find((s) => !s.hide) ?? sheets[0]).status = 1
  return { zip, sheets, paths, font: st.base }
}
function show(fa: string, v: number) { try { return update(fa, v) ?? v } catch { return v } }

type Cells = Map<string, { cell: Cell; r: number; c: number }>
function cellsOf(s: Sheet): Cells {
  const m: Cells = new Map(), add = (r: number, c: number, cell: Cell | null | undefined) => { if (cell && Object.keys(cell).length) m.set(r + '_' + c, { cell, r, c }) }
  if (s.data) s.data.forEach((row, r) => row?.forEach((x, c) => add(r, c, x))); else s.celldata?.forEach((x) => add(x.r, x.c, x.v))
  return m
}
const bordersOf = (s: Sheet) => { try { return getBorderInfoCompute({ config: s.config ?? {}, currentSheetId: s.id, luckysheetfile: [{ ...s, data: s.data ?? [] }] } as never, s.id) as Record<string, Record<string, Side>> } catch { return {} } }
const plain = (s: Sheet) => Object.fromEntries((s.config?.borderInfo ?? []).filter((b) => b.rangeType === 'cell').map((b) => [b.value.row_index + '_' + b.value.col_index, b.value])) as Record<string, Record<string, Side>>
const val = (c: Cell | undefined): string => { if (!c) return ''; const s = c.ct?.t === 'inlineStr' ? (c.ct.s as { v?: string }[] | undefined)?.map((x) => x.v ?? '').join('') : c.v; return s === undefined || s === null ? '' : String(s).replace(/\r\n?/g, '\n') }
const bad = (v: string) => /^#[A-Z/0!?]+[!?A]?$/.test(v)
const styleOf = (c: Cell | undefined, b: Record<string, Side> | undefined, size: number): Style => ({ ...(c && { bl: c.bl, it: c.it, un: c.un, cl: c.cl, ff: typeof c.ff === 'number' ? undefined : c.ff, fc: c.fc, bg: c.bg, ht: c.ht === undefined || c.ht === null ? undefined : +c.ht, vt: c.vt === undefined || c.vt === null ? undefined : +c.vt, tb: String(c.tb ?? ''), fa: c.ct?.fa && c.ct.fa !== 'General' ? c.ct.fa : undefined }), fs: +(c?.fs || size), border: b ? side(b) : '' })

/** Biểu đồ, danh sách chọn, định dạng theo điều kiện, ghi chú, tên vùng… đi theo dòng, cột vừa chèn hay xoá và theo tên trang mới */
function follow(zip: Zip, book: Document, list: { el: Element; path: string; id: string }[], moves: Move[], names: Map<string, string>) {
  if (!moves.length && ![...names].some(([id, n]) => list.find((x) => x.id === id)?.el.getAttribute('name') !== n)) return
  const title = (x: { el: Element }) => x.el.getAttribute('name') ?? ''
  const fix = (f: string, own: string) => { for (const m of moves) { const x = list.find((y) => y.id === m.id); if (x) f = moveRefs(f, own, title(x), m) } for (const x of list) { const to = names.get(x.id); if (to && to !== title(x)) f = renameRefs(f, title(x), to) } return f }
  const text = (e: Element, own: string) => { const f = e.textContent ?? '', n = fix(f, own); if (n !== f) { e.textContent = n; return true } return false }
  const linked = (path: string, type: string) => [...(xml(zip, relsPath(path))?.documentElement.children ?? [])].filter((r) => r.getAttribute('Type')?.endsWith('/' + type)).map((r) => resolve(path, r.getAttribute('Target') ?? '')).filter((p) => zip[p])
  for (const x of list) {
    const doc = xml(zip, x.path)!, mine = moves.filter((m) => m.id === x.id), area = (s: string) => mine.reduce((v, m) => (v ? moveSqref(v, m) : v), s)
    let hit = false
    const attr = (e: Element, n: string) => { const v = e.getAttribute(n); if (!v || !mine.length) return; const w = area(v); if (w === v) return; hit = true; if (w) e.setAttribute(n, w); else e.remove() }
    for (const e of [...all(doc, 'conditionalFormatting'), ...all(doc, 'dataValidation')]) attr(e, 'sqref')
    for (const e of all(doc, 'autoFilter')) attr(e, 'ref')
    for (const e of all(doc, 'sqref')) { const v = e.textContent ?? '', w = area(v); if (w !== v) { hit = true; if (w) e.textContent = w; else e.parentElement?.remove() } }
    for (const e of [...all(doc, 'formula'), ...all(doc, 'formula1'), ...all(doc, 'formula2'), ...all(kid(doc.documentElement, 'extLst'), 'f')]) hit = text(e, title(x)) || hit
    const dv = kid(doc.documentElement, 'dataValidations'); if (dv) { if (dv.children.length) dv.setAttribute('count', String(dv.children.length)); else dv.remove() }
    if (hit) put(zip, x.path, doc)
    if (!mine.length) continue
    for (const p of linked(x.path, 'table')) { const d = xml(zip, p)!; for (const e of [d.documentElement, ...all(d, 'autoFilter')]) { const w = area(e.getAttribute('ref') ?? ''); if (w) e.setAttribute('ref', w) } put(zip, p, d) }
    for (const p of linked(x.path, 'comments')) { const d = xml(zip, p)!; for (const e of all(d, 'comment')) { const w = area(e.getAttribute('ref') ?? ''); if (w) e.setAttribute('ref', w); else e.remove() } put(zip, p, d) }
    const slide = (a: Element | undefined, b: Element | undefined, type: Move['type']) => { for (const m of mine) if (m.type === type && a) { const s = moveSpan(+a.textContent!, +(b ?? a).textContent!, m) ?? [m.at, m.at + +(b ?? a).textContent! - +a.textContent!]; a.textContent = String(s[0]); if (b) b.textContent = String(Math.max(...s)) } }
    for (const p of linked(x.path, 'drawing')) { const d = xml(zip, p)!; for (const an of kids(d.documentElement)) for (const [tag, type] of [['row', 'row'], ['col', 'column']] as const) slide(kid(kid(an, 'from'), tag), kid(kid(an, 'to'), tag), type); put(zip, p, d) }
    for (const p of linked(x.path, 'vmlDrawing')) { try { const d = xml(zip, p)!; for (const c of all(d, 'ClientData')) { slide(kid(c, 'Row'), undefined, 'row'); slide(kid(c, 'Column'), undefined, 'column') } put(zip, p, d) } catch { /* tệp VML viết sai chuẩn XML: để nguyên */ } }
  }
  for (const d of all(book, 'definedName')) { text(d, ''); if (/#REF!/.test(d.textContent ?? '') && /^_xlnm\./.test(d.getAttribute('name') ?? '')) d.remove() }
  for (const p of Object.keys(zip)) if (/^xl\/charts\/chart[^/]*\.xml$/.test(p)) { const d = xml(zip, p)!; if (all(d, 'f').filter((e) => text(e, '')).length) put(zip, p, d) }
}

/** Ghi các thay đổi vào bản sao của tệp gốc. sheets: trạng thái hiện tại của trình soạn; moves: các lần chèn, xoá dòng cột theo thứ tự */
export function writeBook(from: Book, sheets: Sheet[], moves: Move[] = []): Uint8Array<ArrayBuffer> {
  const zip = { ...from.zip }, { book, rels, list } = parts(zip), st = new Styles(zip), root = book.documentElement, before = new Map(from.sheets.map((s) => [s.id!, s])), now = [...sheets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const old = new Map(list.map((x) => [x.id, x])), box = all(book, 'sheets')[0], index = new Map<number, number>()
  follow(zip, book, list, moves, new Map(now.map((s) => [s.id!, s.name])))
  let nextId = Math.max(0, ...list.map((x) => +x.id)) + 1
  now.forEach((s, i) => {
    let e = old.get(s.id!)
    if (!e) {
      let n = 1
      while (zip[`xl/worksheets/sheet${n}.xml`]) n++
      const path = `xl/worksheets/sheet${n}.xml`
      Object.assign(zip, pack({ [path]: BLANK['xl/worksheets/sheet1.xml'] })); declare(zip, { part: path, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml' })
      const el = make(box, 'sheet', { name: s.name, sheetId: nextId }); el.setAttributeNS(REL, 'r:id', rels.add('worksheet', `worksheets/sheet${n}.xml`))
      e = { el, path, id: String(nextId++) }
    } else index.set(list.indexOf(e), i)
    e.el.setAttribute('name', s.name)
    if (!!s.hide !== !!(before.get(s.id!)?.hide)) { if (s.hide) e.el.setAttribute('state', 'hidden'); else e.el.removeAttribute('state') }
    box.append(e.el)
    writeSheet(zip, e.path, before.get(s.id!), s, st, from.font.size)
  })
  const gone = list.filter((x) => !now.some((s) => s.id === x.id))
  for (const g of gone) { const id = g.el.getAttributeNS(REL, 'id'); g.el.remove(); rels.get(id)?.el.remove(); delete zip[g.path]; const ct = xml(zip, '[Content_Types].xml')!; kids(ct.documentElement).find((x) => x.getAttribute('PartName') === '/' + g.path)?.remove(); put(zip, '[Content_Types].xml', ct) }
  // Tên vùng và vùng in trỏ tới trang tính theo thứ tự: sửa theo thứ tự mới, bỏ tên của trang đã xoá
  for (const d of all(book, 'definedName')) { const i = d.getAttribute('localSheetId'); if (i === null) continue; const n = index.get(+i); if (n === undefined) d.remove(); else d.setAttribute('localSheetId', String(n)) }
  const names = kid(root, 'definedNames'); if (names && !names.children.length) names.remove()
  for (const v of all(book, 'workbookView')) { v.setAttribute('activeTab', String(Math.max(0, now.findIndex((s) => s.status === 1 && !s.hide)))); v.removeAttribute('firstSheet') }
  // Excel tự tính lại mọi công thức khi mở, nên không cần chuỗi tính cũ
  ensure(root, 'calcPr', BOOK_ORDER).setAttribute('fullCalcOnLoad', '1')
  const chain = [...rels.doc.documentElement.children].find((x) => x.getAttribute('Type')?.endsWith('/calcChain'))
  if (chain) { chain.remove(); delete zip['xl/calcChain.xml']; const ct = xml(zip, '[Content_Types].xml')!; kids(ct.documentElement).find((x) => x.getAttribute('PartName') === '/xl/calcChain.xml')?.remove(); put(zip, '[Content_Types].xml', ct) }
  if (!zip['xl/styles.xml']) { rels.add('styles', 'styles.xml'); declare(zip, { part: 'xl/styles.xml', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml' }) }
  rels.save(); st.save(); put(zip, 'xl/workbook.xml', book)
  return zipSync(zip, { level: 6 }) as Uint8Array<ArrayBuffer>
}

function writeSheet(zip: Zip, path: string, was: Sheet | undefined, s: Sheet, st: Styles, size: number) {
  const doc = xml(zip, path)!, ws = doc.documentElement, a = was ? cellsOf(was) : new Map() as Cells, b = cellsOf(s), ba = was ? plain(was) : {}, bb = bordersOf(s), data = ensure(ws, 'sheetData', ORDER)
  const rows = new Map<number, { el: Element; cells: Map<number, Element> }>(), dirty = new Set<number>(), masters = new Set<string>()
  let last = -1
  for (const el of kids(data, 'row')) {
    last = el.hasAttribute('r') ? +el.getAttribute('r')! - 1 : last + 1
    el.setAttribute('r', String(last + 1))
    let c = -1; const cells = new Map<number, Element>()
    for (const x of kids(el, 'c')) { c = at(x.getAttribute('r') ?? '')?.c ?? c + 1; x.setAttribute('r', addr(last, c)); cells.set(c, x) }
    rows.set(last, { el, cells })
  }
  const row = (r: number) => { let x = rows.get(r); if (!x) { x = { el: make(data, 'row', { r: r + 1 }), cells: new Map() }; rows.set(r, x); dirty.add(-1) } return x }
  const set = (r: number, c: number, cell: Cell | undefined, prev: Cell | undefined, sameStyle: boolean, sameValue: boolean) => {
    const line = row(r); let e = line.cells.get(c)
    if (!e) { if (!cell && !bb[r + '_' + c]) return; e = make(line.el, 'c', { r: addr(r, c) }); line.cells.set(c, e); dirty.add(r) }
    if (!sameStyle) { const id = st.id(styleOf(cell, bb[r + '_' + c], size), e.hasAttribute('s') ? +e.getAttribute('s')! : null); if (id) e.setAttribute('s', String(id)); else e.removeAttribute('s') }
    if (sameValue) return
    let v = val(cell)
    const f = cell?.f?.replace(/^=/, '')
    // Hàm mà trình soạn không tính được: giữ kết quả cũ, hoặc để trống cho Excel tự tính khi mở
    if (f && bad(v)) v = prev?.f === cell?.f ? val(prev) : ''
    for (const x of kids(e)) if (x.localName !== 'extLst') x.remove()
    e.removeAttribute('t'); e.removeAttribute('cm'); e.removeAttribute('vm')
    if (f) { const x = make(e, 'f'); x.textContent = f; e.append(x) }
    if (v === '') return
    const num = typeof cell?.v === 'number' || (/^[nd]$/.test(cell?.ct?.t ?? '') && isFinite(+v)), put = (tag: string, s: string) => { const x = make(e!, tag); x.textContent = s; e!.append(x); return x }
    if (num) put('v', v)
    else if (typeof cell?.v === 'boolean' || cell?.ct?.t === 'b') { e.setAttribute('t', 'b'); put('v', /^(true|1)$/i.test(v) ? '1' : '0') }
    else if (bad(v)) { e.setAttribute('t', 'e'); put('v', v) }
    else if (f) { e.setAttribute('t', 'str'); put('v', v) }
    else { e.setAttribute('t', 'inlineStr'); const is = make(e, 'is'), x = make(e, 't'); x.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve'); x.textContent = v; is.append(x); e.append(is) }
  }
  const changed: [number, number, Cell | undefined, Cell | undefined, boolean, boolean][] = []
  const keys = new Set([...a.keys(), ...b.keys(), ...Object.keys(ba), ...Object.keys(bb)])
  for (const k of keys) {
    const [r, c] = k.split('_').map(Number), x = a.get(k)?.cell, y = b.get(k)?.cell, vx = val(x), vy = val(y)
    const sameV = (x?.f ?? '') === (y?.f ?? '') && (vx === vy || (!!y?.f && bad(vy)) || (vx !== '' && vy !== '' && typeof x?.v === 'number' && Math.abs(+vx - +vy) <= Math.abs(+vx) * 1e-12))
    const sameS = key(styleOf(x, ba[k], size)) === key(styleOf(y, bb[k], size))
    if (!sameV || !sameS) { changed.push([r, c, y, x, sameS, sameV]); if (!sameV) { const si = kid(rows.get(r)?.cells.get(c), 'f')?.getAttribute('si'); if (si) masters.add(si) } }
  }
  // Một ô trong nhóm công thức dùng chung bị sửa: viết đủ công thức cho cả nhóm để các ô khác không hỏng
  if (masters.size) for (const [r, l] of rows) for (const [c, e] of l.cells) { const f = kid(e, 'f'); if (f && masters.has(f.getAttribute('si') ?? '')) { const full = a.get(r + '_' + c)?.cell.f; for (const n of ['t', 'si', 'ref']) f.removeAttribute(n); f.textContent = full?.replace(/^=/, '') ?? '' } }
  for (const x of changed) set(...x)
  // Cao, rộng, ẩn hiện
  const diff = <T,>(p: Record<string, T> | undefined, n: Record<string, T> | undefined) => [...new Set([...Object.keys(p ?? {}), ...Object.keys(n ?? {})])].filter((k) => p?.[k] !== n?.[k]).map(Number)
  for (const r of diff(was?.config?.rowlen, s.config?.rowlen)) { const h = s.config?.rowlen?.[r], e = row(r).el; if (h) { e.setAttribute('ht', String(pt(h))); if (s.config?.customHeight?.[r]) e.setAttribute('customHeight', '1') } else { e.removeAttribute('ht'); e.removeAttribute('customHeight') } }
  for (const r of diff(was?.config?.rowhidden, s.config?.rowhidden)) { const e = row(r).el; if (s.config?.rowhidden?.[r] !== undefined) e.setAttribute('hidden', '1'); else e.removeAttribute('hidden') }
  for (const r of dirty) if (r >= 0) { const l = rows.get(r)!; for (const [, e] of [...l.cells].sort((x, y) => x[0] - y[0])) l.el.append(e); l.el.removeAttribute('spans') }
  if (dirty.has(-1)) for (const [, l] of [...rows].sort((x, y) => x[0] - y[0])) data.append(l.el)
  if (changed.length || dirty.size) kid(ws, 'dimension')?.remove()
  const cw = diff(was?.config?.columnlen, s.config?.columnlen), ch = diff(was?.config?.colhidden, s.config?.colhidden)
  if (cw.length || ch.length) {
    const cols = ensure(ws, 'cols', ORDER), info = new Map<number, Element>()
    for (const c of kids(cols, 'col')) { for (let i = +c.getAttribute('min')! - 1; i < Math.min(+c.getAttribute('max')!, 200); i++) { const x = c.cloneNode() as Element; x.setAttribute('min', String(i + 1)); x.setAttribute('max', String(i + 1)); info.set(i, x) } if (+c.getAttribute('max')! > 200) { const x = c.cloneNode() as Element; x.setAttribute('min', String(Math.max(201, +c.getAttribute('min')!))); info.set(200, x) } c.remove() }
    const one = (i: number) => { let x = info.get(i); if (!x) { x = make(cols, 'col', { min: i + 1, max: i + 1, width: colW(s.defaultColWidth ?? 69) }); info.set(i, x) } return x }
    for (const i of cw) { const w = s.config?.columnlen?.[i]; if (w) { const x = one(i); x.setAttribute('width', String(colW(w))); x.setAttribute('customWidth', '1') } else info.get(i)?.setAttribute('width', String(colW(s.defaultColWidth ?? 69))) }
    for (const i of ch) { if (s.config?.colhidden?.[i] !== undefined) one(i).setAttribute('hidden', '1'); else info.get(i)?.removeAttribute('hidden') }
    cols.append(...[...info].sort((x, y) => x[0] - y[0]).map(([, e]) => e))
    if (!cols.children.length) cols.remove()
  }
  const refs = (x: Sheet | undefined) => Object.values(x?.config?.merge ?? {}).map((m) => addr(m.r, m.c) + ':' + addr(m.r + m.rs - 1, m.c + m.cs - 1)).sort()
  if (refs(was).join() !== refs(s).join()) { kid(ws, 'mergeCells')?.remove(); const l = refs(s); if (l.length) { const m = insert(ws, make(ws, 'mergeCells', { count: l.length }), ORDER); for (const ref of l) m.append(make(ws, 'mergeCell', { ref })) } }
  const links = (x: Sheet | undefined) => Object.entries(x?.hyperlink ?? {}).filter(([, h]) => h?.linkAddress)
  if (JSON.stringify(links(was)) !== JSON.stringify(links(s))) {
    kid(ws, 'hyperlinks')?.remove(); const l = links(s)
    if (l.length) { const rels = new Rels(zip, path), h = insert(ws, make(ws, 'hyperlinks'), ORDER); for (const [k, x] of l) { const [r, c] = k.split('_').map(Number), e = make(ws, 'hyperlink', { ref: addr(r, c) }); if (x.linkType === 'webpage') e.setAttributeNS(REL, 'r:id', rels.add('hyperlink', x.linkAddress, true)); else e.setAttribute('location', x.linkType === 'sheet' ? `'${x.linkAddress.replace(/'/g, "''")}'!A1` : x.linkAddress); h.append(e) } }
  }
  if (JSON.stringify(split(was)) !== JSON.stringify(split(s))) {
    const vs = ensure(ws, 'sheetViews', ORDER), v = kid(vs, 'sheetView') ?? vs.appendChild(make(vs, 'sheetView', { workbookViewId: 0 })), [x, y] = split(s)
    for (const e of kids(v)) if (/^(pane|selection)$/.test(e.localName)) e.remove()
    if (x || y) v.prepend(make(vs, 'pane', { ...(x && { xSplit: x }), ...(y && { ySplit: y }), topLeftCell: addr(y, x), activePane: x && y ? 'bottomRight' : y ? 'bottomLeft' : 'topRight', state: 'frozen' }))
  }
  if (hex(was?.color) !== hex(s.color)) { const p = ensure(ws, 'sheetPr', ORDER); kid(p, 'tabColor')?.remove(); if (hex(s.color)) p.prepend(make(p, 'tabColor', { rgb: 'FF' + hex(s.color) })) }
  if (s.filter_select && JSON.stringify(was?.filter_select) !== JSON.stringify(s.filter_select) && !kid(ws, 'tableParts')) { const f = s.filter_select; kid(ws, 'autoFilter')?.remove(); insert(ws, make(ws, 'autoFilter', { ref: addr(f.row[0], f.column[0]) + ':' + addr(f.row[1], f.column[1]) }), ORDER) }
  // Chỉ một trang tính được đánh dấu đang mở, nếu không Excel sẽ sửa nhiều trang cùng lúc
  for (const v of all(kid(ws, 'sheetViews'), 'sheetView')) if (s.status === 1) v.setAttribute('tabSelected', '1'); else v.removeAttribute('tabSelected')
  put(zip, path, doc)
}
const split = (s: Sheet | undefined): [number, number] => { const f = s?.frozen; if (!f) return [0, 0]; const x = (f.range?.column_focus ?? 0) + 1, y = (f.range?.row_focus ?? 0) + 1; return f.type === 'row' ? [0, 1] : f.type === 'column' ? [1, 0] : f.type === 'both' ? [1, 1] : f.type === 'rangeRow' ? [0, y] : f.type === 'rangeColumn' ? [x, 0] : [x, y] }

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
const BLANK: Record<string, string> = {
  '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
  '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml': `<workbook ${NS} xmlns:r="${REL}"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Trang 1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml': `<styleSheet ${NS}><fonts count="1"><font><sz val="11"/><name val="Arial"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  'xl/worksheets/sheet1.xml': `<worksheet ${NS} xmlns:r="${REL}"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetData/></worksheet>`,
}
/** Bảng tính mới, có thể đổ sẵn các dòng (dùng khi mở CSV) */
export function newBook(rows: string[][] = []): Uint8Array<ArrayBuffer> {
  const zip = pack(BLANK)
  if (rows.length) {
    const d = xml(zip, 'xl/worksheets/sheet1.xml')!, data = kid(d.documentElement, 'sheetData')!
    rows.forEach((row, r) => { const e = make(data, 'row', { r: r + 1 }); row.forEach((v, c) => { if (v === '') return; const x = make(e, 'c', { r: addr(r, c) }), num = /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v); if (num) { const n = make(x, 'v'); n.textContent = v; x.append(n) } else { x.setAttribute('t', 'inlineStr'); const is = make(x, 'is'), tt = make(x, 't'); tt.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve'); tt.textContent = v; is.append(tt); x.append(is) } e.append(x) }); data.append(e) })
    put(zip, 'xl/worksheets/sheet1.xml', d)
  }
  return zipSync(zip, { level: 6 }) as Uint8Array<ArrayBuffer>
}
