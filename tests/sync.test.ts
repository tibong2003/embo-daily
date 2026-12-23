import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it } from 'vitest'
import { Clock } from '../src/data/hlc'
import { Store } from '../src/data/store'
import { syncOnce } from '../src/data/sync'
import { taskDefaults, type Task } from '../src/data/types'
import { startServer } from './server'

let S: Awaited<ReturnType<typeof startServer>>
beforeAll(async () => { S = await startServer() })
let n = 0
const device = () => new Store('dev' + n++, true).open()
const add = (s: Store, id: string, p: Partial<Task> = {}) => s.mutate([{ kind: 'task', id, patch: { ...taskDefaults(), title: id, ...p } }])
const wait = (ms = 3) => new Promise((r) => setTimeout(r, ms))

describe('đồng bộ', () => {
  it('việc ghi trên máy này hiện trên máy kia', async () => {
    const u = await S.user(), t = S.transport(u), [a, b] = [await device(), await device()]
    add(a, 'v1', { note: 'chào', labels: ['x'] })
    await syncOnce(a, t); await syncOnce(b, t)
    expect(b.get('task', 'v1')).toEqual(a.get('task', 'v1'))
    expect(await a.pending()).toEqual([])
  })
  it('hai máy sửa hai trường khác nhau khi mất mạng: giữ cả hai', async () => {
    const u = await S.user(), t = S.transport(u), [a, b] = [await device(), await device()]
    add(a, 'v'); await syncOnce(a, t); await syncOnce(b, t)
    a.mutate([{ kind: 'task', id: 'v', patch: { title: 'mới' } }])
    b.mutate([{ kind: 'task', id: 'v', patch: { priority: 1 } }])
    await syncOnce(a, t); await syncOnce(b, t); await syncOnce(a, t)
    for (const s of [a, b]) expect(s.get('task', 'v')).toMatchObject({ title: 'mới', priority: 1 })
  })
  it('cùng một trường: bản sửa sau thắng dù đồng bộ trước', async () => {
    const u = await S.user(), t = S.transport(u), [a, b] = [await device(), await device()]
    add(a, 'v'); await syncOnce(a, t); await syncOnce(b, t)
    a.mutate([{ kind: 'task', id: 'v', patch: { title: 'cũ hơn' } }]); await wait()
    b.mutate([{ kind: 'task', id: 'v', patch: { title: 'sau cùng' } }])
    await syncOnce(b, t); await syncOnce(a, t); await syncOnce(b, t)
    expect([a, b].map((s) => s.get('task', 'v')!.title)).toEqual(['sau cùng', 'sau cùng'])
  })
  it('mất mạng: thay đổi còn nguyên sau khi đóng mở app rồi mới đẩy', async () => {
    const u = await S.user(), net = { up: false }, t = S.transport(u, net), a = await device()
    add(a, 'v'); await expect(syncOnce(a, t)).rejects.toThrow(); await a.flush(); a.close()
    const a2 = await new Store(a.name, true).open()
    expect(a2.get('task', 'v')?.title).toBe('v')
    net.up = true; await syncOnce(a2, t)
    const b = await device(); await syncOnce(b, t)
    expect(b.get('task', 'v')?.title).toBe('v')
  })
  it('sửa tiếp trong lúc đang đẩy thì không mất', async () => {
    const u = await S.user(), t = S.transport(u), [a, b] = [await device(), await device()]
    add(a, 'v')
    let once = true
    await syncOnce(a, { ...t, push: async (c) => { await t.push(c); if (once) { once = false; a.mutate([{ kind: 'task', id: 'v', patch: { title: 'gõ thêm' } }]) } } })
    await syncOnce(b, t)
    expect([a.get('task', 'v')!.title, b.get('task', 'v')!.title]).toEqual(['gõ thêm', 'gõ thêm'])
  })
  it('máy lên bản mới nhận đủ loại dữ liệu mà bản cũ đã bỏ qua', async () => {
    const u = await S.user(), t = S.transport(u), [a, old] = [await device(), await device()]
    a.mutate([{ kind: 'sheet', id: 's', patch: { name: 'Lịch đăng bài', url: 'https://docs.google.com/spreadsheets/d/x', pinned: true } }])
    add(a, 'v'); await syncOnce(a, t)
    // Bản cũ: đã kéo hết, con trỏ ở cuối, nhưng không biết loại "sheet"
    const last = (await t.pull(0, 500)).at(-1)!.rev
    await old.applyServer((await t.pull(0, 500)).filter((r) => r.type !== 'sheet'), +last)
    await old.db.meta.delete('kinds'); old.close()
    const b = await new Store(old.name, true).open()
    await syncOnce(b, t)
    expect(b.get('sheet', 's')).toMatchObject({ name: 'Lịch đăng bài', pinned: true })
    const cur = await b.cursor(); b.close()
    expect(await (await new Store(old.name, true).open()).cursor()).toBe(cur) // chỉ kéo lại một lần
  })
  it('kéo nhiều trang', async () => {
    const u = await S.user(), t = S.transport(u), [a, b] = [await device(), await device()]
    for (let i = 0; i < 120; i++) add(a, 'k' + i)
    await syncOnce(a, t); await syncOnce(b, t, 50)
    expect(b.all('task')).toHaveLength(120)
  })
  it('đồng hồ chạy nhanh không thắng mãi', async () => {
    const u = await S.user(), t = S.transport(u), [a, b] = [await device(), await device()]
    a.clock = new Clock(a.device, () => Date.now() + 86400000)
    add(a, 'v', { title: 'từ tương lai' }); await syncOnce(a, t); await syncOnce(b, t); await wait()
    b.mutate([{ kind: 'task', id: 'v', patch: { title: 'đúng giờ' } }]); await syncOnce(b, t); await syncOnce(a, t)
    expect(a.get('task', 'v')!.title).toBe('đúng giờ')
  })
  it('xoá vĩnh viễn: máy offline lâu ngày không làm sống lại', async () => {
    const u = await S.user(), t = S.transport(u), [a, b] = [await device(), await device()]
    add(a, 'v'); await syncOnce(a, t); await syncOnce(b, t)
    b.mutate([{ kind: 'task', id: 'v', patch: { title: 'sửa lúc offline' } }])
    a.mutate([{ kind: 'task', id: 'v', patch: { purge: true } as any }]); await syncOnce(a, t)
    await syncOnce(b, t); await syncOnce(a, t)
    expect([a.get('task', 'v'), b.get('task', 'v')]).toEqual([undefined, undefined])
  })
  it('hoàn tác trả về giá trị cũ', async () => {
    const a = await device(); add(a, 'v', { priority: 2 })
    const s = a.mutate([{ kind: 'task', id: 'v', patch: { priority: 1, deletedAt: 'x' } }]); a.revert(s)
    expect(a.get('task', 'v')).toMatchObject({ priority: 2, deletedAt: null })
  })
})

describe('cách ly và quyền', () => {
  it('người này không thấy, không ghi được dữ liệu người kia', async () => {
    const [u, v] = [await S.user(), await S.user()], a = await device()
    add(a, 'bí mật'); await syncOnce(a, S.transport(u))
    expect(await S.transport(v).pull(0, 100)).toEqual([])
    expect(await S.as(v, 'select * from public.records')).toEqual([])
    await expect(S.as(v, `update public.records set data='{}'`)).rejects.toThrow(/permission/)
    await expect(S.as(null, 'select * from public.records')).rejects.toThrow(/permission/)
    await expect(S.as(null, `select public.push_changes('[]')`)).rejects.toThrow(/permission/)
    await expect(S.as(v, 'select * from public.claim_notifications()')).rejects.toThrow(/permission/)
    await expect(S.as(v, 'select * from public.push_subscriptions')).rejects.toThrow(/permission/)
  })
  it('xoá tài khoản xoá hết dữ liệu', async () => {
    const u = await S.user(), a = await device(); add(a, 'v'); await syncOnce(a, S.transport(u))
    await S.as(u, 'select public.delete_account()')
    expect((await S.db.query('select 1 from public.records where user_id=$1', [u])).rows).toEqual([])
  })
})

describe('nhắc việc phía máy chủ', () => {
  const claim = (u: string) => S.as(null, 'select * from public.claim_notifications()', [], 'service_role').then((r) => r.filter((x: any) => x.user_id === u))
  const iso = (min: number) => new Date(Date.now() + min * 60000).toISOString()
  const sub = (u: string) => S.as(u, 'select public.save_push($1,$2,$3)', ['https://push/' + u, 'k', 'a'])
  it('gửi đúng một lần, bỏ qua việc chưa tới giờ, đã xong, đã xoá', async () => {
    const u = await S.user(), a = await device(); await sub(u)
    add(a, 'den', { remindAt: iso(-1) }); add(a, 'chua', { remindAt: iso(5) }); add(a, 'xong', { remindAt: iso(-1), completedAt: iso(-2) }); add(a, 'xoa', { remindAt: iso(-1), deletedAt: iso(0) }); add(a, 'cu', { remindAt: iso(-120) })
    await syncOnce(a, S.transport(u))
    expect((await claim(u)).map((r: any) => r.record_id)).toEqual(['den'])
    expect(await claim(u)).toEqual([])
  })
  it('nút Hoãn và Xong trên thông báo cập nhật việc trên mọi máy', async () => {
    const u = await S.user(), t = S.transport(u), a = await device(); await sub(u)
    add(a, 'v', { remindAt: iso(-1) }); await syncOnce(a, t)
    const [x] = await claim(u)
    const act = (tok: string, k: string) => S.as(null, 'select public.notification_action($1,$2) ok', [tok, k]).then((r) => r[0].ok)
    expect(await act(crypto.randomUUID(), 'done')).toBe(false)
    expect(await act(x.token, 'snooze10')).toBe(true); await syncOnce(a, t)
    expect(Date.parse(a.get('task', 'v')!.remindAt!)).toBeGreaterThan(Date.now() + 9 * 60000)
    expect(await act(x.token, 'done')).toBe(true); await syncOnce(a, t)
    expect(a.get('task', 'v')!.completedAt).toBeTruthy()
  })
  it('tóm tắt sáng theo múi giờ; cài đặt hỏng của người khác không chặn', async () => {
    const u = await S.user(), bad = await S.user(), a = await device(), b = await device(); await sub(u); await sub(bad)
    const [{ hm, d }] = (await S.db.query<any>(`select to_char(now() at time zone 'Asia/Ho_Chi_Minh','HH24:MI') hm, to_char(now() at time zone 'Asia/Ho_Chi_Minh','YYYY-MM-DD') d`)).rows
    a.mutate([{ kind: 'settings', id: 'settings', patch: { tz: 'Asia/Ho_Chi_Minh', morning: hm, evening: null, lang: 'vi' } }]); add(a, 'nay', { dueDate: d }); add(a, 'tre', { dueDate: '2020-01-01' })
    a.mutate([{ kind: 'habit', id: 'h', patch: { name: 'Nước', target: 8, freq: { type: 'daily' }, remindTime: hm } }])
    b.mutate([{ kind: 'settings', id: 'settings', patch: { tz: 'Sao/Hoả', morning: '99:99' } }])
    await syncOnce(a, S.transport(u)); await syncOnce(b, S.transport(bad))
    const r = await claim(u)
    expect(r.find((x: any) => x.kind === 'morning').info).toEqual({ late: 1, today: 1 })
    expect(r.find((x: any) => x.kind === 'habit').info.title).toBe('Nước')
  })
})
