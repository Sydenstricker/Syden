# O Colorir da toca: cada página vira PRETO (o traço) e BRANCO (o que se pinta), sem cinza, para o balde não parar no meio de
# uma área nem vazar por um traço claro. Conta também as áreas (4-vizinhas, como o balde enche).
#   py -3 e2e/pixel-art/colorir/limpar.py   → colorir/prontas/<id>.png
import os, sys
import numpy as np
from PIL import Image
from collections import deque
AQUI = os.path.dirname(os.path.abspath(__file__))
os.makedirs(os.path.join(AQUI, 'prontas'), exist_ok=True)
for id in ['cacau', 'horta', 'cafe']:
    a = np.array(Image.open(os.path.join(AQUI, 'paginas', f'{id}-1.png')).convert('RGBA')).astype(int)
    lum = (a[..., 0] * 299 + a[..., 1] * 587 + a[..., 2] * 114) / 1000
    traco = (lum < 128) & (a[..., 3] > 127)
    o = np.where(traco[..., None], 0, 255).astype(np.uint8)
    Image.fromarray(np.dstack([o[..., 0]] * 3)).save(os.path.join(AQUI, 'prontas', f'{id}.png'))
    h, w = traco.shape; visto = np.zeros_like(traco); areas = []
    for y in range(h):
        for x in range(w):
            if traco[y, x] or visto[y, x]: continue
            n = 0; q = deque([(y, x)]); visto[y, x] = 1
            while q:
                cy, cx = q.popleft(); n += 1
                for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and not traco[ny, nx] and not visto[ny, nx]: visto[ny, nx] = 1; q.append((ny, nx))
            areas.append(n)
    print(id, 'traço', int(traco.sum()), 'áreas', len(areas), 'com 20 px ou mais', sum(1 for n in areas if n >= 20), 'cinzas', int(((lum > 40) & (lum < 215)).sum()))
