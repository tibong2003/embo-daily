export interface Claim { user_id: string; key: string; kind: string; record_id: string | null; token: string; info: any; lang: string }
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

export function message(c: Claim) {
  const en = c.lang === 'en', i = c.info ?? {}
  const base = { kind: c.kind, tag: c.kind === 'task' ? 'task:' + c.record_id : c.key, recordId: c.record_id ?? undefined, token: c.token }
  if (c.kind === 'task') {
    const due = i.dueDate ? `${en ? 'Due' : 'Hạn'} ${[i.dueTime, dm(i.dueDate)].filter(Boolean).join(' · ')}` : ''
    const next = i.nextStep ? `${en ? 'Next' : 'Bước tiếp theo'}: ${i.nextStep}` : ''
    return {
      ...base, title: String(i.title || (en ? 'Task' : 'Việc cần làm')).slice(0, 120), body: [due, next].filter(Boolean).join('\n').slice(0, 300),
      url: '/?task=' + encodeURIComponent(c.record_id!),
      actions: [{ action: 'done', title: en ? 'Done' : 'Xong' }, { action: 'snooze10', title: en ? 'Snooze 10 min' : 'Hoãn 10 phút' }],
    }
  }
  if (c.kind === 'habit') return { ...base, title: `${i.icon ?? ''} ${i.title}`.trim(), body: en ? 'Time for your habit' : 'Đến giờ của thói quen này rồi', url: '/habits' }
  if (c.kind === 'review') return { ...base, title: en ? 'Weekly review' : 'Review tuần', body: en ? 'Five minutes to look back and pick 3 priorities for next week.' : 'Dành 5 phút nhìn lại và chọn 3 ưu tiên cho tuần tới.', url: '/review' }
  const late = +i.late || 0, today = +i.today || 0
  const parts = en ? [today && `${today} for today`, late && `${late} overdue`] : [today && `${today} việc hôm nay`, late && `${late} việc trễ`]
  const list = parts.filter(Boolean).join(', ')
  if (c.kind === 'morning') return { ...base, title: en ? 'Good morning' : 'Chào buổi sáng', body: list || (en ? 'Nothing due today. Pick 3 things to do.' : 'Hôm nay chưa có việc đến hạn. Chọn 3 việc muốn làm nhé.'), url: '/?plan=1' }
  return { ...base, title: en ? 'Wrap up the day' : 'Khép lại ngày hôm nay', body: list ? (en ? `Left: ${list}. Move them to tomorrow?` : `Còn ${list}. Dời sang ngày mai nhé?`) : (en ? 'All done. Rest well!' : 'Xong hết rồi. Nghỉ ngơi thôi!'), url: '/' }
}
