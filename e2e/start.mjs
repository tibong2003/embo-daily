// Màn đăng nhập lúc mở lần đầu và nút Đăng nhập dễ thấy: node e2e/start.mjs. Bản build phải có VITE_SUPABASE_URL=https://fake.supabase.co
import { chromium, ctxOf, done, ok } from './lib.mjs'
import { fakeServer, fits, nav } from './fake.mjs'
const base = process.env.URL ?? 'http://localhost:4173', SHOT = process.env.SHOT, b = await chromium.launch()
await Promise.all(['iphoneSE', 'ipadDoc', 'laptop'].map(async (d) => {
  const T = (x, m) => ok(x, `${d}: ${m}`), c = await ctxOf(b, d), p = await c.newPage(), errs = [], S = fakeServer(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }, shot = (n) => SHOT && p.screenshot({ path: `${SHOT}/st-${n}-${d}.png` })
  let good = false
  await c.routeWebSocket(/fake\.supabase\.co/, () => {})
  await c.route('https://fake.supabase.co/**', (r) => {
    const u = r.request().url(), exp = Math.floor(Date.now() / 1000) + 864000, b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
    if (u.includes('/verify')) return good ? r.fulfill({ headers: cors, body: JSON.stringify({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: S.user.id, role: 'authenticated', exp })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 864000, expires_at: exp, user: S.user }) }) : r.fulfill({ status: 403, headers: cors, body: '{"code":"otp_expired","msg":"x"}' })
    r.fulfill({ headers: cors, body: u.includes('/rest/') ? '[]' : '{}' })
  })
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(base); await p.getByLabel('Email').waitFor(); T(!(await p.locator('.side, .tabs').count()), 'mở lần đầu: màn đăng nhập, ô email sẵn đó'); await shot('mo'); await fits(p, T, 'màn đăng nhập')
  await p.getByRole('button', { name: 'Dùng thử, chưa cần tài khoản' }).click(); await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.waitForTimeout(200)
  const login = p.getByRole('button', { name: 'Đăng nhập', exact: true }).filter({ visible: true }); T(await login.count() === 1, 'dùng thử: luôn có đúng một nút Đăng nhập dễ thấy'); await shot('thu'); await fits(p, T, 'dùng thử')
  const box = await login.boundingBox(), v = p.viewportSize(); T(box.y >= 0 && box.y + box.height <= v.height, 'nút nằm trong màn hình đầu, không phải cuộn')
  await p.reload(); await login.waitFor(); T(!(await p.getByLabel('Email').count()), 'mở lại không hỏi nữa')
  await login.click(); const dlg = p.locator('dialog'); await dlg.getByLabel('Email').fill('thu@example.com'); await dlg.getByRole('button', { name: 'Gửi mã đăng nhập' }).click(); await dlg.getByLabel('Mã 6 số').fill('111111'); await dlg.getByRole('alert').waitFor(); T(true, 'mã sai: báo lỗi')
  good = true; await dlg.getByLabel('Mã 6 số').fill('123456'); await dlg.waitFor({ state: 'detached' }); T(await p.locator('main').getByText('Viết caption').isVisible() && !(await login.count()), 'đăng nhập: mang theo việc đã ghi, nút biến mất')
  await nav(p, '/settings'); await p.getByRole('button', { name: 'Đăng xuất' }).click(); await p.getByLabel('Email').waitFor(); T(true, 'đăng xuất: về màn đăng nhập')
  await p.getByLabel('Email').fill('thu@example.com'); await p.getByRole('button', { name: 'Gửi mã đăng nhập' }).click(); await p.getByLabel('Mã 6 số').fill('123456'); await p.locator('.shell').waitFor(); T(true, 'đăng nhập ngay từ màn đầu')
  T(!errs.length, 'không có lỗi ' + errs); await c.close()
}))
await b.close(); done()
