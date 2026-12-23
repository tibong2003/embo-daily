// Máy rất chậm: gõ xong tải lại trang ngay thì chữ vẫn phải còn.
import { chromium, ctxOf, done, ok } from './lib.mjs'
const b = await chromium.launch(), base = process.env.URL ?? 'http://localhost:4173'
await Promise.all(['iphoneSE', 'laptop', 'iphone'].map(async (n) => {
  const c = await ctxOf(b, n), p = await c.newPage(); let bad = 0, all = 0
  await p.goto(base); await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.waitForTimeout(400)
  await p.goto(base + '/review?step=2'); const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 12 })
  for (let i = 0; i < 6; i++) { const v = 'x' + Math.random(), f = p.getByLabel('Điều gì đã làm tốt?'); await f.fill(v); await p.reload(); await f.waitFor(); await p.waitForTimeout(500); all++; if (await f.inputValue() !== v) bad++ }
  ok(!bad, `${n}: mất ${bad}/${all}`); await c.close()
}))
await b.close(); done()
