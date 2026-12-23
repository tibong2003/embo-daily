import { beforeAll, describe, expect, it } from 'vitest'
import { readIcs } from '../src/lib/ics'
import { nowTime, toDay } from '../src/lib/dates'
import { allowed, build, foldLine, load, MAX, utc, type Item } from '../supabase/functions/calendar/lib'
import { startServer } from './server'

const ok = 'https://calendar.google.com/calendar/ical/x/basic.ics', CAL = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR'
const net = (m: Record<string, () => Response>) => { const seen: string[] = []; return { seen, get: (async (u: string) => { seen.push(u); return m[u]?.() ?? new Response('', { status: 404 }) }) as unknown as typeof fetch } }
describe('tải lịch hộ người dùng', () => {
  it('chỉ gọi tới máy chủ lịch', () => {
    for (const u of [ok, 'https://outlook.office365.com/owa/calendar/a/calendar.ics', 'https://p1-caldav.icloud.com/published/2/a']) expect(allowed(u)).toBe(true)
    for (const u of ['http://calendar.google.com/', 'https://calendar.google.com:8443/', 'https://a@calendar.google.com/', 'https://calendar.google.com.evil.com/', 'https://127.0.0.1/', 'https://169.254.169.254/', 'https://icloud.com/', 'https://p1-a.icloud.com.evil.com/', 'file:///etc/passwd', '']) expect(allowed(u)).toBe(false)
  })
  it('không đi theo chuyển hướng ra ngoài', async () => {
    const n = net({ [ok]: () => new Response(null, { status: 302, headers: { location: 'https://169.254.169.254/latest' } }) })
    await expect(load(ok, n.get)).rejects.toThrow('host'); expect(n.seen).toEqual([ok])
  })
  it('theo chuyển hướng trong nhà, chặn vòng lặp, trang web và tệp quá lớn', async () => {
    const b = 'https://calendar.google.com/calendar/ical/y'
    expect(await load(ok, net({ [ok]: () => new Response(null, { status: 302, headers: { location: '/calendar/ical/y' } }), [b]: () => new Response(CAL) }).get)).toBe(CAL)
    await expect(load(ok, net({ [ok]: () => new Response(null, { status: 302, headers: { location: ok } }) }).get)).rejects.toThrow('loop')
    await expect(load(ok, net({ [ok]: () => new Response('<html>') }).get)).rejects.toThrow('type'); await expect(load(ok, net({}).get)).rejects.toThrow('http 404')
    await expect(load(ok, net({ [ok]: () => new Response('x'.repeat(MAX + 1)) }).get)).rejects.toThrow('big')
  })
})
describe('lịch ra', () => {
  const T = (p: Partial<Item>): Item => ({ id: 'a', title: 'Việc', dueDate: null, dueTime: null, planDate: null, planTime: null, duration: null, done: false, ...p })
  it('đọc lại đúng những gì đã viết, kể cả tên dài có dấu và ký tự lạ', () => {
    const title = 'Gửi báo giá; chốt, ký \\ hợp đồng với khách hàng ở Đà Nẵng trước khi nghỉ Tết Nguyên đán năm 2027\r\nBEGIN:VEVENT'
    const s = build('Asia/Ho_Chi_Minh', [T({ title, dueDate: '2026-12-24', dueTime: '09:00', duration: 45 }), T({ id: 'b', dueDate: '2026-12-25', done: true }), T({ id: 'c', planDate: '2026-12-26', planTime: '14:30', dueDate: '2026-12-30' }), T({ id: 'd', dueDate: 'hỏng' })])
    for (const l of s.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75)
    const o = readIcs(s, '2026-12-01', '2026-12-31'), at = new Date('2026-12-24T02:00:00Z')
    expect(o).toHaveLength(3); expect(o[0]).toMatchObject({ title: title.replace('\r\n', ' '), day: toDay(at), time: nowTime(at), min: 45 }); expect(o[1]).toMatchObject({ title: '✓ Việc', day: '2026-12-25', time: null }); expect(o[2].min).toBe(30)
  })
  it('giờ mùa hè và múi giờ hỏng', () => { expect(new Date(utc('2026-07-01', '09:00', 'America/New_York')).toISOString()).toBe('2026-07-01T13:00:00.000Z'); expect(new Date(utc('2026-07-01', '09:00', 'Sao/Hoả')).toISOString()).toBe('2026-07-01T09:00:00.000Z'); expect(foldLine('a'.repeat(200)).split('\r\n ').join('')).toBe('a'.repeat(200)) })
})
describe('quyền trên máy chủ', () => {
  let S: Awaited<ReturnType<typeof startServer>>
  beforeAll(async () => { S = await startServer() })
  const save = (u: string | null, url = ok, name = 'Lịch') => S.as<{ save_calendar: string }>(u, 'select public.save_calendar($1, $2)', [name, url])
  it('link bí mật không đọc lại được, người khác không thấy và không xoá được', async () => {
    const [u, v] = [await S.user(), await S.user()], [{ save_calendar: id }] = await save(u)
    expect(await S.as(u, 'select id, name from public.calendar_feeds')).toHaveLength(1); await expect(S.as(u, 'select url from public.calendar_feeds')).rejects.toThrow(/permission/)
    expect(await S.as(v, 'select id from public.calendar_feeds')).toHaveLength(0); await S.as(v, 'select public.remove_calendar($1)', [id]); expect(await S.as(u, 'select id from public.calendar_feeds')).toHaveLength(1)
    await S.as(u, 'select public.remove_calendar($1)', [id]); expect(await S.as(u, 'select id from public.calendar_feeds')).toHaveLength(0)
    await expect(save(null)).rejects.toThrow(); await expect(S.as(u, 'select * from public.claim_feeds($1)', [v])).rejects.toThrow(/permission/)
  })
  it('chặn link lạ, tối đa 5 lịch, tải không quá 30 giây một lần', async () => {
    const u = await S.user()
    for (const x of ['https://evil.com/a.ics', 'http://calendar.google.com/calendar/ical/x', 'https://calendar.google.com.evil.com/calendar/ical/x']) await expect(save(u, x)).rejects.toThrow()
    for (let i = 0; i < 5; i++) await save(u); await expect(save(u)).rejects.toThrow('5 lịch')
    const claim = () => S.as(null, 'select * from public.claim_feeds($1)', [u], 'service_role'); expect(await claim()).toHaveLength(5); expect(await claim()).toHaveLength(0)
  })
  it('mã lịch ra: đổi mã thì mã cũ hết dùng, tắt là tắt; không lộ việc đã xoá hay của người khác', async () => {
    const [u, v] = [await S.user(), await S.user()], link = async (w: string, on: boolean) => (await S.as<{ calendar_link: string }>(w, 'select public.calendar_link($1)', [on]))[0].calendar_link
    const day = new Date().toISOString().slice(0, 10), rec = (w: string, id: string, d: object) => S.db.query(`insert into public.records (user_id, type, id, data, rev) values ($1, 'task', $2, $3, 1)`, [w, id, { title: id, dueDate: day, ...d }])
    await rec(u, 'thấy', {}); await rec(u, 'đã xoá', { deletedAt: day }); await rec(u, 'không ngày', { dueDate: null }); await rec(u, 'quá cũ', { dueDate: '2020-01-01' }); await rec(v, 'của v', {})
    const out = async (k: string) => (await S.as<{ calendar_export: any }>(null, 'select public.calendar_export($1)', [k], 'service_role'))[0]?.calendar_export
    const a = await link(u, true); expect(a).toMatch(/^[0-9a-f]{64}$/); expect((await out(a)).tasks.map((x: Item) => x.title)).toEqual(['thấy'])
    const b = await link(u, true); expect(await out(a)).toBeNull(); expect(await out(b)).toBeTruthy(); expect(await S.as(v, 'select * from public.calendar_tokens')).toHaveLength(0)
    await link(u, false); expect(await out(b)).toBeNull(); await expect(S.as(u, 'select public.calendar_export($1)', [b])).rejects.toThrow(/permission/)
  })
})
