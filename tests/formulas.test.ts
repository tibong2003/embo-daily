import { describe, expect, it } from 'vitest'
import { formulas } from '../src/lib/formulas'
const F = formulas((f, v) => `${f}:${v}`), T = [['Facebook', 1, 'a'], ['TikTok', 2, 'b'], ['KOC', 3, null]], msg = (v: unknown) => (v as Error).message
describe('hàm Excel tự viết', () => {
  it('VLOOKUP, HLOOKUP', () => {
    expect(F.VLOOKUP(['koc', T, 2, false])).toBe(3); expect(F.VLOOKUP(['Tik*', T, 3, false])).toBe('b'); expect(F.VLOOKUP(['KOC', T, 3, 0])).toBe(0)
    expect(msg(F.VLOOKUP(['x', T, 2, false]))).toBe('#N/A'); expect(msg(F.VLOOKUP(['KOC', T, 9, false]))).toBe('#REF!')
    expect(F.VLOOKUP([25, [[0, 'thấp'], [20, 'vừa'], [50, 'cao']], 2])).toBe('vừa'); expect(msg(F.VLOOKUP([-1, [[0, 'thấp']], 2, true]))).toBe('#N/A')
    expect(F.HLOOKUP(['b', [['a', 'b'], [1, 2]], 2, false])).toBe(2)
  })
  it('XLOOKUP', () => {
    const k = [[1], [5], [9]], v = [['a'], ['b'], ['c']]
    expect(F.XLOOKUP([5, k, v])).toBe('b'); expect(F.XLOOKUP([6, k, v, 'không có'])).toBe('không có'); expect(F.XLOOKUP([6, k, v, '', -1])).toBe('b'); expect(F.XLOOKUP([6, k, v, '', 1])).toBe('c'); expect(msg(F.XLOOKUP([6, k, v]))).toBe('#N/A')
  })
  it('lỗi và chữ', () => {
    expect(F.IFERROR([new Error('#DIV/0!'), 'lỗi'])).toBe('lỗi'); expect(F.IFERROR([5, 'lỗi'])).toBe(5); expect(F.IFNA([new Error('#N/A'), 0])).toBe(0)
    expect(F.TEXT(['abc', '0'])).toBe('abc'); expect(F.TEXT([5, '0.0'])).toBe('0.0:5')
  })
})
