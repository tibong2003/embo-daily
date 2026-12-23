import Dexie from 'dexie'
import { filesName } from './files'
import { Clock } from './hlc'
import { DailyDB, type Pending, type Row } from './db'
import { KINDS, type Kind, type Kinds } from './types'
import { ls } from '../lib/storage'

export type Change = { [K in Kind]: { kind: K; id: string; patch: Partial<Kinds[K]> } }[Kind]
export type Snapshot = { kind: Kind; id: string; patch: any; existed: boolean }
export interface ServerRow { type: Kind; id: string; data: any; rev: number; purged: boolean; hlc: string | null }

type Batch = { kind: Kind; id: string; patch: any }[]
const rkey = (k: string, id: string) => `${k}|${id}`
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

/**
 * Kho dữ liệu trên máy: đọc từ bộ nhớ (nhanh), ghi xuống IndexedDB cùng hàng đợi đồng bộ trong một giao dịch.
 * Trạng thái trên máy = bản của máy chủ + các trường đang chờ đẩy.
 */
export class Store {
  db: DailyDB
  clock!: Clock
  device = ''
  ready = false
  private maps = Object.fromEntries(KINDS.map((k) => [k, new Map()])) as { [K in Kind]: Map<string, Kinds[K]> }
  private arrays: Partial<Record<Kind, any[]>> = {}
  private listeners = new Set<() => void>()
  private inflight = new Map<Batch, Pending[]>()
  private leaving = false
  /** Nhật ký các thay đổi chưa kịp xuống IndexedDB lúc trang đóng; mỗi cửa sổ một khoá */
  private journal = ''
  private noted = false
  private chain: Promise<unknown> = Promise.resolve()
  private channel: BroadcastChannel | null = null
  onLocalChange: () => void = () => {}
  onError: (e: unknown) => void = (e) => console.error(e)

  constructor(readonly name: string, readonly syncable: boolean) { this.db = new DailyDB(name) }

  async open() {
    await this.db.open()
    const dev = await this.db.meta.get('device')
    this.device = dev?.value ?? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
    if (!dev) await this.db.meta.put({ key: 'device', value: this.device })
    // Bản app cũ bỏ qua loại dữ liệu nó chưa biết: khi có loại mới, kéo lại từ đầu để không sót
    const kinds = KINDS.join()
    if ((await this.db.meta.get('kinds'))?.value !== kinds) await this.db.meta.bulkPut([{ key: 'kinds', value: kinds }, { key: 'cursor', value: 0 }])
    this.clock = new Clock(this.device)
    await this.recover()
    await this.reload()
    this.journal = this.unsaved + crypto.randomUUID()
    globalThis.addEventListener?.('pagehide', this.leave); globalThis.addEventListener?.('pageshow', this.back)
    globalThis.document?.addEventListener('visibilitychange', this.seen)
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel('embo-daily:' + this.name)
      this.channel.onmessage = (e) => (e.data === 'reload' ? this.reload() : this.accept(e.data as Row[]))
    }
    this.ready = true
    this.emit()
    return this
  }
  async reload() {
    for (const k of KINDS) this.maps[k].clear()
    await this.db.records.each((r) => { this.maps[r.kind]?.set(r.id, r.data) })
    this.arrays = {}
    this.emit()
  }
  private get unsaved() { return `embo-daily:unsaved:${this.name}:` }
  private leave = () => { this.leaving = true; this.note() }
  private back = () => { this.leaving = false }
  private seen = () => (document.hidden ? this.leave() : this.back())
  /** Ghi đồng bộ (localStorage), vì trang sắp đóng thì giao dịch IndexedDB có thể bị huỷ giữa chừng */
  private note() { this.noted = this.inflight.size > 0; if (this.noted) ls.set(this.journal, JSON.stringify([...this.inflight].map(([batch, pend]) => ({ batch, pend })))); else ls.del(this.journal) }
  /** Ghi nốt những gì lần trước đóng trang chưa kịp lưu. Ghi lại lần hai cũng không sao. */
  private async recover() {
    for (const k of ls.keys(this.unsaved)) {
      try { for (const x of JSON.parse(ls.get(k) ?? '[]') as { batch: Batch; pend: Pending[] }[]) { x.pend.forEach((p) => this.clock.observe(p.t)); await this.write(x.batch, x.pend, true) }; ls.del(k) } catch (e) { console.warn('nhật ký', e) }
    }
  }
  close() { globalThis.removeEventListener?.('pagehide', this.leave); globalThis.removeEventListener?.('pageshow', this.back); globalThis.document?.removeEventListener('visibilitychange', this.seen); this.channel?.close(); this.db.close() }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  private emit() { this.listeners.forEach((f) => f()) }
  get<K extends Kind>(kind: K, id: string | null | undefined): Kinds[K] | undefined { return id ? this.maps[kind].get(id) : undefined }
  /** Mảng ổn định theo tham chiếu tới khi loại đó thay đổi (hợp với useSyncExternalStore) */
  all<K extends Kind>(kind: K): Kinds[K][] { return (this.arrays[kind] ??= [...this.maps[kind].values()]) }

  private setMem(kind: Kind, id: string, data: any | null) {
    const m = this.maps[kind] as Map<string, any>
    if (data) m.set(id, data); else m.delete(id)
    delete this.arrays[kind]
  }
  /** Nhận bản ghi từ tab khác hoặc máy chủ, giữ lại thay đổi đang ghi dở của tab này */
  private accept(rows: Row[]) {
    for (const r of rows) {
      let data = r.data
      if (data) for (const batch of this.inflight.keys()) for (const c of batch) if (c.kind === r.kind && c.id === r.id) data = { ...data, ...c.patch }
      this.setMem(r.kind, r.id, data)
    }
    if (rows.length) this.emit()
  }

  /** Ghi thay đổi; trả về ảnh chụp giá trị cũ để hoàn tác. */
  mutate(changes: Change[]): Snapshot[] {
    const before: Snapshot[] = [], batch: Batch = [], pend: Pending[] = []
    for (const c of changes) {
      const old = this.maps[c.kind].get(c.id) as any
      const patch: any = {}
      for (const [f, v] of Object.entries(c.patch)) if (f !== 'id' && v !== undefined && (!old || !same(old[f], v))) patch[f] = v
      if (!Object.keys(patch).length) continue
      before.push({ kind: c.kind, id: c.id, existed: !!old, patch: Object.fromEntries(Object.keys(patch).map((f) => [f, old?.[f] ?? null])) })
      this.setMem(c.kind, c.id, { ...(old ?? { id: c.id }), ...patch })
      batch.push({ kind: c.kind, id: c.id, patch })
      if (this.syncable) for (const [field, v] of Object.entries(patch))
        pend.push({ key: `${rkey(c.kind, c.id)}|${field}`, rec: rkey(c.kind, c.id), kind: c.kind, id: c.id, field, v, t: this.clock.tick() })
    }
    if (!batch.length) return before
    this.emit()
    this.inflight.set(batch, pend)
    if (this.leaving) this.note()
    this.chain = this.chain.then(async () => { this.channel?.postMessage(await this.write(batch, pend)) })
      .catch((e) => this.onError(e)).finally(() => { this.inflight.delete(batch); if (this.leaving || this.noted) this.note() })
    this.onLocalChange()
    return before
  }
  private async write(batch: Batch, pend: Pending[], late = false) {
    const rows: Row[] = []
    await this.db.transaction('rw', this.db.records, this.db.outbox, async () => {
      if (late) { // Cửa sổ khác có thể đã sửa tiếp đúng trường này: giữ bản mới hơn
        const cur = await this.db.outbox.bulkGet(pend.map((p) => p.key)), old = new Set(pend.filter((p, i) => cur[i] && cur[i].t > p.t).map((p) => p.key))
        if (old.size) { pend = pend.filter((p) => !old.has(p.key)); batch = batch.map((b) => ({ ...b, patch: Object.fromEntries(Object.entries(b.patch).filter(([f]) => !old.has(`${rkey(b.kind, b.id)}|${f}`))) })) }
      }
      const olds = await this.db.records.bulkGet(batch.map((b) => [b.kind, b.id] as [string, string]))
      const merged = new Map<string, Row>()
      batch.forEach((b, i) => {
        const k = rkey(b.kind, b.id), base = merged.get(k)?.data ?? olds[i]?.data ?? { id: b.id }
        merged.set(k, { kind: b.kind, id: b.id, data: { ...base, ...b.patch } })
      })
      rows.push(...merged.values())
      await this.db.records.bulkPut(rows)
      if (pend.length) await this.db.outbox.bulkPut(pend)
    })
    return rows
  }
  revert(snaps: Snapshot[]) {
    return this.mutate([...snaps].reverse().map((s) =>
      ({ kind: s.kind, id: s.id, patch: s.existed ? s.patch : { deletedAt: new Date().toISOString() } }) as Change))
  }
  flush() { return this.chain }

  // --- Phía đồng bộ
  async pending(limit = 400) { await this.chain; return this.db.outbox.limit(limit).toArray() }
  /** Chỉ xoá khỏi hàng đợi nếu trường đó chưa bị sửa tiếp trong lúc đang đẩy */
  async acked(sent: Pending[]) {
    await this.db.transaction('rw', this.db.outbox, async () => {
      const cur = await this.db.outbox.bulkGet(sent.map((s) => s.key))
      await this.db.outbox.bulkDelete(sent.filter((s, i) => cur[i]?.t === s.t).map((s) => s.key))
    })
  }
  async cursor(): Promise<number> { return (await this.db.meta.get('cursor'))?.value ?? 0 }
  async applyServer(rows: ServerRow[], cursor: number) {
    await this.chain
    const out: Row[] = []
    await this.db.transaction('rw', this.db.records, this.db.outbox, this.db.meta, async () => {
      const pend = await this.db.outbox.where('rec').anyOf(rows.map((r) => rkey(r.type, r.id))).toArray()
      const by = new Map<string, any>()
      for (const p of pend) by.set(p.rec, { ...by.get(p.rec), [p.field]: p.v })
      for (const r of rows) {
        if (!KINDS.includes(r.type)) continue
        if (r.purged) out.push({ kind: r.type, id: r.id, data: null })
        else out.push({ kind: r.type, id: r.id, data: { ...r.data, id: r.id, ...by.get(rkey(r.type, r.id)) } })
      }
      const dead = out.filter((o) => !o.data)
      await this.db.records.bulkPut(out.filter((o) => o.data))
      await this.db.records.bulkDelete(dead.map((d) => [d.kind, d.id] as [string, string]))
      if (dead.length) await this.db.outbox.where('rec').anyOf(dead.map((d) => rkey(d.kind, d.id))).delete()
      await this.db.meta.put({ key: 'cursor', value: cursor })
    })
    for (const r of rows) this.clock.observe(r.hlc)
    this.accept(out)
    this.channel?.postMessage(out)
  }
  /** Xoá hẳn khỏi máy (thùng rác quá 30 ngày ở chế độ chỉ-trên-máy) */
  async drop(ids: { kind: Kind; id: string }[]) {
    await this.chain
    await this.db.records.bulkDelete(ids.map((d) => [d.kind, d.id] as [string, string]))
    const rows = ids.map((d) => ({ ...d, data: null }))
    this.accept(rows); this.channel?.postMessage(rows)
  }
  async wipe() { await this.chain; ls.keys(this.unsaved).forEach(ls.del); this.channel?.close(); await this.db.delete(); await Dexie.delete(filesName(this.name)) }
}
