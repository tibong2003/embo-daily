import { PREVIEW } from '../lib/storage'
import type { MediaType } from '../data/types'
import { useMemo, useSyncExternalStore } from 'react'

/** Kho trạng thái giao diện rất nhỏ, dùng chung ngoài React */
export function atom<T>(init: T) {
  let v = init
  const ls = new Set<() => void>()
  const sub = (f: () => void) => { ls.add(f); return () => { ls.delete(f) } }
  return {
    get: () => v,
    set: (n: T | ((o: T) => T)) => { const x = typeof n === 'function' ? (n as (o: T) => T)(v) : n; if (x !== v) { v = x; ls.forEach((f) => f()) } },
    use: () => useSyncExternalStore(sub, () => v),
  }
}

export type Sheet =
  | { type: 'quick'; preset?: { dueDate?: string; projectId?: string; status?: string; dueTime?: string; text?: string; link?: string } }
  | { type: 'palette' } | { type: 'plan' } | { type: 'reschedule'; ids: string[] } | { type: 'shortcuts' }
  | { type: 'project'; id: string | null } | { type: 'habit'; id: string | null } | { type: 'sheet'; id: string | null } | { type: 'media'; id: string | null; preset?: MediaType } | { type: 'idea'; id: string | null } | { type: 'goal'; id: string | null; year?: number } | { type: 'nav' } | { type: 'calendar' } | { type: 'backup' } | { type: 'filter'; query: string } | { type: 'delete'; ids: string[] } | { type: 'auth' } | { type: 'import' } | { type: 'install' } | { type: 'privacy' }
export const sheet = atom<Sheet | null>(null)
export const picked = atom<ReadonlySet<string>>(new Set())
/** Đang ở chế độ chọn nhiều: chạm vào việc là chọn */
export const picking = atom(false)
export const unpick = () => { picked.set(new Set()); picking.set(false) }
export const dragging = atom<string[] | null>(null)
export interface Toast { id: number; text: string; undo?: () => void; tone?: 'error'; label?: string }
export const toast = atom<Toast | null>(null)
let tid = 0
export function say(text: string, undo?: () => void, tone?: 'error', label?: string) {
  const id = ++tid
  toast.set({ id, text, undo, tone, label })
  setTimeout(() => toast.set((x) => (x?.id === id ? null : x)), label ? 60000 : undo ? 10000 : 4000)
}

// --- Định tuyến: đường dẫn + ?task=id cho khung chi tiết.
const read = () => location.pathname + location.search
const url = atom(PREVIEW ? '/' : read())
const refresh = () => url.set(read())
if (!PREVIEW) addEventListener('popstate', refresh)
export function go(to: string, replace = false) {
  if (to === url.get()) return
  if (PREVIEW) return url.set(to)
  history[replace ? 'replaceState' : 'pushState'](null, '', to)
  refresh()
}
export function useRoute() {
  const u = url.use()
  return useMemo(() => { const [path, q = ''] = u.split('?'); return { path, q: new URLSearchParams(q) } }, [u])
}
export const route = () => { const [path, q = ''] = url.get().split('?'); return { path, q: new URLSearchParams(q) } }
export function setQuery(patch: Record<string, string | null>, replace = false) {
  const { path, q } = route()
  for (const k in patch) if (patch[k] === null) q.delete(k); else q.set(k, patch[k]!)
  const s = q.toString()
  go(path + (s ? '?' + s : ''), replace)
}
export const openTask = (id: string | null) => setQuery({ task: id }, !!route().q.get('task') || id === null)
