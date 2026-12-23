import { expect, it } from 'vitest'
import { readShare } from '../src/lib/share'
const R = (o: Record<string, string>) => readShare(new URLSearchParams(o))
it('nhận nội dung từ nút Chia sẻ', () => {
  expect(R({ title: 'Bài hay', url: 'https://a.com/x' })).toEqual({ text: 'Bài hay', link: 'https://a.com/x' })
  expect(R({ text: 'Đọc bài này\nhttps://a.com/x?y=1' })).toEqual({ text: 'Đọc bài này', link: 'https://a.com/x?y=1' })
  expect(R({ text: 'https://www.a.com/x' })).toEqual({ text: 'a.com', link: 'https://www.a.com/x' })
  expect(R({ text: 'Mua sữa' })).toEqual({ text: 'Mua sữa' }); expect(R({})).toEqual({ text: '' }); expect(R({ url: 'javascript:alert(1)' })).toEqual({ text: '' })
})
