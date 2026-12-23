import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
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
  it('loại dữ liệu mới đồng bộ được; máy chủ từ chối loại lạ', async () => {
    const u = await S.user(), t = S.transport(u), [a, b] = [await device(), await device()]
    a.mutate([{ kind: 'media', id: 'm', patch: { title: 'Nhà giả kim', quotes: [{ id: '1', t: 'câu' }] } }, { kind: 'idea', id: 'i', patch: { text: 'ý' } }, { kind: 'goal', id: 'g', patch: { title: 'đích', year: 2027 } }, { kind: 'review', id: '2026-12-21', patch: { good: 'tốt' } }])
    await syncOnce(a, t); await syncOnce(b, t)
    expect([b.get('media', 'm')?.quotes[0].t, b.get('idea', 'i')?.text, b.get('goal', 'g')?.year, b.get('review', '2026-12-21')?.good]).toEqual(['câu', 'ý', 2027, 'tốt'])
    await expect(t.push([{ type: 'la', id: 'x', fields: { a: { v: 1, t: a.clock.tick() } } }])).rejects.toThrow()
  })
  it('ảnh: chỉ chủ xem được, chặn nội dung lạ, chỉ dọn ảnh không còn ai dùng', async () => {
    const [u, v] = [await S.user(), await S.user()], id = () => crypto.randomUUID(), [x, y] = [id(), id()], png = 'data:image/png;base64,iVBORw0KGgo='
    const put = (who: string, i: string, d = png) => S.as(who, 'select public.save_image($1, $2)', [i, d])
    await put(u, x); await put(u, x); await put(u, y)
    expect(await S.as(u, 'select id from public.images')).toHaveLength(2)
    expect(await S.as(v, 'select id from public.images')).toHaveLength(0)
    for (const bad of ['data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html;base64,PGI+', 'data:image/png;base64,"><script>', 'x']) await expect(put(u, id(), bad)).rejects.toThrow()
    await expect(S.as(u, 'insert into public.images (user_id, id, data) values ($1, $2, $3)', [u, id(), png])).rejects.toThrow()
    await expect(S.as(null, 'select public.save_image($1, $2)', [id(), png])).rejects.toThrow()
    const a = await device(); a.mutate([{ kind: 'idea', id: 'i', patch: { text: '', image: x } }]); await syncOnce(a, S.transport(u))
    await S.db.query(`update public.images set used_at = now() - interval '40 days'`); await S.db.query('select public.clean_images()')
    expect((await S.as<{ id: string }>(u, 'select id from public.images')).map((r) => r.id)).toEqual([x])
  })
  it('mỗi người tối đa 150 ảnh', async () => {
    const u = await S.user(), png = 'data:image/png;base64,iVBORw0KGgo='
    await S.db.query(`insert into public.images (user_id, id, data) select $1, gen_random_uuid()::text, $2 from generate_series(1, 150)`, [u, png])
    await expect(S.as(u, 'select public.save_image($1, $2)', [crypto.randomUUID(), png])).rejects.toThrow('150')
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
  it('nhắc review: chỉ Chủ nhật, đúng giờ, bỏ qua khi đã review hoặc đã tắt', async () => {
    // Tìm múi giờ mà lúc này đang là Chủ nhật không phải lúc nào cũng có, nên kiểm bằng cách dời đồng hồ của local_slot
    const [u, off, did] = [await S.user(), await S.user(), await S.user()]; for (const x of [u, off, did]) await sub(x)
    const [{ def }] = (await S.db.query<{ def: string }>(`select pg_get_functiondef('public.local_slot'::regproc) def`)).rows
    const at = async (d: string, hm: string) => { await S.db.exec(`create or replace function public.local_slot(tz text, hm text) returns date language sql stable as $$ select case when hm = '${hm}' then date '${d}' end $$`) }
    const set = async (who: string, patch: object, fin?: string) => { const a = await device(); a.mutate([{ kind: 'settings', id: 'settings', patch: { tz: 'Asia/Ho_Chi_Minh', morning: null, evening: null, ...patch } }]); if (fin) a.mutate([{ kind: 'review', id: fin, patch: { finishedAt: '2026-12-27T01:00:00Z' } }]); await syncOnce(a, S.transport(who)) }
    await set(u, {}); await set(off, { reviewAt: null }); await set(did, { reviewAt: '19:00' }, '2026-12-21')
    const got = async (who: string) => (await claim(who)).filter((x: any) => x.kind === 'review').length
    try {
      await at('2026-12-26', '19:00'); expect(await got(u)).toBe(0)
      await at('2026-12-27', '18:00'); expect(await got(u)).toBe(0)
      await at('2026-12-27', '19:00'); const r = (await S.db.query<any>('select * from public.claim_notifications()')).rows.filter((x) => x.kind === 'review').map((x) => x.user_id)
      expect(r).toEqual([u]); expect(await got(u)).toBe(0)
    } finally { await S.db.exec(def) }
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

describe('đóng trang khi chưa lưu xong', () => {
  // localStorage và sự kiện trang giả, vì phép thử chạy trong Node
  const page = () => { const m: Record<string, string> = {}, on = new EventTarget(); vi.stubGlobal('localStorage', new Proxy({ getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v }, removeItem: (k: string) => { delete m[k] } }, { ownKeys: () => Object.keys(m), getOwnPropertyDescriptor: (_, k) => ({ value: m[k as string], enumerable: true, configurable: true }) })); vi.stubGlobal('addEventListener', on.addEventListener.bind(on)); vi.stubGlobal('removeEventListener', on.removeEventListener.bind(on)); return { m, fire: (e: string) => on.dispatchEvent(new Event(e)) } }
  /** Trang bị tắt giữa chừng: không giao dịch nào sau đó xuống được đĩa */
  const kill = (s: Store) => { (s as any).write = () => new Promise(() => {}) }

  it('lần mở sau có lại chữ vừa gõ, và vẫn đẩy lên máy chủ', async () => {
    const { m, fire } = page()
    try {
      const a = await device(); add(a, 'k'); await a.flush(); kill(a)
      a.mutate([{ kind: 'task', id: 'k', patch: { title: 'vừa gõ' } }]); await wait(); fire('pagehide')
      a.mutate([{ kind: 'task', id: 'k', patch: { note: 'gõ lúc đang đóng' } }]); a.close()
      const b = await new Store(a.name, true).open()
      expect(b.get('task', 'k')).toMatchObject({ title: 'vừa gõ', note: 'gõ lúc đang đóng' }); expect(Object.keys(m)).toEqual([])
      expect((await b.pending()).filter((p) => ['title', 'note'].includes(p.field)).map((p) => p.v).sort()).toEqual(['gõ lúc đang đóng', 'vừa gõ']); b.close()
    } finally { vi.unstubAllGlobals() }
  })
  it('lưu kịp thì không để lại nhật ký, và nhật ký cũ không đè bản mới hơn', async () => {
    const { m, fire } = page()
    try {
      const a = await device(); add(a, 'k'); fire('pagehide'); expect(Object.keys(m)).toHaveLength(1); fire('pageshow'); await a.flush(); await wait(); expect(Object.keys(m)).toEqual([])
      const w = (a as any).write; kill(a); a.mutate([{ kind: 'task', id: 'k', patch: { title: 'cũ' } }]); fire('pagehide'); a.close(); expect(w).toBeTruthy()
      const k = Object.keys(m)[0], kept = m[k]; const b = await new Store(a.name, true).open(); b.mutate([{ kind: 'task', id: 'k', patch: { title: 'mới' } }]); await b.flush(); b.close()
      m[k] = kept; const c = await new Store(a.name, true).open(); expect(c.get('task', 'k')?.title).toBe('mới'); c.close()
      m[k] = '{hỏng'; const d = await new Store(a.name, true).open(); expect(d.get('task', 'k')?.title).toBe('mới'); await d.wipe(); expect(Object.keys(m)).toEqual([])
    } finally { vi.unstubAllGlobals() }
  })
})
