import { BarChart3, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo } from 'react'
import { useLive, useNow, useProjectMap, useTasks } from '../data/actions'
import { addDays, dm } from '../lib/dates'
import { t } from '../lib/i18n'
import { doneByProject, doneIn, doneSeries, habitRate, monthRange, onTime, shiftMonth } from '../lib/stats'
import { Empty, Seg } from './bits'
import { Bars, Columns, Table, Tile } from './Charts'
import { setQuery, useRoute } from './state'
import { useLogs } from './Today'

const BOX = 'card min-w-0 p-4'
export function Stats() {
  const tasks = useTasks(), pm = useProjectMap(), habits = useLive('habit'), logs = useLogs(), { day } = useNow(), { q } = useRoute()
  const n = [7, 30, 90].includes(+(q.get('days') ?? 30)) ? +(q.get('days') ?? 30) : 30, from = addDays(day, 1 - n), prev = addDays(from, -n)
  const month = /^\d{4}-\d{2}$/.test(q.get('month') ?? '') ? q.get('month')! : day.slice(0, 7)
  const s = useMemo(() => ({ bins: doneSeries(tasks, from, day), done: doneIn(tasks, from, day).length, before: doneIn(tasks, prev, addDays(from, -1)).length, time: onTime(tasks, from, day, day), by: doneByProject(tasks, pm, from, day) }), [tasks, pm, from, day, prev])
  const hs = useMemo(() => { const r = monthRange(month); return [...habits].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)).map((h) => ({ h, ...habitRate(h, logs, r.from, r.to, day) })) }, [habits, logs, month, day])
  if (!tasks.some((x) => x.completedAt) && !habits.length) return <div><h1 className="text-2xl font-extrabold">{t('Thống kê')}</h1><Empty icon={<BarChart3 />} title={t('Chưa có gì để thống kê')}>{t('Hoàn thành vài việc hoặc tạo một thói quen, số liệu sẽ hiện ở đây.')}</Empty></div>
  const weekly = n > 35, name = (b: { from: string; to: string }) => (b.from === b.to ? dm(b.from) : `${dm(b.from)} – ${dm(b.to)}`), works = (k: number) => t('{n} việc', { n: k })
  const projects = [...s.by.top.map((x) => ({ key: x.id ?? '-', name: x.id ? `${pm.get(x.id)!.icon} ${pm.get(x.id)!.name}`.trim() : t('Không có dự án'), n: x.n, text: String(x.n) })), ...(s.by.rest ? [{ key: '+', name: t('{n} dự án khác', { n: s.by.more }), n: s.by.rest, text: String(s.by.rest) }] : [])]
  const diff = s.done - s.before
  return (
    <div>
      <h1 className="mb-3 text-2xl font-extrabold">{t('Thống kê')}</h1>
      <Seg label={t('Khoảng thời gian')} value={String(n)} set={(v) => setQuery({ days: v }, true)} opts={[['7', t('7 ngày')], ['30', t('30 ngày')], ['90', t('90 ngày')]]} />
      <div className="my-4 grid grid-cols-2 gap-3 xl:grid-cols-3 max-xl:[&>:last-child]:col-span-2">
        <Tile label={t('Việc đã xong')} value={s.done} sub={s.before || s.done ? t('{d} so với {n} ngày trước đó', { d: (diff > 0 ? '+' : diff < 0 ? '−' : '±') + Math.abs(diff), n }) : undefined} />
        <Tile label={t('Đúng hạn')} value={s.time.pct === null ? '–' : s.time.pct + '%'} sub={s.time.all ? t('{a}/{b} việc có hạn', { a: s.time.ok, b: s.time.all }) : t('Chưa có việc nào có hạn')} />
        <Tile label={t('Trung bình mỗi ngày')} value={(s.done / n).toLocaleString(document.documentElement.lang || 'vi', { maximumFractionDigits: s.done < n ? 2 : 1 })} sub={t('việc xong')} />
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-2">
        <section className={BOX + ' xl:col-span-2'} aria-label={t('Việc xong')}><h2 className="mb-7 font-bold">{weekly ? t('Việc xong theo tuần') : t('Việc xong theo ngày')}</h2>
          <Columns label={t('Việc xong')} data={s.bins.map((b) => ({ key: b.from, name: name(b), n: b.n }))} unit={works} />
          <Table label={t('Việc xong')} head={[weekly ? t('Tuần') : t('Ngày'), t('Việc xong')]} rows={[...s.bins].reverse().map((b) => [name(b), b.n])} /></section>
        <section className={BOX} aria-label={t('Theo dự án')}><h2 className="mb-3 font-bold">{t('Việc xong theo dự án')}</h2>
          {projects.length ? <Bars label={t('Việc xong theo dự án')} data={projects} max={Math.max(...projects.map((x) => x.n))} /> : <p className="text-sm text-mut">{t('Chưa có việc nào xong trong khoảng này.')}</p>}</section>
        <section className={BOX} aria-label={t('Thói quen theo tháng')}><div className="mb-2 flex items-center"><h2 className="min-w-0 flex-1 font-bold">{t('Thói quen tháng {m}', { m: `${month.slice(5)}/${month.slice(0, 4)}` })}</h2><button className="icon" aria-label={t('Tháng trước')} onClick={() => setQuery({ month: shiftMonth(month, -1) }, true)}><ChevronLeft /></button><button className="icon -mr-2" aria-label={t('Tháng sau')} disabled={month >= day.slice(0, 7)} onClick={() => setQuery({ month: shiftMonth(month, 1) }, true)}><ChevronRight /></button></div>
          {hs.length ? <><Bars label={t('Thói quen theo tháng')} max={100} track data={hs.map((x) => ({ key: x.h.id, name: `${x.h.icon} ${x.h.name}`.trim(), n: x.pct ?? 0, text: x.pct === null ? '–' : x.pct + '%', tip: t('{a}/{b} ngày', { a: x.met, b: x.need }) }))} />
            <Table label={t('Thói quen theo tháng')} head={[t('Thói quen'), t('Đạt'), t('Cần'), '%']} rows={hs.map((x) => [x.h.name, x.met, x.need, x.pct ?? '–'])} /></> : <p className="text-sm text-mut">{t('Chưa có thói quen nào')}</p>}</section>
      </div>
    </div>
  )
}
