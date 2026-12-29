import { LogIn } from 'lucide-react'
import { useEffect } from 'react'
import { hasServer, session } from '../data/session'
import { KINDS } from '../data/types'
import { t } from '../lib/i18n'
import { ls } from '../lib/storage'
import { AuthForm } from './Settings'
import { atom, sheet } from './state'

const GUEST = 'embo-daily:guest'
/** Đã chọn dùng thử không cần tài khoản trên máy này */
const guest = atom(!!ls.get(GUEST))
/** Mở lần đầu, chưa đăng nhập và máy chưa có dữ liệu gì thì hiện màn đăng nhập trước. Ai đang có dữ liệu trên máy thì không bị chặn. */
export function useGate() {
  const s = session.use()!, trying = guest.use()
  // Đăng xuất rồi thì lần sau lại hiện màn đăng nhập
  useEffect(() => { if (s.account) { ls.del(GUEST); guest.set(false) } }, [s.account])
  return hasServer && !s.account && !trying && !KINDS.some((k) => k !== 'settings' && s.store.all(k).length)
}
export function Start() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 px-5 py-10">
      <div className="text-center"><img src="/cow.svg" alt="" width="64" height="64" className="mx-auto mb-4 rounded-2xl bg-brand" /><h1 className="text-2xl font-extrabold">Embo Daily</h1>
        <p className="mt-2 text-mut">{t('Biết ngay hôm nay làm gì. Đăng nhập để dùng cùng dữ liệu trên iPhone, iPad và laptop.')}</p></div>
      <section className="card p-4" aria-label={t('Đăng nhập')}><AuthForm /></section>
      <div className="text-center"><button className="btn w-full" onClick={() => { ls.set(GUEST, '1'); guest.set(true) }}>{t('Dùng thử, chưa cần tài khoản')}</button>
        <p className="mt-2 text-sm text-mut">{t('Dữ liệu chỉ nằm trên máy này. Đăng nhập sau vẫn mang theo được.')}</p></div>
    </main>
  )
}
/** Điện thoại, máy tính bảng không có thanh bên rộng nên nút nằm ở đầu trang Hôm nay */
export function SignIn() {
  const s = session.use()!
  return hasServer && !s.account ? <button className="btn hide-xl flex-none border-leaf! text-leaf!" onClick={() => sheet.set({ type: 'auth' })}><LogIn size={18} />{t('Đăng nhập')}</button> : null
}
