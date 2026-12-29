import type { Backdrop, ColorTheme } from '../lib/look'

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
  /** Tổng số phút đã tập trung (Pomodoro) */
  focus?: number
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
  goalId?: string | null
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
  goalId?: string | null
  createdAt: string
  deletedAt: string | null
}
export interface HabitLog { id: string; habitId: string; date: string; count: number; skip: boolean; deletedAt: string | null }
/** Link trong mục "Tài liệu" (Google Sheets, Docs, …): chỉ lưu tên và link, không lưu nội dung */
export interface SheetDoc { id: string; name: string; url: string; projectId: string | null; pinned: boolean; openedAt: string | null; createdAt: string; deletedAt: string | null }
export type MediaType = 'book' | 'movie' | 'series' | 'podcast'
export type MediaState = 'want' | 'doing' | 'done'
export interface Media {
  id: string; type: MediaType; title: string; creator: string; state: MediaState
  /** Trang với sách, tập với series và podcast */
  progress: number; total: number | null
  rating: number | null; note: string; quotes: { id: string; t: string }[]
  /** Link https tới ảnh bìa, hoặc mã ảnh trong bảng images */
  cover: string | null
  year: string; link: string; goalId: string | null; finishedAt: string | null; createdAt: string; deletedAt: string | null
}
export interface Idea { id: string; text: string; image: string | null; labels: string[]; color: string; pinned: boolean; done: { kind: 'task' | 'project'; id: string } | null; createdAt: string; deletedAt: string | null }
export interface Goal { id: string; title: string; why: string; year: number; image: string | null; color: string; percent: number; doneAt: string | null; createdAt: string; deletedAt: string | null }
/** Mã là ngày thứ Hai của tuần, nên hai máy viết cùng tuần sẽ gộp lại */
export interface Review { id: string; good: string; hard: string; learn: string; top: { id: string; t: string; task: string | null }[]; stats: { done: number; all: number; onTime: number | null; habits: number | null } | null; summary: string; finishedAt: string | null; createdAt: string; deletedAt: string | null }
export interface Settings {
  id: 'settings'
  name: string
  lang: 'vi' | 'en'
  theme: 'auto' | 'light' | 'dark'
  color: ColorTheme
  /** Hình nền động */
  backdrop: Backdrop
  capacity: number
  morning: string | null
  evening: string | null
  defaultRemind: number | null
  tz: string
  /** Các mục trên thanh điều hướng, theo thứ tự. null: mặc định */
  nav: string[] | null
  /** Giờ nhắc review vào Chủ nhật; null: không nhắc, không hiện thẻ ở Hôm nay */
  reviewAt: string | null
  /** Hệ số cỡ chữ: 1, 1.15 hoặc 1.3 */
  fontSize: number
  quote: 'auto' | 'own' | 'off'
  quoteText: string
  /** Người dùng đã tự bật trợ lý AI */
  ai: boolean
  focusMin: number
  breakMin: number
  /** Bộ lọc đã lưu của trang Kế hoạch */
  filters: { id: string; name: string; query: string }[]
  /** Chỗ mở gần nhất, để thiết bị khác mở tiếp */
  last: { path: string; title: string; at: string; device: string; name: string } | null
}
export interface Kinds { task: Task; project: Project; habit: Habit; log: HabitLog; sheet: SheetDoc; media: Media; idea: Idea; goal: Goal; review: Review; settings: Settings }
export type Kind = keyof Kinds
export const KINDS: Kind[] = ['task', 'project', 'habit', 'log', 'sheet', 'media', 'idea', 'goal', 'review', 'settings']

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
  id: 'settings', name: '', lang: 'vi', theme: 'auto', color: 'tuyet', backdrop: 'auto', capacity: 360, morning: '07:30', evening: '21:00',
  defaultRemind: 30, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, nav: null, reviewAt: '19:00',
  fontSize: 1, quote: 'auto', quoteText: '', ai: false, focusMin: 25, breakMin: 5, filters: [], last: null,
})

export const mediaDefaults = (): Omit<Media, 'id'> => ({ type: 'book', title: '', creator: '', state: 'want', progress: 0, total: null, rating: null, note: '', quotes: [], cover: null, year: '', link: '', goalId: null, finishedAt: null, createdAt: new Date().toISOString(), deletedAt: null })
export const ideaDefaults = (): Omit<Idea, 'id'> => ({ text: '', image: null, labels: [], color: 'yellow', pinned: false, done: null, createdAt: new Date().toISOString(), deletedAt: null })
export const goalDefaults = (): Omit<Goal, 'id'> => ({ title: '', why: '', year: new Date().getFullYear(), image: null, color: 'mint', percent: 0, doneAt: null, createdAt: new Date().toISOString(), deletedAt: null })
export const reviewDefaults = (): Omit<Review, 'id'> => ({ good: '', hard: '', learn: '', top: [], stats: null, summary: '', finishedAt: null, createdAt: new Date().toISOString(), deletedAt: null })
