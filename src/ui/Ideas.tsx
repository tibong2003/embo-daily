import { CheckSquare, FolderPlus, Lightbulb, Pencil, Pin, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ideaTo, remove, saveIdea, useLive } from '../data/actions'
import { addImage } from '../data/images'
import { store } from '../data/session'
import { COLORS, ideaDefaults, type Idea } from '../data/types'
import { t } from '../lib/i18n'
import { fold } from '../lib/text'
import { Empty, Modal } from './bits'
import { Photo, PickPhoto } from './Photo'
import { go, openTask, sheet } from './state'

/** "@nhãn" trong câu thành nhãn, giống Ghi nhanh */
const split = (s: string) => { const labels: string[] = []; const text = s.replace(/(^|\s)@([\p{L}\p{N}_-]+)/gu, (_, a, l) => { if (!labels.includes(l)) labels.push(l); return a }).replace(/[ \t]+$/gm, '').trim(); return { text, labels } }
const pasted = (e: React.ClipboardEvent) => [...e.clipboardData.files].find((f) => f.type.startsWith('image/'))

export function Ideas() {
  const all = useLive('idea'), [text, setText] = useState(''), [image, setImage] = useState<string | null>(null), [label, setLabel] = useState(''), [find, setFind] = useState('')
  const labels = useMemo(() => [...new Set(all.flatMap((x) => x.labels))].sort(), [all])
  const list = useMemo(() => { const w = fold(find).trim(); return all.filter((x) => (!label || x.labels.includes(label)) && (!w || fold(x.text + ' ' + x.labels.join(' ')).includes(w))).sort((a, b) => +b.pinned - +a.pinned || (a.createdAt < b.createdAt ? 1 : -1)) }, [all, label, find])
  const fresh = list.filter((x) => !x.done), used = list.filter((x) => x.done)
  const add = () => { const x = split(text); if (!x.text && !image) return; saveIdea(null, { ...x, image, color: COLORS[all.length % COLORS.length] }, t('Đã ghi ý tưởng')); setText(''); setImage(null) }
  const grid = 'columns-1 gap-3 min-[480px]:columns-2 xl:columns-3'
  return (
    <div>
      <h1 className="mb-3 text-2xl font-extrabold">{t('Ý tưởng')}</h1>
      <form className="card mb-4 grid gap-3 p-3" onSubmit={(e) => { e.preventDefault(); add() }}>
        <textarea rows={2} className="field" maxLength={20000} aria-label={t('Ý tưởng mới')} placeholder={t('Vừa nghĩ ra điều gì? Thêm @nhãn để gom lại')} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); add() } }} onPaste={async (e) => { const f = pasted(e); if (f) { e.preventDefault(); setImage(await addImage(f)) } }} />
        <div className="flex flex-wrap items-center justify-between gap-2"><PickPhoto value={image} set={setImage} label={t('Thêm ảnh')} /><button className="btn pri" disabled={!text.trim() && !image}>{t('Lưu ý tưởng')}</button></div>
      </form>
      {all.length > 5 && <input type="search" className="field mb-3 rounded-full!" aria-label={t('Tìm ý tưởng')} placeholder={t('Tìm ý tưởng')} value={find} onChange={(e) => setFind(e.target.value)} />}
      {labels.length > 0 && <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t('Lọc theo nhãn')}>{labels.map((l) => <button key={l} aria-pressed={label === l} className={'chip min-h-11 px-3 ' + (label === l ? 'bg-brand text-white' : 'bg-lavender')} onClick={() => setLabel(label === l ? '' : l)}>@{l}</button>)}</div>}
      {!list.length && <Empty icon={<Lightbulb />} title={all.length ? t('Không có ý tưởng nào khớp') : t('Chưa có ý tưởng nào')}>{!all.length && t('Ghi lại thật nhanh, sau này chạm một lần để biến thành việc hoặc dự án.')}</Empty>}
      <div className={grid}>{fresh.map((x) => <Card key={x.id} x={x} />)}</div>
      {used.length > 0 && <details className="mt-4"><summary className="flex min-h-11 cursor-pointer items-center font-bold text-mut">{t('Đã dùng ({n})', { n: used.length })}</summary><div className={grid}>{used.map((x) => <Card key={x.id} x={x} />)}</div></details>}
    </div>
  )
}
function Card({ x }: { x: Idea }) {
  const target = x.done && store().get(x.done.kind, x.done.id)
  return (
    <article className="mb-3 break-inside-avoid overflow-hidden rounded-2xl border border-line" style={{ background: `var(--${x.color})` }}>
      <Photo src={x.image} alt="" className="max-h-80 w-full" />
      <div className="flex items-start gap-1 pl-3 pt-1"><p className="min-w-0 flex-1 whitespace-pre-wrap py-2 wrap-anywhere">{x.text}</p>
        <button className="icon" aria-label={x.pinned ? t('Bỏ ghim') : t('Ghim')} aria-pressed={x.pinned} onClick={() => saveIdea(x.id, { pinned: !x.pinned })}><Pin size={18} fill={x.pinned ? 'currentColor' : 'none'} /></button></div>
      {x.labels.length > 0 && <p className="px-3 pb-1 text-sm font-semibold">{x.labels.map((l) => '@' + l).join(' ')}</p>}
      <div className="flex flex-wrap items-center px-1 pb-1">
        {x.done ? (target && !target.deletedAt ? <button className="flex min-h-11 items-center gap-1.5 px-2 text-sm font-bold underline" onClick={() => (x.done!.kind === 'task' ? openTask(x.done!.id) : go('/plan?project=' + x.done!.id))}>{x.done.kind === 'task' ? t('Mở việc') : t('Mở dự án')}</button> : <span className="px-2 text-sm">{t('Đã dùng')}</span>)
          : <><button className="flex min-h-11 items-center gap-1.5 px-2 text-sm font-bold" onClick={() => ideaTo('task', x)}><CheckSquare size={17} />{t('Thành việc')}</button><button className="flex min-h-11 items-center gap-1.5 px-2 text-sm font-bold" onClick={() => ideaTo('project', x)}><FolderPlus size={17} />{t('Thành dự án')}</button></>}
        <span className="flex-1" /><button className="icon" aria-label={t('Sửa ý tưởng')} onClick={() => sheet.set({ type: 'idea', id: x.id })}><Pencil size={18} /></button>
      </div>
    </article>
  )
}
export function IdeaSheet({ id }: { id: string | null }) {
  const old = store().get('idea', id), [f, setF] = useState<Omit<Idea, 'id'>>(() => old ?? ideaDefaults()), [label, setLabel] = useState('')
  const set = (p: Partial<Idea>) => setF((x) => ({ ...x, ...p }))
  const more = () => { const l = label.trim().replace(/^@/, '').replace(/\s+/g, '-'); return l && !f.labels.includes(l) ? [...f.labels, l] : f.labels }
  const save = () => { if (!f.text.trim() && !f.image) return; saveIdea(id, { text: f.text.trim(), image: f.image, color: f.color, labels: more() }, t('Đã lưu')); sheet.set(null) }
  return (
    <Modal title={id ? t('Sửa ý tưởng') : t('Ý tưởng mới')} focus="textarea">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save() }}>
        <textarea rows={6} className="field" maxLength={20000} aria-label={t('Nội dung')} value={f.text} onChange={(e) => set({ text: e.target.value })} onPaste={async (e) => { const i = pasted(e); if (i) { e.preventDefault(); const image = await addImage(i); if (image) set({ image }) } }} />
        <PickPhoto value={f.image} set={(image) => set({ image })} label={t('Thêm ảnh')} />
        <Colors value={f.color} set={(color) => set({ color })} />
        <div className="grid gap-2"><div className="flex flex-wrap gap-2 empty:hidden">{f.labels.map((l) => <button key={l} type="button" className="chip min-h-11 bg-lavender px-3" aria-label={t('Bỏ') + ' ' + l} onClick={() => set({ labels: f.labels.filter((x) => x !== l) })}>@{l}<X size={14} /></button>)}</div>
          <input className="field" value={label} aria-label={t('Thêm nhãn')} placeholder={t('Thêm nhãn')} maxLength={40} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && label.trim()) { e.preventDefault(); set({ labels: more() }); setLabel('') } }} /></div>
        <div className="flex gap-3">{id && <button type="button" className="btn danger" onClick={() => { remove('idea', id); sheet.set(null) }}>{t('Xoá')}</button>}<button className="btn pri flex-1">{t('Lưu')}</button></div>
      </form>
    </Modal>
  )
}
export const Colors = ({ value, set }: { value: string; set: (c: string) => void }) => <div className="flex gap-2" role="group" aria-label={t('Màu')}>{COLORS.map((c, i) => <button key={c} type="button" aria-label={t('Màu {n}', { n: i + 1 })} aria-pressed={value === c} className={'size-11 rounded-full border-2 ' + (value === c ? 'border-leaf' : 'border-line')} style={{ background: `var(--${c})` }} onClick={() => set(c)} />)}</div>
