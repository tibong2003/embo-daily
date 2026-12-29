import { moveFiles } from './files'
import { ls, PREVIEW } from '../lib/storage'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { t } from '../lib/i18n'
import { atom, say } from '../ui/state'
import { Store, type Change, type ServerRow } from './store'
import { Syncer, syncOnce, type SyncState, type Transport } from './sync'
import { KINDS } from './types'

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const SERVER = URL_ ?? ''
export const hasServer = !!(URL_ && KEY)
export const providers = ((import.meta.env.VITE_AUTH_PROVIDERS as string | undefined) ?? '').split(',').map((s) => s.trim()).filter(Boolean) as ('google' | 'apple')[]

export interface Account { id: string; email: string }
const SAVED = 'embo-daily:account'
// Bản xem thử giữ tên cũ để không mất dữ liệu người xem đã nhập
const DB = PREVIEW ? 'nhip-' : 'embo-daily-'
const saved = (): Account | null => { try { return JSON.parse(ls.get(SAVED) ?? 'null') } catch { return null } }

export const session = atom<{ store: Store; account: Account | null; sync: SyncState; needLogin: boolean } | null>(null)
export const store = () => session.get()!.store
let syncer: Syncer | null = null
export let afterSync: () => void = () => {}
export const onAfterSync = (f: () => void) => { afterSync = f }

let client: Promise<SupabaseClient> | null = null
export const supabase = () => (client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(URL_!, KEY!, { auth: { flowType: 'pkce' } })))

const transport: Transport = {
  async push(changes) { const { error } = await (await supabase()).rpc('push_changes', { changes }); if (error) throw error },
  async pull(since, lim) {
    const { data, error } = await (await supabase()).rpc('pull_changes', { since, lim })
    if (error) throw error
    return data as ServerRow[]
  },
}

async function use(account: Account | null) {
  syncer?.stop(); syncer = null
  const s = new Store(DB + (account ? account.id : 'local'), !!account)
  s.onError = () => say(t('Không lưu được trên máy này. Hãy kiểm tra dung lượng trống rồi thử lại.'), undefined, 'error')
  await s.open()
  const old = session.get()?.store
  session.set({ store: s, account, sync: 'off', needLogin: false })
  old?.close()
  return s
}

/** Mở ngay dữ liệu trên máy (kể cả khi mất mạng), việc kiểm tra đăng nhập chạy sau. */
export async function boot() {
  navigator.storage?.persist?.().catch(() => {})
  const acc = hasServer ? saved() : null
  await use(acc)
  if (!hasServer) return
  const back = /[?&](code|error)=/.test(location.search)
  if (acc || back) {
    const sb = await supabase().catch(() => null)
    if (!sb) return
    const { data, error } = await sb.auth.getSession()
    if (back) history.replaceState(null, '', location.pathname)
    if (data.session) await signedIn(data.session.user)
    // Mất mạng lúc gia hạn phiên không phải là hết phiên: cứ chạy đồng bộ, có mạng sẽ tự gia hạn
    else if (acc && (!navigator.onLine || error?.name === 'AuthRetryableFetchError')) await startSync(acc)
    else if (acc) session.set((x) => x && { ...x, needLogin: true })
  }
}

export async function signedIn(user: User) {
  const acc = { id: user.id, email: user.email ?? '' }
  const cur = session.get()!
  ls.set(SAVED, JSON.stringify(acc))
  let moved: Change[] = []
  if (cur.account?.id !== acc.id) {
    // Việc đã ghi trước khi đăng nhập được mang theo vào tài khoản
    const from = cur.account ? null : cur.store
    if (from) { await from.flush(); moved = KINDS.flatMap((kind) => from.all(kind).map((r) => ({ kind, id: r.id, patch: { ...r } }) as Change)) }
    const s = await use(acc)
    if (from) await moveFiles(from.name, s.name).catch((e) => console.warn(e))
    if (moved.length) {
      s.mutate(moved.filter((m) => !(m.kind === 'settings' && s.get('settings', 'settings'))))
      await s.flush()
      await new Store(DB + 'local', false).wipe()
    }
  }
  session.set((x) => x && { ...x, needLogin: false })
  startSync(acc).catch((e) => console.warn('realtime', e))
  return moved.filter((m) => m.kind === 'task').length
}

let authSub: { unsubscribe(): void } | null = null
async function startSync(acc: Account) {
  const s = store()
  syncer?.stop()
  const me = (syncer = new Syncer(s, transport, () => session.set((x) => x && { ...x, sync: me.state }), () => afterSync()))
  const sb = await supabase()
  await sb.removeAllChannels()
  if (store() !== s) return
  sb.realtime.setAuth().catch(() => {})
  sb.channel('records').on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: `user_id=eq.${acc.id}` }, () => syncer?.request(50)).subscribe()
  authSub?.unsubscribe()
  authSub = sb.auth.onAuthStateChange((e) => { if (e === 'SIGNED_OUT' && saved()) session.set((x) => x && { ...x, needLogin: true }) }).data.subscription
}
export const syncNow = () => syncer?.request(0)
/** Đồng bộ trọn một lượt rồi mới trả về */
export const syncWait = () => syncOnce(store(), transport)

export async function signOut(o: { wipe: boolean }) {
  const { store: s, account } = session.get()!
  const left = account ? (await s.pending(1)).length : 0
  if (left && o.wipe) await syncer?.run().catch(() => {})
  if (o.wipe && account && (await s.pending(1)).length) return false
  ls.del(SAVED)
  syncer?.stop(); syncer = null
  const sb = await supabase()
  await sb.removeAllChannels()
  await sb.auth.signOut({ scope: 'local' }).catch(() => {})
  await use(null)
  if (o.wipe) { await new Store(s.name, true).wipe(); if (account) { ls.del('embo-daily:cal:' + account.id); ls.del('embo-daily:drive:' + account.id) } }
  return true
}
export async function deleteAccount() {
  const { error } = await (await supabase()).rpc('delete_account')
  if (error) throw error
  const { store: s, account } = session.get()!
  ls.del(SAVED); ls.del('embo-daily:cal:' + account?.id); ls.del('embo-daily:drive:' + account?.id)
  syncer?.stop(); syncer = null
  const sb = await supabase()
  await sb.removeAllChannels()
  await sb.auth.signOut({ scope: 'local' }).catch(() => {})
  await use(null)
  await new Store(s.name, true).wipe()
}
