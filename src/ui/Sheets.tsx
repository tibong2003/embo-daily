import { File as FileIcon, Files, FileText, FolderOpen, Pencil, Pin, Plus, Search, Table2, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { addSheets, opened, remove, saveSheet, useLive, useProjectMap, useProjects } from '../data/actions'
import { dropFile, listFiles, putFile, readFile, type FileMeta } from '../data/files'
import { connected, hasGoogle } from '../data/google'
import { hasServer, store } from '../data/session'
import type { SheetDoc } from '../data/types'
import { parseCsv } from '../lib/csv'
import { dm, toDay } from '../lib/dates'
import { t } from '../lib/i18n'
import { cleanLink, docType, driveSearch, findSheets, isWeb, sortSheets } from '../lib/sheets'
import { Empty, Modal, ProjectChip } from './bits'
import { fold } from '../lib/text'
import { go, say, sheet } from './state'
import { DriveFiles, Kind } from './Drive'
import { canView, openDoc } from './View'

const DocIcon = ({ url, size }: { url: string; size: number }) => { const k = docType(url), I = k === 'sheet' ? Table2 : k === 'doc' ? FileText : FileIcon; return <I size={size} className="flex-none text-leaf" /> }
/** Nhấp thường xem trong app nếu trình duyệt cho phép; ⌘/Ctrl hoặc nút giữa vẫn mở thẻ mới như link thường */
const click = (s: SheetDoc) => (e: MouseEvent) => { if (canView(s.url) && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); openDoc(s) } else opened(s.id) }
/** Danh sách Drive gắn với tài khoản đăng nhập nên bản không có máy chủ thì không có */
const drive = hasGoogle && hasServer
const MAX_FILE = 50e6
/** Có tệp Google ở đầu trang thì phần khác gập lại; đang tìm thì mở ra để thấy kết quả */
const Fold = ({ title, n, q, children }: { title: string; n: number; q: string; children: ReactNode }) => (
  <details className="mb-2" open={!drive || !!q.trim()}><summary className="min-h-11 cursor-pointer py-2.5 font-bold">{title}{n > 0 && <span className="ml-2 font-normal text-mut">{n}</span>}</summary><div className="pb-4">{children}</div></details>
)

function LocalFiles({ q }: { q: string }) {
  const [list, setList] = useState<FileMeta[]>([]), input = useRef<HTMLInputElement>(null), name = store().name
  const load = () => listFiles(name).then(setList).catch((e) => console.warn(e))
  useEffect(() => { load() }, [])
  const create = async (file: string, u: Uint8Array<ArrayBuffer>) => { const id = crypto.randomUUID(); await putFile(name, { id, name: file, size: u.length, openedAt: new Date().toISOString() }, u.slice().buffer); go('/view?file=' + id) }
  const blank = (word: boolean) => async () => {
    try { const base = word ? t('Văn bản mới') : t('Bảng tính mới'), end = word ? '.docx' : '.xlsx'; let n = 1; while (list.some((m) => m.name === base + (n > 1 ? ' ' + n : '') + end)) n++; await create(base + (n > 1 ? ' ' + n : '') + end, word ? (await import('../lib/worddoc')).newDoc() : (await import('../lib/workbook')).newBook()) }
    catch (e) { console.warn(e); say(t('Không tạo được tệp mới. Hãy kiểm tra mạng rồi thử lại.'), undefined, 'error') }
  }
  const add = async (f: File) => {
    if (/\.(doc|xls)$/i.test(f.name)) return say(t('Đây là tệp đời cũ. Hãy mở bằng Word hoặc Excel, lưu lại dạng .docx hoặc .xlsx rồi thử lại.'), undefined, 'error')
    if (!/\.(xlsx|xlsm|docx|csv|tsv|txt)$/i.test(f.name)) return say(t('Chỉ mở được tệp Excel (.xlsx), Word (.docx) và CSV.'), undefined, 'error')
    if (f.size > MAX_FILE) return say(t('Tệp quá lớn để mở ở đây.'), undefined, 'error')
    const id = crypto.randomUUID()
    try {
      const buf = await f.arrayBuffer()
      // CSV mở ra thành bảng tính để sửa và tải về được
      if (/\.(csv|tsv|txt)$/i.test(f.name)) return await create(f.name.replace(/\.\w+$/, '') + '.xlsx', (await import('../lib/workbook')).newBook(parseCsv(new TextDecoder().decode(buf))))
      await putFile(name, { id, name: f.name.slice(0, 200), size: f.size, openedAt: new Date().toISOString() }, buf); go('/view?file=' + id)
    }
    catch (e) { console.warn(e); say(t('Không lưu được trên máy này. Hãy kiểm tra dung lượng trống rồi thử lại.'), undefined, 'error') }
  }
  const del = async (m: FileMeta) => {
    const old = await readFile(name, m.id)
    await dropFile(name, m.id); load()
    say(t('Đã xoá khỏi app, tệp gốc trên máy vẫn còn'), old ? () => { putFile(name, old.meta, old.buf, old.orig).then(load) } : undefined)
  }
  const words = fold(q).split(/\s+/).filter(Boolean), show = list.filter((m) => { const h = fold(m.name); return words.every((w) => h.includes(w)) })
  return (
    <Fold title={t('Tệp Excel, Word')} n={show.length} q={q}>
      <p className="mb-2 text-sm text-mut">{t('Tệp chỉ nằm trên máy này.')}</p>
      <ul className="grid gap-2">{show.map((m) => (
        <li key={m.id} className="card flex items-center gap-1 pr-1">
          <button className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 pl-3" onClick={() => go('/view?file=' + m.id)}><Kind sheet={!/\.docx$/i.test(m.name)} />
            <span className="min-w-0 flex-1"><span className="line-clamp-2 font-semibold wrap-anywhere">{m.name}</span><span className="block text-xs text-mut">{t('Mở {d}', { d: dm(toDay(new Date(m.openedAt))) })}</span></span></button>
          <button className="icon text-hot" aria-label={t('Xoá') + ' ' + m.name} onClick={() => del(m)}><Trash2 size={18} /></button>
        </li>))}</ul>
      <div className="mt-2 flex flex-wrap gap-2"><button className="btn" onClick={() => input.current!.click()}><FolderOpen size={18} />{t('Mở tệp Excel, Word')}</button><button className="btn" onClick={blank(false)}><Table2 size={18} />{t('Bảng tính mới')}</button><button className="btn" onClick={blank(true)}><FileText size={18} />{t('Văn bản mới')}</button></div>
      <input ref={input} type="file" hidden accept=".xlsx,.xlsm,.xls,.docx,.doc,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/csv" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) add(f) }} />
    </Fold>
  )
}

export function Sheets() {
  const all = useLive('sheet'), pm = useProjectMap(), [q, setQ] = useState('')
  const list = useMemo(() => sortSheets(findSheets(all.filter((s) => isWeb(s.url)), q, (id) => pm.get(id ?? '')?.name ?? '')), [all, q, pm])
  const paste = () => sheet.set({ type: 'sheet', id: null })
  return (
    <div>
      <h1 className="mb-3 text-2xl font-extrabold">{t('Tài liệu')}</h1>
      <label className="relative mb-3 block"><Search size={18} className="absolute left-3 top-3.5 text-mut" /><input type="search" className="field pl-10!" aria-label={t('Tìm tài liệu')} placeholder={t('Tìm theo tên hoặc dự án')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {q.trim() && !connected() && <a className="btn mb-3 w-full" href={driveSearch(q)} target="_blank" rel="noopener noreferrer"><Search size={18} className="flex-none" /><span className="truncate">{t('Tìm “{q}” trong Google Drive', { q: q.trim() })}</span></a>}
      {drive && <DriveFiles q={q} />}
      <Fold title={drive ? t('Link đã lưu') : 'Google Sheets, Docs'} n={list.length} q={q}>
      <div className="mb-3 flex flex-wrap gap-2">
        <button className={'btn ' + (drive ? '' : 'pri')} onClick={paste}><Plus size={18} />{t('Thêm link Google')}</button>
        {[['Google Sheets', 'https://sheets.new', Table2] as const, ['Google Docs', 'https://docs.new', FileText] as const].map(([n, u, I]) => <a key={u} className="btn" href={u} target="_blank" rel="noopener noreferrer" aria-label={t('Tạo trên Google') + ': ' + n}><Plus size={16} /><I size={18} />{n}</a>)}
      </div>
      {!all.length && !q.trim() && <Empty icon={<Files />} title={t('Chưa có link nào')}>{t('Thêm những tệp bạn mở thường xuyên để khỏi phải tìm lại trong Google Drive.')}</Empty>}
      {all.length > 0 && !list.length && <p className="py-8 text-center text-mut">{t('Không có link nào khớp.')}</p>}
      <ul className="grid gap-2">{list.map((s) => (
        <li key={s.id} className="card flex items-center gap-1 pr-1">
          <a className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 pl-3" href={s.url} target="_blank" rel="noopener noreferrer" onClick={click(s)}>
            {docType(s.url) === 'sheet' || docType(s.url) === 'doc' ? <Kind sheet={docType(s.url) === 'sheet'} /> : <DocIcon url={s.url} size={22} />}
            <span className="min-w-0 flex-1"><span className="line-clamp-2 font-semibold wrap-anywhere">{s.name}</span>
              <span className="flex min-w-0 items-center gap-2 text-xs text-mut">{pm.get(s.projectId ?? '') && !pm.get(s.projectId ?? '')!.deletedAt && <ProjectChip p={pm.get(s.projectId ?? '')} />}<span className="flex-none">{s.openedAt ? t('Mở {d}', { d: dm(toDay(new Date(s.openedAt))) }) : t('Chưa mở lần nào')}</span></span></span>
          </a>
          <button className={'icon ' + (s.pinned ? 'text-leaf' : 'text-mut')} aria-pressed={!!s.pinned} aria-label={t('Ghim') + ' ' + s.name} onClick={() => saveSheet(s.id, { pinned: !s.pinned })}><Pin size={18} fill={s.pinned ? 'currentColor' : 'none'} /></button>
          <button className="icon text-mut" aria-label={t('Sửa') + ' ' + s.name} onClick={() => sheet.set({ type: 'sheet', id: s.id })}><Pencil size={18} /></button>
        </li>))}</ul>
      </Fold>
      <LocalFiles q={q} />
    </div>
  )
}

/** Các bảng tính gắn với dự án, hiện ở đầu trang dự án */
export function ProjectSheets({ id }: { id: string }) {
  const all = useLive('sheet'), list = useMemo(() => sortSheets(all.filter((s) => s.projectId === id && isWeb(s.url))), [all, id])
  if (!list.length) return null
  return <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t('Tài liệu')}>{list.map((s) => <a key={s.id} className="chip min-h-11 max-w-full bg-soft px-3 text-sm" href={s.url} target="_blank" rel="noopener noreferrer" onClick={click(s)}><DocIcon url={s.url} size={16} /><span className="truncate">{s.name}</span></a>)}</div>
}

export function SheetForm({ id }: { id: string | null }) {
  const old = store().get('sheet', id), projects = useProjects(), [f, setF] = useState({ name: old?.name ?? '', url: old?.url ?? '', projectId: old?.projectId ?? null }), [err, setErr] = useState('')
  const L = 'grid gap-1 text-sm font-semibold', set = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setErr('') }
  const save = () => {
    const url = cleanLink(f.url), name = f.name.trim()
    if (!url) return setErr(t('Đây chưa phải link. Hãy mở tệp trong Google, sao chép địa chỉ rồi dán vào đây.'))
    if (id) saveSheet(id, { name, url, projectId: f.projectId }, t('Đã lưu tài liệu')); else addSheets([{ name, url }], f.projectId)
    sheet.set(null)
  }
  return (
    <Modal title={id ? t('Sửa tài liệu') : t('Thêm link Google')} focus="input">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save() }}>
        <label className={L}>{t('Link')}<input className="field" required inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={2000} value={f.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://docs.google.com/…" /></label>
        <label className={L}>{t('Tên')}<input className="field" required maxLength={200} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('Lịch đăng bài tháng 12')} /></label>
        <label className={L}>{t('Dự án')}<select className="field" value={f.projectId ?? ''} onChange={(e) => set({ projectId: e.target.value || null })}><option value="">{t('Không có dự án')}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        {err && <p role="alert" className="text-sm font-semibold text-hot">{err}</p>}
        <div className="flex gap-3">{id && <button type="button" className="btn danger" onClick={() => { remove('sheet', id); sheet.set(null) }}>{t('Xoá')}</button>}<button className="btn pri flex-1">{t('Lưu')}</button></div>
        {id && <p className="text-xs text-mut">{t('Xoá ở đây chỉ bỏ khỏi danh sách, tệp trong Google Drive vẫn còn.')}</p>}
      </form>
    </Modal>
  )
}
