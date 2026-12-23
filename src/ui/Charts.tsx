import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { t } from '../lib/i18n'

/** Vạch chia số tròn, 3–4 vạch */
export function ticks(max: number): number[] {
  const m = Math.max(1, max), raw = m / 3, p = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw)!)
  return Array.from({ length: Math.ceil(m / step) + 1 }, (_, i) => i * step)
}
export function Table({ head, rows, label }: { head: string[]; rows: (string | number)[][]; label: string }) {
  return <details className="mt-2"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-leaf">{t('Xem bảng số')}</summary><div className="max-h-72 overflow-auto"><table className="w-full text-sm" aria-label={label}><thead><tr>{head.map((h, i) => <th key={i} className={'border-b border-line py-1.5 ' + (i ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={'border-b border-line py-1.5 ' + (j ? 'text-right tabular-nums' : 'wrap-anywhere')}>{c}</td>)}</tr>)}</tbody></table></div></details>
}
/** Cột đứng, một chuỗi số. Rê chuột, chạm hoặc phím mũi tên để đọc từng cột. */
export function Columns({ data, label, unit }: { data: { key: string; name: string; n: number }[]; label: string; unit: (n: number) => string }) {
  const [on, setOn] = useState<number | null>(null), box = useRef<HTMLDivElement>(null), H = 160
  const T = ticks(Math.max(...data.map((d) => d.n))), top = T.at(-1)!, best = data.reduce((b, d, i) => (d.n > data[b].n ? i : b), 0), every = Math.ceil(data.length / 7)
  const at = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); setOn(Math.max(0, Math.min(data.length - 1, Math.floor(((e.clientX - r.left) / r.width) * data.length)))) }
  const key = (e: KeyboardEvent) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); setOn((x) => Math.max(0, Math.min(data.length - 1, (x ?? (d > 0 ? -1 : data.length)) + d))) } else if (e.key === 'Escape') setOn(null) }
  const cur = on !== null ? data[on] : null
  return (
    <div className="flex gap-2">
      <div className="relative w-6 flex-none text-right text-xs text-mut" style={{ height: H }} aria-hidden>{T.map((n) => <span key={n} className="absolute right-0 leading-none" style={{ bottom: (n / top) * H - 6 }}>{n}</span>)}</div>
      <div className="min-w-0 flex-1">
        <div ref={box} tabIndex={0} role="group" aria-label={`${label}. ${t('Dùng phím mũi tên để đọc từng cột')}`} className="relative cursor-default touch-pan-y rounded" style={{ height: H }} onPointerMove={at} onPointerDown={at} onPointerLeave={(e) => e.pointerType === 'mouse' && setOn(null)} onBlur={() => setOn(null)} onKeyDown={key}>
          {T.map((n) => <span key={n} className="absolute inset-x-0 border-t border-line" style={{ bottom: (n / top) * H }} />)}
          <div className="absolute inset-0 flex items-end">{data.map((d, i) => <span key={d.key} className="flex h-full flex-1 items-end justify-center px-px"><span className="relative w-full max-w-6 rounded-t bg-(--chart)" style={{ height: `${(d.n / top) * 100}%`, filter: on === i ? 'brightness(1.2)' : undefined }}>{i === best && d.n > 0 && on === null && <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-bold text-ink">{d.n}</span>}</span></span>)}</div>
          {cur && <span className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg border border-line bg-card px-2.5 py-1 text-xs shadow-lg" role="status" style={{ bottom: Math.min(H - 30, (cur.n / top) * H + 6), ...(on! < data.length / 2 ? { left: `${((on! + 0.5) / data.length) * 100}%` } : { right: `${100 - ((on! + 0.5) / data.length) * 100}%` }) }}><b className="text-sm">{unit(cur.n)}</b> <span className="text-mut">{cur.name}</span></span>}
        </div>
        <div className="flex pt-1.5 text-xs text-mut" aria-hidden>{data.map((d, i) => <span key={d.key} className="min-w-0 flex-1"><span className="block w-0 whitespace-nowrap">{i % every === 0 && i <= data.length - Math.min(every, 3) ? d.name.split(' – ')[0].replace(/^\D+ /, '') : ''}</span></span>)}</div>
      </div>
    </div>
  )
}
/** Thanh ngang có tên và một con số ở cuối; max là mốc 100% */
export function Bars({ data, label, max, track }: { data: { key: string; name: ReactNode; n: number; text: string; tip?: string }[]; label: string; max: number; track?: boolean }) {
  return <ul className="grid gap-2.5" aria-label={label}>{data.map((d) => <li key={d.key} title={d.tip} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 text-sm"><span className="col-span-2 truncate">{d.name}</span><span className={'h-3 overflow-hidden rounded-r ' + (track ? 'bg-line' : '')}><span className="block h-full rounded-r bg-(--chart) group-hover:brightness-110" style={{ width: `${max ? (d.n / max) * 100 : 0}%` }} /></span><b className="min-w-10 text-right tabular-nums">{d.text}</b></li>)}</ul>
}
export const Tile = ({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) => <div className="card min-w-0 p-3"><p className="text-sm text-mut">{label}</p><p className="text-2xl font-extrabold">{value}</p>{sub && <p className="text-xs text-mut">{sub}</p>}</div>
