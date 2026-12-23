/** Bỏ dấu và viết thường, giữ nguyên độ dài chuỗi NFC để vị trí ký tự khớp với bản gốc. */
export function fold(s: string) {
  let out = ''
  for (const ch of s.normalize('NFC')) {
    if (ch.length > 1) { out += ch; continue }
    const b = ch.normalize('NFD')[0].toLowerCase()
    out += b === 'đ' ? 'd' : b.length === 1 ? b : ch
  }
  return out
}
export const slug = (s: string) => fold(s).replace(/[^a-z0-9]+/g, '')
export const safeUrl = (s: string | null | undefined) => {
  if (!s) return null
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s)
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.href : null
  } catch { return null }
}
