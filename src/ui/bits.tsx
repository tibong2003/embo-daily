import { Check, X } from 'lucide-react'
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { Project, Task } from '../data/types'
import { dm } from '../lib/dates'
import { t } from '../lib/i18n'
import { daysLate } from '../lib/tasks'
import { sheet } from './state'

export const tint = (p?: Project | null) => `var(--${p?.color ?? 'soft'})`
export const PRIO = { 1: 'Cao', 2: 'Vừa', 3: 'Thấp' } as const
const PBG = { 1: 'bg-pink', 2: 'bg-yellow', 3: 'bg-sky' } as const

export function Modal({ title, children, onClose, top, focus }: { title: string; children: ReactNode; onClose?: () => void; top?: boolean; focus?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const close = onClose ?? (() => sheet.set(null))
  useLayoutEffect(() => {
    const d = ref.current!, prev = document.activeElement as HTMLElement | null
    if (!d.open) d.showModal()
    if (focus) d.querySelector<HTMLElement>(focus)?.focus()
    return () => { d.close(); prev?.focus?.({ preventScroll: true }) }
  }, [])
  return (
    <dialog ref={ref} className={'sheet' + (top ? ' top' : '')} aria-label={title} onCancel={(e) => { e.preventDefault(); close() }}
      onMouseDown={(e) => { if (e.target === ref.current) { const r = ref.current!.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) close() } }}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{title}</h2>
        <button className="icon -mr-2" aria-label={t('Đóng')} onClick={close}><X size={22} /></button>
      </div>
      {children}
    </dialog>
  )
}

export function CheckBox({ done, onClick, label, size = 22 }: { done: boolean; onClick: () => void; label: string; size?: number }) {
  return (
    <button role="checkbox" aria-checked={done} aria-label={label} className="icon" onClick={(e) => { e.stopPropagation(); onClick() }}>
      <span className="grid place-items-center rounded-[7px] border-2" style={{ width: size, height: size, borderColor: done ? '#1e5b3e' : 'var(--leaf)', background: done ? '#1e5b3e' : 'transparent' }}>
        {done && <Check size={size - 7} color="#fff" strokeWidth={3.5} />}
      </span>
    </button>
  )
}
export const PriorityChip = ({ p }: { p: Task['priority'] }) => (p ? <span className={'chip ' + PBG[p]}>{t(PRIO[p])}</span> : null)
export const ProjectChip = ({ p }: { p?: Project }) => (p ? <span className="chip" style={{ background: tint(p) }}><span className="truncate">{p.icon} {p.name}</span></span> : null)

export function DueText({ task, day, time }: { task: Task; day: string; time?: string }) {
  const n = daysLate(task, day)
  if (n === null) return task.completedAt && task.dueDate ? <span className="text-xs text-mut">{dm(task.dueDate)}</span> : null
  const hm = task.dueTime ? ` · ${task.dueTime}` : ''
  if (n > 0) return <span className="text-xs font-bold text-hot">{t('Trễ {n} ngày', { n })}</span>
  if (n === 0) {
    const past = task.dueTime && time && task.dueTime < time
    return <span className={'text-xs ' + (past ? 'font-bold text-hot' : 'font-semibold text-leaf')}>{past ? t('Quá giờ') : t('Hôm nay')}{hm}</span>
  }
  return <span className="text-xs text-mut">{n === -1 ? t('Ngày mai') : n >= -7 ? t('Còn {n} ngày', { n: -n }) : dm(task.dueDate!)}{hm}</span>
}

export function Ring({ value, total, size = 84 }: { value: number; total: number; size?: number }) {
  const r = size / 2 - 6, c = 2 * Math.PI * r, k = total ? value / total : 0
  return (
    <svg width={size} height={size} role="img" aria-label={t('Đã xong {a} trên {b} việc', { a: value, b: total })} className="flex-none">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="9" />
      {k > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * k} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      <text x="50%" y="50%" dy=".35em" textAnchor="middle" fill="#fff" fontWeight="800" fontSize={size / 4.4}>{value}/{total}</text>
    </svg>
  )
}

/** Nhãn bấm được: điều khiển gốc của hệ điều hành nằm trong suốt phía trên, nên iPhone/iPad mở đúng bộ chọn quen thuộc. */
export function PickChip({ label, value, icon, bg, onClear, children }: { label: string; value: string | null; icon: ReactNode; bg?: string; onClear?: () => void; children: ReactNode }) {
  return (
    <span className={'inline-flex max-w-full items-center rounded-full ' + (value ? '' : 'border border-dashed border-line text-mut')} style={value ? { background: `var(--${bg ?? 'soft'})` } : undefined}>
      <span className="relative inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold focus-within:outline-3 focus-within:outline-hot">
        {icon}<span className="truncate">{value ?? label}</span>{children}
      </span>
      {value && onClear && <button type="button" className="grid h-11 w-9 place-items-center rounded-full" aria-label={t('Bỏ') + ' ' + label} onClick={onClear}><X size={15} /></button>}
    </span>
  )
}
export const overlay: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }
export const showPicker = (e: React.MouseEvent<HTMLInputElement>) => { try { e.currentTarget.showPicker?.() } catch { /* trình duyệt tự mở */ } }

export const Empty = ({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) => (
  <div className="mx-auto flex max-w-sm flex-col items-center gap-2 px-4 py-10 text-center"><span className="text-leaf">{icon}</span><p className="font-bold">{title}</p><div className="text-sm text-mut">{children}</div></div>
)
export const Seg = <T extends string>({ value, set, opts, label }: { value: T; set: (v: T) => void; opts: [T, string][]; label: string }) => (
  <div className="seg" role="group" aria-label={label}>{opts.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => set(v)}>{l}</button>)}</div>
)
