/** Nội dung từ nút Chia sẻ: link có thể nằm lẫn trong phần chữ (Android hay làm vậy) */
export function readShare(q: { get(k: string): string | null }): { text: string; link?: string } {
  const title = (q.get('title') ?? '').trim(), body = (q.get('text') ?? '').trim(), link = [q.get('url') ?? '', body].map((s) => /https?:\/\/\S+/.exec(s)?.[0]).find(Boolean)
  const rest = body.replace(link ?? '\0', '').replace(/\s+/g, ' ').trim()
  let host = ''
  try { if (link) host = new URL(link).hostname.replace(/^www\./, '') } catch { /* link hỏng */ }
  return { text: (title || rest || host).slice(0, 300), ...(link ? { link: link.slice(0, 2000) } : {}) }
}
