import { ls } from '../lib/storage'

/** Chọn tệp bằng cửa sổ của Google. Quyền drive.file: app chỉ thấy đúng những tệp người dùng chọn. */
const CLIENT = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined, KEY = import.meta.env.VITE_GOOGLE_API_KEY as string | undefined
export const hasGoogle = !!(CLIENT && KEY)
export interface Picked { id: string; name: string; url: string }
const STATE = 'embo-daily:google', PATH = '/sheets'

// Mã truy cập chỉ nằm trong bộ nhớ, không ghi xuống máy và không gửi về máy chủ của app
let token: { v: string; until: number } | null = null
export let returned: 'ok' | 'denied' | null = null
export const clearReturned = () => { returned = null }

/** Chạy trước mọi thứ khác lúc mở trang: lấy kết quả Google trả về rồi xoá khỏi thanh địa chỉ. */
export function readReturn(hash = location.hash) {
  const p = new URLSearchParams(hash.slice(1)), saved = ls.get(STATE)
  if (location.pathname !== PATH || !p.get('state')) return
  history.replaceState(null, '', PATH)
  ls.del(STATE)
  if (!saved || p.get('state') !== saved) return
  if (!p.get('access_token')) { returned = 'denied'; return }
  token = { v: p.get('access_token')!, until: Date.now() + (+(p.get('expires_in') ?? 3600) - 60) * 1000 }
  returned = 'ok'
}
/** Chuyển trang thay vì mở cửa sổ mới: app trên màn hình chính iOS không nhận được kết quả từ cửa sổ mới. */
function askGoogle() {
  const state = crypto.randomUUID()
  ls.set(STATE, state)
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: CLIENT!, redirect_uri: location.origin + PATH, response_type: 'token', scope: 'https://www.googleapis.com/auth/drive.file', state }))
}
let lib: Promise<any> | null = null
const load = () => (lib ??= new Promise((ok, no) => {
  const s = document.createElement('script')
  s.src = 'https://apis.google.com/js/api.js'
  s.onload = () => (window as any).gapi.load('picker', { callback: () => ok((window as any).google.picker), onerror: no })
  s.onerror = no
  document.head.append(s)
}).catch((e) => { lib = null; throw e }))

/** Trả về các tệp đã chọn; rỗng nếu người dùng đóng cửa sổ; null nếu đang chuyển sang trang xin quyền. */
export async function pickSheets(lang: string): Promise<Picked[] | null> {
  if (!token || Date.now() > token.until) { askGoogle(); return null }
  const g = await load()
  return new Promise((ok) => {
    const view = new g.DocsView(g.ViewId.DOCS).setMimeTypes(['spreadsheet', 'document', 'presentation'].map((x) => 'application/vnd.google-apps.' + x).join()).setMode(g.DocsViewMode.LIST)
    new g.PickerBuilder().setAppId(CLIENT!.split('-')[0]).setDeveloperKey(KEY!).setOAuthToken(token!.v).setOrigin(location.origin).setLocale(lang)
      .enableFeature(g.Feature.MULTISELECT_ENABLED).addView(view).setSize(Math.min(innerWidth, 1050), Math.min(innerHeight, 650))
      .setCallback((r: any) => {
        if (r.action === 'picked') ok((r.docs ?? []).map((d: any) => ({ id: d.id, name: d.name, url: d.url })))
        else if (r.action === 'cancel') ok([])
      }).build().setVisible(true)
  })
}
