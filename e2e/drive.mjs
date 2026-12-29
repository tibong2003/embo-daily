// Google Docs, Sheets chỉ đọc: node e2e/drive.mjs [máy]. Bản build phải có VITE_SUPABASE_URL=https://fake.supabase.co, VITE_GOOGLE_CLIENT_ID=123-abc.apps.googleusercontent.com; mọi trang của Google được giả lập.
import { readFileSync } from 'node:fs'
import { chromium, ctxOf, done, ok } from './lib.mjs'
import { fakeServer, fits, nav } from './fake.mjs'
const base = process.env.URL ?? 'http://localhost:4173', DOC = 'application/vnd.google-apps.document', SHEET = 'application/vnd.google-apps.spreadsheet', SHOT = process.env.SHOT, DID = '1Kich_ban-quay00000000000000001', SID = '1Bao_cao-quy4000000000000000001'
const b = await chromium.launch(), only = process.argv[2]
const safari = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }
const FILES = [
  { id: DID, name: 'Kịch bản quay tháng 1', mimeType: DOC, modifiedTime: '2026-12-28T02:00:00Z', ownedByMe: true }, { id: SID, name: 'Báo cáo doanh thu quý 4 của cả ba cửa hàng, bản gửi khách', mimeType: SHEET, modifiedTime: '2026-12-27T02:00:00Z', ownedByMe: false },
  ...Array.from({ length: 58 }, (_, i) => ({ id: 'x' + i, name: 'Tệp ' + i, mimeType: i % 2 ? DOC : SHEET, modifiedTime: '2026-11-01T02:00:00Z', ownedByMe: true })),
]
const HTML = `<html><head><style>.c1{color:#c00}</style></head><body style="padding:72pt;max-width:451pt" onload="parent.hacked=1"><h1 class="c1">Cảnh mở đầu</h1><p>Quay ở <a href="https://a.vn/x">quán</a> <a href="javascript:parent.hacked=2">xấu</a></p><script>parent.hacked=3</script><table style="width:1400px"><tr>${'<td>một ô khá dài</td>'.repeat(14)}</tr></table><img style="width:1600px" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"></body></html>`
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
/** Google giả: g.reply là cách trang đăng nhập trả lời, g.email là tài khoản được chọn, g.fail là lỗi của Drive */
async function google(c) {
  const g = { asks: [], calls: [], reply: 'ok', email: 'Thu@example.com', fail: null }
  await c.route('https://accounts.google.com/**', (r) => {
    const q = new URL(r.request().url()).searchParams; g.asks.push(q)
    r.fulfill({ status: 302, headers: { location: `${q.get('redirect_uri')}#state=${q.get('state')}&${g.reply === 'ok' ? `access_token=ma-bi-mat&token_type=Bearer&expires_in=3599&scope=${q.get('scope')}` : 'error=' + g.reply}` } })
  })
  await c.route('https://docs.google.com/**', (r) => r.fulfill({ body: 'google', contentType: 'text/html' }))
  await c.route('https://oauth2.googleapis.com/**', (r) => { g.revoked = true; r.fulfill({ status: 200, headers: cors }) })
  await c.route('https://www.googleapis.com/**', (r) => {
    const q = r.request(), u = new URL(q.url()), send = (body, status = 200, type = 'application/json') => r.fulfill({ status, headers: { ...cors, 'content-type': type }, body: type === 'application/json' ? JSON.stringify(body) : body })
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
    g.calls.push({ method: q.method(), path: u.pathname, q: u.searchParams, auth: q.headers().authorization })
    if (g.fail) return send({ error: { errors: [{ reason: g.fail[1] }] } }, g.fail[0])
    const p = u.pathname.replace('/drive/v3/', '')
    if (p === 'about') return send({ user: { emailAddress: g.email } })
    if (p === 'files') { const w = [...u.searchParams.get('q').matchAll(/name contains '([^']+)'/g)].map((m) => m[1].toLowerCase()), only = u.searchParams.get('q').match(/^mimeType='([^']+)'/)?.[1], all = FILES.filter((f) => (!only || f.mimeType === only) && w.every((x) => f.name.toLowerCase().includes(x))), from = +(u.searchParams.get('pageToken') ?? 0); return send({ files: all.slice(from, from + 50), ...(all.length > from + 50 && { nextPageToken: String(from + 50) }) }) }
    const id = p.split('/')[1], f = FILES.find((x) => x.id === id)
    if (!f) return send({ error: { errors: [{ reason: 'notFound' }] } }, 404)
    if (!p.endsWith('/export')) return send(f)
    return f.mimeType === DOC ? send(HTML, 200, 'text/html') : send(readFileSync('e2e/fixtures/bao-cao.xlsx'), 200, u.searchParams.get('mimeType'))
  })
  return g
}
for (const d of ['iphoneSE', 'ipadDoc', 'laptop'].filter((x) => !only || x === only)) {
  const T = (x, m) => ok(x, `${d}: ${m}`), srv = fakeServer(), p = await srv.open(b, d, base), c = p.context(), g = await google(c), errs = [], main = p.locator('main.page')
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Blocked script execution/.test(m.text()) && errs.push(m.text()))
  await nav(p, '/sheets')
  const link = p.getByRole('button', { name: 'Kết nối Google' }), row = (n) => p.locator('main li button', { hasText: n }).first(), shot = async (n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/dr-${n}-${d}.png` }) }
  await link.waitFor(); T((await main.innerText()).includes('Kết nối thu@example.com') && !g.asks.length, 'chưa kết nối: nêu đúng email đang đăng nhập, chưa tự chuyển sang Google')
  await shot('hoi'); await fits(p, T, 'lúc hỏi kết nối')
  g.reply = 'access_denied'; await link.click(); await p.getByRole('alert').waitFor(); T((await main.innerText()).includes('Google chưa cho phép'), 'từ chối: báo và cho thử lại')
  g.reply = 'ok'; g.email = 'khac@example.com'; await link.click(); await p.getByText('khac@example.com').waitFor(); T(!(await main.innerText()).includes('Kịch bản') && !g.calls.some((x) => x.path.endsWith('/files')), 'chọn nhầm tài khoản: không hiện tệp của tài khoản đó')
  g.email = 'Thu@example.com'; await link.click(); await row('Kịch bản').waitFor()
  const [a1, , a3] = g.asks
  T(a1.get('scope') === 'https://www.googleapis.com/auth/drive.readonly' && a1.get('login_hint') === 'thu@example.com' && a1.get('redirect_uri') === base + '/sheets', 'chỉ xin quyền đọc, gợi ý sẵn đúng Gmail'); T(a3.get('prompt') === 'select_account', 'chọn nhầm thì lần sau được chọn lại tài khoản')
  T(!p.url().includes('#') && !(await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes('ma-bi-mat'), 'mã truy cập không ở trên địa chỉ, không ghi xuống máy')
  T(g.calls.at(-1).q.get('q').startsWith(`(mimeType='${DOC}' or mimeType='${SHEET}') and trashed=false`) && g.calls.at(-1).auth === 'Bearer ma-bi-mat', 'chỉ hỏi Google Docs và Sheets')
  T((await row('Báo cáo').innerText()).includes('Được chia sẻ với bạn') && await p.locator('main li').count() === 20, 'tự hiện danh sách, ghi rõ tệp được chia sẻ')
  await shot('ds'); await fits(p, T, 'danh sách')
  const seg = (n) => p.locator('.seg button', { hasText: n }), kinds = () => p.locator('main li button .kind').evaluateAll((a) => new Set(a.map((e) => e.dataset.sheet)).size)
  T(await kinds() === 2 && (await p.locator('main li').first().boundingBox()).y < (d === 'iphoneSE' ? 330 : 420), 'danh sách ở ngay đầu trang, hai loại có màu riêng')
  await seg('Sheets').click(); await row('Báo cáo').waitFor(); T(await kinds() === 1 && !(await row('Kịch bản').count()), 'lọc chỉ Sheets'); await shot('loc')
  await seg('Docs').click(); await row('Kịch bản').waitFor(); T(await kinds() === 1 && !(await row('Báo cáo').count()), 'lọc chỉ Docs'); await seg('Tất cả').click(); await row('Báo cáo').waitFor()
  await p.getByRole('button', { name: 'Hiện thêm tệp' }).click(); await row('Tệp 57').waitFor(); T(await p.locator('main li').count() === 60 && !(await p.getByRole('button', { name: 'Hiện thêm tệp' }).count()), 'hiện hết các tệp còn lại')
  await p.getByLabel('Tìm tài liệu').fill('kịch bản'); await p.waitForFunction(() => document.querySelectorAll('main li').length === 1); T((await row('Kịch bản').innerText()).includes('Kịch bản'), 'tìm trong cả Drive theo tên'); await p.getByLabel('Tìm tài liệu').fill(''); await row('Báo cáo').waitFor()

  await row('Kịch bản').click(); const fr = p.frameLocator('iframe'); await fr.locator('h1').waitFor()
  const sb = await p.locator('iframe').getAttribute('sandbox')
  T((await fr.locator('body').innerText()).includes('Cảnh mở đầu') && !(await fr.locator('script, [contenteditable]').count()), 'bấm Docs: nội dung hiện ngay trong app, chỉ xem')
  T(!sb.includes('allow-scripts') && !sb.includes('allow-same-origin') && !(await p.evaluate(() => window.hacked)) && await fr.locator('a[href^="javascript"]').count() === 0 && await fr.locator('a[target=_blank]').count() === 1, 'mã trong tài liệu không chạy, link mở thẻ mới')
  T(await fr.locator('html').evaluate((e) => e.scrollWidth <= e.clientWidth), 'chữ vừa bề ngang màn hình'); T(await fr.locator('td').first().evaluate((e) => e.offsetWidth >= 64) && await fr.locator('img').evaluate((e) => e.naturalWidth === 1), 'bảng rộng vẫn đọc được, ảnh hiện'); T((await p.getByRole('link', { name: 'Mở bằng Google' }).getAttribute('href')) === `https://docs.google.com/document/d/${DID}/edit`, 'có nút mở bằng Google')
  await shot('doc'); await fits(p, T, 'xem Docs')
  await p.reload(); await fr.locator('h1').waitFor(); T(p.url() === base + '/view?g=' + DID && g.asks.at(-1).get('prompt') === 'none' && g.asks.length === 4, 'tải lại trang: tự kết nối lại, không hỏi, vẫn ở đúng tệp')
  await nav(p, '/sheets'); await row('Báo cáo').click(); const grid = p.locator('.fortune-cell-area'); await grid.waitFor(); await p.waitForTimeout(700)
  T(!(await p.locator('.fortune-toolbar').count()) && (await main.innerText()).includes('Chỉ xem'), 'bấm Sheets: hiện bảng, không có thanh sửa'); await shot('sheet'); await fits(p, T, 'xem Sheets')
  const look = () => p.locator('.fortune-sheet-canvas').first().evaluate((x) => x.toDataURL()), box = await grid.boundingBox(), at = [box.x + 110, box.y + 50]
  await p.mouse.click(...at); await p.waitForTimeout(200); const before = await look()
  await p.mouse.dblclick(...at); await p.keyboard.type('999'); await p.keyboard.press('Enter'); await p.keyboard.press('Delete'); await p.waitForTimeout(200); await p.mouse.click(...at); await p.waitForTimeout(300)
  T(before === await look(), 'nhấp đúp, gõ, xoá đều không đổi được ô nào')
  await p.mouse.click(...at, { button: 'right' }); await p.waitForTimeout(200); T(!/Xoá|Chèn|Dán/.test(await p.locator('.fortune-context-menu').allInnerTexts().then((x) => x.join())), 'menu chuột phải không có mục sửa'); await p.keyboard.press('Escape')
  T(g.calls.every((x) => x.method === 'GET'), 'không gửi lệnh ghi nào tới Google')

  await nav(p, '/sheets'); await p.getByRole('button', { name: 'Lưu vào danh sách Kịch bản' }).click(); await p.locator('summary', { hasText: 'Link đã lưu' }).click(); const saved = p.locator('main li a', { hasText: 'Kịch bản' }); await saved.waitFor(); T(!(await p.getByRole('button', { name: 'Lưu vào danh sách Kịch bản' }).count()), 'lưu tệp hay dùng vào danh sách')
  await p.getByRole('button', { name: 'Ngắt kết nối' }).click(); await link.waitFor(); await p.waitForTimeout(100); T(g.revoked && !(await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('embo-daily:drive')))) && !(await row('Báo cáo').count()), 'ngắt kết nối: thu lại quyền, danh sách biến mất')
  await link.click(); await row('Báo cáo').waitFor()
  g.fail = [401, 'authError']; await row('Báo cáo').click(); await link.waitFor(); T((await main.innerText()).includes('hết hạn'), 'mã bị Google huỷ: mời kết nối lại, không quay vòng'); g.fail = null; await link.click(); await grid.waitFor(); T(p.url().endsWith('/view?g=' + SID), 'kết nối lại thì về đúng tệp đang xem')
  for (const [fail, text] of [[[404, 'notFound'], 'không mở được tệp này'], [[403, 'exportSizeLimitExceeded'], 'quá lớn'], [[403, 'accessNotConfigured'], 'chưa được bật'], [[500, 'backendError'], 'Chưa tải được tệp']]) { g.fail = fail; await nav(p, '/sheets'); await nav(p, '/view?g=' + DID); await p.getByRole('alert').waitFor(); T((await main.innerText()).includes(text), 'lỗi ' + fail[1] + ': báo dễ hiểu') }
  g.fail = null; await p.getByRole('button', { name: 'Thử lại' }).click(); await fr.locator('h1').waitFor(); T(true, 'bấm Thử lại thì mở được')
  g.reply = 'interaction_required'; const n = g.asks.length; await p.goto(base + '/sheets'); await link.waitFor(); await p.waitForTimeout(600); T(g.asks.length === n + 1, 'Google đòi đăng nhập lại: hiện nút, không tự chuyển trang liên tục')
  await p.goto(base + '/sheets#state=gia&access_token=ke-gian'); await p.reload(); await p.waitForTimeout(600); T(!p.url().includes('ke-gian') && !g.calls.some((x) => x.auth.includes('ke-gian')), 'bỏ qua kết quả không do app yêu cầu')
  T(!errs.length, 'không có lỗi ' + errs); await c.close()
}
if (!only || only === 'iphoneSE') {
  const c = await ctxOf(b, 'iphone', safari), p = await c.newPage(); await google(c)
  await p.goto(base + '/sheets'); await p.getByRole('button', { name: 'Dùng thử, chưa cần tài khoản' }).click(); await p.getByText('Đăng nhập app bằng Gmail').waitFor(); ok(await p.getByRole('button', { name: 'Kết nối Google' }).count() === 0, 'chưa đăng nhập app: mời đăng nhập trước'); await c.close()
  const q = await fakeServer().open(b, 'iphone', base, safari), g = await google(q.context()); await nav(q, '/sheets'); await q.getByRole('button', { name: 'Kết nối Google' }).click(); await q.getByRole('button', { name: 'Lưu vào danh sách Báo cáo' }).click(); await q.locator('summary', { hasText: 'Link đã lưu' }).click(); await q.locator('main li a', { hasText: 'Báo cáo' }).click(); await q.locator('.fortune-cell-area').waitFor()
  ok(q.url().includes('/view?doc=') && g.asks.length === 1, 'Safari trên iPhone: link đã lưu cũng xem ngay trong app'); await q.context().close()
}
await b.close(); done()
