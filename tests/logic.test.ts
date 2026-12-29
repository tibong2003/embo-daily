import { driveQuery, sameEmail } from '../src/lib/drive'
import { cleanLink, docType, findSheets, embedUrl, sameFile, sortSheets } from '../src/lib/sheets'
import type { SheetDoc } from '../src/data/types'
import { describe, expect, it } from 'vitest'
import { taskDefaults, type Habit, type HabitLog, type Task } from '../src/data/types'
import { guessMapping, parseCsv, readDate, readStatus, toCsv } from '../src/lib/csv'
import { addDays, addMonths, weekStart } from '../src/lib/dates'
import { logId, streaks } from '../src/lib/habits'
import { compareTasks, daysLate, nextDue, nextOccurrence, score } from '../src/lib/tasks'
import { fold, safeUrl } from '../src/lib/text'

const T = (p: Partial<Task>): Task => ({ id: 'a', ...taskDefaults(), title: 'x', ...p })
const D = '2026-12-23'

describe('trễ hạn', () => {
  it('đếm ngày', () => {
    expect(daysLate(T({ dueDate: '2026-12-20' }), D)).toBe(3)
    expect(daysLate(T({ dueDate: '2026-12-25' }), D)).toBe(-2)
    expect(daysLate(T({ dueDate: '2026-12-20', completedAt: 'x' }), D)).toBeNull()
    expect(daysLate(T({ dueDate: '2026-12-31' }), '2027-01-02')).toBe(2)
  })
  it('việc trễ đứng đầu, việc xong xuống cuối', () => {
    const l = [T({ id: 'xong', completedAt: '2026' }), T({ id: 'cao', priority: 1, dueDate: D }), T({ id: 'tre', priority: 3, dueDate: '2026-12-22' }), T({ id: 'k' })]
    expect(l.sort(compareTasks(D)).map((t) => t.id)).toEqual(['tre', 'cao', 'k', 'xong'])
  })
  it('việc tiếp theo bỏ qua việc đang chờ và chưa tới ngày bắt đầu', () => {
    expect(score(T({ dueDate: D }), D, '10:00', 'waiting')).toBe(-1)
    expect(score(T({ startDate: '2026-12-25', dueDate: D }), D, '10:00', 'todo')).toBe(-1)
    expect(score(T({ dueDate: D, priority: 1 }), D, '10:00', 'todo')).toBeGreaterThan(score(T({ priority: 1 }), D, '10:00', 'todo'))
  })
})
describe('lặp lại', () => {
  it.each([
    [{ freq: 'daily' }, '2026-12-20', D, '2026-12-24'], [{ freq: 'daily' }, D, D, '2026-12-24'],
    [{ freq: 'weekly', days: [1, 3, 5] }, D, D, '2026-12-25'], [{ freq: 'weekly', days: [3] }, D, '2026-12-22', '2026-12-30'],
    [{ freq: 'monthly', day: 31 }, '2027-01-31', '2027-01-31', '2027-02-28'], [{ freq: 'monthly', day: 31 }, '2027-02-28', '2027-02-28', '2027-03-31'],
    [{ freq: 'monthly', day: 5 }, '2026-12-05', D, '2027-01-05'], [{ freq: 'after', n: 3 }, '2026-12-01', D, '2026-12-26'],
  ] as const)('%j từ %s xong %s → %s', (r, due, done, want) => expect(nextDue(r as any, due, done)).toBe(want))
  it('lần sau: id ổn định, dời ngày bắt đầu, bỏ tick việc con', () => {
    const n = nextOccurrence(T({ id: 's', repeat: { freq: 'daily' }, dueDate: D, dueTime: '09:00', startDate: '2026-12-22', remindBefore: 30, planDate: D, checklist: [{ id: '1', t: 'a', done: true }] }), D)!
    expect(n).toMatchObject({ id: 's~1', seriesId: 's', occ: 1, dueDate: '2026-12-24', startDate: '2026-12-23', planDate: null, checklist: [{ done: false }] })
    expect(new Date(n.remindAt!).getHours()).toBe(8)
    expect(nextOccurrence({ ...n }, '2026-12-24')!.id).toBe('s~2')
  })
})
describe('chuỗi thói quen', () => {
  const h = (freq: Habit['freq'], target = 1): Habit => ({ id: 'h', name: '', icon: '', freq, target, unit: '', remindTime: null, createdAt: '', deletedAt: null })
  const L = (o: Record<number, number | 'skip'>) => new Map(Object.entries(o).map(([n, v]) => {
    const date = addDays(D, -+n); const l: HabitLog = { id: logId('h', date), habitId: 'h', date, count: v === 'skip' ? 0 : v, skip: v === 'skip', deletedAt: null }
    return [l.id, l]
  }))
  it('hôm nay chưa làm chưa gãy; nghỉ có phép không gãy', () => {
    expect(streaks(h({ type: 'daily' }), L({ 1: 1, 2: 1, 3: 'skip', 4: 1 }), D)).toMatchObject({ current: 3, best: 3 })
    expect(streaks(h({ type: 'daily' }), L({ 0: 1, 2: 1, 3: 1 }), D)).toMatchObject({ current: 1, best: 2 })
  })
  it('chưa đủ số lượng thì chưa tính', () => expect(streaks(h({ type: 'daily' }, 8), L({ 0: 5, 1: 8 }), D).current).toBe(1))
  it('các thứ cố định bỏ qua ngày không có lịch', () => expect(streaks(h({ type: 'days', days: [1, 3] }), L({ 0: 1, 2: 1, 7: 1 }), D).current).toBe(3))
  it('N lần mỗi tuần đếm theo tuần', () => expect(streaks(h({ type: 'weekly', n: 2 }), L({ 7: 1, 8: 1, 14: 1, 15: 1 }), D)).toMatchObject({ current: 2, unit: 'week' }))
})
describe('CSV, chữ, ngày', () => {
  it('khứ hồi có dấu phẩy, ngoặc, xuống dòng; chặn công thức', () => {
    const rows = [['Tên', 'Ghi chú'], ['a, "b"', 'x\ny'], ['=1+1', '']]
    const s = toCsv(rows)
    expect(s).toContain("'=1+1")
    expect(parseCsv(s).slice(0, 2)).toEqual(rows.slice(0, 2))
  })
  it('dán từ Google Sheet và đoán cột', () => {
    const r = parseCsv('Tên công việc\tDự án\tNgày làm\tDeadline\tTrạng thái\nViết, sửa\tCoffee\t1/12/2026\t24/12/2026\tĐã xong')
    expect(r[1][0]).toBe('Viết, sửa')
    expect(guessMapping(r[0])).toEqual({ 0: 'title', 1: 'project', 2: 'startDate', 3: 'dueDate', 4: 'status' })
    expect(readDate(r[1][3])).toBe('2026-12-24')
    expect([readStatus('Đã xong'), readStatus('Chưa xong'), readStatus('Chờ phản hồi')]).toEqual(['done', 'todo', 'waiting'])
  })
  it('tìm không dấu, link an toàn', () => {
    expect(fold('Gửi Đơn')).toBe('gui don')
    expect(safeUrl('javascript:alert(1)')).toBeNull()
    expect(safeUrl('a.vn/x')).toBe('https://a.vn/x')
  })
  it('tháng và tuần', () => { expect(addMonths('2026-12-31', 2)).toBe('2027-02-28'); expect(weekStart('2026-12-27')).toBe('2026-12-21') })
})

describe('bảng tính', () => {
  const S = (p: Partial<SheetDoc>): SheetDoc => ({ id: p.name!, name: '', url: 'https://a.vn/', projectId: null, pinned: false, openedAt: null, createdAt: '2026-01-01', deletedAt: null, ...p })
  const g = 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWx'
  it('nhận link web, chặn thứ khác', () => {
    expect(cleanLink('  ' + g + '/edit#gid=0 ')).toBe(g + '/edit#gid=0')
    expect(cleanLink('docs.google.com/spreadsheets/d/x')).toBe('https://docs.google.com/spreadsheets/d/x')
    for (const x of ['', 'lịch tháng 12', 'javascript:alert(1)', 'https://', 'data:text/html,x']) expect(cleanLink(x)).toBeNull()
  })
  it('cùng tệp dù đuôi link khác nhau', () => {
    expect(sameFile(g + '/edit#gid=1', g.replace('/d/', '/u/2/d/') + '/view')).toBe(true)
    expect(sameFile(g, g + 'yz')).toBe(false)
    expect(sameFile('https://a.vn/1', 'https://a.vn/2')).toBe(false)
  })
  it('khung Google chỉ để xem, giữ đúng tài khoản; link khác thì không nhúng', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUvWx'
    expect(embedUrl(g + '/edit?usp=sharing#gid=3')).toBe(g + '/preview#gid=3')
    expect(embedUrl(`https://docs.google.com/document/u/1/d/${id}/edit?resourcekey=0-ab`)).toBe(`https://docs.google.com/document/u/1/d/${id}/preview?resourcekey=0-ab`)
    expect(embedUrl(`https://drive.google.com/file/d/${id}/view`)).toBe(`https://drive.google.com/file/d/${id}/preview`)
    for (const x of ['https://a.vn/x', `https://docs.google.com.ke-gian.vn/document/d/${id}/edit`, `https://drive.google.com/drive/folders/${id}`]) expect(embedUrl(x)).toBeNull()
    expect([g, `https://docs.google.com/document/d/${id}`, 'https://a.vn/'].map(docType)).toEqual(['sheet', 'doc', 'other'])
  })
  it('ghim trước, rồi mới mở gần đây; tìm không dấu theo tên và dự án', () => {
    const a = [S({ name: 'Cũ', openedAt: '2026-01-02' }), S({ name: 'Mới', openedAt: '2026-03-01' }), S({ name: 'Ghim', pinned: true }), S({ name: 'Đăng bài', createdAt: '2026-02-01', projectId: 'p' })]
    expect(sortSheets(a).map((x) => x.name)).toEqual(['Ghim', 'Mới', 'Đăng bài', 'Cũ'])
    expect(findSheets(a, 'coffee dang', (id) => (id ? 'Coffee | Social' : '')).map((x) => x.name)).toEqual(['Đăng bài'])
  })
})

describe('Google Drive chỉ đọc', () => {
  it('câu tìm chỉ lấy Docs, Sheets, và chữ người dùng gõ không phá được câu', () => {
    expect(driveQuery('')).toBe("(mimeType='application/vnd.google-apps.document' or mimeType='application/vnd.google-apps.spreadsheet') and trashed=false")
    expect(driveQuery('a', 'x/doc')).toBe("mimeType='x/doc' and trashed=false and name contains 'a'")
    expect(driveQuery(" kế  hoạch' or '\\ ")).toMatch(/ and name contains 'kế' and name contains 'hoạch\\'' and name contains 'or' and name contains '\\'\\\\'$/)
  })
  it('nhận ra cùng một hộp Gmail', () => {
    expect(sameEmail('An.Nguyen@gmail.com', 'annguyen+app@googlemail.com')).toBe(true)
    expect(sameEmail('a.b@cty.vn', 'ab@cty.vn')).toBe(false)
    expect(sameEmail('a@gmail.com', 'b@gmail.com')).toBe(false)
  })
})
