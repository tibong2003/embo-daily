import { BarChart3, CalendarCheck2, CalendarDays, Files, Flame, Folder, Inbox, Library, Lightbulb, NotebookPen, Target } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Settings } from '../data/types'

export interface Module { id: string; path: string; label: string; icon: ReactNode }
/** Mọi mục của app. Thứ tự và mục nào nằm trên thanh điều hướng do người dùng chọn (settings.nav). */
export const MODULES: Module[] = [
  { id: 'today', path: '/', label: 'Hôm nay', icon: <CalendarCheck2 size={22} /> },
  { id: 'plan', path: '/plan', label: 'Kế hoạch', icon: <CalendarDays size={22} /> },
  { id: 'habits', path: '/habits', label: 'Thói quen', icon: <Flame size={22} /> },
  { id: 'inbox', path: '/inbox', label: 'Chưa xếp ngày', icon: <Inbox size={22} /> },
  { id: 'projects', path: '/projects', label: 'Dự án', icon: <Folder size={22} /> },
  { id: 'sheets', path: '/sheets', label: 'Tài liệu', icon: <Files size={22} /> },
  { id: 'ideas', path: '/ideas', label: 'Ý tưởng', icon: <Lightbulb size={22} /> },
  { id: 'goals', path: '/goals', label: 'Mục tiêu', icon: <Target size={22} /> },
  { id: 'library', path: '/library', label: 'Thư viện', icon: <Library size={22} /> },
  { id: 'review', path: '/review', label: 'Review tuần', icon: <NotebookPen size={22} /> },
  { id: 'stats', path: '/stats', label: 'Thống kê', icon: <BarChart3 size={22} /> },
]
export const NAV = ['today', 'plan', 'habits', 'inbox', 'projects', 'sheets']
const by = new Map(MODULES.map((m) => [m.id, m]))
/** Các mục đang nằm trên thanh. Hôm nay luôn có mặt. */
export function navOf(s: Settings): Module[] {
  const l = (Array.isArray(s.nav) ? s.nav : NAV).flatMap((id) => by.get(id) ?? [])
  const u = [...new Set(l)]
  return u.some((m) => m.id === 'today') ? u : [by.get('today')!, ...u]
}
export const moduleOf = (path: string) => (path === '/view' ? by.get('sheets') : MODULES.find((m) => m.path === path))
