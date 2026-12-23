import { CheckCircle2, ChevronLeft, ChevronRight, Plus, Target } from 'lucide-react'
import { useMemo, useState } from 'react'
import { remove, saveGoal, useLive, useNow, useProjects, useTasks } from '../data/actions'
import { store } from '../data/session'
import { goalDefaults, type Goal } from '../data/types'
import { goalParts, goalPercent } from '../lib/goals'
import { t } from '../lib/i18n'
import { Empty, Modal } from './bits'
import { Colors } from './Ideas'
import { Photo, PickPhoto } from './Photo'
import { setQuery, sheet, useRoute } from './state'
import { useLogs } from './Today'

/** Mọi mục tiêu kèm % và các phần đã nối */
export function useGoals() {
  const goals = useLive('goal'), projects = useProjects(true), habits = useLive('habit'), media = useLive('media'), tasks = useTasks(), logs = useLogs(), { day } = useNow()
  return useMemo(() => goals.map((g) => { const parts = goalParts(g, { projects, habits, media }, tasks, logs, day); return { g, parts, pct: goalPercent(g, parts) } }).sort((a, b) => (a.g.createdAt < b.g.createdAt ? -1 : 1)), [goals, projects, habits, media, tasks, logs, day])
}
export function Goals() {
  const all = useGoals(), now = useNow(), { q } = useRoute(), year = +(q.get('year') ?? now.day.slice(0, 4)), list = all.filter((x) => x.g.year === year), nav = (y: number) => setQuery({ year: String(y) }, true)
  const avg = list.length ? Math.round(list.reduce((n, x) => n + x.pct, 0) / list.length) : 0
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1"><h1 className="mr-auto text-2xl font-extrabold">{t('Mục tiêu {y}', { y: year })}</h1>
        <button className="icon" aria-label={t('Năm trước')} onClick={() => nav(year - 1)}><ChevronLeft /></button><button className="icon" aria-label={t('Năm sau')} onClick={() => nav(year + 1)}><ChevronRight /></button>
        <button className="btn" onClick={() => sheet.set({ type: 'goal', id: null, year })}><Plus size={18} />{t('Mục tiêu mới')}</button></div>
      {list.length > 0 && <p className="mb-3 text-sm text-mut">{t('{a}/{b} đã đạt · trung bình {n}%', { a: list.filter((x) => x.pct >= 100).length, b: list.length, n: avg })}</p>}
      {!list.length && <Empty icon={<Target />} title={t('Năm {y} chưa có mục tiêu', { y: year })}>{t('Thêm ảnh và vài chữ cho điều bạn muốn đạt, rồi nối với dự án, thói quen hoặc sách để thấy mình đi tới đâu.')}</Empty>}
      <ul className="grid grid-cols-2 gap-3 xl:grid-cols-3">{list.map(({ g, pct, parts }) => (
        <li key={g.id}><button className="relative flex aspect-4/5 w-full flex-col justify-end overflow-hidden rounded-2xl border border-line" style={{ background: `var(--${g.color})` }} onClick={() => sheet.set({ type: 'goal', id: g.id })}>
          <Photo src={g.image} className="absolute inset-0 size-full" />
          <span className={'relative w-full p-3 ' + (g.image ? 'bg-linear-to-t from-black/85 via-black/60 to-transparent pt-12 text-white' : '')}>
            <span className="line-clamp-3 font-bold leading-snug wrap-anywhere">{g.title}</span>
            {!g.image && g.why && <span className="mt-1 line-clamp-3 text-sm">{g.why}</span>}
            <span className="mt-2 block h-2 overflow-hidden rounded-full bg-white/50"><span className={'block h-full ' + (g.image ? 'bg-white' : 'bg-leaf')} style={{ width: pct + '%' }} /></span>
            <span className="mt-1 flex items-center gap-1 text-xs font-semibold">{pct >= 100 && <CheckCircle2 size={14} />}{pct}%{parts.length > 0 && ' · ' + t('{n} phần', { n: parts.length })}</span>
          </span></button></li>))}</ul>
    </div>
  )
}
const KIND = { project: 'Dự án', habit: 'Thói quen', media: 'Thư viện' } as const
export function GoalSheet({ id, year }: { id: string | null; year?: number }) {
  const old = store().get('goal', id), [f, setF] = useState<Omit<Goal, 'id'>>(() => old ?? { ...goalDefaults(), ...(year ? { year } : {}) }), set = (p: Partial<Goal>) => setF((x) => ({ ...x, ...p }))
  const projects = useProjects(), habits = useLive('habit'), media = useLive('media'), goals = useLive('goal'), parts = useGoals().find((x) => x.g.id === id)?.parts ?? []
  const [links, setLinks] = useState<Set<string>>(() => new Set([...projects, ...habits, ...media].filter((x) => id && x.goalId === id).map((x) => x.id)))
  const groups = ([['project', projects.map((p) => [p.id, p.name, p.goalId])], ['habit', habits.map((h) => [h.id, `${h.icon} ${h.name}`, h.goalId])], ['media', media.map((m) => [m.id, m.title, m.goalId])]] as ['project' | 'habit' | 'media', [string, string, string | null | undefined][]][]).filter(([, l]) => l.length)
  // Dự án đã lưu trữ không hiện trong danh sách nhưng vẫn giữ liên kết
  const save = () => { if (!f.title.trim()) return; const keep = new Set(links); if (id) for (const p of store().all('project')) if (p.archivedAt && p.goalId === id) keep.add(p.id); saveGoal(id, { title: f.title.trim(), why: f.why, year: f.year, image: f.image, color: f.color, percent: f.percent, doneAt: f.doneAt }, keep, t('Đã lưu mục tiêu')); sheet.set(null) }
  const L = 'grid gap-1 text-sm font-semibold'
  return (
    <Modal title={id ? t('Sửa mục tiêu') : t('Mục tiêu mới')} focus={id ? undefined : 'input'}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save() }}>
        <div className="grid grid-cols-[1fr_96px] gap-3"><label className={L}>{t('Điều muốn đạt')}<input className="field" required maxLength={200} value={f.title} placeholder={t('Đọc 24 cuốn sách')} onChange={(e) => set({ title: e.target.value })} /></label><label className={L}>{t('Năm')}<input type="number" min={2000} max={2100} inputMode="numeric" className="field" value={f.year} onChange={(e) => set({ year: +e.target.value })} /></label></div>
        <label className={L}>{t('Vì sao điều này quan trọng')}<textarea rows={2} className="field" maxLength={5000} value={f.why} onChange={(e) => set({ why: e.target.value })} /></label>
        <PickPhoto value={f.image} set={(image) => set({ image })} label={t('Thêm ảnh')} />
        <Colors value={f.color} set={(color) => set({ color })} />
        {groups.length > 0 && <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-semibold">{t('Nối với')}</legend>{groups.map(([k, l]) => <details key={k} open={l.some(([i]) => links.has(i))} className="rounded-xl bg-soft px-3"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">{t(KIND[k])}<span className="ml-1 text-mut">{l.filter(([i]) => links.has(i)).length || ''}</span></summary><div className="pb-2">{l.map(([i, name, g]) => { const other = g && g !== id ? goals.find((x) => x.id === g) : null, p = parts.find((x) => x.id === i); return <label key={i} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="size-6 flex-none accent-brand" checked={links.has(i)} onChange={(e) => setLinks((s) => { const n = new Set(s); if (e.target.checked) n.add(i); else n.delete(i); return n })} /><span className="min-w-0 flex-1 truncate">{name}</span><span className="flex-none text-xs text-mut">{p ? Math.round(p.part * 100) + '%' : other ? t('đang ở: {n}', { n: other.title.slice(0, 18) }) : ''}</span></label> })}</div></details>)}</fieldset>}
        {!links.size ? <label className={L}><span>{t('Đã đi được {n}%', { n: f.percent })}</span><input type="range" min={0} max={100} step={5} className="h-11 w-full accent-brand" value={f.percent} onChange={(e) => set({ percent: +e.target.value })} /></label> : <p className="text-sm text-mut">{t('% tự tính theo những thứ đã nối.')}</p>}
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold"><input type="checkbox" className="size-6 accent-brand" checked={!!f.doneAt} onChange={(e) => set({ doneAt: e.target.checked ? new Date().toISOString() : null })} />{t('Đã đạt được')}</label>
        <div className="flex gap-3">{id && <button type="button" className="btn danger" onClick={() => { remove('goal', id); sheet.set(null) }}>{t('Xoá')}</button>}<button className="btn pri flex-1">{t('Lưu')}</button></div>
      </form>
    </Modal>
  )
}
export function GoalPick({ value, set }: { value: string | null | undefined; set: (id: string | null) => void }) {
  const goals = useLive('goal')
  if (!goals.length) return null
  return <label className="grid gap-1 text-sm font-semibold">{t('Thuộc mục tiêu')}<select className="field" value={goals.some((g) => g.id === value) ? value! : ''} onChange={(e) => set(e.target.value || null)}><option value="">{t('Không')}</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.title} ({g.year})</option>)}</select></label>
}
