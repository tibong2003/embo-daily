import { driveQuery, sameEmail } from '../lib/drive'
import { ls } from '../lib/storage'
import { filesSaved } from './files'
import { session } from './session'

/** Xem Google Docs, Sheets của đúng tài khoản đang đăng nhập app. Quyền drive.readonly: chỉ đọc, không sửa hay xoá được gì. */
const CLIENT = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined, SCOPE = 'https://www.googleapis.com/auth/drive.readonly'
export const hasGoogle = !!CLIENT
export interface DriveFile { id: string; name: string; mimeType: string; modifiedTime?: string; ownedByMe?: boolean; webViewLink?: string }
/** need: cần bấm kết nối (lại); other: chọn nhầm tài khoản; gone: không mở được tệp; big: quá 10 MB; setup: dự án Google chưa bật Drive API; moving: đang chuyển sang Google */
export class DriveError extends Error { constructor(public why: 'need' | 'denied' | 'other' | 'gone' | 'big' | 'setup' | 'moving' | 'net', public email = '') { super(why) } }
const STATE = 'embo-daily:google', PATH = '/sheets', flag = (id: string) => 'embo-daily:drive:' + id

// Mã truy cập chỉ nằm trong bộ nhớ, không ghi xuống máy và không gửi về máy chủ của app
let token: { v: string; until: number; acc: string; ok?: boolean } | null = null
let returned: 'ok' | 'denied' | 'fail' | null = null, at = 0
const account = () => session.get()?.account ?? null
/** Đang có mã còn hạn: tải lại được mà không phải ghé qua trang Google */
export const fresh = () => !!token && Date.now() < token.until && token.acc === account()?.id
export const connected = () => { const a = account(); return hasGoogle && !!a && !!ls.get(flag(a.id)) }

/** Chạy trước mọi thứ khác lúc mở trang: lấy kết quả Google trả về, xoá khỏi thanh địa chỉ, trả về trang người dùng đang xem dở. */
export function readReturn(hash = location.hash): string | null {
  const p = new URLSearchParams(hash.slice(1)), raw = ls.get(STATE)
  if (location.pathname !== PATH || !p.get('state')) return null
  history.replaceState(null, '', PATH)
  ls.del(STATE)
  let s: { state: string; acc: string; back: string }
  try { s = JSON.parse(raw ?? '') } catch { return null }
  if (p.get('state') !== s.state) return null
  at = Date.now()
  const v = p.get('access_token')
  if (v && (p.get('scope') ?? SCOPE).split(' ').includes(SCOPE)) {
    token = { v, until: at + (+(p.get('expires_in') ?? 3600) - 60) * 1000, acc: s.acc }; returned = 'ok'; ls.set(flag(s.acc), '1')
  } else returned = v || p.get('error') === 'access_denied' ? 'denied' : 'fail'
  return /^\/(sheets|view)\b/.test(s.back) ? s.back : null
}
/** Chuyển trang thay vì mở cửa sổ mới: app trên màn hình chính iOS không nhận được kết quả từ cửa sổ mới. */
export async function connect(o: { back?: string; prompt?: 'none' | 'select_account' } = {}) {
  const a = account()
  if (!a) return
  await filesSaved() // tệp Excel, Word vừa sửa phải ghi xong đã
  const state = crypto.randomUUID()
  ls.set(STATE, JSON.stringify({ state, acc: a.id, back: o.back ?? PATH }))
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: CLIENT!, redirect_uri: location.origin + PATH, response_type: 'token', scope: SCOPE, state, ...(o.prompt !== 'select_account' && { login_hint: a.email }), ...(o.prompt && { prompt: o.prompt }) }))
}
const revoke = (v: string) => { fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token: v }) }).catch(() => {}) }
export function disconnect() {
  const a = account()
  if (a) ls.del(flag(a.id))
  if (token) revoke(token.v)
  token = null; returned = null
}

async function call(path: string, q: Record<string, string>): Promise<Response> {
  let r: Response
  try { r = await fetch('https://www.googleapis.com/drive/v3/' + path + '?' + new URLSearchParams(q), { headers: { authorization: 'Bearer ' + token!.v } }) } catch { throw new DriveError('net') }
  if (r.ok) return r
  const why = await r.json().then((x) => x?.error?.errors?.[0]?.reason as string | undefined, () => undefined)
  console.warn('Google Drive', r.status, why)
  if (r.status === 401) { token = null; throw new DriveError('need') }
  throw new DriveError(why === 'exportSizeLimitExceeded' ? 'big' : why === 'accessNotConfigured' ? 'setup' : r.status === 404 || why === 'cannotExportFile' || why === 'insufficientFilePermissions' ? 'gone' : 'net')
}
/** Có mã còn hạn và đúng tài khoản. Đã kết nối từ trước mà mã hết hạn thì tự xin lại, không hỏi gì; vừa xin lại không được thì mới cần người dùng bấm. */
async function ready(back: string) {
  const a = account()
  if (!a) throw new DriveError('need')
  if (token && token.acc !== a.id) token = null
  if (!token || Date.now() > token.until) {
    token = null
    if (returned === 'denied') { returned = null; throw new DriveError('denied') }
    if (!connected()) throw new DriveError('need')
    if (!navigator.onLine) throw new DriveError('net')
    if (returned === 'fail' || Date.now() - at < 60_000) throw new DriveError('need')
    await connect({ back, prompt: 'none' })
    throw new DriveError('moving')
  }
  if (token.ok) return
  const { user } = await (await call('about', { fields: 'user(emailAddress)' })).json()
  if (!sameEmail(user.emailAddress, a.email)) { disconnect(); throw new DriveError('other', user.emailAddress) }
  if (token) token.ok = true
}
const ALL = { supportsAllDrives: 'true' }, FIELDS = 'id,name,mimeType,modifiedTime,ownedByMe,webViewLink'
export async function listDrive(q: string, only?: string, page?: string): Promise<{ files: DriveFile[]; next?: string }> {
  await ready(PATH)
  const r = await (await call('files', { q: driveQuery(q, only), orderBy: 'recency desc', pageSize: '50', fields: `nextPageToken,files(${FIELDS})`, includeItemsFromAllDrives: 'true', ...ALL, ...(page && { pageToken: page }) })).json()
  return { files: r.files ?? [], next: r.nextPageToken }
}
export async function driveFile(id: string, back: string): Promise<DriveFile> {
  await ready(back)
  return (await call('files/' + encodeURIComponent(id), { fields: FIELDS, ...ALL })).json()
}
export const exportFile = (id: string, mimeType: string) => call(`files/${encodeURIComponent(id)}/export`, { mimeType })
