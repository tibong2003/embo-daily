import { ls } from '../lib/storage'
import { useDroppable } from '@dnd-kit/core'
import { ChevronLeft, ChevronRight, Inbox as InboxIcon, Pencil, Plus, Search, Target, Trash2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { moveTo, useAll, useNow, useProjectMap, useProjects, useTasks } from '../data/actions'
import { DEFAULT_STATUSES, type Project, type Status, type Task } from '../data/types'
import { addDays, addMonths, dm, dmy, dow, weekStart } from '../lib/dates'
import { t } from '../lib/i18n'
import { calDate, compareTasks, kindOf, statusesOf, statusOf } from '../lib/tasks'
import { Empty, PRIO, Seg, tint } from './bits'
import { DAYNAMES } from './Detail'
import { SavedFilters } from './Filters'
import { go, openTask, picked, setQuery, sheet, useRoute } from './state'
import { SelectButton, TaskList } from './TaskList'
import { ProjectSheets } from './Sheets'
import { TaskCard } from './TaskRow'
import { LONGDAYS } from './Today'

type View = 'list' | 'kanban' | 'month' | 'week'
const VIEW = 'embo-daily:view'

export function Plan() {
  const { q } = useRoute(), tasks = useTasks(), pm = useProjectMap(), projects = useProjects()
  const view = (q.get('view') ?? ls.get(VIEW) ?? 'list') as View
  const pid = q.get('project') ?? '', prio = q.get('prio') ?? '', st = q.get('status') ?? '', label = q.get('label') ?? ''
  const proj = pm.get(pid)
  const labels = useMemo(() => [...new Set(tasks.flatMap((x) => x.labels))].sort(), [tasks])
  const list = useMemo(() => tasks.filter((x) => (!pid || x.projectId === pid) && (!prio || x.priority === +prio) && (!label || x.labels.includes(label)) && (!st || kindOf(x, pm.get(x.projectId ?? '')) === st) && (pid || !pm.get(x.projectId ?? '')?.archivedAt)), [tasks, pid, prio, st, label, pm])
  const sel = 'min-h-11 flex-none rounded-full border border-line bg-card px-3 text-sm! font-semibold max-w-52'
  const F = (k: string) => (e: { target: { value: string } }) => setQuery({ [k]: e.target.value || null }, true)
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate text-2xl font-extrabold">{proj ? `${proj.icon} ${proj.name}`.trim() : t('Kế hoạch')}</h1>
        {proj && <button className="icon" aria-label={t('Sửa dự án')} onClick={() => sheet.set({ type: 'project', id: proj.id })}><Pencil size={20} /></button>}
        {proj && <button className="icon text-hot" aria-label={t('Xoá dự án')} title={t('Xoá dự án')} onClick={() => sheet.set({ type: 'delete', ids: [proj.id] })}><Trash2 size={20} /></button>}
        <button className="icon" aria-label={t('Tìm kiếm')} onClick={() => sheet.set({ type: 'palette' })}><Search size={20} /></button>
      </div>
      {proj && <ProjectHead p={proj} tasks={list} />}
      {proj && <ProjectSheets id={proj.id} />}
      <Seg label={t('Góc nhìn')} value={view} set={(v) => { ls.set(VIEW, v); setQuery({ view: v }, true) }} opts={[['list', t('Danh sách')], ['kanban', 'Kanban'], ['month', t('Lịch')], ['week', t('Tuần')]]} />
      <SavedFilters />
      <div className="scrollx -mx-4 my-3 flex gap-2 px-4 py-0.5 md:mx-0 md:px-0">
        <select className={sel} aria-label={t('Lọc theo dự án')} value={pid} onChange={F('project')}><option value="">{t('Mọi dự án')}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}{proj?.archivedAt && <option value={pid}>{proj.name}</option>}</select>
        <select className={sel} aria-label={t('Lọc theo ưu tiên')} value={prio} onChange={F('prio')}><option value="">{t('Mọi ưu tiên')}</option>{([1, 2, 3] as const).map((p) => <option key={p} value={p}>{t(PRIO[p])}</option>)}</select>
        <select className={sel} aria-label={t('Lọc theo trạng thái')} value={st} onChange={F('status')}><option value="">{t('Mọi trạng thái')}</option>{DEFAULT_STATUSES.map((s) => <option key={s.id} value={s.kind}>{t(s.name)}</option>)}</select>
        {labels.length > 0 && <select className={sel} aria-label={t('Lọc theo nhãn')} value={label} onChange={F('label')}><option value="">{t('Mọi nhãn')}</option>{labels.map((l) => <option key={l}>{l}</option>)}</select>}
      </div>
      {view === 'kanban' ? <Kanban tasks={list} project={proj} /> : view === 'month' ? <Month tasks={list} pid={pid} /> : view === 'week' ? <Week tasks={list} pid={pid} /> : <List tasks={list} pid={pid} />}
    </div>
  )
}

function ProjectHead({ p, tasks }: { p: Project; tasks: Task[] }) {
  const now = useNow(), goal = useAll('goal').find((g) => g.id === p.goalId), done = tasks.filter((x) => x.completedAt).length, late = tasks.filter((x) => !x.completedAt && x.dueDate && x.dueDate < now.day).length
  const wait = tasks.filter((x) => kindOf(x, p) === 'waiting').length, pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0
  return (
    <div className="mb-3 rounded-2xl p-4" style={{ background: tint(p) }}>
      <p className="text-sm font-semibold">{[p.client, p.dueDate && t('Hạn') + ' ' + dmy(p.dueDate), t('{n}% xong', { n: pct }), late > 0 && t('{n} việc trễ', { n: late }), wait > 0 && t('{n} việc chờ phản hồi', { n: wait })].filter(Boolean).join(' · ')}</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-card"><div className="h-full bg-brand" style={{ width: pct + '%' }} /></div>
      {goal && !goal.deletedAt && <button className="mt-1 flex min-h-11 items-center gap-1.5 text-sm font-semibold underline" onClick={() => go('/goals?year=' + goal.year)}><Target size={16} />{goal.title}</button>}
      {p.goal && <p className="mt-2 text-sm">{t('Kết quả cần đạt')}: {p.goal}</p>}
      {p.note && <p className="mt-1 whitespace-pre-wrap text-sm">{p.note}</p>}
    </div>
  )
}

function List({ tasks, pid }: { tasks: Task[]; pid: string }) {
  const now = useNow(), pm = useProjectMap(), { q } = useRoute(), by = (q.get('group') ?? 'date') as 'date' | 'project' | 'status'
  const groups = useMemo(() => {
    const m = new Map<string, { title: string; order: string; items: Task[]; color?: string }>()
    const put = (key: string, title: string, order: string, x: Task, color?: string) => { let g = m.get(key); if (!g) m.set(key, (g = { title, order, items: [], color })); g.items.push(x) }
    const we = addDays(weekStart(now.day), 6)
    for (const x of tasks) {
      const p = pm.get(x.projectId ?? '')
      if (x.completedAt && by !== 'status') { put('done', t('Đã xong'), 'z', x); continue }
      if (by === 'project') put(p?.id ?? '-', p?.name ?? t('Không có dự án'), p ? 'a' + p.createdAt : 'y', x, tint(p))
      else if (by === 'status') { const s = statusOf(x, p); put(pid ? s.id : s.kind, pid ? t(s.name) : t(DEFAULT_STATUSES.find((d) => d.kind === s.kind)!.name), pid ? String(statusesOf(p).indexOf(s)) : String(DEFAULT_STATUSES.findIndex((d) => d.kind === s.kind)), x) }
      else {
        const d = calDate(x)
        if (!d) put('none', t('Chưa có ngày'), 'y', x)
        else if (d < now.day && x.dueDate) put('late', t('Trễ hạn'), 'a', x)
        else if (d <= now.day) put('today', t('Hôm nay'), 'b', x)
        else if (d === addDays(now.day, 1)) put('tm', t('Ngày mai'), 'c', x)
        else if (d <= we) put('week', t('Tuần này'), 'd', x)
        else if (d <= addDays(we, 7)) put('next', t('Tuần sau'), 'e', x)
        else put('later', t('Sau đó'), 'f', x)
      }
    }
    const c = compareTasks(now.day)
    return [...m.entries()].sort((a, b) => (a[1].order < b[1].order ? -1 : 1)).map(([k, g]) => ({ k, ...g, items: g.items.sort(c) }))
  }, [tasks, by, now.day, pm, pid])
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2"><SelectButton tasks={tasks} /><label className="inline-flex items-center gap-2 text-sm text-mut">{t('Nhóm theo')}<select className="min-h-11 rounded-full border border-line bg-card px-3 text-sm! font-semibold text-ink" value={by} onChange={(e) => setQuery({ group: e.target.value }, true)}><option value="date">{t('ngày')}</option><option value="project">{t('dự án')}</option><option value="status">{t('trạng thái')}</option></select></label></div>
      {!tasks.length && <Empty icon={<Plus />} title={t('Chưa có việc nào ở đây')}>{t('Bấm nút + để thêm việc.')}</Empty>}
      {groups.map((g) => (
        <details key={by + g.k} open={g.k !== 'done'} className="mb-4">
          <summary className={'flex min-h-11 cursor-pointer items-center gap-2 font-bold ' + (g.k === 'late' ? 'text-hot' : '')}>{g.color && <span className="size-3.5 rounded-full border border-line" style={{ background: g.color }} />}{g.title}<span className="text-sm font-semibold text-mut">{g.items.length}</span></summary>
          <TaskList tasks={g.items} />
        </details>
      ))}
    </div>
  )
}

const CAP = 40
function Column({ s, items, pid, byKind }: { s: Status; items: Task[]; pid: string; byKind: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'col:' + s.id, data: byKind ? { kind: s.kind } : { status: s.id } })
  const pm = useProjectMap(), now = useNow(), sel = picked.use(), [n, setN] = useState(CAP)
  return (
    <section ref={setNodeRef} data-over={isOver} className="drop flex w-[min(74vw,280px)] flex-none snap-start flex-col rounded-2xl bg-soft p-2 md:w-auto md:min-w-52 md:flex-1" aria-label={t(s.name)}>
      <h2 className="px-1 pb-2 pt-1 font-bold">{t(s.name)} <span className="font-semibold text-mut">{items.length}</span></h2>
      <div className="grid content-start gap-2">{items.slice(0, n).map((x) => <TaskCard key={x.id} task={x} project={pm.get(x.projectId ?? '')} day={now.day} time={now.time} isPicked={sel.has(x.id)} />)}</div>
      {items.length > n && <button className="btn mt-2" onClick={() => setN(n + CAP)}>{t('Hiện thêm {n} việc', { n: Math.min(CAP, items.length - n) })}</button>}
      {s.kind !== 'done' && <button className="mt-1 flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-bold text-leaf" onClick={() => sheet.set({ type: 'quick', preset: { status: s.id, ...(pid ? { projectId: pid } : {}) } })}><Plus size={16} />{t('Thêm việc')}</button>}
    </section>
  )
}
function Kanban({ tasks, project }: { tasks: Task[]; project?: Project }) {
  const now = useNow(), pm = useProjectMap(), cols = project ? statusesOf(project) : DEFAULT_STATUSES
  const by = useMemo(() => { const m: Record<string, Task[]> = {}; for (const x of [...tasks].sort(compareTasks(now.day))) { const s = statusOf(x, pm.get(x.projectId ?? '')); (m[project ? s.id : s.kind] ??= []).push(x) } return m }, [tasks, project, pm, now.day])
  return <div className="scrollx -mx-4 flex snap-x scroll-px-4 items-stretch gap-3 px-4 pb-3 md:mx-0 md:snap-none md:px-0">{cols.map((s) => <Column key={s.id} s={s} pid={project?.id ?? ''} byKind={!project} items={by[project ? s.id : s.kind] ?? []} />)}</div>
}

function Day({ d, children, className, onClick, label }: { d: string; children: ReactNode; className: string; onClick?: () => void; label?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'day:' + d, data: { date: d } })
  return <div ref={setNodeRef} data-over={isOver} data-date={d} className={'drop ' + className} onClick={onClick} role={label ? 'group' : undefined} aria-label={label}>{children}</div>
}
const byDay = (tasks: Task[], day: string) => { const m = new Map<string, Task[]>(); for (const x of [...tasks].sort(compareTasks(day))) { const d = calDate(x); if (d) m.set(d, [...(m.get(d) ?? []), x]) } return m }
function Pager({ title, prev, next, home }: { title: string; prev: () => void; next: () => void; home: () => void }) {
  return <div className="mb-2 flex items-center gap-1"><h2 className="flex-1 text-lg font-bold">{title}</h2><button className="btn min-h-11 px-3! text-sm!" onClick={home}>{t('Hôm nay')}</button><button className="icon" aria-label={t('Trước')} onClick={prev}><ChevronLeft /></button><button className="icon" aria-label={t('Sau')} onClick={next}><ChevronRight /></button></div>
}

function Week({ tasks, pid }: { tasks: Task[]; pid: string }) {
  const now = useNow(), pm = useProjectMap(), sel = picked.use(), { q } = useRoute()
  const s = weekStart(q.get('d') ?? now.day), m = useMemo(() => byDay(tasks, now.day), [tasks, now.day])
  const all = Array.from({ length: 7 }, (_, i) => m.get(addDays(s, i)) ?? []).flat(), done = all.filter((x) => x.completedAt).length
  const nav = (d: string | null) => setQuery({ d }, true)
  return (
    <div>
      <Pager title={t('Tuần {a} – {b}', { a: dm(s), b: dm(addDays(s, 6)) })} home={() => nav(null)} prev={() => nav(addDays(s, -7))} next={() => nav(addDays(s, 7))} />
      <p className="mb-2 text-sm text-mut">{t('{a} việc, {b} đã xong', { a: all.length, b: done })}</p>
      <div className="grid gap-2 md:grid-cols-[repeat(7,minmax(76px,1fr))] md:gap-1.5 md:overflow-x-auto md:pb-2">
        {Array.from({ length: 7 }, (_, i) => { const d = addDays(s, i), items = m.get(d) ?? [], isT = d === now.day; return (
          <Day key={d} d={d} label={`${t(LONGDAYS[i])} ${dm(d)}`} className="flex flex-col gap-1.5 rounded-xl border border-line p-1.5 md:min-h-[52dvh] md:p-1">
            <h3 className={'rounded-lg px-1.5 py-1 text-sm font-bold ' + (isT ? 'bg-rose text-white' : '')}>{t(DAYNAMES[i])} {dm(d)}</h3>
            {items.slice(0, 30).map((x) => <TaskCard key={x.id} task={x} project={pm.get(x.projectId ?? '')} day={now.day} time={now.time} isPicked={sel.has(x.id)} small />)}
            {items.length > 30 && <span className="text-xs text-mut">+{items.length - 30}</span>}
            <button className="grid min-h-11 w-full place-items-center rounded-lg text-leaf" aria-label={t('Thêm việc ngày {d}', { d: dm(d) })} onClick={() => sheet.set({ type: 'quick', preset: { dueDate: d, ...(pid ? { projectId: pid } : {}) } })}><Plus size={18} /></button>
          </Day>) })}
      </div>
    </div>
  )
}

function Month({ tasks, pid }: { tasks: Task[]; pid: string }) {
  const now = useNow(), pm = useProjectMap(), sel = picked.use(), { q } = useRoute(), cur = q.get('d') ?? now.day
  const first = cur.slice(0, 8) + '01', s = weekStart(first), m = useMemo(() => byDay(tasks, now.day), [tasks, now.day])
  const rows = Math.ceil((dow(first) - 1 + new Date(Date.UTC(+cur.slice(0, 4), +cur.slice(5, 7), 0)).getUTCDate()) / 7)
  const nav = (d: string | null) => setQuery({ d }, true), day = m.get(cur) ?? []
  return (
    <div>
      <Pager title={t('Tháng {m}/{y}', { m: +cur.slice(5, 7), y: cur.slice(0, 4) })} home={() => nav(null)} prev={() => nav(addMonths(first, -1))} next={() => nav(addMonths(first, 1))} />
      <div className="grid grid-cols-7 text-center text-xs font-bold text-mut">{DAYNAMES.map((n) => <span key={n} className="py-1">{t(n)}</span>)}</div>
      <div className="grid grid-cols-7 overflow-hidden rounded-2xl border border-line">
        {Array.from({ length: rows * 7 }, (_, i) => { const d = addDays(s, i), items = m.get(d) ?? [], out = d.slice(0, 7) !== cur.slice(0, 7); return (
          <Day key={d} d={d} className={'calcell min-h-14 min-w-0 border-b border-r border-line p-0.5 md:min-h-[104px] md:p-1 ' + (out ? 'bg-soft ' : '') + (d === cur ? 'shadow-[inset_0_0_0_2px_var(--leaf)]' : '')}>
            <button className="flex min-h-11 w-full flex-col items-center gap-0.5 rounded-lg md:pointer-fine:min-h-7 md:items-start" aria-label={`${dm(d)}, ${t('{n} việc', { n: items.length })}`} aria-pressed={d === cur} onClick={() => nav(d)}>
              <span className={'grid size-6 place-items-center rounded-full text-sm ' + (d === now.day ? 'bg-rose font-bold text-white' : out ? 'text-mut' : 'font-semibold')}>{+d.slice(8)}</span>
              <span className="flex gap-0.5 md:hidden">{items.slice(0, 3).map((x) => <span key={x.id} className="size-1.5 rounded-full" style={{ background: x.completedAt ? 'var(--edge)' : x.dueDate && x.dueDate < now.day ? 'var(--hot)' : 'var(--leaf)' }} />)}</span>
            </button>
            <div className="hidden gap-1 md:grid">{items.slice(0, 3).map((x) => <TaskCard key={x.id} task={x} project={pm.get(x.projectId ?? '')} day={now.day} time={now.time} isPicked={sel.has(x.id)} small />)}
              {items.length > 3 && <button className="pointer-fine:min-h-7 min-h-11 px-1 text-xs font-bold text-leaf" onClick={() => nav(d)}>{t('+{n} việc nữa', { n: items.length - 3 })}</button>}</div>
          </Day>) })}
      </div>
      <section className="mt-4" aria-label={dm(cur)}>
        <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">{t(LONGDAYS[dow(cur) - 1])}, {dmy(cur)}</h2><button className="btn min-h-11 px-3! text-sm!" onClick={() => sheet.set({ type: 'quick', preset: { dueDate: cur, ...(pid ? { projectId: pid } : {}) } })}><Plus size={16} />{t('Thêm việc')}</button></div>
        {day.length ? <TaskList key={cur} tasks={day} /> : <p className="text-sm text-mut">{t('Không có việc nào trong ngày này.')}</p>}
      </section>
    </div>
  )
}

export function useInbox() { const a = useTasks(); return useMemo(() => a.filter((x) => !x.completedAt && !calDate(x) && !x.planDate).sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1)), [a]) }
export function Inbox() {
  const items = useInbox(), now = useNow(), projects = useProjects()
  return (
    <div>
      <div className="flex items-center justify-between gap-2"><h1 className="text-2xl font-extrabold">{t('Chưa xếp ngày')}</h1><SelectButton tasks={items} /></div>
      <p className="mb-4 text-sm text-mut">{t('Việc chưa có ngày nằm ở đây. Cho mỗi việc một ngày là xong.')}</p>
      {!items.length && <Empty icon={<InboxIcon />} title={t('Không còn việc nào chưa xếp ngày')}>{t('Mọi việc đều đã có ngày.')}</Empty>}
      <div className="grid gap-4">{items.slice(0, 100).map((x) => (
        <div key={x.id}>
          <TaskList tasks={[x]} />
          <div className="scrollx mt-1.5 flex gap-2 pb-1">
            {[['Hôm nay', now.day], ['Ngày mai', addDays(now.day, 1)], ['Cuối tuần', dow(now.day) >= 6 ? now.day : addDays(weekStart(now.day), 5)], ['Tuần sau', addDays(weekStart(now.day), 7)]].map(([l, d]) => <button key={l} className="chip min-h-11 flex-none px-3.5" onClick={() => moveTo([x.id], d)}>{t(l)}</button>)}
            <button className="chip min-h-11 flex-none px-3.5" onClick={() => sheet.set({ type: 'reschedule', ids: [x.id] })}>{t('Chọn ngày')}</button>
            {!x.projectId && projects.length > 0 && <button className="chip min-h-11 flex-none px-3.5" onClick={() => openTask(x.id)}>{t('Chọn dự án')}</button>}
          </div>
        </div>
      ))}</div>
    </div>
  )
}
