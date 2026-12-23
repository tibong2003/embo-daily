/** Thu nhỏ ảnh ngay trên máy trước khi lưu; ảnh nhỏ sẵn thì giữ nguyên. Trả về data URL. */
export async function shrink(f: Blob, max: number, keep = 400e3): Promise<string> {
  const read = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b) })
  const url = URL.createObjectURL(f)
  try {
    const img = new Image(); img.src = url; await img.decode()
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    if (k === 1 && f.size <= keep && /^image\/(png|jpeg|gif)$/.test(f.type)) return await read(f)
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height)
    for (let q = 0.85; ; q -= 0.15) { const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', q)); if (!b) throw new Error('canvas'); if (b.size <= keep || q < 0.45) return await read(b) }
  } finally { URL.revokeObjectURL(url) }
}
