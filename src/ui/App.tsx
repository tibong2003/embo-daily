import { ls } from '../lib/storage'
import { DndContext, DragOverlay, MouseSensor, pointerWithin, rectIntersection, TouchSensor, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core'
import { CalendarDays, Check, CheckCheck, Ellipsis, LogIn, Plus, Search, Settings2, Trash2, X } from 'lucide-react'
import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { editTasks, planFor, moveTo, postpone, setDone, setStatus, trash, useNow, useProjects, useSettings } from '../data/actions'
import { hasServer, session, store } from '../data/session'
import { DEFAULT_STATUSES, type Priority, type StatusKind } from '../data/types'
import { addDays, dm, dow, weekStart } from '../lib/dates'
import { setLang, t } from '../lib/i18n'
import { Modal, PRIO, tint } from './bits'
import { BackupSheet } from './Backups'
import { CalendarSheet } from './Calendars'
import { Detail } from './Detail'
import { FilterSheet } from './Filters'
import { FocusBar } from './Focus'
import { useRemember } from './Resume'
import { Goals, GoalSheet } from './Goals'
import { Habits, HabitSheet } from './Habits'
import { Ideas, IdeaSheet } from './Ideas'
import { LibraryPage, MediaSheet } from './Library'
import { MODULES, moduleOf, navOf } from './modules'
import { Palette } from './Palette'
import { Inbox, Plan, useInbox } from './Plan'
import { DeleteProjects, ProjectMenu, Projects, ProjectSheet } from './Projects'
import { QuickAdd } from './QuickAdd'
import { Review } from './Review'
import { Hills, Sky } from './Backdrop'
import { backdropOf, colorOf } from '../lib/look'
import { Stats } from './Stats'
import { AuthSheet, ImportSheet, InstallSheet, More, NavSheet, PrivacySheet, Settings, SyncBadge, Trash } from './Settings'
import { SheetForm, Sheets } from './Sheets'
import { View } from './View'
import { dragging, go, openTask, picked, picking, route, setQuery, sheet, toast, unpick, useRoute } from './state'
import { readShare } from '../lib/share'
import { Start, useGate } from './Start'
import { togglePick } from './TaskRow'
import { PlanSheet, Today } from './Today'

const openQuick = () => {
  const r = route(), project = r.path === '/plan' ? r.q.get('project') : null
  // flushSync: con trỏ vào ô nhập ngay trong cú chạm thì iPhone mới bật bàn phím
  flushSync(() => sheet.set({ type: 'quick', preset: project ? { projectId: project } : undefined }))
}

function Side() {
  const { path, q } = useRoute(), s = session.use()!, projects = useProjects(), n = useInbox().length, items = navOf(useSettings()), here = moduleOf(path)
  const nav = (to: string, icon: ReactNode, label: string, on: boolean, badge?: number) => (
    <button className="nav relative flex-none" aria-current={on ? 'page' : undefined} aria-label={label} title={label} onClick={() => go(to)}>{icon}<span className="lbl flex-1">{label}</span>{!!badge && <span className="lbl text-xs">{badge}</span>}{!!badge && <span className="rail absolute right-1 top-1.5 size-2.5 rounded-full bg-pink" />}</button>)
  return (
    <nav className="side" aria-label={t('Điều hướng')}>
      <div className="brand mb-2 flex flex-none items-center gap-2.5 text-lg font-extrabold"><img src="/cow.svg" alt="" width="32" height="32" className="rounded-lg bg-brand" /><span className="lbl">Embo Daily</span></div>
      {hasServer && (!s.account || s.needLogin) && <div className="wide flex-none"><button className="nav login w-full" onClick={() => sheet.set({ type: 'auth' })}><LogIn size={20} />{t('Đăng nhập')}</button></div>}
      <button className="nav add flex-none" aria-label={t('Thêm việc')} title={t('Thêm việc')} onClick={openQuick}><Plus size={20} /><span className="lbl">{t('Thêm việc')}</span></button>
      <button className="nav flex-none" aria-label={t('Tìm…')} title={t('Tìm…')} onClick={() => sheet.set({ type: 'palette' })}><Search size={20} /><span className="lbl flex-1">{t('Tìm…')}</span><span className="lbl text-xs text-mut">⌘K</span></button>
      {items.map((m) => <Fragment key={m.id}>{nav(m.path, m.icon, t(m.label), here === m && !(m.id === 'plan' && q.get('project')), m.id === 'inbox' ? n : 0)}</Fragment>)}
      {nav('/more', <Ellipsis size={22} />, t('Mục khác'), path === '/more' || (!!here && !items.includes(here)))}
      <div className="wide">
        <div className="mt-3 grid border-t border-line pt-3">{projects.map((p) => <SideProject key={p.id} id={p.id} name={p.name} color={tint(p)} on={path === '/plan' && q.get('project') === p.id} />)}</div>
        <button className="nav w-full" onClick={() => sheet.set({ type: 'project', id: null })}><Plus size={20} />{t('Dự án mới')}</button>
      </div>
      <span className="flex-1" />
      <div className="wide mt-2">
        {nav('/trash', <Trash2 size={20} />, t('Thùng rác'), path === '/trash')}
        {nav('/settings', <Settings2 size={20} />, t('Cài đặt'), path === '/settings')}
        <div className="nav [&>span]:gap-3!"><SyncBadge /></div>
      </div>
    </nav>
  )
}
function SideProject({ id, name, color, on }: { id: string; name: string; color: string; on: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'proj:' + id, data: { project: id } })
  return (
    <div ref={setNodeRef} data-over={isOver} className="drop relative grid rounded-xl">
      <button aria-current={on ? 'page' : undefined} className="nav min-w-0 pr-10!" title={name} onClick={() => go('/plan?project=' + id)}><span className="grid size-5 flex-none place-items-center"><span className="size-3 rounded-full border border-edge" style={{ background: color }} /></span><span className="truncate">{name}</span></button>
      <ProjectMenu id={id} name={name} className="absolute! inset-y-0 right-0 h-auto! w-10!" />
    </div>
  )
}
function Tabs() {
  const { path } = useRoute(), n = useInbox().length, here = moduleOf(path)
  // Điện thoại có 3 chỗ quanh nút +; thiếu thì lấy thêm mục mặc định để nút + luôn ở giữa
  const nav = navOf(useSettings()), three = [...nav, ...MODULES.filter((m) => !nav.includes(m))].slice(0, 3)
  const tab = (to: string, icon: ReactNode, label: string, on: boolean, dot = false) => <button className="tab relative" aria-current={on ? 'page' : undefined} onClick={() => go(to)}>{icon}{label}{dot && <span className="absolute right-[calc(50%-18px)] top-1.5 size-2.5 rounded-full bg-rose"><span className="sr-only">{t('có việc chưa xếp ngày')}</span></span>}</button>
  const one = (m: (typeof MODULES)[number]) => <Fragment key={m.id}>{tab(m.path, m.icon, t(m.label), here === m, m.id === 'inbox' && n > 0)}</Fragment>
  return (
    <nav className="tabs" aria-label={t('Điều hướng')}>
      {three.slice(0, 2).map(one)}
      <button className="mx-auto -mt-5 grid size-15 place-items-center rounded-full border-4 border-bg bg-rose text-white" aria-label={t('Thêm việc')} onClick={openQuick}><Plus size={28} /></button>
      {three.slice(2).map(one)}
      {tab('/more', <Ellipsis size={22} />, t('Thêm'), !three.includes(here!), n > 0 && !three.some((m) => m.id === 'inbox'))}
    </nav>
  )
}

function BulkBar() {
  const sel = picked.use(), on = picking.use(), projects = useProjects(), now = useNow()
  if (!sel.size && !on) return null
  const ids = [...sel], off = unpick, S = 'min-h-11 max-w-36 flex-none rounded-full border border-line bg-card px-3 text-sm! font-semibold text-ink'
  return (
    <div data-bulk role="toolbar" aria-label={t('Sửa nhiều việc')} className="fixed inset-x-2 bottom-[calc(72px+var(--safe-b))] z-25 mx-auto flex max-w-3xl items-center gap-2 overflow-x-auto rounded-2xl bg-brand p-2 text-white shadow-lg md:bottom-4">
      <button className="icon" aria-label={t('Bỏ chọn')} onClick={off}><X size={20} /></button><b className="flex-none pr-2 text-sm">{ids.length ? t('{n} đã chọn', { n: ids.length }) : t('Chạm vào việc để chọn')}</b>
      {ids.length > 0 && <>
      <button className="btn danger flex-none px-3! text-sm!" onClick={() => { trash(ids); off() }}><Trash2 size={16} />{t('Xoá')}</button>
      <button className="btn flex-none px-3! text-sm!" onClick={() => { setDone(ids, true); off() }}><Check size={16} />{t('Xong')}</button>
      <button className="btn flex-none px-3! text-sm!" onClick={() => sheet.set({ type: 'reschedule', ids })}><CalendarDays size={16} />{t('Ngày')}</button>
      <select className={S} aria-label={t('Đổi dự án')} value="" onChange={(e) => { editTasks(ids, { projectId: e.target.value === '-' ? null : e.target.value }, t('Đã đổi dự án')); off() }}><option value="" disabled>{t('Dự án')}</option><option value="-">{t('Không có dự án')}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <select className={S} aria-label={t('Đổi trạng thái')} value="" onChange={(e) => { setStatus(ids, '', e.target.value as StatusKind); off() }}><option value="" disabled>{t('Trạng thái')}</option>{DEFAULT_STATUSES.map((s) => <option key={s.id} value={s.kind}>{t(s.name)}</option>)}</select>
      <select className={S} aria-label={t('Đổi ưu tiên')} value="" onChange={(e) => { editTasks(ids, { priority: +e.target.value as Priority }, t('Đã đổi ưu tiên')); off() }}><option value="" disabled>{t('Ưu tiên')}</option>{([1, 2, 3] as const).map((p) => <option key={p} value={p}>{t(PRIO[p])}</option>)}</select>
      <button className="btn flex-none px-3! text-sm!" onClick={() => { planFor(ids, now.day); off() }}>{t('Làm hôm nay')}</button>
      </>}
    </div>
  )
}

function Reschedule({ ids }: { ids: string[] }) {
  const { day } = useNow(), done = () => { sheet.set(null); unpick() }
  const opts: [string, string][] = [['Hôm nay', day], ['Ngày mai', addDays(day, 1)], ['Ngày kia', addDays(day, 2)], ['Cuối tuần', dow(day) >= 6 ? day : addDays(weekStart(day), 5)], ['Thứ Hai tới', addDays(weekStart(day), 7)], ['Tuần sau nữa', addDays(weekStart(day), 14)]]
  return (
    <Modal title={ids.length > 1 ? t('Dời {n} việc', { n: ids.length }) : t('Dời việc')}>
      <div className="grid grid-cols-2 gap-2">{opts.map(([l, d]) => <button key={l} className="btn justify-between!" onClick={() => { postpone(ids, d); done() }}>{t(l)}<span className="text-sm font-normal text-mut">{dm(d)}</span></button>)}</div>
      <label className="mt-3 grid gap-1 text-sm font-semibold">{t('Ngày khác')}<input type="date" className="field" min={day} onChange={(e) => { if (e.target.value && e.target.value >= day) { postpone(ids, e.target.value); done() } }} /></label>
      <button className="btn mt-3 w-full" onClick={() => { editTasks(ids, { planDate: null, planTime: null }); moveTo(ids, null); done() }}>{t('Bỏ ngày')}</button>
    </Modal>
  )
}

export const SHORTCUTS: [string, string][] = [['N', 'Việc mới'], ['J / K', 'Xuống / lên trong danh sách'], ['Enter', 'Mở chi tiết'], ['E', 'Sửa tên việc'], ['⌘↵ / Ctrl+Enter', 'Đánh dấu xong'], ['1 2 3', 'Ưu tiên Cao, Vừa, Thấp (0 để bỏ)'], ['T', 'Làm hôm nay'], ['D', 'Dời ngày'], ['X', 'Chọn / bỏ chọn'], ['Shift, ⌘ + nhấp', 'Chọn nhiều'], ['Delete', 'Xoá'], ['⌘Z / Ctrl+Z', 'Hoàn tác'], ['⌘K / Ctrl+K', 'Tìm và ra lệnh'], ['G rồi H, K, I, T, D, S', 'Hôm nay, Kế hoạch, Chưa xếp ngày, Thói quen, Dự án, Tài liệu'], ['G rồi Y, M, V, R, O', 'Ý tưởng, Mục tiêu, Thư viện, Review tuần, Thống kê'], ['Esc', 'Đóng, bỏ chọn'], ['?', 'Bảng này']]

function useKeys() {
  useEffect(() => {
    let g = 0
    const rows = () => [...document.querySelectorAll<HTMLElement>('main [data-task-id]')].filter((x) => x.offsetParent)
    const cur = () => (document.activeElement?.closest('[data-task-id]') as HTMLElement | null)?.dataset.taskId ?? route().q.get('task')
    const on = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), el = e.target as HTMLElement
      if (mod && k === 'k') { e.preventDefault(); return sheet.set((s) => (s?.type === 'palette' ? null : { type: 'palette' })) }
      if (sheet.get()) return
      const typing = el.matches?.('textarea, select, [contenteditable], input:not([type=checkbox])')
      const ids = picked.get().size ? [...picked.get()] : cur() ? [cur()!] : []
      if (mod && k === 'enter') { e.preventDefault(); if (ids.length) { setDone(ids, !store().get('task', ids[0])?.completedAt); unpick() } return }
      if (k === 'escape') { if (typing) el.blur(); else if (picked.get().size || picking.get()) unpick(); else if (route().q.get('task')) openTask(null); return }
      if (typing) return
      if (mod && k === 'z' && !e.shiftKey) { const x = toast.get(); if (x?.undo && !x.label) { e.preventDefault(); x.undo() } return }
      if (mod || e.altKey) return
      if (Date.now() - g < 1200) { g = 0; const to = ({ h: '/', k: '/plan', i: '/inbox', t: '/habits', d: '/projects', s: '/sheets', y: '/ideas', m: '/goals', v: '/library', r: '/review', o: '/stats' } as Record<string, string>)[k]; if (to) { e.preventDefault(); return go(to) } }
      const act: Record<string, () => void> = {
        g: () => { g = Date.now() }, n: openQuick, '?': () => sheet.set({ type: 'shortcuts' }),
        j: () => step(1), k: () => step(-1), arrowdown: () => step(1), arrowup: () => step(-1),
        e: () => { if (!ids[0]) return; openTask(ids[0]); setTimeout(() => { const i = document.querySelector<HTMLTextAreaElement>('.detail [data-field=title]'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length) }, 30) },
        x: () => ids[0] && togglePick(cur()!), t: () => planFor(ids, store().get('task', ids[0])?.planDate ? null : new Date().toLocaleDateString('sv')), d: () => sheet.set({ type: 'reschedule', ids }),
        delete: () => { trash(ids); unpick() }, backspace: () => { trash(ids); unpick() },
        ...Object.fromEntries([0, 1, 2, 3].map((p) => [String(p), () => editTasks(ids, { priority: (p || null) as Priority | null }, t('Đã đổi ưu tiên'))])),
      }
      const f = act[k]
      if (!f || (!ids.length && !['g', 'n', '?', 'j', 'k'].includes(k))) return
      if (k.startsWith('arrow') && !document.activeElement?.closest('main [data-task-id]')) return
      e.preventDefault(); f()
    }
    const step = (d: number) => {
      const r = rows(), c = cur(), i = r.findIndex((x) => x.dataset.taskId === c), n = r[i < 0 ? 0 : Math.max(0, Math.min(r.length - 1, i + d))]
      const b = n?.matches('[data-main]') ? n : n?.querySelector<HTMLElement>('[data-main]')
      b?.focus(); b?.scrollIntoView({ block: 'nearest' })
      if (n && route().q.get('task') && matchMedia('(min-width:1100px)').matches) openTask(n.dataset.taskId!)
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])
}

const collide: CollisionDetection = (a) => { const p = pointerWithin(a); return p.length ? p : a.pointerCoordinates ? [] : rectIntersection(a) }

export function App() {
  const { path, q } = useRoute(), cfg = useSettings(), sh = sheet.use(), tt = toast.use(), drag = dragging.use(), s = session.use()!, main = useRef<HTMLElement>(null), gate = useGate()
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 320, tolerance: 8 } }))
  useKeys(); useRemember()
  setLang(cfg.lang)
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)')
    const f = () => {
      const d = cfg.theme === 'dark' || (cfg.theme === 'auto' && m.matches), el = document.documentElement, c = colorOf(cfg.color)
      el.dataset.theme = d ? 'dark' : 'light'; el.dataset.color = c; ls.set('embo-daily:dark', d ? '1' : ''); ls.set('embo-daily:color', c)
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(el).getPropertyValue(backdropOf(cfg.backdrop) === 'tat' ? '--bg' : '--sky1').trim())
    }
    f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f)
  }, [cfg.theme, cfg.color, cfg.backdrop])
  useEffect(() => { document.documentElement.style.setProperty('--fz', String([1.15, 1.3].includes(cfg.fontSize) ? cfg.fontSize : 1)) }, [cfg.fontSize])
  useEffect(() => { scrollTo(0, 0); unpick() }, [path, q.get('project')])
  // Nút Chia sẻ của Android, Chrome, Edge mở app ở /share kèm nội dung
  useEffect(() => { if (path !== '/share') return; const s = readShare(q); go('/', true); sheet.set({ type: 'quick', preset: s }) }, [path])
  useEffect(() => { if (q.get('new')) { setQuery({ new: null }, true); sheet.set({ type: 'quick' }) } if (q.get('plan')) { setQuery({ plan: null }, true); sheet.set({ type: 'plan' }) } }, [q])

  const end = (e: DragEndEvent) => {
    const ids = dragging.get() ?? [], o = e.over?.data.current as any
    dragging.set(null)
    // Nhấn giữ rồi thả tại chỗ trên màn cảm ứng = chọn nhiều
    if (Math.abs(e.delta.x) < 8 && Math.abs(e.delta.y) < 8) { if (!(e.activatorEvent instanceof MouseEvent)) togglePick(e.active.data.current!.task); return }
    if (!o || !ids.length) return
    if (o.kind) setStatus(ids, '', o.kind)
    else if (o.status) setStatus(ids, o.status)
    else if (o.date) moveTo(ids, o.date)
    else if (o.slot) planFor(ids, new Date().toLocaleDateString('sv'), o.slot)
    else if (o.project) editTasks(ids, { projectId: o.project }, t('Đã đổi dự án'))
    unpick()
  }
  const Page = ({ '/': Today, '/plan': Plan, '/inbox': Inbox, '/habits': Habits, '/projects': Projects, '/sheets': Sheets, '/library': LibraryPage, '/ideas': Ideas, '/goals': Goals, '/review': Review, '/stats': Stats, '/view': View, '/more': More, '/trash': Trash, '/settings': Settings } as Record<string, () => ReactNode>)[path] ?? Today
  return (
    <DndContext sensors={sensors} collisionDetection={collide} autoScroll={{ threshold: { x: 0.12, y: 0.12 } }}
      onDragStart={(e) => { const id = e.active.data.current!.task as string, p = picked.get(); dragging.set(p.has(id) ? [...p] : [id]); navigator.vibrate?.(10) }} onDragCancel={() => dragging.set(null)} onDragEnd={end}>
      {path !== '/view' && <Sky value={cfg.backdrop} />}
      {gate ? <Start /> : <div className="shell" data-wide={path === '/view' || undefined} key={s.store.name + cfg.lang}>
        <Side />
        <main ref={main} className="page">
          {s.needLogin && <button className="mb-3 w-full rounded-xl bg-yellow px-4 py-3 text-sm font-semibold" onClick={() => sheet.set({ type: 'auth' })}>{t('Phiên đăng nhập đã hết. Dữ liệu vẫn an toàn trên máy; chạm để đăng nhập lại.')}</button>}
          <FocusBar />
          <Page />
          {path !== '/view' && <Hills value={cfg.backdrop} />}
        </main>
        <Detail />
        <Tabs />
      </div>}
      <BulkBar />
      <DragOverlay dropAnimation={null}>{drag && <div className="tcard max-w-60 rotate-2 shadow-xl"><b className="text-sm">{store().get('task', drag[0])?.title}</b>{drag.length > 1 && <span className="chip ml-2 bg-mint">+{drag.length - 1}</span>}</div>}</DragOverlay>
      {sh?.type === 'quick' && <QuickAdd preset={sh.preset} />}
      {sh?.type === 'palette' && <Palette />}
      {sh?.type === 'plan' && <PlanSheet />}
      {sh?.type === 'reschedule' && <Reschedule ids={sh.ids} />}
      {sh?.type === 'project' && <ProjectSheet id={sh.id} />}
      {sh?.type === 'habit' && <HabitSheet id={sh.id} />}
      {sh?.type === 'sheet' && <SheetForm id={sh.id} />}
      {sh?.type === 'media' && <MediaSheet key={sh.id} id={sh.id} preset={sh.preset} />}
      {sh?.type === 'idea' && <IdeaSheet id={sh.id} />}
      {sh?.type === 'goal' && <GoalSheet id={sh.id} year={sh.year} />}
      {sh?.type === 'nav' && <NavSheet />}
      {sh?.type === 'calendar' && <CalendarSheet />}
      {sh?.type === 'backup' && <BackupSheet />}
      {sh?.type === 'filter' && <FilterSheet query={sh.query} />}
      {sh?.type === 'delete' && <DeleteProjects ids={sh.ids} />}
      {sh?.type === 'auth' && <AuthSheet />}
      {sh?.type === 'import' && <ImportSheet />}
      {sh?.type === 'install' && <InstallSheet />}
      {sh?.type === 'privacy' && <PrivacySheet />}
      {sh?.type === 'shortcuts' && <Modal title={t('Phím tắt')}><ul className="grid gap-2">{SHORTCUTS.map(([k, l]) => <li key={k} className="flex items-center gap-3 text-sm"><span className="w-36 flex-none"><span className="kbd">{k}</span></span>{t(l)}</li>)}</ul></Modal>}
      {tt && <div role={tt.tone === 'error' ? 'alert' : 'status'} className="toast" popover="manual" ref={(e) => { try { e?.showPopover() } catch { /* Safari 16 không có popover */ } }}>
        {tt.tone !== 'error' && <CheckCheck size={18} className="flex-none" />}<span className="min-w-0 flex-1">{tt.text}</span>{tt.undo && <button className="min-h-11 px-2 font-bold underline" onClick={() => { const f = tt.undo!; toast.set(null); f() }}>{tt.label ?? t('Hoàn tác')}</button>}
        <button className="icon -mr-2" aria-label={t('Đóng')} onClick={() => toast.set(null)}><X size={18} /></button></div>}
    </DndContext>
  )
}
