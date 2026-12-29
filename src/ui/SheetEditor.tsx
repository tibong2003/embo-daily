import '@fortune-sheet/react/dist/index.css'
import { locale, type Cell, type Op, type Sheet } from '@fortune-sheet/core'
import { Workbook, type WorkbookInstance } from '@fortune-sheet/react'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { getLang, t } from '../lib/i18n'
import type { Move } from '../lib/refs'
import { writeBook, type Book } from '../lib/workbook'
import VI from './sheet-vi.json'

// Thư viện không có tiếng Việt: thay chữ trong bộ tiếng Anh của nó
const merge = (a: Record<string, any>, b: Record<string, any>) => { for (const k in b) if (typeof b[k] === 'object') merge(a[k] ??= {}, b[k]); else a[k] = b[k] }
const EN = JSON.parse(JSON.stringify(locale({ lang: 'en' } as never))) as object

/** Những phần sẽ ghi vào tệp; chỉ bấm chọn ô thì không đổi gì ở đây */
const sig = (s: Sheet): unknown[] => [s.id, s.name, s.data, s.config, s.hyperlink, s.frozen, s.color, s.hide, s.order, s.filter_select]
const formats = () => {
  const row = (text: string, value: string, example = '') => ({ text, value, example }), line = row('', 'split')
  return [row(t('Tự động'), 'General'), row(t('Chữ'), '@'), line, row(t('Số'), '#,##0', '1,200'), row(t('Số lẻ'), '#,##0.00', '1,200.50'), row(t('Phần trăm'), '0%', '12%'), row(t('Tiền đồng'), '#,##0 "₫"', '1,200 ₫'), row(t('Đô la'), '$#,##0.00', '$1,200.50'), line,
    row(t('Ngày'), 'dd/mm/yyyy', '24/12/2026'), row(t('Giờ'), 'hh:mm', '15:00'), row(t('Ngày và giờ'), 'dd/mm/yyyy hh:mm', '24/12/2026 15:00'), line, { ...row(t('Kiểu khác'), 'fmtOtherSelf'), icon: 'rightArrow' }]
}
// Chỉ bày những thứ lưu lại được vào tệp Excel
const TOOLS = ['undo', 'redo', 'format-painter', 'clear-format', '|', 'bold', 'italic', 'strike-through', 'underline', '|', 'font-color', 'background', 'border', 'merge-cell', '|', 'font-size', 'format', 'currency-format', 'percentage-format', 'number-decrease', 'number-increase', '|', 'horizontal-align', 'vertical-align', 'text-wrap', '|', 'quick-formula', 'filter', 'freeze', 'link', 'search']
const CELL = ['copy', 'paste', '|', 'insert-row', 'insert-column', 'delete-row', 'delete-column', 'hide-row', 'hide-column', 'set-row-height', 'set-column-width', '|', 'clear', 'orderAZ', 'orderZA', 'filter', 'link']
const HEAD = ['copy', 'paste', '|', 'insert-row', 'insert-column', 'delete-row', 'delete-column', 'hide-row', 'hide-column', 'set-row-height', 'set-column-width', '|', 'clear', 'orderAZ', 'orderZA']

export default function SheetEditor({ book, change }: { book: Book; /** không có: chỉ xem */ change?: (make: () => Uint8Array<ArrayBuffer>) => void }) {
  const data = useMemo(() => structuredClone(book.sheets).map((s) => ({ ...s, luckysheet_select_save: [{ row: [0, 0], column: [0, 0] }] })), [book]), api = useRef<WorkbookInstance>(null), ready = useRef(false), last = useRef<unknown[]>([]), moves = useRef<Move[]>([]), box = useRef<HTMLDivElement>(null)
  useMemo(() => {
    const L = locale({ lang: 'en' } as never) as unknown as { fontarray: string[]; defaultFmt: () => unknown }
    merge(L, getLang() === 'vi' ? VI : EN); L.fontarray[0] = JSON.stringify(book.font.name); L.defaultFmt = formats
  }, [book])
  // Tệp do phần mềm khác xuất ra có thể thiếu kết quả của công thức: tính ngay khi mở
  useEffect(() => { if (book.sheets.some((s) => s.celldata?.some((x) => x.v?.f && x.v.v === undefined))) { const k = setTimeout(() => { try { for (let i = 0; i < 3; i++) api.current?.calculateFormula() } catch (e) { console.warn(e) } }, 50); return () => clearTimeout(k) } }, [book])
  // Gõ số dài vào cột chưa chỉnh độ rộng: nới cột như Excel
  const hooks = useMemo(() => ({ afterUpdateCell: (r: number, c: number, _o: unknown, v: Cell | null) => {
    if (/^=\s*(TODAY|NOW|DATE|EDATE|EOMONTH)\(/i.test(v?.f ?? '') && typeof v!.v === 'number' && (v!.ct?.fa ?? 'General') === 'General') api.current?.setCellFormat(r, c, 'ct', { fa: v!.v % 1 ? 'dd/mm/yyyy hh:mm' : 'dd/mm/yyyy', t: 'd' })
    const s = api.current?.getSheet(), g = document.createElement('canvas').getContext('2d')
    if (!s || !g || typeof v?.v !== 'number' || v.mc || s.config?.customWidth?.[c]) return
    g.font = `${v.bl ? 'bold ' : ''}${v.fs || book.font.size}pt ${JSON.stringify(v.ff || book.font.name)}, Helvetica, Arial, sans-serif`
    const need = Math.ceil(g.measureText(String(v.m ?? v.v)).width) + 14
    if (need > (s.config?.columnlen?.[c] ?? s.defaultColWidth ?? 69)) api.current!.setColumnWidth({ [c]: Math.min(need, 400) })
  } }), [book])
  // Hai hàm này phải giữ nguyên giữa các lần vẽ, nếu không thư viện nạp lại bảng và mất ô đang gõ
  const emit = useRef(change); emit.current = change
  const onChange = useCallback((d: Sheet[]) => {
    const now = d.flatMap(sig), same = now.length === last.current.length && now.every((x, i) => Object.is(x, last.current[i]))
    last.current = now
    if (ready.current && !same) emit.current?.(() => writeBook(book, d, [...moves.current]))
  }, [book])
  const onOp = useCallback((ops: Op[]) => {
    for (const { op, value: v } of ops) if (op === 'insertRowCol') moves.current.push({ id: v.id, type: v.type, at: v.direction === 'lefttop' ? v.index : v.index + 1, n: v.count }); else if (op === 'deleteRowCol') moves.current.push({ id: v.id, type: v.type, at: v.start, n: v.start - v.end - 1 })
  }, [])
  useEffect(() => {
    const e = box.current!, input = () => e.querySelector<HTMLElement>('.luckysheet-cell-input')
    // Lúc mở, trình soạn tự chỉnh vài thứ: chỉ tính là sửa khi người dùng đã chạm vào
    const on = () => { ready.current = true }
    // Điện thoại, iPad: chạm một lần để chọn ô (không bật bàn phím), chạm hai lần để sửa
    let tap = { t: 0, x: 0, y: 0 }
    const up = (ev: TouchEvent) => {
      const p = ev.changedTouches[0], cell = (ev.target as Element).closest?.('.fortune-cell-area')
      if (!cell || ev.touches.length) return
      const twice = ev.timeStamp - tap.t < 400 && Math.hypot(p.clientX - tap.x, p.clientY - tap.y) < 24
      tap = twice ? { t: 0, x: 0, y: 0 } : { t: ev.timeStamp, x: p.clientX, y: p.clientY }
      const i = input()
      if (!emit.current) return i?.setAttribute('inputmode', 'none')
      if (!twice) { if (document.activeElement !== i || i?.inputMode !== 'text') i?.setAttribute('inputmode', 'none'); return }
      ev.preventDefault()
      if (i) { i.setAttribute('inputmode', 'text'); i.blur(); i.focus() }
      cell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: p.clientX, clientY: p.clientY, view: window }))
    }
    const kinds = ['pointerdown', 'keydown', 'paste', 'touchstart']
    for (const k of kinds) e.addEventListener(k, on, true)
    e.addEventListener('touchend', up, { capture: true, passive: false })
    if (matchMedia('(pointer: coarse)').matches) input()?.setAttribute('inputmode', 'none')
    return () => { for (const k of kinds) e.removeEventListener(k, on, true); e.removeEventListener('touchend', up, true) }
  }, [])
  return (
    <div className="sheet-editor" ref={box}>
      <Workbook ref={api} data={data} lang="en" currency="₫" defaultFontSize={book.font.size} allowEdit={!!change} showToolbar={!!change} toolbarItems={TOOLS} cellContextMenu={change ? CELL : ['copy']} headerContextMenu={change ? HEAD : ['copy']} sheetTabContextMenu={change ? undefined : []} hooks={hooks}
        onChange={onChange} onOp={onOp} />
    </div>
  )
}
