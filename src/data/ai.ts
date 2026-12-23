import { settings } from './actions'
import { session, supabase } from './session'
import { t } from '../lib/i18n'
import { atom } from '../ui/state'

/** Máy chủ có bật trợ lý không. Chưa có khoá hoặc chưa đăng nhập thì app không hiện gì về AI. */
export const aiReady = atom(false)
let asked = ''
export async function checkAi() {
  const s = session.get(), id = s?.account && !s.needLogin ? s.account.id : ''
  if (!id) { asked = ''; aiReady.set(false); return }
  if (asked === id || !navigator.onLine) return
  asked = id
  const { data, error } = await (await supabase()).functions.invoke('assistant', { body: { kind: 'status' } })
  if (error) asked = ''
  aiReady.set(!error && data?.on === true)
}
export interface Answers { steps: { steps: { text: string; minutes: number }[] }; plan: { picks: { n: number; why: string }[]; note: string }; week: { summary: string } }
/** Hỏi trợ lý; lỗi trả về dưới dạng câu nói được cho người dùng */
export async function askAi<K extends keyof Answers>(kind: K, input: unknown): Promise<Answers[K]> {
  const why: Record<string, string> = { limit: t('Hôm nay bạn đã dùng hết lượt trợ lý. Ngày mai có lượt mới.'), refused: t('Trợ lý không trả lời được nội dung này.'), failed: t('Trợ lý chưa đưa ra được gợi ý. Hãy thử lại.'), off: t('Trợ lý đang tạm tắt.') }
  let data: any
  try { const r = await (await supabase()).functions.invoke('assistant', { body: { kind, input, lang: settings().lang } }); if (r.error) throw r.error; data = r.data } catch (e) { console.warn('trợ lý', e); throw new Error(t('Không gọi được trợ lý. Hãy kiểm tra mạng rồi thử lại.')) }
  if (!data?.result) throw new Error(why[data?.error] ?? t('Trợ lý đang bận. Hãy thử lại sau ít phút.'))
  return data.result
}
