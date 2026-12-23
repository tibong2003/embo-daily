import type { Media, MediaType } from '../data/types'

/** Tìm bìa, tác giả, số trang từ nguồn công khai, không cần khoá. Chỉ gọi khi người dùng bấm Tìm. */
export type Found = Pick<Media, 'title' | 'creator' | 'cover' | 'total' | 'year' | 'link'> & { more?: () => Promise<Partial<Media>> }
const get = async (url: string) => { const r = await fetch(url, { signal: AbortSignal.timeout(9000), referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) throw new Error(String(r.status)); return r.json() }
const q = encodeURIComponent, https = (u: unknown) => (typeof u === 'string' && /^https?:\/\//.test(u) ? u.replace(/^http:/, 'https:') : null)
const str = (x: unknown, n = 300) => (typeof x === 'string' ? x.slice(0, n) : ''), num = (x: unknown) => (typeof x === 'number' && x > 0 ? Math.round(x) : null), year = (x: unknown) => /\d{4}/.exec(String(x ?? ''))?.[0] ?? ''

export const fromOpenLibrary = (j: any): Found[] => (j?.docs ?? []).map((v: any) => ({ title: str(v.title), creator: str((v.author_name ?? []).slice(0, 3).join(', ')), cover: num(v.cover_i) ? `https://covers.openlibrary.org/b/id/${num(v.cover_i)}-M.jpg` : null, total: num(v.number_of_pages_median), year: year(v.first_publish_year), link: /^\/works\/\w+$/.test(v.key ?? '') ? 'https://openlibrary.org' + v.key : '' }))
export const fromTvMaze = (j: any): Found[] => (Array.isArray(j) ? j : []).map(({ show: v = {} }: any) => ({
  title: str(v.name), creator: str(v.network?.name ?? v.webChannel?.name), cover: https(v.image?.medium), total: null, year: year(v.premiered), link: https(v.url) ?? '',
  more: num(v.id) ? async () => ({ total: num((await get(`https://api.tvmaze.com/shows/${num(v.id)}/episodes`)).length) }) : undefined,
}))
export const fromItunes = (j: any): Found[] => (j?.results ?? []).map((v: any) => ({ title: str(v.collectionName ?? v.trackName), creator: str(v.artistName), cover: https(v.artworkUrl600 ?? v.artworkUrl100), total: num(v.trackCount), year: year(v.releaseDate), link: https(v.collectionViewUrl) ?? '' }))
export const fromWiki = (j: any, lang: string): Found[] => (Object.values(j?.query?.pages ?? {}) as any[]).sort((a, b) => a.index - b.index).map((v) => {
  const d = str(v.description), by = /(?:film|phim).*?\b(?:by|của|directed by)\s+(.+)$/i.exec(d)?.[1] ?? ''
  return { title: str(v.title).replace(/\s*\((?:[^)]*(?:film|phim)[^)]*)\)$/i, ''), creator: by, cover: https(v.thumbnail?.source), total: null, year: year(d) || year(/\((.*)\)$/.exec(v.title ?? '')?.[1]), link: `https://${lang}.wikipedia.org/?curid=${num(v.pageid)}` }
})
const wiki = async (lang: string, s: string) => fromWiki(await get(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=0&gsrlimit=6&gsrsearch=${q(s)}&prop=pageimages|description&piprop=thumbnail&pithumbsize=400&pilicense=any`), lang)

export async function findCovers(type: MediaType, s: string): Promise<Found[]> {
  const src: (() => Promise<Found[]>)[] = {
    // Google Books không còn cho tra cứu khi không có khoá
    book: [async () => fromOpenLibrary(await get(`https://openlibrary.org/search.json?limit=8&fields=key,title,author_name,number_of_pages_median,first_publish_year,cover_i&q=${q(s)}`)), () => wiki('vi', s + ' sách')],
    movie: [() => wiki('en', s + ' film'), () => wiki('vi', s + ' phim')],
    series: [async () => fromTvMaze(await get(`https://api.tvmaze.com/search/shows?q=${q(s)}`)), () => wiki('vi', s + ' phim')],
    podcast: [async () => fromItunes(await get(`https://itunes.apple.com/search?media=podcast&limit=8&term=${q(s)}`))],
  }[type]
  const all = await Promise.allSettled(src.map((f) => f()))
  if (all.every((x) => x.status === 'rejected')) throw new Error('covers')
  const seen = new Set<string>()
  return all.flatMap((x) => (x.status === 'fulfilled' ? x.value : [])).filter((x) => { const k = (x.title + '|' + x.creator).toLowerCase(); return x.title && !seen.has(k) && !!seen.add(k) }).slice(0, 12)
}
