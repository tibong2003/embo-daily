// Bố cục gọn: phần thu gọn ở Hôm nay, thanh bên đồng cỡ, nút ba chấm của dự án. node e2e/layout.mjs
import { chromium, ctxOf, done, ok } from './lib.mjs'
import { fits, nav } from './fake.mjs'
const base = process.env.URL ?? 'http://localhost:4173', b = await chromium.launch()
await Promise.all(['iphoneSE', 'ipadDoc', 'ipadPro', 'laptop'].map(async (d) => {
  const T = (x, m) => ok(x, `${d}: ${m}`), c = await ctxOf(b, d), p = await c.newPage(), errs = [], main = p.locator('main'), side = p.locator('.side'), wide = d === 'laptop' || d === 'ipadPro'
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  await p.goto(base); await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.locator('.toast .icon').click()
  const fold = (n) => main.getByRole('button', { name: n })
  T(await main.getByText('Viết caption').isVisible() && !(await main.getByText('Uống nước').count()) && !(await main.getByLabel('Lịch hôm nay').count()), 'mới mở: chỉ có việc hôm nay')
  for (const n of [/^Thói quen/, /^Tiến độ tuần/, 'Câu hôm nay', 'Lịch theo giờ']) await fold(n).click()
  T(await main.getByText('Uống nước').isVisible() && await main.getByText('Kế hoạch hôm nay').isVisible() && await main.locator('blockquote').isVisible() && await main.getByLabel('Lịch hôm nay').isVisible(), 'bấm là hiện đủ, không mất phần nào'); await fits(p, T, 'mở hết')
  await fold(/^Tiến độ tuần/).click(); await p.reload(); await main.getByText('Uống nước').waitFor(); T(!(await main.getByText('Kế hoạch hôm nay').count()), 'tải lại vẫn nhớ phần nào mở, phần nào đóng')
  if (wide) {
    const m = await side.evaluate((e) => [...e.querySelectorAll('.nav')].filter((x) => x.offsetParent).map((x) => { const s = getComputedStyle(x), g = x.querySelector('svg'); return [s.fontSize, Math.round(x.getBoundingClientRect().height), g ? Math.round(g.getBoundingClientRect().width) : 20, Math.round((g ?? x.firstElementChild).getBoundingClientRect().left)].join() }))
    T(new Set(m).size === 1, `thanh bên cùng cỡ chữ, chiều cao, biểu tượng, thẳng hàng (${[...new Set(m)].join(' | ')})`)
    T(!(await p.locator('.detail').count()), 'không có khung chi tiết trống'); await main.locator('.row [data-main]', { hasText: 'Viết caption' }).click(); T(await p.locator('.detail').isVisible(), 'bấm việc thì khung chi tiết hiện'); await p.keyboard.press('Escape')
  }
  const at = wide ? side : main, dots = (n) => at.getByRole('button', { name: 'Sửa hoặc xoá ' + n }), menu = p.getByRole('menu'); if (!wide) await nav(p, '/projects')
  await dots('Homestay | Blog').click(); await menu.waitFor(); const box = await menu.boundingBox(), v = p.viewportSize()
  T(box.x >= 0 && box.y >= 0 && box.x + box.width <= v.width && box.y + box.height <= v.height, 'bảng ba chấm nằm trọn trong màn hình')
  await p.keyboard.press('ArrowDown'); T(await p.evaluate(() => document.activeElement.textContent) === 'Xoá dự án', 'đi bằng phím mũi tên'); await p.keyboard.press('Escape'); T(!(await menu.count()) && await dots('Homestay | Blog').evaluate((e) => e === document.activeElement), 'Esc đóng bảng, trả lại vị trí')
  await dots('Homestay | Blog').click(); await p.mouse.click(v.width / 2, v.height - 100); T(!(await menu.count()), 'bấm ra ngoài thì đóng')
  if (!wide) await nav(p, '/projects')
  await p.keyboard.press('Escape'); await dots('Homestay | Blog').click(); await menu.getByText('Sửa dự án').click(); await p.locator('dialog').getByLabel('Tên', { exact: true }).fill('Homestay Đà Lạt'); await p.locator('dialog').getByRole('button', { name: 'Lưu', exact: true }).click(); await dots('Homestay Đà Lạt').waitFor(); T(true, 'sửa tên dự án từ nút ba chấm')
  await dots('Homestay Đà Lạt').click(); await menu.getByText('Xoá dự án').click(); T(await p.locator('dialog').getByText('Chỉ xoá dự án, giữ lại việc').isVisible(), 'xoá thì hỏi lại trước'); await p.locator('dialog').getByText('Chỉ xoá dự án, giữ lại việc').click(); await p.waitForTimeout(200); T(!(await dots('Homestay Đà Lạt').count()), 'xoá được dự án'); await p.locator('.toast').getByText('Hoàn tác').click(); await dots('Homestay Đà Lạt').waitFor(); T(true, 'hoàn tác xoá')
  T(!errs.length, 'không có lỗi ' + errs); await c.close()
}))
await b.close(); done()
