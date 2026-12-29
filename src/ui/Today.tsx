import { useDroppable } from '@dnd-kit/core'
import { BarChart3, Bell, CheckCheck, ChevronRight, Clock, Flame, ListPlus, Minus, MoonStar, NotebookPen, PartyPopper, Play, Plus, Quote } from 'lucide-react'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { bumpHabit, localDay, planFor, postpone, seedSample, start, useAll, useLive, useNow, useProjectMap, useSettings, useTasks } from '../data/actions'
import { calendars, refreshCalendars } from '../data/calendar'
import { enablePush, pushState } from '../data/push'
import { session } from '../data/session'
import type { Habit, Task } from '../data/types'
import { backdropOf } from '../lib/look'
import { addDays, dmy, dow, fromMinutes, minutes } from '../lib/dates'
import { dueToday, logId } from '../lib/habits'
import { t } from '../lib/i18n'
import { quoteOf } from '../lib/quotes'
import { reviewWeek } from '../lib/stats'
import { compareTasks, inToday, kindOf, planned, progress, score } from '../lib/tasks'
import { DueText, Empty, Fold, folds, Modal, PriorityChip, Ring, tint } from './bits'
import { PlanAi } from './Assist'
import { Resume } from './Resume'
import { go, openTask, picked, say, sheet } from './state'
import { SnowCap } from './Snow'
import { Cow } from './Backdrop'
import { SignIn } from './Start'
import { TaskList } from './TaskList'
import { TaskCard } from './TaskRow'

export const LONGDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật']
export const useLogs = () => { const a = useAll('log'); return useMemo(() => new Map(a.map((l) => [l.id, l])), [a]) }

export function useToday() {
  const tasks = useTasks(), pm = useProjectMap(), now = useNow()
  return useMemo(() => {
    const open = tasks.filter((x) => inToday(x, now.day)).sort(compareTasks(now.day))
    const done = tasks.filter((x) => x.completedAt && localDay(x.completedAt) === now.day)
    let next: Task | null = null, best = 0
    for (const x of tasks) { const s = score(x, now.day, now.time, kindOf(x, pm.get(x.projectId ?? ''))); if (s > best) { best = s; next = x } }
    return { tasks, open, done, next, prog: progress(tasks, now.day, localDay), now, pm }
  }, [tasks, pm, now])
}

export function Today() {
  const { tasks, open, done, next, prog, now, pm } = useToday()
  const cfg = useSettings(), habits = useLive('habit'), logs = useLogs(), push = pushState.use()
  const hs = habits.filter((h) => dueToday(h, logs, now.day)).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
  const left = hs.filter((h) => (logs.get(logId(h.id, now.day))?.count ?? 0) < h.target).length
  const h = +now.time.slice(0, 2), hi = t(h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối')
  const over = planned(open) - cfg.capacity
  // Nhắc nhẹ vào Chủ nhật và thứ Hai, tới khi review xong
  const reviews = useLive('review'), wd = dow(now.day), review = !!cfg.reviewAt && (wd === 7 || wd === 1) && tasks.length > 0 && !reviews.some((r) => r.id === reviewWeek(now.day) && r.finishedAt)
  const media = useLive('media'), quote = useMemo(() => (cfg.quote === 'off' ? null : cfg.quote === 'own' ? (cfg.quoteText.trim() ? { t: cfg.quoteText.trim(), by: '' } : null) : quoteOf(now.day, cfg.lang, media.flatMap((m) => m.quotes.map((x) => ({ t: x.t, by: m.title }))))), [cfg.quote, cfg.quoteText, cfg.lang, media, now.day])
  const cal = calendars.use(), acc = session.use()?.account?.id, meets = cal.cals.reduce((n, c) => n + c.occ.filter((o) => o.day === now.day).length, 0), day = folds.use().has('lich')
  useEffect(() => { refreshCalendars().catch((e) => console.warn('lịch', e)) }, [now, acc])
  const rest = open.filter((x) => x.id !== next?.id)
  if (!tasks.length && !habits.length) return <Welcome hi={hi} />
  const lines = +(over > 0) + +(push === 'off') + +review
  return (
    <div className="@container">
        <Ledge pct={prog.dayAll ? (prog.dayDone / prog.dayAll) * 100 : 0}>
          <p className="text-sm text-mut">{t(LONGDAYS[dow(now.day) - 1])}, {dmy(now.day)}{prog.dayAll > 0 && ' · ' + t('xong {a}/{b} việc', { a: prog.dayDone, b: prog.dayAll })}</p>
          <h1 className="text-2xl font-extrabold wrap-anywhere">{hi}{cfg.name && ', ' + cfg.name}</h1>
        </Ledge>
        <Resume />

      <div className={'mt-5 grid items-start gap-5 @min-[860px]:grid-cols-[minmax(0,1fr)_340px] ' + (day ? 'md:grid-cols-2' : '')}>
        <section className="min-w-0" aria-label={t('Hôm nay')}>
          <div className="mb-2 flex flex-wrap items-center justify-end gap-2"><h2 className="mr-auto text-lg font-bold">{t('Hôm nay')}</h2><SignIn /><button className="btn" onClick={() => sheet.set({ type: 'plan' })}><ListPlus size={18} />{t('Lên kế hoạch')}</button></div>
          {next && <section className="mb-2" aria-label={t('Tiếp theo')}>
            <div className="hero flex flex-wrap items-center gap-3 p-4" data-task-id={next.id}>
              <button data-main className="min-w-0 flex-[1_1_180px] rounded-lg" onClick={() => openTask(next.id)}>
                <span className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold text-leaf">{t('Tiếp theo')}</span><PriorityChip p={next.priority} /><DueText task={next} day={now.day} time={now.time} quiet /></span>
                <span className="mt-1 block text-lg font-bold leading-snug wrap-anywhere">{next.title}</span>
                <span className="block text-sm text-mut">{[pm.get(next.projectId ?? '')?.name, next.duration && t('{n} phút', { n: next.duration })].filter(Boolean).join(' · ')}</span>
                {next.nextStep && <span className="block text-sm">→ {next.nextStep}</span>}
              </button>
              {kindOf(next, pm.get(next.projectId ?? '')) === 'doing' ? <span className="chip bg-mint min-h-9 px-3">{t('Đang làm')}</span> : <button className="btn pri flex-none" onClick={() => start(next.id)}><Play size={16} fill="currentColor" />{t('Bắt đầu')}</button>}
            </div>
          </section>}
          {rest.length ? <TaskList tasks={rest} /> : !next && <Empty icon={<PartyPopper />} title={t('Hôm nay trống')}>{t('Bấm Lên kế hoạch để chọn 3–5 việc, hoặc nghỉ ngơi.')}</Empty>}
          {h >= 17 && open.length > 0 && <button className="btn mt-3 w-full" onClick={() => postpone(open.map((x) => x.id), addDays(now.day, 1))}><MoonStar size={18} />{t('Dời {n} việc chưa xong sang mai', { n: open.length })}</button>}
        </section>

        <div className="grid min-w-0 gap-5"><div className="card overflow-hidden">
          {lines > 0 && <Fold id="nhac" icon={<Bell size={18} />} title={t('Nhắc nhở')} note={lines}><div className="grid gap-2">
            {over > 0 && <p role="status" className="rounded-xl bg-yellow px-3 py-2 text-sm">{t('Kế hoạch dài hơn quỹ giờ {n} phút. Thử dời bớt một việc sang mai.', { n: over })}</p>}
            {review && <button className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-lavender px-3 py-2 text-sm font-semibold" onClick={() => go('/review')}><NotebookPen size={18} className="flex-none text-leaf" /><span className="flex-1">{t('Dành 5 phút review tuần và chọn 3 ưu tiên tuần tới')}</span><ChevronRight size={18} /></button>}
            {push === 'off' && <button className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-soft px-3 text-sm font-semibold" onClick={() => enablePush().catch(() => say(t('Chưa bật được thông báo. Hãy thử lại.'), undefined, 'error'))}><Bell size={18} className="text-leaf" />{t('Bật nhắc việc trên thiết bị này')}</button>}
          </div></Fold>}
          {hs.length > 0 && <Fold id="thoiquen" icon={<Flame size={18} />} title={t('Thói quen')} note={left ? t('còn {n}', { n: left }) : t('đã xong')}>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">{hs.map((x) => <HabitTick key={x.id} h={x} count={logs.get(logId(x.id, now.day))?.count ?? 0} day={now.day} />)}</div></Fold>}
          {done.length > 0 && <Fold id="xong" icon={<CheckCheck size={18} />} title={t('Đã xong hôm nay')} note={done.length}><TaskList tasks={done} /></Fold>}
          <Fold id="tiendo" icon={<BarChart3 size={18} />} title={t('Tiến độ tuần')} note={prog.week + '%'}>
            <section className="flex items-center gap-4 rounded-xl bg-brand p-4 text-white" aria-label={t('Tiến độ')}><Ring value={prog.dayDone} total={prog.dayAll} />
              <div className="min-w-0"><h3 className="font-bold">{t('Kế hoạch hôm nay')}</h3><p className="text-sm">{t('Còn {a} việc, {b} thói quen', { a: open.length, b: left })}</p><p className="text-sm">{t('Tiến độ tuần {n}%', { n: prog.week })}</p></div></section></Fold>
          {quote && <Fold id="cau" icon={<Quote size={18} />} title={t('Câu hôm nay')}><figure className="text-sm text-mut"><blockquote className="inline italic">“{quote.t}”</blockquote>{quote.by && <figcaption className="inline"> {quote.by}</figcaption>}</figure></Fold>}
          <Fold id="lich" icon={<Clock size={18} />} title={t('Lịch theo giờ')} note={meets > 0 && t('{n} cuộc hẹn', { n: meets })} />
        </div>
        {day && <Timeline tasks={tasks} />}</div>
      </div>
    </div>
  )
}

/** Đầu trang: lời chào, chú bò tì lên thanh tiến độ của ngày */
function Ledge({ pct, children }: { pct: number; children: ReactNode }) {
  const v = useSettings().backdrop
  return <><div className="flex items-end gap-3"><div className="min-w-0 flex-1 pb-3">{children}</div><Cow value={v} /></div><div className="ledge" aria-hidden><div style={{ width: pct + '%' }} />{['bo', 'tuyet'].includes(backdropOf(v)) && <SnowCap />}</div></>
}

function HabitTick({ h, count, day }: { h: Habit; count: number; day: string }) {
  const ok = count >= h.target, many = h.target > 1
  return (
    <div className={'relative rounded-2xl border border-line text-center ' + (ok ? 'bg-mint' : 'bg-card')}>
      <button className="flex w-full flex-col items-center gap-1 rounded-2xl px-1 py-3 text-center" onClick={() => (many ? bumpHabit(h, day, 1) : bumpHabit(h, day))} aria-pressed={many ? undefined : ok}
        aria-label={many ? t('{h}: {a}/{b}, chạm để cộng 1', { h: h.name, a: count, b: h.target }) : h.name}>
        <span className="text-[19px] leading-6" aria-hidden>{ok ? '✓' : h.icon || '•'}</span>
        <span className="line-clamp-2 text-xs font-semibold">{h.name}</span>
        {many && <span className="text-xs text-mut">{count}/{h.target} {h.unit}</span>}
      </button>
      {many && count > 0 && <button className="absolute -right-1 -top-1 grid size-11 place-items-center" aria-label={t('Bớt 1') + ': ' + h.name} onClick={() => bumpHabit(h, day, -1)}><span className="grid size-6 place-items-center rounded-full border border-line bg-card"><Minus size={14} /></span></button>}
    </div>
  )
}

const H0 = 6, H1 = 23, PX = 56
function Slot({ m }: { m: number }) {
  const time = fromMinutes(m), { setNodeRef, isOver } = useDroppable({ id: 'slot:' + time, data: { slot: time } })
  return <div ref={setNodeRef} className="drop absolute left-14 right-0" data-over={isOver} style={{ top: ((m - H0 * 60) / 60) * PX, height: PX / 2 }} />
}
function Timeline({ tasks }: { tasks: Task[] }) {
  const now = useNow(), pm = useProjectMap(), sel = picked.use(), box = useRef<HTMLDivElement>(null), cal = calendars.use(), acc = session.use()?.account?.id
  const events = useMemo(() => cal.cals.flatMap((c) => c.occ.filter((o) => o.day === now.day).map((o) => ({ ...o, cal: c.name, id: c.id + o.id }))), [cal, now.day])
  const items = useMemo(() => {
    const l: { x?: Task; o?: (typeof events)[number]; s: number; e: number; col: number; cols: number }[] = events.filter((o) => o.time).map((o) => { const s = Math.max(H0 * 60, Math.min(minutes(o.time!), H1 * 60 + 30)); return { o, s, e: Math.min(24 * 60, Math.max(s + 30, minutes(o.time!) + o.min)), col: 0, cols: 1 } })
    l.push(...tasks.flatMap((x) => {
      const at = x.planDate === now.day && x.planTime ? x.planTime : x.dueDate === now.day ? x.dueTime : null
      if (!at) return []
      const s = Math.max(H0 * 60, Math.min(minutes(at), H1 * 60 + 30))
      return [{ x, s, e: s + Math.max(30, x.duration ?? 30), col: 0, cols: 1 }]
    }))
    l.sort((a, b) => a.s - b.s)
    // Việc trùng giờ đứng cạnh nhau
    let group: typeof l = [], end = 0
    const close = () => { const n = Math.max(1, ...group.map((g) => g.col + 1)); group.forEach((g) => (g.cols = n)); group = [] }
    for (const i of l) {
      if (i.s >= end) close()
      const busy = new Set(group.filter((g) => g.e > i.s).map((g) => g.col))
      while (busy.has(i.col)) i.col++
      group.push(i); end = Math.max(end, i.e)
    }
    close()
    return l
  }, [tasks, events, now.day])
  const y = ((minutes(now.time) - H0 * 60) / 60) * PX
  useEffect(() => { if (box.current) box.current.scrollTop = Math.max(0, y - 140) }, [])
  return (
    <section className="card min-w-0 overflow-hidden" aria-label={t('Lịch hôm nay')}>
      <h2 className="flex items-center justify-between px-4 pb-1 pt-3 text-lg font-bold">{t('Lịch hôm nay')}{!!acc && !cal.cals.length && <button className="-my-2 min-h-11 px-2 text-sm font-semibold text-leaf" onClick={() => sheet.set({ type: 'calendar' })}>{t('Nối lịch')}</button>}</h2>
      
      {events.some((o) => !o.time) && <ul className="flex flex-wrap gap-1.5 px-4 pb-2" aria-label={t('Cả ngày')}>{events.filter((o) => !o.time).map((o) => <li key={o.id} className="chip bg-lavender" title={o.cal}><span className="truncate">{o.title || t('Bận')}</span></li>)}</ul>}
      <div ref={box} className="relative max-h-[min(560px,70dvh)] overflow-y-auto px-3 pb-3 md:max-h-[calc(100dvh-140px)]" tabIndex={0} role="group" aria-label={t('Các khung giờ')}>
        <div className="relative mt-2" style={{ height: (H1 - H0 + 1) * PX }}>
          {Array.from({ length: H1 - H0 + 1 }, (_, i) => <div key={i} className="absolute inset-x-0 border-t border-line" style={{ top: i * PX, marginLeft: 56 }}><span className="absolute -left-14 -top-2.5 text-xs text-mut">{fromMinutes((H0 + i) * 60)}</span></div>)}
          {Array.from({ length: (H1 - H0 + 1) * 2 }, (_, i) => <Slot key={i} m={H0 * 60 + i * 30} />)}
          {items.map(({ o, s, e, col, cols }) => o && (
            <div key={o.id} className="absolute overflow-hidden rounded-xl border-l-4 border-leaf bg-lavender px-2 py-1 text-sm leading-tight" title={[o.title, o.place, o.cal].filter(Boolean).join(' · ')} style={{ top: ((s - H0 * 60) / 60) * PX + 1, height: Math.max(28, ((e - s) / 60) * PX) - 2, left: `calc(60px + (100% - 60px) * ${col / cols})`, width: `calc((100% - 60px) / ${cols} - 4px)` }}><b className="block truncate">{o.title || t('Bận')}</b>{e - s >= 45 && <span className="block truncate text-xs">{[o.time, o.place || o.cal].filter(Boolean).join(' · ')}</span>}</div>
          ))}
          {items.map(({ x, s, e, col, cols }) => x && (
            <div key={x.id} className="absolute overflow-hidden rounded-xl pr-1" style={{ top: ((s - H0 * 60) / 60) * PX + 1, height: Math.max(44, ((e - s) / 60) * PX) - 2, left: `calc(60px + (100% - 60px) * ${col / cols})`, width: `calc((100% - 60px) / ${cols})`, ['--card' as string]: tint(pm.get(x.projectId ?? '')) }}>
              <div className="h-full [&>button]:h-full [&>button]:overflow-hidden [&>button]:py-1"><TaskCard task={{ ...x, dueTime: x.planTime ?? x.dueTime }} project={pm.get(x.projectId ?? '')} day={now.day} time={now.time} isPicked={sel.has(x.id)} small /></div>
            </div>
          ))}
          {y > 0 && y < (H1 - H0 + 1) * PX && <div className="pointer-events-none absolute inset-x-0 z-10 ml-14 border-t-2 border-brand" style={{ top: y }}><span className="absolute -left-1 -top-[5px] size-2 rounded-full bg-brand" /></div>}
        </div>
      </div>
    </section>
  )
}

function Welcome({ hi }: { hi: string }) {
  return (
    <div className="mx-auto max-w-lg py-6">
      <Ledge pct={0}><h1 className="text-2xl font-extrabold">{hi}</h1></Ledge>
      <div className="mt-4 empty:hidden"><SignIn /></div>
      <p className="mt-4 text-mut">{t('Bắt đầu bằng một câu, ví dụ “gửi brief thứ 6 9h #coffee !cao”.')}</p>
      <div className="mt-5 grid gap-3">
        <button className="btn pri" onClick={() => sheet.set({ type: 'quick' })}><Plus size={18} />{t('Thêm việc đầu tiên')}</button>
        <button className="btn" onClick={() => sheet.set({ type: 'habit', id: null })}>{t('Tạo một thói quen')}</button>
        <button className="btn" onClick={() => sheet.set({ type: 'import' })}>{t('Nhập việc từ Excel')}</button>
        <button className="btn" onClick={() => { seedSample(); go('/') }}>{t('Xem thử với dữ liệu mẫu')}</button>
      </div>
    </div>
  )
}

/** Chọn việc cho hôm nay, có tổng thời lượng so với quỹ giờ (FR-03) */
export function PlanSheet() {
  const { tasks, now, pm } = useToday(), cfg = useSettings()
  const isIn = (x: Task) => inToday(x, now.day)
  const list = useMemo(() => tasks.filter((x) => !x.completedAt && kindOf(x, pm.get(x.projectId ?? '')) !== 'waiting' && !(x.startDate && x.startDate > now.day))
    .map((x) => ({ x, s: score(x, now.day, now.time, kindOf(x, pm.get(x.projectId ?? ''))) })).sort((a, b) => b.s - a.s).slice(0, 25).map((o) => o.x.id), [now.day])
  const chosen = tasks.filter(isIn), min = planned(chosen), pct = Math.min(100, (min / cfg.capacity) * 100)
  return (
    <Modal title={t('Kế hoạch hôm nay')}>
      <p className="text-sm text-mut">{t('Chọn 3–5 việc thật sự muốn làm.')}</p>
      <div className="my-3" role="status"><div className="h-2.5 overflow-hidden rounded-full bg-line"><div className={'h-full ' + (min > cfg.capacity ? 'bg-hot' : 'bg-brand')} style={{ width: pct + '%' }} /></div>
        <p className={'mt-1 text-sm ' + (min > cfg.capacity ? 'font-bold text-hot' : 'text-mut')}>{t('{a} việc · {b} trên {c} phút', { a: chosen.length, b: min, c: cfg.capacity })}{min > cfg.capacity && '. ' + t('Vượt quỹ giờ, nên dời bớt.')}</p></div>
      <PlanAi list={list.map((id) => tasks.find((x) => x.id === id)!).filter(Boolean)} isIn={isIn} />
      <ul className="grid grid-cols-1 gap-1">{list.map((id) => { const x = tasks.find((y) => y.id === id); if (!x) return null; const must = !!x.dueDate && x.dueDate <= now.day; return (
        <li key={id} className="flex items-center gap-2">
          <label className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 hover:bg-soft"><input type="checkbox" className="size-6 flex-none accent-brand" checked={isIn(x)} disabled={must} onChange={(e) => planFor([x.id], e.target.checked ? now.day : null)} />
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{x.title}</span><span className="flex gap-2 text-xs text-mut"><DueText task={x} day={now.day} /><span className="truncate">{pm.get(x.projectId ?? '')?.name}</span></span></span><span className="text-xs text-mut">{x.duration ?? 30}′</span></label>
          {must && <button className="btn px-3! text-sm!" onClick={() => postpone([x.id], addDays(now.day, 1))}>{t('Dời')}</button>}
        </li>) })}</ul>
      {!list.length && <Empty icon={<PartyPopper />} title={t('Chưa có việc nào để chọn')} />}
      <button className="btn pri mt-4 w-full" onClick={() => sheet.set(null)}>{t('Chốt kế hoạch')}</button>
    </Modal>
  )
}
