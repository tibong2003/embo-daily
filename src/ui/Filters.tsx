import { Bookmark, X } from 'lucide-react'
import { useState } from 'react'
import { saveSettings, uid, useProjectMap, useSettings } from '../data/actions'
import { DEFAULT_STATUSES } from '../data/types'
import { t } from '../lib/i18n'
import { Modal, PRIO } from './bits'
import { go, say, sheet, useRoute } from './state'

const KEYS = ['project', 'prio', 'status', 'label', 'view', 'group'] as const
export const filterQuery = (q: URLSearchParams) => new URLSearchParams(KEYS.flatMap((k) => (q.get(k) ? [[k, q.get(k)!]] : []))).toString()
/** Hàng nút trên trang Kế hoạch: bộ lọc đã lưu, và nút lưu khi đang lọc */
export function SavedFilters() {
  const { q } = useRoute(), { filters } = useSettings(), cur = filterQuery(q), on = ['project', 'prio', 'status', 'label'].filter((k) => q.get(k)).length, saved = filters.find((f) => f.query === cur)
  if (!filters.length && !on) return null
  return (
    <div className="scrollx -mx-4 mt-3 flex gap-2 px-4 py-0.5 md:mx-0 md:px-0" role="group" aria-label={t('Bộ lọc đã lưu')}>
      {filters.map((f) => <span key={f.id} className={'inline-flex flex-none items-center rounded-full border ' + (f === saved ? 'border-leaf bg-mint' : 'border-line bg-card')}><button className="min-h-11 px-3 text-sm font-semibold" aria-pressed={f === saved} onClick={() => go(f === saved ? '/plan' : '/plan?' + f.query, true)}>{f.name}</button>{f === saved && <button className="grid h-11 w-11 place-items-center rounded-full" aria-label={t('Xoá bộ lọc {n}', { n: f.name })} onClick={() => { saveSettings({ filters: filters.filter((x) => x.id !== f.id) }); say(t('Đã xoá bộ lọc'), () => saveSettings({ filters })) }}><X size={16} /></button>}</span>)}
      {on > 0 && !saved && <button className="btn flex-none px-3! text-sm!" onClick={() => sheet.set({ type: 'filter', query: cur })}><Bookmark size={16} />{t('Lưu bộ lọc')}</button>}
    </div>
  )
}
export function FilterSheet({ query }: { query: string }) {
  const { filters } = useSettings(), pm = useProjectMap(), q = new URLSearchParams(query), p = q.get('prio')
  const [name, setName] = useState(() => [pm.get(q.get('project') ?? '')?.name, p && t('Ưu tiên {p}', { p: t(PRIO[+p as 1]).toLowerCase() }), q.get('status') && t(DEFAULT_STATUSES.find((s) => s.kind === q.get('status'))?.name ?? ''), q.get('label') && '@' + q.get('label')].filter(Boolean).join(', ').slice(0, 40))
  return <Modal title={t('Lưu bộ lọc')} focus="input"><form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; saveSettings({ filters: [...filters, { id: uid().slice(0, 8), name: name.trim(), query }].slice(-20) }); sheet.set(null); say(t('Đã lưu bộ lọc')) }}><label className="grid gap-1 text-sm font-semibold">{t('Tên bộ lọc')}<input className="field" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label><button className="btn pri mt-4 w-full" disabled={!name.trim()}>{t('Lưu')}</button></form></Modal>
}
