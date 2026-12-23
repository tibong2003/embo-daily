// Liệt kê mọi chuỗi giao diện chưa có bản dịch tiếng Anh (npm test cũng kiểm tra bằng hàm này)
import { readdirSync, readFileSync } from 'node:fs'
export function strings() {
  const out = new Set()
  const files = [...readdirSync('src/ui').map((f) => 'src/ui/' + f), 'src/data/actions.ts', 'src/data/session.ts', 'src/data/images.ts', 'src/data/calendar.ts', 'src/data/ai.ts', 'src/data/types.ts', 'src/lib/csv.ts', 'src/main.tsx']
  for (const f of files) {
    let s = readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '')
    if (f.endsWith('actions.ts')) s = s.replace(/export function seedSample[\s\S]*$/, '') + `'Đã thêm dữ liệu mẫu'`
    for (const m of s.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
      const v = m[1], before = s.slice(0, m.index)
      if (/\bt\($/.test(before) || /[À-ỹ]/.test(v)) out.add(v)
    }
  }
  return [...out].filter((x) => x && x !== 'Tiếng Việt' && !x.startsWith('Mã đăng nhập'))
}
export const missing = () => { const en = JSON.parse(readFileSync('src/lib/en.json', 'utf8')); return strings().filter((k) => !(k in en)) }
if (process.argv[1]?.endsWith('strings.mjs')) console.log(missing().join('\n'))
