// Kiểm tra với máy chủ Supabase thật chạy cục bộ (npx supabase start), xem README phần "Kiểm thử".
// URL: bản build có VITE_SUPABASE_URL trỏ tới máy chủ cục bộ; MAIL: hộp thư thử (Mailpit)
import { chromium, ctxOf, done, ok } from './lib.mjs'
const base = process.env.URL ?? 'http://localhost:4174', mail = process.env.MAIL ?? 'http://127.0.0.1:54324'
const b = await chromium.launch(), run = Date.now().toString(36)
const A = `a-${run}@example.com`, B = `b-${run}@example.com`
const code = async (to, skip = 0) => { for (let i = 0; i < 60; i++) { const j = await (await fetch(`${mail}/api/v1/search?query=${encodeURIComponent('to:' + to)}`)).json(); if (j.messages?.length > skip) { const m = await (await fetch(`${mail}/api/v1/message/${j.messages[0].ID}`)).json(); return (m.Text + m.HTML).match(/\b\d{6}\b/)[0] } await new Promise((r) => setTimeout(r, 200)) } throw Error('không có thư cho ' + to) }
const open = async (dev) => { const c = await ctxOf(b, dev), p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => ok(false, dev + ': ' + e.message)); await p.goto(base); return p }
const nav = (p, u) => p.evaluate((u) => { history.pushState(null, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u)
const login = async (p, email, skip = 0) => {
  await p.waitForTimeout(1200) // máy chủ giới hạn khoảng cách giữa hai lần xin mã
  await nav(p, '/settings'); await p.getByRole('button', { name: /Đăng nhập/ }).first().click()
  await p.locator('dialog input[type=email]').fill(email); await p.getByRole('button', { name: 'Gửi mã đăng nhập' }).click(); await p.getByLabel('Mã 6 số').waitFor()
  await p.getByLabel('Mã 6 số').fill(await code(email, skip)); await p.locator('dialog').waitFor({ state: 'detached' })
}
const add = async (p, s) => { await p.locator('main h1').first().click(); await p.keyboard.press('n'); await p.locator('dialog textarea').fill(s); await p.keyboard.press('Enter'); await p.locator('dialog').waitFor({ state: 'detached' }) }
const row = (p, s) => p.locator('main .row', { hasText: s }).first()
const see = async (p, s, ms = 5000) => { const t = Date.now(); await row(p, s).waitFor({ timeout: ms }).catch(() => {}); return (await row(p, s).count()) ? Date.now() - t : null }

const lap = await open('laptop')
await add(lap, 'Việc ghi trước khi đăng nhập hôm nay'); await login(lap, A); ok((await lap.locator('.toast').innerText()).includes('mang theo 1 việc'), 'đăng nhập bằng mã email, mang theo việc đã ghi trên máy')
const ph = await open('iphone'); await login(ph, A, 1); await nav(ph, '/plan?view=list'); await nav(lap, '/plan?view=list')
ok(await see(ph, 'Việc ghi trước'), 'máy thứ hai thấy dữ liệu của tài khoản')
let ms = (await add(lap, 'Từ laptop hôm nay'), await see(ph, 'Từ laptop')); ok(ms !== null && ms < 5000, `laptop → iPhone: ${ms} ms`)
await row(ph, 'Từ laptop').getByRole('checkbox').tap(); const t = Date.now(); await lap.waitForFunction(() => ![...document.querySelectorAll('main .row [role=checkbox][aria-checked=false]')].some((x) => x.getAttribute('aria-label').includes('Từ laptop')), null, { timeout: 5000 }).then(() => ok(true, `tick trên iPhone → laptop: ${Date.now() - t} ms`), () => ok(false, 'tick trên iPhone → laptop'))
// Hai máy cùng mất mạng, sửa hai trường khác nhau của cùng một việc
await lap.context().setOffline(true); await ph.context().setOffline(true)
await row(lap, 'Việc ghi trước').locator('[data-main]').click(); await lap.locator('[data-field=title]').fill('Tên mới từ laptop'); await lap.waitForTimeout(700)
await row(ph, 'Việc ghi trước').locator('[data-main]').tap(); await ph.locator('[data-field=note]').fill('Ghi chú từ iPhone'); await ph.waitForTimeout(700)
await lap.context().setOffline(false); await lap.waitForTimeout(800); await ph.context().setOffline(false)
await lap.waitForFunction(() => document.querySelector('[data-field=note]')?.value === 'Ghi chú từ iPhone', null, { timeout: 8000 }).catch(() => {})
await ph.waitForFunction(() => document.querySelector('[data-field=title]')?.value === 'Tên mới từ laptop', null, { timeout: 8000 }).catch(() => {})
ok(await lap.locator('[data-field=note]').inputValue() === 'Ghi chú từ iPhone' && await ph.locator('[data-field=title]').inputValue() === 'Tên mới từ laptop', 'sửa ngoại tuyến trên hai máy được gộp, không mất bên nào')
// Tài khoản khác
const pad = await open('ipadNgang'); await login(pad, B, 0); await nav(pad, '/plan?view=list'); await pad.waitForTimeout(1500)
ok(await pad.locator('main .row').count() === 0, 'tài khoản khác không thấy gì')
await add(pad, 'Bí mật của B hôm nay'); await lap.waitForTimeout(1500); ok(!(await see(lap, 'Bí mật của B', 300)), 'việc của B không sang A')
// Mở lại lúc mất mạng: không bị báo hết phiên
await lap.evaluate(() => navigator.serviceWorker.ready); await lap.reload(); await lap.waitForTimeout(500); await lap.context().setOffline(true); await lap.reload(); await lap.locator('main .row').first().waitFor(); ok(!(await lap.getByText('Phiên đăng nhập đã hết').count()), 'mở lại lúc mất mạng vẫn dùng được'); await lap.context().setOffline(false)
// Đăng xuất rồi xoá tài khoản
lap.on('dialog', (d) => d.accept()); ph.on('dialog', (d) => d.accept()); await nav(lap, '/settings'); await lap.getByRole('button', { name: /^Đăng xuất/ }).first().click(); await lap.waitForTimeout(1200)
if (await lap.locator('dialog').count()) { await lap.locator('dialog').getByRole('button').first().click(); await lap.waitForTimeout(1000) }
ok(!(await lap.evaluate(async () => (await indexedDB.databases()).some((d) => d.name.startsWith('embo-daily-') && d.name !== 'embo-daily-local'))), 'đăng xuất xoá dữ liệu khỏi máy')
await login(lap, A, 2); await nav(lap, '/plan?view=list'); ok(await see(lap, 'Tên mới từ laptop'), 'đăng nhập lại lấy về đủ dữ liệu')
await b.close(); done()
