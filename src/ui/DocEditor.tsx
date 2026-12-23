import { Mark, mergeAttributes, Node, type Editor } from '@tiptap/core'
import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import { TableCell, TableKit } from '@tiptap/extension-table'
import TextAlign from '@tiptap/extension-text-align'
import { TextStyleKit } from '@tiptap/extension-text-style'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { AlignCenter, AlignLeft, AlignRight, Baseline, Bold, Highlighter, ImagePlus, Italic, Link2, List, ListOrdered, Redo2, RemoveFormatting, Strikethrough, Table2, Underline, Undo2, type LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { shrink } from '../lib/image'
import { t } from '../lib/i18n'
import { cleanLink } from '../lib/sheets'
import { readDoc, remember, writeDoc, type Doc, type Seen } from '../lib/worddoc'
import { say } from './state'

const hidden = (name: string) => ({ [name]: { default: null, parseHTML: (e: HTMLElement) => e.getAttribute('data-' + name), renderHTML: (a: Record<string, string>) => (a[name] ? { ['data-' + name]: a[name] } : {}) } })
/** Phần Word mà trình soạn không sửa được (hình vẽ, công thức toán, mục lục…): hiện chữ, giữ nguyên khi lưu */
const Keep = Node.create({ name: 'keep', group: 'inline', inline: true, atom: true, addAttributes: () => ({ ...hidden('src'), ...hidden('label') }), parseHTML: () => [{ tag: 'span[data-keep]' }], renderHTML: ({ node, HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-keep': '' }), node.attrs.label || ''] })
const KeepBlock = Node.create({ name: 'keepBlock', group: 'block', atom: true, addAttributes: () => ({ ...hidden('src'), ...hidden('label') }), parseHTML: () => [{ tag: 'div[data-keep]' }], renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-keep': '' }), node.attrs.label || '…'] })
const Run = Mark.create({ name: 'run', excludes: '', addAttributes: () => hidden('src'), parseHTML: () => [{ tag: 'span[data-src]:not([data-keep])' }], renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0] })
const Src = Node.create({
  name: 'srcAttr',
  addGlobalAttributes: () => [
    { types: ['paragraph', 'heading', 'table', 'tableRow', 'tableCell', 'tableHeader'], attributes: hidden('src') },
    // look: dáng chữ theo kiểu đoạn trong Word, chỉ còn đúng khi đoạn chưa đổi loại
    { types: ['paragraph', 'heading'], attributes: { look: { default: null, parseHTML: () => null, renderHTML: (a) => { const [lv, css] = String(a.look ?? '').split('|'); return css && +lv === (a.level ?? 0) ? { style: css } : {} } } } },
  ],
})
const Pic = Image.extend({ addAttributes() { return { ...this.parent?.(), ...hidden('keep') } } })
const Cell = TableCell.extend({ addAttributes() { return { ...this.parent?.(), fill: { default: null, parseHTML: () => null, renderHTML: (a) => (a.fill ? { style: 'background:' + a.fill } : {}) } } } })
const EXT = [StarterKit.configure({ link: { openOnClick: false, protocols: ['mailto', 'tel'] }, codeBlock: false, blockquote: false, code: false }), Src, Keep, KeepBlock, Run, Pic.configure({ inline: true, allowBase64: true }), TextStyleKit, Highlight.configure({ multicolor: true }), Subscript, Superscript, TextAlign.configure({ types: ['paragraph', 'heading'] }), TableKit.configure({ table: { resizable: false }, tableCell: false }), Cell]

export const openWord = (buf: ArrayBuffer) => readDoc(new Uint8Array(buf))
const INK = ['#17211B', '#5F6B64', '#C5221F', '#E8710A', '#B08900', '#1E7B45', '#1A73E8', '#8430CE'], PEN = ['#FFF2A8', '#FFD6DC', '#CDEFD9', '#CFE6FF', '#E4D9FA', '#FFE0C7']

export default function DocEditor({ doc, change }: { doc: Doc; change: (make: () => Uint8Array<ArrayBuffer>) => void }) {
  const seen = useRef<Seen>(new Map()), [row, setRow] = useState<'ink' | 'pen' | 'link' | null>(null), [url, setUrl] = useState(''), pic = useRef<HTMLInputElement>(null)
  const ed = useEditor({
    extensions: EXT, content: doc.content, editorProps: { attributes: { class: 'doc-page', role: 'textbox', 'aria-multiline': 'true', 'aria-label': t('Nội dung văn bản') } },
    onCreate: ({ editor }) => { seen.current = remember(editor.getJSON()) },
    onUpdate: ({ editor }) => { const json = editor.getJSON(); change(() => writeDoc(doc, json, seen.current)) },
  })
  const s = useEditorState({ editor: ed, selector: ({ editor: e }) => ({ b: e.isActive('bold'), i: e.isActive('italic'), u: e.isActive('underline'), s: e.isActive('strike'), ul: e.isActive('bulletList'), ol: e.isActive('orderedList'), c: e.isActive({ textAlign: 'center' }), r: e.isActive({ textAlign: 'right' }), link: e.isActive('link'), table: e.isActive('table'), h: [1, 2, 3, 4, 5, 6].find((l) => e.isActive('heading', { level: l })) ?? 0, undo: e.can().undo(), redo: e.can().redo() }) })
  const run = (f: (c: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>) => () => { f(ed.chain().focus()).run() }
  const B = ({ I, label, on, off, act }: { I: LucideIcon; label: string; on?: boolean; off?: boolean; act: () => void }) => <button type="button" className="tool" aria-label={label} title={label} aria-pressed={on} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={act}><I size={18} /></button>
  const addPic = async (f: File) => { try { const src = await shrink(f, 1600); ed.chain().focus().insertContent({ type: 'image', attrs: { src } }).run() } catch (e) { console.warn(e); say(t('Không đọc được ảnh này.'), undefined, 'error') } }
  const saveLink = () => { const u = url.trim() ? cleanLink(url) ?? cleanLink(url.trim() + '/') ?? (/^(mailto:|tel:|#)/.test(url.trim()) ? url.trim() : null) : ''; if (u === null) return say(t('Địa chỉ web chưa đúng, ví dụ: https://embo.vn'), undefined, 'error'); const c = ed.chain().focus().extendMarkRange('link'); if (!u) c.unsetLink().run(); else if (ed.state.selection.empty && !s.link) c.insertContent({ type: 'text', text: u, marks: [{ type: 'link', attrs: { href: u } }] }).run(); else c.setLink({ href: u }).run(); setRow(null) }
  const T = ({ label, act }: { label: string; act: () => void }) => <button type="button" className="chip min-h-9 flex-none px-3" onMouseDown={(e) => e.preventDefault()} onClick={act}>{label}</button>
  return (
    <div className="doc-editor">
      <div className="tools" role="toolbar" aria-label={t('Định dạng')}>
        <B I={Undo2} label={t('Hoàn tác')} off={!s.undo} act={run((c) => c.undo())} /><B I={Redo2} label={t('Làm lại')} off={!s.redo} act={run((c) => c.redo())} />
        <select className="tool-select" aria-label={t('Kiểu đoạn')} value={s.h} onChange={(e) => { const l = +e.target.value; run((c) => (l ? c.setHeading({ level: l as 1 }) : c.setParagraph()))() }}><option value={0}>{t('Văn bản')}</option>{[1, 2, 3, ...(s.h > 3 ? [s.h] : [])].map((l) => <option key={l} value={l}>{t('Tiêu đề {n}', { n: l })}</option>)}</select>
        <B I={Bold} label={t('Đậm')} on={s.b} act={run((c) => c.toggleBold())} /><B I={Italic} label={t('Nghiêng')} on={s.i} act={run((c) => c.toggleItalic())} /><B I={Underline} label={t('Gạch chân')} on={s.u} act={run((c) => c.toggleUnderline())} /><B I={Strikethrough} label={t('Gạch ngang')} on={s.s} act={run((c) => c.toggleStrike())} />
        <B I={Baseline} label={t('Màu chữ')} on={row === 'ink'} act={() => setRow(row === 'ink' ? null : 'ink')} /><B I={Highlighter} label={t('Tô nền chữ')} on={row === 'pen'} act={() => setRow(row === 'pen' ? null : 'pen')} />
        <B I={List} label={t('Danh sách chấm')} on={s.ul} act={run((c) => c.toggleBulletList())} /><B I={ListOrdered} label={t('Danh sách số')} on={s.ol} act={run((c) => c.toggleOrderedList())} />
        <B I={AlignLeft} label={t('Căn trái')} on={!s.c && !s.r} act={run((c) => c.unsetTextAlign())} /><B I={AlignCenter} label={t('Căn giữa')} on={s.c} act={run((c) => c.setTextAlign('center'))} /><B I={AlignRight} label={t('Căn phải')} on={s.r} act={run((c) => c.setTextAlign('right'))} />
        <B I={Link2} label={t('Link')} on={s.link || row === 'link'} act={() => { setUrl(ed.getAttributes('link').href ?? ''); setRow(row === 'link' ? null : 'link') }} /><B I={ImagePlus} label={t('Chèn ảnh')} act={() => pic.current!.click()} /><B I={Table2} label={t('Chèn bảng')} act={run((c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: false }))} />
        <B I={RemoveFormatting} label={t('Xoá định dạng')} act={run((c) => c.unsetAllMarks())} />
        <input ref={pic} type="file" hidden accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) addPic(f) }} />
      </div>
      {(row === 'ink' || row === 'pen') && <div className="tools" role="group" aria-label={row === 'ink' ? t('Màu chữ') : t('Tô nền chữ')}>
        {(row === 'ink' ? INK : PEN).map((c) => <button key={c} type="button" className="tool" aria-label={t('Màu') + ' ' + c} onMouseDown={(e) => e.preventDefault()} onClick={run((x) => (row === 'ink' ? x.setColor(c) : x.setHighlight({ color: c })))}><span className="block size-6 rounded-full border border-black/20" style={{ background: c }} /></button>)}
        <T label={t('Bỏ màu')} act={run((x) => (row === 'ink' ? x.unsetColor() : x.unsetHighlight()))} /></div>}
      {row === 'link' && <form className="tools gap-2 px-2" onSubmit={(e) => { e.preventDefault(); saveLink() }}><input className="field min-w-0 flex-1" autoFocus inputMode="url" autoCapitalize="none" aria-label={t('Link')} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /><button className="btn pri flex-none">{t('Lưu')}</button></form>}
      {s.table && <div className="tools gap-1 px-2" role="group" aria-label={t('Bảng')}><T label={t('Thêm dòng')} act={run((c) => c.addRowAfter())} /><T label={t('Thêm cột')} act={run((c) => c.addColumnAfter())} /><T label={t('Xoá dòng')} act={run((c) => c.deleteRow())} /><T label={t('Xoá cột')} act={run((c) => c.deleteColumn())} /><T label={t('Xoá bảng')} act={run((c) => c.deleteTable())} /></div>}
      <div className="doc-scroll"><EditorContent editor={ed} /></div>
    </div>
  )
}
