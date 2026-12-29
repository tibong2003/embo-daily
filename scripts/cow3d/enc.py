# Ghép các khung thành webp động và ảnh tĩnh: python3 enc.py win|plain <tệp ra không đuôi>
import json, os, sys
from PIL import Image
k, out = sys.argv[1:3]; seq = []
for i in json.load(open('idx.json')):
    if seq and seq[-1][0] == i: seq[-1][1] += 1
    else: seq.append([i, 1])
t, D = 0, []
for _, n in seq: a = round(t * 1000 / 30); t += n; D.append(round(t * 1000 / 30) - a)  # làm tròn dồn để không trôi nhịp
box = (40, 50 if k == 'win' else 160, 596, 636); w = 280; h = round(w * (box[3] - box[1]) / (box[2] - box[0]))
F = [Image.open(f'{k}/{i:03d}.png').convert('RGBA').convert('RGBa').crop(box).resize((w, h), Image.LANCZOS).convert('RGBA') for i, _ in seq]
F[0].save(out + '.webp', save_all=True, append_images=F[1:], duration=D, loop=0, quality=50, method=4, alpha_quality=60); F[0].save(out + '-still.webp', quality=82, method=6)
print(out, w, h, os.path.getsize(out + '.webp') // 1024, 'KB', os.path.getsize(out + '-still.webp') // 1024, 'KB')
