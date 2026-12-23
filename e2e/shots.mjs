// Chụp mọi màn hình trên mọi cỡ máy, đồng thời đo tràn ngang, vùng chạm và cỡ chữ
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium, ctxOf, D, done, ok } from './lib.mjs'
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const base = process.env.URL ?? 'http://localhost:4173'
mkdirSync('e2e/shots', { recursive: true })
const b = await chromium.launch()
const one = async (name) => {
  const out = [], c = await ctxOf(b, name), p = await c.newPage()
  p.on('pageerror', (e) => out.push([false, 'pageerror ' + e.message]))
  p.on('console', (m) => m.type() === 'error' && out.push([false, 'console ' + m.text()]))
  await p.goto(base); await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.waitForTimeout(300)
  const pages = { homnay: '/', danhsach: '/plan?view=list', kanban: '/plan?view=kanban', tuan: '/plan?view=week', thang: '/plan?view=month', hopthu: '/inbox', thoiquen: '/habits', duan: '/projects', them: '/more', caidat: '/settings', rac: '/trash', tailieu: '/sheets', thuvien: '/library', ytuong: '/ideas', muctieu: '/goals', review: '/review', reviewghi: '/review?step=2', thongke: '/stats' }
  const check = async (n) => {
    await p.waitForTimeout(150); await p.screenshot({ path: `e2e/shots/${name}-${n}.png` })
    const r = await p.evaluate(() => {
      const bad = [], vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0' }
      const touch = matchMedia('(pointer: coarse)').matches
      for (const e of document.querySelectorAll('button, a, select, input, summary')) { if (!vis(e) || !touch || e.type === 'checkbox' || e.closest('svg')) continue; const r = e.getBoundingClientRect(); if (r.height < 43.5 || r.width < 35) bad.push(`chạm nhỏ ${Math.round(r.width)}x${Math.round(r.height)} ${(e.ariaLabel || e.textContent).slice(0, 30)}`) }
      for (const e of document.querySelectorAll('body *')) if (e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && vis(e) && parseFloat(getComputedStyle(e).fontSize) < 13) bad.push('chữ nhỏ: ' + e.textContent.slice(0, 30))
      return { over: document.documentElement.scrollWidth - innerWidth, bad: [...new Set(bad)].slice(0, 6) }
    })
    if (r.over > 0) out.push([false, `${n}: tràn ngang ${r.over}px`])
    r.bad.forEach((x) => out.push([false, `${n}: ${x}`]))
    await p.evaluate(axe)
    const v = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 130) + ' | ' + (n.any[0]?.message ?? '').slice(0, 120)).join(' || ')}`)))
    v.forEach((x) => out.push([false, `${n}: axe ${x}`]))
  }
  const nav = (u) => p.evaluate((u) => { history.pushState(null, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u)
  for (const [n, u] of Object.entries(pages)) { await nav(u); await check(n) }
  await nav('/'); await p.getByText('Viết caption 3 post tuần này').first().click(); await check('chitiet')
  await nav('/'); await p.getByRole('button', { name: 'Thêm việc', exact: true }).first().click()
  await p.locator('dialog textarea').fill('Gửi brief chụp ảnh thứ 6 9h #coffee !cao nhắc trước 1 ngày'); await check('ghinhanh')
  if (name === 'iphone' || name === 'laptop') { await p.keyboard.press('Escape'); await p.evaluate(() => (document.documentElement.dataset.theme = 'dark')); await check('toi'); for (const n of ['danhsach', 'tuan', 'caidat', 'thuvien', 'ytuong', 'muctieu', 'review', 'thongke']) { await nav(pages[n]); await check('toi-' + n) } }
  await c.close()
  return [name, out]
}
// Hai máy một lúc, để số đo không bị nhiễu vì quá tải
async function some(l, k, f) { const out = [], q = [...l.entries()]; await Promise.all(Array.from({ length: k }, async () => { for (let x; (x = q.shift()); ) out[x[0]] = await f(x[1]) })); return out }
const list = process.argv[2] ? [process.argv[2]] : Object.keys(D)
for (const [n, out] of await some(list, 2, one)) { console.log(n); if (!out.length) ok(true, 'mọi màn hình sạch'); [...new Map(out.map((o) => [o[1], o])).values()].forEach((o) => ok(...o)) }
await b.close(); done()
