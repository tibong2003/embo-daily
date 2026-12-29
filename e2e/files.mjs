// Mở, sửa tệp Excel, Word trong app và xoá hàng loạt: node e2e/files.mjs
import { readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import { chromium, ctxOf, done, ok } from './lib.mjs'
const base = process.env.URL ?? 'http://localhost:4173', fx = (n) => new URL('./fixtures/' + n, import.meta.url).pathname, SHOT = process.env.SHOT
const b = await chromium.launch()
const nav = (p, to) => p.evaluate((to) => { history.pushState(null, '', to); dispatchEvent(new PopStateEvent('popstate')) }, to)
const one = async (d) => {
  const p = await (await ctxOf(b, d)).newPage(), errs = [], T = (x, m) => ok(x, `${d}: ${m}`)
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('dialog', (x) => { errs.push('chạy mã lạ'); x.dismiss() })
  await p.goto(base + '/sheets')
  const open = async (f) => { await p.locator('main input[type=file]').setInputFiles(f); await p.waitForTimeout(150) }
  const back = () => p.getByRole('button', { name: 'Quay lại' }).click(), saved = () => p.getByText('Đã lưu trên máy này').waitFor(), touch = d !== 'laptop'
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  const save = async () => { await p.evaluate(() => { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }) }); const x = p.waitForEvent('download'); await p.getByRole('button', { name: 'Tải về' }).click(); return unzipSync(readFileSync(await (await x).path())) }, xml = (z, n) => strFromU8(z[n])
  // ---- Bảng tính
  const cv = p.locator('.sheet-editor canvas').first(), fx1 = p.locator('.fortune-fx-input'), box = p.locator('.fortune-name-box')
  /** Bấm vào ô theo toạ độ trong bản mẫu: cột A rộng 160, các dòng cao 21 */
  const at = async (x, y, twice) => { const a = await p.locator('.fortune-cell-area').boundingBox(); if (twice && !touch) return p.mouse.dblclick(a.x + x, a.y + y); for (let i = 0; i < (twice ? 2 : 1); i++) { touch ? await p.touchscreen.tap(a.x + x, a.y + y) : await p.mouse.click(a.x + x, a.y + y); await p.waitForTimeout(twice ? 70 : 150) } }
  await open(fx('bieu-do.xlsx')); await cv.waitFor(); await p.waitForTimeout(400)
  T(!(await wide()), 'bảng tính không làm trang tràn ngang')
  await at(180, 50); T(await box.innerText() === 'B2' && await fx1.innerText() === '12500000', 'chạm để chọn ô')
  if (touch) T(await p.evaluate(() => document.querySelector('.luckysheet-cell-input').inputMode) === 'none', 'chạm một lần không bật bàn phím')
  await p.waitForTimeout(450); await at(180, 50, true); await p.waitForTimeout(150)
  if (touch) T(await p.evaluate(() => document.querySelector('.luckysheet-cell-input').inputMode) === 'text', 'chạm hai lần để sửa')
  await p.keyboard.press('Control+A'); await p.keyboard.type('1.500.000'); await p.keyboard.press('Enter'); await saved()
  if (SHOT) await p.screenshot({ path: `${SHOT}/x-${d}.png` })
  let z = await save(), s1 = xml(z, 'xl/worksheets/sheet1.xml')
  T(/<c r="B2"[^>]*><v>1500000<\/v>/.test(s1) && /<c r="B5"[^>]*><f>SUM\(B2:B4\)<\/f><v>14500000<\/v>/.test(s1), 'sửa số kiểu Việt, công thức tính lại, ghi vào tệp')
  T(z['xl/charts/chart1.xml'] && /conditionalFormatting/.test(s1) && /dataValidation/.test(s1), 'biểu đồ, tô màu, danh sách chọn vẫn còn trong tệp')
  await p.reload(); await cv.waitFor(); await p.waitForTimeout(400); await at(180, 50); T(await fx1.innerText() === '1500000', 'tải lại trang vẫn còn nội dung đã sửa')
  await at(180, 71, true); await p.waitForTimeout(150); await p.keyboard.press('Control+A'); await p.keyboard.type('1'); await p.keyboard.press('Enter'); await p.waitForTimeout(1300); await saved(); s1 = xml(await save(), 'xl/worksheets/sheet1.xml')
  T(/<c r="B5"[^>]*><f>SUM\(B2:B4\)<\/f><v>6500001<\/v>/.test(s1), 'tệp đã có sẵn kết quả công thức vẫn tính lại khi sửa ' + s1.match(/<c r="B[35]".*?<\/c>/g))
  if (!touch) {
    const type = async (...a) => { for (const v of a) { await p.keyboard.type(v); await p.keyboard.press('Enter'); await p.waitForTimeout(60) } }
    await p.mouse.click(900, 216); await type('=IFERROR(1/0,"lỗi")', '=VLOOKUP("KOC",A2:D5,4,FALSE)', '="a<b"', '=TODAY()+7', '=SUM(B2:B4)', '<img src=x onerror=alert(1)>', '="<img src=x onerror=alert(2)>"')
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']); await p.evaluate(() => navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob(['<table><tr><td><img src=x onerror=alert(3)>Dán</td></tr></table>'], { type: 'text/html' }) })])); await p.keyboard.press('Control+v'); await p.waitForTimeout(300)
    await p.mouse.click(300, 238, { button: 'right' }); await p.getByText('dòng phía trên').click(); await p.waitForTimeout(200)
    await p.getByText('Trang hai').first().click(); await p.waitForTimeout(150); T(await p.locator('.sheet-editor').isVisible(), 'đổi trang tính'); await p.waitForTimeout(1300); await saved()
    z = await save(); s1 = xml(z, 'xl/worksheets/sheet1.xml'); const cells = Object.fromEntries([...s1.matchAll(/<c r="(H\d+)"[^>]*>(.*?)<\/c>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, '|')]))
    T(cells.H2?.includes('|lỗi|') && cells.H4?.includes('|12000000|') && cells.H5?.includes('a&lt;b') && cells.H7?.includes('|SUM(B2:B5)|'), 'công thức hay dùng tính đúng, vùng cộng nới theo dòng mới ' + JSON.stringify(cells))
    T(/conditionalFormatting sqref="D2:D5"/.test(s1) && /sqref="A2:A5"/.test(s1) && xml(z, 'xl/charts/chart1.xml').includes('$B$2:$B$5') && xml(z, 'xl/worksheets/sheet2.xml').includes('D6'), 'chèn dòng: biểu đồ, tô màu, danh sách chọn, công thức trang khác dời theo ' + s1.match(/conditionalFormatting sqref="[^"]*/)?.[0] + s1.match(/dataValidation [^>]*/)?.[0] + xml(z, 'xl/worksheets/sheet2.xml').match(/<f>.*?<\/f>/)?.[0])
    T(!(await p.locator('.sheet-editor img').count()), 'nội dung lạ chỉ hiện thành chữ')
  }
  await p.getByRole('button', { name: 'Về bản gốc' }).click(); await p.waitForTimeout(500); await cv.waitFor(); await at(180, 50); T(await fx1.innerText() === '12500000', 'về bản gốc')
  await back(); await open(fx('bao-cao.xlsx')); await cv.waitFor(); await p.waitForTimeout(400); T(!(await p.locator('.sheet-editor img').count()), 'mở tệp có mã lạ vẫn an toàn'); await back()
  // ---- Văn bản
  const D = p.locator('.doc-page'), tool = (n) => p.getByRole('toolbar').getByRole('button', { name: n, exact: true })
  await open(fx('soan-thao.docx')); await D.waitFor(); T(await D.locator('h1').innerText() === 'Kế hoạch quý 1' && await D.locator('td').count() > 4 && !(await wide()), 'mở Word: tiêu đề, bảng, không tràn ngang')
  await D.getByText('Mở đầu').click(); await p.keyboard.press('End'); await p.keyboard.press('Enter'); await tool('Đậm').click(); await p.keyboard.type('Đoạn đậm'); await D.getByText('Việc hai').click(); await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.keyboard.type('Việc ba')
  await tool('Link').click(); await p.getByRole('textbox', { name: 'Link' }).fill('embo.vn'); await p.keyboard.press('Enter'); await p.waitForTimeout(1300); await saved()
  if (SHOT) await p.screenshot({ path: `${SHOT}/w-${d}.png` })
  z = await save(); const w = xml(z, 'word/document.xml'), rel = xml(z, 'word/_rels/document.xml.rels')
  T(/<w:b\/>(?:(?!<\/w:r>).)*Đoạn đậm/.test(w) && w.includes('Việc ba') && rel.includes('https://embo.vn/') && w.includes(' PAGE ') && Object.keys(z).some((n) => /header/.test(n)), 'sửa Word: chữ đậm, danh sách, link; đầu trang và số trang còn nguyên')
  await p.reload(); await D.waitFor(); T((await D.innerText()).includes('Việc ba'), 'tải lại trang vẫn còn chữ đã sửa'); await back()
  // ---- Tệp mới, CSV, tệp lỗi
  await p.getByRole('button', { name: 'Văn bản mới' }).click(); await D.waitFor(); await D.click(); await p.keyboard.type('Xin chào'); await p.getByLabel('Tên tệp').fill('Ghi chú'); await p.keyboard.press('Enter'); await saved(); await back(); await p.locator('main li').first().waitFor(); T(await p.getByText('Ghi chú.docx').isVisible(), 'tạo văn bản mới, đổi tên')
  await p.getByRole('button', { name: 'Bảng tính mới' }).click(); await cv.waitFor(); await back()
  await open({ name: 'a.csv', mimeType: '', buffer: Buffer.from('Tên,Số\nA,1\n') }); await cv.waitFor(); await p.waitForTimeout(300); await at(20, 8); T(await fx1.innerText() === 'Tên', 'mở CSV thành bảng tính'); await back()
  for (const [n, s] of [['cu.doc', 'đời cũ'], ['a.zip', 'Chỉ mở được']]) { await open({ name: n, mimeType: '', buffer: Buffer.from('x') }); T((await p.locator('.toast').innerText()).includes(s), `${n}: báo rõ`) }
  await open({ name: 'hong.docx', mimeType: '', buffer: Buffer.from('PK\x03\x04hong') }); await p.locator('main [role=alert]').waitFor(); T((await p.locator('main [role=alert]').innerText()).includes('Không đọc được'), 'tệp hỏng: báo rõ'); await back()
  await p.reload(); await p.locator('main li').nth(6).waitFor(); T(await p.locator('main li').count() === 7, 'tải lại trang vẫn còn tệp')
  await p.getByRole('button', { name: 'Xoá hong.docx' }).click(); await p.waitForTimeout(150); T(await p.locator('main li').count() === 6, 'xoá tệp'); await p.locator('.toast').getByText('Hoàn tác').click(); await p.waitForTimeout(200); T(await p.locator('main li').count() === 7, 'hoàn tác xoá tệp')
  await nav(p, '/plan'); T(await p.getByText('Chưa có việc nào ở đây').isVisible(), 'xem tệp không tạo ra việc nào')
  // Nhập nhầm một bảng thành nhiều dự án rồi dọn sạch
  await nav(p, '/'); await p.getByText('Nhập việc từ Excel').click(); await p.locator('dialog textarea').fill('Tên việc\tDự án\n' + Array.from({ length: 12 }, (_, i) => `Việc ${i}\tDự án ${i % 6}`).join('\n')); await p.getByRole('button', { name: 'Tiếp tục' }).click()
  T(await p.getByText('Sẽ tạo 12 việc và 6 dự án mới').isVisible(), 'cho biết trước sẽ tạo gì'); await p.getByRole('button', { name: 'Nhập 12 dòng' }).click(); await p.waitForTimeout(200)
  await nav(p, '/projects'); await p.getByRole('button', { name: 'Chọn nhiều' }).click(); await p.locator('main button.card', { hasText: 'Dự án 0' }).click(); await p.locator('main button.card', { hasText: 'Dự án 1' }).click()
  if (SHOT) await p.screenshot({ path: `${SHOT}/p-${d}.png` })
  const bar = p.getByRole('toolbar'); await bar.getByRole('button', { name: 'Xoá' }).click(); await p.getByRole('button', { name: 'Chỉ xoá dự án, giữ lại việc' }).click(); await p.waitForTimeout(150)
  T(await p.locator('main button.card').count() === 4, 'xoá 2 dự án, giữ việc'); await nav(p, '/plan?view=list'); T(await p.locator('main .row').count() === 12, 'việc vẫn còn đủ')
  await nav(p, '/projects'); await p.getByRole('button', { name: 'Chọn nhiều' }).click(); await bar.getByRole('button', { name: 'Tất cả (4)' }).click(); await bar.getByRole('button', { name: 'Xoá' }).click(); await p.getByRole('button', { name: 'Xoá dự án và 8 việc' }).click(); await p.waitForTimeout(200)
  T(await p.locator('main button.card').count() === 0, 'xoá hết dự án kèm việc'); await p.locator('.toast').getByText('Hoàn tác').click(); await p.waitForTimeout(200); T(await p.locator('main button.card').count() === 4, 'một lần hoàn tác trả lại tất cả')
  await p.locator('main button.card').first().click(); await p.getByRole('button', { name: 'Xoá dự án', exact: true }).click(); await p.getByRole('button', { name: 'Xoá dự án và 2 việc' }).click(); await p.waitForTimeout(150); T(p.url().endsWith('/projects') && await p.locator('main button.card').count() === 3, 'nút xoá ngay trên trang dự án')
  await nav(p, '/plan?view=list'); await p.getByRole('button', { name: 'Chọn nhiều' }).click(); await p.locator('main .row [data-main]').first().click(); T((await bar.innerText()).includes('1 đã chọn'), 'chọn nhiều việc bằng cách chạm')
  if (SHOT) await p.screenshot({ path: `${SHOT}/k-${d}.png` })
  await p.getByRole('button', { name: 'Tất cả (10)' }).click(); await bar.getByRole('button', { name: 'Xoá', exact: true }).click(); await p.waitForTimeout(150); T(await p.locator('main .row').count() === 0 && !(await bar.count()), 'xoá hết việc một lần')
  T(!errs.length, 'không có lỗi ' + errs)
}
// Chỉ chạy một thiết bị: node e2e/files.mjs laptop
await Promise.all((process.argv[2] ? [process.argv[2]] : ['iphoneSE', 'ipadDoc', 'laptop']).map(one))
await b.close(); done()
