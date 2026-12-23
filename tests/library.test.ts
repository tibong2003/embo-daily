import { describe, expect, it } from 'vitest'
import { goalDefaults, mediaDefaults, taskDefaults, type Habit, type HabitLog } from '../src/data/types'
import { addDays } from '../src/lib/dates'
import { fromItunes, fromOpenLibrary, fromTvMaze, fromWiki } from '../src/lib/covers'
import { goalParts, goalPercent, habitPart, mediaPart } from '../src/lib/goals'
import { logId } from '../src/lib/habits'

const day = '2026-12-23'
const habit = (p: Partial<Habit> = {}): Habit => ({ id: 'h', name: 'Đọc', icon: '', freq: { type: 'daily' }, target: 1, unit: '', remindTime: null, createdAt: '2026-01-01T05:00:00.000Z', deletedAt: null, ...p })
const logs = (h: Habit, days: string[], p: Partial<HabitLog> = {}) => new Map(days.map((d) => [logId(h.id, d), { id: logId(h.id, d), habitId: h.id, date: d, count: 1, skip: false, deletedAt: null, ...p }]))
const last = (n: number, from = 0) => Array.from({ length: n }, (_, i) => addDays(day, -i - from))

describe('mục tiêu', () => {
  it('thói quen: tính 30 ngày, hôm nay chưa làm thì chưa trừ', () => {
    expect(habitPart(habit(), logs(habit(), last(30)), day)).toBe(1)
    expect(habitPart(habit(), logs(habit(), last(29, 1)), day)).toBe(1)
    expect(habitPart(habit(), logs(habit(), last(15)), day)).toBeCloseTo(0.5, 5)
    expect(habitPart(habit(), new Map(), day)).toBe(0)
  })
  it('thói quen mới tạo không bị tính những ngày trước đó', () => {
    const h = habit({ createdAt: addDays(day, -3) + 'T05:00:00.000Z' })
    expect(habitPart(h, logs(h, last(2)), day)).toBeCloseTo(0.5, 5)
  })
  it('ngày nghỉ có phép không trừ điểm; theo tuần thì so với số lần mỗi tuần', () => {
    const h = habit(), m = new Map([...logs(h, last(20)), ...logs(h, last(10, 20), { skip: true, count: 0 })])
    expect(habitPart(h, m, day)).toBe(1)
    const w = habit({ freq: { type: 'weekly', n: 3 } })
    expect(habitPart(w, logs(w, last(30).filter((_, i) => i % 7 < 3)), day)).toBe(1)
    expect(habitPart(w, logs(w, last(30).filter((_, i) => i % 7 === 0)), day)).toBeLessThan(0.45)
  })
  it('trung bình các phần đã nối; không nối thì dùng số tự kéo; đã đạt là 100%', () => {
    const g = { ...goalDefaults(), id: 'g', title: 'x', percent: 35 }
    const m = { ...mediaDefaults(), id: 'm', title: 'Sách', total: 200, progress: 50, goalId: 'g' }, p = { id: 'p', name: 'DA', goalId: 'g', deletedAt: null, archivedAt: null } as any
    const tasks = [1, 2].map((i) => ({ ...taskDefaults(), id: 't' + i, projectId: 'p', completedAt: i === 1 ? day : null }))
    const parts = goalParts(g, { projects: [p, { ...p, id: 'q', goalId: null }], habits: [], media: [m, { ...m, id: 'n', deletedAt: day }] }, tasks, new Map(), day)
    expect(parts.map((x) => x.part)).toEqual([0.5, 0.25])
    expect(goalPercent(g, parts)).toBe(38)
    expect(goalPercent(g, [])).toBe(35)
    expect(goalPercent({ ...g, doneAt: day }, parts)).toBe(100)
    expect(mediaPart({ ...m, state: 'done' })).toBe(1)
  })
})

describe('tự điền bìa', () => {
  it('đọc kết quả của từng nguồn, chỉ nhận link https', () => {
    expect(fromOpenLibrary({ docs: [{ key: '/works/OL1W', title: 'O Alquimista', author_name: ['Paulo Coelho'], number_of_pages_median: 200, first_publish_year: 1988, cover_i: 7 }, { title: 'B', key: 'javascript:1' }] })).toEqual([
      { title: 'O Alquimista', creator: 'Paulo Coelho', cover: 'https://covers.openlibrary.org/b/id/7-M.jpg', total: 200, year: '1988', link: 'https://openlibrary.org/works/OL1W' }, { title: 'B', creator: '', cover: null, total: null, year: '', link: '' }])
    expect(fromTvMaze([{ show: { id: 1, name: 'Dark', image: { medium: 'http://a.b/c.jpg' }, premiered: '2017-12-01', webChannel: { name: 'Netflix' }, url: 'javascript:alert(1)' } }])[0]).toMatchObject({ title: 'Dark', creator: 'Netflix', cover: 'https://a.b/c.jpg', year: '2017', link: '' })
    expect(fromItunes({ results: [{ collectionName: 'Pod', artistName: 'A', artworkUrl600: 'https://x/y.jpg', trackCount: 12, releaseDate: '2024-01-01' }] })[0]).toMatchObject({ total: 12, cover: 'https://x/y.jpg', year: '2024' })
    expect(fromWiki({ query: { pages: { 2: { index: 2, pageid: 2, title: 'B' }, 1: { index: 1, pageid: 9, title: 'Inception (2010 film)', description: '2010 film by Christopher Nolan', thumbnail: { source: 'https://u/i.jpg' } } } } }, 'en')).toMatchObject([{ title: 'Inception', creator: 'Christopher Nolan', year: '2010', cover: 'https://u/i.jpg' }, { title: 'B', cover: null }])
    for (const f of [fromOpenLibrary, fromTvMaze, fromItunes]) expect(f(null)).toEqual([])
  })
})
