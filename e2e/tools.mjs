// Lịch, tập trung, câu mỗi ngày, bộ lọc lưu, cỡ chữ, nút Chia sẻ, Tiếp tục trên máy khác. Cần bản build trỏ tới máy chủ giả (e2e/fake.mjs).
import { chromium, done, ok } from './lib.mjs'
import { fakeServer, fits, nav } from './fake.mjs'
const base = process.env.URL ?? 'http://localhost:4173', b = await chromium.launch(), SHOT = process.env.SHOT
const vn = (d = 0) => new Date(Date.now() + 7 * 36e5 + d * 864e5).toISOString().slice(0, 10), ics = (d, hm) => vn(d).replaceAll('-', '') + 'T' + hm + '00'
async function run(name) {
  const T = (x, m) => ok(x, `${name}: ${m}`), errs = [], feeds = []; let token = null, calls = 0, broken = false
  const S = fakeServer({
    '/rest/v1/calendar_feeds': () => feeds.map(({ id, name }) => ({ id, name })), '/rest/v1/calendar_tokens': () => ({ body: token ? { token } : null }),
    '/rpc/save_calendar': (x) => { feeds.push({ id: 'f' + feeds.length, name: x.p_name, url: x.p_url }); return feeds.at(-1).id }, '/rpc/remove_calendar': (x) => { feeds.splice(feeds.findIndex((f) => f.id === x.p_id), 1); return { body: null } },
    '/rpc/calendar_link': (x) => (token = x.p_on ? 'ab'.repeat(32) : null), '/functions/v1/calendar': () => { calls++; return { feeds: feeds.map((f) => (broken ? { id: f.id, name: f.name, error: 'http 404' } : { id: f.id, name: f.name, ics: ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:1', `DTSTART;TZID=Asia/Ho_Chi_Minh:${ics(-7, '1400')}`, 'DURATION:PT1H', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Họp khách hàng', 'LOCATION:Phòng 2', 'END:VEVENT', 'BEGIN:VEVENT', 'UID:2', `DTSTART;VALUE=DATE:${vn().replaceAll('-', '')}`, 'SUMMARY:Sinh nhật mẹ', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') })) } },
  })
  const p = await S.open(b, name, base), dlg = p.locator('dialog'), shot = (m) => SHOT && p.screenshot({ path: `${SHOT}/tool-${name}-${m}.png` }); p.on('pageerror', (e) => errs.push(String(e)))
  await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.waitForTimeout(300)
  T(!(await p.locator('main blockquote, main [aria-label="Lịch hôm nay"]').count()), 'mới mở chỉ có việc hôm nay, câu và lịch giờ thu gọn')
  await p.locator('main').getByRole('button', { name: 'Câu hôm nay' }).click(); T(await p.locator('main blockquote').isVisible(), 'có câu mỗi ngày'); await p.locator('main').getByRole('button', { name: 'Lịch theo giờ' }).click()
  // Lịch vào
  await p.getByRole('button', { name: 'Nối lịch' }).click(); await dlg.getByLabel('Link iCal').fill('https://calendar.google.com/calendar/u/0/r'); await dlg.getByRole('button', { name: 'Nối lịch này' }).click(); await p.waitForTimeout(80); T((await p.locator('.toast').innerText()).includes('Link chưa đúng') && !feeds.length, 'link thường bị từ chối, có hướng dẫn')
  await dlg.getByLabel('Tên lịch').fill('Công việc'); await dlg.getByLabel('Link iCal').fill('https://calendar.google.com/calendar/ical/a%40gmail.com/private-abc/basic.ics'); await dlg.getByRole('button', { name: 'Nối lịch này' }).click(); await dlg.getByText(/cuộc hẹn trong 5 tuần/).waitFor(); T(await dlg.getByLabel('Link iCal').inputValue() === '', 'nối được lịch'); await fits(p, T, 'nối lịch'); await shot('nối lịch')
  // Lịch ra
  await dlg.getByRole('button', { name: 'Tạo link lịch của tôi' }).click(); await dlg.getByLabel('Link lịch của bạn').waitFor(); T((await dlg.getByLabel('Link lịch của bạn').inputValue()) === `https://fake.supabase.co/functions/v1/calendar?k=${'ab'.repeat(32)}`, 'tạo link lịch ra'); await dlg.getByRole('button', { name: 'Tắt link' }).click(); await dlg.getByRole('button', { name: 'Tạo link lịch của tôi' }).waitFor(); T(token === null, 'tắt link được')
  await dlg.getByRole('button', { name: 'Đóng' }).click()
  const tl = p.getByLabel('Lịch hôm nay', { exact: true }); T(await tl.getByText('Họp khách hàng').count() === 1 && await tl.getByText('Sinh nhật mẹ').isVisible(), 'cuộc hẹn lặp và sự kiện cả ngày hiện ở Hôm nay'); await tl.getByText('Họp khách hàng').scrollIntoViewIfNeeded(); await shot('hôm nay có lịch')
  T(!JSON.stringify(await p.evaluate(() => ({ ...localStorage }))).includes('private-abc'), 'link bí mật không nằm trên máy')
  const n0 = calls; await p.reload(); await tl.getByText('Họp khách hàng').waitFor(); await p.waitForTimeout(300); T(calls === n0, 'mở lại trong 15 phút không tải lại lịch')
  broken = true; await nav(p, '/settings'); await p.getByRole('button', { name: 'Nối lịch' }).click(); await dlg.getByRole('button', { name: 'Tải lại' }).click(); await dlg.getByText('Link không còn dùng được').waitFor(); T(true, 'link chết thì báo rõ'); await dlg.getByRole('button', { name: /Bỏ lịch/ }).click(); await dlg.getByRole('button', { name: /Bỏ lịch/ }).waitFor({ state: 'detached' }); await dlg.getByRole('button', { name: 'Đóng' }).click()
  // Tập trung
  await nav(p, '/'); await p.locator('main [data-main]').first().click(); await p.waitForTimeout(150); const det = p.locator('.detail'); const g = await det.getByRole('link', { name: 'Thêm vào Google Calendar' }).getAttribute('href'); T(g.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'), 'nút Thêm vào Google Calendar')
  await det.getByRole('button', { name: 'Tập trung 25′' }).click(); await p.waitForTimeout(1200); T(/24:5\d/.test(await det.getByRole('button', { name: /Tạm dừng/ }).innerText()), 'đồng hồ chạy trong chi tiết việc'); await shot('chi tiết')
  if (name === 'iphoneSE') await det.getByRole('button', { name: 'Quay lại' }).click(); else if (name === 'laptop') await det.getByRole('button', { name: 'Đóng' }).click(); else await det.getByRole('button', { name: 'Quay lại' }).click()
  const bar = p.getByRole('region', { name: 'Tập trung' }); T(await bar.isVisible(), 'thanh tập trung ở mọi trang'); await p.evaluate(() => scrollTo(0, 400)); await p.waitForTimeout(80); T((await bar.boundingBox()).y >= 0, 'cuộn trang vẫn thấy đồng hồ'); await shot('thanh tập trung')
  await bar.getByRole('button', { name: 'Tạm dừng' }).click(); const a = await bar.getByRole('timer').innerText(); await p.waitForTimeout(1300); T(await bar.getByRole('timer').innerText() === a, 'tạm dừng đứng yên'); await bar.getByRole('button', { name: 'Chạy tiếp' }).click()
  // Hết giờ trong lúc app đóng
  await p.evaluate(() => { const f = JSON.parse(localStorage.getItem('embo-daily:focus')); localStorage.setItem('embo-daily:focus', JSON.stringify({ ...f, end: Date.now() - 5000 })) }); await p.reload(); await bar.getByText('Xong 25 phút tập trung').waitFor(); await p.waitForTimeout(700)
  const spent = [...S.rows.values()].filter((r) => r.data.focus).map((r) => r.data.focus); T(spent.length === 1 && spent[0] === 25, `cộng đúng 25 phút, một lần (${spent})`)
  await bar.getByRole('button', { name: 'Nghỉ 5′' }).click(); T(await bar.getByText('Đang nghỉ').isVisible(), 'chuyển sang nghỉ'); await bar.getByRole('button', { name: 'Dừng tập trung' }).click(); T(!(await bar.count()), 'dừng được')
  // Bộ lọc
  await nav(p, '/plan'); await p.getByLabel('Lọc theo ưu tiên').selectOption('1'); await p.getByRole('button', { name: 'Lưu bộ lọc' }).click(); T(await dlg.getByLabel('Tên bộ lọc').inputValue() === 'Ưu tiên cao', 'gợi ý tên bộ lọc'); await dlg.getByLabel('Tên bộ lọc').fill('Gấp'); await dlg.getByRole('button', { name: 'Lưu', exact: true }).click(); await p.waitForTimeout(100)
  const chip = p.getByRole('button', { name: 'Gấp', exact: true }); T(await chip.getAttribute('aria-pressed') === 'true', 'bộ lọc vừa lưu đang bật'); await fits(p, T, 'kế hoạch'); await shot('bộ lọc'); await chip.click(); await p.waitForTimeout(80); T(await p.getByLabel('Lọc theo ưu tiên').inputValue() === '', 'chạm lần nữa để bỏ lọc'); await chip.click(); T(await p.getByLabel('Lọc theo ưu tiên').inputValue() === '1', 'dùng lại bộ lọc'); await p.getByRole('button', { name: 'Xoá bộ lọc Gấp' }).click(); T(!(await chip.count()), 'xoá bộ lọc')
  // Nút Chia sẻ
  await p.goto(base + '/share?title=&text=' + encodeURIComponent('Bài hay ngày mai https://vnexpress.net/a')); await dlg.locator('textarea').waitFor(); T(await dlg.locator('textarea').inputValue() === 'Bài hay ngày mai', 'Chia sẻ mở Ghi nhanh có sẵn chữ'); T(await dlg.getByText('vnexpress.net/a').isVisible(), 'link được tách riêng'); await shot('chia sẻ'); await dlg.getByRole('button', { name: 'Lưu', exact: true }).click(); await p.waitForTimeout(600); T([...S.rows.values()].some((r) => r.data.title === 'Bài hay' && r.data.link === 'https://vnexpress.net/a'), 'việc có link')
  // Cỡ chữ
  await nav(p, '/settings'); await p.getByRole('button', { name: 'Rất lớn' }).click(); await p.waitForTimeout(100)
  for (const u of ['/', '/plan?view=list', '/plan?view=kanban', '/plan?view=week', '/plan?view=month', '/habits', '/projects', '/inbox', '/review', '/stats', '/library', '/goals', '/ideas', '/sheets', '/more', '/settings', '/trash']) { await nav(p, u); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); T(o <= 0, `cỡ rất lớn ${u} không tràn (${o})`); if (['/', '/plan?view=week', '/settings', '/review'].includes(u)) await shot('to' + u.replace(/\W/g, '_')) }
  T(parseFloat(await p.evaluate(() => getComputedStyle(document.querySelector('main h1')).fontSize)) > 30, 'chữ thật sự to lên'); await nav(p, '/settings'); await p.getByRole('button', { name: 'Vừa', exact: true }).click()
  await p.getByLabel('Câu ở trang Hôm nay').selectOption('own'); await p.getByLabel('Câu của tôi').last().fill('Từng bước một'); await nav(p, '/'); T(await p.locator('main blockquote').innerText() === '“Từng bước một”', 'câu của riêng mình')
  // Tiếp tục trên máy khác
  await nav(p, '/plan'); await p.locator('main [data-main]').first().click(); await p.waitForTimeout(100); const title = await det.locator('[data-field=title]').inputValue(); await p.evaluate(() => dispatchEvent(new Event('pagehide'))); await p.waitForTimeout(900)
  const p2 = await S.open(b, name === 'laptop' ? 'iphone' : 'laptop', base), go = p2.getByRole('button', { name: /Tiếp tục:/ }); await go.waitFor(); T((await go.innerText()).includes(title), 'máy kia thấy chỗ đang mở dở'); if (SHOT) await p2.screenshot({ path: `${SHOT}/tool-${name}-tiếp tục.png` }); await go.click(); await p2.waitForTimeout(150); T(await p2.locator('.detail [data-field=title]').inputValue() === title, 'chạm là mở đúng việc'); await nav(p2, '/'); T(!(await go.count()), 'đã mở thì không nhắc lại')
  await nav(p, '/'); T(!(await p.getByRole('button', { name: /Tiếp tục:/ }).count()), 'chính máy đó không thấy nhắc')
  T(!errs.length, 'không có lỗi: ' + errs.slice(0, 2))
}
await Promise.all((process.argv[2] ? [process.argv[2]] : ['iphoneSE', 'ipadDoc', 'laptop']).map(run))
await b.close(); done()
