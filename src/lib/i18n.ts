import en from './en.json'
let lang: 'vi' | 'en' = 'vi'
export const getLang = () => lang
export const setLang = (l: 'vi' | 'en') => { lang = l; if (typeof document !== 'undefined') document.documentElement.lang = l }
/** Khoá chính là câu tiếng Việt; thiếu bản dịch thì hiện tiếng Việt. */
export function t(s: string, v?: Record<string, string | number>) {
  let r = lang === 'en' ? ((en as Record<string, string>)[s] ?? s) : s
  if (v) for (const k in v) r = r.replaceAll(`{${k}}`, String(v[k]))
  return r
}
