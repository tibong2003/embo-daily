import Dexie, { type Table } from 'dexie'

/** Tệp mở để xem (Excel, Word, CSV): chỉ nằm trên máy này, tách khỏi dữ liệu đồng bộ. */
export interface FileMeta { id: string; name: string; size: number; openedAt: string }
class FilesDB extends Dexie {
  list!: Table<FileMeta, string>
  data!: Table<{ id: string; buf: ArrayBuffer }, string>
  constructor(name: string) { super(name); this.version(1).stores({ list: 'id', data: 'id' }) }
}
/** Mỗi tài khoản một ngăn riêng, đi theo tên kho dữ liệu của tài khoản đó */
export const filesName = (store: string) => store + '-files'
let cur: FilesDB | null = null
const db = (store: string) => { if (cur?.name !== filesName(store)) { cur?.close(); cur = new FilesDB(filesName(store)) } return cur! }

export const listFiles = async (store: string) => (await db(store).list.toArray()).sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1))
export const readFile = async (store: string, id: string) => { const d = db(store), [meta, data] = await Promise.all([d.list.get(id), d.data.get(id)]); return meta && data ? { meta, buf: data.buf } : null }
export const putFile = (store: string, meta: FileMeta, buf: ArrayBuffer) => { const d = db(store); return d.transaction('rw', d.list, d.data, async () => { await d.list.put(meta); await d.data.put({ id: meta.id, buf }) }) }
export const touchFile = (store: string, id: string) => db(store).list.update(id, { openedAt: new Date().toISOString() })
export const dropFile = (store: string, id: string) => { const d = db(store); return d.transaction('rw', d.list, d.data, async () => { await d.list.delete(id); await d.data.delete(id) }) }
/** Tệp mở trước khi đăng nhập đi theo vào tài khoản */
export async function moveFiles(from: string, to: string) {
  if (!(await Dexie.exists(filesName(from)))) return
  const a = new FilesDB(filesName(from)), b = new FilesDB(filesName(to))
  try {
    for (const meta of await a.list.toArray()) { const x = await a.data.get(meta.id); if (x) await b.transaction('rw', b.list, b.data, async () => { await b.list.put(meta); await b.data.put(x) }) }
    await a.delete()
  } finally { a.close(); b.close() }
}
