import { expect, it } from 'vitest'
import { backdropOf, colorOf, seasonal } from '../src/lib/look'

const at = (s: string) => seasonal(new Date(s + 'T12:00:00'))
it('nền theo mùa: tuyết, hoa đào quanh Tết, rồi quầng sáng', () => {
  expect(['2026-11-30', '2026-12-01', '2026-12-29', '2027-01-10'].map(at)).toEqual(['sang', 'bo', 'bo', 'tuyet'])
  // Tết Đinh Mùi 06/02/2027, Tết Mậu Thân 26/01/2028
  expect(['2027-01-25', '2027-02-06', '2027-02-18', '2027-03-01', '2028-01-15', '2028-01-26'].map(at)).toEqual(['dao', 'dao', 'dao', 'sang', 'dao', 'dao'])
})
it('lựa chọn của người dùng thắng mùa, giá trị lạ về mặc định', () => {
  const d = new Date('2026-07-01T12:00:00')
  expect(backdropOf('tat', d)).toBe('tat'); expect(backdropOf('???', d)).toBe('sang'); expect(colorOf('???')).toBe('tuyet'); expect(colorOf('dau')).toBe('dau')
})
