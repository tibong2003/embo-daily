import { addDays, today } from '../lib/dates'
import { readIcs, type Occ } from '../lib/ics'
import { ls } from '../lib/storage'
import { atom } from '../ui/state'
import { hasServer, session, supabase, SERVER } from './session'

/** Lịch đã nối. Chỉ giữ tên, giờ, địa điểm của 5 tuần tới trên máy; link bí mật nằm ở máy chủ. */
export interface Cal { id: string; name: string; occ: Occ[]; error?: string }
interface Cache { at: number; day: string; cals: Cal[] }
const key = () => { const a = session.get()?.account; return a ? 'embo-daily:cal:' + a.id : null }
const load = (): Cache => { try { return JSON.parse(ls.get(key() ?? '-') ?? '') } catch { return { at: 0, day: '', cals: [] } } }
export const calendars = atom<Cache & { of: string | null }>({ at: 0, day: '', cals: [], of: null })
const put = (c: Cache) => { const k = key(); if (k) ls.set(k, JSON.stringify(c)); calendars.set({ ...c, of: k }) }

let busy: Promise<void> | null = null
/** Tải lại lịch, nhiều nhất 15 phút một lần trừ khi người dùng bấm */
export function refreshCalendars(force = false): Promise<void> {
  const k = key(), s = session.get()
  if (calendars.get().of !== k) calendars.set({ ...load(), of: k })
  if (!k || !hasServer || s?.needLogin || !navigator.onLine) return Promise.resolve()
  const old = calendars.get()
  if (!force && old.day === today() && Date.now() - old.at < 9e5) return Promise.resolve()
  return (busy ??= (async () => {
    const sb = await supabase(), { data: list, error } = await sb.from('calendar_feeds').select('id, name').order('created_at')
    if (error) throw error
    let got: { id: string; ics?: string; error?: string }[] = []
    if (list.length) { const r = await sb.functions.invoke('calendar', { body: {} }); if (r.error) throw r.error; got = r.data.feeds }
    if (key() !== k) return
    const d = today(), a = addDays(d, -1), b = addDays(d, 35)
    put({ at: Date.now(), day: d, cals: list.map(({ id, name }) => {
      const g = got.find((x) => x.id === id), prev = old.cals.find((x) => x.id === id)
      // Vừa tải xong trước đó hoặc lỗi tạm thời: giữ phần đang có
      return g?.ics ? { id, name, occ: readIcs(g.ics, a, b).slice(0, 800) } : { id, name, occ: prev?.occ ?? [], ...(g?.error ? { error: g.error } : prev?.error && !g ? { error: prev.error } : {}) }
    }) })
  })().finally(() => { busy = null }))
}
export async function addCalendar(name: string, url: string) {
  const { error } = await (await supabase()).rpc('save_calendar', { p_name: name, p_url: url })
  if (error) throw error
  await refreshCalendars(true)
}
export async function removeCalendar(id: string) {
  const { error } = await (await supabase()).rpc('remove_calendar', { p_id: id })
  if (error) throw error
  const c = calendars.get(); put({ at: c.at, day: c.day, cals: c.cals.filter((x) => x.id !== id) })
}
const feed = (token: string | null) => (token ? `${SERVER}/functions/v1/calendar?k=${token}` : null)
export async function calendarLink() { const { data, error } = await (await supabase()).from('calendar_tokens').select('token').maybeSingle(); if (error) throw error; return feed(data?.token ?? null) }
export async function setCalendarLink(on: boolean) { const { data, error } = await (await supabase()).rpc('calendar_link', { p_on: on }); if (error) throw error; return feed(data) }
