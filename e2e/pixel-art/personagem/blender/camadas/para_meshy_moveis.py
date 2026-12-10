# As fotos de entrada da Meshy para as peças do quarto (09/12/2026, o teste "3D gerado dos sprites do 2D": a cama e o
# guarda-roupa da Meshy ficaram fiéis ao 2D, e ele pediu as outras peças). Cada peça sai em para-meshy/moveis/, recortada,
# ampliada em inteiros (pixel nítido) e num fundo branco. Móvel com giros: frente (sul), diagonal (sudeste) e lado (leste),
# para o "multi-image" da Meshy; peça de uma vista só (pufe, tapete, objetos da parede, a janela), só a que existe.
#   py -3 e2e/pixel-art/personagem/blender/camadas/para_meshy_moveis.py
import os
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
QUARTO = os.path.join(AQUI, '..', '..', '..', 'quarto', 'novo', 'quarto')
SAI = os.path.join(AQUI, 'para-meshy', 'moveis')
LADO = 900
MARGEM = 60

GIROS = {
    'cadeira': 'cadeira-giros',
    'criado-mudo': 'criado-mudo-pes-limpo-giros',
    'mesa': 'mesa-teclado-giros',
    'planta-alta': 'planta-alta-giros',
    'planta-baixa': 'planta-baixa-giros',
    'poltrona': 'poltrona-giros',
    'ventilador': 'ventilador-giros',
    'caminha-gato': 'caminha-gato-giros',
}
VISTAS = {'frente': 'south', 'diagonal': 'south-east', 'lado': 'east'}
SOLTAS = {
    'pufe': 'pecas/pufe-meio.png',
    'tapete': 'pecas/tapete.png',
    'fone': 'parede/fone/peca-dia.png',
    'quadro': 'parede/quadro/peca-dia.png',
    'cortica': 'parede/cortica/peca-dia.png',
    'prateleira': 'parede/prateleira/peca-dia.png',
    'trofeus': 'parede/trofeus/peca-dia.png',
    'pintura': 'parede/pintura/peca-dia.png',
    'janela': 'janelas/original/avulso-1.png',
    'prateleira-bar': 'parede/prateleira-bar/peca-dia.png',
    'prateleira-snacks': 'parede/prateleira-snacks/peca-dia.png',
    'neon': 'parede/neon/peca-dia.png',
    'relogio': 'parede/relogio/peca-dia.png',
    'violao': 'parede/violao/peca-dia.png',
    'porta': 'parede/porta/peca-dia.png',
}
# os objetos de cima dos móveis: a opção escolhida de cada um (objetos/escolhidos.json), no tamanho em que foi gerada (a do
# quarto, de 20 a 28 px, é pequena demais para a Meshy ler), em para-meshy/objetos/
OBJETOS = os.path.join(AQUI, '..', '..', '..', 'objetos')


def preparar(origem, destino):
    im = Image.open(origem).convert('RGBA')
    caixa = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    if not caixa:
        print('vazia:', origem)
        return
    im = im.crop(caixa)
    k = max(1, (LADO - 2 * MARGEM) // max(im.size))
    im = im.resize((im.width * k, im.height * k), Image.NEAREST)
    fundo = Image.new('RGB', (im.width + 2 * MARGEM, im.height + 2 * MARGEM), (255, 255, 255))
    fundo.paste(im, (MARGEM, MARGEM), im)
    fundo.save(destino)
    print(os.path.basename(destino), fundo.size, f'x{k}')


os.makedirs(SAI, exist_ok=True)
for peca, pasta in GIROS.items():
    for vista, dir_ in VISTAS.items():
        preparar(os.path.join(QUARTO, 'avulsos', pasta, dir_ + '.png'), os.path.join(SAI, f'{peca}-{vista}.png'))
for peca, arq in SOLTAS.items():
    preparar(os.path.join(QUARTO, arq), os.path.join(SAI, f'{peca}.png'))

import json
SAI_OBJ = os.path.join(AQUI, 'para-meshy', 'objetos')
os.makedirs(SAI_OBJ, exist_ok=True)
for nome, e in json.load(open(os.path.join(OBJETOS, 'escolhidos.json'), encoding='utf-8')).items():
    preparar(os.path.join(OBJETOS, f"{nome}-{e['opcao']}.png"), os.path.join(SAI_OBJ, nome + '.png'))
