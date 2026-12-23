/** Đồng hồ lai: chuỗi so sánh được theo thứ tự chữ, tăng dần kể cả khi giờ máy chạy lùi. */
export class Clock {
  private ms = 0
  private n = 0
  constructor(private device: string, private now: () => number = Date.now) {}
  tick() {
    const t = this.now()
    if (t > this.ms) { this.ms = t; this.n = 0 } else this.n++
    return `${String(this.ms).padStart(15, '0')}-${this.n.toString(36).padStart(4, '0')}-${this.device}`
  }
  observe(c: string | null | undefined) {
    if (!c) return
    const ms = +c.slice(0, 15), n = parseInt(c.slice(16, 20), 36) || 0
    // Bỏ qua đồng hồ quá xa tương lai để một máy sai giờ không kéo lệch máy khác
    if (ms > this.ms && ms < this.now() + 120000) { this.ms = ms; this.n = n } else if (ms === this.ms) this.n = Math.max(this.n, n)
  }
}
