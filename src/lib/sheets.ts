import { fold } from './text'
import type { SheetDoc } from '../data/types'

export const isWeb = (s: unknown): s is string => typeof s === 'string' && /^https?:\/\/[^\s/]+\.[^\s/]+/i.test(s)
/** Chuẩn hoá link người dùng dán; null nếu không phải địa chỉ web. */
export function cleanLink(s: string): string | null {
  s = s.trim()
  if (/^[\w-]+(\.[\w-]+)+\//.test(s)) s = 'https://' + s
  try { return isWeb(s) ? (new URL(s), s) : null } catch { return null }
}
export const fileId = (url: string) => /(?:spreadsheets|document|presentation|file)\/(?:u\/\d+\/)?d\/([\w-]{20,})/.exec(url)?.[1] ?? null
/** Cùng một tệp dù link có đuôi khác nhau (#gid=…, /edit, /view) */
export const sameFile = (a: string, b: string) => a === b || (fileId(a) !== null && fileId(a) === fileId(b))
/** Ghim lên đầu, rồi tới mở gần đây nhất */
export const sortSheets = (a: SheetDoc[]) => [...a].sort((x, y) => +!!y.pinned - +!!x.pinned || ((y.openedAt ?? y.createdAt) > (x.openedAt ?? x.createdAt) ? 1 : -1))
export const findSheets = (a: SheetDoc[], q: string, projectName: (id: string | null) => string) => {
  const words = fold(q).split(/\s+/).filter(Boolean)
  return a.filter((s) => { const h = fold(s.name + ' ' + projectName(s.projectId)); return words.every((w) => h.includes(w)) })
}
/** Tìm mọi tệp trong Drive của người dùng, kể cả tệp chưa thêm vào app; không cần quyền gì */
export const driveSearch = (q: string) => 'https://drive.google.com/drive/search?q=' + encodeURIComponent(q.trim())
/** Trình soạn của Google nhúng trong app: ai có quyền sửa thì sửa được ngay, ai không có thì xem. null nếu link không phải tệp Google */
export function embedUrl(url: string) {
  const m = /^https:\/\/(?:docs|drive)\.google\.com\/(?:a\/[^/]+\/)?(spreadsheets|document|presentation|file)\/(u\/\d+\/)?d\/([\w-]{20,})/.exec(url)
  if (!m) return null
  const key = /[?&](resourcekey=[\w-]+)/.exec(url)?.[1]
  return `https://${m[1] === 'file' ? 'drive' : 'docs'}.google.com/${m[1]}/${m[2] ?? ''}d/${m[3]}/${m[1] === 'file' ? 'preview' : 'edit'}${key ? '?' + key : ''}${/#gid=\d+/.exec(url)?.[0] ?? ''}`
}
export const docType = (url: string) => (/google\.com\/(?:.*\/)?spreadsheets\//.test(url) ? 'sheet' : /google\.com\/(?:.*\/)?document\//.test(url) ? 'doc' : 'other')
