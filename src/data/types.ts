export type Priority = 1 | 2 | 3
export type StatusKind = 'todo' | 'doing' | 'waiting' | 'done'
export interface Status { id: string; name: string; kind: StatusKind }
export type Repeat =
  | { freq: 'daily' }
  | { freq: 'weekly'; days: number[] }
  | { freq: 'monthly'; day: number }
  | { freq: 'after'; n: number }

export interface Task {
  id: string
  title: string
  projectId: string | null
  status: string
  priority: Priority | null
  startDate: string | null
  dueDate: string | null
  dueTime: string | null
  duration: number | null
  nextStep: string
  note: string
  link: string
  labels: string[]
  checklist: { id: string; t: string; done: boolean }[]
  /** Kế hoạch hôm nay: ngày người dùng CHỌN làm, tách khỏi hạn */
  planDate: string | null
  planTime: string | null
  remindBefore: number | null
  /** Thời điểm nhắc tuyệt đối (ISO UTC); máy chủ dựa vào trường này để đẩy thông báo */
  remindAt: string | null
  repeat: Repeat | null
  seriesId: string | null
  occ: number
  completedAt: string | null
  createdAt: string
  deletedAt: string | null
}
export interface Project {
  id: string
  name: string
  color: string
  icon: string
  client: string
  goal: string
  note: string
  dueDate: string | null
  statuses: Status[] | null
  archivedAt: string | null
  createdAt: string
  deletedAt: string | null
}
export type HabitFreq = { type: 'daily' } | { type: 'weekly'; n: number } | { type: 'days'; days: number[] }
export interface Habit {
  id: string
  name: string
  icon: string
  freq: HabitFreq
  target: number
  unit: string
  remindTime: string | null
  createdAt: string
  deletedAt: string | null
}
export interface HabitLog { id: string; habitId: string; date: string; count: number; skip: boolean; deletedAt: string | null }
/** Link trong mục "Tài liệu" (Google Sheets, Docs, …): chỉ lưu tên và link, không lưu nội dung */
export interface SheetDoc { id: string; name: string; url: string; projectId: string | null; pinned: boolean; openedAt: string | null; createdAt: string; deletedAt: string | null }
export interface Settings {
  id: 'settings'
  name: string
  lang: 'vi' | 'en'
  theme: 'auto' | 'light' | 'dark'
  capacity: number
  morning: string | null
  evening: string | null
  defaultRemind: number | null
  tz: string
}
export interface Kinds { task: Task; project: Project; habit: Habit; log: HabitLog; sheet: SheetDoc; settings: Settings }
export type Kind = keyof Kinds
export const KINDS: Kind[] = ['task', 'project', 'habit', 'log', 'sheet', 'settings']

export const DEFAULT_STATUSES: Status[] = [
  { id: 'todo', name: 'Chưa làm', kind: 'todo' },
  { id: 'doing', name: 'Đang làm', kind: 'doing' },
  { id: 'waiting', name: 'Chờ phản hồi', kind: 'waiting' },
  { id: 'done', name: 'Đã xong', kind: 'done' },
]
export const COLORS = ['yellow', 'pink', 'mint', 'sky', 'lavender', 'peach'] as const

export const taskDefaults = (): Omit<Task, 'id'> => ({
  title: '', projectId: null, status: 'todo', priority: null, startDate: null, dueDate: null, dueTime: null,
  duration: null, nextStep: '', note: '', link: '', labels: [], checklist: [], planDate: null, planTime: null,
  remindBefore: null, remindAt: null, repeat: null, seriesId: null, occ: 0, completedAt: null,
  createdAt: new Date().toISOString(), deletedAt: null,
})
export const settingsDefaults = (): Settings => ({
  id: 'settings', name: '', lang: 'vi', theme: 'auto', capacity: 360, morning: '07:30', evening: '21:00',
  defaultRemind: 30, tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
})
