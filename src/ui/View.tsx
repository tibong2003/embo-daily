import { ArrowLeft, ExternalLink, Search } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react'
import { opened, useAll } from '../data/actions'
import { readFile, touchFile } from '../data/files'
import { store } from '../data/session'
import { parseCsv } from '../lib/csv'
import { t } from '../lib/i18n'
import { isWeb, previewUrl } from '../lib/sheets'
import { fold } from '../lib/text'
import type { Sheet } from '../lib/xlsx'
import { go, useRoute } from './state'

type Body = { grid: Sheet[] } | { html: string } | { error: string } | null

/** Xem tài liệu ngay trong app: Google qua khung nhúng, Excel, Word, CSV đọc trên máy. Không tạo việc nào. */
export function View() {
  const { q } = useRoute(), doc = q.get('doc'), file = q.get('file')
  return doc ? <GoogleView key={doc} id={doc} /> : <FileView key={file} id={file ?? ''} />
}
const Frame = ({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) => (
  <div className="viewer">
    <div className="mb-3 flex items-center gap-2"><button className="icon -ml-2" aria-label={t('Quay lại')} onClick={() => go('/sheets')}><ArrowLeft size={22} /></button><h1 className="min-w-0 flex-1 truncate text-lg font-extrabold">{title}</h1>{right}</div>
    {children}
  </div>
)

function GoogleView({ id }: { id: string }) {
  const s = useAll('sheet').find((x) => x.id === id), src = s && isWeb(s.url) ? previewUrl(s.url) : null
  if (!s || !src) return <Frame title={s?.name ?? ''}><p className="py-8 text-center text-mut">{t('Không còn tài liệu này.')}</p></Frame>
  return (
    <Frame title={s.name} right={<a className="btn flex-none px-3! text-sm!" href={s.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />{t('Mở bằng Google')}</a>}>
      <p className="mb-2 text-sm text-mut">{t('Khung trống hoặc đòi đăng nhập? Bấm Mở bằng Google.')}</p>
      <iframe className="min-h-0 w-full flex-1 rounded-xl border border-line bg-white" title={s.name} src={src} allow="fullscreen" />
    </Frame>
  )
}

function FileView({ id }: { id: string }) {
  const [name, setName] = useState(''), [body, setBody] = useState<Body>(null)
  useEffect(() => {
    let on = true
    const set = (b: Body) => { if (on) setBody(b) }
    ;(async () => {
      const f = await readFile(store().name, id)
      if (!f) return set({ error: t('Không còn tài liệu này.') })
      if (on) setName(f.meta.name)
      touchFile(store().name, id).catch(() => {})
      set(await parse(f.meta.name, f.buf))
    })().catch((e) => { console.warn(e); set({ error: e === 'old' ? t('Tệp này là Excel đời cũ (.xls) hoặc có mật khẩu. Hãy mở bằng Excel, lưu lại dạng .xlsx không mật khẩu rồi thử lại.') : e === 'big' ? t('Tệp quá lớn để xem ở đây.') : t('Không đọc được tệp này. Tệp có thể bị hỏng, có mật khẩu hoặc thuộc đời cũ (.doc, .xls).') }) })
    return () => { on = false }
  }, [id])
  return (
    <Frame title={name}>
      {!body ? <p className="py-8 text-center text-mut" role="status">{t('Đang mở…')}</p>
        : 'error' in body ? <p className="py-8 text-center" role="alert">{body.error}</p>
        : 'html' in body ? <iframe className="min-h-0 w-full flex-1 rounded-xl border border-line bg-white" title={name} sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={body.html} />
        : <Grid sheets={body.grid} />}
    </Frame>
  )
}
async function parse(name: string, buf: ArrayBuffer): Promise<Body> {
  if (/\.docx$/i.test(name)) {
    const { convertToHtml } = await import('mammoth')
    const { value } = await convertToHtml({ arrayBuffer: buf })
    // Khung sandbox không cho chạy mã nào có trong tệp
    return { html: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><base target="_blank"><style>body{font:16px/1.6 system-ui,sans-serif;color:#17211b;background:#fff;max-width:760px;margin:0 auto;padding:20px 16px 48px;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{border-collapse:collapse;display:block;overflow-x:auto}td,th{border:1px solid #cfd8d2;padding:6px 10px;vertical-align:top;min-width:64px}h1,h2,h3{line-height:1.25}a{color:#1e5b3e}</style>${value}` }
  }
  const u8 = new Uint8Array(buf)
  if (/\.xls[xm]?$/i.test(name) || (u8[0] === 0x50 && u8[1] === 0x4b)) return { grid: (await import('../lib/xlsx')).parseXlsx(u8, true) }
  return { grid: [{ name: '', rows: parseCsv(new TextDecoder().decode(u8)) }] }
}

const col = (i: number): string => (i > 25 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
function Grid({ sheets }: { sheets: Sheet[] }) {
  const [tab, setTab] = useState(0), [q, setQ] = useState(''), [n, setN] = useState(200), dq = useDeferredValue(q), s = sheets[tab]
  const w = useMemo(() => (s?.rows ?? []).reduce((m, r) => { let i = r.length; while (i > m && !r[i - 1]?.trim()) i--; return Math.max(m, i) }, 0), [s])
  const rows = useMemo(() => { const words = fold(dq).split(/\s+/).filter(Boolean), all = (s?.rows ?? []).map((r, i) => ({ r, n: s.at?.[i] ?? i + 1 })); return words.length ? all.filter(({ r }) => { const h = fold(r.join(' ')); return words.every((x) => h.includes(x)) }) : all }, [s, dq])
  if (!s || !w) return <p className="py-8 text-center text-mut">{t('Tệp này không có chữ hay số nào.')}</p>
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {sheets.length > 1 && <select className="field w-auto! max-w-full flex-none font-semibold" aria-label={t('Trang tính')} value={tab} onChange={(e) => { setTab(+e.target.value); setN(200) }}>{sheets.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select>}
        <label className="relative min-w-48 flex-1"><Search size={18} className="absolute left-3 top-3.5 text-mut" /><input type="search" className="field pl-10!" aria-label={t('Tìm trong bảng')} placeholder={t('Tìm trong bảng')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      <div className="grid-view" tabIndex={0} role="region" aria-label={s.name || t('Bảng')} key={tab}>
        <table><thead><tr><th />{Array.from({ length: w }, (_, i) => <th key={i}>{col(i)}</th>)}</tr></thead>
          <tbody>{rows.slice(0, n).map(({ r, n: at }) => <tr key={at}><th>{at}</th>{Array.from({ length: w }, (_, i) => { const v = r[i] ?? ''; return <td key={i} className={/^-?[\d.,]+%?$/.test(v) ? 'text-right' : ''}>{isWeb(v) ? <a className="text-leaf underline" href={v} target="_blank" rel="noopener noreferrer">{v}</a> : v}</td> })}</tr>)}</tbody></table>
        {!rows.length && <p className="p-6 text-center text-mut">{t('Không có dòng nào khớp.')}</p>}
        {rows.length > n && <button className="btn m-3" onClick={() => setN(n + 500)}>{t('Hiện thêm {n} dòng', { n: Math.min(500, rows.length - n) })}</button>}
      </div>
      <p className="mt-2 text-xs text-mut">{t('Bản xem nhanh: có chữ và số, không có màu, ảnh và biểu đồ.')}</p>
    </>
  )
}

/** Safari và Firefox chặn đăng nhập Google trong khung nhúng nên mở thẳng bằng Google; trình duyệt nhân Chromium thì xem trong app. */
export const canEmbed = 'userAgentData' in navigator && !/iPad|iPhone|iPod/.test(navigator.userAgent)
export function openDoc(s: { id: string; url: string }) {
  opened(s.id)
  if (canEmbed && previewUrl(s.url)) go('/view?doc=' + s.id); else window.open(s.url, '_blank', 'noopener')
}
