// Vẽ các tệp PNG từ scripts/cow3d/head.webp bằng Chromium của Playwright
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const head = `data:image/webp;base64,${readFileSync('scripts/cow3d/head.webp', 'base64')}`
const b = await chromium.launch(), p = await b.newPage()
const shot = async (name, size, html, solid) => {
  await p.setViewportSize({ width: size, height: size })
  await p.setContent(`<style>*{margin:0}svg,.i{display:block;width:${size}px;height:${size}px}.i{display:grid;place-items:center;background:linear-gradient(#36599a,#1f3a6c)}</style>${html}`)
  await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.screenshot({ path: `public/${name}.png`, omitBackground: !solid })
}
const icon = (scale, round) => `<div class="i" style="border-radius:${round}%"><img src="${head}" style="width:${scale}%"></div>`
await shot('icon-192', 192, icon(90, 22)); await shot('icon-512', 512, icon(90, 22))
await shot('apple-touch-icon', 180, icon(90, 0), true); await shot('maskable-512', 512, icon(74, 0), true)
// Android chỉ lấy hình bóng một màu cho biểu tượng nhỏ trên thanh trạng thái: mặt bò, khoét mắt và mũi
await shot('badge', 96, `<svg viewBox="16 56 480 480"><path fill="#fff" fill-rule="evenodd" d="M256 104c-96 0-156 58-156 146 0 112 62 186 156 186s156-74 156-186c0-88-60-146-156-146zM140 234a34 34 0 1 0 68 0 34 34 0 1 0-68 0zM304 234a34 34 0 1 0 68 0 34 34 0 1 0-68 0zM190 352a20 26 0 1 0 40 0 20 26 0 1 0-40 0zM282 352a20 26 0 1 0 40 0 20 26 0 1 0-40 0z"/><path fill="#fff" d="M152 128c-24-14-30-34-22-58 26 4 46 16 58 38zM360 128c24-14 30-34 22-58-26 4-46 16-58 38zM106 176c-28-20-62-16-80 10 12 36 44 50 74 40zM406 176c28-20 62-16 80 10-12 36-44 50-74 40z"/></svg>`)
await b.close()
