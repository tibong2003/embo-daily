/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
declare const self: ServiceWorkerGlobalScope

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')))
// Bản mới chờ tới khi người dùng đồng ý tải lại, để không cắt ngang việc đang sửa
self.addEventListener('message', (e) => { if (e.data?.type === 'SKIP_WAITING') self.skipWaiting() })
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

interface Payload { title: string; body: string; tag: string; url: string; kind: string; recordId?: string; token?: string; actions?: { action: string; title: string }[] }

self.addEventListener('push', (e) => {
  const p = (e.data?.json() ?? { title: 'Embo Daily', body: '', tag: 'embo-daily', url: '/', kind: '' }) as Payload
  const o = { body: p.body, tag: p.tag, icon: '/icon-192.png', badge: '/badge.png', data: p, actions: p.actions, renotify: true, lang: 'vi' }
  e.waitUntil(self.registration.showNotification(p.title, o as NotificationOptions))
})

self.addEventListener('notificationclick', (e) => {
  const p = e.notification.data as Payload
  e.notification.close()
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (e.action && p.token) {
      const base = import.meta.env.VITE_SUPABASE_URL, apikey = import.meta.env.VITE_SUPABASE_ANON_KEY
      const r = await fetch(`${base}/rest/v1/rpc/notification_action`, {
        method: 'POST', headers: { 'content-type': 'application/json', apikey }, body: JSON.stringify({ p_token: p.token, p_action: e.action }),
      }).catch(() => null)
      if (r?.ok) { wins.forEach((w) => w.postMessage({ type: 'sync' })); return }
      // Mất mạng: mở app để người dùng thao tác ngay trên máy
    }
    const w = wins[0]
    if (w) { await w.focus(); w.postMessage({ type: 'open', url: p.url }) } else await self.clients.openWindow(p.url)
  })())
})
