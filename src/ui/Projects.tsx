import { CheckCircle2, Circle, FolderOpen, ListChecks, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { newProject, removeProjects, saveProject, uid, useNow, useProjects, useTasks } from '../data/actions'
import { store } from '../data/session'
import { COLORS, DEFAULT_STATUSES, type Project, type StatusKind } from '../data/types'
import { dmy } from '../lib/dates'
import { t } from '../lib/i18n'
import { Empty, Menu, Modal, tint } from './bits'
import { GoalPick } from './Goals'
import { atom, go, say, sheet } from './state'

/** Sửa, xoá ngay tại chỗ; dùng ở thanh bên và trang Dự án */
export const ProjectMenu = ({ id, name, className }: { id: string; name: string; className?: string }) => <Menu className={className} label={t('Sửa hoặc xoá {x}', { x: name })} items={[
  { icon: <Pencil size={18} />, text: t('Sửa dự án'), run: () => sheet.set({ type: 'project', id }) },
  { icon: <Trash2 size={18} />, text: t('Xoá dự án'), danger: true, run: () => sheet.set({ type: 'delete', ids: [id] }) },
]} />

/** Các dự án đang chọn để xoá; null là không ở chế độ chọn */
const selecting = atom<ReadonlySet<string> | null>(null)

export function Projects() {
  const all = useProjects(true), tasks = useTasks(), now = useNow(), sel = selecting.use(), setSel = selecting.set
  useEffect(() => () => selecting.set(null), [])
  const st = useMemo(() => { const m = new Map<string, { n: number; done: number; late: number }>(); for (const x of tasks) if (x.projectId) { const s = m.get(x.projectId) ?? { n: 0, done: 0, late: 0 }; s.n++; if (x.completedAt) s.done++; else if (x.dueDate && x.dueDate < now.day) s.late++; m.set(x.projectId, s) } return m }, [tasks, now.day])
  const card = (p: Project) => { const s = st.get(p.id) ?? { n: 0, done: 0, late: 0 }, pct = s.n ? Math.round((s.done / s.n) * 100) : 0; return (
    <div key={p.id} className="relative grid">
    <button className="card block p-4" aria-pressed={sel ? sel.has(p.id) : undefined} style={{ background: tint(p), outline: sel?.has(p.id) ? '2px solid var(--leaf)' : undefined }} onClick={() => (sel ? setSel(flip(sel, p.id)) : go(`/plan?project=${p.id}`))}>
      <span className={'flex items-start justify-between gap-2 font-bold ' + (sel ? '' : 'pr-9')}><span className="min-w-0 wrap-anywhere">{p.icon} {p.name}</span>{sel && (sel.has(p.id) ? <CheckCircle2 size={22} className="flex-none text-leaf" /> : <Circle size={22} className="flex-none text-mut" />)}</span>
      <span className="block text-sm">{[p.client, p.dueDate && t('Hạn') + ' ' + dmy(p.dueDate)].filter(Boolean).join(' · ') || t('{n} việc', { n: s.n })}</span>
      <span className="mt-3 block h-2 overflow-hidden rounded-full bg-card"><span className="block h-full bg-brand" style={{ width: pct + '%' }} /></span>
      <span className="mt-1 block text-xs">{t('{a}/{b} việc xong', { a: s.done, b: s.n })}{s.late > 0 && <b> · {t('{n} việc trễ', { n: s.late })}</b>}</span>
    </button>
    {!sel && <ProjectMenu id={p.id} name={p.name} className="absolute! right-1 top-1 text-ink!" />}
    </div>) }
  const chosen = sel ? all.filter((p) => sel.has(p.id)).map((p) => p.id) : []
  const live = all.filter((p) => !p.archivedAt), old = all.filter((p) => p.archivedAt)
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2"><h1 className="mr-auto text-2xl font-extrabold">{t('Dự án')}</h1>{all.length > 0 && !sel && <button className="btn" onClick={() => setSel(new Set())}><ListChecks size={18} />{t('Chọn nhiều')}</button>}<button className="btn" onClick={() => sheet.set({ type: 'project', id: null })}><Plus size={18} />{t('Dự án mới')}</button></div>
      {sel && <div role="toolbar" aria-label={t('Chọn dự án để xoá')} className="card sticky top-2 z-10 mb-4 flex flex-wrap items-center gap-2 p-2 shadow-sm"><button className="icon" aria-label={t('Bỏ chọn')} onClick={() => setSel(null)}><X size={20} /></button><b className="mr-auto text-sm">{chosen.length ? t('{n} đã chọn', { n: chosen.length }) : t('Chạm vào dự án để chọn')}</b><button className="btn px-3! text-sm!" onClick={() => setSel(new Set(live.map((p) => p.id)))}>{t('Tất cả ({n})', { n: live.length })}</button><button className="btn danger px-3! text-sm!" disabled={!chosen.length} onClick={() => sheet.set({ type: 'delete', ids: chosen })}><Trash2 size={16} />{t('Xoá')}</button></div>}
      {!live.length && <Empty icon={<FolderOpen />} title={t('Chưa có dự án nào')}>{t('Mỗi khách hàng hoặc chiến dịch là một dự án. Gõ #tên trong Ghi nhanh cũng tạo được.')}</Empty>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-3">{live.map(card)}</div>
      {old.length > 0 && <details className="mt-6"><summary className="flex min-h-11 cursor-pointer items-center font-bold text-mut">{t('Đã lưu trữ ({n})', { n: old.length })}</summary><div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-3">{old.map(card)}</div></details>}
    </div>
  )
}

const flip = (s: ReadonlySet<string>, id: string) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n }

/** Hỏi rõ số phận của việc nằm trong dự án trước khi xoá */
export function DeleteProjects({ ids }: { ids: string[] }) {
  const n = store().all('task').filter((x) => !x.deletedAt && ids.includes(x.projectId ?? '')).length, one = ids.length === 1 && store().get('project', ids[0])?.name
  const del = (tasks: boolean) => { removeProjects(ids, tasks); selecting.set(null); sheet.set(null); go('/projects') }
  return (
    <Modal title={one ? t('Xoá dự án') : t('Xoá {n} dự án', { n: ids.length })}>
      {one && <p className="mb-2 font-semibold wrap-anywhere">{one}</p>}
      <p className="mb-4 text-sm text-mut">{n ? t('Bên trong có {n} việc. Mọi thứ đã xoá nằm trong Thùng rác 30 ngày.', { n }) : t('Bên trong không có việc nào. Dự án nằm trong Thùng rác 30 ngày.')}</p>
      <div className="grid gap-3">
        <button className="btn hot" onClick={() => del(true)}><Trash2 size={18} />{n ? t('Xoá dự án và {n} việc', { n }) : t('Xoá')}</button>
        {n > 0 && <button className="btn" onClick={() => del(false)}>{t('Chỉ xoá dự án, giữ lại việc')}</button>}
        <button className="btn" onClick={() => sheet.set(null)}>{t('Không xoá')}</button>
      </div>
    </Modal>
  )
}

export function ProjectSheet({ id }: { id: string | null }) {
  const old = store().get('project', id)
  const [f, setF] = useState<Partial<Project>>(() => old ?? { name: '', color: COLORS[store().all('project').length % 6], icon: '', client: '', goal: '', note: '', dueDate: null, statuses: null })
  const set = (p: Partial<Project>) => setF((x) => ({ ...x, ...p })), sts = f.statuses ?? DEFAULT_STATUSES, base = DEFAULT_STATUSES.map((s) => s.id)
  const save = () => {
    if (!f.name?.trim()) return
    const { color, icon, client, goal, goalId, note, dueDate } = f, statuses = f.statuses?.map((s) => ({ ...s, name: s.name.trim() || t('Chưa đặt tên') })) ?? null
    const p = { name: f.name.trim(), color, icon, client, goal, goalId, note, dueDate, statuses }
    if (id) saveProject(id, p, t('Đã lưu dự án')); else { const c = newProject(p as Project); store().mutate([c]); say(t('Đã tạo dự án')); go(`/plan?project=${c.id}`) }
    sheet.set(null)
  }
  const L = 'grid gap-1 text-sm font-semibold'
  return (
    <Modal title={id ? t('Sửa dự án') : t('Dự án mới')} focus="input">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save() }}>
        <div className="grid grid-cols-[1fr_84px] gap-3"><label className={L}>{t('Tên')}<input className="field" required maxLength={120} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Coffee | Social" /></label><label className={L}>{t('Biểu tượng')}<input className="field text-center" maxLength={4} value={f.icon} onChange={(e) => set({ icon: e.target.value })} placeholder="☕" /></label></div>
        <div className="flex gap-2" role="group" aria-label={t('Màu')}>{COLORS.map((c, i) => <button key={c} type="button" aria-label={t('Màu {n}', { n: i + 1 })} aria-pressed={f.color === c} className={'size-11 rounded-full border-2 ' + (f.color === c ? 'border-leaf' : 'border-line')} style={{ background: `var(--${c})` }} onClick={() => set({ color: c })} />)}</div>
        <div className="grid grid-cols-2 gap-3"><label className={L}>{t('Khách hàng / nhóm')}<input className="field" maxLength={120} value={f.client} onChange={(e) => set({ client: e.target.value })} /></label><label className={L}>{t('Hạn')}<input type="date" className="field" value={f.dueDate ?? ''} onChange={(e) => set({ dueDate: e.target.value || null })} /></label></div>
        <GoalPick value={f.goalId} set={(goalId) => set({ goalId })} />
        <label className={L}>{t('Kết quả cần đạt')}<input className="field" maxLength={300} value={f.goal} onChange={(e) => set({ goal: e.target.value })} /></label>
        <label className={L}>{t('Ghi chú')}<textarea rows={3} className="field" maxLength={20000} value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
        <fieldset><legend className="mb-1 text-sm font-semibold">{t('Các trạng thái')}</legend>
          <div className="grid gap-2">{sts.map((s, i) => { const fixed = base.includes(s.id), up = (p: Partial<typeof s>) => set({ statuses: sts.map((x, j) => (j === i ? { ...x, ...p } : x)) }); return (
            <div key={s.id} className="flex items-center gap-2"><input className="field" maxLength={40} aria-label={t('Tên trạng thái {n}', { n: i + 1 })} value={fixed ? t(s.name) : s.name} onChange={(e) => up({ name: e.target.value })} />
              {fixed ? <span className="w-11 flex-none" /> : <><select className="field w-36 flex-none text-sm!" aria-label={t('Tính là')} value={s.kind} onChange={(e) => up({ kind: e.target.value as StatusKind })}>{DEFAULT_STATUSES.filter((d) => d.kind !== 'done').map((d) => <option key={d.kind} value={d.kind}>{t(d.name)}</option>)}</select><button type="button" className="icon" aria-label={t('Xoá') + ' ' + s.name} onClick={() => set({ statuses: sts.filter((_, j) => j !== i) })}><X size={18} /></button></>}</div>) })}</div>
          <button type="button" className="mt-2 flex min-h-11 items-center gap-1 text-sm font-bold text-leaf" onClick={() => set({ statuses: [...sts.slice(0, -1), { id: uid().slice(0, 8), name: '', kind: 'doing' }, sts.at(-1)!] })}><Plus size={16} />{t('Thêm trạng thái')}</button>
        </fieldset>
        <div className="flex flex-wrap gap-3">
          {id && <button type="button" className="btn" onClick={() => { saveProject(id, { archivedAt: old?.archivedAt ? null : new Date().toISOString() }, old?.archivedAt ? t('Đã mở lại dự án') : t('Đã lưu trữ dự án')); sheet.set(null) }}>{old?.archivedAt ? t('Bỏ lưu trữ') : t('Lưu trữ')}</button>}
          {id && <button type="button" className="btn danger" onClick={() => sheet.set({ type: 'delete', ids: [id] })}>{t('Xoá')}</button>}
          <button className="btn pri flex-1">{t('Lưu')}</button></div>
      </form>
    </Modal>
  )
}
