import { useEffect, useState } from 'react'
import { t } from '../lib/i18n'
import { shrink } from '../lib/image'
import { say } from '../ui/state'
import { getImage, imageSent, imagesToSend, putImage } from './files'
import { session, store, supabase } from './session'

const mem = new Map<string, string>(), isId = (s: string) => /^[0-9a-f-]{36}$/.test(s)
export const isImageData = (s: unknown): s is string => typeof s === 'string' && s.length <= 420000 && /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(s)

/** Thu nhỏ rồi cất trên máy; đưa lên máy chủ khi đồng bộ. Trả về mã ảnh. */
export async function addImage(f: Blob): Promise<string | null> {
  try {
    const url = await shrink(f, 1200, 300e3)
    if (!isImageData(url)) throw new Error('image too big')
    const id = crypto.randomUUID()
    await putImage(store().name, id, url, 1); mem.set(id, url)
    sendImages()
    return id
  } catch (e) { console.warn(e); say(t('Không đọc được ảnh này. Hãy thử ảnh khác.'), undefined, 'error'); return null }
}

let busy = false
export async function sendImages() {
  const s = session.get()
  if (!s?.account || s.needLogin || busy || !navigator.onLine) return
  busy = true
  try {
    for (const x of await imagesToSend(s.store.name)) {
      const { error } = await (await supabase()).rpc('save_image', { p_id: x.id, p_data: x.url })
      if (error?.code === '54000') { say(t('Đã đủ 150 ảnh. Ảnh mới chỉ nằm trên máy này; hãy xoá bớt ảnh cũ.'), undefined, 'error'); break }
      if (error) throw error
      await imageSent(s.store.name, x.id)
    }
  } catch (e) { console.warn('images', e) } finally { busy = false }
}

export async function loadImage(id: string): Promise<string | null> {
  if (mem.has(id)) return mem.get(id)!
  const { store: s, account } = session.get()!
  let url = (await getImage(s.name, id))?.url
  if (!url && account && navigator.onLine) {
    const { data } = await (await supabase()).from('images').select('data').eq('id', id).maybeSingle()
    if (isImageData(data?.data)) { url = data.data as string; await putImage(s.name, id, url, 0) }
  }
  if (url) mem.set(id, url)
  return url ?? null
}

/** Nhận link https hoặc mã ảnh; trả về địa chỉ dùng được cho thẻ img */
export function useImage(ref: string | null | undefined): string | null {
  const web = ref && /^https:\/\//.test(ref) ? ref : null, [url, setUrl] = useState<string | null>(() => (ref && mem.get(ref)) || null), sync = session.use()!.sync
  useEffect(() => {
    let on = true
    if (!ref || web || !isId(ref)) setUrl(null)
    else if (mem.has(ref)) setUrl(mem.get(ref)!)
    else loadImage(ref).then((u) => on && setUrl(u)).catch((e) => console.warn(e))
    return () => { on = false }
  }, [ref, sync === 'ok'])
  return web ?? url
}
