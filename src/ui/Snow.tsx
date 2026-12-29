import { useEffect, useRef } from 'react'

const STEP = 3, TOP = 16, HIT = 14, MAX = 150 // px: bề rộng một cột tuyết, chỗ trống phía trên, tầm chạm; MAX: số hạt rơi cùng lúc
const G = 520, SHOTS = 9 // trọng lực px/s², số mốc trên đường rơi của một hạt
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** Vẽ sẵn một hạt: các đốm trắng mềm, bên dưới có bóng xanh nhạt để vẫn thấy được trên nền sáng */
function grain(dots: [number, number, number][]) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = c.height = 48
  for (const [color, dy] of [['90 120 170', 3], ['255 255 255', 0]] as const) for (const [x, y, r] of dots) {
    const s = g.createRadialGradient(x, y + dy, 0, x, y + dy, r)
    s.addColorStop(0, `rgb(${color} / ${dy ? 0.35 : 1})`); s.addColorStop(0.5, `rgb(${color} / ${dy ? 0.2 : 0.95})`); s.addColorStop(1, `rgb(${color} / 0)`)
    g.fillStyle = s; g.fillRect(0, 0, 48, 48)
  }
  return `url(${c.toDataURL()})`
}
const clump = () => grain(Array.from({ length: 8 }, (_, i) => { const a = i * 0.8 + rnd(0, 0.7), d = i ? rnd(5, 12) : 0; return [24 + Math.cos(a) * d, 23 + Math.sin(a) * d * 0.8, i ? rnd(5, 9) : 14] }))

/** Lớp tuyết phủ trên thanh tiến độ: quẹt chuột hoặc tay qua thì rụng, một lát sau phủ lại.
 *  Canvas chỉ giữ phần tuyết nằm yên; hạt rụng tính sẵn đường rơi rồi giao cho trình duyệt chạy nên vẫn mượt khi máy bật chế độ pin yếu. */
export function SnowCap() {
  const cap = useRef<HTMLCanvasElement>(null), box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const cv = cap.current!, host = box.current!, g = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)')
    if (!g) return
    let W = 0, full: number[] = [], now: number[] = [], kinds: string[] = [], made = 0, frame = 0, prev: { x: number; y: number; t: number } | null = null
    let wait: ReturnType<typeof setTimeout> | undefined, grow: ReturnType<typeof setInterval> | undefined
    const free: HTMLElement[][] = [[], []] // hạt bụi, cục tuyết đã rơi xong để dùng lại
    const paint = () => {
      frame = 0
      const line = new Path2D(), end = (now.length - 1) * STEP, c = g.createLinearGradient(0, TOP - 10, 0, TOP + 2)
      line.moveTo(0, TOP + 1.5); now.forEach((h, i) => line.lineTo(i * STEP, TOP + 1.5 - h)); line.lineTo(end, TOP + 1.5); line.closePath()
      c.addColorStop(0, '#fff'); c.addColorStop(1, '#d6e2f1')
      g.clearRect(0, 0, W, TOP + 4)
      // Bóng mỏng: vẽ lệch xuống thay cho shadowBlur, vốn rất nặng trên iPhone
      g.fillStyle = 'rgb(30 50 90 / .13)'; g.save(); g.translate(0, 1); g.fill(line); g.translate(0, 1); g.fill(line); g.restore()
      g.fillStyle = c; g.fill(line); g.strokeStyle = 'rgb(30 50 90 / .1)'; g.lineWidth = 1; g.stroke(line)
    }
    const redraw = () => { frame ||= requestAnimationFrame(paint) }
    const drop = (x: number, y: number, vx: number, vy: number) => {
      const big = Math.random() < 0.3 ? 1 : 0
      let el = free[big].pop()
      if (!el) {
        if (made >= MAX) return
        made++; kinds.length || (kinds = [grain([[24, 22, 20]]), ...Array.from({ length: 6 }, clump)])
        el = document.createElement('b'); el.style.backgroundImage = kinds[big && 1 + (made % 6)]; host.append(el)
      }
      const r = big ? rnd(1.4, 3) : rnd(0.5, 1.4), drag = 3.4 - r * 0.7, life = rnd(0.65, 1.3), s = (r * 4.4) / 24, spin = big ? rnd(-120, 120) : 0
      // Bụi nhẹ bị không khí cản nhiều, cục to rơi nhanh
      const at = (t: number) => { const k = (1 - Math.exp(-drag * t)) / drag; return `translate(${x + vx * k + 4}px, ${y + (G / drag) * t + (vy - G / drag) * k + 52}px) rotate(${spin * t}deg) scale(${s})` }
      const a = el.animate(Array.from({ length: SHOTS }, (_, i) => { const p = i / (SHOTS - 1); return { transform: at(p * life), opacity: Math.min(1, (1 - p) * 2.4) } }), life * 1000)
      a.onfinish = () => { free[big].push(el!) }
    }
    const regrow = () => {
      let short = false
      now = now.map((h, i) => { const n = Math.min(full[i], h + 0.08); if (n < full[i]) short = true; return n })
      redraw(); if (!short) clearInterval(grow)
    }
    /** Gạt tuyết ở chỗ x, v là vận tốc tay */
    const brush = (x: number, vx: number, vy: number) => {
      let gone = 0
      for (let i = Math.max(0, Math.ceil((x - 13) / STEP)); i * STEP <= x + 13 && i < now.length; i++) {
        const cut = now[i] * (1 - ((i * STEP - x) / 13) ** 2) * 0.85
        if (cut < 0.3) continue
        now[i] -= cut; gone += cut
        for (let k = cut * 0.24; k > 0; k--) if (Math.random() < k) drop(i * STEP + rnd(-2, 2), TOP - rnd(0, now[i] + cut), vx * rnd(0.1, 0.45) + rnd(-26, 26), Math.min(0, vy * 0.2) - rnd(0, 70))
      }
      if (!gone) return
      redraw(); clearInterval(grow); clearTimeout(wait); wait = setTimeout(() => { grow = setInterval(regrow, 100) }, 2500)
    }
    const move = (e: PointerEvent) => {
      if (still.matches) return
      const q = cv.getBoundingClientRect(), p = { x: e.clientX - q.left, y: e.clientY - q.top - TOP, t: e.timeStamp }, o = prev && p.t - prev.t < 120 && e.type === 'pointermove' ? prev : p
      prev = p
      if (Math.min(p.y, o.y) > HIT || Math.max(p.y, o.y) < -HIT) return
      const s = Math.max(0.008, (p.t - o.t) / 1000), lim = (v: number) => Math.max(-900, Math.min(900, v / s)), n = Math.ceil(Math.hypot(p.x - o.x, p.y - o.y) / 6) || 1
      // Tay đi nhanh thì giữa hai lần báo cách nhau xa: gạt cả đoạn ở giữa
      for (let k = 1; k <= n; k++) { const y = o.y + ((p.y - o.y) * k) / n; if (Math.abs(y) <= HIT) brush(o.x + ((p.x - o.x) * k) / n, lim(p.x - o.x), lim(p.y - o.y)) }
    }
    const size = () => {
      const w = cv.clientWidth, d = Math.min(devicePixelRatio || 1, 2)
      if (w === W || !w) return
      W = w; cv.width = w * d; cv.height = (TOP + 4) * d; g.setTransform(d, 0, 0, d, 0, 0)
      const a = rnd(0, 6), n = Math.floor(w / STEP) + 1
      // Mặt tuyết gợn nhẹ, hai đầu bo tròn
      full = Array.from({ length: n }, (_, i) => { const x = i * STEP, end = Math.min(1, x / 9, ((n - 1) * STEP - x) / 9); return (8.6 + Math.sin(x / 53 + a) * 1.9 + Math.sin(x / 21 + a * 2) * 0.8) * Math.sqrt(Math.max(0, 1 - (1 - end) ** 2)) })
      now = [...full]; paint()
    }
    const ro = new ResizeObserver(size); ro.observe(cv)
    addEventListener('pointermove', move, { passive: true }); addEventListener('pointerdown', move, { passive: true })
    return () => { ro.disconnect(); cancelAnimationFrame(frame); clearTimeout(wait); clearInterval(grow); host.replaceChildren(); removeEventListener('pointermove', move); removeEventListener('pointerdown', move) }
  }, [])
  // Dải trong suốt nhận tay quẹt ngang; vuốt dọc vẫn cuộn trang như thường
  return <><i className="brush" /><canvas ref={cap} className="snowcap" /><span ref={box} className="bits" /></>
}
