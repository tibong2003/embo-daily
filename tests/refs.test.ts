import { describe, expect, it } from 'vitest'
import { moveRefs, moveSqref, renameRefs } from '../src/lib/refs'

const ins = { type: 'row' as const, at: 3, n: 2 }, del = { type: 'row' as const, at: 3, n: -2 }, col = { type: 'column' as const, at: 1, n: 1 }, colDel = { type: 'column' as const, at: 1, n: -1 }
const mv = (f: string, m: Parameters<typeof moveRefs>[3], own = 'Chi phí') => moveRefs(f, own, 'Chi phí', m)

describe('địa chỉ ô đi theo dòng, cột', () => {
  it('chèn dòng', () => {
    expect(mv('SUM(B2:C4)+$A$4+A3', ins)).toBe('SUM(B2:C6)+$A$6+A3')
    expect(mv("'Chi phí'!$B$2:$B$4", ins, 'Trang hai')).toBe("'Chi phí'!$B$2:$B$6")
    expect(mv('B4+Khac!B4', ins)).toBe('B6+Khac!B4')
    expect(mv('"B4 là "&B4&LOG10(B4)', ins)).toBe('"B4 là "&B6&LOG10(B6)')
    expect(mv("'Chi phí'!$1:$5", ins, '')).toBe("'Chi phí'!$1:$7")
  })
  it('xoá dòng', () => {
    expect(mv('SUM(B2:B4)', del)).toBe('SUM(B2:B3)')
    expect(mv('SUM(B4:B8)', del)).toBe('SUM(B4:B6)')
    expect(mv('B4+B6', del)).toBe('#REF!+B4')
  })
  it('chèn, xoá cột', () => {
    expect(mv('A1+B1:Z1+B:C', col)).toBe('A1+C1:AA1+C:D')
    expect(mv('A1+B1+SUM(A1:C1)', colDel)).toBe('A1+#REF!+SUM(A1:B1)')
  })
  it('nhiều vùng', () => { expect(moveSqref('A2:A3 D4:D5 F9', del)).toBe('A2:A3 F7') })
  it('đổi tên trang tính', () => {
    expect(renameRefs("'Chi phí'!A1+Khac!B2&\"Khac!\"", 'Khac', 'Tổng hợp')).toBe("'Chi phí'!A1+'Tổng hợp'!B2&\"Khac!\"")
    expect(renameRefs("SUM('Chi phí'!A1:A2)", 'Chi phí', 'Chi')).toBe('SUM(Chi!A1:A2)')
    expect(renameRefs('T1!A1', 'T1', "Q'1")).toBe("'Q''1'!A1")
  })
})
