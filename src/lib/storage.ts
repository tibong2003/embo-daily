/** localStorage có thể bị chặn (khung nhúng, cookie bị tắt): khi đó chỉ mất tiện ích nhỏ, app vẫn chạy. */
export const ls = {
  get(k: string) { try { return localStorage.getItem(k) } catch { return null } },
  set(k: string, v: string) { try { localStorage.setItem(k, v) } catch { /* bị chặn */ } },
  keys(prefix: string) { try { return Object.keys(localStorage).filter((k) => k.startsWith(prefix)) } catch { return [] } },
  del(k: string) { try { localStorage.removeItem(k) } catch { /* bị chặn */ } },
}
/** Bản xem thử nhúng trong trang khác: không đổi địa chỉ, không service worker. */
export const PREVIEW = import.meta.env.VITE_PREVIEW === '1'
