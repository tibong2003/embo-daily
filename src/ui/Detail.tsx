import { AlarmClock, ArrowLeft, CalendarPlus, Check, ExternalLink, Play, Plus, RotateCcw, Sun, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { editTasks, offerUndo, planFor, postpone, setDone, setStatus, snooze, start, trash, uid, useAll, useNow, useProjects } from '../data/actions'
import { store } from '../data/session'
import type { Priority, Repeat, Task } from '../data/types'
import { addDays, dmy, dow, instant, nowTime, toDay } from '../lib/dates'
import { t } from '../lib/i18n'
import { googleLink } from '../lib/ics'
import { statusesOf } from '../lib/tasks'
import { safeUrl } from '../lib/text'
import { CheckBox, DueText, PRIO } from './bits'
import { StepsAi } from './Assist'
import { FocusButton } from './Focus'
import { openTask, useRoute } from './state'

export const REMINDS: [string, string][] = [['', 'Không nhắc'], ['0', 'Đúng giờ hạn'], ['10', 'Trước 10 phút'], ['30', 'Trước 30 phút'], ['60', 'Trước 1 giờ'], ['120', 'Trước 2 giờ'], ['1440', 'Trước 1 ngày'], ['2880', 'Trước 2 ngày']]
export const remindLabel = (m: number) => { const f = REMINDS.find(([v]) => v === String(m)); return f ? t(f[1]) : m % 1440 === 0 ? t('Trước {n} ngày', { n: m / 1440 }) : m % 60 === 0 ? t('Trước {n} giờ', { n: m / 60 }) : t('Trước {n} phút', { n: m }) }
export const DAYNAMES = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
export const repeatLabel = (r: Repeat | null) => !r ? t('Không lặp') : r.freq === 'daily' ? t('Hằng ngày') : r.freq === 'weekly' ? t('Hằng tuần') + ': ' + r.days.map((d) => t(DAYNAMES[d - 1])).join(', ') : r.freq === 'monthly' ? t('Ngày {n} hằng tháng', { n: r.day }) : t('{n} ngày sau khi xong', { n: r.n })

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="grid min-h-11 grid-cols-[104px_minmax(0,1fr)] items-center gap-2 text-sm"><span className="text-mut">{label}</span>{children}</label>
)

/** Ô chữ lưu theo từng phím (không mất khi app bị đóng); rời ô thì cho hoàn tác cả lần sửa. */
function Text({ task, field, area, className = 'field', ...rest }: { task: Task; field: 'title' | 'nextStep' | 'note' | 'link'; area?: boolean; className?: string; placeholder?: string; 'aria-label': string; inputMode?: 'url' }) {
  const from = useRef(task[field])
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { const e = ref.current; if (e && field === 'title') { e.style.height = 'auto'; e.style.height = e.scrollHeight + 'px' } }, [task[field]])
  const p = {
    className, value: task[field], maxLength: field === 'note' ? 50000 : 2000, ...rest,
    onFocus: () => { from.current = task[field] },
    onChange: (e: { target: { value: string } }) => { store().mutate([{ kind: 'task', id: task.id, patch: { [field]: field === 'title' ? e.target.value.replace(/\n/g, ' ') : e.target.value } }]) },
    onBlur: () => { const old = from.current; if (old !== store().get('task', task.id)?.[field]) offerUndo(t('Đã lưu thay đổi'), [{ kind: 'task', id: task.id, existed: true, patch: { [field]: old } }]) },
  }
  return area ? <textarea ref={ref} rows={field === 'title' ? 1 : 5} data-field={field} {...p} /> : <input data-field={field} {...p} />
}

export function Detail() {
  const id = useRoute().q.get('task')
  useAll('task')
  const task = store().get('task', id)
  const box = useRef<HTMLElement>(null)
  useEffect(() => { box.current?.scrollTo(0, 0) }, [id])
  if (!task || task.deletedAt) return (
    <aside className="detail detail-empty" aria-label={t('Chi tiết việc')}>
      <p className="mt-2 font-bold">{t('Chọn một việc để xem chi tiết')}</p>
      <ul className="mt-4 grid gap-2.5 text-sm text-mut">
        {[['N', 'việc mới'], ['J / K', 'di chuyển'], ['E', 'sửa'], ['⌘↵', 'xong'], ['1–3', 'ưu tiên'], ['⌘K', 'tìm, ra lệnh'], ['?', 'mọi phím tắt']].map(([k, l]) => <li key={k}><span className="kbd mr-2">{k}</span>{t(l)}</li>)}
      </ul>
    </aside>
  )
  return <aside ref={box} className="detail" aria-label={t('Chi tiết việc')}><Body key={task.id} task={task} /></aside>
}

function Body({ task }: { task: Task }) {
  const projects = useProjects(true), now = useNow(), [step, setStep] = useState(''), [label, setLabel] = useState('')
  const project = projects.find((p) => p.id === task.projectId), done = !!task.completedAt
  const set = (patch: Partial<Task>, text = t('Đã lưu thay đổi')) => editTasks([task.id], patch, text)
  const quiet = (patch: Partial<Task>) => editTasks([task.id], patch)
  const url = safeUrl(task.link), sel = 'field text-sm'
  const status = statusesOf(project), gcal = googleLink(task)
  const rep = task.repeat
  const setRep = (v: string) => {
    const d = task.dueDate ?? now.day
    set({ repeat: v === '' ? null : v === 'daily' ? { freq: 'daily' } : v === 'weekly' ? { freq: 'weekly', days: [dow(d)] } : v === 'monthly' ? { freq: 'monthly', day: +d.slice(8) } : { freq: 'after', n: 7 }, ...(v && !task.dueDate ? { dueDate: d } : {}) })
  }
  const fixedAt = task.remindBefore === null && task.remindAt ? new Date(task.remindAt) : null
  const addStep = () => { if (step.trim()) quiet({ checklist: [...task.checklist, { id: uid().slice(0, 8), t: step.trim(), done: false }] }); setStep('') }
  const addLabel = () => { const l = label.trim().replace(/^@/, ''); if (l && !task.labels.includes(l)) quiet({ labels: [...task.labels, l] }); setLabel('') }

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-2 flex items-center gap-1">
        <button className="icon hide-xl -ml-2" aria-label={t('Quay lại')} onClick={() => openTask(null)}><ArrowLeft size={22} /></button>
        <DueText task={task} day={now.day} time={now.time} />
        <span className="flex-1" />
        <button className="icon text-hot" aria-label={t('Xoá việc')} title={t('Xoá việc')} onClick={() => { trash([task.id]); openTask(null) }}><Trash2 size={20} /></button>
        <button className="icon only-side -mr-2" aria-label={t('Đóng')} onClick={() => openTask(null)}><X size={20} className="mx-auto" /></button>
      </div>
      <div className="flex items-start">
        <span className="-ml-2.5"><CheckBox done={done} size={24} label={t('Xong') + ': ' + task.title} onClick={() => setDone([task.id], !done)} /></span>
        <Text task={task} field="title" area aria-label={t('Tên việc')} placeholder={t('Tên việc')} className="bare mt-1.5 w-full resize-none overflow-hidden bg-transparent text-lg font-bold outline-none" />
      </div>

      <div className="my-3 flex flex-wrap gap-2">
        {done ? <button className="btn" onClick={() => setDone([task.id], false)}><RotateCcw size={18} />{t('Mở lại')}</button> : <>
          <button className="btn pri" onClick={() => setDone([task.id], true)}><Check size={18} />{t('Xong')}</button>
          {status.find((s) => s.id === task.status)?.kind !== 'doing' && <button className="btn" onClick={() => start(task.id)}><Play size={16} />{t('Bắt đầu')}</button>}
          <FocusButton id={task.id} title={task.title} />
          {task.planDate && task.planDate <= now.day
            ? <button className="btn" onClick={() => planFor([task.id], null)}><Sun size={18} />{t('Bỏ khỏi hôm nay')}</button>
            : <button className="btn" onClick={() => planFor([task.id], now.day)}><Sun size={18} />{t('Làm hôm nay')}</button>}
          <button className="btn" onClick={() => postpone([task.id], addDays(now.day, 1))}>{t('Dời sang mai')}</button>
        </>}
      </div>

      <div className="card mb-4 grid gap-1 px-3 py-2">
        <Line label={t('Dự án')}><select className={sel} value={task.projectId ?? ''} onChange={(e) => set({ projectId: e.target.value || null })}><option value="">{t('Không có dự án')}</option>{projects.filter((p) => !p.archivedAt || p.id === task.projectId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Line>
        <Line label={t('Trạng thái')}><select className={sel} value={status.some((s) => s.id === task.status) ? task.status : done ? 'done' : 'todo'} onChange={(e) => setStatus([task.id], e.target.value)}>{status.map((s) => <option key={s.id} value={s.id}>{t(s.name)}</option>)}</select></Line>
        <Line label={t('Ưu tiên')}><select className={sel} value={task.priority ?? ''} onChange={(e) => set({ priority: (+e.target.value || null) as Priority | null })}><option value="">{t('Chưa đặt')}</option>{([1, 2, 3] as const).map((p) => <option key={p} value={p}>{t(PRIO[p])}</option>)}</select></Line>
        <Line label={t('Bắt đầu từ')}><input type="date" className={sel} value={task.startDate ?? ''} onChange={(e) => set({ startDate: e.target.value || null })} /></Line>
        <Line label={t('Hạn')}><input type="date" className={sel} value={task.dueDate ?? ''} onChange={(e) => set({ dueDate: e.target.value || null })} /></Line>
        {task.dueDate && <Line label={t('Giờ hạn')}><input type="time" className={sel} value={task.dueTime ?? ''} onChange={(e) => set({ dueTime: e.target.value || null })} /></Line>}
        <Line label={t('Thời lượng')}><select className={sel} value={task.duration ?? ''} onChange={(e) => set({ duration: +e.target.value || null })}><option value="">{t('Chưa ước tính')}</option>{[...new Set([5, 10, 15, 25, 30, 45, 60, 90, 120, 180, 240, 480, ...(task.duration ? [task.duration] : [])])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{t('{n} phút', { n })}</option>)}</select></Line>
        <Line label={t('Nhắc')}>
          <select className={sel} value={fixedAt ? 'at' : task.remindBefore ?? ''} onChange={(e) => {
            const v = e.target.value
            if (v === 'at') set({ remindBefore: null, remindAt: instant(task.dueDate ?? now.day, '09:00') })
            else if (v === '') set({ remindBefore: null, remindAt: null })
            else set({ remindBefore: +v, ...(task.dueDate ? {} : { dueDate: now.day }) })
          }}>
            {REMINDS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
            {task.remindBefore !== null && !REMINDS.some(([v]) => v === String(task.remindBefore)) && <option value={task.remindBefore}>{remindLabel(task.remindBefore)}</option>}
            <option value="at">{t('Vào giờ cố định')}</option>
          </select>
        </Line>
        {fixedAt && <Line label={t('Nhắc lúc')}><span className="grid grid-cols-[1.3fr_1fr] gap-2">
          <input type="date" aria-label={t('Ngày nhắc')} className={sel} value={toDay(fixedAt)} onChange={(e) => e.target.value && set({ remindAt: instant(e.target.value, nowTime(fixedAt)) })} />
          <input type="time" aria-label={t('Giờ nhắc')} className={sel} value={nowTime(fixedAt)} onChange={(e) => e.target.value && set({ remindAt: instant(toDay(fixedAt), e.target.value) })} /></span></Line>}
        <Line label={t('Lặp lại')}><select className={sel} value={rep?.freq ?? ''} onChange={(e) => setRep(e.target.value)}><option value="">{t('Không lặp')}</option><option value="daily">{t('Hằng ngày')}</option><option value="weekly">{t('Hằng tuần')}</option><option value="monthly">{t('Hằng tháng')}</option><option value="after">{t('Sau khi xong')}</option></select></Line>
        {rep?.freq === 'weekly' && <DayPick days={rep.days} set={(days) => days.length && set({ repeat: { freq: 'weekly', days } })} />}
        {rep?.freq === 'monthly' && <Line label={t('Vào ngày')}><input type="number" min={1} max={31} inputMode="numeric" className={sel} value={rep.day} onChange={(e) => { const n = +e.target.value; if (n >= 1 && n <= 31) set({ repeat: { freq: 'monthly', day: n } }) }} /></Line>}
        {rep?.freq === 'after' && <Line label={t('Số ngày')}><input type="number" min={1} max={999} inputMode="numeric" className={sel} value={rep.n} onChange={(e) => { const n = +e.target.value; if (n >= 1 && n <= 999) set({ repeat: { freq: 'after', n } }) }} /></Line>}
      </div>

      {!done && gcal && <a className="btn mb-4 w-full" href={gcal} target="_blank" rel="noopener noreferrer"><CalendarPlus size={18} />{t('Thêm vào Google Calendar')}</a>}
      {!done && task.remindAt && <div className="mb-4 flex flex-wrap items-center gap-2 text-sm"><AlarmClock size={18} className="text-leaf" />
        <span className="text-mut">{t('Nhắc {d} lúc {h}', { d: dmy(toDay(new Date(task.remindAt))), h: nowTime(new Date(task.remindAt)) })}</span>
        {[['10 phút', () => new Date(Date.now() + 6e5).toISOString()], ['1 giờ', () => new Date(Date.now() + 36e5).toISOString()], ['Tối nay', () => instant(now.day, now.time < '20:00' ? '20:00' : '22:00')], ['Ngày mai', () => instant(addDays(now.day, 1), '09:00')]].map(([l, f]) =>
          <button key={l as string} className="chip min-h-11 px-3" onClick={() => snooze(task.id, (f as () => string)())}>{t('Hoãn')} {t(l as string).toLowerCase()}</button>)}
      </div>}

      <h3 className="mb-1 text-sm font-bold">{t('Bước tiếp theo')}</h3>
      <Text task={task} field="nextStep" aria-label={t('Bước tiếp theo')} placeholder={t('Hành động cụ thể đầu tiên là gì?')} />

      <h3 className="mb-1 mt-4 text-sm font-bold">{t('Việc con')} {task.checklist.length > 0 && <span className="font-semibold text-mut">{task.checklist.filter((c) => c.done).length}/{task.checklist.length}</span>}</h3>
      {task.checklist.map((c, i) => (
        <div key={c.id} className="flex items-center">
          <span className="-ml-2.5"><CheckBox size={20} done={c.done} label={c.t} onClick={() => quiet({ checklist: task.checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)) })} /></span>
          <input className={'bare min-h-11 min-w-0 flex-1 bg-transparent ' + (c.done ? 'text-mut line-through' : '')} aria-label={t('Việc con {n}', { n: i + 1 })} value={c.t} onChange={(e) => quiet({ checklist: task.checklist.map((x) => (x.id === c.id ? { ...x, t: e.target.value } : x)) })} />
          <button className="icon -mr-2 text-mut" aria-label={t('Xoá') + ': ' + c.t} onClick={() => set({ checklist: task.checklist.filter((x) => x.id !== c.id) }, t('Đã xoá việc con'))}><X size={18} /></button>
        </div>
      ))}
      {!done && <StepsAi key={task.id} task={task} />}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addStep() }}><input className="field" value={step} onChange={(e) => setStep(e.target.value)} onBlur={addStep} placeholder={t('Thêm việc con')} aria-label={t('Thêm việc con')} enterKeyHint="done" /><button className="icon" aria-label={t('Thêm')}><Plus size={20} /></button></form>

      <h3 className="mb-1 mt-4 text-sm font-bold">{t('Ghi chú')}</h3>
      <Text task={task} field="note" area aria-label={t('Ghi chú')} placeholder={t('Viết thoải mái ở đây')} />
      <h3 className="mb-1 mt-4 text-sm font-bold">Link</h3>
      <div className="flex gap-2"><Text task={task} field="link" aria-label="Link" placeholder="https://" inputMode="url" />{url && <a className="icon text-leaf" href={url} target="_blank" rel="noopener noreferrer" aria-label={t('Mở link')}><ExternalLink size={20} /></a>}</div>
      <h3 className="mb-1 mt-4 text-sm font-bold">{t('Nhãn')}</h3>
      <div className="mb-2 flex flex-wrap gap-2 empty:hidden">{task.labels.map((l) => <button key={l} className="chip min-h-11 bg-lavender px-3" aria-label={t('Bỏ') + ' ' + l} onClick={() => quiet({ labels: task.labels.filter((x) => x !== l) })}>@{l}<X size={14} /></button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); addLabel() }}><input className="field" value={label} onChange={(e) => setLabel(e.target.value)} onBlur={addLabel} placeholder={t('Thêm nhãn')} aria-label={t('Thêm nhãn')} enterKeyHint="done" /></form>
    </div>
  )
}

export const DayPick = ({ days, set }: { days: number[]; set: (d: number[]) => void }) => (
  <div className="grid grid-cols-7 gap-1 py-1">{DAYNAMES.map((n, i) => {
    const on = days.includes(i + 1)
    return <button key={n} type="button" aria-pressed={on} className={'min-h-11 rounded-xl text-center text-sm font-bold ' + (on ? 'bg-brand text-white' : 'bg-soft text-mut')} onClick={() => set(on ? days.filter((d) => d !== i + 1) : [...days, i + 1].sort())}>{t(n)}</button>
  })}</div>
)
