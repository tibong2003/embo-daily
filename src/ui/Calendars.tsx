import { CalendarDays, Copy, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { addCalendar, calendarLink, calendars, refreshCalendars, removeCalendar, setCalendarLink } from '../data/calendar'
import { session } from '../data/session'
import { t } from '../lib/i18n'
import { icalUrl } from '../lib/ics'
import { Modal } from './bits'
import { say, sheet } from './state'

const HOW: [string, string][] = [
  ['Google Calendar', 'Trên máy tính, mở calendar.google.com, vào Cài đặt, chọn lịch của bạn ở cột trái, kéo tới “Tích hợp lịch” rồi sao chép “Địa chỉ bí mật ở định dạng iCal”.'],
  ['Lịch của Apple', 'Trên iPhone, mở app Lịch, chạm Lịch, chạm chữ i cạnh lịch iCloud, bật Lịch công khai rồi Chia sẻ liên kết. Ai có link này đều xem được lịch.'],
  ['Outlook', 'Mở Outlook trên web, vào Cài đặt, Lịch, Lịch dùng chung, phần Xuất bản lịch, rồi sao chép link ICS.'],
]
const WHY: Record<string, string> = { host: 'Link này không phải của Google, Apple hay Outlook.', big: 'Lịch quá lớn để tải.', type: 'Link này không trả về lịch. Hãy sao chép lại link iCal.', net: 'Chưa tải được, sẽ tự thử lại.' }
export function CalendarSheet() {
  const c = calendars.use(), s = session.use()!, [name, setName] = useState(''), [url, setUrl] = useState(''), [busy, setBusy] = useState(false), [out, setOut] = useState<string | null | undefined>(undefined)
  const on = !!s.account && !s.needLogin
  useEffect(() => { if (!on) return; refreshCalendars().catch(() => {}); calendarLink().then(setOut, () => {}) }, [on])
  const act = async (f: () => Promise<unknown>) => { setBusy(true); try { await f() } catch (e) { console.warn(e); say((e as { code?: string }).code === '54000' ? t('Đã đủ 5 lịch. Hãy bỏ bớt một lịch.') : t('Không làm được. Hãy kiểm tra mạng rồi thử lại.'), undefined, 'error') } setBusy(false) }
  if (!on) return <Modal title={t('Nối lịch')}><p className="text-sm text-mut">{t('Đăng nhập để nối lịch, vì máy chủ tải lịch hộ bạn.')}</p><button className="btn pri mt-4 w-full" onClick={() => sheet.set({ type: 'auth' })}>{t('Đăng nhập')}</button></Modal>
  const add = () => { const u = icalUrl(url); if (!u) return say(t('Link chưa đúng. Hãy dùng link iCal của Google Calendar, Apple hoặc Outlook.'), undefined, 'error'); act(async () => { await addCalendar(name.trim() || t('Lịch của tôi'), u); setName(''); setUrl('') }) }
  return (
    <Modal title={t('Nối lịch')}>
      <h3 className="font-bold">{t('Hiện lịch của bạn trong Embo Daily')}</h3>
      <p className="mb-3 text-sm text-mut">{t('Cuộc hẹn sẽ hiện cạnh việc ở trang Hôm nay. Chỉ xem, cập nhật khoảng 15 phút một lần khi mở app.')}</p>
      {c.cals.length > 0 && <ul className="card mb-3 overflow-hidden">{c.cals.map((x) => <li key={x.id} className="flex items-center gap-2 border-b border-line pl-3 last:border-0"><CalendarDays size={18} className="flex-none text-leaf" /><span className="min-w-0 flex-1 py-2"><b className="block truncate text-sm">{x.name}</b><span className={'block text-xs ' + (x.error ? 'text-hot' : 'text-mut')}>{x.error ? t(WHY[x.error] ?? (x.error.startsWith('http') ? 'Link không còn dùng được. Hãy lấy link mới rồi nối lại.' : WHY.net)) : t('{n} cuộc hẹn trong 5 tuần tới', { n: x.occ.length })}</span></span><button className="icon text-hot" aria-label={t('Bỏ lịch') + ': ' + x.name} disabled={busy} onClick={() => act(() => removeCalendar(x.id))}><Trash2 size={18} /></button></li>)}</ul>}
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input className="field" aria-label={t('Tên lịch')} placeholder={t('Tên lịch, ví dụ Công việc')} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <input className="field" aria-label={t('Link iCal')} placeholder={t('Dán link iCal vào đây')} inputMode="url" autoCapitalize="none" autoComplete="off" maxLength={2000} value={url} onChange={(e) => setUrl(e.target.value)} />
        <div className="flex gap-2"><button className="btn pri flex-1" disabled={busy || !url.trim()}>{busy ? t('Đang tải…') : t('Nối lịch này')}</button>{c.cals.length > 0 && <button type="button" className="btn" disabled={busy} onClick={() => act(() => refreshCalendars(true))}><RefreshCw size={18} />{t('Tải lại')}</button>}</div>
      </form>
      <div className="mt-3">{HOW.map(([n, h]) => <details key={n}><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-leaf">{t('Lấy link ở {n}', { n: t(n) })}</summary><p className="pb-2 text-sm">{t(h)}</p></details>)}</div>
      <h3 className="mt-4 border-t border-line pt-4 font-bold">{t('Hiện việc của bạn trong Google, Apple hoặc Outlook')}</h3>
      <p className="mb-3 text-sm text-mut">{t('Tạo một link riêng rồi thêm vào app lịch bằng mục “Từ URL” hoặc “Đăng ký lịch”. App lịch tự tải lại, Google thường mất vài giờ.')}</p>
      {out ? <><input className="field text-sm!" readOnly aria-label={t('Link lịch của bạn')} value={out} onFocus={(e) => e.target.select()} />
        <div className="mt-2 flex flex-wrap gap-2"><button className="btn" onClick={() => navigator.clipboard.writeText(out).then(() => say(t('Đã sao chép link')), () => say(t('Không sao chép được. Hãy chọn link rồi sao chép.'), undefined, 'error'))}><Copy size={18} />{t('Sao chép')}</button><button className="btn" disabled={busy} onClick={() => act(async () => { setOut(await setCalendarLink(true)); say(t('Đã đổi link. Link cũ không dùng được nữa.')) })}>{t('Đổi link')}</button><button className="btn danger" disabled={busy} onClick={() => act(async () => setOut(await setCalendarLink(false)))}>{t('Tắt link')}</button></div>
        <p className="mt-2 text-xs text-mut">{t('Ai có link này đều xem được tên và giờ các việc của bạn. Đừng gửi cho người khác.')}</p></>
        : <button className="btn w-full" disabled={busy || out === undefined} onClick={() => act(async () => setOut(await setCalendarLink(true)))}>{t('Tạo link lịch của tôi')}</button>}
    </Modal>
  )
}
