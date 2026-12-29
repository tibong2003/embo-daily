// Tài liệu thêm bằng link: node e2e/sheets.mjs. Danh sách từ Google Drive nằm ở drive.mjs
import { chromium, ctxOf, done, ok } from './lib.mjs'
const base = process.env.URL ?? 'http://localhost:4173', F = 'https://docs.google.com/spreadsheets/d/'
const b = await chromium.launch()
for (const d of ['iphone', 'ipadNgang', 'laptop']) {
  const c = await ctxOf(b, d), p = await c.newPage(), errs = [], T = (x, m) => ok(x, `${d}: ${m}`)
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  await c.route('https://docs.google.com/**', (r) => r.fulfill({ body: 'sheet', contentType: 'text/html' }))
  await p.goto(base)
  if (d === 'iphone') { await p.locator('.tabs').getByRole('button', { name: /^Thêm/ }).last().click(); await p.getByRole('button', { name: 'Tài liệu' }).click() } else await p.locator('.side').getByRole('button', { name: 'Tài liệu' }).click()
  T(!(await p.locator('main').innerText()).includes('Nhập việc'), 'trang Tài liệu không có nút biến tệp thành việc')
  const add = async (url, name, proj) => { await p.getByRole('button', { name: 'Thêm link Google' }).click(); await p.getByLabel('Link', { exact: true }).fill(url); await p.getByLabel('Tên', { exact: true }).fill(name); if (proj) await p.locator('dialog').getByLabel('Dự án').selectOption({ label: proj }); await p.locator('dialog').getByRole('button', { name: 'Lưu' }).click(); await p.waitForTimeout(150) }
  await p.evaluate(() => { history.pushState(null, '', '/projects'); dispatchEvent(new PopStateEvent('popstate')) })
  await p.getByRole('button', { name: 'Dự án mới' }).last().click(); await p.locator('dialog').getByLabel('Tên', { exact: true }).fill('Coffee'); await p.locator('dialog').getByRole('button', { name: 'Lưu' }).click(); await p.waitForTimeout(150)
  await p.evaluate(() => { history.pushState(null, '', '/sheets'); dispatchEvent(new PopStateEvent('popstate')) })
  await add('javascript:alert(1)', 'xấu'); T(await p.getByRole('alert').isVisible(), 'chặn thứ không phải link')
  await p.getByLabel('Link', { exact: true }).fill(F + '1CCCCCCCCCCCCCCCCCCCCCCC/edit#gid=5'); await p.getByLabel('Tên', { exact: true }).fill('Báo giá khách Đà Lạt'); await p.locator('dialog').getByLabel('Dự án').selectOption({ label: 'Coffee' }); await p.locator('dialog').getByRole('button', { name: 'Lưu' }).click(); await p.waitForTimeout(150)
  await add(F + '1DDDDDDDDDDDDDDDDDDDDDDD', 'Theo dõi KOC')
  const names = () => p.locator('main li a span.font-semibold').allInnerTexts()
  await p.getByRole('button', { name: 'Ghim Báo giá' }).click(); T((await names())[0] === 'Báo giá khách Đà Lạt', 'ghim lên đầu')
  await p.getByLabel('Tìm tài liệu').fill('bao gia coffee'); T((await names()).join() === 'Báo giá khách Đà Lạt', 'tìm không dấu, theo cả dự án'); T((await p.getByRole('link', { name: 'trong Google Drive' }).getAttribute('href')) === 'https://drive.google.com/drive/search?q=bao%20gia%20coffee', 'tìm tiếp trong Google Drive'); await p.getByLabel('Tìm tài liệu').fill('')
  // Chromium giả lập iPhone vẫn là nhân Chromium nên cũng xem trong app; Safari thật được thử riêng bên dưới
  await p.locator('main li a', { hasText: 'KOC' }).click(); await p.locator('iframe').waitFor()
  T((await p.locator('iframe').getAttribute('src')).startsWith(F + '1DDDDDDDDDDDDDDDDDDDDDDD/preview') && (await p.getByRole('link', { name: 'Mở bằng Google' }).getAttribute('href')).includes('1DDDD'), 'bấm là xem ngay trong app, có nút mở bằng Google')
  if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/v-${d}.png` })
  await p.getByRole('button', { name: 'Quay lại' }).click()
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
{
  const c = await ctxOf(b, 'iphone', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }), p = await c.newPage()
  await c.route('https://docs.google.com/**', (r) => r.fulfill({ body: 'x', contentType: 'text/html' }))
  await p.goto(base + '/sheets'); await p.getByRole('button', { name: 'Thêm link Google' }).click(); await p.getByLabel('Link', { exact: true }).fill(F + '1DDDDDDDDDDDDDDDDDDDDDDD/edit'); await p.getByLabel('Tên', { exact: true }).fill('KOC'); await p.locator('dialog').getByRole('button', { name: 'Lưu' }).click()
  const [w] = await Promise.all([c.waitForEvent('page'), p.locator('main li a', { hasText: 'KOC' }).click()]); ok(w.url().includes('1DDDD'), 'iPhone Safari: mở thẳng bằng Google Sheets')
}
await b.close(); done()
