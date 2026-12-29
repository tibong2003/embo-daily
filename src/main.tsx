import { ls, PREVIEW } from './lib/storage'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { healRepeats, purgeOld, saveSettings, settings, useNow } from './data/actions'
import { readReturn } from './data/google'
import { sendImages } from './data/images'
import { checkAi } from './data/ai'
import { boot, onAfterSync, session, store, syncNow } from './data/session'
import { checkPush, closeStale, pushState } from './data/push'
import { nowTime } from './lib/dates'
import { t } from './lib/i18n'
import { colorOf } from './lib/look'
import './index.css'
import { App } from './ui/App'
import { go, say } from './ui/state'
import { useEffect } from 'react'

const back = PREVIEW ? null : readReturn()
if (back) go(back, true)
document.documentElement.dataset.theme = ls.get('embo-daily:dark') ? 'dark' : 'light'
document.documentElement.dataset.color = colorOf(ls.get('embo-daily:color') ?? '')
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); (window as any).__install = e })
// Bàn phím ảo của iOS đè lên trang; đẩy các tấm trượt lên trên nó
const vv = window.visualViewport
if (vv) { const f = () => document.documentElement.style.setProperty('--kb', Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) + 'px'); vv.addEventListener('resize', f); vv.addEventListener('scroll', f) }

/** Khi app đang mở mà thiết bị chưa nhận thông báo đẩy: tự nhắc ngay trong app */
function InAppReminder() {
  const now = useNow()
  useEffect(() => {
    if (pushState.get() === 'on') return
    const seen = new Set<string>(JSON.parse(ls.get('embo-daily:seen') ?? '[]')), t1 = new Date().toISOString(), t0 = new Date(Date.now() - 10 * 60000).toISOString()
    for (const x of store().all('task')) if (x.remindAt && x.remindAt <= t1 && x.remindAt > t0 && !x.completedAt && !x.deletedAt && !seen.has(x.id + x.remindAt)) {
      seen.add(x.id + x.remindAt); say('⏰ ' + x.title + (x.dueTime ? ` · ${x.dueTime}` : ''))
      if ('Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.getRegistration().then((r) => r?.showNotification(x.title, { body: t('Đến giờ nhắc') + ' ' + nowTime(), tag: 'task:' + x.id, icon: '/icon-192.png', data: { url: '/?task=' + x.id, kind: 'task', recordId: x.id } }))
    }
    ls.set('embo-daily:seen', JSON.stringify([...seen].slice(-50)))
  }, [now])
  return null
}
function Root() { return session.use() ? <><App /><InAppReminder /></> : null }

const root = createRoot(document.getElementById('root')!)
root.render(<Root />)

onAfterSync(() => { healRepeats(); closeStale(); sendImages(); checkAi().catch(() => {}) })
boot().then(() => {
  healRepeats(); purgeOld()
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (store().get('settings', 'settings') && settings().tz !== tz) saveSettings({ tz })
  checkPush()
  let acc = session.get()!.account?.id
  setInterval(() => { const a = session.get()!.account?.id; if (a !== acc) { acc = a; checkPush() } }, 1000)
}).catch((e) => {
  console.error(e)
  document.getElementById('root')!.innerHTML = '<p style="padding:24px;font:16px system-ui">Embo Daily không mở được bộ nhớ trên máy. Hãy tắt chế độ duyệt riêng tư hoặc giải phóng dung lượng rồi tải lại trang.</p>'
})

if (import.meta.env.PROD && !PREVIEW && 'serviceWorker' in navigator) {
  const update = registerSW({ onNeedRefresh: () => say(t('Embo Daily có bản mới'), () => update(true), undefined, t('Cập nhật')) })
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.type === 'open') go(e.data.url); if (e.data?.type === 'sync') syncNow() })
}
