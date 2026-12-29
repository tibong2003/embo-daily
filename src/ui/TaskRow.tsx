import { useDraggable } from '@dnd-kit/core'
import { CalendarClock, Check, ListChecks, MoonStar, Repeat, Sun, Trash2 } from 'lucide-react'
import { memo, useRef, type MouseEvent, type PointerEvent } from 'react'
import { planFor, postpone, setDone, trash } from '../data/actions'
import type { Project, Task } from '../data/types'
import { addDays } from '../lib/dates'
import { t } from '../lib/i18n'
import { CheckBox, DueText, PriorityChip, ProjectChip, tint } from './bits'
import { dragging, openTask, picked, picking, sheet } from './state'

let anchor: string | null = null
export function togglePick(id: string) { picked.set((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n }); anchor = id }
/** Nhấp thường mở chi tiết; ⌘/Ctrl chọn thêm; Shift chọn cả dải theo thứ tự trên màn hình; đang chọn thì chạm là chọn. */
function activate(e: MouseEvent, id: string) {
  if (e.shiftKey && anchor) {
    const ids = [...document.querySelectorAll<HTMLElement>('main [data-task-id]')].map((x) => x.dataset.taskId!)
    const [a, b] = [ids.indexOf(anchor), ids.indexOf(id)].sort((x, y) => x - y)
    if (a >= 0) return picked.set((s) => new Set([...s, ...ids.slice(a, b + 1)]))
  }
  if (e.metaKey || e.ctrlKey || e.shiftKey || picked.get().size || picking.get()) return togglePick(id)
  anchor = id
  openTask(id)
}

interface P { task: Task; project?: Project; day: string; time: string; isPicked: boolean; isOpen: boolean; scope?: string }

export const TaskRow = memo(function TaskRow({ task, project, day, time, isPicked, isOpen, scope = 'l' }: P) {
  const face = useRef<HTMLDivElement>(null), under = useRef<HTMLDivElement>(null)
  const sw = useRef<{ x: number; y: number; dx: number; on: boolean; id: number } | null>(null)
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: scope + ':' + task.id, data: { task: task.id } })
  const done = !!task.completedAt

  const paint = (dx: number) => {
    face.current!.style.transform = dx ? `translateX(${dx}px)` : ''
    const u = under.current!
    u.style.background = dx > 0 ? 'var(--brand)' : '#8a5a00'
    u.style.justifyContent = dx > 0 ? 'flex-start' : 'flex-end'
    u.dataset.side = dx > 0 ? 'done' : dx < 0 ? 'move' : ''
    u.style.visibility = dx ? 'visible' : 'hidden'
    ;(u.children[0] as HTMLElement).hidden = dx <= 0
    ;(u.children[1] as HTMLElement).hidden = dx >= 0
  }
  const down = (e: PointerEvent) => { if (e.pointerType !== 'mouse') sw.current = { x: e.clientX, y: e.clientY, dx: 0, on: false, id: e.pointerId } }
  const move = (e: PointerEvent) => {
    const s = sw.current
    if (!s || s.id !== e.pointerId || dragging.get()) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (!s.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { sw.current = null; return }
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.3) return
      s.on = true
      face.current!.classList.add('swiping')
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    s.dx = Math.max(-160, Math.min(160, dx))
    paint(s.dx)
  }
  const end = (e: PointerEvent) => {
    const s = sw.current
    sw.current = null
    if (!s?.on) return
    face.current!.classList.remove('swiping')
    paint(0)
    if (e.type === 'pointercancel') return
    if (s.dx > 88) setDone([task.id], !done)
    else if (s.dx < -88) sheet.set({ type: 'reschedule', ids: [task.id] })
  }
  const steps = task.checklist.length
  return (
    <div ref={setNodeRef} {...listeners} className="row" data-task-id={task.id} data-picked={isPicked} data-open={isOpen} style={{ opacity: isDragging ? 0.4 : 1 }}
      onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => { if (sw.current || dragging.get()) e.preventDefault() }}>
      <div ref={under} className="under" style={{ visibility: 'hidden' }} aria-hidden>
        <span hidden className="inline-flex items-center gap-2"><Check size={18} />{done ? t('Mở lại') : t('Xong')}</span>
        <span hidden className="inline-flex items-center gap-2">{t('Dời')}<CalendarClock size={18} /></span>
      </div>
      <div ref={face} className="face">
        <CheckBox done={done} label={t('Xong') + ': ' + task.title} onClick={() => setDone([task.id], !done)} />
        <button data-main className="min-w-0 flex-1 rounded-xl py-2.5 pr-3" onClick={(e) => activate(e, task.id)} aria-pressed={isPicked || undefined}>
          <span className={'block font-semibold leading-snug wrap-anywhere ' + (done ? 'text-mut line-through' : '')}>{task.title || t('(chưa đặt tên)')}</span>
          {task.nextStep && !done && <span className="mt-0.5 block truncate text-sm text-mut">{t('Bước tiếp theo')}: {task.nextStep}</span>}
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 empty:hidden">
            {project && <ProjectChip p={project} />}
            {!done && <PriorityChip p={task.priority} />}
            <DueText task={task} day={day} time={time} />
            {task.repeat && <Repeat size={14} className="text-mut" aria-label={t('Lặp lại')} />}
            {steps > 0 && <span className="inline-flex items-center gap-1 text-xs text-mut"><ListChecks size={14} />{task.checklist.filter((c) => c.done).length}/{steps}</span>}
            {task.duration && <span className="text-xs text-mut">{t('{n} phút', { n: task.duration })}</span>}
          </span>
        </button>
        <div className="quick absolute right-1 top-1/2 -translate-y-1/2 rounded-xl border border-line bg-card shadow-sm" onPointerDown={(e) => e.stopPropagation()}>
          {!done && task.planDate !== day && <button className="icon" title={t('Làm hôm nay')} aria-label={t('Làm hôm nay')} onClick={() => planFor([task.id], day)}><Sun size={18} /></button>}
          {!done && <button className="icon" title={t('Dời sang mai')} aria-label={t('Dời sang mai')} onClick={() => postpone([task.id], addDays(day, 1))}><MoonStar size={18} /></button>}
          <button className="icon text-hot" title={t('Xoá')} aria-label={t('Xoá')} onClick={() => trash([task.id])}><Trash2 size={18} /></button>
        </div>
      </div>
    </div>
  )
})

/** Thẻ gọn cho Kanban và Lịch */
export const TaskCard = memo(function TaskCard({ task, project, day, time, isPicked, small }: Omit<P, 'isOpen'> & { small?: boolean }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: 'c:' + task.id, data: { task: task.id } })
  const done = !!task.completedAt, n = task.checklist.length, k = task.checklist.filter((c) => c.done).length
  return (
    <button ref={setNodeRef} {...listeners} data-main data-task-id={task.id} data-picked={isPicked} className="tcard" aria-pressed={isPicked || undefined}
      style={{ borderLeftColor: project ? tint(project) : 'var(--line)', opacity: isDragging ? 0.4 : 1 }} onClick={(e) => activate(e, task.id)}
      onContextMenu={(e) => { if (dragging.get()) e.preventDefault() }}>
      <span className={(small ? 'text-sm ' : '') + 'block font-semibold leading-snug wrap-anywhere ' + (done ? 'text-mut line-through' : '')}>{task.title || t('(chưa đặt tên)')}</span>
      {!small && project && <span className="mt-0.5 block truncate text-xs text-mut">{project.name}</span>}
      {!small && task.nextStep && !done && <span className="mt-0.5 block truncate text-xs text-mut">→ {task.nextStep}</span>}
      <span className="mt-1 flex flex-wrap items-center gap-1.5 empty:hidden">
        {!done && !small && <PriorityChip p={task.priority} />}
        {small ? !done && (task.dueDate && task.dueDate < day ? <DueText task={task} day={day} /> : (task.priority === 1 || task.dueTime) && <span className="text-xs text-mut">{task.priority === 1 && <b className="text-hot">{t('Cao')} </b>}{task.dueTime}</span>) : <DueText task={task} day={day} time={time} />}
      </span>
      {!small && n > 0 && <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line"><span className="block h-full bg-brand" style={{ width: `${(k / n) * 100}%` }} /></span>}
    </button>
  )
})
