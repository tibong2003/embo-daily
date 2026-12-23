import { CheckSquare, CornerDownLeft, Flame, Folder, Library, Lightbulb, Search, Files, Target } from 'lucide-react'
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { saveSettings, useLive, useNow, useSettings } from '../data/actions'
import { syncNow } from '../data/session'
import type { Task } from '../data/types'
import { dm } from '../lib/dates'
import { t } from '../lib/i18n'
import { compareTasks } from '../lib/tasks'
import { fold } from '../lib/text'
import { Modal } from './bits'
import { isWeb } from '../lib/sheets'
import { openDoc } from './View'
import { go, openTask, sheet } from './state'

const cache = new WeakMap<Task, string>()
const index = (x: Task) => { let s = cache.get(x); if (s === undefined) cache.set(x, (s = fold([x.title, x.nextStep, x.note, x.link, x.labels.join(' '), x.checklist.map((c) => c.t).join(' ')].join('\n')))); return s }

export function Palette() {
  const [q, setQ] = useState(''), [i, setI] = useState(0), dq = useDeferredValue(q), now = useNow(), cfg = useSettings()
  const tasks = useLive('task'), projects = useLive('project'), habits = useLive('habit'), sheets = useLive('sheet'), media = useLive('media'), ideas = useLive('idea'), goals = useLive('goal')
  const items = useMemo(() => {
    const words = fold(dq).split(/\s+/).filter(Boolean), hit = (s: string) => words.every((w) => s.includes(w))
    const out: { key: string; icon: ReactNode; text: string; sub?: string; run: () => void }[] = []
    if (words.length) {
      const pn = new Map(projects.map((p) => [p.id, fold(p.name + ' ' + p.client)]))
      const found = tasks.filter((x) => hit(index(x) + ' ' + (pn.get(x.projectId ?? '') ?? '')))
      const inTitle = (x: Task) => (hit(fold(x.title)) ? 0 : 1), c = compareTasks(now.day)
      found.sort((a, b) => +!!a.completedAt - +!!b.completedAt || inTitle(a) - inTitle(b) || c(a, b))
      projects.filter((p) => hit(fold([p.name, p.client, p.note, p.goal].join(' ')))).slice(0, 5).forEach((p) => out.push({ key: p.id, icon: <Folder size={18} />, text: p.name, sub: p.archivedAt ? t('Đã lưu trữ') : t('Dự án'), run: () => go(`/plan?project=${p.id}`) }))
      found.slice(0, 30).forEach((x) => out.push({ key: x.id, icon: <CheckSquare size={18} />, text: x.title, sub: [projects.find((p) => p.id === x.projectId)?.name, x.completedAt ? t('Đã xong') : x.dueDate && dm(x.dueDate)].filter(Boolean).join(' · '), run: () => openTask(x.id) }))
      sheets.filter((s) => isWeb(s.url) && hit(fold(s.name))).slice(0, 8).forEach((s) => out.push({ key: s.id, icon: <Files size={18} />, text: s.name, sub: t('Tài liệu'), run: () => openDoc(s) }))
      habits.filter((h) => hit(fold(h.name))).slice(0, 5).forEach((h) => out.push({ key: h.id, icon: <Flame size={18} />, text: h.name, sub: t('Thói quen'), run: () => go('/habits') }))
    }
    if (words.length) {
      goals.filter((g) => hit(fold(g.title + ' ' + g.why))).slice(0, 5).forEach((g) => out.push({ key: g.id, icon: <Target size={18} />, text: g.title, sub: t('Mục tiêu') + ' ' + g.year, run: () => { go('/goals?year=' + g.year); sheet.set({ type: 'goal', id: g.id }) } }))
      media.filter((m) => hit(fold([m.title, m.creator, m.note, ...m.quotes.map((x) => x.t)].join(' ')))).slice(0, 8).forEach((m) => out.push({ key: m.id, icon: <Library size={18} />, text: m.title, sub: t('Thư viện'), run: () => { go('/library'); sheet.set({ type: 'media', id: m.id }) } }))
      ideas.filter((x) => hit(fold(x.text + ' ' + x.labels.join(' ')))).slice(0, 8).forEach((x) => out.push({ key: x.id, icon: <Lightbulb size={18} />, text: x.text.split('\n')[0] || t('Ý tưởng'), sub: t('Ý tưởng'), run: () => { go('/ideas'); sheet.set({ type: 'idea', id: x.id }) } }))
    }
    const cmd: [string, () => void][] = [
      ['Thêm việc mới', () => sheet.set({ type: 'quick' })], ['Lên kế hoạch hôm nay', () => sheet.set({ type: 'plan' })], ['Mở Hôm nay', () => go('/')], ['Mở Danh sách', () => go('/plan?view=list')], ['Mở Kanban', () => go('/plan?view=kanban')],
      ['Mở Lịch tháng', () => go('/plan?view=month')], ['Mở Tuần', () => go('/plan?view=week')], ['Mở Chưa xếp ngày', () => go('/inbox')], ['Mở Thói quen', () => go('/habits')], ['Mở Dự án', () => go('/projects')], ['Mở Tài liệu', () => go('/sheets')], ['Mở Ý tưởng', () => go('/ideas')], ['Mở Mục tiêu', () => go('/goals')], ['Mở Thư viện', () => go('/library')], ['Mở Review tuần', () => go('/review')], ['Mở Thống kê', () => go('/stats')], ['Ghi ý tưởng', () => sheet.set({ type: 'idea', id: null })], ['Thêm vào Thư viện', () => sheet.set({ type: 'media', id: null })], ['Tạo dự án', () => sheet.set({ type: 'project', id: null })], ['Tạo thói quen', () => sheet.set({ type: 'habit', id: null })],
      ['Mở Thùng rác', () => go('/trash')], ['Mở Cài đặt', () => go('/settings')], ['Nhập dữ liệu', () => sheet.set({ type: 'import' })], ['Đổi sáng / tối', () => saveSettings({ theme: document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark' })], ['Đồng bộ ngay', () => { syncNow() }], ['Xem phím tắt', () => sheet.set({ type: 'shortcuts' })],
    ]
    cmd.filter(([l]) => hit(fold(t(l)))).slice(0, words.length ? 5 : 9).forEach(([l, run]) => out.push({ key: l, icon: <CornerDownLeft size={18} />, text: t(l), sub: t('Lệnh'), run }))
    return out
  }, [dq, tasks, projects, habits, sheets, now.day, cfg])
  const run = (n: number) => { const x = items[n]; if (!x) return; sheet.set(null); x.run() }
  const cur = Math.min(i, items.length - 1)
  return (
    <Modal title={t('Tìm kiếm')} top focus="input">
      <div className="relative"><Search size={18} className="absolute left-3 top-3 text-mut" /><input className="field pl-10!" role="combobox" aria-expanded aria-controls="res" aria-activedescendant={items[cur] ? 'res' + cur : undefined} aria-label={t('Tìm kiếm')} placeholder={t('Tìm việc, dự án, hoặc gõ lệnh (không cần dấu)')} value={q} enterKeyHint="go"
        onChange={(e) => { setQ(e.target.value); setI(0) }} onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(cur + 1, items.length - 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, cur - 1)) } else if (e.key === 'Enter') { e.preventDefault(); run(cur) } }} /></div>
      <ul id="res" role="listbox" aria-label={t('Kết quả')} className="mt-2">{items.map((x, n) => <li key={x.key} id={'res' + n} role="option" aria-selected={n === cur} ref={n === cur ? (e) => { e?.scrollIntoView({ block: 'nearest' }) } : undefined} className={'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 ' + (n === cur ? 'bg-mint' : '')} onMouseMove={() => n !== cur && setI(n)} onClick={() => run(n)}><span className="text-leaf">{x.icon}</span><span className="min-w-0 flex-1 truncate font-semibold">{x.text}</span><span className="max-w-[40%] truncate text-xs text-mut">{x.sub}</span></li>)}</ul>
      {dq.trim() && !items.length && <p className="py-6 text-center text-mut">{t('Không tìm thấy gì cho “{q}”', { q: dq })}</p>}
    </Modal>
  )
}
