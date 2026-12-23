import type { Habit, Project, Task } from '../data/types'
import { addDays, addMonths, daysInMonth, diffDays, toDay, weekStart } from './dates'
import { isMet, isSkip, scheduled, type LogMap } from './habits'
import { calDate } from './tasks'

const dayOf = (iso: string) => toDay(new Date(iso))
export const doneIn = (tasks: Task[], from: string, to: string) => tasks.filter((x) => { if (!x.completedAt || x.deletedAt) return false; const d = dayOf(x.completedAt); return d >= from && d <= to })
export interface Bin { from: string; to: string; n: number }
/** Việc xong theo ngày; khoảng dài hơn 35 ngày thì gộp theo tuần để cột không quá mảnh */
export function doneSeries(tasks: Task[], from: string, to: string): Bin[] {
  const weekly = diffDays(to, from) > 35, out: Bin[] = [], at = new Map<string, Bin>()
  for (let d = weekly ? weekStart(from) : from; d <= to; d = addDays(d, weekly ? 7 : 1)) { const end = weekly ? addDays(d, 6) : d, b = { from: d < from ? from : d, to: end > to ? to : end, n: 0 }; out.push(b); at.set(d, b) }
  for (const x of doneIn(tasks, from, to)) { const d = dayOf(x.completedAt!); at.get(weekly ? weekStart(d) : d)!.n++ }
  return out
}
/** Nhiều nhất 7 dự án, phần còn lại gộp vào "khác" (id null là không có dự án) */
export function doneByProject(tasks: Task[], pm: Map<string, Project>, from: string, to: string, max = 7) {
  const m = new Map<string | null, number>()
  for (const x of doneIn(tasks, from, to)) { const k = pm.has(x.projectId ?? '') ? x.projectId : null; m.set(k, (m.get(k) ?? 0) + 1) }
  const all = [...m].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n)
  return { top: all.slice(0, max), rest: all.slice(max).reduce((n, x) => n + x.n, 0), more: Math.max(0, all.length - max) }
}
/** Tỉ lệ đúng hạn: trong các việc CÓ hạn đã xong hoặc đã quá hạn trong khoảng này. null khi không có việc nào như vậy. */
export function onTime(tasks: Task[], from: string, to: string, day: string) {
  let ok = 0, all = 0
  for (const x of tasks) {
    if (x.deletedAt || !x.dueDate) continue
    if (x.completedAt) { const d = dayOf(x.completedAt); if (d < from || d > to) continue; all++; if (d <= x.dueDate) ok++ }
    else if (x.dueDate >= from && x.dueDate <= to && x.dueDate < day) all++
  }
  return { ok, all, pct: all ? Math.round((ok / all) * 100) : null }
}
/** Ngày đạt / ngày cần làm. Hôm nay chưa làm thì chưa tính là lỡ. */
export function habitRate(h: Habit, logs: LogMap, from: string, to: string, day: string) {
  const born = dayOf(h.createdAt); let met = 0, need = 0, days = 0
  for (let d = from; d <= to && d <= day; d = addDays(d, 1)) {
    const ok = isMet(h, logs, d)
    if (ok) met++
    if (d < born && !ok) continue
    if (isSkip(h, logs, d) || (d === day && !ok)) continue
    days++
    if (scheduled(h, d)) need++
  }
  if (h.freq.type === 'weekly') need = Math.round((h.freq.n * days) / 7)
  need = Math.max(need, h.freq.type === 'weekly' ? (days ? 1 : 0) : 0)
  return { met, need, pct: need ? Math.min(100, Math.round((met / need) * 100)) : null }
}
export const monthRange = (m: string) => ({ from: m + '-01', to: `${m}-${daysInMonth(+m.slice(0, 4), +m.slice(5, 7))}` })
export const shiftMonth = (m: string, n: number) => addMonths(m + '-01', n).slice(0, 7)

export function weekStats(tasks: Task[], habits: Habit[], logs: LogMap, week: string, day: string) {
  const to = addDays(week, 6), done = doneIn(tasks, week, to).length
  const open = tasks.filter((x) => { if (x.completedAt || x.deletedAt) return false; const c = x.planDate ?? calDate(x); return !!c && c <= to }).length
  const r = habits.map((h) => habitRate(h, logs, week, to, day)).filter((x) => x.pct !== null)
  return { done, all: done + open, onTime: onTime(tasks, week, to, day).pct, habits: r.length ? Math.round(r.reduce((n, x) => n + x.pct!, 0) / r.length) : null }
}
/** Việc còn tồn khi khép tuần: đã trễ, hoặc đã xếp trong tuần mà chưa xong. Trễ lâu nhất đứng trước. */
export const leftOver = (tasks: Task[], week: string) => { const to = addDays(week, 6), at = (x: Task) => [x.dueDate, x.planDate].filter(Boolean).sort()[0]; return tasks.filter((x) => { const a = at(x); return !x.completedAt && !x.deletedAt && !!a && a <= to }).sort((a, b) => (at(a)! < at(b)! ? -1 : 1)) }
/** Việc đã xong và còn tồn của một tuần, cho bản tóm tắt */
export const inWeek = (tasks: Task[], week: string) => ({ done: doneIn(tasks, week, addDays(week, 6)), left: leftOver(tasks, week) })
/** Tuần nên review: từ thứ Năm là tuần này, đầu tuần là tuần vừa qua */
export const reviewWeek = (day: string) => { const w = weekStart(day); return diffDays(day, w) >= 3 ? w : addDays(w, -7) }
