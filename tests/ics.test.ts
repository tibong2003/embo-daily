import { describe, expect, it } from 'vitest'
import { googleLink, icalUrl, readIcs, repeatDays } from '../src/lib/ics'
import { nowTime, toDay } from '../src/lib/dates'
import { quoteOf } from '../src/lib/quotes'

const cal = (...ev: string[]) => ['BEGIN:VCALENDAR', ...ev.flatMap((e) => ['BEGIN:VEVENT', ...e.trim().split('\n').map((x) => x.trim()), 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n')
const local = (iso: string) => { const d = new Date(iso); return [toDay(d), nowTime(d)] }
const one = (t: string, a = '2026-12-01', b = '2026-12-31') => readIcs(t, a, b)

describe('đọc lịch iCal', () => {
  it('giờ UTC, giờ theo múi, giờ kiểu Outlook đều ra đúng thời điểm', () => {
    const want = local('2026-12-23T02:00:00Z')
    for (const s of ['DTSTART:20261223T020000Z', 'DTSTART;TZID=Asia/Ho_Chi_Minh:20261223T090000', 'DTSTART;TZID="SE Asia Standard Time":20261223T090000', 'DTSTART;TZID=America/New_York:20261222T210000']) {
      const [o] = one(cal(`UID:1\n${s}\nDURATION:PT45M\nSUMMARY:Họp`)); expect([o.day, o.time, o.min]).toEqual([...want, 45])
    }
  })
  it('múi giờ tự đặt tên thì lấy độ lệch trong VTIMEZONE', () => {
    const t = cal('UID:1\nDTSTART;TZID=Giờ nhà:20261223T090000\nSUMMARY:A').replace('BEGIN:VEVENT', 'BEGIN:VTIMEZONE\r\nTZID:Giờ nhà\r\nBEGIN:STANDARD\r\nTZOFFSETFROM:+0700\r\nTZOFFSETTO:+0700\r\nEND:STANDARD\r\nEND:VTIMEZONE\r\nBEGIN:VEVENT')
    expect([one(t)[0].day, one(t)[0].time]).toEqual(local('2026-12-23T02:00:00Z'))
  })
  it('dòng bị gập, ký tự thoát, báo thức bên trong không làm sai tên', () => {
    const [o] = one(cal('UID:1\nDTSTART;VALUE=DATE:20261224\nDTEND;VALUE=DATE:20261226\nSUMMARY:Đi Đà Lạt\\, nghỉ\\nLễ\nLOCATION:Đà Lạt\nBEGIN:VALARM\nSUMMARY:sai\nDTSTART:20200101T000000Z\nEND:VALARM').replace('Đi Đà Lạt', 'Đi Đ\r\n à Lạt'))
    expect(o).toMatchObject({ title: 'Đi Đà Lạt, nghỉ Lễ', place: 'Đà Lạt', day: '2026-12-24', time: null })
  })
  it('cả ngày kéo dài nhiều ngày thì hiện ở mỗi ngày, ngày kết thúc không tính', () => {
    expect(one(cal('UID:1\nDTSTART;VALUE=DATE:20261230\nDTEND;VALUE=DATE:20270103\nSUMMARY:Nghỉ')).map((o) => o.day)).toEqual(['2026-12-30', '2026-12-31'])
  })
  it('lặp hằng tuần: bỏ ngày đã xoá, thay lần đã dời, bỏ lần bị huỷ', () => {
    const t = cal('UID:w\nDTSTART;TZID=Asia/Ho_Chi_Minh:20261201T140000\nRRULE:FREQ=WEEKLY;UNTIL=20261222T070000Z\nEXDATE;TZID=Asia/Ho_Chi_Minh:20261208T140000\nSUMMARY:Đội', 'UID:w\nRECURRENCE-ID;TZID=Asia/Ho_Chi_Minh:20261215T140000\nDTSTART;TZID=Asia/Ho_Chi_Minh:20261216T100000\nSUMMARY:Đội (dời)', 'UID:x\nDTSTART:20261220T000000Z\nSTATUS:CANCELLED\nSUMMARY:Huỷ')
    expect(one(t).map((o) => [o.day, o.time, o.title])).toEqual([[...local('2026-12-01T07:00:00Z'), 'Đội'], [...local('2026-12-16T03:00:00Z'), 'Đội (dời)'], [...local('2026-12-22T07:00:00Z'), 'Đội']])
  })
  it('lần cuối bị dời thành đã huỷ thì biến mất', () => {
    expect(one(cal('UID:w\nDTSTART:20261201T070000Z\nRRULE:FREQ=DAILY;COUNT=2\nSUMMARY:A', 'UID:w\nRECURRENCE-ID:20261202T070000Z\nDTSTART:20261202T070000Z\nSTATUS:CANCELLED\nSUMMARY:A'))).toHaveLength(1)
  })
  it('quy tắc lặp theo RFC 5545', () => {
    const R = (s: string, r: string, a = '2026-01-01', b = '2027-12-31') => repeatDays(s, r, a, b)
    expect(R('2026-12-01', 'FREQ=DAILY;INTERVAL=2;COUNT=3')).toEqual(['2026-12-01', '2026-12-03', '2026-12-05'])
    expect(R('2026-12-01', 'FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=4')).toEqual(['2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09'])
    expect(R('1997-08-05', 'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU', '1997-01-01', '1998-01-01')).toEqual(['1997-08-05', '1997-08-17', '1997-08-19', '1997-08-31'])
    expect(R('1997-08-05', 'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO', '1997-01-01', '1998-01-01')).toEqual(['1997-08-05', '1997-08-10', '1997-08-19', '1997-08-24'])
    expect(R('2026-01-31', 'FREQ=MONTHLY;COUNT=3')).toEqual(['2026-01-31', '2026-03-31', '2026-05-31'])
    expect(R('2026-01-13', 'FREQ=MONTHLY;BYDAY=2TU;COUNT=2')).toEqual(['2026-01-13', '2026-02-10'])
    expect(R('2026-01-30', 'FREQ=MONTHLY;BYDAY=-1FR;COUNT=2')).toEqual(['2026-01-30', '2026-02-27'])
    expect(R('2026-01-30', 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=2')).toEqual(['2026-01-30', '2026-02-27'])
    expect(R('2026-01-31', 'FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=3')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
    expect(R('2020-02-10', 'FREQ=YEARLY', '2026-01-01', '2027-12-31')).toEqual(['2026-02-10', '2027-02-10'])
    expect(R('1990-01-01', 'FREQ=DAILY', '2026-12-23', '2026-12-24')).toEqual(['2026-12-23', '2026-12-24'])
    expect(R('2020-01-06', 'FREQ=WEEKLY;INTERVAL=2', '2026-12-20', '2027-01-10')).toEqual(['2026-12-28'].filter((d) => (Date.parse(d) - Date.parse('2020-01-06')) % (14 * 864e5) === 0).concat(['2026-12-21', '2027-01-04'].filter((d) => (Date.parse(d) - Date.parse('2020-01-06')) % (14 * 864e5) === 0)))
    expect(R('2026-12-01', 'FREQ=LUNG')).toEqual(['2026-12-01'])
  })
  it('sự kiện bắt đầu tối hôm trước vẫn hiện phần sau nửa đêm', () => {
    const s = new Date('2026-12-22T22:00'), t = cal(`UID:1\nDTSTART:${s.toISOString().replace(/[-:]|\.\d{3}/g, '')}\nDURATION:PT5H\nSUMMARY:Tàu đêm`)
    expect(one(t, '2026-12-23', '2026-12-23')).toMatchObject([{ day: '2026-12-23', time: '00:00', min: 180 }])
  })
  it('nội dung hỏng không làm app dừng', () => { expect(one('<html>')).toEqual([]); expect(one(cal('UID:1\nDTSTART:hôm nay\nSUMMARY:x'))).toEqual([]) })
  it('10 năm lịch, 3000 sự kiện: đủ nhanh', () => {
    const t = cal(...Array.from({ length: 3000 }, (_, i) => `UID:${i}\nDTSTART;TZID=Asia/Ho_Chi_Minh:2016${String((i % 12) + 1).padStart(2, '0')}05T090000\n${i % 3 ? '' : 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE\n'}SUMMARY:x`)), t0 = performance.now(); one(t); expect(performance.now() - t0).toBeLessThan(1500)
  })
})
describe('lịch ra và câu mỗi ngày', () => {
  const x = { title: 'Gửi & chốt', note: '', dueDate: '2026-12-24', dueTime: null, planDate: null, planTime: null, duration: null }
  it('nút Thêm vào Google Calendar', () => {
    expect(googleLink({ ...x, dueDate: null })).toBeNull()
    const u = new URL(googleLink(x)!); expect([u.host, u.searchParams.get('text'), u.searchParams.get('dates')]).toEqual(['calendar.google.com', 'Gửi & chốt', '20261224/20261225'])
    const s = new Date('2026-12-24T09:00').toISOString().replace(/[-:]|\.\d{3}/g, ''), e = new Date('2026-12-24T10:30').toISOString().replace(/[-:]|\.\d{3}/g, ''); expect(new URL(googleLink({ ...x, dueTime: '09:00', duration: 90 })!).searchParams.get('dates')).toBe(`${s}/${e}`)
  })
  it('chỉ nhận link iCal của ba nhà cung cấp', () => {
    expect(icalUrl(' webcal://p12-caldav.icloud.com/published/2/abc ')).toBe('https://p12-caldav.icloud.com/published/2/abc'); expect(icalUrl('https://calendar.google.com/calendar/ical/a%40gmail.com/private-1/basic.ics')).toBeTruthy(); expect(icalUrl('https://outlook.live.com/owa/calendar/1/2/calendar.ics')).toBeTruthy()
    for (const s of ['http://calendar.google.com/calendar/ical/x', 'https://calendar.google.com.evil.com/calendar/ical/x', 'https://evil.com/?https://calendar.google.com/calendar/ical/x', 'https://calendar.google.com@evil.com/calendar/ical/', 'https://calendar.google.com/calendar/u/0/r', 'https://localhost/']) expect(icalUrl(s)).toBeNull()
  })
  it('câu mỗi ngày: cùng ngày cùng câu, có câu của mình thì xen vào', () => {
    expect(quoteOf('2026-12-23', 'vi', [])).toEqual(quoteOf('2026-12-23', 'vi', [])); const m = [{ t: 'của tôi', by: 'Sách' }], l = ['2026-12-23', '2026-12-24'].map((d) => quoteOf(d, 'vi', m).t); expect(l.filter((s) => s === 'của tôi')).toHaveLength(1)
    expect(new Set(Array.from({ length: 40 }, (_, i) => quoteOf(`2026-${i < 20 ? '03' : '04'}-${String((i % 20) + 1).padStart(2, '0')}`, 'vi', []).t)).size).toBeGreaterThan(25)
  })
})
