import { Flame, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { bumpHabit, remove, saveHabit, skipHabit, useLive, useNow } from '../data/actions'
import type { Habit, HabitFreq } from '../data/types'
import { addDays, dm, weekStart } from '../lib/dates'
import { isMet, isSkip, logId, scheduled, streaks, weekCount, type LogMap } from '../lib/habits'
import { t } from '../lib/i18n'
import { Empty, Modal, Seg } from './bits'
import { DayPick, DAYNAMES } from './Detail'
import { GoalPick } from './Goals'
import { sheet } from './state'
import { useLogs } from './Today'

const freqText = (h: Habit, logs: LogMap, day: string) => h.freq.type === 'daily' ? t('Hằng ngày') : h.freq.type === 'weekly' ? t('{n} lần/tuần · đã {k}/{n}', { n: h.freq.n, k: weekCount(h, logs, day) }) : h.freq.days.map((d) => t(DAYNAMES[d - 1])).join(', ')

export function Habits() {
  const habits = useLive('habit'), logs = useLogs(), { day } = useNow()
  const list = [...habits].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)).map((h) => ({ h, s: streaks(h, logs, day) }))
  const top = [...list].sort((a, b) => b.s.current * (b.s.unit === 'week' ? 7 : 1) - a.s.current * (a.s.unit === 'week' ? 7 : 1))[0]
  const ws = weekStart(day), unit = (u: 'day' | 'week', n: number) => t(u === 'day' ? '{n} ngày' : '{n} tuần', { n })
  return (
    <div>
      <div className="mb-3 flex items-center justify-between"><h1 className="text-2xl font-extrabold">{t('Thói quen')}</h1><button className="btn" onClick={() => sheet.set({ type: 'habit', id: null })}><Plus size={18} />{t('Thêm')}</button></div>
      {!list.length && <Empty icon={<Flame />} title={t('Chưa có thói quen nào')}>{t('Bắt đầu nhỏ thôi: một việc 5 phút mỗi ngày.')}</Empty>}
      {top?.s.current > 0 && <div className="hero mb-4 flex items-end justify-between p-4"><div><p className="text-sm">{t('Chuỗi dài nhất hiện tại')} · {top.h.name}</p><p className="text-2xl font-extrabold">{unit(top.s.unit, top.s.current)}</p></div><p className="text-sm">{t('Kỷ lục')} {unit(top.s.unit, top.s.best)}</p></div>}
      <div className="grid gap-3 xl:grid-cols-2">{list.map(({ h, s }) => {
        const c = logs.get(logId(h.id, day))?.count ?? 0
        return (
          <section key={h.id} className="card min-w-0 p-4" aria-label={h.name}>
            <div className="flex items-start gap-3"><span className="text-[24px] leading-8" aria-hidden>{h.icon}</span>
              <div className="min-w-0 flex-1"><h2 className="font-bold wrap-anywhere">{h.name}</h2><p className="text-sm text-mut">{freqText(h, logs, day)}{h.target > 1 && ` · ${c}/${h.target} ${h.unit}`}{h.remindTime && ` · ${t('nhắc')} ${h.remindTime}`}</p></div>
              <span className="chip bg-yellow"><Flame size={14} />{s.current}</span>
              <button className="icon -mr-2 -mt-2" aria-label={t('Sửa') + ' ' + h.name} onClick={() => sheet.set({ type: 'habit', id: h.id })}><Pencil size={18} /></button></div>
            {h.target > 1 && <div className="mt-2 flex items-center gap-2"><button className="btn px-4!" aria-label={t('Bớt 1')} onClick={() => bumpHabit(h, day, -1)}>−</button><div className="h-3 flex-1 overflow-hidden rounded-full bg-line"><div className="h-full bg-brand" style={{ width: Math.min(100, (c / h.target) * 100) + '%' }} /></div><button className="btn px-4!" aria-label={t('Thêm 1')} onClick={() => bumpHabit(h, day, 1)}>+</button></div>}
            <div className="mt-2 grid grid-cols-7">{DAYNAMES.map((n, i) => { const d = addDays(ws, i), ok = isMet(h, logs, d), sk = isSkip(h, logs, d), part = (logs.get(logId(h.id, d))?.count ?? 0) > 0; return (
              <button key={n} disabled={d > day} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-center" aria-pressed={ok} aria-label={`${h.name}, ${t(n)} ${dm(d)}${sk ? ', ' + t('nghỉ có phép') : ''}`} onClick={() => (ok ? bumpHabit(h, d, -999) : bumpHabit(h, d, h.target))}>
                <span className={'text-xs ' + (d === day ? 'font-bold text-leaf' : 'text-mut')}>{t(n)}</span>
                <span className={'grid size-6 place-items-center rounded-full border-2 text-xs font-bold ' + (ok ? 'border-brand bg-brand text-white' : sk ? 'border-line bg-yellow' : part ? 'border-leaf bg-mint' : scheduled(h, d) ? 'border-line' : 'border-transparent bg-soft')}>{ok ? '✓' : sk ? '–' : ''}</span>
              </button>) })}</div>
            <button className="mt-1 min-h-11 text-sm font-semibold text-leaf" onClick={() => skipHabit(h, day)}>{isSkip(h, logs, day) ? t('Bỏ nghỉ hôm nay') : t('Hôm nay nghỉ có phép')}</button>
            <Heat h={h} logs={logs} day={day} />
            {s.best > 0 && <p className="mt-1 text-xs text-mut">{t('Kỷ lục')} {unit(s.unit, s.best)}</p>}
          </section>
        )
      })}</div>
      {list.length > 0 && <p className="mt-4 text-sm text-mut">{t('Ngày nghỉ có phép không làm gãy chuỗi.')}</p>}
    </div>
  )
}

function Heat({ h, logs, day }: { h: Habit; logs: LogMap; day: string }) {
  const s = addDays(weekStart(day), -77)
  let met = 0
  const cells = Array.from({ length: 84 }, (_, i) => { const d = addDays(s, i), k = Math.min(1, (logs.get(logId(h.id, d))?.count ?? 0) / h.target); if (k >= 1) met++; return <rect key={d} x={Math.floor(i / 7) * 20} y={(i % 7) * 12} width="17" height="9.5" rx="3" fill={k ? 'var(--leaf)' : 'var(--line)'} opacity={d > day ? 0.35 : k ? 0.35 + k * 0.65 : 1}><title>{dm(d)}</title></rect> })
  // Chưa đạt ngày nào thì chỉ là một mảng ô xám
  return met > 0 && <svg viewBox="0 0 237 82" className="mt-1 w-full max-w-sm" role="img" aria-label={t('12 tuần gần nhất: đạt {n} ngày', { n: met })}>{cells}</svg>
}

const ICONS = ['💧', '📖', '🏃', '🧘', '💪', '🥗', '😴', '✍️', '🎸', '🌱', '🧹', '💊']
export function HabitSheet({ id }: { id: string | null }) {
  const old = useLive('habit').find((h) => h.id === id)
  const [f, setF] = useState<Partial<Habit>>(old ?? { name: '', icon: '💧', freq: { type: 'daily' }, target: 1, unit: '', remindTime: null })
  const freq = f.freq!, set = (p: Partial<Habit>) => setF((x) => ({ ...x, ...p }))
  const save = () => { const { name, icon, target, unit, remindTime, goalId } = f; if (!name?.trim()) return; saveHabit(id, { name: name.trim(), icon, freq, target: Math.max(1, target || 1), unit, remindTime, goalId }); sheet.set(null) }
  return (
    <Modal title={id ? t('Sửa thói quen') : t('Thói quen mới')} focus="input">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save() }}>
        <label className="grid gap-1 text-sm font-semibold">{t('Tên')}<input className="field" required maxLength={100} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('Đọc sách 20 phút')} /></label>
        <div className="flex flex-wrap gap-1" role="group" aria-label={t('Biểu tượng')}>{ICONS.map((i) => <button key={i} type="button" aria-pressed={f.icon === i} aria-label={i} className={'icon text-[22px] ' + (f.icon === i ? 'bg-mint' : '')} onClick={() => set({ icon: i })}>{i}</button>)}</div>
        <Seg label={t('Tần suất')} value={freq.type} set={(v) => set({ freq: (v === 'daily' ? { type: v } : v === 'weekly' ? { type: v, n: 3 } : { type: v, days: [1, 3, 5] }) as HabitFreq })} opts={[['daily', t('Hằng ngày')], ['weekly', t('N lần/tuần')], ['days', t('Theo thứ')]]} />
        {freq.type === 'weekly' && <label className="grid gap-1 text-sm font-semibold">{t('Số lần mỗi tuần')}<input type="number" min={1} max={7} inputMode="numeric" className="field" value={freq.n} onChange={(e) => set({ freq: { type: 'weekly', n: Math.min(7, Math.max(1, +e.target.value || 1)) } })} /></label>}
        {freq.type === 'days' && <DayPick days={freq.days} set={(days) => days.length && set({ freq: { type: 'days', days } })} />}
        <div className="grid grid-cols-2 gap-3"><label className="grid gap-1 text-sm font-semibold">{t('Số lượng mỗi ngày')}<input type="number" min={1} max={999} inputMode="numeric" className="field" value={f.target || ''} onChange={(e) => set({ target: +e.target.value })} /></label><label className="grid gap-1 text-sm font-semibold">{t('Đơn vị')}<input className="field" maxLength={20} value={f.unit} onChange={(e) => set({ unit: e.target.value })} placeholder={t('cốc')} /></label></div>
        <label className="grid gap-1 text-sm font-semibold">{t('Giờ nhắc (không bắt buộc)')}<input type="time" className="field" value={f.remindTime ?? ''} onChange={(e) => set({ remindTime: e.target.value || null })} /></label>
        <GoalPick value={f.goalId} set={(goalId) => set({ goalId })} />
        <div className="flex gap-3">{id && <button type="button" className="btn danger" onClick={() => { remove('habit', id); sheet.set(null) }}>{t('Xoá')}</button>}<button className="btn pri flex-1">{t('Lưu')}</button></div>
      </form>
    </Modal>
  )
}
