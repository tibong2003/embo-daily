import { useEffect, useRef } from 'react'
import { backdropOf } from '../lib/look'

type Bit = { x: number; y: number; s: number; v: number; p: number; w: number; a: number }
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** Tuyết hoặc cánh đào rơi. Vẽ khoảng 30 hình mỗi giây; trình duyệt tự dừng khi chuyển tab. */
function Falling({ petal }: { petal: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)')
    if (!g) return
    let W = 0, H = 0, bits: Bit[] = [], last = 0, n = 0, id = 0, color = ''
    const make = (): Bit => { const s = Math.random(); return { x: rnd(0, W), y: rnd(-20, H), s, v: 16 + s * 34, p: rnd(0, 6.3), w: rnd(8, 26), a: rnd(0, 6.3) } }
    const draw = (dt: number) => {
      // Đổi màu hoặc sáng/tối thì bông tuyết theo sau tối đa một giây
      if (n++ % 30 === 0) color = getComputedStyle(cv).color
      g.clearRect(0, 0, W, H)
      for (const b of bits) {
        b.y += b.v * dt; b.p += dt; b.a += dt * 0.5
        if (b.y > H + 14) { b.y = -14; b.x = rnd(0, W) }
        g.save(); g.translate(b.x + Math.sin(b.p) * b.w, b.y); g.rotate(b.a); g.globalAlpha = 0.45 + b.s * 0.5; g.beginPath()
        if (petal) {
          const r = 4 + b.s * 5
          g.fillStyle = b.s > 0.7 ? '#f28fae' : '#f9b9cc'; g.moveTo(0, -r); g.bezierCurveTo(r * 1.1, -r * 0.6, r * 0.8, r * 0.8, 0, r); g.bezierCurveTo(-r * 0.8, r * 0.8, -r * 1.1, -r * 0.6, 0, -r); g.fill()
        } else if (b.s > 0.72) {
          const r = 3 + b.s * 6.5
          g.strokeStyle = color; g.lineWidth = 1.5; g.lineCap = 'round'
          for (let i = 0; i < 6; i++) { g.moveTo(0, 0); g.lineTo(r, 0); g.moveTo(r * 0.85, -r * 0.28); g.lineTo(r * 0.6, 0); g.lineTo(r * 0.85, r * 0.28); g.rotate(Math.PI / 3) }
          g.stroke()
        } else { g.fillStyle = color; g.arc(0, 0, 1.6 + b.s * 4, 0, 7); g.fill() }
        g.restore()
      }
    }
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 1.5), w = cv.clientWidth; H = cv.clientHeight
      cv.width = w * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0)
      // Thanh địa chỉ điện thoại co giãn chỉ đổi chiều cao: giữ nguyên các bông đang rơi
      if (w !== W) { W = w; bits = Array.from({ length: Math.min(110, Math.round((W * H) / 11000)) }, make) }
      draw(0)
    }
    const tick = (now: number) => { id = requestAnimationFrame(tick); if (still.matches || now - last < 30) return; draw(Math.min((now - last) / 1000, 0.1)); last = now }
    const ro = new ResizeObserver(size); ro.observe(cv); id = requestAnimationFrame(tick)
    return () => { ro.disconnect(); cancelAnimationFrame(id) }
  }, [petal])
  return <canvas ref={ref} />
}

/** Nền đứng yên sau mọi trang */
export function Sky({ value }: { value: string }) {
  const b = backdropOf(value)
  if (b === 'tat') return null
  return <div className="sky" data-backdrop={b} aria-hidden="true">{b === 'sang' ? <><i /><i /><i /></> : <Falling key={b} petal={b === 'dao'} />}</div>
}

/** Đồi tuyết và chú bò ở cuối trang, dưới nội dung nên không bao giờ nằm sau chữ */
export function Hills({ value }: { value: string }) {
  if (backdropOf(value) !== 'bo') return null
  return (
    <div className="hills" aria-hidden="true">
      <svg viewBox="0 0 1200 230" preserveAspectRatio="none"><path d="M0 120C200 30 380 40 600 110S1000 170 1200 70V230H0z" fill="var(--hill1)" /><path d="M0 170C260 110 460 190 720 160S1060 110 1200 150V230H0z" fill="var(--hill2)" /></svg>
      <div className="walk"><svg className="cow" viewBox="0 0 170 130">
        <g className="leg"><rect x="38" y="88" width="13" height="34" rx="6" fill="#efe7e4" /><rect x="38" y="113" width="13" height="10" rx="4" fill="#33251f" /></g>
        <g className="leg b"><rect x="92" y="88" width="13" height="34" rx="6" fill="#efe7e4" /><rect x="92" y="113" width="13" height="10" rx="4" fill="#33251f" /></g>
        <g className="bob"><path className="tail" d="M26 56C8 60 8 78 12 90" fill="none" stroke="#33251f" strokeWidth="5" strokeLinecap="round" /><rect x="22" y="44" width="98" height="58" rx="28" fill="#fff" /><path d="M40 46c20-6 34 4 28 18-6 13-32 12-38 0-3-8 2-15 10-18zM84 102c-8-14 4-26 18-22 8 3 10 12 4 18-5 4-14 5-22 4z" fill="#33251f" /><ellipse cx="66" cy="101" rx="12" ry="6" fill="#ff9fb6" /></g>
        <g className="leg b"><rect x="54" y="90" width="13" height="34" rx="6" fill="#fff" /><rect x="54" y="115" width="13" height="10" rx="4" fill="#33251f" /></g>
        <g className="leg"><rect x="106" y="90" width="13" height="34" rx="6" fill="#fff" /><rect x="106" y="115" width="13" height="10" rx="4" fill="#33251f" /></g>
        <g className="bob"><image href="/cow.svg" x="78" y="6" width="92" height="92" /><path d="M103 25c4-19 24-26 40-14 5 4 8 10 8 17-3-5-7-8-11-8l1 7z" fill="#d42a57" /><rect x="99" y="21" width="46" height="9" rx="4.5" fill="#fff" /><circle cx="151" cy="30" r="5" fill="#fff" /></g>
      </svg></div>
    </div>
  )
}
