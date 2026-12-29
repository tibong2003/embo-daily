import { useEffect, useRef, useState } from 'react'
import cow from '../img/cow.webp'
import cowStill from '../img/cow-still.webp'
import noel from '../img/cow-noel.webp'
import noelStill from '../img/cow-noel-still.webp'
import { backdropOf } from '../lib/look'

/** z: 0 là xa (nhỏ, chậm, rõ nét), 1 là sát mắt (to, nhanh, nhoè) */
type Bit = { x: number; y: number; z: number; p: number; f: number; a: number }
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** Một hạt tuyết mềm vẽ sẵn, dùng lại cho mọi cỡ nên rất nhẹ */
function flake(color: string) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  c.width = c.height = 64; r.addColorStop(0, '#000'); r.addColorStop(0.35, '#000c'); r.addColorStop(1, '#0000')
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, 64, 64)
  return c
}

/** Tuyết hoặc cánh đào bay theo gió. Vẽ khoảng 30 hình mỗi giây; trình duyệt tự dừng khi chuyển tab. */
function Falling({ petal }: { petal: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)')
    if (!g) return
    let W = 0, H = 0, bits: Bit[] = [], last = 0, n = 0, id = 0, t = rnd(0, 60), color = '', dot = flake('#fff')
    const white = dot
    // Phần lớn ở xa, chỉ vài hạt sát mắt
    const make = (): Bit => ({ x: rnd(-40, W + 40), y: rnd(-40, H), z: Math.random() ** 2.4, p: rnd(0, 6.3), f: rnd(0.25, 0.6), a: rnd(0, 6.3) })
    const draw = (dt: number) => {
      // Đổi màu hoặc sáng/tối thì hạt tuyết theo sau tối đa một giây
      if (n++ % 30 === 0) { const c = getComputedStyle(cv).color; if (c !== color) dot = flake((color = c)) }
      t += dt
      // Gió đổi chậm, thỉnh thoảng có đợt mạnh; hạt gần bị thổi nhiều hơn hạt xa
      const wind = Math.sin(t * 0.11) * 9 + Math.sin(t * 0.043 + 2) * 12 + (petal ? 26 : 5)
      g.clearRect(0, 0, W, H)
      for (const b of bits) {
        const k = 0.3 + b.z * 0.9
        b.p += dt * b.f; b.a += dt * b.f * 1.7
        b.y += (petal ? 16 + b.z * 26 : 11 + b.z * 34) * dt; b.x += (wind * k + Math.sin(b.p * 2) * 7) * dt
        if (b.y > H + 40) { b.y = -40; b.x = rnd(-40, W + 40) }
        if (b.x > W + 50) b.x = -45; else if (b.x < -50) b.x = W + 45
        if (petal) {
          const r = 4 + b.z * 6
          g.save(); g.translate(b.x, b.y); g.rotate(b.a * 0.6 + 0.6); g.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(b.a)))
          g.globalAlpha = 0.5 + b.z * 0.4; g.fillStyle = Math.cos(b.a) > 0 ? '#e7a3b5' : '#f3c9d3'
          g.beginPath(); g.moveTo(-r, 0); g.bezierCurveTo(-r * 0.5, -r * 0.95, r * 0.7, -r * 0.85, r * 0.82, -r * 0.16); g.lineTo(r * 0.62, 0); g.lineTo(r * 0.82, r * 0.16); g.bezierCurveTo(r * 0.7, r * 0.85, -r * 0.5, r * 0.95, -r, 0); g.fill(); g.restore()
        } else {
          const r = 2.4 + b.z * 12
          g.globalAlpha = 0.85 - b.z * 0.6; g.drawImage(b.z > 0.12 ? white : dot, b.x - r, b.y - r, r * 2, r * 2)
        }
      }
    }
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 1.5), w = cv.clientWidth; H = cv.clientHeight
      cv.width = w * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0)
      // Thanh địa chỉ điện thoại co giãn chỉ đổi chiều cao: giữ nguyên các hạt đang rơi
      if (w !== W) { W = w; bits = Array.from({ length: petal ? Math.min(26, Math.round(8 + W / 70)) : Math.min(150, Math.round((W * H) / 6500)) }, make) }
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
  return (
    <div className="sky" data-backdrop={b} aria-hidden="true">{b === 'sang' ? <><i /><i /><i /></> : <>
      <svg viewBox="0 0 1200 300" preserveAspectRatio="xMidYMax slice">
        <defs><linearGradient id="mist" x2="0" y2="1"><stop stopColor="var(--ridge)" /><stop offset="1" stopColor="var(--ridge)" stopOpacity="0" /></linearGradient></defs>
        <path opacity=".45" fill="url(#mist)" d="M0 150C90 110 150 60 230 62S360 130 450 118 600 30 690 28 830 112 920 108 1090 60 1200 84V300H0z" />
        <path opacity=".7" fill="url(#mist)" d="M0 196C120 208 190 134 300 136S470 206 580 200 770 126 880 130 1070 190 1200 168V300H0z" />
        <path fill="url(#mist)" d="M0 236C160 212 260 246 400 244S640 204 780 212 1040 254 1200 230V300H0z" />
      </svg>
      <Falling key={b} petal={b === 'dao'} /></>}</div>
  )
}

/** Chú bò 3D tì móng lên gờ đầu trang. Hình dựng sẵn bằng scripts/cow3d. */
export function Cow({ value }: { value: string }) {
  const b = backdropOf(value), [lost, setLost] = useState(false)
  if (b === 'tat') return null
  const [move, still, h] = b === 'bo' ? [noel, noelStill, 295] : [cow, cowStill, 240]
  // Mất mạng khi chưa kịp tải hình động thì dùng ảnh tĩnh đã có sẵn trong app
  return <picture className="cow"><source media="(prefers-reduced-motion: reduce)" srcSet={still} /><img src={lost ? still : move} alt="" width="280" height={h} draggable={false} onError={() => setLost(true)} /></picture>
}
