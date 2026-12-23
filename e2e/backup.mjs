// Khôi phục bản sao lưu, với máy chủ giả (hàm thật được thử trên Postgres ở tests/backup.test.ts)
import { chromium, done, ok } from './lib.mjs'
import { fakeServer, fits, nav } from './fake.mjs'
const base = process.env.URL ?? 'http://localhost:4173', b = await chromium.launch(), SHOT = process.env.SHOT
async function run(name) {
  const T = (x, m) => ok(x, `${name}: ${m}`), errs = []; let list = [], down = false, snap = null; const asked = []
  const S = fakeServer({ '/rpc/list_backups': () => (down ? { status: 500, body: { message: 'hỏng' } } : list),
    '/rpc/restore_backup': ({ p_id }) => { asked.push(p_id); const want = p_id === 2 ? 'Tên cũ' : snap; const r = [...S.rows.values()].find((x) => x.type === 'task' && x.id === key); snap = r.data.title; S.put('task', key, { ...r.data, title: want }); return 9 } })
  let key
  const p = await S.open(b, name, base), dlg = p.locator('dialog'), shot = (m) => SHOT && p.screenshot({ path: `${SHOT}/bak-${name}-${m}.png` }); p.on('pageerror', (e) => errs.push(String(e)))
  await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.waitForTimeout(900); key = [...S.rows.values()].find((x) => x.type === 'task').id
  const open = async () => { await nav(p, '/settings'); await p.getByRole('button', { name: 'Khôi phục bản cũ' }).click() }
  down = true; await open(); await dlg.getByRole('button', { name: 'Thử lại' }).waitFor(); T(true, 'mất mạng thì báo và cho thử lại'); down = false; await dlg.getByRole('button', { name: 'Thử lại' }).click(); await dlg.getByText('Chưa có bản sao lưu nào').waitFor(); T(true, 'chưa có bản nào thì nói rõ'); await dlg.getByRole('button', { name: 'Đóng' }).click()
  list = [{ id: 3, at: new Date().toISOString(), kind: 'before', changed: 2 }, { id: 2, at: new Date(Date.now() - 864e5).toISOString(), kind: 'daily', changed: 12 }]; await open(); await dlg.getByText('12 mục đã thay đổi').waitFor(); await fits(p, T, 'danh sách bản sao lưu'); await shot('danh sách')
  await dlg.getByText('12 mục đã thay đổi').click(); T(!asked.length && await dlg.getByText('Thùng rác', { exact: false }).isVisible(), 'phải xác nhận, có nói rõ hậu quả'); await fits(p, T, 'xác nhận'); await shot('xác nhận')
  await dlg.getByRole('button', { name: 'Khôi phục', exact: true }).click(); await p.locator('.toast', { hasText: 'Đã khôi phục về' }).waitFor(); T(asked.join() === '2' && !(await dlg.count()), 'gọi đúng bản đã chọn')
  await nav(p, '/plan'); await p.getByText('Tên cũ').first().waitFor(); T(true, 'dữ liệu cũ hiện lại ngay'); await p.locator('.toast').getByRole('button', { name: 'Hoàn tác' }).click(); await p.locator('.toast', { hasText: 'Đã quay lại' }).waitFor(); T(asked.join() === '2,9' && !(await p.getByText('Tên cũ').count()), 'Hoàn tác được')
  T(!errs.length, 'không có lỗi: ' + errs.slice(0, 2))
}
await Promise.all((process.argv[2] ? [process.argv[2]] : ['iphoneSE', 'ipadDoc', 'laptop']).map(run))
await b.close(); done()
