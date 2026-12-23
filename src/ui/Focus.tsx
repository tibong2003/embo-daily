import { Coffee, Pause, Play, Timer, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { editTasks, settings, start, useAll, useSettings } from '../data/actions'
import { store } from '../data/session'
import { t } from '../lib/i18n'
import { ls } from '../lib/storage'
import { atom, openTask, say, useRoute } from './state'

/** Phiên tập trung chạy theo giờ kết thúc, nên đóng app hay khoá máy vẫn tính đúng. Chỉ nằm trên thiết bị này. */
interface Focus { task: string | null; title: string; kind: 'focus' | 'break'; min: number; end: number; left: number | null; done: boolean }
const KEY = 'embo-daily:focus'
const load = (): Focus | null => { try { return JSON.parse(ls.get(KEY) ?? 'null') } catch { return null } }
export const focus = atom<Focus | null>(load())
const put = (f: Focus | null) => { if (f) ls.set(KEY, JSON.stringify(f)); else ls.del(KEY); focus.set(f) }

let audio: AudioContext | null = null
function beep() {
  try { for (const [at, hz] of [[0, 660], [0.22, 880]]) { const o = audio!.createOscillator(), g = audio!.createGain(), n = audio!.currentTime + at; o.frequency.value = hz; g.gain.setValueAtTime(0.18, n); g.gain.exponentialRampToValueAtTime(0.001, n + 0.4); o.connect(g).connect(audio!.destination); o.start(n); o.stop(n + 0.42) } } catch { /* máy không cho phát tiếng */ }
}
export function startFocus(task: string | null, title: string) {
  // Tạo ngay trong cú chạm thì trình duyệt mới cho phát tiếng lúc hết giờ
  try { audio ??= new AudioContext(); audio.resume() } catch { /* bỏ qua */ }
  const min = settings().focusMin
  put({ task, title, kind: 'focus', min, end: Date.now() + min * 60000, left: null, done: false })
  if (task) start(task)
}
const rest = (f: Focus) => { const min = settings().breakMin; put({ ...f, kind: 'break', min, end: Date.now() + min * 60000, left: null, done: false }) }
const pause = (f: Focus) => put(f.left === null ? { ...f, left: Math.max(0, f.end - Date.now()) } : { ...f, end: Date.now() + f.left, left: null })
function finish() {
  // Đọc lại từ máy: nếu mở hai cửa sổ thì chỉ một bên được cộng giờ
  const f = load()
  if (!f || f.done || f.left !== null || f.end > Date.now()) { if (JSON.stringify(f) !== JSON.stringify(focus.get())) focus.set(f); return }
  put({ ...f, done: true })
  const text = f.kind === 'focus' ? t('Xong {n} phút tập trung', { n: f.min }) : t('Hết giờ nghỉ')
  const k = f.kind === 'focus' ? store().get('task', f.task) : undefined
  if (k) editTasks([k.id], { focus: (k.focus ?? 0) + f.min })
  beep(); navigator.vibrate?.([120, 80, 120]); say(text)
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.getRegistration().then((r) => r?.showNotification(text, { body: f.title, tag: 'focus', icon: '/icon-192.png', data: { url: f.task ? '/?task=' + f.task : '/', kind: 'focus' } }))
}
const mmss = (f: Focus) => { const s = Math.max(0, Math.ceil((f.left ?? f.end - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export function useFocus() {
  const f = focus.use(), [, tick] = useState(0)
  useEffect(() => { if (!f || f.done || f.left !== null) return; const i = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(i) }, [f])
  return f && { ...f, clock: mmss(f) }
}

export function FocusBar() {
  const f = useFocus(), { path } = useRoute()
  useEffect(() => { const i = setInterval(() => { if (focus.get()) finish() }, 500), s = (e: StorageEvent) => { if (e.key === KEY) focus.set(load()) }; addEventListener('storage', s); return () => { clearInterval(i); removeEventListener('storage', s) } }, [])
  useEffect(() => { document.title = f && !f.done ? `${f.clock} · Embo Daily` : 'Embo Daily' }, [f?.clock, f?.done])
  if (!f || path === '/view') return null
  const on = f.kind === 'focus'
  return (
    <section className={'sticky top-[calc(env(safe-area-inset-top)+8px)] z-20 mb-3 flex items-center gap-1 rounded-2xl border border-line py-1 pl-3 pr-1 shadow-md ' + (on ? 'bg-mint' : 'bg-sky')} aria-label={t('Tập trung')}>
      {on ? <Timer size={20} className="flex-none text-leaf" /> : <Coffee size={20} className="flex-none text-leaf" />}
      <button className="min-h-11 min-w-0 flex-1 px-1" disabled={!f.task} onClick={() => openTask(f.task)}>{f.done ? <b className="block truncate text-sm">{on ? t('Xong {n} phút tập trung', { n: f.min }) : t('Hết giờ nghỉ')}</b> : <b className="block text-lg leading-6 tabular-nums" role="timer">{f.clock}</b>}<span className="block truncate text-xs">{on || f.done ? f.title : t('Đang nghỉ')}</span></button>
      {f.done ? on ? <button className="btn flex-none px-3! text-sm!" onClick={() => rest(f)}>{t('Nghỉ {n}′', { n: settings().breakMin })}</button> : <button className="btn flex-none px-3! text-sm!" onClick={() => startFocus(f.task, f.title)}>{t('Tập trung tiếp')}</button>
        : <button className="icon" aria-label={f.left === null ? t('Tạm dừng') : t('Chạy tiếp')} onClick={() => pause(f)}>{f.left === null ? <Pause size={20} /> : <Play size={20} />}</button>}
      <button className="icon" aria-label={t('Dừng tập trung')} onClick={() => put(null)}><X size={20} /></button>
    </section>
  )
}
/** Nút trong chi tiết việc */
export function FocusButton({ id, title }: { id: string; title: string }) {
  const f = useFocus(), cfg = useSettings(); useAll('task')
  const n = store().get('task', id)?.focus ?? 0, mine = f?.task === id && !f.done && f.kind === 'focus'
  return <><button className="btn" onClick={() => (mine ? pause(f) : startFocus(id, title))} aria-label={mine ? `${f.clock}, ${f.left === null ? t('Tạm dừng') : t('Chạy tiếp')}` : undefined}>{mine && f.left === null ? <Pause size={18} /> : <Timer size={18} />}{mine ? <span className="tabular-nums">{f.clock}</span> : t('Tập trung {n}′', { n: cfg.focusMin })}</button>
    {n > 0 && <span className="inline-flex min-h-11 items-center text-sm text-mut">{t('Đã tập trung {n} phút', { n })}</span>}</>
}
