# A PALETA DO QUARTO 2D PARA O ACABAMENTO DO 3D (09/12/2026): junta as fotos do quarto de pixel art de dia e de noite
# (e2e/acabamento-3d.mjs), tira o fundo da página e reduz a N cores pelo corte da mediana, sem pontilhado. Grava
# web/src/paletaDoQuarto.ts e monta a folha de comparação e2e/fotos/acabamento-3d/folha.png.
#   py -3 e2e/acabamento-3d-paleta.py [N=40]
import os, sys
import numpy as np
from PIL import Image, ImageDraw

AQUI = os.path.dirname(os.path.abspath(__file__))
F = os.path.join(AQUI, 'fotos', 'acabamento-3d')
N = int(sys.argv[1]) if len(sys.argv) > 1 else 40

px = []
for h in 'ab':
    a = np.array(Image.open(os.path.join(F, f'{h}-2d.png')).convert('RGB')).reshape(-1, 3)
    fundo = np.median(a[:200], axis=0)
    a = a[np.abs(a - fundo).sum(1) > 24]   # sem o fundo da página
    px.append(a)
px = np.concatenate(px)
lado = int(np.ceil(np.sqrt(len(px))))
im = np.zeros((lado * lado, 3), np.uint8); im[:len(px)] = px; im[len(px):] = px[0]
q = Image.fromarray(im.reshape(lado, lado, 3)).quantize(colors=N, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
pal = q.getpalette()[:N * 3]
cont = sorted(q.getcolors(), reverse=True)
cores = ['#%02x%02x%02x' % tuple(pal[i * 3:i * 3 + 3]) for _, i in cont]
saida = os.path.join(AQUI, '..', 'web', 'src', 'paletaDoQuarto.ts')
open(saida, 'w', encoding='utf-8').write(
    "// A PALETA DO QUARTO 2D (gerada por e2e/acabamento-3d-paleta.py a partir das fotos do quarto de pixel art, de dia e de\n"
    "// noite; não editar à mão). O acabamento do 3D (acabamento3d.ts) leva cada pixel à cor mais perto daqui.\n"
    f"export const PALETA_DO_QUARTO: readonly string[] = {cores!r};\n".replace("'", "'"))
print(len(cores), 'cores')

# a folha: por hora, o 2D e as variações do 3D, lado a lado, com o nome
nomes = sorted({f[5:-4] for f in os.listdir(F) if f.startswith('a-3d-')})
linhas = []
for h in 'ab':
    fs = [f'{h}-2d.png'] + [f'{h}-3d-{n}.png' for n in nomes]
    ims = [Image.open(os.path.join(F, f)).convert('RGB') for f in fs if os.path.exists(os.path.join(F, f))]
    alt = 360
    ims = [i.resize((int(i.width * alt / i.height), alt)) for i in ims]
    linha = Image.new('RGB', (sum(i.width for i in ims), alt + 24), (30, 33, 43))
    x = 0; d = ImageDraw.Draw(linha)
    for f, i in zip(fs, ims):
        linha.paste(i, (x, 24)); d.text((x + 6, 6), f[:-4], fill=(230, 230, 230)); x += i.width
    linhas.append(linha)
fl = Image.new('RGB', (max(l.width for l in linhas), sum(l.height for l in linhas)), (30, 33, 43))
y = 0
for l in linhas: fl.paste(l, (0, y)); y += l.height
fl.save(os.path.join(F, 'folha.png'))
