import type { Pending } from './db'
import type { ServerRow, Store } from './store'

export interface WireChange { type: string; id: string; fields: Record<string, { v: unknown; t: string }> }
export interface Transport {
  push(changes: WireChange[]): Promise<void>
  pull(since: number, limit: number): Promise<ServerRow[]>
}
export type SyncState = 'off' | 'syncing' | 'ok' | 'offline' | 'error'

const group = (p: Pending[]): WireChange[] => {
  const m = new Map<string, WireChange>()
  for (const x of p) {
    let c = m.get(x.rec)
    if (!c) m.set(x.rec, (c = { type: x.kind, id: x.id, fields: {} }))
    c.fields[x.field] = { v: x.v, t: x.t }
  }
  return [...m.values()]
}

export async function syncOnce(store: Store, tr: Transport, page = 500) {
  for (;;) {
    const p = await store.pending()
    if (!p.length) break
    await tr.push(group(p))
    await store.acked(p)
  }
  for (;;) {
    const since = await store.cursor()
    const rows = await tr.pull(since, page)
    if (rows.length) await store.applyServer(rows, Math.max(...rows.map((r) => +r.rev)))
    if (rows.length < page) break
  }
}

/** Chạy nền: đẩy sau khi sửa, kéo khi có tín hiệu, tự lùi dần khi lỗi. */
export class Syncer {
  state: SyncState = 'off'
  lastOk: number | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private running = false
  private again = false
  private fails = 0
  private stopped = false
  constructor(private store: Store, private tr: Transport, private onState: () => void, private onSynced: () => void = () => {}) {
    store.onLocalChange = () => this.request(400)
    addEventListener('online', this.wake)
    addEventListener('offline', this.wake)
    document.addEventListener('visibilitychange', this.wake)
    this.request(0)
  }
  private wake = () => {
    this.fails = 0
    // Khi app bị đẩy xuống nền: đẩy ngay, trình duyệt có thể đóng băng bất cứ lúc nào
    this.request(0)
  }
  stop() {
    this.stopped = true
    clearTimeout(this.timer)
    removeEventListener('online', this.wake); removeEventListener('offline', this.wake)
    document.removeEventListener('visibilitychange', this.wake)
    this.store.onLocalChange = () => {}
  }
  private set(s: SyncState) { if (this.state !== s) { this.state = s; this.onState() } }
  request(delay = 0) {
    if (this.stopped) return
    if (this.running) { this.again = true; return }
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.run(), delay)
  }
  async run() {
    if (this.running || this.stopped) return
    if (!navigator.onLine) return this.set('offline')
    this.running = true
    this.set('syncing')
    let wait = 30000
    try {
      const go = () => syncOnce(this.store, this.tr)
      if (navigator.locks) await navigator.locks.request('embo-daily-sync:' + this.store.name, go); else await go()
      this.fails = 0
      this.lastOk = Date.now()
      this.set('ok')
      this.onSynced()
    } catch (e) {
      console.warn('sync', e)
      wait = Math.min(60000, 2000 * 2 ** this.fails++)
      this.set(navigator.onLine ? 'error' : 'offline')
    } finally { this.running = false }
    const soon = this.again
    this.again = false
    this.request(soon ? 300 : wait)
  }
}
