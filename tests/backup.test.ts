import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it } from 'vitest'
import { Store } from '../src/data/store'
import { syncOnce } from '../src/data/sync'
import { taskDefaults, type Task } from '../src/data/types'
import { startServer } from './server'

let S: Awaited<ReturnType<typeof startServer>>
beforeAll(async () => { S = await startServer() })
let n = 0
const device = () => new Store('bk' + n++, true).open()
const add = (s: Store, id: string, p: Partial<Task> = {}) => s.mutate([{ kind: 'task', id, patch: { ...taskDefaults(), title: id, ...p } }])
const edit = (s: Store, id: string, patch: Partial<Task>) => s.mutate([{ kind: 'task', id, patch }])
const night = () => S.db.exec('select public.backup_all()')
const wait = () => new Promise((r) => setTimeout(r, 5))
const list = (u: string) => S.as<{ id: number; kind: string; changed: number }>(u, 'select * from public.list_backups()')
const restore = async (u: string, id: number) => (await S.as<{ r: number }>(u, 'select public.restore_backup($1) r', [id]))[0].r
const age = (u: string, days: number) => S.db.exec(`update public.backups set at = at - interval '${days} days' where user_id = '${u}'; update public.record_versions set at = at - interval '${days} days' where user_id = '${u}'`)

describe('sao lưu hằng ngày', () => {
  it('khôi phục: sửa, xoá, xoá hẳn đều về như cũ; thứ mới vào Thùng rác; quay lại được', async () => {
    const u = await S.user(), tr = S.transport(u), a = await device(), b = await device()
    add(a, 'sửa'); add(a, 'xoá'); add(a, 'xoá hẳn', { note: 'quan trọng' }); add(a, 'yên')
    a.mutate([{ kind: 'settings', id: 'settings', patch: { name: 'Thư' } as any }]); await syncOnce(a, tr); await syncOnce(b, tr); await night()
    await wait(); edit(a, 'sửa', { title: 'hỏng', note: 'thêm' }); edit(a, 'xoá', { deletedAt: new Date().toISOString() }); edit(a, 'xoá hẳn', { purge: true } as any); add(a, 'mới'); await syncOnce(a, tr); await syncOnce(b, tr)
    expect(b.get('task', 'xoá hẳn')).toBeUndefined()
    const [bk] = await list(u); expect(bk).toMatchObject({ kind: 'daily', changed: 5 }); const undo = await restore(u, bk.id)
    for (const s of [a, b]) {
      await syncOnce(s, tr)
      expect(s.get('task', 'sửa')).toMatchObject({ title: 'sửa', note: '' }); expect(s.get('task', 'xoá')?.deletedAt).toBeNull(); expect(s.get('task', 'xoá hẳn')).toMatchObject({ note: 'quan trọng', deletedAt: null }); expect(s.get('task', 'mới')?.deletedAt).toBeTruthy(); expect(s.get('settings', 'settings')?.name).toBe('Thư')
    }
    // Sửa tiếp sau khi khôi phục vẫn được
    await wait(); edit(b, 'sửa', { title: 'sửa tiếp' }); await syncOnce(b, tr); await syncOnce(a, tr); expect(a.get('task', 'sửa')?.title).toBe('sửa tiếp')
    await restore(u, undo); await syncOnce(a, tr)
    expect(a.get('task', 'sửa')).toMatchObject({ title: 'hỏng', note: 'thêm' }); expect(a.get('task', 'mới')?.deletedAt).toBeNull(); expect(a.get('task', 'xoá')?.deletedAt).toBeTruthy()
  })
  it('máy ngoại tuyến giữ bản sửa cũ không đè lên bản khôi phục', async () => {
    const u = await S.user(), tr = S.transport(u), a = await device(), b = await device()
    add(a, 'k'); await syncOnce(a, tr); await syncOnce(b, tr); await night(); await wait(); edit(b, 'k', { title: 'sửa lúc mất mạng' }); await b.flush(); edit(a, 'k', { title: 'hỏng' }); await syncOnce(a, tr); await wait()
    await restore(u, (await list(u))[0].id); await syncOnce(b, tr); await syncOnce(a, tr)
    expect(a.get('task', 'k')?.title).toBe('k'); expect(b.get('task', 'k')?.title).toBe('k')
  })
  it('không đổi gì thì không tốn thêm, chỉ chép thứ đã đổi', async () => {
    const u = await S.user(), tr = S.transport(u), a = await device()
    for (let i = 0; i < 20; i++) add(a, 't' + i); await syncOnce(a, tr); await night(); await night(); expect(await list(u)).toHaveLength(1)
    edit(a, 't3', { title: 'x' }); await syncOnce(a, tr); await night(); expect((await list(u)).map((x) => x.changed)).toEqual([1, 20])
  })
  it('giữ 30 ngày rồi dọn, nhưng thứ lâu không đổi vẫn khôi phục được', async () => {
    const u = await S.user(), tr = S.transport(u), a = await device()
    add(a, 'lâu'); add(a, 'đổi', { title: 'bản 1' }); await syncOnce(a, tr); await night(); await age(u, 20)
    edit(a, 'đổi', { title: 'bản 2' }); await syncOnce(a, tr); await night(); await age(u, 20) // 40 và 20 ngày
    edit(a, 'đổi', { title: 'bản 3' }); edit(a, 'lâu', { purge: true } as any); await syncOnce(a, tr); await night()
    expect(await list(u)).toHaveLength(3); await age(u, 15); await night(); expect(await list(u)).toHaveLength(2) // 55 (bỏ), 35 (gốc), 15
    const kept = (await S.db.query<{ x: string }>(`select id || ':' || coalesce(data ->> 'title', '-') x from public.record_versions where user_id = $1 order by at, id`, [u])).rows.map((r) => r.x); expect(kept).toEqual(['lâu:lâu', 'đổi:bản 2', 'lâu:-', 'đổi:bản 3'].sort((p, q) => kept.indexOf(p) - kept.indexOf(q)))
    await restore(u, (await list(u)).at(-1)!.id); await syncOnce(a, tr); expect(a.get('task', 'lâu')?.title).toBe('lâu'); expect(a.get('task', 'đổi')?.title).toBe('bản 2')
    await age(u, 60); await S.db.exec('select public.prune_backups()'); const x = (await S.db.query<{ n: number }>(`select count(*)::int n from public.record_versions where user_id = $1`, [u])).rows[0].n; expect(x).toBe(2) // chỉ còn bản cuối của mỗi thứ
  })
  it('không ai xem hay khôi phục được bản của người khác; giới hạn 20 lần một ngày', async () => {
    const u = await S.user(), v = await S.user(), a = await device(); add(a, 'riêng'); await syncOnce(a, S.transport(u)); await night(); const id = (await list(u))[0].id
    expect(await list(v)).toEqual([]); await expect(restore(v, id)).rejects.toThrow('không có bản sao lưu này')
    for (const t of ['backups', 'record_versions']) await expect(S.as(u, `select * from public.${t}`)).rejects.toThrow(/permission denied/)
    for (const f of [`backup_user('${u}', 'daily')`, 'backup_all()', 'prune_backups()']) await expect(S.as(u, `select public.${f}`)).rejects.toThrow(/permission denied/)
    await expect(S.as(null, `select public.restore_backup(${id})`)).rejects.toThrow(/permission denied/)
    await S.db.exec(`insert into public.backups (user_id, at, kind, rev, changed) select '${u}', now(), 'before', 0, 0 from generate_series(1, 20)`); await expect(restore(u, id)).rejects.toThrow('quá nhiều lần')
    await S.db.exec(`delete from auth.users where id = '${u}'`); expect((await S.db.query(`select 1 from public.record_versions where user_id = '${u}'`)).rows).toEqual([])
  })
})
