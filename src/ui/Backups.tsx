import { ChevronLeft, History } from 'lucide-react'
import { useEffect, useState } from 'react'
import { session, supabase, syncNow, syncWait } from '../data/session'
import { dmy, nowTime, toDay } from '../lib/dates'
import { t } from '../lib/i18n'
import { Modal } from './bits'
import { say, sheet } from './state'

interface Backup { id: number; at: string; kind: 'daily' | 'before'; changed: number }
const when = (b: Backup) => { const d = new Date(b.at); return `${nowTime(d)}, ${dmy(toDay(d))}` }
const oops = (e: unknown) => { console.warn(e); say((e as { code?: string }).code === '54000' ? t('Hôm nay đã khôi phục nhiều lần. Hãy thử lại vào ngày mai.') : t('Không làm được. Hãy kiểm tra mạng rồi thử lại.'), undefined, 'error') }
async function restore(id: number): Promise<number> {
  await syncWait() // đẩy nốt thay đổi trên máy này để bản chụp trước khi khôi phục có đủ
  const { data, error } = await (await supabase()).rpc('restore_backup', { p_id: id })
  if (error) throw error
  await syncWait().catch(() => syncNow())
  return data as number
}
export function BackupSheet() {
  const s = session.use()!, on = !!s.account && !s.needLogin, [list, setList] = useState<Backup[] | null>(null), [pick, setPick] = useState<Backup | null>(null), [busy, setBusy] = useState(false), [fail, setFail] = useState(false)
  const load = () => { setFail(false); supabase().then((c) => c.rpc('list_backups')).then(({ data, error }) => (error ? setFail(true) : setList(data as Backup[])), () => setFail(true)) }
  useEffect(() => { if (on) load() }, [on])
  const go = async (b: Backup) => {
    setBusy(true)
    try { const undo = await restore(b.id); sheet.set(null); say(t('Đã khôi phục về {x}', { x: when(b) }), () => { restore(undo).then(() => say(t('Đã quay lại như trước khi khôi phục')), oops) }) } catch (e) { oops(e); setBusy(false) }
  }
  return (
    <Modal title={t('Khôi phục bản cũ')}>
      {!on ? <><p className="text-sm text-mut">{t('Đăng nhập để có bản sao lưu mỗi ngày trên máy chủ.')}</p><button className="btn pri mt-4 w-full" onClick={() => sheet.set({ type: 'auth' })}>{t('Đăng nhập')}</button></>
        : pick ? <><button className="btn mb-3 px-3!" disabled={busy} onClick={() => setPick(null)}><ChevronLeft size={18} />{t('Chọn bản khác')}</button>
          <h3 className="text-lg font-bold">{t('Khôi phục về {x}?', { x: when(pick) })}</h3>
          <ul className="mt-2 grid list-disc gap-1 pl-5 text-sm"><li>{t('Mọi việc, dự án, thói quen, ghi chép và cài đặt trở về như lúc đó, trên mọi thiết bị.')}</li><li>{t('Những gì bạn tạo sau lúc đó được chuyển vào Thùng rác, không mất.')}</li><li>{t('Tình trạng hiện tại được chụp lại trước, nên bạn có thể quay lại.')}</li><li>{t('Tệp Excel, Word trên máy không bị ảnh hưởng.')}</li></ul>
          <button className="btn pri mt-4 w-full" disabled={busy} onClick={() => go(pick)}>{busy ? t('Đang khôi phục…') : t('Khôi phục')}</button></>
          : <><p className="mb-3 text-sm text-mut">{t('Máy chủ tự sao lưu mỗi đêm và giữ 30 ngày. Đêm nào không có gì thay đổi thì không có bản mới.')}</p>
            {fail ? <div className="card grid gap-3 p-4 text-sm">{t('Chưa tải được danh sách. Hãy kiểm tra mạng.')}<button className="btn" onClick={load}>{t('Thử lại')}</button></div>
              : !list ? <p className="py-6 text-center text-sm text-mut">{t('Đang tải…')}</p>
                : !list.length ? <p className="card p-4 text-sm">{t('Chưa có bản sao lưu nào. Bản đầu tiên sẽ có vào đêm nay.')}</p>
                  : <ul className="card overflow-hidden">{list.map((b) => <li key={b.id} className="border-b border-line last:border-0"><button className="flex min-h-14 w-full items-center gap-3 px-4 py-2" onClick={() => setPick(b)}><History size={18} className="flex-none text-leaf" /><span className="min-w-0 flex-1"><b className="block text-sm tabular-nums">{when(b)}</b><span className="block text-xs text-mut">{b.kind === 'before' ? t('Chụp ngay trước một lần khôi phục') : t('{n} mục đã thay đổi', { n: b.changed })}</span></span></button></li>)}</ul>}</>}
    </Modal>
  )
}
