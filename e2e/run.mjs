// Thao tác thật trên bản build: node e2e/run.mjs (cần `npm run build && npm run preview` chạy ở cổng 4173)
import { chromium, ctxOf, done, drag, ok, touch } from './lib.mjs'
const base = process.env.URL ?? 'http://localhost:4173'
const b = await chromium.launch()
const open = async (name, extra) => { const c = await ctxOf(b, name, extra), p = await c.newPage(); if (name === 'ipadNgang') await p.clock.install({ time: new Date(new Date().toISOString().slice(0, 10) + 'T03:05:00Z') }) /* 10:05 ở VN: vị trí khung giờ và thẻ Tiếp theo đổi theo giờ */; p.setDefaultTimeout(6000); p.on('pageerror', (e) => ok(false, name + ' pageerror: ' + e.message)); await p.goto(base); await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.getByRole('button', { name: 'Lên kế hoạch' }).waitFor(); return p }
const nav = async (p, u) => { await p.evaluate((u) => { history.pushState(null, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u); await p.waitForTimeout(120) }
const row = (p, s) => p.locator('main .row', { hasText: s }).first()
const toast = (p) => p.locator('.toast').innerText().catch(() => '')

async function phone() {
  const p = await open('iphone'), log = []
  const T = (c, m) => { if (process.env.V) console.log(c, m); log.push([c, 'iPhone: ' + m]) }
  // Ghi nhanh: chạm +, gõ, Lưu
  await p.locator('.tabs').getByRole('button', { name: 'Thêm việc' }).tap()
  T(await p.evaluate(() => document.activeElement?.tagName === 'TEXTAREA'), 'chạm + là con trỏ vào ô nhập ngay')
  await p.keyboard.type('Gọi khách mai 9h #coffee !cao'); await p.getByRole('button', { name: 'Lưu', exact: true }).tap(); await p.waitForTimeout(150)
  T((await toast(p)).includes('Đã thêm, hạn'), 'ghi nhanh một câu')
  await nav(p, '/plan?view=list'); T(await row(p, 'Gọi khách').getByText('Coffee | Social').isVisible(), 'gắn đúng dự án có sẵn, tìm không dấu')
  // Vuốt
  let r = row(p, 'Viết caption'), o = await r.boundingBox()
  await touch(p, o.x + 60, o.y + 20, o.x + 220, o.y + 22); T((await toast(p)).includes('Đã xong'), 'vuốt phải để xong')
  await p.waitForTimeout(300) /* Chromium bỏ cú chạm ngay sau cú vuốt */; await p.locator('.toast').getByText('Hoàn tác').tap(); await p.waitForTimeout(100); T(await row(p, 'Viết caption').getByRole('checkbox').getAttribute('aria-checked') === 'false', 'hoàn tác')
  await p.evaluate(() => scrollTo(0, 0)); o = await row(p, 'Viết caption').boundingBox()
  await touch(p, o.x + 260, o.y + 20, o.x + 90, o.y + 22); T(await p.locator('dialog', { hasText: 'Dời việc' }).isVisible(), 'vuốt trái để dời')
  await p.locator('dialog').getByRole('button', { name: /Ngày mai/ }).tap(); await p.waitForTimeout(100); T((await toast(p)).includes('Đã dời'), 'dời sang mai')
  // Cuộn dọc không kích hoạt gì
  o = await row(p, 'Chốt key').boundingBox(); await touch(p, 200, o.y + 20, 200, o.y - 150); T(!(await p.locator('dialog').count()) && !(await p.locator('[role=toolbar]').count()), 'cuộn dọc không kích hoạt vuốt')
  // Nhấn giữ
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400); o = await row(p, 'Chốt key').boundingBox()
  await touch(p, o.x + 120, o.y + 20, o.x + 120, o.y + 20, 500); T(await p.getByText('1 đã chọn').isVisible(), 'nhấn giữ để chọn nhiều')
  await row(p, 'Gọi khách').locator('[data-main]').tap(); T(await p.getByText('2 đã chọn').isVisible(), 'chạm tiếp để chọn thêm')
  await p.getByLabel('Đổi ưu tiên').selectOption('3'); await p.waitForTimeout(100); T(await row(p, 'Chốt key').getByText('Thấp').isVisible() && await row(p, 'Gọi khách').getByText('Thấp').isVisible(), 'sửa hàng loạt')
  // Kéo bằng ngón tay trên màn Tuần
  await nav(p, '/plan?view=week'); await p.waitForTimeout(150)
  const card = p.locator('.tcard', { hasText: 'Chốt key' }); await card.scrollIntoViewIfNeeded(); const a = await card.boundingBox(), d = await p.locator('[data-date="2026-12-24"], [data-date]').nth(3).boundingBox()
  const before = await card.evaluate((e) => e.closest('[data-date]').dataset.date)
  await touch(p, a.x + 80, a.y + 15, d.x + 80, Math.min(d.y + 20, 780), 450); const after = await card.evaluate((e) => e.closest('[data-date]').dataset.date); T(before !== after, `kéo thẻ bằng ngón tay đổi ngày (${before} → ${after})`)
  // Thói quen
  await nav(p, '/'); await p.locator('main').getByRole('button', { name: /^Thói quen/ }).tap(); const w = p.getByRole('button', { name: /Uống nước: 0\/8/ }); await w.scrollIntoViewIfNeeded(); await w.tap(); await p.waitForTimeout(80); T(await p.getByRole('button', { name: /Uống nước: 1\/8/ }).isVisible(), 'thói quen có số lượng cộng dần một chạm')
  await p.getByRole('button', { name: 'Đọc sách 20 phút' }).tap(); await p.waitForTimeout(80); T(await p.getByRole('button', { name: 'Đọc sách 20 phút' }).getAttribute('aria-pressed') === 'true', 'tick thói quen')
  await p.context().close(); return log
}
async function pad() {
  const p = await open('ipadNgang'), log = [], T = (c, m) => log.push([c, 'iPad: ' + m])
  await p.locator('main').getByRole('button', { name: 'Lịch theo giờ' }).tap(); await p.waitForTimeout(150); const r = await row(p, 'Viết caption').boundingBox()
  const slot = await p.evaluate(() => { const box = document.querySelector('[aria-label="Các khung giờ"]'), q = box.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + 200 } })
  await touch(p, r.x + 100, r.y + 20, slot.x, slot.y, 450); T((await toast(p)).includes('Đã xếp vào lịch'), 'kéo việc vào khung giờ bằng ngón tay')
  await row(p, 'Viết caption').locator('[data-main]').tap(); const f = p.locator('[data-field=note]'); await f.fill('đang viết dở')
  await p.setViewportSize({ width: 820, height: 1180 }); await p.waitForTimeout(100); T(await f.inputValue() === 'đang viết dở' && await f.isVisible(), 'xoay dọc không mất ghi chú đang viết')
  await p.setViewportSize({ width: 507, height: 1180 }); await p.waitForTimeout(100); T(await f.isVisible() && await p.locator('.tabs').isVisible(), 'chia đôi màn hình chuyển về một cột')
  await p.setViewportSize({ width: 1180, height: 820 }); await nav(p, '/plan?view=week'); const seven = () => p.locator('[data-date]').nth(6).evaluate((e) => e.getBoundingClientRect().right <= (document.querySelector('.detail')?.getBoundingClientRect().left ?? innerWidth) + 1)
  T(!(await p.locator('.detail').count()) && await seven(), 'chưa mở việc nào: không có khung trống, màn Tuần đủ 7 ngày'); await p.locator('main [data-task-id]').first().tap(); await p.locator('.detail').waitFor(); T(await seven(), 'màn Tuần thấy đủ 7 ngày cạnh khung chi tiết')
  await p.context().close(); return log
}
async function laptop() {
  const p = await open('laptop'), log = [], T = (c, m) => log.push([c, 'Laptop: ' + m]), K = (k) => p.keyboard.press(k)
  await K('n'); T(await p.locator('dialog textarea').isVisible(), 'N mở ghi nhanh'); await p.keyboard.type('Báo cáo tuần thứ 6'); await K('Enter'); await p.waitForTimeout(100); T(!(await p.locator('dialog').count()), 'Enter để lưu')
  await nav(p, '/plan?view=list'); await K('j'); await K('j'); const id = await p.evaluate(() => document.activeElement.closest('[data-task-id]')?.dataset.taskId); T(!!id, 'J di chuyển')
  const cur = p.locator(`main [data-task-id="${id}"]`)
  await K('1'); await p.waitForTimeout(80); T(await cur.getByText('Cao', { exact: true }).isVisible(), '1 đổi ưu tiên Cao')
  await K('e'); await p.waitForTimeout(120); T(await p.evaluate(() => document.activeElement.dataset.field === 'title'), 'E sửa tên'); await p.keyboard.type(' (sửa)'); await K('Escape'); T((await cur.innerText()).includes('(sửa)'), 'tên lưu ngay')
  await K('Control+Enter'); await p.waitForTimeout(80); T((await toast(p)).includes('Đã xong'), 'Ctrl+Enter xong'); await K('Escape'); await K('Control+z'); await p.waitForTimeout(80); T((await toast(p)).includes('Đã hoàn tác'), 'Ctrl+Z hoàn tác')
  await K('Control+k'); await p.keyboard.type('khach duyet'); await p.waitForTimeout(150); T((await p.locator('[role=option]').first().innerText()).includes('Chờ khách duyệt'), 'Ctrl+K tìm không dấu'); await K('Enter'); await p.waitForTimeout(100); T(await p.locator('.detail [data-field=title]').inputValue() === 'Chờ khách duyệt concept reels', 'Enter mở kết quả')
  await K('?'); T(await p.locator('dialog', { hasText: 'Phím tắt' }).isVisible(), '? xem phím tắt'); await K('Escape')
  await p.mouse.click(700, 5)
  const m = p.locator('main .row [data-main]'); await m.nth(0).click({ modifiers: ['Control'] }); await m.nth(2).click({ modifiers: ['Shift'] }); T(await p.getByText('3 đã chọn').isVisible(), 'Shift + nhấp chọn dải'); await K('Escape')
  await nav(p, '/plan?view=kanban'); const card = p.locator('.tcard', { hasText: 'Danh sách 20 KOC' }); await drag(p, card, p.getByRole('region', { name: 'Đang làm' })); T(await p.getByRole('region', { name: 'Đang làm' }).getByText('Danh sách 20 KOC').isVisible(), 'kéo thẻ Kanban đổi trạng thái')
  await nav(p, '/plan?view=week'); const c2 = p.locator('.tcard', { hasText: 'Viết bài SEO' }); await drag(p, c2, p.locator('[data-date]').nth(6)); T(await p.locator('[data-date]').nth(6).getByText('Viết bài SEO').isVisible(), 'kéo việc sang ngày khác')
  // Lặp lại
  await K('n'); await p.keyboard.type('Tưới cây hằng ngày'); await K('Enter'); await nav(p, '/plan?view=list'); await row(p, 'Tưới cây').getByRole('checkbox').click(); await p.waitForTimeout(100); T((await toast(p)).includes('Lần sau'), 'việc lặp sinh lần sau'); T(await p.locator('main .row:not(details:not([open]) *)', { hasText: 'Tưới cây' }).count() >= 1, 'lần sau hiện trong danh sách')
  // Xoá, thùng rác
  await row(p, 'Báo cáo').hover(); await row(p, 'Báo cáo').getByRole('button', { name: 'Xoá' }).click(); await nav(p, '/trash'); await p.getByRole('button', { name: 'Khôi phục' }).first().click(); await nav(p, '/plan?view=list'); T(await row(p, 'Báo cáo').isVisible(), 'xoá rồi khôi phục từ thùng rác')
  // CSV dán từ Google Sheet
  await nav(p, '/settings'); await p.getByRole('button', { name: 'Nhập dữ liệu' }).click(); await p.getByLabel('Dán bảng vào đây').fill('Tên công việc\tDự án\tDeadline\tTrạng thái\nViệc từ Sheet\tKhách Mới\t30/12/2026\tĐang làm\nViệc thứ hai\tKhách Mới\t\tĐã xong'); await p.getByRole('button', { name: 'Tiếp tục' }).click(); await p.getByRole('button', { name: 'Nhập 2 dòng' }).click(); await p.waitForTimeout(150); T(await row(p, 'Việc từ Sheet').getByText('Khách Mới').isVisible() && await p.locator('.side').getByText('Khách Mới').count() === 1, 'nhập từ Google Sheet, tạo dự án một lần')
  await nav(p, '/settings'); const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Sao lưu JSON' }).click()]); const file = await dl.path()
  const c3 = await ctxOf(b, 'laptop'), q = await c3.newPage(); await q.goto(base); await q.getByText('Nhập việc từ Excel').click(); await q.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: (await import('node:fs')).readFileSync(file) }); await q.waitForTimeout(200); await nav(q, '/plan?view=list'); T(await row(q, 'Việc từ Sheet').isVisible(), 'sao lưu JSON rồi nhập lại trên máy khác'); await c3.close()
  // Ngoại tuyến
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500); await p.reload(); await p.context().setOffline(true); await p.reload(); await p.locator('main h1').waitFor(); await nav(p, '/plan?view=list'); await K('n'); await p.keyboard.type('Ghi lúc mất mạng'); await K('Enter'); await p.waitForTimeout(100); await p.reload(); await p.locator('main h1').waitFor(); await p.waitForTimeout(150); T(await row(p, 'Ghi lúc mất mạng').isVisible(), 'mất mạng vẫn mở được app, ghi việc và còn nguyên sau khi tải lại')
  await p.context().setOffline(false)
  await nav(p, '/settings'); await p.getByRole('button', { name: 'English' }).click(); await p.waitForTimeout(100); T(await p.getByRole('heading', { name: 'Settings' }).isVisible(), 'đổi sang tiếng Anh')
  await p.context().close(); return log
}
async function perf() {
  const c = await ctxOf(b, 'laptop'), p = await c.newPage(), log = [], T = (x, m) => log.push([x, 'Tải nặng: ' + m])
  await p.goto(base); await p.getByText('Nhập việc từ Excel').click()
  const rows = ['Tên công việc,Dự án,Hạn,Trạng thái', ...Array.from({ length: 10000 }, (_, i) => `Công việc số ${i},Dự án ${i % 12},${(i % 28) + 1}/${(i % 12) + 1}/2027,${i % 3 ? 'Chưa làm' : 'Đã xong'}`)].join('\n')
  await p.locator('dialog input[type=file]').setInputFiles({ name: 'lon.csv', mimeType: 'text/csv', buffer: Buffer.from(rows) }); await p.waitForTimeout(300); await p.getByRole('button', { name: /Nhập 10000/ }).click(); await p.locator('main .row').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(3000)
  const t0 = Date.now(); await p.reload(); await p.locator('main .row').first().waitFor(); T(Date.now() - t0 < 1500, `mở app với 10.000 việc: ${Date.now() - t0} ms`)
  const ms = await p.evaluate(async () => { const c = document.querySelector('main .row [role=checkbox]'), t = performance.now(); c.click(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); return Math.round(performance.now() - t) }); T(ms < 100, `tick một việc: ${ms} ms`)
  await p.keyboard.press('Control+k'); const s = await p.evaluate(async () => { const i = document.querySelector('dialog input'), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, t = performance.now(); set.call(i, 'cong viec so 9876'); i.dispatchEvent(new Event('input', { bubbles: true })); while (!document.querySelector('[role=option]')?.textContent.includes('9876')) await new Promise((r) => setTimeout(r, 4)); return Math.round(performance.now() - t) }); T(s < 200, `tìm trong 10.000 việc: ${s} ms`)
  await c.close(); return log
}
const only = process.argv[2], jobs = { phone, pad, laptop, perf }
for (const r of await Promise.allSettled(Object.entries(jobs).filter(([k]) => !only || k === only).map(([, f]) => f()))) r.status === 'fulfilled' ? r.value.forEach((x) => ok(...x)) : ok(false, String(r.reason).slice(0, 500))
await b.close(); done()
