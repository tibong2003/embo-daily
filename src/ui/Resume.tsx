import { History, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { saveSettings, settings, useNow, useSettings } from '../data/actions'
import { isIOS } from '../data/push'
import { session, store } from '../data/session'
import { t } from '../lib/i18n'
import { ls } from '../lib/storage'
import { moduleOf } from './modules'
import { go, route } from './state'

const ME = 'embo-daily:device', OFF = 'embo-daily:last-off'
export const device = () => { let d = ls.get(ME); if (!d) { d = Math.random().toString(36).slice(2, 10); ls.set(ME, d) } return d }
const kindName = () => (isIOS ? (innerWidth < 600 ? 'iPhone' : 'iPad') : matchMedia('(pointer: coarse)').matches ? 'điện thoại' : 'máy tính')
/** Chỗ đáng nhớ để mở tiếp: việc đang xem, dự án, mục đang mở. Trang Hôm nay thì không cần. */
function here(): { path: string; title: string } | null {
  const { path, q } = route(), k = store().get('task', q.get('task')), p = store().get('project', q.get('project'))
  if (k && !k.deletedAt) return { path: path + '?' + q, title: k.title }
  if (path === '/plan' && p) return { path: path + '?' + q, title: p.name }
  if (path === '/view') return null // tệp có thể chỉ nằm trên máy kia
  const m = moduleOf(path)
  return m && path !== '/' ? { path: path + (q.size ? '?' + q : ''), title: t(m.label) } : null
}
export function useRemember() {
  useEffect(() => {
    let from = ''
    const save = () => { const x = here(), s = session.get(); if (!x || !s?.account || s.needLogin || x.path === from) return; from = x.path; saveSettings({ last: { ...x, at: new Date().toISOString(), device: device(), name: kindName() } }) }
    const hide = () => { if (document.hidden) save() }
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', save)
    return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', save) }
  }, [])
}
export function Resume() {
  const { last } = useSettings(), [off, setOff] = useState(() => ls.get(OFF)); useNow()
  if (!last || last.device === device() || off === last.at || !last.path.startsWith('/') || Date.now() - Date.parse(last.at) > 12 * 36e5) return null
  const close = () => { ls.set(OFF, last.at); setOff(last.at) }
  return <div className="mt-3 flex items-center rounded-xl bg-sky pl-3 text-sm"><History size={18} className="flex-none text-leaf" /><button className="min-h-11 min-w-0 flex-1 px-2 py-1" onClick={() => { close(); go(settings().last?.path ?? last.path) }}><b className="block truncate">{t('Tiếp tục: {x}', { x: last.title })}</b><span className="block text-xs">{t('đang mở dở trên {d}', { d: t(last.name) })}</span></button><button className="icon" aria-label={t('Bỏ qua')} onClick={close}><X size={18} /></button></div>
}
