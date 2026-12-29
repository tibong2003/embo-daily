// Review tuần và Thống kê, đồng hồ đặt vào Chủ nhật 27/12/2026 lúc 19:30 giờ Việt Nam.
import { chromium, ctxOf, done, ok } from './lib.mjs'
const base = process.env.URL ?? 'http://localhost:4173', b = await chromium.launch(), SHOT = process.env.SHOT
const nav = async (p, u) => { await p.evaluate((u) => { history.pushState(null, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u); await p.waitForTimeout(150) }
async function run(name) {
  const c = await ctxOf(b, name), p = await c.newPage(), T = (x, m) => ok(x, `${name}: ${m}`), errs = []
  await p.clock.install({ time: new Date('2026-12-27T12:30:00Z') }); p.on('pageerror', (e) => errs.push(String(e)))
  const see = async (m) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); T(o <= 0, `${m}: không tràn ngang (${o})`); const l = await p.evaluate(() => [...document.querySelectorAll('main button, main summary, main input:not([type=checkbox]), main textarea')].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label') ?? e.innerText.slice(0, 20), Math.round(r.width), Math.round(r.height)] }).filter((x) => x[1] < 43 || x[2] < 43)); T(!l.length, `${m}: vùng chạm đủ 44px ${JSON.stringify(l.slice(0, 4))}`); if (SHOT) await p.screenshot({ path: `${SHOT}/rev-${name}-${m}.png`, fullPage: true }) }
  await p.goto(base); await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.waitForTimeout(200)
  // Thêm lịch sử: 40 việc xong trong 60 ngày qua, 3 việc tồn
  const day = (n) => new Date(Date.UTC(2026, 11, 27 + n)).toISOString().slice(0, 10), [y, m, d] = [0, 1, 2]
  const vn = (n) => { const x = day(n).split('-'); return `${x[d]}/${x[m]}/${x[y]}` }
  const csv = ['Tên công việc,Dự án,Hạn,Trạng thái', `Gửi báo cáo cũ,Coffee | Social,${vn(-9)},Chưa làm`, `Chụp ảnh sản phẩm,Coffee | Social,${vn(-3)},Chưa làm`, `Trả lời khách,,${vn(-1)},Chưa làm`].join('\n')
  await nav(p, '/settings'); await p.getByRole('button', { name: /^Nhập/ }).first().click(); await p.locator('dialog input[type=file]').setInputFiles({ name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }); await p.waitForTimeout(200); await p.locator('dialog').getByRole('button', { name: /^Nhập 3/ }).click(); await p.waitForTimeout(200)
  await nav(p, '/today'); await p.locator('main').getByRole('button', { name: 'Nhắc nhở' }).click(); const card = p.getByRole('button', { name: /review tuần và chọn 3 ưu tiên/ }); T(await card.isVisible(), 'Chủ nhật có lời nhắc ở Hôm nay'); await card.click()
  T(await p.getByText('Tuần 21/12 – 27/12').isVisible(), 'mở đúng tuần này'); await see('bước 1')
  await p.getByRole('button', { name: 'Tiếp tục', exact: true }).click(); const item = (t) => p.locator('main li.card', { hasText: t }); const n0 = await p.locator('main li.card').count(); T(n0 >= 3 && (await p.locator('main li.card').first().innerText()).includes('Gửi báo cáo cũ'), `việc trễ lâu nhất đứng đầu (${n0} việc)`); await see('bước 2')
  await item('Gửi báo cáo cũ').getByRole('button', { name: 'Dời sang thứ Hai 28/12' }).click(); await p.waitForTimeout(80); T(!(await item('Gửi báo cáo cũ').count()), 'dời xong thì rời danh sách')
  await item('Trả lời khách').getByRole('button', { name: 'Bỏ ngày' }).click(); await p.waitForTimeout(80); await item('Chụp ảnh sản phẩm').getByRole('button', { name: /^Xoá/ }).click(); await p.waitForTimeout(80); T(await p.locator('main li.card').count() === n0 - 3, 'bỏ ngày và xoá cũng khép việc lại')
  await p.getByRole('button', { name: 'Tiếp tục', exact: true }).click(); await p.getByLabel('Điều gì đã làm tốt?').fill('Chốt được lịch quay'); await see('bước 3')
  await p.reload(); T(await p.getByLabel('Điều gì đã làm tốt?').inputValue() === 'Chốt được lịch quay', 'đang viết mà tải lại vẫn còn')
  await p.getByRole('button', { name: 'Tiếp tục', exact: true }).click(); await p.getByLabel('Ưu tiên 1').fill('Hoàn thiện kịch bản Tết'); await p.getByLabel('Ưu tiên 2').fill('Gửi báo giá'); await see('bước 4')
  await p.getByRole('button', { name: 'Hoàn tất review' }).click(); await p.waitForTimeout(150); T((await p.locator('.toast').innerText()).includes('2 việc ưu tiên'), 'tạo 2 việc ưu tiên'); T(await p.locator('main').getByText('Chốt được lịch quay').first().isVisible(), 'xem lại được review'); await see('đã xong')
  await p.getByRole('button', { name: 'Hoàn thiện kịch bản Tết', exact: true }).click(); await p.waitForTimeout(150); T(await p.locator('.detail [data-field=title]').inputValue() === 'Hoàn thiện kịch bản Tết', 'ưu tiên mở ra việc thật')
  await nav(p, '/review'); await p.getByRole('button', { name: 'Sửa review này' }).click(); await nav(p, '/review?week=2026-12-21&step=3'); await p.getByRole('button', { name: 'Hoàn tất review' }).click(); await p.waitForTimeout(120); T(!(await p.locator('.toast').innerText()).includes('việc ưu tiên'), 'sửa lại không tạo việc trùng')
  await nav(p, '/today'); T(!(await card.count()), 'review xong thì hết nhắc')
  await nav(p, '/review?week=2026-12-14'); T(await p.getByRole('button', { name: 'Tiếp tục', exact: true }).isVisible(), 'review bù tuần trước được')
  await nav(p, '/review?week=2030-01-07'); T(await p.getByText('Tuần 21/12 – 27/12').isVisible(), 'tuần tương lai trong địa chỉ bị bỏ qua')
  // Thống kê
  await nav(p, '/today'); for (let i = 0; i < 3; i++) { const x = p.locator('main .row [role=checkbox][aria-checked=false]').first(); if (!(await x.count())) break; await x.click(); await p.waitForTimeout(80) }
  await nav(p, '/stats'); await see('thống kê 30'); const tile = p.locator('main .card', { hasText: 'Việc đã xong' }).first(), total = +(await tile.locator('p').nth(1).innerText())
  const chart = p.getByRole('group', { name: /Việc xong/ }); await p.getByText('Xem bảng số').first().click(); const sum = (await p.locator('table').first().locator('tbody td:nth-child(2)').allInnerTexts()).reduce((a, x) => a + +x, 0); T(total > 0 && sum === total, `bảng cộng lại đúng bằng tổng (${sum}/${total})`); await p.getByText('Xem bảng số').first().click()
  const bb = await chart.boundingBox(); if (name === 'laptop') await p.mouse.move(bb.x + bb.width - 4, bb.y + 60); else await p.touchscreen.tap(bb.x + bb.width - 4, bb.y + 60); await p.waitForTimeout(60); const tip = await chart.locator('[role=status]').innerText(); T(tip.includes('27/12') && /\d+ việc/.test(tip), `chạm vào cột đọc được số (${tip.replace(/\s+/g, ' ')})`)
  const over = await p.evaluate(() => { const s = document.querySelector('main [role=status]').getBoundingClientRect(); return s.right <= innerWidth && s.left >= 0 }); T(over, 'ô số nằm trong màn hình'); if (SHOT) await p.screenshot({ path: `${SHOT}/rev-${name}-tip.png` })
  await chart.focus(); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(40); T(await chart.locator('[role=status]').count() === 1, 'phím mũi tên đọc từng cột')
  await p.getByRole('button', { name: '90 ngày' }).click(); await p.waitForTimeout(80); T(await p.getByText('Việc xong theo tuần').isVisible(), '90 ngày gộp theo tuần'); await see('thống kê 90')
  await p.getByRole('button', { name: 'Tháng trước' }).click(); await p.waitForTimeout(60); T(await p.getByText('Thói quen tháng 11/2026').isVisible() && await p.getByRole('button', { name: 'Tháng sau' }).isEnabled(), 'xem thói quen tháng trước')
  T(!errs.length, 'không có lỗi: ' + errs.slice(0, 2)); await c.close()
}
await Promise.all((process.argv[2] ? [process.argv[2]] : ['iphoneSE', 'ipadDoc', 'laptop']).map(run))
await b.close(); done()
