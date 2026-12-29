export const DOC = 'application/vnd.google-apps.document', SHEET = 'application/vnd.google-apps.spreadsheet'
/** Chỉ Google Docs và Sheets (hoặc một trong hai), không lấy tệp trong thùng rác; q là phần tên người dùng gõ */
export const driveQuery = (q: string, only?: string) => (only ? `mimeType='${only}'` : `(mimeType='${DOC}' or mimeType='${SHEET}')`) + ' and trashed=false' + q.trim().split(/\s+/).filter(Boolean).slice(0, 8).map((w) => ` and name contains '${w.replace(/[\\']/g, '\\$&')}'`).join('')
/** Gmail coi a.b@gmail.com, ab@gmail.com và ab+x@gmail.com là một */
const plain = (s: string) => { const [a, d = ''] = s.trim().toLowerCase().split('@'); return /^(gmail|googlemail)\.com$/.test(d) ? a.replace(/\+.*$/, '').replace(/\./g, '') + '@gmail.com' : a + '@' + d }
export const sameEmail = (a: string, b: string) => plain(a) === plain(b)

/** Trang Google Docs xuất ra → trang chỉ để đọc: bỏ mọi thứ chạy được, chữ vừa màn hình điện thoại, link mở thẻ mới */
export function docPage(html: string): string {
  const d = new DOMParser().parseFromString(html, 'text/html')
  d.querySelectorAll('script, iframe, object, embed, form, link, base, meta').forEach((e) => e.remove())
  for (const a of d.querySelectorAll('a[href]')) {
    const h = a.getAttribute('href')!
    if (h.startsWith('#')) a.setAttribute('target', '_self')
    else if (/^(https?:|mailto:)/i.test(h)) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer') } else a.removeAttribute('href')
  }
  const css = d.createElement('style')
  css.textContent = 'html{background:#fff;color-scheme:light}body{box-sizing:border-box;max-width:816px!important;margin:0 auto!important;padding:28px clamp(16px,7vw,72px) 64px!important;overflow-wrap:anywhere}img{max-width:100%!important;height:auto!important}span:has(>img){max-width:100%!important;height:auto!important}table{display:block;max-width:100%;overflow-x:auto}td,th{min-width:64px;overflow-wrap:break-word}'
  d.head.append(css)
  return '<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">' + d.documentElement.outerHTML
}
