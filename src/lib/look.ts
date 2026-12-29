export const COLOR_THEMES = [['tuyet', 'Xanh đêm', '#27467f'], ['dau', 'Hồng đất', '#8a3f5b'], ['noel', 'Rượu vang', '#7a2836'], ['la', 'Xanh lá', '#1e5b3e']] as const
export const BACKDROPS = [['auto', 'Tự đổi theo mùa'], ['bo', 'Tuyết rơi, bò đội mũ Noel'], ['tuyet', 'Tuyết rơi'], ['dao', 'Hoa đào'], ['sang', 'Quầng sáng'], ['tat', 'Tắt']] as const
export type ColorTheme = (typeof COLOR_THEMES)[number][0]
export type Backdrop = (typeof BACKDROPS)[number][0]

/** Rằm tháng Chạp đến rằm tháng Giêng: hoa đào. Còn lại của tháng 12: tuyết và bò đội mũ Noel, tháng 1: tuyết. Ngoài ra: quầng sáng.
 *  Âm lịch lấy từ trình duyệt (lịch Trung Quốc), lệch lịch Việt Nam nhiều nhất một ngày trong vài năm hiếm. */
export function seasonal(d: Date): Exclude<Backdrop, 'auto'> {
  const p = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric' }).formatToParts(d), n = (k: string) => parseInt(p.find((x) => x.type === k)?.value ?? '')
  if (n('month') === 12 ? n('day') >= 15 : n('month') === 1 && n('day') <= 15) return 'dao'
  return d.getMonth() === 11 ? 'bo' : d.getMonth() === 0 ? 'tuyet' : 'sang'
}
/** Giá trị lạ (máy khác chạy bản mới hơn) thì về mặc định */
export const colorOf = (v: string): ColorTheme => COLOR_THEMES.find((x) => x[0] === v)?.[0] ?? 'tuyet'
export const backdropOf = (v: string, d = new Date()) => { const b = BACKDROPS.find((x) => x[0] === v)?.[0] ?? 'auto'; return b === 'auto' ? seasonal(d) : b }
