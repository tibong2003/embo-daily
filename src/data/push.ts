import { PREVIEW } from '../lib/storage'
import { atom } from '../ui/state'
import { hasServer, session, store, supabase } from './session'
import { settings, saveSettings } from './actions'
import { kindOf } from '../lib/tasks'

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
export const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
export type PushState = 'on' | 'off' | 'denied' | 'install' | 'unsupported' | 'login' | 'noserver'
export const pushState = atom<PushState>('off')

const supported = () => !PREVIEW && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export async function checkPush() {
  let s: PushState = 'off'
  if (!supported()) s = isIOS && !isInstalled() ? 'install' : 'unsupported'
  else if (Notification.permission === 'denied') s = 'denied'
  else if (!hasServer || !VAPID) s = 'noserver'
  else if (!session.get()!.account) s = 'login'
  else {
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
    if (sub && Notification.permission === 'granted') {
      s = 'on'
      // Gửi lại mỗi lần mở: trình duyệt có thể đã đổi khoá, hoặc máy vừa đổi tài khoản
      save(sub).catch(() => {})
    }
  }
  pushState.set(s)
  return s
}
async function save(sub: PushSubscription) {
  const j = sub.toJSON()
  const { error } = await (await supabase()).rpc('save_push', { p_endpoint: sub.endpoint, p_p256dh: j.keys!.p256dh, p_auth: j.keys!.auth })
  if (error) throw error
}
const key = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
/** Phải gọi trực tiếp từ một cú chạm, nếu không Safari sẽ chặn hộp xin quyền. */
export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') return checkPush()
  const reg = await navigator.serviceWorker.ready
  await save(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(VAPID!) }))
  saveSettings({ tz: settings().tz })
  return checkPush()
}
export async function disablePush() {
  const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()
  if (sub) { if (session.get()!.account) await (await supabase()).rpc('remove_push', { p_endpoint: sub.endpoint }); await sub.unsubscribe() }
  await checkPush()
}

/** Xong ở máy khác thì thông báo cũ trên máy này tự tắt (khi app được đồng bộ). */
export async function closeStale() {
  const list = await (await navigator.serviceWorker?.getRegistration())?.getNotifications?.()
  for (const n of list ?? []) {
    const id = n.data?.recordId, tk = id && store().get('task', id)
    if (n.data?.kind === 'task' && (!tk || tk.deletedAt || kindOf(tk) === 'done')) n.close()
  }
}
