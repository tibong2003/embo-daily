import { ls } from '../lib/storage'
import { AlarmClock, CalendarDays, Clock, Flag, Folder, Hourglass, Inbox, Link2, Repeat as Rep, Sun, Tag, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { addTask, findProject, fromParsed, useNow, useProjects, useSettings } from '../data/actions'
import type { Priority, Repeat, Task } from '../data/types'
import { DAYNAMES, REMINDS, remindLabel, repeatLabel } from './Detail'
import { dm, dow } from '../lib/dates'
import { t } from '../lib/i18n'
import { parseQuick, type ChipKind, type Parsed } from '../lib/parse'
import { Modal, overlay, PickChip, PRIO, showPicker } from './bits'
import { say, sheet, type Sheet } from './state'

const DRAFT = 'embo-daily:draft'
export function QuickAdd({ preset = {} }: { preset?: Extract<Sheet, { type: 'quick' }>['preset'] }) {
  const [text, setText] = useState(() => preset.text ?? ls.get(DRAFT) ?? '')
  const [ignore, setIgnore] = useState<ReadonlySet<ChipKind>>(new Set())
  const [over, setOver] = useState<Partial<Parsed> & { projectId?: string | null }>(() => ({ ...(preset.dueDate ? { dueDate: preset.dueDate } : {}), ...(preset.dueTime ? { dueTime: preset.dueTime } : {}), ...(preset.projectId ? { projectId: preset.projectId } : {}) }))
  const [link, setLink] = useState(preset.link ?? '')
  const [today, setToday] = useState(false)
  const now = useNow(), projects = useProjects(), cfg = useSettings()
  const base = useMemo(() => parseQuick(text, new Date(), ignore), [text, ignore, now.time])
  // Câu gõ có ngày thì thắng ngày gợi ý sẵn của màn hình đang mở
  const p = { ...base, ...Object.fromEntries(Object.entries(over).filter(([k, v]) => !(preset as any)[k] || v !== (preset as any)[k] || (base as any)[k] == null)) } as Parsed & { projectId?: string | null }
  const proj = p.projectId !== undefined ? projects.find((x) => x.id === p.projectId) : p.project ? findProject(p.project) : undefined
  const newName = p.projectId === undefined && p.project && !proj ? p.project : null
  const change = (s: string) => { setText(s); ls.set(DRAFT, s) }
  const set = (o: typeof over) => setOver((x) => ({ ...x, ...o }))
  const clear = (kind: ChipKind, o: typeof over) => { setIgnore((s) => new Set(s).add(kind)); set(o) }
  const remind = p.remindTime ? t('Nhắc lúc {h}', { h: p.remindTime }) : p.remindBefore !== null && p.remindBefore !== undefined ? remindLabel(p.remindBefore) : p.dueDate && p.dueTime && cfg.defaultRemind !== null && !ignore.has('remind') ? remindLabel(cfg.defaultRemind) : null

  const save = (inbox = false, more = false) => {
    if (!p.title.trim()) { say(t('Hãy gõ tên việc trước'), undefined, 'error'); return }
    const extra: Partial<Task> = { projectId: proj?.id ?? null, planDate: today && !inbox ? now.day : null, ...(preset.status ? { status: preset.status } : {}), ...(link ? { link } : {}) }
    const patch = fromParsed(inbox ? { ...p, dueDate: null, dueTime: null, remindBefore: null, remindTime: null, repeat: null } : p, extra)
    if (!inbox && ignore.has('remind') && over.remindBefore == null) { patch.remindBefore = null; patch.remindAt = null }
    addTask(patch, newName)
    ls.del(DRAFT)
    if (more) { setLink(''); setText(''); setOver({}); setIgnore(new Set()) } else sheet.set(null)
  }
  const repOf = (v: string): Repeat | null => { const d = p.dueDate ?? now.day; return v === 'daily' ? { freq: 'daily' } : v === 'weekly' ? { freq: 'weekly', days: [dow(d)] } : v === 'monthly' ? { freq: 'monthly', day: +d.slice(8) } : v === 'after' ? { freq: 'after', n: 7 } : null }

  return (
    <Modal title={t('Thêm nhanh')} focus="textarea">
      <form onSubmit={(e) => { e.preventDefault(); save() }}>
        <textarea rows={2} className="field border-2 border-leaf! text-base" aria-label={t('Tên việc')} value={text} maxLength={2000} enterKeyHint="done"
          placeholder={t('Gửi brief thứ 6 9h #coffee !cao')} onChange={(e) => change(e.target.value.replace(/\n/g, ' '))}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); save(false, e.shiftKey) } }} />
        <p className="mb-2 mt-3 text-sm text-mut" aria-live="polite">{text.trim() ? <>{t('Mình hiểu là:')} <b className="text-ink">{p.title || '…'}</b></> : t('Gõ một câu, app tự tách ngày, #dự án, !ưu tiên. Chạm nhãn để sửa.')}</p>
        <div className="flex flex-wrap gap-2">
          <PickChip label={t('Ngày')} bg="sky" icon={<CalendarDays size={16} />} value={p.dueDate ? `${t(DAYNAMES[dow(p.dueDate) - 1])} ${dm(p.dueDate)}` : null} onClear={() => clear('date', { dueDate: null, dueTime: null })}>
            <input type="date" style={overlay} aria-label={t('Ngày')} value={p.dueDate ?? ''} onClick={showPicker} onChange={(e) => set({ dueDate: e.target.value || null })} /></PickChip>
          <PickChip label={t('Giờ')} bg="sky" icon={<Clock size={16} />} value={p.dueTime} onClear={() => clear('time', { dueTime: null })}>
            <input type="time" style={overlay} aria-label={t('Giờ')} value={p.dueTime ?? ''} onClick={showPicker} onChange={(e) => set({ dueTime: e.target.value || null, dueDate: p.dueDate ?? now.day })} /></PickChip>
          <PickChip label={t('Dự án')} bg={proj?.color ?? 'yellow'} icon={<Folder size={16} />} value={proj?.name ?? (newName ? t('Dự án mới: {n}', { n: newName }) : null)} onClear={() => clear('project', { projectId: null })}>
            <select style={overlay} aria-label={t('Dự án')} value={proj?.id ?? ''} onChange={(e) => set({ projectId: e.target.value || null })}><option value="">{t('Không có dự án')}</option>{projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></PickChip>
          <PickChip label={t('Ưu tiên')} bg="pink" icon={<Flag size={16} />} value={p.priority ? t('Ưu tiên {p}', { p: t(PRIO[p.priority]).toLowerCase() }) : null} onClear={() => clear('priority', { priority: null })}>
            <select style={overlay} aria-label={t('Ưu tiên')} value={p.priority ?? ''} onChange={(e) => set({ priority: (+e.target.value || null) as Priority | null })}><option value="">{t('Chưa đặt')}</option>{([1, 2, 3] as const).map((n) => <option key={n} value={n}>{t(PRIO[n])}</option>)}</select></PickChip>
          <PickChip label={t('Nhắc')} bg="mint" icon={<AlarmClock size={16} />} value={remind} onClear={() => clear('remind', { remindBefore: null, remindTime: null })}>
            <select style={overlay} aria-label={t('Nhắc')} value={p.remindBefore ?? ''} onChange={(e) => { const v = e.target.value; if (v === '') clear('remind', { remindBefore: null, remindTime: null }); else set({ remindBefore: +v, remindTime: null, dueDate: p.dueDate ?? now.day }) }}>{REMINDS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</select></PickChip>
          <PickChip label={t('Thời lượng')} icon={<Hourglass size={16} />} value={p.duration ? t('{n} phút', { n: p.duration }) : null} onClear={() => clear('duration', { duration: null })}>
            <select style={overlay} aria-label={t('Thời lượng')} value={p.duration ?? ''} onChange={(e) => set({ duration: +e.target.value || null })}><option value="">{t('Chưa ước tính')}</option>{[10, 15, 25, 30, 45, 60, 90, 120, 180].map((n) => <option key={n} value={n}>{t('{n} phút', { n })}</option>)}</select></PickChip>
          <PickChip label={t('Lặp lại')} bg="lavender" icon={<Rep size={16} />} value={p.repeat ? repeatLabel(p.repeat) : null} onClear={() => clear('repeat', { repeat: null })}>
            <select style={overlay} aria-label={t('Lặp lại')} value={p.repeat?.freq ?? ''} onChange={(e) => set({ repeat: repOf(e.target.value), dueDate: p.dueDate ?? now.day })}><option value="">{t('Không lặp')}</option><option value="daily">{t('Hằng ngày')}</option><option value="weekly">{t('Hằng tuần')}</option><option value="monthly">{t('Hằng tháng')}</option><option value="after">{t('Sau khi xong')}</option></select></PickChip>
          {link && <span className="inline-flex max-w-full items-center rounded-full bg-sky pl-3 text-sm font-semibold"><Link2 size={16} className="mr-1.5 flex-none" /><span className="truncate">{link.replace(/^https?:\/\/(www\.)?/, '')}</span><button type="button" className="grid h-11 w-11 flex-none place-items-center" aria-label={t('Bỏ link')} onClick={() => setLink('')}><X size={15} /></button></span>}
          {p.labels.map((l) => <span key={l} className="chip min-h-11 bg-lavender px-3 text-sm"><Tag size={15} />{l}</span>)}
        </div>
        <label className="mt-4 flex min-h-12 items-center gap-3 rounded-xl bg-soft px-3 font-semibold"><Sun size={18} className="text-leaf" /><span className="flex-1">{t('Thêm vào Hôm nay')}</span><input type="checkbox" className="size-6 accent-brand" checked={today} onChange={(e) => setToday(e.target.checked)} /></label>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button type="button" className="btn px-2!" onClick={() => save(true)}><Inbox size={18} />{t('Chưa xếp ngày')}</button>
          <button className="btn pri">{t('Lưu')}</button>
        </div>
      </form>
    </Modal>
  )
}
