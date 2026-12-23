// Vẽ các tệp PNG từ public/icon.svg bằng Chromium của Playwright
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const svg = readFileSync('public/icon.svg', 'utf8')
const b = await chromium.launch(), p = await b.newPage()
const shot = async (name, size, html, bg) => {
  await p.setViewportSize({ width: size, height: size })
  await p.setContent(`<style>*{margin:0}body{background:${bg ?? 'transparent'}}svg{display:block;width:${size}px;height:${size}px}</style>${html}`)
  await p.screenshot({ path: `public/${name}.png`, omitBackground: !bg })
}
await shot('icon-192', 192, svg); await shot('icon-512', 512, svg)
const full = svg.replace(' rx="112"', '')
await shot('apple-touch-icon', 180, full, '#1e5b3e')
await shot('maskable-512', 512, full.replace('viewBox="0 0 512 512"', 'viewBox="-64 -64 640 640"'), '#1e5b3e')
await shot('badge', 96, svg.replace(/<rect[^>]*>/, '').replace('#ff8fab', '#fff'))
await b.close()
