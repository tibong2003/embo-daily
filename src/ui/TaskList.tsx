import { useState } from 'react'
import { useNow, useProjectMap } from '../data/actions'
import type { Task } from '../data/types'
import { t } from '../lib/i18n'
import { picked, useRoute } from './state'
import { TaskRow } from './TaskRow'

/** Danh sách có giới hạn hiển thị để vẫn mượt với hàng nghìn việc */
export function TaskList({ tasks, step = 60, scope }: { tasks: Task[]; step?: number; scope?: string }) {
  const [n, setN] = useState(step), pm = useProjectMap(), now = useNow(), sel = picked.use(), open = useRoute().q.get('task')
  return (
    <div className="grid gap-2">
      {tasks.slice(0, n).map((x) => <TaskRow key={x.id} scope={scope} task={x} project={pm.get(x.projectId ?? '')} day={now.day} time={now.time} isPicked={sel.has(x.id)} isOpen={open === x.id} />)}
      {tasks.length > n && <button className="btn" onClick={() => setN(n + step * 2)}>{t('Hiện thêm {n} việc', { n: Math.min(step * 2, tasks.length - n) })}</button>}
    </div>
  )
}
