// Mục Bảng tính: node e2e/sheets.mjs. GOOGLE=1 khi bản build có VITE_GOOGLE_CLIENT_ID=123-abc.apps.googleusercontent.com, VITE_GOOGLE_API_KEY=k; trang của Google được giả lập.
import { chromium, ctxOf, done, ok } from './lib.mjs'
const base = process.env.URL ?? 'http://localhost:4173', G = !!process.env.GOOGLE, F = 'https://docs.google.com/spreadsheets/d/'
const b = await chromium.launch()
const fake = `window.gapi={load:(n,o)=>o.callback()};(()=>{const log=window.__pick={};class V{constructor(i){log.view=i}setMode(){return this}}class B{build(){return{setVisible:()=>setTimeout(()=>log.cb({action:'loaded'})||log.cb(window.__cancel?{action:'cancel'}:{action:'picked',docs:[{id:'A',name:'Lịch đăng bài',url:'${F}1AAAAAAAAAAAAAAAAAAAAAAA/edit?usp=drive_web'},{id:'B',name:'Ngân sách Tết',url:'${F}1BBBBBBBBBBBBBBBBBBBBBBB/edit'}]}),50)}}setCallback(f){log.cb=f;return this}}for(const m of['setAppId','setDeveloperKey','setOAuthToken','setOrigin','setLocale','enableFeature','addView','setSize'])B.prototype[m]=function(...a){log[m]=a;return this};window.google={picker:{DocsView:V,PickerBuilder:B,ViewId:{SPREADSHEETS:'spreadsheets'},DocsViewMode:{LIST:'list'},Feature:{MULTISELECT_ENABLED:'multi'}}}})()`
for (const d of ['iphone', 'ipadNgang', 'laptop']) {
  const c = await ctxOf(b, d), p = await c.newPage(), errs = [], T = (x, m) => ok(x, `${d}: ${m}`)
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  await c.route('https://docs.google.com/**', (r) => r.fulfill({ body: 'sheet', contentType: 'text/html' }))
  await c.route('https://apis.google.com/js/api.js', (r) => r.fulfill({ body: fake, contentType: 'text/javascript' }))
  let ask, deny = false
  await c.route('https://accounts.google.com/**', (r) => { ask = new URL(r.request().url()).searchParams; r.fulfill({ status: 302, headers: { location: `${ask.get('redirect_uri')}#state=${ask.get('state')}&${deny ? 'error=access_denied' : 'access_token=tok&token_type=Bearer&expires_in=3599'}` } }) })
  await p.goto(base)
  if (d === 'iphone') { await p.locator('.tabs').getByRole('button', { name: /^Thêm/ }).last().click(); await p.getByRole('button', { name: 'Bảng tính' }).click() } else await p.locator('.side').getByRole('button', { name: 'Bảng tính' }).click()
  T(await p.getByRole('button', { name: 'Nhập việc từ Excel' }).isVisible(), 'có nút nhập Excel ngay trên trang')
  if (G) {
    await p.getByRole('button', { name: 'Thêm Sheet' }).click(); await p.locator('main li').nth(1).waitFor()
    const k = await p.evaluate(() => window.__pick)
    T(ask.get('scope') === 'https://www.googleapis.com/auth/drive.file' && ask.get('redirect_uri') === base + '/sheets' && k.setOAuthToken[0] === 'tok' && k.setAppId[0] === '123' && k.view === 'spreadsheets', 'chỉ xin quyền tệp được chọn, mở đúng cửa sổ Sheet')
    T(await p.locator('main li').count() === 2, 'thêm 2 Sheet từ Google')
    T(!p.url().includes('#') && !(await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes('tok'), 'mã truy cập không còn trên địa chỉ và không ghi xuống máy')
    ask = null; await p.getByRole('button', { name: 'Thêm Sheet' }).click(); await p.waitForTimeout(300)
    T(!ask && await p.locator('main li').count() === 2 && (await p.locator('.toast').innerText()).includes('đã có'), 'lần sau không hỏi quyền lại, không thêm trùng')
    deny = true; await p.reload(); await p.getByRole('button', { name: 'Thêm Sheet' }).click(); await p.waitForTimeout(700)
    T((await p.locator('.toast').innerText()).includes('chưa cho phép'), 'người dùng từ chối: báo và gợi ý dán link')
    await p.goto(base + '/sheets#state=gia&access_token=ke-gian'); await p.reload(); await p.waitForTimeout(400)
    T(!(await p.evaluate(() => window.__pick)) && !p.url().includes('ke-gian'), 'bỏ qua kết quả không do app yêu cầu')
  }
  const add = async (url, name, proj) => { await p.getByRole('button', { name: G ? 'Dán link' : 'Thêm Sheet' }).click(); await p.getByLabel('Link').fill(url); await p.getByLabel('Tên', { exact: true }).fill(name); if (proj) await p.locator('dialog').getByLabel('Dự án').selectOption({ label: proj }); await p.locator('dialog').getByRole('button', { name: 'Lưu' }).click(); await p.waitForTimeout(150) }
  await p.evaluate(() => { history.pushState(null, '', '/projects'); dispatchEvent(new PopStateEvent('popstate')) })
  await p.getByRole('button', { name: 'Dự án mới' }).last().click(); await p.locator('dialog').getByLabel('Tên', { exact: true }).fill('Coffee'); await p.locator('dialog').getByRole('button', { name: 'Lưu' }).click(); await p.waitForTimeout(150)
  await p.evaluate(() => { history.pushState(null, '', '/sheets'); dispatchEvent(new PopStateEvent('popstate')) })
  await add('javascript:alert(1)', 'xấu'); T(await p.getByRole('alert').isVisible(), 'chặn thứ không phải link')
  await p.getByLabel('Link').fill(F + '1CCCCCCCCCCCCCCCCCCCCCCC/edit#gid=5'); await p.getByLabel('Tên', { exact: true }).fill('Báo giá khách Đà Lạt'); await p.locator('dialog').getByLabel('Dự án').selectOption({ label: 'Coffee' }); await p.locator('dialog').getByRole('button', { name: 'Lưu' }).click(); await p.waitForTimeout(150)
  await add(F + '1DDDDDDDDDDDDDDDDDDDDDDD', 'Theo dõi KOC')
  const names = () => p.locator('main li a span.font-semibold').allInnerTexts()
  await p.getByRole('button', { name: 'Ghim Báo giá' }).click(); T((await names())[0] === 'Báo giá khách Đà Lạt', 'ghim lên đầu')
  await p.getByLabel('Tìm bảng tính').fill('bao gia coffee'); T((await names()).join() === 'Báo giá khách Đà Lạt', 'tìm không dấu, theo cả dự án'); T((await p.getByRole('link', { name: 'trong Google Drive' }).getAttribute('href')) === 'https://drive.google.com/drive/search?q=type%3Aspreadsheet%20bao%20gia%20coffee', 'tìm tiếp trong Google Drive'); await p.getByLabel('Tìm bảng tính').fill('')
  const [w] = await Promise.all([c.waitForEvent('page'), p.locator('main li a', { hasText: 'KOC' }).click()]); T(w.url().includes('1DDDD') && !(await w.evaluate(() => window.opener)), 'bấm là mở Sheet ở trang mới'); await w.close()
  await p.waitForTimeout(200); T((await p.locator('main li', { hasText: 'KOC' }).innerText()).match(/Mở \d/), 'ghi lần mở gần nhất')
  if (process.env.SHOT) { await p.waitForTimeout(4500); await p.screenshot({ path: `${process.env.SHOT}/s-${d}.png` }) }
  const over = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), small = await p.locator('main button, main a').evaluateAll((a) => a.filter((x) => x.offsetParent && (x.offsetHeight < 44 || x.offsetWidth < 44)).length)
  T(!over && !small, 'không tràn ngang, mọi nút đủ to để chạm')
  await p.reload(); await p.waitForTimeout(300); T((await names()).includes('Theo dõi KOC'), 'tải lại trang vẫn còn')
  await p.getByRole('button', { name: 'Sửa Báo giá' }).click(); await p.locator('dialog').getByRole('button', { name: 'Xoá' }).click(); await p.waitForTimeout(150); T(!(await names()).includes('Báo giá khách Đà Lạt'), 'xoá'); await p.locator('.toast').getByText('Hoàn tác').click(); await p.waitForTimeout(150); T((await names()).includes('Báo giá khách Đà Lạt'), 'hoàn tác xoá')
  await p.evaluate(() => { history.pushState(null, '', '/projects'); dispatchEvent(new PopStateEvent('popstate')) }); await p.locator('main .card', { hasText: 'Coffee' }).click(); T(await p.locator('main').getByRole('link', { name: 'Báo giá' }).isVisible(), 'hiện trong trang dự án')
  T(!errs.length, 'không có lỗi ' + errs)
  await c.close()
}
await b.close(); done()
