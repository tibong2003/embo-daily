// Xem tệp Excel, Word trong app và xoá hàng loạt: node e2e/files.mjs
import { chromium, ctxOf, done, ok } from './lib.mjs'
const base = process.env.URL ?? 'http://localhost:4173', fx = (n) => new URL('./fixtures/' + n, import.meta.url).pathname, SHOT = process.env.SHOT
const b = await chromium.launch()
const nav = (p, to) => p.evaluate((to) => { history.pushState(null, '', to); dispatchEvent(new PopStateEvent('popstate')) }, to)
const one = async (d) => {
  const p = await (await ctxOf(b, d)).newPage(), errs = [], T = (x, m) => ok(x, `${d}: ${m}`)
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('dialog', (x) => { errs.push('chạy mã lạ'); x.dismiss() })
  await p.goto(base + '/sheets')
  const open = async (f) => { await p.locator('main input[type=file]').setInputFiles(f); await p.waitForTimeout(150) }
  await open(fx('bao-cao.xlsx')); await p.locator('.grid-view td').first().waitFor()
  const row = async (n) => (await p.locator('.grid-view tbody tr', { has: p.locator(`th:text-is("${n}")`) }).locator('td').allInnerTexts()).join('|')
  T(await row(1) === 'Báo cáo tháng 12||||' && await row(4) === 'Facebook|12.500.000|25,6%|2026-12-24|https://a.vn/Facebook', 'xem Excel: đúng số dòng gốc, dấu nghìn, phần trăm, ngày')
  T((await row(7)).startsWith('<img src=x'), 'nội dung lạ chỉ hiện thành chữ')
  if (SHOT) await p.screenshot({ path: `${SHOT}/x-${d}.png` })
  await p.getByLabel('Tìm trong bảng').fill('tik tok'); await p.waitForTimeout(80); await p.getByLabel('Tìm trong bảng').fill('tiktok'); await p.waitForTimeout(120)
  T(await p.locator('.grid-view tbody tr').count() === 1, 'tìm trong bảng'); await p.getByLabel('Tìm trong bảng').fill('')
  await p.getByLabel('Trang tính').selectOption({ label: 'KOC' }); await p.getByRole('button', { name: 'Hiện thêm 250 dòng' }).waitFor(); T(await p.locator('.grid-view tbody tr').count() === 200, 'đổi trang tính, chỉ vẽ 200 dòng đầu')
  await p.getByRole('button', { name: 'Hiện thêm 250 dòng' }).click(); T(await p.locator('.grid-view tbody tr').count() === 450, 'hiện thêm dòng')
  T(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'trang không tràn ngang')
  await p.getByRole('button', { name: 'Quay lại' }).click(); await open(fx('ke-hoach.docx')); const w = p.frameLocator('iframe'); await w.locator('h1').waitFor()
  T(await w.locator('h1').innerText() === 'Kế hoạch Tết 2027' && await w.locator('li').count() === 2 && await w.locator('td').count() === 4 && await w.locator('strong').innerText() === 'tăng 20% đơn' && await w.locator('img').evaluate((i) => i.naturalWidth) === 192, 'xem Word: tiêu đề, danh sách, bảng, chữ đậm, ảnh')
  if (SHOT) await p.screenshot({ path: `${SHOT}/w-${d}.png` })
  await p.getByRole('button', { name: 'Quay lại' }).click(); await open({ name: 'a.csv', mimeType: '', buffer: Buffer.from('Tên,Số\nA,1\n') }); T(await row(2) === 'A|1', 'xem CSV')
  await p.getByRole('button', { name: 'Quay lại' }).click()
  for (const [n, s] of [['cu.doc', 'đời cũ'], ['a.zip', 'Chỉ xem được']]) { await open({ name: n, mimeType: '', buffer: Buffer.from('x') }); T((await p.locator('.toast').innerText()).includes(s), `${n}: báo rõ lý do`) }
  await open({ name: 'hong.docx', mimeType: '', buffer: Buffer.from('PK\x03\x04hong') }); await p.locator('main [role=alert]').waitFor(); T((await p.locator('main [role=alert]').innerText()).includes('Không đọc được'), 'tệp hỏng: báo rõ'); errs.length = 0
  await p.getByRole('button', { name: 'Quay lại' }).click(); await p.reload(); await p.locator('main li').nth(3).waitFor(); T(await p.locator('main li').count() === 4, 'tải lại trang vẫn còn tệp')
  await p.getByRole('button', { name: 'Xoá hong.docx' }).click(); await p.waitForTimeout(150); T(await p.locator('main li').count() === 3, 'xoá tệp'); await p.locator('.toast').getByText('Hoàn tác').click(); await p.waitForTimeout(150); T(await p.locator('main li').count() === 4, 'hoàn tác xoá tệp')
  await nav(p, '/plan'); T(await p.getByText('Chưa có việc nào ở đây').isVisible(), 'xem tệp không tạo ra việc nào')
  // Nhập nhầm một bảng thành nhiều dự án rồi dọn sạch
  await nav(p, '/'); await p.getByText('Nhập việc từ Excel').click(); await p.locator('dialog textarea').fill('Tên việc\tDự án\n' + Array.from({ length: 12 }, (_, i) => `Việc ${i}\tDự án ${i % 6}`).join('\n')); await p.getByRole('button', { name: 'Tiếp tục' }).click()
  T(await p.getByText('Sẽ tạo 12 việc và 6 dự án mới').isVisible(), 'cho biết trước sẽ tạo gì'); await p.getByRole('button', { name: 'Nhập 12 dòng' }).click(); await p.waitForTimeout(200)
  await nav(p, '/projects'); await p.getByRole('button', { name: 'Chọn nhiều' }).click(); await p.locator('main button.card', { hasText: 'Dự án 0' }).click(); await p.locator('main button.card', { hasText: 'Dự án 1' }).click()
  if (SHOT) await p.screenshot({ path: `${SHOT}/p-${d}.png` })
  const bar = p.getByRole('toolbar'); await bar.getByRole('button', { name: 'Xoá' }).click(); await p.getByRole('button', { name: 'Chỉ xoá dự án, giữ lại việc' }).click(); await p.waitForTimeout(150)
  T(await p.locator('main button.card').count() === 4, 'xoá 2 dự án, giữ việc'); await nav(p, '/plan?view=list'); T(await p.locator('main .row').count() === 12, 'việc vẫn còn đủ')
  await nav(p, '/projects'); await p.getByRole('button', { name: 'Chọn nhiều' }).click(); await bar.getByRole('button', { name: 'Tất cả (4)' }).click(); await bar.getByRole('button', { name: 'Xoá' }).click(); await p.getByRole('button', { name: 'Xoá dự án và 8 việc' }).click(); await p.waitForTimeout(200)
  T(await p.locator('main button.card').count() === 0, 'xoá hết dự án kèm việc'); await p.locator('.toast').getByText('Hoàn tác').click(); await p.waitForTimeout(200); T(await p.locator('main button.card').count() === 4, 'một lần hoàn tác trả lại tất cả')
  await p.locator('main button.card').first().click(); await p.getByRole('button', { name: 'Xoá dự án' }).click(); await p.getByRole('button', { name: 'Xoá dự án và 2 việc' }).click(); await p.waitForTimeout(150); T(p.url().endsWith('/projects') && await p.locator('main button.card').count() === 3, 'nút xoá ngay trên trang dự án')
  await nav(p, '/plan?view=list'); await p.getByRole('button', { name: 'Chọn nhiều' }).click(); await p.locator('main .row [data-main]').first().click(); T((await bar.innerText()).includes('1 đã chọn'), 'chọn nhiều việc bằng cách chạm')
  if (SHOT) await p.screenshot({ path: `${SHOT}/k-${d}.png` })
  await p.getByRole('button', { name: 'Tất cả (10)' }).click(); await bar.getByRole('button', { name: 'Xoá', exact: true }).click(); await p.waitForTimeout(150); T(await p.locator('main .row').count() === 0 && !(await bar.count()), 'xoá hết việc một lần')
  T(!errs.length, 'không có lỗi ' + errs)
}
await Promise.all(['iphoneSE', 'ipadDoc', 'laptop'].map(one))
await b.close(); done()
