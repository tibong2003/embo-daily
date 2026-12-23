import { expect, it } from 'vitest'
// @ts-expect-error tệp .mjs không có kiểu
import { missing } from '../scripts/strings.mjs'
it('mọi chuỗi giao diện đều có bản tiếng Anh', () => expect(missing().filter((x: string) => !x.startsWith('<p'))).toEqual([]))
