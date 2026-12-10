# O ACESSÓRIO ESPELHADO (09/12/2026). Em todos os corpos, o "parado" 0 de cada par de direções é o espelho do outro
# (medido: diferença média abaixo de 1,2 em 0–255, sem deslocamento): noroeste ↔ nordeste, sudoeste ↔ sudeste. Então o
# acessório é PINTADO numa direção de cada par (acessorio.mjs) e a camada da outra é a mesma, espelhada. Metade do custo, e
# as duas vistas ficam iguais (pintadas separadas, o PixelLab escondia o arco do fone numa delas).
#
#   py -3 e2e/pixel-art/personagem/acessorio-espelhar.py <acessório> <corpo> [de:para ...]
#   (padrão: south-east:south-west north-west:north-east). Confere o espelho do corpo antes; se não bater, não copia.
import os, sys
import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
acc, corpo = sys.argv[1], sys.argv[2]
pares = [p.split(':') for p in sys.argv[3:]] or [('south-east', 'south-west'), ('north-west', 'north-east')]
base = lambda d: os.path.join(AQUI, corpo, 'baixa-120', 'animacoes', 'parado', f'{d}-0.png')
camada = lambda d: os.path.join(AQUI, corpo, 'acessorios', acc, 'parado', f'{d}-0.png')
for de, para in pares:
    a = np.array(Image.open(base(de)).convert('RGBA')).astype(int)[:, ::-1]
    b = np.array(Image.open(base(para)).convert('RGBA')).astype(int)
    dif = np.abs(a - b).mean()
    if dif > 2:
        print(f'{corpo} {de}→{para}: o corpo não é espelho ({dif:.1f}); pinte as duas'); continue
    Image.fromarray(np.array(Image.open(camada(de)).convert('RGBA'))[:, ::-1]).save(camada(para))
    print(f'{corpo}/{acc}: {para} = {de} espelhado ({dif:.1f})')
