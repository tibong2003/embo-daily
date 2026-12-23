import { FolderOpen, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { newProject, remove, saveProject, uid, useNow, useProjects, useTasks } from '../data/actions'
import { store } from '../data/session'
import { COLORS, DEFAULT_STATUSES, type Project, type StatusKind } from '../data/types'
import { dmy } from '../lib/dates'
import { t } from '../lib/i18n'
import { Empty, Modal, tint } from './bits'
import { go, say, sheet } from './state'

export function Projects() {
  const all = useProjects(true), tasks = useTasks(), now = useNow()
  const st = useMemo(() => { const m = new Map<string, { n: number; done: number; late: number }>(); for (const x of tasks) if (x.projectId) { const s = m.get(x.projectId) ?? { n: 0, done: 0, late: 0 }; s.n++; if (x.completedAt) s.done++; else if (x.dueDate && x.dueDate < now.day) s.late++; m.set(x.projectId, s) } return m }, [tasks, now.day])
  const card = (p: Project) => { const s = st.get(p.id) ?? { n: 0, done: 0, late: 0 }, pct = s.n ? Math.round((s.done / s.n) * 100) : 0; return (
    <button key={p.id} className="card block p-4" style={{ background: tint(p) }} onClick={() => go(`/plan?project=${p.id}`)}>
      <span className="block font-bold wrap-anywhere">{p.icon} {p.name}</span>
      <span className="block text-sm">{[p.client, p.dueDate && t('Hạn') + ' ' + dmy(p.dueDate)].filter(Boolean).join(' · ') || t('{n} việc', { n: s.n })}</span>
      <span className="mt-3 block h-2 overflow-hidden rounded-full bg-card"><span className="block h-full bg-brand" style={{ width: pct + '%' }} /></span>
      <span className="mt-1 block text-xs">{t('{a}/{b} việc xong', { a: s.done, b: s.n })}{s.late > 0 && <b> · {t('{n} việc trễ', { n: s.late })}</b>}</span>
    </button>) }
  const live = all.filter((p) => !p.archivedAt), old = all.filter((p) => p.archivedAt)
  return (
    <div>
      <div className="mb-4 flex items-center justify-between"><h1 className="text-2xl font-extrabold">{t('Dự án')}</h1><button className="btn" onClick={() => sheet.set({ type: 'project', id: null })}><Plus size={18} />{t('Dự án mới')}</button></div>
      {!live.length && <Empty icon={<FolderOpen />} title={t('Chưa có dự án nào')}>{t('Mỗi khách hàng hoặc chiến dịch là một dự án. Gõ #tên trong Ghi nhanh cũng tạo được.')}</Empty>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-3">{live.map(card)}</div>
      {old.length > 0 && <details className="mt-6"><summary className="flex min-h-11 cursor-pointer items-center font-bold text-mut">{t('Đã lưu trữ ({n})', { n: old.length })}</summary><div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-3">{old.map(card)}</div></details>}
    </div>
  )
}

export function ProjectSheet({ id }: { id: string | null }) {
  const old = store().get('project', id)
  const [f, setF] = useState<Partial<Project>>(() => old ?? { name: '', color: COLORS[store().all('project').length % 6], icon: '', client: '', goal: '', note: '', dueDate: null, statuses: null })
  const set = (p: Partial<Project>) => setF((x) => ({ ...x, ...p })), sts = f.statuses ?? DEFAULT_STATUSES, base = DEFAULT_STATUSES.map((s) => s.id)
  const save = () => {
    if (!f.name?.trim()) return
    const { color, icon, client, goal, note, dueDate } = f, statuses = f.statuses?.map((s) => ({ ...s, name: s.name.trim() || t('Chưa đặt tên') })) ?? null
    const p = { name: f.name.trim(), color, icon, client, goal, note, dueDate, statuses }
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
        <label className={L}>{t('Mục tiêu')}<input className="field" maxLength={300} value={f.goal} onChange={(e) => set({ goal: e.target.value })} /></label>
        <label className={L}>{t('Ghi chú')}<textarea rows={3} className="field" maxLength={20000} value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
        <fieldset><legend className="mb-1 text-sm font-semibold">{t('Các trạng thái')}</legend>
          <div className="grid gap-2">{sts.map((s, i) => { const fixed = base.includes(s.id), up = (p: Partial<typeof s>) => set({ statuses: sts.map((x, j) => (j === i ? { ...x, ...p } : x)) }); return (
            <div key={s.id} className="flex items-center gap-2"><input className="field" maxLength={40} aria-label={t('Tên trạng thái {n}', { n: i + 1 })} value={fixed ? t(s.name) : s.name} onChange={(e) => up({ name: e.target.value })} />
              {fixed ? <span className="w-11 flex-none" /> : <><select className="field w-36 flex-none text-sm!" aria-label={t('Tính là')} value={s.kind} onChange={(e) => up({ kind: e.target.value as StatusKind })}>{DEFAULT_STATUSES.filter((d) => d.kind !== 'done').map((d) => <option key={d.kind} value={d.kind}>{t(d.name)}</option>)}</select><button type="button" className="icon" aria-label={t('Xoá') + ' ' + s.name} onClick={() => set({ statuses: sts.filter((_, j) => j !== i) })}><X size={18} /></button></>}</div>) })}</div>
          <button type="button" className="mt-2 flex min-h-11 items-center gap-1 text-sm font-bold text-leaf" onClick={() => set({ statuses: [...sts.slice(0, -1), { id: uid().slice(0, 8), name: '', kind: 'doing' }, sts.at(-1)!] })}><Plus size={16} />{t('Thêm trạng thái')}</button>
        </fieldset>
        <div className="flex flex-wrap gap-3">
          {id && <button type="button" className="btn" onClick={() => { saveProject(id, { archivedAt: old?.archivedAt ? null : new Date().toISOString() }, old?.archivedAt ? t('Đã mở lại dự án') : t('Đã lưu trữ dự án')); sheet.set(null) }}>{old?.archivedAt ? t('Bỏ lưu trữ') : t('Lưu trữ')}</button>}
          {id && <button type="button" className="btn danger" onClick={() => { remove('project', id); sheet.set(null); go('/projects') }}>{t('Xoá')}</button>}
          <button className="btn pri flex-1">{t('Lưu')}</button></div>
      </form>
    </Modal>
  )
}
