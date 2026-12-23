// Trợ lý AI với máy chủ giả: ẩn khi chưa có khoá, tắt sẵn, luôn duyệt trước khi thêm
import { chromium, done, ok } from './lib.mjs'
import { fakeServer, fits, nav } from './fake.mjs'
const base = process.env.URL ?? 'http://localhost:4173', b = await chromium.launch(), SHOT = process.env.SHOT
async function run(name) {
  const T = (x, m) => ok(x, `${name}: ${m}`), errs = [], asked = []; let on = false, fail = ''
  const S = fakeServer({ '/functions/v1/assistant': (x) => { if (x.kind === 'status') return { on }; asked.push(x); if (fail) return { error: fail }
    if (x.kind === 'steps') return { left: 9, result: { steps: [{ text: 'Mở lại brief cũ', minutes: 10 }, { text: 'Viết danh sách góc chụp', minutes: 20 }, { text: 'Gửi cho Tú', minutes: 5 }] } }
    if (x.kind === 'plan') return { left: 8, result: { picks: x.input.tasks.map((k, i) => ({ ...k, n: i + 1 })).filter((k) => !k.chosen).slice(0, 2).map((k) => ({ n: k.n, why: 'Sắp đến hạn trong tuần' })), note: 'Hôm nay nên xong việc trễ trước.' } }
    return { left: 7, result: { summary: 'Tuần này bạn đã khép được các việc cho khách. Phần chụp ảnh vẫn chậm.' } } } })
  const p = await S.open(b, name, base), dlg = p.locator('dialog'), det = p.locator('.detail'), shot = (m) => SHOT && p.screenshot({ path: `${SHOT}/ai-${name}-${m}.png` }); p.on('pageerror', (e) => errs.push(String(e)))
  await p.getByText('Xem thử với dữ liệu mẫu').click(); await p.waitForTimeout(400); await nav(p, '/settings'); T(!(await p.getByText('Trợ lý AI').count()), 'máy chủ chưa có khoá thì không thấy gì về AI')
  on = true; await p.reload(); const sw = p.getByLabel('Bật trợ lý AI'); await sw.waitFor(); T(!(await sw.isChecked()) && await p.getByText('gửi tới Anthropic').isVisible(), 'tắt sẵn, nói rõ dữ liệu đi đâu'); await sw.scrollIntoViewIfNeeded(); await shot('cài đặt')
  await nav(p, '/'); await p.locator('main [data-main]').first().click(); await p.waitForTimeout(150); T(!(await det.getByText('Chia nhỏ giúp tôi').count()), 'chưa bật thì không có nút'); await nav(p, '/settings'); await sw.check()
  // Chia bước
  await nav(p, '/'); await p.locator('main [data-main]').first().click(); const btn = det.getByRole('button', { name: 'Chia nhỏ giúp tôi' }); await btn.waitFor(); T(!asked.length, 'không tự gửi gì khi chưa bấm'); const n0 = await det.getByLabel(/^Việc con \d/).count()
  fail = 'limit'; await btn.click(); await det.getByRole('alert').waitFor(); T((await det.getByRole('alert').innerText()).includes('hết lượt'), 'hết lượt thì nói rõ'); fail = ''
  await btn.click(); const box = det.getByRole('region', { name: 'Gợi ý các bước' }); await box.waitFor(); await box.scrollIntoViewIfNeeded(); await p.waitForTimeout(100); T(await det.getByLabel(/^Việc con \d/).count() === n0, 'chưa duyệt thì chưa thêm'); await shot('chia bước')
  await box.getByLabel(/Gửi cho Tú/).uncheck(); await box.getByRole('button', { name: 'Thêm 2 việc con' }).click(); await p.waitForTimeout(120); T(await det.getByLabel(/^Việc con \d/).count() === n0 + 2, 'chỉ thêm bước đã chọn'); await p.locator('.toast').getByRole('button', { name: 'Hoàn tác' }).click(); await p.waitForTimeout(120); T(await det.getByLabel(/^Việc con \d/).count() === n0, 'hoàn tác được')
  T(!JSON.stringify(asked).includes('thu@example.com'), 'không gửi email')
  // Kế hoạch
  await nav(p, '/'); await p.getByRole('button', { name: 'Lên kế hoạch' }).click(); await dlg.getByRole('button', { name: 'Gợi ý giúp tôi' }).click(); const pb = dlg.getByRole('region', { name: 'Gợi ý cho hôm nay' }); await pb.waitFor(); await p.waitForTimeout(200); await fits(p, T, 'gợi ý kế hoạch'); await shot('kế hoạch'); const before = await dlg.locator('ul input:checked').count(); await pb.getByRole('button', { name: /^Thêm 2 việc/ }).click(); await p.waitForTimeout(150); T(await dlg.locator('ul input:checked').count() === before + 2, 'duyệt thì vào hôm nay'); await dlg.getByRole('button', { name: 'Chốt kế hoạch' }).click()
  // Tóm tắt tuần
  await nav(p, '/review?step=3'); await p.getByRole('button', { name: 'Hoàn tất review' }).click(); await p.getByRole('button', { name: 'Tóm tắt tuần giúp tôi' }).click(); const wb = p.getByRole('region', { name: 'Bản tóm tắt gợi ý' }); await wb.waitFor(); await shot('tóm tắt'); await wb.locator('textarea').fill('Tôi tự sửa lại.'); await wb.getByRole('button', { name: 'Lưu vào review' }).click(); await p.waitForTimeout(120); T(await p.getByText('Tôi tự sửa lại.').isVisible() && await p.getByRole('button', { name: 'Viết lại bản tóm tắt' }).isVisible(), 'sửa rồi mới lưu'); await fits(p, T, 'review')
  await nav(p, '/settings'); await sw.uncheck(); await nav(p, '/review'); T(!(await p.getByRole('button', { name: 'Viết lại bản tóm tắt' }).count()) && await p.getByText('Tôi tự sửa lại.').isVisible(), 'tắt đi thì nút biến mất, nội dung còn')
  T(!errs.length, 'không có lỗi: ' + errs.slice(0, 2))
}
await Promise.all((process.argv[2] ? [process.argv[2]] : ['iphoneSE', 'ipadDoc', 'laptop']).map(run))
await b.close(); done()
