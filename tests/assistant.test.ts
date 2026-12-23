import { beforeAll, describe, expect, it } from 'vitest'
import { ask, check, clean, MODEL, request, SCHEMA } from '../supabase/functions/assistant/lib'
import { startServer } from './server'

const ok = (x: unknown) => ({ stop_reason: 'end_turn', content: [{ type: 'thinking' }, { type: 'text', text: JSON.stringify(x) }] })
const steps = clean('steps', { title: 'Viết báo cáo' })!
describe('trợ lý AI', () => {
  it('chỉ nhận đúng dữ liệu cần, bỏ thứ lạ', () => {
    expect(clean('steps', { title: ' A ', secret: 'x', have: ['b', 3, ''], due: 'mai' })).toEqual({ kind: 'steps', input: { title: 'A', note: '', project: '', due: null, today: null, have: ['b'] } })
    expect(clean('steps', { title: '' })).toBeNull(); expect(clean('plan', { tasks: [] })).toBeNull(); expect(clean('plan', { tasks: [{ title: '' }] })).toBeNull(); expect(clean('hack', {})).toBeNull()
    const p = clean('plan', { tasks: Array.from({ length: 60 }, () => ({ title: 'x', minutes: 1e9, priority: 9 })) })!; expect((p.input.tasks as any[]).length).toBe(40); expect((p.input.tasks as any[])[0]).toMatchObject({ n: 1, minutes: 600, priority: 3, chosen: false })
  })
  it('yêu cầu gửi đi hợp lệ với mô hình', () => {
    const r = request('plan', {}, 'vi'); expect(r).toMatchObject({ model: MODEL, fallbacks: 'default', betas: ['server-side-fallback-2026-07-01'] }); expect(r).not.toHaveProperty('temperature'); expect(r).not.toHaveProperty('thinking'); expect(r.messages.at(-1)!.role).toBe('user')
    const walk = (s: any) => { if (s?.type === 'object') { expect(s.additionalProperties).toBe(false); expect(s.required).toEqual(Object.keys(s.properties)); Object.values(s.properties).forEach(walk) } if (s?.type === 'array') { expect(Object.keys(s).sort()).toEqual(['items', 'type']); walk(s.items) } }; Object.values(SCHEMA).forEach(walk)
    expect(request('week', {}, 'en').system).toContain('plain English'); expect(r.system).toContain('Vietnamese')
  })
  it('đọc kết quả, từ chối, lệch khuôn, bị cắt', async () => {
    const run = (...rs: any[]) => { let n = 0; return ask(async () => rs[n++], 'steps', steps.input, 'vi').then((r) => [r, n]) }
    const good = ok({ steps: [{ text: 'Mở tệp', minutes: 5 }] }), res = { result: { steps: [{ text: 'Mở tệp', minutes: 5 }] } }
    expect(await run(good)).toEqual([res, 1]); expect(await run({ stop_reason: 'refusal', content: [] }, good)).toEqual([{ error: 'refused' }, 1])
    expect(await run({ stop_reason: 'schema_enforcement_failed', content: [{ type: 'text', text: '{"ste' }] }, good)).toEqual([res, 2])
    expect(await run({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"steps":[]}' }] }, { stop_reason: 'end_turn', content: [] })).toEqual([{ error: 'failed' }, 2])
    // Mô hình dự phòng trả lời tiếp: lấy khối chữ cuối cùng
    expect(await run({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"st' }, { type: 'fallback' }, ...good.content] })).toEqual([res, 1])
    await expect(ask(async () => { throw new Error('mạng') }, 'steps', steps.input, 'vi')).rejects.toThrow('mạng')
  })
  it('gợi ý kế hoạch chỉ được trỏ tới việc có thật, chưa chọn, không trùng', () => {
    const { input } = clean('plan', { tasks: [{ title: 'a' }, { title: 'b', chosen: true }, { title: 'c' }] })!
    expect(check('plan', { picks: [{ n: 1, why: 'x' }, { n: 1, why: 'y' }, { n: 2, why: '' }, { n: 9, why: '' }, { n: 3, why: 'z' }], note: '' }, input)).toEqual({ picks: [{ n: 1, why: 'x' }, { n: 3, why: 'z' }], note: '' })
    expect(check('steps', { steps: [{ text: '' }] }, {})).toBeNull(); expect(check('week', { summary: ' ' }, {})).toBeNull()
  })
})
describe('hạn mức', () => {
  let S: Awaited<ReturnType<typeof startServer>>
  beforeAll(async () => { S = await startServer() })
  it('theo người và theo cả app; trả lại lượt khi lỗi; người dùng không tự gọi được', async () => {
    const u = await S.user(), v = await S.user(), claim = async (id: string, l = 3, t = 5) => (await S.as<{ r: number }>(null, 'select public.claim_ai($1, $2, $3) r', [id, l, t], 'service_role'))[0].r
    expect([await claim(u), await claim(u), await claim(u), await claim(u)]).toEqual([2, 1, 0, -1])
    await S.as(null, 'select public.refund_ai($1)', [u], 'service_role'); expect(await claim(u)).toBe(0)
    expect([await claim(v), await claim(v), await claim(v)]).toEqual([2, 1, -2])
    for (const q of [`select public.claim_ai('${u}', 99, 99)`, `select public.refund_ai('${u}')`, 'select * from public.ai_usage']) await expect(S.as(u, q)).rejects.toThrow(/permission denied/)
    await S.db.exec(`update public.ai_usage set day = day - 1`); expect(await claim(u)).toBe(2)
  })
})
