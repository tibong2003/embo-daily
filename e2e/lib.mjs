import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
let pw
try { pw = createRequire(import.meta.url)('playwright') } catch { pw = createRequire(execSync('npm root -g').toString().trim() + '/x.js')('playwright') }
export const { chromium, devices } = pw
export const D = {
  iphoneSE: { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true },
  iphone: { viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true },
  ipadDoc: { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true },
  ipadNgang: { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true },
  ipadPro: { viewport: { width: 1366, height: 1024 }, hasTouch: true, isMobile: true },
  laptop: { viewport: { width: 1280, height: 800 } },
  desktop: { viewport: { width: 1920, height: 1080 } },
}
export const ctxOf = async (b, name, extra = {}) => { const c = await b.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', ...D[name], ...extra }); c.setDefaultTimeout(8000); return c }
let fails = 0
export const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ✓ ' : '  ✗ ') + m) }
export const done = () => { console.log(fails ? `\n${fails} lỗi` : '\nTất cả đạt'); process.exitCode = fails ? 1 : 0 }
/** Kéo bằng chuột qua nhiều bước để cảm biến kéo-thả nhận ra */
export async function drag(p, from, to) {
  const a = await from.boundingBox(), b = await to.boundingBox()
  await p.mouse.move(a.x + a.width / 2, a.y + 14); await p.mouse.down()
  await p.mouse.move(a.x + a.width / 2 + 12, a.y + 20, { steps: 3 })
  await p.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2), { steps: 10 }); await p.waitForTimeout(80); await p.mouse.up(); await p.waitForTimeout(80)
}
/** Cử chỉ chạm thật qua CDP: swipe hoặc nhấn giữ */
export async function touch(p, x, y, x2, y2, hold = 0) {
  const c = await p.context().newCDPSession(p), at = (X, Y) => [{ x: X, y: Y }]
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(x, y) }); await p.waitForTimeout(hold)
  if (x2 !== x || y2 !== y) for (let i = 1; i <= 12; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x + ((x2 - x) * i) / 12, y + ((y2 - y) * i) / 12) }); await p.waitForTimeout(12) }
  await p.waitForTimeout(60); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(350) // Chromium bỏ cú chạm đến ngay sau cú vuốt
}
