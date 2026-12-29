import { useEffect, useRef } from 'react'

const STEP = 3, TOP = 16, FALL = 150, HIT = 14 // px: bề rộng một cột tuyết, chỗ trống phía trên, quãng rơi, tầm chạm
type Bit = { x: number; y: number; vx: number; vy: number; r: number; k: HTMLCanvasElement; life: number }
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
  return c
}

/** Lớp tuyết phủ trên thanh tiến độ: quẹt chuột hoặc tay qua thì rụng, một lát sau phủ lại. Chỉ vẽ khi có gì đang chuyển động. */
export function SnowCap() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)')
    if (!g) return
    const dust = grain([[24, 22, 20]]), clumps = Array.from({ length: 6 }, () => grain(Array.from({ length: 8 }, (_, i) => { const a = i * 0.8 + rnd(0, 0.7), d = i ? rnd(5, 12) : 0; return [24 + Math.cos(a) * d, 23 + Math.sin(a) * d * 0.8, i ? rnd(5, 9) : 14] })))
    let W = 0, full: number[] = [], now: number[] = [], bits: Bit[] = [], id = 0, last = 0, idle = 0, prev: { x: number; y: number; t: number } | null = null
    const paint = () => {
      g.clearRect(0, 0, W, TOP + FALL)
      const line = new Path2D(), n = now.length
      line.moveTo(0, TOP + 1.5)
      now.forEach((h, i) => line.lineTo(i * STEP, TOP + 1.5 - h))
      line.lineTo((n - 1) * STEP, TOP + 1.5); line.closePath()
      const c = g.createLinearGradient(0, TOP - 10, 0, TOP + 2)
      c.addColorStop(0, '#fff'); c.addColorStop(1, '#d6e2f1')
      g.save(); g.shadowColor = 'rgb(30 50 90 / .3)'; g.shadowBlur = 3; g.shadowOffsetY = 1; g.fillStyle = c; g.fill(line); g.restore()
      for (const b of bits) {
        g.globalAlpha = Math.min(1, b.life * 2.5)
        const r = b.r * 2.2
        g.drawImage(b.k, b.x - r, b.y - r, r * 2, r * 2)
      }
      g.globalAlpha = 1
    }
    const tick = (at: number) => {
      const dt = Math.min((at - last) / 1000, 0.05); last = at; idle += dt
      for (const b of bits) {
        // Bụi nhẹ bị không khí cản nhiều, cục to rơi nhanh
        const drag = Math.exp(-dt * (3.4 - b.r * 0.7))
        b.vx *= drag; b.vy = b.vy * drag + 520 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt
      }
      bits = bits.filter((b) => b.life > 0 && b.y < TOP + FALL)
      let short = false
      now = now.map((h, i) => { if (h >= full[i]) return h; short = true; return idle > 2.5 ? Math.min(full[i], h + dt * 0.8) : h })
      paint()
      // Chờ phủ lại thì ngủ, không vẽ
      if (bits.length || (short && idle > 2.5)) id = requestAnimationFrame(tick)
      else { id = 0; if (short) nap = setTimeout(() => { idle = 3; wake() }, 2500 - idle * 1000) }
    }
    let nap = 0 as unknown as ReturnType<typeof setTimeout>
    const wake = () => { clearTimeout(nap); if (!id) { last = performance.now(); id = requestAnimationFrame(tick) } }
    /** Gạt tuyết ở chỗ x, v là vận tốc tay */
    const brush = (x: number, vx: number, vy: number) => {
      let gone = 0
      for (let i = Math.max(0, Math.ceil((x - 13) / STEP)); i * STEP <= x + 13 && i < now.length; i++) {
        const cut = now[i] * (1 - ((i * STEP - x) / 13) ** 2) * 0.85
        if (cut < 0.3) continue
        now[i] -= cut; gone += cut
        for (let k = cut * 0.4; k > 0 && bits.length < 320; k--) if (Math.random() < k) bits.push({ x: i * STEP + rnd(-2, 2), y: TOP - rnd(0, now[i] + cut), vx: vx * rnd(0.1, 0.45) + rnd(-26, 26), vy: Math.min(0, vy * 0.2) - rnd(0, 70), ...(Math.random() < 0.22 ? { k: clumps[(Math.random() * 6) | 0], r: rnd(1.4, 3) } : { k: dust, r: rnd(0.5, 1.3) }), life: rnd(0.6, 1.3) })
      }
      if (gone) { idle = 0; wake() }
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
      W = w; cv.width = w * d; cv.height = (TOP + FALL) * d; g.setTransform(d, 0, 0, d, 0, 0)
      const a = rnd(0, 6), n = Math.floor(w / STEP) + 1
      // Mặt tuyết gợn nhẹ, hai đầu bo tròn
      full = Array.from({ length: n }, (_, i) => { const x = i * STEP, end = Math.min(1, x / 9, ((n - 1) * STEP - x) / 9); return (8.6 + Math.sin(x / 53 + a) * 1.9 + Math.sin(x / 21 + a * 2) * 0.8) * Math.sqrt(Math.max(0, 1 - (1 - end) ** 2)) })
      now = [...full]; bits = []; paint()
    }
    const ro = new ResizeObserver(size); ro.observe(cv)
    addEventListener('pointermove', move, { passive: true }); addEventListener('pointerdown', move, { passive: true })
    return () => { ro.disconnect(); cancelAnimationFrame(id); clearTimeout(nap); removeEventListener('pointermove', move); removeEventListener('pointerdown', move) }
  }, [])
  // Dải trong suốt nhận tay quẹt ngang; vuốt dọc vẫn cuộn trang như thường
  return <><i className="brush" /><canvas ref={ref} className="snowcap" style={{ top: -TOP, height: TOP + FALL }} /></>
}
