import { describe, expect, it } from 'vitest'
import { taskDefaults, type Habit, type Project, type Task } from '../src/data/types'
import { addDays, instant } from '../src/lib/dates'
import { logId } from '../src/lib/habits'
import { doneByProject, doneSeries, habitRate, leftOver, monthRange, onTime, reviewWeek, shiftMonth, weekStats } from '../src/lib/stats'

const day = '2026-12-23' // thứ Tư
let n = 0
const T = (p: Partial<Task> & { on?: string } = {}): Task => { const { on, ...x } = p; return { ...taskDefaults(), id: 't' + n++, title: 'x', completedAt: on ? instant(on, '23:30') : null, ...x } }
const H = (p: Partial<Habit> = {}): Habit => ({ id: 'h', name: 'Đọc', icon: '', freq: { type: 'daily' }, target: 1, unit: '', remindTime: null, createdAt: instant('2026-11-01', '09:00'), deletedAt: null, ...p })
const L = (h: Habit, days: string[], skip = false) => new Map(days.map((date) => [logId(h.id, date), { id: '', habitId: h.id, date, count: skip ? 0 : 1, skip, deletedAt: null }]))

describe('thống kê', () => {
  it('việc xong theo ngày tính theo giờ máy, kể cả lúc 23:30', () => {
    const b = doneSeries([T({ on: day }), T({ on: day }), T({ on: '2026-12-20' }), T({ on: '2026-12-10' }), T()], addDays(day, -6), day)
    expect(b.map((x) => x.n)).toEqual([0, 0, 0, 1, 0, 0, 2]); expect(b[0].from).toBe('2026-12-17')
  })
  it('khoảng 90 ngày gộp theo tuần, không mất và không đếm lặp', () => {
    const from = addDays(day, -89), all = Array.from({ length: 90 }, (_, i) => T({ on: addDays(from, i) })), b = doneSeries(all, from, day)
    expect(b.reduce((s, x) => s + x.n, 0)).toBe(90); expect(b.length).toBeLessThanOrEqual(14); expect(b[0].from).toBe(from); expect(b.at(-1)!.to).toBe(day)
  })
  it('theo dự án: gộp phần đuôi, dự án đã mất tính là không có dự án', () => {
    const pm = new Map(Array.from({ length: 9 }, (_, i) => ['p' + i, { id: 'p' + i } as Project])), tasks = [...pm.keys()].flatMap((p, i) => Array.from({ length: 10 - i }, () => T({ on: day, projectId: p })))
    const r = doneByProject([...tasks, T({ on: day, projectId: 'mất' })], pm, day, day)
    expect(r.top).toHaveLength(7); expect(r.top[0]).toEqual({ id: 'p0', n: 10 }); expect([r.rest, r.more]).toEqual([3 + 2 + 1, 3])
  })
  it('đúng hạn: việc quá hạn chưa xong cũng tính là trễ, việc không hạn thì bỏ qua', () => {
    expect(onTime([T({ on: day, dueDate: day }), T({ on: day, dueDate: '2026-12-22' }), T({ dueDate: '2026-12-21' }), T({ dueDate: day }), T({ on: day })], '2026-12-21', day, day)).toEqual({ ok: 1, all: 3, pct: 33 })
    expect(onTime([], day, day, day).pct).toBeNull()
  })
  it('thói quen theo tháng: hôm nay chưa làm không tính là lỡ, ngày chưa tới không tính', () => {
    const h = H(), r = monthRange('2026-12')
    expect(r).toEqual({ from: '2026-12-01', to: '2026-12-31' }); expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(habitRate(h, L(h, ['2026-12-01', '2026-12-02']), r.from, r.to, day)).toEqual({ met: 2, need: 22, pct: 9 })
    expect(habitRate(H({ createdAt: instant('2026-12-22', '08:00') }), L(h, ['2026-12-22']), r.from, r.to, day)).toEqual({ met: 1, need: 1, pct: 100 })
    const w = H({ freq: { type: 'days', days: [1, 3, 5] } }); expect(habitRate(w, new Map(), '2026-12-14', '2026-12-20', day).need).toBe(3)
    expect(habitRate(H({ freq: { type: 'weekly', n: 3 } }), L(h, ['2026-12-14', '2026-12-15', '2026-12-16']), '2026-12-14', '2026-12-20', day).pct).toBe(100)
    expect(habitRate(h, L(h, ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'], true), '2026-12-14', '2026-12-20', day).pct).toBeNull()
  })
})
describe('review tuần', () => {
  it('đầu tuần xem lại tuần trước, từ thứ Năm là tuần này', () => {
    expect(['2026-12-21', '2026-12-23', '2026-12-24', '2026-12-27'].map(reviewWeek)).toEqual(['2026-12-14', '2026-12-14', '2026-12-21', '2026-12-21'])
  })
  it('việc tồn: trễ lâu nhất đứng trước, không lấy việc của tuần sau và việc chưa xếp ngày', () => {
    const a = T({ dueDate: '2026-12-18' }), b = T({ dueDate: '2026-11-30' }), c = T({ planDate: '2026-12-15' })
    expect(leftOver([a, b, c, T({ dueDate: '2026-12-21' }), T(), T({ on: day, dueDate: '2026-12-15' })], '2026-12-14')).toEqual([b, c, a])
  })
  it('số liệu tuần', () => {
    const h = H(); expect(weekStats([T({ on: '2026-12-15', dueDate: '2026-12-15' }), T({ on: '2026-12-16' }), T({ dueDate: '2026-12-17' }), T({ on: '2026-12-22' })], [h], L(h, ['2026-12-14']), '2026-12-14', day)).toEqual({ done: 2, all: 3, onTime: 50, habits: 14 })
  })
})
