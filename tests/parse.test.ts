import { describe, expect, it } from 'vitest'
import { parseQuick } from '../src/lib/parse'
// Thứ Tư 23/12/2026, 10:00
const now = new Date(2026, 11, 23, 10, 0)
const p = (s: string) => parseQuick(s, now)

describe('tách câu tiếng Việt', () => {
  it('câu mẫu trong SRS', () => {
    expect(p('Gửi brief chụp ảnh thứ 6 9h #coffee !cao nhắc trước 30p')).toMatchObject({
      title: 'Gửi brief chụp ảnh', dueDate: '2026-12-25', dueTime: '09:00', project: 'coffee', priority: 1, remindBefore: 30,
    })
    expect(p('gui brief thu 6 9h #coffee !cao')).toMatchObject({ title: 'gui brief', dueDate: '2026-12-25', dueTime: '09:00' })
  })
  it.each([
    ['họp mai', '2026-12-24', null], ['họp ngày mai lúc 14h30', '2026-12-24', '14:30'],
    ['họp hôm nay 15:00', '2026-12-23', '15:00'], ['họp ngày kia', '2026-12-25', null], ['họp mốt', '2026-12-25', null],
    ['họp cuối tháng', '2026-12-31', null], ['họp cuối tháng sau', '2027-01-31', null], ['họp cuối tuần', '2026-12-26', null],
    ['họp thứ tư', '2026-12-30', null], ['họp thứ 6 tuần sau', '2027-01-01', null], ['họp t2', '2026-12-28', null],
    ['họp chủ nhật', '2026-12-27', null], ['họp CN 8h tối', '2026-12-27', '20:00'], ['họp tuần sau', '2026-12-28', null],
    ['họp 5/1', '2027-01-05', null], ['họp 25/12/2026', '2026-12-25', null], ['họp ngày 30', '2026-12-30', null],
    ['họp 14 tháng 2', '2027-02-14', null], ['họp 3 ngày nữa', '2026-12-26', null], ['họp 2 tuần nữa', '2027-01-06', null],
    ['họp chiều mai', '2026-12-24', '14:00'], ['họp chiều mai 3h', '2026-12-24', '15:00'], ['họp tối nay', '2026-12-23', '20:00'],
    ['họp 3h chiều', '2026-12-23', '15:00'], ['họp 9h', '2026-12-24', '09:00'], ['họp 9 giờ rưỡi sáng mai', '2026-12-24', '09:30'],
    ['họp trước thứ 6', '2026-12-25', null], ['họp hạn 31/12', '2026-12-31', null], ['họp sáng thứ 7', '2026-12-26', '09:00'],
    ['hop toi nay', '2026-12-23', '20:00'], ['họp 5h sáng mai', '2026-12-24', '05:00'],
  ])('%s', (s, d, t) => { const r = p(s); expect([r.title.toLowerCase().replace('ọ', 'o'), r.dueDate, r.dueTime]).toEqual(['hop', d, t]) })

  it.each(['sửa mái nhà', 'gọi chị Mai', 'mua hoa mai', 'chạy khuyến mãi', 'đọc chương 5', 'mua một cái bút', 'gặp 3 khách hàng', 'xem lần thứ 2', 'chuyển sang quán', 'viết 3-5 ý'])(
    'không nhận nhầm: %s', (s) => expect(p(s)).toMatchObject({ title: s, dueDate: null, dueTime: null, repeat: null, duration: null }))
  it('"khách hàng ngày mai" không phải lặp hằng ngày', () =>
    expect(p('gặp khách hàng ngày mai')).toMatchObject({ title: 'gặp khách hàng', dueDate: '2026-12-24', repeat: null }))
  it('từ đứng trước trông giống tiền tố', () => expect(p('mua mỏ hàn thứ 6')).toMatchObject({ title: 'mua mỏ hàn', dueDate: '2026-12-25' }))

  it.each([
    ['tưới cây hằng ngày', { freq: 'daily' }, '2026-12-23'], ['học mỗi thứ 2, 4, 6', { freq: 'weekly', days: [1, 3, 5] }, '2026-12-23'],
    ['học thứ 3 thứ 5 hằng tuần 7h sáng', { freq: 'weekly', days: [2, 4] }, '2026-12-24'],
    ['trả nhà ngày 5 hằng tháng', { freq: 'monthly', day: 5 }, '2027-01-05'], ['cắt tóc lặp sau 30 ngày', { freq: 'after', n: 30 }, '2026-12-23'],
    ['thay lọc sau 90 ngày kể từ khi xong', { freq: 'after', n: 90 }, '2026-12-23'], ['họp hàng tuần', { freq: 'weekly', days: [3] }, '2026-12-23'],
  ])('lặp: %s', (s, rep, d) => expect(p(s)).toMatchObject({ repeat: rep, dueDate: d }))

  it('thời lượng, nhãn, link', () => {
    expect(p('viết bài 1 tiếng rưỡi @seo https://a.vn/x?b=1 mai')).toMatchObject({ title: 'viết bài', duration: 90, labels: ['seo'], link: 'https://a.vn/x?b=1', dueDate: '2026-12-24' })
    expect(p('đọc sách 25 phút')).toMatchObject({ title: 'đọc sách', duration: 25, dueTime: null })
  })
  it('nhắc theo giờ cố định và nhắc trước nhiều đơn vị', () => {
    expect(p('nộp thuế 30/12 nhắc lúc 8h')).toMatchObject({ remindTime: '08:00', dueDate: '2026-12-30', dueTime: null, title: 'nộp thuế' })
    expect(p('họp mai 9h nhắc trước 1 ngày').remindBefore).toBe(1440)
  })
  it('bỏ một nhãn thì chữ quay lại tên việc', () =>
    expect(parseQuick('báo cáo tuần sau', now, new Set(['date']))).toMatchObject({ title: 'báo cáo tuần sau', dueDate: null }))
})
