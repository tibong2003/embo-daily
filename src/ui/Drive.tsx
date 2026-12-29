import { FileText, Pin, Plus, Table2, Unplug } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { addSheets, useLive } from '../data/actions'
import { connect, connected, disconnect, DriveError, fresh, listDrive, type DriveFile } from '../data/google'
import { session } from '../data/session'
import { dm, toDay } from '../lib/dates'
import { DOC } from '../lib/drive'
import { t } from '../lib/i18n'
import { sameFile } from '../lib/sheets'
import { go, sheet } from './state'

export const SETUP = 'Google Drive API chưa được bật cho app này. Người quản lý app cần bật trong Google Cloud.'
export const linkOf = (f: DriveFile) => `https://docs.google.com/${f.mimeType === DOC ? 'document' : 'spreadsheets'}/d/${f.id}/edit`
/** Cần người dùng bấm thì hiện lý do kèm nút; dùng chung cho danh sách và trang xem */
export function Ask({ e, back }: { e: DriveError | null; back?: string }) {
  const email = session.use()!.account?.email
  if (!email) return <div className="card p-4"><p className="text-sm">{t('Đăng nhập app bằng Gmail để hiện Google Docs, Sheets của tài khoản đó ở đây.')}</p><button className="btn pri mt-3" onClick={() => sheet.set({ type: 'auth' })}>{t('Đăng nhập')}</button></div>
  const other = e?.why === 'other'
  return (
    <div className="card p-4">
      {other ? <p role="alert" className="text-sm font-semibold text-hot wrap-anywhere">{t('Bạn vừa chọn {a}, nhưng app đang đăng nhập bằng {b}. Hãy chọn đúng tài khoản này.', { a: e.email, b: email })}</p>
        : e?.why === 'denied' ? <p role="alert" className="text-sm font-semibold text-hot">{t('Google chưa cho phép xem tệp. Bấm Kết nối và đồng ý để thử lại.')}</p>
        : <p className="text-sm wrap-anywhere">{connected() ? t('Kết nối với Google đã hết hạn. Bấm để kết nối lại {email}.', { email }) : t('Kết nối {email} để tự hiện Google Docs, Sheets của tài khoản này. App chỉ xem, không sửa hay xoá được tệp nào.', { email })}</p>}
      <button className="btn pri mt-3" onClick={() => connect({ back, prompt: other ? 'select_account' : undefined })}>{t('Kết nối Google')}</button>
    </div>
  )
}

/** Lúc đầu hiện ít thôi để phần link đã lưu bên dưới không bị đẩy đi xa */
const FIRST = 10
/** Mọi Google Docs, Sheets của tài khoản đang đăng nhập, mới dùng trước */
export function DriveFiles({ q }: { q: string }) {
  const acc = session.use()!.account, saved = useLive('sheet'), [list, setList] = useState<DriveFile[] | null>(null), [next, setNext] = useState<string>(), [err, setErr] = useState<DriveError | null>(null), [more, setMore] = useState(false), [cap, setCap] = useState(FIRST), turn = useRef(0)
  const load = async (page?: string) => {
    const n = page ? turn.current : ++turn.current
    try {
      const r = await listDrive(q, page)
      if (n !== turn.current) return
      setList((o) => (page && o ? [...o, ...r.files.filter((f) => !o.some((x) => x.id === f.id))] : r.files)); setNext(r.next); setErr(null)
    } catch (e) { if (n === turn.current) setErr(e instanceof DriveError ? e : new DriveError('net')) }
  }
  useEffect(() => { const k = setTimeout(() => load(), q ? 300 : 0); return () => { clearTimeout(k); turn.current++ } }, [q, acc?.id])
  // Vừa tạo tệp mới bên Google rồi quay lại app: tự làm mới
  useEffect(() => { let last = Date.now(); const f = () => { if (document.visibilityState === 'visible' && Date.now() - last > 5000 && fresh()) { last = Date.now(); load() } }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [q, acc?.id])
  const ask = err && ['need', 'denied', 'other'].includes(err.why)
  const shown = q.trim() ? list : list?.slice(0, cap)
  const bad = err && !ask && err.why !== 'moving'
  return (
    <section className="mb-6" aria-busy={!list && !err}>
      <div className="mb-2 flex items-center gap-2"><h2 className="min-w-0 flex-1 font-bold">Google Docs, Sheets</h2>{list && !ask && <button className="btn px-3! text-sm!" onClick={() => { disconnect(); turn.current++; setList(null); setNext(undefined); setErr(new DriveError('need')) }}><Unplug size={16} />{t('Ngắt kết nối')}</button>}</div>
      {ask ? <Ask e={err} /> : <>
        {acc && list && <p className="mb-2 text-sm text-mut wrap-anywhere">{t('Tệp của {email}, mới dùng trước. Bấm để xem, app không sửa được.', { email: acc.email })}</p>}
        {bad && <div role="alert" className="mb-2 flex flex-wrap items-center gap-3"><p className="text-sm">{err.why === 'setup' ? t(SETUP) : t('Chưa tải được danh sách từ Google. Hãy kiểm tra mạng.')}</p><button className="btn" onClick={() => load()}>{t('Thử lại')}</button></div>}
        {!list && !bad && <p className="py-4 text-sm text-mut" role="status">{t('Đang lấy danh sách từ Google…')}</p>}
        {list && !list.length && <p className="py-4 text-sm text-mut">{q.trim() ? t('Không có tệp Google nào khớp.') : t('Tài khoản này chưa có Google Docs hay Sheets nào.')}</p>}
        <ul className="grid grid-cols-1 gap-2">{shown?.map((f) => { const has = saved.some((s) => sameFile(s.url, linkOf(f))); return (
          <li key={f.id} className="card flex items-center gap-1 pr-1">
            <button className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left" onClick={() => go('/view?g=' + f.id)}>{f.mimeType === DOC ? <FileText size={22} className="flex-none text-leaf" /> : <Table2 size={22} className="flex-none text-leaf" />}
              <span className="min-w-0 flex-1"><span className="line-clamp-2 font-semibold wrap-anywhere">{f.name}</span><span className="block text-xs text-mut">{[f.modifiedTime && t('Sửa {d}', { d: dm(toDay(new Date(f.modifiedTime))) }), f.ownedByMe === false && t('Được chia sẻ với bạn')].filter(Boolean).join(' · ')}</span></span></button>
            {!has && <button className="icon text-mut" aria-label={t('Lưu vào danh sách') + ' ' + f.name} title={t('Lưu vào danh sách')} onClick={() => addSheets([{ name: f.name, url: linkOf(f) }])}><Pin size={18} /></button>}
          </li>) })}</ul>
        {list && (next || shown!.length < list.length) && <button className="btn mt-2 w-full" disabled={more} onClick={async () => { const n = cap + 50; setCap(n); if (next && list.length < n) { setMore(true); await load(next); setMore(false) } }}><Plus size={18} />{t('Hiện thêm tệp')}</button>}
      </>}
    </section>
  )
}
