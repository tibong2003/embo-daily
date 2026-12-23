import { Check, ChevronLeft, ChevronRight, PartyPopper, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { finishReview, moveTo, planFor, postpone, saveReview, setDone, trash, useLive, useNow, useProjectMap, useTasks } from '../data/actions'
import { store } from '../data/session'
import { reviewDefaults, type Review as Rev } from '../data/types'
import { addDays, dm, weekStart } from '../lib/dates'
import { t } from '../lib/i18n'
import { leftOver, reviewWeek, weekStats } from '../lib/stats'
import { WeekAi } from './Assist'
import { DueText, Empty } from './bits'
import { Tile } from './Charts'
import { openTask, setQuery, useRoute } from './state'
import { useLogs } from './Today'

const STEPS = ['Tuần qua', 'Việc tồn', 'Suy ngẫm', 'Tuần tới'] as const
const ASK: ['good' | 'hard' | 'learn', string, string][] = [['good', 'Điều gì đã làm tốt?', 'Một việc, một người, một khoảnh khắc'], ['hard', 'Điều gì đã cản trở?', 'Việc nào cứ bị dời mãi, vì sao?'], ['learn', 'Tuần tới sẽ làm khác đi điều gì?', 'Một thay đổi nhỏ là đủ']]
export function Review() {
  const { q } = useRoute(), { day } = useNow(), now = weekStart(day), all = useLive('review')
  const w = q.get('week'), week = w && /^\d{4}-\d{2}-\d{2}$/.test(w) && weekStart(w) <= now ? weekStart(w) : reviewWeek(day), r: Rev = { ...reviewDefaults(), id: week, ...all.find((x) => x.id === week) }
  const past = useMemo(() => all.filter((x) => x.finishedAt).sort((a, b) => (a.id < b.id ? 1 : -1)), [all]), [redo, setRedo] = useState<string | null>(null)
  const nav = (d: string) => setQuery({ week: d, step: null }, true)
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center gap-1"><h1 className="min-w-0 flex-1 text-2xl font-extrabold">{t('Review tuần')}</h1><button className="icon" aria-label={t('Tuần trước')} onClick={() => nav(addDays(week, -7))}><ChevronLeft /></button><button className="icon" aria-label={t('Tuần sau')} disabled={week >= now} onClick={() => nav(addDays(week, 7))}><ChevronRight /></button></div>
      <p className="mb-3 text-mut">{t('Tuần {a} – {b}', { a: dm(week), b: dm(addDays(week, 6)) })}</p>
      {r.finishedAt && redo !== week ? <Done r={r} again={() => setRedo(week)} /> : <Steps key={week} r={r} onDone={() => setRedo(null)} />}
      {past.length > 0 && <section className="mt-6"><h2 className="mb-2 font-bold">{t('Các tuần đã review')}</h2><ul className="card overflow-hidden">{past.slice(0, 60).map((x) => <li key={x.id}><button className="flex min-h-12 w-full items-center gap-3 border-b border-line px-4 text-sm" aria-current={x.id === week || undefined} onClick={() => nav(x.id)}><b className="flex-none">{dm(x.id)} – {dm(addDays(x.id, 6))}</b><span className="min-w-0 flex-1 truncate text-mut">{x.good || x.learn || x.top[0]?.t}</span>{x.stats && <span className="flex-none">{t('{n} việc', { n: x.stats.done })}</span>}</button></li>)}</ul></section>}
    </div>
  )
}
const Numbers = ({ s }: { s: NonNullable<Rev['stats']> }) => <div className="grid grid-cols-2 gap-3"><Tile label={t('Việc đã xong')} value={s.done} sub={t('trên {n} việc trong kế hoạch', { n: s.all })} /><Tile label={t('Hoàn thành')} value={s.all ? Math.round((s.done / s.all) * 100) + '%' : '–'} /><Tile label={t('Đúng hạn')} value={s.onTime === null ? '–' : s.onTime + '%'} /><Tile label={t('Thói quen')} value={s.habits === null ? '–' : s.habits + '%'} /></div>

function Steps({ r, onDone }: { r: Rev; onDone: () => void }) {
  const { q } = useRoute(), step = Math.max(0, Math.min(3, +(q.get('step') ?? 0) || 0)), { day } = useNow(), tasks = useTasks(), habits = useLive('habit'), logs = useLogs(), pm = useProjectMap()
  const s = useMemo(() => weekStats(tasks, habits, logs, r.id, day), [tasks, habits, logs, r.id, day]), left = useMemo(() => leftOver(tasks, r.id), [tasks, r.id])
  // Thứ Hai tuần tới; nếu đang review muộn thì là hôm nay
  const next = addDays(r.id, 7) > day ? addDays(r.id, 7) : day, head = useRef<HTMLHeadingElement>(null), first = useRef(true)
  const go = (n: number) => setQuery({ week: r.id, step: String(n) }, true)
  useEffect(() => { if (first.current) { first.current = false; return } scrollTo(0, 0); head.current?.focus({ preventScroll: true }) }, [step])
  const top = [0, 1, 2].map((i) => r.top[i] ?? { id: String(i), t: '', task: null })
  const finish = () => { finishReview(r.id, s, next); onDone(); setQuery({ step: null }, true) }
  const plan = next === day ? t('hôm nay') : t('thứ Hai {d}', { d: dm(next) })
  return (
    <div>
      <ol className="mb-4 grid grid-cols-4 gap-1.5">{STEPS.map((l, i) => <li key={l}><button className="w-full min-h-11 text-xs font-semibold" aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}><span className={'mb-1.5 block h-1.5 rounded-full ' + (i <= step ? 'bg-leaf' : 'bg-line')} /><span className={i === step ? 'text-leaf' : 'text-mut'}>{i + 1}. {t(l)}</span></button></li>)}</ol>
      <h2 ref={head} tabIndex={-1} className="mb-3 text-lg font-bold outline-none">{[t('Tuần này bạn đã làm được'), left.length ? t('Còn {n} việc chưa khép lại', { n: left.length }) : t('Không còn việc tồn'), t('Vài phút nhìn lại'), t('3 ưu tiên cho tuần tới')][step]}</h2>
      {step === 0 && <Numbers s={s} />}
      {step === 1 && (left.length ? <>
        <p className="mb-3 text-sm text-mut">{t('Với mỗi việc: dời, bỏ ngày hoặc xoá. Không cần giữ mọi thứ.')}</p>
        {left.length > 1 && <button className="btn mb-3 w-full" onClick={() => postpone(left.map((x) => x.id), next)}>{t('Dời cả {n} việc sang {d}', { n: left.length, d: plan })}</button>}
        <ul className="grid gap-2">{left.slice(0, 60).map((x) => <li key={x.id} className="card p-3"><button className="block min-h-11 w-full min-w-0" onClick={() => openTask(x.id)}><span className="block font-semibold wrap-anywhere">{x.title}</span><span className="flex gap-2 text-xs text-mut"><DueText task={x} day={day} /><span className="truncate">{pm.get(x.projectId ?? '')?.name}</span></span></button>
          <span className="mt-2 flex flex-wrap gap-2"><button className="btn px-3! text-sm!" onClick={() => setDone([x.id], true)}><Check size={16} />{t('Xong')}</button><button className="btn px-3! text-sm!" onClick={() => postpone([x.id], next)}>{t('Dời sang {d}', { d: plan })}</button><button className="btn px-3! text-sm!" onClick={() => { if (x.planDate) planFor([x.id], null); moveTo([x.id], null) }}>{t('Bỏ ngày')}</button><button className="icon text-hot" aria-label={t('Xoá') + ': ' + x.title} onClick={() => trash([x.id])}><Trash2 size={18} /></button></span></li>)}</ul>
      </> : <Empty icon={<PartyPopper />} title={t('Mọi việc của tuần đã khép lại')} />)}
      {step === 2 && <div className="grid gap-4">{ASK.map(([k, l, ph]) => <label key={k} className="grid gap-1 font-semibold">{t(l)}<textarea rows={3} className="field font-normal" maxLength={10000} placeholder={t(ph)} value={r[k]} onChange={(e) => saveReview(r.id, { [k]: e.target.value })} /></label>)}</div>}
      {step === 3 && <div className="grid gap-3"><p className="text-sm text-mut">{t('Mỗi ưu tiên sẽ thành một việc quan trọng của {d}.', { d: plan })}</p>{top.map((x, i) => <label key={i} className="flex items-center gap-3"><b className="grid size-8 flex-none place-items-center rounded-full bg-mint text-leaf">{i + 1}</b><input className="field" maxLength={300} aria-label={t('Ưu tiên {n}', { n: i + 1 })} value={x.t} disabled={!!x.task && !!store().get('task', x.task)} onChange={(e) => saveReview(r.id, { top: top.map((y, j) => (j === i ? { ...y, t: e.target.value } : y)) })} /></label>)}</div>}
      <div className="mt-5 mb-20 flex gap-3">{step > 0 && <button className="btn" onClick={() => go(step - 1)}>{t('Quay lại')}</button>}{step < 3 ? <button className="btn pri flex-1" onClick={() => go(step + 1)}>{t('Tiếp tục')}</button> : <button className="btn pri flex-1" onClick={finish}>{t('Hoàn tất review')}</button>}</div>
    </div>
  )
}
function Done({ r, again }: { r: Rev; again: () => void }) {
  return (
    <div className="grid gap-4">
      {r.stats && <Numbers s={r.stats} />}
      {r.summary && <section><h2 className="font-bold">{t('Tóm tắt')}</h2><p className="whitespace-pre-wrap wrap-anywhere">{r.summary}</p></section>}
      <WeekAi r={r} />
      {ASK.filter(([k]) => r[k]).map(([k, l]) => <section key={k}><h2 className="font-bold">{t(l)}</h2><p className="whitespace-pre-wrap wrap-anywhere">{r[k]}</p></section>)}
      {r.top.some((x) => x.t.trim()) && <section><h2 className="font-bold">{t('3 ưu tiên cho tuần tới')}</h2><ol className="mt-1 grid gap-1">{r.top.filter((x) => x.t.trim()).map((x) => { const k = store().get('task', x.task); return <li key={x.id} className="flex min-h-11 items-center gap-2">{k?.completedAt ? <Check size={18} className="flex-none text-leaf" /> : <span className="size-2 flex-none rounded-full bg-leaf" />}{k && !k.deletedAt ? <button className="min-h-11 min-w-0 underline wrap-anywhere" onClick={() => openTask(k.id)}>{x.t}</button> : <span className="min-w-0 wrap-anywhere">{x.t}</span>}</li> })}</ol></section>}
      <button className="btn" onClick={again}>{t('Sửa review này')}</button>
    </div>
  )
}
