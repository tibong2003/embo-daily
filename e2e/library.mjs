// Thư viện, Ý tưởng, Mục tiêu, thanh điều hướng. Các trang tra cứu bìa được giả lập.
import { chromium, ctxOf, done, ok } from './lib.mjs'
const base = process.env.URL ?? 'http://localhost:4173', b = await chromium.launch(), SHOT = process.env.SHOT
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64')
const nav = async (p, u) => { await p.evaluate((u) => { history.pushState(null, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u); await p.waitForTimeout(150) }
const json = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
async function run(name) {
  const c = await ctxOf(b, name), p = await c.newPage(), T = (x, m) => ok(x, `${name}: ${m}`), errs = [], phone = name.startsWith('iphone')
  p.on('pageerror', (e) => errs.push(String(e)))
  await c.route('https://openlibrary.org/**', (r) => json(r, { docs: [{ key: '/works/OL1W', title: 'Nhà giả kim', author_name: ['Paulo Coelho'], number_of_pages_median: 228, first_publish_year: 1988, cover_i: 9 }] }))
  await c.route('https://covers.openlibrary.org/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }))
  await c.route('https://vi.wikipedia.org/**', (r) => r.fulfill({ status: 500 }))
  const wide = async (m) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); T(o <= 0, `${m}: không tràn ngang (${o})`); if (SHOT) await p.screenshot({ path: `${SHOT}/lib-${name}-${m}.png` }) }
  const small = async (m) => { const l = await p.evaluate(() => [...document.querySelectorAll('main button, dialog button, main a, main select')].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label') ?? e.innerText.slice(0, 20), Math.round(r.width), Math.round(r.height)] }).filter((x) => x[1] < 43 || x[2] < 43)); T(!l.length, `${m}: vùng chạm đủ 44px ${JSON.stringify(l.slice(0, 4))}`) }
  await p.goto(base); await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.waitForTimeout(200)
  // Đường vào: Mục khác
  await p.locator(phone ? '.tabs' : '.side').getByRole('button', { name: phone ? /^Thêm(?! việc)/ : 'Mục khác' }).click()
  await p.locator('main').getByRole('button', { name: /^Thư viện/ }).click(); T(await p.getByRole('heading', { name: 'Thư viện', exact: true }).isVisible(), 'mở Thư viện từ Mục khác')
  // Thư viện
  await p.locator('main').getByRole('button', { name: 'Thêm', exact: true }).click()
  await p.getByLabel('Tên', { exact: true }).fill('nha gia kim'); await p.getByText('Tự điền bìa và thông tin').click()
  await p.getByRole('button', { name: /Nhà giả kim/ }).click()
  const dlg = p.locator('dialog'); T(await dlg.getByLabel('Tác giả').inputValue() === 'Paulo Coelho' && await dlg.getByLabel('Tổng số trang').inputValue() === '228', 'tự điền tác giả, số trang dù một nguồn hỏng')
  await dlg.getByLabel('Đang ở trang').fill('210'); await dlg.getByRole('button', { name: '4 sao' }).click(); await dlg.getByLabel('Thêm trích dẫn').first().fill('Khi bạn khao khát điều gì đó'); await wide('nhập sách'); await small('nhập sách')
  await dlg.getByRole('button', { name: 'Đang', exact: true }).click(); await dlg.getByRole('button', { name: 'Lưu', exact: true }).click(); await p.waitForTimeout(150)
  T(await p.locator('main').getByText('210/228 trang').isVisible(), 'thẻ hiện tiến độ'); T(await p.locator('main').getByText('Khi bạn khao khát').isVisible(), 'trích dẫn chưa bấm + vẫn được lưu')
  await wide('thư viện'); await small('thư viện')
  await p.getByRole('button', { name: /Thêm 10 trang/ }).click(); await p.waitForTimeout(80); T(await p.getByText('220/228 trang').isVisible(), 'cộng 10 trang')
  await p.getByRole('button', { name: /Thêm 10 trang/ }).click(); await p.waitForTimeout(150); T((await p.locator('.toast').innerText()).includes('Đã xong: Nhà giả kim') && await p.getByRole('button', { name: 'Xong · 1' }).isVisible(), 'đủ trang thì tự sang Xong')
  await p.locator('.toast').getByText('Hoàn tác').click(); await p.waitForTimeout(150); T(await p.getByRole('button', { name: 'Đang · 1' }).isVisible(), 'hoàn tác được')
  // Ý tưởng, có ảnh
  await nav(p, '/ideas'); await p.getByLabel('Ý tưởng mới').fill('Làm video hậu trường\nQuay ở quán cà phê @tết @video')
  await p.locator('main input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG }); await p.locator('main form img').waitFor()
  await p.getByRole('button', { name: 'Lưu ý tưởng' }).click(); await p.waitForTimeout(150)
  const card = p.locator('article').first(); T((await card.innerText()).includes('@tết @video') && !(await card.locator('p').first().innerText()).includes('@'), 'tách @nhãn'); T(await card.locator('img').isVisible(), 'ảnh hiện trên thẻ')
  await wide('ý tưởng'); await small('ý tưởng')
  await p.reload(); await p.locator('article img').waitFor(); T(true, 'ảnh còn sau khi mở lại')
  await card.getByRole('button', { name: 'Thành việc' }).click(); await p.waitForTimeout(150); await p.getByText('Đã dùng (1)').click(); await p.getByRole('button', { name: 'Mở việc' }).click(); await p.waitForTimeout(150)
  T(await p.locator('.detail [data-field=title]').inputValue() === 'Làm video hậu trường' && await p.locator('.detail [data-field=note]').inputValue() === 'Quay ở quán cà phê', 'ý tưởng thành việc: dòng đầu là tên, còn lại là ghi chú')
  // Mục tiêu
  await nav(p, '/goals'); await p.getByRole('button', { name: 'Mục tiêu mới' }).click(); await dlg.getByLabel('Điều muốn đạt').fill('Đọc sách mỗi ngày')
  await dlg.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG }); await dlg.locator('img').waitFor()
  await dlg.locator('summary', { hasText: 'Thư viện' }).click(); await dlg.getByLabel('Nhà giả kim').check(); await dlg.locator('summary', { hasText: 'Dự án' }).click(); await dlg.getByLabel(/Coffee/).check(); await wide('nhập mục tiêu'); await small('nhập mục tiêu')
  await dlg.getByRole('button', { name: 'Lưu', exact: true }).click(); await p.waitForTimeout(200)
  const tile = p.locator('main li button', { hasText: 'Đọc sách mỗi ngày' }), txt = await tile.innerText(); T(/48%/.test(txt) && /2 phần/.test(txt), `% tự tính từ sách và dự án (${txt.replace(/\s+/g, ' ')})`); await wide('mục tiêu')
  await tile.click(); T(await dlg.getByText('96%').isVisible(), 'thấy % từng phần'); await dlg.getByRole('button', { name: 'Đóng' }).click()
  await nav(p, '/plan'); await p.getByLabel('Lọc theo dự án').selectOption({ label: 'Coffee | Social' }); await p.waitForTimeout(100); T(await p.getByRole('button', { name: 'Đọc sách mỗi ngày' }).isVisible(), 'trang dự án dẫn tới mục tiêu')
  // Xoá, thùng rác, tìm
  await nav(p, '/goals'); await tile.click(); await dlg.getByRole('button', { name: 'Xoá', exact: true }).click(); await nav(p, '/trash'); T(await p.getByText('Mục tiêu · xoá').isVisible(), 'mục tiêu vào Thùng rác'); await p.getByRole('button', { name: 'Khôi phục' }).click()
  await p.keyboard.press('Control+k'); await p.keyboard.type('nha gia'); await p.waitForTimeout(150); T(await dlg.getByText('Nhà giả kim').isVisible(), 'tìm toàn cục thấy sách'); await p.keyboard.press('Escape')
  // Sao lưu mang theo ảnh
  await nav(p, '/settings'); const [dl] = await Promise.all([p.waitForEvent('download'), p.getByText('Sao lưu JSON').click()]), body = JSON.parse(await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8'))
  T(Object.keys(body.images).length === 2 && body.data.media.length === 1, 'bản sao lưu có ảnh')
  const c2 = await ctxOf(b, name), p2 = await c2.newPage(); await p2.goto(base); await p2.getByText('Nhập việc từ Excel').click(); await p2.locator('dialog input[type=file]').setInputFiles(await dl.path()); await p2.waitForTimeout(400); await nav(p2, '/ideas'); await p2.getByText('Đã dùng (1)').click(); await p2.locator('article img').waitFor(); T(true, 'nhập lại thấy đủ ảnh'); await c2.close()
  // Thanh điều hướng
  await p.getByRole('button', { name: 'Sắp xếp thanh điều hướng' }).click(); await dlg.getByLabel('Ý tưởng', { exact: true }).check(); for (let i = 0; i < 5; i++) await dlg.getByRole('button', { name: 'Đưa lên: Ý tưởng' }).click(); await wide('sắp xếp'); await small('sắp xếp')
  await dlg.getByRole('button', { name: 'Xong', exact: true }).click(); const bar = await p.locator(phone ? '.tabs' : '.side').innerText().catch(() => ''); const names = await p.locator(phone ? '.tabs button' : '.side > button.nav').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label') ?? e.innerText.trim()))
  if (!phone) names.splice(0, 2) // Thêm việc, Tìm
  T(names[1] === 'Ý tưởng', `đưa Ý tưởng lên thanh (${names.slice(0, 5)})`)
  T(!errs.length, 'không có lỗi: ' + errs.slice(0, 2)); await c.close()
}
await Promise.all((process.argv[2] ? [process.argv[2]] : ['iphoneSE', 'ipadDoc', 'laptop']).map(run))
await b.close(); done()
