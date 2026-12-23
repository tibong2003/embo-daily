import { DEFAULT_STATUSES, type Project, type Repeat, type Status, type StatusKind, type Task } from '../data/types'
import { addDays, addMonths, diffDays, dow, instant, minutes, weekStart } from './dates'

export const DEFAULT_MIN = 30
export const isDone = (t: Task) => !!t.completedAt
/** >0: trễ N ngày; <0: còn N ngày; null: không có hạn hoặc đã xong */
export const daysLate = (t: Task, day: string) => (t.dueDate && !t.completedAt ? diffDays(day, t.dueDate) : null)
export const isLate = (t: Task, day: string, time?: string) => {
  const n = daysLate(t, day)
  return n !== null && (n > 0 || (n === 0 && !!time && !!t.dueTime && t.dueTime < time))
}
export const statusesOf = (p?: Project | null): Status[] => p?.statuses ?? DEFAULT_STATUSES
export const statusOf = (t: Task, p?: Project | null): Status => {
  const list = statusesOf(p)
  return list.find((s) => s.id === t.status) ?? list.find((s) => s.id === (t.completedAt ? 'done' : 'todo'))!
}
export const kindOf = (t: Task, p?: Project | null): StatusKind => (t.completedAt ? 'done' : statusOf(t, p).kind)
/** Ngày hiển thị trên lịch */
export const calDate = (t: Task) => t.dueDate ?? t.startDate

/** Nhắc trước hạn; việc không có giờ thì tính từ 9:00 ngày đến hạn. */
export function remindInstant(t: Pick<Task, 'dueDate' | 'dueTime' | 'remindBefore'>): string | null {
  if (t.remindBefore === null || !t.dueDate) return null
  return new Date(Date.parse(instant(t.dueDate, t.dueTime ?? '09:00')) - t.remindBefore * 60000).toISOString()
}

/** Hạn kế tiếp, luôn sau cả hạn cũ lẫn ngày hoàn thành để không sinh việc đã trễ sẵn. */
export function nextDue(rep: Repeat, due: string | null, done: string): string {
  if (rep.freq === 'after') return addDays(done, rep.n)
  const from = due && due > done ? due : done
  if (rep.freq === 'daily') return addDays(from, 1)
  if (rep.freq === 'weekly') {
    for (let i = 1; i <= 7; i++) if (rep.days.includes(dow(addDays(from, i)))) return addDays(from, i)
    return addDays(from, 7)
  }
  const here = addMonths(from, 0, rep.day)
  return here > from ? here : addMonths(from, 1, rep.day)
}

/** Lần lặp kế tiếp có id suy ra được, nên hai thiết bị cùng sinh ra thì gộp thành một việc. */
export const nextId = (t: Task) => `${t.seriesId ?? t.id}~${t.occ + 1}`
export function nextOccurrence(t: Task, doneDay: string): Task | null {
  if (!t.repeat) return null
  const dueDate = nextDue(t.repeat, t.dueDate, doneDay)
  const shift = t.dueDate ? diffDays(dueDate, t.dueDate) : 0
  const base: Task = {
    ...t, id: nextId(t), seriesId: t.seriesId ?? t.id, occ: t.occ + 1, dueDate, status: 'todo', completedAt: null,
    startDate: t.startDate ? addDays(t.startDate, shift) : null, planDate: null, planTime: null,
    checklist: t.checklist.map((c) => ({ ...c, done: false })), createdAt: new Date().toISOString(), deletedAt: null,
  }
  base.remindAt = remindInstant(base)
  if (!base.remindAt && t.remindAt && t.dueDate) base.remindAt = new Date(Date.parse(t.remindAt) + shift * 86400000).toISOString()
  return base
}

const PR = (t: Task) => t.priority ?? 2.5
export function compareTasks(day: string) {
  return (a: Task, b: Task) => {
    if (!!a.completedAt !== !!b.completedAt) return a.completedAt ? 1 : -1
    if (a.completedAt && b.completedAt) return a.completedAt < b.completedAt ? 1 : -1
    const la = Math.max(0, daysLate(a, day) ?? 0), lb = Math.max(0, daysLate(b, day) ?? 0)
    if (!la !== !lb) return la ? -1 : 1
    const da = a.dueDate ?? '9999', db = b.dueDate ?? '9999'
    if (da !== db) return da < db ? -1 : 1
    if (PR(a) !== PR(b)) return PR(a) - PR(b)
    const ta = a.dueTime ?? '99', tb = b.dueTime ?? '99'
    if (ta !== tb) return ta < tb ? -1 : 1
    return a.createdAt < b.createdAt ? -1 : 1
  }
}

/** Điểm "nên làm ngay": hạn > ưu tiên > đã chọn cho hôm nay > ngắn thì dễ bắt đầu */
export function score(t: Task, day: string, time: string, kind: StatusKind): number {
  if (t.completedAt || t.deletedAt || kind === 'waiting' || kind === 'done') return -1
  if (t.startDate && t.startDate > day) return -1
  let s = t.priority ? { 1: 30, 2: 15, 3: 5 }[t.priority] : 10
  const late = daysLate(t, day)
  if (late !== null) {
    if (late > 0) s += 45 + Math.min(late, 10)
    else if (late === 0) {
      s += 35
      if (t.dueTime) { const left = minutes(t.dueTime) - minutes(time); s += left < 0 ? 25 : left <= 120 ? 20 : 0 }
    } else if (late >= -3) s += 12 + 3 * late
  }
  if (t.planDate && t.planDate <= day) s += 25
  if (t.planTime && t.planDate === day) { const left = minutes(t.planTime) - minutes(time); if (left <= 15 && left > -60) s += 25 }
  if (kind === 'doing') s += 12
  if (t.duration && t.duration <= 30) s += 4
  return s
}

export const inToday = (t: Task, day: string) =>
  !t.deletedAt && !t.completedAt && ((!!t.dueDate && t.dueDate <= day) || (!!t.planDate && t.planDate <= day))
export const doneOn = (t: Task, day: string, localDay: (iso: string) => string) => !!t.completedAt && !t.deletedAt && localDay(t.completedAt) === day
export function progress(tasks: Task[], day: string, localDay: (iso: string) => string) {
  const ws = weekStart(day), we = addDays(ws, 6)
  let dayDone = 0, dayAll = 0, weekDone = 0, weekAll = 0
  for (const t of tasks) {
    if (t.deletedAt) continue
    if (t.completedAt) {
      const d = localDay(t.completedAt)
      if (d === day) { dayDone++; dayAll++ }
      if (d >= ws && d <= we) { weekDone++; weekAll++ }
    } else {
      if (inToday(t, day)) dayAll++
      const c = t.planDate ?? calDate(t)
      if (c && c <= we) weekAll++
    }
  }
  return { dayDone, dayAll, week: weekAll ? Math.round((weekDone / weekAll) * 100) : 0 }
}
export const planned = (tasks: Task[]) => tasks.reduce((n, t) => n + (t.duration ?? DEFAULT_MIN), 0)
