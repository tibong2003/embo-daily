import { ArrowLeft, Download, ExternalLink, History, Search } from 'lucide-react'
import { Component, lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { opened, useAll } from '../data/actions'
import { putFile, readFile, renameFile, saveFile, saving, touchFile } from '../data/files'
import { connected, DriveError, driveFile, exportFile, type DriveFile } from '../data/google'
import { store } from '../data/session'
import { t } from '../lib/i18n'
import { DOC, docPage, SHEET } from '../lib/drive'
import { docType, embedUrl, fileId, isWeb } from '../lib/sheets'
import { fold } from '../lib/text'
import type { Doc } from '../lib/worddoc'
import type { Book } from '../lib/workbook'
import type { Sheet } from '../lib/xlsx'
import { Ask, linkOf, SETUP } from './Drive'
import { go, say, useRoute } from './state'

type Body = { book: Book } | { doc: Doc } | { grid: Sheet[] } | { error: string } | null
const SheetEditor = lazy(() => import('./SheetEditor')), DocEditor = lazy(() => import('./DocEditor'))
const TOUCH = matchMedia('(pointer: coarse)').matches
/** Bảng lớn hơn mức này thì chỉ xem, sửa trên trình duyệt sẽ giật */
const MAX_CELLS = 120e3

/** Mở và sửa tài liệu ngay trong app: Google chỉ xem, Excel và Word trên máy thì sửa được. Không tạo việc nào. */
export function View() {
  const { q } = useRoute(), doc = q.get('doc'), file = q.get('file'), g = q.get('g')
  return g ? <DriveView key={g} id={g} back={'/view?g=' + encodeURIComponent(g)} /> : doc ? <GoogleView key={doc} id={doc} /> : <FileView key={file} id={file ?? ''} />
}
const Frame = ({ title, sub, right, rename, children }: { title: string; sub?: string; right?: ReactNode; rename?: (name: string) => void; children: ReactNode }) => {
  useEffect(() => {
    const v = window.visualViewport, root = document.documentElement.style
    if (!v) return
    const on = () => { if (v.scale > 1.05) return; if (innerHeight - v.height > 120) root.setProperty('--vh', v.height + 'px'); else root.removeProperty('--vh') }
    v.addEventListener('resize', on)
    return () => { v.removeEventListener('resize', on); root.removeProperty('--vh') }
  }, [])
  return (
  <div className="viewer">
    <div className="mb-2 flex items-center gap-2"><button className="icon -ml-2" aria-label={t('Quay lại')} onClick={() => go('/sheets')}><ArrowLeft size={22} /></button>
      <div className="min-w-0 flex-1">{rename && title ? <input className="bare w-full truncate rounded-lg bg-transparent text-lg font-extrabold" aria-label={t('Tên tệp')} defaultValue={title} key={title} maxLength={180} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== title) rename(v); else e.target.value = title }} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()} /> : <h1 className="truncate text-lg font-extrabold">{title}</h1>}
        {sub && <p className="truncate text-xs text-mut" role="status">{sub}</p>}</div>{right}</div>
    {children}
  </div>
  )
}

function GoogleView({ id }: { id: string }) {
  const s = useAll('sheet').find((x) => x.id === id), src = s && isWeb(s.url) ? embedUrl(s.url) : null
  if (!s || !src) return <Frame title={s?.name ?? ''}><p className="py-8 text-center text-mut">{t('Không còn tài liệu này.')}</p></Frame>
  if (inDrive(s.url)) return <DriveView id={fileId(s.url)!} back={'/view?doc=' + id} saved={s} />
  return (
    <Frame title={s.name} sub={t('Chỉ xem. Khung trống hoặc đòi đăng nhập? Bấm Mở bằng Google.')} right={<Out url={s.url} />}>
      <iframe className="min-h-0 w-full flex-1 rounded-xl border border-line bg-white" title={s.name} src={src} allow="fullscreen" />
    </Frame>
  )
}

const Out = ({ url }: { url: string }) => <a className="btn flex-none px-3! text-sm!" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />{t('Mở bằng Google')}</a>
/** Nội dung lấy thẳng từ Google bằng quyền chỉ đọc nên xem được cả trên iPhone, iPad. Không lưu lại trên máy. */
function DriveView({ id, back, saved }: { id: string; back: string; saved?: { name: string; url: string } }) {
  const [f, setF] = useState<DriveFile | null>(null), [body, setBody] = useState<Body | { html: string }>(null), [err, setErr] = useState<DriveError | null>(null), [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    setBody(null); setErr(null)
    ;(async () => {
      try {
        const x = await driveFile(id, back)
        if (!live) return
        setF(x)
        if (x.mimeType !== DOC && x.mimeType !== SHEET) throw new DriveError('gone')
        const r = await exportFile(id, x.mimeType === DOC ? 'text/html' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        const b = x.mimeType === DOC ? { html: docPage(await r.text()) } : await parse('x.xlsx', await r.arrayBuffer())
        if (live) setBody(b)
      } catch (e) { console.warn(e); if (live) setErr(e instanceof DriveError ? e : new DriveError(e === 'big' ? 'big' : 'net')) }
    })()
    return () => { live = false }
  }, [id, n])
  const url = saved?.url ?? (f ? linkOf(f) : null), name = f?.name ?? saved?.name ?? ''
  return (
    <Frame title={name} sub={body ? 'html' in body ? t('Chỉ xem') : t('Chỉ xem. Biểu đồ và ảnh không hiện ở đây, bấm Mở bằng Google để xem.') : ''} right={url && <Out url={url} />}>
      {err && err.why !== 'moving' ? ['need', 'denied', 'other'].includes(err.why) ? <Ask e={err} back={back} />
        : <div className="py-8 text-center" role="alert"><p>{err.why === 'gone' ? t('Tài khoản đang kết nối không mở được tệp này. Tệp có thể đã bị xoá hoặc thuộc tài khoản khác.') : err.why === 'big' ? t('Tệp quá lớn để xem ở đây. Hãy bấm Mở bằng Google.') : err.why === 'setup' ? t(SETUP) : t('Chưa tải được tệp từ Google. Hãy kiểm tra mạng.')}</p>{err.why === 'net' && <button className="btn mx-auto mt-3" onClick={() => setN(n + 1)}>{t('Thử lại')}</button>}</div>
        : !body ? <p className="py-8 text-center text-mut" role="status">{t('Đang mở…')}</p>
        : 'html' in body ? <iframe className="min-h-0 w-full flex-1 rounded-xl border border-line bg-white" title={name} srcDoc={body.html} sandbox="allow-popups allow-popups-to-escape-sandbox" />
        : <Suspense fallback={<p className="py-8 text-center text-mut" role="status">{t('Đang mở…')}</p>}>{'book' in body ? <Guard retry={() => setN(n + 1)}><SheetEditor book={body.book} /></Guard> : 'grid' in body ? <Grid sheets={body.grid} view /> : null}</Suspense>}
    </Frame>
  )
}

const ext = (name: string) => /\.(xlsx|xlsm|docx)$/i.exec(name)?.[0] ?? ''
function FileView({ id }: { id: string }) {
  const at = store().name, [name, setName] = useState(''), [body, setBody] = useState<Body>(null), [state, setState] = useState<'' | 'wait' | 'saved' | 'fail'>(''), [edited, setEdited] = useState(false), [round, setRound] = useState(0)
  const make = useRef<(() => Uint8Array<ArrayBuffer>) | null>(null), timer = useRef(0), going = useRef<Promise<void>>(Promise.resolve())
  const load = async () => {
    try {
      const f = await readFile(at, id)
      if (!f) return setBody({ error: t('Không còn tài liệu này.') })
      setName(f.meta.name); setEdited(!!f.orig); touchFile(at, id).catch(() => {})
      setBody(await parse(f.meta.name, f.buf)); setRound((n) => n + 1)
    } catch (e) { console.warn(e); setBody({ error: e === 'old' ? t('Tệp này là Excel đời cũ (.xls) hoặc có mật khẩu. Hãy mở bằng Excel, lưu lại dạng .xlsx không mật khẩu rồi thử lại.') : e === 'big' ? t('Tệp quá lớn để mở ở đây.') : t('Không đọc được tệp này. Tệp có thể bị hỏng, có mật khẩu hoặc thuộc đời cũ (.doc, .xls).') }) }
  }
  /** Ghi các thay đổi đang chờ xuống máy; lần ghi trước xong mới tới lần sau */
  const flush = () => {
    clearTimeout(timer.current)
    going.current = going.current.then(async () => {
      const f = make.current
      if (!f) return
      make.current = null
      try { const u = f(); await saveFile(at, id, u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); if (!make.current) setState('saved'); setEdited(true) }
      catch (e) { console.error(e); make.current ??= f; setState('fail') }
    })
    saving(going.current)
    return going.current
  }
  const change = (f: () => Uint8Array<ArrayBuffer>) => { make.current = f; setState('wait'); clearTimeout(timer.current); timer.current = window.setTimeout(flush, 1200) }
  useEffect(() => {
    load()
    const hide = () => { if (document.visibilityState === 'hidden') flush() }, leave = (e: BeforeUnloadEvent) => { if (make.current) { flush(); e.preventDefault() } }
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', flush); addEventListener('beforeunload', leave)
    return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', flush); removeEventListener('beforeunload', leave); flush() }
  }, [id])
  const download = async () => {
    await flush()
    const f = await readFile(at, id)
    if (!f) return
    const file = new File([f.buf], f.meta.name, { type: /docx$/i.test(f.meta.name) ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    // iPhone, iPad: bảng chia sẻ cho phép lưu vào Tệp hoặc gửi qua Zalo, Mail
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }) } catch (e) { if ((e as Error).name === 'AbortError') return } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = f.meta.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  const restore = async () => {
    await flush()
    const f = await readFile(at, id)
    if (!f?.orig) return
    await putFile(at, f.meta, f.orig); setState(''); await load()
    say(t('Đã trở về bản gốc'), async () => { await putFile(at, f.meta, f.buf, f.orig); await load() })
  }
  const reopen = () => { flush().then(load) }
  const can = body && ('book' in body || 'doc' in body)
  return (
    <Frame title={name.slice(0, name.length - ext(name).length)} rename={(v) => { const n = v + ext(name); renameFile(at, id, n); setName(n) }}
      sub={state === 'wait' ? t('Đang lưu…') : state === 'fail' ? t('Chưa lưu được, hãy tải tệp về để khỏi mất.') : state === 'saved' ? t('Đã lưu trên máy này') : can ? TOUCH && 'book' in body ? t('Chạm hai lần vào ô để sửa') : t('Sửa thẳng ở đây, tự lưu trên máy này') : ''}
      right={body && !('error' in body) && <>{edited && <button className="btn flex-none px-3! text-sm!" onClick={restore}><History size={16} /><span className="max-sm:sr-only">{t('Về bản gốc')}</span></button>}<button className="btn flex-none px-3! text-sm!" onClick={download}><Download size={16} /><span className="max-sm:sr-only">{t('Tải về')}</span></button></>}>
      <Suspense fallback={<p className="py-8 text-center text-mut" role="status">{t('Đang mở…')}</p>}>
        {!body ? <p className="py-8 text-center text-mut" role="status">{t('Đang mở…')}</p>
          : 'error' in body ? <p className="py-8 text-center" role="alert">{body.error}</p>
          : 'book' in body ? <Guard key={round} retry={reopen}><SheetEditor book={body.book} change={change} /></Guard>
          : 'doc' in body ? <Guard key={round} retry={reopen}><DocEditor doc={body.doc} change={change} /></Guard>
          : <Grid sheets={body.grid} />}
      </Suspense>
    </Frame>
  )
}
/** Trình soạn gặp lỗi: giữ phần đã lưu và cho mở lại, không để cả app trắng trang */
class Guard extends Component<{ children: ReactNode; retry: () => void }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() { return this.state.bad ? <div className="py-8 text-center" role="alert"><p>{t('Trình soạn vừa gặp lỗi. Phần đã sửa trước đó vẫn được lưu.')}</p><button className="btn mx-auto mt-3" onClick={this.props.retry}>{t('Mở lại tệp')}</button></div> : this.props.children }
}
async function parse(name: string, buf: ArrayBuffer): Promise<Body> {
  const u8 = new Uint8Array(buf)
  // Tải luôn trình soạn ở đây: mất mạng thì báo lỗi rõ ràng thay vì trắng trang
  if (/\.docx$/i.test(name)) { const [lib] = await Promise.all([import('../lib/worddoc'), import('./DocEditor')]); return { doc: lib.readDoc(u8) } }
  try {
    const [lib] = await Promise.all([import('../lib/workbook'), import('./SheetEditor')]), book = lib.readBook(u8)
    if (book.sheets.reduce((n, s) => n + (s.celldata?.length ?? 0), 0) <= MAX_CELLS) return { book }
  } catch (e) { if (e !== 'view' && e !== 'big') throw e }
  return { grid: (await import('../lib/xlsx')).parseXlsx(u8, true) }
}

const col = (i: number): string => (i > 25 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
function Grid({ sheets, view }: { sheets: Sheet[]; view?: boolean }) {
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
      <p className="mt-2 text-xs text-mut">{view ? t('Bảng này quá lớn nên chỉ hiện chữ và số.') : t('Bảng này quá lớn hoặc quá cũ nên chỉ xem được chữ và số, chưa sửa được ở đây.')}</p>
    </>
  )
}

/** Đã kết nối Google thì Docs, Sheets lấy qua quyền chỉ đọc, trình duyệt nào cũng xem được. */
const inDrive = (url: string) => connected() && docType(url) !== 'other' && !!fileId(url)
/** Chưa kết nối: Safari và Firefox chặn đăng nhập Google trong khung nhúng nên mở thẳng bằng Google; trình duyệt nhân Chromium thì xem trong khung. */
const canEmbed = 'userAgentData' in navigator && !/iPad|iPhone|iPod/.test(navigator.userAgent)
export const canView = (url: string) => inDrive(url) || (canEmbed && !!embedUrl(url))
export function openDoc(s: { id: string; url: string }) {
  opened(s.id)
  if (canView(s.url)) go('/view?doc=' + s.id); else window.open(s.url, '_blank', 'noopener')
}
