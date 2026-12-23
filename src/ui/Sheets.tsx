import { FileUp, Link2, Pencil, Pin, Plus, Search, Table2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { addSheets, opened, remove, saveSheet, useLive, useProjectMap, useProjects, useSettings } from '../data/actions'
import { clearReturned, hasGoogle, pickSheets, returned } from '../data/google'
import { store } from '../data/session'
import type { SheetDoc } from '../data/types'
import { dm, toDay } from '../lib/dates'
import { t } from '../lib/i18n'
import { cleanLink, driveSearch, findSheets, isWeb, sortSheets } from '../lib/sheets'
import { Empty, Modal, ProjectChip } from './bits'
import { say, sheet } from './state'

export const openSheet = (s: SheetDoc) => { opened(s.id); window.open(s.url, '_blank', 'noopener') }

export function Sheets() {
  const all = useLive('sheet'), pm = useProjectMap(), cfg = useSettings(), [q, setQ] = useState(''), [busy, setBusy] = useState(false)
  const list = useMemo(() => sortSheets(findSheets(all.filter((s) => isWeb(s.url)), q, (id) => pm.get(id ?? '')?.name ?? '')), [all, q, pm])
  const paste = () => sheet.set({ type: 'sheet', id: null })
  const pick = async () => {
    setBusy(true)
    try { const r = await pickSheets(cfg.lang); if (r === null) return; if (r.length) addSheets(r) }
    catch (e) { console.warn(e); say(t('Không mở được cửa sổ của Google. Hãy kiểm tra mạng, hoặc bấm Dán link.'), undefined, 'error') }
    setBusy(false)
  }
  // Vừa từ trang xin quyền của Google quay về
  useEffect(() => {
    const r = returned
    clearReturned()
    if (r === 'ok') pick()
    if (r === 'denied') say(t('Google chưa cho phép. Bạn vẫn thêm được bằng cách dán link.'), undefined, 'error')
  }, [])
  useEffect(() => { const f = (e: PageTransitionEvent) => e.persisted && setBusy(false); addEventListener('pageshow', f); return () => removeEventListener('pageshow', f) }, [])
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-extrabold">{t('Bảng tính')}</h1>
      <p className="mb-4 text-sm text-mut">{t('Các Google Sheet hay dùng, bấm là mở. Danh sách có trên mọi máy của bạn.')}</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {hasGoogle ? <><button className="btn pri" disabled={busy} onClick={pick}><Plus size={18} />{t('Thêm Sheet')}</button><button className="btn" onClick={paste}><Link2 size={18} />{t('Dán link')}</button></>
          : <button className="btn pri" onClick={paste}><Plus size={18} />{t('Thêm Sheet')}</button>}
        <button className="btn" onClick={() => sheet.set({ type: 'import' })}><FileUp size={18} />{t('Nhập việc từ Excel')}</button>
      </div>
      <label className="relative mb-3 block"><Search size={18} className="absolute left-3 top-3.5 text-mut" /><input type="search" className="field pl-10!" aria-label={t('Tìm bảng tính')} placeholder={t('Tìm theo tên hoặc dự án')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {!all.length && !q.trim() && <Empty icon={<Table2 />} title={t('Chưa có bảng tính nào')}>{t('Thêm những Sheet bạn mở thường xuyên để khỏi phải tìm lại trong Google Drive.')}</Empty>}
      {q.trim() && <a className="btn mb-3 w-full" href={driveSearch(q)} target="_blank" rel="noopener noreferrer"><Search size={18} className="flex-none" /><span className="truncate">{t('Tìm “{q}” trong Google Drive', { q: q.trim() })}</span></a>}
      {all.length > 0 && !list.length && <p className="py-8 text-center text-mut">{t('Không tìm thấy bảng tính nào.')}</p>}
      <ul className="grid gap-2">{list.map((s) => (
        <li key={s.id} className="card flex items-center gap-1 pr-1">
          <a className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 pl-4" href={s.url} target="_blank" rel="noopener noreferrer" onClick={() => opened(s.id)}>
            <Table2 size={22} className="flex-none text-leaf" />
            <span className="min-w-0 flex-1"><span className="line-clamp-2 font-semibold wrap-anywhere">{s.name}</span>
              <span className="flex min-w-0 items-center gap-2 text-xs text-mut">{pm.get(s.projectId ?? '') && !pm.get(s.projectId ?? '')!.deletedAt && <ProjectChip p={pm.get(s.projectId ?? '')} />}<span className="flex-none">{s.openedAt ? t('Mở {d}', { d: dm(toDay(new Date(s.openedAt))) }) : t('Chưa mở lần nào')}</span></span></span>
          </a>
          <button className={'icon ' + (s.pinned ? 'text-leaf' : 'text-mut')} aria-pressed={!!s.pinned} aria-label={t('Ghim') + ' ' + s.name} onClick={() => saveSheet(s.id, { pinned: !s.pinned })}><Pin size={18} fill={s.pinned ? 'currentColor' : 'none'} /></button>
          <button className="icon text-mut" aria-label={t('Sửa') + ' ' + s.name} onClick={() => sheet.set({ type: 'sheet', id: s.id })}><Pencil size={18} /></button>
        </li>))}</ul>
    </div>
  )
}

/** Các bảng tính gắn với dự án, hiện ở đầu trang dự án */
export function ProjectSheets({ id }: { id: string }) {
  const all = useLive('sheet'), list = useMemo(() => sortSheets(all.filter((s) => s.projectId === id && isWeb(s.url))), [all, id])
  if (!list.length) return null
  return <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t('Bảng tính')}>{list.map((s) => <a key={s.id} className="chip min-h-11 max-w-full bg-soft px-3 text-sm" href={s.url} target="_blank" rel="noopener noreferrer" onClick={() => opened(s.id)}><Table2 size={16} className="flex-none text-leaf" /><span className="truncate">{s.name}</span></a>)}</div>
}

export function SheetForm({ id }: { id: string | null }) {
  const old = store().get('sheet', id), projects = useProjects(), [f, setF] = useState({ name: old?.name ?? '', url: old?.url ?? '', projectId: old?.projectId ?? null }), [err, setErr] = useState('')
  const L = 'grid gap-1 text-sm font-semibold', set = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setErr('') }
  const save = () => {
    const url = cleanLink(f.url), name = f.name.trim()
    if (!url) return setErr(t('Đây chưa phải link. Hãy mở Sheet, sao chép địa chỉ rồi dán vào đây.'))
    if (id) saveSheet(id, { name, url, projectId: f.projectId }, t('Đã lưu bảng tính')); else addSheets([{ name, url }], f.projectId)
    sheet.set(null)
  }
  return (
    <Modal title={id ? t('Sửa bảng tính') : t('Thêm Sheet')} focus="input">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save() }}>
        <label className={L}>{t('Link')}<input className="field" required inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={2000} value={f.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://docs.google.com/spreadsheets/…" /></label>
        <label className={L}>{t('Tên')}<input className="field" required maxLength={200} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('Lịch đăng bài tháng 12')} /></label>
        <label className={L}>{t('Dự án')}<select className="field" value={f.projectId ?? ''} onChange={(e) => set({ projectId: e.target.value || null })}><option value="">{t('Không có dự án')}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        {err && <p role="alert" className="text-sm font-semibold text-hot">{err}</p>}
        <div className="flex gap-3">{id && <button type="button" className="btn danger" onClick={() => { remove('sheet', id); sheet.set(null) }}>{t('Xoá')}</button>}<button className="btn pri flex-1">{t('Lưu')}</button></div>
        {id && <p className="text-xs text-mut">{t('Xoá ở đây chỉ bỏ khỏi danh sách, tệp trong Google Drive vẫn còn.')}</p>}
      </form>
    </Modal>
  )
}
