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
    ok((await root(p, 'color')) === 'tuyet' && (await p.locator('.sky[data-backdrop=bo]').count()) === 1, 'Mặc định: Đêm tuyết, cuối tháng 12 có tuyết và chú bò')
    ok((await p.locator('.sky, .hills').evaluateAll((a) => a.every((x) => getComputedStyle(x).pointerEvents === 'none' && x.getAttribute('aria-hidden') === 'true'))), 'Nền không nhận chạm, trình đọc màn hình bỏ qua')
    await go(p, '/settings'); await p.getByRole('button', { name: 'Sữa dâu' }).click(); await p.getByLabel('Hình nền động').selectOption('dao')
    ok((await root(p, 'color')) === 'dau' && (await p.locator('.sky[data-backdrop=dao]').count()) === 1 && !(await p.locator('.hills').count()), 'Chọn Sữa dâu và Hoa đào đổi ngay')
    await p.waitForTimeout(400); await p.reload(); await p.locator('.sky').waitFor()
    ok((await root(p, 'color')) === 'dau' && (await p.locator('.sky[data-backdrop=dao]').count()) === 1, 'Mở lại vẫn nhớ')
    await p.getByLabel('Hình nền động').selectOption('tat'); ok(!(await p.locator('.sky, .hills').count()), 'Tắt thì không còn nền động')
    const bad = await p.evaluate(() => {
      const el = document.documentElement, x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), out = []
      const L = (c) => { x.fillStyle = c; x.fillRect(0, 0, 1, 1); const [r, g, b] = [...x.getImageData(0, 0, 1, 1).data].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
      const C = (a, b) => { const [m, n] = [L(a), L(b)].sort((p, q) => q - p); return (m + 0.05) / (n + 0.05) }
      for (const c of ['tuyet', 'dau', 'noel', 'la']) for (const d of ['light', 'dark']) {
        el.dataset.color = c; el.dataset.theme = d; const v = (n) => getComputedStyle(el).getPropertyValue('--' + n).trim(), test = (f, g, n) => { const r = C(f, g); if (r < 4.5) out.push(`${c}/${d} ${n} ${r.toFixed(2)}`) }
        for (const f of ['ink', 'mut', 'leaf', 'hot']) for (const g of ['bg', 'card', 'soft', 'sky1']) test(v(f), v(g), f + '/' + g)
        for (const f of ['ink', 'leaf']) test(v(f), v('mint'), f + '/mint')
        for (const g of ['brand', 'accent']) test('#fff', v(g), 'trắng/' + g)
      }
      return out
    })
    ok(!bad.length, 'Tương phản chữ từ 4,5 ở cả 4 màu, sáng và tối ' + bad.join(' · '))
  })(),
  (async () => { const p = await open('iphone', {}, '2027-02-06'); ok((await p.locator('.sky[data-backdrop=dao]').count()) === 1, 'Mùng 1 Tết tự đổi sang hoa đào') })(),
  (async () => { const p = await open('iphone', {}, '2026-07-01'); ok((await p.locator('.sky[data-backdrop=sang]').count()) === 1, 'Giữa năm là quầng sáng') })(),
  (async () => {
    const p = await open('iphoneSE', {}, '2026-12-29'), px = () => p.evaluate(() => document.querySelector('.sky canvas').toDataURL())
    const a = await px(); await p.clock.runFor(600); ok(a !== (await px()), 'Tuyết có chuyển động')
    await p.evaluate(() => scrollTo(0, 99999)); await p.waitForTimeout(200)
    const r = await p.evaluate(() => { const h = document.querySelector('.hills').getBoundingClientRect(), last = Math.max(...[...document.querySelectorAll('.page > :not(.hills)')].map((x) => x.getBoundingClientRect().bottom)), cow = document.querySelector('.cow').getBoundingClientRect(), tabs = document.querySelector('.tabs').getBoundingClientRect(); return { cowTop: cow.top, last, cowBottom: cow.bottom, tabs: tabs.top, bottom: h.bottom, wide: document.documentElement.scrollWidth - innerWidth } })
    ok(r.cowTop >= r.last && r.cowBottom <= r.tabs, `Chú bò nằm dưới nội dung và trên thanh điều hướng ${JSON.stringify(r)}`); ok(r.wide <= 0, 'Không tràn ngang')
  })(),
  (async () => { const p = await open('iphone', { reducedMotion: 'reduce' }), px = () => p.evaluate(() => document.querySelector('.sky canvas')?.toDataURL()); await go(p, '/settings'); await p.getByLabel('Hình nền động').selectOption('bo'); await p.waitForTimeout(200); const a = await px(); await p.waitForTimeout(400); ok(a && a === (await px()) && (await p.locator('.walk').evaluate((x) => getComputedStyle(x).animationName)) === 'none', 'Máy bật giảm chuyển động: nền đứng yên') })(),
])
await b.close(); done()
