// Nhập tệp Excel thật: node e2e/excel.mjs (cần bản build chạy ở cổng 4173). FILES=a.xlsx,b.xlsx để thử tệp khác cùng nội dung.
import { chromium, ctxOf, done, ok } from './lib.mjs'
const base = process.env.URL ?? 'http://localhost:4173', fix = new URL('./fixtures/cong-viec.xlsx', import.meta.url).pathname
const b = await chromium.launch()
export const tasks = (p) => p.evaluate(async () => {
  const out = []
  for (const { name } of await indexedDB.databases()) {
    const db = await new Promise((r) => { const q = indexedDB.open(name); q.onsuccess = () => r(q.result) })
    for (const s of db.objectStoreNames) out.push(...await new Promise((r) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => r(q.result) }))
    db.close()
  }
  return out
})
const pick = async (p, f) => { await p.locator('dialog input[type=file]').setInputFiles(f); await p.waitForTimeout(500) }
for (const f of (process.env.FILES ?? fix).split(',')) for (const d of ['iphone', 'laptop']) {
  const p = await (await ctxOf(b, d)).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(base); await p.getByText('Nhập việc từ Excel').click(); await pick(p, f)
  const dl = p.locator('dialog'), sel = (h) => dl.locator('label', { has: p.locator('b', { hasText: h }) }).locator('select').inputValue()
  ok(await dl.getByLabel('Trang tính').locator('option:checked').innerText() === 'Công việc T12', `${d}: tự mở đúng trang tính`)
  ok(!(await dl.innerText()).includes('Ẩn'), `${d}: bỏ trang ẩn và trang trống`)
  ok(await dl.getByText('Sẽ tạo 3 việc và 2 dự án mới').isVisible() && await dl.getByText('Tìm thấy 3 dòng').isVisible() && await sel('Deadline') === 'dueDate' && await sel('Tên công việc') === 'title' && await sel('Dự án') === 'project', `${d}: bỏ dòng tên bảng, đoán đúng cột`)
  if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${d}.png` })
  await dl.getByRole('button', { name: 'Nhập 3 dòng' }).click(); await p.waitForTimeout(700)
  const all = await tasks(p); if (process.env.V) console.log(JSON.stringify(all).slice(0, 3000))
  const get = (s) => { const r = all.find((x) => JSON.stringify(x).includes(JSON.stringify(s).slice(1, -1)) && JSON.stringify(x).includes('dueDate')); return r?.data ?? r?.f ?? r?.rec ?? r ?? {} }
  const A = get('Chốt menu Tết'), B = get('Gửi báo giá "gấp" & <xem>'), C = get('Đo rèm cửa')
  ok(A.dueDate === '2026-12-30' && A.dueTime === '09:30' && A.startDate === '2026-12-28' && A.priority === 1 && A.status === 'doing' && A.duration === 45 && A.note === 'dòng 1\ndòng 2', `${d}: ngày, giờ, ưu tiên, trạng thái, ghi chú`)
  ok(B.dueDate === '2027-01-05' && B.status === 'done' && B.duration === 30 && B.projectId && B.projectId === A.projectId, `${d}: ô gộp dọc nhận đúng dự án, ký tự đặc biệt`)
  ok(C.dueDate === '2027-01-15' && C.priority === 3 && C.projectId && C.projectId !== A.projectId, `${d}: ngày gõ dạng chữ, chữ nhiều định dạng`)
  ok(!errs.length, `${d}: không có lỗi ${errs}`)
}
const p = await (await ctxOf(b, 'laptop')).newPage(); await p.goto(base); await p.getByText('Nhập việc từ Excel').click()
const file = (name, buffer) => ({ name, mimeType: '', buffer }), says = async (s) => (await p.locator('.toast').innerText()).includes(s)
await pick(p, file('cu.xls', Buffer.from('d0cf11e0a1b11ae1' + '00'.repeat(600), 'hex'))); ok(await says('đời cũ'), 'tệp .xls hoặc có mật khẩu: báo cách sửa')
await pick(p, file('hong.xlsx', Buffer.from('PK\x03\x04hong'))); ok(await says('Không đọc được'), 'tệp hỏng: báo cách khác')
await pick(p, file('a.csv', Buffer.from('BẢNG VIỆC,,\nTên việc,,Hạn\nViệc CSV,,1/2/2027\n'))); ok(await p.getByText('Tìm thấy 1 dòng').isVisible(), 'CSV vẫn nhập được')
if (process.env.BIG) { await p.reload(); await p.getByText('Nhập việc từ Excel').click(); const t0 = Date.now(); await p.locator('dialog input[type=file]').setInputFiles(process.env.BIG); await p.getByText('Tìm thấy 10000 dòng').waitFor(); console.log('  10.000 dòng:', Date.now() - t0, 'ms') }
await b.close(); done()
