import type { Habit, HabitLog } from '../data/types'
import { addDays, dow, weekStart } from './dates'

export const logId = (h: string, d: string) => `${h}:${d}`
export type LogMap = Map<string, HabitLog>
const met = (h: Habit, l: HabitLog | undefined) => !!l && !l.deletedAt && !l.skip && l.count >= h.target
export const isMet = (h: Habit, logs: LogMap, d: string) => met(h, logs.get(logId(h.id, d)))
export const isSkip = (h: Habit, logs: LogMap, d: string) => { const l = logs.get(logId(h.id, d)); return !!l && !l.deletedAt && l.skip }
export const scheduled = (h: Habit, d: string) => h.freq.type !== 'days' || h.freq.days.includes(dow(d))
export const weekCount = (h: Habit, logs: LogMap, d: string) => {
  let n = 0
  for (let i = 0, s = weekStart(d); i < 7; i++) if (isMet(h, logs, addDays(s, i))) n++
  return n
}
/** Còn cần làm hôm nay không (để hiện ở màn Hôm nay và nhắc) */
export const dueToday = (h: Habit, logs: LogMap, d: string) =>
  scheduled(h, d) && !(h.freq.type === 'weekly' && weekCount(h, logs, d) >= h.freq.n && !isMet(h, logs, d))

/** Ngày nghỉ có phép không cộng và cũng không làm gãy chuỗi; hôm nay chưa làm thì chưa tính là gãy. */
export function streaks(h: Habit, logs: LogMap, day: string): { current: number; best: number; unit: 'day' | 'week' } {
  let first = day
  for (const l of logs.values()) if (l.habitId === h.id && !l.deletedAt && l.date < first) first = l.date
  let run = 0, best = 0
  if (h.freq.type === 'weekly') {
    const last = weekStart(day), need = h.freq.n
    for (let w = weekStart(first); w <= last; w = addDays(w, 7)) {
      let skip = 0
      for (let i = 0; i < 7; i++) if (isSkip(h, logs, addDays(w, i))) skip++
      const n = weekCount(h, logs, w)
      if (n >= Math.max(1, Math.min(need, 7 - skip)) ) run++
      else if (skip < 7 && w !== last) run = 0
      best = Math.max(best, run)
    }
    return { current: run, best, unit: 'week' }
  }
  for (let d = first; d <= day; d = addDays(d, 1)) {
    if (!scheduled(h, d)) { if (isMet(h, logs, d)) run++ }
    else if (isMet(h, logs, d)) run++
    else if (!isSkip(h, logs, d) && d !== day) run = 0
    best = Math.max(best, run)
  }
  return { current: run, best, unit: 'day' }
}
