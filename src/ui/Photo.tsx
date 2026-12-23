import { ImagePlus, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { addImage, useImage } from '../data/images'
import { t } from '../lib/i18n'

export function Photo({ src, alt = '', className = '', none }: { src: string | null | undefined; alt?: string; className?: string; none?: ReactNode }) {
  const url = useImage(src), [bad, setBad] = useState<string | null>(null)
  return url && bad !== url ? <img src={url} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" className={'object-cover ' + className} onError={() => setBad(url)} /> : <>{none}</>
}
/** Nút chọn ảnh từ máy (iPhone hiện cả Chụp ảnh) */
export function PickPhoto({ value, set, label }: { value: string | null; set: (id: string | null) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false)
  return (
    <div className="flex items-center gap-3">
      {value && <Photo src={value} className="size-20 flex-none rounded-xl border border-line" none={<span className="grid size-20 flex-none place-items-center rounded-xl bg-soft text-xs text-mut">{t('Đang tải…')}</span>} />}
      <button type="button" className="btn" disabled={busy} onClick={() => ref.current!.click()}><ImagePlus size={18} />{busy ? t('Đang xử lý…') : value ? t('Đổi ảnh') : label}</button>
      {value && <button type="button" className="icon" aria-label={t('Bỏ ảnh')} onClick={() => set(null)}><X size={20} /></button>}
      <input ref={ref} type="file" hidden accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); const id = await addImage(f); setBusy(false); if (id) set(id) }} />
    </div>
  )
}
