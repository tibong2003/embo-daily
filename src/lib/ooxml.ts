import { strFromU8, strToU8, unzipSync } from 'fflate'

/** Đọc và sửa tệp Office (.xlsx, .docx) tại chỗ: chỉ đụng vào phần đã thay đổi, phần còn lại của tệp giữ nguyên từng byte. */
export type Zip = Record<string, Uint8Array>
export const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const MAX = 120e6

export function unzip(buf: Uint8Array): Zip {
  if (buf[0] === 0xd0 && buf[1] === 0xcf) throw 'old'
  let size = 0
  try { return unzipSync(buf, { filter: (f) => { if ((size += f.originalSize) > MAX) throw 'big'; return !f.name.endsWith('/') } }) } catch (e) { throw e === 'big' ? e : 'bad' }
}
export function xml(zip: Zip, path: string): Document | null {
  const f = zip[path]
  if (!f) return null
  const d = new DOMParser().parseFromString(strFromU8(f), 'application/xml')
  if (d.getElementsByTagName('parsererror').length) throw 'bad'
  return d
}
export const put = (zip: Zip, path: string, d: Document) => { zip[path] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + new XMLSerializer().serializeToString(d).replace(/^<\?xml[^>]*\?>\s*/, '')) }
export const all = (n: Document | Element | null | undefined, tag: string) => (n ? [...n.getElementsByTagNameNS('*', tag)] : [])
export const kids = (n: Element | null | undefined, tag?: string) => (n ? [...n.children].filter((x) => !tag || x.localName === tag) : [])
export const kid = (n: Element | null | undefined, tag: string) => kids(n, tag)[0] as Element | undefined
/** Tạo thẻ cùng không gian tên với thẻ cha */
export function make(parent: Element, tag: string, attrs: Record<string, string | number> = {}) {
  const e = parent.ownerDocument.createElementNS(parent.namespaceURI, (parent.prefix ? parent.prefix + ':' : '') + tag)
  for (const k in attrs) e.setAttribute(k, String(attrs[k]))
  return e
}
/** Chèn thẻ con vào đúng thứ tự mà chuẩn Office đòi hỏi, nếu không Excel và Word báo tệp hỏng */
export function insert(parent: Element, e: Element, order: string[]) {
  const i = order.indexOf(e.localName), next = [...parent.children].find((x) => { const j = order.indexOf(x.localName); return j < 0 ? false : j > i })
  parent.insertBefore(e, next ?? null)
  return e
}
export function ensure(parent: Element, tag: string, order: string[]) { return kid(parent, tag) ?? insert(parent, make(parent, tag), order) }

const dir = (p: string) => p.slice(0, p.lastIndexOf('/') + 1)
export const relsPath = (part: string) => dir(part) + '_rels/' + part.slice(part.lastIndexOf('/') + 1) + '.rels'
export const resolve = (part: string, target: string) => {
  if (target.startsWith('/')) return target.slice(1)
  const out: string[] = []
  for (const s of (dir(part) + target).split('/')) if (s === '..') out.pop(); else if (s !== '.') out.push(s)
  return out.join('/')
}
/** Các mối nối (ảnh, link, trang tính) của một phần trong tệp */
export class Rels {
  doc: Document
  constructor(private zip: Zip, private part: string) {
    this.doc = xml(zip, relsPath(part)) ?? new DOMParser().parseFromString('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>', 'application/xml')
  }
  get(id: string | null) { const r = [...this.doc.documentElement.children].find((x) => x.getAttribute('Id') === id); return r ? { target: r.getAttribute('Target') ?? '', external: r.getAttribute('TargetMode') === 'External', el: r } : null }
  path(id: string | null) { const r = this.get(id); return r && !r.external ? resolve(this.part, r.target) : null }
  add(type: string, target: string, external = false) {
    const same = external && [...this.doc.documentElement.children].find((x) => x.getAttribute('Target') === target && x.getAttribute('Type') === REL + '/' + type)
    if (same) return same.getAttribute('Id')!
    let n = 1
    while (this.get('rIdE' + n)) n++
    this.doc.documentElement.append(make(this.doc.documentElement, 'Relationship', { Id: 'rIdE' + n, Type: REL + '/' + type, Target: target, ...(external && { TargetMode: 'External' }) }))
    this.save()
    return 'rIdE' + n
  }
  save() { put(this.zip, relsPath(this.part), this.doc) }
}
/** Khai báo loại nội dung cho phần mới thêm vào tệp */
export function declare(zip: Zip, what: { part: string; type: string } | { ext: string; type: string }) {
  const d = xml(zip, '[Content_Types].xml')!, root = d.documentElement
  if ('part' in what) { if (!kids(root).some((x) => x.getAttribute('PartName') === '/' + what.part)) root.append(make(root, 'Override', { PartName: '/' + what.part, ContentType: what.type })) }
  else if (!kids(root).some((x) => x.localName === 'Default' && x.getAttribute('Extension')?.toLowerCase() === what.ext)) root.prepend(make(root, 'Default', { Extension: what.ext, ContentType: what.type }))
  put(zip, '[Content_Types].xml', d)
}
export const pack = (parts: Record<string, string>): Zip => Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + v)]))
