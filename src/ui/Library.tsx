import { BookOpen, Clapperboard, ExternalLink, LibraryBig, Mic, Minus, Plus, Search, Star, Tv, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { bumpMedia, remove, saveMedia, uid, useLive } from '../data/actions'
import { store } from '../data/session'
import { mediaDefaults, type Media, type MediaState, type MediaType } from '../data/types'
import { findCovers, type Found } from '../lib/covers'
import { t } from '../lib/i18n'
import { fold, safeUrl } from '../lib/text'
import { Empty, Modal, Seg } from './bits'
import { GoalPick } from './Goals'
import { Photo, PickPhoto } from './Photo'
import { route, setQuery, sheet, useRoute } from './state'

export const TYPES: Record<MediaType, { name: string; icon: typeof BookOpen; unit: string; step: number; by: string }> = {
  book: { name: 'Sách', icon: BookOpen, unit: 'trang', step: 10, by: 'Tác giả' },
  movie: { name: 'Phim', icon: Clapperboard, unit: '', step: 1, by: 'Đạo diễn' },
  series: { name: 'Series', icon: Tv, unit: 'tập', step: 1, by: 'Kênh' },
  podcast: { name: 'Podcast', icon: Mic, unit: 'tập', step: 1, by: 'Người dẫn' },
}
const STATES: [MediaState, string][] = [['doing', 'Đang'], ['want', 'Muốn'], ['done', 'Xong']]
const Stars = ({ n }: { n: number }) => <span className="inline-flex text-leaf" role="img" aria-label={t('{n} trên 5 sao', { n })}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={14} fill={i <= n ? 'currentColor' : 'none'} />)}</span>
const None = ({ type, big }: { type: MediaType; big?: boolean }) => { const I = TYPES[type].icon; return <span className={'grid flex-none place-items-center rounded-lg bg-soft text-leaf ' + (big ? 'h-28 w-20' : 'h-24 w-16')}><I size={26} /></span> }

export function LibraryPage() {
  const all = useLive('media'), { q } = useRoute(), type = (q.get('type') ?? '') as MediaType | '', [find, setFind] = useState('')
  const state = (q.get('state') ?? (all.some((m) => m.state === 'doing') || !all.length ? 'doing' : all.some((m) => m.state === 'want') ? 'want' : 'done')) as MediaState
  const count = (s: MediaState) => all.filter((m) => m.state === s && (!type || m.type === type)).length
  const list = useMemo(() => { const w = fold(find).trim(); return all.filter((m) => (w ? fold([m.title, m.creator, m.note, ...m.quotes.map((x) => x.t)].join(' ')).includes(w) : m.state === state) && (!type || m.type === type)).sort((a, b) => ((a.finishedAt ?? a.createdAt) < (b.finishedAt ?? b.createdAt) ? 1 : -1)) }, [all, type, state, find])
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2"><h1 className="text-2xl font-extrabold">{t('Thư viện')}</h1><button className="btn" onClick={() => sheet.set({ type: 'media', id: null, preset: type || undefined })}><Plus size={18} />{t('Thêm')}</button></div>
      {all.length > 0 && <>
        <Seg label={t('Trạng thái')} value={state} set={(v) => setQuery({ state: v }, true)} opts={STATES.map(([s, l]) => [s, `${t(l)} · ${count(s)}`])} />
        <div className="my-3 flex flex-wrap gap-2">
          <select className="min-h-11 rounded-full border border-line bg-card px-3 text-sm! font-semibold" aria-label={t('Loại')} value={type} onChange={(e) => setQuery({ type: e.target.value || null }, true)}><option value="">{t('Mọi loại')}</option>{Object.entries(TYPES).map(([k, x]) => <option key={k} value={k}>{t(x.name)}</option>)}</select>
          <input type="search" className="field min-w-0 flex-1 basis-40 rounded-full!" aria-label={t('Tìm trong thư viện')} placeholder={t('Tìm tên, tác giả, trích dẫn')} value={find} onChange={(e) => setFind(e.target.value)} />
        </div></>}
      {!list.length && <Empty icon={<LibraryBig />} title={all.length ? t('Không có mục nào ở đây') : t('Thư viện trống')}>{t('Ghi lại sách, phim, series, podcast bạn muốn xem và đang xem tới đâu.')}</Empty>}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3">{list.map((m) => <Card key={m.id} m={m} />)}</ul>
    </div>
  )
}
const progressText = (m: Media) => { const u = TYPES[m.type]; return !u.unit ? '' : m.total ? `${m.progress}/${m.total} ${t(u.unit)}` : m.progress ? `${m.progress} ${t(u.unit)}` : '' }
function Card({ m }: { m: Media }) {
  const u = TYPES[m.type], pct = m.state === 'done' ? 100 : m.total ? Math.min(100, (m.progress / m.total) * 100) : 0
  return (
    <li className="card flex min-w-0 flex-col p-3">
      <button className="flex min-w-0 flex-1 gap-3 rounded-lg" onClick={() => sheet.set({ type: 'media', id: m.id })}>
        <Photo src={m.cover} className="h-24 w-16 flex-none rounded-lg border border-line" none={<None type={m.type} />} />
        <span className="min-w-0 flex-1"><span className="line-clamp-2 font-bold wrap-anywhere">{m.title}</span><span className="block truncate text-sm text-mut">{[t(u.name), m.creator, m.year].filter(Boolean).join(' · ')}</span>
          {m.rating ? <Stars n={m.rating} /> : null}{m.quotes[0] && <span className="mt-1 line-clamp-2 text-sm italic">“{m.quotes[0].t}”</span>}</span>
      </button>
      {m.state !== 'done' && <div className="mt-2 flex items-center gap-2">
        {u.unit ? <><button className="btn px-3.5!" aria-label={t('Bớt {n} {u}', { n: u.step, u: t(u.unit) }) + ': ' + m.title} disabled={!m.progress} onClick={() => bumpMedia(m, -u.step)}><Minus size={16} /></button>
          <span className="min-w-0 flex-1 text-center text-xs text-mut"><span className="mb-1 block h-2 overflow-hidden rounded-full bg-line"><span className="block h-full bg-brand" style={{ width: pct + '%' }} /></span>{progressText(m) || t('Chưa bắt đầu')}</span>
          <button className="btn px-3!" aria-label={t('Thêm {n} {u}', { n: u.step, u: t(u.unit) }) + ': ' + m.title} onClick={() => bumpMedia(m, u.step)}><Plus size={16} />{u.step}</button></>
          : <button className="btn flex-1" onClick={() => saveMedia(m.id, { state: m.state === 'want' ? 'doing' : 'done' }, t('Đã lưu'))}>{m.state === 'want' ? t('Bắt đầu xem') : t('Đã xem xong')}</button>}
      </div>}
    </li>
  )
}

export function MediaSheet({ id, preset }: { id: string | null; preset?: MediaType }) {
  const old = store().get('media', id), [f, setF] = useState<Omit<Media, 'id'>>(() => old ?? { ...mediaDefaults(), type: preset ?? 'book' })
  const [found, setFound] = useState<Found[] | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [quote, setQuote] = useState('')
  const set = (p: Partial<Media>) => setF((x) => ({ ...x, ...p })), u = TYPES[f.type], L = 'grid gap-1 text-sm font-semibold', url = safeUrl(f.link)
  const search = async () => {
    if (!f.title.trim()) return
    setBusy(true); setErr('')
    try { const r = await findCovers(f.type, f.title.trim()); setFound(r); if (!r.length) setErr(t('Không tìm thấy. Bạn vẫn tự điền được.')) } catch { setErr(navigator.onLine ? t('Chưa tìm được lúc này. Bạn vẫn tự điền được.') : t('Đang mất mạng. Bạn vẫn tự điền được.')) }
    setBusy(false)
  }
  const pick = async ({ more, ...x }: Found) => { setFound(null); set({ ...x, creator: x.creator || f.creator, total: x.total ?? f.total }); const y = await more?.().catch(() => null); if (y?.total) setF((o) => ({ ...o, total: o.total ?? y.total! })) }
  const addQuote = () => { if (quote.trim()) set({ quotes: [...f.quotes, { id: uid().slice(0, 8), t: quote.trim() }] }); setQuote('') }
  const save = () => {
    if (!f.title.trim()) return
    const q2 = quote.trim() ? [...f.quotes, { id: uid().slice(0, 8), t: quote.trim() }] : f.quotes
    const { type, creator, state, total, rating, note, cover, year, link, goalId } = f
    saveMedia(id, { type, title: f.title.trim(), creator, state, progress: Math.min(f.progress, total ?? f.progress), total, rating, note, cover, year, link, goalId, quotes: q2 }, id ? t('Đã lưu') : t('Đã thêm vào Thư viện'))
    sheet.set(null)
    if (route().path === '/library') setQuery({ state }, true)
  }
  return (
    <Modal title={id ? t('Sửa mục') : t('Thêm vào Thư viện')} focus={id ? undefined : 'input[name=title]'}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save() }}>
        <Seg label={t('Loại')} value={f.type} set={(type) => { set({ type }); setFound(null) }} opts={(Object.keys(TYPES) as MediaType[]).map((k) => [k, t(TYPES[k].name)])} />
        <div className="grid gap-2"><label className={L}>{t('Tên')}<input name="title" className="field" required maxLength={300} value={f.title} onChange={(e) => set({ title: e.target.value })} /></label>
          <button type="button" className="btn" disabled={busy || !f.title.trim()} onClick={search}><Search size={18} />{busy ? t('Đang tìm…') : t('Tự điền bìa và thông tin')}</button>
          {err && <p role="status" className="text-sm text-mut">{err}</p>}
          {found && found.length > 0 && <ul className="grid max-h-72 gap-1 overflow-y-auto rounded-xl border border-line p-1" aria-label={t('Kết quả tìm')}>{found.map((x, i) => <li key={i}><button type="button" className="flex w-full items-center gap-3 rounded-lg p-2 hover:bg-soft" onClick={() => pick(x)}><Photo src={x.cover} className="h-14 w-10 flex-none rounded" none={<span className="h-14 w-10 flex-none rounded bg-soft" />} /><span className="min-w-0"><span className="block truncate font-semibold">{x.title}</span><span className="block truncate text-sm text-mut">{[x.creator, x.year, x.total && u.unit && `${x.total} ${t(u.unit)}`].filter(Boolean).join(' · ')}</span></span></button></li>)}</ul>}</div>
        <Seg label={t('Trạng thái')} value={f.state} set={(state) => set({ state })} opts={[['want', t('Muốn')], ['doing', t('Đang')], ['done', t('Xong')]]} />
        <div className="flex items-start gap-3"><Photo src={f.cover} className="h-28 w-20 flex-none rounded-lg border border-line" none={<None type={f.type} big />} /><div className="grid min-w-0 flex-1 gap-3"><label className={L}>{t(u.by)}<input className="field" maxLength={300} value={f.creator} onChange={(e) => set({ creator: e.target.value })} /></label><PickPhoto value={null} label={f.cover ? t('Đổi bìa') : t('Chọn bìa từ máy')} set={(cover) => cover && set({ cover })} /></div></div>
        <div className="grid grid-cols-2 gap-3">
          {u.unit && <><label className={L}>{t(f.type === 'book' ? 'Đang ở trang' : 'Đang ở tập')}<input type="number" min={0} max={99999} inputMode="numeric" className="field" value={f.progress || ''} placeholder="0" onChange={(e) => set({ progress: Math.max(0, Math.round(+e.target.value) || 0) })} /></label>
            <label className={L}>{t(f.type === 'book' ? 'Tổng số trang' : 'Tổng số tập')}<input type="number" min={1} max={99999} inputMode="numeric" className="field" value={f.total ?? ''} onChange={(e) => set({ total: Math.round(+e.target.value) || null })} /></label></>}
        </div>
        <fieldset><legend className="text-sm font-semibold">{t('Đánh giá')}</legend><div className="flex">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className="icon text-leaf" aria-label={t('{n} sao', { n })} aria-pressed={f.rating === n} onClick={() => set({ rating: f.rating === n ? null : n })}><Star size={26} fill={n <= (f.rating ?? 0) ? 'currentColor' : 'none'} /></button>)}</div></fieldset>
        <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-semibold">{t('Trích dẫn')}</legend>
          {f.quotes.map((x) => <div key={x.id} className="flex items-start gap-1 rounded-xl bg-soft pl-3"><p className="min-w-0 flex-1 py-2.5 text-sm italic wrap-anywhere">“{x.t}”</p><button type="button" className="icon" aria-label={t('Xoá trích dẫn')} onClick={() => set({ quotes: f.quotes.filter((y) => y.id !== x.id) })}><X size={18} /></button></div>)}
          <div className="flex gap-2"><textarea rows={2} className="field" maxLength={2000} aria-label={t('Thêm trích dẫn')} placeholder={t('Câu bạn muốn nhớ')} value={quote} onChange={(e) => setQuote(e.target.value)} /><button type="button" className="icon" aria-label={t('Thêm trích dẫn')} onClick={addQuote}><Plus size={20} /></button></div></fieldset>
        <label className={L}>{t('Ghi chú')}<textarea rows={3} className="field" maxLength={20000} value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
        <div className={L}><label htmlFor="mlink">Link</label><div className="flex gap-2"><input id="mlink" className="field" inputMode="url" maxLength={2000} placeholder="https://" value={f.link} onChange={(e) => set({ link: e.target.value })} />{url && <a className="icon text-leaf" href={url} target="_blank" rel="noopener noreferrer" aria-label={t('Mở link')}><ExternalLink size={20} /></a>}</div></div>
        <GoalPick value={f.goalId} set={(goalId) => set({ goalId })} />
        <div className="flex gap-3">{id && <button type="button" className="btn danger" onClick={() => { remove('media', id); sheet.set(null) }}>{t('Xoá')}</button>}<button className="btn pri flex-1">{t('Lưu')}</button></div>
      </form>
    </Modal>
  )
}
