// Màu chủ đạo và hình nền động: chọn, nhớ lại, tự đổi theo mùa, tương phản đủ ở mọi bảng màu
import { chromium, ctxOf, done, ok } from './lib.mjs'
const URL = process.env.URL ?? 'http://localhost:4173', b = await chromium.launch()
const open = async (dev, extra, day) => {
  const p = await (await ctxOf(b, dev, extra)).newPage(); p.on('pageerror', (e) => ok(false, 'Lỗi trang: ' + e.message))
  if (day) await p.clock.install({ time: new Date(day + 'T09:00:00+07:00') })
  await p.goto(URL); await p.getByText('Xem thử với dữ liệu mẫu').click(); return p
}
const go = (p, u) => p.evaluate((u) => { history.pushState(null, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u)
const root = (p, k) => p.evaluate((k) => document.documentElement.dataset[k], k)

await Promise.all([
  (async () => {
    const p = await open('laptop', {}, '2026-12-29')
    ok((await root(p, 'color')) === 'tuyet' && (await p.locator('.sky[data-backdrop=bo]').count()) === 1, 'Mặc định: Xanh đêm, cuối tháng 12 có tuyết và chú bò')
    ok((await p.locator('.sky').evaluateAll((a) => a.every((x) => getComputedStyle(x).pointerEvents === 'none' && x.getAttribute('aria-hidden') === 'true'))), 'Nền không nhận chạm, trình đọc màn hình bỏ qua')
    const img = () => p.locator('.cow img').evaluate(async (x) => { await x.decode(); return x.currentSrc })
    ok((await img()).includes('cow-noel-'), 'Chú bò 3D đội mũ Noel tải được')
    await go(p, '/settings'); await p.getByRole('button', { name: 'Hồng đất' }).click(); await p.getByLabel('Hình nền động').selectOption('dao')
    ok((await root(p, 'color')) === 'dau' && (await p.locator('.sky[data-backdrop=dao]').count()) === 1, 'Chọn Hồng đất và Hoa đào đổi ngay')
    await go(p, '/'); ok(!(await img()).includes('noel'), 'Ngoài nền Noel thì bò không đội mũ'); await go(p, '/settings')
    await p.waitForTimeout(400); await p.reload(); await p.locator('.sky').waitFor()
    ok((await root(p, 'color')) === 'dau' && (await p.locator('.sky[data-backdrop=dao]').count()) === 1, 'Mở lại vẫn nhớ')
    await p.getByLabel('Hình nền động').selectOption('tat'); await go(p, '/'); ok(!(await p.locator('.sky, .cow').count()), 'Tắt thì không còn nền động')
    const bad = await p.evaluate(() => {
      const el = document.documentElement, x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), out = []
      const L = (c) => { x.fillStyle = c; x.fillRect(0, 0, 1, 1); const [r, g, b] = [...x.getImageData(0, 0, 1, 1).data].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
      const C = (a, b) => { const [m, n] = [L(a), L(b)].sort((p, q) => q - p); return (m + 0.05) / (n + 0.05) }
      for (const c of ['tuyet', 'dau', 'noel', 'la']) for (const d of ['light', 'dark']) {
        el.dataset.color = c; el.dataset.theme = d; const v = (n) => getComputedStyle(el).getPropertyValue('--' + n).trim(), test = (f, g, n) => { const r = C(f, g); if (r < 4.5) out.push(`${c}/${d} ${n} ${r.toFixed(2)}`) }
        for (const f of ['ink', 'mut', 'leaf', 'hot']) for (const g of ['bg', 'card', 'soft', 'sky1', 'ridge']) test(v(f), v(g), f + '/' + g)
        for (const f of ['ink', 'leaf']) test(v(f), v('mint'), f + '/mint')
        test('#fff', v('brand'), 'trắng/brand')
      }
      return out
    })
    ok(!bad.length, 'Tương phản chữ từ 4,5 ở cả 4 màu, sáng và tối ' + bad.join(' · '))
  })(),
  (async () => { const x = await ctxOf(b, 'iphone'); await x.route(/cow-(?!still|noel-still)[^/]*webp/, (r) => r.abort()); const p = await x.newPage(); await p.goto(URL); await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.waitForFunction(() => { const i = document.querySelector('.cow img'); return i?.currentSrc.includes('-still-') && i.naturalWidth > 0 }, null, { timeout: 5000 }).then(() => ok(true, 'Không tải được hình động thì hiện ảnh tĩnh'), () => ok(false, 'Không tải được hình động thì hiện ảnh tĩnh')) })(),
  (async () => { const p = await open('iphone', {}, '2027-02-06'); ok((await p.locator('.sky[data-backdrop=dao]').count()) === 1, 'Mùng 1 Tết tự đổi sang hoa đào') })(),
  (async () => { const p = await open('iphone', {}, '2026-07-01'); ok((await p.locator('.sky[data-backdrop=sang]').count()) === 1, 'Giữa năm là quầng sáng') })(),
  (async () => {
    const p = await open('iphoneSE', {}, '2026-12-29'), px = () => p.evaluate(() => document.querySelector('.sky canvas').toDataURL())
    const a = await px(); await p.clock.runFor(600); ok(a !== (await px()), 'Tuyết có chuyển động')
    const r = await p.evaluate(() => { const q = (x) => document.querySelector(x).getBoundingClientRect(), cow = q('.cow'), bar = q('.ledge'), h = q('h1'); return { chan: Math.round(cow.bottom - bar.top), cachChu: Math.round(cow.left - h.right), wide: document.documentElement.scrollWidth - innerWidth } })
    ok(r.chan >= 0 && r.chan <= 9 && r.cachChu >= 0, `Bò tì đúng lên thanh tiến độ, không đè lời chào ${JSON.stringify(r)}`); ok(r.wide <= 0, 'Không tràn ngang')
  })(),
  (async () => { const p = await open('iphone', { reducedMotion: 'reduce' }), px = () => p.evaluate(() => document.querySelector('.sky canvas')?.toDataURL()); await go(p, '/settings'); await p.getByLabel('Hình nền động').selectOption('bo'); await go(p, '/'); await p.waitForTimeout(300); const a = await px(); await p.waitForTimeout(400); ok(a && a === (await px()) && (await p.locator('.cow img').evaluate((x) => x.currentSrc)).includes('-still-'), 'Máy bật giảm chuyển động: nền và bò đứng yên') })(),
])
await b.close(); done()
