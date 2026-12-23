import { useMemo, useSyncExternalStore } from 'react'
import { addDays, dm, instant, nowTime, toDay, today } from '../lib/dates'
import { isSkip, logId } from '../lib/habits'
import { t } from '../lib/i18n'
import type { Parsed } from '../lib/parse'
import { nextId, nextOccurrence, remindInstant, statusesOf, statusOf } from '../lib/tasks'
import { sameFile } from '../lib/sheets'
import { fold, slug } from '../lib/text'
import { atom, say } from '../ui/state'
import { session, store } from './session'
import type { Change, Snapshot } from './store'
import { COLORS, goalDefaults, ideaDefaults, mediaDefaults, reviewDefaults, settingsDefaults, taskDefaults, type Goal, type Habit, type Idea, type Kind, type Kinds, type Media, type Project, type Review, type Settings, type SheetDoc, type StatusKind, type Task } from './types'

export const uid = () => crypto.randomUUID()
export const localDay = (iso: string) => toDay(new Date(iso))

// --- Đọc
export function useAll<K extends Kind>(kind: K): Kinds[K][] {
  const s = session.use()!.store
  return useSyncExternalStore(s.subscribe, () => s.all(kind))
}
export function useLive<K extends Kind>(kind: K): Kinds[K][] {
  const a = useAll(kind)
  return useMemo(() => a.filter((x: any) => !x.deletedAt), [a])
}
export const useTasks = () => useLive('task')
export function useProjects(withArchived = false) {
  const a = useLive('project')
  return useMemo(() => a.filter((p) => withArchived || !p.archivedAt).sort((x, y) => (x.createdAt < y.createdAt ? -1 : 1)), [a, withArchived])
}
export function useProjectMap() { const a = useAll('project'); return useMemo(() => new Map(a.map((p) => [p.id, p])), [a]) }
export const settings = (): Settings => ({ ...settingsDefaults(), ...store().get('settings', 'settings') })
export function useSettings(): Settings { const a = useAll('settings'); return useMemo(() => ({ ...settingsDefaults(), ...a[0] }), [a]) }
export const saveSettings = (patch: Partial<Settings>) => {
  // Lần lưu đầu ghi đủ mọi trường để máy chủ biết giờ tóm tắt và múi giờ
  store().mutate([{ kind: 'settings', id: 'settings', patch: store().get('settings', 'settings') ? patch : { ...settingsDefaults(), ...patch } }])
}
const clock = atom({ day: today(), time: nowTime() })
setInterval(() => { const n = { day: today(), time: nowTime() }, o = clock.get(); if (n.day !== o.day || n.time !== o.time) clock.set(n) }, 5000)
export const useNow = () => clock.use()

const project = (id: string | null) => store().get('project', id)
const run = (changes: Change[], text?: string) => {
  const snap = store().mutate(changes)
  if (text && snap.length) offerUndo(text, snap)
  return snap
}
export const offerUndo = (text: string, snap: Snapshot[]) => say(text, () => { store().revert(snap); toast0() })
const toast0 = () => say(t('Đã hoàn tác'))

// --- Việc
const idOf = (tk: Task, kind: StatusKind) => (statusesOf(project(tk.projectId)).find((s) => s.kind === kind) ?? { id: 'todo' }).id
/** Chuẩn hoá các trường phụ thuộc nhau: đổi hạn thì giờ nhắc đi theo. */
function withRemind(tk: Task, patch: Partial<Task>): Partial<Task> {
  const n = { ...tk, ...patch }
  if (!('dueDate' in patch || 'dueTime' in patch || 'remindBefore' in patch) || 'remindAt' in patch) return patch
  if (!n.dueDate && !('dueTime' in patch)) { patch = { ...patch, dueTime: null }; n.dueTime = null }
  if (n.remindBefore !== null) return { ...patch, remindAt: remindInstant(n) }
  if (tk.remindAt && tk.dueDate && n.dueDate && n.dueDate !== tk.dueDate) { // giờ nhắc cố định dời theo số ngày
    const at = new Date(tk.remindAt)
    return { ...patch, remindAt: instant(addDays(toDay(at), Math.round((Date.parse(n.dueDate) - Date.parse(tk.dueDate)) / 864e5)), nowTime(at)) }
  }
  return patch
}
export function editTasks(ids: string[], patch: Partial<Task>, text?: string) {
  return run(ids.flatMap((id) => {
    const tk = store().get('task', id)
    if (!tk) return []
    let p = withRemind(tk, patch)
    if (patch.projectId !== undefined && patch.projectId !== tk.projectId) {
      const st = statusOf(tk, project(tk.projectId)), list = statusesOf(project(patch.projectId))
      if (!list.some((s) => s.id === tk.status)) p = { ...p, status: (list.find((s) => s.kind === st.kind) ?? list[0]).id }
    }
    return [{ kind: 'task', id, patch: p } as Change]
  }), text)
}
export const many = (n: number, one: string, more: string) => (n === 1 ? t(one) : t(more, { n }))

export function setDone(ids: string[], done: boolean) {
  const out: Change[] = []
  let next: string | null = null
  for (const id of ids) {
    const tk = store().get('task', id)
    if (!tk || !!tk.completedAt === done) continue
    if (done) {
      out.push({ kind: 'task', id, patch: { completedAt: new Date().toISOString(), status: idOf(tk, 'done') } })
      const n = nextOccurrence(tk, today())
      if (n) { out.push({ kind: 'task', id: n.id, patch: n }); next = n.dueDate }
    } else {
      out.push({ kind: 'task', id, patch: { completedAt: null, status: idOf(tk, 'todo') } })
      const n = tk.repeat && store().get('task', nextId(tk))
      if (n && !n.completedAt) out.push({ kind: 'task', id: n.id, patch: { deletedAt: new Date().toISOString() } })
    }
  }
  const text = done ? many(ids.length, 'Đã xong', 'Đã xong {n} việc') + (next && ids.length === 1 ? '. ' + t('Lần sau: {d}', { d: dm(next) }) : '') : t('Đã mở lại việc')
  run(out, text)
}
export function setStatus(ids: string[], statusId: string, byKind?: StatusKind) {
  const doneIds: string[] = [], rest: Change[] = []
  for (const id of ids) {
    const tk = store().get('task', id)
    if (!tk) continue
    const st = byKind ? statusesOf(project(tk.projectId)).find((s) => s.kind === byKind) : statusesOf(project(tk.projectId)).find((s) => s.id === statusId)
    if (!st) continue
    if (st.kind === 'done' && !tk.completedAt) doneIds.push(id)
    else if (tk.status !== st.id || (tk.completedAt && st.kind !== 'done')) rest.push({ kind: 'task', id, patch: { status: st.id, completedAt: st.kind === 'done' ? tk.completedAt : null } })
  }
  if (rest.length) run(rest, t('Đã đổi trạng thái'))
  if (doneIds.length) setDone(doneIds, true)
}
export const moveTo = (ids: string[], day: string | null, time?: string | null) =>
  editTasks(ids, { dueDate: day, ...(time !== undefined ? { dueTime: time } : {}) },
    day ? many(ids.length, 'Đã dời sang ', 'Đã dời {n} việc sang ') + dm(day) : t('Đã bỏ ngày'))
/** Dời khỏi hôm nay: cả hạn lẫn kế hoạch đều sang ngày mới */
export const postpone = (ids: string[], day: string) => {
  run(ids.flatMap((id) => {
    const tk = store().get('task', id)
    if (!tk) return []
    const p: Partial<Task> = { planDate: tk.planDate || !tk.dueDate ? day : null, planTime: null }
    if (tk.dueDate || !tk.planDate) p.dueDate = tk.dueDate && tk.dueDate > day ? tk.dueDate : day
    return [{ kind: 'task', id, patch: withRemind(tk, p) } as Change]
  }), many(ids.length, 'Đã dời sang ', 'Đã dời {n} việc sang ') + dm(day))
}
export const planFor = (ids: string[], day: string | null, time: string | null = null) =>
  editTasks(ids, { planDate: day, planTime: time }, day ? (time ? t('Đã xếp vào lịch lúc {h}', { h: time }) : t('Đã thêm vào Kế hoạch hôm nay')) : t('Đã bỏ khỏi Kế hoạch hôm nay'))
export const trash = (ids: string[]) => run(ids.map((id) => ({ kind: 'task', id, patch: { deletedAt: new Date().toISOString() } }) as Change), many(ids.length, 'Đã xoá. Việc nằm trong Thùng rác 30 ngày', 'Đã xoá {n} việc'))
export const snooze = (id: string, at: string) => editTasks([id], { remindAt: at }, t('Sẽ nhắc lại lúc {h}', { h: nowTime(new Date(at)) }))
export function start(id: string) {
  const tk = store().get('task', id)
  if (tk) editTasks([id], { status: idOf(tk, 'doing'), planDate: today() }, t('Bắt đầu thôi! Đã chuyển sang Đang làm'))
}

export function findProject(q: string): Project | undefined {
  const s = slug(q), all = store().all('project').filter((p) => !p.deletedAt && !p.archivedAt)
  return all.find((p) => slug(p.name) === s) ?? all.find((p) => slug(p.name).startsWith(s)) ?? all.find((p) => fold(p.name).split(/[^a-z0-9]+/).some((w) => w.startsWith(s)) || slug(p.name).includes(s))
}
export function newProject(p: Partial<Project> & { name: string }): Change & { kind: 'project' } {
  const n = store().all('project').length
  return { kind: 'project', id: uid(), patch: { color: COLORS[n % COLORS.length], icon: '', client: '', goal: '', note: '', dueDate: null, statuses: null, archivedAt: null, createdAt: new Date().toISOString(), deletedAt: null, ...p } }
}
export function fromParsed(p: Parsed, extra: Partial<Task> = {}): Partial<Task> {
  const tk: Partial<Task> = {
    title: p.title, dueDate: p.dueDate, dueTime: p.dueTime, priority: p.priority, labels: p.labels, duration: p.duration,
    repeat: p.repeat, link: p.link ?? '', remindBefore: p.remindBefore, ...extra,
  }
  if (p.remindTime && tk.dueDate) tk.remindAt = instant(tk.dueDate, p.remindTime)
  else {
    if (tk.remindBefore == null && tk.dueDate && tk.dueTime) tk.remindBefore = settings().defaultRemind
    tk.remindAt = remindInstant({ dueDate: tk.dueDate ?? null, dueTime: tk.dueTime ?? null, remindBefore: tk.remindBefore ?? null })
  }
  return tk
}
export function addTask(patch: Partial<Task>, projectName?: string | null) {
  const id = uid(), ch: Change[] = []
  let projectId = patch.projectId ?? null
  if (projectName) {
    const f = findProject(projectName)
    if (f) projectId = f.id
    else { const c = newProject({ name: projectName }); ch.push(c); projectId = c.id }
  }
  ch.push({ kind: 'task', id, patch: { ...taskDefaults(), ...patch, projectId } })
  const where = patch.dueDate ? t('Đã thêm, hạn {d}', { d: dm(patch.dueDate) }) : patch.planDate ? t('Đã thêm vào Kế hoạch hôm nay') : t('Đã thêm vào mục Chưa xếp ngày')
  run(ch, where)
  return id
}

// --- Thói quen
export function bumpHabit(h: Habit, day: string, by?: number) {
  const id = logId(h.id, day), cur = store().get('log', id), c = cur && !cur.deletedAt ? cur.count : 0
  const count = by !== undefined ? Math.max(0, c + by) : c >= h.target ? 0 : c + 1
  store().mutate([{ kind: 'log', id, patch: { habitId: h.id, date: day, count, skip: false, deletedAt: null } }])
}
export function skipHabit(h: Habit, day: string) {
  const id = logId(h.id, day), logs = new Map(store().all('log').map((l) => [l.id, l]))
  run([{ kind: 'log', id, patch: { habitId: h.id, date: day, count: logs.get(id)?.count ?? 0, skip: !isSkip(h, logs, day), deletedAt: null } }], t('Đã đổi ngày nghỉ có phép'))
}
export const saveHabit = (id: string | null, p: Partial<Habit>) => store().mutate([{ kind: 'habit', id: id ?? uid(), patch: id ? p : { createdAt: new Date().toISOString(), deletedAt: null, ...p } }])
/** Loại nằm được trong Thùng rác */
export type Trashable = 'task' | 'project' | 'habit' | 'sheet' | 'media' | 'idea' | 'goal'
export const TRASHABLE: Trashable[] = ['task', 'project', 'habit', 'sheet', 'media', 'idea', 'goal']
export const remove = (kind: Trashable, id: string) => run([{ kind, id, patch: { deletedAt: new Date().toISOString() } } as Change], t('Đã xoá'))
/** Xoá dự án; việc bên trong đi cùng hoặc ở lại tuỳ người dùng. Một lần Hoàn tác trả lại tất cả. */
export function removeProjects(ids: string[], tasks: boolean) {
  const at = new Date().toISOString(), set = new Set(ids), inside = tasks ? store().all('task').filter((x) => !x.deletedAt && set.has(x.projectId ?? '')) : []
  run([...ids.map((id) => ({ kind: 'project', id, patch: { deletedAt: at } }) as Change), ...inside.map((x) => ({ kind: 'task', id: x.id, patch: { deletedAt: at } }) as Change)],
    inside.length ? t('Đã xoá {a} dự án và {b} việc', { a: ids.length, b: inside.length }) : t('Đã xoá {n} dự án', { n: ids.length }))
}
export const saveProject = (id: string, p: Partial<Project>, text?: string) => run([{ kind: 'project', id, patch: p }], text)

// --- Tài liệu
export function addSheets(list: { name: string; url: string }[], projectId: string | null = null) {
  const have = store().all('sheet').filter((s) => !s.deletedAt), fresh = list.filter((x, i) => !have.some((s) => sameFile(s.url, x.url)) && list.findIndex((y) => sameFile(y.url, x.url)) === i)
  if (!fresh.length) return say(t('Tài liệu này đã có trong danh sách'))
  const now = new Date().toISOString()
  run(fresh.map((x) => ({ kind: 'sheet', id: uid(), patch: { name: x.name.slice(0, 200), url: x.url, projectId, pinned: false, openedAt: null, createdAt: now, deletedAt: null } }) as Change), t('Đã thêm {n} tài liệu', { n: fresh.length }))
}
export const saveSheet = (id: string, p: Partial<SheetDoc>, text?: string) => run([{ kind: 'sheet', id, patch: p }], text)
export const opened = (id: string) => { store().mutate([{ kind: 'sheet', id, patch: { openedAt: new Date().toISOString() } }]) }

// --- Thư viện, ý tưởng, mục tiêu
export function saveMedia(id: string | null, p: Partial<Media>, text?: string) {
  const old = store().get('media', id), n = { ...mediaDefaults(), ...old, ...p }
  if (p.state === 'done' && old?.state !== 'done') { p = { ...p, finishedAt: new Date().toISOString(), ...(n.total ? { progress: n.total } : {}) } }
  else if (p.state && p.state !== 'done') p = { ...p, finishedAt: null }
  const nid = id ?? uid()
  run([{ kind: 'media', id: nid, patch: id ? p : { ...mediaDefaults(), ...p } }], text)
  return nid
}
/** Cộng trang/tập. Đủ số thì tự chuyển sang Xong, còn Muốn thì chuyển sang Đang. */
export function bumpMedia(m: Media, by: number) {
  const progress = Math.max(0, Math.min(m.total ?? 99999, m.progress + by))
  if (m.total && progress >= m.total && m.state !== 'done') return saveMedia(m.id, { progress, state: 'done' }, t('Đã xong: {n}', { n: m.title }))
  return saveMedia(m.id, { progress, ...(m.state === 'want' && progress > 0 ? { state: 'doing' as const } : m.state === 'done' && m.total && progress < m.total ? { state: 'doing' as const } : {}) })
}
export const saveIdea = (id: string | null, p: Partial<Idea>, text?: string) => run([{ kind: 'idea', id: id ?? uid(), patch: id ? p : { ...ideaDefaults(), ...p } }], text)
/** Dòng đầu thành tên, phần còn lại thành ghi chú */
export function ideaTo(kind: 'task' | 'project', x: Idea) {
  const [head, ...rest] = x.text.trim().split('\n'), title = head.trim() || t('Ý tưởng'), note = rest.join('\n').trim()
  const c: Change = kind === 'task' ? { kind, id: uid(), patch: { ...taskDefaults(), title: title.slice(0, 2000), note, labels: x.labels } } : newProject({ name: title.slice(0, 120), note, color: x.color })
  run([c, { kind: 'idea', id: x.id, patch: { done: { kind, id: c.id } } }], kind === 'task' ? t('Đã tạo việc từ ý tưởng') : t('Đã tạo dự án từ ý tưởng'))
  return c.id
}
export function saveGoal(id: string | null, p: Partial<Goal>, links?: Set<string>, text?: string) {
  const gid = id ?? uid(), ch: Change[] = [{ kind: 'goal', id: gid, patch: id ? p : { ...goalDefaults(), ...p } }]
  if (links) for (const kind of ['project', 'habit', 'media'] as const) for (const x of store().all(kind)) {
    if (x.deletedAt) continue
    const on = links.has(x.id)
    if (on !== (x.goalId === gid)) ch.push({ kind, id: x.id, patch: { goalId: on ? gid : null } } as Change)
  }
  run(ch, text)
  return gid
}

// --- Review tuần: mã là ngày thứ Hai
export const saveReview = (week: string, p: Partial<Review>) => store().mutate([{ kind: 'review', id: week, patch: store().get('review', week)?.deletedAt === null ? p : { ...reviewDefaults(), ...p } }])
/** Khép review: chốt số liệu và biến các ưu tiên thành việc của ngày đầu tuần tới */
export function finishReview(week: string, stats: Review['stats'], day: string) {
  const old = store().get('review', week), ch: Change[] = []
  const top = (old?.top ?? []).filter((x) => x.t.trim()).map((x) => {
    if (x.task && store().get('task', x.task)) return x
    const id = uid()
    ch.push({ kind: 'task', id, patch: { ...taskDefaults(), title: x.t.trim(), priority: 1, planDate: day } })
    return { ...x, id: x.id, task: id }
  })
  run([...ch, { kind: 'review', id: week, patch: { ...(old ? {} : reviewDefaults()), stats, top, finishedAt: new Date().toISOString() } }], ch.length ? t('Đã lưu review và tạo {n} việc ưu tiên', { n: ch.length }) : t('Đã lưu review'))
}

/** Việc lặp được đánh dấu xong từ thông báo: máy chủ không sinh lần sau, app sinh bù khi mở. */
export function healRepeats() {
  const out: Change[] = []
  for (const tk of store().all('task')) if (tk.repeat && tk.completedAt && !tk.deletedAt && !store().get('task', nextId(tk))) {
    const n = nextOccurrence(tk, localDay(tk.completedAt))
    if (n) out.push({ kind: 'task', id: n.id, patch: n })
  }
  store().mutate(out)
}
export function purgeOld() {
  if (session.get()!.account) return
  const lim = new Date(Date.now() - 30 * 864e5).toISOString()
  const ids = TRASHABLE.flatMap((kind) => (store().all(kind) as { id: string; deletedAt: string | null }[]).filter((x) => x.deletedAt && x.deletedAt < lim).map((x) => ({ kind, id: x.id })))
  if (ids.length) store().drop(ids)
}
export function purge(items: { kind: Kind; id: string }[]) {
  if (session.get()!.account) store().mutate(items.map((x) => ({ ...x, patch: { purge: true } }) as unknown as Change))
  store().drop(session.get()!.account ? [] : items)
}
export const restore = (kind: Trashable, id: string) => run([{ kind, id, patch: { deletedAt: null } } as Change], t('Đã khôi phục'))

export function seedSample() {
  const d = today(), a = newProject({ name: 'Coffee | Social', color: 'yellow', client: 'Coffee' }), b = newProject({ name: 'Skincare | Tết 2027', color: 'pink', client: 'Skincare' }), c = newProject({ name: 'Homestay | Blog', color: 'sky', client: 'Homestay' })
  const T = (title: string, p: Partial<Task>): Change => { const x = { ...taskDefaults(), title, ...p }; return { kind: 'task', id: uid(), patch: { ...x, remindAt: remindInstant(x) } } }
  const H = (name: string, icon: string, p: Partial<Habit>): Change => ({ kind: 'habit', id: uid(), patch: { name, icon, freq: { type: 'daily' }, target: 1, unit: '', remindTime: null, createdAt: new Date().toISOString(), deletedAt: null, ...p } })
  run([a, b, c,
    T('Gửi brief chụp ảnh menu', { projectId: a.id, priority: 1, dueDate: d, duration: 25, nextStep: 'Nhắn Tú xác nhận lịch chụp', planDate: d, planTime: '09:00' }),
    T('Viết caption 3 post tuần này', { projectId: a.id, status: 'doing', dueDate: addDays(d, -1), duration: 60 }),
    T('Chốt key message chiến dịch Tết', { projectId: b.id, priority: 1, dueDate: d, dueTime: '14:00', duration: 45, checklist: ['Đọc brief khách', 'Viết 3 câu chủ đề', 'Gửi khách duyệt'].map((x, i) => ({ id: uid(), t: x, done: !i })) }),
    T('Viết bài SEO homestay Đà Lạt', { projectId: c.id, priority: 2, dueDate: addDays(d, 2), duration: 90 }),
    T('Chờ khách duyệt concept reels', { projectId: a.id, status: 'waiting', dueDate: addDays(d, 1) }),
    T('Danh sách 20 KOC', { projectId: b.id, dueDate: addDays(d, 3), priority: 3 }),
    T('Tìm quà sinh nhật mẹ', {}),
    H('Uống nước', '💧', { target: 8, unit: 'cốc' }), H('Đọc sách 20 phút', '📖', {}), H('Chạy bộ', '🏃', { freq: { type: 'weekly', n: 3 } }),
  ], t('Đã thêm dữ liệu mẫu'))
}
