import { useEffect, useMemo, useRef, useState } from 'react'
import cow from '../img/cow.webp'
import cowStill from '../img/cow-still.webp'
import noel from '../img/cow-noel.webp'
import noelStill from '../img/cow-noel-still.webp'
import { backdropOf } from '../lib/look'

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** Tuyết hoặc cánh đào bay. Đường bay của từng hạt được tính sẵn rồi giao cho chip đồ hoạ: vẽ từng hình bằng canvas
 *  bị iPhone ép còn 30 hình/giây khi bật chế độ pin yếu và khựng mỗi khi app bận. */
function Falling({ petal }: { petal: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const bits = useMemo(() => Array.from({ length: petal ? Math.min(26, Math.round(8 + innerWidth / 70)) : Math.min(100, Math.round((innerWidth * innerHeight) / 6500)) }, () => {
    // z: 0 là xa (nhỏ, chậm, rõ nét), 1 là sát mắt (to, nhanh, nhoè); phần lớn ở xa
    const z = Math.random() ** 2.4, size = petal ? 8 + z * 12 : 4.8 + z * 24
    return { z, style: { width: size, height: petal ? size * 0.8 : size, opacity: petal ? 0.55 + z * 0.4 : 0.85 - z * 0.6, color: !petal && z > 0.12 ? '#fff' : undefined, transform: `translate(${rnd(0, 100)}vw, ${rnd(0, 100)}vh)` } }
  }), [petal])
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const runs = bits.map(({ z }, k) => {
      const secs = (innerHeight + 120) / (petal ? 16 + z * 26 : 11 + z * 34), f = rnd(0.42, 0.85), p = rnd(0, 6.3), a = rnd(5, 11 + z * 13), n = Math.ceil((secs * f * 8) / 6.3)
      const from = rnd(petal ? -45 : -8, 104), drift = petal ? rnd(22, 48) : rnd(-3, 9), turn = rnd(-60, 60)
      return box.current!.children[k].animate(Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n, w = p + t * secs * f
        return { transform: `translate(${from + drift * t}vw, ${108 * t - 8}vh) translateX(${(Math.sin(w) * a + Math.sin(w * 0.37) * a).toFixed(2)}px)` + (petal ? ` rotate(${turn + Math.sin(w * 0.7) * 40}deg) rotateY(${w * 50}deg)` : '') }
      }), { duration: secs * 1000, delay: -Math.random() * secs * 1000, iterations: Infinity })
    })
    return () => runs.forEach((r) => r.cancel())
  }, [bits, petal])
  return <div ref={box} className="inset-0">{bits.map((b, k) => <b key={k} className={petal ? 'petal' : 'flake'} style={b.style} />)}</div>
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
