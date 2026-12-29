import Dexie, { type Table } from 'dexie'

/** Tệp Excel, Word mở trong app: chỉ nằm trên máy này, tách khỏi dữ liệu đồng bộ. orig: bản lúc mới mở, giữ lại từ lần sửa đầu tiên. */
export interface FileMeta { id: string; name: string; size: number; openedAt: string }
class FilesDB extends Dexie {
  list!: Table<FileMeta, string>
  data!: Table<{ id: string; buf: ArrayBuffer; orig?: ArrayBuffer }, string>
  /** Ảnh của ý tưởng, mục tiêu, thư viện. up: 1 là còn phải đưa lên máy chủ */
  images!: Table<{ id: string; url: string; up: 0 | 1 }, string>
  constructor(name: string) { super(name); this.version(1).stores({ list: 'id', data: 'id' }); this.version(2).stores({ images: 'id, up' }) }
}
/** Mỗi tài khoản một ngăn riêng, đi theo tên kho dữ liệu của tài khoản đó */
export const filesName = (store: string) => store + '-files'
let cur: FilesDB | null = null
const db = (store: string) => { if (cur?.name !== filesName(store)) { cur?.close(); cur = new FilesDB(filesName(store)) } return cur! }

export const listFiles = async (store: string) => (await db(store).list.toArray()).sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1))
export const readFile = async (store: string, id: string) => { const d = db(store), [meta, data] = await Promise.all([d.list.get(id), d.data.get(id)]); return meta && data ? { meta, buf: data.buf, orig: data.orig } : null }
export const putFile = (store: string, meta: FileMeta, buf: ArrayBuffer, orig?: ArrayBuffer) => { const d = db(store); return d.transaction('rw', d.list, d.data, async () => { await d.list.put(meta); await d.data.put({ id: meta.id, buf, ...(orig && { orig }) }) }) }
/** Lưu bản đã sửa, giữ lại bản gốc */
export const saveFile = (store: string, id: string, buf: ArrayBuffer) => { const d = db(store); return d.transaction('rw', d.list, d.data, async () => { const x = await d.data.get(id); if (!x) return; await d.data.put({ id, buf, orig: x.orig ?? x.buf }); await d.list.update(id, { size: buf.byteLength, openedAt: new Date().toISOString() }) }) }
export const renameFile = (store: string, id: string, name: string) => db(store).list.update(id, { name })
export const touchFile = (store: string, id: string) => db(store).list.update(id, { openedAt: new Date().toISOString() })
export const dropFile = (store: string, id: string) => { const d = db(store); return d.transaction('rw', d.list, d.data, async () => { await d.list.delete(id); await d.data.delete(id) }) }
export const getImage = (store: string, id: string) => db(store).images.get(id)
export const putImage = (store: string, id: string, url: string, up: 0 | 1) => db(store).images.put({ id, url, up })
export const imagesToSend = (store: string) => db(store).images.where('up').equals(1).toArray()
export const imageSent = (store: string, id: string) => db(store).images.update(id, { up: 0 })
/** Tệp mở trước khi đăng nhập đi theo vào tài khoản */
export async function moveFiles(from: string, to: string) {
  if (!(await Dexie.exists(filesName(from)))) return
  const a = new FilesDB(filesName(from)), b = new FilesDB(filesName(to))
  try {
    for (const meta of await a.list.toArray()) { const x = await a.data.get(meta.id); if (x) await b.transaction('rw', b.list, b.data, async () => { await b.list.put(meta); await b.data.put(x) }) }
    for (const x of await a.images.toArray()) await b.images.put({ ...x, up: 1 })
    await a.delete()
  } finally { a.close(); b.close() }
}

// Lần ghi tệp gần nhất, để chỗ nào sắp rời trang đợi được cho xong
let last: Promise<unknown> = Promise.resolve()
export const saving = (p: Promise<unknown>) => { last = p.catch(() => {}) }
export const filesSaved = () => last
