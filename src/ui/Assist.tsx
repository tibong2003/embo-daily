import { Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { editTasks, planFor, saveReview, uid, useProjectMap, useSettings, useTasks } from '../data/actions'
import { aiReady, askAi, type Answers } from '../data/ai'
import { inWeek } from '../lib/stats'
import type { Review, Task } from '../data/types'
import { addDays, nowTime, today } from '../lib/dates'
import { t } from '../lib/i18n'
import { say } from './state'

/** Trợ lý chỉ hiện khi máy chủ có bật và người dùng đã tự bật trong Cài đặt */
export const useAi = () => { const on = aiReady.use(); return useSettings().ai && on }
function useAsk<K extends keyof Answers>(kind: K) {
  const [busy, setBusy] = useState(false), [res, setRes] = useState<Answers[K] | null>(null), [err, setErr] = useState(''), alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const ask = async (input: unknown) => { setBusy(true); setErr(''); try { const r = await askAi(kind, input); if (alive.current) setRes(r) } catch (e) { if (alive.current) setErr((e as Error).message) } if (alive.current) setBusy(false) }
  return { busy, res, err, ask, clear: () => { setRes(null); setErr('') } }
}
const Ask = ({ label, busy, onClick }: { label: string; busy: boolean; onClick: () => void }) => <button type="button" className="btn w-full" disabled={busy} aria-busy={busy} onClick={onClick}><Sparkles size={18} className={busy ? 'animate-pulse' : ''} />{busy ? t('Đang nghĩ…') : label}</button>
const Err = ({ x }: { x: string }) => (x ? <p role="alert" className="mt-2 text-sm text-hot">{x}</p> : null)
/** Hộp duyệt: không có gì được thêm vào cho tới khi người dùng bấm */
function Box({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null)
  useEffect(() => { h.current?.focus({ preventScroll: true }); h.current?.scrollIntoView({ block: 'nearest' }) }, [])
  return <section className="my-2 rounded-2xl bg-lavender p-3" aria-label={title}><div className="flex items-center"><h4 ref={h} tabIndex={-1} className="min-w-0 flex-1 font-bold outline-none">{title}</h4><button type="button" className="icon -my-2 -mr-2" aria-label={t('Bỏ gợi ý')} onClick={close}><X size={18} /></button></div>{children}<p className="mt-2 text-xs">{t('AI có thể sai. Hãy xem lại trước khi dùng.')}</p></section>
}
const Pick = ({ on, set, text, sub }: { on: boolean; set: () => void; text: string; sub: string }) => <label className="flex min-h-11 items-center gap-3 py-1"><input type="checkbox" className="size-6 flex-none accent-brand" checked={on} onChange={set} /><span className="min-w-0"><span className="block font-semibold wrap-anywhere">{text}</span><span className="block text-xs">{sub}</span></span></label>
function useOff(key: unknown) { const [off, setOff] = useState<number[]>([]); useEffect(() => setOff([]), [key]); return { is: (i: number) => !off.includes(i), flip: (i: number) => setOff((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i])) } }

export function StepsAi({ task }: { task: Task }) {
  const on = useAi(), pm = useProjectMap(), { busy, res, err, ask, clear } = useAsk('steps'), sel = useOff(res)
  if (!on) return null
  if (!res) return <div className="my-2"><Ask busy={busy} label={t('Chia nhỏ giúp tôi')} onClick={() => ask({ title: task.title, note: task.note, project: pm.get(task.projectId ?? '')?.name, due: task.dueDate, today: today(), have: task.checklist.map((c) => c.t) })} /><Err x={err} /></div>
  const chosen = res.steps.filter((_, i) => sel.is(i))
  return <Box title={t('Gợi ý các bước')} close={clear}>{res.steps.map((s, i) => <Pick key={i} on={sel.is(i)} set={() => sel.flip(i)} text={s.text} sub={t('khoảng {n} phút', { n: s.minutes })} />)}<button type="button" className="btn pri mt-2 w-full" disabled={!chosen.length} onClick={() => { editTasks([task.id], { checklist: [...task.checklist, ...chosen.map((s) => ({ id: uid().slice(0, 8), t: s.text, done: false }))] }, t('Đã thêm {n} việc con', { n: chosen.length })); clear() }}>{t('Thêm {n} việc con', { n: chosen.length })}</button></Box>
}
export function PlanAi({ list, isIn }: { list: Task[]; isIn: (x: Task) => boolean }) {
  const on = useAi(), cfg = useSettings(), pm = useProjectMap(), { busy, res, err, ask, clear } = useAsk('plan'), sel = useOff(res), sent = useRef<string[]>([])
  if (!on || !list.length) return null
  const go = () => { sent.current = list.map((x) => x.id); ask({ today: today(), now: nowTime(), capacity: cfg.capacity, tasks: list.map((x) => ({ title: x.title, project: pm.get(x.projectId ?? '')?.name, due: x.dueDate, time: x.dueTime, priority: x.priority, minutes: x.duration ?? 30, chosen: isIn(x) })) }) }
  if (!res) return <div className="mb-3"><Ask busy={busy} label={t('Gợi ý giúp tôi')} onClick={go} /><Err x={err} /></div>
  const items = res.picks.map((p) => ({ ...p, x: list.find((k) => k.id === sent.current[p.n - 1]) })).filter((p) => p.x && !isIn(p.x)), chosen = items.filter((_, i) => sel.is(i))
  return <Box title={t('Gợi ý cho hôm nay')} close={clear}>{res.note && <p className="text-sm">{res.note}</p>}{!items.length && <p className="py-2 text-sm">{t('Danh sách hôm nay đã vừa sức, không cần thêm việc.')}</p>}{items.map((p, i) => <Pick key={p.n} on={sel.is(i)} set={() => sel.flip(i)} text={p.x!.title} sub={p.why} />)}{items.length > 0 && <button type="button" className="btn pri mt-2 w-full" disabled={!chosen.length} onClick={() => { planFor(chosen.map((p) => p.x!.id), today()); clear() }}>{t('Thêm {n} việc vào hôm nay', { n: chosen.length })}</button>}</Box>
}
export function WeekAi({ r }: { r: Review }) {
  const on = useAi(), tasks = useTasks(), { busy, res, err, ask, clear } = useAsk('week'), [text, setText] = useState(''), w = useMemo(() => inWeek(tasks, r.id), [tasks, r.id])
  useEffect(() => { if (res) setText(res.summary) }, [res])
  if (!on) return null
  if (!res) return <div><Ask busy={busy} label={r.summary ? t('Viết lại bản tóm tắt') : t('Tóm tắt tuần giúp tôi')} onClick={() => ask({ from: r.id, to: addDays(r.id, 6), done: w.done.map((x) => x.title), doneCount: w.done.length, unfinished: w.left.map((x) => x.title), good: r.good, hard: r.hard, learn: r.learn })} /><Err x={err} /></div>
  return <Box title={t('Bản tóm tắt gợi ý')} close={clear}><textarea className="field mt-2" rows={6} maxLength={3000} aria-label={t('Bản tóm tắt gợi ý')} value={text} onChange={(e) => setText(e.target.value)} /><button type="button" className="btn pri mt-2 w-full" disabled={!text.trim()} onClick={() => { saveReview(r.id, { summary: text.trim() }); clear(); say(t('Đã lưu bản tóm tắt')) }}>{t('Lưu vào review')}</button></Box>
}
