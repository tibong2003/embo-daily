// Dựng chú bò 3D (cow.frag) thành ảnh. Chạy trong một thư mục tạm, đã có thư mục con win và plain:
//   python3 anim.py                      -> win.json (mũ Noel), plain.json, idx.json
//   node render.mjs win win.json 640 640 0 200     (tương tự cho plain)
//   python3 enc.py win <kho>/src/img/cow-noel ; python3 enc.py plain <kho>/src/img/cow
// Một ảnh lẻ: node render.mjs head.png '{"HAT":0,"CLIP":6,"ZOOM":3.5,"CY":0.12,"POSE":[0.04,0.18,0.04]}' 1536 1536
import { chromium } from '../../e2e/lib.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
const [out, js, W, H, A, B] = process.argv.slice(2), one = js.startsWith('{'), list = one ? [JSON.parse(js)] : JSON.parse(readFileSync(js)).slice(+A, +B)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('console', (m) => console.log(m.text()))
await p.setContent(`<canvas id=c width=${W} height=${H}></canvas>`)
await p.evaluate((src) => { const g = (window.g = c.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false })); const S = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) console.log(g.getShaderInfoLog(x)); return x }
  const P = (window.P = g.createProgram()); g.attachShader(P, S(g.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}')); g.attachShader(P, S(g.FRAGMENT_SHADER, src)); g.linkProgram(P); g.useProgram(P); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0) }, readFileSync(new URL('cow.frag', import.meta.url), 'utf8'))
let i = one ? 0 : +A
for (const u of list) { const d = await p.evaluate((u) => { u = { R: [c.width, c.height], T: 0, HAT: 1, CLIP: -1.72, ZOOM: 3.9, CY: 0, POSE: [0, 0, 0], LOOK: [0, 0], BLINK: 0, BREATH: 0, EAR: 0, ...u }; for (const k in u) { const l = g.getUniformLocation(P, k); if (l) Array.isArray(u[k]) ? g['uniform' + u[k].length + 'fv'](l, u[k]) : g.uniform1f(l, u[k]) } g.drawArrays(g.TRIANGLES, 0, 3); return c.toDataURL() }, u); writeFileSync(one ? out : `${out}/${String(i++).padStart(3, '0')}.png`, Buffer.from(d.split(',')[1], 'base64')) }
await b.close()
