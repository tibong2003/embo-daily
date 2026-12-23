import type { JSONContent } from '@tiptap/core'
import { zipSync } from 'fflate'
import { all, declare, insert, kid, kids, pack, put, REL, Rels, unzip, xml, type Zip } from './ooxml'

/** Word ⇄ trình soạn văn bản. Mỗi đoạn nhớ đoạn gốc của nó (src): đoạn nào không đổi thì chép nguyên, đoạn đã sửa vẫn giữ kiểu, lề, giãn dòng cũ. */
export interface Doc { zip: Zip; content: JSONContent; from: Map<string, Element>; styles: WordStyles }
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', PART = 'word/document.xml'
const PPR = ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl', 'numPr', 'suppressLineNumbers', 'pBdr', 'shd', 'tabs', 'suppressAutoHyphens', 'kinsoku', 'wordWrap', 'overflowPunct', 'topLinePunct', 'autoSpaceDE', 'autoSpaceDN', 'bidi', 'adjustRightInd', 'snapToGrid', 'spacing', 'ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange']
const RPR = ['rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps', 'smallCaps', 'strike', 'dstrike', 'outline', 'shadow', 'emboss', 'imprint', 'noProof', 'snapToGrid', 'vanish', 'webHidden', 'color', 'spacing', 'w', 'kern', 'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath']
const TCPR = ['cnfStyle', 'tcW', 'gridSpan', 'hMerge', 'vMerge', 'tcBorders', 'shd', 'noWrap', 'tcMar', 'textDirection', 'tcFitText', 'vAlign', 'hideMark']
const HI: Record<string, string> = { yellow: '#FFFF00', green: '#00FF00', cyan: '#00FFFF', magenta: '#FF00FF', blue: '#0000FF', red: '#FF0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#C0C0C0', black: '#000000' }
const LOOSE = /^(bookmarkStart|bookmarkEnd|commentRangeStart|commentRangeEnd|permStart|permEnd)$/
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml' }

const w = (e: Element | null | undefined, name: string) => e?.getAttributeNS(W, name) ?? null
const wm = (p: Element, tag: string, attrs: Record<string, string | number> = {}) => { const e = p.ownerDocument.createElementNS(W, 'w:' + tag); for (const k in attrs) e.setAttributeNS(W, 'w:' + k, String(attrs[k])); return e }
const flag = (p: Element | undefined, tag: string) => { const e = kid(p, tag), v = w(e, 'val'); return e ? !/^(0|false|none|off)$/.test(v ?? '') : undefined }
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
const words = (e: Element) => (e.localName === 'del' ? '' : all(e, 't').map((x) => x.textContent).join(''))

interface Look { bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; color?: string; size?: number; font?: string; hi?: string; vert?: string; jc?: string }
export class WordStyles {
  doc: Document | null; private byId = new Map<string, Element>(); base: Look; normal = ''
  constructor(zip: Zip) {
    this.doc = xml(zip, 'word/styles.xml')
    for (const s of kids(this.doc?.documentElement, 'style')) { this.byId.set(w(s, 'styleId') ?? '', s); if (w(s, 'type') === 'paragraph' && /^(1|true)$/.test(w(s, 'default') ?? '')) this.normal = w(s, 'styleId') ?? '' }
    this.base = this.run(kid(all(this.doc, 'rPrDefault')[0], 'rPr'))
  }
  run(r: Element | undefined): Look {
    const o: Look = {}, c = w(kid(r, 'color'), 'val'), sz = w(kid(r, 'sz'), 'val'), f = kid(r, 'rFonts'), hi = w(kid(r, 'highlight'), 'val'), shd = w(kid(r, 'shd'), 'fill'), v = w(kid(r, 'vertAlign'), 'val')
    for (const [k, tag] of [['bold', 'b'], ['italic', 'i'], ['underline', 'u'], ['strike', 'strike']] as const) { const x = flag(r, tag); if (x !== undefined) o[k] = x }
    if (c) o.color = c === 'auto' ? '' : '#' + c.toUpperCase()
    if (sz) o.size = +sz / 2
    const name = w(f, 'ascii') ?? w(f, 'hAnsi'); if (name) o.font = name
    if (hi && HI[hi]) o.hi = HI[hi]; else if (shd && /^[0-9a-f]{6}$/i.test(shd)) o.hi = '#' + shd.toUpperCase()
    if (v === 'superscript' || v === 'subscript') o.vert = v
    return o
  }
  chain(id: string | null | undefined) { const out: Element[] = []; for (let s = this.byId.get(id ?? ''); s && out.length < 12; s = this.byId.get(w(kid(s, 'basedOn'), 'val') ?? '')) out.unshift(s); return out }
  look(id: string | null): Look { return this.chain(id ?? this.normal).reduce<Look>((o, s) => { const jc = w(kid(kid(s, 'pPr'), 'jc'), 'val'); return { ...o, ...this.run(kid(s, 'rPr')), ...(jc && { jc }) } }, { ...this.base }) }
  level(id: string | null) { for (const s of this.chain(id).reverse()) { const m = /^heading ([1-9])$/i.exec(w(kid(s, 'name'), 'val') ?? ''); if (m) return Math.min(+m[1], 6) } return 0 }
  num(id: string | null) { for (const s of this.chain(id).reverse()) { const n = kid(kid(s, 'pPr'), 'numPr'); if (n) return n } return undefined }
  /** Mã kiểu "Tiêu đề n" có sẵn trong tệp, chưa có thì thêm */
  heading(n: number, zip: Zip): string {
    for (const [id, s] of this.byId) if ((w(kid(s, 'name'), 'val') ?? '').toLowerCase() === 'heading ' + n) return id
    if (!this.doc) { this.doc = xml(pack(BLANK), 'word/styles.xml')!; new Rels(zip, PART).add('styles', 'styles.xml'); declare(zip, { part: 'word/styles.xml', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml' }); for (const s of kids(this.doc.documentElement, 'style')) this.byId.set(w(s, 'styleId')!, s); put(zip, 'word/styles.xml', this.doc); return this.heading(n, zip) }
    const root = this.doc.documentElement, s = wm(root, 'style', { type: 'paragraph', styleId: 'Heading' + n }), p = wm(root, 'pPr'), r = wm(root, 'rPr')
    p.append(wm(root, 'keepNext'), wm(root, 'spacing', { before: 240, after: 80 }), wm(root, 'outlineLvl', { val: n - 1 })); r.append(wm(root, 'b'), wm(root, 'sz', { val: [36, 30, 26, 24, 22, 22][n - 1] }))
    s.append(wm(root, 'name', { val: 'heading ' + n }), ...(this.normal ? [wm(root, 'basedOn', { val: this.normal }), wm(root, 'next', { val: this.normal })] : []), wm(root, 'qFormat'), p, r)
    root.append(s); this.byId.set('Heading' + n, s); put(zip, 'word/styles.xml', this.doc)
    return 'Heading' + n
  }
}

class Numbering {
  doc: Document | null; private bullets: string | null = null
  constructor(private zip: Zip) { this.doc = xml(zip, 'word/numbering.xml') }
  kind(id: string | null, lvl: number): 'bulletList' | 'orderedList' | null {
    const root = this.doc?.documentElement, n = kids(root, 'num').find((x) => w(x, 'numId') === id)
    if (!n || id === '0') return null
    const a = kids(root, 'abstractNum').find((x) => w(x, 'abstractNumId') === w(kid(n, 'abstractNumId'), 'val')), l = kids(a, 'lvl').find((x) => w(x, 'ilvl') === String(lvl)) ?? kids(a, 'lvl')[0]
    return /^(bullet|none)$/.test(w(kid(l, 'numFmt'), 'val') ?? 'bullet') ? 'bulletList' : 'orderedList'
  }
  create(kind: string) {
    if (kind === 'bulletList' && this.bullets) return this.bullets
    if (!this.doc) { this.doc = new DOMParser().parseFromString(`<w:numbering xmlns:w="${W}"/>`, 'application/xml'); new Rels(this.zip, PART).add('numbering', 'numbering.xml'); declare(this.zip, { part: 'word/numbering.xml', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml' }) }
    const root = this.doc.documentElement, max = (tag: string, a: string) => String(Math.max(0, ...kids(root, tag).map((x) => +(w(x, a) ?? 0))) + 1), aid = max('abstractNum', 'abstractNumId'), id = max('num', 'numId'), ab = wm(root, 'abstractNum', { abstractNumId: aid })
    ab.append(wm(root, 'multiLevelType', { val: 'hybridMultilevel' }))
    for (let i = 0; i < 9; i++) {
      const l = wm(root, 'lvl', { ilvl: i }), p = wm(root, 'pPr'); p.append(wm(root, 'ind', { left: 720 * (i + 1), hanging: 360 }))
      l.append(wm(root, 'start', { val: 1 }), wm(root, 'numFmt', { val: kind === 'bulletList' ? 'bullet' : ['decimal', 'lowerLetter', 'lowerRoman'][i % 3] }), wm(root, 'lvlText', { val: kind === 'bulletList' ? ['•', '◦', '▪'][i % 3] : `%${i + 1}.` }), wm(root, 'lvlJc', { val: 'left' }), p); ab.append(l)
    }
    insert(root, ab, ['numPicBullet', 'abstractNum', 'num', 'numIdMacAtCleanup'])
    const n = wm(root, 'num', { numId: id }); n.append(wm(root, 'abstractNumId', { val: aid })); insert(root, n, ['numPicBullet', 'abstractNum', 'num', 'numIdMacAtCleanup'])
    put(this.zip, 'word/numbering.xml', this.doc)
    if (kind === 'bulletList') this.bullets = id
    return id
  }
}

const css = (l: Look) => [l.bold && 'font-weight:700', l.italic && 'font-style:italic', l.underline && 'text-decoration:underline', l.color && 'color:' + l.color, l.size && `font-size:${l.size}pt`, l.font && `font-family:"${l.font.replace(/["\\;<>]/g, '')}",sans-serif`].filter(Boolean).join(';')
const JC: Record<string, string> = { center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify', left: 'left', start: 'left' }

export function readDoc(buf: Uint8Array): Doc {
  const zip = unzip(buf), doc = xml(zip, PART), body = kid(doc?.documentElement, 'body')
  if (!doc || !body || doc.documentElement.namespaceURI !== W) throw 'bad'
  const styles = new WordStyles(zip), num = new Numbering(zip), rels = new Rels(zip, PART), from = new Map<string, Element>(), tag = Math.random().toString(36).slice(2, 8) + '-'
  let n = 0, depth = 0
  const mark = (e: Element) => { const id = tag + n++; from.set(id, e); return id }

  const inline = (p: Element, style: Look, link: string | null): JSONContent[] => {
    const out: JSONContent[] = []
    let field: Element[] | null = null, level = 0
    const keep = (els: Element[], label: string) => { const box = p.ownerDocument.createElementNS(W, 'w:keep'); box.append(...els.map((x) => x.cloneNode(true))); out.push({ type: 'keep', attrs: { src: mark(box), label } }) }
    for (const x of kids(p)) {
      const begins = all(x, 'fldChar').filter((c) => w(c, 'fldCharType') === 'begin').length, ends = all(x, 'fldChar').filter((c) => w(c, 'fldCharType') === 'end').length
      if (field || begins) { (field ??= []).push(x); level += begins - ends; if (level <= 0) { let on = 0; keep(field, field.map((e) => { let s = ''; for (const c of all(e, '*')) { if (c.localName === 'fldChar') on += w(c, 'fldCharType') === 'separate' ? 1 : w(c, 'fldCharType') === 'end' && on ? -1 : 0; else if (c.localName === 't' && on) s += c.textContent } return s }).join('')); field = null; level = 0 } continue }
      if (x.localName === 'pPr' || x.localName === 'proofErr' || LOOSE.test(x.localName)) continue
      if (x.localName === 'hyperlink') { const r = rels.get(x.getAttributeNS(REL, 'id')), a = w(x, 'anchor'); out.push(...inline(x, style, r ? r.target + (a ? '#' + a : '') : a ? '#' + a : null)); continue }
      if (x.localName !== 'r') { keep([x], words(x)); continue }
      const pr = kid(x, 'rPr'), own = styles.run(pr), rs = w(kid(pr, 'rStyle'), 'val'), l = { ...(rs ? styles.chain(rs).reduce<Look>((o, s) => ({ ...o, ...styles.run(kid(s, 'rPr')) }), {}) : {}), ...own }
      const marks: NonNullable<JSONContent['marks']> = [], ts: Record<string, string> = {}
      if (pr) marks.push({ type: 'run', attrs: { src: mark(pr) } })
      if (l.bold && !style.bold) marks.push({ type: 'bold' }); if (l.italic && !style.italic) marks.push({ type: 'italic' }); if (l.underline && !link) marks.push({ type: 'underline' }); if (l.strike) marks.push({ type: 'strike' })
      if (l.color && !(link && rs)) ts.color = l.color; if (l.size && l.size !== style.size) ts.fontSize = l.size + 'pt'; if (l.font && l.font !== style.font) ts.fontFamily = l.font
      if (Object.keys(ts).length) marks.push({ type: 'textStyle', attrs: ts })
      if (l.hi) marks.push({ type: 'highlight', attrs: { color: l.hi } }); if (l.vert) marks.push({ type: l.vert }); if (link) marks.push({ type: 'link', attrs: { href: link } })
      let s = ''
      const flush = () => { if (s) out.push({ type: 'text', text: s, marks }); s = '' }
      if (kid(x, 'commentReference')) continue
      for (const c of kids(x)) {
        const one = () => { const r = x.cloneNode() as Element; if (pr) r.append(pr.cloneNode(true)); r.append(c.cloneNode(true)); return r }
        if (c.localName === 'rPr' || c.localName === 'lastRenderedPageBreak') continue
        if (c.localName === 't') s += c.textContent
        else if (c.localName === 'tab') s += '\t'
        else if (c.localName === 'noBreakHyphen') s += '‑'
        else if (c.localName === 'br' && !/^(page|column)$/.test(w(c, 'type') ?? '')) { flush(); out.push({ type: 'hardBreak' }) }
        else {
          flush()
          const path = rels.path(all(c, 'blip')[0]?.getAttributeNS(REL, 'embed') ?? all(c, 'imagedata')[0]?.getAttributeNS(REL, 'id') ?? null), mime = MIME[path?.split('.').pop()?.toLowerCase() ?? ''], ext = all(c, 'extent')[0]
          if (path && mime && zip[path] && !all(c, 'txbxContent').length) { const box = p.ownerDocument.createElementNS(W, 'w:keep'); box.append(one()); out.push({ type: 'image', attrs: { src: `data:${mime};base64,${b64(zip[path])}`, alt: all(c, 'docPr')[0]?.getAttribute('descr') ?? '', keep: mark(box), width: ext ? Math.round(+ext.getAttribute('cx')! / 9525) : null } }) }
          else keep([one()], c.localName === 'br' ? '↵' : words(c) || '◻')
        }
      }
      flush()
    }
    if (field) keep(field, field.map(words).join(''))
    return out
  }
  const blocks = (box: Element): JSONContent[] => {
    const out: JSONContent[] = [], stack: { kind: string; node: JSONContent }[] = []
    for (const x of kids(box)) {
      if (x.localName === 'sectPr' || x.localName === 'tcPr' || LOOSE.test(x.localName)) continue
      const was = depth
      depth += all(x, 'fldChar').reduce((s, c) => s + (w(c, 'fldCharType') === 'begin' ? 1 : w(c, 'fldCharType') === 'end' ? -1 : 0), 0)
      if (x.localName === 'p' && !was && depth <= 0) {
        const pr = kid(x, 'pPr'), sid = w(kid(pr, 'pStyle'), 'val'), look = styles.look(sid), level = styles.level(sid), own = w(kid(pr, 'jc'), 'val'), align = JC[own ?? look.jc ?? ''] ?? null
        const np = kid(pr, 'numPr') ?? (level ? undefined : styles.num(sid)), id = w(kid(np, 'numId'), 'val') ?? w(kid(styles.num(sid), 'numId'), 'val'), lvl = +(w(kid(np, 'ilvl'), 'val') ?? 0), kind = np ? num.kind(id, lvl) : null
        const node: JSONContent = { type: level ? 'heading' : 'paragraph', attrs: { ...(level && { level }), src: mark(x), look: level + '|' + css(look), textAlign: align === 'left' ? null : align }, content: inline(x, look, null) }
        if (!node.content!.length) delete node.content
        if (!kind || level) { stack.length = 0; out.push(node); continue }
        while (stack.length > lvl + 1) stack.pop()
        if (stack.length === lvl + 1 && stack[lvl].kind !== kind + id) stack.pop()
        while (stack.length < lvl + 1) {
          const list: JSONContent = { type: kind, content: [] }, up = stack[stack.length - 1]
          if (up) { const items = up.node.content!; if (!items.length) items.push({ type: 'listItem', content: [{ type: 'paragraph' }] }); items[items.length - 1].content!.push(list) } else out.push(list)
          stack.push({ kind: kind + id, node: list })
          // Danh sách bắt đầu ngay ở cấp sâu: hiện luôn ở cấp 1, khi lưu vẫn giữ cấp gốc
          if (!up && lvl > 0) break
        }
        stack[stack.length - 1].node.content!.push({ type: 'listItem', content: [node] })
        continue
      }
      stack.length = 0
      if (x.localName === 'tbl') { const t = table(x); if (t) { out.push(t); continue } }
      out.push({ type: 'keepBlock', attrs: { src: mark(x), label: (x.localName === 'p' ? [x] : all(x, 'p')).map(words).filter((s) => s.trim()).join('\n') } })
      if (depth < 0) depth = 0
    }
    return out
  }
  const table = (t: Element): JSONContent | null => {
    const grid = kids(kid(t, 'tblGrid'), 'gridCol').map((g) => Math.round(+(w(g, 'w') ?? 0) / 15)), open = new Map<number, JSONContent>(), rows: JSONContent[] = []
    for (const r of kids(t)) {
      if (r.localName !== 'tr') { if (/^(tblPr|tblGrid)$/.test(r.localName) || LOOSE.test(r.localName)) continue; return null }
      let c = +(w(all(kid(r, 'trPr'), 'gridBefore')[0], 'val') ?? 0); if (c) return null
      const cells: JSONContent[] = []
      for (const x of kids(r)) {
        if (x.localName !== 'tc') { if (/^(trPr|tblPrEx)$/.test(x.localName) || LOOSE.test(x.localName)) continue; return null }
        const pr = kid(x, 'tcPr'), span = +(w(kid(pr, 'gridSpan'), 'val') ?? 1), vm = kid(pr, 'vMerge'), up = open.get(c)
        if (vm && w(vm, 'val') !== 'restart' && up) { up.attrs!.rowspan++; c += span; continue }
        const cw = grid.slice(c, c + span), fill = w(kid(pr, 'shd'), 'fill'), body = blocks(x), node: JSONContent = { type: 'tableCell', attrs: { colspan: span, rowspan: 1, colwidth: cw.length === span && cw.every(Boolean) ? cw : null, src: mark(x), fill: fill && /^[0-9a-f]{6}$/i.test(fill) ? '#' + fill : null }, content: body.length ? body : [{ type: 'paragraph' }] }
        if (vm) open.set(c, node); else open.delete(c)
        cells.push(node); c += span
      }
      // Dòng chỉ gồm ô gộp từ trên xuống: trình soạn không vẽ được, giữ nguyên cả bảng
      if (!cells.length) return null
      rows.push({ type: 'tableRow', attrs: { src: mark(r) }, content: cells })
    }
    return rows.length ? { type: 'table', attrs: { src: mark(t) }, content: rows } : null
  }
  const content = blocks(body)
  return { zip, content: { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] }, from, styles }
}

/** Ghi nhớ nội dung lúc mới mở để biết đoạn nào đã bị sửa */
export type Seen = Map<string, string>
type Ctx = { kind: string; level: number } | null
const sig = (n: JSONContent, c: Ctx) => JSON.stringify([n, c?.kind, c?.level])
export function remember(root: JSONContent): Seen {
  const seen: Seen = new Map()
  const go = (n: JSONContent, c: Ctx) => { if (n.attrs?.src && n.type !== 'image' && n.type !== 'keep') seen.set(n.attrs.src, sig(n, c)); if (n.type !== 'paragraph' && n.type !== 'heading') for (const x of n.content ?? []) go(x, /List$/.test(n.type!) ? { kind: n.type!, level: c ? c.level + 1 : 0 } : /^(table|doc)/.test(n.type!) ? null : c) }
  go(root, null)
  return seen
}

export function writeDoc(d: Doc, root: JSONContent, seen: Seen): Uint8Array<ArrayBuffer> {
  const zip = { ...d.zip }, doc = xml(zip, PART)!, body = kid(doc.documentElement, 'body')!, styles = new WordStyles(zip), num = new Numbering(zip), used = new Set<string>(), sect = kids(body, 'sectPr').pop()
  let pic = 9000
  const orig = (id: string | null | undefined) => (id ? d.from.get(id) : undefined), copy = (e: Element) => doc.importNode(e, true) as Element
  const loose = (e: Element) => { const out: Element[] = []; const go = (x: Element) => { for (const k of kids(x)) if (LOOSE.test(k.localName) || (k.localName === 'r' && kid(k, 'commentReference'))) out.push(copy(k)); else if (/^(hyperlink|ins)$/.test(k.localName)) go(k) }; go(e); return out }

  const runs = (p: Element, list: JSONContent[] | undefined) => {
    let link: Element | null = null, href = ''
    for (const n of list ?? []) {
      const m = Object.fromEntries((n.marks ?? []).map((x) => [x.type, x.attrs ?? {}])) as Record<string, Record<string, string>>, to = m.link?.href ?? ''
      if (to !== href) { href = to; link = null; if (to) { link = wm(p, 'hyperlink'); if (to.startsWith('#')) link.setAttributeNS(W, 'w:anchor', to.slice(1)); else link.setAttributeNS(REL, 'r:id', new Rels(zip, PART).add('hyperlink', to, true)); p.append(link) } }
      const into = link ?? p
      if (n.type === 'keep' || (n.type === 'image' && orig(n.attrs?.keep))) { const e = orig(n.type === 'keep' ? n.attrs?.src : n.attrs?.keep); if (e) into.append(...kids(e).map(copy)); else if (n.attrs?.label) into.append(run(p, m, n.attrs.label)); continue }
      if (n.type === 'image') { const r = image(p, n.attrs?.src ?? '', n.attrs?.width); if (r) into.append(r); continue }
      if (n.type === 'hardBreak') { const r = wm(p, 'r'); r.append(wm(p, 'br')); into.append(r); continue }
      if (n.type === 'text' && n.text) into.append(run(p, m, n.text))
    }
  }
  const run = (p: Element, m: Record<string, Record<string, string>>, s: string) => {
    const r = wm(p, 'r'), was = orig(m.run?.src), pr = was ? copy(was) : wm(p, 'rPr'), rs = w(kid(pr, 'rStyle'), 'val'), inh = rs ? styles.chain(rs).reduce<Look>((o, x) => ({ ...o, ...styles.run(kid(x, 'rPr')) }), {}) : {}, had = { ...inh, ...styles.run(was) }, ts = m.textStyle ?? {}
    const set = (tag: string, attrs: Record<string, string | number> | null) => { kid(pr, tag)?.remove(); if (attrs) insert(pr, wm(p, tag, attrs), RPR) }
    const toggle = (tag: string, on: boolean, before: boolean | undefined, val = '') => { if (on !== !!before) set(tag, on ? (val ? { val } : {}) : before && (inh as Record<string, unknown>)[({ b: 'bold', i: 'italic', u: 'underline', strike: 'strike' } as Record<string, string>)[tag]] ? { val: tag === 'u' ? 'none' : '0' } : null) }
    // Chữ đậm sẵn do kiểu đoạn (tiêu đề) không có dấu "đậm" trong trình soạn, nên chỉ gỡ khi chính đoạn chữ đó từng đậm
    const shown = JSON.parse(was ? (marks.get(m.run!.src) ?? '{}') : '{}') as Record<string, unknown>
    toggle('b', !!m.bold, was ? !!shown.bold : false); toggle('i', !!m.italic, was ? !!shown.italic : false); toggle('strike', !!m.strike, had.strike)
    if (!m.link || m.underline) toggle('u', !!m.underline, was ? !!shown.underline : false, 'single')
    const now = { color: ts.color ? hexOf(ts.color) : '', size: ts.fontSize ? parseFloat(ts.fontSize) * (/px$/.test(ts.fontSize) ? 0.75 : 1) : 0, font: ts.fontFamily?.replace(/["']/g, '') ?? '', hi: m.highlight?.color ? hexOf(m.highlight.color) : '' }, old = (shown.ts ?? {}) as Record<string, string>
    if (now.color !== (old.color ? hexOf(old.color) : '')) set('color', now.color ? { val: now.color } : null)
    if (now.size !== (old.fontSize ? parseFloat(old.fontSize) : 0)) { set('sz', now.size ? { val: Math.round(now.size * 2) } : null); set('szCs', now.size ? { val: Math.round(now.size * 2) } : null) }
    if (now.font !== (old.fontFamily ?? '')) set('rFonts', now.font ? { ascii: now.font, hAnsi: now.font, cs: now.font } : null)
    if (now.hi !== (shown.hi ? hexOf(String(shown.hi)) : '')) { set('highlight', null); set('shd', now.hi ? { val: 'clear', color: 'auto', fill: now.hi } : null) }
    const v = m.superscript ? 'superscript' : m.subscript ? 'subscript' : ''; if (v !== (had.vert ?? '')) set('vertAlign', v ? { val: v } : null)
    if (m.link && !was) { set('color', { val: '0563C1' }); set('u', { val: 'single' }) }
    if (pr.children.length) r.append(pr)
    s.split('\t').forEach((x, i) => { if (i) r.append(wm(p, 'tab')); if (x) { const t = wm(p, 't'); t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve'); t.textContent = x; r.append(t) } })
    return r
  }
  // Dấu định dạng của từng đoạn chữ lúc mới mở, tra theo rPr gốc
  const marks = new Map<string, string>()
  { const go = (n: JSONContent) => { const m = Object.fromEntries((n.marks ?? []).map((x) => [x.type, x.attrs ?? true])) as Record<string, any>; if (m.run) marks.set(m.run.src, JSON.stringify({ bold: !!m.bold, italic: !!m.italic, underline: !!m.underline, ts: m.textStyle, hi: m.highlight?.color })); n.content?.forEach(go) }; go(d.content) }
  const image = (p: Element, src: string, width?: number | null) => {
    const m = /^data:image\/(png|jpe?g|gif);base64,(.+)$/.exec(src)
    if (!m) return null
    const ext = m[1] === 'jpg' ? 'jpeg' : m[1], bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)); let n = 1
    while (zip[`word/media/embo${n}.${ext}`]) n++
    zip[`word/media/embo${n}.${ext}`] = bytes; declare(zip, { ext, type: 'image/' + ext })
    const [w0, h0] = sizeOf(bytes, ext), wide = Math.min(width || w0, 600), id = new Rels(zip, PART).add('image', `media/embo${n}.${ext}`), cx = Math.round(wide * 9525), cy = Math.round((wide * h0) / w0 * 9525), k = ++pic
    const f = new DOMParser().parseFromString(`<w:r xmlns:w="${W}" xmlns:r="${REL}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${k}" name="Ảnh ${k}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${k}" name="Ảnh ${k}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`, 'application/xml')
    return p.ownerDocument.importNode(f.documentElement, true) as Element
  }
  const para = (n: JSONContent, c: Ctx & { id?: string } | null, first: boolean): Element => {
    const id = n.attrs?.src as string | undefined, e = orig(id), again = !!id && used.has(id)
    if (id) used.add(id)
    if (e && !again && first && seen.get(id!) === sig(n, c && { kind: c.kind, level: c.level })) return copy(e)
    const p = wm(body, 'p'), pr = kid(e, 'pPr') ? copy(kid(e, 'pPr')!) : wm(p, 'pPr'), sid = w(kid(pr, 'pStyle'), 'val'), look = styles.look(sid), was = e ? (styles.level(sid) || 0) : 0, level = n.type === 'heading' ? +n.attrs!.level : 0
    const set = (tag: string, attrs: Record<string, string | number> | null) => { kid(pr, tag)?.remove(); if (attrs) insert(pr, wm(p, tag, attrs), PPR) }
    if (again) kid(pr, 'sectPr')?.remove()
    if (level !== was) set('pStyle', level ? { val: styles.heading(level, zip) } : null)
    const align = n.attrs?.textAlign ?? null, had = JC[w(kid(pr, 'jc'), 'val') ?? look.jc ?? ''] ?? null
    if (align !== (had === 'left' ? null : had)) set('jc', { val: align === 'justify' ? 'both' : align ?? 'left' })
    const np = kid(pr, 'numPr') ?? (level ? undefined : styles.num(w(kid(pr, 'pStyle'), 'val'))), nid = w(kid(np, 'numId'), 'val'), nl = +(w(kid(np, 'ilvl'), 'val') ?? 0)
    if (c && first) {
      const mine = np && num.kind(nid, nl) === c.kind
      if (mine) c.id ??= nid!
      c.id ??= num.create(c.kind)
      if (!mine || nid !== c.id || (nl !== c.level && c.level > 0)) { kid(pr, 'numPr')?.remove(); const x = wm(p, 'numPr'); x.append(wm(p, 'ilvl', { val: Math.min(c.level, 8) }), wm(p, 'numId', { val: c.id })); insert(pr, x, PPR); if (!mine) kid(pr, 'ind')?.remove() }
    } else if (!level && np) { kid(pr, 'numPr')?.remove(); if (styles.num(w(kid(pr, 'pStyle'), 'val'))) { const x = wm(p, 'numPr'); x.append(wm(p, 'numId', { val: 0 })); insert(pr, x, PPR) } if (c) set('ind', { left: 720 * (c.level + 1) }) } else if (c) set('ind', { left: 720 * (c.level + 1) })
    if (pr.children.length) p.append(pr)
    if (e && !again) p.append(...loose(e))
    runs(p, n.content)
    return p
  }
  const block = (n: JSONContent, c: (Ctx & { id?: string }) | null, first = true): Element[] => {
    if (n.type === 'paragraph' || n.type === 'heading') return [para(n, c, first)]
    if (n.type === 'bulletList' || n.type === 'orderedList') { const list = { kind: n.type, level: c ? c.level + 1 : 0 } as { kind: string; level: number; id?: string }; list.id = firstNum(n, list.kind); return (n.content ?? []).flatMap((item) => (item.content ?? []).flatMap((x, i) => block(x, list, i === 0))) }
    if (n.type === 'table') return [table(n)]
    if (n.type === 'keepBlock') { const e = orig(n.attrs?.src); return e ? [copy(e)] : [] }
    if (n.type === 'horizontalRule') { const p = wm(body, 'p'), pr = wm(p, 'pPr'), b = wm(p, 'pBdr'); b.append(wm(p, 'bottom', { val: 'single', sz: 6, space: 1, color: 'auto' })); pr.append(b); p.append(pr); return [p] }
    return (n.content ?? []).flatMap((x) => block(x, c))
  }
  /** Danh sách đang có thì viết tiếp bằng đúng kiểu đánh số của nó */
  const firstNum = (n: JSONContent, kind: string) => { for (const item of n.content ?? []) { const pr = kid(orig(item.content?.[0]?.attrs?.src), 'pPr'), np = kid(pr, 'numPr') ?? styles.num(w(kid(pr, 'pStyle'), 'val')), id = w(kid(np, 'numId'), 'val'); if (id && num.kind(id, +(w(kid(np, 'ilvl'), 'val') ?? 0)) === kind) return id } return undefined }
  const table = (n: JSONContent): Element => {
    const id = n.attrs?.src, e = orig(id)
    if (e && !used.has(id) && seen.get(id) === sig(n, null)) { used.add(id); return copy(e) }
    if (id) used.add(id)
    const t = wm(body, 'tbl'), rows = n.content ?? [], cols = Math.max(1, ...rows.slice(0, 1).map((r) => (r.content ?? []).reduce((s, c) => s + (c.attrs?.colspan ?? 1), 0))), grid = kid(e, 'tblGrid')
    if (kid(e, 'tblPr')) t.append(copy(kid(e, 'tblPr')!)); else { const pr = wm(t, 'tblPr'), b = wm(t, 'tblBorders'); for (const s of ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']) b.append(wm(t, s, { val: 'single', sz: 4, space: 0, color: 'auto' })); pr.append(wm(t, 'tblW', { w: 0, type: 'auto' }), b); t.append(pr) }
    const wide: number[] = (rows[0]?.content ?? []).flatMap((c) => (c.attrs?.colwidth as number[] | null) ?? Array(c.attrs?.colspan ?? 1).fill(0)), keepGrid = grid && kids(grid, 'gridCol').length === cols
    if (keepGrid) t.append(copy(grid)); else { const g = wm(t, 'tblGrid'); for (let i = 0; i < cols; i++) g.append(wm(t, 'gridCol', { w: Math.round((wide[i] || 624 / cols) * 15) })); t.append(g) }
    const open: { left: number; span: number }[] = []
    for (const r of rows) {
      const tr = wm(t, 'tr'), rp = kid(orig(r.attrs?.src), 'trPr'); if (rp) tr.append(copy(rp))
      let c = 0
      const below = () => { while (open[c]?.left) { const o = open[c], x = wm(t, 'tc'), pr = wm(t, 'tcPr'); if (o.span > 1) pr.append(wm(t, 'gridSpan', { val: o.span })); pr.append(wm(t, 'vMerge')); x.append(pr, wm(t, 'p')); tr.append(x); o.left--; c += o.span } }
      for (const cell of r.content ?? []) {
        below()
        const x = wm(t, 'tc'), src = orig(cell.attrs?.src), pr = kid(src, 'tcPr') ? copy(kid(src, 'tcPr')!) : wm(t, 'tcPr'), span = cell.attrs?.colspan ?? 1, down = cell.attrs?.rowspan ?? 1, set = (tag: string, attrs: Record<string, string | number> | null) => { kid(pr, tag)?.remove(); if (attrs) insert(pr, wm(t, tag, attrs), TCPR) }
        set('gridSpan', span > 1 ? { val: span } : null); set('vMerge', down > 1 ? { val: 'restart' } : null); if (!keepGrid) set('tcW', { w: 0, type: 'auto' })
        if (pr.children.length) x.append(pr)
        const inner = (cell.content ?? []).flatMap((y) => block(y, null)); x.append(...inner); if (inner[inner.length - 1]?.localName !== 'p') x.append(wm(t, 'p'))
        open[c] = { left: down - 1, span }; tr.append(x); c += span
      }
      below()
      t.append(tr)
    }
    return t
  }
  const out = (root.content ?? []).flatMap((n) => block(n, null))
  for (const x of kids(body)) if (x !== sect) x.remove()
  for (const x of out) body.insertBefore(x, sect ?? null)
  put(zip, PART, doc)
  return zipSync(zip, { level: 6 }) as Uint8Array<ArrayBuffer>
}
function hexOf(c: string) { const m = /^rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/.exec(c); return m ? m.slice(1, 4).map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase() : c.replace('#', '').toUpperCase() }
/** Kích thước ảnh theo điểm ảnh, đọc từ phần đầu tệp */
function sizeOf(b: Uint8Array, ext: string): [number, number] {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength)
  try {
    if (ext === 'png') return [d.getUint32(16), d.getUint32(20)]
    if (ext === 'gif') return [d.getUint16(6, true), d.getUint16(8, true)]
    for (let i = 2; i < b.length - 9; i += 2 + d.getUint16(i + 2)) if (b[i] === 0xff && b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return [d.getUint16(i + 7), d.getUint16(i + 5)]
  } catch { /* ảnh lạ: dùng khổ mặc định */ }
  return [480, 320]
}

const BLANK: Record<string, string> = {
  '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
  '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
  'word/_rels/document.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
  'word/document.xml': `<w:document xmlns:w="${W}" xmlns:r="${REL}"><w:body><w:p/><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  'word/styles.xml': `<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${[36, 30, 26].map((s, i) => `<w:style w:type="paragraph" w:styleId="Heading${i + 1}"><w:name w:val="heading ${i + 1}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${i}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${s}"/></w:rPr></w:style>`).join('')}</w:styles>`,
}
export const newDoc = () => zipSync(pack(BLANK), { level: 6 }) as Uint8Array<ArrayBuffer>
