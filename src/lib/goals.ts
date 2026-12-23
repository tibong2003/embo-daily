import type { Goal, Habit, Media, Project, Task } from '../data/types'
import { addDays, toDay } from './dates'
import { isMet, isSkip, scheduled, type LogMap } from './habits'

export const mediaPart = (m: Media) => (m.state === 'done' ? 1 : m.total ? Math.min(1, m.progress / m.total) : 0)
/** Phần đạt trong 30 ngày gần nhất, tính từ ngày tạo nếu thói quen còn mới; ngày nghỉ có phép không tính. */
export function habitPart(h: Habit, logs: LogMap, day: string): number {
  let from = addDays(day, -29)
  const born = toDay(new Date(h.createdAt)); if (born > from) from = born > day ? day : born
  let met = 0, need = 0, days = 0
  for (let d = from; d <= day; d = addDays(d, 1)) {
    if (isMet(h, logs, d)) { met++; if (h.freq.type === 'weekly' || !scheduled(h, d)) { days++; continue } }
    if (isSkip(h, logs, d) || (d === day && !isMet(h, logs, d))) continue
    days++
    if (scheduled(h, d)) need++
  }
  if (h.freq.type === 'weekly') need = Math.max(1, (h.freq.n * days) / 7)
  return need ? Math.min(1, met / need) : 0
}
export interface Links { projects: Project[]; habits: Habit[]; media: Media[] }
export interface Part { kind: 'project' | 'habit' | 'media'; id: string; name: string; part: number }
export function goalParts(g: Goal, l: Links, tasks: Task[], logs: LogMap, day: string): Part[] {
  const mine = <T extends { goalId?: string | null; deletedAt: string | null }>(a: T[]) => a.filter((x) => x.goalId === g.id && !x.deletedAt)
  return [
    ...mine(l.projects).map((p) => { const a = tasks.filter((x) => x.projectId === p.id && !x.deletedAt), done = a.filter((x) => x.completedAt).length; return { kind: 'project' as const, id: p.id, name: p.name, part: p.archivedAt ? 1 : a.length ? done / a.length : 0 } }),
    ...mine(l.habits).map((h) => ({ kind: 'habit' as const, id: h.id, name: h.name, part: habitPart(h, logs, day) })),
    ...mine(l.media).map((m) => ({ kind: 'media' as const, id: m.id, name: m.title, part: mediaPart(m) })),
  ]
}
export const goalPercent = (g: Goal, parts: Part[]) => (g.doneAt ? 100 : parts.length ? Math.round((parts.reduce((n, p) => n + p.part, 0) / parts.length) * 100) : Math.round(g.percent))
