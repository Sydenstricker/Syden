// Monta quarto.html: o quarto na base sem porta (pl-512-janela-1), com os móveis recortados e a vista atrás do vidro,
// ao lado do conceito, de dia e de noite. A montagem acontece na própria página, num canvas, porque o pufe se arrasta:
//   - de dia, cada móvel é o recorte pintado; o pufe usa a versão pintada mais perto de onde está e só ganha a
//     INTENSIDADE da luz do lugar novo;
//   - de noite, o fundo é a noite montada (noite.mjs) com a luz do abajur pintada (noite-abajur.mjs), e os móveis são a
//     cor do dia vezes a razão noite/dia;
//   - a vista (../janela/) entra nos pixels do vidro, espelhada, e troca com a hora.
//   node e2e/pixel-art/quarto/novo/quarto/montar.mjs   → quarto.html
//
// PUBLICAR (o lançamento, 16/10/2026: "o quarto novo substitui para todo mundo, assim como o salão isométrico"): com
//   node montar.mjs [salao] --publicar <pasta da página> <pasta das imagens> <endereço das imagens>
// a página sai para o build do site (web/vite.config.ts) do jeito que a política do site aceita: as imagens em arquivos
// com a impressão digital no nome (o cache longo de /app/assets/, em vez de 3–5 MB de imagem dentro do HTML a cada
// visita), o script num arquivo à parte (script-src 'self' não roda script dentro da página) e sem as imagens que só a
// página de teste usa (o conceito, o ícone e a capa de teste). Sem --publicar, a página de teste de sempre, com tudo
// dentro (aberta como arquivo, o canvas não lê imagem de outro arquivo).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CANTOS, N } from './chao.mjs';
import { FIXOS, PUFES } from './lista.mjs';

const AQUI = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1');
// (o ler64 daqui, e não o de ../../imagem.mjs: aquele traz junto o Playwright, que o build do site não tem)
const ler64 = (arquivo) => fs.readFileSync(arquivo).toString('base64');
const iPub = process.argv.indexOf('--publicar');
const PUBLICAR = iPub >= 0 ? { pagina: process.argv[iPub + 1], imagens: process.argv[iPub + 2], url: process.argv[iPub + 3] } : null;
if (PUBLICAR && !(PUBLICAR.pagina && PUBLICAR.imagens && PUBLICAR.url)) throw new Error('--publicar <pasta da página> <pasta das imagens> <endereço das imagens>');
const impressao = (dados) => createHash('sha256').update(dados).digest('hex').slice(0, 10);
// O PACOTE (16/10/2026, relato dele: "demorei uns 15 segundos para carregar o salão"): publicadas uma a uma, eram ~435
// imagens, ~435 idas ao servidor na primeira visita. Agora as imagens de cada cena saem num arquivo só, com o índice de
// onde cada uma começa; a página o baixa de uma vez e recorta em blob: (a política do site já aceita img-src blob:).
const PACOTE_ITENS = new Map(); // nome → dados
const png = (arquivo) => {
  if (!PUBLICAR) return 'data:image/png;base64,' + ler64(arquivo);
  const dados = fs.readFileSync(arquivo), nome = impressao(dados);
  if (!PACOTE_ITENS.has(nome)) PACOTE_ITENS.set(nome, dados);
  return 'pacote:' + nome;
};
function fecharPacote() {
  if (!PUBLICAR) return null;
  const indice = {}, partes = [];
  let pos = 0;
  for (const [nome, dados] of PACOTE_ITENS) { indice[nome] = [pos, dados.length]; partes.push(dados); pos += dados.length; }
  const tudo = Buffer.concat(partes), arquivo = 'cena-pacote-' + impressao(tudo) + '.bin';
  fs.mkdirSync(PUBLICAR.imagens, { recursive: true });
  fs.writeFileSync(path.join(PUBLICAR.imagens, arquivo), tudo);
  return { url: PUBLICAR.url + arquivo, indice, bytes: tudo.length };
}
// OS PACOTES À PARTE (10/11/2026, o coelho de cada um): o que só se usa quando alguém na cena tem aquele corpo (os quadros
// da orelha caída e do musculoso, os mapas de classes, as camadas dos acessórios) vai num pacote por corpo, que a página só
// baixa quando precisa. Na página de teste, dentro dela, como o resto.
const PACOTES_A_PARTE = new Map(); // grupo → Map(nome → dados)
const pngAParte = (grupo, arquivo) => {
  if (!PUBLICAR) return png(arquivo);
  const dados = fs.readFileSync(arquivo), nome = impressao(dados);
  if (!PACOTES_A_PARTE.has(grupo)) PACOTES_A_PARTE.set(grupo, new Map());
  PACOTES_A_PARTE.get(grupo).set(nome, dados);
  return 'pacote@' + grupo + ':' + nome;
};
function fecharPacotesAParte() {
  if (!PUBLICAR) return {};
  const r = {};
  for (const [grupo, itens] of PACOTES_A_PARTE) {
    const indice = {}, partes = [];
    let pos = 0;
    for (const [nome, dados] of itens) { indice[nome] = [pos, dados.length]; partes.push(dados); pos += dados.length; }
    const tudo = Buffer.concat(partes), arquivo = 'cena-corpo-' + grupo + '-' + impressao(tudo) + '.bin';
    fs.writeFileSync(path.join(PUBLICAR.imagens, arquivo), tudo);
    r[grupo] = { url: PUBLICAR.url + arquivo, indice, bytes: tudo.length };
  }
  return r;
}
// O que só a página de teste mostra (o conceito ao lado, as imagens de teste do quadro): fora da publicada.
const soNoTeste = (arquivo) => (PUBLICAR ? null : png(arquivo));
// A CENA (15/10/2026): o mesmo motor monta o QUARTO e o SALÃO da comunidade (e2e/pixel-art/salao/). O SALÃO É 16 × 16
// (pedido dele, mesmo dia: "4× o tamanho"), numa imagem de 1024 px com a casca de salao/casca16.py: a mesma casa do
// quarto (27 × 14,25 px), o fundo do chão em (512, 253). As peças pintadas no quarto (as janelas, os objetos da parede, o
// tapete) estão nas coordenadas dele e vão para as do salão deslocadas de (DX, DY): o fundo do quarto, (256, 226), cai
// no fundo do salão. Como o fundo fica no meio da imagem nas duas cenas, o espelho de uma parede na outra é x → W − 1 − x.
//   node montar.mjs           → quarto.html
//   node montar.mjs salao     → ../../../salao/salao.html
const CENA = process.argv[2] === 'salao' ? 'salao' : 'quarto';
const SALAO = path.join(AQUI, '..', '..', '..', 'salao');
const DX = CENA === 'salao' ? 256 : 0, DY = CENA === 'salao' ? 27 : 0;
const NC = CENA === 'salao' ? 16 : N, WC = CENA === 'salao' ? 1024 : 512;
const CANTOS_DA_CENA = CENA === 'salao' ? { fundo: [512, 253], esquerda: [80, 481], frente: [512, 709], direita: [944, 481] } : CANTOS;
const IMAGENS = {
  ...Object.fromEntries([1, 2, 3, 4].map((n) => ['vista' + n, png(path.join(AQUI, '..', 'janela', `vista-dia-${n}.png`))])),
  ...Object.fromEntries([1, 2, 3, 4].map((n) => ['noite' + n, png(path.join(AQUI, '..', 'janela', `vista-noite-${n}.png`))])),
  conceitoNoite: soNoTeste(path.join(AQUI, '..', '..', 'hibrido', 'conceito-unzoom.png')),
  conceitoDia: soNoTeste(path.join(AQUI, '..', '..', 'hibrido', 'dia.png')),
  // O COELHO PROVISÓRIO (14/10/2026): o do recado do salão, de frente, até o mascote isométrico nascer
  // (e2e/pixel-art/personagem/README.md). Serve para testar a estrutura: pontos, caminhada, ordem e luz.
  coelho: png(path.join(AQUI, '..', '..', '..', '..', '..', 'web', 'src', 'assets', 'salao', 'coelho-do-recado.png')),
};
// O MASCOTE ISOMÉTRICO (personagem/mascote/baixa-120, 14/10/2026): as 4 diagonais, paradas. Os nomes do PixelLab
// (south-east...) viram os do README (sudeste...).
// O MASCOTE 3D (30/10/2026, personagem/blender/meshy/): as poses gravadas do modelo do Meshy (personagem/mascote-3d/,
// as mesmas pastas do PixelLab). Foi o do app de 30/10 a 09/11/2026. DESDE 09/11/2026 O DO APP É O DO PIXELLAB (decisão dele:
// "pode trocar o coelho 3D pelo 2D no quarto de pixel art"; na cena 2D, tudo 2D). MASCOTE=3d no ambiente volta ao 3D, numa
// página à parte (quarto-3d.html, salao-3d.html); MASCOTE=pixellab continua valendo (é o padrão).
const PASTA_DO_MASCOTE = process.env.MASCOTE === '3d' ? 'mascote-3d' : 'mascote';
const MASCOTE = path.join(AQUI, '..', '..', '..', 'personagem', PASTA_DO_MASCOTE, 'baixa-120');
// AS ANIMAÇÕES DO MASCOTE (personagem/animar.mjs e estado.mjs): para cada animação, as pastas em ordem de preferência;
// cada direção vem da primeira que a tiver. Uma pasta com <direção>-<n>.png é uma animação; com <direção>.png, uma pose.
const PERS = path.join(AQUI, '..', '..', '..', 'personagem', PASTA_DO_MASCOTE);
const FONTES = {
  andando: ['baixa-120/animacoes/andando-v3', 'baixa-120/animacoes/andando-v3b'],
  parado: ['baixa-120/animacoes/parado', 'baixa-120'],
  // à toa, de vez em quando (só o mascote 3D tem; sem a pasta, não acontece). Depois do parado: a âncora vem dele.
  varrendo: ['baixa-120/animacoes/varrendo'],
  falando: ['baixa-120/animacoes/falando'],
  // A LANTERNA (ideia dele, 01/12/2026; PixelLab em 07/12/2026): de noite, à toa no quarto, ele anda e para com a lanterna
  // acesa, e de vez em quando varre o quarto com ela (procurando). A luz é feita por código (focoDaLanterna). Corpo sem estas
  // pastas não pega a lanterna (sem CAIR: andar sem ela com a luz saindo da mão seria mentir).
  'andando-lanterna': ['baixa-120/animacoes/andando-lanterna'],
  'parado-lanterna': ['estados/segurando-lanterna'],
  'procurando-lanterna': ['baixa-120/animacoes/procurando-lanterna'],
  // o coelho do balcão acena para quem chega pela porta de entrada do salão (chegouAlguem); só o do PixelLab tem
  acenando: ['baixa-120/animacoes/acenando'],
  // ASSISTINDO À TRANSMISSÃO (relato dele, 09/11/2026: "os coelhos parados no sofá parecem que estão dormindo; estão
  // completamente congelados"): no sofá e no chão diante da TV, de olhos ABERTOS, respirando, mexendo a cabeça e as orelhas,
  // e de vez em quando uma risada (rindo-sofa). Só do desenho do PixelLab (as poses sentadas são dele); sem a direção, a pose.
  // (a de olhos pequenos e fofos, 09/11/2026: os olhos da primeira, pretos e grandes, ficavam "alienígenas", relato dele)
  'assistindo-sofa': ['pl:baixa-120/animacoes/assistindo-sofa-fofo', 'pl:baixa-120/animacoes/assistindo-sofa'],
  'rindo-sofa': ['pl:baixa-120/animacoes/rindo-sofa'],
  // AS REAÇÕES NO SOFÁ (pedido dele, 09/11/2026: "reagindo ao que acontece na stream e demais eventos no salão"): acenar
  // (alguém chegou), aplaudir, e o susto (inclinar-se para a frente). E SENTAR no sofá: os quadros do meio, de pé até sentado.
  'acenando-sofa': ['pl:baixa-120/animacoes/acenando-sofa'],
  'aplaudindo-sofa': ['pl:baixa-120/animacoes/aplaudindo-sofa'],
  'surpreso-sofa': ['pl:baixa-120/animacoes/surpreso-sofa'],
  'sentar-sofa': ['pl:transicoes/sentar-sofa'],
  // JOGANDO NO FLIPERAMA (pedido dele, 09/11/2026: "poderia ter animação para o coelho jogando"): as mãos no controle e o
  // corpo no ritmo, e de vez em quando a empolgação (inclina para a tela e dá um pulinho). Só a do desenho do PixelLab (a pose
  // no fliperama do 3D é outra: lá ela fica parada).
  'jogando-fliperama': ['baixa-120/animacoes/jogando-fliperama'],
  'empolgado-fliperama': ['baixa-120/animacoes/empolgado-fliperama'],
  'assistindo-chao': ['pl:baixa-120/animacoes/assistindo-chao'],
  // SENTADO É O DESENHO DO PIXELLAB ("pl:"), mesmo com o mascote 3D (decisão dele, 30/10/2026): as pernas da malha 3D ficam
  // dentro do moletom, e sentado ele parecia em pé ("de frente parece que ele não tem pernas"), em qualquer pose. Até
  // haver uma malha do mascote sentado (e2e/pixel-art/personagem/blender/meshy/README.md), as poses sentadas, a
  // passagem de sentar e a dos braços na poltrona vêm do desenho, que tem a mesma paleta.
  sentado: ['pl:estados/sentado-2', 'pl:estados/sentado', 'estados/sentado-2'],
  // No sofá: AFUNDADO E RECOSTADO, as pernas esticadas no assento (estado do PixelLab de 09/11/2026, dívida de arte: "uma
  // pose sentada para cada posição do sofá"; as 4 diagonais são as 4 posições). Sem ela, a pose sentada de sempre.
  'sentado-sofa': ['pl:estados/sentado-sofa', 'pl:estados/sentado-2', 'pl:estados/sentado'],
  // Na poltrona, afundado e com os braços nos apoios (pedido dele, 14/10/2026).
  'sentado-poltrona': ['pl:estados/sentado-poltrona', 'estados/sentado-poltrona'],
  // Na cadeira do computador: inclinado para a frente, as mãos no teclado (pedido dele, 14/10/2026: a pose da poltrona,
  // largada, ficava ruim ali).
  // Digitando: o corpo PARADO e só as mãos (personagem/maos.py); a do PixelLab balançava o corpo inteiro.
  'no-computador': ['baixa-120/animacoes/digitando-maos', 'estados/no-computador', 'estados/sentado-2'],
  // NO SALÃO (15/10/2026): na banqueta, que é alta, com as pernas penduradas; e de pé no fliperama, com as mãos no
  // controle. Antes eram a pose sentada genérica e a de pé.
  'sentado-banqueta': ['pl:estados/sentado-banqueta', 'estados/sentado-banqueta'],
  'no-fliperama': ['estados/no-fliperama', 'baixa-120/animacoes/parado', 'baixa-120'],
  lendo: ['estados/lendo-deitado', 'estados/lendo'],
  dormindo: ['estados/dormindo'],
  'dormindo-largado': ['estados/dormindo-largado', 'estados/dormindo'],
  // As TRANSIÇÕES (personagem/transicao.mjs): os quadros do meio entre o parado e a pose; ao contrário, levantar.
  // As fluidas (8 quadros, encadeadas por transicao.mjs) primeiro; onde ainda não existem, as de 2 quadros.
  sentar: ['pl:transicoes/sentar-fluido', 'pl:transicoes/sentar', 'transicoes/sentar-fluido'],
  deitar: ['transicoes/deitar-fluido', 'transicoes/deitar'],
  'deitar-lendo': ['transicoes/deitar-lendo-fluido', 'transicoes/deitar-lendo'],
  // Na poltrona, o fim do sentar com os braços indo para os apoios.
  bracos: ['pl:transicoes/bracos', 'transicoes/bracos'],
};
// As 8 direções do personagem: as diagonais são as de uso; as outras 4 (de frente, de costas, de lado) servem à VIRADA.
const DELES = { sudeste: 'south-east', sudoeste: 'south-west', nordeste: 'north-east', noroeste: 'north-west', sul: 'south', oeste: 'west', norte: 'north', leste: 'east' };
const ANIMACOES = {};
const SO_NO_SALAO = ['sentado-banqueta', 'no-fliperama', 'assistindo-sofa', 'rindo-sofa', 'assistindo-chao', 'acenando-sofa', 'aplaudindo-sofa', 'surpreso-sofa', 'sentar-sofa', 'jogando-fliperama', 'empolgado-fliperama'];
// DEITADO DE CABEÇA PARA A FRENTE, NO DESENHO DO PIXELLAB (a auditoria visual, 09/11/2026): com a cama girada para o norte
// (a cabeceira do nosso lado), o comprido da cama fica a uns 28° na tela. As diagonais do norte do PixelLab deitado desenham
// o corpo a uns 50°, com os pés subindo para fora do colchão, em direção ao criado-mudo; as de lado (leste e oeste)
// desenham o corpo quase na horizontal, com a cabeça do mesmo lado, como as diagonais do norte do mascote 3D (o render do
// Blender, com a câmera de verdade). Então, só no desenho do PixelLab e só deitado, o noroeste usa o oeste e o nordeste usa
// o leste. (As diagonais do sul dos dois já batem com a cama.)
const DEITADO = ['lendo', 'dormindo', 'dormindo-largado'];
const DELES_DEITADO_PL = { ...DELES, nordeste: 'east', noroeste: 'west' };
// Para cada animação e cada direção, os ARQUIVOS dos quadros: a primeira pasta que tiver a direção. (Uma função, desde
// 10/11/2026: o coelho de cada um usa a mesma escolha nos outros corpos; ver "O COELHO DE CADA UM", abaixo.)
//   base: a pasta do corpo; pl: a pasta do desenho do PixelLab ("pl:"); doPixelLab: o corpo é desenho do PixelLab;
//   cair: mais pastas por animação, depois das de FONTES (a pose mais perto do MESMO corpo, onde a dele falta).
//   aceita: se a pasta serve (o coelho de cada um só usa as que coelho-cena.py já mediu).
function resolverAnimacoes(base, pl, doPixelLabSempre, cair = {}, aceita = () => true) {
  const r = {};
  for (const [nome, pastas0] of Object.entries(FONTES)) {
    if (CENA !== 'salao' && SO_NO_SALAO.includes(nome)) continue;
    if (CENA === 'salao' && nome.endsWith('-lanterna')) continue; // a lanterna é do quarto
    r[nome] = {};
    const pastas = [...pastas0, ...(cair[nome] ?? [])];
    for (const nossa of Object.keys(DELES)) {
      for (const p of pastas) {
        const doPixelLab = p.startsWith('pl:') || doPixelLabSempre;
        const deles = (DEITADO.includes(nome) && doPixelLab ? DELES_DEITADO_PL : DELES)[nossa];
        // "pl:" é a pasta do desenho do PixelLab, qualquer que seja o mascote (ver sentado, acima)
        const dir = p.startsWith('pl:') ? path.join(pl, p.slice(3)) : path.join(base, p);
        if (!fs.existsSync(dir)) continue;
        const quadros = fs.readdirSync(dir).filter((f) => f.startsWith(deles + '-') && /-\d+\.png$/.test(f)).sort((a, b) => Number(a.match(/-(\d+)\.png$/)[1]) - Number(b.match(/-(\d+)\.png$/)[1]));
        const lista = quadros.length ? quadros : fs.existsSync(path.join(dir, deles + '.png')) ? [deles + '.png'] : [];
        if (lista.length && aceita(dir, lista)) { r[nome][nossa] = lista.map((f) => path.join(dir, f)); break; }
      }
    }
  }
  return r;
}
const PERSONAGEM = path.join(AQUI, '..', '..', '..', 'personagem');
const ARQUIVOS_DO_MASCOTE = resolverAnimacoes(PERS, path.join(PERSONAGEM, 'mascote'), PASTA_DO_MASCOTE === 'mascote');
for (const [nome, porDir] of Object.entries(ARQUIVOS_DO_MASCOTE)) ANIMACOES[nome] = Object.fromEntries(Object.entries(porDir).map(([d, arqs]) => [d, arqs.map((f) => png(f))]));
for (const [nosso, deles] of [['sudeste', 'south-east'], ['sudoeste', 'south-west'], ['nordeste', 'north-east'], ['noroeste', 'north-west']]) {
  IMAGENS['mascote-' + nosso] = png(path.join(MASCOTE, deles + '.png'));
}
// AS 4 POSIÇÕES DE CADA MÓVEL (girar.mjs): as 4 diagonais do mesmo móvel, na ordem do botão Girar. Móvel sem as 4
// vistas fica onde foi pintado.
// A mesa vem LIMPA (decisão dele, 15/10/2026: "o móvel deve ser uma coisa, os elementos outra"); a plantinha e os
// livros que chegaram a vir pintados nela (mesa-teclado-enfeitada-giros) são OBJETOS DE CIMA, peças à parte. As plantas
// são o mesmo desenho nas 4 posições (uma planta é igual de todos os lados).
// O SOFÁ NOVO DO SALÃO (09/11/2026, pedido dele: "crie um sofá novo; ele deve estar PERFEITO"): o de dois lugares, do tamanho do
// coelho e o mesmo dos quatro lados (salao/sofa-novo/). O de antes (o de canto, moveis/sofa-giros) fica guardado: SOFA_VELHO=1
// no ambiente o traz de volta.
const SOFA_NOVO = !process.env.SOFA_VELHO && fs.existsSync(path.join(SALAO, 'sofa-novo', 'giros', 'south-west.png'));
const SOFA_DO_SALAO = SOFA_NOVO ? 'S:../sofa-novo/giros' : 'S:sofa-giros';
const GIROS = CENA === 'salao'
  // O SALÃO: os móveis escolhidos (salao/moveis/), LIMPOS (sem garrafas, canecas e videogame: o que vai em cima é objeto),
  // mais as plantas do quarto. A banqueta entra duas vezes (o mesmo desenho).
  ? { sofa: SOFA_DO_SALAO, tv: 'S:tv-limpa-giros', fliperama: 'S:fliperama-giros', balcao: 'S:balcao-limpo-giros', estante: 'S:estante-giros', mesinha: 'S:mesinha-limpa-giros', banqueta: 'S:banqueta-giros', 'banqueta-2': 'S:banqueta-giros', 'planta-alta': 'planta-alta-giros', 'planta-baixa': 'planta-baixa-giros',
    // o 16 × 16: mais um sofá (o mesmo desenho) e as duas poltronas do quarto, sem gerar arte nova
    'sofa-2': SOFA_DO_SALAO, poltrona: 'poltrona-giros', 'poltrona-2': 'poltrona-giros',
    // os móveis novos do 16 × 16 (escolhidos por ele: a caixa de som 4 e o pufão 1), e as 4 cadeiras da mesa de jogos
    'mesa-jogo': 'S:mesa-jogo-giros', cadeira: 'S:cadeira-giros', 'cadeira-2': 'S:cadeira-giros', 'cadeira-3': 'S:cadeira-giros', 'cadeira-4': 'S:cadeira-giros',
    jukebox: 'S:jukebox-giros', microfone: 'S:microfone-giros', pufao: 'S:pufao-giros', ilha: 'S:ilha-giros', geladeira: 'S:geladeira-giros' }
  : { poltrona: 'poltrona-giros', abajur: 'criado-mudo-pes-limpo-giros', 'guarda-roupa': 'guarda-roupa-giros', cama: 'cama-casal-giros', mesa: 'mesa-teclado-giros', 'planta-alta': 'planta-alta-giros', 'planta-baixa': 'planta-baixa-giros',
    // o ventilador de pé (09/11/2026, dívida de arte: "um ventilador ou um ar-condicionado"), avulso.mjs + girar.mjs
    ventilador: 'ventilador-giros',
    // a caminha do gato (09/11/2026, pedido dele: "o gato não tem caminha dele? seria um acessório pertinente"), avulso.mjs +
    // girar.mjs: redonda, com a borda mais baixa na entrada (é ela que mostra o giro). O gato dorme nela (lugaresDoGato).
    'caminha-gato': 'caminha-gato-giros' };
const ORDEM_DO_GIRO = ['south-west', 'north-west', 'north-east', 'south-east'];
for (const [id, pasta] of Object.entries(GIROS)) {
  const dir = pasta.startsWith('S:') ? path.join(SALAO, 'moveis', pasta.slice(2)) : path.join(AQUI, 'avulsos', pasta);
  if (ORDEM_DO_GIRO.every((d) => fs.existsSync(path.join(dir, d + '.png')))) ORDEM_DO_GIRO.forEach((d, l) => { IMAGENS['giro-' + id + l] = png(path.join(dir, d + '.png')); });
}
// AS QUATRO CAMAS (decisão dele, 20/10/2026: "as quatro vêm LIBERADAS de uma vez", sem conquista): avulsos/cama-casal-1..4,
// cada uma com os giros dela (girar.mjs). A 2 é a de fábrica (cama-casal-giros). A escolhida mora em "cores" (como a opção do
// pôster), e a página troca as vistas da cama; o resto (o pé, deitar, a ordem de desenho) lê as vistas.
const CAMAS = {};
if (CENA === 'quarto') for (const [nome, pasta] of [['cama-1', 'cama-casal-1-giros'], ['cama-2', 'cama-casal-giros'], ['cama-3', 'cama-casal-3-giros'], ['cama-4', 'cama-casal-4-giros']]) {
  const dir = path.join(AQUI, 'avulsos', pasta);
  if (!ORDEM_DO_GIRO.every((d) => fs.existsSync(path.join(dir, d + '.png')))) continue;
  CAMAS[nome] = true;
  if (nome !== 'cama-2') ORDEM_DO_GIRO.forEach((d, l) => { IMAGENS['giro-cama@' + nome + l] = png(path.join(dir, d + '.png')); }); // (a 2 são as giro-cama)
}
// O SOFÁ QUE AFUNDA (relato dele, 09/11/2026: "parece que eles se sentam POR CIMA do sofá"): as mesmas 4 vistas com a almofada
// de quem senta afundada (salao/sofa-ocupado/: <vista>-0, -1 e -01, repintadas só nas almofadas). A página escolhe pela
// ocupação de cada sofá (ver vistaDoSofa).
if (CENA === 'salao') for (const ocup of ['0', '1', '01']) {
  const dir = SOFA_NOVO ? path.join(SALAO, 'sofa-novo', 'ocupado') : path.join(SALAO, 'sofa-ocupado');
  if (ORDEM_DO_GIRO.every((d) => fs.existsSync(path.join(dir, d + '-' + ocup + '.png')))) ORDEM_DO_GIRO.forEach((d, l) => { IMAGENS['giro-sofa@' + ocup + l] = png(path.join(dir, d + '-' + ocup + '.png')); });
}
// A MÁSCARA DA TELA (pedido dele, 15/10/2026: "me fala qual o arquivo da TV que eu crio um com máscara"): uma cópia da
// vista de frente com a tela pintada de MAGENTA puro (255, 0, 255), ao lado dela: <vista>-tela.png. Quando existe, ela
// decide quais pixels são tela (no lugar da medida de telas.json e da procura pela cor).
for (const id of ['tv', 'fliperama']) {
  const pasta = GIROS[id]; if (!pasta?.startsWith('S:')) continue;
  for (const l of [0, 3]) { const f = path.join(SALAO, 'moveis', pasta.slice(2), ORDEM_DO_GIRO[l] + '-tela.png'); if (fs.existsSync(f)) IMAGENS['tela-' + id + l] = png(f); }
}
// A CADEIRA DO COMPUTADOR gira livre (física): as 8 vistas, e a que aparece é a mais perto do ângulo dela.
const OITO = ['south-west', 'south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west'];
if (CENA === 'quarto' && OITO.every((d) => fs.existsSync(path.join(AQUI, 'avulsos', 'cadeira-giros', d + '.png')))) for (const d of OITO) IMAGENS['cadeira-' + d] = png(path.join(AQUI, 'avulsos', 'cadeira-giros', d + '.png'));
// OS ESTADOS DE UM MÓVEL (estado.mjs): o mesmo objeto, editado, nas mesmas vistas e no mesmo enquadramento.
const ESTADOS = CENA === 'quarto' ? { 'guarda-roupa': { aberto: 'guarda-roupa-aberto-giros' } } : {};
for (const [id, estados] of Object.entries(ESTADOS)) for (const [nome, pasta] of Object.entries(estados)) {
  const dir = path.join(AQUI, 'avulsos', pasta);
  if (ORDEM_DO_GIRO.every((d) => fs.existsSync(path.join(dir, d + '.png')))) ORDEM_DO_GIRO.forEach((d, l) => { IMAGENS['giro-' + id + '-' + nome + l] = png(path.join(dir, d + '.png')); });
}
// A HÉLICE GIRANDO (ventilador-quadros.mjs, 10/11/2026): os quadros da hélice de cada vista do ventilador, por código.
if (CENA === 'quarto') {
  const dir = path.join(AQUI, 'avulsos', 'ventilador-girando');
  for (const q of [0, 1, 2]) if (ORDEM_DO_GIRO.every((d) => fs.existsSync(path.join(dir, d + '-' + q + '.png')))) ORDEM_DO_GIRO.forEach((d, l) => { IMAGENS['giro-ventilador@gira' + q + '_' + l] = png(path.join(dir, d + '-' + q + '.png')); });
}
// A CABEÇA OSCILANDO, DESENHADA (11/11/2026, aprovada por ele quadro a quadro): por vista, as posições da cabeça (ventilador-oscilacao.mjs,
// com os quadros do meio do PixelLab) × os 3 quadros da hélice (ventilador-quadros.mjs). Num pacote À PARTE: só quem põe um
// ventilador para oscilar o baixa; vista sem os quadros fica com a oscilação por código.
const OSC_VENT = [null, null, null, null];
if (CENA === 'quarto') {
  const dir = path.join(AQUI, 'avulsos', 'ventilador-oscilando');
  ORDEM_DO_GIRO.forEach((d, l) => {
    const arq = (n, q) => path.join(dir, d + '-' + n + '-' + q + '.png');
    let n = 0; while (fs.existsSync(arq(n, 0))) n++;
    if (!n || !Array.from({ length: n }, (_, i) => i).every((i) => [0, 1, 2].every((q) => fs.existsSync(arq(i, q))))) return;
    OSC_VENT[l] = Array.from({ length: n }, (_, i) => [0, 1, 2].map((q) => pngAParte('ventilador', arq(i, q))));
  });
}
// A PASSAGEM entre dois estados (animar-estado.mjs): os quadros do meio, das portas abrindo; fechar toca ao avesso.
const PASSAGENS = CENA === 'quarto' ? { 'guarda-roupa': 'guarda-roupa-aberto-passagem' } : {};
for (const [id, pasta] of Object.entries(PASSAGENS)) {
  const dir = path.join(AQUI, 'avulsos', pasta);
  if (ORDEM_DO_GIRO.every((d) => fs.existsSync(path.join(dir, d + '-1.png')))) ORDEM_DO_GIRO.forEach((d, l) => { for (const k of [0, 1]) IMAGENS['passagem-' + id + l + '-' + k] = png(path.join(dir, d + '-' + k + '.png')); });
}
// A JANELA MÓVEL (pedido dele, 14–15/10/2026: "mudar a janela de lugar, o tipo de janela, e não só o lado de fora"). O
// quarto sem janela (janelas/sem-janela.py) e cada tipo como peça (janelas/pecas.py), nas coordenadas de onde foi
// pintado; a página a leva para onde ela estiver.
const JAN_DIR = path.join(AQUI, 'janelas');
// As imagens de teste do quadro da comunidade (só na página de teste do salão): o ícone do Syden e a imagem da loja.
if (CENA === 'salao') {
  const WEB = path.join(AQUI, '..', '..', '..', '..', '..', 'web', 'public');
  IMAGENS.iconeDeTeste = soNoTeste(path.join(WEB, 'icon-512.png'));
  IMAGENS.capaDeTeste = soNoTeste(path.join(AQUI, '..', '..', '..', 'salao', 'bases', 'tarde-1.png'));
  // as luzinhas do alto das paredes, à parte (salao/luzes16.py): vão por cima da janela e dos objetos da parede
  IMAGENS.luzes = png(path.join(SALAO, 'luzes16.png'));
  // os balões das reações (Kenney Emotes, CC0, os mesmos das reações da chamada: web/public/reacoes/), 16 × 16
  for (const b of ['exclamation', 'heart', 'laugh', 'faceHappy', 'faceSad', 'stars', 'question', 'music']) IMAGENS['balao-' + b] = png(path.join(AQUI, '..', '..', '..', '..', '..', 'web', 'public', 'reacoes', b + '.png'));
}
// AS PLANTAS (06/11/2026): as cascas do quarto em L e do cubículo (janelas/plantas.py), de dia e de noite.
if (CENA === 'quarto') for (const pl of ['l', 'cubiculo']) for (const q of ['dia', 'noite']) IMAGENS['sem-' + q + '-' + pl] = png(path.join(JAN_DIR, `sem-janela-${q}-${pl}.png`));
// A LUZ DO ABAJUR PINTADA NAS OUTRAS PLANTAS (noite-abajur-plantas.mjs, 09/11/2026): a noite da planta com a luz pintada em
// volta do criado-mudo no lugar de fábrica dela, e a caixa repintada (para misturar a borda, como no quarto de sempre).
const ABAJUR_DAS_PLANTAS = {};
if (CENA === 'quarto' && fs.existsSync(path.join(JAN_DIR, 'noite-abajur-plantas.json'))) for (const [pl, m] of Object.entries(JSON.parse(fs.readFileSync(path.join(JAN_DIR, 'noite-abajur-plantas.json'), 'utf8')))) {
  const f = path.join(JAN_DIR, `sem-janela-noite-abajur-${pl}.png`);
  if (fs.existsSync(f)) { IMAGENS['sem-noite-abajur-' + pl] = png(f); ABAJUR_DAS_PLANTAS[pl] = m; }
}
for (const q of ['dia', 'noite', 'noite-abajur']) IMAGENS['sem-' + q] = png(CENA === 'salao' ? path.join(SALAO, q === 'dia' ? 'base16.png' : 'noite16.png') : path.join(JAN_DIR, `sem-janela-${q}.png`));
const JANELAS = {};
// No salão, a de tijolo primeiro (janelas/avulsa.mjs) e sem a de cortinas: "além de ter mancha, não combina com a estética
// da sala" (relato dele, 15/10/2026).
for (const tipo of CENA === 'salao' ? ['tijolo', 'original', 'arco', 'redonda', 'floreira'] : ['original', 'arco', 'redonda', 'floreira', 'cortinas']) {
  const d = path.join(JAN_DIR, tipo);
  if (!fs.existsSync(path.join(d, 'janela.json'))) continue;
  JANELAS[tipo] = JSON.parse(fs.readFileSync(path.join(d, 'janela.json'), 'utf8'));
  const arqs = ['peca-dia', 'peca-noite', 'vidro', 'luar', ...(JANELAS[tipo].cortina ? ['cortina-dia', 'cortina-noite'] : []), ...(JANELAS[tipo].abre ? ['aberta-dia', 'aberta-vao', 'aberta-vidro', 'luar-aberta'] : [])];
  for (const a of arqs) IMAGENS[`jan-${tipo}-${a}`] = png(path.join(d, a + '.png'));
}
// OS OBJETOS DA PAREDE (parede/itens.mjs e parede/pecas.py): como a janela, peças nas coordenadas de onde foram pintados.
// O BICHO DO QUARTO, O GATO (09/11/2026, personagem/gato.mjs; ver "O BICHO DO QUARTO" na página). Só no quarto, nas 4
// diagonais: as poses (sentado, dormindo, em pé) e as passagens e laços, um arquivo por quadro. A direção que falta numa
// animação cai na do mesmo lado (de frente ↔ de frente).
const GATO_DIR = path.join(AQUI, '..', '..', '..', 'personagem', 'gato');
const GATO_QUADROS = {};
if (CENA === 'quarto' && fs.existsSync(GATO_DIR)) {
  const PASTAS_DO_GATO = { dormindo: 'estados/dormindo', respira: 'animacoes/dormindo-respira', acordar: 'animacoes/espreguicar-12', deitar: 'animacoes/deitar', sentado: 'base', rabo: 'animacoes/sentado-rabo', 'em-pe': 'estados/em-pe', andando: 'animacoes/andando', sentar: 'animacoes/sentar', lambendo: 'animacoes/lambendo', pulo: 'animacoes/pulo',
    // (09/11/2026, a segunda rodada: o agachado e as passagens dele, e as coisas de gato)
    agachado: 'estados/agachado', agachar: 'animacoes/agachar', mirar: 'animacoes/mirar', saltar: 'animacoes/saltar', esfregar: 'animacoes/esfregar', amassar: 'animacoes/amassar', bocejar: 'animacoes/bocejar' };
  for (const [nome, pasta] of Object.entries(PASTAS_DO_GATO)) for (const [nossa, deles] of [['sudeste', 'south-east'], ['sudoeste', 'south-west'], ['nordeste', 'north-east'], ['noroeste', 'north-west']]) {
    const d = path.join(GATO_DIR, pasta);
    if (!fs.existsSync(d)) continue;
    const qs = fs.readdirSync(d).filter((f) => f.startsWith(deles + '-') && /-\d+\.png$/.test(f)).sort((a, b) => Number(a.match(/-(\d+)\.png$/)[1]) - Number(b.match(/-(\d+)\.png$/)[1]));
    const lista = qs.length ? qs : fs.existsSync(path.join(d, deles + '.png')) ? [deles + '.png'] : [];
    if (lista.length) (GATO_QUADROS[nome] ??= {})[nossa] = lista.map((f) => png(path.join(d, f)));
  }
}
// OS BALÕES DO QUARTO (09/11/2026, pedidos dele: "zzz e demais ações para o gato", e a pirueta com corações do coelho
// clicado): os balõezinhos em pixel art das reações da chamada (web/public/reacoes/, o Kenney Emotes Pack, CC0; o crédito
// já está nos termos, seção 10), 16 × 16, sem ampliar. O nome nosso → o arquivo deles. Do gato e do coelho do quarto.
const BALOES_DO_QUARTO = {};
if (CENA === 'quarto') {
  const REACOES = path.join(AQUI, '..', '..', '..', '..', '..', 'web', 'public', 'reacoes');
  for (const [nosso, deles] of Object.entries({ zzz: 'sleeps', coracao: 'heart', coracoes: 'hearts', susto: 'exclamation', nota: 'music', pontos: 'dots3' })) {
    const f = path.join(REACOES, deles + '.png');
    if (fs.existsSync(f)) BALOES_DO_QUARTO[nosso] = png(f);
  }
}
const ITENS_PAREDE = {};
for (const item of ['fone', 'quadro', 'cortica', 'prateleira', 'pintura', 'prateleira-bar', 'prateleira-snacks', 'trofeus', 'neon', 'relogio', 'violao', 'porta', 'poster', 'cafe', 'entrada']) {
  // no salão, a versão pintada no tijolo dele, se houver (parede-salao/). E a GERADA SEM PAREDE (avulsos.py: "avulso" no
  // item.json) vale nos dois: o recorte do quarto, tirado da pintura na parede, trazia pedaços dela e um contorno sujo
  // (relato dele, 17/10/2026: "não estamos usando o asset limpo sem fundo que veio do PixelLab?").
  const ds = path.join(AQUI, 'parede-salao', item), dq = path.join(AQUI, 'parede', item);
  const limpo = fs.existsSync(path.join(ds, 'item.json')) && JSON.parse(fs.readFileSync(path.join(ds, 'item.json'), 'utf8')).avulso != null;
  const d = fs.existsSync(path.join(ds, 'item.json')) && (CENA === 'salao' || (limpo && fs.existsSync(path.join(dq, 'item.json')))) ? ds : dq;
  if (!fs.existsSync(path.join(d, 'item.json'))) continue;
  ITENS_PAREDE[item] = JSON.parse(fs.readFileSync(path.join(d, 'item.json'), 'utf8'));
  for (const q of ['dia', 'noite']) IMAGENS['par-' + item + '-' + q] = png(path.join(d, 'peca-' + q + '.png'));
  // QUE ABRE (a porta de entrada do salão, 09/11/2026): a mesma peça com a folha aberta (parede/entrada.py)
  if (ITENS_PAREDE[item].aberta) for (const q of ['dia', 'noite']) IMAGENS['par-' + item + '-aberta-' + q] = png(path.join(d, 'peca-aberta-' + q + '.png'));
  // COM TEXTO (o pôster do café, 17/10/2026): a parede da esquerda tem a peça própria, porque o espelho leria o texto ao
  // contrário (ver parede/de-imagem.py).
  if (ITENS_PAREDE[item].texto) for (const q of ['dia', 'noite']) IMAGENS['par-' + item + '-esq-' + q] = png(path.join(d, 'peca-' + q + '-esq.png'));
  // AS OPÇÕES DE UM OBJETO (o pôster, 16/10/2026: "o usuário pode escolher qual pôster usar?"): opcoes/<nome>/, geradas
  // por parede/avulsos.py forçando cada opção. A de fábrica é a do próprio item; a escolha vai em "cores" (como o tapete).
  const dop = path.join(d, 'opcoes');
  if (fs.existsSync(dop)) {
    const ops = fs.readdirSync(dop).map((nome) => ({ ...JSON.parse(fs.readFileSync(path.join(dop, nome, 'item.json'), 'utf8')), nome })).sort((a, b) => a.avulso - b.avulso);
    ITENS_PAREDE[item].opcoes = Object.fromEntries(ops.map((o) => [o.nome, { ocupa: o.ocupa, alto: o.alto }]));
    ITENS_PAREDE[item].fabrica = ops.find((o) => o.avulso === ITENS_PAREDE[item].avulso)?.nome ?? ops[0].nome;
    for (const o of ops) for (const q of ['dia', 'noite']) IMAGENS['par-' + item + '@' + o.nome + '-' + q] = png(path.join(dop, o.nome, 'peca-' + q + '.png'));
  }
}
const QUADROS = [], ANIMACOES_IDX = {};
const RECEITAS_NA_CENA = PASTA_DO_MASCOTE === 'mascote', CORPOS_DA_CENA = {}, TIRAS_DE_MAPA = [];
{ const indice = new Map();
  for (const [nome, dirs] of Object.entries(ANIMACOES)) {
    ANIMACOES_IDX[nome] = {};
    for (const [d, qs] of Object.entries(dirs)) ANIMACOES_IDX[nome][d] = qs.map((q) => { if (!indice.has(q)) { indice.set(q, QUADROS.length); QUADROS.push(q); } return indice.get(q); });
  }
  // ============================== O COELHO DE CADA UM (10/11/2026) ==============================
  // Pedido dele: "um ecossistema integrado": o coelho que cada pessoa monta no criador (Aparência → Avatar) aparece no quarto e
  // no salão com o corpo, as cores e os acessórios dela. Para cada corpo, as mesmas animações de FONTES (a mesma escolha de
  // pasta, por resolverAnimacoes); onde o corpo não tem a pose, a mais perto DELE (CAIR: nunca de outro corpo), e o que nem
  // assim existe (varrendo) fica sem, e a página não o faz. Cada quadro leva o mapa de classes, o tom de referência e o lugar
  // dos acessórios, de web/scripts/coelho-cena.py (personagem/cena/); a página pinta com a mesma conta do criador
  // (web/src/coelho/montar.ts). Com o mascote 3D (MASCOTE=3d), todos continuam o mascote, como antes.
  const CAIR = {
    andando: ['baixa-120/animacoes/andando'],
    acenando: ['baixa-120/animacoes/falando'],
    'assistindo-sofa': ['estados/sentado-sofa'], 'rindo-sofa': ['estados/sentado-sofa'], 'acenando-sofa': ['estados/sentado-sofa'],
    'aplaudindo-sofa': ['estados/sentado-sofa'], 'surpreso-sofa': ['estados/sentado-sofa'],
    'jogando-fliperama': ['estados/no-fliperama', 'baixa-120/animacoes/parado'], 'empolgado-fliperama': ['estados/no-fliperama', 'baixa-120/animacoes/parado'],
    'assistindo-chao': ['estados/sentado-2'],
  };
  const DIRS_DOS_DADOS = ['south-east', 'south-west', 'north-east', 'north-west', 'south', 'west', 'north', 'east'];
  const arqDados = path.join(PERSONAGEM, 'cena', 'dados.json');
  if (RECEITAS_NA_CENA && !fs.existsSync(arqDados)) throw new Error('falta ' + arqDados + ': rode py -3 web/scripts/coelho-cena.py');
  const D = RECEITAS_NA_CENA ? JSON.parse(fs.readFileSync(arqDados, 'utf8')) : { corpos: {} };
  const idx = (q) => { if (!indice.has(q)) { indice.set(q, QUADROS.length); QUADROS.push(q); } return indice.get(q); };
  for (const [corpo, C] of Object.entries(D.corpos)) {
    // (cada quadro uma vez por corpo: as animações repetem quadros, e as poses de reserva mais ainda; elas guardam o número)
    const raiz = path.join(PERSONAGEM, corpo), tiras = new Map(), animacoes = {}, quadros = [], unicos = new Map();
    const unico = (e) => { const k = JSON.stringify(e); if (!unicos.has(k)) { unicos.set(k, quadros.length); quadros.push(e); } return unicos.get(k); };
    // (uma pose nova que coelho-cena.py ainda não mediu fica de fora, com um aviso, até rodá-lo: a de antes continua)
    const medida = (dir, lista) => {
      const pasta = path.relative(raiz, dir).split(path.sep).join('/');
      if (!lista.every((f) => C.pastas[pasta]?.arquivos[f])) { console.warn(`aviso: ${corpo}/${pasta} sem os mapas de todos os quadros (rode py -3 web/scripts/coelho-cena.py); fica de fora`); return false; }
      if (C.pastas[pasta].semRelatorio) { console.warn(`aviso: ${corpo}/${pasta} sem o lugar dos acessórios (rode py -3 e2e/pixel-art/personagem/acessorio-camadas.py e depois coelho-cena.py); fica de fora`); return false; }
      return true;
    };
    const arquivos = corpo === 'mascote' ? ARQUIVOS_DO_MASCOTE : resolverAnimacoes(raiz, raiz, true, CAIR, medida);
    for (const [nome, porDir] of Object.entries(arquivos)) {
      animacoes[nome] = {};
      // cada quadro: [o quadro, a tira do mapa, x na tira, ref do pelo, ref da roupa, { acessório: [dx, dy] } ou 0, a direção do arquivo]
      for (const [d, arqs] of Object.entries(porDir)) animacoes[nome][d] = arqs.map((f) => {
        const pasta = path.relative(raiz, path.dirname(f)).split(path.sep).join('/'), arq = path.basename(f), P = C.pastas[pasta];
        if (!P?.arquivos[arq]) throw new Error(`${corpo}/${pasta}/${arq} sem mapa: rode py -3 web/scripts/coelho-cena.py`);
        if (!tiras.has(pasta)) { tiras.set(pasta, TIRAS_DE_MAPA.length); TIRAS_DE_MAPA.push(pngAParte(corpo, path.join(PERSONAGEM, 'cena', P.mapa))); }
        const dirArq = arq.match(/^(.*?)(?:-\d+)?\.png$/)[1], ref = P.refs[dirArq] ?? [1, 1], acc = {};
        for (const [a, lugares] of Object.entries(P.acc)) if (lugares[arq]) acc[a] = lugares[arq];
        return unico([idx(corpo === 'mascote' ? png(f) : pngAParte(corpo, f)), tiras.get(pasta), P.arquivos[arq][0], ref[0], ref[1], Object.keys(acc).length ? acc : 0, DIRS_DOS_DADOS.indexOf(dirArq)]);
      });
    }
    const camadas = {};
    // a camada de cada direção é a do parado; "estado-<pose>/<direção>" é a própria de uma pose deitada (o boné deitado)
    for (const [acc, dirs] of Object.entries(C.camadas)) { camadas[acc] = {}; for (const d of dirs) camadas[acc][d] = pngAParte(corpo, d.includes('/') ? path.join(raiz, 'acessorios', acc, d + '-0.png') : path.join(raiz, 'acessorios', acc, 'parado', d + '-0.png')); }
    CORPOS_DA_CENA[corpo] = { quadros, animacoes, camadas };
  } }
// OS OBJETOS DE CIMA (../../../objetos/, escolhidos.json: a opção escolhida de cada um): 4 vistas do mesmo objeto, ou a
// mesma vista nas 4 posições para o que é igual de todos os lados (o copo, a planta).
const OBJ_DIR = path.join(AQUI, '..', '..', '..', 'objetos');
const OBJETOS_DE_CIMA = {};
const PEQUENOS = fs.existsSync(path.join(OBJ_DIR, 'pequenos', 'escolhidos.json')) ? JSON.parse(fs.readFileSync(path.join(OBJ_DIR, 'pequenos', 'escolhidos.json'), 'utf8')) : {};
if (fs.existsSync(path.join(OBJ_DIR, 'escolhidos.json'))) for (const [id, meta] of Object.entries(JSON.parse(fs.readFileSync(path.join(OBJ_DIR, 'escolhidos.json'), 'utf8')))) {
  // A PIZZA SAI até o forno a lenha existir (decisão dele, 18/10/2026: "a pizza sem forno não vejo sentido"); sem ela no
  // catálogo, a que estava num salão salvo some sozinha (a arrumação só veste o que a página conhece).
  if (id === 'pizza') continue;
  // NO TAMANHO FINAL (09/11/2026, objetos/pequenos.mjs): os que nasceram no quadro de 24 px, na escala do quarto, valem no
  // lugar dos de 40 a 56 px; o que ainda não tem o pequeno fica com o antigo.
  const peq = PEQUENOS[id], dir = peq ? path.join(OBJ_DIR, 'pequenos') : OBJ_DIR;
  const giros = path.join(dir, id + '-giros');
  const vistas = ORDEM_DO_GIRO.every((d) => fs.existsSync(path.join(giros, d + '.png'))) ? ORDEM_DO_GIRO.map((d) => path.join(giros, d + '.png')) : [0, 1, 2, 3].map(() => (peq ? path.join(dir, peq) : path.join(OBJ_DIR, id + '-' + meta.opcao + '.png')));
  if (!vistas.every((f) => fs.existsSync(f))) continue;
  OBJETOS_DE_CIMA[id] = { nome: meta.nome };
  vistas.forEach((f, l) => { IMAGENS['obj-' + id + l] = png(f); });
}
// No salão, dos pintados no quarto só o tapete (descido 27 px na página, como as outras peças do quarto).
const MOVEIS = (CENA === 'salao' ? FIXOS.filter((m) => m.id === 'tapete') : [...FIXOS, ...PUFES]).map((m) => ({ id: m.id, pe: m.pe, alto: m.alto ?? 34, deitado: !!m.deitado, pufe: m.id.startsWith('pufe') }));
for (const m of MOVEIS) {
  IMAGENS[m.id] = png(path.join(AQUI, 'pecas', m.id + '.png'));
  IMAGENS[m.id + '-sombra'] = png(path.join(AQUI, 'pecas', m.id + '-sombra.png'));
}

// O BANHEIRO DO SALÃO (09/11/2026, pedido dele: "pode criar o banheiro de fato para o salão? Use o banheiro 3D atual como
// referência, para não destoar"): o cômodo atrás da porta do banheiro, pronto por salao/banheiro/montar.py (a cena de dia e
// de noite, a porta de dentro, o patinho de dia e de noite, e banheiro.json com as medidas). Sem ele, a porta é só enfeite.
const PRONTO_DO_BANHEIRO = path.join(SALAO, 'banheiro', 'pronto');
const BANHEIRO_META = CENA === 'salao' && fs.existsSync(path.join(PRONTO_DO_BANHEIRO, 'banheiro.json')) ? JSON.parse(fs.readFileSync(path.join(PRONTO_DO_BANHEIRO, 'banheiro.json'), 'utf8')) : null;
if (BANHEIRO_META) for (const q of ['dia', 'noite', 'porta', 'pato-dia', 'pato-noite']) IMAGENS['banheiro-' + q] = png(path.join(PRONTO_DO_BANHEIRO, q + '.png'));
// O topo da página de teste do salão (a do quarto fica como está, logo abaixo no HTML).
const SALAO_TOPO = `<h1>O salão da comunidade</h1>
<p>O salão isométrico, da turma. <b>Arraste e gire</b> os móveis (no app, só quem administra). Os botões de teste simulam o
que o app manda: <b>Pessoas na call</b> (quem transmite vai para a TV, quem joga para o fliperama, o resto senta no sofá e nas
banquetas), <b>Ao vivo</b> (a TV liga e mostra quem transmite, com as setas de canal), <b>Imagem da comunidade</b> (o ícone ou a
capa no quadro) e <b>Recado</b> (o balão do coelho atrás do balcão; clicar no balcão mostra de novo). Ligue as <b>Funções do
app</b> para ver o nome de cada objeto ao passar o mouse. A arrumação fica guardada neste navegador.</p>`;
const PACOTE = fecharPacote();
const A_PARTE = fecharPacotesAParte();
// O GERADOR DE MAPAS DO PIXEL ART LIGHTER (MIT; e2e/pixel-art/luz/vendor, com a licença), para a iluminação dinâmica
// (01/12/2026): ele roda na própria página, na primeira vez que um móvel aparece com a opção ligada. Sem as linhas
// "<!--"/"-->" do topo (dentro de um <script> elas mudariam o jeito de o navegador ler o resto) e sem o module.exports.
const LIGHTER_JS = fs.readFileSync(path.join(AQUI, '..', '..', '..', 'luz', 'vendor', 'pixel-art-lighter.cjs'), 'utf8')
  .split('\n').filter((l) => !/^\/\/ (<!--|-->)/.test(l) && !/^module\.exports/.test(l)).join('\n');
const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${CENA === 'salao' ? 'Salão da comunidade' : 'Quarto do coelho'}</title>
<style>
  :root { --fundo: #2a2522; --texto: #efe6dc; --suave: #b9ab9c; --botao: #4a3f38; --ativo: #8a6a4a; }
  body { margin: 0; background: var(--fundo); color: var(--texto); font: 15px/1.5 system-ui, sans-serif; }
  main { max-width: 1240px; margin: 0 auto; padding: 16px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  p { margin: 0 0 12px; color: var(--suave); max-width: 80ch; }
  .barra { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
  button { background: var(--botao); color: var(--texto); border: 0; border-radius: 6px; padding: 8px 14px; font: inherit; cursor: pointer; }
  button[aria-pressed="true"] { background: var(--ativo); }
  .lado { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  @media (max-width: 760px) { .lado { grid-template-columns: 1fr; } }
  figure { margin: 0; }
  figcaption { color: var(--suave); font-size: 13px; margin-top: 4px; }
  canvas, .lado img { width: 100%; aspect-ratio: 1; image-rendering: pixelated; display: block; }
  canvas { cursor: grab; touch-action: none; }
  /* no app, fora do Editar, o dedo desliza a caixa do quarto e a página (QuartoComEstilo.tsx, 01/01/2027); no salão, a câmera é dele */
  html.app:not(.arrumando) body:not(.salao) canvas { touch-action: pan-x pan-y; }
  .com-rotulo { position: relative; }
  /* NO APP (?app, dentro do QuartoNovo.tsx): só o quarto, sem nada da página de teste, sobre o fundo do app. */
  /* O mesmo esquema de cor do iframe (styles.css): diferentes, o navegador pinta um fundo branco atrás do quarto. */
  /* A CÂMERA DO SALÃO (16 × 16): a vista recorta, e o mundo (a tela e os nomes em cima dela) anda dentro dela. */
  .vista { position: relative; }
  .mundo { position: relative; }
  body.salao .vista { overflow: hidden; aspect-ratio: 4 / 3; touch-action: none; cursor: grab; }
  body.salao .vista.andando { cursor: grabbing; }
  body.salao .mundo { position: absolute; left: 0; top: 0; will-change: transform; }
  html.app body.salao .vista { aspect-ratio: auto; width: 100vw; height: 100vh; }
  /* QUEM ESTÁ FORA DA VISTA (ideia dele, 15/10/2026): uma marca na borda, na direção das pessoas, com quantas são. */
  #fora-da-vista { position: absolute; inset: 0; pointer-events: none; }
  #fora-da-vista button { position: absolute; transform: translate(-50%, -50%); pointer-events: auto; min-width: 30px; height: 30px; padding: 0 8px; border-radius: 15px; border: 2px solid #ff9a3c; background: rgba(30, 24, 20, 0.82); color: #fff4e6; font: 700 14px/26px system-ui, sans-serif; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
  #fora-da-vista button span { font-size: 11px; opacity: 0.85; }
  /* O BANHEIRO (09/11/2026): o cômodo atrás da porta, na mesma vista, inteiro e no meio dela, no tamanho de pixel do salão
     (medirBanheiro); o salão fica escondido. */
  #banheiro { position: absolute; aspect-ratio: auto; image-rendering: pixelated; cursor: default; touch-action: none; }
  .vista.no-banheiro { cursor: default; }
  #sair-do-banheiro { position: absolute; left: 10px; top: 10px; width: 36px; height: 36px; padding: 0; border-radius: 50%; border: 2px solid rgba(255, 236, 200, 0.35); background: rgba(30, 24, 20, 0.85); color: #fff4e6; font: 700 22px/30px system-ui, sans-serif; cursor: pointer; }
  #sair-do-banheiro:hover, #sair-do-banheiro:focus-visible { border-color: #ffd58a; }
  #rotulo-banheiro { position: absolute; pointer-events: none; transform: translate(-50%, -120%); background: rgba(30, 24, 20, 0.92); color: var(--texto); padding: 4px 10px; border-radius: 8px; font-size: 13px; white-space: nowrap; }
  .so-leitor { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
  /* No salão não há conceito ao lado: o salão sozinho, maior. */
  body.salao .lado { grid-template-columns: 1fr; max-width: 900px; }
  body.salao .lado > figure:not(.com-rotulo) { display: none; }
  /* e sem o que é só do quarto: o abajur, a tela do computador, a cortina e a janela que abre, os estados do coelho */
  body.salao #luz, body.salao #tela-pc, body.salao #janela, body.salao #cortina, body.salao #estados, body.salao .so-do-quarto { display: none; }
  html.app { color-scheme: light dark; }
  html.app body { background: transparent; }
  /* a cena nunca rola dentro do app (relato dele, 16/10/2026: com o mouse no canto, o rótulo saía da página e apareciam
     barras de rolagem, "quebra a imersão") */
  html.app, html.app body { overflow: hidden; }
  /* o escondido fica escondido, mesmo com display próprio (relato dele, 16/10/2026: de dia, uma pílula escura no canto de
     baixo, à esquerda — era a etiqueta do Ao vivo, vazia, com display: flex vencendo o hidden) */
  [hidden] { display: none !important; }
  /* A BARRINHA do que está escolhido no Editar (girar, tirar, opções), em cima dele */
  #barrinha { position: absolute; z-index: 5; display: flex; flex-direction: column; align-items: center; gap: 4px; pointer-events: auto; }
  #barrinha .botoes, #barrinha .opcoes { display: flex; gap: 2px; padding: 3px; background: rgba(30, 24, 20, 0.95); border: 1px solid rgba(255, 236, 200, 0.22); border-radius: 10px; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35); }
  #barrinha .opcoes { flex-wrap: wrap; justify-content: center; gap: 4px; padding: 4px; max-width: 280px; }
  #barrinha button { width: 34px; height: 34px; display: grid; place-items: center; margin: 0; padding: 0; border: 0; border-radius: 7px; background: transparent; color: #f3e6d0; cursor: pointer; }
  #barrinha button:hover { background: rgba(255, 236, 200, 0.14); }
  #barrinha button[aria-pressed="true"] { background: rgba(255, 200, 120, 0.28); color: #ffd58a; box-shadow: inset 0 0 0 1px rgba(255, 213, 138, 0.7); }
  #barrinha button:disabled { opacity: 0.35; cursor: default; }
  #barrinha svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  #barrinha .opcoes button { width: auto; min-width: 34px; height: 40px; padding: 2px 5px; }
  #barrinha .opcoes img { height: 34px; width: auto; image-rendering: pixelated; }
  #barrinha .opcoes .cor { width: 24px; height: 24px; border-radius: 50%; border: 2px solid rgba(255, 255, 255, 0.3); }
  /* a cor livre do tapete: o arco-íris até ser escolhida, e o seletor do sistema por cima, invisível */
  #barrinha .cor-livre { position: relative; min-width: 34px; height: 40px; padding: 2px 5px; display: grid; place-items: center; border-radius: 7px; cursor: pointer; }
  #barrinha .cor-livre:hover { background: rgba(255, 236, 200, 0.14); }
  #barrinha .cor-livre[aria-pressed="true"] { background: rgba(255, 200, 120, 0.28); box-shadow: inset 0 0 0 1px rgba(255, 213, 138, 0.7); }
  #barrinha .cor-livre .cor { background: conic-gradient(#e5455f, #f5b82e, #5fbf6a, #3d6fd1, #7a4fc0, #e5455f); }
  #barrinha .cor-livre input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; opacity: 0; cursor: pointer; }
  #barrinha .cor-livre:has(input:focus-visible) { outline: 2px solid #ffd58a; outline-offset: 1px; }
  html.app main { padding: 0; max-width: none; }
  html.app main > :not(.lado), html.app .lado > figure:not(.com-rotulo), html.app figcaption { display: none; }
  html.app .lado { display: block; }
  #rotulo { position: absolute; pointer-events: none; transform: translate(-50%, -120%); background: rgba(30, 24, 20, 0.92); color: var(--texto); padding: 4px 10px; border-radius: 8px; font-size: 13px; white-space: nowrap; }
  #rotulo small { display: block; color: var(--suave); font-size: 11px; }
  /* Os nomes de quem está na call, em cima de cada coelho (no salão). */
  #nomes { position: absolute; inset: 0; pointer-events: none; }
  #nomes span { position: absolute; transform: translate(-50%, -100%); background: rgba(30, 24, 20, 0.78); color: #fff4e6; padding: 1px 6px; border-radius: 6px; font-size: 11px; white-space: nowrap; }
  /* A TV AO VIVO (no salão): quem transmite, em cima da TV; as setas trocam de canal. */
  #aovivo { position: absolute; transform: translate(-50%, -100%); display: flex; align-items: center; gap: 4px; background: rgba(30, 24, 20, 0.9); color: #fff4e6; padding: 2px 6px; border-radius: 8px; font-size: 11px; white-space: nowrap; line-height: 1.3; }
  #aovivo .selo { color: #ff8a80; font-weight: 700; display: inline-flex; align-items: center; gap: 3px; }
  #aovivo .selo::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: #e53935; animation: piscar 1.2s steps(2) infinite; }
  #aovivo small { display: block; color: var(--suave); font-size: 10px; }
  #aovivo button { background: transparent; color: inherit; padding: 0 3px; font-size: 13px; line-height: 1; }
  @keyframes piscar { 50% { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) { #aovivo .selo::before { animation: none; } }
  /* O RECADO de quem administra, no balão do coelho atrás do balcão. */
  #recado { position: absolute; transform: translate(-50%, -100%); max-width: 46%; background: #fff7ea; color: #3a2c22; padding: 5px 9px; border-radius: 10px; font-size: 12px; line-height: 1.35; box-shadow: 0 2px 0 rgba(0, 0, 0, 0.25); pointer-events: none; white-space: pre-line; }
  #recado b { display: block; font-size: 12px; }
  #recado::after { content: ''; position: absolute; left: 50%; bottom: -6px; margin-left: -6px; border: 6px solid transparent; border-bottom: 0; border-top-color: #fff7ea; }
</style></head>
<body><main>
${CENA === 'salao' ? SALAO_TOPO : `<h1>O quarto do coelho</h1>
<p>À esquerda, o quarto: a base sem porta do PixelLab, com a cama, o criado-mudo com abajur, o guarda-roupa, o tapete e o
pufe pintados dentro dela e recortados, e a paisagem atrás do vidro. À direita, o conceito do ChatGPT. <b>Arraste qualquer móvel</b>
pelo chão (o pufe usa a versão pintada mais perto e a intensidade da luz do lugar). <b>Girar</b> (ou a tecla R) gira o
último móvel tocado. A arrumação fica guardada neste navegador; <b>Arrumação inicial</b> volta à de fábrica.</p>`}
<div class="barra">
  <button id="dia" aria-pressed="true">Dia</button><button id="noite" aria-pressed="false">Noite</button>
  <button id="grade" aria-pressed="false">Mostrar a grade</button>
  <button id="luz" aria-pressed="true">Luz do abajur à noite: pintada</button>
  <button id="vista" aria-pressed="false">Vista: 1</button>
  <button id="girar">${CENA === 'salao' ? 'Girar' : 'Girar a poltrona'}</button>
  <button id="inicial">Arrumação inicial</button>
  <button id="tela-pc">Tela: automática</button>
  <button id="janela" aria-pressed="false">Janela: fechada</button>
  <button id="cortina" aria-pressed="false">Cortina: aberta</button>
  <button id="tipo-janela">Tipo de janela</button>
  <button id="funcoes" aria-pressed="false">Funções do app: desligadas</button>
  <button id="pessoas-teste" hidden>Pessoas na call: 0</button>
  <button id="aovivo-teste" hidden aria-pressed="false">Ao vivo: ninguém</button>
  <button id="imagem-teste" hidden aria-pressed="false">Imagem da comunidade: nenhuma</button>
  <button id="recado-teste" hidden aria-pressed="false">Recado: nenhum</button>
  <button id="cor-tapete">Cor do tapete</button>
  <button id="opcao-poster" hidden>Pôster</button>
</div>
<div class="barra" id="graficos">
  <button id="graf-particulas">Partículas</button><button id="graf-sombras">Sombras</button><button id="graf-telas">Telas animadas</button><button id="graf-luz">Luz dinâmica</button>
</div>
<div class="barra" id="enfeites"></div>
<div class="barra" id="moveis"></div>
<div class="barra" id="objetos-de-cima"></div>
<div class="barra so-do-quarto" id="plantas"></div>
<p id="acao-teste" aria-live="polite"></p>
<p class="so-do-quarto"><b>O coelho</b>: o mascote isométrico, com as animações dele (andando, parado, falando) e as poses (sentado, lendo,
dormindo), todas do mesmo personagem, no mesmo quadro e com a mesma âncora. A sombra vem da janela (de dia) ou do
abajur (de noite). O estado decide o
lugar; <b>clicar num móvel</b> (sem arrastar) o leva até ele; arrastar o pufe ou a poltrona com ele sentado leva o
coelho junto. Ver e2e/pixel-art/personagem/README.md.</p>
<div class="barra" id="estados">
  <button data-estado="atoa" aria-pressed="true">À toa</button>
  <button data-estado="call" aria-pressed="false">Em call</button>
  <button data-estado="ausente" aria-pressed="false">Ausente</button>
  <button id="falando" aria-pressed="false">Falando</button>
</div>
<details id="conta" class="barra"><summary>Conta no servidor (teste) e visitas</summary>
  <p>O quarto de cada pessoa mora no servidor, e quem ela deixar pode visitar (público, amigos ou convidados; 03/11/2026). Aqui, numa API de
  teste: entre com uma conta, e a arrumação passa a ser guardada lá; ponha o número de outra conta para visitar o quarto
  dela (só olhar: nada se arrasta nem se guarda). <span id="quem"></span></p>
  <input id="api" value="http://localhost:3099" aria-label="Endereço da API" size="22">
  <input id="nome" placeholder="nome" aria-label="Nome"> <input id="senha" type="password" placeholder="senha" aria-label="Senha">
  <button id="entrar">Entrar</button>
  <input id="visitar-id" placeholder="número da conta" aria-label="Número da conta a visitar" size="10">
  <button id="visitar">Visitar</button> <button id="voltar" hidden>Voltar ao meu quarto</button>
</details>
<div class="lado">
  <figure class="com-rotulo"><div class="vista"><div class="mundo"><canvas id="tela" width="${WC}" height="${WC}" aria-label="O quarto do coelho"></canvas><div id="rotulo" hidden></div><div id="barrinha" hidden></div><div id="nomes"></div><div id="aovivo" hidden></div><div id="recado" hidden></div></div><div id="fora-da-vista"></div>${BANHEIRO_META ? `<canvas id="banheiro" width="${BANHEIRO_META.W}" height="${BANHEIRO_META.H}" hidden></canvas><div id="rotulo-banheiro" hidden></div><button id="sair-do-banheiro" type="button" hidden aria-label="Fechar" title="Fechar">‹</button><button id="entrar-no-banheiro" type="button" class="so-leitor">Porta do banheiro</button>` : ""}</div><figcaption id="legenda"></figcaption></figure>
  <figure><img id="conceito" alt="O conceito"><figcaption>Conceito (ChatGPT), convertido para pixel art. A versão de dia é a repintura do quarto híbrido.</figcaption></figure>
</div>
</main>
<script>
// AS CÓPIAS (16/10/2026, decisão dele: "tudo pode duplicar"): "cama~2" é a segunda cama, "quadro~3" o terceiro quadro. O
// TIPO é o que vem antes do "~", e as tabelas por tipo (desenho, forma, peso, função, nome…) respondem pela cópia com os
// dados do original (porTipo). O que é do ORIGINAL de propósito continua pelo id: o coelho dorme na cama original, só o
// guarda-roupa original abre, a imagem da comunidade vai no quadro original.
const tipoDe = (id) => { const s = String(id), i = s.indexOf('~'); return i < 0 ? s : s.slice(0, i); };
const ehCopia = (id) => String(id).includes('~');
// (a cópia pode ter o que é SÓ dela, no mapa "proprio": a arte e o tamanho do pôster escolhido para ela)
const porTipo = (o, proprio = null) => new Proxy(o, { get: (t, k) => (typeof k === 'string' && !(k in t) && k.includes('~') ? (proprio && k in proprio ? proprio[k] : t[tipoDe(k)]) : t[k]) });
const TEXTURAS_DA_COPIA = {}, ITENS_DA_COPIA = {};
const IMAGENS = ${JSON.stringify(IMAGENS)};
const PACOTE = ${JSON.stringify(PACOTE && { url: PACOTE.url, indice: PACOTE.indice })};
const MOVEIS = ${JSON.stringify(MOVEIS)};
const JANELAS = ${JSON.stringify(JANELAS)};
const ABAJUR_DAS_PLANTAS = ${JSON.stringify(ABAJUR_DAS_PLANTAS)};
const ITENS_PAREDE = porTipo(${JSON.stringify(ITENS_PAREDE)}, ITENS_DA_COPIA);
const OBJETOS_DE_CIMA = ${JSON.stringify(OBJETOS_DE_CIMA)};
// Cada quadro vai UMA vez (as animações repetem quadros entre si: a pose parada no começo de cada uma, as pastas de
// reserva); as animações guardam o número dele.
const QUADROS_DO_COELHO = ${JSON.stringify(QUADROS)};
// O coelho de cada um (ver "O COELHO DE CADA UM"): os corpos, as tiras dos mapas e os pacotes à parte (baixados só quando alguém usa)
const RECEITAS_NA_CENA = ${RECEITAS_NA_CENA}, CORPOS_DA_CENA = ${JSON.stringify(CORPOS_DA_CENA)}, TIRAS_DE_MAPA = ${JSON.stringify(TIRAS_DE_MAPA)};
const PACOTES_A_PARTE = ${JSON.stringify(Object.fromEntries(Object.entries(A_PARTE).map(([g, x]) => [g, { url: x.url, indice: x.indice }])))};
const GATO_QUADROS = ${JSON.stringify(GATO_QUADROS)};
const OSC_VENT = ${JSON.stringify(OSC_VENT)};
const BALOES_DO_QUARTO = ${JSON.stringify(BALOES_DO_QUARTO)};
const ANIMACOES = Object.fromEntries(Object.entries(${JSON.stringify(ANIMACOES_IDX)}).map(([nome, dirs]) => [nome, Object.fromEntries(Object.entries(dirs).map(([d, qs]) => [d, qs.map((i) => QUADROS_DO_COELHO[i])]))]));
const CANTOS = ${JSON.stringify(CANTOS_DA_CENA)}, N = ${NC};
const CENA = ${JSON.stringify(CENA)}, DX = ${DX}, DY = ${DY};
const BANHEIRO_META = ${JSON.stringify(BANHEIRO_META)};
const SOFA_NOVO = ${SOFA_NOVO};
// O que cada pessoa arrumou fica guardado por cena (o quarto e o salão não se misturam).
const PREFIXO = CENA === 'salao' ? 'syden-salao-' : 'syden-quarto-';
const MOVEIS_GIRADOS = ${JSON.stringify(Object.keys(GIROS))};
const CAMAS = ${JSON.stringify(Object.keys(CAMAS))};
const TELAS_MEDIDAS = ${JSON.stringify(CENA === 'salao' ? JSON.parse(fs.readFileSync(path.join(SALAO, 'moveis', 'telas.json'), 'utf8')) : {})};
const W = ${WC};
// (sem .map nem desestruturar: é chamada milhões de vezes na abertura — 16/10/2026, o salão levava ~5 s para abrir; a
// conta é a mesma, na mesma ordem, então o resultado é idêntico)
function ponto(u, v) {
  const a = u / N, b = v / N, B = CANTOS.fundo, L = CANTOS.esquerda, R = CANTOS.direita, F = CANTOS.frente;
  return [pontoX(a, b, B, L, R, F), pontoY(a, b, B, L, R, F)];
}
function pontoX(a, b, B, L, R, F) { return B[0] * (1 - a) * (1 - b) + L[0] * a * (1 - b) + R[0] * (1 - a) * b + F[0] * a * b; }
function pontoY(a, b, B, L, R, F) { return B[1] * (1 - a) * (1 - b) + L[1] * a * (1 - b) + R[1] * (1 - a) * b + F[1] * a * b; }
// O inverso: de um pixel para (u, v), pelo método de Newton na interpolação bilinear.
// A CONTA DIRETA (desempenho, 14/10/2026): o chão é quase um paralelogramo, então a inversa da parte linear já cai a
// menos de um centésimo de casa; dois passos de Newton acertam o resto. O Newton puro, de 12 passos, em cada pixel,
// custava a maior parte dos ~9 s de abertura num processador 4× mais lento.
function uvRapido(x, y) {
  const { fundo: B, esquerda: L, direita: R } = CANTOS;
  const a1 = L[0] - B[0], a2 = L[1] - B[1], b1 = R[0] - B[0], b2 = R[1] - B[1], det = a1 * b2 - b1 * a2;
  const dx = x - B[0], dy = y - B[1];
  let u = ((dx * b2 - b1 * dy) / det) * N, v = ((a1 * dy - dx * a2) / det) * N;
  const F = CANTOS.frente;
  for (let i = 0; i < 2; i++) {
    const e = 0.01, a = u / N, b = v / N, ae = (u + e) / N, be = (v + e) / N;
    const px = pontoX(a, b, B, L, R, F), py = pontoY(a, b, B, L, R, F);
    const ax = pontoX(ae, b, B, L, R, F), ay = pontoY(ae, b, B, L, R, F), bx = pontoX(a, be, B, L, R, F), by = pontoY(a, be, B, L, R, F);
    const j11 = (ax - px) / e, j21 = (ay - py) / e, j12 = (bx - px) / e, j22 = (by - py) / e;
    const d2 = j11 * j22 - j12 * j21, ex = x - px, ey = y - py;
    u += (j22 * ex - j12 * ey) / d2; v += (-j21 * ex + j11 * ey) / d2;
  }
  return [u, v];
}
function uvDe(x, y) {
  let u = N / 2, v = N / 2;
  for (let i = 0; i < 12; i++) {
    const [px, py] = ponto(u, v), e = 0.01;
    const [ax, ay] = ponto(u + e, v), [bx, by] = ponto(u, v + e);
    const j11 = (ax - px) / e, j21 = (ay - py) / e, j12 = (bx - px) / e, j22 = (by - py) / e;
    const det = j11 * j22 - j12 * j21, dx = x - px, dy = y - py;
    u += (j22 * dx - j12 * dy) / det; v += (-j21 * dx + j11 * dy) / det;
  }
  return [u, v];
}
// Leva uma peça pintada no quarto (desenhada em 0, 0) para as coordenadas da cena.
function deslocar(arr) {
  if (!DX && !DY) return arr;
  const out = new Uint8ClampedArray(arr.length);
  for (let y = 0; y + DY < W && y < 512; y++) out.set(arr.subarray(y * W * 4, (y * W + Math.min(512, W - DX)) * 4), ((y + DY) * W + DX) * 4);
  return out;
}
// Cada imagem uma vez, e TODAS pedidas de uma vez no começo (publicada, são ~430 arquivos: uma de cada vez, pela
// internet, seriam centenas de idas e voltas). A que falhar vira um pixel transparente, em vez de travar a página.
const imagensPedidas = new Map();
// o pacote, baixado uma vez e recortado: "pacote:<nome>" → um endereço blob: de cada imagem
let pacoteAberto = null;
const abrirPacote = () => (pacoteAberto ??= fetch(PACOTE.url).then((r) => r.arrayBuffer()).then((buf) =>
  Object.fromEntries(Object.entries(PACOTE.indice).map(([nome, [ini, tam]]) => [nome, URL.createObjectURL(new Blob([new Uint8Array(buf, ini, tam)], { type: 'image/png' }))]))));
const abertosAParte = {};
const abrirAParte = (g) => (abertosAParte[g] ??= fetch(PACOTES_A_PARTE[g].url).then((r) => r.arrayBuffer()).then((buf) =>
  Object.fromEntries(Object.entries(PACOTES_A_PARTE[g].indice).map(([nome, [ini, tam]]) => [nome, URL.createObjectURL(new Blob([new Uint8Array(buf, ini, tam)], { type: 'image/png' }))]))));
const urlDe = (src) => src.startsWith('pacote:') ? abrirPacote().then((m) => m[src.slice(7)])
  : src.startsWith('pacote@') ? (([g, nome]) => abrirAParte(g).then((m) => m[nome]))(src.slice(7).split(':')) : Promise.resolve(src);
const carregar = (src) => {
  if (!imagensPedidas.has(src)) imagensPedidas.set(src, urlDe(src).then((url) => new Promise((ok) => {
    const im = new Image();
    // DECODIFICADA EM SEGUNDO PLANO (desempenho, 16/10/2026): a imagem só se descomprimia no primeiro desenho, em
    // sequência e travando a página (~1 s no salão, com as vistas de 1024 × 1024). createImageBitmap descomprime fora da
    // linha principal enquanto as outras ainda chegam; sem ele, fica a imagem como antes.
    im.onload = () => (typeof createImageBitmap === 'function' ? createImageBitmap(im).then(ok, () => ok(im)) : ok(im));
    im.onerror = () => { console.warn('imagem não carregou:', src); const c = document.createElement('canvas'); c.width = c.height = 1; ok(c); };
    im.src = url;
  })).catch(() => { console.warn('o pacote de imagens não veio'); const c = document.createElement('canvas'); c.width = c.height = 1; return c; }));
  return imagensPedidas.get(src);
};
// LER PIXELS SEM PASSAR PELA PLACA (desempenho, 16/10/2026): sem "willReadFrequently", a tela vive na placa de vídeo e
// cada leitura de volta (getImageData) de uma imagem de 1024 × 1024 custava ~15 ms; são mais de cem na abertura do salão.
// Com o desfoque (filter), a placa continua: é ela que o faz rápido.
function dados(im, filtro, w = W, h = W) {
  if (!filtro && (im.width < w || im.height < h)) return dadosPequenos(im, w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', filtro ? undefined : { willReadFrequently: true });
  if (filtro) g.filter = filtro;
  g.drawImage(im, 0, 0); return g.getImageData(0, 0, w, h).data;
}
// A IMAGEM MENOR QUE A CENA (as vistas dos móveis têm 97 a 170 px): desenhada numa tela do tamanho DELA e copiada para
// o canto de um quadro vazio do tamanho da cena. Antes, cada uma ia para uma tela de 1024 × 1024 só para ler de volta
// 4 MB quase todos vazios (~6 ms por vista, 136 vistas no salão). O resultado é o mesmo, byte a byte.
// (mx, my: a MARGEM, onde a imagem começa no quadro; ver MARGEM_DO_TAMPO)
function dadosPequenos(im, w = W, h = W, mx = 0, my = 0) {
  const iw = Math.min(w - mx, im.width), ih = Math.min(h - my, im.height), r = new Uint8ClampedArray(w * h * 4);
  if (!iw || !ih) return r;
  const c = document.createElement('canvas'); c.width = iw; c.height = ih; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0); const p = g.getImageData(0, 0, iw, ih).data;
  for (let y = 0; y < ih; y++) r.set(p.subarray(y * iw * 4, (y + 1) * iw * 4), ((y + my) * w + mx) * 4);
  return r;
}

// PREPARAR SÓ O QUE A CENA USA (13/11/2026, pergunta dele: "precisamos de tanta RAM assim?"). Cada vista de móvel, de objeto
// de cima e de objeto da parede é um quadro do tamanho da CENA (no salão, 1024 × 1024 × 4 = 4 MB), mesmo para um vaso de 150
// px, e eram todas preparadas na abertura, do catálogo INTEIRO: medido (memoria-das-cenas.mjs), 840 MB no salão e ~200 MB no
// quarto, quase tudo de peça que nem estava posta. Agora cada uma é feita no PRIMEIRO USO e guardada; o que nunca vai à cena
// nunca é feito. Quem só olha de passagem (as figuras do catálogo do Editar) ESPIA: faz, usa e deixa ir, sem guardar.
const ESPIAR = Symbol('espiar');
function preguicoso(alvo, chave, fazer) {
  let v;
  Object.defineProperty(alvo, chave, { get: () => (v ??= fazer()), set: (x) => { v = x; }, enumerable: true, configurable: true });
  (alvo[ESPIAR] ??= {})[chave] = () => v ?? fazer();
  return alvo;
}
/** As 4 (ou n) vistas de uma peça, cada uma feita quando lida. */
const vistasPreguicosas = (n, fazer) => { const a = new Array(n); for (let l = 0; l < n; l++) preguicoso(a, l, () => fazer(l)); return a; };
/** Lê sem guardar: a já feita, ou uma feita só para esta leitura. */
const espiar = (alvo, chave) => (alvo?.[ESPIAR]?.[chave] ? alvo[ESPIAR][chave]() : alvo?.[chave]);
/** O objeto inteiro visto pela espiada (para quem lê .dia, .noite… de passagem). */
// (o que se grava nele de passagem, como o núcleo que nucleoDe guarda, também não fica)
const espiado = (alvo) => (alvo?.[ESPIAR] ? new Proxy(alvo, { get: (t, k) => (typeof k === 'string' && t[ESPIAR][k] ? t[ESPIAR][k]() : t[k]), set: () => true }) : alvo);
/** A textura de um objeto da parede (dia e noite), cada metade feita quando lida. */
const texturaPreguicosa = (alvo, dia, noite) => preguicoso(preguicoso(alvo, 'dia', dia), 'noite', noite);

// O MODO APP antes de qualquer imagem (relato dele, 16/10/2026: "aparece isso no início" — a página de teste inteira,
// com os botões e as explicações, durante os segundos em que as imagens baixavam).
if (new URLSearchParams(location.search).has('app')) document.documentElement.classList.add('app');
if (CENA === 'salao') document.body.classList.add('salao');
(async () => {
  const im = {};
  for (const src of [...Object.values(IMAGENS), ...QUADROS_DO_COELHO]) if (src) carregar(src);
  for (const [k, src] of Object.entries(IMAGENS)) if (src) im[k] = await carregar(src);
  // A VISITA (15/10/2026): visitando o quarto de outra pessoa, nada se arrasta nem se guarda. E, entrando numa conta, cada
  // mudança vai também para o servidor (enviar, definido lá embaixo, com a conta).
  let soVer = false, enviar = () => {}, comecarPan = () => {};
  // A VISITA NO APP (03/11/2026, VisitaAoQuarto.tsx): só olhar, mas a estante de troféus (a única função que o app manda)
  // abre o destaque de quem mora no quarto.
  let visitaNoApp = false;
  // AS OPÇÕES DE GRÁFICOS (pedido dele, 15/10/2026: "as partículas e a sombra deveriam estar num menu para ligar e
  // desligar; aqui está pesando, imagine em PC mais modesto"). Moram no navegador ('syden:graficos'), as mesmas no quarto
  // e no salão; no app, quem as escolhe são as Configurações (Aparência), e a página percebe na hora pelo evento storage
  // (é o mesmo site). TODAS DESLIGADAS DE FÁBRICA (decisão dele, mesmo dia: o uso principal é com um jogo aberto, e quem
  // quiser o enfeite liga); o "ajustar sozinho" saiu, também por decisão dele.
  const GRAFICOS_PADRAO = { particulas: false, sombras: false, telas: false, luz: false };
  const lerGraficos = () => { try { return { ...GRAFICOS_PADRAO, ...JSON.parse(localStorage.getItem('syden:graficos') ?? '{}') }; } catch { return { ...GRAFICOS_PADRAO }; } };
  let GRAFICOS = lerGraficos();
  const liga = (k) => !!GRAFICOS[k];
  const MODO_APP = new URLSearchParams(location.search).has('app');
  if (CENA === 'salao') document.body.classList.add('salao');
  if (MODO_APP) document.documentElement.classList.add('app');
  // ============================== A JANELA MÓVEL (15/10/2026) ==============================
  // O quarto sem janela, e a janela como peça (o tipo, a parede e quantas casas ela andou). Tudo o que a página usava da
  // pintura com a janela (a base, as noites, o vidro, a cortina, a janela aberta e as luzes borradas) é MONTADO aqui, e
  // montado de novo quando a janela muda. Na janela original, no lugar dela, a montagem dá a pintura de antes.
  // ============================== AS PLANTAS DO QUARTO (pedido dele, 06/11/2026) ==============================
  // "3 presets de quarto: a atual, uma sala em L e um cubículo quadradão". A grade continua a de 8 × 8 (as mesmas casas, os
  // mesmos cantos na tela); a planta diz quais casas são CHÃO e onde estão as PAREDES. A casca de cada uma sai por código
  // (janelas/plantas.py). Cada parede é uma lista de TRECHOS [de, até, recuo]: o trecho anda de "de" a "até" casas ao longo
  // dela, e fica "recuo" casas à frente da parede do fundo (no L, as faces do pilar ficam 4 casas à frente). A janela e os
  // objetos da parede vão num trecho só, inteiros nele.
  const PLANTAS = CENA === 'salao' ? { quadrado: { chao: () => true, paredes: { direita: [[0, N, 0]], esquerda: [[0, N, 0]] }, solidos: [] } } : {
    quadrado: { chao: () => true, paredes: { direita: [[0, 8, 0]], esquerda: [[0, 8, 0]] }, solidos: [] },
    // o canto do fundo é um pilar de 4 × 4: as faces dele são paredes (u = 4 olhando para a esquerda, v = 4 para a direita)
    l: { chao: (i, j) => i >= 4 || j >= 4, paredes: { direita: [[0, 4, 4], [4, 8, 0]], esquerda: [[0, 4, 4], [4, 8, 0]] }, solidos: [[0, 4, 0, 4]] },
    // 6 × 6: as duas paredes 2 casas à frente
    cubiculo: { chao: (i, j) => i >= 2 && j >= 2, paredes: { direita: [[2, 8, 2]], esquerda: [[2, 8, 2]] }, solidos: [[0, 2, 0, 8], [0, 8, 0, 2]] },
  };
  let PLANTA = 'quadrado';
  try { const gpl = localStorage.getItem(PREFIXO + 'planta'); if (gpl && PLANTAS[gpl]) PLANTA = gpl; } catch { /* a de sempre */ }
  const planta = () => PLANTAS[PLANTA];
  // A janela de fábrica de cada planta: a grande, de cortinas até o chão, só cabe na parede inteira do quarto de sempre.
  const JANELA_DA_PLANTA = { l: { tipo: 'cortinas', parede: 'direita', v: 1.7 }, cubiculo: { tipo: 'cortinas', parede: 'direita', v: 1.4 } };
  const ehDoChao = (i, j) => i >= 0 && j >= 0 && i < N && j < N && planta().chao(i, j);
  // O TRECHO de uma parede em que fica o ponto "a" (casas ao longo dela): o que o contém, ou o mais perto.
  const trechoEm = (parede, a) => { const ts = planta().paredes[parede]; let m = ts[0], dm = Infinity; for (const t of ts) { const d = a < t[0] ? t[0] - a : a > t[1] ? a - t[1] : 0; if (d < dm) { dm = d; m = t; } } return m; };
  function borrar(arr, px) {
    const a = document.createElement('canvas'); a.width = W; a.height = W;
    a.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(arr), W, W), 0, 0);
    const b = document.createElement('canvas'); b.width = W; b.height = W; const gb = b.getContext('2d');
    gb.filter = 'blur(' + px + 'px)'; gb.drawImage(a, 0, 0); return gb.getImageData(0, 0, W, W).data;
  }
  let semDia, semNoite, semAbajur, semDiaL, semNoiteL, semAbajurL;
  function lerCasca() {
    const sufixo = PLANTA === 'quadrado' ? '' : '-' + PLANTA;
    semDia = dados(im['sem-dia' + sufixo]); semNoite = dados(im['sem-noite' + sufixo]);
    // a luz do abajur PINTADA é do quarto de sempre (ver luzPintadaAgora): nas outras, a noite sem ela
    semAbajur = PLANTA === 'quadrado' ? dados(im['sem-noite-abajur']) : ABAJUR_DAS_PLANTAS[PLANTA] ? dados(im['sem-noite-abajur-' + PLANTA]) : new Uint8ClampedArray(semNoite);
    // A repintura do abajur veio numa caixa, e a borda reta dela aparece na parede: perto da borda, mistura com a noite.
    const caixaDoAbajur = PLANTA === 'quadrado' ? CAIXA_ABAJUR : ABAJUR_DAS_PLANTAS[PLANTA]?.caixa;
    if (caixaDoAbajur) for (let k = 0; k < W * W; k++) {
      const x = k % W, y = (k / W) | 0, [x0, y0, x1, y1] = caixaDoAbajur;
      const borda = Math.min(x - x0, x1 - 1 - x, y - y0, y1 - 1 - y);
      if (borda < 0 || borda >= FAIXA) continue;
      const t = (borda + 1) / (FAIXA + 1);
      for (let c = 0; c < 3; c++) semAbajur[k * 4 + c] = semAbajur[k * 4 + c] * t + semNoite[k * 4 + c] * (1 - t);
    }
    // A luz de cada lugar, sem a cor das coisas: a peça posta noutro lugar ganha a razão entre a luz de lá e a de onde
    // foi pintada (a parede da direita é mais escura e mais quente que a da esquerda).
    semDiaL = borrar(semDia, 10); semNoiteL = borrar(semNoite, 10); semAbajurL = borrar(semAbajur, 10);
  }
  const CAIXA_ABAJUR = [190, 100, 322, 292], FAIXA = 14; // a de noite-abajur.mjs
  lerCasca();
  const TIPOS_JANELA = {};
  for (const [t, meta] of Object.entries(JANELAS)) {
    const d = (a) => (im['jan-' + t + '-' + a] ? dados(im['jan-' + t + '-' + a]) : null);
    TIPOS_JANELA[t] = { ...meta, dia: d('peca-dia'), noite: d('peca-noite'), vidro: d('vidro'), luar: d('luar'), cortinaDia: d('cortina-dia'), cortinaNoite: d('cortina-noite'), aberta: d('aberta-dia'), vao: d('aberta-vao'), vidroAberto: d('aberta-vidro'), luarAberto: d('luar-aberta') };
  }
  const ORDEM_JANELAS = Object.keys(TIPOS_JANELA);
  // No salão, a redonda na parede da direita, acima do lambri (a original, de cortinas até o chão, é a do quarto).
  // No salão, a de tijolo (15/10/2026; antes a com cortinas, a com floreira e a redonda, que saía cortada).
  const JANELA_INICIAL = CENA === 'salao' ? { tipo: 'tijolo', parede: 'esquerda', v: 6.6 } : { tipo: 'original', parede: 'direita', v: 0 };
  let JAN = { ...JANELA_INICIAL };
  const janelaDaPlanta = () => JANELA_DA_PLANTA[PLANTA] ?? JANELA_INICIAL;
  if (PLANTA !== 'quadrado') JAN = { ...janelaDaPlanta() };
  try { const gj = JSON.parse(localStorage.getItem(PREFIXO + 'janela') ?? 'null'); if (gj && TIPOS_JANELA[gj.tipo]) JAN = gj; } catch { /* a de fábrica */ }
  // OS OBJETOS DA PAREDE: onde cada um está ({ parede, v, h }: a parede, quantas casas andou e quantos px subiu); o que não
  // está aqui fica guardado. De fábrica, os três com função ficam na parede da esquerda (a da direita é da janela).
  // (no salão, nenhum objeto de parede de fábrica: o quadro saiu, pedido dele em 15/10/2026)
  // O salão (15/10/2026, escolhas dele): a porta do banheiro, a prateleira do bar, o neon, os troféus, o relógio, o violão
  // perto do karaokê e a prateleira de snacks na cozinha. (v: quantas casas o objeto anda a partir de onde foi pintado.)
  const PAREDE_INICIAL = CENA === 'salao' ? {
    porta: { parede: 'esquerda', v: 0.4, h: 0 }, 'prateleira-bar': { parede: 'esquerda', v: 3.4, h: 6 }, relogio: { parede: 'esquerda', v: -1.6, h: 30 },
    'prateleira-snacks': { parede: 'esquerda', v: 10.4, h: 0 }, neon: { parede: 'direita', v: 1.8, h: 24 }, trofeus: { parede: 'direita', v: -2.4, h: 10 },
    violao: { parede: 'direita', v: 9.7, h: 0 },
    // o pôster do coelho roqueiro, acima da jukebox: o canto do karaokê se anuncia (pedido dele, 15/10/2026)
    poster: { parede: 'direita', v: 8.6, h: 6 },
    // o pôster "Café & Fofoca" na cozinha, ao lado da prateleira de snacks (dele, 17/10/2026, feito no ChatGPT)
    cafe: { parede: 'esquerda', v: 12.6, h: 6 },
    // A PORTA DE ENTRADA (aprovada em 20/10/2026, feita em 09/11/2026): por ela chega quem entrou na comunidade (chegouAlguem)
    entrada: { parede: 'direita', v: 11.4, h: 0 },
  } : {
    quadro: { parede: 'esquerda', v: 0, h: 0 }, fone: { parede: 'esquerda', v: -2.5, h: -6 }, cortica: { parede: 'esquerda', v: 3, h: 0 },
    // a estante de troféus da Corrida dos coelhos (03/11/2026): entra sozinha nos quartos já arrumados (comNovos, abaixo)
    trofeus: { parede: 'direita', v: 3.9, h: 16 },
  };
  // os objetos da parede de fábrica de cada planta (no cubículo a parede é curta: o quadro e os troféus na da esquerda, o
  // fone embaixo deles, a cortiça em cima do guarda-roupa)
  const PAREDE_DA_PLANTA = { l: { quadro: { parede: 'esquerda', v: -1.6, h: 0 }, fone: { parede: 'esquerda', v: -3.1, h: -6 }, cortica: { parede: 'esquerda', v: 0.9, h: 0 }, trofeus: { parede: 'direita', v: -3.1, h: 33 } },
    cubiculo: { quadro: { parede: 'esquerda', v: -0.6, h: 0 }, trofeus: { parede: 'esquerda', v: 2.3, h: 19 }, fone: { parede: 'esquerda', v: 2.0, h: -40 }, cortica: { parede: 'direita', v: -1.1, h: 30 } } };
  const paredeDaPlanta = () => (CENA === 'quarto' && PAREDE_DA_PLANTA[PLANTA]) || PAREDE_INICIAL;
  let NA_PAREDE = JSON.parse(JSON.stringify(paredeDaPlanta()));
  // OBJETO NOVO ENTRA SOZINHO (relato dele, 16/10/2026: "atualizei a sala mas não vi o pôster"): a arrumação guarda quais
  // objetos da parede a página conhecia ao salvar ("conhecidos"). Um objeto de fábrica que ela não conhecia (veio depois)
  // entra no lugar de fábrica; o que a pessoa tirou de propósito continua fora. A arrumação de antes desta regra não traz a
  // lista: vale como conhecido só o que estava na parede (o tirado antes dela volta, uma vez).
  const comNovos = (parede, conhecidos) => {
    const sabe = new Set(Array.isArray(conhecidos) ? conhecidos : Object.keys(parede));
    for (const [id, P] of Object.entries(PAREDE_INICIAL)) if (ITENS_PAREDE[id] && !sabe.has(id) && !parede[id]) parede[id] = P;
    return parede;
  };
  try {
    const gp = JSON.parse(localStorage.getItem(PREFIXO + 'parede') ?? 'null');
    if (gp) NA_PAREDE = comNovos(Object.fromEntries(Object.entries(gp).filter(([id]) => ITENS_PAREDE[id])), JSON.parse(localStorage.getItem(PREFIXO + 'conhecidos') ?? 'null'));
  } catch { /* a de fábrica */ }
  const guardarParede = () => { if (soVer) return; try { localStorage.setItem(PREFIXO + 'parede', JSON.stringify(NA_PAREDE)); localStorage.setItem(PREFIXO + 'conhecidos', JSON.stringify(Object.keys(ITENS_PAREDE))); } catch { /* fica só nesta visita */ } enviar(); };
  const TEXTURAS_PAREDE = porTipo({}, TEXTURAS_DA_COPIA);
  const caixasDaParede = {};
  const caixaDoItemDaParede = (id) => { if (caixasDaParede[id]) return caixasDaParede[id]; const T2 = TEXTURAS_PAREDE[id].dia; let x0 = W, y0 = W, x1 = 0, y1 = 0; for (let k = 0; k < W * W; k++) if (T2[k * 4 + 3] > 127) { const x = k % W, y = (k / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return (caixasDaParede[id] = [x0, y0, x1 + 1, y1 + 1]); };
  // (cada textura feita no primeiro uso: ver preguicoso)
  const texturaDaParede = (alvo, nome) => texturaPreguicosa(alvo, () => dados(im['par-' + nome + '-dia']), () => dados(im['par-' + nome + '-noite']));
  for (const id of Object.keys(ITENS_PAREDE)) {
    const T2 = texturaDaParede({}, id);
    if (ITENS_PAREDE[id].texto) T2.esq = texturaDaParede({}, id + '-esq');
    if (ITENS_PAREDE[id].aberta) T2.aberta = texturaDaParede({}, id + '-aberta');
    TEXTURAS_PAREDE[id] = T2;
  }
  // A arte de um objeto da parede onde ele está: na da esquerda, a peça própria quando ele tem texto.
  // (a porta de entrada, ABERTA enquanto alguém chega: chegouAlguem)
  let entradaAberta = false, CHEGANDO = null;
  // (a porta do BANHEIRO, aberta no instante de passar para ele; noBanheiro: a vista está lá, e o salão fica parado. Ver O BANHEIRO.)
  let portaAbrindo = false, noBanheiro = false;
  // A PEÇA SEM NOITE PRÓPRIA (10/11/2026, auditoria-de-noite.mjs): as geradas sem parede que não passaram por parede/avulsos.py
  // depois de 09/11 (o relógio, o violão, a prateleira de snacks, a do bar, as portas, os pôsteres, o neon) têm a peca-noite
  // IGUAL à do dia, e no quarto, que usa a noite pintada como ela é, acendiam de noite. Elas ganham a noite por código, como no
  // salão: o dia vezes a luz da noite no lugar.
  const noiteDoDia = (T2) => CENA === 'salao' || (T2._noiteDoDia ??= T2.noite === T2.dia || (T2.noite.length === T2.dia.length && T2.noite.every((v, k) => v === T2.dia[k])));
  const texturaNaParede = (id, parede) => ((tipoDe(id) === 'porta' ? portaAbrindo : entradaAberta) && TEXTURAS_PAREDE[id].aberta) || (parede === 'esquerda' && TEXTURAS_PAREDE[id].esq) || TEXTURAS_PAREDE[id];
  // A escolha de cor do tapete e de OPÇÃO de um objeto da parede (o pôster): { tapete: 'azul', poster: 'fogo' }.
  let CORES = {};
  try { CORES = JSON.parse(localStorage.getItem(PREFIXO + 'cores') ?? '{}') || {}; } catch { /* as de fábrica */ }
  const guardarCores = () => { if (soVer) return; try { localStorage.setItem(PREFIXO + 'cores', JSON.stringify(CORES)); } catch { /* fica só nesta visita */ } enviar(); };
  // As opções: a textura e o tamanho de cada uma. Escolher troca o objeto NO LUGAR (TEXTURAS_PAREDE e ITENS_PAREDE), e
  // tudo o que desenha, mede ou encaixa o objeto continua lendo dali.
  const OPCOES_PAREDE = porTipo({});
  for (const [id, it] of Object.entries(ITENS_PAREDE)) if (it.opcoes) {
    OPCOES_PAREDE[id] = Object.fromEntries(Object.entries(it.opcoes).map(([nome, o]) => [nome, texturaDaParede({ ...o }, id + '@' + nome)]));
  }
  const opcaoDe = (id) => (OPCOES_PAREDE[id]?.[CORES[id]] ? CORES[id] : ITENS_PAREDE[id]?.fabrica);
  function vestirOpcoes() {
    for (const [id, ops] of Object.entries(OPCOES_PAREDE)) {
      const o = ops[opcaoDe(id)];
      TEXTURAS_PAREDE[id] = { dia: o.dia, noite: o.noite };
      ITENS_PAREDE[id].ocupa = o.ocupa; ITENS_PAREDE[id].alto = o.alto;
      delete caixasDaParede[id];
    }
    // as cópias com opção: cada uma com a arte e o tamanho da que foi escolhida para ela
    for (const id of Object.keys(NA_PAREDE)) {
      if (!ehCopia(id) || !OPCOES_PAREDE[tipoDe(id)]) continue;
      const o = OPCOES_PAREDE[tipoDe(id)][opcaoDe(id)];
      if (!o) continue;
      TEXTURAS_DA_COPIA[id] = { dia: o.dia, noite: o.noite };
      ITENS_DA_COPIA[id] = { ...ITENS_PAREDE[tipoDe(id)], ocupa: o.ocupa, alto: o.alto };
      delete caixasDaParede[id];
    }
  }
  vestirOpcoes();
  // Até onde um objeto vai na parede: inteiro nela, acima do rodapé (30 px) e até a sombra da cornija (190 px: a parede
  // clara vai a ~176 px do chão, e o recorte traz uns pixels de sombra em volta).
  // (o que fica no CHÃO, como a porta, não sobe nem desce: só anda ao longo da parede)
  // O QUE FICA NO CHÃO (a porta): o pé dele no chão. A porta do salão foi pintada 17 px acima (relato de 15/10/2026: "a porta
  // do banheiro não consegue encostar no chão"), e desce o que falta.
  // (inteiro num TRECHO da parede: o do meio dele, ver PLANTAS)
  const prenderNaParede = (id, P) => { const it = ITENS_PAREDE[id], tr = trechoEm(P.parede, P.v + (it.ocupa[0] + it.ocupa[1]) / 2); return { parede: P.parede, v: Math.round(Math.max(tr[0] - it.ocupa[0], Math.min(tr[1] - it.ocupa[1], P.v)) * 10) / 10, h: it.chao ? -Math.max(0, Math.round(it.alto[0])) : Math.round(Math.max(30 - it.alto[0], Math.min(190 - it.alto[1], P.h))) }; };
  // (o recuo do trecho: a peça anda "recuo" casas para a frente, na direção que sai da parede)
  const recuoDe = (parede, a) => trechoEm(parede, a)[2];
  const mapaDaParede = (P, id) => { const it = ITENS_PAREDE[id], r = it ? recuoDe(P.parede, P.v + (it.ocupa[0] + it.ocupa[1]) / 2) : 0, dx = Math.round(27 * (P.v - r)), dy = Math.round(14.25 * (P.v + r)) - Math.round(P.h) + DY; return (x, y) => { x += dx + DX; y += dy; if (P.parede === 'esquerda') x = W - 1 - x; return x < 0 || y < 0 || x >= W || y >= W ? -1 : y * W + x; }; };
  // a de fábrica e a guardada também passam por aqui (a porta desce até o chão)
  const prenderTudo = (o) => Object.fromEntries(Object.entries(o).map(([id, P]) => [id, prenderNaParede(id, P)]));
  NA_PAREDE = prenderTudo(NA_PAREDE);
  const naParede = new Int8Array(W * W), formaParede = new Int8Array(W * W); // formaParede: o núcleo (ver nucleoDe)
  // ============================== A COR DA PAREDE E DO PISO (pedido dele, 06/11/2026) ==============================
  // "O usuário quer alterar a própria sala, como cor da parede, piso." Por código, sobre a casca pintada, como o tapete: cada
  // canal de cada pixel do reboco (ou do chão) é multiplicado pela razão entre a cor escolhida e a cor MÉDIA dele na casca.
  // A textura, as sombras e a luz pintada ficam (é a mesma conta em todo pixel), e a noite recebe a MESMA razão: a luz da
  // noite, que é noite ÷ dia, não muda. Poucas cores, quentes e pouco saturadas, como a paleta do quarto. A escolha mora em
  // "cores" (parede, piso), como a do tapete: o servidor já a guarda e confere.
  const CORES_DA_PAREDE = { creme: null, salvia: [204, 210, 184], terracota: [228, 186, 164], azul: [192, 204, 212], lavanda: [210, 196, 212], mostarda: [232, 208, 156], rosa: [234, 200, 194], cinza: [208, 202, 194] };
  const CORES_DO_PISO = { mel: null, carvalho: [202, 160, 112], nogueira: [104, 68, 50], cerejeira: [168, 94, 70], cinza: [152, 140, 128], pinho: [214, 180, 128] };
  // O que cada pixel da casca é, para a cor: 1 = reboco da parede, 2 = chão (só os da planta), e a cor média de cada um.
  let regiaoDaCor = new Uint8Array(W * W), mediaDaParede = [1, 1, 1], mediaDoPiso = [1, 1, 1];
  const ehReboco = (A, k) => { const r = A[k * 4], g2 = A[k * 4 + 1], b = A[k * 4 + 2], mx = Math.max(r, g2, b), mn = Math.min(r, g2, b); return (r + g2 + b) / 3 > 100 && (mx - mn) / Math.max(1, mx) < 0.42; };
  const igualACasca = (k) => Math.abs(base[k * 4] - semDia[k * 4]) + Math.abs(base[k * 4 + 1] - semDia[k * 4 + 1]) + Math.abs(base[k * 4 + 2] - semDia[k * 4 + 2]) < 30;
  function medirRegioesDaCor() {
    if (CENA !== 'quarto') return;
    regiaoDaCor.fill(0);
    const sp = [0, 0, 0], sc = [0, 0, 0]; let np = 0, nc = 0;
    for (let k = 0; k < W * W; k++) {
      if (foraDia[k]) continue;
      if (ehChao[k]) { if (!naJanela[k] || igualACasca(k)) { regiaoDaCor[k] = 2; for (let c = 0; c < 3; c++) sc[c] += semDia[k * 4 + c]; nc++; } continue; }
      if (!ehReboco(semDia, k)) continue;
      // na janela, só o que é a própria parede; num objeto da parede, o que o recorte trouxe de parede (fora do núcleo)
      if (naJanela[k] && !igualACasca(k)) continue;
      if (naParede[k] && (formaParede[k] || !ehReboco(base, k))) continue;
      regiaoDaCor[k] = 1; for (let c = 0; c < 3; c++) sp[c] += semDia[k * 4 + c]; np++;
    }
    mediaDaParede = sp.map((v) => v / Math.max(1, np)); mediaDoPiso = sc.map((v) => v / Math.max(1, nc));
  }
  // a razão de cada canal (null: a de fábrica)
  const fatorDaCor = (tabela, id, media) => { const alvo = tabela[id]; return alvo ? alvo.map((v, c) => v / Math.max(1, media[c])) : null; };
  const fatorDaParede = () => fatorDaCor(CORES_DA_PAREDE, CORES.parede, mediaDaParede);
  const fatorDoPiso = () => fatorDaCor(CORES_DO_PISO, CORES.piso, mediaDoPiso);
  function pintarRegioes() {
    const fp = fatorDaParede(), fc = fatorDoPiso();
    if (!fp && !fc) return;
    for (let k = 0; k < W * W; k++) {
      const f = regiaoDaCor[k] === 1 ? fp : regiaoDaCor[k] === 2 ? fc : null;
      if (!f) continue;
      for (let c = 0; c < 3; c++) { D[k * 3 + c] = Math.min(255, D[k * 3 + c] * f[c]); fundoNoite[k * 3 + c] = Math.min(255, fundoNoite[k * 3 + c] * f[c]); baseDaLuz[k * 4 + c] = Math.min(255, baseDaLuz[k * 4 + c] * f[c]); }
    }
  }
  const guardarJanela = () => { if (soVer) return; try { localStorage.setItem(PREFIXO + 'janela', JSON.stringify(JAN)); } catch { /* fica só nesta visita */ } enviar(); };
  // Para onde vai cada pixel da peça: ao longo da parede, o vetor de uma casa em v (27 px, 14,25 px); na outra parede, o
  // espelho (o quarto é simétrico em volta de x = 256).
  const mapaDe = (J) => { const T = TIPOS_JANELA[J.tipo], r = T ? recuoDe(J.parede, J.v + (T.ocupa[0] + T.ocupa[1]) / 2) : 0, dx = Math.round(27 * (J.v - r)), dy = Math.round(14.25 * (J.v + r)) + DY; return (x, y) => { x += dx + DX; y += dy; if (J.parede === 'esquerda') x = W - 1 - x; return x < 0 || y < 0 || x >= W || y >= W ? -1 : y * W + x; }; };
  // Onde a janela pode ficar: inteira na parede.
  // (no trecho do meio dela; numa planta sem trecho em que ela caiba, não vale: ver cabeJanela)
  const limitesDe = (t, J = JAN) => { const o = TIPOS_JANELA[t].ocupa, tr = trechoEm(J.parede, J.v + (o[0] + o[1]) / 2); return [tr[0] - o[0], tr[1] - o[1]]; };
  const cabeJanela = (t) => Object.values(planta().paredes).some((ts) => ts.some((tr) => tr[1] - tr[0] >= TIPOS_JANELA[t].ocupa[1] - TIPOS_JANELA[t].ocupa[0] - 0.01));
  const ehChao = new Uint8Array(W * W);
  const preencherChao = () => { for (let k = 0; k < W * W; k++) { const [u, v] = uvRapido(k % W + 0.5, ((k / W) | 0) + 0.5); ehChao[k] = u > 0 && u < N && v > 0 && v < N && ehDoChao(Math.floor(u), Math.floor(v)) ? 1 : 0; } };
  preencherChao();
  // (piso: o menor ganho de luz da peça. 0,6 para a peça do dia posta noutro lugar de dia; a noite FEITA DO DIA desce até 0,1,
  // senão o objeto ficava a 60% do dia, bem mais claro que a parede em volta, que de noite fica a ~35%: auditoria-de-noite.mjs)
  function compor(fundo, peca, Ld, Ls, luar, ganho, mapa, piso = 0.6) {
    const out = new Uint8ClampedArray(fundo);
    if (luar) for (let k = 0; k < W * W; k++) {
      if (luar[k * 4] < 128) continue;
      const d = mapa(k % W, (k / W) | 0);
      if (d >= 0 && ehChao[d]) for (let c = 0; c < 3; c++) out[d * 4 + c] = fundo[d * 4 + c] * ganho[c];
    }
    if (peca) for (let k = 0; k < W * W; k++) {
      if (peca[k * 4 + 3] < 128) continue;
      const d = mapa(k % W, (k / W) | 0);
      if (d < 0) continue;
      for (let c = 0; c < 3; c++) out[d * 4 + c] = peca[k * 4 + c] * Math.min(2.5, Math.max(piso, Ld[d * 4 + c] / Math.max(1, Ls[k * 4 + c])));
    }
    return out;
  }
  let base, noite, noiteAbajur, noiteSemLuar, abajurSemLuar, cortinaDia, cortinaNoite, abertaDia, vidro;
  const luarAbertoNoChao = new Uint8Array(W * W);
  window.luarAbertoDoTeste = () => ({ pixels: luarAbertoNoChao.reduce((n, v) => n + v, 0), ganho: ganhoDaJanela }); // para o teste
  let ganhoDaJanela = [1, 1, 1];
  let diaBorrado, diaPouco, noitePouco, diaPe, noiteAbajurPouco, noitePe, noiteAbajurPe;
  const baseDaLuz = new Uint8ClampedArray(W * W * 4); // ver montarCena
  const naJanela = new Uint8Array(W * W), formaJanelaFechada = new Uint8Array(W * W), formaJanelaAberta = new Uint8Array(W * W), noCaixilho = new Uint8Array(W * W), vao = new Uint8Array(W * W), vidroAberto = new Uint8Array(W * W);
  // De onde veio cada pixel de vidro (a vista é posta nas coordenadas da pintura, espelhada, em (330, 105)).
  const origemDoVidro = new Int32Array(W * W).fill(-1);
  let luzDoDia = [420 + DX, 170 + DY];
  const vistasNoite = [1, 2, 3, 4].map((n) => dados(im['noite' + n], null, 128, 160));
  const vistasDia = [1, 2, 3, 4].map((n) => dados(im['vista' + n], null, 128, 160));
  let vista = 0, fechada = false, aberta = false;
  // (presa à vista: o vidro da janela original avulsa, de 09/11/2026, vai de x 320 e y 90, fora do retângulo dela, e lia preto)
  const daVista = (v, k, c) => { const s = origemDoVidro[k], x = Math.max(330, Math.min(457, s % W)), y = Math.max(105, Math.min(264, (s / W) | 0)); return v[((y - 105) * 128 + (127 - (x - 330))) * 4 + c]; };
  let luzPintada = true;
  // O cinza em volta do quarto (o fundo da base) fica transparente.
  // O cinza em volta do quarto fica transparente, preenchido a partir da borda e com folga de cor (só o cinza exato
  // deixava pontinhos claros). Um para cada versão: a noite, feita por edição, tem o contorno 1 ou 2 px diferente.
  function fundoDe(img) {
    const fora = new Uint8Array(W * W), fila = [];
    const parecido = (k) => [0, 1, 2].every((c) => Math.abs(img[k * 4 + c] - img[c]) < 24);
    for (let i = 0; i < W; i++) for (const k of [i, (W - 1) * W + i, i * W, i * W + W - 1]) if (!fora[k] && parecido(k)) { fora[k] = 1; fila.push(k); }
    for (let q = 0; q < fila.length; q++) {
      const k = fila[q], x = k % W, y = (k / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy, b = yy * W + xx;
        if (xx >= 0 && yy >= 0 && xx < W && yy < W && !fora[b] && parecido(b)) { fora[b] = 1; fila.push(b); }
      }
    }
    return fora;
  }
  // A SILHUETA IDEAL (relato dele, 17/10/2026: "dois artefatos e um certo nível de contornos de média qualidade"). A casca
  // gerada tem a borda torta: de 24 a 28 degraus duplos por lado (a linha pula 2 px de uma coluna para a outra) e pontos
  // claros do fundo que ficavam na beira. As seis retas da silhueta (as quatro diagonais e as duas laterais) são medidas na
  // própria pintura, e o quarto passa a ser recortado por elas, em escada regular. A borda nova é repintada com o contorno
  // escuro que a pintura tinha ali perto (ver contornoLimpo). Vale para todas as versões (dia, noite, abajur…).
  let fora0 = fundoDe(semDia);
  const silhuetaIdeal = () => {
    const topo = new Int16Array(W).fill(-1), pe = new Int16Array(W).fill(-1);
    for (let x = 0; x < W; x++) for (let y = 0; y < W; y++) if (!fora0[y * W + x]) { if (topo[x] < 0) topo[x] = y; pe[x] = y; }
    let x0 = 0, x1 = W - 1;
    while (x0 < W && topo[x0] < 0) x0++;
    while (x1 > 0 && topo[x1] < 0) x1--;
    let meio = x0; for (let x = x0; x <= x1; x++) if (topo[x] < topo[meio]) meio = x;
    const reta = (arr, a0, a1) => {
      let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let x = a0; x <= a1; x++) { n++; sx += x; sy += arr[x]; sxx += x * x; sxy += x * arr[x]; }
      const a = (n * sxy - sx * sy) / (n * sxx - sx * sx);
      return [a, (sy - a * sx) / n];
    };
    const tE = reta(topo, x0 + 3, meio - 4), tD = reta(topo, meio + 4, x1 - 3), pE = reta(pe, x0 + 3, meio - 4), pD = reta(pe, meio + 4, x1 - 3);
    const f = new Uint8Array(W * W).fill(1);
    for (let x = x0; x <= x1; x++) {
      const yt = Math.max(Math.round(tE[0] * x + tE[1]), Math.round(tD[0] * x + tD[1]));
      const yb = Math.min(Math.round(pE[0] * x + pE[1]), Math.round(pD[0] * x + pD[1]));
      for (let y = Math.max(0, yt); y <= Math.min(W - 1, yb); y++) f[y * W + x] = 0;
    }
    return f;
  };
  // (as plantas novas, janelas/plantas.py, saem com a borda limpa: a silhueta é a da própria casca)
  let foraIdeal = PLANTA === 'quadrado' ? silhuetaIdeal() : fora0;
  // A borda nova: o pixel da beira ganha o mais escuro da pintura original em volta (até 2 px); o que era fundo e passou
  // para dentro ganha a cor do vizinho de dentro mais perto.
  function contornoLimpo(img) {
    const fonte = new Uint8ClampedArray(img);
    const soma = (k) => fonte[k * 4] + fonte[k * 4 + 1] + fonte[k * 4 + 2];
    for (let k = 0; k < W * W; k++) {
      if (foraIdeal[k]) continue;
      const x = k % W, y = (k / W) | 0;
      const beira = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => foraIdeal[(y + dy) * W + x + dx]);
      if (!beira && !fora0[k]) continue;
      let melhor = -1;
      for (let r = 1; r <= 3 && melhor < 0; r++)
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx, yy = y + dy, n = yy * W + xx;
          // (vale o contorno original que ficou de fora da reta: é dele que vem a cor da borda nova)
          if (xx < 0 || yy < 0 || xx >= W || yy >= W || fora0[n] || (!beira && foraIdeal[n])) continue;
          if (melhor < 0 || (beira ? soma(n) < soma(melhor) : Math.abs(dx) + Math.abs(dy) < Math.abs((melhor % W) - x) + Math.abs(((melhor / W) | 0) - y))) melhor = n;
        }
      if (melhor >= 0) for (let c = 0; c < 3; c++) img[k * 4 + c] = fonte[melhor * 4 + c];
    }
  }
  let foraDia = foraIdeal, foraNoite = foraIdeal;
  // O QUADRO DA COMUNIDADE (no salão, 15/10/2026: "o quadro precisa mostrar a imagem da comunidade"). É o quadro de
  // fotos com a imagem no lugar das fotos, por código: a parte de dentro da moldura (medida no recorte, parede/quadro/,
  // nas coordenadas da parede da direita onde foi pintado) é um paralelogramo — colunas em pé, e o alto e o pé subindo
  // com a parede. A imagem é desenhada no plano da parede e cada coluna pega a sua fatia. Na parede da esquerda o recorte
  // é espelhado, e a imagem é espelhada antes, para sair do lado certo. Sem imagem, ficam as fotos dos coelhos.
  // (medido de novo em 09/11/2026 no quadro AVULSO, parede-salao/quadro/: o recorte de antes era { 352, 397, -65, -39 })
  const DENTRO_DO_QUADRO = { x0: 353, x1: 395, a: 114 / 216, t: -70, b: -41 };
  let IMAGEM_DA_COMUNIDADE = null, versaoDaImagem = 0; // { w, h, px }: já no tamanho de dentro do quadro
  let cacheDoQuadro = { chave: '', t: null };
  function quadroComImagem(parede) {
    const chave = parede + versaoDaImagem;
    if (cacheDoQuadro.chave === chave) return cacheDoQuadro.t;
    const dia = new Uint8ClampedArray(TEXTURAS_PAREDE.quadro.dia), { x0, x1, a, t, b } = DENTRO_DO_QUADRO, { w, h, px } = IMAGEM_DA_COMUNIDADE;
    for (let x = x0; x <= x1; x++) {
      const ya = Math.round(a * x + t), yb = Math.round(a * x + b);
      const sx = parede === 'esquerda' ? (x1 - x) / (x1 - x0) : (x - x0) / (x1 - x0);
      for (let y = ya; y <= yb; y++) {
        const k = (y * W + x) * 4;
        if (!dia[k + 3]) continue;
        const i = (Math.min(h - 1, Math.floor(((y - ya) / (yb - ya + 1)) * h)) * w + Math.min(w - 1, Math.floor(sx * w))) * 4;
        for (let c = 0; c < 3; c++) dia[k + c] = px[i + c];
      }
    }
    cacheDoQuadro = { chave, t: { ...TEXTURAS_PAREDE.quadro, dia } };
    return cacheDoQuadro.t;
  }
  // A imagem (o endereço que o app manda): desenhada no plano da parede, no tamanho de dentro do quadro, sobre o creme do
  // passe-partout. "cobrir" (a capa, larga) enche e corta; "conter" (o ícone, quadrado) fica inteiro, no meio.
  function carregarImagem(d) {
    if (!d || !d.url || !TEXTURAS_PAREDE.quadro) { IMAGEM_DA_COMUNIDADE = null; versaoDaImagem++; aplicarJanela(); desenhar(); carregarGif(d?.url); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const { x0, x1, a, t, b } = DENTRO_DO_QUADRO, w = Math.round((x1 - x0 + 1) * Math.hypot(1, a)), h = Math.round(b - t + 1);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g2 = c.getContext('2d');
      g2.fillStyle = '#e8d6b6'; g2.fillRect(0, 0, w, h);
      const esc = d.encaixe === 'cobrir' ? Math.max(w / img.width, h / img.height) : Math.min((w - 4) / img.width, (h - 4) / img.height);
      g2.drawImage(img, (w - img.width * esc) / 2, (h - img.height * esc) / 2, img.width * esc, img.height * esc);
      try { IMAGEM_DA_COMUNIDADE = { w, h, px: g2.getImageData(0, 0, w, h).data }; } catch { IMAGEM_DA_COMUNIDADE = null; } // imagem de outro site sem licença de leitura: ficam as fotos
      versaoDaImagem++; aplicarJanela(); assinaturaCena = ''; desenhar();
    };
    img.onerror = () => { IMAGEM_DA_COMUNIDADE = null; versaoDaImagem++; aplicarJanela(); desenhar(); };
    img.src = d.url;
    carregarGif(d.url);
  }
  // O GIF DA COMUNIDADE NA TV (pedido dele, 10/11/2026: "talvez seria legal o GIF da comunidade aparecer na TV"). A capa e o
  // ícone animados ficam INTEIROS no servidor (db.ts: redesenhar num canvas guardaria só o primeiro quadro), e o <img> do
  // quadro só dá o primeiro. Aqui os quadros saem pelo ImageDecoder (WebCodecs: Chrome, Edge e o app), reduzidos uma vez ao
  // tamanho da tela da TV (GIF_W × GIF_H, cobrindo) e com as cores em degraus, como a pixel art dos outros canais. Sem
  // ImageDecoder (o Firefox), o primeiro quadro, parado. Imagem parada não vira canal: ela já está no quadro da parede.
  const GIF_W = 64, GIF_H = 36, GIF_MAX_QUADROS = 150;
  let GIF_DA_COMUNIDADE = null, versaoDoGif = 0; // { quadros: [{ px, ms }], total }
  window.gifDoTeste = () => GIF_DA_COMUNIDADE && { quadros: GIF_DA_COMUNIDADE.quadros.length, total: GIF_DA_COMUNIDADE.total }; // para o teste
  const degrau = (v) => Math.min(255, Math.round(v / 24) * 24);
  function quadroDoGif(fonte, fw, fh) {
    const c = document.createElement('canvas'); c.width = GIF_W; c.height = GIF_H;
    const g2 = c.getContext('2d', { willReadFrequently: true }); g2.imageSmoothingEnabled = true;
    const esc = Math.max(GIF_W / fw, GIF_H / fh);
    g2.fillStyle = '#18141f'; g2.fillRect(0, 0, GIF_W, GIF_H);
    g2.drawImage(fonte, (GIF_W - fw * esc) / 2, (GIF_H - fh * esc) / 2, fw * esc, fh * esc);
    const px = g2.getImageData(0, 0, GIF_W, GIF_H).data;
    for (let i = 0; i < px.length; i += 4) { px[i] = degrau(px[i]); px[i + 1] = degrau(px[i + 1]); px[i + 2] = degrau(px[i + 2]); }
    return px;
  }
  async function carregarGif(url) {
    const minha = ++versaoDoGif;
    const largar = () => { if (minha !== versaoDoGif) return; GIF_DA_COMUNIDADE = null; delete COR_DO_BRILHO.comunidade; assinaturaCena = ''; desenhar(); };
    if (CENA !== 'salao' || !url) return largar();
    try {
      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) return largar();
      const tipo = (resp.headers.get('content-type') || '').split(';')[0].trim();
      const bytes = new Uint8Array(await resp.arrayBuffer());
      const ehGif = bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
      const quadros = [];
      if (typeof ImageDecoder === 'function' && (await ImageDecoder.isTypeSupported(ehGif ? 'image/gif' : tipo).catch(() => false))) {
        const dec = new ImageDecoder({ data: bytes, type: ehGif ? 'image/gif' : tipo });
        await dec.tracks.ready;
        const n = Math.min(GIF_MAX_QUADROS, dec.tracks.selectedTrack?.frameCount ?? 1);
        if (n < 2) { dec.close(); return largar(); }
        for (let i = 0; i < n; i++) {
          const { image } = await dec.decode({ frameIndex: i });
          // (a duração do quadro vem em microssegundos; abaixo de 20 ms os navegadores tratam como 100 ms)
          const ms = image.duration ? image.duration / 1000 : 100;
          quadros.push({ px: quadroDoGif(image, image.displayWidth, image.displayHeight), ms: ms < 20 ? 100 : ms });
          image.close();
          if (minha !== versaoDoGif) { dec.close(); return; }
        }
        dec.close();
      } else {
        // a reserva: é GIF com mais de um quadro (mais de um bloco de controle de imagem)? Então o primeiro, parado.
        let gce = 0;
        if (ehGif) for (let i = 0; i + 2 < bytes.length && gce < 2; i++) if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) gce++;
        if (gce < 2) return largar();
        const img = new Image(); img.crossOrigin = 'anonymous';
        await new Promise((ok, falha) => { img.onload = ok; img.onerror = falha; img.src = url; });
        quadros.push({ px: quadroDoGif(img, img.naturalWidth, img.naturalHeight), ms: 1e9 });
      }
      if (minha !== versaoDoGif) return;
      const total = quadros.reduce((t, q) => t + q.ms, 0);
      // a luz da TV de noite: a cor média do primeiro quadro, um pouco apagada
      const m = [0, 0, 0], p0 = quadros[0].px;
      for (let i = 0; i < p0.length; i += 4) for (let c = 0; c < 3; c++) m[c] += p0[i + c];
      COR_DO_BRILHO.comunidade = m.map((v) => Math.round((v / (p0.length / 4)) * 0.75));
      GIF_DA_COMUNIDADE = { quadros, total };
      assinaturaCena = ''; desenhar();
    } catch { largar(); }
  }
  // A MONTAGEM da janela onde ela está (rapido: arrastando, sem refazer as luzes borradas, refeitas ao soltar).
  const LUZES = im.luzes ? (() => { const d = dados(im.luzes), ks = []; for (let k = 0; k < W * W; k++) if (d[k * 4] > 127) ks.push(k); return ks; })() : null;
  // ---- AS FORMAS PARA O CONTORNO (16/10/2026, relato dele: "o contorno no headset e na janela deixam em evidência falhas")
  // Engorda uma máscara R px (em cruz, linha e coluna) — cobre os caixilhos entre os vidros.
  function engordar(e, R) {
    const linha = new Uint8Array(W * W), m = new Uint8Array(W * W);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (e(y * W + x)) for (let d = -R; d <= R; d++) { const X = x + d; if (X >= 0 && X < W) linha[y * W + X] = 1; }
    for (let x = 0; x < W; x++) for (let y = 0; y < W; y++) if (linha[y * W + x]) for (let d = -R; d <= R; d++) { const Y = y + d; if (Y >= 0 && Y < W) m[Y * W + x] = 1; }
    return m;
  }
  // O polígono convexo em volta de uma máscara, cheio.
  function envelope(m) {
    const pts = [];
    for (let y = 0; y < W; y++) { let a = -1, b = -1; for (let x = 0; x < W; x++) if (m[y * W + x]) { if (a < 0) a = x; b = x; } if (a >= 0) { pts.push([a, y]); if (b !== a) pts.push([b, y]); } }
    const r = new Uint8Array(W * W);
    if (pts.length < 3) return m;
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const giro = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const baixo = [], cima = [];
    for (const p of pts) { while (baixo.length >= 2 && giro(baixo[baixo.length - 2], baixo[baixo.length - 1], p) <= 0) baixo.pop(); baixo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (cima.length >= 2 && giro(cima[cima.length - 2], cima[cima.length - 1], p) <= 0) cima.pop(); cima.push(p); }
    const poli = [...baixo.slice(0, -1), ...cima.slice(0, -1)];
    let y0 = W, y1 = 0; for (const p of poli) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    // cada linha: onde as arestas a cruzam (o polígono é convexo: um trecho só)
    for (let y = y0; y <= y1; y++) {
      let a = W, b = -1;
      for (let i = 0; i < poli.length; i++) {
        const p = poli[i], q = poli[(i + 1) % poli.length];
        if ((p[1] - y) * (q[1] - y) > 0) continue;
        if (p[1] === q[1]) { a = Math.min(a, p[0], q[0]); b = Math.max(b, p[0], q[0]); continue; }
        const x = p[0] + ((y - p[1]) * (q[0] - p[0])) / (q[1] - p[1]); a = Math.min(a, x); b = Math.max(b, x);
      }
      for (let x = Math.max(0, Math.ceil(a - 0.01)); x <= Math.min(W - 1, Math.floor(b + 0.01)); x++) r[y * W + x] = 1;
    }
    return r;
  }
  // Fecha os furos de uma máscara (o que não se alcança da borda sem passar por ela): o contorno fica só por fora.
  function semFuros(m) {
    const fora = new Uint8Array(W * W), fila = [];
    for (let i = 0; i < W; i++) for (const k of [i, (W - 1) * W + i, i * W, i * W + W - 1]) if (!m[k] && !fora[k]) { fora[k] = 1; fila.push(k); }
    for (let q = 0; q < fila.length; q++) { const k = fila[q], x = k % W; for (const n of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (n >= 0 && n < W * W && !m[n] && !fora[n]) { fora[n] = 1; fila.push(n); } }
    const r = new Uint8Array(W * W); for (let k = 0; k < W * W; k++) r[k] = fora[k] ? 0 : 1;
    return r;
  }
  // O NÚCLEO de um objeto da parede: o recorte dele traz, por fora da linha do desenho, um pouco da parede e da sombra
  // pintada (no fone, as manchas cor de pele embaixo), e o contorno dava a volta nelas. Sai o que é claro e de tom QUENTE
  // (a parede, a sombra), ligado ao lado de fora e em pedaço pequeno (até 60 px) ou fino (até 2 px): um pedaço grande é o
  // próprio objeto com uma brecha na linha (o corpo do violão). Medido em todos os objetos (scratchpad: nucleo.py).
  function nucleoDe(T2) {
    if (T2.nucleo) return T2.nucleo;
    // (só no retângulo do objeto, com 1 px de folga: na imagem inteira, eram ~0,6 s na abertura do salão)
    const a = T2.dia, nucleo = new Uint8Array(W * W);
    let x0 = W, y0 = W, x1 = -1, y1 = -1;
    for (let k = 0; k < W * W; k++) if (a[k * 4 + 3] > 127) { const x = k % W, y = (k / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return (T2.nucleo = nucleo);
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W - 1, x1 + 1); y1 = Math.min(W - 1, y1 + 1);
    const w = x1 - x0 + 1, h = y1 - y0 + 1, n = w * h, K = (i) => (y0 + ((i / w) | 0)) * W + x0 + (i % w);
    const peca = new Uint8Array(n), passa = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const k = K(i);
      if (a[k * 4 + 3] <= 127) { passa[i] = 1; continue; }
      peca[i] = 1;
      const r = a[k * 4], g = a[k * 4 + 1], b = a[k * 4 + 2];
      passa[i] = 0.3 * r + 0.59 * g + 0.11 * b >= 130 && r >= g && g >= b - 6 && r - b >= 25 ? 1 : 0;
    }
    const viz = (i, f) => { const x = i % w; if (x > 0) f(i - 1); if (x < w - 1) f(i + 1); if (i >= w) f(i - w); if (i + w < n) f(i + w); };
    // a inundação a partir da borda do retângulo, pelo que é transparente ou de tom de parede
    const fora = new Uint8Array(n), fila = [];
    const entra = (i) => { if (!fora[i] && passa[i]) { fora[i] = 1; fila.push(i); } };
    for (let x = 0; x < w; x++) { entra(x); entra((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { entra(y * w); entra(y * w + w - 1); }
    for (let q = 0; q < fila.length; q++) viz(fila[q], entra);
    const nuc = new Uint8Array(peca), visto = new Uint8Array(n), prof = new Int32Array(n);
    for (let i0 = 0; i0 < n; i0++) {
      if (!peca[i0] || !fora[i0] || visto[i0]) continue;
      const comp = [i0]; visto[i0] = 1;
      for (let q = 0; q < comp.length; q++) viz(comp[q], (j) => { if (peca[j] && fora[j] && !visto[j]) { visto[j] = 1; comp.push(j); } });
      // a espessura: a distância até a borda da peça, dentro do pedaço
      const f2 = [];
      for (const c of comp) { let borda = false; viz(c, (j) => { if (!peca[j]) borda = true; }); if (c % w === 0 || c % w === w - 1 || c < w || c >= n - w) borda = true; if (borda) { prof[c] = 1; f2.push(c); } }
      let fundo = 0;
      for (let q = 0; q < f2.length; q++) { const c = f2[q], d = prof[c]; if (d > fundo) fundo = d; viz(c, (j) => { if (visto[j] && peca[j] && fora[j] && !prof[j]) { prof[j] = d + 1; f2.push(j); } }); }
      if (comp.length <= 60 || fundo <= 2) for (const c of comp) nuc[c] = 0;
    }
    // os furos fechados (o que não se alcança da borda sem passar pelo núcleo) entram
    const fora2 = new Uint8Array(n), fila2 = [];
    const entra2 = (i) => { if (!fora2[i] && !nuc[i]) { fora2[i] = 1; fila2.push(i); } };
    for (let x = 0; x < w; x++) { entra2(x); entra2((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { entra2(y * w); entra2(y * w + w - 1); }
    for (let q = 0; q < fila2.length; q++) viz(fila2[q], entra2);
    for (let i = 0; i < n; i++) if (!fora2[i]) nucleo[K(i)] = 1;
    return (T2.nucleo = nucleo);
  }
  function aplicarJanela(rapido) {
    const T = TIPOS_JANELA[JAN.tipo], mapa = mapaDe(JAN);
    if (!T.cortina) fechada = false;
    if (!T.abre) aberta = false;
    base = compor(semDia, T.dia, semDiaL, semDiaL, null, null, mapa);
    // No salão, a noite das peças é o desenho do dia vezes a noite do salão (a noite pintada delas é a do quarto).
    const pn = CENA === 'salao' ? T.dia : T.noite, Lpn = CENA === 'salao' ? semDiaL : semNoiteL;
    noite = compor(semNoite, pn, semNoiteL, Lpn, T.luar, T.ganho, mapa);
    noiteAbajur = compor(semAbajur, pn, semAbajurL, Lpn, T.luar, T.ganho, mapa);
    // Com a cortina fechada, sem o luar no chão.
    noiteSemLuar = compor(semNoite, CENA === 'salao' ? pn : T.cortinaNoite ?? T.noite, semNoiteL, Lpn, null, null, mapa);
    abajurSemLuar = compor(semAbajur, CENA === 'salao' ? pn : T.cortinaNoite ?? T.noite, semAbajurL, Lpn, null, null, mapa);
    cortinaDia = T.cortinaDia ? compor(semDia, T.cortinaDia, semDiaL, semDiaL, null, null, mapa) : base;
    cortinaNoite = noiteSemLuar;
    abertaDia = T.aberta ? compor(semDia, T.aberta, semDiaL, semDiaL, null, null, mapa) : base;
    // O LUAR DA JANELA ABERTA (relato dele, 17/10/2026: "a sombra da janela aberta é a mesma da janela fechada"): o vão
    // inteiro, sem a grade do meio, projetado no chão (janelas/pecas.py). Vale sobre o chão sem luar.
    luarAbertoNoChao.fill(0);
    if (T.luarAberto) for (let k = 0; k < W * W; k++) {
      if (T.luarAberto[k * 4] < 128) continue;
      const d = mapa(k % W, (k / W) | 0);
      if (d >= 0 && ehChao[d]) luarAbertoNoChao[d] = 1;
    }
    // O ganho MEDIDO na noite com luar contra a noite sem ele (o luar da original é pintado, mais forte que o ganho do
    // json): a média da razão nos pixels do chão que o luar clareia de verdade.
    {
      const soma = [0, 0, 0];
      let n = 0;
      for (let k = 0; k < W * W; k++) {
        if (!ehChao[k]) continue;
        const r = [0, 1, 2].map((c) => noite[k * 4 + c] / Math.max(8, noiteSemLuar[k * 4 + c]));
        if (r[0] + r[1] + r[2] < 3.45) continue;
        for (let c = 0; c < 3; c++) soma[c] += r[c];
        n++;
      }
      ganhoDaJanela = n > 50 ? soma.map((v) => v / n) : T.ganho ?? [1, 1, 1];
    }
    // Os objetos da parede, por cima da janela (pendurados na parede, à frente da cortina).
    naParede.fill(0); formaParede.fill(0); luzesDaParede = [];
    const ids = Object.keys(NA_PAREDE).filter((id) => TEXTURAS_PAREDE[id]);
    ids.forEach((id, i) => {
      const P = NA_PAREDE[id], T2 = id === 'quadro' && CENA === 'salao' && IMAGEM_DA_COMUNIDADE ? quadroComImagem(P.parede) : texturaNaParede(id, P.parede), mp = mapaDaParede(P, id);
      base = compor(base, T2.dia, semDiaL, semDiaL, null, null, mp);
      if (T.cortinaDia) cortinaDia = compor(cortinaDia, T2.dia, semDiaL, semDiaL, null, null, mp);
      abertaDia = compor(abertaDia, T2.dia, semDiaL, semDiaL, null, null, mp);
      // A NOITE FEITA DO DIA (o salão inteiro, e no quarto a peça cuja noite é igual ao dia: relato dele de 10/11/2026, "o
      // violão, o relógio e a estante aparecem com iluminação de dia")
      const pd = noiteDoDia(T2), p2 = pd ? T2.dia : T2.noite, L2 = pd ? semDiaL : semNoiteL, piso = pd ? 0.1 : 0.6;
      for (const nome of ['noite', 'noiteSemLuar']) { const v0 = nome === 'noite' ? noite : noiteSemLuar; const v1 = compor(v0, p2, semNoiteL, L2, null, null, mp, piso); if (nome === 'noite') noite = v1; else noiteSemLuar = v1; }
      noiteAbajur = compor(noiteAbajur, p2, semAbajurL, L2, null, null, mp, piso);
      abajurSemLuar = compor(abajurSemLuar, p2, semAbajurL, L2, null, null, mp, piso);
      for (let k = 0; k < W * W; k++) if (T2.dia[k * 4 + 3] > 127) { const d = mp(k % W, (k / W) | 0); if (d >= 0) naParede[d] = i + 1; }
      { const nuc = nucleoDe(T2); for (let k = 0; k < W * W; k++) if (nuc[k]) { const d = mp(k % W, (k / W) | 0); if (d >= 0) formaParede[d] = i + 1; } }
      // O QUE ACENDE (o neon, o lampião da prateleira do bar): de noite, as cores claras dele ficam como de dia, e ele
      // brilha em volta (passeFinal), como a jukebox.
      if (ITENS_PAREDE[id].luz) {
        let sx = 0, sy = 0, n = 0, cr = 0, cg = 0, cb = 0;
        for (let k = 0; k < W * W; k++) {
          const t4 = k * 4, r = T2.dia[t4], g2 = T2.dia[t4 + 1], b = T2.dia[t4 + 2];
          // a cor viva acesa, e também o miolo BRANCO do tubo (antes ficava cinza à noite)
          if (T2.dia[t4 + 3] < 128 || Math.max(r, g2, b) < 190 || (Math.max(r, g2, b) - Math.min(r, g2, b) < 60 && r + g2 + b < 600)) continue;
          const d = mp(k % W, (k / W) | 0); if (d < 0) continue;
          for (const A of [noite, noiteSemLuar, noiteAbajur, abajurSemLuar]) { A[d * 4] = r; A[d * 4 + 1] = g2; A[d * 4 + 2] = b; }
          sx += d % W; sy += (d / W) | 0; n++; cr += r; cg += g2; cb += b;
        }
        if (n) luzesDaParede.push([sx / n, sy / n, [cr / n, cg / n, cb / n].map((c) => c * 0.8), 54]);
      }
    });
    ordemDaParede = ids;
    medirRegioesDaCor();
    // AS LUZINHAS NA FRENTE (relato dele, 16/10/2026: "a janela está passando por cima das luzes"): o cordão está
    // pintado na casca, e o que vai na parede era composto por cima dele. Os pixels dele voltam da casca, por cima de tudo.
    if (LUZES) for (const [A, F] of [[base, semDia], [cortinaDia, semDia], [abertaDia, semDia], [noite, semNoite], [noiteSemLuar, semNoite], [noiteAbajur, semAbajur], [abajurSemLuar, semAbajur]])
      for (const k of LUZES) for (let c = 0; c < 3; c++) A[k * 4 + c] = F[k * 4 + c];
    if (!T.cortinaDia) cortinaDia = base;
    cortinaNoite = noiteSemLuar;
    if (PLANTA === 'quadrado') for (const A of new Set([base, noite, noiteAbajur, noiteSemLuar, abajurSemLuar, cortinaDia, abertaDia])) contornoLimpo(A);
    vidro = new Uint8ClampedArray(W * W * 4);
    naJanela.fill(0); noCaixilho.fill(0); vao.fill(0); vidroAberto.fill(0); origemDoVidro.fill(-1);
    for (let k = 0; k < W * W; k++) {
      const naPeca = T.dia[k * 4 + 3] > 127 || (T.cortinaDia && T.cortinaDia[k * 4 + 3] > 127);
      const ab = T.aberta && T.aberta[k * 4 + 3] > 127, emVao = T.vao && T.vao[k * 4] > 127, emVA = T.vidroAberto && T.vidroAberto[k * 4] > 127;
      const emVidro = T.vidro[k * 4] > 127;
      if (!naPeca && !ab && !emVao && !emVidro) continue;
      const d = mapa(k % W, (k / W) | 0);
      if (d < 0) continue;
      naJanela[d] = 1;
      // O QUE ESTÁ PENDURADO NA FRENTE DA JANELA NÃO É VIDRO (relato dele, 06/11/2026: "o troféu está com mancha"): a
      // paisagem é escrita em todo pixel de vidro na montagem da cena, depois dos objetos da parede, e aparecia por dentro da
      // taça dourada posta na frente da janela (azul de noite, verde de dia). As pinturas da cortina e da janela aberta já
      // levam os objetos da parede por cima; só a vista escapava.
      if (naParede[d]) continue;
      if (emVidro) { vidro[d * 4 + 3] = 255; origemDoVidro[d] = k; }
      if (ab || emVao || emVA) noCaixilho[d] = 1;
      if (emVao) { vao[d] = 1; origemDoVidro[d] = k; }
      if (emVA) { vidroAberto[d] = 1; origemDoVidro[d] = k; }
    }
    // A FORMA DA JANELA para o contorno (o realce e a escolha no Editar). A original traz na peça a parede, a viga e as
    // cortinas: a forma dela é o vidro engordado 4 px (cobre os caixilhos entre os vidros), o fechado ou, aberta, o vão e
    // o vidro das folhas. Os outros tipos são só a janela: a peça, com o vidro de dentro preenchido.
    if (T.cortina) {
      // e o ENVELOPE dele (o polígono convexo em volta): com as folhas abertas, o contorno fazia degraus em volta delas
      formaJanelaFechada.set(envelope(engordar((q) => vidro[q * 4 + 3] > 127, 3)));
      formaJanelaAberta.set(envelope(engordar((q) => vao[q] || vidroAberto[q], 3)));
    } else { const f = semFuros(naJanela); formaJanelaFechada.set(f); formaJanelaAberta.set(f); }
    // A sombra do coelho de dia sai da janela: o ponto de luz anda com ela.
    const pl = mapa(420, 170); luzDoDia = pl >= 0 ? [pl % W, (pl / W) | 0] : [420 + DX, 170 + DY];
    if (!rapido) {
      diaBorrado = borrar(base, 10); diaPouco = borrar(base, 2); noitePouco = borrar(noite, 2); diaPe = borrar(base, 6);
      noiteAbajurPouco = borrar(noiteAbajur, 2); noitePe = borrar(noite, 6); noiteAbajurPe = borrar(noiteAbajur, 6);
    }
    noiteLimpa = null;
  }
  let noiteLimpa = null, ordemDaParede = [], luzesDaParede = [];
  if (!cabeJanela(JAN.tipo)) JAN = { ...janelaDaPlanta() };
  { const [a0, a1] = limitesDe(JAN.tipo); JAN = { ...JAN, v: Math.max(a0, Math.min(a1, JAN.v)) }; }
  aplicarJanela();
  const pecas = porTipo({});
  for (const m of MOVEIS) {
    const movel = deslocar(dados(im[m.id])), sombra = deslocar(dados(im[m.id + '-sombra']));
    // O TAPETE NO SALÃO (relato de 15/10/2026, "manchas no tapete"): recortado da pintura do quarto, ele traz na borda
    // pontos do chão claro de lá, que no chão escuro do salão viram manchas. Na borda (até 3 px), sai o que tem cor de
    // madeira (laranja: o tapete é verde).
    if (CENA === 'salao' && m.id === 'tapete') for (let volta = 0; volta < 3; volta++) {
      const tira = [];
      for (let k = W; k < W * W - W; k++) {
        if (!movel[k * 4 + 3]) continue;
        if (movel[(k - 1) * 4 + 3] && movel[(k + 1) * 4 + 3] && movel[(k - W) * 4 + 3] && movel[(k + W) * 4 + 3]) continue;
        const r = movel[k * 4], g2 = movel[k * 4 + 1], b = movel[k * 4 + 2];
        if (r > g2 + 12 && r - b > 40) tira.push(k);
      }
      for (const k of tira) movel[k * 4 + 3] = 0;
    }
    // e por DENTRO: as marcas que os móveis pintados em cima dele deixaram no quarto (o pé de um móvel, um claro): o tapete
    // é verde e cinza, e o pixel avermelhado vira a média dos vizinhos que são tapete
    if (CENA === 'salao' && m.id === 'tapete') {
      const mancha = (k) => movel[k * 4 + 3] && movel[k * 4] > movel[k * 4 + 1] + 10;
      for (let volta = 0; volta < 6; volta++) {
        let mudou = 0;
        for (let k = W; k < W * W - W; k++) {
          if (!mancha(k)) continue;
          let n = 0; const soma = [0, 0, 0];
          for (const v of [k - 1, k + 1, k - W, k + W, k - W - 1, k - W + 1, k + W - 1, k + W + 1]) if (movel[v * 4 + 3] && !mancha(v)) { for (let c = 0; c < 3; c++) soma[c] += movel[v * 4 + c]; n++; }
          if (n >= 2) { for (let c = 0; c < 3; c++) movel[k * 4 + c] = soma[c] / n; mudou++; }
        }
        if (!mudou) break;
      }
    }
    let x0 = W, y0 = W, x1 = 0;
    for (let k = 0; k < W * W; k++) if (movel[k * 4 + 3]) { const x = k % W, y = (k / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); }
    // O centro do alto da peça (no abajur, a cúpula): a média dos x das 8 primeiras linhas.
    let soma = 0, n = 0;
    for (let k = 0; k < W * W; k++) if (movel[k * 4 + 3] && ((k / W) | 0) < y0 + 8) { soma += k % W; n++; }
    // A base DESENHADA (para o pufe): o ponto mais baixo da peça é a frente do círculo de baixo; o centro dele fica
    // meio pufe (0,75 casa em u e em v) para trás. A caixa pedida à ferramenta não serve: ela o desenhou deslocado.
    let y1 = 0; for (let k = 0; k < W * W; k++) if (movel[k * 4 + 3]) y1 = Math.max(y1, (k / W) | 0);
    let sx = 0, nb = 0; for (let x = 0; x < W; x++) for (let y = y1 - 2; y <= y1; y++) if (movel[(y * W + x) * 4 + 3]) { sx += x; nb++; }
    const [cu0, cv0] = [(m.pe[0] + m.pe[1]) / 2, (m.pe[2] + m.pe[3]) / 2];
    const [ax, ay] = ponto(cu0, cv0), [bx, by] = ponto(cu0 + 0.75, cv0 + 0.75);
    const base = [sx / Math.max(1, nb) - (bx - ax), y1 - (by - ay)];
    // O pé de cada coluna: o pixel mais baixo da peça naquela coluna. É onde ela encosta no chão.
    const peColuna = new Int16Array(W).fill(-1);
    for (let k = 0; k < W * W; k++) if (movel[k * 4 + 3]) peColuna[k % W] = Math.max(peColuna[k % W], (k / W) | 0);
    pecas[m.id] = { ...m, movel, sombra, topo: y0, centroX: (x0 + x1) / 2, centroTopo: soma / Math.max(1, n), base, peColuna };
  }
  // ============================== OS MÓVEIS SOLTOS (14/10/2026) ==============================
  // Pedido dele: "quero dar um layout inicial, mas quero permitir o usuário customizar o quarto como achar melhor". Todo
  // móvel se arrasta e gira (4 posições). Cada um tem as 4 vistas do MESMO móvel (girar.mjs), e o TAMANHO NO CHÃO sai do
  // próprio desenho (a cama pedida numa área saiu uma casa menor, e o coelho deitava longe dela): da quina da frente (o
  // ponto mais baixo) até a ponta da direita é o comprimento em u, até a da esquerda, em v (27 px por casa).
  // O layout inicial é o da PINTURA: enquanto um móvel pintado no quarto está no lugar e na posição de origem, é a
  // pintura dele que aparece (com a luz e a sombra de lá); mexido, entra a vista solta, com a intensidade da luz do lugar.
  const KX = (CANTOS.direita[0] - CANTOS.fundo[0]) / N;
  const VAZIA = new Uint8ClampedArray(W * W * 4);
  // O OBJETO EM CIMA DE MÓVEL ALTO SAÍA CORTADO (relato dele, 06/11/2026: "o livro em cima do armário cortou"): a vista
  // de um móvel começa no canto (0, 0) do quadro dela, e o guarda-roupa enche os 113 px da imagem; o livro posto no tampo
  // passava da linha 0 e o que ficava acima dela não era desenhado (a caneca no fundo do tampo sumia inteira). O móvel que
  // recebe objetos começa MAIS ABAIXO E À DIREITA no quadro (a margem): tudo o que se mede nele (a frente, o pé de cada
  // coluna, a caixa, a tela) sai do próprio quadro, e a posição na cena não muda.
  // (só os móveis com tampo; a TV e o fliperama não, porque as telas deles foram medidas na imagem: salao/moveis/telas.json)
  const MARGEM_DO_TAMPO = { ilha: [40, 72], 'mesa-jogo': [40, 72], mesa: [40, 72], abajur: [40, 72], 'guarda-roupa': [40, 72], balcao: [40, 72], mesinha: [40, 72], estante: [40, 72] };
  function pecaDeImagem(img, id, margem = MARGEM_DO_TAMPO[tipoDe(id)] ?? [0, 0]) {
    const movel = dadosPequenos(img, W, W, margem[0], margem[1]);
    // SÓ AS LINHAS ONDE A PEÇA EXISTE (desempenho, 16/10/2026: no salão, de 1024 × 1024, cada passada pela imagem inteira
    // custava ~15 ms, e são umas oito por vista, em ~100 vistas). Fora delas a imagem é transparente: o resultado é o mesmo.
    let ly0 = 0, ly1 = Math.min(W, (img.height || W) + margem[1]) - 1; // (abaixo da altura da imagem, tudo é vazio)
    const linhaVazia = (y) => { for (let k = y * W * 4 + 3, f = (y + 1) * W * 4; k < f; k += 4) if (movel[k]) return false; return true; };
    while (ly0 < W && linhaVazia(ly0)) ly0++;
    while (ly1 > ly0 && linhaVazia(ly1)) ly1--;
    const K0 = ly0 * W, K1 = Math.min(W, ly1 + 1) * W;
    // A vista veio com a sombra pintada embaixo (cinza ou marrom chapado): tira-se a cor mais comum das últimas linhas.
    // Todas usam a sombra de contato da página, no formato do pé do móvel.
    let fundo = 0; for (let k = K0; k < K1; k++) if (movel[k * 4 + 3] > 127) fundo = Math.max(fundo, (k / W) | 0);
    const conta = {};
    for (let y = fundo - 5; y <= fundo; y++) for (let x = 0; x < W; x++) { const k = (y * W + x) * 4; if (movel[k + 3] > 127) { const cor = movel[k] + ',' + movel[k + 1] + ',' + movel[k + 2]; conta[cor] = (conta[cor] || 0) + 1; } }
    const [sombraCor, vezes] = Object.entries(conta).sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    // Só é sombra a cor que mora no PÉ da imagem: a madeira da mesa e da cama e o contorno preto também são as mais
    // comuns nas últimas linhas, mas aparecem no móvel inteiro (tirá-las deixava a mesa transparente, 14/10/2026).
    const [sr, sg, sb] = sombraCor.split(',').map(Number), parecida = (k) => Math.abs(movel[k * 4] - sr) + Math.abs(movel[k * 4 + 1] - sg) + Math.abs(movel[k * 4 + 2] - sb) < 18;
    let emCima = 0; for (let k = K0; k < Math.max(K0, (fundo - 25) * W); k++) if (movel[k * 4 + 3] > 127 && parecida(k)) emCima++;
    // (NÃO NOS OBJETOS DE CIMA, auditoria de 06/11/2026: eles vêm sem sombra, e a regra levava a cor mais comum do pé, que
    // é o corpo deles — a caneca de costas perdia o corpo inteiro e virava um contorno vazio, com o móvel aparecendo por
    // dentro; o refrigerante, os livros e a pipoca perdiam o fundo)
    // (NEM NO SOFÁ NOVO, 09/11/2026, relato dele: "a base do sofá ficou verde por causa do tapete": ele veio sem sombra, e a
    // cor mais comum do pé era a madeira dos pés, que saía; o tapete aparecia pelo buraco)
    // (NEM NA CAMINHA DO GATO, 09/11/2026: veio sem sombra, e de costas a cor mais comum do pé é a da borda da frente, que
    // saía e deixava a caminha vazada, com o chão aparecendo)
    const semSombraPintada = OBJETOS_DE_CIMA[id] || (SOFA_NOVO && tipoDe(id).startsWith('sofa')) || tipoDe(id) === 'caminha-gato';
    if (vezes > 12 && emCima <= vezes * 0.1 && !semSombraPintada) {
      for (let k = K0; k < K1; k++) if (parecida(k)) movel[k * 4 + 3] = 0;
      // O QUE SOBRA DA SOMBRA, SOLTO (relato dele, 17/10/2026: "a poltrona está com uma mancha na base, parece um pixel
      // perdido"): o pixel da sombra num tom um pouco diferente não sai pela cor, e fica sozinho embaixo do móvel. Pedaço de
      // até 3 pixels, sem vizinho do móvel, sai.
      const visto = new Uint8Array(W * W);
      for (let k = K0; k < K1; k++) {
        if (visto[k] || movel[k * 4 + 3] < 128) continue;
        const grupo = [k]; visto[k] = 1;
        for (let i = 0; i < grupo.length; i++) {
          const q = grupo[i], x = q % W;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const v = q + dy * W + dx; if ((!dx && !dy) || x + dx < 0 || x + dx >= W || v < K0 || v >= K1 || visto[v] || movel[v * 4 + 3] < 128) continue;
            visto[v] = 1; grupo.push(v);
          }
        }
        if (grupo.length <= 3) for (const q of grupo) movel[q * 4 + 3] = 0;
      }
    }
    // A TELA TRANSPARENTE (ele recortou as telas da TV, 15/10/2026): o buraco FECHADO dentro do móvel (o transparente que
    // não se alcança pela borda da imagem) é a tela. Ele vira pixel do móvel, escuro, e a tela por código pinta por cima.
    let buraco = null;
    if (id === 'tv' || id === 'fliperama') {
      const fora = new Uint8Array(W * W), fila = [];
      for (let i = 0; i < W; i++) for (const k of [i, (W - 1) * W + i, i * W, i * W + W - 1]) if (movel[k * 4 + 3] < 128 && !fora[k]) { fora[k] = 1; fila.push(k); }
      for (let i = 0; i < fila.length; i++) { const k = fila[i], x = k % W; for (const v of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (v >= 0 && v < W * W && !fora[v] && movel[v * 4 + 3] < 128) { fora[v] = 1; fila.push(v); } }
      const ks = [];
      for (let k = K0; k < K1; k++) if (movel[k * 4 + 3] < 128 && !fora[k]) ks.push(k);
      if (ks.length >= 30) { buraco = ks; for (const k of ks) { movel[k * 4] = 22; movel[k * 4 + 1] = 20; movel[k * 4 + 2] = 30; movel[k * 4 + 3] = 255; } }
    }
    let x0 = W, x1 = 0, y0 = W, y1 = 0;
    for (let k = K0; k < K1; k++) { if (movel[k * 4 + 3] < 128) { movel[k * 4 + 3] = 0; continue; } const x = k % W, y = (k / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    let sx = 0, nb = 0; for (let x = 0; x < W; x++) for (let y = y1 - 2; y <= y1; y++) if (movel[(y * W + x) * 4 + 3]) { sx += x; nb++; }
    sx /= Math.max(1, nb);
    const peColuna = new Int16Array(W).fill(-1);
    for (let k = K0; k < K1; k++) if (movel[k * 4 + 3]) peColuna[k % W] = Math.max(peColuna[k % W], (k / W) | 0);
    let soma = 0, n = 0;
    for (let k = K0; k < K1; k++) if (movel[k * 4 + 3] && ((k / W) | 0) < y0 + 8) { soma += k % W; n++; }
    // Da quina da frente (u1, v1): a ponta da DIREITA é (u0, v1), então a distância até ela é o comprimento em u; a da
    // esquerda é (u1, v0), o comprimento em v (x cresce com v e diminui com u).
    // AS PLANTAS OCUPAM O VASO, não as folhas (relato dele, 16/10/2026: "estou tentando colocar a planta em um espaço que
    // ela cabe, mas fica dando como impossível"): medidas pelas folhas, a monstera dava 2 × 2 casas, com o vaso de uma.
    // A largura vem das últimas 12 linhas (o pé do vaso); as folhas passam por cima dos vizinhos, como planta de verdade.
    let mx0 = x0, mx1 = x1;
    // (o ventilador também: a grade redonda no alto é mais larga que a base, e é a base que pisa no chão)
    if (id === 'planta-alta' || id === 'planta-baixa' || tipoDe(id) === 'ventilador') { mx0 = W; mx1 = 0; for (let y = y1 - 11; y <= y1; y++) for (let x = 0; x < W; x++) if (y >= 0 && movel[(y * W + x) * 4 + 3]) { mx0 = Math.min(mx0, x); mx1 = Math.max(mx1, x); } }
    const mede = [Math.max(0.6, (mx1 + 1 - sx) / KX), Math.max(0.6, (sx - mx0) / KX)];
    // O MEIO DA BASE (para a cadeira, que é uma roda no chão): a largura das últimas 12 linhas é o pé de rodinhas; o meio
    // dele fica um quarto dessa largura acima do ponto mais baixo (a projeção 2:1 de um círculo).
    let bx0 = W, bx1 = 0;
    for (let y = y1 - 11; y <= y1; y++) for (let x = 0; x < W; x++) if (y >= 0 && movel[(y * W + x) * 4 + 3]) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); }
    const meioDaBase = [(bx0 + bx1 + 1) / 2, y1 - (bx1 - bx0 + 1) / 4];
    return { id, movel, buraco, sombra: VAZIA, topo: y0, peColuna, frente: [sx, y1], mede, centroTopo: soma / Math.max(1, n), meioDaBase, larguraDaBase: Math.max(0, bx1 - bx0 + 1), caixa: [x0, y0, x1 + 1, y1 + 1] };
  }
  const VISTAS = porTipo({});
  for (const id of MOVEIS_GIRADOS) if (im['giro-' + id + '0']) VISTAS[id] = vistasPreguicosas(4, (l) => pecaDeImagem(im['giro-' + id + l], id));
  // O sofá ocupado (salao/sofa-ocupado/): por ocupação ('0', '1' ou os dois, '01'), as 4 vistas com as almofadas afundadas.
  const VISTAS_SOFA = Object.fromEntries(['0', '1', '01'].filter((o) => im['giro-sofa@' + o + '0']).map((o) => [o, vistasPreguicosas(4, (l) => pecaDeImagem(im['giro-sofa@' + o + l], 'sofa'))]));
  // AS QUATRO CAMAS (20/10/2026, liberadas): as vistas de cada uma, feitas quando escolhida; a escolhida (CORES.cama) é a
  // VISTAS.cama, e tudo o que mede a cama (o pé, deitar, a forma, a ordem de desenho) lê dali. A 2 é a de fábrica.
  const VISTAS_DAS_CAMAS = VISTAS.cama ? { 'cama-2': VISTAS.cama } : {};
  const camaEscolhida = () => (CAMAS.includes(CORES.cama) && (CORES.cama === 'cama-2' || im['giro-cama@' + CORES.cama + '0']) ? CORES.cama : 'cama-2');
  const vistasDaCama = (nome) => (VISTAS_DAS_CAMAS[nome] ??= vistasPreguicosas(4, (l) => pecaDeImagem(im['giro-cama@' + nome + l], 'cama')));
  if (VISTAS.cama) VISTAS.cama = vistasDaCama(camaEscolhida());
  // ============================== OS OBJETOS DE CIMA (15/10/2026) ==============================
  // Decisão dele: "o móvel deve ser uma coisa, os elementos outra". O que vai no tampo é peça à parte: mora num móvel,
  // numa posição relativa ao tampo dele (s, t de 0 a 1, no sentido do móvel), e tem a sua posição (lado). A peça do móvel
  // SAI COM OS OBJETOS dentro (comObjetos): arrastar, jogar, girar, a luz e a profundidade do móvel valem para eles.
  const OBJ_VISTAS = {};
  // O TAMANHO: eles foram gerados 2,5 vezes maiores que de verdade (o copo de suco quase do tamanho da banqueta), e de
  // 15/10 a 17/10/2026 eram mostrados pela metade. DESDE 17/10/2026, NO TAMANHO INTEIRO (decisão dele, depois de ver: "pode deixar desse tamanho"). Pela metade, o
  // vizinho mais próximo pulava um pixel a cada dois e quebrava o contorno: os itens viravam "poluição". Inteiros, ficam
  // nítidos e grandes demais para os móveis; o conserto de verdade é gerá-los no tamanho final (dívida de arte, CLAUDE.md).
  const ESCALA_DOS_OBJETOS = 1;
  const reduzir = (img) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * ESCALA_DOS_OBJETOS)); c.height = Math.max(1, Math.round(img.height * ESCALA_DOS_OBJETOS)); const g2 = c.getContext('2d'); g2.imageSmoothingEnabled = false; g2.drawImage(img, 0, 0, c.width, c.height); return c; };
  for (const id of Object.keys(OBJETOS_DE_CIMA)) OBJ_VISTAS[id] = vistasPreguicosas(4, (l) => pecaDeImagem(reduzir(im['obj-' + id + l]), id));
  // A altura do tampo de cada móvel que recebe objetos (px acima do chão) e a margem da borda (para nada cair).
  // (o criado-mudo era 50, e a caneca flutuava na altura da cúpula: a "mancha" no abajur, relato de 15/10/2026)
  const TOPOS = porTipo({ ilha: 42, 'mesa-jogo': 34, mesa: 44, abajur: 35, 'guarda-roupa': 76, balcao: 54, mesinha: 22, tv: 30, estante: 88 });
  // A TELA DO COMPUTADOR (pedido dele, 14/10/2026: "o monitor fica desligado; seria legal ele ter variações, como a
  // janela"). A mesa veio com a tela lisa, de um cinza só (estado.mjs, "teclado"); a tela é a maior região ligada dessa
  // cor no alto do desenho, e o CONTEÚDO é desenhado por código, coluna a coluna (a tela é um paralelogramo inclinado):
  // em cada coluna, de cima a baixo da tela, s vai de 0 a 1 na largura e t na altura. Ela brilha sozinha (não escurece
  // de noite) e, de noite, clareia um pouco o que está em volta. Só as vistas de frente têm tela; nas de costas, o
  // monitor mostra a traseira.
  function telaDaVista(peca, recolher = 0) {
    const m = peca.movel, ate = peca.caixa[1] + Math.round((peca.caixa[3] - peca.caixa[1]) * 0.5);
    const conta = new Map();
    for (let y = peca.caixa[1]; y < ate; y++) for (let x = peca.caixa[0]; x < peca.caixa[2]; x++) {
      const k = (y * W + x) * 4; if (!m[k + 3]) continue;
      const r = m[k], g2 = m[k + 1], b = m[k + 2];
      if (Math.max(r, g2, b) - Math.min(r, g2, b) >= 25 || r + g2 + b <= 120) continue;
      const chave = r + ',' + g2 + ',' + b; conta.set(chave, (conta.get(chave) ?? 0) + 1);
    }
    const cor = [...conta.entries()].sort((a, b) => b[1] - a[1])[0]?.[0].split(',').map(Number);
    if (!cor) return null;
    const perto = (k) => m[k * 4 + 3] && Math.abs(m[k * 4] - cor[0]) + Math.abs(m[k * 4 + 1] - cor[1]) + Math.abs(m[k * 4 + 2] - cor[2]) < 14;
    // a maior região ligada
    const visto = new Uint8Array(W * W); let maior = [];
    for (let y = peca.caixa[1]; y < ate; y++) for (let x = peca.caixa[0]; x < peca.caixa[2]; x++) {
      const k0 = y * W + x; if (visto[k0] || !perto(k0)) continue;
      const fila = [k0]; visto[k0] = 1;
      for (let i = 0; i < fila.length; i++) { const k = fila[i]; for (const v of [k - 1, k + 1, k - W, k + W]) if (v >= 0 && v < W * W && !visto[v] && perto(v)) { visto[v] = 1; fila.push(v); } }
      if (fila.length > maior.length) maior = fila;
    }
    if (maior.length < 60) return null;
    // a tela é convexa: em cada coluna, de cima a baixo dela
    let col = new Map();
    for (const k of maior) { const x = k % W, y = (k / W) | 0, c = col.get(x); if (!c) col.set(x, [y, y]); else { c[0] = Math.min(c[0], y); c[1] = Math.max(c[1], y); } }
    // A MOLDURA (o esboço dele, 15/10/2026): a imagem fica RECOLHIDA 3 px dentro do painel, por igual em volta; o painel
    // escuro que sobra é a moldura. (Por dentro do painel, o que o suporte risca entra junto: preenche-se cada coluna.)
    if (recolher) {
      const dentro = new Uint8Array(W * W);
      for (const [x, [ya, yb]] of col) for (let y = ya; y <= yb; y++) dentro[y * W + x] = 1;
      for (let volta = 0; volta < recolher; volta++) {
        const tira = [];
        for (const [x, [ya, yb]] of col) for (let y = ya; y <= yb; y++) { const k = y * W + x; if (dentro[k] && (!dentro[k - 1] || !dentro[k + 1] || !dentro[k - W] || !dentro[k + W])) tira.push(k); }
        for (const k of tira) dentro[k] = 0;
      }
      const novo = new Map();
      for (const [x, [ya, yb]] of col) for (let y = ya; y <= yb; y++) if (dentro[y * W + x]) { const c = novo.get(x); if (!c) novo.set(x, [y, y]); else { c[0] = Math.min(c[0], y); c[1] = Math.max(c[1], y); } }
      if (novo.size > 4) col = novo;
    }
    const xs = [...col.keys()].sort((a, b) => a - b), x0 = xs[0], x1 = xs[xs.length - 1];
    // As bordas de cima e de baixo são RETAS com a mesma inclinação (a tela é um paralelogramo): medidas pela coluna
    // de cada uma, sem o que tapa a tela (o suporte da TV encurtava as colunas de baixo, e a imagem encolhia ali:
    // relato de 15/10/2026, "a TV está com a imagem distorcida"). A inclinação é a mediana entre colunas afastadas; o
    // alto e o pé, a mediana e o máximo de cada borda.
    const med = (v) => { const o = [...v].sort((a, b) => a - b); return o[Math.floor(o.length / 2)] ?? 0; };
    const meio = Math.max(1, Math.floor(xs.length / 2)), incl = [];
    for (let i = 0; i + meio < xs.length; i++) incl.push((col.get(xs[i + meio])[0] - col.get(xs[i])[0]) / (xs[i + meio] - xs[i]));
    const k = med(incl), alto = med(xs.map((x) => col.get(x)[0] - k * x)), pe = Math.max(...xs.map((x) => col.get(x)[1] - k * x));
    const pts = [];
    // A IMAGEM SÓ NO PAINEL (relato de 15/10/2026, com o esboço dele): os pixels são os do próprio painel escuro (de cima a
    // baixo dele em cada coluna, com o que o suporte risca por dentro), e a moldura fica à vista em volta. A reta só decide
    // ONDE na imagem cai cada pixel (t), para ela não entortar onde o suporte encurta a coluna.
    for (const x of xs) { const [ya, yb] = col.get(x), ta = alto + k * x, tb = pe + k * x; for (let y = ya; y <= yb; y++) { const k4 = (y * W + x) * 4; if (m[k4 + 3]) pts.push([x, y, (x - x0) / Math.max(1, x1 - x0), Math.min(1, Math.max(0, (y - ta) / Math.max(1, tb - ta)))]); } }
    return pts;
  }
  const TELAS = VISTAS.mesa ? VISTAS.mesa.map((p, l) => (l === 0 || l === 3 ? telaDaVista(p) : null)) : [];
  // NO SALÃO, A TV E O FLIPERAMA (15/10/2026): as mesmas telas por código, achadas do mesmo jeito (a maior região lisa e
  // apagada no alto do desenho). A TV à toa passa um desenho calmo e, com alguém transmitindo, mostra o AO VIVO (o selo
  // piscando e uma transmissão genérica: a imagem de verdade não vem para cá, decisão dele de 13/10/2026); o fliperama
  // fica sempre ligado no joguinho, como os de verdade.
  const TELAS_DO_MOVEL = { mesa: TELAS };
  // A TELA MEDIDA (salao/moveis/telas.json, 15/10/2026): procurar a tela pela cor falhava nos dois (o vidro do fliperama
  // tem vários tons, e o suporte da TV tem a cor do painel: relatos dele). Os quatro cantos de cada tela foram medidos uma
  // vez; aqui só se enche o quadrilátero, com o recuo de cada um (a moldura da TV fica à vista).
  // E SÓ ONDE É PAINEL (relato de 15/10/2026: "nos cantos está transbordando"): a reta passava da moldura nas pontas.
  // O painel é o maior pedaço da cor dele (a TV) ou do cinza do vidro (o fliperama) dentro do quadrilátero, cheio coluna a
  // coluna (o suporte riscado por dentro entra), e recolhido para a moldura ficar à vista.
  function painelDe(peca, q, P) {
    const m = peca.movel, ok = new Uint8Array(W * W);
    const eh = (k) => { const r = m[k * 4], g2 = m[k * 4 + 1], b = m[k * 4 + 2]; if (!m[k * 4 + 3]) return false;
      if (P.cor) return Math.abs(r - P.cor[0]) + Math.abs(g2 - P.cor[1]) + Math.abs(b - P.cor[2]) < P.tol;
      const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), l = (r + g2 + b) / 3; return mx - mn < 32 && l > 35 && l < 150; };
    const ys = [q.topo + q.k * q.x0, q.topo + q.k * q.x1, q.pe + q.k * q.x0, q.pe + q.k * q.x1], y0 = Math.floor(Math.min(...ys)) - 2, y1 = Math.ceil(Math.max(...ys)) + 2;
    for (let y = Math.max(0, y0); y <= Math.min(W - 1, y1); y++) for (let x = q.x0; x <= q.x1; x++) if (eh(y * W + x)) ok[y * W + x] = 1;
    // o maior pedaço ligado
    const visto = new Uint8Array(W * W); let maior = [];
    for (let y = Math.max(0, y0); y <= Math.min(W - 1, y1); y++) for (let x = q.x0; x <= q.x1; x++) {
      const k0 = y * W + x; if (!ok[k0] || visto[k0]) continue;
      const fila = [k0]; visto[k0] = 1;
      for (let i = 0; i < fila.length; i++) { const k = fila[i]; for (const v of [k - 1, k + 1, k - W, k + W]) if (ok[v] && !visto[v]) { visto[v] = 1; fila.push(v); } }
      if (fila.length > maior.length) maior = fila;
    }
    const dentro = new Uint8Array(W * W), col = new Map();
    for (const k of maior) { const x = k % W, y = (k / W) | 0, c = col.get(x); if (!c) col.set(x, [y, y]); else { c[0] = Math.min(c[0], y); c[1] = Math.max(c[1], y); } }
    for (const [x, [a, b]] of col) for (let y = a; y <= b; y++) dentro[y * W + x] = 1;
    for (let volta = 0; volta < (P.recolher ?? 0); volta++) {
      const tira = [];
      for (const [x, [a, b]] of col) for (let y = a; y <= b; y++) { const k = y * W + x; if (dentro[k] && (!dentro[k - 1] || !dentro[k + 1] || !dentro[k - W] || !dentro[k + W])) tira.push(k); }
      for (const k of tira) dentro[k] = 0;
    }
    return dentro;
  }
  function telaMedida(peca, q, recuo, P) {
    const [re, rd, rc, rb] = recuo, x0 = q.x0 + re, x1 = q.x1 - rd, pts = [], dentro = P ? painelDe(peca, q, P) : null;
    for (let x = x0; x <= x1; x++) {
      const ta = q.topo + q.k * x + rc, tb = q.pe + q.k * x - rb;
      // o painel só manda nas pontas (onde a reta passava da moldura); no meio, a reta: o desenho do painel tem um dente
      // em cima, que mordia a imagem
      const ponta = x < x0 + 6 || x > x1 - 6;
      for (let y = Math.ceil(ta); y <= Math.floor(tb); y++) if (peca.movel[(y * W + x) * 4 + 3] && (!dentro || !ponta || dentro[y * W + x])) pts.push([x, y, (x - x0) / Math.max(1, x1 - x0), Math.min(1, Math.max(0, (y - ta) / Math.max(1, tb - ta)))]);
    }
    return pts;
  }
  // a tela pela máscara magenta dele: os pixels são os da máscara; s e t pelas retas medidas (para a imagem não entortar
  // onde a máscara faz curva), ou pelo alto e pé de cada coluna da máscara quando não há medida
  function telaDaMascara(img, q) {
    const c = document.createElement('canvas'); c.width = W; c.height = W; const gc = c.getContext('2d'); gc.drawImage(img, 0, 0);
    const m = gc.getImageData(0, 0, W, W).data, ks = [];
    for (let k = 0; k < W * W; k++) if (m[k * 4 + 3] > 127 && m[k * 4] > 200 && m[k * 4 + 2] > 200 && m[k * 4 + 1] < 80) ks.push(k);
    return telaDosPixels(ks, q);
  }
  // os pixels da tela (da máscara ou do buraco) → os pontos com s e t
  function telaDosPixels(ks, q) {
    const col = new Map(), eh = new Uint8Array(W * W);
    for (const k of ks) { eh[k] = 1; const x = k % W, y = (k / W) | 0, cc = col.get(x); if (!cc) col.set(x, [y, y]); else { cc[0] = Math.min(cc[0], y); cc[1] = Math.max(cc[1], y); } }
    if (!col.size) return null;
    const xs = [...col.keys()].sort((a, b) => a - b), x0 = xs[0], x1 = xs[xs.length - 1], pts = [];
    for (const x of xs) {
      const [ya, yb] = col.get(x), ta = q ? q.topo + q.k * x : ya, tb = q ? q.pe + q.k * x : yb;
      for (let y = ya; y <= yb; y++) if (eh[y * W + x]) pts.push([x, y, (x - x0) / Math.max(1, x1 - x0), Math.min(1, Math.max(0, (y - ta) / Math.max(1, tb - ta)))]);
    }
    return pts;
  }
  for (const id of ['tv', 'fliperama']) if (VISTAS[id]) TELAS_DO_MOVEL[id] = VISTAS[id].map((p, l) => (l === 0 || l === 3 ? im['tela-' + id + l] ? telaDaMascara(im['tela-' + id + l], TELAS_MEDIDAS[id]?.[l]) : p.buraco ? telaDosPixels(p.buraco, null) : (TELAS_MEDIDAS[id]?.[l] ? telaMedida(p, TELAS_MEDIDAS[id][l], TELAS_MEDIDAS[id][l].recuo ?? TELAS_MEDIDAS[id].recuo, TELAS_MEDIDAS[id].painel) : telaDaVista(p, id === 'tv' ? 3 : 0)) : null));
  let AO_VIVO = null; // { rotulo, nome, sub, canal, total }: quem transmite agora (o app manda, já traduzido)
  // OS CANAIS DA TV (pedido dele, 18/10/2026: "canais de esporte, de esports… o botão direito alterna entre canais e por
  // fim desliga"): o desenho, futebol, um tiro tático e uma arena de rotas, todos por código e GENÉRICOS (nada de nome,
  // logo ou mapa de jogo de verdade). Nenhum deles tem o selo vermelho: AO VIVO só existe quando alguém transmite de
  // verdade. null é o automático (a transmissão, havendo; senão o desenho); uma transmissão que começa volta a ele.
  const CANAIS_DA_TV = ['tv', 'futebol', 'tatico', 'arena'];
  // O gênero do jogo transmitido (web/src/generoDoJogo.ts) → o desenho da TV.
  const DESENHO_DO_GENERO = { moba: 'arena', tiro: 'tatico', futebol: 'futebol', corrida: 'corrida', luta: 'luta', aventura: 'aventura', construcao: 'construcao', fazenda: 'fazenda', estrategia: 'estrategia', cartas: 'cartas', terror: 'terror', plataforma: 'jogo', festa: 'festa', espaco: 'espaco', quebracabeca: 'quebracabeca', esportes: 'esportes', voo: 'voo', turnos: 'turnos', historia: 'historia', ritmo: 'ritmo' };
  let canalDaTv = null;
  // (o GIF da comunidade, havendo, é o primeiro dos canais à toa: ver carregarGif. DE FÁBRICA A TV FICA NO PADRÃO, o pôr do
  // sol; o GIF é um canal que quem arruma o salão ESCOLHE, e a escolha vai com a arrumação, para a turma toda. Decisão dele,
  // 10/11/2026: "quero que o adm possa escolher entre a TV padrão e a TV com GIF da comunidade".)
  const canaisDaTv = () => [...(GIF_DA_COMUNIDADE ? ['comunidade'] : []), ...CANAIS_DA_TV];
  const canalDaTvAgora = () => (canalDaTv === 'ao-vivo' && !AO_VIVO ? 'tv' : canalDaTv === 'comunidade' && !GIF_DA_COMUNIDADE ? 'tv' : canalDaTv ?? (AO_VIVO ? 'ao-vivo' : 'tv'));
  const tipoDaTela = (id) => (telasDesligadas.has(id) ? 'desligada' : id === 'mesa' ? conteudoAgora() : id === 'tv' ? canalDaTvAgora() : 'fliperama');
  const COR_DO_BRILHO = { call: [90, 110, 160], jogo: [120, 170, 210], conversa: [140, 120, 190], tv: [170, 140, 120], 'ao-vivo': [190, 90, 110], fliperama: [160, 110, 210], futebol: [110, 170, 110], tatico: [180, 160, 120], arena: [100, 140, 120] };
  // O CONTEÚDO: "auto" segue o estado (em call, a chamada; à toa, a conversa; ausente, desligada); o botão escolhe.
  const CONTEUDOS = ['auto', 'call', 'conversa', 'jogo', 'desligada'];
  let conteudo = 'auto';
  // OS ESTADOS DO BOTÃO DIREITO (16/10/2026, pedido dele: "com o botão direito alterne o estado do objeto; com o
  // esquerdo, use a função"). O abajur apagado vai com a arrumação; as telas desligadas valem nesta visita.
  let abajurApagado = false;
  // (no salão, o que está desligado vale para a TURMA e vai com a arrumação: a TV, o fliperama e a jukebox, decisão dele
  // de 18/10/2026; quem não arruma o salão não liga nem desliga)
  const telasDesligadas = new Set();
  const DESLIGAVEIS_DO_SALAO = ['tv', 'fliperama', 'jukebox'];
  // O FOGÃO (relato dele, 17/10/2026: "o fogão não desliga?"): as bocas ficavam acesas a noite inteira, sem ninguém
  // cozinhando. Agora começa apagado, e o botão direito acende e apaga, nesta visita, como as telas.
  let fogaoAceso = false;
  const conteudoAgora = () => (conteudo !== 'auto' ? conteudo : estado === 'call' ? 'call' : estado === 'ausente' ? 'desligada' : 'conversa');
  const misturar = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  // A cor de um ponto (s, t) da tela, no instante "q" (quartos de segundo). Pixel art: blocos chapados, poucas cores.
  function corDaTela(s, t, q, tipo) {
    if (tipo === 'comunidade') {
      const G = GIF_DA_COMUNIDADE; if (!G) return null;
      const px = G.quadros[gifAgora].px, i = (Math.min(GIF_H - 1, Math.floor(t * GIF_H)) * GIF_W + Math.min(GIF_W - 1, Math.floor(s * GIF_W))) * 4;
      return [px[i], px[i + 1], px[i + 2]];
    }
    if (tipo === 'call') {
      // A chamada: quatro quadros com as pessoas (a cabeça redonda), a borda verde em quem fala, e a barra embaixo.
      if (t > 0.86) return s > 0.44 && s < 0.56 ? [214, 72, 72] : [28, 30, 44];
      const i = s < 0.5 ? 0 : 1, j = t < 0.43 ? 0 : 1, quem = i + j * 2, fala = Math.floor(q / 6) % 4;
      const ls = (s - i * 0.5) / 0.5, lt = (t - j * 0.43) / 0.43;
      if (ls < 0.06 || ls > 0.94 || lt < 0.07 || lt > 0.93) return quem === fala ? [96, 210, 120] : [28, 30, 44];
      const CORES = [[236, 170, 178], [160, 214, 196], [240, 214, 140], [190, 170, 230]];
      const dx = (ls - 0.5) * 1.6, dy = (lt - 0.48) * 1.1;
      if (dx * dx + dy * dy < 0.12) return CORES[quem];
      if (lt > 0.78 && Math.abs(ls - 0.5) < 0.34) return misturar(CORES[quem], [40, 44, 62], 0.45); // os ombros
      return [48, 52, 74];
    }
    if (tipo === 'conversa') {
      // A conversa do Syden: a barra dos canais à esquerda e as mensagens subindo devagar.
      if (s < 0.22) return t < 0.18 ? [120, 96, 170] : [40, 36, 56];
      const linha = Math.floor(t * 9 + q / 8) % 9;
      const larg = [0.6, 0.85, 0, 0.45, 0.75, 0, 0.9, 0.5, 0][linha];
      const lt = (t * 9 + q / 8) % 1;
      if (larg && lt > 0.3 && lt < 0.8 && (s - 0.28) / 0.66 < larg && s > 0.28) return linha % 3 === 1 ? [200, 190, 240] : [226, 222, 236];
      if (larg && s > 0.24 && s < 0.27 && lt > 0.2 && lt < 0.9) return [236, 170, 178];
      return [58, 54, 78];
    }
    if (tipo === 'tv') {
      // A TV à toa: um desenho calmo, o fim de tarde com o sol e os morros, a grama balançando.
      const morro = 0.64 + Math.sin(s * 8 + q / 6) * 0.04;
      if (t > morro) return t > 0.84 ? [92, 140, 84] : [122, 178, 98];
      if ((s - 0.72) ** 2 * 2.4 + (t - 0.32) ** 2 < 0.014) return [250, 216, 124];
      return t < 0.3 ? [232, 150, 126] : t < 0.5 ? [240, 184, 140] : [246, 208, 158];
    }
    if (tipo === 'futebol') {
      // O futebol: o placar no canto, o campo listrado com as linhas, dois times de cinco e a bola.
      if (t < 0.16 && s < 0.36) return t > 0.04 && t < 0.12 && ((s > 0.04 && s < 0.15) || (s > 0.21 && s < 0.32)) ? (s < 0.18 ? [120, 170, 236] : [240, 200, 90]) : [24, 28, 40];
      const b = [0.5 + Math.sin(q / 7) * 0.3, 0.58 + Math.sin(q / 5) * 0.18];
      if (Math.abs(s - b[0]) < 0.018 && Math.abs(t - b[1]) < 0.03) return [250, 250, 244];
      for (let i = 0; i < 10; i++) {
        const lado = i < 5 ? 0 : 1, j = i % 5;
        const ps = (lado ? 0.62 : 0.14) + [0, 0.1, 0.1, 0.2, 0.2][j] +Math.sin(q / 6 + i * 1.7) * 0.05 + (b[0] - 0.5) * 0.25;
        const pt = 0.26 + [0.36, 0.16, 0.56, 0.26, 0.46][j] * 1.1 + Math.cos(q / 7 + i) * 0.04;
        if (Math.abs(s - ps) < 0.02 && Math.abs(t - pt) < 0.045) return lado ? [240, 200, 90] : [120, 170, 236];
      }
      if (Math.abs(s - 0.5) < 0.012 || Math.abs(t - 0.2) < 0.016 || Math.abs(t - 0.97) < 0.02) return [226, 236, 220];
      if (Math.abs(Math.hypot((s - 0.5) * 1.4, t - 0.58) - 0.13) < 0.016) return [226, 236, 220];
      if ((s < 0.03 || s > 0.97) && t > 0.46 && t < 0.7) return [236, 236, 236];
      return Math.floor(s * 8) % 2 ? [92, 156, 82] : [104, 170, 92];
    }
    if (tipo === 'tatico') {
      // O tiro tático, em primeira pessoa: o placar dos dois times em cima, um corredor de areia com caixas, a mira no
      // meio, a arma no canto; de vez em quando alguém espia da porta do fundo.
      if (t < 0.13) {
        if (t > 0.03 && t < 0.11 && s > 0.35 && s < 0.45) return [110, 160, 230];
        if (t > 0.03 && t < 0.11 && s > 0.55 && s < 0.65) return [230, 170, 90];
        if (t > 0.05 && t < 0.09 && s > 0.47 && s < 0.53) return [220, 220, 220];
        return [22, 24, 32];
      }
      const cs = Math.abs(s - 0.5), ct = Math.abs(t - 0.52);
      if ((cs < 0.012 && ct > 0.03 && ct < 0.09) || (ct < 0.016 && cs > 0.02 && cs < 0.06)) return [140, 240, 140];
      if (t > 0.7 && s > 0.64 && (s - 0.64) * 0.9 + (t - 0.7) > 0.16) return t - 0.7 + (s - 0.64) * 0.9 < 0.2 ? [120, 122, 132] : [62, 64, 72];
      if (q % 24 < 8 && Math.abs(s - 0.5) < 0.03 && t > 0.45 && t < 0.53) return [86, 70, 62];
      if (s > 0.29 && s < 0.43 && t > 0.54 && t < 0.72) return s < 0.31 || t < 0.57 ? [176, 132, 76] : [146, 106, 58];
      if (t > 0.62) return Math.floor((t - 0.62) * 30) % 3 === 0 ? [184, 158, 110] : [198, 172, 122];
      if (s < 0.24) return [170, 144, 104];
      if (s > 0.78) return [154, 128, 92];
      if (t > 0.4) return s > 0.44 && s < 0.56 ? [58, 48, 42] : [204, 180, 134];
      return t < 0.26 ? [138, 182, 222] : [168, 202, 230];
    }
    if (tipo === 'arena') {
      // A arena de rotas, vista de cima: as duas bases nos cantos, o rio na diagonal, as três rotas, as tropas dos dois
      // lados se encontrando no meio, e a barra de habilidades embaixo.
      if (t > 0.86) {
        const k = (s - 0.25) / 0.125, slot = Math.floor(k);
        if (s > 0.25 && s < 0.75 && k % 1 > 0.18 && t > 0.89 && t < 0.97) return [[110, 170, 230], [150, 220, 160], [230, 190, 110], [220, 130, 200]][slot];
        return [26, 24, 36];
      }
      const u = s, v = t / 0.86;
      if (u < 0.14 && v > 0.8) return [90, 140, 220];
      if (u > 0.86 && v < 0.2) return [220, 110, 100];
      for (let i = 0; i < 3; i++) {
        const pa = 0.16 + ((q / 50 + i * 0.07) % 0.3), pb = 0.84 - ((q / 50 + i * 0.07) % 0.3);
        if (Math.abs(u - pa) < 0.022 && Math.abs(v - (1 - pa)) < 0.035) return [130, 180, 250];
        if (Math.abs(u - pb) < 0.022 && Math.abs(v - (1 - pb)) < 0.035) return [250, 130, 120];
      }
      const h = [0.47 + Math.sin(q / 9) * 0.05, 0.47 - Math.sin(q / 9) * 0.05];
      if (Math.abs(u - h[0]) < 0.05 && Math.abs(v - (h[1] - 0.12)) < 0.02) return u < h[0] + 0.02 ? [110, 220, 110] : [40, 40, 40];
      if (Math.abs(u - h[0]) < 0.026 && Math.abs(v - h[1]) < 0.05) return [250, 230, 160];
      if (Math.abs(u + v - 1) < 0.05 || u < 0.07 || v < 0.08 || u > 0.93 || v > 0.92) return [176, 156, 112];
      if (Math.abs(u - v) < 0.06) return [86, 140, 196];
      return Math.sin(u * 41) * Math.sin(v * 33) > 0.55 ? [46, 88, 54] : [70, 118, 70];
    }
    // OS GÊNEROS QUE FALTAVAM (18/10/2026), para o Ao vivo mostrar o gênero do jogo transmitido (web/src/generoDoJogo.ts).
    // Genéricos, como os canais: nada de jogo de verdade.
    if (tipo === 'corrida') {
      // A corrida, por trás do carro: a pista afunilando, as faixas do meio passando, a grama dos lados.
      if (t < 0.36) return t < 0.2 ? [150, 196, 236] : [176, 210, 238];
      const meia = 0.06 + (t - 0.36) * 0.75; // a meia largura da pista nesta linha
      const d = Math.abs(s - 0.5);
      if (t > 0.72 && t < 0.92 && d < 0.1) return t > 0.86 && (d > 0.06) ? [30, 30, 36] : t < 0.78 ? [250, 220, 120] : [214, 64, 64]; // o carro
      if (d < meia) {
        if (d < 0.012 + (t - 0.36) * 0.02 && Math.floor(1 / (t - 0.3) * 3 - q / 2) % 2 === 0) return [240, 236, 226]; // as faixas
        if (d > meia - 0.025) return Math.floor(t * 30 + q) % 2 ? [220, 70, 60] : [240, 236, 226]; // a zebra
        return [92, 94, 104];
      }
      return Math.floor(1 / (t - 0.3) * 2 - q / 3) % 2 ? [96, 160, 84] : [86, 148, 76];
    }
    if (tipo === 'luta') {
      // A luta: as duas barras de vida em cima, o palco no fim de tarde, dois lutadores frente a frente, um golpe às vezes.
      if (t < 0.14) {
        if (t > 0.04 && t < 0.1 && s > 0.04 && s < 0.44) return s > 0.04 + 0.4 * (0.3 + 0.1 * Math.sin(q / 9)) ? [236, 200, 70] : [200, 60, 60];
        if (t > 0.04 && t < 0.1 && s > 0.56 && s < 0.96) return s < 0.96 - 0.4 * 0.75 ? [200, 60, 60] : [236, 200, 70];
        return [24, 22, 34];
      }
      const golpe = q % 10 < 3 ? 0.06 : 0;
      const corpo = (cx, cor) => Math.abs(s - cx) < 0.05 && t > 0.5 && t < 0.86 ? cor : Math.abs(s - cx) < 0.035 && t > 0.4 && t <= 0.5 ? [240, 204, 170] : null;
      const a = corpo(0.38, [70, 110, 210]) || corpo(0.64, [210, 80, 70]);
      if (a) return a;
      if (t > 0.58 && t < 0.63 && s > 0.42 && s < 0.48 + golpe) return [240, 204, 170]; // o soco
      if (t > 0.86) return [120, 84, 70];
      return t < 0.5 ? [240, 160, 120] : [210, 132, 120];
    }
    if (tipo === 'aventura') {
      // A aventura: o herói com a espada diante de um monstro grande (com a vida dele em cima), os corações no canto.
      if (t < 0.12 && s < 0.3) return Math.floor(s * 20) % 2 === 0 && s > 0.03 ? [228, 70, 90] : [24, 22, 34];
      if (t > 0.18 && t < 0.22 && s > 0.55 && s < 0.85) return s < 0.55 + 0.3 * 0.6 ? [180, 60, 200] : [50, 40, 60];
      const m = Math.hypot((s - 0.7) / 0.14, (t - 0.5 - Math.sin(q / 5) * 0.02) / 0.22);
      if (m < 1) return m > 0.7 ? [110, 60, 140] : (Math.abs(s - 0.66) < 0.02 || Math.abs(s - 0.74) < 0.02) && Math.abs(t - 0.44) < 0.04 ? [250, 230, 120] : [150, 90, 180];
      if (Math.abs(s - 0.3) < 0.035 && t > 0.56 && t < 0.78) return t < 0.62 ? [240, 204, 170] : [60, 120, 90];
      if (s > 0.33 && s < 0.36 && t > 0.44 + (q % 8 < 2 ? 0.06 : 0) && t < 0.66) return [220, 226, 236]; // a espada
      if (t > 0.78) return [86, 70, 64];
      return Math.sin(s * 30) * Math.sin(t * 20) > 0.7 ? [56, 72, 66] : [64, 84, 74];
    }
    if (tipo === 'construcao') {
      // A construção com blocos: o céu, o terreno em degraus (grama e terra), uma árvore, e a barra de blocos embaixo.
      if (t > 0.86) { const k = (s - 0.2) / 0.1; return s > 0.2 && s < 0.8 && k % 1 > 0.12 && t > 0.89 && t < 0.97 ? [[120, 170, 90], [140, 100, 70], [150, 150, 156], [200, 180, 120], [90, 70, 50], [110, 190, 230]][Math.floor(k)] : [40, 40, 46]; }
      const col = Math.floor(s * 12), chao = 0.5 + [0, 0, 0.08, 0.08, 0.08, 0, -0.08, -0.08, 0, 0, 0.08, 0.08][col];
      if (col === 3 && t > chao - 0.24 && t < chao) return [110, 80, 54];
      if (col >= 2 && col <= 4 && t > chao - 0.4 && t < chao - 0.22) return [70, 140, 70];
      if (t > chao) return t < chao + 0.06 ? [110, 180, 80] : Math.floor(t * 12) % 3 === 2 && col % 3 === 1 ? [150, 150, 156] : [140, 100, 70];
      if (t > 0.12 && t < 0.18 && ((s + q / 80) % 1) > 0.3 && ((s + q / 80) % 1) < 0.5) return [246, 246, 250];
      return [130, 190, 236];
    }
    if (tipo === 'fazenda') {
      // A fazenda, de cima: os canteiros em fileiras com as mudas crescendo, a cerca, e a pessoa regando.
      if (t < 0.1 || t > 0.92 || s < 0.04 || s > 0.96) return Math.floor(s * 25) % 2 ? [176, 136, 90] : [150, 110, 70];
      const quem = [0.2 + ((q / 60) % 0.6), 0.5];
      if (Math.abs(s - quem[0]) < 0.03 && Math.abs(t - quem[1]) < 0.06) return t < quem[1] - 0.02 ? [240, 204, 170] : [220, 120, 90];
      const fil = Math.floor((t - 0.14) / 0.2), dentro = ((t - 0.14) / 0.2) % 1;
      if (fil >= 0 && fil < 4 && dentro > 0.15 && dentro < 0.75 && s > 0.1 && s < 0.9) {
        const muda = ((s - 0.1) / 0.1) % 1;
        if (muda > 0.35 && muda < 0.65 && dentro > 0.3 && dentro < 0.6) return fil === 1 ? [240, 140, 60] : [96, 176, 80];
        return [120, 84, 60];
      }
      return [126, 176, 90];
    }
    if (tipo === 'estrategia') {
      // A estratégia, de cima: os recursos em cima, o rio, as duas bases com as construções, as tropas marchando, o minimapa.
      if (t < 0.1) return t > 0.03 && t < 0.08 && ((s > 0.05 && s < 0.1) || (s > 0.3 && s < 0.35) || (s > 0.55 && s < 0.6)) ? [[240, 200, 80], [150, 110, 70], [170, 170, 180]][Math.floor(s / 0.25)] : [30, 28, 36];
      if (s > 0.76 && t > 0.72) return s > 0.78 && t > 0.75 ? (Math.abs(s - 0.88) < 0.02 && Math.abs(t - 0.86) < 0.03 ? [250, 250, 250] : [70, 110, 70]) : [20, 18, 26];
      const casa = (cx, cy, cor) => Math.abs(s - cx) < 0.045 && Math.abs(t - cy) < 0.06 ? (t < cy - 0.02 ? misturar(cor, [255, 255, 255], 0.25) : cor) : null;
      const c = casa(0.14, 0.3, [80, 120, 200]) || casa(0.26, 0.5, [80, 120, 200]) || casa(0.62, 0.26, [200, 90, 80]) || casa(0.6, 0.5, [200, 90, 80]);
      if (c) return c;
      for (let i = 0; i < 4; i++) { const ux = 0.3 + ((q / 40 + i * 0.05) % 0.24), uy = 0.62 + i * 0.03; if (Math.abs(s - ux) < 0.014 && Math.abs(t - uy) < 0.02) return [120, 160, 240]; }
      if (Math.abs(s - 0.45 - Math.sin(t * 9) * 0.04) < 0.03) return [80, 140, 200];
      return Math.sin(s * 37) * Math.sin(t * 29) > 0.6 ? [92, 134, 74] : [110, 150, 84];
    }
    if (tipo === 'cartas') {
      // As cartas, na mesa: as costas das cartas de quem joga contra em cima, duas na mesa, a mão embaixo (uma sobe).
      const carta = (cx, cy, frente, sobe = 0) => {
        if (Math.abs(s - cx) > 0.065 || Math.abs(t - cy + sobe) > 0.13) return null;
        if (!frente) return Math.abs(s - cx) > 0.05 || Math.abs(t - cy) > 0.11 ? [240, 236, 226] : [120, 70, 150];
        const naipe = Math.abs(s - cx) < 0.02 && Math.abs(t - cy + sobe) < 0.04;
        return naipe ? (Math.floor(cx * 10) % 2 ? [210, 60, 70] : [40, 40, 50]) : [246, 242, 232];
      };
      for (const cx of [0.32, 0.43, 0.54, 0.65]) { const c = carta(cx, 0.16, false); if (c) return c; }
      for (const cx of [0.42, 0.58]) { const c = carta(cx, 0.48, true); if (c) return c; }
      for (const [i, cx] of [0.26, 0.38, 0.5, 0.62, 0.74].entries()) { const c = carta(cx, 0.84, true, i === Math.floor((q % 20) / 4) ? 0.06 : 0); if (c) return c; }
      return Math.floor((s + t) * 18) % 7 === 0 ? [44, 104, 70] : [50, 116, 78];
    }
    if (tipo === 'terror') {
      // O terror: um corredor escuro, a lanterna balançando, e de vez em quando dois olhos no fundo.
      const lx = 0.5 + Math.sin(q / 7) * 0.12, ly = 0.55 + Math.sin(q / 5) * 0.04, luz = Math.hypot((s - lx) * 1.3, t - ly);
      if (q % 30 < 6 && Math.abs(t - 0.42) < 0.025 && (Math.abs(s - 0.47) < 0.015 || Math.abs(s - 0.53) < 0.015)) return [240, 236, 200];
      const fundo = Math.abs(s - 0.5) < 0.12 && t > 0.3 && t < 0.62 ? [8, 8, 12] : t > 0.62 ? [30, 26, 24] : [22, 22, 30];
      return luz < 0.22 ? misturar(fundo, [200, 186, 130], 0.55 * (1 - luz / 0.22)) : fundo;
    }
    if (tipo === 'festa') {
      // A festa: a pista de obstáculos em listras de cor, os bonequinhos coloridos correndo, o confete caindo.
      if (((s * 7 + t * 3 + q / 4) % 1) < 0.08 && ((s * 13 + t * 17) % 1) < 0.12) return [[250, 210, 90], [120, 200, 250], [250, 120, 180]][Math.floor(s * 3) % 3];
      for (let i = 0; i < 5; i++) {
        const bx = (0.1 + i * 0.19 + (q / 50) * (1 + i * 0.1)) % 1, by = 0.58 + (i % 2) * 0.14 - Math.abs(Math.sin(q / 3 + i)) * 0.06;
        if (Math.hypot((s - bx) / 0.055, (t - by) / 0.12) < 1) return Math.abs(s - bx - 0.015) < 0.02 && Math.abs(t - by + 0.04) < 0.025 ? [250, 250, 250] : [[236, 90, 120], [60, 140, 230], [240, 170, 40], [90, 180, 80], [150, 100, 220]][i];
      }
      return t > 0.5 ? (Math.floor(t * 8) % 2 ? [246, 214, 226] : [214, 228, 246]) : [210, 236, 252];
    }
    // MAIS SETE GÊNEROS (18/10/2026, da lista da Steam que ele mandou): os que dão um desenho diferente numa tela pequena.
    if (tipo === 'espaco') {
      // O espaço: as estrelas passando, um planeta com anel, e a nave com o fogo do motor.
      if (Math.hypot((s - 0.72) * 1.4, t - 0.32) < 0.16) return Math.hypot((s - 0.68) * 1.4, t - 0.27) < 0.1 ? [214, 150, 110] : [176, 110, 90];
      if (Math.abs((t - 0.32) - (s - 0.72) * 0.25) < 0.015 && Math.abs(s - 0.72) < 0.2) return [230, 210, 170];
      const nx = 0.3, ny = 0.62 + Math.sin(q / 6) * 0.04;
      if (Math.abs(t - ny) < 0.05 - Math.abs(s - nx) * 0.4 && s > nx - 0.1 && s < nx + 0.08) return [200, 210, 226];
      if (Math.abs(t - ny) < 0.025 && s > nx - 0.16 && s <= nx - 0.1) return q % 2 ? [250, 180, 80] : [250, 120, 60];
      const e = Math.floor(((s + q / 30) % 1) * 40) * 7 + Math.floor(t * 30) * 13;
      return e % 37 === 0 ? [240, 240, 250] : [14, 12, 30];
    }
    if (tipo === 'quebracabeca') {
      // O quebra-cabeça: as peças de cor caindo num poço e a pilha embaixo, o placar ao lado.
      if (s > 0.68) return t > 0.1 && t < 0.3 && s > 0.74 && s < 0.92 ? (t < 0.17 ? [240, 220, 140] : [60, 56, 80]) : [36, 32, 50];
      const cx = Math.floor(s / 0.068), cy = Math.floor(t / 0.1), queda = Math.floor(q / 2) % 6;
      const CORES = [[230, 90, 90], [90, 170, 230], [240, 200, 80], [130, 200, 110], [190, 120, 220]];
      const borda = (s % 0.068) < 0.01 || (t % 0.1) < 0.014;
      if (cy >= 7 || (cy === 6 && cx !== 4)) return borda ? [30, 26, 40] : CORES[(cx * 3 + cy) % 5];
      if (cy === 5 && (cx === 1 || cx === 2 || cx === 7)) return borda ? [30, 26, 40] : CORES[(cx + 2) % 5];
      if ((cy === queda && cx >= 3 && cx <= 5) || (cy === queda + 1 && cx === 4)) return borda ? [30, 26, 40] : [190, 120, 220];
      return [24, 22, 34];
    }
    if (tipo === 'esportes') {
      // Os esportes: a quadra de madeira com as linhas, a cesta, e a bola subindo em arco até ela.
      const bp = (q % 16) / 16, bx = 0.25 + bp * 0.55, by = 0.7 - Math.sin(bp * Math.PI) * 0.45;
      if (Math.hypot((s - bx) * 1.4, t - by) < 0.045) return [230, 120, 50];
      if (s > 0.84 && s < 0.88 && t > 0.2 && t < 0.62) return [150, 150, 160]; // o poste
      if (s > 0.76 && s < 0.86 && Math.abs(t - 0.3) < 0.015) return [220, 80, 60]; // o aro
      if (s > 0.8 && s < 0.86 && t > 0.12 && t < 0.28) return [236, 236, 240]; // a tabela
      if (t < 0.5) return t < 0.4 ? [60, 70, 110] : [80, 90, 130]; // a arquibancada
      if (Math.abs(t - 0.75) < 0.012 || Math.abs(Math.hypot((s - 0.5) * 1.4, t - 0.75) - 0.12) < 0.012) return [246, 236, 210];
      return Math.floor(s * 14) % 2 ? [212, 160, 100] : [200, 148, 90];
    }
    if (tipo === 'voo') {
      // O voo: o horizonte inclinado, as nuvens passando, a mira do painel e o avião visto de trás.
      const h = 0.55 + (s - 0.5) * Math.sin(q / 9) * 0.3;
      if (Math.abs(t - 0.66) < 0.025 && Math.abs(s - 0.5) < 0.2) return [90, 96, 110]; // as asas
      if (Math.abs(s - 0.5) < 0.04 && t > 0.6 && t < 0.78) return [110, 116, 130]; // a fuselagem
      if ((Math.abs(t - 0.4) < 0.012 && Math.abs(s - 0.5) < 0.08 && Math.abs(s - 0.5) > 0.03) || (Math.abs(s - 0.5) < 0.008 && Math.abs(t - 0.4) < 0.06 && Math.abs(t - 0.4) > 0.02)) return [140, 240, 160];
      if (t > h) return Math.floor((s + t) * 10 + q / 4) % 2 ? [96, 150, 90] : [110, 164, 100];
      const nuvem = Math.sin((s + q / 40) * 12) * Math.sin(t * 18) > 0.75;
      return nuvem ? [246, 248, 252] : t < 0.25 ? [110, 160, 220] : [150, 190, 236];
    }
    if (tipo === 'turnos') {
      // O RPG por turnos: o monstro à esquerda, o grupo à direita, e embaixo a caixa de menu com a setinha piscando.
      if (t > 0.6) {
        if (t < 0.64 || t > 0.95 || s < 0.04 || s > 0.96) return [236, 236, 244];
        const lin = t < 0.8 ? 0 : 1;
        if (Math.abs(t - [0.72, 0.87][lin]) < 0.04 && s > 0.16 && s < 0.16 + [0.32, 0.24][lin]) return [236, 236, 244];
        if (lin === Math.floor(q / 6) % 2 && Math.abs(t - [0.72, 0.87][lin]) < 0.04 && s > 0.08 && s < 0.12) return [250, 220, 100];
        return [36, 50, 110];
      }
      const m = Math.hypot((s - 0.26) / 0.14, (t - 0.4) / 0.22);
      if (m < 1) return m > 0.75 ? [60, 110, 70] : Math.abs(t - 0.34) < 0.03 && Math.abs(Math.abs(s - 0.26) - 0.05) < 0.02 ? [250, 80, 70] : [90, 150, 90];
      for (const [i, [px, py]] of [[0.66, 0.3], [0.78, 0.42], [0.66, 0.54]].entries()) {
        const ataca = Math.floor(q / 6) % 3 === i ? -0.04 : 0;
        if (Math.abs(s - px - ataca) < 0.025 && Math.abs(t - py) < 0.05) return t < py - 0.02 ? [240, 204, 170] : [[200, 80, 80], [80, 120, 210], [230, 190, 80]][i];
      }
      return t > 0.55 ? [96, 84, 70] : [70, 76, 104];
    }
    if (tipo === 'historia') {
      // A história (visual novel): o quarto ao fundo, a pessoa em primeiro plano, e a caixa de fala com o texto aparecendo.
      if (t > 0.58) {
        if (t < 0.62 || s < 0.04 || s > 0.96 || t > 0.95) return [236, 200, 220];
        if (t < 0.7 && s > 0.08 && s < 0.32) return [210, 120, 160]; // o nome
        const lin = t < 0.82 ? 0 : 1, escrito = (((q + 16) % 24) / 24) * 2.2 - lin; // (parada, q = 0: a frase já pela metade)
        if (Math.abs(t - [0.77, 0.88][lin]) < 0.035 && s > 0.08 && s < 0.08 + Math.max(0, Math.min(0.8, escrito * 0.8))) return [250, 246, 250];
        return [70, 50, 80];
      }
      const cabeca = Math.hypot((s - 0.5) * 1.3, t - 0.3) < 0.13;
      if (cabeca) return Math.abs(t - 0.31) < 0.015 && Math.abs(Math.abs(s - 0.5) - 0.05) < 0.015 ? [60, 50, 70] : [246, 214, 190];
      if (Math.hypot((s - 0.5) * 1.3, t - 0.24) < 0.16 && t < 0.3) return [120, 80, 60]; // o cabelo
      if (Math.abs(s - 0.5) < 0.16 - (0.66 - t) * 0.2 && t > 0.42) return [180, 110, 150];
      return s < 0.2 && t < 0.5 ? [200, 220, 240] : [236, 214, 190];
    }
    if (tipo === 'ritmo') {
      // O ritmo: quatro pistas escuras, as notas descendo até a linha de acerto, e o brilho quando acerta.
      const pista = Math.floor((s - 0.2) / 0.15);
      if (s < 0.2 || s > 0.8) return [20, 16, 30];
      const CORES = [[240, 90, 120], [90, 200, 240], [250, 210, 90], [140, 230, 120]];
      if (Math.abs(t - 0.84) < 0.02) return ((q + pista * 3) % 8 < 2) ? [255, 255, 255] : misturar(CORES[pista], [20, 16, 30], 0.3);
      for (let k = 0; k < 3; k++) { const nt = ((q / 10 + k * 0.33 + pista * 0.21) % 1) * 0.84; if (Math.abs(t - nt) < 0.03 && ((s - 0.2) % 0.15) > 0.02 && ((s - 0.2) % 0.15) < 0.13) return CORES[pista]; }
      return ((s - 0.2) % 0.15) < 0.006 ? [50, 44, 70] : [30, 26, 44];
    }
    if (tipo === 'ao-vivo') {
      // AO VIVO: o selo vermelho piscando no canto e, no resto, o desenho do GÊNERO do jogo transmitido (quando o app
      // sabe, 18/10/2026); sem gênero, alguém jogando (o joguinho do computador do quarto).
      // O selo (pedido dele, 18/10/2026: "uma bola vermelha e um ícone de câmera, me parece universal"): sem letras, a
      // bolinha pulsando e a câmera de vídeo ao lado, numa plaquinha escura.
      // (a tela tem uns 50 × 36 pixels, e em perspectiva: abaixo deste tamanho a bola vira um risco torto)
      if (s < 0.46 && t < 0.4) {
        if (Math.hypot((s - 0.12) * 1.35, t - 0.2) < (q % 4 < 3 ? 0.12 : 0.085)) return [232, 60, 60];
        const cs = s - 0.23, ct = t - 0.09;
        if (cs > 0 && cs < 0.13 && ct > 0 && ct < 0.22) return [236, 236, 244]; // o corpo da câmera
        if (cs >= 0.13 && cs < 0.2 && Math.abs(ct - 0.11) < 0.04 + (cs - 0.13) * 1.2) return [236, 236, 244]; // o funil da frente
        return [24, 22, 34];
      }
      return corDaTela(s, t, q, DESENHO_DO_GENERO[AO_VIVO?.genero] ?? 'jogo');
    }
    if (tipo === 'fliperama') {
      // O fliperama: os invasores marchando de um lado para o outro, e a navinha atirando embaixo.
      const passo = q % 16 < 8 ? (q % 8) / 8 : 1 - (q % 8) / 8;
      const col = (s - 0.08 - passo * 0.2) / 0.16, lin = (t - 0.1) / 0.16;
      if (col >= 0 && col < 4 && lin >= 0 && lin < 3 && col % 1 > 0.18 && col % 1 < 0.82 && lin % 1 > 0.22 && lin % 1 < 0.78) return [[236, 110, 200], [120, 220, 160], [250, 210, 110]][Math.floor(lin)];
      const nave = 0.5 + Math.sin(q / 4) * 0.3;
      if (t > 0.8 && t < 0.93 && Math.abs(s - nave) < 0.09) return [130, 200, 250];
      const tiro = 0.78 - ((q % 6) / 6) * 0.6;
      if (Math.abs(s - nave) < 0.04 && Math.abs(t - tiro) < 0.05) return [250, 250, 220];
      return [20, 16, 36];
    }
    if (tipo === 'jogo') {
      // Um joguinho de plataforma: céu, nuvem, chão, e o bonequinho pulando.
      const pulo = Math.abs(Math.sin(q / 3)) * 0.25, bx = 0.3 + ((q % 40) / 40) * 0.4;
      if (Math.abs(s - bx) < 0.05 && t > 0.62 - pulo && t < 0.74 - pulo) return [236, 120, 90];
      if (t > 0.74) return t > 0.8 ? [120, 86, 60] : [110, 190, 90];
      if (t > 0.18 && t < 0.28 && ((s + q / 60) % 1) > 0.55 && ((s + q / 60) % 1) < 0.8) return [246, 246, 250];
      return [130, 190, 236];
    }
    return null; // desligada: o cinza do desenho
  }
  let EM_CIMA = {};
  const EM_CIMA_INICIAL = () => {
    const a = {};
    if (CENA === 'salao') {
      if (OBJ_VISTAS.pipoca && VISTAS.mesinha) a.o1 = { tipo: 'pipoca', em: 'mesinha', s: 0.5, t: 0.5, lado: 0 };
      if (OBJ_VISTAS.suco && VISTAS.balcao) a.o2 = { tipo: 'suco', em: 'balcao', s: 0.5, t: 0.15, lado: 0 };
      if (OBJ_VISTAS.refrigerante && VISTAS.balcao) a.o3 = { tipo: 'refrigerante', em: 'balcao', s: 0.5, t: 0.42, lado: 0 };
      if (OBJ_VISTAS.videogame && VISTAS.tv) a.o4 = { tipo: 'videogame', em: 'tv', s: 0.5, t: 0.82, lado: 0 };
      // as comidas em cima da ilha
      if (OBJ_VISTAS.pizza && VISTAS.ilha) a.o5 = { tipo: 'pizza', em: 'ilha', s: 0.3, t: 0.3, lado: 0 };
      if (OBJ_VISTAS.bolo && VISTAS.ilha) a.o6 = { tipo: 'bolo', em: 'ilha', s: 0.75, t: 0.3, lado: 0 };
      if (OBJ_VISTAS.salgadinho && VISTAS.ilha) a.o7 = { tipo: 'salgadinho', em: 'ilha', s: 0.5, t: 0.75, lado: 0 };
      return a;
    }
    // (no tamanho final, 09/11/2026, os dois de 0,25 e 0,3 se escondiam um atrás do outro: afastados)
    if (OBJ_VISTAS.plantinha && VISTAS.mesa) a.o1 = { tipo: 'plantinha', em: 'mesa', s: 0.1, t: 0.8, lado: 0 };
    if (OBJ_VISTAS.livros && VISTAS.mesa) a.o2 = { tipo: 'livros', em: 'mesa', s: 0.32, t: 0.82, lado: 0 };
    if (OBJ_VISTAS.caneca && VISTAS.abajur) a.o3 = { tipo: 'caneca', em: 'abajur', s: 0.2, t: 0.5, lado: 0 };
    return a;
  };
  EM_CIMA = EM_CIMA_INICIAL();
  try { const go = JSON.parse(localStorage.getItem(PREFIXO + 'objetos') ?? 'null'); if (go) EM_CIMA = Object.fromEntries(Object.entries(go).filter(([, o]) => OBJ_VISTAS[o.tipo] && TOPOS[o.em])); } catch { /* os de fábrica */ }
  // O GUARDA-ROUPA ABERTO (pedido dele, 14/10/2026: "precisa de mais estados, como temos na janela"): as portas abertas
  // com as roupas, nas mesmas 4 vistas. Clicar nele leva o coelho até lá e abre; clicar de novo fecha.
  const VISTAS_ABERTO = im['giro-guarda-roupa-aberto0'] ? vistasPreguicosas(4, (l) => pecaDeImagem(im['giro-guarda-roupa-aberto' + l], 'guarda-roupa')) : null;
  let guardaRoupaAberto = false;
  // As portas ABRINDO (pedido dele, 15/10/2026): os quadros do meio entre o fechado e o aberto. "portas" vai de 0
  // (fechado) a 3 (aberto) e anda um passo a cada dois quadros do relógio na direção de guardaRoupaAberto.
  const PASSAGEM_GR = im['passagem-guarda-roupa0-0'] ? [0, 1, 2, 3].map((l) => vistasPreguicosas(2, (k) => pecaDeImagem(im['passagem-guarda-roupa' + l + '-' + k], 'guarda-roupa'))) : null;
  let portas = 0;
  // A FUNÇÃO DEPOIS DA ANIMAÇÃO (pedido dele, 16/10/2026: "deveria esperar a animação de abrir o guarda-roupa, para aí
  // abrir a aba de aparência"): o pedido fica guardado e sai quando as portas terminam de abrir, com uma pausa curta para
  // ver o guarda-roupa aberto. E ao fechar a aba, o app manda fechar as portas (fecharGuardaRoupa).
  let gavetasPedidas = false, gavetasAbertasEm = 0;
  window.portasDoTeste = () => ({ aberto: guardaRoupaAberto, portas }); // para o teste
  // Para onde cada móvel olha em cada posição (a ordem das vistas: Girar anda nesta lista).
  const ORIENTA = ['sudoeste', 'noroeste', 'nordeste', 'sudeste'];
  const NOMES = porTipo({ cadeira: 'a cadeira', pufe: 'o pufe', poltrona: 'a poltrona', abajur: 'o criado-mudo', 'guarda-roupa': 'o guarda-roupa', cama: 'a cama', tapete: 'o tapete', mesa: 'a mesa', 'planta-alta': 'a planta alta', 'planta-baixa': 'a samambaia', ventilador: 'o ventilador', 'caminha-gato': 'a caminha do gato', sofa: 'o sofá', tv: 'a TV', fliperama: 'o fliperama', balcao: 'o balcão', estante: 'a estante', mesinha: 'a mesinha', banqueta: 'a banqueta', 'banqueta-2': 'a outra banqueta', 'sofa-2': 'o outro sofá', 'poltrona-2': 'a outra poltrona', 'mesa-jogo': 'a mesa de jogos', 'cadeira-2': 'outra cadeira', 'cadeira-3': 'outra cadeira', 'cadeira-4': 'outra cadeira', jukebox: 'a jukebox', microfone: 'o microfone', pufao: 'o pufão', ilha: 'a ilha da cozinha', geladeira: 'a geladeira' });
  const pufes = MOVEIS.filter((m) => m.pufe);
  const fixos = MOVEIS.filter((m) => !m.pufe);
  const centro = (pe) => [(pe[0] + pe[1]) / 2, (pe[2] + pe[3]) / 2];
  const pintado = (id) => fixos.find((m) => m.id === id);
  // Onde cada móvel foi pintado, e para onde ele olha na pintura (o criado-mudo e o guarda-roupa, de frente para o quarto).
  const LADO_PINTADO = { abajur: 3, 'guarda-roupa': 3, cama: 0, tapete: 0 };
  // O tamanho em casas inteiras, para a grade: o pufe 2 × 2, o tapete 4 × 4, o resto medido no desenho.
  const tamDe = (id, lado) => {
    if (tipoDe(id) === 'pufe') return [2, 2];
    if (tipoDe(id) === 'tapete') return [4, 4];
    const m = VISTAS[id]?.[lado].mede;
    if (m) return m.map((d) => Math.max(1, Math.ceil(d - 0.25)));
    const pe = pintado(id).pe; return [pe[1] - pe[0], pe[3] - pe[2]];
  };
  // (preso DENTRO do chão: a planta alta, 2 × 2, pedida em 7,5 arredondava para 8 e ficava com meio vaso fora do quarto,
  // relato de 15/10/2026)
  const encaixar = (id, u, v, lado) => { const [tu, tv] = tamDe(id, lado), dentro = (x, t) => Math.max(t / 2, Math.min(N - t / 2, x)); return [dentro(Math.round(u - tu / 2) + tu / 2, tu), dentro(Math.round(v - tv / 2) + tv / 2, tv)]; };
  function arrumacaoInicial() {
    // O SALÃO (o layout combinado com ele, 15/10/2026): a TV encostada na parede da direita e o sofá de frente para ela,
    // a mesinha no meio; o fliperama no fundo, à direita; a estante na parede de tijolo; o balcão com as banquetas no
    // canto da esquerda, com espaço atrás para o coelho do recado; o tapete embaixo do sofá.
    if (CENA === 'salao') {
      const s = {};
      const por = (id, u, v, lado) => { if (VISTAS[id] || pintado(id)) s[id] = { c: VISTAS[id] ? encaixar(id, u, v, lado) : [u, v], lado }; };
      // 16 × 16 (15/10/2026): o canto da TV, o bar e o fliperama perto do fundo, como no 8 × 8, e a frente livre para o
      // que vier (outro sofá, mesas, o karaokê).
      por('tv', 1.2, 6, 0);
      por('sofa', 5.2, 6, 2);
      por('mesinha', 3.4, 6, 0);
      por('fliperama', 0.8, 9, 0);
      por('estante', 2.5, 0.6, 3);
      por('balcao', 7.3, 1.6, 3);
      por('banqueta', 6.6, 2.9, 0);
      por('banqueta-2', 7.9, 2.9, 0);
      por('planta-alta', 0.6, 0.6, 0);
      por('planta-baixa', 10.5, 15.4, 0);
      // o canto do karaokê, na parede da TV: a jukebox e o microfone com a caixa de som
      por('jukebox', 0.8, 12.3, 0);
      por('microfone', 1.6, 14.6, 0);
      // a mesa de jogos, no meio da frente, com as quatro cadeiras viradas para ela
      // (a mesa ocupa 2 × 2 casas e a cadeira 1 × 1: em cata-vento, uma de cada lado, meia casa para o lado, para caber na
      // grade sem cair em cima da mesa)
      por('mesa-jogo', 7, 13, 0);
      por('cadeira', 5.5, 12.5, 0);
      por('cadeira-2', 8.5, 13.5, 2);
      por('cadeira-3', 7.5, 11.5, 3);
      por('cadeira-4', 6.5, 14.5, 1);
      // A COZINHA AMERICANA (15/10/2026), no fim da parede de tijolo da esquerda: a geladeira encostada, e a ilha na frente
      por('geladeira', 15.2, 0.8, 3);
      por('ilha', 13.6, 3.4, 3);
      // a segunda roda: o outro sofá e as duas poltronas de frente para ele, e o pufão
      por('sofa-2', 13.5, 9.5, 2);
      por('poltrona', 10.2, 8.1, 0);
      por('poltrona-2', 10.2, 10.9, 0);
      por('pufao', 12, 12.6, 1);
      if (pintado('tapete')) s.tapete = { c: [4.3, 6.2], lado: 0 };
      return s;
    }
    const a = { pufe: { c: centro(pintado('tapete') ? MOVEIS.find((m) => m.id === 'pufe-meio').pe : [4, 6, 4, 6]).map(Math.round), lado: 0 }, poltrona: { c: [3, 6], lado: 0 } };
    for (const m of fixos) a[m.id] = { c: centro(m.pe), lado: LADO_PINTADO[m.id] ?? 0 };
    // A cama de casal não foi pintada aqui: começa no canto da cama pintada, encostada na parede da esquerda.
    if (VISTAS.cama) { const [tu, tv] = tamDe('cama', 0); a.cama = { c: [1.5 + tu / 2, tv / 2], lado: 0 }; }
    // A mesa do computador: encostada na parede da janela, no canto da direita, virada para o quarto (como na home); a
    // poltrona vai para o meio.
    if (VISTAS.mesa) { const [tu, tv] = tamDe('mesa', 0); a.mesa = { c: encaixar('mesa', 1 + tu / 2, N - tv / 2, 0), lado: 0 }; a.poltrona = { c: [3, 4], lado: 0 }; }
    // As plantas (15/10/2026): a alta no canto da frente, junto da parede da esquerda; a samambaia ao lado da mesa.
    if (VISTAS['planta-alta']) a['planta-alta'] = { c: encaixar('planta-alta', 7.5, 0.5, 0), lado: 0 };
    if (VISTAS['planta-baixa']) a['planta-baixa'] = { c: encaixar('planta-baixa', 4, 7.5, 0), lado: 0 };
    if (VISTAS.ventilador) a.ventilador = { c: [0.5, 3.5], lado: 0 };
    if (VISTAS['caminha-gato']) a['caminha-gato'] = { c: [7.5, 7.5], lado: 0 };
    // A ARRUMAÇÃO DE FÁBRICA É A DELE (16/10/2026: "eu quero essa configuração, com exceção da poltrona, como base inicial
    // do quarto para as pessoas"): a mesa e o guarda-roupa na parede da esquerda, as plantas entre eles, a cama e o
    // criado-mudo na da janela, o pufe no tapete. A poltrona começa GUARDADA (GUARDADOS_DE_FABRICA); posta de volta, vai
    // para o canto da frente.
    const DELE = { pufe: [4, 4, 0], poltrona: [7, 5, 0], cama: [1.5, 7, 0], abajur: [0.5, 5.5, 0], 'guarda-roupa': [6, 0.5, 3], tapete: [5, 4, 0], mesa: [1.5, 0.5, 3], 'planta-alta': [4.5, 0.5, 0], 'planta-baixa': [7.5, 0.5, 0], ventilador: [0.5, 3.5, 0], 'caminha-gato': [7.5, 7.5, 0] };
    for (const [id, [u, v, lado]] of Object.entries(DELE)) if (a[id]) a[id] = { c: [u, v], lado };
    return a;
  }
  // Onde cada móvel PINTADO no quarto está na pintura: lá, e só lá, aparece a pintura dele (com a luz e a sombra de lá).
  // Antes a comparação era com a arrumação de fábrica, que era a própria pintura; desde que a de fábrica é a dele, não é.
  // (no salão, o tapete pintado vale onde a arrumação de fábrica dele o põe, como sempre foi)
  const PINTURA_NO_QUARTO = Object.fromEntries(fixos.map((m) => [m.id, { c: centro(m.pe), lado: LADO_PINTADO[m.id] ?? 0 }]));
  const origemPintada = (id) => (CENA === 'salao' ? INICIAL[id] : PINTURA_NO_QUARTO[id]);
  const INICIAL = arrumacaoInicial();
  // A ARRUMAÇÃO DE FÁBRICA DE CADA PLANTA (06/11/2026): os mesmos móveis, com os de função (a cama, o criado-mudo, a mesa e o
  // guarda-roupa) sempre num lugar de chão. No L, a cama e o criado-mudo no braço da direita, a mesa e o guarda-roupa no da
  // esquerda (a mesa de costas para a face do pilar, o guarda-roupa na parede de fora), o tapete com o pufe na frente; no cubículo, tudo encostado nas
  // duas paredes, que andaram 2 casas para a frente.
  const INICIAIS = { quadrado: INICIAL };
  if (CENA === 'quarto') {
    const de = (pos) => { const a = JSON.parse(JSON.stringify(INICIAL)); for (const [id, [u, v, lado]] of Object.entries(pos)) if (a[id]) a[id] = { c: [u, v], lado }; return a; };
    INICIAIS.l = de({ cama: [1.5, 7, 0], abajur: [0.5, 5.5, 0], mesa: [4.5, 1.5, 0], 'guarda-roupa': [7, 0.5, 3], 'planta-alta': [4.5, 3.5, 0], 'planta-baixa': [3.5, 4.5, 0], tapete: [6, 6, 0], pufe: [6, 6, 0], poltrona: [7, 3, 0], ventilador: [0.5, 4.5, 0], 'caminha-gato': [7.5, 7.5, 0] });
    INICIAIS.cubiculo = de({ cama: [3.5, 7, 0], abajur: [2.5, 5.5, 0], mesa: [4.5, 2.5, 3], 'guarda-roupa': [2.5, 3, 0], 'planta-alta': [7.5, 2.5, 0], 'planta-baixa': [6.5, 2.5, 0], tapete: [6, 6, 0], pufe: [6, 6, 0], poltrona: [7, 4, 0], ventilador: [2.5, 4.5, 0], 'caminha-gato': [7.5, 7.5, 0] });
  }
  const INI = () => INICIAIS[PLANTA] ?? INICIAL;
  // A ARRUMAÇÃO DE CADA UM fica no navegador por enquanto (na página de teste); no app, ela vai para o servidor.
  let ARR = JSON.parse(JSON.stringify(INI()));
  try {
    const guardada = JSON.parse(localStorage.getItem(PREFIXO + 'arrumacao-2') ?? 'null');
    // Móvel novo (as plantas, 15/10/2026) entra no lugar de fábrica, sem desfazer o resto do que a pessoa arrumou.
    if (guardada) for (const id of Object.keys(guardada)) if ((INICIAL[id] || (ehCopia(id) && INICIAL[tipoDe(id)])) && guardada[id]?.c) ARR[id] = guardada[id];
  } catch { /* sem guardar: começa da inicial */ }
  // A planta guardada quando ocupava 2 × 2 (até 16/10/2026) tem o centro no canto de uma casa: volta para dentro de uma.
  const reencaixarPlantas = () => { for (const id of ['planta-alta', 'planta-baixa']) if (ARR[id]) ARR[id].c = encaixar(id, ...ARR[id].c, ARR[id].lado); };
  reencaixarPlantas();
  // GUARDAR E PÔR MÓVEIS (pedido dele, 16/10/2026: "quero diminuir [os móveis] no quarto e não acho a opção"). Guardado, o
  // móvel sai da arrumação e fica numa lista; pôr de volta acha a casa livre mais perto da de fábrica. Móvel com FUNÇÃO
  // (o guarda-roupa, a mesa, a TV…) não se guarda, senão a função some junto; nem a cama do quarto, onde o coelho dorme
  // quando a pessoa está ausente (a tela não mente).
  const SO_COM_FUNCAO = CENA === 'salao' ? ['tv', 'fliperama', 'estante', 'balcao', 'microfone', 'jukebox'] : ['guarda-roupa', 'abajur', 'mesa', 'cama'];
  const podeGuardar = (id) => !!INICIAL[id] && !SO_COM_FUNCAO.includes(id);
  // Os guardados de fábrica (a poltrona, no quarto: decisão dele, 16/10/2026). Quem já tinha arrumado antes da lista
  // existir fica com o que tinha.
  const GUARDADOS_DE_FABRICA = CENA === 'quarto' ? ['poltrona', 'ventilador'] : [];
  // O MÓVEL NOVO CHEGA GUARDADO (o ventilador, 09/11/2026): quem já arrumou o quarto o acha no catálogo do Editar, e não no
  // meio do quarto, em cima do que ele pôs ali. Sem lugar na arrumação guardada, está guardado (o 3D faz igual: arrumacao.ts).
  // (a caminha do gato, 09/11/2026, decisão dele: "nos quartos novos venha ela já posta de fábrica"; no quarto já arrumado
  // ela chega guardada, como o ventilador, e fica no catálogo)
  const CHEGAM_GUARDADOS = CENA === 'quarto' ? ['ventilador', 'caminha-gato'] : [];
  const chegarGuardados = (moveis) => { for (const id of CHEGAM_GUARDADOS) if (INICIAL[id] && !moveis?.[id]?.c) { GUARDADOS.add(id); delete ARR[id]; } };
  let GUARDADOS = new Set();
  try {
    const gg = localStorage.getItem(PREFIXO + 'guardados');
    GUARDADOS = new Set((gg !== null ? JSON.parse(gg) || [] : localStorage.getItem(PREFIXO + 'arrumacao-2') ? [] : GUARDADOS_DE_FABRICA).filter(podeGuardar));
  } catch { GUARDADOS = new Set(GUARDADOS_DE_FABRICA.filter(podeGuardar)); }
  for (const id of GUARDADOS) delete ARR[id];
  try { const g2 = JSON.parse(localStorage.getItem(PREFIXO + 'arrumacao-2') ?? 'null'); if (g2) chegarGuardados(g2); } catch { /* os de fábrica */ }
  const guardarGuardados = () => { if (soVer) return; try { localStorage.setItem(PREFIXO + 'guardados', JSON.stringify([...GUARDADOS])); } catch { /* fica só nesta visita */ } };
  window.arrumacaoDoTeste = () => ARR; // para o teste
  window.tamDoTeste = (id, l) => tamDe(id, l); // para o teste
  const guardar = () => { if (soVer) return; try { localStorage.setItem(PREFIXO + 'arrumacao-2', JSON.stringify(ARR)); } catch { /* fica só nesta visita */ } enviar(); };
  const ehDeitado = (id) => tipoDe(id) === 'tapete';
  // No lugar da pintura? (mesmo centro e mesma posição; a cama de casal nunca, ela não foi pintada aqui)
  const noLugar = (id, c = ARR[id].c, lado = ARR[id].lado) =>
    id !== 'pufe' && id !== 'poltrona' && !(id === 'guarda-roupa' && VISTAS_ABERTO) && !(id === 'abajur' && VISTAS.abajur) && pintado(id) && !(id === 'cama' && VISTAS.cama) && !(id === 'mesa')
    && !!origemPintada(id) && Math.abs(c[0] - origemPintada(id).c[0]) < 0.01 && Math.abs(c[1] - origemPintada(id).c[1]) < 0.01 && lado === origemPintada(id).lado;
  // O pé na grade (a área que ocupa) e o pé MEDIDO (o do desenho, para a forma e a profundidade).
  const peDe = (id, c = ARR[id].c, lado = ARR[id].lado) => {
    if (noLugar(id, c, lado)) return pintado(id).pe;
    const [tu, tv] = tamDe(id, lado); return [c[0] - tu / 2, c[0] + tu / 2, c[1] - tv / 2, c[1] + tv / 2];
  };
  const peMedidoDe = (id, c = ARR[id].c, lado = ARR[id].lado) => {
    if (noLugar(id, c, lado) || !VISTAS[id]) return peDe(id, c, lado);
    const [du, dv] = VISTAS[id][lado].mede; return [c[0] - du / 2, c[0] + du / 2, c[1] - dv / 2, c[1] + dv / 2];
  };
  // O pé inteiro em casas de chão (a planta em L e o cubículo têm casas fora)
  const peNoChao = (pe) => { for (let i = Math.floor(pe[0] + 0.01); i < Math.ceil(pe[1] - 0.01); i++) for (let j = Math.floor(pe[2] + 0.01); j < Math.ceil(pe[3] - 0.01); j++) if (!ehDoChao(i, j)) return false; return true; };
  const sobrepoe = (a, b) => a[0] < b[1] - 0.01 && a[1] > b[0] + 0.01 && a[2] < b[3] - 0.01 && a[3] > b[2] + 0.01;
  // O app diz no endereço se é noite (16/10/2026, relato dele: "por um segundo o quarto começa de dia, depois carrega a
  // noite"): a mensagem com o tema só chega depois do "pronto", e o primeiro quadro saía de dia.
  let pegado = null, selecionado = 'poltrona', modo = MODO_APP && new URLSearchParams(location.search).has('noite') ? 'noite' : 'dia', grade = false, arrastando = false, alvo = null;
  // Cabe aqui? Dentro do quarto e sem passar por cima de outro móvel (o tapete fica embaixo de tudo).
  const ocupa = (c, quem = pegado, lado = ARR[quem].lado) => {
    const pe = peDe(quem, c, lado);
    if (pe[0] < -0.01 || pe[2] < -0.01 || pe[1] > N + 0.01 || pe[3] > N + 0.01 || !peNoChao(pe)) return true;
    if (ehDeitado(quem)) return false;
    return Object.keys(ARR).some((id) => id !== quem && !ehDeitado(id) && sobrepoe(peDe(id), pe));
  };
  // ============================== A CADEIRA COM FÍSICA (pedido dele, 14/10/2026) ==============================
  // "Ter física de fato, não o sprite sendo renderizado." Ela é uma roda no chão: posição e velocidade em casas, o
  // atrito das rodinhas, e as batidas nas paredes e nos móveis (um círculo contra o pé de cada um), com quique e um giro
  // quando bate de raspão. O coelho andando também a empurra. O ângulo é contínuo; a vista é a mais perto das 8.
  // Ela é desenhada como o coelho (a cada quadro, só a região dela), nunca na fotografia da cena: remontar a cena a
  // cada quadro custaria um núcleo inteiro num computador modesto.
  const OITO = ['south-west', 'south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west'];
  const VISTAS_CADEIRA = im['cadeira-south-west'] ? vistasPreguicosas(OITO.length, (i) => pecaDeImagem(im['cadeira-' + OITO[i]], 'cadeira')) : null;
  const R_CADEIRA = 0.38;
  // A altura do assento acima do chão (medida na vista) e quanto o coelho sobe para sentar nela.
  const ASSENTO_CADEIRA = 34, SOBE_CADEIRA = 20, AVANCO_NA_CADEIRA = 0.4;
  const cadeira = { u: 6, v: 6, vu: 0, vv: 0, th: 0, w: 0, presa: false, kin: null, alvo: null };
  window.cadeiraDoTeste = cadeira; // para as fotos e o teste
  // A CADEIRA DO COMPUTADOR é só do QUARTO (relato dele, 10/11/2026: "essa cadeira [do salão] está imóvel, só essa nesse
  // ângulo"): o salão tem um móvel com o mesmo código, a primeira cadeira da mesa de jogos, e o arraste, o Girar, o Mover e o
  // Duplicar dela iam para a cadeira de rodinhas, que no salão nem é desenhada.
  const ehCadeiraDoPc = (id) => CENA === 'quarto' && id === 'cadeira';
  window.coelhoNaCadeiraDoTeste = () => ({ u: coelho.u, v: coelho.v, fase: coelho.cadeiraFase ?? null, destino: coelho.destino, andando: coelho.caminho.length > 0 || !!coelho.aproximar, trans: !!coelho.trans, dir: coelho.dirVista ?? coelho.dir }); // para o teste
  // O lugar dela na mesa: S é sentado à mesa (encostado); P0, puxada para trás, de onde se senta. Virada para a mesa.
  function lugarNaMesa() {
    if (!ARR.mesa) return null;
    const olha = ORIENTA[ARR.mesa.lado], [fu, fv] = VET[olha], pe = peDe('mesa'), [cu, cv] = centro(pe);
    const borda = [cu + fu * (pe[1] - pe[0]) / 2, cv + fv * (pe[3] - pe[2]) / 2];
    return { S: [borda[0] + fu * 0.42, borda[1] + fv * 0.42], P0: [borda[0] + fu * 1.15, borda[1] + fv * 1.15], th: Math.atan2(-fv, -fu) };
  }
  // Onde ela começa: onde ficou da última vez, ou puxada na mesa (chamado no fim, quando tudo já existe).
  function iniciarCadeira() {
    let g0 = null;
    try { g0 = JSON.parse(localStorage.getItem(PREFIXO + 'cadeira') ?? 'null'); } catch { /* começa na mesa */ }
    if (g0 && Number.isFinite(g0.u)) Object.assign(cadeira, { u: g0.u, v: g0.v, th: g0.th });
    else naMesa();
    soltarDosMoveis();
  }
  function naMesa() { const L = lugarNaMesa(); if (L) Object.assign(cadeira, { u: L.P0[0], v: L.P0[1], th: L.th, vu: 0, vv: 0, w: 0, kin: null }); }
  // A CADEIRA DENTRO DE UM MÓVEL (relato de 15/10/2026: "a cadeira do PC está atravessando a mesa"): a arrumação mudou
  // (a inicial, ou a de outro computador) e a cadeira guardada ficou onde agora há móvel. A física só a empurra quando ela
  // anda; parada, ela volta para a frente da mesa.
  function soltarDosMoveis() {
    const dentro = Object.keys(ARR).some((id) => { if (ehDeitado(id)) return false; const [u0, u1, v0, v1] = peDe(id); return cadeira.u > u0 && cadeira.u < u1 && cadeira.v > v0 && cadeira.v < v1; });
    if (dentro) naMesa();
  }
  const guardarCadeira = () => { if (soVer) return; try { localStorage.setItem(PREFIXO + 'cadeira', JSON.stringify({ u: cadeira.u, v: cadeira.v, th: cadeira.th })); } catch { /* fica só nesta visita */ } enviar(); };
  const indiceDaVista = () => (((Math.round(cadeira.th / (Math.PI / 4)) % 8) + 8) % 8);
  // De costas para a tela (o encosto na frente de quem senta): as vistas do norte.
  const cadeiraDeCostas = () => [4, 5, 6].includes(indiceDaVista());
  const ehDeitadoOuNada = (id) => ehDeitado(id);
  function empurrar(nu, nv, pen, quique) {
    cadeira.u += nu * pen; cadeira.v += nv * pen;
    const vn = cadeira.vu * nu + cadeira.vv * nv;
    if (vn < 0) {
      cadeira.vu -= (1 + quique) * vn * nu; cadeira.vv -= (1 + quique) * vn * nv;
      // De raspão, ela gira: a velocidade ao longo da batida vira giro.
      const vt = -cadeira.vu * nv + cadeira.vv * nu;
      cadeira.w = Math.max(-6, Math.min(6, cadeira.w + vt * 0.7)); // e nunca vira pião
    }
  }
  function colidir() {
    const r = R_CADEIRA, Q = 0.45;
    // As paredes: a da janela (u = 0) com a fileira das cortinas, a da esquerda (v = 0), e as bordas da frente.
    const cu = JAN.tipo === 'original' && JAN.parede === 'direita' ? 0.85 : 0, cv = JAN.tipo === 'original' && JAN.parede === 'esquerda' ? 0.85 : 0;
    if (cadeira.u < cu + r) empurrar(1, 0, cu + r - cadeira.u, Q);
    if (cadeira.v < cv + r) empurrar(0, 1, cv + r - cadeira.v, Q);
    if (cadeira.u > N - r) empurrar(-1, 0, cadeira.u - (N - r), Q);
    if (cadeira.v > N - r) empurrar(0, -1, cadeira.v - (N - r), Q);
    // Os móveis (e o que a planta tira do chão, como o pilar do L): o ponto do pé mais perto do centro dela.
    for (const id of [...Object.keys(ARR), ...planta().solidos.map((_, i) => '#' + i)]) {
      if (id[0] !== '#' && ehDeitadoOuNada(id)) continue;
      const [u0, u1, v0, v1] = id[0] === '#' ? planta().solidos[+id.slice(1)] : peDe(id);
      const qu = Math.min(u1, Math.max(u0, cadeira.u)), qv = Math.min(v1, Math.max(v0, cadeira.v));
      let du = cadeira.u - qu, dv = cadeira.v - qv, d = Math.hypot(du, dv);
      if (d >= r) continue;
      if (d < 1e-6) { // o centro dentro do móvel: sai pelo lado mais perto
        const saidas = [[cadeira.u - u0, -1, 0], [u1 - cadeira.u, 1, 0], [cadeira.v - v0, 0, -1], [v1 - cadeira.v, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        empurrar(saidas[1], saidas[2], saidas[0] + r, Q);
      } else empurrar(du / d, dv / d, r - d, Q);
    }
  }
  const comeco = { u: 0, v: 0 };
  function passoDaCadeira(dt) {
    if (!VISTAS_CADEIRA) return;
    const c = cadeira;
    if (c.kin) {
      const k = c.kin, f = Math.min(1, (performance.now() - k.t0) / k.dur), e = f * f * (3 - 2 * f);
      c.u = k.de[0] + (k.para[0] - k.de[0]) * e; c.v = k.de[1] + (k.para[1] - k.de[1]) * e;
      let dth = ((k.th - k.th0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      c.th = k.th0 + dth * e; c.vu = c.vv = c.w = 0;
      if (f >= 1) { c.kin = null; guardarCadeira(); k.depois?.(); }
      return;
    }
    if (c.presa && c.alvo) {
      // Arrastando: ela vai até o ponteiro com velocidade (e bate no que estiver no caminho, como empurrada).
      c.vu = Math.max(-12, Math.min(12, (c.alvo[0] - c.u) / Math.max(dt, 0.016)));
      c.vv = Math.max(-12, Math.min(12, (c.alvo[1] - c.v) / Math.max(dt, 0.016)));
    } else {
      const atrito = Math.exp(-2.4 * dt);
      // O giro perde força devagar (o pistão gira solto): rolagem forte dá mais de uma volta, fraca, um tiquinho.
      c.vu *= atrito; c.vv *= atrito; c.w *= Math.exp(-1.6 * dt);
      if (Math.hypot(c.vu, c.vv) < 0.03) c.vu = c.vv = 0;
      if (Math.abs(c.w) < 0.15) c.w = 0;
    }
    const n = Math.max(1, Math.ceil((Math.hypot(c.vu, c.vv) * dt) / 0.08));
    for (let i = 0; i < n; i++) { c.u += (c.vu * dt) / n; c.v += (c.vv * dt) / n; colidir(); }
    c.th += c.w * dt;
  }
  const cadeiraMexendo = () => !!VISTAS_CADEIRA && (cadeira.presa || !!cadeira.kin || Math.hypot(cadeira.vu, cadeira.vv) > 0 || Math.abs(cadeira.w) > 0);
  let rolando = false, tAnterior = 0;
  function rolar(t) {
    const dt = Math.min(0.05, (t - tAnterior) / 1000); tAnterior = t;
    passoDaCadeira(dt);
    passoDoVivo(dt);
    desenhar();
    particulas = particulas.filter((q) => performance.now() - q.t0 < q.vida);
    if (cadeiraMexendo() || (viva && viva.modo !== 'arrasto') || particulas.length) requestAnimationFrame(rolar);
    else { rolando = false; guardarCadeira(); }
  }
  function acordarCadeira() { if (!rolando) { rolando = true; tAnterior = performance.now(); requestAnimationFrame(rolar); } }
  // Ela rola sozinha até um lugar (puxada para a mesa, ou com o coelho sentado), e então chama "depois".
  function levarCadeira(para, th, dur, depois) {
    cadeira.kin = { de: [cadeira.u, cadeira.v], para, th0: cadeira.th, th, t0: performance.now(), dur, depois };
    acordarCadeira();
  }
  // O coelho andando esbarra nela: empurra, com a velocidade dele.
  let coelhoAntes = null;
  function esbarrao(dt) {
    if (!VISTAS_CADEIRA) return;
    const antes = coelhoAntes; coelhoAntes = [coelho.u, coelho.v];
    if (!antes || coelho.destino === 'cadeira' && !coelho.caminho.length || cadeira.kin || cadeira.presa) return;
    const du = cadeira.u - coelho.u, dv = cadeira.v - coelho.v, d = Math.hypot(du, dv), r = R_CADEIRA + 0.22;
    if (d >= r || d < 1e-6) return;
    const vu = (coelho.u - antes[0]) / Math.max(dt, 0.016), vv = (coelho.v - antes[1]) / Math.max(dt, 0.016);
    cadeira.u += (du / d) * (r - d); cadeira.v += (dv / d) * (r - d);
    const vn = vu * (du / d) + vv * (dv / d);
    if (vn > 0) { cadeira.vu += (du / d) * vn * 1.5; cadeira.vv += (dv / d) * vn * 1.5; cadeira.w += (Math.random() - 0.5) * 2; }
    colidir();
    acordarCadeira();
  }
  // ============================== JOGAR OS MÓVEIS (ideia dele, 14/10/2026) ==============================
  // "Uma mecânica dinâmica para todos os objetos, que se aplica mais intensidade a cada objeto específico." O móvel
  // arrastado segue o ponteiro de verdade; soltando em movimento, ele desliza. O PESO decide quanto da velocidade do
  // ponteiro ele leva e quanto atrito ele tem: o pufe desliza mais de uma casa, a poltrona meia, a cama e o guarda-roupa
  // quase nada. Bate nos outros móveis e nas paredes (quica pouco) e, parando, se encaixa na casa livre mais perto.
  const PESO = porTipo({ pufe: 1.5, poltrona: 3, abajur: 3, tapete: 4, mesa: 6, cama: 14, 'guarda-roupa': 18, 'planta-alta': 2.5, 'planta-baixa': 1.5, 'caminha-gato': 1, sofa: 12, tv: 8, fliperama: 16, balcao: 14, estante: 15, mesinha: 4, banqueta: 1.5, 'banqueta-2': 1.5, 'sofa-2': 12, 'poltrona-2': 3, 'mesa-jogo': 6, cadeira: 2, 'cadeira-2': 2, 'cadeira-3': 2, 'cadeira-4': 2, jukebox: 14, microfone: 3, pufao: 2, ilha: 14, geladeira: 16 });
  let viva = null; // { id, orig, modo: 'arrasto' | 'deslize' | 'encaixe', vu, vv, de, para, t0 }
  // O "TCHAN" AO COLOCAR (ideia dele, 14/10/2026, como no Hozy): o móvel que assenta solta faíscas de pixel pela borda
  // do pé dele no chão, que sobem um pouco e somem. Enquanto está pego, ele tem um contorno branco.
  let particulas = [], notas = [], proximaNota = 0;
  // A notinha em pixel: a colcheia (♪) e, às vezes, duas ligadas (♫).
  const NOTA = ['..##', '..#.#', '..#..', '..#..', '###..', '###..', '.#...'];
  const NOTA_DUPLA = ['.#####', '.#...#', '.#...#', '.#...#', '##..##', '##.###', '#...#.'];
  const ondeEstaANota = (n, agora) => { const t = (agora - n.t0) / 1000; return [Math.round(n.x + n.lado * (t * 5 + Math.sin(t * 3) * 3)), Math.round(n.y - t * 14)]; };
  function soltarFaiscas(pe) {
    if (!liga('particulas')) return;
    const [u0, u1, v0, v1] = pe, agora0 = performance.now(), borda = [];
    for (let i = 0; i < 34; i++) {
      const t = i / 34, lado = Math.floor(t * 4), f = (t * 4) % 1;
      borda.push(lado === 0 ? [u0 + (u1 - u0) * f, v0] : lado === 1 ? [u1, v0 + (v1 - v0) * f] : lado === 2 ? [u1 - (u1 - u0) * f, v1] : [u0, v1 - (v1 - v0) * f]);
    }
    const [cx, cy] = ponto((u0 + u1) / 2, (v0 + v1) / 2);
    for (const [u, v] of borda) {
      const [x, y] = ponto(u, v), dx = x - cx, dy = y - cy, n = Math.hypot(dx, dy) || 1;
      particulas.push({ x, y, vx: (dx / n) * (10 + Math.random() * 14), vy: (dy / n) * 6 - 18 - Math.random() * 22, t0: agora0 + Math.random() * 160, vida: 900 + Math.random() * 500, grande: Math.random() < 0.5 });
    }
    acordarCadeira();
  }
  function caixaDoVivo(c) { const [tu, tv] = tamDe(viva.id, ARR[viva.id].lado); return [c[0] - tu / 2, c[0] + tu / 2, c[1] - tv / 2, c[1] + tv / 2]; }
  function baterVivo() {
    const id = viva.id, c = ARR[id].c, [tu, tv] = tamDe(id, ARR[id].lado), Q = 0.3;
    // as paredes
    if (c[0] - tu / 2 < 0) { c[0] = tu / 2; viva.vu = Math.abs(viva.vu) * Q; }
    if (c[1] - tv / 2 < 0) { c[1] = tv / 2; viva.vv = Math.abs(viva.vv) * Q; }
    if (c[0] + tu / 2 > N) { c[0] = N - tu / 2; viva.vu = -Math.abs(viva.vu) * Q; }
    if (c[1] + tv / 2 > N) { c[1] = N - tv / 2; viva.vv = -Math.abs(viva.vv) * Q; }
    if (ehDeitado(id)) return;
    // os outros móveis: sai pelo lado em que entrou menos, e a velocidade daquele eixo volta pequena
    for (const o of [...Object.keys(ARR), ...planta().solidos.map((_, i) => '#' + i)]) {
      if (o === id || (o[0] !== '#' && ehDeitado(o))) continue;
      const a = caixaDoVivo(c), b = o[0] === '#' ? planta().solidos[+o.slice(1)] : peDe(o);
      if (!sobrepoe(a, b)) continue;
      const saidas = [[b[1] - a[0], 1, 0], [a[1] - b[0], -1, 0], [b[3] - a[2], 0, 1], [a[3] - b[2], 0, -1]].sort((x, y) => x[0] - y[0])[0];
      c[0] += saidas[1] * (saidas[0] + 0.001); c[1] += saidas[2] * (saidas[0] + 0.001);
      if (saidas[1]) viva.vu = saidas[1] * Math.abs(viva.vu) * Q; else viva.vv = saidas[2] * Math.abs(viva.vv) * Q;
    }
  }
  // Parou: a casa livre mais perto (dentro de duas casas), ou volta de onde veio.
  function encaixarVivo() {
    const id = viva.id, l = ARR[id].lado, [u, v] = ARR[id].c, base = encaixar(id, u, v, l);
    const opcoes = [];
    for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) opcoes.push([base[0] + di, base[1] + dj]);
    opcoes.sort((a, b) => Math.hypot(a[0] - u, a[1] - v) - Math.hypot(b[0] - u, b[1] - v));
    const para = opcoes.find((c) => !ocupa(c, id, l)) ?? viva.orig;
    viva.modo = 'encaixe'; viva.de = [u, v]; viva.para = para; viva.t0 = performance.now();
    acordarCadeira();
  }
  function passoDoVivo(dt) {
    if (!viva || viva.modo === 'arrasto') return;
    const c = ARR[viva.id].c;
    if (viva.modo === 'deslize') {
      const peso = PESO[viva.id] ?? 5, freio = (5 + peso * 1.5) * dt, vel = Math.hypot(viva.vu, viva.vv);
      if (vel <= freio || vel < 0.3) return encaixarVivo();
      viva.vu *= (vel - freio) / vel; viva.vv *= (vel - freio) / vel;
      const n = Math.max(1, Math.ceil((vel * dt) / 0.1));
      for (let i = 0; i < n; i++) { c[0] += (viva.vu * dt) / n; c[1] += (viva.vv * dt) / n; baterVivo(); }
      colidir(); // a cadeira sai da frente
      return;
    }
    const f = Math.min(1, (performance.now() - viva.t0) / 160), e = f * f * (3 - 2 * f);
    c[0] = viva.de[0] + (viva.para[0] - viva.de[0]) * e; c[1] = viva.de[1] + (viva.para[1] - viva.de[1]) * e;
    if (f >= 1) { const id = viva.id; ARR[id].c = [...viva.para]; viva = null; alvo = null; pegado = null; guardar(); colidir(); decidir(); soltarFaiscas(peDe(id)); }
  }
  // AS CORES DO TAPETE (15/10/2026, "variações de tapete, cor por código"): a matiz de cada pixel gira até a da cor
  // escolhida e a saturação muda, mas a CLARIDADE fica — o desenho (as tramas, as sombras) é o mesmo, só o tom muda. O
  // tapete pintado é sálvia (matiz 0,16, saturação 0,27).
  const CORES_DO_TAPETE = { salvia: { nome: 'sálvia', h: 0.158, s: 1 }, terracota: { nome: 'terracota', h: 0.03, s: 2.1 }, azul: { nome: 'azul', h: 0.58, s: 1.15 }, mostarda: { nome: 'mostarda', h: 0.105, s: 2.4 }, rosa: { nome: 'rosa', h: 0.95, s: 1.05 }, cinza: { nome: 'cinza', h: 0.158, s: 0.2 } };
  // A COR LIVRE (pedido dele, 10/11/2026: "além das 6 amostras, uma cor livre, RGB"): '#rrggbb' em "cores". A matiz vai à da
  // cor, e a saturação e a claridade são multiplicadas pela razão entre ela e a MÉDIA do tapete pintado: o tapete continua com
  // o desenho dele (as tramas, as sombras), e a média dele fica perto da cor escolhida.
  const ehCorLivre = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/.test(c);
  const corDoTapete = (c) => CORES_DO_TAPETE[c] ?? (ehCorLivre(c) ? alvoDaCorLivre(c) : null);
  const hsv = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) h = mx === r ? ((g - b) / d + 6) % 6 / 6 : mx === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6; return [h, mx ? d / mx : 0, mx / 255]; };
  let mediaDoTapeteCache = null;
  function mediaDoTapete() {
    if (mediaDoTapeteCache) return mediaDoTapeteCache;
    let n = 0; const m = [0, 0, 0];
    for (let k = 0; k < W * W; k++) if (pecas.tapete && pecas.tapete.movel[k * 4 + 3]) { for (let q = 0; q < 3; q++) m[q] += pecas.tapete.movel[k * 4 + q]; n++; }
    return (mediaDoTapeteCache = m.map((v) => v / Math.max(1, n)));
  }
  const alvosLivres = new Map();
  function alvoDaCorLivre(c) {
    if (alvosLivres.has(c)) return alvosLivres.get(c);
    const [h, s, v] = hsv(parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)), [, s0, v0] = hsv(...mediaDoTapete());
    const alvo = { h, s: s / Math.max(0.05, s0), v: Math.min(2.2, Math.max(0.15, v / Math.max(0.05, v0))) };
    if (alvosLivres.size > 40) alvosLivres.clear();
    alvosLivres.set(c, alvo);
    return alvo;
  }
  function tingirPixel(r, g, b, alvo) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), v = Math.min(1, (mx / 255) * (alvo.v ?? 1)), d = mx - mn;
    let h = 0, sat = mx ? d / mx : 0;
    if (d) h = mx === r ? ((g - b) / d + 6) % 6 / 6 : mx === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6;
    // A borda traz pixels da madeira do chão (o recorte antigo): eles SAEM, e o chão de verdade aparece no lugar.
    if (sat > 0.2 && (h < 0.12 || h > 0.95)) return null;
    // O CONTORNO E A LISTA DE DENTRO são do tapete, num cinza arroxeado fora do tom da sálvia: ficavam sem tingir e, no
    // tapete azul ou rosa, viravam uma linha de outra cor (relato dele, 17/10/2026). Eles recebem o tom novo direto.
    if (sat > 0.06 && Math.abs(h - 0.158) > 0.07) h = alvo.h;
    else h = (((h - 0.158 + alvo.h) % 1) + 1) % 1;
    sat = Math.min(1, sat * alvo.s);
    const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - sat), q = v * (1 - f * sat), t = v * (1 - (1 - f) * sat);
    const [R, G, B] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
    return [R * 255, G * 255, B * 255];
  }
  const tingidos = new Map();
  function tingir(p) {
    const cor = CORES.tapete && CORES.tapete !== 'salvia' ? corDoTapete(CORES.tapete) : null;
    if (!cor) return p;
    let porCor = tingidos.get(p);
    // (a cor livre, arrastada no seletor, faz uma cor nova a cada passo: o guardado não cresce sem fim)
    if (!porCor || Object.keys(porCor).length > 12) { porCor = {}; tingidos.set(p, porCor); }
    if (porCor[CORES.tapete]) return porCor[CORES.tapete];
    const movel = new Uint8ClampedArray(p.movel);
    for (let k = 0; k < W * W; k++) if (movel[k * 4 + 3]) {
      const novo = tingirPixel(movel[k * 4], movel[k * 4 + 1], movel[k * 4 + 2], cor);
      if (!novo) { movel[k * 4 + 3] = 0; continue; }
      movel[k * 4] = novo[0]; movel[k * 4 + 1] = novo[1]; movel[k * 4 + 2] = novo[2];
    }
    return (porCor[CORES.tapete] = { ...p, movel });
  }
  // O TAPETE MEXIDO: o desenho é levado pelo chão, ponto a ponto (ele é plano, então girar é só girar a textura).
  const cacheDoTapete = new Map();
  function tapeteEm(c, lado) {
    const chave = c.join(',') + '|' + lado;
    if (cacheDoTapete.has(chave)) return cacheDoTapete.get(chave);
    const orig = pecas.tapete, [oc0, oc1] = origemPintada('tapete').c; // onde ele está na pintura (desde 16/10 a arrumação de fábrica é outra)
    const movel = new Uint8ClampedArray(W * W * 4), peColuna = new Int16Array(W).fill(-1);
    let y0 = W;
    for (let k = 0; k < W * W; k++) {
      if (casa[k] < 0) continue;
      let a = mapaU[k] - c[0], b = mapaV[k] - c[1];
      for (let r = 0; r < lado; r++) [a, b] = [-b, a];
      const [sx, sy] = ponto(oc0 + a, oc1 + b), X = Math.floor(sx), Y = Math.floor(sy);
      if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
      const s = (Y * W + X) * 4;
      if (!orig.movel[s + 3]) continue;
      for (let q = 0; q < 4; q++) movel[k * 4 + q] = orig.movel[s + q];
      peColuna[k % W] = Math.max(peColuna[k % W], (k / W) | 0); y0 = Math.min(y0, (k / W) | 0);
    }
    const p = { id: 'tapete', movel, sombra: VAZIA, topo: y0, peColuna, centroTopo: 0 };
    if (cacheDoTapete.size > 8) cacheDoTapete.clear();
    cacheDoTapete.set(chave, p);
    return p;
  }
  const luz = (x, y) => { const i = (Math.round(y) * W + Math.round(x)) * 4; return (diaBorrado[i] + diaBorrado[i + 1] + diaBorrado[i + 2]) / 3; };

  // A grade em pixel: a casa de cada pixel do chão; a borda é onde a casa muda.
  const casa = new Int16Array(W * W).fill(-1);
  let casaSuja = false; // a planta mudou: a placa recebe a casa de novo
  const preencherCasa = () => { casa.fill(-1); casaSuja = true; for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const [u, v] = uvRapido(x + 0.5, y + 0.5);
    if (u >= 0 && v >= 0 && u < N && v < N && ehDoChao(Math.floor(u), Math.floor(v))) casa[y * W + x] = Math.floor(u) * N + Math.floor(v);
  } };
  preencherCasa();

  const VISTO = new Uint8Array(W * W); // os pixels que o móvel pego desenhou neste quadro (para o contorno)
  const dono = new Array(W * W).fill(''), donoObj = new Array(W * W).fill(''), baseDonoObj = new Array(W * W).fill('');
  window.ondeEsta = (id) => { let sx = 0, sy = 0, n = 0; for (let k = 0; k < W * W; k++) if (dono[k] === id) { sx += k % W; sy += (k / W) | 0; n++; } return n ? [sx / n, sy / n] : null; }; // para o teste

  // ============================== O COELHO (ver e2e/pixel-art/personagem/README.md) ==============================
  // Provisório: o coelho do recado (faixa de 18 quadros, de frente). O pé é a âncora: o meio da última linha do quadro
  // fica no ponto do chão. Direção nas 4 diagonais da tela; aqui, sem o desenho de cada uma, espelha-se para "oeste"
  // e escurece-se para "de costas", só para VER a direção. A arte de verdade não espelha (a lição da poltrona).
  const QUADROS = 18, fw = im.coelho.width / QUADROS, fh = im.coelho.height;
  const folha = dados(im.coelho, null, im.coelho.width, fh);
  // AS ANIMAÇÕES: cada quadro decodificado uma vez. A ÂNCORA é do PRIMEIRO quadro de cada animação e direção (o meio da
  // última linha com desenho): de pé, é o pé; sentado, é o assento. Fixa na animação inteira, para o coelho não tremer.
  // (uma função desde 10/11/2026: os outros corpos do coelho de cada um passam pela mesma conta; ver animDaReceita)
  async function montarAnim(ANIMACOES) {
  await Promise.all(Object.values(ANIMACOES).flatMap((porDir) => Object.values(porDir).flat()).map((src) => carregar(src)));
  const ANIM = {};
  for (const [nome, porDir] of Object.entries(ANIMACOES)) {
    ANIM[nome] = {};
    for (const [d, srcs] of Object.entries(porDir)) {
      const quadros = [];
      for (const src of srcs) {
        const img = await carregar(src), w = img.width, h = img.height;
        const px = dados(img, null, w, h);
        let cx = 0, cy = 0, nq = 0;
        for (let k = 0; k < w * h; k++) if (px[k * 4 + 3] > 127) { cx += k % w; cy += (k / w) | 0; nq++; }
        quadros.push({ px, w, h, cx: cx / Math.max(1, nq), cy: cy / Math.max(1, nq) });
      }
      const q0 = quadros[0];
      let fundo = 0, sx = 0, n = 0;
      for (let k = 0; k < q0.w * q0.h; k++) if (q0.px[k * 4 + 3] > 127) fundo = Math.max(fundo, (k / q0.w) | 0);
      for (let x = 0; x < q0.w; x++) for (let y = fundo - 3; y <= fundo; y++) if (q0.px[(y * q0.w + x) * 4 + 3] > 127) { sx += x; n++; }
      let topo = q0.h; for (let k = 0; k < q0.w * q0.h; k++) if (q0.px[k * 4 + 3] > 127) { topo = (k / q0.w) | 0; break; }
      ANIM[nome][d] = { quadros, peX: sx / Math.max(1, n), peY: fundo, topo };
      // VARRENDO, a palha desce à frente e abaixo dos pés: o pixel mais baixo é a vassoura. O pé é o do parado (a mesma
      // câmera, os pés no mesmo lugar do quadro). No do PixelLab (09/11/2026) o quadro do varrendo é MAIOR que o do parado
      // (160 ou 144 contra 132: a vassoura não cabia), crescido por igual em volta do coelho, medido pela cabeça: o pé é o
      // do parado mais a metade da diferença. No 3D os quadros são do mesmo tamanho e a conta dá zero.
      if (nome === 'varrendo' && ANIM.parado?.[d]) {
        const p = ANIM.parado[d], p0 = p.quadros[0];
        Object.assign(ANIM[nome][d], { peX: p.peX + (q0.w - p0.w) / 2, peY: p.peY + (q0.h - p0.h) / 2 });
      }
      // (só quando o sofá usa o mesmo desenho do sentado; a pose própria do sofá tem a âncora dela, a última linha)
      if (nome === 'sentado-sofa' && ANIM.sentado?.[d] && srcs[0] === ANIMACOES.sentado?.[d]?.[0]) Object.assign(ANIM[nome][d], { peX: ANIM.sentado[d].peX, peY: ANIM.sentado[d].peY });
      // DEITADO, a âncora é o meio do corpo (ele fica estendido sobre a cama, não de pé num ponto).
      if (nome.startsWith('dormindo') || nome === 'lendo') {
        let x0 = q0.w, x1 = 0, y0 = q0.h, y1 = 0;
        for (let k = 0; k < q0.w * q0.h; k++) if (q0.px[k * 4 + 3] > 127) { const x = k % q0.w, y = (k / q0.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        ANIM[nome][d] = { quadros, peX: (x0 + x1) / 2, peY: (y0 + y1) / 2, topo: y0 };
      }
    }
  }
  return ANIM;
  }
  const ANIM_DO_MASCOTE = await montarAnim(ANIMACOES);
  // o coelho da cena: no quarto, o de quem mora (a receita dele, definirCoelhoDoQuarto); no salão, o do balcão (o mascote)
  let ANIM = ANIM_DO_MASCOTE;
  // A direção que falta numa animação: a do mesmo lado (de frente ↔ de frente), e por fim a pose parada.
  const PAR = { sudeste: 'sudoeste', sudoeste: 'sudeste', nordeste: 'noroeste', noroeste: 'nordeste' };
  function quadrosDe(nome, d, A = ANIM) {
    const a = A[nome] ?? {};
    return a[d] ?? a[PAR[d]] ?? (d.startsWith('n') ? a.sudoeste ?? a.sudeste : a.noroeste ?? a.nordeste) ?? A.parado[d] ?? A.parado.sudeste;
  }
  // ============================== O COELHO DE CADA UM (10/11/2026) ==============================
  // Pedido dele: "um ecossistema integrado". O coelho que cada pessoa monta no criador (Aparência → Avatar) é o dela aqui: no
  // quarto, o de quem mora (o app manda a receita, já lida por receitaDe: a do criador, senão a sugestão do coelho pronto,
  // senão o mascote); no salão, o de cada pessoa na call. O coelho do balcão continua o mascote.
  // O DESENHO é a mesma conta do criador (web/src/coelho/montar.ts), quadro a quadro: os quadros do corpo, o pelo e a roupa
  // trocados pelo mapa de classes (pelo = 1, roupa = 2) com o tom de referência do quadro 0 da direção, e por cima a bandana e
  // o boné, pintados uma vez por direção e postos no lugar medido em cada quadro (ou ausentes: deitado, ou onde a cabeça
  // mudou de forma). A luz da noite e o resto da cena trabalham sobre o quadro já pintado, como com o mascote.
  // Cada animação de cada receita é pintada na PRIMEIRA vez que é pedida (e guardada); os outros corpos (os quadros, os
  // mapas e as camadas) vêm de um pacote à parte, baixado só quando alguém na cena tem aquele corpo.
  const COR_DA_RECEITA = /^#[0-9a-f]{6}$/;
  // a receita que chega do app, conferida de novo (ela é desenhada aqui): corpo e acessório que a cena não conhece somem
  function receitaConferida(r) {
    if (!RECEITAS_NA_CENA || !r || typeof r !== 'object' || !CORPOS_DA_CENA[r.corpo]) return null;
    const cor = (c) => (typeof c === 'string' && COR_DA_RECEITA.test(c.toLowerCase()) ? c.toLowerCase() : null);
    const acc = (a) => (typeof a === 'string' && CORPOS_DA_CENA[r.corpo].camadas[a] ? a : null);
    const cabeca = acc(r.cabeca), pescoco = acc(r.pescoco), rosto = acc(r.rosto);
    return { corpo: r.corpo, pelo: cor(r.pelo), roupa: cor(r.roupa), cabeca, cabecaCor: cabeca ? cor(r.cabecaCor) : null, pescoco, pescocoCor: pescoco ? cor(r.pescocoCor) : null, rosto, rostoCor: rosto ? cor(r.rostoCor) : null };
  }
  const chaveDaReceita = (r) => (r ? [r.corpo, r.pelo, r.roupa, r.cabeca, r.cabecaCor, r.pescoco, r.pescocoCor, r.rosto, r.rostoCor].join('|') : '');
  const ehOMascote = (r) => !r || (r.corpo === 'mascote' && !r.pelo && !r.roupa && !r.cabeca && !r.pescoco && !r.rosto);
  const DIRS_DOS_DADOS = ['south-east', 'south-west', 'north-east', 'north-west', 'south', 'west', 'north', 'east'];
  const tirasDeMapa = [], corposDaCena = new Map();
  // Um corpo: as animações (pela mesma montarAnim do mascote: a mesma âncora), o que cada quadro precisa e as camadas.
  function corpoDaCena(corpo) {
    let p = corposDaCena.get(corpo);
    if (!p) {
      p = (async () => {
        const C = CORPOS_DA_CENA[corpo], srcs = {}, meta = {};
        for (const [nome, porDir] of Object.entries(C.animacoes)) {
          srcs[nome] = {}; meta[nome] = {};
          for (const [d, is] of Object.entries(porDir)) { const qs = is.map((i) => C.quadros[i]); srcs[nome][d] = qs.map((q) => QUADROS_DO_COELHO[q[0]]); meta[nome][d] = qs; }
        }
        const usadas = [...new Set(Object.values(meta).flatMap((porDir) => Object.values(porDir).flat().map((q) => q[1])))];
        const lerTira = async (t) => {
          if (tirasDeMapa[t]) return;
          const img = await carregar(TIRAS_DE_MAPA[t]), px = dados(img, null, img.width, img.height), cls = new Uint8Array(img.width * img.height);
          for (let k = 0; k < cls.length; k++) cls[k] = Math.round(px[k * 4] / 80);
          tirasDeMapa[t] = { w: img.width, cls };
        };
        const camadas = {};
        const lerCamada = async (acc, d, src) => { const img = await carregar(src); (camadas[acc] ??= {})[d] = { px: dados(img, null, img.width, img.height), w: img.width, h: img.height }; };
        const [anim] = await Promise.all([corpo === 'mascote' ? ANIM_DO_MASCOTE : montarAnim(srcs), ...usadas.map(lerTira),
          ...Object.entries(C.camadas).flatMap(([acc, porDir]) => Object.entries(porDir).map(([d, src]) => lerCamada(acc, d, src)))]);
        return { anim, meta, camadas };
      })();
      p.catch(() => corposDaCena.delete(corpo));
      corposDaCena.set(corpo, p);
    }
    return p;
  }
  // A TROCA DE PALETA, igual à do criador (montar.ts): o tom de cada pixel em relação ao tom do meio da classe vira o mesmo
  // tom da cor escolhida (abaixo do meio escurece até 25%, acima clareia em direção ao branco).
  const lumDe = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
  const rgbDe = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function rampa(alvo, k) {
    if (k <= 1) return alvo.map((c) => c * (0.25 + 0.75 * k));
    const t = Math.min(1, (k - 1) * 1.1);
    return alvo.map((c) => c + (255 - c) * t);
  }
  function recolorir(d, sel, alvo, refFixa) {
    let ref = refFixa;
    if (!ref) {
      const ls = [];
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 20 && sel(i >> 2)) ls.push(lumDe(d[i], d[i + 1], d[i + 2]));
      ls.sort((a, b) => a - b);
      ref = ls[ls.length >> 1] || 1;
    }
    const a = rgbDe(alvo);
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] <= 20 || !sel(i >> 2)) continue;
      const [r, g, b] = rampa(a, lumDe(d[i], d[i + 1], d[i + 2]) / ref);
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  const camadasPintadas = new Map();
  function camadaPintada(base, corpo, acc, dir, cor) {
    const k = [corpo, acc, dir, cor].join('|');
    if (!camadasPintadas.has(k)) {
      const o = base.camadas[acc]?.[dir];
      let c = null;
      if (o) { const px = new Uint8ClampedArray(o.px); if (cor) recolorir(px, () => true, cor); c = { px, w: o.w, h: o.h }; }
      camadasPintadas.set(k, c);
    }
    return camadasPintadas.get(k);
  }
  // m: [o quadro, a tira do mapa, x na tira, ref do pelo, ref da roupa, { acessório: [dx, dy] } ou 0, a direção do arquivo]
  function pintarQuadro(q, m, base, r) {
    const px = new Uint8ClampedArray(q.px), T = tirasDeMapa[m[1]], x0 = m[2], w = q.w;
    const classe = (c) => (j) => T.cls[((j / w) | 0) * T.w + x0 + (j % w)] === c;
    if (r.pelo) recolorir(px, classe(1), r.pelo, m[3]);
    if (r.roupa) recolorir(px, classe(2), r.roupa, m[4]);
    // a bandana antes do boné (o boné fica por cima, como no criador); "por cima" como o drawImage do criador
    for (const [acc, cor] of [[r.pescoco, r.pescocoCor], [r.rosto, r.rostoCor], [r.cabeca, r.cabecaCor]]) {
      const onde = acc && m[5] ? m[5][acc] : null;
      // [dx, dy] com a camada do parado daquela direção, ou [dx, dy, "estado-<pose>/<direção>"] com a da pose deitada
      const cam = onde && camadaPintada(base, r.corpo, acc, onde[2] ?? DIRS_DOS_DADOS[m[6]], cor);
      if (!cam) continue;
      for (let y = 0; y < cam.h; y++) {
        const Y = y + onde[1]; if (Y < 0 || Y >= q.h) continue;
        for (let x = 0; x < cam.w; x++) {
          const s = (y * cam.w + x) * 4, a = cam.px[s + 3] / 255; if (!a) continue;
          const X = x + onde[0]; if (X < 0 || X >= w) continue;
          const d = (Y * w + X) * 4, da = px[d + 3] / 255, oa = a + da * (1 - a);
          for (let c = 0; c < 3; c++) px[d + c] = (cam.px[s + c] * a + px[d + c] * da * (1 - a)) / oa;
          px[d + 3] = oa * 255;
        }
      }
    }
    return { ...q, px };
  }
  function pintarEntrada(b, ms, base, r) {
    if (!b || !ms || ms.length !== b.quadros.length) return b;
    const quadros = b.quadros.map((q, i) => pintarQuadro(q, ms[i], base, r)), q0 = quadros[0];
    let topo = q0.h; for (let k = 0; k < q0.w * q0.h; k++) if (q0.px[k * 4 + 3] > 127) { topo = (k / q0.w) | 0; break; }
    return { ...b, quadros, topo };
  }
  // A VIRADA com acessório: as poses de frente, de costas e de lado (sul, oeste, norte, leste) não têm a camada pintada, e o
  // boné sumiria por um quadro a cada virada. Ali, a diagonal mais perto.
  const VIRADA_COM_ACESSORIO = { sul: 'sudeste', oeste: 'sudoeste', norte: 'noroeste', leste: 'nordeste' };
  function animPintado(base, r) {
    const comAcc = !!(r.cabeca || r.pescoco || r.rosto), feitos = new Map(), out = {};
    for (const [nome, porDir] of Object.entries(base.anim)) out[nome] = new Proxy(porDir, { get(t, d) {
      if (typeof d !== 'string' || !(d in t)) return t[d];
      const diag = VIRADA_COM_ACESSORIO[d], semAcc = !base.meta[nome]?.[d]?.[0]?.[5];
      const dd = comAcc && diag && semAcc && t[diag] ? diag : d, k = nome + '|' + dd;
      if (!feitos.has(k)) feitos.set(k, pintarEntrada(t[dd], base.meta[nome]?.[dd], base, r));
      return feitos.get(k);
    } });
    return out;
  }
  const animsDasReceitas = new Map(), receitasPedidas = new Map();
  // O desenho de uma receita, pronto para quadrosDe; null enquanto o corpo carrega (pede, e redesenha quando chegar).
  function animDaReceita(r) {
    if (ehOMascote(r)) return ANIM_DO_MASCOTE;
    const k = chaveDaReceita(r);
    if (animsDasReceitas.has(k)) return animsDasReceitas.get(k);
    esperarReceita(r);
    return null;
  }
  function esperarReceita(r) {
    if (ehOMascote(r)) return Promise.resolve(ANIM_DO_MASCOTE);
    const k = chaveDaReceita(r);
    if (!receitasPedidas.has(k)) receitasPedidas.set(k, corpoDaCena(r.corpo).then((base) => animPintado(base, r), (e) => { console.warn('o corpo do coelho não carregou:', r.corpo, e); return ANIM_DO_MASCOTE; })
      .then((a) => { animsDasReceitas.set(k, a); if (CENA === 'salao') { pecasDasPessoas.clear(); assinaturaCena = ''; desenhar(); } return a; }));
    return receitasPedidas.get(k);
  }
  // O coelho de uma pessoa do salão (sem receita, o mascote).
  const animDaPessoa = (p) => animDaReceita(receitaConferida(p?.coelho));
  // O COELHO DO QUARTO: o de quem mora. Até o corpo chegar, o de antes (o app só mostra o quarto depois: ver "arrumado").
  let receitaDoQuarto = null, versaoDoCoelho = 0;
  function definirCoelhoDoQuarto(r0) {
    if (CENA !== 'quarto') return Promise.resolve();
    const r = receitaConferida(r0), k = chaveDaReceita(r);
    receitaDoQuarto = r;
    return esperarReceita(r).then((a) => {
      if (chaveDaReceita(receitaDoQuarto) !== k || ANIM === a) return;
      ANIM = a; versaoDoCoelho++; desenhar();
    });
  }
  window.receitaDoTeste = (r) => definirCoelhoDoQuarto(r); // para o teste (no salão, cada pessoa leva a dela: pessoasDoTeste)
  // O mascote: um quadro por direção. O pé é o meio da última linha com desenho (a âncora do README).
  const mascote = {};
  for (const d of ['sudeste', 'sudoeste', 'nordeste', 'noroeste']) {
    const img = im['mascote-' + d], w = img.width, h = img.height, px = dados(img, null, w, h);
    let fundo = 0, sx = 0, n = 0;
    for (let k = 0; k < w * h; k++) if (px[k * 4 + 3] > 127) fundo = Math.max(fundo, (k / w) | 0);
    for (let x = 0; x < w; x++) for (let y = fundo - 3; y <= fundo; y++) if (px[(y * w + x) * 4 + 3] > 127) { sx += x; n++; }
    mascote[d] = { px, w, h, peX: sx / Math.max(1, n), peY: fundo };
  }
  // ============================== O BICHO DO QUARTO: O GATO (09/11/2026) ==============================
  // Dívida de arte do CLAUDE.md ("um gatinho olhando a janela"), refeita no mesmo dia a pedido dele: "ele ficar encarando a
  // parede é estranho; um mascote no quarto, com ações dele, mais um elemento customizável; se a janela estiver ABERTA, ele
  // pode ir de vez em quando em direção dela e olhar para a rua". Então ele é o BICHO do quarto, com vida própria:
  // - os LUGARES dele: enrolado no tapete, nos pés da cama, no pufe ou na poltrona (quando o coelho não está neles), ou
  //   sentado num canto livre do chão; e, de vez em quando, no PEITORIL da janela grande, olhando a rua (mais vezes com ela
  //   aberta). Nunca no que o coelho está usando (a cama, o pufe, a poltrona): se o coelho vai a ele, o gato sai;
  // - ANDA pela grade desviando dos móveis e do coelho (fica em pé, anda, e senta ao chegar; nos móveis, um pulinho), e
  //   PARADO dorme, senta, se lambe, mexe o rabo; tudo devagar (pausas longas). Se o coelho chega perto, ele vai para outro lugar;
  // - o CLIQUE nele: se espreguiça e senta, de onde estiver;
  // - "menos movimento" no sistema: ele troca de pose e de lugar sem andar; sem foco na janela, nada anda (o relógio dele é o
  //   do laço do coelho, que para em pausa);
  // - é uma PEÇA do Editar como as outras: guarda e põe de volta pelo catálogo ("m" + "gato"), e a escolha mora em
  //   cores.pet ('gato', ou 'nenhum' guardado), que o servidor já guarda e confere: quem visita vê o mesmo bicho. Outros
  //   bichos e pelagens, no futuro, são mais um valor de cores.pet (PETS) e as pastas deles.
  // Arte: personagem/gato.mjs (o PixelLab, quadro 48). É desenhado VIVO a cada quadro, como a cadeira, por profundidade.
  const PETS = ['gato'];
  // O NOME DELE (09/11/2026, pedido dele: o bicho ganha nome no Guarda-roupa do app). Mora na arrumação (nomeDoPet, que o
  // servidor limpa e confere: até 20 letras) e aparece na etiqueta ao passar o mouse nele, também para quem visita.
  let NOME_DO_PET = '';
  const GATO = {};
  for (const [nome, porDir] of Object.entries(GATO_QUADROS)) {
    GATO[nome] = {};
    for (const [d, srcs] of Object.entries(porDir)) {
      const quadros = [];
      for (const src of srcs) { const img = await carregar(src); quadros.push({ px: dados(img, null, img.width, img.height), w: img.width, h: img.height }); }
      GATO[nome][d] = quadros;
    }
  }
  // O QUADRO DAS ANIMAÇÕES É MAIOR (relato dele, 09/11/2026: "gato se teleportando na transição entre a última animação e
  // o quadro final"): as poses paradas têm 48 × 48, mas o PixelLab devolve cada animação num quadro maior (56 a 76 px), com
  // a pose de partida deslocada lá dentro (o deitar de frente, 14 px para a direita e 6 para baixo). Desenhadas pelo canto
  // de cima, como as paradas, a animação inteira saía deslocada e, no fim, ele pulava de volta. O deslocamento de cada
  // animação e direção é MEDIDO: o primeiro quadro dela é a pose de partida (pixel a pixel, conferido em 09/11/2026), então
  // é onde ela casa com a pose parada; vai em q.ox, q.oy, e o desenho o desconta.
  const PARTIDA_DO_GATO = { sentar: 'em-pe', andando: 'em-pe', pulo: 'em-pe', agachar: 'em-pe', mirar: 'agachado', saltar: 'agachado', esfregar: 'em-pe', amassar: 'em-pe', bocejar: 'sentado', deitar: 'sentado', rabo: 'sentado', lambendo: 'sentado', respira: 'dormindo', acordar: 'dormindo' };
  const caixaAlfa = (q) => { let x0 = q.w, y0 = q.h; for (let k = 0; k < q.w * q.h; k++) if (q.px[k * 4 + 3] > 127) { const x = k % q.w, y = (k / q.w) | 0; if (x < x0) x0 = x; if (y < y0) y0 = y; } return [x0, y0]; };
  const alfa = (q, x, y) => x >= 0 && y >= 0 && x < q.w && y < q.h && q.px[(y * q.w + x) * 4 + 3] > 127;
  for (const [nome, de] of Object.entries(PARTIDA_DO_GATO)) for (const [d, qs] of Object.entries(GATO[nome] ?? {})) {
    const ref = GATO[de]?.[d]?.[0], q = qs[0];
    if (!ref || !q) continue;
    const [ax, ay] = caixaAlfa(q), [bx, by] = caixaAlfa(ref);
    let melhor = [Infinity, ax - bx, ay - by];
    for (let ey = -3; ey <= 3; ey++) for (let ex = -3; ex <= 3; ex++) {
      const ox = ax - bx + ex, oy = ay - by + ey; let erro = 0;
      for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) if (alfa(q, x, y) !== alfa(ref, x - ox, y - oy)) erro++;
      if (erro < melhor[0]) melhor = [erro, ox, oy];
    }
    for (const f of qs) { f.ox = melhor[1]; f.oy = melhor[2]; }
  }
  // A CABEÇA de cada quadro (onde o balão aponta): o alto do desenho e o meio das 6 linhas de cima, já sem o deslocamento.
  for (const porDir of Object.values(GATO)) for (const qs of Object.values(porDir)) for (const q of qs) {
    q.ox ??= 0; q.oy ??= 0;
    let topo = -1, sx = 0, n = 0;
    for (let y = 0; y < q.h && (topo < 0 || y < topo + 6); y++) for (let x = 0; x < q.w; x++) if (alfa(q, x, y)) { if (topo < 0) topo = y; sx += x; n++; }
    q.cabeca = [sx / Math.max(1, n) - q.ox, Math.max(0, topo) - q.oy];
  }
  // A âncora é a MESMA em todas as poses de uma direção (o quadro é o mesmo, 48 × 48): o pé da pose sentada, para ele não
  // pular de uma animação para a outra.
  const PE_DO_GATO = {};
  for (const [d, [q]] of Object.entries(GATO.sentado ?? {})) {
    let fundo = 0, sx = 0, n = 0;
    for (let k = 0; k < q.w * q.h; k++) if (q.px[k * 4 + 3] > 127) fundo = Math.max(fundo, (k / q.w) | 0);
    for (let x = 0; x < q.w; x++) for (let y = fundo - 2; y <= fundo; y++) if (q.px[(y * q.w + x) * 4 + 3] > 127) { sx += x; n++; }
    PE_DO_GATO[d] = [sx / Math.max(1, n), fundo];
  }
  const temPet = () => CENA === 'quarto' && !!GATO.sentado && (CORES.pet ?? 'gato') === 'gato';
  // O ESTADO: onde (u, v, sobe: px acima do chão), para onde olha, a pose parada ('sentado' | 'dormindo' | 'em-pe'), o
  // caminho, o lugar escolhido e a animação de uma vez que está tocando ({ nome, t0, depois, entao, avesso }). "t" é o
  // relógio dele (s), que só anda com a página em uso.
  const gato = { u: 5.5, v: 5.5, sobe: 0, dir: 'sudeste', pose: 'dormindo', caminho: [], lugar: null, anim: null, t: 0, ate: 6, pulo: null, posto: false };
  const MS_DO_GATO = { andando: 110, sentar: 120, lambendo: 140, deitar: 130, acordar: 90, respira: 520, rabo: 150, pulo: 90, agachar: 110, mirar: 110, saltar: 90, esfregar: 130, amassar: 150, bocejar: 120 };
  // O PULO (relato dele, 09/11/2026: "poderia ter animação dele pegando impulso para a janela; atualmente ele apenas teleporta
  // para a janela"): a animação do PixelLab (gato.mjs passagem pulo, de em pé a em pé) em três tempos. O primeiro terço dos
  // quadros é o IMPULSO, parado no chão (agacha e empurra); o do meio é o VOO, e é o código que leva o gato pelo arco, do
  // lugar de saída ao de chegada (subindo um pouco acima do destino antes de cair nele); o último terço é o POUSO, já lá.
  // Na descida, o mesmo (o arco só cai). Sem a animação (ou com menos movimento), só o arco, como antes.
  // O IMPULSO DE VERDADE (pedido dele, mesmo dia: o gato se prepara para o salto?): para SUBIR, ele primeiro AGACHA (o corpo
  // cola no chão), MIRA uns instantes (o traseiro balança, os olhos no alvo) e então SALTA do agachado (gato.mjs: agachar, mirar
  // e saltar, a partir do estado "agachado"); o salto é dividido em terços como o pulo. Para DESCER (e no susto), o pulo de
  // antes, sem preparar: gato pula do móvel sem mirar. O roteiro é uma lista de trechos; o do voo é o que o arco percorre.
  const ESPELHO_DO_GATO = { sudeste: 'sudoeste', sudoeste: 'sudeste', nordeste: 'noroeste', noroeste: 'nordeste' };
  const quadrosDoGato = (nome, d) => GATO[nome]?.[d] ?? GATO[nome]?.[ESPELHO_DO_GATO[d]];
  const MIRA_DO_PULO = 0.8; // s mirando antes de saltar
  function tempoDoPulo(p) {
    const d = p.dir ?? gato.dir, ms = (nome) => (MS_DO_GATO[nome] ?? 100) / 1000, voo = 0.3 + Math.abs(p.para[2] - p.de[2]) / 200;
    const ag = quadrosDoGato('agachar', d), mi = quadrosDoGato('mirar', d), sa = quadrosDoGato('saltar', d), pu = quadrosDoGato('pulo', d);
    const segs = [];
    let salto = null;
    if (p.para[2] > p.de[2] + 4 && ag && sa) {
      segs.push({ nome: 'agachar', qs: ag, o: 0, dur: ag.length * ms('agachar') });
      if (mi) segs.push({ nome: 'mirar', qs: mi, o: 0, dur: Math.max(MIRA_DO_PULO, mi.length * ms('mirar')), laco: true });
      salto = { nome: 'saltar', qs: sa };
    } else if (pu) salto = { nome: 'pulo', qs: pu };
    if (salto) {
      const n = salto.qs.length, t3 = Math.floor(n / 3), m = ms(salto.nome);
      segs.push({ nome: salto.nome, qs: salto.qs.slice(0, t3), o: 0, dur: t3 * m }, { nome: salto.nome, qs: salto.qs.slice(t3, n - t3), o: t3, dur: voo, voo: true }, { nome: salto.nome, qs: salto.qs.slice(n - t3), o: n - t3, dur: (n - t3 - t3 > 0 ? t3 : 0) * m });
    } else segs.push({ voo: true, dur: voo });
    let impulso = 0;
    for (const sg of segs) { if (sg.voo) break; impulso += sg.dur; }
    return { segs, impulso, voo, total: segs.reduce((a, sg) => a + sg.dur, 0) };
  }
  // O quadro do pulo agora: o voo pela fração do arco; o resto pelo relógio (a mira em laço).
  function quadroDoPulo(p, dt0) {
    const { segs } = tempoDoPulo(p);
    let t = dt0;
    for (let j = 0; j < segs.length; j++) {
      const sg = segs[j];
      if (t >= sg.dur && j < segs.length - 1) { t -= sg.dur; continue; }
      if (!sg.qs?.length) return null;
      const n = sg.qs.length, i = sg.voo ? Math.min(n - 1, Math.floor((t / sg.dur) * n)) : sg.laco ? Math.floor((t * 1000) / MS_DO_GATO[sg.nome]) % n : Math.min(n - 1, Math.floor((t * 1000) / MS_DO_GATO[sg.nome]));
      return [sg.qs[Math.max(0, i)], sg.nome + (sg.o + Math.max(0, i))];
    }
    return null;
  }
  // Para onde ele pula: a diagonal do salto (u para baixo-esquerda é sudoeste; v para baixo-direita, sudeste), ou a de agora.
  const direcaoDoPulo = (de, para) => { const du = para[0] - de[0], dv = para[1] - de[1]; return Math.hypot(du, dv) < 0.15 ? gato.dir : Math.abs(du) >= Math.abs(dv) ? (du > 0 ? 'sudoeste' : 'nordeste') : (dv > 0 ? 'sudeste' : 'noroeste'); };
  const VELOCIDADE_DO_GATO = 0.9; // casas por segundo: devagar
  const sorte = (a, b) => a + Math.random() * (b - a);
  // A casa livre para o gato: chão, sem móvel em pé (o tapete não conta) e sem o coelho.
  function livreParaGato(i, j) {
    if (i < 0 || j < 0 || i >= N || j >= N || !ehDoChao(i, j)) return false;
    if (Math.floor(coelho.u) === i && Math.floor(coelho.v) === j) return false;
    if (coelho.caminho.slice(0, 2).some(([ci, cj]) => ci === i && cj === j)) return false; // (por onde o coelho vai passar)
    return semMovel(i, j);
  }
  function caminhoDoGato(de, alvos) {
    const alvo = new Set(alvos.map(([i, j]) => i * N + j)), veio = new Map([[de[0] * N + de[1], -1]]), fila = [de[0] * N + de[1]];
    for (let q = 0; q < fila.length; q++) {
      const k = fila[q];
      if (alvo.has(k)) { const r = []; for (let x = k; x !== -1; x = veio.get(x)) r.unshift([Math.floor(x / N), x % N]); return r; }
      const i = Math.floor(k / N), j = k % N;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const b = (i + di) * N + j + dj; if (!veio.has(b) && livreParaGato(i + di, j + dj)) { veio.set(b, k); fila.push(b); } }
    }
    return null;
  }
  // As casas livres em volta de um pé (de onde se pula para o móvel).
  const emVoltaDoGato = ([u0, u1, v0, v1]) => { const r = []; for (let i = Math.floor(u0) - 1; i <= Math.ceil(u1); i++) for (let j = Math.floor(v0) - 1; j <= Math.ceil(v1); j++) { const dentro = i + 0.5 > u0 && i + 0.5 < u1 && j + 0.5 > v0 && j + 0.5 < v1; if (!dentro && livreParaGato(i, j)) r.push([i, j]); } return r; };
  const DIAGONAIS_DO_GATO = ['sudeste', 'sudoeste', 'nordeste', 'noroeste'];
  // DE FRENTE PARA QUEM OLHA (relato dele, 09/11/2026: "o gato poderia olhar mais para o usuário: eu só vejo as costas
  // dele"): parado, sentado ou deitado, ele fica de frente (sudeste ou sudoeste) quase sempre; de costas, só olhando a janela
  // (o vidro está atrás dele) e, de vez em quando, no chão (olhando o quarto, para não parecer de cera).
  const deFrente = () => (Math.random() < 0.5 ? 'sudeste' : 'sudoeste');
  const quaseSempreDeFrente = () => (Math.random() < 0.9 ? deFrente() : DIAGONAIS_DO_GATO[2 + Math.floor(Math.random() * 2)]);
  // A JANELA (relato dele, 09/11/2026: "o esperado seria ele subir e ficar na janela encarando a rua"): ele PULA no
  // PEITORIL da janela grande (a original, a única com o banco fundo) e senta ou deita ali, virado para o vidro. Aberta, ele
  // vai mais vezes; fechada, também vai (olhar pelo vidro é coisa de gato); com a cortina fechada, não (ficaria por cima
  // dela). As outras janelas não têm onde subir: ele não vai a elas, e nunca fica no chão encarando a parede.
  const PEITORIL = { sobe: 48, fundo: 0.3 };
  // (o meio da almofada fica um pouco à frente do centro do pé: posto no centro, ele deitava em cima da borda de trás)
  const ALMOFADA_DA_CAMINHA = 4, DENTRO_DA_CAMINHA = 3; // px acima do chão: a almofada dentro da borda (medido no desenho) // a altura do banco (px) e onde ele senta (casas a partir da parede), medidos
  const janelaAbertaParaGato = () => aberta && !fechada && !!TIPOS_JANELA[JAN.tipo]?.abre;
  function lugarDaJanelaParaGato() {
    const T = TIPOS_JANELA[JAN.tipo];
    if (JAN.tipo !== 'original' || fechada || !T) return null;
    const meio = JAN.v + (T.ocupa[0] + T.ocupa[1]) / 2, r = recuoDe(JAN.parede, meio);
    const olha = JAN.parede === 'direita' ? 'nordeste' : 'noroeste', meia = Math.max(0.5, (T.ocupa[1] - T.ocupa[0]) / 2 - 0.6);
    for (const d of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      if (Math.abs(d) > meia) continue;
      const a = meio + d, onde = JAN.parede === 'direita' ? [r + PEITORIL.fundo, a] : [a, r + PEITORIL.fundo];
      // um móvel encostado embaixo da janela tapa o peitoril (e o gato ficava dentro dele: a auditoria de sobreposição, 09/11/2026)
      if (!semMovel(Math.floor(onde[0]), Math.floor(onde[1]))) continue;
      // de onde ele pula: a casa do chão logo na frente, ou a seguinte
      const ao = [0, 1].map((k) => (JAN.parede === 'direita' ? [Math.floor(r) + k, Math.floor(a)] : [Math.floor(a), Math.floor(r) + k])).filter(([i, j]) => livreParaGato(i, j));
      if (ao.length) return { id: 'janela', jan: assinaturaDaJanela(), onde, sobe: PEITORIL.sobe, sobre: null, ao, olha, pose: Math.random() < 0.3 ? 'dormindo' : 'sentado', quanto: sorte(20, 45), janela: true, peso: janelaAbertaParaGato() ? 4 : 1.5 };
    }
    return null;
  }
  // O QUE O COELHO ESTÁ USANDO (ou indo usar) não é lugar do gato (relato dele, 09/11/2026: "o gato na cama atravessa o
  // coelho deitado"): a cama, o pufe, a poltrona.
  const doCoelho = (id) => coelho.destino === id;
  // Os LUGARES dele agora: { id, onde: [u, v], sobe, sobre (o móvel), ao (casas de chegada), olha, pose, quanto (s), peso }.
  function lugaresDoGato() {
    const r = [];
    // no TAPETE (uma casa livre em cima dele): enrolado dormindo
    if (ARR.tapete) {
      const pe = peDe('tapete'), casas = [];
      for (let i = Math.floor(pe[0]); i < Math.ceil(pe[1]); i++) for (let j = Math.floor(pe[2]); j < Math.ceil(pe[3]); j++) if (livreParaGato(i, j)) casas.push([i, j]);
      if (casas.length) { const [i, j] = casas[Math.floor(Math.random() * casas.length)]; r.push({ id: 'tapete', onde: [i + 0.5, j + 0.5], sobe: 0, ao: [[i, j]], olha: deFrente(), pose: 'dormindo', quanto: sorte(40, 90), peso: 3 }); }
    }
    // nos PÉS DA CAMA (o lado oposto à cabeceira), em cima do colchão
    if (ARR.cama) {
      const olhaC = ORIENTA[ARR.cama.lado], [fu, fv] = VET[olhaC], pe = peMedidoDe('cama'), eixoU = fu !== 0;
      const pes = eixoU ? (fu > 0 ? pe[1] : pe[0]) : (fv > 0 ? pe[3] : pe[2]);
      const onde = eixoU ? [pes - fu * 0.55, (pe[2] + pe[3]) / 2 + 0.25] : [(pe[0] + pe[1]) / 2 + 0.25, pes - fv * 0.55];
      const ao = emVoltaDoGato(peDe('cama'));
      if (ao.length && !doCoelho('cama')) r.push({ id: 'cama', movel: assinaturaDoMovel('cama'), onde, sobe: 30, sobre: 'cama', ao, olha: deFrente(), pose: 'dormindo', quanto: sorte(50, 110), peso: 3 });
    }
    // na CAMINHA DELE (09/11/2026): é o lugar preferido para dormir, enrolado de frente; a almofada fica uns px acima do chão,
    // e ele é desenhado logo depois dela (chaveDoGato). As cópias ("caminha-gato~2") valem igual.
    for (const id of Object.keys(ARR).filter((x) => tipoDe(x) === 'caminha-gato')) {
      const ao = emVoltaDoGato(peDe(id));
      if (ao.length) r.push({ id: 'caminha:' + id, movel: assinaturaDoMovel(id), onde: [ARR[id].c[0] + 0.1, ARR[id].c[1] + 0.1], sobe: ALMOFADA_DA_CAMINHA, sobre: id, ao, olha: deFrente(), pose: 'dormindo', quanto: sorte(60, 140), peso: 6 });
    }
    // no PUFE e na POLTRONA (de frente para a tela), quando o coelho não está neles
    if (ARR.pufe && !doCoelho('pufe')) { const ao = emVoltaDoGato(peDe('pufe')); if (ao.length) r.push({ id: 'pufe', movel: assinaturaDoMovel('pufe'), onde: [...ARR.pufe.c], sobe: 26, sobre: 'pufe', ao, olha: deFrente(), pose: 'sentado', quanto: sorte(20, 50), peso: 2 }); }
    if (ARR.poltrona && !doCoelho('poltrona') && ORIENTA[ARR.poltrona.lado].startsWith('s')) { const ao = emVoltaDoGato(peDe('poltrona')); if (ao.length) r.push({ id: 'poltrona', movel: assinaturaDoMovel('poltrona'), onde: [...ARR.poltrona.c], sobe: 14, sobre: 'poltrona', ao, olha: ORIENTA[ARR.poltrona.lado], pose: 'dormindo', quanto: sorte(40, 90), peso: 2 }); }
    // num CANTO livre do chão: sentado, olhando em volta
    { const casas = todasAsCasas().filter(([i, j]) => livreParaGato(i, j) && Math.hypot(i + 0.5 - coelho.u, j + 0.5 - coelho.v) > 1.5);
      if (casas.length) { const [i, j] = casas[Math.floor(Math.random() * casas.length)]; r.push({ id: 'chao', onde: [i + 0.5, j + 0.5], sobe: 0, ao: [[i, j]], olha: quaseSempreDeFrente(), pose: 'sentado', quanto: sorte(15, 35), peso: 1 }); } }
    const lj = lugarDaJanelaParaGato();
    if (lj) r.push(lj);
    return r;
  }
  // O LUGAR NO COELHO (09/11/2026, pedido dele: "esfregar-se no coelho"): uma casa livre colada na dele, e o gato encosta
  // (a meia casa dele), virado para ele. Só com o coelho PARADO no chão (nem andando, nem na cama, na cadeira ou no pufe), e
  // nunca com menos movimento (ele não anda). Não é lugar para ficar: uns segundos, e ele segue.
  function lugarNoCoelho() {
    if (semAndar || coelho.pose !== 'parado' || coelho.destino || coelho.caminho.length) return null;
    const ci = Math.floor(coelho.u), cj = Math.floor(coelho.v);
    const casas = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([di, dj]) => [ci + di, cj + dj]).filter(([i, j]) => livreParaGato(i, j));
    if (!casas.length) return null;
    casas.sort((a, b) => Math.hypot(a[0] + 0.5 - gato.u, a[1] + 0.5 - gato.v) - Math.hypot(b[0] + 0.5 - gato.u, b[1] + 0.5 - gato.v));
    const [i, j] = casas[0], du = coelho.u - (i + 0.5), dv = coelho.v - (j + 0.5), d = Math.hypot(du, dv) || 1;
    const olha = Math.abs(du) >= Math.abs(dv) ? (du > 0 ? 'sudoeste' : 'nordeste') : (dv > 0 ? 'sudeste' : 'noroeste');
    return { id: 'coelho', onde: [coelho.u - (du / d) * 0.55, coelho.v - (dv / d) * 0.55], sobe: 0, ao: [[i, j]], olha, pose: 'sentado', quanto: sorte(4, 8), peso: 0, esfrega: true };
  }
  // Uma animação de uma vez; ao fim, a pose "depois" e a função "entao". Sem a arte (ou com menos movimento), já no fim.
  const tocarGato = (nome, depois, entao, avesso = false) => {
    if (semAndar || !GATO[nome]) { if (depois) gato.pose = depois; entao?.(); return; }
    gato.anim = { nome, t0: gato.t, depois, entao, avesso };
  };
  // Ir para um lugar: em pé (dormindo, antes se espreguiça), anda, pula no móvel, senta, e fica a pose do lugar.
  function irGato(lugar) {
    if (!lugar) return;
    gato.lugar = lugar; gato.vaiDormir = false;
    const chegar = () => {
      gato.u = lugar.onde[0]; gato.v = lugar.onde[1]; gato.sobe = lugar.sobe; gato.dir = lugar.olha; gato.caminho = []; gato.pose = 'sentado';
      // no lugar de dormir, fica sentado uns segundos e então deita
      if (lugar.pose === 'dormindo') { gato.vaiDormir = true; gato.ate = gato.t + sorte(4, 8); } else gato.ate = gato.t + lugar.quanto;
    };
    if (semAndar) { chegar(); return; }
    const de = [Math.floor(gato.u), Math.floor(gato.v)];
    const comecar = () => {
      const saida = livreParaGato(...de) ? de : todasAsCasas().filter(([i, j]) => livreParaGato(i, j)).sort((a, b) => Math.hypot(a[0] - de[0], a[1] - de[1]) - Math.hypot(b[0] - de[0], b[1] - de[1]))[0];
      const c = saida && caminhoDoGato(saida, lugar.ao);
      if (!c) { gato.lugar = null; gato.pose = 'sentado'; if (!gato.sobe) gato.dir = deFrente(); gato.ate = gato.t + sorte(5, 10); return; }
      gato.pose = 'em-pe';
      gato.aoChegar = () => {
        const fim = () => {
          gato.dir = lugar.olha;
          // NO COELHO, ele se esfrega na perna dele (duas vezes) antes de sentar, com um coração de vez em quando
          if (lugar.esfrega && GATO.esfregar) { if (Math.random() < 0.6) balaoNoGato('coracao'); tocarGato('esfregar', 'em-pe', () => tocarGato('esfregar', 'em-pe', () => tocarGato('sentar', 'sentado', chegar))); return; }
          tocarGato('sentar', 'sentado', chegar);
        };
        if (lugar.sobe > 0) gato.pulo = { de: [gato.u, gato.v, 0], para: [lugar.onde[0], lugar.onde[1], lugar.sobe], t0: gato.t, depois: fim };
        // (o lugar fora do meio da casa, como o encostado no coelho: anda até ele, em vez de saltar para lá)
        else if (Math.hypot(lugar.onde[0] - gato.u, lugar.onde[1] - gato.v) > 0.2) { gato.caminho = [[lugar.onde[0], lugar.onde[1]]]; gato.aoChegar = fim; }
        else { gato.u = lugar.onde[0]; gato.v = lugar.onde[1]; fim(); }
      };
      const andar = () => { gato.caminho = c.slice(1).map(([i, j]) => [i + 0.5, j + 0.5]); if (!gato.caminho.length) { const f = gato.aoChegar; gato.aoChegar = null; f(); } };
      // descer do móvel: um pulinho até a primeira casa; no chão, um passo até o meio dela
      if (gato.sobe > 0) gato.pulo = { de: [gato.u, gato.v, gato.sobe], para: [c[0][0] + 0.5, c[0][1] + 0.5, 0], t0: gato.t, depois: andar };
      else { gato.caminho = c.map(([i, j]) => [i + 0.5, j + 0.5]); }
    };
    const levantar = () => tocarGato('sentar', 'em-pe', comecar, true); // (o sentar ao contrário)
    if (gato.pose === 'dormindo') tocarGato('acordar', 'sentado', levantar); else levantar();
  }
  // Escolhe o próximo lugar, sorteado pelo peso, sem repetir o de agora.
  function proximoLugarDoGato() {
    const ls = lugaresDoGato().filter((l) => l.id !== gato.lugar?.id);
    if (!ls.length) return null;
    let s = Math.random() * ls.reduce((a, l) => a + l.peso, 0);
    for (const l of ls) { s -= l.peso; if (s <= 0) return l; }
    return ls[ls.length - 1];
  }
  // O MÓVEL GANHA DO GATO (relato dele, 09/11/2026: "se eu arrastar um móvel para onde já tem um personagem, nada impede
  // que eu cometa essa sobreposição"). Arrastado, girado, guardado, desfeito ou relido do servidor: se o gato ficou DENTRO
  // de um móvel (no chão, numa casa que agora é do pé de outro), no ar (o móvel em que ele estava foi para outro lugar ou
  // foi guardado; a janela do peitoril andou) ou com um móvel no caminho, ele pula para a casa livre mais perto e escolhe
  // outro lugar logo depois. Com menos movimento, já aparece lá. Nunca impede o arraste: quem sai é o gato.
  // Devolve true quando agiu (o passo para ali).
  function tirarGatoDeCima() {
    if (gato.pulo || arrastando || viva) return false; // (no ar ele já está indo; com o móvel na mão, espera o encaixe)
    const l = gato.lugar, casa = [Math.floor(gato.u), Math.floor(gato.v)];
    let fora = null;
    if (gato.sobe > 0) {
      if (l?.janela) { if (l.jan !== assinaturaDaJanela() || !semMovel(...casa)) fora = 'no-ar'; } // (a janela andou, ou um móvel tapou o peitoril)
      else if (l?.sobre && l.movel !== undefined && l.movel !== assinaturaDoMovel(l.sobre)) fora = 'no-ar';
    } else if (!semMovel(...casa)) fora = 'dentro';
    else if (gato.caminho.some(([u, v]) => !semMovel(Math.floor(u), Math.floor(v)))) fora = 'caminho';
    if (!fora) return false;
    gato.anim = null; gato.caminho = []; gato.aoChegar = null; gato.vaiDormir = false;
    const sentar = () => { gato.lugar = null; gato.pose = 'sentado'; gato.dir = deFrente(); gato.ate = gato.t + sorte(1, 3); };
    // só o caminho bloqueado, e a casa dele está livre: termina o passo no meio dela e escolhe de novo
    if (fora === 'caminho') {
      if (semAndar) { gato.u = casa[0] + 0.5; gato.v = casa[1] + 0.5; sentar(); }
      else { gato.caminho = [[casa[0] + 0.5, casa[1] + 0.5]]; gato.aoChegar = sentar; }
      return true;
    }
    const livres = todasAsCasas().filter(([i, j]) => livreParaGato(i, j));
    const [i, j] = livres.sort((a, b) => Math.hypot(a[0] + 0.5 - gato.u, a[1] + 0.5 - gato.v) - Math.hypot(b[0] + 0.5 - gato.u, b[1] + 0.5 - gato.v))[0] ?? [];
    if (i == null) return false;
    if (semAndar) { gato.u = i + 0.5; gato.v = j + 0.5; gato.sobe = 0; sentar(); }
    else { gato.pulo = { de: [gato.u, gato.v, gato.sobe], para: [i + 0.5, j + 0.5, 0], t0: gato.t, depois: sentar }; balaoNoGato('susto', true); }
    return true;
  }
  // O PASSO (do laço do coelho, que para em pausa): dt em segundos.
  function passoDoGato(dt) {
    if (!temPet()) return;
    gato.t += dt;
    if (!gato.posto) {
      // ao abrir: já está num lugar (o tapete, se houver), na pose dele, sem chegar andando
      gato.posto = true;
      const ls = lugaresDoGato(), l = ls.find((x) => x.id.startsWith('caminha:')) ?? ls.find((x) => x.id === 'tapete') ?? ls.find((x) => x.id !== 'janela');
      if (l) { const s0 = semAndar; semAndar = true; irGato(l); semAndar = s0; gato.vaiDormir = false; gato.pose = l.pose; gato.ate = gato.t + sorte(10, 25); }
      gato.janelaAntes = janelaAbertaParaGato();
      return;
    }
    // os balões: o que passou do tempo sai; a JANELA QUE ABRE assusta quem está acordado (o barulho da rua)
    if (gato.balao && gato.t >= gato.balao.ate) gato.balao = null;
    if (tirarGatoDeCima()) return;
    { const ab = janelaAbertaParaGato(); if (ab && !gato.janelaAntes && gato.pose !== 'dormindo') balaoNoGato('susto', true); gato.janelaAntes = ab; }
    if (gato.anim) {
      const qs = GATO[gato.anim.nome]?.[gato.dir] ?? Object.values(GATO[gato.anim.nome] ?? {})[0], n = qs?.length ?? 0;
      if ((gato.t - gato.anim.t0) * 1000 / (MS_DO_GATO[gato.anim.nome] ?? 120) >= n) { const a = gato.anim; gato.anim = null; if (a.depois) gato.pose = a.depois; if (a.depois === 'dormindo') gato.respiraT0 = gato.t; a.entao?.(); } // (a respiração começa do primeiro quadro, o que casa com o fim do deitar)
      return;
    }
    if (gato.pulo) {
      const p = gato.pulo;
      if (!p.dir) { p.dir = direcaoDoPulo(p.de, p.para); gato.dir = p.dir; }
      const tp = tempoDoPulo(p), dt0 = gato.t - p.t0, f = Math.max(0, Math.min(1, (dt0 - tp.impulso) / tp.voo));
      // o arco: a reta entre os dois, mais uma lomba que passa um pouco do mais alto dos dois (subir num móvel é saltar acima dele)
      const lomba = 10 + Math.max(0, p.para[2] - p.de[2]) * 0.25;
      gato.u = p.de[0] + (p.para[0] - p.de[0]) * f; gato.v = p.de[1] + (p.para[1] - p.de[1]) * f;
      gato.sobe = p.de[2] + (p.para[2] - p.de[2]) * f + Math.sin(Math.PI * f) * lomba;
      if (dt0 >= tp.total) { gato.pulo = null; gato.sobe = p.para[2]; gato.u = p.para[0]; gato.v = p.para[1]; p.depois?.(); }
      return;
    }
    if (gato.caminho.length) {
      const [tu, tv] = gato.caminho[0], du = tu - gato.u, dv = tv - gato.v, d = Math.hypot(du, dv), passo = VELOCIDADE_DO_GATO * dt;
      if (d > 1e-3) gato.dir = Math.abs(du) >= Math.abs(dv) ? (du > 0 ? 'sudoeste' : 'nordeste') : (dv > 0 ? 'sudeste' : 'noroeste');
      if (d <= passo) { gato.u = tu; gato.v = tv; gato.caminho.shift(); if (!gato.caminho.length) { const f = gato.aoChegar; gato.aoChegar = null; f?.(); } }
      else { gato.u += (du / d) * passo; gato.v += (dv / d) * passo; }
      return;
    }
    // O COELHO VAI USAR O MÓVEL EM QUE ELE ESTÁ: ele sai na hora (sem esperar a vez), para os dois nunca se atravessarem.
    if (gato.lugar?.sobre && doCoelho(gato.lugar.sobre)) { gato.fugiuEm = gato.t; gato.lugar = { ...gato.lugar, id: 'saindo' }; balaoNoGato('susto', true); irGato(proximoLugarDoGato()); return; }
    // O COELHO CHEGOU PERTO (no chão): ele vai para outro lugar (com o susto).
    if (gato.sobe === 0 && gato.lugar?.id !== 'coelho' && Math.hypot(coelho.u - gato.u, coelho.v - gato.v) < 0.75 && gato.t > (gato.fugiuEm ?? -9) + 4) { gato.fugiuEm = gato.t; balaoNoGato('susto', true); irGato(proximoLugarDoGato()); return; }
    // O coelho passa PERTO e ele está em cima de um móvel (ali não foge), acordado: o coração, de vez em quando.
    if (gato.sobe > 0 && gato.pose !== 'dormindo' && Math.hypot(coelho.u - gato.u, coelho.v - gato.v) < 1.6 && gato.t > (gato.carinhoEm ?? -99) + 40) { gato.carinhoEm = gato.t; if (Math.random() < 0.5) balaoNoGato('coracao'); }
    // Parado, sentado: um balão sozinho de vez em quando (~1 a cada 40 s; no peitoril com a janela aberta, a nota: a rua).
    if (gato.pose === 'sentado' && Math.random() < dt / 40) balaoNoGato(gato.lugar?.janela && janelaAbertaParaGato() ? 'nota' : 'pontos');
    // A cortina fechou (ou a janela virou outra, sem peitoril) com ele no peitoril: vai embora logo.
    if (gato.lugar?.janela && (fechada || JAN.tipo !== 'original') && gato.ate > gato.t + 2) gato.ate = gato.t + 2;
    if (gato.t < gato.ate) return;
    // A HORA DE MUDAR: no lugar de dormir, ele deita; dormindo, acorda e fica, ou muda de lugar; sentado, se lambe, ou muda (e
    // a janela aberta chama de vez em quando).
    // (no tapete e na caminha, antes de deitar, às vezes ele AMASSA PÃOZINHO: levanta, amassa e senta de novo)
    if (gato.vaiDormir) {
      gato.vaiDormir = false; gato.ate = gato.t + (gato.lugar?.quanto ?? 60);
      const macio = gato.lugar && (gato.lugar.id === 'tapete' || gato.lugar.id.startsWith('caminha:'));
      if (macio && GATO.amassar && !semAndar && Math.random() < 0.55) tocarGato('sentar', 'em-pe', () => tocarGato('amassar', 'em-pe', () => tocarGato('amassar', 'em-pe', () => tocarGato('sentar', 'sentado', () => tocarGato('deitar', 'dormindo')))), true);
      else tocarGato('deitar', 'dormindo');
      return;
    }
    // (acordado, às vezes ele BOCEJA)
    if (gato.pose === 'dormindo') { if (Math.random() < 0.4) { tocarGato('acordar', 'sentado', () => { if (Math.random() < 0.5 && GATO.bocejar && gato.dir.startsWith('s')) tocarGato('bocejar', 'sentado'); }); gato.ate = gato.t + sorte(8, 16); } else irGato(proximoLugarDoGato()); return; }
    const lj = !gato.lugar?.janela && Math.random() < (janelaAbertaParaGato() ? 0.35 : 0.12) ? lugarDaJanelaParaGato() : null;
    if (lj) { irGato(lj); return; }
    if (Math.random() < 0.3 && GATO.lambendo) { tocarGato('lambendo', 'sentado'); gato.ate = gato.t + sorte(6, 12); return; }
    // (o bocejo só de frente: de costas, a boca aberta não se lê e virava um borrão branco na nuca)
    if (gato.pose === 'sentado' && gato.dir.startsWith('s') && Math.random() < 0.15 && GATO.bocejar) { tocarGato('bocejar', 'sentado'); gato.ate = gato.t + sorte(6, 12); return; }
    // ESFREGAR-SE NO COELHO (pedido dele, mesmo dia): de vez em quando, com o coelho parado no chão, ele vai até ele
    if (Math.random() < 0.18 && gato.t > (gato.esfregouEm ?? -99) + 60) { const lc = lugarNoCoelho(); if (lc) { gato.esfregouEm = gato.t; irGato(lc); return; } }
    irGato(proximoLugarDoGato());
  }
  // O CLIQUE: ele se espreguiça e senta, de onde estiver (o espreguiçar começa deitado e acaba sentado). Andando, nada.
  function acordarGato() {
    if (gato.anim || gato.caminho.length || gato.pulo || !temPet()) return;
    gato.vaiDormir = false;
    tocarGato('acordar', 'sentado');
    balaoNoGato('coracao', true); // o carinho
    gato.ate = gato.t + sorte(10, 18);
    desenhar();
  }
  // OS BALÕES DELE (09/11/2026, pedido dele: "adicionamos zzz e demais ações para o gato? talvez reutilizar os assets de
  // balões com emoções"): os balõezinhos das reações da chamada, 16 × 16, em cima da cabeça, sem ampliar nem suavizar.
  // - zzz: dormindo e parado, 3 s a cada 7 (com menos movimento, fica, parado);
  // - coração: o clique (o carinho) e, de vez em quando, o coelho passando perto dele em cima de um móvel;
  // - !: o susto, quando o coelho chega perto (e ele sai) ou vai usar o móvel em que ele está, e a janela que abre;
  // - …: parado, sentado, uma vez a cada ~40 s; no peitoril com a janela aberta, a nota (a rua).
  // CALMO: um balão por vez, e os que vêm sozinhos (sem clique nem susto) esperam ~15 s depois do anterior.
  // Desenhado por cima da luz (como o balão de fala do coelho); o que está na frente do gato o esconde (inteiro).
  const BALOES_DO_GATO = {}; // (os mesmos do coelho do quarto)
  for (const [nome, src] of Object.entries(BALOES_DO_QUARTO)) { const img = await carregar(src); BALOES_DO_GATO[nome] = { px: dados(img, null, img.width, img.height), w: img.width, h: img.height }; }
  const DURACAO_DO_BALAO = { coracao: 2.2, susto: 1.4, nota: 2.6, pontos: 2.6 };
  function balaoNoGato(nome, forcar = false) {
    if (!BALOES_DO_GATO[nome] || !temPet()) return;
    if (!forcar && (gato.balao || gato.t < (gato.balaoLivre ?? 0))) return;
    const dur = DURACAO_DO_BALAO[nome] ?? 2;
    gato.balao = { nome, t0: gato.t, ate: gato.t + dur };
    gato.balaoLivre = gato.t + dur + 15;
  }
  // O balão agora e o quanto ele sobe (px): nasce 2 px abaixo e sobe ao lugar; o zzz flutua 1 px, devagar.
  function balaoAgoraDoGato() {
    let nome = null, t0 = 0;
    if (gato.balao && gato.t < gato.balao.ate) ({ nome, t0 } = gato.balao);
    else if (gato.pose === 'dormindo' && !gato.anim && !gato.caminho.length && !gato.pulo && BALOES_DO_GATO.zzz) {
      if (semAndar) return { nome: 'zzz', dy: 0 };
      const c = gato.t % 7; if (c < 3) { nome = 'zzz'; t0 = gato.t - c; }
    }
    if (!nome) return null;
    if (semAndar) return { nome, dy: 0 };
    const idade = gato.t - t0, entra = idade < 0.25 ? (idade < 0.12 ? 2 : 1) : 0;
    return { nome, dy: entra + (nome === 'zzz' && idade >= 0.25 ? Math.floor(idade / 0.8) % 2 : 0) };
  }
  // Pinta o balão em px (a imagem já com a luz), pela cabeça do quadro dele; um contorno escuro e leve em volta, para o
  // branco se ler na parede creme e no lençol. A PROFUNDIDADE é do balão inteiro, nunca pixel a pixel (o zzz cortado pelo
  // braço da poltrona, o coração pela folha da planta, não se liam): com mais de um quarto dele atrás do que está na frente
  // do gato, ele não aparece; senão, aparece inteiro. De noite, um pouco mais escuro (o branco puro ofuscava no quarto escuro).
  function pintarBalaoDoGato(px, ga, r) {
    const b = ga.balao, im = b && BALOES_DO_GATO[b.nome];
    if (!im) return;
    const bx = Math.round(ga.X0 + ga.q.ox + ga.q.cabeca[0] - im.w / 2), by = ga.Y0 + ga.q.oy + ga.q.cabeca[1] - im.h - 1 + b.dy;
    const cheio = (x, y) => x >= 0 && y >= 0 && x < im.w && y < im.h && im.px[(y * im.w + x) * 4 + 3] > 127;
    let n = 0, atras = 0;
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
      if (!cheio(x, y)) continue;
      const X = bx + x, Y = by + y; n++;
      if (X < 0 || Y < 0 || X >= W || Y >= W) { atras++; continue; }
      const d = Y * W + X;
      if (eMovel[d] && dono[d] !== 'gato' && chaveDoPixel[d] > ga.chaveDeDesenho) atras++;
    }
    if (atras * 4 > n) return;
    const f = modo === 'noite' ? 0.8 : 1;
    for (let y = -1; y <= im.h; y++) for (let x = -1; x <= im.w; x++) {
      const X = bx + x, Y = by + y;
      if (X < r[0] || Y < r[1] || X >= r[2] || Y >= r[3]) continue;
      const k = (Y * W + X) * 4;
      if (cheio(x, y)) { const s = (y * im.w + x) * 4; px[k] = im.px[s] * f; px[k + 1] = im.px[s + 1] * f; px[k + 2] = im.px[s + 2] * f; px[k + 3] = 255; }
      else if (cheio(x - 1, y) || cheio(x + 1, y) || cheio(x, y - 1) || cheio(x, y + 1)) for (let c = 0; c < 3; c++) px[k + c] = px[k + c] * 0.55 + [44, 30, 26][c] * 0.45;
    }
  }
  // O quadro dele agora: [desenho, chave] (a chave entra na assinatura do quadro, para ele redesenhar só quando muda).
  function quadroDoGato() {
    const d = gato.dir, so = (nome) => GATO[nome]?.[d] ?? GATO[nome]?.[{ sudeste: 'sudoeste', sudoeste: 'sudeste', nordeste: 'noroeste', noroeste: 'nordeste' }[d]];
    if (gato.anim) {
      const qs = so(gato.anim.nome);
      if (qs) { const i = Math.min(qs.length - 1, Math.floor((gato.t - gato.anim.t0) * 1000 / (MS_DO_GATO[gato.anim.nome] ?? 120))), k = gato.anim.avesso ? qs.length - 1 - i : i; return [qs[k], gato.anim.nome + k + d]; }
    }
    if (gato.caminho.length && !semAndar) { const qs = so('andando'); if (qs) { const i = Math.floor(gato.t * 1000 / MS_DO_GATO.andando) % qs.length; return [qs[i], 'w' + i + d]; } }
    if (gato.pulo && !semAndar) { const r = quadroDoPulo(gato.pulo, gato.t - gato.pulo.t0); if (r) return [r[0], 'p' + r[1] + d]; }
    if (gato.pose === 'em-pe' || gato.pulo) return [(so('em-pe') ?? so('sentado'))[0], 'e' + d];
    // (o AGACHADO como pose parada: a animação "agachar" é reutilizável, e quem a toca pode deixá-lo agachado)
    if (gato.pose === 'agachado') return [(so('agachado') ?? so('em-pe'))[0], 'a' + d];
    if (gato.pose === 'dormindo') { const qs = so('respira'); if (qs && !semAndar) { const i = Math.floor(Math.max(0, gato.t - (gato.respiraT0 ?? 0)) * 1000 / MS_DO_GATO.respira) % qs.length; return [qs[i], 'z' + i + d]; } return [(so('dormindo') ?? so('sentado'))[0], 'z' + d]; }
    // sentado: o rabo, uma vez a cada ~6 s
    const qs = so('rabo'), dentro = (gato.t * 1000) % 6000, i = Math.floor(dentro / MS_DO_GATO.rabo);
    if (qs && !semAndar && dentro > 1500 && i < qs.length) return [qs[i], 'r' + i + d];
    return [so('sentado')[0], 's' + d];
  }
  // A profundidade dele: no chão, o pé; em cima de um móvel, logo na frente do desenho do móvel (lido da cena montada).
  let chaveDoMovelDoGato = { id: null, assin: '', chave: 0 };
  function chaveDoGato(gy) {
    const sobre = gato.sobe > 0 ? (gato.lugar?.sobre ?? null) : null;
    if (!sobre) return gy + 2;
    // NA CAMINHA ele fica DENTRO: a borda da frente passa na frente dele, a de trás fica atrás (a profundidade do meio dela)
    if (tipoDe(sobre) === 'caminha-gato' && !gato.pulo) return gy + DENTRO_DA_CAMINHA;
    if (chaveDoMovelDoGato.id !== sobre || chaveDoMovelDoGato.assin !== assinaturaCena) {
      let m = 0; for (let k = 0; k < W * W; k++) if (baseDono[k] === sobre && baseChave[k] > m) m = baseChave[k];
      chaveDoMovelDoGato = { id: sobre, assin: assinaturaCena, chave: m };
    }
    return Math.max(gy + 2, chaveDoMovelDoGato.chave + 1);
  }
  // GUARDAR E PÔR o bicho (o catálogo do Editar: grupo "m", id "gato"): mora em cores.pet.
  function alternarPet() {
    if (soVer || CENA !== 'quarto' || !GATO.sentado) return;
    CORES = { ...CORES, pet: temPet() ? 'nenhum' : 'gato' };
    if (temPet()) { gato.posto = false; gato.anim = null; gato.caminho = []; gato.pulo = null; }
    guardarCores(); desenhar();
  }
  window.gatoDoTeste = (o) => { if (o) Object.assign(gato, o); return { u: gato.u, v: gato.v, sobe: gato.sobe, dir: gato.dir, pose: gato.pose, lugar: gato.lugar?.id ?? null, anim: gato.anim?.nome ?? null, andando: gato.caminho.length > 0, pet: temPet(), balao: balaoAgoraDoGato()?.nome ?? null }; }; // para o teste
  window.balaoNoGatoDoTeste = (nome) => { gato.balaoLivre = 0; balaoNoGato(nome, true); desenhar(); }; // para o teste
  window.tocarGatoDoTeste = (lista) => { gato.anim = null; gato.caminho = []; gato.pulo = null; const tocar = (k) => { if (k < lista.length) tocarGato(lista[k][0], lista[k][1] ?? gato.pose, () => tocar(k + 1), !!lista[k][2]); }; tocar(0); }; // para o teste (e os GIFs): [[nome, depois, avesso], ...] em seguida
  window.irGatoDoTeste = (id, andando) => { const l = id === 'janela' ? lugarDaJanelaParaGato() : id === 'coelho' ? lugarNoCoelho() : lugaresDoGato().find((x) => x.id === id); if (l && andando) { gato.anim = null; gato.caminho = []; gato.pulo = null; irGato(l); return true; } if (l) { gato.anim = null; gato.caminho = []; gato.pulo = null; const s0 = semAndar; semAndar = true; irGato(l); semAndar = s0; if (l.pose === 'dormindo') { gato.vaiDormir = false; gato.pose = 'dormindo'; } } return !!l; }; // para o teste
  window.passoDoGatoDoTeste = (dt) => { passoDoGato(dt); desenhar(); }; // para o teste (o relógio dele, sem esperar)
  window.alternarPetDoTeste = () => alternarPet(); // para o teste
  window.coelhoOndeDoTeste = () => [coelho.u, coelho.v]; // para o teste (o gato colado nele, na auditoria)
  const coelho = { u: 6.5, v: 6.5, dir: 'sudeste', pose: 'parado', caminho: [], destino: null, quadro: 0 };
  // A AUDITORIA VISUAL (e2e/pixel-art/auditoria-visual.mjs, window.coelhoDoTeste): a animação, o quadro e o ponto da
  // transição forçados. null no uso normal.
  let FORCAR = null;
  let estado = 'atoa', falando = false, semAndar = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A casa ocupada: o pé dos móveis fixos (menos o tapete), e o pufe e a poltrona (2 × 2 em volta do cruzamento).
  const livre = (i, j) => {
    if (!ehDoChao(i, j)) return false;
    // A fileira junto da parede da janela (u = 0) é onde descem as cortinas e o peitoril, pintados na parede: ali o
    // coelho parecia atravessar a cortina (relato de 14/10/2026).
    // (só com a janela original, a de cortinas até o chão, e na parede onde ela estiver)
    if (JAN.tipo === 'original' && (JAN.parede === 'direita' ? i === 0 : j === 0)) return false;
    return semMovel(i, j);
  };
  // A casa é do chão e o meio dela não está no pé de nenhum móvel em pé (o tapete não conta). A regra comum do coelho, do
  // gato e da turma do salão (livre e livreParaGato acrescentam as delas).
  function semMovel(i, j) {
    if (!ehDoChao(i, j)) return false;
    const cu = i + 0.5, cv = j + 0.5;
    return !Object.keys(ARR).some((id) => { if (ehDeitado(id)) return false; const pe = peDe(id); return cu > pe[0] && cu < pe[1] && cv > pe[2] && cv < pe[3]; });
  }
  // O móvel (ou a janela) como estava quando o personagem foi para ele: mudou, ele não está mais em cima de nada.
  function assinaturaDoMovel(id) { return ARR[id] ? JSON.stringify(ARR[id]) : null; }
  function assinaturaDaJanela() { return JSON.stringify([JAN.tipo, JAN.parede, JAN.v]); }
  const todasAsCasas = () => [...Array(N * N).keys()].map((k) => [Math.floor(k / N), k % N]);
  // OS PONTOS SÃO DO MÓVEL: calculados de onde ele está AGORA (arrastou, o ponto foi junto; girou, o olhar mudou).
  // "ao": as casas do chão de onde se chega; "onde": onde o pé fica (null = fica na casa de chegada); "sobe": quantos px
  // acima do chão (o assento); "frente": a posição na ordem de desenho (logo depois do móvel, por cima dele).
  // No pufe ele senta PERTO DA BORDA do lado para onde olha (no meio, a distância até a beirada virava um salto).
  function assentoNoPufe() {
    // A borda é a do lado por onde ele SUBIU: virar no pufe muda para onde ele olha, não onde está sentado (relato de
    // 14/10/2026: virando para trás, ele pulava para a outra borda).
    const o = coelho.ladoDoPufe ?? coelho.olharNoPufe ?? 'sudeste', vet = { sudoeste: [1, 0], sudeste: [0, 1], nordeste: [-1, 0], noroeste: [0, -1] }[o];
    return [ARR.pufe.c[0] + vet[0] * 0.3, ARR.pufe.c[1] + vet[1] * 0.3];
  }
  // NA CADEIRA DO COMPUTADOR: ele senta com ela puxada para trás (P0) e então ela rola até a mesa com ele. O lugar de
  // chegada (as casas de onde se chega) é o da beirada em P0; sentado, ele vai onde a cadeira for.
  // A DIREÇÃO DE UM ÂNGULO DA CADEIRA, nas 8 do coelho (a mesma ordem das vistas dela: 0 = sudoeste, 90° = sudeste…).
  const DIR_DO_ANGULO = ['sudoeste', 'sul', 'sudeste', 'leste', 'nordeste', 'norte', 'noroeste', 'oeste'];
  const dirDoAngulo = (th) => DIR_DO_ANGULO[((Math.round(th / (Math.PI / 4)) % 8) + 8) % 8];
  // SENTAR NA CADEIRA COMO GENTE (relato dele, 18/10/2026: "ele atravessa a cadeira e senta nela; o correto seria ele
  // rotacionar nela, sentar e então se aproximar do PC"). A cadeira sai da mesa VIRADA PARA O QUARTO, e a frente do assento
  // fica do lado de onde o coelho vem; ele senta de frente para o quarto; a cadeira gira com ele até o computador (ele
  // acompanha, direção por direção, pelas 8 poses de sentado); e só então ela rola até a mesa. Levantar é o contrário.
  // As fases (coelho.cadeiraFase): null ou 'sentar' (a cadeira virada para o quarto), 'girando' (ele sentado, seguindo o
  // ângulo dela, a cada quadro) e 'mesa' (na mesa, a pose de mexer no computador). Antes ela ficava virada para a mesa, a
  // frente do assento caía entre ela e o computador, e ele atravessava a cadeira para chegar lá.
  function pontoDaCadeira() {
    const L = lugarNaMesa(), fase = coelho.cadeiraFase;
    const thRef = fase === 'girando' || fase === 'mesa' ? cadeira.th : L.th + Math.PI;
    const olha = dirDoAngulo(thRef);
    const beira = [L.P0[0] + Math.round(Math.cos(thRef)) * 0.7, L.P0[1] + Math.round(Math.sin(thRef)) * 0.7];
    const perto = todasAsCasas().filter(([i, j]) => livre(i, j)).sort((a, b) => Math.hypot(a[0] + 0.5 - beira[0], a[1] + 0.5 - beira[1]) - Math.hypot(b[0] + 0.5 - beira[0], b[1] + 0.5 - beira[1]));
    // A pose ao computador é ancorada pelo fim do desenho, e sentado com as pernas para a frente esse ponto não é o meio
    // do assento: ele ficava para trás e fora da cadeira (relato de 14/10/2026). O lugar dele é um pouco à frente do
    // meio dela, para onde ela olha AGORA (girando, ele vai junto).
    const ou = Math.cos(cadeira.th), ov = Math.sin(cadeira.th);
    return { ao: perto.slice(0, 1), onde: [cadeira.u + ou * AVANCO_NA_CADEIRA, cadeira.v + ov * AVANCO_NA_CADEIRA], sobe: SOBE_CADEIRA, pose: 'sentado', olha, sobre: 'cadeira', atras: olha.startsWith('n') };
  }
  function pontos() {
    const vizinhas = (u0, u1, v0, v1) => {
      const r = [];
      for (let i = Math.floor(u0) - 1; i <= Math.ceil(u1); i++) for (let j = Math.floor(v0) - 1; j <= Math.ceil(v1); j++) {
        const dentro = i + 0.5 > u0 && i + 0.5 < u1 && j + 0.5 > v0 && j + 0.5 < v1;
        if (!dentro && livre(i, j)) r.push([i, j]);
      }
      return r;
    };
    const em2x2 = (c) => vizinhas(c[0] - 1, c[0] + 1, c[1] - 1, c[1] + 1);
    // A CAMA, em qualquer posição: a cabeceira fica do lado oposto ao olhar; ele deita no meio do colchão, a cabeça
    // para a cabeceira, e se prepara no lado comprido que dá para a frente da tela (u ou v maior).
    if (CENA === 'salao') return pontosDoSalao(vizinhas);
    const r = {};
    if (ARR.cama) {
    const olhaC = ORIENTA[ARR.cama.lado], [fu, fv] = VET[olhaC], peC = peMedidoDe('cama'), eixoU = fu !== 0;
    const cab = eixoU ? (fu > 0 ? peC[0] : peC[1]) : (fv > 0 ? peC[2] : peC[3]);
    const ondeC = eixoU ? [cab + fu * 1.25, (peC[2] + peC[3]) / 2 - 0.1] : [(peC[0] + peC[1]) / 2 - 0.1, cab + fv * 1.25];
    // O LADO COMPRIDO POR ONDE ELE SOBE: o da frente da tela, se ali há chão livre; senão, o outro (relato dele, 16/10/2026:
    // com a cama encostada na borda da frente, ele tentava subir pelo lado de fora do quarto e atravessava a cama).
    const frenteC = eixoU ? [ondeC[0], peC[3] + 0.12] : [peC[1] + 0.12, ondeC[1]], fundoC = eixoU ? [ondeC[0], peC[2] - 0.12] : [peC[0] - 0.12, ondeC[1]];
    const chaoLivre = ([u, v], [du, dv]) => { const i = Math.floor(u + du * 0.4), j = Math.floor(v + dv * 0.4); return i >= 0 && j >= 0 && i < N && j < N && livre(i, j); };
    const beiraC = chaoLivre(frenteC, eixoU ? [0, 1] : [1, 0]) || !chaoLivre(fundoC, eixoU ? [0, -1] : [-1, 0]) ? frenteC : fundoC;
      // Na cama ele DEITA (lendo ou dormindo), no meio do colchão, a cabeça para a cabeceira (pedido dele, 14/10/2026).
      // DE COSTAS PARA A CAMA NA BEIRADA (relato dele, 09/11/2026: "no puff ele fica de costas para ele; na cama ele não faz
      // isso, o que dá a impressão dele flutuando até deitar"): ele chega ao lado comprido, vira de costas para o colchão
      // (olhando para fora, pelo lado por onde subiu), senta na beirada, e só então gira para o comprido e deita.
      const olhaNaBeira = beiraC === frenteC ? (eixoU ? 'sudeste' : 'sudoeste') : (eixoU ? 'noroeste' : 'nordeste');
      r.cama = { ao: vizinhas(...peDe('cama')), onde: ondeC, beira: beiraC, olhaNaBeira, sobe: 40, pose: 'na cama', olha: olhaC, sobre: 'cama' };
    }
    // O GUARDA-ROUPA: ele para na casa da frente dele, olhando para ele.
    const OPOSTO = { sudoeste: 'nordeste', nordeste: 'sudoeste', sudeste: 'noroeste', noroeste: 'sudeste' };
    if (ARR['guarda-roupa']) {
      const olhaG = ORIENTA[ARR['guarda-roupa'].lado], [gu, gv] = VET[olhaG], peG = peDe('guarda-roupa'), [gcu, gcv] = centro(peG);
      const frenteG = [Math.floor(gcu + gu * ((peG[1] - peG[0]) / 2 + 0.5)), Math.floor(gcv + gv * ((peG[3] - peG[2]) / 2 + 0.5))];
      // A FRENTE TAMPADA (a auditoria visual, 09/11/2026: girado com as portas para a parede, ou com uma planta na frente, a
      // casa da frente não é chão livre, e ele nunca chegava, nem fazia a animação antes da função): ele vai à casa livre
      // em volta mais perto da frente, olhando para o guarda-roupa.
      if (livre(...frenteG)) r['guarda-roupa'] = { ao: [frenteG], onde: null, sobe: 0, pose: 'parado', olha: OPOSTO[olhaG] };
      else {
        const perto = vizinhas(...peG).sort((a, b) => Math.hypot(a[0] - frenteG[0], a[1] - frenteG[1]) - Math.hypot(b[0] - frenteG[0], b[1] - frenteG[1]))[0];
        const du = perto ? gcu - (perto[0] + 0.5) : 0, dv = perto ? gcv - (perto[1] + 0.5) : 0;
        r['guarda-roupa'] = { ao: perto ? [perto] : [], onde: null, sobe: 0, pose: 'parado', olha: !perto ? OPOSTO[olhaG] : Math.abs(du) >= Math.abs(dv) ? (du > 0 ? 'sudoeste' : 'nordeste') : (dv > 0 ? 'sudeste' : 'noroeste') };
      }
    }
    // O pufe é redondo: ele senta virado para qualquer um dos 4 lados (sorteado ao chegar) e vira de vez em quando.
    if (ARR.pufe) r.pufe = { ao: em2x2(ARR.pufe.c), onde: assentoNoPufe(), sobe: 26, pose: 'sentado', olha: coelho.olharNoPufe ?? 'sudeste', sobre: 'pufe' };
    // Virada de costas, o encosto fica NA FRENTE do coelho: ele é desenhado antes dela.
    if (ARR.poltrona) { const olhaP = ORIENTA[ARR.poltrona.lado]; r.poltrona = { ao: vizinhas(...peDe('poltrona')), onde: [...ARR.poltrona.c], sobe: 8, pose: 'sentado', olha: olhaP, sobre: 'poltrona', atras: olhaP.startsWith('n') }; }
    if (VISTAS_CADEIRA && ARR.mesa) { r.cadeira = pontoDaCadeira(); r.mesa = pontoDaCadeira(); }
    // O ABAJUR (16/10/2026, para a função vir depois da animação): ele para numa casa ao lado, olhando para o abajur.
    if (ARR.abajur) {
      const pa = peDe('abajur'), [au, av] = centro(pa), du = au - coelho.u, dv = av - coelho.v;
      r.abajur = { ao: vizinhas(...pa), onde: null, sobe: 0, pose: 'parado', olha: Math.abs(du) >= Math.abs(dv) ? (du > 0 ? 'sudoeste' : 'nordeste') : (dv > 0 ? 'sudeste' : 'noroeste') };
    }
    return r;
  }
  // O RECADO (no salão): o que quem administra escreveu, num balão em cima do coelho do balcão. Como o recado do salão de
  // frente (RecadoDoBalcao): aparece ao chegar, fica o tempo de ler (mais para recado comprido) e some — senão cobria os
  // nomes de quem senta nas banquetas. Clicar no balcão mostra de novo.
  // O tempo de leitura conta de quando o balão APARECE (o coelho pode estar chegando ao balcão).
  let RECADO = null, recadoAberto = true, recadoEm = '', fimDoRecado = 0, contarLeitura = false;
  const abrirRecado = () => { recadoAberto = true; contarLeitura = true; clearTimeout(fimDoRecado); fimDoRecado = 0; posicionarRecado(true); };
  function posicionarRecado(forcar) {
    const e = document.getElementById('recado');
    const mostra = CENA === 'salao' && !!RECADO && recadoAberto && !!ultimaCaixa && coelho.destino === 'balcao' && !coelho.caminho.length;
    const chave = mostra ? JSON.stringify([ultimaCaixa[0], ultimaCaixa[1], ultimaCaixa[2], RECADO]) : '';
    if (!forcar && chave === recadoEm) return;
    recadoEm = chave; e.hidden = !mostra;
    if (!mostra) return;
    if (contarLeitura) {
      contarLeitura = false;
      const leitura = Math.max(4, 3.5 + 0.05 * ((RECADO.titulo ?? '').length + (RECADO.texto ?? '').length));
      fimDoRecado = setTimeout(() => { recadoAberto = false; posicionarRecado(true); }, leitura * 1000);
    }
    const titulo = document.createElement('b'); titulo.textContent = RECADO.titulo || '';
    e.replaceChildren(...(RECADO.titulo ? [titulo] : []), RECADO.texto || '');
    e.style.left = (((ultimaCaixa[0] + ultimaCaixa[2]) / 2) / W) * 100 + '%'; e.style.top = ((ultimaCaixa[1] + 6) / W) * 100 + '%';
  }
  window.recadoDoTeste = () => ({ RECADO, recadoAberto, caixa: ultimaCaixa, destino: coelho.destino, caminho: coelho.caminho.length, visivel: !document.getElementById('recado').hidden }); // para o teste
  // OS PONTOS DO SALÃO: o coelho do recado mora atrás do balcão, de pé, olhando para quem chega.
  window.pontosDoTeste = () => ({ pontos: pontos(), coelho: { u: coelho.u, v: coelho.v, destino: coelho.destino, pose: coelho.pose }, balcao: ARR.balcao && { ...ARR.balcao, pe: peDe('balcao') } }); // para o teste
  function pontosDoSalao(vizinhas) {
    const r = {};
    if (ARR.balcao) {
      const OPOSTO = { sudoeste: 'nordeste', nordeste: 'sudoeste', sudeste: 'noroeste', noroeste: 'sudeste' };
      const olha = ORIENTA[ARR.balcao.lado], [fu, fv] = VET[olha], pe = peDe('balcao'), [cu, cv] = centro(pe);
      const atras = [Math.floor(cu - fu * ((pe[1] - pe[0]) / 2 + 0.5)), Math.floor(cv - fv * ((pe[3] - pe[2]) / 2 + 0.5))];
      // ONDE NADA DO TAMPO O COBRE (relato de 17/10/2026: "o refrigerante está atravessando o coelho"): ao longo do balcão,
      // ele fica na casa mais longe dos objetos que estão em cima; empatando, a do meio.
      const aoLongo = fu === 0 ? 0 : 1, [a0, a1] = aoLongo === 0 ? [pe[0], pe[1]] : [pe[2], pe[3]];
      const objs = Object.values(EM_CIMA).filter((o) => o.em === 'balcao').map((o) => ondeEmCima(o)[aoLongo]);
      const casas = [];
      for (let i = Math.floor(a0); i < Math.ceil(a1); i++) { const c = [...atras]; c[aoLongo] = i; if (livre(c[0], c[1])) casas.push(c); }
      const cobrem = (c) => objs.filter((x) => Math.abs(c[aoLongo] + 0.5 - x) < 0.75).length;
      const folga = (c) => Math.min(9, ...objs.map((x) => Math.abs(c[aoLongo] + 0.5 - x)));
      casas.sort((x, y) => cobrem(x) - cobrem(y) || folga(y) - folga(x) || Math.abs(x[aoLongo] - atras[aoLongo]) - Math.abs(y[aoLongo] - atras[aoLongo]));
      r.balcao = { ao: casas.length ? casas.slice(0, 1) : [atras].filter(([i, j]) => livre(i, j)), onde: null, sobe: 0, pose: 'parado', olha, atras: true };
      void OPOSTO; void vizinhas;
    }
    return r;
  }
  // ============================== AS PESSOAS NA CALL (o salão, 15/10/2026) ==============================
  // O salão enche com quem está na call agora (como o Salao.tsx de frente): cada pessoa é um coelho no lugar dela, com o
  // nome em cima. Todos com o MASCOTE BASE por enquanto (decisão dele: os outros mascotes viram isométricos depois). Os
  // lugares saem dos móveis, onde eles estiverem: os assentos do sofá, as banquetas, e o chão em volta da mesinha. Quem
  // TRANSMITE fica de pé na frente da TV, e quem JOGA, no fliperama. Sem ninguém na call, o salão fica vazio (a tela não
  // finge movimento).
  let PESSOAS = []; // [{ id, nome, papel: 'call' | 'transmitindo' | 'jogando' }]
  const DIAGONAL = (du, dv) => (Math.abs(du) >= Math.abs(dv) ? (du > 0 ? 'sudoeste' : 'nordeste') : dv > 0 ? 'sudeste' : 'noroeste');
  // A mais perto das 8 (no chão: +u é o sudoeste, +v o sudeste; entre os dois, o sul), só para poses que têm as 8 no desenho.
  const OITO_DIRECOES = (du, dv) => ['sudoeste', 'sul', 'sudeste', 'leste', 'nordeste', 'norte', 'noroeste', 'oeste'][((Math.round(Math.atan2(dv, du) / (Math.PI / 4)) % 8) + 8) % 8];
  // Quantos px o assento da banqueta sobe do chão (a pose da banqueta tem o pé na ponta da perna pendurada).
  const SOBE_NA_BANQUETA = 19; // o assento está a ~34 px; a perna pendurada desce uns 15
  // Até onde um assento conta como "vendo a TV" (casas do centro dela): o sofá da frente cabe, o do outro lado do salão não.
  let PERTO_DA_TV = 5;
  window.pertoDaTvDoTeste = (n) => { PERTO_DA_TV = n; pecasDasPessoas.clear(); assinaturaCena = ''; desenhar(); }; // para o teste (os assentos longe da TV também entram antes do chão)
  // Quanto o assento do sofá vai para a frente do meio do pé dele, por posição (lado 0 a 3: sudoeste, noroeste, nordeste,
  // sudeste). Ver lugaresDoSalao.
  // (de costas, 09/11/2026, com a pose própria do sofá: um pouco para trás, a cabeça logo acima do encosto)
  // (o sudeste, 09/11/2026: com 0,45 ele ficava em cima do encosto da ponta do sofá de canto; 0,9 é a almofada)
  const AVANCO_NO_SOFA = SOFA_NOVO ? [0.5, 0.05, 0.05, 0.5] : [0.5, -0.1, -0.1, 0.9];
  // DOIS LUGARES POR SOFÁ (pedido dele, 09/11/2026, vendo três coelhos no sofá do salão: "a Ana flutua", a perna cortada,
  // de costas os coelhos colados uns nos outros): o desenho sentado é largo para o sofá, e com três eles se sobrepunham.
  // As frações ao longo do comprido; quem não cabe vai para outro assento ou para o chão.
  const LUGARES_NO_SOFA = [0.3, 0.7];
  window.lugaresNoSofaDoTeste = (l) => { LUGARES_NO_SOFA.splice(0, LUGARES_NO_SOFA.length, ...l); pecasDasPessoas.clear(); assinaturaCena = ''; desenhar(); }; // para medir
  // O braço do sofá (a camada da frente de quem senta na ponta): a fatia de cada ponta do lado comprido e a altura, em px.
  const BRACO_DO_SOFA = [0.13, 30];
  // Quanto quem senta de frente afunda na almofada (px): desce, e a beira da almofada cobre o que desceu.
  let AFUNDA_NO_SOFA = 4;
  window.afundaNoSofaDoTeste = (n) => { AFUNDA_NO_SOFA = n; pecasDasPessoas.clear(); assinaturaCena = ''; desenhar(); }; // para medir
  // Quanto o assento sobe do chão, por posição (a pose do sofá é ancorada pelos pés, que ficam na beira do assento).
  const SOBE_NO_SOFA = SOFA_NOVO ? [12, 12, 12, 12] : [12, 10, 10, 8];
  // De costas no sofá, quantos px do alto do desenho aparecem por cima do encosto (as orelhas e a cabeça).
  // (desde 09/11/2026 o corte é a aresta de cima do encosto, ver itensDasPessoas; a folga, em px, desce a linha)
  let FOLGA_DO_ENCOSTO = 0;
  window.cabecaNoSofaDoTeste = (n) => { FOLGA_DO_ENCOSTO = n; pecasDasPessoas.clear(); assinaturaCena = ''; desenhar(); }; // para medir
  window.sobeNoSofaDoTeste = (lado, v) => { SOBE_NO_SOFA[lado] = v; pecasDasPessoas.clear(); assinaturaCena = ''; desenhar(); }; // para medir
  window.bracoDoSofaDoTeste = (fatia, h) => { BRACO_DO_SOFA[0] = fatia; BRACO_DO_SOFA[1] = h; pecasDasPessoas.clear(); assinaturaCena = ''; desenhar(); }; // para medir
  let SOBE_NO_PUFAO_DE_COSTAS = 14;
  window.sobeNoPufaoDoTeste = (n) => { SOBE_NO_PUFAO_DE_COSTAS = n; }; // para medir
  window.avancoNoSofaDoTeste = (lado, v) => { AVANCO_NO_SOFA[lado] = v; }; // para o teste
  // QUEM ESTÁ EM CADA ASSENTO DE UM SOFÁ: '' (ninguém), '0', '1' ou '01' (a vista dele com as almofadas afundadas). Guardado
  // pela turma e pela arrumação (lugaresDasPessoas é refeito a cada montagem da cena).
  let ocupacaoGuardada = { chave: '', porSofa: {} }, calculandoOcupacao = false;
  function ocupacaoDoSofa(id) {
    if (CENA !== 'salao') return '';
    const chave = JSON.stringify([PESSOAS, ARR, CHEGANDO]);
    if (calculandoOcupacao) return ''; // (os lugares podem perguntar pelo desenho do sofá enquanto são calculados)
    if (ocupacaoGuardada.chave !== chave) {
      const porSofa = {};
      calculandoOcupacao = true;
      try { for (const { lugar } of lugaresDasPessoas()) if (lugar.assento != null && lugar.sobre) (porSofa[lugar.sobre] ??= new Set()).add(lugar.assento); } finally { calculandoOcupacao = false; }
      ocupacaoGuardada = { chave, porSofa: Object.fromEntries(Object.entries(porSofa).map(([s, a]) => [s, [...a].sort().join('')])) };
    }
    return ocupacaoGuardada.porSofa[id] ?? '';
  }
  window.ocupacaoDoSofaDoTeste = (id) => ocupacaoDoSofa(id); // para o teste
  function lugaresDoSalao() {
    const sentar = [], tv = [], fliperama = [], chao = [];
    // A casa onde o coelho do recado fica atrás do balcão não é lugar da turma (os dois de pé na mesma casa, um dentro do outro).
    const doRecado = pontosDoSalao(null).balcao?.ao[0];
    const paraPessoa = (i, j) => livre(i, j) && !(doRecado && doRecado[0] === i && doRecado[1] === j);
    for (const id of ['sofa', 'sofa-2']) if (ARR[id]) {
      const pe = peDe(id), olha = ORIENTA[ARR[id].lado], [fu, fv] = VET[olha], [cu, cv] = centro(pe);
      // ao longo do lado comprido, para a frente do meio. QUANTO para a frente depende da posição (medido em 30/10/2026,
      // com os pontos desenhados sobre o sofá): o pé dele na grade não coincide com o desenho, e com 0,15 em todas o
      // assento caía nas almofadas de trás (de frente) ou no alto do encosto (de costas), e o coelho ficava em pé ali.
      const longoU = fu === 0, frente = AVANCO_NO_SOFA[ARR[id].lado] ?? 0.15;
      for (const [assento, f] of LUGARES_NO_SOFA.entries()) {
        const u = longoU ? pe[0] + f * (pe[1] - pe[0]) : cu + fu * frente, v = longoU ? cv + fv * frente : pe[2] + f * (pe[3] - pe[2]);
        sentar.push({ u, v, sobe: SOBE_NO_SOFA[ARR[id].lado] ?? 16, pose: 'sentado-sofa', olha, sobre: id, assento });
      }
    }
    // as cadeiras da mesa de jogos e o pufão. QUEM SENTA OLHA PARA ONDE A CADEIRA OLHA (a auditoria visual, 09/11/2026: olhando
    // sempre para a mesa, com a cadeira girada ele sentava de costas para o encosto, ou de lado). Na arrumação de fábrica as
    // quatro estão viradas para a mesa, e dá no mesmo.
    for (const id of ['cadeira', 'cadeira-2', 'cadeira-3', 'cadeira-4']) if (ARR[id]) {
      const [u, v] = ARR[id].c;
      sentar.push({ u, v, sobe: 18, pose: 'sentado', olha: ORIENTA[ARR[id].lado], sobre: id });
    }
    // O PUFÃO DE COSTAS (a auditoria visual, 09/11/2026): virado para o norte, o desenho dele é o saco com o encosto alto do
    // NOSSO lado, e quem senta, à altura do pufe redondo das outras posições (6), afundava atrás do encosto, cortado na
    // cintura. Sentado no côncavo, ele fica mais alto que o encosto: só a parte de baixo some atrás dele.
    if (ARR.pufao) { const olha = ORIENTA[ARR.pufao.lado]; sentar.push({ u: ARR.pufao.c[0], v: ARR.pufao.c[1], sobe: olha.startsWith('n') ? SOBE_NO_PUFAO_DE_COSTAS : 6, pose: 'sentado', olha, sobre: 'pufao' }); }
    // as poltronas: um lugar cada, afundado (a pose da poltrona do quarto)
    for (const id of ['poltrona', 'poltrona-2']) if (ARR[id]) sentar.push({ u: ARR[id].c[0], v: ARR[id].c[1], sobe: 8, pose: 'sentado-poltrona', olha: ORIENTA[ARR[id].lado], sobre: id });
    for (const id of ['banqueta', 'banqueta-2']) if (ARR[id]) {
      const [u, v] = ARR[id].c, alvo = ARR.balcao ? centro(peDe('balcao')) : [u, v - 1];
      sentar.push({ u, v, sobe: SOBE_NA_BANQUETA, pose: 'sentado-banqueta', olha: DIAGONAL(alvo[0] - u, alvo[1] - v), sobre: id });
    }
    // O MÓVEL GANHA (relato dele, 09/11/2026): um móvel arrastado para a frente da TV ou do fliperama tira o lugar dali, e
    // quem transmite ou joga vai para os lugares em volta (ou para o sofá), em vez de sentar dentro dele.
    const naFrente = (id, casas) => {
      if (!ARR[id]) return null;
      const olha = ORIENTA[ARR[id].lado], [fu, fv] = VET[olha], pe = peDe(id), [cu, cv] = centro(pe);
      const u = cu + fu * ((pe[1] - pe[0]) / 2 + casas), v = cv + fv * ((pe[3] - pe[2]) / 2 + casas);
      if (!paraPessoa(Math.floor(u), Math.floor(v))) return null;
      return { u, v, sobe: 0, pose: 'parado', olha: DIAGONAL(-fu, -fv), sobre: null };
    };
    // QUEM TRANSMITE SENTA NO CHÃO, colado na TV (relato dele, 30/10/2026: de pé a 1,6 casa, a mesinha cobria as pernas e
    // ele parecia "sem pernas"; "deveria estar sentado no chão"). Como quem joga videogame na sala.
    const t = naFrente('tv', 0.9); if (t) tv.push({ ...t, pose: 'sentado' });
    const fl = naFrente('fliperama', 0.7); if (fl) fliperama.push({ ...fl, pose: 'no-fliperama' });
    // A TURMA DA PARTIDA EM VOLTA (pergunta dele, 17/10/2026: "se tiver mais de uma pessoa jogando mini-game, o que
    // acontece?"): só o primeiro cabia na máquina, e o resto ia para o sofá, como se não estivesse no jogo. Agora quem
    // joga junto (até mais três) fica de pé atrás e dos lados do fliperama, olhando para a tela;
    // quem passa disso volta ao sofá, para a roda não virar um bolo na frente da TV. Na TV, a segunda pessoa transmitindo fica
    // ao lado da primeira.
    const emVolta = (id, lugares) => {
      if (!ARR[id]) return [];
      const [fu, fv] = VET[ORIENTA[ARR[id].lado]], pe = peDe(id), [cu, cv] = centro(pe), meia = Math.abs(fu) ? (pe[1] - pe[0]) / 2 : (pe[3] - pe[2]) / 2;
      const [lu, lv] = [fv, fu]; // o lado (perpendicular à frente, no chão)
      const tela = [cu + fu * meia, cv + fv * meia];
      return lugares.map(([frente, lado]) => [cu + fu * (meia + frente) + lu * lado, cv + fv * (meia + frente) + lv * lado])
        .filter(([u, v]) => u > 0.3 && v > 0.3 && u < N - 0.3 && v < N - 0.3 && paraPessoa(Math.floor(u), Math.floor(v)))
        .map(([u, v]) => ({ u, v, sobe: 0, pose: 'parado', olha: DIAGONAL(tela[0] - u, tela[1] - v), sobre: null }));
    };
    // primeiro os lugares do lado de lá da TV (os dois móveis costumam ficar lado a lado, e a turma de um engolia o outro)
    const longeDaTv = (x) => (ARR.tv ? -Math.hypot(x.u - centro(peDe('tv'))[0], x.v - centro(peDe('tv'))[1]) : 0);
    fliperama.push(...emVolta('fliperama', [[1.0, 1.1], [1.0, -1.1], [2.0, 0]]).sort((a, b) => longeDaTv(a) - longeDaTv(b)));
    tv.push(...emVolta('tv', [[0.9, 1], [0.9, -1]]).map((x) => ({ ...x, pose: 'sentado' })));
    // O CHÃO PERTO DA TV (relato dele, 17/10/2026: "um coelho vendo transmissão foi parar no sofá da sala"): quem está na
    // call está vendo a TV, e quem não cabe no sofá dela senta no chão perto da tela, virado para ela (desde 30/10/2026; antes
    // ficava de pé ao lado do sofá), e não no outro sofá, do outro lado do salão.
    // Medido no eixo da TV: "frente" é o quanto a casa está diante da tela, "lado" o quanto está para o lado.
    const alvoTv = ARR.tv ? centro(peDe('tv')) : null;
    if (alvoTv) {
      const [fu, fv] = VET[ORIENTA[ARR.tv.lado]], [lu, lv] = [fv, fu];
      const eixo = (u, v) => [(u - alvoTv[0]) * fu + (v - alvoTv[1]) * fv, (u - alvoTv[0]) * lu + (v - alvoTv[1]) * lv];
      // a fileira do sofá que vê a TV (o mais perto dela); sem sofá, uma fileira a 3 casas
      const sofa = ['sofa', 'sofa-2'].filter((id) => ARR[id]).map((id) => ({ id, c: centro(peDe(id)) })).sort((a, b) => Math.hypot(a.c[0] - alvoTv[0], a.c[1] - alvoTv[1]) - Math.hypot(b.c[0] - alvoTv[0], b.c[1] - alvoTv[1]))[0];
      const [fileira] = sofa ? eixo(...sofa.c) : [3];
      // (no chão, de 1,6 casa da TV — à frente fica quem transmite — até a fileira do sofá; e não colado na frente da TV,
      // entre a tela e o sofá, onde taparia a imagem para quem está sentado)
      const lugaresNoChao = todasAsCasas()
        .filter(([i, j]) => paraPessoa(i, j))
        .map(([i, j]) => ({ i, j, e: eixo(i + 0.5, j + 0.5) }))
        .filter(({ e: [frente, lado] }) => frente >= 1.6 && frente <= fileira + 0.6 && !(frente < 2.6 && Math.abs(lado) < 1.2));
      // SENTADOS NO CHÃO, e do mais perto da TV ao mais longe (relato dele, 30/10/2026: de pé na fileira do sofá, eles iam
      // parar ao lado e ATRÁS dele, longe da TV, "engessados"). O sofá e a mesinha já ocupam as casas deles.
      lugaresNoChao.sort((a, b) => Math.hypot(a.e[0], a.e[1]) - Math.hypot(b.e[0], b.e[1]));
      // OLHANDO PARA A TV DE ONDE ESTÁ, NAS 8 DIREÇÕES (relato dele, 09/11/2026: "falta uma inclinação a mais nos sprites,
      // para ele sempre estar olhando para a TV, em qualquer posição"): a pose sentada tem as 8, e não só as 4 diagonais.
      for (const { i, j } of lugaresNoChao.slice(0, 8)) chao.push({ u: i + 0.5, v: j + 0.5, sobe: 0, pose: 'sentado', olha: OITO_DIRECOES(alvoTv[0] - i - 0.5, alvoTv[1] - j - 0.5), sobre: null });
    } else {
      const meio = ARR.mesinha ? centro(peDe('mesinha')) : [N / 2, N / 2];
      const livres = todasAsCasas().filter(([i, j]) => paraPessoa(i, j)).sort((a, b) => Math.hypot(a[0] + 0.5 - meio[0], a[1] + 0.5 - meio[1]) - Math.hypot(b[0] + 0.5 - meio[0], b[1] + 0.5 - meio[1]));
      for (const [i, j] of livres.slice(0, 8)) chao.push({ u: i + 0.5, v: j + 0.5, sobe: 0, pose: 'parado', olha: 'sudoeste', sobre: null });
    }
    // OS ASSENTOS, DO MAIS PERTO DA TV AO MAIS LONGE; os perto (até PERTO_DA_TV casas) vêm antes do chão, os longe depois
    const dTv = (x) => (alvoTv ? Math.hypot(x.u - alvoTv[0], x.v - alvoTv[1]) : 0);
    sentar.sort((a, b) => dTv(a) - dTv(b));
    const perto = sentar.filter((x) => dTv(x) <= PERTO_DA_TV), longe = sentar.filter((x) => dTv(x) > PERTO_DA_TV);
    return { sentar: perto, tv, fliperama, chao, longe };
  }
  window.lugaresDoTeste = () => ({ ponto: (u, v) => ponto(u, v), lugares: lugaresDoSalao(), sofa: ARR.sofa && { ...ARR.sofa, pe: peDe('sofa'), olha: ORIENTA[ARR.sofa.lado] } }); // para o teste
  function lugaresDasPessoas() {
    const L = lugaresDoSalao(), usados = [];
    // um lugar DE PÉ a menos de 0,8 casa de outro já tomado é pulado (as rodas da TV e do fliperama se cruzam); os assentos
    // do sofá são mais juntos que isso e valem todos
    const pegar = (lista) => { let x; while ((x = lista.shift()) && !x.sobre && usados.some((y) => Math.hypot(y.u - x.u, y.v - x.v) < 0.8)); if (x) usados.push(x); return x; };
    const lista = PESSOAS.map((pessoa) => ({ pessoa, lugar: (pessoa.papel === 'transmitindo' && pegar(L.tv)) || (pessoa.papel === 'jogando' && pegar(L.fliperama)) || pegar(L.sentar) || pegar(L.chao) || pegar(L.longe) || null })).filter((x) => x.lugar);
    // quem acabou de entrar na comunidade, na porta de entrada aberta, olhando para dentro (chegouAlguem)
    const le = CHEGANDO && lugarDaEntrada();
    if (le) lista.push({ pessoa: { id: 'chegando', nome: CHEGANDO.nome }, lugar: le });
    return lista;
  }
  // A PORTA DE ENTRADA (aprovada por ele em 20/10/2026: "o membro novo chega por ela, e o coelho do balcão acena"). O app manda
  // { chegou: { nome } } quando alguém entra na comunidade (SalaoNovo.tsx, pelo member:updated de quem a lista não tinha): a
  // porta abre, a pessoa aparece na soleira com o nome em cima, o coelho do balcão acena, e em 5 s a porta fecha com ela
  // lá dentro (ela não está na call: não fica no salão, que só mostra quem está). Sem a porta na parede (guardada), nada.
  let fecharEntrada = 0;
  function lugarDaEntrada() {
    const P = NA_PAREDE.entrada, it = ITENS_PAREDE.entrada;
    if (!P || !it) return null;
    const a = P.v + (it.ocupa[0] + it.ocupa[1]) / 2, r0 = recuoDe(P.parede, a) + 0.4;
    // Um móvel na frente da porta (o móvel ganha, 09/11/2026): quem chega para na primeira casa livre para dentro, até 3 casas.
    let r = r0;
    for (; r < r0 + 3; r++) { const [u, v] = P.parede === 'direita' ? [r, a] : [a, r]; if (livre(Math.floor(u), Math.floor(v))) break; }
    if (r >= r0 + 3) return null;
    return P.parede === 'direita' ? { u: r, v: a, sobe: 0, pose: 'parado', olha: 'sudoeste' } : { u: a, v: r, sobe: 0, pose: 'parado', olha: 'sudeste' };
  }
  function chegouAlguem(nome) {
    if (CENA !== 'salao' || !NA_PAREDE.entrada) return;
    CHEGANDO = { nome };
    evento('porta'); // a turma no salão reage (acena, olha) a quem chegou pela porta
    if (!entradaAberta) { entradaAberta = true; aplicarJanela(true); }
    // o coelho do balcão acena (a animação "acenando" do mascote; sem ela, o gesto do falando), se está lá
    if (coelho.destino === 'balcao' && !coelho.caminho.length) coelho.acenandoAte = performance.now() + 3500;
    clearTimeout(fecharEntrada);
    fecharEntrada = setTimeout(() => { CHEGANDO = null; entradaAberta = false; aplicarJanela(true); assinaturaCena = ''; desenhar(); }, 5000);
    assinaturaCena = ''; desenhar();
  }
  window.chegouDoTeste = (nome = 'Nova') => chegouAlguem(nome); // para o teste
  // Cada pessoa vira uma PEÇA da cena, como um móvel: o mascote parado naquela pose, com a profundidade do pé dele (e, sentado,
  // desenhado depois do móvel em que senta).
  const pecasDasPessoas = new Map();
  let faseDasPessoas = 0;
  // ============================== CHEGAR, SAIR E REAGIR NO SALÃO (09/11/2026) ==============================
  // Pedido dele: "as transições entre em pé, sentando, sentado, e as animações no sofá reagindo ao que acontece na stream e
  // demais eventos no salão". O que a página sabe (o que o app manda, SalaoNovo.tsx): quem está na call (as pessoas e o papel
  // de cada uma), a transmissão da TV (começou, acabou, trocou de canal) e quem entrou na comunidade (a porta de entrada).
  // Chat e karaokê não chegam aqui (o salão não recebe as mensagens nem a música), então não há reação a eles.
  // - Quem CHEGA ao sofá senta (de pé na frente dele, os quadros do meio, sentado); quem SAI da call sentado nele levanta antes
  //   de sumir.
  // - Cada evento vira uma reação em parte da turma, cada um no seu tempo (atraso e sorteio pela pessoa): acenar para quem
  //   chegou, o susto quando a transmissão começa ou troca, um balão (os do Kenney, os mesmos das reações da chamada) por cima.
  // - Com "menos movimento": sem transição nem animação, só a pose (e o balão, que não se mexe). Sem foco: nada anda.
  let JA_VISTOS = new Map(); // id → { chave (o lugar), desde (o passo em que chegou nele) }
  let SAINDO = []; // { pessoa, lugar, desde }: quem saiu da call sentado no sofá, levantando
  let EVENTOS = []; // { tipo, desde, quem }
  const evento = (tipo, extra = {}) => { EVENTOS = [...EVENTOS.filter((e) => faseDasPessoas - e.desde < 30), { tipo, desde: faseDasPessoas, ...extra }]; };
  function mudarPessoas(nova) {
    const depois = new Set(nova.map((p) => p.id));
    if (PESSOAS.length) {
      const antes = new Set(PESSOAS.map((p) => p.id));
      for (const p of nova) if (!antes.has(p.id)) evento('chegou', { quem: p.id });
      const lugares = new Map(lugaresDasPessoas().map((x) => [x.pessoa.id, x.lugar]));
      for (const p of PESSOAS) if (!depois.has(p.id)) {
        evento('saiu', { quem: p.id });
        const l = lugares.get(p.id);
        if (l?.pose === 'sentado-sofa' && !semAndar && animDaPessoa(p)?.['sentar-sofa']?.[l.olha]) SAINDO.push({ pessoa: p, lugar: l, desde: faseDasPessoas });
      }
    }
    PESSOAS = nova;
  }
  function eventoDaTv(antes, depois) {
    if (!antes && depois) evento('aoVivo');
    else if (antes && !depois) evento('fimDoAoVivo');
    else if (antes && depois && (antes.canal !== depois.canal || antes.nome !== depois.nome || antes.genero !== depois.genero)) evento('outroCanal');
  }
  // O que cada evento faz em quem reage: a animação (só no sofá) e o balão.
  const REACOES = { chegou: ['acenando-sofa', 'heart'], porta: ['acenando-sofa', 'exclamation'], aoVivo: ['surpreso-sofa', 'exclamation'], outroCanal: ['surpreso-sofa', 'question'], fimDoAoVivo: [null, 'faceSad'], saiu: [null, 'faceSad'] };
  // De costas (o noroeste e o nordeste), o susto e as palmas viravam a cabeça de lado com as orelhas deitadas (a auditoria,
  // 09/11/2026): ali fica só o balão. O aceno e a risada de costas ficaram bons.
  const DE_COSTAS_SERVE = new Set(['acenando-sofa', 'rindo-sofa']);
  const serveNaDirecao = (nome, olha) => !String(olha).startsWith('n') || DE_COSTAS_SERVE.has(nome);
  const sorteio = (a, b) => ((a * 7919 + b * 104729 + 12345) >>> 0) % 1000;
  // A reação de uma pessoa agora: { anim, iq, balao } ou null.
  function reacaoDe(pessoa, lugar, A = ANIM) {
    const noSofa = lugar.pose === 'sentado-sofa';
    for (let k = EVENTOS.length - 1; k >= 0; k--) {
      const e = EVENTOS[k];
      if (e.quem === pessoa.id) continue; // (quem chegou ou saiu não reage a si)
      const s = sorteio(pessoa.id, e.desde), quantos = e.tipo === 'saiu' || e.tipo === 'fimDoAoVivo' ? 350 : 650; // (parte da turma)
      if (s >= quantos) continue;
      const atraso = s % 5, passou = faseDasPessoas - e.desde - atraso;
      if (passou < 0) continue;
      const [nome, balao] = REACOES[e.tipo] ?? [];
      const anim = noSofa && nome && A[nome]?.[lugar.olha] && serveNaDirecao(nome, lugar.olha) && !semAndar ? nome : null, n = anim ? A[anim][lugar.olha].quadros.length : 0;
      if (passou < Math.max(n, 8)) return { anim: passou < n ? anim : null, iq: passou, balao: passou < 8 ? balao : null };
    }
    return null;
  }
  // os balões, decodificados uma vez
  const BALOES = {};
  const balaoDe = (nome) => { if (!BALOES[nome] && im['balao-' + nome]) { const b = im['balao-' + nome]; BALOES[nome] = { px: dados(b, null, b.width, b.height), w: b.width, h: b.height }; } return BALOES[nome]; };
  window.eventoDoTeste = (tipo) => evento(tipo); // para o teste
  // para o teste do coelho de cada um: só os pixels de uma pessoa do salão (o último desenho dela), antes da luz da cena
  const ultimaPecaDaPessoa = new Map();
  window.pixelsDaPessoaDoTeste = (id) => { const p = ultimaPecaDaPessoa.get(id); return p ? regiaoDoTeste(p.movel, p.caixa) : null; };
  function regiaoDoTeste(buf, caixa) {
    if (!caixa) return null;
    const [x0, y0, x1, y1] = caixa.map((v) => Math.max(0, Math.min(W, Math.round(v)))), w = x1 - x0, h = y1 - y0, px = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = (y * W + x) * 4; px.push(buf[k], buf[k + 1], buf[k + 2], buf[k + 3]); }
    return { caixa: [x0, y0, x1, y1], w, h, px };
  }
  window.movimentoDoTeste = (sim) => { semAndar = !sim; }; // para o teste (os ganchos do coelho deixam a página sem caminhada)
  window.faseDoTeste = (n) => { if (n != null) { faseDasPessoas = n; desenhar(); } return faseDasPessoas; }; // para o teste
  let pessoasIniciadas = false;
  function itensDasPessoas() {
    const itens = [];
    const vivos = SAINDO.filter((x) => faseDasPessoas - x.desde < 3);
    const todos = [...lugaresDasPessoas(), ...vivos.map((x) => ({ pessoa: x.pessoa, lugar: x.lugar, saindo: x }))];
    for (const [i, { pessoa, lugar: lugar0, saindo }] of todos.entries()) {
      let lugar = lugar0;
      // o coelho dela (a receita do criador); enquanto o corpo dela carrega, ela ainda não aparece
      const A = animDaPessoa(pessoa), rk = chaveDaReceita(receitaConferida(pessoa.coelho));
      if (!A) continue;
      // RESPIRANDO (relato dele, 30/10/2026: "os coelhos estão engessados"): 4 tempos do ciclo da pose, cada pessoa
      // defasada da outra, trocados por respirarAsPessoas. Pose de um desenho só fica parada.
      // ASSISTINDO (relato dele, 09/11/2026: "parecem que estão dormindo; completamente congelados"): quem senta no sofá ou no
      // chão vendo a TV tem a animação de assistir, de olhos abertos, cada um no seu tempo; de frente, de vez em quando uma
      // risada (ou, com transmissão, palmas). Com "menos movimento", um quadro dela de olhos abertos, parado.
      const animDe = (nome) => (A[nome]?.[lugar.olha] ? nome : null);
      // A CHEGADA AO LUGAR: a chave do lugar; mudou (ou chegou agora), conta o passo
      const chaveDoLugar = [lugar.sobre ?? '', lugar.assento ?? '', lugar.pose, lugar.u.toFixed(2), lugar.v.toFixed(2)].join('|');
      if (!saindo) {
        const v = JA_VISTOS.get(pessoa.id);
        if (!v || v.chave !== chaveDoLugar) JA_VISTOS.set(pessoa.id, { chave: chaveDoLugar, desde: pessoasIniciadas ? faseDasPessoas : -99 });
      }
      // SENTANDO (e, ao contrário, LEVANTANDO quem saiu): 0 de pé na frente do sofá, 1 e 2 os quadros do meio, 3 sentado
      const trans = lugar.pose === 'sentado-sofa' && !semAndar ? animDe('sentar-sofa') : null;
      let passoT = 3;
      if (trans) passoT = saindo ? 2 - (faseDasPessoas - saindo.desde) : Math.min(3, faseDasPessoas - JA_VISTOS.get(pessoa.id).desde);
      let nomeA, iq, balao = null;
      if (trans && passoT < 3) {
        // de pé, um pouco à frente do assento e no chão; nos do meio, chegando ao assento
        const f = [0, 0.45, 0.8][Math.max(0, passoT)], [fu, fv] = VET[lugar.olha];
        lugar = { ...lugar, u: lugar.u + fu * 0.45 * (1 - f), v: lugar.v + fv * 0.45 * (1 - f), sobe: lugar.sobe * f };
        if (passoT <= 0) { nomeA = 'parado'; iq = 0; } else { nomeA = trans; iq = passoT - 1; }
      } else {
        const r = saindo ? null : reacaoDe(pessoa, lugar, A);
        balao = r?.balao ?? null;
        const assistindo = lugar.pose === 'sentado-sofa' ? animDe('assistindo-sofa') : lugar.pose === 'no-fliperama' ? animDe('jogando-fliperama') : lugar.pose === 'sentado' && !lugar.sobre && pessoa.papel === 'call' ? animDe('assistindo-chao') : null;
        nomeA = assistindo ?? lugar.pose;
        if (r?.anim) { nomeA = r.anim; iq = r.iq; }
        else if (assistindo) {
          const t = faseDasPessoas + i * 7, nA = A[assistindo][lugar.olha].quadros.length;
          // a risada (ou, com transmissão, às vezes palmas): uma vez a cada ~15 s, num momento sorteado, cada um na sua hora
          const extra = lugar.pose === 'no-fliperama' ? animDe('empolgado-fliperama') : lugar.pose === 'sentado-sofa' ? (AO_VIVO && serveNaDirecao('aplaudindo-sofa', lugar.olha) && sorteio(pessoa.id, Math.floor(t / 50)) % 3 === 0 ? animDe('aplaudindo-sofa') : animDe('rindo-sofa')) : null;
          const nR = extra ? A[extra][lugar.olha].quadros.length : 0;
          const P = 50, volta = Math.floor(t / P), inicio = extra ? sorteio(pessoa.id, volta) % (P - nR) : -1, dentro = t % P;
          if (semAndar) iq = Math.min(3, nA - 1); // (o quadro 0 é a pose de base, de olhos fechados: um já de olhos abertos)
          else if (extra && dentro >= inicio && dentro < inicio + nR) { nomeA = extra; iq = dentro - inicio; }
          else iq = t % nA;
        }
      }
      const a = quadrosDe(nomeA, lugar.olha, A), nq = a.quadros.length;
      if (iq == null) iq = nq >= 4 ? Math.floor(((faseDasPessoas + i * 3) % 4) * nq / 4) : 0;
      iq = Math.max(0, Math.min(nq - 1, iq));
      const q = a.quadros[iq], [px, py] = ponto(lugar.u, lugar.v);
      // NO SOFÁ, DE FRENTE, ELE AFUNDA NA ALMOFADA (o mesmo relato: "parece que se sentam POR CIMA"): desce uns px, e o que
      // passa da linha de antes, sobre o desenho do sofá, fica atrás da beira da almofada (ver abaixo).
      const afunda = lugar.pose === 'sentado-sofa' && lugar.sobre && !String(lugar.olha).startsWith('n') && passoT >= 3 ? AFUNDA_NO_SOFA : 0;
      const X0 = Math.round(px - a.peX), Y0 = Math.round(py - a.peY - 1 - lugar.sobe) + afunda;
      // os móveis cujo desenho fica SEMPRE na frente desta pessoa: o assento dela, se está de costas nele; e, no chão, os
      // sofás e poltronas de que ela está inteiramente atrás (u ou v menor), como quem senta no tapete encostado no sofá
      const deCostas = !!lugar.sobre && String(lugar.olha).startsWith('n'), e = 0.001;
      const naFrente = deCostas ? [lugar.sobre] : lugar.sobre ? [] : ['sofa', 'sofa-2', 'poltrona', 'poltrona-2'].filter((id) => {
        if (!ARR[id]) return false;
        const sp = peDe(id);
        return lugar.u + 0.28 <= sp[0] + e || lugar.v + 0.28 <= sp[2] + e;
      });
      const chave = [pessoa.id, rk, nomeA, lugar.olha, X0, Y0, iq, balao ?? '', JSON.stringify(naFrente.map((id) => ARR[id]))].join('|');
      let p = pecasDasPessoas.get(chave);
      if (!p) {
        const movel = new Uint8ClampedArray(W * W * 4), peColuna = new Int16Array(W).fill(-1);
        for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
          const s4 = (y * q.w + x) * 4; if (q.px[s4 + 3] < 128) continue;
          const X = X0 + x, Y = Y0 + y; if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
          const d = (Y * W + X) * 4; for (let c = 0; c < 4; c++) movel[d + c] = q.px[s4 + c];
          peColuna[X] = Math.round(py);
        }
        // O ENCOSTO NA FRENTE SEMPRE (relato dele, 30/10/2026: "o coelho atravessa o sofá"): a ordem de desenho vem de
        // comparar as peças duas a duas, e com a mesinha e a turma no chão por perto ela pode se contradizer e pôr alguém
        // por cima do encosto. Quem está atrás do móvel perde os pixels que caem sobre o desenho dele, e aí a ordem não
        // importa.
        for (const id of naFrente) {
          const f = itemDe(id), m = f.p.movel;
          for (let Y = Math.max(0, Y0); Y < Math.min(W, Y0 + q.h); Y++) for (let X = Math.max(0, X0); X < Math.min(W, X0 + q.w); X++) {
            const sx = X - f.dx, sy = Y - f.dy;
            if (sx >= 0 && sy >= 0 && sx < W && sy < W && m[(sy * W + sx) * 4 + 3] > 127) movel[(Y * W + X) * 4 + 3] = 0;
          }
        }
        // A CAMADA DA FRENTE DO SOFÁ (dívida de arte do CLAUDE.md, 09/11/2026: "a CAMADA DA FRENTE do assento à parte, como a
        // poltrona do quarto"): de frente para nós, quem senta na ponta fica DENTRO do sofá, com o braço dele na frente. O
        // braço é uma caixa (como as FORMAS: as duas pontas do lado comprido, até a altura dele); um pixel da pessoa que cai
        // sobre o desenho do sofá some quando algum ponto do braço projetado ali está mais perto de nós (u + v maior) que ela.
        // DE COSTAS, as pernas esticadas da pose (que estão no assento, atrás do encosto) passavam da ponta do sofá: abaixo da
        // linha do ENCOSTO nada dela aparece: de costas no sofá, o que passa do encosto (44 px) é a cabeça com as orelhas; o
        // resto (o que fica sobre o sofá o encosto já cobria) eram as pernas esticadas saindo por cima e pela ponta.
        // A LINHA DO ENCOSTO, e não uma reta na tela (relato dele, 09/11/2026: de costas, "a cabeça com as orelhas parece
        // colada", cortada por uma reta onde o encosto já tinha acabado, e o pé aparecendo na ponta): a linha é a aresta de
        // cima do encosto (a caixa "tras" das FORMAS, a mais longe de nós), estendida pelas pontas; abaixo dela nada da pessoa
        // aparece. Assim o corte acompanha a inclinação do encosto, e o que passa da ponta (o pé) fica atrás dela.
        if (lugar.sobre && lugar.pose === 'sentado-sofa' && deCostas && ARR[lugar.sobre]) {
          const enc = caixasDe(peDe(lugar.sobre), ORIENTA[ARR[lugar.sobre].lado], FORMAS[lugar.sobre]).find((c) => c[6] === TIPO_DE_CAIXA.tras);
          if (enc) {
            const [u0, u1, v0, v1, , h1] = enc, longoV = v1 - v0 > u1 - u0;
            const [ax, ay] = ponto(u0, v0), [bx, by] = longoV ? ponto(u0, v1) : ponto(u1, v0), incl = (by - ay) / (bx - ax || 1);
            for (let X = Math.max(0, X0); X < Math.min(W, X0 + q.w); X++) {
              const linha = Math.round(ay - h1 + (X - ax) * incl + FOLGA_DO_ENCOSTO);
              for (let Y = Math.max(linha, Y0, 0); Y < Math.min(W, Y0 + q.h); Y++) movel[(Y * W + X) * 4 + 3] = 0;
            }
          }
        }
        // A BEIRA DA ALMOFADA NA FRENTE: o que afundou (abaixo da linha de antes) some onde o sofá está desenhado.
        if (afunda && ARR[lugar.sobre]) {
          const f = itemDe(lugar.sobre), m = f.p.movel, linha = Math.round(py - 1 - lugar.sobe);
          for (let Y = Math.max(0, linha + 1); Y < Math.min(W, Y0 + q.h); Y++) for (let X = Math.max(0, X0); X < Math.min(W, X0 + q.w); X++) {
            const sx = X - f.dx, sy = Y - f.dy;
            if (sx >= 0 && sy >= 0 && sx < W && sy < W && m[(sy * W + sx) * 4 + 3] > 127) movel[(Y * W + X) * 4 + 3] = 0;
          }
        }
        if (lugar.sobre && lugar.pose === 'sentado-sofa' && !deCostas && ARR[lugar.sobre]) {
          const f = itemDe(lugar.sobre), m = f.p.movel, prof = lugar.u + lugar.v + 0.05;
          const bracos = caixasDe(peDe(lugar.sobre), ORIENTA[ARR[lugar.sobre].lado], [{ lado: 'lados', fatia: BRACO_DO_SOFA[0], h: [0, BRACO_DO_SOFA[1]] }]);
          // (subir um px na tela anda sempre o mesmo no chão, ali perto: a conta inversa uma vez por pixel, e não por altura)
          const [ua, va] = uvDe(px, py), [ub, vb] = uvDe(px, py + 1), du = ub - ua, dv = vb - va;
          for (let Y = Math.max(0, Y0); Y < Math.min(W, Y0 + q.h); Y++) for (let X = Math.max(0, X0); X < Math.min(W, X0 + q.w); X++) {
            const k4 = (Y * W + X) * 4, sx = X - f.dx, sy = Y - f.dy;
            if (!movel[k4 + 3] || sx < 0 || sy < 0 || sx >= W || sy >= W || m[(sy * W + sx) * 4 + 3] < 128) continue;
            const [uX, vX] = uvDe(X, Y);
            for (let z = 0; z <= BRACO_DO_SOFA[1]; z++) {
              const u = uX + du * z, v = vX + dv * z;
              if (u + v > prof && bracos.some(([u0, u1, v0, v1]) => u >= u0 && u <= u1 && v >= v0 && v <= v1)) { movel[k4 + 3] = 0; break; }
            }
          }
        }
        // O BALÃO DA REAÇÃO, por cima da cabeça (16 × 16, os do Kenney)
        const bl = balao && balaoDe(balao);
        if (bl) {
          const bx = Math.round(px - bl.w / 2 + 6), by = Y0 + a.topo - bl.h - 3;
          for (let y = 0; y < bl.h; y++) for (let x = 0; x < bl.w; x++) { const s4 = (y * bl.w + x) * 4, X = bx + x, Y = by + y; if (bl.px[s4 + 3] < 128 || X < 0 || Y < 0 || X >= W || Y >= W) continue; const d = (Y * W + X) * 4; for (let c = 0; c < 4; c++) movel[d + c] = bl.px[s4 + c]; peColuna[X] = Math.max(peColuna[X], Math.round(py)); }
        }
        p = { id: 'pessoa-' + pessoa.id, movel, sombra: VAZIA, topo: Y0 + a.topo - (bl ? 20 : 0), peColuna, caixa: [Math.max(0, X0 - 4), Math.max(0, Y0 - (bl ? 24 : 0)), Math.min(W, X0 + q.w), Math.min(W, Y0 + q.h)] };
        if (pecasDasPessoas.size > 80) pecasDasPessoas.clear(); // (8 pessoas × 4 tempos da respiração cabem)
        ultimaPecaDaPessoa.set(pessoa.id, p); // (para o teste)
        pecasDasPessoas.set(chave, p);
      }
      const r = 0.28;
      itens.push({ p, dx: 0, dy: 0, fator: 1, pe: [lugar.u - r, lugar.u + r, lugar.v - r, lugar.v + r], sobre: lugar.sobre,
        // DE COSTAS PARA QUEM OLHA (relato dele, 16/10/2026: "parece que os coelhos estão flutuando no sofá"): virado para a
        // TV, quem senta tem o encosto do NOSSO lado, e o móvel vai por cima dele, como o coelho na poltrona do quarto
        atras: !!lugar.sobre && String(lugar.olha).startsWith('n'), nome: pessoa.nome, cabeca: [px, Y0 + a.topo] });
    }
    pessoasIniciadas = true;
    return itens;
  }
  // A caminhada: busca em largura pela grade, nas 4 direções da grade (que na tela são as 4 diagonais).
  function caminho(de, para) {
    const alvo = new Set(para.map(([i, j]) => i * N + j)), veio = new Map([[de[0] * N + de[1], -1]]), fila = [de[0] * N + de[1]];
    for (let q = 0; q < fila.length; q++) {
      const k = fila[q];
      if (alvo.has(k)) { const r = []; for (let x = k; x !== -1; x = veio.get(x)) r.unshift([Math.floor(x / N), x % N]); return r; }
      const i = Math.floor(k / N), j = k % N;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const b = (i + di) * N + j + dj;
        if (!veio.has(b) && livre(i + di, j + dj)) { veio.set(b, k); fila.push(b); }
      }
    }
    return null;
  }
  const DIR = { '1,0': 'sudoeste', '-1,0': 'nordeste', '0,1': 'sudeste', '0,-1': 'noroeste' };
  // De onde o coelho sai: a casa dele, ou (se um móvel foi arrastado para cima dela) a casa livre mais perto.
  function saida() {
    const c = [Math.floor(coelho.u), Math.floor(coelho.v)];
    if (livre(...c)) return c;
    return todasAsCasas().filter(([i, j]) => livre(i, j)).sort((a, b) => Math.hypot(a[0] - c[0], a[1] - c[1]) - Math.hypot(b[0] - c[0], b[1] - c[1]))[0];
  }
  function andarAte(c) {
    if (semAndar) { const f = c[c.length - 1]; coelho.u = f[0] + 0.5; coelho.v = f[1] + 0.5; coelho.caminho = []; chegar(); }
    else { coelho.u = c[0][0] + 0.5; coelho.v = c[0][1] + 0.5; coelho.caminho = c.slice(1); if (!coelho.caminho.length) chegar(); }
  }
  // A ANIMAÇÃO ANTES DA FUNÇÃO (pedido dele, 16/10/2026: "todos os móveis que possuem função deveriam primeiro tocar a
  // animação, depois a funcionalidade"): clicado o móvel, o coelho vai até ele e faz o que faz ali (senta ao computador,
  // para diante do abajur), e só então a função abre. O guarda-roupa já era assim (as portas abrem antes da aba).
  let funcaoNaChegada = null; // { destino, f, prazo }
  const destinoDe = (id) => (id === 'mesa' ? 'cadeira' : id);
  function cumprirNaChegada(destino, agora) {
    if (!funcaoNaChegada || (destino && funcaoNaChegada.destino !== destino)) return;
    const { f, prazo } = funcaoNaChegada;
    funcaoNaChegada = null; clearTimeout(prazo);
    if (agora) acao(f); else setTimeout(() => acao(f), 200);
  }
  function pedirNaChegada(id, f) {
    const destino = destinoDe(id);
    if (funcaoNaChegada) clearTimeout(funcaoNaChegada.prazo);
    funcaoNaChegada = null;
    // já está lá (sentado ao computador, parado diante do abajur): a função vem na hora
    if (coelho.destino === destino && !coelho.caminho.length && !coelho.trans && !coelho.aproximar && !coelho.descendo) { acao(f); return; }
    // se algo prender o coelho no caminho, a função não se perde
    funcaoNaChegada = { destino, f, prazo: setTimeout(() => cumprirNaChegada(destino, true), 8000) };
    ir(id);
  }
  function ir(id) {
    // Outro destino (o estado mudou e ele foi para outro lugar): a função pedida não espera mais por ele.
    if (funcaoNaChegada && funcaoNaChegada.destino !== destinoDe(id)) cumprirNaChegada(null, true);
    const pt = pontos()[id];
    if (!pt || !pt.ao.length) return cumprirNaChegada(destinoDe(id), true);
    // Sentado ou deitado: LEVANTA primeiro, e só então anda.
    const atual = coelho.destino && !coelho.caminho.length && !coelho.trans && !coelho.aproximar ? pontos()[coelho.destino] : null;
    if (atual && atual.onde && coelho.destino !== id) return levantar(() => ir(id));
    // Para sentar, ele anda até a casa livre MAIS PERTO DA BEIRADA (a da frente do assento): chegando por outra casa, o
    // último trecho em linha reta atravessava o móvel. No pufe, o lado para onde ele vai olhar é sorteado antes.
    let alvos = pt.ao;
    if (pt.onde) {
      if (id === 'pufe') coelho.olharNoPufe = coelho.ladoDoPufe = window.olharNoPufeDoTeste ?? ['sudeste', 'sudoeste', 'nordeste', 'noroeste'][Math.floor(Math.random() * 4)];
      const ro = roteiro(id, pontos()[id]), d = ([i, j]) => Math.hypot(i + 0.5 - ro.beira[0], j + 0.5 - ro.beira[1]);
      alvos = [[...pt.ao].sort((a, b) => d(a) - d(b))[0]];
    }
    const c = caminho(saida(), alvos);
    if (!c) return cumprirNaChegada(destinoDe(id), true);
    if (id === 'mesa') return ir('cadeira');
    // a cadeira sai da mesa e gira para o quarto, com a frente do assento do lado de onde ele vem
    if (id === 'cadeira') { const L = lugarNaMesa(); coelho.cadeiraFase = 'sentar'; levarCadeira(L.P0, L.th + Math.PI, 900); }
    coelho.pose = 'parado'; coelho.destino = id;
    andarAte(c);
  }
  // A COREOGRAFIA DE SENTAR (relato de 14/10/2026: "ele vai alterando a animação no ar; deveria primeiro chegar no
  // objeto"). Três tempos: (1) anda até a BEIRADA (o ponto do chão logo na frente do assento, ou ao lado da cama),
  // (2) vira de costas para o assento e toca os quadros de sentar ALI, com os pés no chão, (3) no fim, a pose no assento.
  // Levantar é o mesmo ao contrário, e só depois ele anda.
  const VET = { sudoeste: [1, 0], sudeste: [0, 1], nordeste: [-1, 0], noroeste: [0, -1] };
  // A TRANSIÇÃO PELO CENTRO DO CORPO (relato de 14/10/2026: "ele teleporta"). Cada quadro do meio tem outra forma (de pé,
  // agachado, sentado, deitado); posicionado pelo pé, o corpo pulava a cada troca. Agora a transição sabe a pose de SAÍDA
  // (de pé na beirada) e a de CHEGADA (no assento, ou deitado na cama), e o CENTRO do corpo desliza de uma para a outra,
  // com aceleração suave: cada quadro é desenhado com o próprio centro nesse caminho. O pé (para a sombra e a
  // profundidade) e a altura vão juntos.
  const ASSENTO = { pufe: 30, poltrona: 22, cama: 30, cadeira: ASSENTO_CADEIRA }; // a altura de verdade do assento (a linha das pernas)
  // Na cama, a pose sai de "dormindo": para deitar, do estado (ausente dorme); para LEVANTAR, do que ele está fazendo
  // (relato de 14/10/2026: ele dormia e levantava com o livro, porque o estado já tinha virado "à toa").
  function poseDoAssento(id, dormindo) {
    if (id === 'cama') return dormindo ? (coelho.largado || performance.now() - coelho.desde > 20000 ? 'dormindo-largado' : 'dormindo') : 'lendo';
    return id === 'poltrona' ? 'sentado-poltrona' : 'sentado'; // (na cadeira, senta de frente para o quarto; o computador vem depois)
  }
  function roteiro(id, pt, dormindo = estado === 'ausente') {
    let beira, nomeT;
    if (id === 'cama') {
      nomeT = dormindo ? 'deitar' : 'deitar-lendo';
      beira = pt.beira; // encostado na cama, no lado comprido da frente
    } else {
      const [vu, vv] = VET[pt.olha], r = id === 'pufe' ? 0.62 : 0.7; // no pufe, encostado na borda (0,45 do assento) antes de subir
      beira = [pt.onde[0] + vu * r, pt.onde[1] + vv * r];
      nomeT = 'sentar';
    }
    let quadros = [...quadrosDe(nomeT, pt.olha).quadros];
    // NA CAMA, PRIMEIRO SENTA NA BEIRADA (relato de 14/10/2026: "no primeiro quadro ele já está lendo"). O deitar do
    // PixelLab começa sentado, e o deitar-lendo, sentado com o livro aberto. Na frente vão os três primeiros do sentar (de
    // pé, agachando) e, para ler, o sentado SEM livro do deitar: ele senta, abre o livro e só então se deita.
    // O sentar é DE COSTAS PARA A CAMA (olhaNaBeira, para fora do lado comprido), como no pufe; sentado na beirada, ele gira
    // pelo meio do caminho (a pose sentada na direção entre as duas, quando o desenho a tem) até o comprido da cama.
    let dirDe = pt.olha;
    if (id === 'cama') {
      dirDe = pt.olhaNaBeira ?? pt.olha;
      const sentar = quadrosDe('sentar', dirDe).quadros.slice(0, 3);
      const ANEL = ['sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste', 'norte', 'nordeste', 'leste'];
      const i = ANEL.indexOf(dirDe), j = ANEL.indexOf(pt.olha), dif = (j - i + 8) % 8;
      const meio = dif === 2 ? ANEL[(i + 1) % 8] : dif === 6 ? ANEL[(i + 7) % 8] : null;
      const girando = meio && ANIM.sentado?.[meio] ? [ANIM.sentado[meio].quadros[0]] : [];
      quadros = [...sentar, ...girando, ...(nomeT === 'deitar-lendo' ? [quadrosDe('deitar', pt.olha).quadros[0]] : []), ...quadros];
    }
    // Na poltrona de frente, o fim do sentar já abre os braços até os apoios (trecho próprio, sem a poltrona inventada
    // que a primeira tentativa desenhou): os 4 primeiros quadros do sentar e os 2 dos braços.
    if (id === 'poltrona' && ANIM.bracos?.[pt.olha]) quadros = [...quadros.slice(0, 4), ...ANIM.bracos[pt.olha].quadros];
    return { beira, dirDe, atrasNaBeira: dirDe.startsWith('n'), quadros, de: { chao: beira, h: 0, anim: 'parado' }, para: { chao: pt.onde, h: pt.sobe, anim: poseDoAssento(id, dormindo) } };
  }
  const DUR_TOTAL = 1500; // a transição inteira (sentar, deitar), com quantos quadros tiver
  function tocar(id, pt, ro, reverso, depois) {
    if (semAndar || !ro.quadros.length) { depois(); return; }
    coelho.trans = {
      quadros: reverso ? [...ro.quadros].reverse() : ro.quadros, de: reverso ? ro.para : ro.de, para: reverso ? ro.de : ro.para,
      reverso, t0: performance.now(), dur: DUR_TOTAL * (ro.quadros.length > 6 ? 1.3 : 1), depois, alvo: id, dir: pt.olha, dirDe: ro.dirDe, atrasNaBeira: ro.atrasNaBeira,
    };
  }
  // Onde fica o centro do corpo de uma pose em relação ao ponto do chão embaixo dela (sem a altura do assento).
  function desvioDaPose(pose, dir) {
    const a = quadrosDe(pose.anim, dir), q = a.quadros[0];
    return [q.cx - a.peX, q.cy - a.peY - 1];
  }
  // O último trecho a pé, fora da grade: da casa até a beirada (ou de volta).
  function aproximar(alvo, atras, sobre, depois) {
    if (semAndar) { coelho.u = alvo[0]; coelho.v = alvo[1]; depois(); return; }
    coelho.aproximar = { alvo, atras, sobre, depois };
  }
  function chegar() {
    const pt = coelho.destino && pontos()[coelho.destino];
    if (!pt) { coelho.pose = 'parado'; if (coelho.varrendoNoSalao) { coelho.varrendoAte = performance.now() + 5000; coelho.dir = varrerDeFrente(coelho.dir); } return; }
    if (!pt.onde) { if (coelho.destino === 'guarda-roupa' && VISTAS_ABERTO) { guardaRoupaAberto = true; if (FUNCOES?.gavetas && !soVer && !EDITANDO) gavetasPedidas = true; } return chegarDeVez(); }
    coelho.largado = Math.random() < 0.5; // dormindo rígido ou largado: sorteado antes, a transição já vai para ele
    const id = coelho.destino, p2 = pontos()[id], ro = roteiro(id, p2);
    aproximar(ro.beira, ro.atrasNaBeira, id, () => { coelho.dir = ro.dirDe; tocar(id, p2, ro, false, () => chegarDeVez()); });
  }
  function levantar(depois) {
    // Da cadeira: ela sai da mesa, gira com ele de volta para o quarto, e só então ele levanta (pela frente do assento).
    if (coelho.destino === 'cadeira' && coelho.cadeiraFase !== 'sentar') {
      const L = lugarNaMesa();
      coelho.descendo = true; coelho.cadeiraFase = 'girando';
      levarCadeira(L.P0, L.th, 700, () => levarCadeira(L.P0, L.th + Math.PI, 1000, () => { coelho.descendo = false; coelho.cadeiraFase = 'sentar'; levantar(depois); }));
      return;
    }
    // No pufe, virado para outro lado: primeiro se vira de volta para o lado por onde subiu (a virada suave leva até
    // 400 ms), e só então desce por ele.
    if (coelho.destino === 'pufe' && coelho.ladoDoPufe && coelho.olharNoPufe !== coelho.ladoDoPufe) {
      coelho.olharNoPufe = coelho.ladoDoPufe;
      coelho.descendo = true;
      setTimeout(() => { coelho.descendo = false; levantar(depois); }, 450);
      return;
    }
    const id = coelho.destino, pt = pontos()[id], ro = roteiro(id, pt, coelho.pose === 'dormindo');
    coelho.destino = null; coelho.pose = 'parado';
    tocar(id, pt, ro, true, () => {
      if (id === 'cadeira') coelho.cadeiraFase = null;
      coelho.u = ro.beira[0]; coelho.v = ro.beira[1];
      const c = saida();
      aproximar([c[0] + 0.5, c[1] + 0.5], ro.atrasNaBeira, id, () => depois());
    });
  }
  function chegarDeVez() {
    const pt = coelho.destino && pontos()[coelho.destino];
    if (!pt) { coelho.pose = 'parado'; return; }
    coelho.dir = pt.olha;
    coelho.pose = coelho.destino === 'cama' ? (estado === 'ausente' ? 'dormindo' : 'lendo') : pt.pose;
    // Sentado de frente para o quarto: a cadeira gira com ele até o computador e rola até a mesa.
    if (coelho.destino === 'cadeira') {
      const L = lugarNaMesa(); coelho.descendo = true; coelho.cadeiraFase = 'girando';
      levarCadeira(L.P0, L.th, 1000, () => levarCadeira(L.S, L.th, 700, () => { coelho.cadeiraFase = 'mesa'; coelho.descendo = false; cumprirNaChegada('cadeira'); if (coelho.redecidir) { coelho.redecidir = false; decidir(); } }));
    }
    else cumprirNaChegada(coelho.destino);
    // DORMINDO (ideia dele): às vezes rígido, às vezes largado; o rígido relaxa sozinho depois de um tempo.
    coelho.desde = performance.now();
  }
  // O ESTADO REAL DECIDE O LUGAR. Em call, a poltrona faz o papel do computador, que o quarto ainda não tem.
  function decidir() {
    if (coelho.trans || coelho.aproximar || coelho.descendo) { coelho.redecidir = true; return; } // no meio de sentar ou levantar: decide quando terminar
    if (CENA === 'salao') { coelho.varrendoNoSalao = false; if (pontos().balcao && coelho.destino !== 'balcao') ir('balcao'); return; } // o recado, atrás do balcão
    if (estado === 'ausente' || (estado === 'atoa' && modo === 'noite')) {
      // Já na cama: só troca entre ler e dormir, sem levantar.
      if (coelho.destino === 'cama' && !coelho.caminho.length) { chegarDeVez(); return; }
      return ir('cama');
    }
    if (estado === 'call') return ir(VISTAS_CADEIRA && ARR.mesa ? 'cadeira' : 'poltrona');
    const atual = coelho.destino && !coelho.caminho.length ? pontos()[coelho.destino] : null;
    if (atual && atual.onde) return levantar(() => {});
    coelho.destino = null; coelho.pose = 'parado';
    const c = caminho(saida(), [saida()]); if (c) andarAte(c);
  }
  // NO SALÃO, O COELHO DO RECADO VARRE (pedido dele, 30/10/2026, a opção 1): de vez em quando ele sai do balcão, vai a
  // uma casa livre perto dele, varre uns 5 s e volta. Não sai com o recado aberto, e clicar no balcão o chama de volta
  // (acao): o balão só aparece com ele lá, e o tempo de leitura conta de quando aparece.
  function varrerOSalao() {
    if (semAndar || !Object.keys(ANIM.varrendo ?? {}).length || coelho.trans || coelho.aproximar || coelho.caminho.length) return;
    if (coelho.varrendoNoSalao) {
      if (performance.now() < (coelho.varrendoAte ?? 0)) return;
      coelho.varrendoNoSalao = false;
      return ir('balcao');
    }
    if (coelho.destino !== 'balcao' || !ARR.balcao || !document.getElementById('recado').hidden || Math.random() >= 1 / 4) return;
    const [bu, bv] = centro(peDe('balcao'));
    // (nem na casa de quem está na call no chão ou de pé: os dois um dentro do outro)
    const daTurma = new Set(lugaresDasPessoas().filter(({ lugar }) => !lugar.sobre).map(({ lugar }) => Math.floor(lugar.u) * N + Math.floor(lugar.v)));
    const perto = todasAsCasas().filter(([i, j]) => { const d = Math.hypot(i + 0.5 - bu, j + 0.5 - bv); return livre(i, j) && !daTurma.has(i * N + j) && d > 2.5 && d < 5.5; });
    const c = perto.length && caminho(saida(), [perto[Math.floor(Math.random() * perto.length)]]);
    if (!c) return;
    coelho.destino = null; coelho.pose = 'parado'; coelho.varrendoNoSalao = true; coelho.varrendoAte = 0;
    andarAte(c);
  }
  // VARRER DE FRENTE (relato dele, 09/11/2026: "o coelho está varrendo de costas"): varrer é para ser visto; virado para o
  // fundo só se viam as costas e o cabo. Ao começar, ele vira para quem olha, pela virada suave: nordeste → sudeste,
  // noroeste → sudoeste (e as retas para a diagonal da frente mais perto).
  const DE_FRENTE_PARA_VARRER = { nordeste: 'sudeste', noroeste: 'sudoeste', norte: 'sudoeste', leste: 'sudeste', oeste: 'sudoeste', sul: 'sudeste' };
  function varrerDeFrente(dir) { return DE_FRENTE_PARA_VARRER[dir] ?? dir; }
  // À toa, de dia: de tempos em tempos, uma casa livre qualquer.
  function passear() {
    if (CENA === 'salao') return varrerOSalao();
    if (estado !== 'atoa' || modo === 'noite' || coelho.caminho.length || coelho.destino || coelho.trans || coelho.aproximar) return;
    // VARRER (pedido dele, 30/10/2026): numa parada a cada três, em vez de sair andando, ele varre onde está, por uns 4 s
    // (o próximo passeio vem de 4 a 7 s depois). Com movimento reduzido, não: varrer é só movimento.
    if (!semAndar && Object.keys(ANIM.varrendo ?? {}).length && Math.random() < 1 / 3) { coelho.varrendoAte = performance.now() + 4000; coelho.dir = varrerDeFrente(coelho.dir); return; }
    const livres = todasAsCasas().filter(([i, j]) => livre(i, j));
    const c = caminho(saida(), [livres[Math.floor(Math.random() * livres.length)]]);
    if (c) andarAte(c);
  }
  // O MÓVEL GANHA DO COELHO (relato dele, 09/11/2026, com a foto do coelho dentro de um móvel do salão: "se eu arrastar um
  // móvel para onde já tem um personagem, nada impede que eu cometa essa sobreposição"). O arraste não é impedido: arrastado,
  // girado, duplicado, posto de volta, desfeito, trocada a planta ou relido do servidor (salao:mudou), quem está numa casa
  // que virou pé de móvel SAI dela. Conferido a cada passo do relógio, e não em cada lugar que mexe na arrumação (são uns
  // dez, e o próximo que nascer esqueceria). Sentado ou deitado no próprio móvel não conta: o ponto anda com o móvel.
  // - Andando: o móvel caiu no caminho (ou no fim dele) → refaz a rota a partir de onde ele está, para o mesmo lugar.
  // - Parado dentro do pé de um móvel → anda em linha reta até a casa livre mais perto (com menos movimento, já aparece lá) e,
  //   se estava indo a um móvel (o balcão), volta a ele pelo caminho de sempre.
  // - No salão, o coelho do recado cujo balcão mudou de lugar volta para trás dele (senão ficava parado no meio do salão,
  //   atrás de nada).
  let empurroesDaCadeira = { arrumacao: '', vezes: 0 };
  const cadeiraEmCimaDeMovel = () => Object.keys(ARR).some((m) => {
    if (m === 'mesa' || ehDeitado(m)) return false;
    const [u0, u1, v0, v1] = peDe(m);
    return Math.hypot(cadeira.u - Math.min(u1, Math.max(u0, cadeira.u)), cadeira.v - Math.min(v1, Math.max(v0, cadeira.v))) < R_CADEIRA - 0.02;
  });
  function tirarDeCima() {
    if (arrastando || viva) return; // (com o móvel na mão, espera o encaixe)
    // A CADEIRA DO COMPUTADOR (com ou sem ele sentado) parada em cima de um móvel posto ali: ela é empurrada para fora, como
    // quando o móvel é solto ali (colidir). Só a mesa não conta: ao computador, a cadeira fica rente a ela. No máximo 3
    // empurrões por arrumação (espremida entre dois móveis, ela não fica sendo empurrada a cada passo, nem guardada a cada um).
    if (CENA === 'quarto' && VISTAS_CADEIRA && !cadeiraMexendo() && cadeiraEmCimaDeMovel()) {
      const a = JSON.stringify(ARR);
      if (empurroesDaCadeira.arrumacao !== a) empurroesDaCadeira = { arrumacao: a, vezes: 0 };
      if (empurroesDaCadeira.vezes++ < 3) { colidir(); acordarCadeira(); }
    }
    if (coelho.trans || coelho.aproximar || coelho.descendo || coelho.pirueta) return; // (no meio de sentar ou levantar: no próximo passo)
    const id = coelho.destino, pt = id ? pontos()[id] : null;
    // o móvel em que ele estava sentado foi guardado (ou sumiu na troca de planta): de pé, e o estado decide de novo
    if (id && !pt && !coelho.caminho.length) { coelho.destino = null; coelho.pose = 'parado'; coelho.cadeiraFase = null; decidir(); return; }
    if (pt?.onde && !coelho.caminho.length) return; // sentado ou deitado no móvel dele: é o lugar dele
    if (coelho.caminho.length) {
      if (coelho.caminho.every(([i, j]) => livre(i, j))) return;
      let alvos;
      if (id && pt?.ao.length) {
        alvos = pt.ao;
        if (pt.onde) { const ro = roteiro(id, pt), d = ([i, j]) => Math.hypot(i + 0.5 - ro.beira[0], j + 0.5 - ro.beira[1]); alvos = [[...pt.ao].sort((a, b) => d(a) - d(b))[0]]; }
      } else {
        const fim = coelho.caminho[coelho.caminho.length - 1];
        alvos = [livre(...fim) ? fim : todasAsCasas().filter(([i, j]) => livre(i, j)).sort((a, b) => Math.hypot(a[0] - fim[0], a[1] - fim[1]) - Math.hypot(b[0] - fim[0], b[1] - fim[1]))[0]].filter(Boolean);
      }
      const c = alvos.length && caminho(saida(), alvos);
      // (a rota nova começa na casa dele: ele termina o passo até o meio dela e segue)
      if (c) { if (semAndar) andarAte(c); else coelho.caminho = c; return; }
      coelho.caminho = []; // sem rota: fica onde está e cai no caso de baixo
      if (!coelho.destino || !pt?.onde) coelho.pose = 'parado';
    }
    const casa = [Math.floor(coelho.u), Math.floor(coelho.v)];
    if (livre(...casa)) {
      if (CENA === 'salao' && id === 'balcao' && pt && !pt.ao.some(([i, j]) => i === casa[0] && j === casa[1]) && pt.ao.length) { coelho.destino = null; ir('balcao'); }
      return;
    }
    // a casa livre mais perto que não seja a do gato nem a de quem está no chão do salão (os dois um dentro do outro)
    const ocupadas = new Set(CENA === 'salao' ? lugaresDasPessoas().filter(({ lugar }) => !lugar.sobre).map(({ lugar }) => Math.floor(lugar.u) * N + Math.floor(lugar.v)) : temPet() && gato.sobe === 0 ? [Math.floor(gato.u) * N + Math.floor(gato.v)] : []);
    const perto = (q) => todasAsCasas().filter(([i, j]) => livre(i, j) && (!q || !ocupadas.has(i * N + j))).sort((a, b) => Math.hypot(a[0] - casa[0], a[1] - casa[1]) - Math.hypot(b[0] - casa[0], b[1] - casa[1]))[0];
    const s = perto(true) ?? perto(false);
    if (!s) return;
    coelho.pose = 'parado'; coelho.varrendoAte = 0;
    // O guarda-roupa não é chamado de novo: chegar a ele abre as portas e a função (as gavetas), e ninguém pediu isso agora.
    const volta = id && id !== 'guarda-roupa' ? id : null;
    coelho.destino = null;
    aproximar([s[0] + 0.5, s[1] + 0.5], false, null, () => { if (volta) ir(volta); });
  }
  const quadroBuf = new Uint8ClampedArray(W * W * 4), peBuf = new Int16Array(W).fill(-1), semSombra = new Uint8ClampedArray(W * W * 4);
  // A LANTERNA (ver FONTES): só no quarto, de noite, e só com o corpo que tem as poses dela.
  let lanternaAgora = null;
  const lanternaNaMao = () => CENA === 'quarto' && modo === 'noite' && !!Object.keys(ANIM['andando-lanterna'] ?? {}).length && !!Object.keys(ANIM['parado-lanterna'] ?? {}).length;
  const vaiEVolta = (i, n) => { if (n < 2) return 0; const p = i % (2 * n - 2); return p < n ? p : 2 * n - 2 - p; };
  // a direção em (u, v) de cada uma das 8 (as diagonais da tela são os eixos da grade; as retas, o meio entre duas)
  const R2 = Math.SQRT1_2, VET8 = { sudoeste: [1, 0], sudeste: [0, 1], nordeste: [-1, 0], noroeste: [0, -1], sul: [R2, R2], leste: [-R2, R2], oeste: [R2, -R2], norte: [-R2, -R2] };
  // O FOCO DA LANTERNA: o mesmo leque dos aparelhos (focoDe), saindo da mão dele, girado pela varrida.
  function focoDaLanterna() {
    const L = lanternaAgora; if (!L) return null;
    const [f0u, f0v] = VET8[L.dir] ?? VET8.sudeste, c = Math.cos(L.ang), s = Math.sin(L.ang);
    const fu = f0u * c - f0v * s, fv = f0u * s + f0v * c, alcance = 4.2, largura = 1.1, u0 = L.u + fu * 0.35, v0 = L.v + fv * 0.35;
    const cantos = [[u0 - fv * 0.6, v0 + fu * 0.6], [u0 + fv * 0.6, v0 - fu * 0.6], [u0 + fu * alcance - fv * largura, v0 + fv * alcance + fu * largura], [u0 + fu * alcance + fv * largura, v0 + fv * alcance - fu * largura]].map(([a, b]) => ponto(a, b));
    const caixa = [Math.floor(Math.min(...cantos.map((q) => q[0]))) - 4, Math.floor(Math.min(...cantos.map((q) => q[1]))) - 70, Math.ceil(Math.max(...cantos.map((q) => q[0]))) + 4, Math.ceil(Math.max(...cantos.map((q) => q[1]))) + 4];
    return { u0, v0, fu, fv, cor: [255, 236, 190], alcance, largura, forca: 0.42, caixa };
  }
  // [x, y, alcance, força, cor] da lâmpada da lanterna: no meio do facho, um pouco acima do chão (onde está o que ela ilumina)
  function lampadaDaLanterna(F) {
    const [x, y] = ponto(F.u0 + F.fu * 1.8, F.v0 + F.fv * 1.8);
    return [x, y - 10, 40, 0.38, F.cor.map((c) => c / 255)];
  }
  window.lanternaDoTeste = () => ({ naMao: lanternaNaMao(), agora: lanternaAgora && { ...lanternaAgora }, foco: focoDaLanterna() }); // para o teste
  let ultimaCaixa = null, coelhoPe = null, coelhoTopo = 0, coelhoChave = 0, rotuloDoQuadro = '', coelhoLinha = W, coelhoSobre = null, coelhoAtras = false, coelhoAtrasDaMesa = false;
  function pecaDoCoelho() {
    const tr = coelho.trans, ap = coelho.aproximar;
    const pt = !tr && !ap && coelho.destino && !coelho.caminho.length ? pontos()[coelho.destino] : null;
    // No ponto, o olhar é o do móvel AGORA: girar a poltrona com ele sentado vira o coelho junto.
    if (pt) coelho.dir = pt.olha;
    let u, v, subida = 0, quadroT = null, sobreT = null, atrasT = false;
    let centroT = null, indiceT = 0;
    if (tr) {
      const f = FORCAR?.f ?? Math.min(1, (performance.now() - tr.t0) / tr.dur);
      coelho.dir = tr.dir;
      // EM DUAS ETAPAS (relato de 14/10/2026: ele começava longe e deslizava pelo ar até o assento). Na primeira, ele SOBE
      // e o corpo passa da beirada para a BORDA do móvel (meia casa para dentro, no máximo); na segunda, já em cima, se
      // acomoda até o lugar (o meio da cama, o assento). "p" é o quanto ele já está no móvel (0 na beirada, 1 no lugar),
      // nos dois sentidos: ao levantar, ele vai do lugar à borda ainda em cima, e só então desce.
      const p = tr.reverso ? 1 - f : f, liso = (x) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
      const B = tr.reverso ? tr.para : tr.de, S = tr.reverso ? tr.de : tr.para;
      const du = S.chao[0] - B.chao[0], dv = S.chao[1] - B.chao[1], dist = Math.hypot(du, dv) || 1, k = Math.min(1, 0.45 / dist);
      const borda = [B.chao[0] + du * k, B.chao[1] + dv * k];
      // O corpo passa a borda um pouco ANTES de a altura subir: sentado no ar ao lado do móvel era o "flutuar".
      // NO PUFE, UM PULINHO (relato de 14/10/2026: "ainda está deslizando"): o "sentar" do PixelLab é sentar NO CHÃO —
      // cinco quadros de pé e agachando, e só o último sentado. Subindo junto, ele chegava em cima do pufe ainda de pé.
      // Então ele agacha na beirada, com os pés no chão, e sobe de uma vez já sentado; o fim é se ajeitar no assento.
      const pulo = tr.alvo === 'pufe', n = tr.quadros.length;
      const eB = pulo ? liso((p - 0.36) / 0.3) : liso(p / 0.35);
      const e1 = pulo ? liso((p - 0.36) / 0.3) : liso((p - 0.08) / 0.47); // o impulso começa ainda agachado
      const e2 = pulo ? liso((p - 0.7) / 0.3) : liso((p - 0.55) / 0.45);
      const eO = pulo ? liso(p / 0.6) : liso(p);
      const iOrig = pulo ? (p < 0.45 ? Math.min(n - 2, Math.floor((p / 0.45) * (n - 1))) : n - 1) : Math.min(n - 1, Math.floor(p * n));
      indiceT = tr.reverso ? n - 1 - iOrig : iOrig;
      u = e2 > 0 ? borda[0] + (S.chao[0] - borda[0]) * e2 : B.chao[0] + (borda[0] - B.chao[0]) * eB;
      v = e2 > 0 ? borda[1] + (S.chao[1] - borda[1]) * e2 : B.chao[1] + (borda[1] - B.chao[1]) * eB;
      subida = B.h + (S.h - B.h) * e1;
      // O centro do corpo: o ponto do chão, menos a altura, mais o centro da forma (de pé → sentado ou deitado).
      const oB = desvioDaPose(B, tr.dirDe ?? tr.dir), oS = desvioDaPose(S, tr.dir), [gx, gy] = ponto(u, v);
      centroT = [gx + oB[0] + (oS[0] - oB[0]) * eO, gy - subida + oB[1] + (oS[1] - oB[1]) * eO];
      quadroT = { a: quadrosDe('parado', tr.dir), q: tr.quadros[indiceT] };
      sobreT = tr.alvo;
      atrasT = subida < 2 ? tr.atrasNaBeira : tr.alvo === 'poltrona' && tr.dir.startsWith('n');
    } else if (ap) { u = coelho.u; v = coelho.v; sobreT = ap.sobre; atrasT = ap.atras; }
    else [u, v] = pt && pt.onde ? pt.onde : [coelho.u, coelho.v];
    const sentado = (pt && pt.onde) || null;
    const [px, py] = ponto(u, v);
    if (ultimaCaixa) {
      const [a, b, c, d] = ultimaCaixa;
      for (let y = b; y < d; y++) for (let x = a; x < c; x++) if (x >= 0 && y >= 0 && x < W && y < W) quadroBuf[(y * W + x) * 4 + 3] = 0;
      peBuf.fill(-1);
    }
    // A ANIMAÇÃO pelo que ele está fazendo: andando, sentado (lendo ou dormindo, na cama), falando de pé, ou parado.
    const nomeAnim0 = FORCAR?.anim ? FORCAR.anim : coelho.caminho.length || ap ? 'andando'
      : pt && pt.onde ? (coelho.pose === 'lendo' ? 'lendo' : coelho.pose === 'dormindo' ? (coelho.largado || performance.now() - coelho.desde > 20000 ? 'dormindo-largado' : 'dormindo') : coelho.destino === 'poltrona' ? 'sentado-poltrona' : coelho.destino === 'cadeira' ? (coelho.cadeiraFase === 'mesa' ? 'no-computador' : 'sentado') : 'sentado')
      : performance.now() < (coelho.acenandoAte ?? 0) ? (Object.keys(ANIM.acenando ?? {}).length ? 'acenando' : 'falando') // alguém chegou pela porta de entrada
      : falando ? 'falando' : (estado === 'atoa' || CENA === 'salao') && performance.now() < (coelho.varrendoAte ?? 0) ? 'varrendo' : 'parado';
    // A LANTERNA: de noite, de pé no quarto, andando ou parado. Parado, ele varre o quarto com ela (procurando).
    const comLanterna = !tr && !FORCAR?.anim && lanternaNaMao();
    const nomeAnim = comLanterna && nomeAnim0 === 'andando' ? 'andando-lanterna'
      : comLanterna && nomeAnim0 === 'parado' ? (semAndar ? 'parado-lanterna' : 'procurando-lanterna') : nomeAnim0;
    // A VIRADA SUAVE (ideia dele, 14/10/2026): a direção que APARECE anda um passo por quadro no círculo das 8, pelo lado
    // mais curto, até a que ele quer; os passos do meio são a pose dele (de pé ou sentado) naquela direção. 90° = 200 ms.
    const ANEL = ['sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste', 'norte', 'nordeste', 'leste'];
    if (tr || semAndar || !coelho.dirVista) coelho.dirVista = coelho.dir;
    else if (coelho.dirVista !== coelho.dir && coelho.ultimoGiro !== coelho.quadro) {
      const i = ANEL.indexOf(coelho.dirVista), j = ANEL.indexOf(coelho.dir), dif = (j - i + 8) % 8;
      coelho.dirVista = ANEL[(i + (dif <= 4 ? 1 : -1) + 8) % 8];
      coelho.ultimoGiro = coelho.quadro;
    }
    const virando = coelho.dirVista !== coelho.dir;
    const animDaVirada = nomeAnim === 'sentado' || nomeAnim === 'sentado-poltrona' ? 'sentado' : comLanterna ? 'parado-lanterna' : 'parado';
    // A PIRUETA do carinho (ver "O CARINHO NO COELHO"): a pose parada em cada uma das 8 direções, com o pulinho
    const giro = piruetaAgora(!!tr || !!sentado || !!FORCAR?.anim || CENA !== 'quarto');
    const a = quadroT ? quadroT.a : giro ? quadrosDe('parado', giro.dir) : virando ? quadrosDe(animDaVirada, coelho.dirVista) : quadrosDe(nomeAnim, coelho.dir);
    // PARADO, a respiração é discreta (relato de 14/10/2026: o ciclo inteiro do PixelLab balançava "como bêbado", 5 px
    // na cabeça e 3 px para o lado). Só os quadros mais parecidos com a pose, devagar, a maior parte do tempo nela.
    const RESPIRA = [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 8, 8, 8];
    // AO COMPUTADOR (pedido dele, 14/10/2026: "digitando devagar e de vez em quando mexendo no mouse"): 12 s de roteiro,
    // a 10 quadros por segundo. Os quadros: 0 a pose, 1 e 2 uma mão descendo (um toque), 3 e 4 o pulso no mouse.
    const DIGITA = [...'0011000220001100000220011002200000110000022000110000000220011000002200000110000'].map(Number);
    const MOUSE = [...'03343343433443340000'].map(Number);
    const NO_PC = [...DIGITA, ...MOUSE, ...DIGITA.slice(0, 20)];
    const iq = FORCAR?.iq != null && !quadroT ? FORCAR.iq % a.quadros.length
      : nomeAnim === 'parado' && !quadroT ? Math.min(a.quadros.length - 1, RESPIRA[coelho.quadro % RESPIRA.length])
      : nomeAnim === 'no-computador' && !quadroT ? Math.min(a.quadros.length - 1, NO_PC[coelho.quadro % NO_PC.length])
      // procurando: devagar (um quadro a cada dois), indo e voltando, sem o pulo do último quadro para o primeiro
      : nomeAnim === 'procurando-lanterna' && !quadroT ? vaiEVolta(Math.floor(coelho.quadro / 2), a.quadros.length)
      : coelho.quadro % a.quadros.length;
    const quadro = quadroT ? quadroT.q : giro || virando ? a.quadros[0] : a.quadros[iq];
    baloesDoCoelho = baloesDoCoelhoAgora(nomeAnim);
    rotuloDoQuadro = (quadroT ? 'T' + indiceT + ':' + Math.round(centroT[0]) + ',' + Math.round(centroT[1]) : nomeAnim + iq) + coelho.dirVista + (falando ? Math.floor(coelho.quadro / 3) % 3 : '') + (giro ? 'g' + giro.dir : '') + (baloesDoCoelho.length ? JSON.stringify(baloesDoCoelho) : '');
    const sw = quadro.w, sh = quadro.h;
    const altura = tr ? subida : sentado ? pt.sobe : 0;
    if (tr && quadroT && subida === 0) { /* na beirada: os pés do quadro no chão */ }
    // Na transição, pelo CENTRO do corpo; no resto, pelo pé.
    const X0 = Math.round(centroT ? centroT[0] - quadro.cx : px - a.peX), Y0 = Math.round(centroT ? centroT[1] - quadro.cy : py - a.peY - 1 - altura) - (giro?.pulo ?? 0);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const s = (y * quadro.w + x) * 4;
      const fonte = quadro.px;
      if (fonte[s + 3] < 128) continue;
      const X = X0 + x, Y = Y0 + y;
      if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
      const d = (Y * W + X) * 4;
      quadroBuf[d] = fonte[s]; quadroBuf[d + 1] = fonte[s + 1]; quadroBuf[d + 2] = fonte[s + 2]; quadroBuf[d + 3] = 255;
      // A luz dele, de noite, é a do chão onde o pé está (como a dos móveis).
      peBuf[X] = Math.round(py);
    }
    ultimaCaixa = [X0, Y0, X0 + sw, Y0 + sh];
    // a luz da lanterna sai daqui (parametrosDaLuz): onde ele está, para onde está virado e, procurando, o ângulo da varrida
    lanternaAgora = nomeAnim.endsWith('-lanterna') && !giro ? { u, v, dir: coelho.dirVista, ang: nomeAnim === 'procurando-lanterna' && a.quadros.length > 1 ? (iq / (a.quadros.length - 1) - 0.5) * 1.1 : 0 } : null;
    window.caixaDoCoelho = ultimaCaixa; // para as fotos de perto do teste
    // para o teste do coelho de cada um (e2e/pixel-art/coelho-na-cena.mjs): só os pixels dele, antes da luz da cena
    window.pixelsDoCoelhoDoTeste = () => regiaoDoTeste(quadroBuf, ultimaCaixa);
    // [x, y do chão, altura do assento]: sentado, a sombra sai do assento e cai no chão em volta do móvel.
    coelhoPe = [px, py, altura];
    // A espessura dele na profundidade: de pé, fino; sentado, as pernas à frente; deitado, o corpo inteiro no colchão.
    const deitadoAgora = (pt && pt.onde && coelho.destino === 'cama') || (tr && tr.alvo === 'cama' && subida > 0);
    coelhoChave = py + (deitadoAgora ? 28 : (pt && pt.onde) || (tr && subida > 0) ? 10 : 5);
    // SENTADO OU DEITADO, o que fica abaixo da linha do assento (pernas, pés) está À FRENTE: cada pixel abaixo dela ganha
    // profundidade. Com uma profundidade só, os pés eram cobertos pela frente do assento e pela beirada da cama.
    // A linha das pernas é a altura de VERDADE do assento (na poltrona o desenho fica mais baixo que ele: a perna era cortada).
    const alvoAgora = tr ? tr.alvo : pt && pt.onde ? coelho.destino : null;
    coelhoLinha = altura > 0 ? py - Math.max(altura, ASSENTO[alvoAgora] ?? 0) - 4 : W;
    coelhoSobre = altura > 0 ? alvoAgora : null;
    // NA CADEIRA, ATRÁS DA MESA (a auditoria visual, 09/11/2026: com a mesa girada para o quarto, a cadeira fica atrás dela e
    // ele aparecia sentado no tampo): o lugar dele é colado à borda de trás da mesa (AVANCO_NA_CADEIRA), e a folga das
    // pernas e a espessura do sentado o passavam à frente do tampo inteiro. Atrás da mesa, ela está sempre na frente dele.
    { const pm = coelhoSobre === 'cadeira' && ARR.mesa ? peDe('mesa') : null;
      coelhoAtrasDaMesa = !!pm && (u <= pm[0] + 0.05 || v <= pm[2] + 0.05); }
    const p = { id: 'coelho', movel: quadroBuf, sombra: semSombra, topo: Y0, peColuna: peBuf };
    // A ÁREA NO CHÃO: de pé, um quadradinho em volta do pé; sentado ou deitado, ele está SOBRE o móvel.
    const r = 0.3, area = [coelho.u - r, coelho.u + r, coelho.v - r, coelho.v + r];
    coelhoTopo = Y0 + a.topo;
    // a cabeça (onde os balões dele apontam): o alto do desenho e o meio das 6 linhas de cima
    if (baloesDoCoelho.length) {
      let topo = -1, sx = 0, n = 0;
      for (let y = 0; y < sh && (topo < 0 || y < topo + 6); y++) for (let x = 0; x < sw; x++) if (quadro.px[(y * sw + x) * 4 + 3] >= 128) { if (topo < 0) topo = y; sx += x; n++; }
      coelhoCabeca = n ? [X0 + sx / n, Y0 + topo] : null;
    }
    // Na transição e no trecho até a beirada, a ordem é a do móvel (antes ou depois dele).
    const sobre = sobreT ?? (sentado ? pt.sobre : null);
    coelhoAtras = sobreT ? atrasT : sentado ? !!pt.atras : false;
    return [{ p, dx: 0, dy: 0, fator: 1, pe: area, sobre, atras: coelhoAtras }];
  }
  // O BALÃO DE FALA (ideia dele, como no The Sims): o balão do D4 com os três pontos, que se acendem um de cada vez,
  // acima da cabeça. Desenhado por cima de tudo, em pixel: borda escura, miolo creme, rabicho apontando para a cabeça.
  const BALAO = [
    '..##################..',
    '.#cccccccccccccccccc#.',
    '#cccccccccccccccccccc#',
    '#cccccccccccccccccccc#',
    '#ccc11cccc22cccc33ccc#',
    '#ccc11cccc22cccc33ccc#',
    '#cccccccccccccccccccc#',
    '#cccccccccccccccccccc#',
    '.#cccccccccccccccccc#.',
    '..#####ccc##########..',
    '.......#cc#...........',
    '......#cc#............',
    '......##..............',
  ];
  function balao(px) {
    if (!ultimaCaixa) return;
    const [x0, , x1] = ultimaCaixa, bx = Math.round((x0 + x1) / 2 - 4), by = coelhoTopo - BALAO.length - 2;
    const aceso = Math.floor(coelho.quadro / 3) % 3;
    for (let y = 0; y < BALAO.length; y++) for (let x = 0; x < BALAO[y].length; x++) {
      const ch = BALAO[y][x];
      if (ch === '.') continue;
      const X = bx + x, Y = by + y;
      if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
      const cor = ch === '#' ? [58, 40, 34] : ch === 'c' ? [251, 244, 232] : Number(ch) - 1 === aceso ? [58, 40, 34] : [190, 172, 160];
      const k = (Y * W + X) * 4;
      px[k] = cor[0]; px[k + 1] = cor[1]; px[k + 2] = cor[2]; px[k + 3] = 255;
    }
  }

  // ============================== O CARINHO NO COELHO E OS BALÕES DELE (09/11/2026) ==============================
  // Pedido dele: "Eu tinha em outro projeto uma resposta do avatar ao ser clicado. Ele dava uma pirueta e soltava emoji de
  // coração." Só no quarto, fora do Editar (e também para quem visita: é só desenho):
  // - O CLIQUE NELE (no desenho dele, não no móvel embaixo): de pé ou andando, uma PIRUETA pelas 8 direções da pose parada
  //   (um passo do relógio por direção, 0,8 s, com um pulinho; andando, ele para enquanto gira) e, depois, os CORAÇÕES:
  //   três balõezinhos que sobem e somem, um depois do outro. Sentado ou deitado, só os corações. Com menos movimento, nada
  //   gira: um coração parado, por um momento. Em pausa, nada anda (o relógio é o do laço, coelho.quadro).
  // - OS BALÕES DELE, com as regras do gato (um por vez, os que vêm sozinhos espaçados, parados com menos movimento):
  //   zzz dormindo na cama (3 s a cada 7), "…" lendo na cama (de vez em quando), e o coração perto do gato (de vez em quando).
  //   Falando, nenhum (o balão de fala é o dele).
  // Os balões são os do Kenney Emotes Pack (BALOES_DO_QUARTO, os mesmos do gato), 16 × 16, sem ampliar, por cima de tudo
  // (como o balão de fala), um pouco mais escuros de noite.
  const BALOES_DO_COELHO = CENA === 'quarto' ? BALOES_DO_GATO : {};
  const ANEL_DA_PIRUETA = ['sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste', 'norte', 'nordeste', 'leste'];
  const PULO_DA_PIRUETA = [0, 2, 4, 5, 5, 4, 2, 1]; // px acima do chão, por passo
  let coelhoCabeca = null; // [x, y] da cabeça no último quadro (o meio das linhas de cima e o alto do desenho)
  function carinhoNoCoelho() {
    if (CENA !== 'quarto' || !BALOES_DO_COELHO.coracao || coelho.pirueta || coelho.coracoes?.length) return;
    const pt = coelho.destino && !coelho.caminho.length ? pontos()[coelho.destino] : null;
    const podeGirar = !semAndar && !coelho.trans && !(pt && pt.onde) && !FORCAR?.anim;
    if (podeGirar) coelho.pirueta = { q0: coelho.quadro, i0: Math.max(0, ANEL_DA_PIRUETA.indexOf(coelho.dir)) };
    const q0 = coelho.quadro + (podeGirar ? 8 : 1);
    coelho.coracoes = semAndar ? [{ q0, img: 'coracao', dx: 0, vida: 15 }]
      : [{ q0, img: 'coracao', dx: -9, vida: 14 }, { q0: q0 + 3, img: 'coracoes', dx: 9, vida: 14 }, { q0: q0 + 6, img: 'coracao', dx: 0, vida: 14 }];
    coelho.balao = null; coelho.balaoLivre = coelho.quadro + 150;
    desenhar();
  }
  // A pirueta agora: { dir, pulo } (ou nada). Sentado, em transição ou com menos movimento, ela acaba na hora.
  function piruetaAgora(bloqueado) {
    const p = coelho.pirueta;
    if (!p) return null;
    const passo = coelho.quadro - p.q0;
    if (bloqueado || semAndar || passo >= 8 || passo < 0) { coelho.pirueta = null; coelho.dirVista = coelho.dir; return null; }
    if (passo === 0) return null; // (o clique entre dois passos: começa no próximo)
    return { dir: ANEL_DA_PIRUETA[(p.i0 + passo) % 8], pulo: PULO_DA_PIRUETA[passo] };
  }
  // O PASSO dos balões dele (do laço, a cada 0,1 s).
  function passoDosBaloesDoCoelho() {
    if (CENA !== 'quarto') return;
    const q = coelho.quadro;
    if (coelho.coracoes?.length) coelho.coracoes = coelho.coracoes.filter((c) => q - c.q0 < c.vida);
    if (coelho.balao && q >= coelho.balao.ate) coelho.balao = null;
    if (coelho.balao || coelho.coracoes?.length || falando || q < (coelho.balaoLivre ?? 0)) return;
    const naCama = coelho.destino === 'cama' && !coelho.caminho.length && !coelho.trans;
    // lendo na cama: os três pontinhos, uma vez a cada ~40 s
    if (naCama && coelho.pose === 'lendo' && Math.random() < 1 / 400) { coelho.balao = { nome: 'pontos', q0: q, ate: q + 26 }; coelho.balaoLivre = q + 26 + 150; return; }
    // perto do gato (o gato acordado e sem balão), fora da cama: o coração, de vez em quando
    if (temPet() && gato.posto && gato.pose !== 'dormindo' && !gato.balao && !naCama && q > (coelho.carinhoNoGato ?? -9999) + 400 && Math.hypot(coelho.u - gato.u, coelho.v - gato.v) < 1.4) {
      coelho.carinhoNoGato = q;
      if (Math.random() < 0.5) { coelho.balao = { nome: 'coracao', q0: q, ate: q + 22 }; coelho.balaoLivre = q + 22 + 150; }
    }
  }
  // O que aparece em cima dele agora: [{ nome, dx, dy, alfa }] (os corações do carinho, ou um balão).
  function baloesDoCoelhoAgora(nomeAnim) {
    if (CENA !== 'quarto') return [];
    const q = coelho.quadro;
    if (coelho.coracoes?.length) {
      const r = [];
      for (const c of coelho.coracoes) {
        const idade = q - c.q0; if (idade < 0 || idade >= c.vida) continue;
        if (semAndar) { r.push({ nome: c.img, dx: c.dx, dy: 0, alfa: 1 }); continue; }
        // sobe ~1,5 px por passo (inteiro), balançando 1 px; some nos 4 últimos passos
        r.push({ nome: c.img, dx: c.dx + ((idade >> 2) % 2 ? 1 : 0), dy: -Math.round(idade * 1.5), alfa: Math.min(1, (c.vida - idade) / 4) });
      }
      // (entre o clique e o primeiro coração, nada; depois do último, os balões de sempre)
      if (r.length || coelho.coracoes.some((c) => q - c.q0 < 0)) return r;
    }
    if (falando) return [];
    if (coelho.balao) { const idade = q - coelho.balao.q0; return [{ nome: coelho.balao.nome, dx: 0, dy: semAndar ? 0 : idade < 1 ? 2 : idade < 2 ? 1 : 0, alfa: 1 }]; }
    if ((nomeAnim === 'dormindo' || nomeAnim === 'dormindo-largado') && BALOES_DO_COELHO.zzz) {
      if (semAndar) return [{ nome: 'zzz', dx: 0, dy: 0, alfa: 1 }];
      const c = q % 70; if (c < 30) return [{ nome: 'zzz', dx: 0, dy: c < 1 ? 2 : c < 2 ? 1 : (c >> 3) % 2, alfa: 1 }];
    }
    return [];
  }
  let baloesDoCoelho = [];
  // A caixa deles (para a região do quadro), ou nada.
  function caixaDosBaloesDoCoelho() {
    if (!coelhoCabeca || !baloesDoCoelho.length) return null;
    let c = null;
    for (const b of baloesDoCoelho) { const x = Math.round(coelhoCabeca[0] - 8) + b.dx, y = coelhoCabeca[1] - 18 + b.dy; c = unir(c, [x - 2, y - 2, x + 19, y + 19]); }
    return c;
  }
  // Pinta em px (a imagem já com a luz), por cima de tudo; o contorno escuro leve e a noite, como os do gato.
  function pintarBaloesDoCoelho(px, r) {
    if (!coelhoCabeca || !baloesDoCoelho.length) return;
    const f = modo === 'noite' ? 0.8 : 1;
    for (const b of baloesDoCoelho) {
      const im = BALOES_DO_COELHO[b.nome]; if (!im) continue;
      const bx = Math.round(coelhoCabeca[0] - im.w / 2) + b.dx, by = coelhoCabeca[1] - im.h - 2 + b.dy;
      const cheio = (x, y) => x >= 0 && y >= 0 && x < im.w && y < im.h && im.px[(y * im.w + x) * 4 + 3] > 127;
      for (let y = -1; y <= im.h; y++) for (let x = -1; x <= im.w; x++) {
        const X = bx + x, Y = by + y;
        if (X < r[0] || Y < r[1] || X >= r[2] || Y >= r[3]) continue;
        const k = (Y * W + X) * 4;
        if (cheio(x, y)) { const s = (y * im.w + x) * 4; for (let c = 0; c < 3; c++) px[k + c] = px[k + c] * (1 - b.alfa) + im.px[s + c] * f * b.alfa; }
        else if (cheio(x - 1, y) || cheio(x + 1, y) || cheio(x, y - 1) || cheio(x, y + 1)) for (let c = 0; c < 3; c++) px[k + c] = px[k + c] * (1 - 0.45 * b.alfa) + [44, 30, 26][c] * 0.45 * b.alfa;
      }
    }
  }
  window.carinhoNoCoelhoDoTeste = () => carinhoNoCoelho(); // para o teste
  window.baloesDoCoelhoDoTeste = (o) => { if (o) Object.assign(coelho, o); return { pirueta: !!coelho.pirueta, coracoes: coelho.coracoes?.length ?? 0, balao: coelho.balao?.nome ?? null, agora: baloesDoCoelho.map((b) => b.nome), quadro: coelho.quadro, dirVista: coelho.dirVista }; }; // para o teste

  // ============================== A FORMA DE CADA MÓVEL (o formato para escalar) ==============================
  // Cada móvel declara a sua forma UMA VEZ, em caixas: a fatia da área no chão que ela ocupa e a altura (px). Os lados
  // são relativos para onde o móvel OLHA ("frente", "tras", e os dois "lado"), então as 4 posições saem girando a forma.
  // Com ela, cada pixel do desenho sabe a ALTURA VISÍVEL (a caixa que a linha de visão encontra primeiro, de cima para
  // baixo): daí sai a profundidade (o coelho aparece na frente ou atrás pixel a pixel) e o ponto do chão embaixo dele
  // (a sombra). Móvel novo traz a forma dele; nada de camada recortada à mão (relato de 14/10/2026: a borda reta da
  // camada da frente cortava o coelho).
  const BRACO_POLTRONA = 34; // a altura do tampo dos braços da poltrona
  // A CABECEIRA DO NOSSO LADO (a auditoria visual, 09/11/2026): com a cama virada para o norte (L1, L2), a caixa da cabeceira
  // fica entre nós e o colchão, e a altura dela (62, a da cabeceira vista por trás) passava da cabeceira desenhada. Os pixels
  // do cobertor logo acima dela na tela caíam dentro da caixa, ganhavam o tipo "encosto" (que nunca deixa o coelho passar à
  // frente) e a altura dela, e um retângulo do cobertor era desenhado POR CIMA do coelho deitado, no peito, perto da cabeça.
  // Nessa posição a caixa tem a altura da cabeceira desenhada: medido nas 4 camas, o retângulo encolhe de 52 a 48 e some em
  // 44 (de 44 para 40 nada muda). Cama nova: medir com cabeceiraNaFrenteDoTeste (e camaDoTeste) antes de mudar o número.
  let CABECEIRA_NA_FRENTE = 44;
  window.cabeceiraNaFrenteDoTeste = (h) => { CABECEIRA_NA_FRENTE = h; FORMAS.cama[1].hNaFrente = [0, h]; cacheDeAlturas.clear(); }; // para medir
  const FORMAS = porTipo({
    poltrona: [{ h: [0, 22] }, { lado: 'tras', fatia: 0.32, h: [0, 62] }, { lado: 'lados', fatia: 0.22, h: [0, BRACO_POLTRONA] }],
    pufe: [{ h: [0, 30] }],
    mesa: [{ h: [0, 42] }],
    // A cama olha para o sudoeste: a cabeceira fica atrás (u pequeno), os pés na frente.
    // A cama de casal (cama-casal-giros): colchão e cabeceira, sem peseira.
    // (hNaFrente: virada para o norte, a cabeceira fica do NOSSO lado; ver CABECEIRA_NA_FRENTE)
    cama: [{ h: [0, 30] }, { lado: 'tras', fatia: 0.1, h: [0, 62], hNaFrente: [0, CABECEIRA_NA_FRENTE] }],
    abajur: [{ h: [0, 78] }],
    'guarda-roupa': [{ h: [0, 135] }],
    'planta-alta': [{ h: [0, 100] }],
    'planta-baixa': [{ h: [0, 50] }],
    ventilador: [{ h: [0, 90] }],
    'caminha-gato': [{ h: [0, 16] }],
    // O salão (15/10/2026).
    // (o sofá novo, 09/11/2026: o assento e o encosto mais altos, medidos no desenho dele)
    sofa: SOFA_NOVO ? [{ h: [0, 24] }, { lado: 'tras', fatia: 0.3, h: [0, 54] }] : [{ h: [0, 20] }, { lado: 'tras', fatia: 0.3, h: [0, 44] }],
    tv: [{ h: [0, 30] }, { lado: 'tras', fatia: 0.35, h: [0, 82] }],
    fliperama: [{ h: [0, 118] }],
    balcao: [{ h: [0, 52] }],
    estante: [{ h: [0, 120] }],
    mesinha: [{ h: [0, 20] }],
    banqueta: [{ h: [0, 40] }],
    'banqueta-2': [{ h: [0, 40] }],
  });
  const OLHA_DE = { cama: 'sudoeste' };
  // O TIPO de cada caixa, guardado por pixel: as pernas do coelho sentado passam à frente do assento, mas nunca do
  // encosto nem da face dos braços (relato de 14/10/2026: o rabo e o quadril apareciam por cima do encosto).
  const TIPO_DE_CAIXA = { base: 1, tras: 2, lados: 3, frente: 4 };
  // As caixas absolutas [u0, u1, v0, v1, h0, h1, tipo] de uma forma numa área, olhando para "olha".
  function caixasDe(area, olha, forma) {
    const [u0, u1, v0, v1] = area, du = u1 - u0, dv = v1 - v0;
    // O eixo do olhar e o sinal: sudoeste = +u, nordeste = -u, sudeste = +v, noroeste = -v.
    const eixoU = olha === 'sudoeste' || olha === 'nordeste', sinal = olha === 'sudoeste' || olha === 'sudeste' ? 1 : -1;
    const caixas = [];
    for (let c of forma) {
      const tipo = TIPO_DE_CAIXA[c.lado ?? 'base'];
      if (!c.lado || !olha) { caixas.push([u0, u1, v0, v1, ...c.h, tipo]); continue; }
      c = c.hNaFrente && sinal < 0 ? { ...c, h: c.hNaFrente } : c;
      const fat = (lo, hi, f, doAlto) => (doAlto ? [hi - (hi - lo) * f, hi] : [lo, lo + (hi - lo) * f]);
      if (c.lado === 'frente' || c.lado === 'tras') {
        const noAlto = (c.lado === 'frente') === (sinal > 0);
        if (eixoU) caixas.push([...fat(u0, u1, c.fatia, noAlto), v0, v1, ...c.h, tipo]);
        else caixas.push([u0, u1, ...fat(v0, v1, c.fatia, noAlto), ...c.h, tipo]);
      } else for (const noAlto of [false, true]) {
        if (eixoU) caixas.push([u0, u1, ...fat(v0, v1, c.fatia, noAlto), ...c.h, tipo]);
        else caixas.push([...fat(u0, u1, c.fatia, noAlto), v0, v1, ...c.h, tipo]);
      }
    }
    return caixas;
  }
  // A altura visível de cada pixel de uma peça, guardada por posição (o móvel só muda quando é arrastado ou girado).
  const cacheDeAlturas = new Map();
  // SÓ NA CAIXA DA PEÇA (desempenho, 15/10/2026): antes eram duas tabelas do tamanho da imagem inteira por móvel, e o
  // cache de 24 não cabia o salão (30 peças com as pessoas): cada montagem da cena refazia tudo, ~280 ms no 16 × 16, e
  // pegar ou soltar um móvel travava. Agora a tabela é a da caixa (h(k) e tipo(k) leem nela), e o cache cabe o salão.
  function alturasDe(it) {
    const chave = it.p.id + '|' + it.dx + '|' + it.dy + '|' + (it.olha ?? '') + '|' + (it.p.caixa ? it.p.caixa.join(',') : '');
    if (cacheDeAlturas.has(chave)) return cacheDeAlturas.get(chave);
    if (cacheDeAlturas.size > 120) cacheDeAlturas.clear();
    const [bx0, by0, bx1, by1] = caixaDaPeca(it.p), bw = Math.max(0, bx1 - bx0), bh = Math.max(0, by1 - by0);
    const hs = new Float32Array(bw * bh).fill(-1), tipos = new Int8Array(bw * bh), m = it.p.movel, cx = it.caixas ?? [];
    const res = { h: (k) => { const x = (k % W) - bx0, y = ((k / W) | 0) - by0; return x < 0 || y < 0 || x >= bw || y >= bh ? -1 : hs[y * bw + x]; }, tipo: (k) => { const x = (k % W) - bx0, y = ((k / W) | 0) - by0; return x < 0 || y < 0 || x >= bw || y >= bh ? 0 : tipos[y * bw + x]; } };
    const alto = Math.max(0, ...cx.map((c) => c[5]));
    for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) {
      const k = (yy + by0) * W + xx + bx0, j = yy * bw + xx;
      if (!m[k * 4 + 3]) continue;
      if (it.deitado) { hs[j] = 0; continue; }
      const x = k % W + it.dx, y = ((k / W) | 0) + it.dy;
      // De cima para baixo: a primeira caixa que contém o ponto (chão em (x, y + h), altura h) é a superfície que se vê.
      for (let h = Math.ceil(alto); h >= 0; h--) {
        const Y = y + h;
        if (Y >= W || x < 0 || x >= W) continue;
        const g = Y * W + x, u = mapaU[g], v = mapaV[g];
        const achou = cx.find((c) => u >= c[0] && u <= c[1] && v >= c[2] && v <= c[3] && h >= c[4] && h <= c[5]);
        if (achou) { hs[j] = h; tipos[j] = achou[6]; break; }
      }
    }
    cacheDeAlturas.set(chave, res);
    return res;
  }
  // A caixa de uma peça COM a sombra pintada dela (o tapete traz sombra fora do desenho), guardada.
  const caixasComSombra = new WeakMap();
  function caixaComSombra(p) {
    if (caixasComSombra.has(p)) return caixasComSombra.get(p);
    let [x0, y0, x1, y1] = caixaDaPeca(p);
    if (p.sombra && p.sombra !== VAZIA) for (let k = 0; k < W * W; k++) if (p.sombra[k * 4 + 3]) { const x = k % W, y = (k / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
    const c = [x0, y0, x1, y1]; caixasComSombra.set(p, c); return c;
  }
  const chaveDoPixel = new Float32Array(W * W);

  // A ORDEM DE DESENHO NO ISOMÉTRICO (14/10/2026): um número só por peça (a soma da casa da frente) errava com móvel
  // comprido (a cama) e com o coelho AO LADO de um móvel, e não na frente: ele aparecia cortado. O certo é comparar as
  // ÁREAS NO CHÃO: quem está inteiramente mais ao fundo num dos eixos (u ou v menor) é desenhado antes. O que fica
  // deitado (o tapete) vai primeiro; o coelho sentado vai logo depois do móvel (ou logo antes, se ele está de costas).
  function antes(a, b) {
    if (a.porCima !== b.porCima) return !b.porCima ? false : true; // a camada da frente vai por último
    if (a.deitado !== b.deitado) return !!a.deitado;
    if (a.sobre && a.sobre === (b.dono ?? b.p.id)) return a.atras;
    if (b.sobre && b.sobre === (a.dono ?? a.p.id)) return !b.atras;
    const e = 0.001;
    if (a.pe[1] <= b.pe[0] + e || a.pe[3] <= b.pe[2] + e) return true;
    if (b.pe[1] <= a.pe[0] + e || b.pe[3] <= a.pe[2] + e) return false;
    return a.pe[1] + a.pe[3] < b.pe[1] + b.pe[3];
  }
  function ordenar(itens) {
    const resto = [...itens], fila = [];
    while (resto.length) {
      let i = resto.findIndex((x) => !resto.some((y) => y !== x && antes(y, x) && !antes(x, y)));
      if (i < 0) i = 0; // um ciclo (não deve haver): segue na ordem
      fila.push(resto.splice(i, 1)[0]);
    }
    return fila;
  }

  // A SOMBRA DO COELHO (ideia dele, 14/10/2026): a silhueta projetada no chão, para o lado oposto à luz. De dia a luz é
  // a JANELA (o meio do vidro, alto: sombra curta e para a esquerda-frente); de noite, o ABAJUR (baixo e perto: sombra
  // mais comprida, para longe dele). Cada pixel do coelho a uma altura h acima do pé cai no chão a h × alongamento,
  // na direção contrária à da luz. Pixel art: sombra chapada, sem borrão. Só o chão escurece.
  const LUZ_DIA = { x: 420 + DX, y: 170 + DY, alongamento: 0.85, forca: 0.55 };
  const sombraBuf = new Uint8Array(W * W);
  // A ALTURA DO TAMPO de cada peça (onde a sombra cai em cima): o colchão, o tampo do pufe, o assento da poltrona. O que
  // fica acima (a cabeceira, o encosto) é lateral.
  const TAMPO = { cama: 30, pufe: 30, poltrona: 22, abajur: 52, 'guarda-roupa': 135, sofa: 20, tv: 30, fliperama: 118, balcao: 52, estante: 120, mesinha: 20, banqueta: 40, 'banqueta-2': 40 };
  // AS CÓPIAS (o mesmo desenho de outro móvel): a forma e o tampo são os do original.
  const COPIAS = { 'sofa-2': 'sofa', 'poltrona-2': 'poltrona', 'banqueta-2': 'banqueta', 'cadeira-2': 'cadeira', 'cadeira-3': 'cadeira', 'cadeira-4': 'cadeira' };
  for (const [c, o] of Object.entries(COPIAS)) { if (FORMAS[o] && !FORMAS[c]) FORMAS[c] = FORMAS[o]; if (TAMPO[o] && !TAMPO[c]) TAMPO[c] = TAMPO[o]; }
  // O mapa do chão: para cada pixel da tela, a casa (u, v) do ponto do chão ali. Calculado uma vez.
  const mapaU = new Float32Array(W * W), mapaV = new Float32Array(W * W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const [u, v] = uvRapido(x + 0.5, y + 0.5); mapaU[y * W + x] = u; mapaV[y * W + x] = v; }
  const dentroDaArea = (k, a) => mapaU[k] >= a[0] && mapaU[k] <= a[1] && mapaV[k] >= a[2] && mapaV[k] <= a[3];
  const chaoPx = new Int32Array(W * W).fill(-2), alturaPx = new Float32Array(W * W), tipoPx = new Int8Array(W * W);

  // A SOMBRA DO COELHO (relatos de 14/10/2026): cada pixel dele, a uma altura h, lança um raio que desce até o chão
  // afastando-se da luz. "alturaDoRaio" guarda, por ponto do chão, o raio mais alto que passa por cima; "forcaDoRaio",
  // quão escura a sombra é ali (mais forte perto dos pés, sumindo na ponta). Um pixel (de chão, de tapete ou de móvel) está
  // na sombra se o raio passa acima dele no ponto do chão que fica embaixo dele. A sombra de contato (embaixo dos pés)
  // entra na mesma camada. No fim, um borrão leve e poucos tons: macia nas bordas, ainda com cara de pixel art.
  const alturaDoRaio = new Float32Array(W * W), forcaDoRaio = new Float32Array(W * W), sombraFinal = new Float32Array(W * W);
  const tmp = new Float32Array(W * W), solido = new Float32Array(W * W);
  let listaAgora = [];
  let forcaDaSombra = 0.55, caixaDaSombra = null;
  function calcularSombra() {
    alturaDoRaio.fill(-1); forcaDoRaio.fill(0); sombraFinal.fill(0);
    caixaDaSombra = null;
    const c = ultimaCaixa, pe = coelhoPe;
    if (!c || !pe || !liga('sombras')) return;
    const lp = lampada(), luz = modo === 'noite' ? { x: lp[0], y: lp[1] + 40, alongamento: 1.0, forca: 0.5 } : { ...LUZ_DIA, x: luzDoDia[0], y: luzDoDia[1] };
    forcaDaSombra = luz.forca;
    let dx = pe[0] - luz.x, dy = (pe[1] - luz.y) * 0.5;
    const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
    const [x0, y0, x1, y1] = c;
    let bx0 = W, by0 = W, bx1 = 0, by1 = 0;
    // O SÓLIDO de cada ponto do chão: a altura do tampo do móvel que está em cima dele. O raio que desce até ele PARA ali
    // (a luz foi barrada): sem isso, a sombra atravessava a poltrona e aparecia de novo no chão do outro lado (duas
    // sombras), e cortava no meio do pufe.
    solido.fill(0);
    for (const it of listaAgora) {
      if (!it.caixas || it.deitado) continue;
      for (const c of it.caixas) {
        const cantos = [[c[0], c[2]], [c[1], c[2]], [c[0], c[3]], [c[1], c[3]]].map(([u, v]) => ponto(u, v));
        const xs = cantos.map((q) => q[0]), ys = cantos.map((q) => q[1]);
        for (let yy = Math.max(0, Math.floor(Math.min(...ys))); yy <= Math.min(W - 1, Math.ceil(Math.max(...ys))); yy++)
          for (let xx = Math.max(0, Math.floor(Math.min(...xs))); xx <= Math.min(W - 1, Math.ceil(Math.max(...xs))); xx++) {
            const k = yy * W + xx, u = mapaU[k], v = mapaV[k];
            if (u >= c[0] && u <= c[1] && v >= c[2] && v <= c[3] && c[5] > solido[k]) solido[k] = c[5];
          }
      }
    }
    const marca = (X, Y, h, f) => {
      if (X < 0 || Y < 0 || X >= W || Y >= W) return;
      const k = Y * W + X;
      if (h > alturaDoRaio[k]) alturaDoRaio[k] = h;
      if (f > forcaDoRaio[k]) forcaDoRaio[k] = f;
      bx0 = Math.min(bx0, X); bx1 = Math.max(bx1, X); by0 = Math.min(by0, Y); by1 = Math.max(by1, Y);
    };
    for (let y = Math.max(0, y0); y < Math.min(W, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
      if (!quadroBuf[(y * W + x) * 4 + 3]) continue;
      const alto = Math.max(0, pe[1] - y);
      const comprimento = alto * luz.alongamento, passos = Math.max(1, Math.ceil(comprimento));
      for (let t = 0; t <= passos; t++) {
        const f = t / passos, X = Math.round(x + dx * comprimento * f), Y = Math.round(pe[1] + dy * comprimento * f);
        const h = alto * (1 - f), forca = 1 - 0.6 * (comprimento * f) / 90;
        const k = X >= 0 && Y >= 0 && X < W && Y < W ? Y * W + X : -1;
        if (k >= 0 && t > 1 && solido[k] > 0 && h <= solido[k]) { marca(X, Y, solido[k], forca); break; } // bateu no tampo
        marca(X, Y, h, forca);
      }
    }
    // O contato: uma mancha macia embaixo dos pés (sentado, embaixo do assento, no chão), mais forte no meio.
    for (let yy = -6; yy <= 6; yy++) for (let xx = -16; xx <= 16; xx++) {
      const d = (xx / 16) ** 2 + (yy / 6) ** 2;
      if (d < 1) marca(Math.round(pe[0] + xx), Math.round(pe[1] + yy), 0, 1.1 * (1 - d));
    }
    if (bx1 < bx0) return;
    caixaDaSombra = [Math.max(0, bx0 - 3), Math.max(0, by0 - 140), Math.min(W, bx1 + 4), Math.min(W, by1 + 4)];
    // O teste por pixel, só na caixa da sombra (mais a altura dos móveis acima dela).
    const X0 = Math.max(0, bx0 - 3), X1 = Math.min(W - 1, bx1 + 3), Y0 = Math.max(0, by0 - 140), Y1 = Math.min(W - 1, by1 + 3);
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const k = y * W + x;
      if (dono[k] === 'coelho') continue;
      let G = k, h = 0;
      if (chaoPx[k] >= 0) { G = chaoPx[k]; h = alturaPx[k]; }
      else if (chaoPx[k] === -1 || casa[k] < 0) continue;
      if (alturaDoRaio[G] >= 0 && h <= alturaDoRaio[G] + 1) sombraFinal[k] = Math.min(1, forcaDoRaio[G]);
    }
    // Macia: dois borrões 3 × 3, e então poucos tons (quartos), como a luz é desenhada em pixel art.
    for (let passada = 0; passada < 3; passada++) {
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        let soma = 0, n2 = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < W && yy < W) { soma += sombraFinal[yy * W + xx]; n2++; } }
        tmp[y * W + x] = soma / n2;
      }
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) sombraFinal[y * W + x] = tmp[y * W + x];
    }
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const k = y * W + x;
      sombraFinal[k] = dono[k] === 'coelho' ? 0 : Math.round(sombraFinal[k] * 8) / 8;
    }
  }


  // O relógio: 10 quadros por segundo; o coelho anda 2,5 casas por segundo.
  let ultimo = performance.now(), proximoPasseio = 0, tempoDeDesenho = 0;
  // EM PAUSA COM O JOGO NA FRENTE (pergunta dele, 15/10/2026: "o principal uso envolve jogo concomitante"). O app de
  // desktop desliga o freio do navegador para janela escondida (backgroundThrottling: false, para a chamada não cair),
  // então esta página seguiria desenhando atrás do jogo. Ela para sozinha quando a janela do Syden não está em foco ou
  // está escondida: o relógio passa sem desenhar nada, e o quadro volta ao voltar o foco.
  // (no banheiro, o salão não está à vista: nada dele se mexe nem se desenha)
  // (13/11/2026) e com a cena GUARDADA pelo app numa outra aba (CenaGuardada.tsx: o iframe fica montado, com visibility hidden)
  const guardadaPeloApp = () => { try { const f = window.frameElement; return !!f && typeof f.checkVisibility === 'function' && !f.checkVisibility({ visibilityProperty: true }); } catch { return false; } };
  const emPausa = () => { if (window.congelarDoTeste || document.hidden || noBanheiro || guardadaPeloApp()) return true; try { return !window.top.document.hasFocus(); } catch { return !document.hasFocus(); } };
  // A respiração das pessoas do salão: um tempo a cada 0,5 s (elas são peças da cena, e cada troca remonta a cena; mais
  // depressa que isso pesaria). Parada com a janela sem foco, com movimento reduzido, e sem ninguém na call.
  // (300 ms desde 09/11/2026, relato dele: "as animações no sofá estão muito lentas"; eram 500. Cada passo remonta a cena, ~90 ms)
  if (CENA === 'salao') setInterval(() => { if ((!PESSOAS.length && !SAINDO.length) || semAndar || emPausa() || arrastando || viva) return; faseDasPessoas++; SAINDO = SAINDO.filter((x) => faseDasPessoas - x.desde < 6); desenhar(); }, 300);
  setInterval(() => {
    if (emPausa()) { ultimo = performance.now(); return; }
    // AS NOTAS DA JUKEBOX (ideia dele, 15/10/2026): uma notinha a cada ~0,9 s, que sobe balançando e some. É partícula:
    // só com a opção ligada (Gráficos → Partículas), porque animação obriga a redesenhar.
    if (topoDaJukebox && !telasDesligadas.has('jukebox') && liga('particulas')) {
      const t = performance.now();
      notas = notas.filter((n) => t - n.t0 < n.vida);
      if (notas.length < 4 && t > proximaNota) { proximaNota = t + 700 + Math.random() * 500; notas.push({ x: topoDaJukebox[0] + (Math.random() - 0.5) * 16, y: topoDaJukebox[1], t0: t, vida: 2600 + Math.random() * 800, lado: Math.random() < 0.5 ? -1 : 1, dupla: Math.random() < 0.35, cor: [[255, 214, 120], [255, 170, 110], [250, 150, 190], [170, 220, 255]][Math.floor(Math.random() * 4)] }); }
    } else if (notas.length) notas = [];
    const agora = performance.now(), dt = Math.min(0.25, (agora - ultimo) / 1000);
    ultimo = agora;
    coelho.quadro++;
    tirarDeCima(); // ninguém dentro de móvel (o móvel arrastado ganha)
    passoDoGato(dt); // o bicho do quarto
    passoDosBaloesDoCoelho(); // os balões do coelho (e o fim dos corações do carinho)
    esbarrao(dt);
    if (VISTAS_ABERTO) {
      const alvoP = guardaRoupaAberto ? 3 : 0;
      if (!PASSAGEM_GR) portas = alvoP;
      else if (portas !== alvoP && coelho.quadro % 2 === 0) portas += Math.sign(alvoP - portas);
      if (gavetasPedidas && portas === 3) {
        gavetasAbertasEm ||= agora;
        if (agora - gavetasAbertasEm >= 250) { gavetasPedidas = false; gavetasAbertasEm = 0; acao('gavetas'); }
      } else if (!guardaRoupaAberto) { gavetasPedidas = false; gavetasAbertasEm = 0; }
    }
    if (coelho.trans && agora - coelho.trans.t0 >= coelho.trans.dur) { const d = coelho.trans.depois; coelho.trans = null; d(); if (coelho.redecidir && !coelho.trans) { coelho.redecidir = false; decidir(); } }
    // No pufe, de vez em quando vira para outro lado (ele é redondo).
    if (!coelho.trans && !coelho.descendo && coelho.destino === 'pufe' && !coelho.caminho.length && agora > (coelho.proximaVirada ?? 0)) {
      if (coelho.proximaVirada) {
        const L = ['sudeste', 'sudoeste', 'noroeste', 'nordeste'], i = L.indexOf(coelho.olharNoPufe ?? 'sudeste');
        coelho.olharNoPufe = L[(i + (Math.random() < 0.5 ? 1 : 3)) % 4];
      }
      coelho.proximaVirada = agora + 9000 + Math.random() * 7000;
    }
    if (coelho.pirueta) { /* a pirueta do carinho: ele para enquanto gira */ }
    else if (coelho.aproximar) {
      const ap = coelho.aproximar, du = ap.alvo[0] - coelho.u, dv = ap.alvo[1] - coelho.v, dist = Math.hypot(du, dv), passo = 2 * dt;
      if (dist > 0.01) coelho.dir = Math.abs(du) >= Math.abs(dv) ? (du > 0 ? 'sudoeste' : 'nordeste') : (dv > 0 ? 'sudeste' : 'noroeste');
      if (dist <= passo) { coelho.u = ap.alvo[0]; coelho.v = ap.alvo[1]; coelho.aproximar = null; ap.depois(); if (coelho.redecidir && !coelho.trans && !coelho.aproximar) { coelho.redecidir = false; decidir(); } }
      else { coelho.u += (du / dist) * passo; coelho.v += (dv / dist) * passo; }
    } else if (coelho.caminho.length) {
      const [i, j] = coelho.caminho[0], au = i + 0.5, av = j + 0.5, du = au - coelho.u, dv = av - coelho.v;
      const dist = Math.hypot(du, dv), passo = 2.5 * dt;
      coelho.dir = DIR[Math.sign(Math.round(du)) + ',' + Math.sign(Math.round(dv))] ?? coelho.dir;
      if (dist <= passo) { coelho.u = au; coelho.v = av; coelho.caminho.shift(); if (!coelho.caminho.length) chegar(); }
      else { coelho.u += (du / dist) * passo; coelho.v += (dv / dist) * passo; }
    } else if (agora > proximoPasseio) { proximoPasseio = agora + 4000 + Math.random() * 3000; passear(); }
    const t0 = performance.now();
    desenhar();
    tempoDeDesenho = performance.now() - t0;
  }, 100);
  for (const b of document.querySelectorAll('[data-estado]')) b.onclick = () => {
    estado = b.dataset.estado;
    // Quem está ausente não está falando (relato de 14/10/2026: o balão aparecia com ele dormindo).
    if (estado === 'ausente' && falando) { falando = false; bf.setAttribute('aria-pressed', 'false'); }
    for (const o of document.querySelectorAll('[data-estado]')) o.setAttribute('aria-pressed', String(o === b));
    decidir();
  };
  const bf = document.getElementById('falando');
  bf.onclick = () => { if (estado === 'ausente') return; falando = !falando; bf.setAttribute('aria-pressed', String(falando)); };


  const tela = document.getElementById('tela'), g = tela.getContext('2d');
  // Visitando, o quarto é só para olhar: o clique e a rodinha param aqui, antes de chegar aos móveis e à janela.
  for (const ev of ['pointerdown', 'wheel']) tela.addEventListener(ev, (e) => {
    if (!soVer) return;
    e.stopImmediatePropagation();
    // No quarto, quem visita também faz carinho no coelho e no gato (é só desenho; nada se guarda).
    if (ev === 'pointerdown' && CENA === 'quarto' && e.button === 0) { const d = dono[pixelDo(e)]; if (d === 'coelho') carinhoNoCoelho(); else if (d === 'gato') acordarGato(); }
    // No salão, quem só olha ainda clica nas funções (a TV, o fliperama, a estante...).
    if (ev === 'pointerdown' && CENA === 'salao') { const f = funcaoEm(pixelDo(e)); if (f) acao(f); else comecarPan(e); }
  }, { capture: true });
  // ============================== O DESENHO EM DUAS PARTES (desempenho, 14/10/2026) ==============================
  // Medido: redesenhar o quarto inteiro a cada quadro custava ~21 ms aqui e ~92 ms num processador 4× mais lento (um
  // núcleo inteiro). Agora: a CENA (móveis, luz, profundidades) é montada uma vez e só refeita quando algo nela muda
  // (arrastar, girar, dia/noite, janela, cortina, vista, grade); a cada quadro, só a REGIÃO do coelho, da sombra e do
  // balão é recalculada e enviada à tela; e, se nada mudou (sentado parado, dormindo), o quadro nem é desenhado.
  const D = new Float32Array(W * W * 3), fundoNoite = new Float32Array(W * W * 3);
  const eMovel = new Uint8Array(W * W), acesa = new Uint8Array(W * W), peY = new Int16Array(W * W);
  const baseD = new Float32Array(W * W * 3), baseEMovel = new Uint8Array(W * W), basePeY = new Int16Array(W * W);
  // A ILUMINAÇÃO DINÂMICA (01/12/2026; a opção em Gráficos, só com placa de vídeo): o mapa de normais de cada móvel na cena
  // (rgb, como o Pixel Art Lighter grava) e a máscara de luz no alfa. Fora dos móveis, plano e com a luz cheia.
  const NM = new Uint8Array(W * W * 4), baseNM = new Uint8Array(W * W * 4);
  const LIGHTER = (() => {
${LIGHTER_JS}
    return createImageProcessor();
  })();
  /** O mapa de normais e de luz de uma vista, só na caixa dela; feito uma vez, na primeira vez que ela vai à cena. */
  function normaisDaPeca(p) {
    if (p._nm) return p._nm;
    const [x0, y0, x1, y1] = caixaDaPeca(p), w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
    const img = { w, h, data: new Uint8ClampedArray(w * h * 4) };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = ((y0 + y) * W + x0 + x) * 4, j = (y * w + x) * 4; for (let c = 0; c < 4; c++) img.data[j + c] = p.movel[k + c]; }
    const opc = (kind) => ({ kind, preset: 'object', strength: 100, normalStrength: 100, edgeWidth: 3, facets: 35, floor: 20, ceiling: 255, cavity: 35, ...LIGHTER.presetDefaults.object, hints: null, merge: true, bg: [0, 0, 0], hide: false });
    const n = LIGHTER.generateTexture(img, opc('normal')), m = LIGHTER.generateTexture(img, opc('mask'));
    // SEM A INCLINAÇÃO MÉDIA DA PEÇA (medido no vídeo de 01/12/2026): a ferramenta tira as normais do sombreado PINTADO, e o
    // móvel inteiro sai "virado" para o lado de onde a pintura foi iluminada (a mesa, para a esquerda e para baixo). Aí uma
    // lâmpada do outro lado escurecia a peça toda por igual. Tirada a média, sobra o relevo de cada parte (cantos, gavetas).
    let mx = 0, my = 0, q = 0;
    for (let i = 0; i < w * h; i++) if (img.data[i * 4 + 3]) { mx += n.data[i * 4] / 127.5 - 1; my += n.data[i * 4 + 1] / 127.5 - 1; q++; }
    if (q) { mx /= q; my /= q; }
    const d = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      let nx = n.data[i * 4] / 127.5 - 1 - mx, ny = n.data[i * 4 + 1] / 127.5 - 1 - my, nz = n.data[i * 4 + 2] / 127.5 - 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      d[i * 4] = Math.round((nx / len + 1) * 127.5); d[i * 4 + 1] = Math.round((ny / len + 1) * 127.5); d[i * 4 + 2] = Math.round((nz / len + 1) * 127.5);
      d[i * 4 + 3] = m.data[i * 4];
    }
    return (p._nm = { x0, y0, w, h, d });
  }
  const PLANO_NM = [128, 128, 255, 255];
  // Só na placa de vídeo DE VERDADE (o WebGL por software, como o SwiftShader, seria pior que o processador): a GPU lá embaixo
  // diz se é. Sem ela, a opção é ignorada e a luz é a de sempre.
  let placaDeVerdade = false;
  const luzDinamica = () => liga('luz') && placaDeVerdade;
  window.luzDinamicaDoTeste = () => ({ ligada: liga('luz'), placa: placaDeVerdade, ativa: luzDinamica() }); // para o teste
  window.normalDoTeste = (x, y) => Array.from(NM.slice((y * W + x) * 4, (y * W + x) * 4 + 4)); // para o teste
  const baseDono = new Array(W * W).fill(''), baseChao = new Int32Array(W * W), baseAltura = new Float32Array(W * W), baseTipo = new Int8Array(W * W), baseChave = new Float32Array(W * W);
  let imagem = null, assinaturaCena = '', assinaturaQuadro = '', regiaoAnterior = null, lista = [], variante = null;
  const unir = (a, b) => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
  const prender = (r) => [Math.max(0, Math.floor(r[0])), Math.max(0, Math.floor(r[1])), Math.min(W, Math.ceil(r[2])), Math.min(W, Math.ceil(r[3]))];
  function restaurar(r) {
    const [x0, y0, x1, y1] = prender(r);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const k = y * W + x;
      D[k * 3] = baseD[k * 3]; D[k * 3 + 1] = baseD[k * 3 + 1]; D[k * 3 + 2] = baseD[k * 3 + 2];
      NM[k * 4] = baseNM[k * 4]; NM[k * 4 + 1] = baseNM[k * 4 + 1]; NM[k * 4 + 2] = baseNM[k * 4 + 2]; NM[k * 4 + 3] = baseNM[k * 4 + 3];
      eMovel[k] = baseEMovel[k]; peY[k] = basePeY[k]; dono[k] = baseDono[k]; donoObj[k] = baseDonoObj[k]; chaoPx[k] = baseChao[k]; alturaPx[k] = baseAltura[k]; tipoPx[k] = baseTipo[k]; chaveDoPixel[k] = baseChave[k];
    }
  }

  // O DESENHO DE UM MÓVEL onde ele está agora: a peça, o deslocamento na tela, a luz do lugar, o pé e a forma.
  const varianteDoPufe = () => { if (!ARR.pufe || !pufes.length) return null; const [pu, pv] = ARR.pufe.c; return pufes.reduce((a, b) => { const d = (m) => Math.hypot(centro(m.pe)[0] - pu, centro(m.pe)[1] - pv); return d(a) <= d(b) ? a : b; }); };
  // Onde um objeto está no chão (u, v): a posição dele no tampo, girada com o móvel.
  // O QUE ESTÁ EM PÉ NO TAMPO (relato de 15/10/2026: a caneca atrás do abajur saía pintada na cúpula). O objeto é
  // desenhado por cima do móvel, e visto do alto a cúpula fica sobre a metade de trás do próprio tampo: não há como
  // saber, pelo desenho, o que está na frente. Então o lugar de quem está em pé (o pé do abajur, no meio) não recebe
  // objeto: o que cair ali escorrega para a borda desse círculo. Em s, t do próprio móvel (gira com ele).
  const EM_PE = { abajur: [0.5, 0.5, 0.34] };
  function foraDoQueEstaEmPe(em, s0, t0) {
    const z = EM_PE[em];
    if (!z) return [s0, t0];
    const [zs, zt, r] = z, ds = s0 - zs, dt = t0 - zt, d = Math.hypot(ds, dt);
    if (d >= r) return [s0, t0];
    const [us, ut] = d < 1e-3 ? [Math.SQRT1_2, Math.SQRT1_2] : [ds / d, dt / d]; // no meio exato: para a frente
    return [Math.min(0.9, Math.max(0.1, zs + us * r)), Math.min(0.9, Math.max(0.1, zt + ut * r))];
  }
  // (no pé MEDIDO, o do desenho: o da grade é arredondado para cima, e o guarda-roupa de lado tem 1,6 casa de desenho num pé
  // de 2 — o objeto posto na borda da grade ficava no ar, ao lado dele)
  function ondeEmCima(o) {
    const pe = peMedidoDe(o.em), l = ARR[o.em].lado;
    let [a, b] = foraDoQueEstaEmPe(o.em, o.s, o.t);
    for (let r = 0; r < l; r++) [a, b] = [1 - b, a];
    let u = pe[0] + a * (pe[1] - pe[0]), v = pe[2] + b * (pe[3] - pe[2]);
    // E nada ATRÁS de quem está em pé: a cúpula é larga e cobre, na tela, a metade de trás do tampo inteira. O que ficar
    // atrás da linha do pé dela vem para a frente (u + v cresce para a frente da tela, seja qual for o giro).
    if (EM_PE[o.em]) {
      const [cu, cv] = centro(pe), falta = 0.3 - (u - cu + v - cv);
      if (falta > 0) { u = Math.min(pe[1] - 0.1, u + falta / 2); v = Math.min(pe[3] - 0.1, v + falta / 2); }
    }
    // O OBJETO NÃO PENDURA FORA DO TAMPO (auditoria de 06/11/2026): o ponto de apoio podia ir até 4% da borda, e meia caneca
    // ficava no ar, na frente do criado-mudo (os objetos estão no tamanho inteiro, maiores que o tampo pede). O pé dele, um
    // círculo do tamanho da base do desenho (meia diagonal de casa = 38 px), fica dentro do tampo; no tampo menor que ele,
    // no meio.
    const vis = OBJ_VISTAS[o.tipo]?.[(l + o.lado) % 4], r = vis ? vis.larguraDaBase / 2 / 38 : 0;
    const dentro = (x, a0, a1) => { const m = Math.min(r, (a1 - a0) / 2); return Math.max(a0 + m, Math.min(a1 - m, x)); };
    return [dentro(u, pe[0], pe[1]), dentro(v, pe[2], pe[3])];
  }
  const comObjetosCache = new WeakMap();
  // A peça do móvel com os objetos de cima desenhados nela, e um mapa de qual objeto é cada pixel (para pegá-los).
  function itemDe(id) {
    const it = itemSemObjetos(id);
    if (!TOPOS[id] || !ARR[id]) return it;
    const meus = Object.entries(EM_CIMA).filter(([, o]) => o.em === id);
    if (!meus.length) return it;
    // de trás para a frente (o que está mais à frente no chão cobre o de trás)
    const lista = meus.map(([uid, o]) => { const [u, v] = ondeEmCima(o); return { uid, o, u, v }; }).sort((a, b) => a.u + a.v - (b.u + b.v));
    const chave = JSON.stringify([it.dx, it.dy, ARR[id].lado, lista.map((x) => [x.uid, x.o.tipo, x.o.lado, x.u.toFixed(3), x.v.toFixed(3)])]);
    let porPeca = comObjetosCache.get(it.p);
    if (!porPeca) { porPeca = new Map(); comObjetosCache.set(it.p, porPeca); }
    if (!porPeca.has(chave)) {
      if (porPeca.size > 6) porPeca.clear();
      const movel = new Uint8ClampedArray(it.p.movel), objPx = new Array(W * W).fill('');
      let [x0, y0, x1, y1] = caixaDaPeca(it.p);
      for (const { uid, o, u, v } of lista) {
        const vis = OBJ_VISTAS[o.tipo][(ARR[id].lado + o.lado) % 4], [bx, by] = vis.meioDaBase, [sx, sy] = ponto(u, v);
        const ox = Math.round(sx - TOPOS[id] * 0 - it.dx - bx), oy = Math.round(sy - TOPOS[id] - it.dy - by), [c0, r0, c1, r1] = vis.caixa;
        for (let y = r0; y < r1; y++) for (let x = c0; x < c1; x++) {
          const k = (y * W + x) * 4; if (vis.movel[k + 3] < 128) continue;
          const X = x + ox, Y = y + oy; if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
          const d = (Y * W + X) * 4;
          for (let q = 0; q < 4; q++) movel[d + q] = vis.movel[k + q];
          objPx[Y * W + X] = uid;
        }
        x0 = Math.min(x0, c0 + ox); y0 = Math.min(y0, r0 + oy); x1 = Math.max(x1, c1 + ox); y1 = Math.max(y1, r1 + oy);
      }
      porPeca.set(chave, { ...it.p, movel, objPx, caixa: [Math.max(0, x0), Math.max(0, y0), Math.min(W, x1), Math.min(W, y1)] });
    }
    return { ...it, p: porPeca.get(chave) };
  }
  // ============================== O VENTILADOR LIGADO (10/11/2026, pedido dele) ==============================
  // O botão direito nele avança: desligado → ligado (a hélice girando) → ligado e OSCILANDO (a cabeça indo de um lado para o
  // outro) → desligado. O estado mora em "cores" (o id do ventilador: 'ligado' ou 'oscilando'; sem nada, desligado), que o
  // servidor já guarda e confere: quem visita vê igual. A hélice são 3 quadros por vista (ventilador-quadros.mjs), a 12 por
  // segundo; a oscilação é DESENHADA desde 11/11/2026 (ver pedirOscilacao), e a POR CÓDIGO (a cabeça anda até 3 px para os lados e
  // estica ou encolhe um pouco, em 4 s) fica para a vista sem os quadros e enquanto eles chegam: o PixelLab,
  // pedido de animar a cabeça indo e voltando, girou o ventilador inteiro (avulsos/ventilador-oscilar-falha/). Com "menos
  // movimento" nada gira; sem foco, nada é desenhado. A cena NÃO é remontada a cada quadro: montarCena guarda o que estava atrás
  // da caixa do ventilador, e cada quadro só troca os pixels dele na fotografia (aplicarVentiladores).
  const ESTADOS_DO_VENTILADOR = ['ligado', 'oscilando'];
  const estadoDoVentilador = (id) => (CENA === 'quarto' && ESTADOS_DO_VENTILADOR.includes(CORES[id]) ? CORES[id] : null);
  const QUADROS_DA_HELICE = !im['giro-ventilador@gira1_0'] ? 1 : im['giro-ventilador@gira2_0'] ? 3 : 2;
  const PASSOS_DA_OSCILACAO = 24; // 4 s ida e volta, um passo a cada 1/6 s (as 12 posições desenhadas ficam 1/3 s cada)
  const quadrosDaHelice = [[], [], [], []];
  const quadroDaHelice = (l, q) => (!im['giro-ventilador@gira' + q + '_' + l] ? VISTAS.ventilador[l] : (quadrosDaHelice[l][q] ??= pecaDeImagem(im['giro-ventilador@gira' + q + '_' + l], 'ventilador')));
  // [quadro da hélice, passo da oscilação] agora
  const tempoDoVentilador = () => { if (semAndar) return [0, 0]; const t = performance.now(); return [Math.floor(t / (1000 / 12)) % QUADROS_DA_HELICE, Math.floor(t / (4000 / PASSOS_DA_OSCILACAO)) % PASSOS_DA_OSCILACAO]; };
  window.ventiladorDoTeste = (q, n) => { tempoFixoDoVentilador = q === undefined ? null : [q, n ?? 0]; chaveDosVentiladores = ''; desenhar(); }; // para o teste e as fotos
  let tempoFixoDoVentilador = null;
  const tempoDoVentiladorAgora = () => tempoFixoDoVentilador ?? tempoDoVentilador();
  // A CABEÇA: da linha de cima até onde a largura cai abaixo de 16 px (a haste); o eixo é o meio da haste logo abaixo.
  const cortesDoVentilador = new WeakMap();
  function cortesDe(p) {
    let c = cortesDoVentilador.get(p); if (c) return c;
    const [x0, y0, x1, y1] = p.caixa, larg = (y) => { let a = W, b = -1; for (let x = x0; x < x1; x++) if (p.movel[(y * W + x) * 4 + 3]) { a = Math.min(a, x); b = Math.max(b, x); } return b >= a ? [a, b] : null; };
    let fim = y0 + 20; while (fim < y1 && (larg(fim)?.[1] ?? 0) - (larg(fim)?.[0] ?? 0) + 1 >= 16) fim++;
    const h = larg(Math.min(y1 - 1, fim + 2)) ?? [x0, x1 - 1];
    c = { fim, eixo: (h[0] + h[1] + 1) / 2 }; cortesDoVentilador.set(p, c); return c;
  }
  const oscilados = new Map();
  function ventiladorOscilado(p, n) {
    const chave = n; let porP = oscilados.get(p);
    if (!porP) { if (oscilados.size > 6) oscilados.clear(); porP = new Map(); oscilados.set(p, porP); }
    if (porP.has(chave)) return porP.get(chave);
    const { fim, eixo } = cortesDe(p), [x0, y0, x1, y1] = p.caixa, M = 6, X0 = Math.max(0, x0 - M), X1 = Math.min(W, x1 + M);
    const fase = Math.sin((2 * Math.PI * n) / PASSOS_DA_OSCILACAO), movel = new Uint8ClampedArray(p.movel);
    for (let y = y0; y < fim; y++) {
      // (nas últimas 4 linhas da cabeça o desvio diminui: o pescoço dobra, em vez de partir)
      const peso = Math.min(1, (fim - y) / 4), o = 3 * fase * peso, esc = 1 + 0.12 * fase * peso;
      for (let x = X0; x < X1; x++) {
        const k = (y * W + x) * 4, sx = Math.round(eixo + (x + 0.5 - eixo - o) / esc - 0.5);
        if (sx >= x0 && sx < x1) for (let q = 0; q < 4; q++) movel[k + q] = p.movel[(y * W + sx) * 4 + q];
        else movel[k + 3] = 0;
      }
    }
    const peColuna = new Int16Array(p.peColuna);
    for (let x = X0; x < X1; x++) if (peColuna[x] < 0) peColuna[x] = p.peColuna[Math.min(x1 - 1, Math.max(x0, x))];
    const r = { ...p, movel, peColuna, caixa: [X0, y0, X1, y1] };
    porP.set(chave, r);
    return r;
  }
  // A OSCILAÇÃO DESENHADA (11/11/2026): pedida na primeira vez que um ventilador oscila naquela vista; enquanto chega, a por código.
  // Todas as posições ganham a MESMA caixa (a soma delas), porque montarCena guarda o que está atrás dela uma vez só.
  const oscPronta = [null, null, null, null], oscPedida = [false, false, false, false];
  function pedirOscilacao(l) {
    if (oscPedida[l] || !OSC_VENT[l]) return;
    oscPedida[l] = true;
    Promise.all(OSC_VENT[l].map((qs) => Promise.all(qs.map((src) => carregar(src))))).then((imgs) => {
      const pecas = imgs.map((qs) => qs.map((img) => pecaDeImagem(img, 'ventilador')));
      let caixa = null; for (const qs of pecas) for (const p of qs) caixa = unir(caixa, p.caixa);
      oscPronta[l] = pecas.map((qs) => qs.map((p) => {
        const peColuna = new Int16Array(p.peColuna);
        for (let x = caixa[0]; x < caixa[2]; x++) if (peColuna[x] < 0) peColuna[x] = p.peColuna[Math.min(p.caixa[2] - 1, Math.max(p.caixa[0], x))];
        return { ...p, peColuna, caixa };
      }));
      assinaturaCena = ''; chaveDosVentiladores = ''; desenhar();
    });
  }
  function pecaDoVentilador(id, l) {
    const e = estadoDoVentilador(id); if (!e || !VISTAS.ventilador) return null;
    const [q, n] = tempoDoVentiladorAgora(), p = quadroDaHelice(l, q);
    if (e !== 'oscilando') return p;
    pedirOscilacao(l);
    const o = oscPronta[l];
    if (o) return o[Math.floor((n * o.length) / PASSOS_DA_OSCILACAO) % o.length][q % o[0].length];
    // (a caixa da oscilação é a mesma em todo passo: a altura de cada pixel, guardada pela caixa, não se refaz a cada quadro)
    return ventiladorOscilado(p, n);
  }
  // O que montarCena guardou de cada ventilador ligado: a caixa, o que estava atrás dela e quem a cobre depois.
  let VENTS = [], chaveDosVentiladores = '';
  function comecarVentilador(it) {
    const [x0, y0, x1, y1] = it.p.caixa, M = 8;
    const box = [Math.max(0, x0 - M + it.dx), Math.max(0, y0 + it.dy), Math.min(W, x1 + M + it.dx), Math.min(W, y1 + it.dy)];
    const bw = box[2] - box[0], bh = box[3] - box[1], n = Math.max(0, bw * bh);
    const r = { id: it.dono, it, box, bw, D: new Float32Array(n * 3), eMovel: new Uint8Array(n), peY: new Int16Array(n), dono: new Array(n), donoObj: new Array(n), chao: new Int32Array(n), altura: new Float32Array(n), tipo: new Int8Array(n), chave: new Float32Array(n), depois: null };
    for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) {
      const k = y * W + x, j = (y - box[1]) * bw + x - box[0];
      for (let c = 0; c < 3; c++) r.D[j * 3 + c] = D[k * 3 + c];
      r.eMovel[j] = eMovel[k]; r.peY[j] = peY[k]; r.dono[j] = dono[k]; r.donoObj[j] = donoObj[k]; r.chao[j] = chaoPx[k]; r.altura[j] = alturaPx[k]; r.tipo[j] = tipoPx[k]; r.chave[j] = chaveDoPixel[k];
    }
    VENTS.push(r);
    return r;
  }
  // (a sombra pintada do próprio ventilador entra no "atrás": ela é aplicada antes do pixel dele)
  const antesDoVentilador = (r, d) => { const x = d % W, y = (d / W) | 0; if (x < r.box[0] || x >= r.box[2] || y < r.box[1] || y >= r.box[3]) return; const j = (y - r.box[1]) * r.bw + x - r.box[0]; for (let c = 0; c < 3; c++) r.D[j * 3 + c] = D[d * 3 + c]; };
  const fimDoVentilador = (r) => { r.depois = []; for (let y = r.box[1]; y < r.box[3]; y++) for (let x = r.box[0]; x < r.box[2]; x++) r.depois.push(dono[y * W + x]); };
  // A cada quadro: os pixels do ventilador na fotografia (base*) trocam pelos do quadro de agora; onde o quadro não tem pixel,
  // volta o que estava atrás. O que um móvel da frente cobre (desenhado depois dele) fica como está.
  function aplicarVentiladores() {
    if (!VENTS.length) return null;
    const chave = tempoDoVentiladorAgora().join(',');
    if (chave === chaveDosVentiladores) return null;
    chaveDosVentiladores = chave;
    let caixa = null;
    for (const r of VENTS) {
      if (!ARR[r.id]) continue;
      const p = pecaDoVentilador(r.id, ARR[r.id].lado); if (!p) continue;
      const it = { ...r.it, p }, hs = alturasDe(it), { dx, dy, fator } = it;
      for (let y = r.box[1]; y < r.box[3]; y++) for (let x = r.box[0]; x < r.box[2]; x++) {
        const d = y * W + x, j = (y - r.box[1]) * r.bw + x - r.box[0];
        if (baseDono[d] !== r.depois[j]) continue; // um móvel da frente
        const px = x - dx, py = y - dy, k = py * W + px;
        if (px >= 0 && py >= 0 && px < W && py < W && p.movel[k * 4 + 3]) {
          for (let c = 0; c < 3; c++) baseD[d * 3 + c] = p.movel[k * 4 + c] * fator;
          baseEMovel[d] = 1; basePeY[d] = p.peColuna[px] + dy; baseDono[d] = r.id; baseDonoObj[d] = '';
          const h = hs.h(k);
          if (h >= 0) { baseChao[d] = (y + h) * W + x; baseAltura[d] = h; baseTipo[d] = hs.tipo(k); baseChave[d] = y + h; }
          else { const pc = Math.min(W - 1, basePeY[d]); baseChao[d] = pc * W + x; baseAltura[d] = pc - y; baseTipo[d] = 0; baseChave[d] = pc; }
          if (it.pe && casa[baseChao[d]] < 0) { const [gx, gy] = ponto((it.pe[0] + it.pe[1]) / 2, (it.pe[2] + it.pe[3]) / 2); baseChao[d] = Math.min(W - 1, Math.round(gy)) * W + Math.round(gx); }
        } else {
          for (let c = 0; c < 3; c++) baseD[d * 3 + c] = r.D[j * 3 + c];
          baseEMovel[d] = r.eMovel[j]; basePeY[d] = r.peY[j]; baseDono[d] = r.dono[j]; baseDonoObj[d] = r.donoObj[j]; baseChao[d] = r.chao[j]; baseAltura[d] = r.altura[j]; baseTipo[d] = r.tipo[j]; baseChave[d] = r.chave[j];
        }
        r.depois[j] = baseDono[d];
      }
      caixa = unir(caixa, r.box);
    }
    return caixa;
  }
  // o relógio da hélice: 12 por segundo, só com um ventilador ligado, a janela com foco e movimento à vontade
  setInterval(() => { if (!VENTS.length || semAndar || tempoFixoDoVentilador || emPausa()) return; if (tempoDoVentiladorAgora().join(',') !== chaveDosVentiladores) desenhar(); }, 1000 / 12);

  function itemSemObjetos(id) {
    const { c, lado: l } = ARR[id], olha = ORIENTA[l], [mx, my] = ponto(N / 2, N / 2);
    if (tipoDe(id) === 'pufe') {
      const [pu, pv] = c, p = pecas[varianteDoPufe().id];
      const [ox, oy] = p.base, [nx, ny] = ponto(pu, pv);
      // Só intensidade: a luz do chão onde ele está, sobre a luz do chão onde ele foi pintado.
      const fator = Math.min(1.3, Math.max(0.75, luz(nx, ny) / luz(ox, oy)));
      return { p: { ...p, id: 'pufe' }, dx: Math.round(nx - ox), dy: Math.round(ny - oy), fator, pe: [pu - 0.75, pu + 0.75, pv - 0.75, pv + 0.75], forma: FORMAS.pufe };
    }
    if (noLugar(id)) { const m = pintado(id); return { p: id === 'tapete' ? tingir(pecas[id]) : pecas[id], dx: 0, dy: 0, fator: 1, pe: m.pe, deitado: m.deitado, forma: FORMAS[id], olha }; }
    if (tipoDe(id) === 'tapete') return { p: tingir(tapeteEm(c, l)), dx: 0, dy: 0, fator: 1, pe: peDe(id), deitado: true };
    // A vista solta: a quina da frente do desenho vai para a quina da frente do pé, e a luz é a do lugar.
    const p = VISTAS[id][l], pe = peMedidoDe(id), [fx, fy] = ponto(pe[1], pe[3]), [nx, ny] = ponto(c[0], c[1]);
    const fator = Math.min(1.2, Math.max(0.8, luz(nx, ny) / luz(mx, my)));
    // Aberto: a vista aberta, posta onde a fechada estaria (o mesmo enquadramento).
    const desenho = id === 'guarda-roupa' && VISTAS_ABERTO && portas ? (portas === 3 ? VISTAS_ABERTO[l] : PASSAGEM_GR ? PASSAGEM_GR[l][portas - 1] : p)
      : (id === 'sofa' || id === 'sofa-2') && VISTAS_SOFA[ocupacaoDoSofa(id)] ? VISTAS_SOFA[ocupacaoDoSofa(id)][l]
      : tipoDe(id) === 'ventilador' && estadoDoVentilador(id) ? pecaDoVentilador(id, l) ?? p : p; // o sofá com as almofadas de quem senta afundadas; o ventilador ligado
    return { p: desenho, dx: Math.round(fx - p.frente[0]), dy: Math.round(fy - p.frente[1]), fator, pe, contatoPe: pe, forma: FORMAS[id], olha };
  }
  // A caixa do desenho de uma peça (as pintadas não a trazem), guardada.
  const caixas = new WeakMap();
  function caixaDaPeca(p) {
    if (p.caixa) return p.caixa;
    if (caixas.has(p.movel)) return caixas.get(p.movel);
    let x0 = W, y0 = W, x1 = 0, y1 = 0;
    for (let k = 0; k < W * W; k++) if (p.movel[k * 4 + 3]) { const x = k % W, y = (k / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const c = [x0, y0, x1 + 1, y1 + 1]; caixas.set(p.movel, c); return c;
  }
  // Onde está a lâmpada (o alto do abajur), e se a luz pintada vale: só com o criado-mudo no lugar da pintura.
  let luzDoFogao = null;
  const dentroDoPoligono = (x, y, P) => { let dentro = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro; } return dentro; };
  let lampadaAgora = [0, 0], telasAgora = [], caixaDaTela = null, regiaoDasFaiscas = null, caixaDaLanternaAntes = null, luzDaJukebox = null, topoDaJukebox = null;
  const lampada = () => lampadaAgora;
  // O criado-mudo pintado tinha falhas onde a cama antiga o tapava (relato de 14/10/2026, ao tirar a cama): ele é
  // sempre a vista solta, e a luz pintada vale com ele no lugar e na posição de origem.
  const naOrigem = (id) => !!origemPintada(id) && Math.abs(ARR[id].c[0] - origemPintada(id).c[0]) < 0.01 && Math.abs(ARR[id].c[1] - origemPintada(id).c[1]) < 0.01 && ARR[id].lado === origemPintada(id).lado;
  // (nas outras plantas, com o criado-mudo no lugar de fábrica DELA: noite-abajur-plantas.mjs)
  const noLugarDaPlanta = () => { const m = ABAJUR_DAS_PLANTAS[PLANTA]?.abajur; return !!m && Math.abs(ARR.abajur.c[0] - m.c[0]) < 0.01 && Math.abs(ARR.abajur.c[1] - m.c[1]) < 0.01 && ARR.abajur.lado === m.lado; };
  const luzPintadaAgora = () => CENA === 'quarto' && modo === 'noite' && luzPintada && !abajurApagado && !luzDinamica() && ARR.abajur && (PLANTA === 'quadrado' ? naOrigem('abajur') : noLugarDaPlanta());
  // A pintura da noite sem a silhueta do criado-mudo: o buraco é preenchido com a luz em volta, de fora para dentro
  // (cada pixel vira a média dos vizinhos já preenchidos), feito uma vez.
  function noiteAbajurSemMovel() {
    if (noiteLimpa) return noiteLimpa;
    // (a das outras plantas já vem sem o criado-mudo)
    if (PLANTA !== 'quadrado') { const img = new Uint8ClampedArray(noiteAbajur); img.mudou = new Uint8Array(W * W); return (noiteLimpa = img); }
    const img = new Uint8ClampedArray(noiteAbajur), falta = new Uint8Array(W * W), mudou = new Uint8Array(W * W);
    img.mudou = mudou;
    for (let k = 0; k < W * W; k++) if (pecas.abajur.movel[k * 4 + 3]) falta[k] = 1;
    // quatro pixels de folga em volta (a borda do recorte tinha o contorno escuro e o brilho da cúpula)
    for (let volta = 0; volta < 4; volta++) {
      const borda = []; for (let k = W; k < W * W - W; k++) if (!falta[k]) { const x = k % W; if ((x > 0 && falta[k - 1]) || (x < W - 1 && falta[k + 1]) || falta[k - W] || falta[k + W]) borda.push(k); }
      for (const k of borda) falta[k] = 1;
    }
    for (let passada = 0, resta = 1; resta && passada < 80; passada++) {
      resta = 0; const agora = [];
      for (let k = W; k < W * W - W; k++) {
        if (!falta[k]) continue;
        let n = 0; const soma = [0, 0, 0];
        for (const v of [k - 1, k + 1, k - W, k + W]) if (!falta[v]) { n++; for (let c = 0; c < 3; c++) soma[c] += img[v * 4 + c]; }
        if (n) agora.push([k, soma.map((x) => x / n)]); else resta++;
      }
      for (const [k, cor] of agora) { for (let c = 0; c < 3; c++) img[k * 4 + c] = cor[c]; falta[k] = 0; mudou[k] = 1; }
      if (agora.length) resta = 1;
    }
    return (noiteLimpa = img);
  }
  function montarCena() {
    D.fill(0); fundoNoite.fill(0); eMovel.fill(0); acesa.fill(0); peY.fill(0); dono.fill(''); donoObj.fill('');
    for (let k = 0; k < W * W; k++) NM.set(PLANO_NM, k * 4);
    const dinamicaNaCena = luzDinamica();
    VENTS = [];
    const pintada = luzPintadaAgora(), fundoN = pintada ? noiteAbajur : noite;
    for (let k = 0; k < W * W; k++) for (let c = 0; c < 3; c++) { D[k * 3 + c] = base[k * 4 + c]; fundoNoite[k * 3 + c] = fundoN[k * 4 + c]; }
    // A pintura da noite com o abajur traz a silhueta do criado-mudo PINTADO; a vista solta é um pouco menor e deixava
    // um abajur fantasma por cima. Onde ele ficava, entra a noite sem ele.
    if (pintada) { const limpa = noiteAbajurSemMovel(); for (let k = 0; k < W * W; k++) if (limpa.mudou[k]) for (let c = 0; c < 3; c++) fundoNoite[k * 3 + c] = limpa[k * 4 + c]; }
    // A paisagem atrás do vidro, com um véu leve da cor do vidro (de dia, creme; de noite, azul).
    for (let k = 0; k < W * W; k++) if (vidro[k * 4 + 3] > 127) {
      const x = k % W, y = (k / W) | 0;
      for (let c = 0; c < 3; c++) {
        D[k * 3 + c] = daVista(vistasDia[vista], k, c) * 0.88 + [250, 243, 224][c] * 0.12;
        fundoNoite[k * 3 + c] = daVista(vistasNoite[vista], k, c) * 0.9 + [40, 46, 80][c] * 0.1;
      }
    }
    if (aberta) for (let k = 0; k < W * W; k++) {
      if (!noCaixilho[k]) continue;
      const x = k % W, y = (k / W) | 0;
      for (let c = 0; c < 3; c++) {
        if (vao[k]) { D[k * 3 + c] = daVista(vistasDia[vista], k, c); fundoNoite[k * 3 + c] = daVista(vistasNoite[vista], k, c); }
        // O VIDRO DA FOLHA ABERTA MOSTRA A PAISAGEM, TRANSPARENTE (decisão dele, 18/10/2026, entre três lado a lado). A
        // folha abre para dentro, e atrás dela estaria a parede; mas a parede creme e lisa pelo vidro lia como vidro fosco
        // (relatos de 17 e 18/10: "embaçados", "transparente fechada e borrada aberta"), escurecida ou com reflexo listrado.
        // A paisagem pelo vidro é o que o olho lê como vidro, igual à janela fechada, e com um véu ainda mais leve que o
        // dela. (Os salpicos verdes de 15/10 eram a máscara do vidro, consertada em 74a7e8d.)
        else if (vidroAberto[k]) {
          D[k * 3 + c] = daVista(vistasDia[vista], k, c) * 0.94 + [250, 243, 224][c] * 0.06;
          fundoNoite[k * 3 + c] = daVista(vistasNoite[vista], k, c) * 0.95 + [40, 46, 80][c] * 0.05;
        }
        else { D[k * 3 + c] = abertaDia[k * 4 + c]; fundoNoite[k * 3 + c] = abertaDia[k * 4 + c] * Math.min(1, noitePe[k * 4 + c] / Math.max(1, diaPe[k * 4 + c])); }
      }
    }
    // a janela aberta (com a cortina aberta): o chão sem o luar da fechada, mais o luar do vão aberto
    if (aberta && !fechada && luarAbertoNoChao.some(Boolean)) for (let k = 0; k < W * W; k++) {
      if (casa[k] < 0 || naJanela[k]) continue;
      const sem = pintada ? abajurSemLuar : noiteSemLuar;
      for (let c = 0; c < 3; c++) fundoNoite[k * 3 + c] = sem[k * 4 + c] * (luarAbertoNoChao[k] ? ganhoDaJanela[c] : 1);
    }
    if (fechada) for (let k = 0; k < W * W; k++) {
      if (naJanela[k]) { for (let c = 0; c < 3; c++) { D[k * 3 + c] = cortinaDia[k * 4 + c]; fundoNoite[k * 3 + c] = cortinaNoite[k * 4 + c]; } }
      else if (casa[k] >= 0) { const sem = pintada ? abajurSemLuar : noiteSemLuar; for (let c = 0; c < 3; c++) fundoNoite[k * 3 + c] = sem[k * 4 + c]; }
    }
    // O QUE A LUZ DO ABAJUR (por código) ACLARA: a parede como ela está AGORA. A pintura base tem a janela fechada e sem
    // cortina; com a janela aberta, a luz desenhava a grade dela, como um fantasma, por cima da paisagem (relato dele,
    // 16/10/2026). O vão aberto é o lado de fora: o abajur não o alcança.
    baseDaLuz.set(base);
    if (aberta || fechada) for (let k = 0; k < W * W; k++) {
      if (fechada ? !naJanela[k] : !noCaixilho[k]) continue;
      for (let c = 0; c < 3; c++) baseDaLuz[k * 4 + c] = !fechada && (vao[k] || vidroAberto[k]) ? 0 : D[k * 3 + c]; // (o vidro das folhas mostra a vista: também não acende)
    }
    // O VIDRO FECHADO TAMBÉM É O LADO DE FORA (relato dele, 10/11/2026: "esse céu rosado, apesar de bonito, não tem coerência
    // com a noite"): a luz usava a pintura do dia atrás do vidro (o magenta da máscara no arco e na de cortinas, a parede nas
    // outras) e acendia a vista de noite, rosa e mais forte perto do abajur.
    if (!aberta && !fechada) for (let k = 0; k < W * W; k++) if (vidro[k * 4 + 3] > 127) baseDaLuz[k * 4] = baseDaLuz[k * 4 + 1] = baseDaLuz[k * 4 + 2] = 0;
    pintarRegioes();
    // Os móveis, de trás para a frente (a ordem pela área no chão).
    // O móvel que está sendo arrastado ou deslizando não entra na fotografia: ele é desenhado vivo, a cada quadro.
    variante = varianteDoPufe();
    const lista0 = Object.keys(ARR).filter((id) => !(viva && viva.id === id)).map((id) => ({ ...itemDe(id), dono: id }));
    const pessoas = CENA === 'salao' ? itensDasPessoas() : [];
    lista0.push(...pessoas);
    for (const it of lista0) if (it.forma) it.caixas = caixasDe(it.pe, it.olha, it.forma);
    lista = ordenar(lista0);
    listaAgora = lista;
    window.ordemDoTeste = () => lista.map((i) => i.p.id); // para o teste
    chaoPx.fill(-2);
    chaveDoPixel.fill(-1);
    let tampoDaIlha = null; luzDoFogao = null;
    if (fogaoAceso && ARR.ilha && TOPOS.ilha) {
      const pe = peDe('ilha'), m2 = 0.22;
      tampoDaIlha = [[pe[0] + m2, pe[2] + m2], [pe[1] - m2, pe[2] + m2], [pe[1] - m2, pe[3] - m2], [pe[0] + m2, pe[3] - m2]].map(([u, v]) => { const [x, y] = ponto(u, v); return [x, y - TOPOS.ilha]; });
      const [cu, cv] = centro(pe), [x, y] = ponto(cu, cv); luzDoFogao = [x, y - TOPOS.ilha];
    }
    const fcPiso = fatorDoPiso();
    for (const it of lista) {
      const { p, dx, dy, fator, contato, raio, contatoPe } = it, recorte = fcPiso && !p.frente;
      const ventRec = it.dono && tipoDe(it.dono) === 'ventilador' && estadoDoVentilador(it.dono) ? comecarVentilador(it) : null;
      const hs = alturasDe(it);
      // A sombra de contato de quem não a trouxe pintada (a poltrona): uma elipse no chão, mais escura no meio.
      const [rx, ry] = raio ?? [30, 15];
      if (contato) for (let y = Math.round(contato[1] - ry - 1); y <= contato[1] + ry + 1; y++) for (let x = Math.round(contato[0] - rx - 2); x <= contato[0] + rx + 2; x++) {
        const d = ((x - contato[0]) / rx) ** 2 + ((y - contato[1]) / ry) ** 2, k = y * W + x;
        if (d >= 1 || x < 0 || y < 0 || x >= W || y >= W || casa[k] < 0) continue;
        const f = 0.72 + 0.28 * d;
        for (let c = 0; c < 3; c++) { D[k * 3 + c] *= f; fundoNoite[k * 3 + c] *= f; }
      }
      // A SOMBRA DE CONTATO de quem não a trouxe pintada: o pé do móvel no chão, um pouco maior, mais escura por dentro.
      if (contatoPe) {
        const [u0, u1, v0, v1] = contatoPe, m = 0.14;
        // só na caixa do pé na tela (antes, a imagem inteira por móvel)
        const cs = [[u0 - m, v0 - m], [u1 + m, v0 - m], [u1 + m, v1 + m], [u0 - m, v1 + m]].map(([u, v]) => ponto(u, v));
        const qx0 = Math.max(0, Math.floor(Math.min(...cs.map((q) => q[0]))) - 1), qx1 = Math.min(W, Math.ceil(Math.max(...cs.map((q) => q[0]))) + 1);
        const qy0 = Math.max(0, Math.floor(Math.min(...cs.map((q) => q[1]))) - 1), qy1 = Math.min(W, Math.ceil(Math.max(...cs.map((q) => q[1]))) + 1);
        for (let qy = qy0; qy < qy1; qy++) for (let qx = qx0; qx < qx1; qx++) {
          const k = qy * W + qx;
          if (casa[k] < 0) continue;
          const u = mapaU[k], v = mapaV[k];
          if (u < u0 - m || u > u1 + m || v < v0 - m || v > v1 + m) continue;
          const f = u > u0 && u < u1 && v > v0 && v < v1 ? 0.74 : 0.86;
          for (let c = 0; c < 3; c++) { D[k * 3 + c] *= f; fundoNoite[k * 3 + c] *= f; }
        }
      }
      const [px0, py0, px1, py1] = caixaComSombra(p);
      for (let py = Math.max(0, py0); py < Math.min(W, py1); py++) for (let px = Math.max(0, px0); px < Math.min(W, px1); px++) {
        const k = py * W + px, x = px + dx, y = py + dy;
        if (x < 0 || y < 0 || x >= W || y >= W) continue;
        const d = y * W + x, a = p.sombra[k * 4 + 3];
        if (a) { const f = 1 - a / 255; for (let c = 0; c < 3; c++) { D[d * 3 + c] *= f; fundoNoite[d * 3 + c] *= f; } }
        if (ventRec) antesDoVentilador(ventRec, d);
        if (p.movel[k * 4 + 3]) {
          for (let c = 0; c < 3; c++) D[d * 3 + c] = p.movel[k * 4 + c] * fator;
          // (igual ao chão de lá, ou da cor da madeira: o tapete é verde e o pufe cinza, e a madeira na borda deles é chão)
          if (recorte && ehChao[k] && (Math.abs(p.movel[k * 4] - semDia[k * 4]) + Math.abs(p.movel[k * 4 + 1] - semDia[k * 4 + 1]) + Math.abs(p.movel[k * 4 + 2] - semDia[k * 4 + 2]) < 30 || (p.movel[k * 4] > p.movel[k * 4 + 1] + 12 && p.movel[k * 4] - p.movel[k * 4 + 2] > 40))) for (let c = 0; c < 3; c++) D[d * 3 + c] = Math.min(255, D[d * 3 + c] * fcPiso[c]);
          eMovel[d] = 1; peY[d] = p.peColuna[k % W] + dy; dono[d] = it.dono ?? p.id; donoObj[d] = p.objPx ? p.objPx[k] : '';
          if (dinamicaNaCena) {
            const nm = normaisDaPeca(p), lx2 = (k % W) - nm.x0, ly2 = ((k / W) | 0) - nm.y0;
            if (lx2 >= 0 && ly2 >= 0 && lx2 < nm.w && ly2 < nm.h) { const j = (ly2 * nm.w + lx2) * 4; NM[d * 4] = nm.d[j]; NM[d * 4 + 1] = nm.d[j + 1]; NM[d * 4 + 2] = nm.d[j + 2]; NM[d * 4 + 3] = nm.d[j + 3]; }
            else NM.set(PLANO_NM, d * 4);
          }
          // A altura visível (da forma) dá o ponto do chão embaixo dele e a profundidade; fora da forma, o pé da coluna.
          const h = hs.h(k);
          // O que fica DEITADO (o tapete) nunca está na frente de nada: com a profundidade do próprio pixel, a borda da
          // frente dele cortava as rodinhas da cadeira (relato de 14/10/2026).
          if (it.deitado) { chaoPx[d] = y * W + x; alturaPx[d] = 0; tipoPx[d] = 0; chaveDoPixel[d] = -1; }
          else if (h >= 0) { chaoPx[d] = (y + h) * W + x; alturaPx[d] = h; tipoPx[d] = hs.tipo(k); chaveDoPixel[d] = y + h; }
          else { const pc = Math.min(W - 1, peY[d]); chaoPx[d] = pc * W + x; alturaPx[d] = pc - y; tipoPx[d] = 0; chaveDoPixel[d] = pc; }
          // O CHÃO FORA DO QUARTO (relato dele, 16/10/2026: "a folha fora parece ter uma iluminação"): a folha da planta que
          // passa da quina fica numa coluna sem chão (o fundo, ou a faixa escura da espessura da parede), e lá a luz da
          // noite lida era quase a do dia. Fora do piso, vale o chão no meio do pé do próprio móvel.
          if (!it.deitado && it.pe && casa[chaoPx[d]] < 0) { const [gx, gy] = ponto((it.pe[0] + it.pe[1]) / 2, (it.pe[2] + it.pe[3]) / 2); chaoPx[d] = Math.min(W - 1, Math.round(gy)) * W + Math.round(gx); }
          // A cúpula do abajur é luz: o alto da peça, nas cores claras. O abajur foi pintado APAGADO, e quem acende
          // é o código (na v1 ele veio aceso, com um halo recortado que brigava com esta luz).
          const m4 = k * 4;
          if (p.id === 'abajur' && !(abajurApagado && (it.dono ?? 'abajur') === 'abajur') && ((k / W) | 0) < p.topo + 12 && p.movel[m4] + p.movel[m4 + 1] + p.movel[m4 + 2] > 360) acesa[d] = 1;
          // AS LUZES DA JUKEBOX (15/10/2026): os pixels claros e quentes do desenho são lâmpadas, e de noite ficam acesos
          // como estão (acesa = 2: a cor do dia, sem escurecer).
          else if (p.id === 'jukebox' && !telasDesligadas.has('jukebox') && p.movel[m4] > 200 && p.movel[m4 + 1] > 130 && p.movel[m4] - p.movel[m4 + 2] > 60) acesa[d] = 2;
          // O COOKTOP DA ILHA: o preto que está no tampo dela (dentro do tampo, recolhido, para o contorno não acender)
          else if (p.id === 'ilha' && tampoDaIlha && p.movel[m4] + p.movel[m4 + 1] + p.movel[m4 + 2] < 130 && dentroDoPoligono(x, y, tampoDaIlha)) acesa[d] = 3;
        }
      }
      if (ventRec) fimDoVentilador(ventRec);
    }
    // quem foi desenhado DEPOIS do ventilador (na frente dele) fica: o que mudou na caixa dele desde o fim dele
    for (const r of VENTS) { let j = 0; for (let y = r.box[1]; y < r.box[3]; y++) for (let x = r.box[0]; x < r.box[2]; x++, j++) if (dono[y * W + x] !== r.depois[j]) r.depois[j] = '#frente'; }
    chaveDosVentiladores = tempoDoVentiladorAgora().join(',');
    // A fotografia da cena, sem o coelho: a cada quadro, a região dele volta a ela.
    baseD.set(D); baseNM.set(NM); baseEMovel.set(eMovel); basePeY.set(peY); baseChao.set(chaoPx); baseAltura.set(alturaPx); baseTipo.set(tipoPx); baseChave.set(chaveDoPixel);
    for (let k = 0; k < W * W; k++) { baseDono[k] = dono[k]; baseDonoObj[k] = donoObj[k]; }
    telasAgora = [];
    for (const [id, vs] of Object.entries(TELAS_DO_MOVEL)) {
      const it = lista.find((i) => i.p.id === id);
      if (it && ARR[id] && vs[ARR[id].lado]) telasAgora.push({ id, pts: vs[ARR[id].lado].map(([x, y, s2, t2]) => [x + it.dx, y + it.dy, s2, t2]) });
    }
    caixaDaTela = telasAgora.length ? telasAgora.flatMap((t) => t.pts).reduce((c, [x, y]) => [Math.min(c[0], x - 34), Math.min(c[1], y - 34), Math.max(c[2], x + 35), Math.max(c[3], y + 35)], [W, W, 0, 0]) : null;
    // O AO VIVO, em cima da TV: quem transmite (com as setas, havendo mais de uma transmissão).
    { const e = document.getElementById('aovivo'), tv = lista.find((i) => i.p.id === 'tv');
      e.hidden = !(AO_VIVO && tv);
      if (AO_VIVO && tv) {
        const [x0, y0, x1] = caixaDaPeca(tv.p);
        e.style.left = (((x0 + x1) / 2 + tv.dx) / W) * 100 + '%'; e.style.top = ((y0 + tv.dy - 3) / W) * 100 + '%';
        const seta = (passo, txt) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.onclick = () => trocarCanal(passo); return b; };
        const meio = document.createElement('span'), selo = document.createElement('span'), nome = document.createElement('b');
        selo.className = 'selo'; selo.textContent = AO_VIVO.rotulo; nome.textContent = ' ' + AO_VIVO.nome;
        meio.append(selo, nome);
        if (AO_VIVO.sub) { const sm = document.createElement('small'); sm.textContent = AO_VIVO.sub; meio.append(sm); }
        e.replaceChildren(...(AO_VIVO.total > 1 ? [seta(-1, '‹'), meio, seta(1, '›')] : [meio]));
      } }
    { const jb = lista.find((i) => i.p.id === 'jukebox'); if (jb && !telasDesligadas.has('jukebox')) { const [x0, y0, x1, y1] = caixaDaPeca(jb.p); luzDaJukebox = [(x0 + x1) / 2 + jb.dx, y0 + (y1 - y0) * 0.75 + jb.dy]; topoDaJukebox = [(x0 + x1) / 2 + jb.dx, y0 + jb.dy + 6]; } else luzDaJukebox = topoDaJukebox = null; }
    const ab = lista.find((i) => i.p.id === 'abajur');
    lampadaAgora = ab ? [ab.p.centroTopo + ab.dx, ab.p.topo + ab.dy] : [0, 0];
    pessoasNaTela = pessoas.map((it) => ({ x: it.cabeca[0], y: it.cabeca[1] + 30 }));
    if (typeof marcarForaDaVista === 'function') marcarForaDaVista();
    // os nomes, em cima de cada coelho
    { const caixa = document.getElementById('nomes'); caixa.replaceChildren(...pessoas.map((it) => { const e = document.createElement('span'); e.textContent = it.nome; e.style.left = (it.cabeca[0] / W) * 100 + '%'; e.style.top = ((it.cabeca[1] - 2) / W) * 100 + '%'; return e; })); }
    imagem = g.createImageData(W, W);
    sombraFinal.fill(0);
    passeFinal([0, 0, W, W]);
    pintarTela([0, 0, W, W]);
    if (IMAGENS.conceitoDia) document.getElementById('conceito').src = modo === 'dia' ? IMAGENS.conceitoDia : IMAGENS.conceitoNoite;
  }

  // O FOCO de um aparelho: sai da frente dele, na direção para onde está virado, com o alcance e a abertura em casas; e a
  // caixa na tela que ele pode tocar (o chão do leque e, acima, os móveis em pé nele).
  function focoDe(id, cor, alcance, largura, forca) {
    if (!ARR[id]) return null;
    const pe = peDe(id), [cu, cv] = centro(pe), [fu, fv] = VET[ORIENTA[ARR[id].lado]];
    const meio = fu ? (pe[1] - pe[0]) / 2 : (pe[3] - pe[2]) / 2, u0 = cu + fu * meio, v0 = cv + fv * meio;
    const cantos = [[u0 - fv * 0.6, v0 + fu * 0.6], [u0 + fv * 0.6, v0 - fu * 0.6], [u0 + fu * alcance - fv * largura, v0 + fv * alcance + fu * largura], [u0 + fu * alcance + fv * largura, v0 + fv * alcance - fu * largura]].map(([u, v]) => ponto(u, v));
    const caixa = [Math.min(...cantos.map((c) => c[0])) - 4, Math.min(...cantos.map((c) => c[1])) - 70, Math.max(...cantos.map((c) => c[0])) + 4, Math.max(...cantos.map((c) => c[1])) + 4];
    return { u0, v0, fu, fv, cor, alcance, largura, forca, caixa };
  }
  // A cor final de cada pixel de uma região: a luz da noite, a cortina, a sombra do coelho, a grade e o destino do arraste.
  // A LUZ DE NOITE DO SALÃO (pedido dele, 10/11/2026: "adicione luz no salão para eu avaliar como fica"). O quarto tem o
  // abajur; o salão, de noite, só tinha os halos somados por cima (a tela, a jukebox, o neon), que não aclaram nada. Aqui, cada
  // fonte que JÁ ESTÁ no desenho vira uma lâmpada como a do abajur: a luz cai com a distância, em faixas, e revela a cor do
  // dia do que está perto (o chão, a parede, os móveis, os coelhos), tingida pela cor da fonte. [x, y, alcance, força, cor]
  //   - as LUZINHAS do alto das paredes (luzes16.png): quentes, uma lâmpada a cada trecho do cordão, um pouco abaixo dele
  //     (iluminam a parede e a beira do chão);
  //   - a TV e o fliperama acesos: frios e fracos, da cor do que passa na tela;
  //   - a jukebox: âmbar; o neon: da cor dele, fraco.
  // O vidro da janela não acende (baseDaLuz é zero nele), e de dia nada disso existe.
  const LUZINHAS = (() => {
    if (CENA !== 'salao' || !LUZES) return [];
    const trechos = new Map();
    for (const k of LUZES) { const x = k % W, y = (k / W) | 0, b = Math.round(x / 72); const t = trechos.get(b) ?? [0, 0, 0]; t[0] += x; t[1] += y; t[2]++; trechos.set(b, t); }
    return [...trechos.values()].filter((t) => t[2] > 20).map(([sx, sy, n]) => [sx / n, sy / n + 50, 66, 0.42, [1, 0.8, 0.52]]);
  })();
  let lampadasCache = null, lampadasChave = '';
  function lampadasDoSalao() {
    if (CENA !== 'salao') return [];
    const L = [...LUZINHAS];
    for (const { id, pts } of telasAgora) {
      const tipoTela = tipoDaTela(id);
      if (tipoTela === 'desligada') continue;
      const cor = (COR_DO_BRILHO[tipoTela] ?? [140, 120, 190]).map((c) => c / 255);
      let sx = 0, sy = 0; for (const [x, y] of pts) { sx += x; sy += y; }
      L.push([sx / pts.length, sy / pts.length + 40, id === 'tv' ? 72 : 50, id === 'tv' ? 0.45 : 0.3, cor]);
    }
    if (luzDaJukebox) L.push([luzDaJukebox[0], luzDaJukebox[1] + 10, 58, 0.45, [1, 0.62, 0.3]]);
    for (const [x, y, cor] of luzesDaParede) L.push([x, y + 36, 50, 0.3, cor.map((c) => Math.min(1, c / 200))]);
    const chave = JSON.stringify(L);
    if (chave !== lampadasChave) { lampadasChave = chave; lampadasCache = L; }
    return lampadasCache;
  }
  window.lampadasDoTeste = () => lampadasDoSalao(); // para o teste
  // No processador, a luz das lâmpadas é um CAMPO calculado uma vez para a lista (ela só muda quando a cena muda: o canal da
  // TV, a jukebox desligada): por pixel, refazer as exponenciais de 17 lâmpadas dobrava o passe (128 → 292 ms no salão).
  let campoDasLampadas = null, campoDe = null;
  function campoDe_(lampadas) {
    if (!lampadas.length) return null;
    if (campoDe === lampadas) return campoDasLampadas;
    const C = campoDasLampadas ?? new Float32Array(W * W * 3); C.fill(0);
    for (const Lp of lampadas) {
      const al = Lp[2] * 3, ax = Math.max(0, Math.floor(Lp[0] - al)), bx = Math.min(W - 1, Math.ceil(Lp[0] + al)), ay = Math.max(0, Math.floor(Lp[1] - al / 1.4)), by = Math.min(W - 1, Math.ceil(Lp[1] + al / 1.4));
      for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
        const dx = x - Lp[0], dy = (y - Lp[1]) * 1.4;
        if (dx > al || dx < -al || dy > al || dy < -al) continue;
        const b = Math.floor(Lp[3] * Math.exp(-(dx * dx + dy * dy) / (2 * Lp[2] * Lp[2])) * 12) / 12;
        if (b > 0) { const k = (y * W + x) * 3; for (let c = 0; c < 3; c++) C[k + c] += Lp[4][c] * b; }
      }
    }
    campoDasLampadas = C; campoDe = lampadas;
    return C;
  }
  const QUENTE = [1, 0.72, 0.42], BRASA = [120, 26, 16], CUPULA_X = [1.05, 0.8, 0.5], CUPULA_M = [34, 14, 0], PERTO = [1, 0.7, 0.4];
  function passeFinal(r) {
    const tp = performance.now(), P = parametrosDaLuz();
    if (!(GPU && GPU.passe(prender(r), P))) passeFinalCPU(r, P);
    TEMPOS.passe += performance.now() - tp; TEMPOS.nPasse++;
  }
  // O que a luz deste passe precisa, igual para a CPU e a GPU: as fontes (os brilhos em volta e os leques para a frente),
  // a lâmpada do abajur e o destino do arraste.
  function parametrosDaLuz() {
    const pintada = luzPintadaAgora(), razaoPe = pintada ? noiteAbajurPe : noitePe;
    // (apagado, a lâmpada vai para longe: a luz quente some, na placa e no processador, sem mexer na conta)
    const [lx, ly0] = abajurApagado ? [-1e5, -1e5] : lampada(), ly = ly0 + 6;
    const alvoOcupado = alvo ? ocupa(alvo) : false;
    const paAlvo = alvo && pegado && ARR[pegado] ? peDe(pegado, alvo) : null; // uma vez por quadro, e não por pixel
    // A luz da tela, de noite: o centro e a cor média, para clarear em volta.
    const brilhos = [], focos = [], noite = modo === 'noite';
    // A LUZ DE CADA FONTE CONFORME O TIPO DELA (relato de 15/10/2026: "a luz do fliperama e da jukebox são feitas como se
    // fossem lâmpadas"). Tela e painel (a TV, o fliperama, o computador, a jukebox) jogam luz PARA A FRENTE, para onde o
    // aparelho está virado, num leque que se abre pelo chão e pelos móveis da frente (o FOCO), e um halo pequeno em volta
    // da própria tela. A lâmpada e o neon brilham em volta (o círculo). O cooktop acende as bocas e esquenta em volta.
    for (const { id, pts } of telasAgora) {
      const tipoTela = tipoDaTela(id);
      if (tipoTela === 'desligada') continue;
      const cor = COR_DO_BRILHO[tipoTela] ?? [140, 120, 190];
      let sx = 0, sy = 0; for (const [x, y] of pts) { sx += x; sy += y; }
      if (noite) brilhos.push([sx / pts.length, sy / pts.length, cor, 22, 0.28]);
      // (o leque só de noite: de dia ele mal se via e custava a montagem da luz da imagem inteira)
      const f = noite && focoDe(id, cor, id === 'mesa' ? 2 : id === 'tv' ? 5 : 3.2, id === 'tv' ? 2.2 : 1.4, id === 'tv' ? 0.36 : 0.3); if (f) focos.push(f);
    }
    if (luzDaJukebox) {
      if (noite) brilhos.push([luzDaJukebox[0], luzDaJukebox[1] - 14, [230, 140, 60], 26, 0.26]);
      const f = noite && focoDe('jukebox', [235, 150, 70], 2.6, 1.3, 0.32); if (f) focos.push(f);
    }
    if (noite) for (const L of luzesDaParede) brilhos.push(L);
    if (noite && luzDoFogao) brilhos.push([luzDoFogao[0], luzDoFogao[1], [255, 110, 50], 40, 0.3]);
    { const f = noite && focoDaLanterna(); if (f) focos.push(f); }
    // COM A ILUMINAÇÃO DINÂMICA (a placa e os mapas de normais), a lanterna é também uma LÂMPADA no meio do facho: o que está
    // virado para ela clareia mais (o relevo), e o leque de sempre continua no chão. Sem ela, só o leque.
    const lanternaComRelevo = noite && luzDinamica() ? focoDaLanterna() : null;
    const lampadas = noite ? (lanternaComRelevo ? [...lampadasDoSalao(), lampadaDaLanterna(lanternaComRelevo)] : lampadasDoSalao()) : [];
    return { pintada, razaoPe, lx, ly, alvoOcupado, paAlvo, brilhos, focos, lampadas };
  }
  function passeFinalCPU(r, P) {
    const [x0, y0, x1, y1] = prender(r);
    const { pintada, razaoPe, lx, ly, alvoOcupado, paAlvo, brilhos, focos, lampadas } = P;
    const LC = modo === 'noite' ? campoDe_(lampadas) : null;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const k = y * W + x;
      const sombraAqui = sombraFinal[k];
      // (por pixel, e não por canal: a exponencial do abajur era refeita três vezes por pixel)
      const noiteAqui = modo === 'noite';
      const brilho = noiteAqui && !pintada ? Math.floor(0.85 * Math.exp(-((x - lx) ** 2 + ((y - ly) * 1.4) ** 2) / (2 * 85 * 85)) * 12) / 12 : 0;
      const pertoBase = noiteAqui && pintada && eMovel[k] ? 0.75 * Math.exp(-((x - lx) ** 2 + ((y - ly) * 1.3) ** 2) / (2 * 60 * 60)) : 0;
      for (let c = 0; c < 3; c++) {
        let v = D[k * 3 + c];
        if (noiteAqui) {
          // Com a luz pintada, os móveis só herdam a razão noite/dia (que já traz o abajur). Com a luz por código:
          // quente, caindo com a distância, em faixas como a luz é desenhada em pixel art.
          const quente = QUENTE[c] * brilho + (LC ? LC[k * 3 + c] : 0); // (+ as lâmpadas do salão)
          const ac = eMovel[k] === 2 ? 0 : acesa[k]; // (2: o coelho ou a cadeira por cima da luz)
          if (ac === 2) { /* a lâmpada da jukebox: a cor do dia */ }
          else if (ac === 3) v = v * 0.7 + BRASA[c] * 0.45; // a boca do cooktop, acesa (brasa, não lâmpada)
          else if (ac) v = Math.min(255, v * CUPULA_X[c] + CUPULA_M[c]); // a cúpula acesa, laranja como na pintura
          // A luz de um móvel à noite é a do CHÃO no pé daquela coluna, e não a da parede atrás do pixel.
          else if (eMovel[k]) {
            // (o chão de VERDADE embaixo do pixel, pela forma do móvel; sem ela, o pé da coluna. Relato dele, 16/10/2026: a
            // poltrona com uma faixa clara no braço — pelo pé da coluna, a coluna da perna pegava a luz de um chão uns 10 px
            // abaixo das vizinhas, e mudava inteira de brilho)
            // (a coluna também é a do chão: quase sempre a do pixel, e a do pé do móvel quando a coluna dele sai do quarto)
            const gy = chaoPx[k] >= 0 ? (chaoPx[k] / W) | 0 : peY[k], gx = chaoPx[k] >= 0 ? chaoPx[k] % W : x;
            const j = (Math.min(W - 1, gy + 3) * W + gx) * 4;
            const perto = pertoBase * PERTO[c];
            v = v * Math.min(pintada ? 1.2 : 0.9, razaoPe[j + c] / Math.max(1, diaPe[j + c])) + v * (quente + perto);
          }
          else v = fundoNoite[k * 3 + c] + baseDaLuz[k * 4 + c] * quente;
        }
        // A luz da janela, coada pelo linho: o quarto inteiro escurece por igual.
        if (fechada && modo === 'dia') v *= 0.86;
        if (sombraAqui) v *= 1 - sombraAqui * (1 - forcaDaSombra - (modo === 'noite' ? 0.12 : 0));
        imagem.data[k * 4 + c] = Math.min(255, v);
      }
      imagem.data[k * 4 + 3] = (modo === 'dia' ? foraDia : foraNoite)[k] && !eMovel[k] ? 0 : 255;
      for (const brilhoTela of brilhos) {
        const raio = brilhoTela[3] ?? 34;
        if (Math.abs(x - brilhoTela[0]) > raio || Math.abs(y - brilhoTela[1]) * 1.3 > raio) continue; // longe: nem calcula
        const d2 = Math.hypot(x - brilhoTela[0], (y - brilhoTela[1]) * 1.3);
        if (d2 < raio) { const f = Math.floor((1 - d2 / raio) * 4) / 4 * (brilhoTela[4] ?? 0.32); for (let c = 0; c < 3; c++) imagem.data[k * 4 + c] = Math.min(255, imagem.data[k * 4 + c] + brilhoTela[2][c] * f); }
      }
      for (const F of focos) {
        if (x < F.caixa[0] || x > F.caixa[2] || y < F.caixa[1] || y > F.caixa[3]) continue;
        // o ponto do chão deste pixel (num móvel, o chão embaixo dele)
        const g2 = eMovel[k] ? chaoPx[k] : casa[k] >= 0 ? k : -1;
        if (g2 < 0) continue;
        // uma MANCHA OVAL de luz na frente da tela, mais forte perto dela e esmaecendo para as bordas (o leque em cone, com
        // a ponta na tela, parecia um farol: relato de 15/10/2026)
        const du = mapaU[g2] - F.u0, dv = mapaV[g2] - F.v0, along = du * F.fu + dv * F.fv;
        if (along < -0.2) continue;
        const lado = -du * F.fv + dv * F.fu, ra = F.alcance * 0.55, ca = F.alcance * 0.4;
        const q = ((along - ca) / ra) ** 2 + (lado / F.largura) ** 2;
        if (q >= 1) continue;
        const perto = Math.max(0.45, 1 - Math.max(0, along) / F.alcance);
        const i = Math.floor((1 - q) * perto * 5) / 5 * F.forca;
        if (i > 0) for (let c = 0; c < 3; c++) imagem.data[k * 4 + c] = Math.min(255, imagem.data[k * 4 + c] + F.cor[c] * i);
      }
      // O destino do arraste, pintado nas próprias casas (pixel a pixel, sem polígono suavizado).
      if (alvo && casa[k] >= 0 && !eMovel[k]) { // só no chão: por cima, desbotava o próprio móvel pego
        const i = Math.floor(casa[k] / N), j = casa[k] % N;
        const pa = paAlvo;
        if (i + 0.5 > pa[0] && i + 0.5 < pa[1] && j + 0.5 > pa[2] && j + 0.5 < pa[3]) {
          const cor = alvoOcupado ? [220, 80, 60] : [255, 240, 200];
          for (let c = 0; c < 3; c++) imagem.data[k * 4 + c] = imagem.data[k * 4 + c] * 0.65 + cor[c] * 0.35;
        }
      }
      if ((grade || alvo) && casa[k] >= 0 && !eMovel[k]) {
        const direita = x + 1 < W ? casa[k + 1] : -1, baixo = y + 1 < W ? casa[k + W] : -1;
        const cima = y > 0 ? casa[k - W] : -1;
        if ((direita !== casa[k] && direita >= 0) || (baixo !== casa[k] && baixo >= 0)) for (let c = 0; c < 3; c++) imagem.data[k * 4 + c] = Math.min(255, imagem.data[k * 4 + c] * 1.35 + 18);
        else if (cima >= 0 && cima !== casa[k]) for (let c = 0; c < 3; c++) imagem.data[k * 4 + c] *= 0.7;
      }
    }
  }

  // ============================== A LUZ NA PLACA DE VÍDEO (WebGL2, 16/10/2026) ==============================
  // Pedido dele: "podemos implementar a solução WebGL agora?". O passe da luz (passeFinalCPU, logo acima) é conta pura,
  // pixel a pixel, sobre os buffers que a montagem já tem: aqui ele roda num shader, com os MESMOS números e a mesma ordem
  // (cada passo grava e arredonda como o Uint8ClampedArray da imagem). Os buffers viram texturas — só a região que mudou
  // sobe a cada quadro (UNPACK_ROW_LENGTH: sem copiar) — e o resultado volta para a mesma "imagem" (readPixels direto
  // nela), então a tela das TVs, o contorno, as faíscas e o balão continuam pintados por cima, como antes. Sem WebGL2, com
  // o shader recusado ou com o contexto perdido, volta a CPU. "?cpu" no endereço força a CPU (para comparar).
  const inicioDaGpu = performance.now();
  const GPU = (() => {
    if (new URLSearchParams(location.search).has('cpu')) return null;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = W;
    const gl = cv.getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
    if (!gl) return null;
    // A placa é de verdade? (o WebGL por software dá o nome dele aqui: SwiftShader, llvmpipe, o "Basic Render" do Windows)
    { const info = gl.getExtension('WEBGL_debug_renderer_info'), nome = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
      placaDeVerdade = !/swiftshader|llvmpipe|software|basic render/i.test(nome); }
    const MAX_B = 32, MAX_F = 8, MAX_L = 32;
    const vs = \`#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }\`;
    const fs = \`#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp isampler2D; precision highp usampler2D;
uniform sampler2D tD, tFN, tBase, tRaz, tDiaPe, tSom, tUV, tNM;
uniform usampler2D tEM, tAc, tFora;
uniform isampler2D tPeY, tChao, tCasa;
uniform int W, N, noite, pintada, fechadaDia, grade, temAlvo, alvoOcupado, nB, nF, luzDinamica;
uniform float lx, ly, forcaSombra; uniform vec4 pa;
uniform vec4 bPos[\${MAX_B}]; uniform vec3 bCor[\${MAX_B}];
uniform vec4 lPos[\${MAX_L}]; uniform vec3 lCor[\${MAX_L}]; uniform int nL;
uniform vec4 fA[\${MAX_F}]; uniform vec4 fB[\${MAX_F}]; uniform vec4 fCx[\${MAX_F}]; uniform vec3 fCor[\${MAX_F}];
out vec4 cor;
vec3 grava(vec3 v) { return roundEven(clamp(v, 0.0, 255.0)); }
float sq(float a) { return a * a; }
// A ILUMINAÇÃO DINÂMICA (01/12/2026): quanto a superfície deste pixel de móvel está virada para a lâmpada em L, pelo mapa de
// normais (x para a direita, y para cima, como o Pixel Art Lighter grava), e a máscara de luz (as frestas pegam menos). Plano
// dá 1: o móvel liso fica igual ao de sempre.
float relevo(vec3 n, float mk, float fx, float fy, vec2 L) {
  vec2 dl = vec2(L.x - fx, fy - L.y); float len = length(dl);
  vec2 dir = len > 0.5 ? dl / len : vec2(0.0);
  // O RELEVO SÓ SOMA, E TIRA POUCO (medido no vídeo de 01/12/2026): a ferramenta estima as normais pelo sombreado PINTADO no
  // sprite, e o lado escuro de cada móvel vira "de costas". Com a conta cheia (1 + 1,5·cos, até 0,2), o abajur do lado da
  // sombra pintada apagava o móvel inteiro. Agora o lado virado para a luz ganha até o dobro e o de costas perde no máximo 30%;
  // a máscara de luz (que sai baixa na madeira escura) é só um ajuste leve.
  float c = dot(n.xy, dir);
  return clamp(1.0 + (c > 0.0 ? 1.4 * c : 0.5 * c), 0.7, 2.0) * (0.9 + 0.2 * mk);
}
int casaEm(int x, int y) { return (x < 0 || y < 0 || x >= W || y >= W) ? -1 : texelFetch(tCasa, ivec2(x, y), 0).r; }
void main() {
  int x = int(gl_FragCoord.x), y = int(gl_FragCoord.y); ivec2 q = ivec2(x, y);
  float fx = float(x), fy = float(y);
  vec3 d = texelFetch(tD, q, 0).rgb;
  uint emv = texelFetch(tEM, q, 0).r; bool em = emv != 0u; uint ac = emv == 2u ? 0u : texelFetch(tAc, q, 0).r;
  int peY = texelFetch(tPeY, q, 0).r; float som = texelFetch(tSom, q, 0).r;
  int casa = texelFetch(tCasa, q, 0).r;
  bool nt = noite != 0, pin = pintada != 0;
  bool dn = luzDinamica != 0 && emv == 1u && nt;
  vec4 nmv = dn ? texelFetch(tNM, q, 0) : vec4(0.5, 0.5, 1.0, 1.0);
  vec3 nrm = normalize(nmv.rgb * 2.0 - 1.0);
  float brilho = nt && !pin ? floor(0.85 * exp(-(sq(fx - lx) + sq((fy - ly) * 1.4)) / (2.0 * 85.0 * 85.0)) * (dn ? relevo(nrm, nmv.a, fx, fy, vec2(lx, ly)) : 1.0) * 12.0) / 12.0 : 0.0;
  float pertoBase = nt && pin && em ? 0.75 * exp(-(sq(fx - lx) + sq((fy - ly) * 1.3)) / (2.0 * 60.0 * 60.0)) : 0.0;
  vec3 v = d;
  if (nt) {
    vec3 extra = vec3(0.0);
    for (int i = 0; i < nL; i++) {
      vec4 L = lPos[i]; float dx = fx - L.x, dy = (fy - L.y) * 1.4, al = L.z * 3.0;
      if (abs(dx) > al || abs(dy) > al) continue;
      float b = floor(L.w * exp(-(dx * dx + dy * dy) / (2.0 * L.z * L.z)) * (dn ? relevo(nrm, nmv.a, fx, fy, L.xy) : 1.0) * 12.0) / 12.0;
      if (b > 0.0) extra += lCor[i] * b;
    }
    vec3 quente = vec3(1.0, 0.72, 0.42) * brilho + extra;
    if (ac == 2u) {}
    else if (ac == 3u) v = v * 0.7 + vec3(120.0, 26.0, 16.0) * 0.45;
    else if (ac != 0u) v = min(vec3(255.0), v * vec3(1.05, 0.8, 0.5) + vec3(34.0, 14.0, 0.0));
    else if (em) {
      int chao = texelFetch(tChao, q, 0).r, gy = chao >= 0 ? chao / W : peY, gx = chao >= 0 ? chao - (chao / W) * W : x;
      ivec2 j = ivec2(gx, min(W - 1, gy + 3));
      vec3 raz = texelFetch(tRaz, j, 0).rgb * 255.0, dia = texelFetch(tDiaPe, j, 0).rgb * 255.0;
      vec3 perto = pertoBase * vec3(1.0, 0.7, 0.4);
      v = v * min(vec3(pin ? 1.2 : 0.9), raz / max(vec3(1.0), dia)) + v * (quente + perto);
    }
    else v = texelFetch(tFN, q, 0).rgb + texelFetch(tBase, q, 0).rgb * 255.0 * quente;
  }
  if (fechadaDia != 0) v *= 0.86;
  if (som != 0.0) v *= 1.0 - som * (1.0 - forcaSombra - (nt ? 0.12 : 0.0));
  vec3 o = grava(v);
  float a = (texelFetch(tFora, q, 0).r != 0u && !em) ? 0.0 : 255.0;
  for (int i = 0; i < nB; i++) {
    vec4 b = bPos[i]; float raio = b.z;
    if (abs(fx - b.x) > raio || abs(fy - b.y) * 1.3 > raio) continue;
    float d2 = length(vec2(fx - b.x, (fy - b.y) * 1.3));
    if (d2 < raio) { float f = floor((1.0 - d2 / raio) * 4.0) / 4.0 * b.w; o = grava(o + bCor[i] * f); }
  }
  for (int i = 0; i < nF; i++) {
    vec4 cx = fCx[i];
    if (fx < cx.x || fx > cx.z || fy < cx.y || fy > cx.w) continue;
    int g2 = em ? texelFetch(tChao, q, 0).r : casa >= 0 ? y * W + x : -1;
    if (g2 < 0) continue;
    vec2 uv = texelFetch(tUV, ivec2(g2 % W, g2 / W), 0).rg;
    vec4 A = fA[i], B = fB[i]; // A: u0 v0 fu fv; B: alcance largura forca -
    float du = uv.x - A.x, dv = uv.y - A.y, along = du * A.z + dv * A.w;
    if (along < -0.2) continue;
    float lado = -du * A.w + dv * A.z, ra = B.x * 0.55, ca = B.x * 0.4;
    float qq = sq((along - ca) / ra) + sq(lado / B.y);
    if (qq >= 1.0) continue;
    float perto = max(0.45, 1.0 - max(0.0, along) / B.x);
    float it = floor((1.0 - qq) * perto * 5.0) / 5.0 * B.z;
    if (it > 0.0) o = grava(o + fCor[i] * it);
  }
  if (temAlvo != 0 && casa >= 0 && !em) {
    float i2 = float(casa / N), j2 = float(casa - (casa / N) * N);
    if (i2 + 0.5 > pa.x && i2 + 0.5 < pa.y && j2 + 0.5 > pa.z && j2 + 0.5 < pa.w) {
      vec3 c2 = alvoOcupado != 0 ? vec3(220.0, 80.0, 60.0) : vec3(255.0, 240.0, 200.0);
      o = grava(o * 0.65 + c2 * 0.35);
    }
  }
  if ((grade != 0 || temAlvo != 0) && casa >= 0 && !em) {
    int dir = x + 1 < W ? casaEm(x + 1, y) : -1, baixo = y + 1 < W ? casaEm(x, y + 1) : -1, cima = y > 0 ? casaEm(x, y - 1) : -1;
    if ((dir != casa && dir >= 0) || (baixo != casa && baixo >= 0)) o = grava(o * 1.35 + 18.0);
    else if (cima >= 0 && cima != casa) o = grava(o * 0.7);
  }
  cor = vec4(o, a) / 255.0;
}\`;
    const sh = (tipo, src) => { const s2 = gl.createShader(tipo); gl.shaderSource(s2, src); gl.compileShader(s2); if (!gl.getShaderParameter(s2, gl.COMPILE_STATUS)) { console.warn('shader da luz:', gl.getShaderInfoLog(s2)); return null; } return s2; };
    const v1 = sh(gl.VERTEX_SHADER, vs), f1 = sh(gl.FRAGMENT_SHADER, fs);
    if (!v1 || !f1) return null;
    const pr = gl.createProgram(); gl.attachShader(pr, v1); gl.attachShader(pr, f1); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('programa da luz:', gl.getProgramInfoLog(pr)); return null; }
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const lp = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
    const U = {}; const u = (n) => (U[n] ??= gl.getUniformLocation(pr, n));
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
    // [nome, formato interno, formato, tipo]
    const FORMATOS = {
      tD: [gl.RGB32F, gl.RGB, gl.FLOAT], tFN: [gl.RGB32F, gl.RGB, gl.FLOAT], tBase: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
      tRaz: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], tDiaPe: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], tSom: [gl.R32F, gl.RED, gl.FLOAT],
      tUV: [gl.RG32F, gl.RG, gl.FLOAT], tEM: [gl.R8UI, gl.RED_INTEGER, gl.UNSIGNED_BYTE], tAc: [gl.R8UI, gl.RED_INTEGER, gl.UNSIGNED_BYTE],
      tFora: [gl.R8UI, gl.RED_INTEGER, gl.UNSIGNED_BYTE], tPeY: [gl.R16I, gl.RED_INTEGER, gl.SHORT], tChao: [gl.R32I, gl.RED_INTEGER, gl.INT],
      tCasa: [gl.R16I, gl.RED_INTEGER, gl.SHORT], tNM: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
    };
    const T = {};
    Object.entries(FORMATOS).forEach(([nome, [interno]], i) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, interno, W, W);
      for (const [k2, v2] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k2, v2);
      gl.uniform1i(u(nome), i); T[nome] = { t, i, dados: null };
    });
    const alvoT = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, alvoT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, W);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, alvoT, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
    let perdido = false;
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); perdido = true; });
    // Sobe a região r de uma textura (ou a imagem inteira), lendo direto do buffer da montagem.
    const subir = (nome, dados, r) => {
      const { t, i } = T[nome], [, formato, tipo] = FORMATOS[nome];
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      const [x0, y0, x1, y1] = r ?? [0, 0, W, W];
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, W); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
      const v = dados instanceof Uint8ClampedArray ? new Uint8Array(dados.buffer, dados.byteOffset, dados.length) : dados;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x1 - x0, y1 - y0, formato, tipo, v);
      T[nome].dados = dados;
    };
    let uv = null, sujo = true;
    const passe = (r, P) => {
      if (perdido || gl.isContextLost()) return false;
      const [x0, y0, x1, y1] = r, w = x1 - x0, h = y1 - y0;
      if (w <= 0 || h <= 0) return true;
      const tudo = w === W && h === W;
      // O que muda a cada quadro (o coelho, o móvel vivo, a cadeira, a sombra): só a região deste passe.
      subir('tD', D, r); subir('tEM', eMovel, r); if (luzDinamica()) subir('tNM', NM, r); subir('tPeY', peY, r); subir('tSom', sombraFinal, r); subir('tChao', chaoPx, r);
      // O que só muda com a cena montada de novo (ou com a janela): inteiro, quando muda ou no passe da cena.
      // (a noite, o que acende e a razão de luz só são lidos de noite: de dia, ficam para quando a noite chegar)
      if (tudo) sujo = true;
      const noiteAgora = modo === 'noite';
      if (noiteAgora && sujo) { subir('tFN', fundoNoite); subir('tAc', acesa); sujo = false; }
      if (!uv) { uv = new Float32Array(W * W * 2); for (let k = 0; k < W * W; k++) { uv[k * 2] = mapaU[k]; uv[k * 2 + 1] = mapaV[k]; } subir('tUV', uv); subir('tCasa', casa); casaSuja = false; }
      if (casaSuja) { subir('tCasa', casa); casaSuja = false; }
      const fora = modo === 'dia' ? foraDia : foraNoite;
      for (const [nome, dados] of noiteAgora ? [['tBase', baseDaLuz], ['tRaz', P.razaoPe], ['tDiaPe', diaPe], ['tFora', fora]] : [['tFora', fora]]) if (dados && ((tudo && nome !== 'tFora') || T[nome].dados !== dados)) subir(nome, dados);
      gl.uniform1i(u('W'), W); gl.uniform1i(u('N'), N);
      gl.uniform1i(u('noite'), modo === 'noite' ? 1 : 0); gl.uniform1i(u('pintada'), P.pintada ? 1 : 0); gl.uniform1i(u('luzDinamica'), luzDinamica() ? 1 : 0);
      gl.uniform1i(u('fechadaDia'), fechada && modo === 'dia' ? 1 : 0); gl.uniform1i(u('grade'), grade ? 1 : 0);
      gl.uniform1i(u('temAlvo'), alvo && P.paAlvo ? 1 : 0); gl.uniform1i(u('alvoOcupado'), P.alvoOcupado ? 1 : 0);
      gl.uniform4fv(u('pa'), P.paAlvo ?? [0, 0, 0, 0]);
      gl.uniform1f(u('lx'), P.lx); gl.uniform1f(u('ly'), P.ly); gl.uniform1f(u('forcaSombra'), forcaDaSombra);
      const bs = P.brilhos.slice(0, MAX_B), fs2 = P.focos.slice(0, MAX_F);
      gl.uniform1i(u('nB'), bs.length); gl.uniform1i(u('nF'), fs2.length);
      const ls = (P.lampadas ?? []).slice(0, MAX_L);
      gl.uniform1i(u('nL'), ls.length);
      if (ls.length) { gl.uniform4fv(u('lPos[0]'), ls.flatMap((L) => [L[0], L[1], L[2], L[3]])); gl.uniform3fv(u('lCor[0]'), ls.flatMap((L) => L[4])); }
      if (bs.length) {
        gl.uniform4fv(u('bPos[0]'), bs.flatMap((b) => [b[0], b[1], b[3] ?? 34, b[4] ?? 0.32]));
        gl.uniform3fv(u('bCor[0]'), bs.flatMap((b) => b[2]));
      }
      if (fs2.length) {
        gl.uniform4fv(u('fA[0]'), fs2.flatMap((F) => [F.u0, F.v0, F.fu, F.fv]));
        gl.uniform4fv(u('fB[0]'), fs2.flatMap((F) => [F.alcance, F.largura, F.forca, 0]));
        gl.uniform4fv(u('fCx[0]'), fs2.flatMap((F) => F.caixa));
        gl.uniform3fv(u('fCor[0]'), fs2.flatMap((F) => F.cor));
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, W, W); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, w, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // de volta para a imagem, na mesma região (a linha 0 da textura é a linha 0 da imagem)
      gl.pixelStorei(gl.PACK_ROW_LENGTH, W); gl.pixelStorei(gl.PACK_SKIP_PIXELS, x0); gl.pixelStorei(gl.PACK_SKIP_ROWS, y0);
      gl.readPixels(x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(imagem.data.buffer));
      return !gl.isContextLost();
    };
    return { passe };
  })();
  const TEMPO_DA_GPU = performance.now() - inicioDaGpu; // criar o contexto e compilar o shader, ao abrir a página
  window.gpuDoTeste = () => (GPU ? 'webgl2 (abriu em ' + TEMPO_DA_GPU.toFixed(1) + ' ms)' : 'cpu');
  // Para o teste: o passe da imagem inteira nos dois caminhos, e quantos pixels diferem (e por quanto).
  window.compararGpuDoTeste = () => {
    if (!GPU) return null;
    const r = [0, 0, W, W], P = parametrosDaLuz(), antes = new Uint8ClampedArray(imagem.data);
    passeFinalCPU(r, P); const cpu = new Uint8ClampedArray(imagem.data);
    GPU.passe(r, P); const gpu = imagem.data;
    let n = 0, max = 0; for (let i = 0; i < cpu.length; i++) { const d2 = Math.abs(cpu[i] - gpu[i]); if (d2) { n++; max = Math.max(max, d2); } }
    imagem.data.set(antes);
    return { canais: cpu.length, diferentes: n, maior: max };
  };
  // Pinta o conteúdo da tela por cima da imagem (dentro da região r), só onde o pixel ainda é da mesa.
  let gifAgora = 0;
  // A figura de um canal (para o "…" da TV): a tela dele, parada, num retângulo 16:9.
  function figuraDoCanal(canal) {
    const c = document.createElement('canvas'); c.width = 48; c.height = 27; c.style.imageRendering = 'pixelated'; c.style.width = '48px';
    const g2 = c.getContext('2d'), d = g2.createImageData(48, 27), guarda = gifAgora; gifAgora = 0;
    for (let y = 0; y < 27; y++) for (let x = 0; x < 48; x++) { const cor = corDaTela((x + 0.5) / 48, (y + 0.5) / 27, 0, canal) ?? [0, 0, 0], i = (y * 48 + x) * 4; d.data[i] = cor[0]; d.data[i + 1] = cor[1]; d.data[i + 2] = cor[2]; d.data[i + 3] = 255; }
    gifAgora = guarda; g2.putImageData(d, 0, 0);
    return c;
  }
  function pintarTela(r) {
    const q = liga('telas') ? Math.floor(performance.now() / 250) : 0; // paradas: o primeiro quadro, aceso
    // o GIF anda pelo relógio, com a duração de cada quadro (com "Telas animadas" desligado, o primeiro)
    gifAgora = 0;
    const G = GIF_DA_COMUNIDADE;
    if (G && liga('telas') && G.quadros.length > 1) { let tg = performance.now() % G.total; while (gifAgora < G.quadros.length - 1 && tg >= G.quadros[gifAgora].ms) tg -= G.quadros[gifAgora++].ms; }
    for (const { id, pts } of telasAgora) for (const [x, y, s2, t2] of pts) {
      if (x < r[0] || y < r[1] || x >= r[2] || y >= r[3]) continue;
      const k = y * W + x;
      // (o que está em cima do móvel, como o videogame no rack, é da peça dele, mas fica NA FRENTE da tela: relato de
      // 15/10/2026, "a TV está tampando o videogame")
      if (dono[k] !== id || donoObj[k]) continue;
      const tipo = tipoDaTela(id);
      const cor = corDaTela(s2, t2, q, tipo);
      if (!cor) continue;
      // de dia, a tela é um pouco mais apagada que de noite (o sol na sala)
      const f = modo === 'noite' ? 1 : 0.92;
      for (let c = 0; c < 3; c++) imagem.data[k * 4 + c] = cor[c] * f;
    }
  }
  // Os tempos do desenho (para o teste de desempenho): a cena montada de novo, e o quadro inteiro.
  let caixaGatoAntes = null; // a caixa do gatinho no quadro de antes (ver desenhar)
  let realce = null; // o que tem função sob o ponteiro: { chave, caixa } (ver realcar)
  let selecao = null; // o que está escolhido no Editar: { chave, caixa, cena } (ver selecionar)
  const TEMPOS = { cena: 0, nCena: 0, quadro: 0, nQuadro: 0, passe: 0, nPasse: 0 };
  window.temposDoTeste = () => ({ ...TEMPOS });
  function desenhar() {
    // A CENA muda? Refaz a fotografia (e a tela inteira).
    const assin = JSON.stringify([modo, luzPintada, vista, aberta, fechada, faseDasPessoas, Object.keys(ARR).map((k) => (viva && viva.id === k ? 'vivo' : ARR[k])), grade, viva ? null : alvo, viva ? null : pegado, portas, CORES, EM_CIMA, PESSOAS, AO_VIVO, versaoDaImagem, viva?.id ?? null]);
    const tq0 = performance.now();
    if (assin !== assinaturaCena) { const tc = performance.now(); montarCena(); TEMPOS.cena += performance.now() - tc; TEMPOS.nCena++; assinaturaCena = assin; assinaturaQuadro = ''; regiaoAnterior = [0, 0, W, W]; }
    // O COELHO deste quadro (enche quadroBuf e a caixa dele). Se nada mudou nele, o quadro não é desenhado.
    pecaDoCoelho();
    if (CENA === 'salao') posicionarRecado();
    const caixaC = ultimaCaixa ? unir([ultimaCaixa[0], ultimaCaixa[1] - 18, ultimaCaixa[2], ultimaCaixa[3]], caixaDosBaloesDoCoelho()) : null; // com o balão (e os do carinho)
    const vc = VISTAS_CADEIRA ? VISTAS_CADEIRA[indiceDaVista()] : null, [cgx, cgy] = ponto(cadeira.u, cadeira.v);
    const cx0 = vc ? Math.round(cgx - vc.meioDaBase[0]) : 0, cy0 = vc ? Math.round(cgy - vc.meioDaBase[1]) : 0;
    const caixaCadeira = vc ? [cx0 + vc.caixa[0] - 18, cy0 + vc.caixa[1], cx0 + vc.caixa[2] + 18, cy0 + vc.caixa[3] + 8] : null;
    // o gatinho deste quadro (e a caixa dele, para limpar o quadro de antes)
    const qg = temPet() && gato.posto ? quadroDoGato() : null;
    // (X0, Y0: o canto do quadro dele na cena, descontado o deslocamento do quadro da animação, q.ox/q.oy; o balão entra na
    // chave, e a caixa sobe 22 px por causa dele)
    const gatoAgora = qg ? (() => { const [gx, gy] = ponto(gato.u, gato.v), [px0, py0] = PE_DO_GATO[gato.dir] ?? PE_DO_GATO.sudeste ?? [24, 44], sb = Math.round(gato.sobe), q = qg[0], bal = balaoAgoraDoGato(); return { q, chave: qg[1] + (bal ? '|' + bal.nome + bal.dy : ''), balao: bal, gx, gy, sb, X0: Math.round(gx - px0 - q.ox), Y0: Math.round(gy - py0 - 1 - sb - q.oy) }; })() : null;
    const caixaGato = gatoAgora ? [gatoAgora.X0 - 15, gatoAgora.Y0 - 22, gatoAgora.X0 + gatoAgora.q.w + 15, gatoAgora.Y0 + gatoAgora.q.h + 4] : null;
    const telaMexe = liga('telas') && telasAgora.some((t) => tipoDaTela(t.id) !== 'desligada');
    // O MÓVEL VIVO (arrastado ou deslizando): a peça dele onde ele está agora.
    const iv = viva ? itemDe(viva.id) : null, cxv = iv ? caixaDaPeca(iv.p) : null, contorno = [], desenhados = [];
    const caixaViva = iv ? (() => { const pe = iv.pe, cantos = [ponto(pe[0], pe[2]), ponto(pe[1], pe[2]), ponto(pe[0], pe[3]), ponto(pe[1], pe[3])];
      // EM PIXELS INTEIROS (desempenho, 15/10/2026): com os cantos do pé fracionados, o índice de cada pixel saía
      // fracionado, e o laço da sombra de contato caía no caminho lento do JavaScript (~40% do quadro do arraste) e nem
      // desenhava a sombra.
      const c = unir([cxv[0] + iv.dx - 2, cxv[1] + iv.dy - 2, cxv[2] + iv.dx + 2, cxv[3] + iv.dy + 2], [Math.min(...cantos.map((q) => q[0])) - 6, Math.min(...cantos.map((q) => q[1])) - 4, Math.max(...cantos.map((q) => q[0])) + 6, Math.max(...cantos.map((q) => q[1])) + 4]);
      return [Math.floor(c[0]), Math.floor(c[1]), Math.ceil(c[2]), Math.ceil(c[3])]; })() : null;
    const sig = JSON.stringify([ultimaCaixa, rotuloDoQuadro, coelhoChave, gatoAgora ? [gatoAgora.chave, gatoAgora.X0, gatoAgora.Y0] : 0, vc ? [cx0, cy0, indiceDaVista()] : 0, telaMexe ? Math.floor(performance.now() / (GIF_DA_COMUNIDADE && canalDaTvAgora() === 'comunidade' && !telasDesligadas.has('tv') ? 100 : 250)) : 0, conteudoAgora(), iv ? [iv.dx, iv.dy, alvo] : 0, particulas.length ? performance.now() : 0, notas.length ? Math.floor(performance.now() / 100) : 0, paredePega?.vivo ? JSON.stringify(paredePega.vivo) : 0, objPego?.vivo ? [Math.round(objPego.vivo.x), Math.round(objPego.vivo.y), objPego.vivo.lado] : 0, realce?.chave ?? 0, EDITANDO && selecao ? selecao.chave : 0, versaoDoCoelho, VENTS.length ? tempoDoVentiladorAgora().join(',') : 0]);
    const mexeu = sig !== assinaturaQuadro;
    const caixaVent = mexeu ? aplicarVentiladores() : null; // o quadro do ventilador, na fotografia
    if (!mexeu && regiaoAnterior && regiaoAnterior[2] - regiaoAnterior[0] < W) { escreverLegenda(); return; }
    if (selecao && !EDITANDO) selecao = null;
    // Só limpa a região de antes quando vai redesenhar: limpando e saindo, o coelho e a cadeira sumiam do mapa de quem é
    // cada pixel, e o clique na cadeira parada não a achava.
    if (caixaVent) restaurar(caixaVent);
    if (regiaoAnterior) restaurar(regiaoAnterior);
    assinaturaQuadro = sig;
    if (caixaC) restaurar(caixaC);
    if (caixaCadeira) restaurar(caixaCadeira);
    if (caixaGato) restaurar(caixaGato);
    if (caixaGatoAntes && caixaGatoAntes !== caixaGato) restaurar(caixaGatoAntes);
    caixaGatoAntes = caixaGato;
    if (caixaViva) restaurar(caixaViva);
    if (iv) {
      const [u0, u1, v0, v1] = iv.pe, mm = 0.14;
      // a sombra de contato no chão, e então a peça, por profundidade (o meio do pé dela)
      if (!iv.deitado) for (let y = Math.max(0, caixaViva[1]); y < Math.min(W, caixaViva[3]); y++) for (let x = Math.max(0, caixaViva[0]); x < Math.min(W, caixaViva[2]); x++) {
        const k = y * W + x; if (casa[k] < 0 || eMovel[k]) continue;
        const u = mapaU[k], v = mapaV[k];
        if (u < u0 - mm || u > u1 + mm || v < v0 - mm || v > v1 + mm) continue;
        const f = u > u0 && u < u1 && v > v0 && v < v1 ? 0.74 : 0.86; for (let c = 0; c < 3; c++) D[k * 3 + c] *= f;
      }
      const [, gy] = ponto((u0 + u1) / 2, (v0 + v1) / 2), chave = iv.deitado ? -1 : gy + 6;
      for (let y = cxv[1]; y < cxv[3]; y++) for (let x = cxv[0]; x < cxv[2]; x++) {
        const s4 = (y * W + x) * 4; if (!iv.p.movel[s4 + 3]) continue;
        const X = x + iv.dx, Y = y + iv.dy; if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
        const d = Y * W + X;
        if (iv.deitado ? eMovel[d] : eMovel[d] && chaveDoPixel[d] > chave) continue;
        for (let c = 0; c < 3; c++) D[d * 3 + c] = iv.p.movel[s4 + c] * iv.fator;
        VISTO[d] = 1; desenhados.push(d);
        NM.set(PLANO_NM, d * 4);
        eMovel[d] = 1; dono[d] = viva.id; donoObj[d] = iv.p.objPx ? iv.p.objPx[y * W + x] : ''; chaveDoPixel[d] = chave; peY[d] = Math.round(gy); chaoPx[d] = -1; tipoPx[d] = 0;
      }
      // O CONTORNO BRANCO do móvel pego: em volta do que APARECE dele, e nunca por cima do que está na frente (relato de
      // 15/10/2026: o contorno da poltrona atravessava a planta à frente dela).
      if (viva.modo === 'arrasto') for (let Y = cxv[1] + iv.dy - 1; Y <= cxv[3] + iv.dy; Y++) for (let X = cxv[0] + iv.dx - 1; X <= cxv[2] + iv.dx; X++) {
        if (X < 1 || Y < 1 || X >= W - 1 || Y >= W - 1) continue;
        const k = Y * W + X;
        if (VISTO[k] || !(VISTO[k - 1] || VISTO[k + 1] || VISTO[k - W] || VISTO[k + W])) continue;
        if (eMovel[k] && (iv.deitado || chaveDoPixel[k] > chave)) continue;
        contorno.push(k);
      }
      for (const d of desenhados) VISTO[d] = 0;
    }
    // A CADEIRA: a sombra de contato embaixo das rodinhas, e então ela, por profundidade (o pé dela no chão).
    if (vc) {
      for (let yy = -7; yy <= 7; yy++) for (let xx = -17; xx <= 17; xx++) {
        const dd = (xx / 17) ** 2 + (yy / 7) ** 2, X = Math.round(cgx + xx), Y = Math.round(cgy + yy);
        if (dd >= 1 || X < 0 || Y < 0 || X >= W || Y >= W) continue;
        const k = Y * W + X;
        if (casa[k] < 0 || eMovel[k]) continue; // só no chão (sobre a mesa, ela a escurecia como se fosse vidro)
        const f = 0.7 + 0.3 * dd; for (let c = 0; c < 3; c++) D[k * 3 + c] *= f;
      }
      const chave = cgy + 4, fator = Math.min(1.2, Math.max(0.8, luz(cgx, cgy) / luz(...ponto(N / 2, N / 2))));
      for (let y = 0; y < vc.caixa[3]; y++) for (let x = vc.caixa[0]; x < vc.caixa[2]; x++) {
        const s4 = (y * W + x) * 4;
        if (!vc.movel[s4 + 3]) continue;
        const X = cx0 + x, Y = cy0 + y;
        if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
        const d = Y * W + X;
        if (eMovel[d] && chaveDoPixel[d] > chave) continue; // um móvel na frente dela
        for (let c = 0; c < 3; c++) D[d * 3 + c] = vc.movel[s4 + c] * fator;
        eMovel[d] = 2; dono[d] = 'cadeira'; chaveDoPixel[d] = chave; peY[d] = Math.round(cgy); chaoPx[d] = -1; tipoPx[d] = 0;
      }
    }
    // O GATINHO DA JANELA, como a cadeira: uma sombrinha no chão e ele, por profundidade (o pé dele).
    if (gatoAgora) {
      const { q, X0, Y0, gx, gy, sb } = gatoAgora, chave = chaveDoGato(gy); gatoAgora.chaveDeDesenho = chave; const fator = Math.min(1.2, Math.max(0.8, luz(gx, gy) / luz(...ponto(N / 2, N / 2))));
      if (!sb) for (let yy = -3; yy <= 3; yy++) for (let xx = -14; xx <= 14; xx++) {
        const dd = (xx / 14) ** 2 + (yy / 3.5) ** 2, X = Math.round(gx + xx), Y = Math.round(gy + yy);
        if (dd >= 1 || X < 0 || Y < 0 || X >= W || Y >= W) continue;
        const k = Y * W + X;
        if (casa[k] < 0 || eMovel[k]) continue;
        const f = 0.78 + 0.22 * dd; for (let c = 0; c < 3; c++) D[k * 3 + c] *= f;
      }
      for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
        const s4 = (y * q.w + x) * 4;
        if (q.px[s4 + 3] < 128) continue;
        const X = X0 + x, Y = Y0 + y;
        if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
        const d = Y * W + X;
        if (eMovel[d] && chaveDoPixel[d] > chave) continue;
        for (let c = 0; c < 3; c++) D[d * 3 + c] = q.px[s4 + c] * fator;
        eMovel[d] = 2; dono[d] = 'gato'; chaveDoPixel[d] = chave; peY[d] = Math.round(gy); chaoPx[d] = -1; tipoPx[d] = 0;
      }
    }
    // O coelho, por profundidade: o pixel dele aparece onde está mais à frente que o móvel ali.
    if (ultimaCaixa) {
      const [a0, b0, a1, b1] = ultimaCaixa;
      for (let y = Math.max(0, b0); y < Math.min(W, b1); y++) for (let x = Math.max(0, a0); x < Math.min(W, a1); x++) {
        const d = y * W + x, q = d * 4;
        if (!quadroBuf[q + 3]) continue;
        // AS PERNAS À FRENTE valem só sobre o assento e o tampo dos braços (onde ele apoia), nunca sobre o encosto nem a
        // face dos braços (relatos de 14/10/2026: o coelho "por cima do apoio", e o rabo por cima do encosto).
        const tipo = tipoPx[d], doMovel = coelhoSobre && dono[d].startsWith(coelhoSobre);
        const tampoDoBraco = tipo === 3 && alturaPx[d] >= BRACO_POLTRONA - 1;
        const pernas = doMovel && (tipo === 2 || (tipo === 3 && !tampoDoBraco)) ? 0 : Math.max(0, y - coelhoLinha) * 1.5;
        // O TAMPO DO ASSENTO nunca cobre quem está sentado nele: no pufe, de costas, o tampo da frente cortava o quadril.
        const noTampo = doMovel && tipo === 1 && alturaPx[d] >= (ASSENTO[coelhoSobre] ?? 99) - 1;
        if (dono[d] === 'cadeira' && coelhoSobre === 'cadeira') { if (cadeiraDeCostas()) continue; }
        // A POLTRONA DE COSTAS para quem olha (relato dele, 16/10/2026: "de costas o coelho atravessa o sofá"): o encosto
        // está sempre na frente de quem senta nela. Só pela profundidade, a folga das pernas do sentado (10 px) passava o
        // coelho à frente do encosto, que fica uns 5 a 8 px mais perto.
        else if (doMovel && coelhoAtras && tipo === 2) continue;
        else if (coelhoAtrasDaMesa && dono[d] === 'mesa') continue;
        else if (eMovel[d] && !noTampo && chaveDoPixel[d] > coelhoChave + pernas) continue; // o móvel está na frente
        for (let c = 0; c < 3; c++) D[d * 3 + c] = quadroBuf[q + c];
        // (eMovel 2: o coelho por cima de uma luz da cena, como a cúpula do abajur, apaga a luz ali; na noite, a cúpula
        // acesa pintava a orelha dele de laranja quando ele sentava na beirada da cama, na frente do abajur)
        eMovel[d] = 2; peY[d] = peBuf[x] >= 0 ? peBuf[x] : coelhoPe[1]; dono[d] = 'coelho'; chaoPx[d] = -1;
      }
    }
    calcularSombra();
    let caixaFaiscas = null;
    { const t = performance.now(); for (const n of notas) { const [x, y] = ondeEstaANota(n, t); caixaFaiscas = unir(caixaFaiscas, [x - 3, y - 11, x + 10, y + 3]); } }
    for (const q of particulas) { const t = Math.max(0, (performance.now() - q.t0) / 1000), x = q.x + q.vx * t, y = q.y + q.vy * t + 20 * t * t; caixaFaiscas = unir(caixaFaiscas, [x - 3, y - 3, x + 4, y + 4]); }
    if (particulas.length && !caixaFaiscas) caixaFaiscas = null;
    // O DESTINO DO ARRASTE (as casas clareadas embaixo do móvel pego) também é pintado aqui: sem a caixa dele na região,
    // o destino que andou deixava pedaços clareados para trás (relato de 15/10/2026, "artefatos estranhos na grade").
    let caixaDoAlvo = null;
    if (alvo && pegado && ARR[pegado]) {
      const pa = peDe(pegado, alvo), cs = [[pa[0], pa[2]], [pa[1], pa[2]], [pa[1], pa[3]], [pa[0], pa[3]]].map(([u, v]) => ponto(Math.max(0, Math.min(N, u)), Math.max(0, Math.min(N, v))));
      caixaDoAlvo = [Math.floor(Math.min(...cs.map((c) => c[0]))) - 2, Math.floor(Math.min(...cs.map((c) => c[1]))) - 2, Math.ceil(Math.max(...cs.map((c) => c[0]))) + 2, Math.ceil(Math.max(...cs.map((c) => c[1]))) + 2];
    }
    // o objeto de parede vivo: os pixels dele levados para onde está agora
    let paredeViva = null;
    if (paredePega?.vivo && TEXTURAS_PAREDE[paredePega.id]) {
      const id = paredePega.id, T2 = texturaNaParede(id, paredePega.vivo.parede), mp = mapaDaParede(paredePega.vivo, id), cx = caixaDoItemDaParede(id), px = [];
      let bx0 = W, by0 = W, bx1 = 0, by1 = 0;
      const pd = noiteDoDia(T2), tex = modo === 'noite' && !pd ? T2.noite : T2.dia, f = modo === 'noite' && pd ? 0.4 : 1;
      for (let y = cx[1]; y < cx[3]; y++) for (let x = cx[0]; x < cx[2]; x++) {
        const k4 = (y * W + x) * 4; if (T2.dia[k4 + 3] < 128) continue;
        const d = mp(x, y); if (d < 0) continue;
        px.push([d, tex[k4] * f, tex[k4 + 1] * f, tex[k4 + 2] * f]);
        const X = d % W, Y = (d / W) | 0; bx0 = Math.min(bx0, X); bx1 = Math.max(bx1, X); by0 = Math.min(by0, Y); by1 = Math.max(by1, Y);
      }
      if (px.length) paredeViva = { px, caixa: [bx0 - 2, by0 - 2, bx1 + 3, by1 + 3] };
    }
    // o objeto vivo (pego e sendo arrastado): onde ele está agora
    let caixaObjVivo = paredeViva?.caixa ?? null, objVivo = null;
    if (objPego?.vivo && OBJ_VISTAS[objPego.o.tipo]) {
      const vis = OBJ_VISTAS[objPego.o.tipo][objPego.vivo.lado], ox = Math.round(objPego.vivo.x - vis.meioDaBase[0]), oy = Math.round(objPego.vivo.y - vis.meioDaBase[1]);
      objVivo = { vis, ox, oy }; caixaObjVivo = unir(caixaObjVivo, [vis.caixa[0] + ox - 2, vis.caixa[1] + oy - 2, vis.caixa[2] + ox + 2, vis.caixa[3] + oy + 2]);
    }
    // A ESCOLHIDA (no Editar): a caixa dela é medida de novo quando a cena muda (girou, mudou de lugar, trocou de tipo);
    // enquanto algo está na mão, ela some (o pego já tem o contorno dele).
    const ocupado = arrastando || !!viva || !!paredePega?.mexeu || !!janelaPega?.mexeu || !!objPego?.mexeu;
    const sel = selecao && EDITANDO && !ocupado ? selecao : null;
    if (sel && sel.cena !== assinaturaCena) { sel.caixa = caixaDaChave(sel.chave); sel.cena = assinaturaCena; if (!sel.caixa) { selecao = null; montarBarrinha(); } }
    const caixaDaLanterna = modo === 'noite' ? focoDaLanterna()?.caixa ?? null : null;
    // (a luz da lanterna anda com ele: a caixa de agora e a do quadro de antes, para não deixar luz para trás)
    const luzDaLanterna = unir(caixaDaLanterna, caixaDaLanternaAntes); caixaDaLanternaAntes = caixaDaLanterna;
    const agora = unir(unir(unir(unir(unir(unir(unir(unir(unir(unir(unir(sel?.caixa ?? null, realce?.caixa ?? null), caixaC), luzDaLanterna), caixaDaSombra), caixaCadeira), caixaGato), telaMexe ? caixaDaTela : null), caixaViva), caixaDoAlvo), unir(caixaObjVivo, caixaVent)), caixaFaiscas ?? (regiaoDasFaiscas ? regiaoDasFaiscas : null));
    regiaoDasFaiscas = caixaFaiscas;
    const r = prender(unir(agora, regiaoAnterior) ?? [0, 0, W, W]);
    passeFinal(r);
    pintarTela(r);
    // o contorno branco do móvel pego e as faíscas: por cima de tudo, sem a luz da noite
    if (paredeViva) {
      const meu = new Set();
      for (const [d, r2, g2, b2] of paredeViva.px) { imagem.data[d * 4] = r2; imagem.data[d * 4 + 1] = g2; imagem.data[d * 4 + 2] = b2; meu.add(d); }
      for (const d of meu) for (const n of [d - 1, d + 1, d - W, d + W]) if (n >= 0 && n < W * W && !meu.has(n)) contorno.push(n);
    }
    if (objVivo) {
      // por cima de tudo (está na mão), com a luz do lugar só de leve, e o contorno branco em volta
      const { vis, ox, oy } = objVivo, [c0, r0, c1, r1] = vis.caixa, meu = new Set(), f = modo === 'noite' ? 0.62 : 1;
      for (let y = r0; y < r1; y++) for (let x = c0; x < c1; x++) {
        const s4 = (y * W + x) * 4; if (vis.movel[s4 + 3] < 128) continue;
        const X = x + ox, Y = y + oy; if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
        const d = Y * W + X; meu.add(d);
        for (let c = 0; c < 3; c++) imagem.data[d * 4 + c] = vis.movel[s4 + c] * f;
      }
      for (const d of meu) for (const n of [d - 1, d + 1, d - W, d + W]) if (n >= 0 && n < W * W && !meu.has(n)) contorno.push(n);
    }
    // o contorno de quem tem função, sob o ponteiro: em volta do que aparece dele, e nunca por cima do que está na frente
    for (const rc of [realce, selecao && sel && sel.caixa ? sel : null]) {
      if (!rc) continue;
      const [x0, y0, x1, y1] = rc.caixa, ch = rc.chave;
      for (let y = Math.max(1, y0); y < Math.min(W - 1, y1); y++) for (let x = Math.max(1, x0); x < Math.min(W - 1, x1); x++) {
        const k = y * W + x; if (doRealce(k, ch)) continue;
        const n = [k - 1, k + 1, k - W, k + W].find((q) => doRealce(q, ch)); if (n === undefined) continue;
        if (eMovel[k] && (ch[0] !== 'm' || chaveDoPixel[k] > chaveDoPixel[n])) continue;
        contorno.push(k);
      }
    }
    for (const k of contorno) if (k >= 0 && k < W * W) { imagem.data[k * 4] = 255; imagem.data[k * 4 + 1] = 250; imagem.data[k * 4 + 2] = 240; imagem.data[k * 4 + 3] = 255; }
    const agoraF = performance.now();
    for (const q of particulas) {
      const t = (agoraF - q.t0) / 1000; if (t < 0) continue;
      const vida = Math.min(1, (t * 1000) / q.vida), a = vida < 0.15 ? vida / 0.15 : vida < 0.6 ? 1 : 1 - (vida - 0.6) / 0.4;
      const x = Math.round(q.x + q.vx * t), y = Math.round(q.y + q.vy * t + 20 * t * t);
      for (const [ox, oy] of q.grande ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) {
        const X = x + ox, Y = y + oy; if (X < r[0] || Y < r[1] || X >= r[2] || Y >= r[3]) continue;
        const k = (Y * W + X) * 4, cor = ox || oy ? [255, 226, 170] : [255, 252, 240];
        for (let c = 0; c < 3; c++) imagem.data[k + c] = imagem.data[k + c] * (1 - a) + cor[c] * a;
      }
    }
    for (const n of notas) {
      const [x, y] = ondeEstaANota(n, agoraF), vida = (agoraF - n.t0) / n.vida, a = vida < 0.15 ? vida / 0.15 : vida > 0.7 ? Math.max(0, 1 - (vida - 0.7) / 0.3) : 1;
      const forma = n.dupla ? NOTA_DUPLA : NOTA, cheio = (i, j) => forma[j]?.[i] === '#';
      // o contorno escuro (a nota se lê sobre o tijolo) e, por cima, a nota
      for (let j = -1; j <= forma.length; j++) for (let i = -1; i <= 6; i++) {
        const dentro = cheio(i, j), borda = !dentro && (cheio(i - 1, j) || cheio(i + 1, j) || cheio(i, j - 1) || cheio(i, j + 1));
        if (!dentro && !borda) continue;
        const X = x + i, Y = y - forma.length + j; if (X < r[0] || Y < r[1] || X >= r[2] || Y >= r[3]) continue;
        const k = (Y * W + X) * 4, cor = dentro ? n.cor : [44, 26, 22], f = dentro ? a : a * 0.75;
        for (let c = 0; c < 3; c++) imagem.data[k + c] = imagem.data[k + c] * (1 - f) + cor[c] * f;
      }
    }
    if (falando) balao(imagem.data); // falando de pé ou sentado
    if (gatoAgora?.balao) pintarBalaoDoGato(imagem.data, gatoAgora, r); // o balão do gato (zzz, coração, susto…)
    pintarBaloesDoCoelho(imagem.data, r); // os do coelho (os corações do carinho, zzz, …)
    g.putImageData(imagem, 0, 0, r[0], r[1], r[2] - r[0], r[3] - r[1]);
    regiaoAnterior = agora;
    posicionarBarrinha(sel);
    TEMPOS.quadro += performance.now() - tq0; TEMPOS.nQuadro++;
    escreverLegenda();
  }
  function escreverLegenda() {
    const pf = lista.find((i) => i.p.id === 'pufe');
    document.getElementById('legenda').textContent = (ARR.poltrona ? 'Poltrona olhando para ' + ORIENTA[ARR.poltrona.lado] + '. ' : '') + 'Escolhido: ' + NOMES[selecionado] + '. ' + (variante ? 'Pufe: versão "' + variante.id.replace('pufe-', '') + '"' + (modo === 'dia' && pf ? ', luz do lugar ×' + pf.fator.toFixed(2) : '') + '. ' : '') + ' Coelho: ' + (coelho.caminho.length ? 'andando' : falando && !coelho.destino ? 'falando' : coelho.pose) + ', olhando para ' + coelho.dir + (coelho.destino ? ' (' + coelho.destino + ')' : '') + '. Desenho do quadro: ' + Math.round(tempoDeDesenho) + ' ms.';
  }

  // Arrastar: o centro do pufe salta de cruzamento em cruzamento da grade, e só para onde cabe. A grade aparece
  // enquanto se arrasta.
  const casaDoPonteiro = (e) => {
    const r = tela.getBoundingClientRect();
    const [u, v] = uvDe((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * W / r.height);
    return [Math.round(u), Math.round(v)];
  };
  const pixelDo = (e) => { const r = tela.getBoundingClientRect(); return Math.floor((e.clientY - r.top) * W / r.height) * W + Math.floor((e.clientX - r.left) * W / r.width); };
  const bc = document.getElementById('cortina');
  const trocarCortina = () => { fechada = !fechada; bc.setAttribute('aria-pressed', String(fechada)); bc.textContent = 'Cortina: ' + (fechada ? 'fechada' : 'aberta'); if (!soVer) enviar(); montarBarrinha(); desenhar(); };
  bc.onclick = trocarCortina;
  // Na janela, o clique é da cortina, e a mão aparece; no resto, arrasta o pufe.
  const bj = document.getElementById('janela');
  const trocarJanela = () => { aberta = !aberta; bj.setAttribute('aria-pressed', String(aberta)); bj.textContent = 'Janela: ' + (aberta ? 'aberta' : 'fechada'); if (!soVer) enviar(); montarBarrinha(); desenhar(); };
  bj.onclick = trocarJanela;
  // No vidro, abre e fecha a janela; no resto da janela (as cortinas), abre e fecha as cortinas. Com as cortinas
  // fechadas, o clique é sempre delas.
  // A JANELA SE ARRASTA pelas duas paredes (pedido dele, 15/10/2026): pega-se nela e ela anda de meia em meia casa,
  // passando de uma parede para a outra pelo canto. Clicar sem arrastar faz o de antes. O tipo troca no botão.
  const btj = document.getElementById('tipo-janela');
  const botoesDaJanela = () => {
    const T = TIPOS_JANELA[JAN.tipo];
    btj.textContent = 'Tipo de janela: ' + T.nome;
    bj.disabled = !T.abre; bc.disabled = !T.cortina;
    bj.setAttribute('aria-pressed', String(aberta)); bj.textContent = 'Janela: ' + (aberta ? 'aberta' : 'fechada');
    bc.setAttribute('aria-pressed', String(fechada)); bc.textContent = 'Cortina: ' + (fechada ? 'fechada' : 'aberta');
  };
  const prenderJanela = (J) => { const [a, b] = limitesDe(J.tipo, J); return { ...J, v: Math.max(a, Math.min(b, J.v)) }; };
  const mudarJanela = (J, rapido) => { JAN = prenderJanela(J); aplicarJanela(rapido); assinaturaCena = ''; botoesDaJanela(); if (!rapido) { guardarJanela(); decidir(); } desenhar(); };
  btj.onclick = () => mudarJanela({ ...JAN, tipo: ORDEM_JANELAS[(ORDEM_JANELAS.indexOf(JAN.tipo) + 1) % ORDEM_JANELAS.length] });
  botoesDaJanela();
  window.janelaDoTeste = () => JAN; // para o teste
  window.moverJanelaDoTeste = (J) => mudarJanela({ ...JAN, ...J }); // para o teste (o gatinho anda com a janela)
  // um pixel do vidro e um da cortina (o resto da janela), livres de móvel: para o teste clicar
  window.pixelDaJanelaDoTeste = () => { const r = { vidro: null, cortina: null }; for (let k = 0; k < W * W; k++) { if (!naJanela[k] || dono[k]) continue; const q = vidro[k * 4 + 3] > 127 || noCaixilho[k] ? 'vidro' : 'cortina'; r[q] ??= []; r[q].push(k); } for (const q in r) if (r[q]) { const ks = r[q]; const k = ks[ks.length >> 1]; r[q] = [k % W, (k / W) | 0]; } return r; };
  // Em que parede o ponteiro está, e em que casa dela (v, contada do canto do fundo).
  const naParedeDo = (e) => {
    const r = tela.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width;
    // o TRECHO de parede que está naquela coluna (no L, a face do pilar que olha para a esquerda fica na metade esquerda
    // da tela, e é uma parede "da direita": ver PLANTAS)
    for (const parede of ['direita', 'esquerda']) for (const t of planta().paredes[parede]) {
      const a = ((parede === 'direita' ? px : W - 1 - px) - W / 2) / KX + t[2];
      if (a >= t[0] - 0.01 && a <= t[1] + 0.01) return { parede, v: a };
    }
    const parede = px < W / 2 ? 'esquerda' : 'direita', x = parede === 'direita' ? px : W - 1 - px;
    return { parede, v: (x - W / 2) / KX };
  };
  let janelaPega = null;
  // ============================== AS FUNÇÕES (15/10/2026) ==============================
  // Cada função da home de hoje (Home.tsx) mora num objeto: o fone abre as salas, o quadro os amigos, a cortiça as ideias,
  // o guarda-roupa o guarda-roupa, a janela o explorar, o abajur o dia e a noite, e o computador os mini-games. No app, quem
  // diz o nome e faz a ação é o app (FUNCOES chega por mensagem); aqui, na página de teste, um botão as liga e o clique só
  // conta o que faria.
  let FUNCOES = null; // { id: { rotulo, sub } }
  // EDITANDO (a barra de arrumar do app em "Editar", 16/10/2026): o clique arruma e não abre a função. Relato dele: "não
  // consigo ajustar a janela (cortina, abrir a janela), pois se eu clico sou direcionado para a função da janela".
  let EDITANDO = false;
  window.editandoDoTeste = (v) => { EDITANDO = !!v; }; // para o teste (no app, quem liga é a mensagem "editando")
  const FUNCOES_DE_TESTE = CENA === 'salao'
    ? { tv: { rotulo: 'Entrar na voz', sub: '3 na chamada agora' }, fliperama: { rotulo: 'Mini-games', sub: 'Na sala de voz, com a turma' }, estante: { rotulo: 'Entrar na conversa', sub: '# geral' }, janela: { rotulo: 'Chamar alguém', sub: 'Copia o convite desta comunidade' }, balcao: { rotulo: 'Recado', sub: 'O que quem administra escreveu' }, quadro: { rotulo: 'Mudar esta tela', sub: 'Só quem administra vê este bloco' }, microfone: { rotulo: 'Karaokê', sub: 'Na sala de voz, com a turma' }, jukebox: { rotulo: 'Karaokê', sub: 'Na sala de voz, com a turma' }, trofeu: { rotulo: 'Conquistas', sub: 'O que a turma fez junta' } }
    : { fone: { rotulo: 'Salas', sub: 'Converse e jogue' }, quadro: { rotulo: 'Amigos', sub: 'Quem anda com você' }, cortica: { rotulo: 'Avisos', sub: 'O que as suas comunidades avisaram' }, gavetas: { rotulo: 'Guarda-roupa', sub: 'Enfeites, sons e emojis' }, janela: { rotulo: 'Explorar', sub: 'Entrar em outra comunidade' }, abajur: { rotulo: 'Dia e noite' }, computador: { rotulo: 'Mini-games', sub: 'Jogar com a turma' } };
  // O móvel e a função dele (o guarda-roupa é a função "gavetas" da home: lá eram as gavetas da cama).
  // (no salão, as do Salao.tsx: a TV leva à voz, o fliperama aos mini-games, a estante aos canais, o balcão ao recado)
  const FUNCAO_DO_MOVEL = porTipo(CENA === 'salao' ? { tv: 'tv', fliperama: 'fliperama', estante: 'estante', balcao: 'balcao', microfone: 'microfone', jukebox: 'jukebox' } : { 'guarda-roupa': 'gavetas', abajur: 'abajur', mesa: 'computador' } /* (os mini-games só na mesa: a cadeira é de arrastar pelo quarto, decisão dele de 16/10/2026) */);
  const rotulo = document.getElementById('rotulo');
  function funcaoEm(k) {
    // A PORTA DO BANHEIRO abre o banheiro, para todo mundo (a página faz sozinha: não é função do app). Ver O BANHEIRO.
    if (!EDITANDO && portaDoBanheiroEm(k)) return 'banheiro';
    // No salão, quem não administra só olha a arrumação, mas USA o salão: as funções valem para todo mundo.
    if (!FUNCOES || EDITANDO || (soVer && CENA !== 'salao' && !visitaNoApp)) return null;
    const ip = naParede[k];
    if (ip && !dono[k]) { const f = ITENS_PAREDE[ordemDaParede[ip - 1]].funcao; return f && FUNCOES[f] ? f : null; }
    if (dono[k]) { const f = FUNCAO_DO_MOVEL[dono[k]]; return f && FUNCOES[f] ? f : null; }
    if (naJanela[k] && FUNCOES.janela) return 'janela'; // (a janela inteira: a cortina e abrir vão no botão direito)
    return null;
  }
  function acao(f) {
    if (f === 'banheiro') return entrarNoBanheiro();
    // O balcão abre e fecha o recado, aqui mesmo (o balão é da página).
    // Longe do balcão (varrendo o salão), o clique o chama de volta, e o recado abre quando ele chega.
    if (f === 'balcao' && CENA === 'salao' && RECADO && (coelho.destino !== 'balcao' || coelho.caminho.length)) { coelho.varrendoNoSalao = false; coelho.varrendoAte = 0; ir('balcao'); abrirRecado(); return; }
    if (f === 'balcao' && CENA === 'salao' && RECADO) { if (recadoAberto) { recadoAberto = false; contarLeitura = false; clearTimeout(fimDoRecado); posicionarRecado(true); } else abrirRecado(); return; }
    if (window.parent !== window && MODO_APP) { window.parent.postMessage({ syden: 'quarto', acao: f }, location.origin); return; }
    document.getElementById('acao-teste').textContent = 'No app, abriria: ' + FUNCOES[f].rotulo + (FUNCOES[f].sub ? ' (' + FUNCOES[f].sub + ')' : '') + '.';
    if (f === 'abajur') botoes[modo === 'dia' ? 'noite' : 'dia'].click(); // aqui, o próprio quarto troca
  }
  // OS DETALHES DE UMA PEÇA (pedido dele, 17/10/2026: "o usuário clica no item e aparecem mais detalhes"). O clique numa
  // peça SEM função conta ao app qual foi, e o app mostra o cartão: a figura, o nome e uma frase, traduzidos lá
  // (web/src/CartaoDaPeca.tsx). A peça com função continua abrindo a função; o cartão dela fica no "i" da barrinha do Editar.
  // Um ouvinte só, na janela e antes de todos (os da parede e de quem visita param o clique na própria cena): clicar é
  // soltar a menos de 6 px de onde apertou, fora do Editar.
  function detalhar(grupo, id) {
    if (window.parent !== window && MODO_APP) { window.parent.postMessage({ syden: 'quarto', detalhe: { grupo, id } }, location.origin); return; }
    document.getElementById('acao-teste').textContent = 'No app, mostraria os detalhes de ' + id + '.';
  }
  const chaveDoDetalhe = (ch) => (!ch || ch[0] === 'j' ? null : ch[0] === 'o' ? (EM_CIMA[ch.slice(1)] ? ['o', EM_CIMA[ch.slice(1)].tipo] : null) : [ch[0], ch.slice(1)]);
  let apertoDoDetalhe = null;
  addEventListener('pointerdown', (e) => { apertoDoDetalhe = e.target === tela && e.button === 0 && !EDITANDO ? { x: e.clientX, y: e.clientY, k: pixelDo(e) } : null; }, true);
  addEventListener('pointerup', (e) => {
    const a = apertoDoDetalhe; apertoDoDetalhe = null;
    if (!a || EDITANDO || Math.hypot(e.clientX - a.x, e.clientY - a.y) >= 6 || funcaoEm(a.k)) return;
    const d = chaveDoDetalhe(escolhaEm(a.k));
    if (d) detalhar(d[0], d[1]);
  }, true);
  window.detalheDoTeste = (x, y) => chaveDoDetalhe(escolhaEm(y * W + x)); // para o teste
  // AS VISTAS DE UMA PEÇA, PARA GIRAR NO CARTÃO (pedido dele, 18/10/2026, "como no Resident Evil"): as mesmas que giram a
  // peça na cena — 4 nos móveis e nos objetos de cima, 8 na cadeira do computador (que é física e não mora na arrumação, e
  // por isso o cartão dela saía sem figura). Só sob pedido e só da peça clicada: recortar todas de uma vez pesaria na
  // abertura. A da parede tem uma vista só (o app usa a miniatura dela).
  const recorteDe = (rgba) => {
    let x0 = W, y0 = W, x1 = -1, y1 = -1;
    for (let k = 0; k < W * W; k++) if (rgba[k * 4 + 3] > 127) { const x = k % W, y = (k / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
    const d = new ImageData(c.width, c.height);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = (y * W + x) * 4, j = ((y - y0) * c.width + (x - x0)) * 4; for (let q = 0; q < 4; q++) d.data[j + q] = rgba[k + q]; }
    c.getContext('2d').putImageData(d, 0, 0);
    return c.toDataURL();
  };
  function vistasDaPeca(grupo, id) {
    const tipo = tipoDe(id);
    const lista = grupo === 'm' && CENA === 'quarto' && id === 'cadeira' ? VISTAS_CADEIRA
      : grupo === 'm' ? VISTAS[tipo] ?? VISTAS[id]
      : grupo === 'o' ? OBJ_VISTAS[id] : null;
    return (lista ?? []).map((v) => v && recorteDe(v.movel)).filter(Boolean);
  }
  window.vistasDoTeste = vistasDaPeca; // para o teste
  const bFuncoes = document.getElementById('funcoes');
  bFuncoes.onclick = () => { FUNCOES = FUNCOES ? null : FUNCOES_DE_TESTE; bFuncoes.setAttribute('aria-pressed', String(!!FUNCOES)); bFuncoes.textContent = 'Funções do app: ' + (FUNCOES ? 'ligadas' : 'desligadas'); };
  // O CONTORNO DE QUEM TEM FUNÇÃO (pedido dele, 16/10/2026: "quando passo em cima de móvel que tenha função, deveria dar
  // um outline nele"): o móvel, o objeto da parede ou a janela sob o ponteiro ganha a borda clara, como o móvel pego.
  // A caixa dele é medida uma vez, ao entrar; a cada quadro só ela é percorrida.
  // As chaves: 'm' + móvel, 'p' + objeto da parede, 'o' + objeto de cima, 'j' a janela.
  const doRealce = (k, chave) => chave[0] === 'm' ? dono[k] === chave.slice(1) : chave[0] === 'p' ? !!formaParede[k] && !dono[k] && ordemDaParede[formaParede[k] - 1] === chave.slice(1) : chave[0] === 'o' ? donoObj[k] === chave.slice(1) : !!(aberta ? formaJanelaAberta : formaJanelaFechada)[k] && !dono[k];
  const caixaDaChave = (chave) => {
    let x0 = W, y0 = W, x1 = -1, y1 = -1;
    for (let q = 0; q < W * W; q++) if (doRealce(q, chave)) { const x = q % W, y = (q / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : [Math.max(0, x0 - 3), Math.max(0, y0 - 3), Math.min(W, x1 + 4), Math.min(W, y1 + 4)];
  };
  function realcar(k) {
    const f = k === null ? null : funcaoEm(k);
    const chave = !f ? null : dono[k] ? 'm' + dono[k] : naParede[k] ? 'p' + ordemDaParede[naParede[k] - 1] : 'j';
    if ((realce?.chave ?? null) === chave) return;
    realce = null;
    if (chave) { const caixa = caixaDaChave(chave); if (caixa) realce = { chave, caixa }; }
    desenhar();
  }
  tela.addEventListener('pointermove', (e) => {
    const f = arrastando || paredePega || janelaPega ? null : funcaoEm(pixelDo(e));
    realcar(f ? pixelDo(e) : null);
    // o nome do bicho, sobre ele (quem visita também vê)
    const nomeDoGato = !f && !arrastando && !EDITANDO && NOME_DO_PET && temPet() && dono[pixelDo(e)] === 'gato' ? NOME_DO_PET : null;
    rotulo.hidden = !f && !nomeDoGato;
    if (soVer) tela.style.cursor = f ? 'pointer' : 'default';
    if (f || nomeDoGato) {
      const rf = rotulo.parentElement.getBoundingClientRect();
      const fn = nomeDoGato ? { rotulo: nomeDoGato } : f === 'banheiro' ? { rotulo: ROTULOS.banheiro } : FUNCOES[f];
      rotulo.innerHTML = ''; rotulo.append(fn.rotulo);
      if (fn.sub) { const sm = document.createElement('small'); sm.textContent = fn.sub; rotulo.append(sm); }
      // DENTRO DA CENA (relato dele, 16/10/2026: "às vezes o texto fica para fora do quarto"): centrado no ponteiro e acima
      // dele, mas preso às bordas do que se vê; sem espaço em cima, vai para baixo do ponteiro.
      const w = rotulo.offsetWidth, h = rotulo.offsetHeight, M = 6;
      const cx = Math.max(w / 2 + M, Math.min(innerWidth - w / 2 - M, e.clientX));
      const cy = e.clientY - h * 1.2 < M ? e.clientY + h * 1.2 + 18 : e.clientY;
      rotulo.style.left = cx - rf.left + 'px'; rotulo.style.top = Math.min(innerHeight - M + h * 0.2, cy) - rf.top + 'px';
    }
  });
  tela.addEventListener('pointerleave', () => { rotulo.hidden = true; realcar(null); });

  // ============================== OS OBJETOS DE CIMA: pegar, levar, girar, pôr e guardar ==============================
  // Pego, ele vai para o tampo sob o ponteiro (de qualquer móvel que receba objetos); solto fora de todo tampo, ele é
  // guardado. Seguro, a rodinha (ou o R) o gira.
  let objPego = null;
  const guardarObjetos = () => { if (soVer) return; try { localStorage.setItem(PREFIXO + 'objetos', JSON.stringify(EM_CIMA)); } catch { /* fica só nesta visita */ } enviar(); };
  // A FOLGA DA BEIRADA (relato de 17/10/2026: "dificuldade de colocar os objetos pequenos na mesa"): o tampo só valia com
  // a base exatamente dentro do pé do móvel, e soltar um pouco além da beirada devolvia o objeto ao lugar de antes. Sem
  // tampo exato, vale o mais perto até meia casa fora, com o objeto puxado para dentro.
  function tampoDoPonteiro(e, mao = [0, 0]) {
    return tampoEm(e, mao, 0) ?? tampoEm(e, mao, 0.5);
  }
  function tampoEm(e, mao, folga) {
    const r = tela.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width - mao[0], y = (e.clientY - r.top) * W / r.height - mao[1];
    let melhor = null;
    for (const id of Object.keys(TOPOS)) {
      if (!ARR[id]) continue;
      const [u, v] = uvDe(x, y + TOPOS[id]), pe = peMedidoDe(id);
      if (u < pe[0] - folga || u > pe[1] + folga || v < pe[2] - folga || v > pe[3] + folga) continue;
      let a = (u - pe[0]) / (pe[1] - pe[0]), b = (v - pe[2]) / (pe[3] - pe[2]);
      for (let k = 0; k < ARR[id].lado; k++) [a, b] = [b, 1 - a]; // o avesso do giro de ondeEmCima
      const [s2, t2] = foraDoQueEstaEmPe(id, Math.min(0.96, Math.max(0.04, a)), Math.min(0.96, Math.max(0.04, b)));
      // O MÓVEL QUE ESTÁ EMBAIXO do ponto de apoio ganha (relato de 15/10/2026: o refrigerante "não lia a mesa" e pulava
      // para um móvel alto atrás dela, como a estante, cujo tampo projetado também cobria o ponto); empatando, o mais alto.
      const k = Math.round(y) * W + Math.round(x), embaixo = k >= 0 && k < W * W && dono[k] === id ? 1 : 0;
      const cand = { em: id, s: s2, t: t2, alto: TOPOS[id], embaixo };
      if (!melhor || cand.embaixo > melhor.embaixo || (cand.embaixo === melhor.embaixo && cand.alto > melhor.alto)) melhor = cand;
    }
    return melhor;
  }
  // O OBJETO VIVO (pedido dele, 15/10/2026: "o bordado para objetos também; a movimentação é muito limitada"): ao
  // arrastar, o objeto SAI do móvel e é desenhado vivo, por cima de tudo, com o contorno branco dos móveis pegos; segue a
  // mão e encaixa no tampo que está embaixo dela. Antes, cada movimento gravava o objeto no tampo e remontava a cena
  // inteira (~80 ms no salão): o objeto andava aos trancos. Agora a cena só é refeita ao pegar e ao soltar.
  function ondeOObjetoVivo(e) {
    const tp = tampoDoPonteiro(e, objPego.mao), o = objPego.o, r = tela.getBoundingClientRect();
    if (tp) { const [u, v] = ondeEmCima({ ...o, em: tp.em, s: tp.s, t: tp.t }), [x, y] = ponto(u, v); return { tp, x, y: y - TOPOS[tp.em], lado: ((ARR[tp.em]?.lado ?? 0) + o.lado) % 4 }; }
    const x = (e.clientX - r.left) * W / r.width - objPego.mao[0], y = (e.clientY - r.top) * W / r.height - objPego.mao[1];
    return { tp: null, x, y, lado: objPego.vivo?.lado ?? ((ARR[o.em]?.lado ?? 0) + o.lado) % 4 };
  }
  tela.addEventListener('pointermove', (e) => {
    if (!objPego) return;
    if (!objPego.mexeu && Math.hypot(e.clientX - objPego.x, e.clientY - objPego.y) < 6) return;
    if (!objPego.mexeu) {
      // sai do móvel (uma montagem da cena) e passa a ser desenhado vivo
      objPego.mexeu = true; objPego.o = { ...EM_CIMA[objPego.uid] };
      const { [objPego.uid]: _pego, ...resto } = EM_CIMA; EM_CIMA = resto;
    }
    const v = ondeOObjetoVivo(e);
    objPego.vivo = v; objPego.fora = !v.tp; objPego.k = pixelDo(e);
    desenhar();
  });
  tela.addEventListener('pointerup', () => {
    if (!objPego) return;
    const { uid, mexeu, fora, antes, k, vivo, o } = objPego;
    objPego = null;
    // Solto num tampo: fica ali. Fora de qualquer tampo, DENTRO da sala, volta para onde estava (soltar no chão sem querer
    // não some com ele); FORA da sala (no fundo em volta), é guardado.
    if (mexeu && vivo && !fora) EM_CIMA = { ...EM_CIMA, [uid]: { ...o, em: vivo.tp.em, s: +vivo.tp.s.toFixed(3), t: +vivo.tp.t.toFixed(3) } };
    else if (mexeu && fora) {
      const naSala = k >= 0 && !(modo === 'dia' ? foraDia : foraNoite)[k];
      if (naSala) EM_CIMA = { ...EM_CIMA, [uid]: { ...antes, lado: o?.lado ?? antes.lado } };
    }
    guardarObjetos(); desenhar();
  });
  // Pôr um objeto: no último móvel tocado, se ele recebe objetos (senão na mesa), no primeiro lugar livre do tampo.
  function porObjeto(tipo) {
    // O servidor guarda até 60 objetos (server/src/quarto.ts): passar disso fazia toda arrumação seguinte ser recusada
    // calada (revisão de 16/10/2026).
    if (Object.keys(EM_CIMA).length >= 60) { dizer('Já há objetos demais em cima dos móveis.'); return; }
    const em = TOPOS[selecionado] && ARR[selecionado] ? selecionado : Object.keys(TOPOS).find((id) => ARR[id]);
    if (!em) return;
    const outros = Object.values(EM_CIMA).filter((o) => o.em === em);
    let lugar = [0.5, 0.5];
    for (const s2 of [0.25, 0.5, 0.75]) for (const t2 of [0.25, 0.5, 0.75]) if (outros.every((o) => Math.hypot(o.s - s2, o.t - t2) > 0.3)) { lugar = [s2, t2]; break; }
    EM_CIMA = { ...EM_CIMA, ['o' + Date.now().toString(36)]: { tipo, em, s: lugar[0], t: lugar[1], lado: 0 } };
    guardarObjetos(); desenhar();
  }
  {
    const caixa = document.getElementById('objetos-de-cima');
    caixa.replaceChildren(...Object.entries(OBJETOS_DE_CIMA).map(([id, it]) => { const b = document.createElement('button'); b.textContent = 'Pôr ' + it.nome; b.onclick = () => { if (!soVer) porObjeto(id); }; return b; }));
  }
  window.objetosDoTeste = () => EM_CIMA; // para o teste
  // A AUDITORIA DE NOITE (10/11/2026, e2e/pixel-art/auditoria-de-noite.mjs): o catálogo inteiro e, por pixel da tela, de que
  // peça ele é (a mesma escolha do clique: 'm' móvel, 'p' objeto da parede, 'o' objeto de cima).
  window.catalogoDoTeste = () => ({ moveis: Object.keys(INICIAL), inicial: INICIAL, parede: Object.keys(ITENS_PAREDE), paredeInicial: PAREDE_INICIAL, deCima: Object.keys(OBJ_VISTAS), topos: Object.keys(TOPOS) });
  window.pixelsDasPecasDoTeste = () => { const m = {}; for (let k = 0; k < W * W; k++) { const c = escolhaEm(k); if (c) (m[c] ??= []).push(k); } return m; };
  // A AUDITORIA DOS OBJETOS DE CIMA (06/11/2026): por objeto, os pixels do desenho, os que entraram na peça do móvel (o que
  // ficou de fora foi CORTADO) e os que se veem na cena (o resto está atrás de outro móvel).
  window.auditoriaDoTeste = () => Object.fromEntries(Object.entries(EM_CIMA).map(([uid, o]) => {
    const vis = OBJ_VISTAS[o.tipo][((ARR[o.em]?.lado ?? 0) + o.lado) % 4]; let desenho = 0, naPeca = 0, visto = 0;
    for (let k = 0; k < W * W; k++) if (vis.movel[k * 4 + 3] >= 128) desenho++;
    const it = ARR[o.em] ? itemDe(o.em) : null;
    if (it?.p.objPx) for (let k = 0; k < W * W; k++) if (it.p.objPx[k] === uid) naPeca++;
    for (let k = 0; k < W * W; k++) if (baseDonoObj[k] === uid) visto++;
    return [uid, { desenho, naPeca, visto }];
  }));
  // E A DA CENA: os pixels de cada móvel fora da casca (passando da borda do quarto) e, de cada objeto da parede, os pixels
  // do desenho e os que entraram na cena (a diferença saiu da tela).
  // A AUDITORIA VISUAL (09/11/2026, e2e/pixel-art/auditoria-visual.mjs): o relógio da página para (congelarDoTeste) e o
  // coelho vai a um lugar e a uma pose, sem andar. { ir: móvel } senta/deita pelo caminho de sempre; sem "ir", fica de pé na
  // casa livre mais perto de "casa". "anim" e "iq" forçam a animação e o quadro; "transicao" + "f" param a transição de
  // sentar ou deitar naquele ponto (0 a 1). Só a página de teste chama.
  window.coelhoDoTeste = (o = {}) => {
    window.congelarDoTeste = true; semAndar = true;
    Object.assign(coelho, { trans: null, aproximar: null, caminho: [], descendo: false, redecidir: false, varrendoAte: 0, varrendoNoSalao: false });
    if (o.olharNoPufe) coelho.olharNoPufe = coelho.ladoDoPufe = window.olharNoPufeDoTeste = o.olharNoPufe;
    if (o.largado != null) coelho.largado = o.largado;
    if (o.ir) { if (coelho.destino !== o.ir) { coelho.destino = null; if (o.ir !== 'cadeira') coelho.cadeiraFase = null; ir(o.ir); } }
    else {
      coelho.destino = null; coelho.pose = 'parado'; coelho.cadeiraFase = null;
      const [cu, cv] = o.casa ?? [N / 2, N / 2];
      const c = todasAsCasas().filter(([i, j]) => livre(i, j)).sort((a, b) => Math.hypot(a[0] + 0.5 - cu, a[1] + 0.5 - cv) - Math.hypot(b[0] + 0.5 - cu, b[1] + 0.5 - cv))[0];
      if (c) { coelho.u = c[0] + 0.5; coelho.v = c[1] + 0.5; }
    }
    if (o.dir) coelho.dir = coelho.dirVista = o.dir;
    if (o.transicao) {
      const id = o.transicao, pt = pontos()[id];
      if (pt?.onde) { const ro = roteiro(id, pt, !!o.dormindo); coelho.destino = id; coelho.trans = { quadros: ro.quadros, de: ro.de, para: ro.para, reverso: false, t0: 0, dur: 1, depois: () => {}, alvo: id, dir: pt.olha, dirDe: ro.dirDe, atrasNaBeira: ro.atrasNaBeira }; }
    }
    FORCAR = { anim: o.anim ?? null, iq: o.iq ?? null, f: o.f ?? null };
    desenhar();
    return { rotulo: rotuloDoQuadro, caixa: ultimaCaixa && [...ultimaCaixa], quadros: o.anim ? quadrosDe(o.anim, coelho.dir).quadros.length : 0, nTrans: coelho.trans ? coelho.trans.quadros.length : 0, destino: coelho.destino, fase: coelho.cadeiraFase ?? null, dir: coelho.dir };
  };
  // Põe o móvel numa posição (0 a 3): onde está, se couber; senão na casa livre mais perto. Devolve onde ficou, ou null.
  // (lado null tira o móvel; com c0, põe ali mesmo, inclusive um guardado)
  window.girarDoTeste = (id, lado, c0) => {
    if (lado == null) { delete ARR[id]; desenhar(); return null; }
    if (c0) { if (ocupa(c0, id, lado)) return null; ARR[id] = { c: c0, lado }; desenhar(); return c0; }
    if (!ARR[id]) return null;
    const [u0, v0] = ARR[id].c;
    const cands = [[u0, v0], ...todasAsCasas().map(([i, j]) => [i + 0.5, j + 0.5]).sort((a, b) => Math.hypot(a[0] - u0, a[1] - v0) - Math.hypot(b[0] - u0, b[1] - v0))];
    for (const [u, v] of cands) { const c = encaixar(id, u, v, lado); if (!ocupa(c, id, lado)) { ARR[id] = { c, lado }; desenhar(); return c; } }
    return null;
  };
  // O ponto da tela de (u, v) no chão (a auditoria confere o desenho de um móvel contra o pé dele).
  window.pontoDoTeste = (u, v) => ponto(u, v);
  // A caixa do desenho de um móvel na cena [x0, y0, x1, y1].
  window.caixaDoMovelDoTeste = (id) => { let x0 = W, y0 = W, x1 = -1, y1 = -1; for (let k = 0; k < W * W; k++) if (dono[k] === id) { const x = k % W, y = (k / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1]; };
  // No salão, onde cada pessoa da call ficou (o pé na tela, já com a altura do assento).
  window.pessoasNaTelaDoTeste = () => CENA !== 'salao' ? [] : lugaresDasPessoas().map(({ pessoa, lugar }) => { const [x, y] = ponto(lugar.u, lugar.v); return { id: pessoa.id, papel: pessoa.papel, pose: lugar.pose, olha: lugar.olha, sobre: lugar.sobre, x, y: y - lugar.sobe }; });
  window.irDoTeste = (id) => { const s0 = semAndar; semAndar = true; ir(id); semAndar = s0; desenhar(); }; // para o teste
  // A AUDITORIA DE SOBREPOSIÇÃO (09/11/2026, e2e/pixel-art/auditoria-de-sobreposicao.mjs): põe um móvel em cima de um ponto,
  // deixa os personagens reagirem como no relógio, e confere cada um contra o pé de cada móvel e contra os outros.
  // (o gato pelo passo inteiro dele, com o relógio adiantado: é o passo que o tira do pufe ou da casa aonde o coelho chega)
  window.reagirDoTeste = () => { for (let k = 0; k < 4; k++) { tirarDeCima(); if (temPet() && gato.posto) passoDoGato(5); } };
  window.abajurDoTeste = (apagado) => { abajurApagado = !!apagado; assinaturaCena = ''; desenhar(); }; // para o teste da lanterna
  window.arrumarDoTeste = (a) => { for (const id of Object.keys(ARR)) delete ARR[id]; Object.assign(ARR, JSON.parse(JSON.stringify(a))); assinaturaCena = ''; };
  window.casasLivresDoTeste = () => todasAsCasas().filter(([i, j]) => livre(i, j));
  window.coelhoEmDoTeste = (u, v) => { Object.assign(coelho, { u, v, caminho: [], destino: null, pose: 'parado', trans: null, aproximar: null, descendo: false, redecidir: false, cadeiraFase: null, varrendoNoSalao: false, varrendoAte: 0 }); };
  window.desenharDoTeste = () => { assinaturaCena = ''; desenhar(); };
  window.lugaresDasPessoasDoTeste = () => (CENA !== 'salao' ? [] : lugaresDasPessoas().map(({ pessoa, lugar }) => ({ id: pessoa.id, u: lugar.u, v: lugar.v, sobre: lugar.sobre ?? null, pose: lugar.pose })));
  window.chaoDoTeste = () => ({ N, chao: todasAsCasas().filter(([i, j]) => ehDoChao(i, j)) });
  // Um móvel posto (na posição "lado") de modo que o pé dele cubra o ponto (u, v); devolve o centro, ou null se não coube.
  window.cobrirDoTeste = (id, lado, [u, v]) => {
    if (!INICIAL[id] && !ARR[id]) return null;
    const antes = ARR[id];
    for (const du of [0, -0.5, 0.5, -1, 1, -1.5, 1.5]) for (const dv of [0, -0.5, 0.5, -1, 1, -1.5, 1.5]) {
      const c = encaixar(id, u + du, v + dv, lado), pe = peDe(id, c, lado);
      if (!(u > pe[0] && u < pe[1] && v > pe[2] && v < pe[3])) continue;
      if (!ARR[id]) ARR[id] = { c, lado };
      if (!ocupa(c, id, lado)) { ARR[id] = { c, lado }; assinaturaCena = ''; return c; }
    }
    if (antes) ARR[id] = antes; else delete ARR[id];
    return null;
  };
  window.sobreposicoesDoTeste = () => {
    const quem = [];
    // o coelho (o do quarto, ou o do recado no salão)
    {
      const pt = coelho.destino ? pontos()[coelho.destino] : null, sentado = pt?.onde && !coelho.caminho.length;
      if (coelho.trans || coelho.aproximar) quem.push({ quem: 'coelho', u: coelho.u, v: coelho.v, sobre: null, movendo: true });
      else quem.push({ quem: 'coelho', u: sentado ? pt.onde[0] : coelho.u, v: sentado ? pt.onde[1] : coelho.v, sobre: sentado ? coelho.destino : null, destino: coelho.destino });
    }
    if (temPet() && gato.posto) quem.push({ quem: 'gato', u: gato.u, v: gato.v, sobre: gato.sobe > 0 ? (gato.lugar?.janela ? 'janela' : gato.lugar?.sobre ?? '?') : null, lugar: gato.lugar?.id ?? null });
    if (CENA === 'salao') for (const { pessoa, lugar } of lugaresDasPessoas()) quem.push({ quem: 'pessoa-' + pessoa.id, u: lugar.u, v: lugar.v, sobre: lugar.sobre ?? null, pose: lugar.pose });
    const r = [], dentro = (u, v, pe, m = 0.05) => u > pe[0] + m && u < pe[1] - m && v > pe[2] + m && v < pe[3] - m;
    for (const q of quem) {
      // (na cadeira do computador, ele fica um pouco por baixo do tampo da mesa: é o lugar dela)
      const seu = new Set([q.sobre, ...(q.sobre === 'cadeira' && CENA === 'quarto' ? ['mesa'] : [])]);
      for (const id of Object.keys(ARR)) if (!ehDeitado(id) && !seu.has(id) && dentro(q.u, q.v, peDe(id))) r.push({ tipo: 'dentro', ...q, movel: id });
      if (!q.sobre && !ehDoChao(Math.floor(q.u), Math.floor(q.v))) r.push({ tipo: 'fora-do-chao', ...q });
      if (q.sobre && q.sobre !== 'janela' && !(q.sobre === 'cadeira' && CENA === 'quarto')) {
        if (!ARR[q.sobre] || !dentro(q.u, q.v, peDe(q.sobre), -0.75)) r.push({ tipo: 'no-ar', ...q });
      }
      if (q.sobre === 'janela' && (gato.lugar?.jan !== assinaturaDaJanela() || fechada || JAN.tipo !== 'original')) r.push({ tipo: 'no-ar', ...q });
      if (q.sobre === '?') r.push({ tipo: 'no-ar', ...q });
    }
    for (let a = 0; a < quem.length; a++) for (let b = a + 1; b < quem.length; b++) {
      const x = quem[a], y = quem[b];
      if (x.sobre !== y.sobre) continue;
      if (Math.hypot(x.u - y.u, x.v - y.v) < (x.sobre ? 0.3 : 0.6)) r.push({ tipo: 'juntos', quem: x.quem, outro: y.quem, u: x.u, v: x.v, sobre: x.sobre });
    }
    return r;
  };
  window.auditoriaCenaDoTeste = () => {
    const fora = {}, parede = {};
    for (let k = 0; k < W * W; k++) if (dono[k] && dono[k] !== 'coelho' && foraDia[k]) fora[dono[k]] = (fora[dono[k]] ?? 0) + 1;
    ordemDaParede.forEach((id, i) => { const T2 = texturaNaParede(id, NA_PAREDE[id].parede); let t = 0, n = 0; for (let k = 0; k < W * W; k++) { if (T2.dia[k * 4 + 3] > 127) t++; if (naParede[k] === i + 1) n++; } parede[id] = [t, n]; });
    return { fora, parede };
  };
  window.tampoDoTeste = (x, y) => { const r = tela.getBoundingClientRect(); return tampoDoPonteiro({ clientX: r.left + (x + 0.5) * r.width / W, clientY: r.top + (y + 0.5) * r.height / W }); }; // para o teste

  // ============================== OS OBJETOS DA PAREDE: arrastar, pôr e guardar ==============================
  // Pegos como a janela, andam pelas duas paredes e também sobem e descem. Clicar sem arrastar faz a função.
  const mudarParede = (id, P, rapido) => { if (P) NA_PAREDE[id] = prenderNaParede(id, P); aplicarJanela(rapido); assinaturaCena = ''; if (!rapido) { guardarParede(); botoesDaParede(); } desenhar(); };
  let paredePega = null;
  tela.addEventListener('pointerdown', (e) => {
    const k = pixelDo(e), ip = naParede[k];
    if (!ip || dono[k]) return;
    const id = ordemDaParede[ip - 1];
    paredePega = { id, k, x: e.clientX, y: e.clientY, mexeu: false, P0: { ...NA_PAREDE[id] }, p0: naParedeDo(e) };
    tela.setPointerCapture(e.pointerId);
    e.stopImmediatePropagation(); // na frente da janela: a janela e os móveis não pegam este clique
  });
  tela.addEventListener('pointermove', (e) => {
    if (!paredePega) return;
    if (!paredePega.mexeu && Math.hypot(e.clientX - paredePega.x, e.clientY - paredePega.y) < 6) return;
    if (!paredePega.mexeu) {
      // VIVO, como os objetos de cima (relato de 15/10/2026: "os objetos da parede estão muito lentos ao arrastar"): sai da
      // parede (uma montagem) e é desenhado na mão, com contorno; cada passo antes remontava a janela, as luzes e a cena.
      paredePega.mexeu = true; paredePega.vivo = { ...NA_PAREDE[paredePega.id] };
      delete NA_PAREDE[paredePega.id]; aplicarJanela(true); assinaturaCena = '';
    }
    const r = tela.getBoundingClientRect(), esc = W / r.height;
    const p = naParedeDo(e), { P0, p0, id } = paredePega, it = ITENS_PAREDE[id], meio = (it.ocupa[0] + it.ocupa[1]) / 2;
    // Ao longo da parede, o que o ponteiro andou; trocando de parede, o meio do objeto vai para o ponteiro.
    const v = p.parede === P0.parede ? P0.v + (p.v - p0.v) : p.v - meio;
    const dv = p.parede === P0.parede ? p.v - p0.v : 0;
    // Subir: o que o ponteiro subiu na tela, menos o que a própria parede sobe ao andar nela (14,25 px por casa).
    const h = P0.h - ((e.clientY - paredePega.y) * esc - 14.25 * dv);
    const novo = prenderNaParede(id, { parede: p.parede, v: Math.round(v * 10) / 10, h: Math.round(h) });
    const atual = paredePega.vivo;
    if (novo.parede !== atual.parede || novo.v !== atual.v || novo.h !== atual.h) { paredePega.vivo = novo; desenhar(); }
  });
  tela.addEventListener('pointerup', () => {
    if (!paredePega) return;
    const { id, mexeu, vivo, k: paredePegaK } = paredePega;
    paredePega = null;
    if (mexeu) { mudarParede(id, vivo); return; }
    const f = ITENS_PAREDE[id].funcao;
    if (FUNCOES && f && FUNCOES[f] && !EDITANDO) acao(f);
    else if (funcaoEm(paredePegaK) === 'banheiro') acao('banheiro');
  });
  // Pôr e guardar: um botão por objeto. Posto, ele vai para o primeiro lugar livre (sem cobrir outro objeto nem a janela).
  const livreNaParede = (id, P) => {
    const it = ITENS_PAREDE[id], a = [P.v + it.ocupa[0], P.v + it.ocupa[1]], al = [P.h + it.alto[0], P.h + it.alto[1]];
    const cruza = (x, y) => x[0] < y[1] && y[0] < x[1];
    if (JAN.parede === P.parede) { const o = TIPOS_JANELA[JAN.tipo].ocupa; if (cruza(a, [o[0] + JAN.v, o[1] + JAN.v])) return false; }
    return Object.entries(NA_PAREDE).every(([o, Q]) => o === id || Q.parede !== P.parede || !cruza(a, [Q.v + ITENS_PAREDE[o].ocupa[0], Q.v + ITENS_PAREDE[o].ocupa[1]]) || !cruza(al, [Q.h + ITENS_PAREDE[o].alto[0], Q.h + ITENS_PAREDE[o].alto[1]]));
  };
  function botoesDaParede() {
    const caixa = document.getElementById('enfeites');
    caixa.replaceChildren(...Object.entries(ITENS_PAREDE).map(([id, it]) => {
      const b = document.createElement('button');
      b.textContent = (it.nome[0].toUpperCase() + it.nome.slice(1)) + ': ' + (NA_PAREDE[id] ? 'na parede' : 'guardado');
      b.setAttribute('aria-pressed', String(!!NA_PAREDE[id]));
      b.disabled = soVer;
      b.onclick = () => alternarNaParede(id);
      return b;
    }));
  }
  // Guardar e pôr um MÓVEL (os botões daqui e a barra de arrumar do app). Guardado, os objetos que estavam em cima dele
  // saem junto. De volta, ele vai para a casa livre mais perto da de fábrica, na posição de fábrica; sem casa livre, não volta.
  function alternarMovel(id) {
    if (soVer || !podeGuardar(id)) return;
    if (ARR[id]) {
      if (viva?.id === id || pegado === id) return;
      delete ARR[id]; GUARDADOS.add(id);
      EM_CIMA = Object.fromEntries(Object.entries(EM_CIMA).filter(([, o]) => o.em !== id)); guardarObjetos();
      if (selecionado === id) escolher(Object.keys(ARR)[0]);
      if (coelho.destino === id) { coelho.destino = null; coelho.pose = 'parado'; }
    } else {
      const { c: c0, lado } = INI()[id], base = encaixar(id, ...c0, lado), opcoes = [];
      for (let di = -N; di <= N; di++) for (let dj = -N; dj <= N; dj++) opcoes.push(encaixar(id, base[0] + di, base[1] + dj, lado));
      opcoes.sort((a, b) => Math.hypot(a[0] - base[0], a[1] - base[1]) - Math.hypot(b[0] - base[0], b[1] - base[1]));
      ARR[id] = { c: base, lado };
      const c = opcoes.find((p) => !ocupa(p, id, lado));
      if (!c) { delete ARR[id]; dizer('Não há espaço livre para ' + NOMES[id] + '.'); return; }
      ARR[id] = { c, lado }; GUARDADOS.delete(id); soltarFaiscas(peDe(id));
    }
    guardarGuardados(); guardar(); colidir(); assinaturaCena = ''; botoesDosMoveis(); decidir(); desenhar();
  }
  function botoesDosMoveis() {
    const caixa = document.getElementById('moveis');
    caixa.replaceChildren(...Object.keys(INICIAL).filter(podeGuardar).map((id) => {
      const b = document.createElement('button');
      b.textContent = (NOMES[id] ?? id).replace(/^(o|a|os|as) /, '').replace(/^./, (l) => l.toUpperCase()) + ': ' + (ARR[id] ? 'no lugar' : 'guardado');
      b.setAttribute('aria-pressed', String(!!ARR[id]));
      b.disabled = soVer;
      b.onclick = () => alternarMovel(id);
      return b;
    }));
  }
  // Pôr e guardar um objeto da parede (os botões daqui e a barra de arrumar do app).
  // A PLANTA NOVA na tela (a casca, as casas de chão, a silhueta). Não mexe na arrumação: ver trocarPlanta.
  function aplicarPlanta(p) {
    PLANTA = p; lerCasca();
    fora0 = fundoDe(semDia); foraIdeal = PLANTA === 'quadrado' ? silhuetaIdeal() : fora0; foraDia = foraNoite = foraIdeal;
    preencherChao(); preencherCasa(); noiteLimpa = null; cacheDoTapete.clear(); cacheDeAlturas.clear();
  }
  const guardarPlanta = () => { if (soVer) return; try { localStorage.setItem(PREFIXO + 'planta', PLANTA); } catch { /* fica só nesta visita */ } };
  // TROCAR DE PLANTA (no Editar): o que continua no chão fica onde está; o que caiu fora vai para a casa livre mais perto; sem
  // casa, o que se guarda é guardado, e o móvel de função (a cama, o criado-mudo, a mesa, o guarda-roupa) vai para o lugar de
  // fábrica da planta, guardando o que estiver lá. A janela que não cabe vira a de fábrica da planta; os objetos da parede
  // vão para o trecho de parede mais perto, sem cobrir uns aos outros.
  function acomodarMoveis() {
    const fora = Object.keys(ARR).filter((id) => !peNoChao(peDe(id))).sort((a, b) => Number(SO_COM_FUNCAO.includes(tipoDe(b))) - Number(SO_COM_FUNCAO.includes(tipoDe(a))));
    const antes = {};
    for (const id of fora) { antes[id] = ARR[id]; delete ARR[id]; }
    for (const id of fora) {
      const ini = INI()[tipoDe(id)] ?? antes[id];
      let lugar = null;
      for (const [c0, l] of [[antes[id].c, antes[id].lado], [antes[id].c, ini.lado], [ini.c, ini.lado]]) { ARR[id] = { c: c0, lado: l }; const c = lugarLivre(id, c0, l); if (c) { lugar = { c, lado: l }; break; } }
      if (lugar) { ARR[id] = lugar; continue; }
      if (ehCopia(id) || podeGuardar(id)) { delete ARR[id]; if (!ehCopia(id)) GUARDADOS.add(id); continue; }
      ARR[id] = { c: [...ini.c], lado: ini.lado };
      for (const o of Object.keys(ARR)) if (o !== id && !ehDeitado(o) && sobrepoe(peDe(o), peDe(id)) && (ehCopia(o) || podeGuardar(o))) { delete ARR[o]; if (!ehCopia(o)) GUARDADOS.add(o); }
    }
    EM_CIMA = Object.fromEntries(Object.entries(EM_CIMA).filter(([, o]) => ARR[o.em]));
  }
  // os objetos da parede que se cobrem (ou cobrem a janela) vão para um lugar livre
  function acomodarParede() {
    const todos = NA_PAREDE; NA_PAREDE = {};
    for (const id of Object.keys(todos)) {
      const it = ITENS_PAREDE[id]; if (!it) continue;
      let P = prenderNaParede(id, todos[id]);
      if (!livreNaParede(id, P)) for (const parede of [P.parede, P.parede === 'esquerda' ? 'direita' : 'esquerda']) {
        let achou = null;
        for (let h = 190 - it.alto[1]; h >= 30 - it.alto[0] && !achou; h -= 8) for (let v = -it.ocupa[0]; v <= N - it.ocupa[1] && !achou; v += 0.25) { const Q = prenderNaParede(id, { parede, v, h }); if (livreNaParede(id, Q)) achou = Q; }
        if (achou) { P = achou; break; }
      }
      NA_PAREDE[id] = P;
    }
  }
  function trocarPlanta(p) {
    if (soVer || CENA !== 'quarto' || !PLANTAS[p] || p === PLANTA) return;
    // quem não mexeu na de fábrica (os móveis, os objetos da parede, a janela) recebe a de fábrica da planta nova
    const igual = (a, b) => JSON.stringify(Object.keys(a).sort().map((k) => [k, a[k]])) === JSON.stringify(Object.keys(b).sort().map((k) => [k, b[k]]));
    const ini0 = Object.fromEntries(Object.entries(INI()).filter(([id]) => !GUARDADOS.has(id)));
    const deFabrica = igual(ARR, ini0), paredeDeFabrica = igual(NA_PAREDE, prenderTudo(paredeDaPlanta())), janelaDeFabrica = igual(JAN, janelaDaPlanta());
    aplicarPlanta(p); guardarPlanta();
    if (deFabrica) { const objs = EM_CIMA; ARR = Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(INI()))).filter(([id]) => !GUARDADOS.has(id))); EM_CIMA = objs; }
    acomodarMoveis();
    if (janelaDeFabrica || !cabeJanela(JAN.tipo)) JAN = { ...janelaDaPlanta() };
    JAN = prenderJanela(JAN);
    NA_PAREDE = paredeDeFabrica ? prenderTudo(paredeDaPlanta()) : prenderTudo(NA_PAREDE); acomodarParede();
    aplicarJanela();
    soltarDosMoveis();
    { const i = Math.floor(cadeira.u), j = Math.floor(cadeira.v); if (!ehDoChao(i, j)) naMesa(); }
    colidir();
    guardarGuardados(); guardarParede(); guardarJanela(); guardarObjetos(); guardarCadeira(); guardar();
    botoesDaJanela(); botoesDaParede(); botoesDosMoveis(); botoesDaPlanta();
    if (!ARR[selecionado] && selecionado !== 'cadeira') escolher(Object.keys(ARR)[0]);
    assinaturaCena = ''; decidir(); desenhar();
  }
  window.plantaDoTeste = (p) => { if (p) trocarPlanta(p); return PLANTA; }; // para o teste
  // os botões da página de teste: a planta, a cor da parede e a do piso
  function botoesDaPlanta() {
    const caixa = document.getElementById('plantas'); if (!caixa || CENA !== 'quarto') return;
    const grupo = (rotulo, ids, atual, f) => ids.map((id) => { const b = document.createElement('button'); b.textContent = rotulo + ': ' + id; b.setAttribute('aria-pressed', String(id === atual)); b.disabled = soVer; b.onclick = () => f(id); return b; });
    caixa.replaceChildren(...grupo('Planta', Object.keys(PLANTAS), PLANTA, trocarPlanta), ...grupo('Parede', Object.keys(CORES_DA_PAREDE), CORES.parede ?? 'creme', (c) => escolherCor('parede', c)), ...grupo('Piso', Object.keys(CORES_DO_PISO), CORES.piso ?? 'mel', (c) => escolherCor('piso', c)));
  }
  function escolherCor(qual, cor) {
    if (soVer) return;
    const { [qual]: _fora, ...resto } = CORES;
    CORES = (qual === 'parede' ? CORES_DA_PAREDE : CORES_DO_PISO)[cor] ? { ...resto, [qual]: cor } : resto;
    guardarCores(); botoesDaPlanta(); desenhar();
  }
  function alternarNaParede(id) {
    const it = ITENS_PAREDE[id];
    if (NA_PAREDE[id]) { delete NA_PAREDE[id]; mudarParede(id, null); return; }
    let lugar = null;
    // (de cima para baixo e de meia em meia casa: dois objetos baixos cabem um em cima do outro)
    for (const parede of ['esquerda', 'direita']) for (let h = 190 - it.alto[1]; h >= 30 - it.alto[0] && !lugar; h -= 8) for (let v = -it.ocupa[0]; v <= N - it.ocupa[1] && !lugar; v += 0.25) { const P = prenderNaParede(id, { parede, v, h }); if (livreNaParede(id, P)) lugar = P; }
    // Parede cheia: onde ele cobre menos dos outros (e nunca a janela).
    if (!lugar) {
      let menor = Infinity;
      for (const parede of ['esquerda', 'direita']) for (let h = 190 - it.alto[1]; h >= 30 - it.alto[0]; h -= 8) for (let v = -it.ocupa[0]; v <= N - it.ocupa[1]; v += 0.25) {
        const P = prenderNaParede(id, { parede, v, h }), a = [P.v + it.ocupa[0], P.v + it.ocupa[1]], al = [P.h + it.alto[0], P.h + it.alto[1]];
        const sobra = (x, y) => Math.max(0, Math.min(x[1], y[1]) - Math.max(x[0], y[0]));
        if (JAN.parede === parede && sobra(a, TIPOS_JANELA[JAN.tipo].ocupa.map((o) => o + JAN.v)) > 0) continue;
        const custo = Object.entries(NA_PAREDE).reduce((t, [o, Q]) => t + (o === id || Q.parede !== parede ? 0 : sobra(a, [Q.v + ITENS_PAREDE[o].ocupa[0], Q.v + ITENS_PAREDE[o].ocupa[1]]) * sobra(al, [Q.h + ITENS_PAREDE[o].alto[0], Q.h + ITENS_PAREDE[o].alto[1]])), 0);
        if (custo < menor) { menor = custo; lugar = P; }
      }
    }
    mudarParede(id, lugar ?? prenderNaParede(id, { parede: 'esquerda', v: 0, h: 0 }));
  }
  botoesDaParede(); botoesDosMoveis(); botoesDaPlanta();
  window.paredeDoTeste = () => NA_PAREDE; // para o teste
  const bct = document.getElementById('cor-tapete'), ORDEM_CORES = Object.keys(CORES_DO_TAPETE);
  const botaoDaCor = () => { bct.textContent = 'Cor do tapete: ' + (CORES_DO_TAPETE[CORES.tapete ?? 'salvia']?.nome ?? CORES.tapete); bct.disabled = soVer; };
  bct.onclick = () => { CORES = { ...CORES, tapete: ORDEM_CORES[(ORDEM_CORES.indexOf(CORES.tapete ?? 'salvia') + 1) % ORDEM_CORES.length] }; guardarCores(); botaoDaCor(); desenhar(); };
  // A cor do tapete escolhida (uma das 6, ou a livre). A livre chega a cada ~120 ms enquanto se arrasta no seletor do sistema:
  // as que chegam em sequência viram UM passo do Desfazer (juntarNoHistorico, em anotar).
  function escolherCorDoTapete(cor) {
    if (soVer || !(CORES_DO_TAPETE[cor] || ehCorLivre(cor))) return;
    const agora = performance.now();
    juntarNoHistorico = ehCorLivre(cor) && ehCorLivre(CORES.tapete) && agora - ultimaCorLivre < 1500;
    if (ehCorLivre(cor)) ultimaCorLivre = agora;
    CORES = { ...CORES, tapete: cor };
    try { guardarCores(); } finally { juntarNoHistorico = false; }
    botaoDaCor(); desenhar();
  }
  window.corDoTapeteDoTeste = (cor) => { escolherCorDoTapete(cor); return CORES.tapete; }; // para o teste
  botaoDaCor();
  // A OPÇÃO de um objeto da parede (o pôster): troca o desenho no mesmo lugar, preso de novo à parede (o tamanho muda um
  // pouco de uma opção para outra).
  function escolherOpcao(id, nome) {
    CORES = { ...CORES, [id]: nome }; guardarCores(); vestirOpcoes();
    if (NA_PAREDE[id]) NA_PAREDE[id] = prenderNaParede(id, NA_PAREDE[id]);
    aplicarJanela(); assinaturaCena = ''; botaoDaOpcao(); desenhar();
  }
  // A CAMA ESCOLHIDA (as quatro, liberadas): troca as vistas e encaixa de novo onde ela está (o pé muda pouco de uma para a
  // outra; se não couber, ela vai para a casa livre mais perto, como no girar).
  function vestirCama() {
    if (!VISTAS.cama) return;
    const v = vistasDaCama(camaEscolhida());
    if (VISTAS.cama === v) return;
    VISTAS.cama = v; cacheDeAlturas.clear(); assinaturaCena = '';
    for (const id of Object.keys(ARR)) {
      if (tipoDe(id) !== 'cama') continue;
      const { c, lado } = ARR[id], c0 = encaixar(id, c[0], c[1], lado);
      if (!ocupa(c0, id, lado)) { ARR[id] = { c: c0, lado }; continue; }
      const livreMaisPerto = todasAsCasas().map(([i, j]) => encaixar(id, i + 0.5, j + 0.5, lado)).sort((a, b) => Math.hypot(a[0] - c[0], a[1] - c[1]) - Math.hypot(b[0] - c[0], b[1] - c[1])).find((q) => !ocupa(q, id, lado));
      if (livreMaisPerto) ARR[id] = { c: livreMaisPerto, lado };
    }
  }
  function escolherCama(nome) {
    if (!CAMAS.includes(nome)) return;
    CORES = { ...CORES, cama: nome }; guardarCores(); vestirCama(); guardar(); decidir(); desenhar();
  }
  window.camaDoTeste = (nome) => { escolherCama(nome); return camaEscolhida(); }; // para a auditoria visual
  const bop = document.getElementById('opcao-poster');
  function botaoDaOpcao() { if (!OPCOES_PAREDE.poster) return; bop.hidden = false; bop.textContent = 'Pôster: ' + opcaoDe('poster'); bop.disabled = soVer; }
  bop.onclick = () => { const ops = Object.keys(OPCOES_PAREDE.poster); escolherOpcao('poster', ops[(ops.indexOf(opcaoDe('poster')) + 1) % ops.length]); };
  botaoDaOpcao();
  window.ondeDoMovel = (id) => { let sx = 0, sy = 0, n = 0; for (let k = 0; k < W * W; k++) if (dono[k] === id) { sx += k % W; sy += (k / W) | 0; n++; } return n ? [sx / n, sy / n] : null; }; // para o teste
  // para o teste: o pixel DO objeto mais perto do centro dele (o centro do fone, em arco, cai no vão, na parede)
  window.ondeNaParede = (id) => { const i = ordemDaParede.indexOf(id) + 1; const seus = []; for (let k = 0; k < W * W; k++) if (naParede[k] === i && !dono[k]) seus.push([k % W, (k / W) | 0]); if (!seus.length) return null; const cx = seus.reduce((s, q) => s + q[0], 0) / seus.length, cy = seus.reduce((s, q) => s + q[1], 0) / seus.length; let melhor = seus[0], d = Infinity; for (const q of seus) { const dq = (q[0] - cx) ** 2 + (q[1] - cy) ** 2; if (dq < d) { d = dq; melhor = q; } } return [melhor[0] + 0.5, melhor[1] + 0.5]; };
  // para o teste: um pixel da janela que se pega para arrastar (sem móvel nem objeto da parede por cima), o mais perto do meio
  window.ondeDaJanela = () => { const seus = []; for (let k = 0; k < W * W; k++) if (naJanela[k] && !dono[k] && !naParede[k]) seus.push([k % W, (k / W) | 0]); if (!seus.length) return null; const cx = seus.reduce((s, q) => s + q[0], 0) / seus.length, cy = seus.reduce((s, q) => s + q[1], 0) / seus.length; let melhor = seus[0], d = Infinity; for (const q of seus) { const dq = (q[0] - cx) ** 2 + (q[1] - cy) ** 2; if (dq < d) { d = dq; melhor = q; } } return [melhor[0] + 0.5, melhor[1] + 0.5]; };

  tela.addEventListener('pointerdown', (e) => {
    const k = pixelDo(e);
    if (!naJanela[k] || dono[k]) return;
    const T = TIPOS_JANELA[JAN.tipo], meio = (T.ocupa[0] + T.ocupa[1]) / 2, p = naParedeDo(e);
    janelaPega = { k, x: e.clientX, y: e.clientY, mexeu: false, delta: p.parede === JAN.parede ? p.v - (JAN.v + meio) : 0, meio };
    tela.setPointerCapture(e.pointerId);
  });
  tela.addEventListener('pointermove', (e) => {
    if (janelaPega) {
      if (!janelaPega.mexeu && Math.hypot(e.clientX - janelaPega.x, e.clientY - janelaPega.y) < 6) return;
      janelaPega.mexeu = true;
      const p = naParedeDo(e), delta = p.parede === JAN.parede ? janelaPega.delta : 0;
      const nova = prenderJanela({ ...JAN, parede: p.parede, v: Math.round((p.v - delta - janelaPega.meio) * 2) / 2 });
      if (nova.parede !== JAN.parede || nova.v !== JAN.v) { if (nova.parede !== JAN.parede) janelaPega.delta = 0; mudarJanela(nova, true); }
      return;
    }
    if (!arrastando) { const k = pixelDo(e); tela.style.cursor = naJanela[k] && !dono[k] ? 'pointer' : 'grab'; }
  });
  tela.addEventListener('pointerup', () => {
    if (!janelaPega) return;
    const { k, mexeu } = janelaPega, T = TIPOS_JANELA[JAN.tipo];
    janelaPega = null;
    if (mexeu) { mudarJanela(JAN); return; }
    // No vidro, abre e fecha a janela; no resto da janela (as cortinas), abre e fecha as cortinas. Com as cortinas
    // fechadas, o clique é sempre delas.
    if (EDITANDO) return; // no Editar, o clique escolhe (a barrinha e o botão direito mexem nela)
    if (funcaoEm(k) === 'janela') { acao('janela'); return; }
    if (T.abre && noCaixilho[k] && !fechada) trocarJanela(); else if (T.cortina) trocarCortina();
  });
  // ARRASTA-SE O MÓVEL SOB O PONTEIRO (qualquer um; o tapete por baixo de tudo). O centro anda de casa em casa e só
  // fica onde cabe. Clicar sem arrastar leva o coelho até ele (se ele tiver o que fazer ali).
  const uvDoPonteiro = (e) => { const r = tela.getBoundingClientRect(); return uvDe((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * W / r.height); };
  let pegaDelta = [0, 0], inicioDoArraste = [0, 0], amostras = [];
  // A cadeira saiu da frente do móvel arrastado? (colidir sem acordar à toa)
  const colidirQuieto = () => { const a = [cadeira.u, cadeira.v]; colidir(); return Math.hypot(cadeira.u - a[0], cadeira.v - a[1]) > 1e-4; };
  const bgirar = document.getElementById('girar');
  const escolher = (id) => { selecionado = id; bgirar.textContent = 'Girar ' + NOMES[id]; bgirar.disabled = tipoDe(id) === 'pufe'; };
  tela.addEventListener('pointerdown', (e) => {
    // Um OBJETO DE CIMA sob o ponteiro: pega-se ele, e não o móvel embaixo.
    const uo = donoObj[pixelDo(e)];
    if (uo && EM_CIMA[uo]) {
      // A MÃO e a BASE do objeto (relato de 15/10/2026: o suco sumia ao arrastar uns pixels para trás): o tampo é o da
      // base, e a mão pega no meio do copo, acima dela. Guarda-se a distância entre as duas, e ela vale o arraste todo.
      const o = EM_CIMA[uo], [ub, vb] = ondeEmCima(o), [bx, by] = ponto(ub, vb), r = tela.getBoundingClientRect();
      const mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * W / r.height;
      objPego = { uid: uo, x: e.clientX, y: e.clientY, mexeu: false, antes: { ...o }, mao: [mx - bx, my - (by - TOPOS[o.em])] };
      tela.setPointerCapture(e.pointerId); return;
    }
    if (naJanela[pixelDo(e)] && !dono[pixelDo(e)]) return;
    const d = dono[pixelDo(e)];
    if (d === 'gato') { if (!EDITANDO) acordarGato(); return; } // o gatinho da janela acorda (ele não se arrasta)
    if (d === 'coelho') { if (!EDITANDO) carinhoNoCoelho(); return; } // o carinho: a pirueta e os corações
    if (ehCadeiraDoPc(d)) {
      if (coelho.destino === 'cadeira') return; // com ele sentado (ou indo sentar), ela fica
      const [u, v] = uvDoPonteiro(e);
      cadeira.presa = true; cadeira.kin = null; escolher('cadeira'); pegaDelta = [cadeira.u - u, cadeira.v - v]; cadeira.alvo = [cadeira.u, cadeira.v]; amostras = [[performance.now(), u, v]];
      tela.setPointerCapture(e.pointerId); acordarCadeira();
      return;
    }
    if (!ARR[d] || viva) return;
    pegado = d; escolher(d);
    const [u, v] = uvDoPonteiro(e);
    pegaDelta = [ARR[d].c[0] - u, ARR[d].c[1] - v]; inicioDoArraste = [u, v]; amostras = [[performance.now(), u, v]];
    arrastando = true; tela.setPointerCapture(e.pointerId); alvo = [...ARR[d].c];
    // SEGURAR É POSICIONAR (pedido dele, 15/10/2026): o contorno aparece já, e é só com ele que a rodinha e o R giram.
    // Soltar sem ter andado nem girado é um clique.
    viva = { id: d, orig: [...ARR[d].c], modo: 'arrasto', vu: 0, vv: 0, parado: true };
    desenhar();
  });
  tela.addEventListener('pointermove', (e) => {
    if (cadeira.presa) {
      const [u, v] = uvDoPonteiro(e), agoraT = performance.now();
      // A CADEIRA GIRA COM A FORÇA DO PONTEIRO: puxada pelo encosto (longe do meio) para o lado, ela gira mais; pelo
      // meio, quase nada. É o torque: a distância do meio vezes a velocidade de lado.
      const ant = amostras[amostras.length - 1];
      if (ant) {
        const dtp = Math.max(0.008, (agoraT - ant[0]) / 1000), vu = (u - ant[1]) / dtp, vv = (v - ant[2]) / dtp;
        const ru = u - cadeira.u, rv = v - cadeira.v, torque = ru * vv - rv * vu;
        cadeira.w = Math.max(-14, Math.min(14, cadeira.w * 0.7 + torque * 2.2 * 0.3));
      }
      amostras.push([agoraT, u, v]); amostras = amostras.filter((a) => agoraT - a[0] < 120);
      cadeira.alvo = [u + pegaDelta[0], v + pegaDelta[1]];
      return;
    }
    if (!arrastando) return;
    const [u, v] = uvDoPonteiro(e), agoraT = performance.now();
    amostras.push([agoraT, u, v]); amostras = amostras.filter((a) => agoraT - a[0] < 120);
    // Só vira arraste depois de andar um pouco: um clique leva o coelho até o móvel.
    if (viva?.parado && Math.hypot(u - inicioDoArraste[0], v - inicioDoArraste[1]) < 0.15) return;
    if (!viva) viva = { id: pegado, orig: [...ARR[pegado].c], modo: 'arrasto', vu: 0, vv: 0 };
    viva.parado = false;
    // PASSOU DO MEIO, VIRA (pedido dele, 16/10/2026): o quarto é espelhado na diagonal u = v (a parede da esquerda é
    // v = 0, a da direita u = 0). O móvel que atravessa a diagonal troca para a vista espelhada — o que estava de costas
    // para uma parede fica de costas para a outra: sudoeste ↔ sudeste, noroeste ↔ nordeste (lado → 3 − lado). Meia casa
    // de folga, para não ficar virando em cima da linha.
    const qu = u + pegaDelta[0], qv = v + pegaDelta[1];
    if (VISTAS[pegado] && !ehDeitado(pegado)) {
      viva.metade ??= Math.sign(ARR[pegado].c[0] - ARR[pegado].c[1]) || 1;
      if ((qu - qv) * viva.metade < -0.5) { ARR[pegado].lado = 3 - ARR[pegado].lado; viva.metade = -viva.metade; viva.girou = true; }
    }
    const [tu, tv] = tamDe(pegado, ARR[pegado].lado);
    ARR[pegado].c = [Math.max(tu / 2, Math.min(N - tu / 2, qu)), Math.max(tv / 2, Math.min(N - tv / 2, qv))];
    alvo = encaixar(pegado, ...ARR[pegado].c, ARR[pegado].lado);
    if (colidirQuieto()) acordarCadeira(); // empurra a cadeira
    desenhar();
  });
  tela.addEventListener('pointerup', () => {
    // Soltou a cadeira: ela segue com a velocidade que tinha (jogada), e gira um pouco.
    if (cadeira.presa) {
      cadeira.presa = false; cadeira.alvo = null;
      const vel = Math.hypot(cadeira.vu, cadeira.vv), max = 7;
      if (vel > max) { cadeira.vu *= max / vel; cadeira.vv *= max / vel; }
      acordarCadeira();
      return;
    }
    if (!arrastando) return;
    arrastando = false;
    if (viva?.parado && !viva.girou) { viva = null; } // não andou nem girou: um clique
    if (!viva) { // clicou sem arrastar
      // Editando, o clique arruma: a função não abre (relato dele, 16/10/2026).
      const f = FUNCOES && !soVer && !EDITANDO ? FUNCAO_DO_MOVEL[pegado] : null, comFuncao = !!(f && FUNCOES[f]);
      if (CENA === 'salao' && f) { if (comFuncao) acao(f); alvo = null; pegado = null; desenhar(); return; } // no salão a função abre na hora (o balcão chama de volta o coelho que saiu para varrer)
      if (funcaoNaChegada) { clearTimeout(funcaoNaChegada.prazo); funcaoNaChegada = null; } // mudou de ideia: a função de antes não abre mais
      if (pegado === 'guarda-roupa' && guardaRoupaAberto) guardaRoupaAberto = false;
      // a animação primeiro, e a função na chegada (o guarda-roupa conta a dele quando as portas abrem)
      else if (comFuncao && f !== 'gavetas') pedirNaChegada(pegado, f);
      else if (pontos()[pegado]) ir(pegado);
      alvo = null; pegado = null; desenhar();
      return;
    }
    // SOLTOU: a velocidade dos últimos instantes do ponteiro, dividida pelo peso.
    const a0 = amostras[0], a1 = amostras[amostras.length - 1], dtp = a1 && a0 ? Math.max(0.016, (a1[0] - a0[0]) / 1000) : 1;
    const vu = a0 ? (a1[1] - a0[1]) / dtp : 0, vv = a0 ? (a1[2] - a0[2]) / dtp : 0, peso = PESO[viva.id] ?? 5, leva = 2 / (1 + peso);
    viva.vu = Math.max(-8, Math.min(8, vu * leva)); viva.vv = Math.max(-8, Math.min(8, vv * leva));
    if (Math.hypot(viva.vu, viva.vv) > 0.6 && !ehDeitado(viva.id)) { viva.modo = 'deslize'; acordarCadeira(); }
    else encaixarVivo();
  });
  // GIRAR o móvel escolhido (o último que se tocou): a próxima das 4 posições. Se ele não couber girado ali, tenta a
  // seguinte; não cabendo em nenhuma, fica como está.
  const girar = () => {
    if (ehCadeiraDoPc(selecionado)) { levarCadeira([cadeira.u, cadeira.v], cadeira.th + Math.PI / 4, 250); return; }
    const id = selecionado;
    if (tipoDe(id) === 'pufe' || !ARR[id]) return;
    for (let passo = 1; passo < 4; passo++) {
      const lado = (ARR[id].lado + passo) % 4, c = noLugar(id) ? encaixar(id, ...ARR[id].c, lado) : encaixar(id, ...ARR[id].c, lado);
      if (!ocupa(c, id, lado)) { ARR[id] = { c, lado }; guardar(); decidir(); desenhar(); return; }
    }
  };
  bgirar.onclick = girar;
  let ultimaRodinha = 0;
  // A RODINHA E O R GIRAM SÓ O QUE ESTÁ SEGURO (pedido dele, 15/10/2026: passar por cima e rodar girava o móvel sem
  // querer). O móvel pego gira na hora, ali mesmo, e ao soltar ele encaixa na casa livre mais perto; o objeto de cima
  // gira no tampo; a cadeira segura gira com a força da rodinha.
  // o pé do tapete na grade e o chão que o desenho dele cobre de verdade (o teste confere que batem)
  window.tapeteDoTeste = () => { let u0 = N, u1 = 0, v0 = N, v1 = 0; for (let k = 0; k < W * W; k++) if (dono[k] === 'tapete' && casa[k] >= 0) { u0 = Math.min(u0, mapaU[k]); u1 = Math.max(u1, mapaU[k]); v0 = Math.min(v0, mapaV[k]); v1 = Math.max(v1, mapaV[k]); } return { pe: ARR.tapete && peDe('tapete'), desenho: [u0, u1, v0, v1] }; };
  window.donoDoPixel = (x, y) => ({ dono: dono[y * W + x], obj: donoObj[y * W + x] }); // para o teste
  window.pixelDe = (id) => { let m = null; for (let k = 0; k < W * W; k++) if (dono[k] === id) { m = k; break; } return m === null ? null : [m % W, ((m / W) | 0) + 4]; }; // para o teste
  window.seguradoDoTeste = () => ({ arrastando, viva: viva && { ...viva }, pegado, objPego }); // para o teste
  function girarSegurado(sentido) {
    if (objPego && objPego.vivo) { objPego.o = { ...objPego.o, lado: (objPego.o.lado + (sentido > 0 ? 1 : 3)) % 4 }; objPego.vivo = { ...objPego.vivo, lado: (objPego.vivo.lado + (sentido > 0 ? 1 : 3)) % 4 }; objPego.girou = true; desenhar(); return true; }
    if (objPego) { const o = EM_CIMA[objPego.uid]; EM_CIMA = { ...EM_CIMA, [objPego.uid]: { ...o, lado: (o.lado + (sentido > 0 ? 1 : 3)) % 4 } }; objPego.girou = true; guardarObjetos(); desenhar(); return true; }
    if (arrastando && viva && viva.modo === 'arrasto' && tipoDe(viva.id) !== 'pufe') {
      const id = viva.id, lado = (ARR[id].lado + (sentido > 0 ? 1 : 3)) % 4;
      ARR[id] = { c: [...ARR[id].c], lado }; alvo = encaixar(id, ...ARR[id].c, lado); viva.girou = true; desenhar(); return true;
    }
    return false;
  }
  tela.addEventListener('wheel', (e) => {
    if (cadeira.presa) { e.preventDefault(); cadeira.kin = null; cadeira.w = Math.max(-18, Math.min(18, cadeira.w - e.deltaY * 0.02)); acordarCadeira(); return; }
    if (!objPego && !(arrastando && viva)) return;
    e.preventDefault();
    if (performance.now() - ultimaRodinha < 180) return;
    ultimaRodinha = performance.now(); girarSegurado(e.deltaY);
  }, { passive: false });
  // OS ATALHOS (o layout dele, 16/10/2026): os de editar valem no Editar, com algo escolhido.
  document.addEventListener('keydown', (e) => {
    if (soVer || noBanheiro || e.target?.closest?.('input, textarea')) return; // (no banheiro, o salão não está à vista: nada se arruma às cegas)
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl && !e.shiftKey && k === 'z') { e.preventDefault(); desfazer(); return; }
    if (ctrl && (k === 'y' || (e.shiftKey && k === 'z'))) { e.preventDefault(); refazer(); return; }
    if (ctrl && k === 's' && rascunho !== null) { e.preventDefault(); salvarRascunho(); return; }
    if (EDITANDO && selecao) {
      if (ctrl && k === 'd') { e.preventDefault(); duplicarEscolhido(); return; }
      if (!ctrl && (k === 'delete' || k === 'backspace')) { e.preventDefault(); tirarEscolhido(); return; }
      if (!ctrl && k === 'g') { if (movendo) pararDeMover(); else comecarAMover(); return; }
      if (!ctrl && k === 'e') { opcoesAbertas = !opcoesAbertas; montarBarrinha(); return; }
      if (k === 'escape') { if (movendo) pararDeMover(); else selecionar(null); return; }
      if (!ctrl && k === 'r' && !arrastando && !objPego && selecao.chave[0] === 'm') { escolher(selecao.chave.slice(1)); girar(); return; }
      if (!ctrl && k === 'r' && !objPego && selecao.chave[0] === 'o') { const id = selecao.chave.slice(1), o = EM_CIMA[id]; if (o) { EM_CIMA = { ...EM_CIMA, [id]: { ...o, lado: (o.lado + (e.shiftKey ? 3 : 1)) % 4 } }; guardarObjetos(); desenhar(); } return; }
    }
    if (k === 'r') girarSegurado(e.shiftKey ? -1 : 1);
  });
  function voltarAoDeFabrica() { ARR = JSON.parse(JSON.stringify(INI())); GUARDADOS = new Set(GUARDADOS_DE_FABRICA.filter(podeGuardar)); for (const id of GUARDADOS) delete ARR[id]; guardarGuardados(); botoesDosMoveis(); naMesa(); guardarCadeira(); guardar(); NA_PAREDE = prenderTudo(paredeDaPlanta()); guardarParede(); CORES = {}; guardarCores(); botaoDaCor(); vestirOpcoes(); vestirCama(); botaoDaOpcao(); EM_CIMA = EM_CIMA_INICIAL(); guardarObjetos(); botoesDaParede(); mudarJanela({ ...janelaDaPlanta() }); }
  document.getElementById('inicial').onclick = voltarAoDeFabrica;
  escolher(ARR.poltrona ? 'poltrona' : Object.keys(ARR)[0]);
  const btela = document.getElementById('tela-pc'), NOMES_TELA = { auto: 'automática', call: 'em call', conversa: 'conversa', jogo: 'jogo', desligada: 'desligada' };
  btela.onclick = () => { conteudo = CONTEUDOS[(CONTEUDOS.indexOf(conteudo) + 1) % CONTEUDOS.length]; btela.textContent = 'Tela: ' + NOMES_TELA[conteudo]; assinaturaCena = ''; desenhar(); };
  iniciarCadeira();
  const botoes = { dia: document.getElementById('dia'), noite: document.getElementById('noite') };
  for (const [n, o] of Object.entries(botoes)) o.setAttribute('aria-pressed', String(n === modo));
  for (const [m, b] of Object.entries(botoes)) b.onclick = () => { modo = m; for (const [n, o] of Object.entries(botoes)) o.setAttribute('aria-pressed', String(n === m)); decidir(); desenhar(); };
  const bg = document.getElementById('grade');
  bg.onclick = () => { grade = !grade; bg.setAttribute('aria-pressed', String(grade)); desenhar(); };
  const bv = document.getElementById('vista');
  // (a escolha da vista: o botão da página de teste passa à seguinte; o Editar do app escolhe pela figura)
  const escolherVista = (n) => { if (soVer || !Number.isInteger(n) || n < 0 || n >= vistasDia.length) return; vista = n; bv.textContent = 'Vista: ' + (vista + 1); enviar(); montarBarrinha(); desenhar(); };
  bv.onclick = () => escolherVista((vista + 1) % 4);
  window.vistaDoTeste = (n) => { if (n !== undefined) escolherVista(n); return vista; }; // para o teste
  const bl = document.getElementById('luz');
  bl.onclick = () => { luzPintada = !luzPintada; bl.setAttribute('aria-pressed', String(luzPintada)); bl.textContent = 'Luz do abajur à noite: ' + (luzPintada ? 'pintada' : 'por código'); desenhar(); };

  // ============================== A CONTA E A VISITA (15/10/2026) ==============================
  // O que o servidor guarda (server/src/quarto.ts): posições e códigos, nada de desenho.
  const retrato = () => ({
    moveis: Object.fromEntries(Object.entries(ARR).map(([id, m]) => [id, { c: [+m.c[0].toFixed(3), +m.c[1].toFixed(3)], lado: m.lado }])),
    cadeira: { u: +cadeira.u.toFixed(3), v: +cadeira.v.toFixed(3), th: +cadeira.th.toFixed(3) },
    janela: { ...JAN }, cortina: fechada, janelaAberta: aberta, abajurApagado, vista,
    ...(CENA === 'quarto' && { planta: PLANTA }),
    cores: { ...CORES },
    ...(CENA === 'quarto' && NOME_DO_PET && { nomeDoPet: NOME_DO_PET }),
    guardados: [...GUARDADOS],
    conhecidos: Object.keys(ITENS_PAREDE),
    emCima: Object.fromEntries(Object.entries(EM_CIMA).map(([uid, o]) => [uid, { tipo: o.tipo, em: o.em, s: +o.s.toFixed(3), t: +o.t.toFixed(3), lado: o.lado }])),
    parede: Object.fromEntries(Object.entries(NA_PAREDE).map(([id, P]) => [id, { parede: P.parede, v: +P.v.toFixed(2), h: Math.round(P.h) }])),
    // o canal (o automático não vai: a transmissão de agora não é escolha de ninguém) e o que está desligado
    ...(CENA === 'salao' && { desligados: [...telasDesligadas].filter((id) => DESLIGAVEIS_DO_SALAO.includes(id)), ...(canalDaTv && canalDaTv !== 'ao-vivo' && { canalDaTv }) }),
  });
  window.retratoDoTeste = () => retrato(); // para o teste
  // Põe no quarto uma arrumação (a guardada, ou a de quem se visita). Móvel que o quarto não conhece fica de fora; o que
  // falta nela fica onde está na de fábrica.
  function vestir(a) {
    // A PLANTA vem antes de tudo: as casas de chão e as paredes dela decidem onde o resto pode ficar.
    const pl = CENA === 'quarto' && typeof a.planta === 'string' && PLANTAS[a.planta] ? a.planta : 'quadrado';
    if (pl !== PLANTA) aplicarPlanta(pl);
    const novo = JSON.parse(JSON.stringify(INI()));
    for (const [id, m] of Object.entries(a.moveis ?? {})) if ((novo[id] || (ehCopia(id) && INICIAL[tipoDe(id)])) && Array.isArray(m.c)) novo[id] = { c: [m.c[0], m.c[1]], lado: m.lado };
    GUARDADOS = new Set((Array.isArray(a.guardados) ? a.guardados : []).filter(podeGuardar));
    for (const id of GUARDADOS) delete novo[id];
    ARR = novo; chegarGuardados(a.moveis); reencaixarPlantas();
    if (a.cadeira) { Object.assign(cadeira, { u: a.cadeira.u, v: a.cadeira.v, th: a.cadeira.th, vu: 0, vv: 0, w: 0, kin: null }); soltarDosMoveis(); }
    JAN = a.janela && TIPOS_JANELA[a.janela.tipo] && cabeJanela(a.janela.tipo) ? prenderJanela(a.janela) : { ...janelaDaPlanta() };
    EM_CIMA = a.emCima && typeof a.emCima === 'object' ? Object.fromEntries(Object.entries(a.emCima).filter(([, o]) => OBJ_VISTAS[o.tipo] && TOPOS[o.em] && ARR[o.em])) : EM_CIMA_INICIAL();
    CORES = a.cores && typeof a.cores === 'object' ? Object.fromEntries(Object.entries(a.cores).filter(([id, c]) => (id === 'tapete' && (CORES_DO_TAPETE[c] || ehCorLivre(c))) || (tipoDe(id) === 'ventilador' && CENA === 'quarto' && (c === 'ligado' || c === 'oscilando')) || (id === 'parede' && CORES_DA_PAREDE[c]) || (id === 'piso' && CORES_DO_PISO[c]) || (id === 'cama' && CAMAS.includes(c)) || (id === 'pet' && (c === 'nenhum' || PETS.includes(c))) || OPCOES_PAREDE[id]?.[c])) : {};
    NOME_DO_PET = typeof a.nomeDoPet === 'string' ? a.nomeDoPet.slice(0, 20) : '';
    vestirCama();
    botaoDaCor(); vestirOpcoes(); botaoDaOpcao();
    NA_PAREDE = a.parede ? prenderTudo(comNovos(Object.fromEntries(Object.entries(a.parede).filter(([id]) => ITENS_PAREDE[id])), a.conhecidos)) : prenderTudo(paredeDaPlanta());
    aplicarJanela();
    fechada = !!a.cortina && !!TIPOS_JANELA[JAN.tipo].cortina; aberta = !!a.janelaAberta && !!TIPOS_JANELA[JAN.tipo].abre;
    abajurApagado = !!a.abajurApagado;
    if (CENA === 'salao') {
      canalDaTv = CANAIS_DA_TV.includes(a.canalDaTv) || a.canalDaTv === 'comunidade' ? a.canalDaTv : null;
      telasDesligadas.clear();
      for (const id of Array.isArray(a.desligados) ? a.desligados : []) if (DESLIGAVEIS_DO_SALAO.includes(id)) telasDesligadas.add(id);
      assinaturaCena = '';
    }
    if (Number.isInteger(a.vista)) { vista = a.vista % 4; bv.textContent = 'Vista: ' + (vista + 1); }
    botoesDaJanela(); botoesDaParede(); botoesDosMoveis();
    if (!ARR[selecionado] && selecionado !== 'cadeira') escolher(Object.keys(ARR)[0]);
    assinaturaCena = ''; decidir(); desenhar();
  }
  window.vestirDoTeste = (a) => vestir(a); // para o teste
  window.tiposDoTeste = () => ({ moveis: Object.fromEntries(Object.keys(INICIAL).map((id) => [id, NOMES[id] ?? null])), parede: Object.fromEntries(Object.keys(ITENS_PAREDE).map((id) => [id, ITENS_PAREDE[id].nome ?? null])), deCima: Object.fromEntries(Object.entries(OBJETOS_DE_CIMA).map(([id, o]) => [id, o.nome])), janelas: Object.fromEntries(Object.entries(TIPOS_JANELA).map(([id, j]) => [id, j.nome])) }); // para o teste
  const campo = (id) => document.getElementById(id);
  let conta = null; // { api, token, nome, id }
  // Onde a arrumação mora: o quarto é de cada um (/api/quarto); o salão, da comunidade (o app manda a rota dela).
  let ROTA = '/api/quarto';
  try { conta = JSON.parse(localStorage.getItem('syden-teste-conta') ?? 'null'); } catch { /* sem conta */ }
  const pedir = async (metodo, rota, corpo) => {
    const r = await fetch(conta.api + rota, { method: metodo, headers: { authorization: 'Bearer ' + conta.token, ...(corpo && { 'content-type': 'application/json' }) }, body: corpo ? JSON.stringify(corpo) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'erro ' + r.status), { status: r.status });
    return j;
  };
  const dizer = (t) => { campo('quem').textContent = t; };
  // Cada mudança vai ao servidor, juntando as que chegam em sequência (arrastar a cadeira guarda a cada parada).
  let esperaDoEnvio = 0, envioPendente = false;
  // DESFAZER (16/10/2026, da referência de interface dele): toda mudança da arrumação passa por aqui, e o retrato de
  // antes vai para uma pilha; Ctrl+Z (ou o Desfazer da barra do app) volta um passo. Sem "Aplicar": cada mudança já vale
  // ("depois do sim, não pergunte de novo"), e desfazer é o arrependimento.
  // REFAZER (16/10/2026, o layout dele): o que se desfez vai para outra pilha, e uma mudança nova a esvazia.
  const historico = [], refeitos = [];
  let retratoAtual = null, desfazendo = false;
  let juntarNoHistorico = false, ultimaCorLivre = 0; // a cor livre do tapete arrastada: um passo só (escolherCorDoTapete)
  const marcarBase = () => { retratoAtual = JSON.stringify(retrato()); historico.length = 0; refeitos.length = 0; relatar(); };
  function anotar() {
    if (soVer) return;
    const r = JSON.stringify(retrato());
    if (retratoAtual !== null && r !== retratoAtual && !desfazendo && !juntarNoHistorico) { historico.push(retratoAtual); if (historico.length > 50) historico.shift(); refeitos.length = 0; }
    retratoAtual = r;
  }
  const ocupadoAgora = () => arrastando || viva || paredePega || janelaPega || objPego;
  function vestirEGuardar(retr) {
    desfazendo = true;
    try {
      vestir(JSON.parse(retr));
      guardarPlanta(); guardarGuardados(); guardarParede(); guardarCores(); guardarObjetos(); guardarJanela(); guardarCadeira(); guardar();
    } finally { desfazendo = false; }
    selecionar(null);
  }
  function desfazer() {
    if (soVer || !historico.length || ocupadoAgora()) return;
    refeitos.push(retratoAtual ?? JSON.stringify(retrato()));
    vestirEGuardar(historico.pop());
  }
  function refazer() {
    if (soVer || !refeitos.length || ocupadoAgora()) return;
    historico.push(retratoAtual ?? JSON.stringify(retrato()));
    vestirEGuardar(refeitos.pop());
  }
  window.desfazerDoTeste = () => historico.length; // para o teste
  window.refazerDoTeste = () => refeitos.length; // para o teste
  // O RASCUNHO DO EDITAR (decisão dele, 16/10/2026: "pendente até Aplicar"). Editando, as mudanças valem na tela e no
  // navegador, mas só vão ao servidor no Salvar ou no Aplicar; Cancelar volta ao que estava ao entrar (ou ao último
  // Salvar). Fora do Editar (arrastar sem entrar nele, a cortina, a cadeira), tudo continua indo na hora.
  let rascunho = null; // o retrato do que está no servidor, enquanto se edita
  const pendente = () => rascunho !== null && JSON.stringify(retrato()) !== rascunho;
  function enviarAgora() {
    clearTimeout(esperaDoEnvio);
    if (!conta || soVer) return;
    envioPendente = true;
    pedir('PUT', ROTA, retrato()).then(() => dizer('Guardado no servidor.')).catch((e) => dizer('Não guardou: ' + e.message)).finally(() => { envioPendente = false; });
  }
  function comecarRascunho() { rascunho = JSON.stringify(retrato()); relatar(); }
  function salvarRascunho() { if (rascunho === null) return; enviarAgora(); rascunho = JSON.stringify(retrato()); relatar(); }
  function aplicarRascunho() { if (rascunho === null) return; if (pendente()) enviarAgora(); rascunho = null; relatar(); }
  function cancelarRascunho() {
    if (rascunho === null) return;
    const volta = rascunho; rascunho = null;
    if (JSON.stringify(retrato()) !== volta) { vestirEGuardar(volta); anotar(); }
    relatar();
  }
  window.rascunhoDoTeste = () => ({ ativo: rascunho !== null, pendente: pendente() }); // para o teste
  // A página só oferece o Duplicar quando o servidor diz que aceita cópias (um servidor antigo recusaria a arrumação
  // inteira). Sem servidor (a página de teste), pode.
  let PODE_COPIAR = !MODO_APP || window.parent === window; // (aberta sozinha, para teste: pode)
  enviar = () => {
    anotar();
    relatar();
    if (!conta || soVer || rascunho !== null) return; // no rascunho, só no Salvar ou no Aplicar
    clearTimeout(esperaDoEnvio);
    envioPendente = true;
    esperaDoEnvio = setTimeout(() => { pedir('PUT', ROTA, retrato()).then(() => dizer('Entrou como ' + conta.nome + ' (conta ' + conta.id + '). Guardado no servidor.')).catch((e) => dizer('Não guardou: ' + e.message)).finally(() => { envioPendente = false; }); }, 700);
  };
  async function carregarMeu() {
    const resposta = await pedir('GET', ROTA), { arrumacao, copias } = resposta;
    PODE_COPIAR = !!copias;
    // ainda não tinha: o que está na tela vira o dele. NO SALÃO, o de fábrica (relato dele, 10/11/2026: "estou em duas
    // comunidades e elas estão exatamente iguais"): o que está na tela veio do navegador, e a chave dele ('syden-salao-…') é
    // a mesma para todas as comunidades; a primeira vez que alguém que arruma abria o salão de uma comunidade nova, o salão
    // de OUTRA comunidade era gravado nela.
    if (arrumacao) vestir(arrumacao); else { if (CENA === 'salao') voltarAoDeFabrica(); enviar(); }
    marcarBase(); // desfazer não volta para antes do que veio do servidor
    if (rascunho !== null) rascunho = JSON.stringify(retrato());
    dizer('Entrou como ' + conta.nome + ' (conta ' + conta.id + ').');
    await pedirCoelho(resposta);
  }
  // O COELHO DE QUEM MORA (10/11/2026, "O COELHO DE CADA UM"): o servidor manda, com a arrumação, o coelho de quem mora (a
  // receita do criador e o coelho pronto); quem sabe ler a receita é o app (coelho/receita.ts, receitaDe), que devolve
  // { coelho }. O "arrumado" espera por ele (até 3 s): o quarto não aparece com o coelho de outro e troca um instante depois.
  let esperaDoCoelho = null;
  function pedirCoelho(dono) {
    if (CENA !== 'quarto' || !MODO_APP || window.parent === window || !dono || !('coelho' in dono || 'avatarPronto' in dono)) return Promise.resolve();
    return new Promise((ok) => {
      esperaDoCoelho = ok;
      window.parent.postMessage({ syden: 'quarto', coelhoDe: { coelho: dono.coelho ?? null, avatarPronto: dono.avatarPronto ?? null } }, location.origin);
      setTimeout(ok, 3000);
    });
  }
  // O SALÃO MUDOU (salao:mudou): relê. O aviso chega também para quem mudou; aí a arrumação lida é a mesma da tela, e o
  // desfazer dele continua valendo.
  async function reler() {
    const resposta = await pedir('GET', ROTA), { arrumacao } = resposta;
    pedirCoelho(resposta); // (o coelho muda pela Aparência: o quarto aberto atrás relê, quartoMudou.ts)
    // (quem está com um rascunho aberto não é atropelado pela mudança de outra pessoa)
    if (!arrumacao || envioPendente || arrastando || viva || rascunho !== null) return;
    vestir(arrumacao);
    if (JSON.stringify(retrato()) !== retratoAtual) marcarBase();
  }
  campo('entrar').onclick = async () => {
    const api = campo('api').value.replace(/[/]+$/, '');
    try {
      const r = await fetch(api + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: campo('nome').value, password: campo('senha').value }) });
      const j = await r.json();
      if (!r.ok) throw Object.assign(new Error(j.error || 'erro ' + r.status), { status: r.status });
      conta = { api, token: j.token, nome: j.user.username, id: j.user.id };
      try { localStorage.setItem('syden-teste-conta', JSON.stringify(conta)); } catch { /* só nesta visita */ }
      await carregarMeu();
    } catch (e) { dizer('Não entrou: ' + e.message); }
  };
  let meu = null;
  const modoVisita = (dono) => {
    soVer = !!dono;
    botoesDaParede(); botaoDaCor();
    for (const id of ['girar', 'inicial', 'tipo-janela', 'janela', 'cortina', 'vista']) campo(id).disabled = soVer || (id === 'janela' && !TIPOS_JANELA[JAN.tipo].abre) || (id === 'cortina' && !TIPOS_JANELA[JAN.tipo].cortina);
    campo('voltar').hidden = !soVer;
    tela.style.cursor = soVer ? 'default' : 'grab';
    document.body.dataset.visita = soVer ? dono : '';
  };
  campo('visitar').onclick = async () => {
    if (!conta) { dizer('Entre numa conta primeiro.'); return; }
    try {
      const j = await pedir('GET', '/api/quarto/' + encodeURIComponent(campo('visitar-id').value.trim()));
      if (!soVer) meu = retrato();
      const quem = j.dono.nomeDeExibicao || j.dono.username;
      modoVisita(quem); if (j.arrumacao) vestir(j.arrumacao); else document.getElementById('inicial').onclick(); modoVisita(quem);
      dizer('Visitando o quarto de ' + quem + ' (só olhar).');
    } catch (e) { dizer('Não deu para visitar: ' + e.message); }
  };
  campo('voltar').onclick = () => { modoVisita(null); if (meu) vestir(meu); meu = null; dizer(conta ? 'De volta ao seu quarto, ' + conta.nome + '.' : ''); };
  window.visitaDoTeste = () => ({ soVer, conta: conta && { nome: conta.nome, id: conta.id }, retrato: retrato(), estado, pose: coelho.pose, destino: coelho.destino }); // para o teste
  if (conta && !MODO_APP) { campo('api').value = conta.api; carregarMeu().catch((e) => dizer('A conta guardada não respondeu: ' + e.message)); }

  // O que a barra de arrumar do app precisa saber para mostrar o que está escolhido.
  function relatar() {
    if (!MODO_APP || window.parent === window) return;
    window.parent.postMessage({ syden: 'quarto', arrumacao: { desfazer: historico.length > 0, refazer: refeitos.length > 0, pendente: pendente(), rascunho: rascunho !== null, copias: PODE_COPIAR, presentes: presentes(), selecao: selecao?.chave ?? null, janela: JAN.tipo, vista, tapete: CORES.tapete ?? 'salvia', ...(CENA === 'quarto' && { planta: PLANTA, corDaParede: CORES.parede ?? 'creme', corDoPiso: CORES.piso ?? 'mel' }), opcoes: Object.fromEntries(Object.keys(OPCOES_PAREDE).map((id) => [id, opcaoDe(id)])), moveis: { ...Object.fromEntries(Object.keys(INICIAL).filter(podeGuardar).map((id) => [id, !!ARR[id]])), ...(CENA === 'quarto' && GATO.sentado && { gato: temPet() }) }, parede: Object.fromEntries(Object.keys(ITENS_PAREDE).map((id) => [id, !!NA_PAREDE[id]])) } }, location.origin);
  }
  // As figuras da barra (sem texto, para não pedir tradução): o recorte de cada objeto da parede, e a cor de cada tapete.
  function figurasDaBarra() {
    const miniaturas = {};
    const recorte = (dia) => {
      let x0 = W, y0 = W, x1 = 0, y1 = 0;
      for (let k = 0; k < W * W; k++) if (dia[k * 4 + 3] > 127) { const x = k % W, y = (k / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
      const d = new ImageData(c.width, c.height);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = (y * W + x) * 4, j = ((y - y0) * c.width + (x - x0)) * 4; for (let q = 0; q < 4; q++) d.data[j + q] = dia[k + q]; }
      c.getContext('2d').putImageData(d, 0, 0);
      return c.toDataURL();
    };
    // (só o NÚCLEO do objeto: o recorte traz pedaços da parede e da sombra em volta — o fone parecia "com pedaços da
    // parede" no catálogo, relato dele de 16/10/2026)
    const soNucleo = (T2) => { const nuc = nucleoDe(T2), d = new Uint8ClampedArray(T2.dia); for (let k = 0; k < W * W; k++) if (!nuc[k]) d[k * 4 + 3] = 0; return d; };
    for (const [id, T2] of Object.entries(TEXTURAS_PAREDE)) miniaturas[id] = recorte(soNucleo(espiado(T2)));
    // a cor média do tapete pintado, tingida em cada uma
    const media = mediaDoTapete();
    const cores = Object.fromEntries(Object.entries(CORES_DO_TAPETE).map(([id, cor]) => [id, 'rgb(' + (id === 'salvia' ? media : tingirPixel(media[0], media[1], media[2], cor)).map(Math.round).join(',') + ')']));
    // e o primeiro desenho de cada objeto de cima
    const deCima = {};
    // (do desenho INTEIRO, preparado como na cena: na cena eles vão pela metade, no tamanho de verdade, e ampliados no
    // catálogo pareciam borrados — relato dele de 16/10/2026)
    for (const [id, vs] of Object.entries(OBJ_VISTAS)) {
      const v0 = im['obj-' + id + '0'] ? pecaDeImagem(im['obj-' + id + '0'], id) : espiar(vs, 0), [x0, y0, x1, y1] = v0.caixa, c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0;
      const d = new ImageData(c.width, c.height);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = (y * W + x) * 4, j = ((y - y0) * c.width + (x - x0)) * 4; for (let q = 0; q < 4; q++) d.data[j + q] = v0.movel[k + q]; }
      c.getContext('2d').putImageData(d, 0, 0);
      deCima[id] = c.toDataURL();
    }
    // e as opções de cada objeto que tem (o pôster): o recorte de cada uma
    const opcoes = Object.fromEntries(Object.entries(OPCOES_PAREDE).map(([id, ops]) => [id, Object.fromEntries(Object.entries(ops).map(([nome, o]) => [nome, recorte(soNucleo(espiado(o)))]))]));
    // e cada móvel que se pode guardar: a vista de fábrica dele (ou o recorte da pintura, como o tapete)
    const moveis = {};
    // OS IGUAIS COM NÚMERO DO SALÃO (cadeira, cadeira-2, -3 e -4; sofa e sofa-2…) são a MESMA peça, só com outro giro na
    // arrumação de fábrica: a figura de todos é a do primeiro, e o catálogo os junta num cartão só (relato dele, 10/11/2026:
    // "a mesma cadeira foi disponibilizada como 4 objetos diferentes, sendo que é a mesma cadeira em ângulos diferentes").
    const igualDe = (id) => { const b = id.replace(/-\d+$/, ''); return b !== id && INICIAL[b] && VISTAS[b] ? b : id; };
    // (todos, desde 16/10/2026: no catálogo do Editar, o que já está no quarto ganha uma cópia; os que se guardam vão
    // também em "guardaveis", a lista de antes)
    for (const id of Object.keys(INICIAL)) { const ig = igualDe(id), fonte = espiar(VISTAS[ig], INICIAL[ig].lado)?.movel ?? pecas[id]?.movel ?? (id === 'pufe' ? pecas[(varianteDoPufe() ?? pufes[0])?.id]?.movel : null); if (fonte) moveis[id] = recorte(fonte); } // (o pufe mora nas variantes de luz dele)
    const guardaveis = Object.keys(INICIAL).filter((id) => podeGuardar(id) && moveis[id]);
    // e cada tipo de janela (com a cortina, na que tem): a barra mostra a figura de cada uma, e não um botão que troca às
    // cegas (relato dele, 16/10/2026: o "Janela" trocava o tipo, e só a original tem cortina e abre)
    const janelas = {};
    for (const [t, T2] of Object.entries(TIPOS_JANELA)) {
      if (!T2.dia) continue;
      const d = new Uint8ClampedArray(T2.dia);
      // o vidro vem na cor-máscara (magenta): na figura, um céu claro
      for (let k = 0; k < W * W; k++) if (d[k * 4 + 3] > 127 && ((T2.vidro && T2.vidro[k * 4] > 127) || (d[k * 4] > 200 && d[k * 4 + 1] < 80 && d[k * 4 + 2] > 200))) { d[k * 4] = 168; d[k * 4 + 1] = 206; d[k * 4 + 2] = 232; }
      if (T2.cortinaDia) for (let k = 0; k < W * W; k++) if (T2.cortinaDia[k * 4 + 3] > 127) for (let q = 0; q < 4; q++) d[k * 4 + q] = T2.cortinaDia[k * 4 + q];
      janelas[t] = recorte(d);
    }
    // A PAREDE E O PISO (06/11/2026): um pedaço de cada um, na cor; e a PLANTA, a casca dela de dia, pequena
    let comodo;
    if (CENA === 'quarto') {
      const pedaco = (x0, y0, w, h, regiao, f) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h; const d = new ImageData(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y0 + y) * W + x0 + x, j = (y * w + x) * 4; for (let q = 0; q < 3; q++) d.data[j + q] = Math.min(255, semDia[k * 4 + q] * (f && regiaoDaCor[k] === regiao ? f[q] : 1)); d.data[j + 3] = 255; }
        c.getContext('2d').putImageData(d, 0, 0); return c.toDataURL();
      };
      const paredes = Object.fromEntries(Object.keys(CORES_DA_PAREDE).map((id) => [id, pedaco(150, 140, 32, 32, 1, fatorDaCor(CORES_DA_PAREDE, id, mediaDaParede))]));
      const pisos = Object.fromEntries(Object.keys(CORES_DO_PISO).map((id) => [id, pedaco(240, 360, 40, 32, 2, fatorDaCor(CORES_DO_PISO, id, mediaDoPiso))]));
      const plantas = {};
      for (const pl of Object.keys(PLANTAS)) {
        const img = im['sem-dia' + (pl === 'quadrado' ? '' : '-' + pl)], px = dados(img), fundo = fundoDe(px);
        const c = document.createElement('canvas'); c.width = c.height = 64; const d = new ImageData(W, W);
        for (let k = 0; k < W * W; k++) { for (let q = 0; q < 3; q++) d.data[k * 4 + q] = px[k * 4 + q]; d.data[k * 4 + 3] = fundo[k] ? 0 : 255; }
        const g0 = document.createElement('canvas'); g0.width = g0.height = W; g0.getContext('2d').putImageData(d, 0, 0);
        const gc = c.getContext('2d'); gc.imageSmoothingEnabled = true; gc.drawImage(g0, 16, 0, 480, 480, 0, 0, 64, 64);
        plantas[pl] = c.toDataURL();
      }
      comodo = { paredes, pisos, plantas };
    }
    // e as quatro camas (liberadas, 20/10/2026), na posição de fábrica: a barrinha da cama mostra a figura de cada uma
    const camas = VISTAS.cama && CAMAS.length > 1 ? Object.fromEntries(CAMAS.map((nome) => [nome, recorte(espiar(vistasDaCama(nome), INICIAL.cama?.lado ?? 0).movel)])) : null;
    // O BICHO DO QUARTO (o gato): a pose sentada de frente, como um móvel que se guarda e se põe (alternarPet)
    if (CENA === 'quarto' && GATO.sentado?.sudeste) {
      const q = GATO.sentado.sudeste[0], c = document.createElement('canvas'); c.width = q.w; c.height = q.h;
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(q.px), q.w, q.h), 0, 0);
      moveis.gato = c.toDataURL(); guardaveis.push('gato');
    }
    // AS VISTAS DA JANELA (relato dele, 09/11/2026: "não tínhamos umas 4 variações de cenário da janela? eu só consigo abrir e
    // fechar a janela"): as quatro paisagens de ../janela/ já trocavam, mas só pelo botão "Vista" da página de teste. Agora
    // são figuras na aba Janela do Editar e no "…" da janela, como as cores do tapete: a paisagem de dia, espelhada como
    // aparece pelo vidro. Valem para todos os tipos de janela e moram em "vista" na arrumação (o servidor já guardava).
    const vistas = CENA === 'quarto' ? Object.fromEntries(vistasDia.map((v, n) => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 160; const d = new ImageData(128, 160);
      for (let y = 0; y < 160; y++) for (let x = 0; x < 128; x++) for (let q = 0; q < 4; q++) d.data[(y * 128 + x) * 4 + q] = q === 3 ? 255 : v[(y * 128 + 127 - x) * 4 + q];
      c.getContext('2d').putImageData(d, 0, 0);
      return [String(n), c.toDataURL()];
    })) : null;
    return { miniaturas, cores, ordem: Object.keys(ITENS_PAREDE), deCima, opcoes, moveis, guardaveis, janelas, ...(vistas && { vistas }), ...(comodo && { comodo }), ...(camas && { camas }) };
  }

  // ============================== A BARRINHA DO QUE ESTÁ ESCOLHIDO (16/10/2026) ==============================
  // Da referência de interface dele: no Editar, o que se toca (o móvel, o objeto da parede, a janela, o objeto de cima)
  // fica ESCOLHIDO, com o contorno claro, e ganha em cima dele uma barrinha com o que se faz com ELE: girar, tirar, as
  // opções (a cor do tapete, a arte do pôster, o tipo de janela) e, na janela, a cortina e abrir. Antes o Girar ficava na
  // barra do app e girava "o último móvel tocado", o que ninguém adivinha. Os nomes (dica e leitor de tela) vêm do app.
  let ROTULOS = { cor: 'Escolher a cor', mover: 'Mover', girar: 'Girar', tirar: 'Tirar', duplicar: 'Duplicar', opcoes: 'Opções', cortina: 'Cortina', janela: 'Janela', sobre: 'Sobre', banheiro: 'Porta do banheiro', fechar: 'Fechar' };
  const barrinha = document.getElementById('barrinha');
  let opcoesAbertas = false, FIGURAS = null;
  const figurasCache = () => (FIGURAS ??= figurasDaBarra());
  window.figurasDoTeste = () => figurasCache(); // para o teste
  const ICONES = {
    mover: '<path d="M12 2v20"/><path d="m15 19-3 3-3-3"/><path d="m19 9 3 3-3 3"/><path d="M2 12h20"/><path d="m5 9-3 3 3 3"/><path d="m9 5 3-3 3 3"/>',
    duplicar: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    girar: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    tirar: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
    opcoes: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    cortina: '<path d="M3 3h18"/><path d="M5 3v18c2.5-1.5 4-5 4-9S7.5 4.5 5 3"/><path d="M19 3v18c-2.5-1.5-4-5-4-9s1.5-7.5 4-9"/>',
    janela: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18"/><path d="M4 12h16"/>',
    sobre: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  };
  function escolhaEm(k) {
    const uo = donoObj[k];
    if (uo && EM_CIMA[uo]) return 'o' + uo;
    if (dono[k] === 'cadeira' || ARR[dono[k]]) return 'm' + dono[k];
    if (naParede[k] && !dono[k]) return 'p' + ordemDaParede[naParede[k] - 1];
    if (naJanela[k] && !dono[k]) return 'j';
    return null;
  }
  function selecionar(chave) {
    if ((selecao?.chave ?? null) === (chave ?? null)) return;
    selecao = chave ? { chave, caixa: null, cena: null } : null; opcoesAbertas = false;
    if (chave?.[0] === 'm') escolher(chave.slice(1));
    montarBarrinha(); desenhar();
    relatar(); // os atalhos do editor do app acendem com algo escolhido
  }
  window.selecaoDoTeste = () => selecao && selecao.chave; // para o teste
  window.selecionarDoTeste = (chave) => selecionar(chave); // para o teste
  // No Editar, tocar escolhe (antes de os outros pegarem o clique: o objeto da parede o segura só para ele).
  tela.addEventListener('pointerdown', (e) => { if (EDITANDO && !soVer) selecionar(escolhaEm(pixelDo(e))); }, true);
  const botaoDaBarrinha = (nome, acao, { pressionado, desligado } = {}) => {
    const b = document.createElement('button');
    b.type = 'button'; b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONES[nome] + '</svg>';
    b.setAttribute('aria-label', ROTULOS[nome]); b.title = ROTULOS[nome]; b.dataset.acao = nome;
    if (pressionado !== undefined) b.setAttribute('aria-pressed', String(!!pressionado));
    b.disabled = !!desligado;
    b.onclick = (ev) => { ev.stopPropagation(); acao(); };
    return b;
  };
  const figuraDaBarrinha = (conteudo, ligada, acao) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-pressed', String(!!ligada));
    if (typeof conteudo === 'string') { const im = document.createElement('img'); im.src = conteudo; im.alt = ''; b.append(im); } else b.append(conteudo);
    b.onclick = (ev) => { ev.stopPropagation(); acao(); montarBarrinha(); };
    return b;
  };
  // A COR LIVRE do tapete no "…" (10/11/2026): o seletor de cor do sistema, invisível por cima de uma bola de arco-íris (a cor
  // escolhida, quando é a livre). A bola segue o ponteiro na hora; a cena recebe no máximo uma cor a cada 120 ms, a última.
  const hexDe = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  function corLivreDaBarrinha() {
    const livre = ehCorLivre(CORES.tapete), rot = document.createElement('label');
    rot.className = 'cor-livre'; rot.title = ROTULOS.cor; rot.setAttribute('aria-pressed', String(livre));
    const bola = document.createElement('span'); bola.className = 'cor'; if (livre) bola.style.background = CORES.tapete;
    const ent = document.createElement('input'); ent.type = 'color'; ent.setAttribute('aria-label', ROTULOS.cor);
    const css = figurasCache().cores[CORES.tapete ?? 'salvia'];
    ent.value = livre ? CORES.tapete : css ? hexDe(css.slice(4, -1).split(',').map(Number)) : '#a3b384';
    let espera = null, ultima = null;
    const mandar = () => { clearTimeout(espera); espera = null; if (ultima) escolherCorDoTapete(ultima); ultima = null; };
    ent.addEventListener('input', () => { ultima = ent.value.toLowerCase(); bola.style.background = ultima; rot.setAttribute('aria-pressed', 'true'); espera ??= setTimeout(mandar, 120); });
    ent.addEventListener('change', () => { ultima = ent.value.toLowerCase(); mandar(); montarBarrinha(); });
    ent.addEventListener('click', (ev) => ev.stopPropagation());
    rot.append(bola, ent);
    return rot;
  }
  function montarBarrinha() {
    const ch = selecao?.chave;
    if (!ch) { barrinha.hidden = true; barrinha.replaceChildren(); return; }
    const tipo = ch[0], id = ch.slice(1), botoesB = [], opcoes = [];
    // mover, girar, tirar, duplicar e "…" (a ordem da referência dele)
    if (tipo !== 'j' && !ehCadeiraDoPc(ch.slice(1))) botoesB.push(botaoDaBarrinha('mover', () => (movendo ? pararDeMover() : comecarAMover()), { pressionado: !!movendo }));
    if (tipo === 'm') {
      if (tipoDe(id) !== 'pufe') botoesB.push(botaoDaBarrinha('girar', () => { escolher(id); girar(); }));
      if (podeTirar(ch)) botoesB.push(botaoDaBarrinha('tirar', () => tirarEscolhido()));
      if (podeDuplicar(ch)) botoesB.push(botaoDaBarrinha('duplicar', () => duplicarEscolhido()));
      if (tipoDe(id) === 'cama') for (const [nome, src] of Object.entries(figurasCache().camas ?? {})) opcoes.push(figuraDaBarrinha(src, camaEscolhida() === nome, () => escolherCama(nome)));
      // O CANAL DA TV NO EDITAR DO SALÃO (10/11/2026): com o GIF da comunidade, o "…" da TV mostra as duas telas em figura, o
      // pôr do sol (o padrão) e a capa animada; a escolha é a mesma do botão direito e vai com a arrumação.
      if (id === 'tv' && CENA === 'salao' && GIF_DA_COMUNIDADE) for (const canal of ['tv', 'comunidade']) {
        opcoes.push(figuraDaBarrinha(figuraDoCanal(canal), canalDaTvAgora() === canal && !telasDesligadas.has('tv'), () => {
          canalDaTv = canal; telasDesligadas.delete('tv'); assinaturaCena = ''; enviar(); desenhar(); montarBarrinha();
        }));
      }
      if (tipoDe(id) === 'tapete') for (const [cor, css] of Object.entries(figurasCache().cores)) {
        const bola = document.createElement('span'); bola.className = 'cor'; bola.style.background = css;
        opcoes.push(figuraDaBarrinha(bola, (CORES.tapete ?? 'salvia') === cor, () => escolherCorDoTapete(cor)));
      }
      if (tipoDe(id) === 'tapete') opcoes.push(corLivreDaBarrinha());
    } else if (tipo === 'p') {
      botoesB.push(botaoDaBarrinha('tirar', () => tirarEscolhido()));
      if (podeDuplicar(ch)) botoesB.push(botaoDaBarrinha('duplicar', () => duplicarEscolhido()));
      if (OPCOES_PAREDE[id] && Object.keys(OPCOES_PAREDE[id]).length > 1) for (const [nome, src] of Object.entries(figurasCache().opcoes[tipoDe(id)] ?? {})) opcoes.push(figuraDaBarrinha(src, opcaoDe(id) === nome, () => escolherOpcao(id, nome)));
    } else if (tipo === 'o') {
      botoesB.push(botaoDaBarrinha('girar', () => { const o = EM_CIMA[id]; if (o) { EM_CIMA = { ...EM_CIMA, [id]: { ...o, lado: (o.lado + 1) % 4 } }; guardarObjetos(); desenhar(); } }));
      botoesB.push(botaoDaBarrinha('tirar', () => tirarEscolhido()));
      if (podeDuplicar(ch)) botoesB.push(botaoDaBarrinha('duplicar', () => duplicarEscolhido()));
    } else if (tipo === 'j') {
      const T = TIPOS_JANELA[JAN.tipo];
      if (T.cortina) botoesB.push(botaoDaBarrinha('cortina', () => trocarCortina(), { pressionado: fechada }));
      // abrir com as cortinas fechadas não se veria: abre-se a cortina antes
      if (T.abre) botoesB.push(botaoDaBarrinha('janela', () => trocarJanela(), { pressionado: aberta, desligado: fechada }));
      const janelas = figurasCache().janelas ?? {};
      if (Object.keys(janelas).length > 1) for (const [t2, src] of Object.entries(janelas)) opcoes.push(figuraDaBarrinha(src, JAN.tipo === t2, () => { mudarJanela({ ...JAN, tipo: t2 }); selecao && (selecao.cena = null); }));
      // e a paisagem do lado de fora (as figuras de figurasDaBarra)
      for (const [n, src] of Object.entries(figurasCache().vistas ?? {})) opcoes.push(figuraDaBarrinha(src, vista === Number(n), () => escolherVista(Number(n))));
    }
    // o cartão da peça (o mesmo do clique fora do Editar), para as que têm função também
    const dd = chaveDoDetalhe(ch);
    if (dd) botoesB.push(botaoDaBarrinha('sobre', () => detalhar(dd[0], dd[1])));
    if (opcoes.length) botoesB.push(botaoDaBarrinha('opcoes', () => { opcoesAbertas = !opcoesAbertas; montarBarrinha(); }, { pressionado: opcoesAbertas }));
    const linha = document.createElement('div'); linha.className = 'botoes'; linha.append(...botoesB);
    const partes = [linha];
    if (opcoesAbertas && opcoes.length) { const o = document.createElement('div'); o.className = 'opcoes'; o.append(...opcoes); partes.push(o); }
    barrinha.replaceChildren(...partes);
    barrinha.hidden = !botoesB.length;
  }
  // Em cima do escolhido, centrada; sem espaço em cima (o alto da cena), vai para baixo dele.
  function posicionarBarrinha(sel) {
    if (!sel || !sel.caixa || !barrinha.childElementCount) { if (!barrinha.hidden && (!sel || !sel.caixa)) barrinha.style.visibility = 'hidden'; return; }
    barrinha.style.visibility = '';
    const rt = tela.getBoundingClientRect(), rm = barrinha.parentElement.getBoundingClientRect(), esc = rt.width / W, [x0, y0, x1, y1] = sel.caixa;
    const cx = rt.left + ((x0 + x1) / 2) * esc, topo = rt.top + y0 * esc, base = rt.top + y1 * esc, h = barrinha.offsetHeight, w = barrinha.offsetWidth;
    const embaixo = topo - h - 6 < 4;
    const x = Math.max(w / 2 + 4, Math.min(innerWidth - w / 2 - 4, cx));
    barrinha.style.left = x - rm.left + 'px';
    barrinha.style.top = (embaixo ? base + 6 : topo - h - 6) - rm.top + 'px';
    barrinha.style.transform = 'translateX(-50%)';
  }
  addEventListener('resize', () => { if (selecao) desenhar(); });

  // ============================== O ESTADO DE CADA OBJETO, NO BOTÃO DIREITO (16/10/2026) ==============================
  // O esquerdo usa a função (abre o Explorar, o Dia e noite, a Aparência…); o direito muda o objeto: a janela abre,
  // depois fecha a cortina, depois volta; o abajur apaga e acende; o guarda-roupa abre e fecha as portas; o computador,
  // a TV e o fliperama ligam e desligam a tela. No Editar vale igual.
  function alternarEstado(k) {
    const podeArrumar = !soVer;
    if (naJanela[k] && !dono[k]) {
      if (!podeArrumar) return false;
      const T = TIPOS_JANELA[JAN.tipo];
      // (fechada com a cortina aberta → aberta → cortina fechada → de volta)
      if (fechada) trocarCortina();
      else if (aberta) { trocarJanela(); if (T.cortina) trocarCortina(); }
      else if (T.abre) trocarJanela();
      else if (T.cortina) trocarCortina();
      else return false;
      return true;
    }
    const d = dono[k], tipo = d ? tipoDe(d) : '';
    if (tipo === 'abajur' && CENA === 'quarto' && podeArrumar) { abajurApagado = !abajurApagado; assinaturaCena = ''; enviar(); desenhar(); return true; }
    // o ventilador: desligado → ligado → oscilando → desligado (vai com a arrumação, em "cores")
    if (tipo === 'ventilador' && CENA === 'quarto' && podeArrumar) {
      const e = estadoDoVentilador(d), prox = e === null ? 'ligado' : e === 'ligado' ? 'oscilando' : null, novo = { ...CORES };
      if (prox) novo[d] = prox; else delete novo[d];
      CORES = novo; guardarCores(); desenhar(); return true;
    }
    if (d === 'guarda-roupa' && VISTAS_ABERTO && podeArrumar) { guardaRoupaAberto = !guardaRoupaAberto; gavetasPedidas = false; desenhar(); return true; }
    if (d === 'mesa' && CENA === 'quarto') { conteudo = conteudoAgora() === 'desligada' ? 'conversa' : 'desligada'; assinaturaCena = ''; desenhar(); return true; }
    if (d === 'ilha') { fogaoAceso = !fogaoAceso; assinaturaCena = ''; desenhar(); return true; }
    // A TV troca de canal (o ao vivo primeiro, havendo) e, depois do último, desliga; desligada, volta ao primeiro.
    if (CENA === 'salao' && DESLIGAVEIS_DO_SALAO.includes(d) && !podeArrumar) return false;
    if (d === 'jukebox' && CENA === 'salao') {
      if (telasDesligadas.has('jukebox')) telasDesligadas.delete('jukebox'); else telasDesligadas.add('jukebox');
      assinaturaCena = ''; enviar(); desenhar(); return true;
    }
    if (d === 'tv') {
      const ciclo = [...(AO_VIVO ? ['ao-vivo'] : []), ...canaisDaTv()], i = ciclo.indexOf(canalDaTvAgora());
      if (telasDesligadas.has('tv')) { telasDesligadas.delete('tv'); canalDaTv = ciclo[0]; }
      else if (i === ciclo.length - 1) telasDesligadas.add('tv');
      else canalDaTv = ciclo[i + 1];
      assinaturaCena = ''; if (CENA === 'salao') enviar(); desenhar(); return true;
    }
    if (d === 'fliperama') { if (telasDesligadas.has(d)) telasDesligadas.delete(d); else telasDesligadas.add(d); assinaturaCena = ''; if (CENA === 'salao') enviar(); desenhar(); return true; }
    return false;
  }
  window.estadoDoTeste = () => ({ ventiladores: Object.fromEntries(Object.keys(ARR).filter((id) => tipoDe(id) === 'ventilador').map((id) => [id, estadoDoVentilador(id)])), abajurApagado, guardaRoupaAberto, conteudo, telas: [...telasDesligadas], canalDaTv: canalDaTvAgora(), fogaoAceso, cortina: fechada, aberta }); // para o teste
  window.pixelDoVentiladorDoTeste = (id = 'ventilador') => { for (let k = 0; k < W * W; k++) if (dono[k] === id) return [k % W, (k / W) | 0]; return null; }; // para o teste
  // (o botão direito não pega, não arrasta nem escolhe: só o menu de contexto, logo abaixo, o atende)
  addEventListener('pointerdown', (e) => { if (e.target === tela && e.button !== 0) e.stopImmediatePropagation(); }, true);
  tela.addEventListener('contextmenu', (e) => {
    e.preventDefault(); // nunca o menu do navegador em cima da cena
    if (movendo || arrastando || objPego || paredePega || janelaPega) return;
    alternarEstado(pixelDo(e));
  });

  // ============================== DUPLICAR, TIRAR, MOVER E PÔR (16/10/2026, o layout dele) ==============================
  // "Tudo pode duplicar" (decisão dele): a cópia de um móvel vai para a casa livre mais perto dele; a de um objeto da
  // parede, para o lado dele na mesma parede; a de um objeto de cima, para perto dele no mesmo tampo. TIRAR a cópia a
  // apaga; tirar o original o guarda (como antes). MOVER (G) leva o escolhido com o ponteiro até o próximo clique.
  const MAX_PECAS = 80; // o servidor aceita até 80 móveis e 80 objetos da parede
  const novoIdDe = (tipo, tem) => { for (let n = 2; ; n++) if (!tem[tipo + '~' + n]) return tipo + '~' + n; };
  const temDesenho = (tipo) => !!VISTAS[tipo] || tipo === 'tapete' || tipo === 'pufe';
  function podeDuplicar(ch) {
    if (!PODE_COPIAR || soVer || !ch) return false;
    const t = ch[0], id = ch.slice(1), tipo = tipoDe(id);
    if (t === 'm') return !ehCadeiraDoPc(tipo) && !!ARR[id] && temDesenho(tipo) && Object.keys(ARR).length < MAX_PECAS;
    if (t === 'p') return !!NA_PAREDE[id] && Object.keys(NA_PAREDE).length < MAX_PECAS;
    if (t === 'o') return !!EM_CIMA[id] && Object.keys(EM_CIMA).length < 60;
    return false;
  }
  const podeTirar = (ch) => !soVer && !!ch && (ch[0] === 'p' || ch[0] === 'o' || (ch[0] === 'm' && (ehCopia(ch.slice(1)) || podeGuardar(ch.slice(1)))));
  // A casa livre mais perto de c0 (a de fábrica, ou a do original): a mesma busca de pôr um móvel guardado de volta.
  function lugarLivre(id, c0, lado) {
    const base = encaixar(id, ...c0, lado), opcoes = [];
    for (let di = -N; di <= N; di++) for (let dj = -N; dj <= N; dj++) opcoes.push(encaixar(id, base[0] + di, base[1] + dj, lado));
    opcoes.sort((a, b) => Math.hypot(a[0] - base[0], a[1] - base[1]) - Math.hypot(b[0] - base[0], b[1] - base[1]));
    return opcoes.find((p) => !ocupa(p, id, lado)) ?? null;
  }
  function porCopiaDoMovel(tipo, perto) {
    if (!temDesenho(tipo) || Object.keys(ARR).length >= MAX_PECAS) return null;
    const id = novoIdDe(tipo, ARR), lado = (perto && ARR[perto] ? ARR[perto].lado : INI()[tipo]?.lado) ?? 0;
    const c0 = perto && ARR[perto] ? ARR[perto].c : INI()[tipo]?.c ?? [N / 2, N / 2];
    ARR[id] = { c: [...c0], lado };
    const c = lugarLivre(id, c0, lado);
    if (!c) { delete ARR[id]; dizer('Não há espaço livre para mais um.'); return null; }
    ARR[id] = { c, lado }; soltarFaiscas(peDe(id));
    guardar(); colidir(); assinaturaCena = ''; botoesDosMoveis(); decidir(); desenhar();
    return id;
  }
  function porCopiaNaParede(tipo, perto) {
    if (Object.keys(NA_PAREDE).length >= MAX_PECAS) return null;
    const id = novoIdDe(tipo, NA_PAREDE);
    if (perto && CORES[perto] && OPCOES_PAREDE[tipo]) { CORES = { ...CORES, [id]: CORES[perto] }; guardarCores(); }
    NA_PAREDE[id] = perto && NA_PAREDE[perto] ? { ...NA_PAREDE[perto] } : prenderNaParede(id, { parede: 'esquerda', v: 0, h: 0 });
    vestirOpcoes();
    // ao lado do original, na mesma parede e altura; senão, onde couber
    let lugar = null;
    if (perto && NA_PAREDE[perto]) {
      const it = ITENS_PAREDE[id], larg = it.ocupa[1] - it.ocupa[0] + 0.25;
      for (const dv of [larg, -larg, 2 * larg, -2 * larg, 3 * larg, -3 * larg]) { const P = prenderNaParede(id, { ...NA_PAREDE[perto], v: NA_PAREDE[perto].v + dv }); if (livreNaParede(id, P)) { lugar = P; break; } }
    }
    if (lugar) { mudarParede(id, lugar); botoesDaParede(); } else { delete NA_PAREDE[id]; alternarNaParede(id); }
    return NA_PAREDE[id] ? id : null;
  }
  function copiaDoObjeto(uid) {
    const o = EM_CIMA[uid]; if (!o || Object.keys(EM_CIMA).length >= 60) return null;
    const outros = Object.values(EM_CIMA).filter((x) => x.em === o.em);
    let lugar = [o.s, o.t];
    for (const [ds, dt] of [[0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22], [0.22, 0.22], [-0.22, -0.22]]) {
      const s2 = Math.min(0.9, Math.max(0.1, o.s + ds)), t2 = Math.min(0.9, Math.max(0.1, o.t + dt));
      if (outros.every((x) => Math.hypot(x.s - s2, x.t - t2) > 0.18)) { lugar = [s2, t2]; break; }
    }
    const novo = 'o' + Date.now().toString(36) + Math.floor(Math.random() * 36).toString(36);
    EM_CIMA = { ...EM_CIMA, [novo]: { ...o, s: lugar[0], t: lugar[1] } };
    guardarObjetos(); desenhar();
    return novo;
  }
  function duplicarEscolhido() {
    if (!selecao || !podeDuplicar(selecao.chave)) return;
    const t = selecao.chave[0], id = selecao.chave.slice(1);
    const novo = t === 'm' ? porCopiaDoMovel(tipoDe(id), id) : t === 'p' ? porCopiaNaParede(tipoDe(id), id) : copiaDoObjeto(id);
    if (novo) selecionar(t + novo);
  }
  function tirarCopiaDoMovel(id) {
    if (!ARR[id] || viva?.id === id || pegado === id) return;
    delete ARR[id];
    EM_CIMA = Object.fromEntries(Object.entries(EM_CIMA).filter(([, o]) => o.em !== id)); guardarObjetos();
    guardar(); colidir(); assinaturaCena = ''; botoesDosMoveis(); desenhar();
  }
  function tirarEscolhido() {
    if (!selecao || !podeTirar(selecao.chave)) return;
    const t = selecao.chave[0], id = selecao.chave.slice(1);
    selecionar(null);
    if (t === 'm') { if (ehCopia(id)) tirarCopiaDoMovel(id); else alternarMovel(id); }
    else if (t === 'p') { alternarNaParede(id); if (ehCopia(id) && CORES[id]) { const { [id]: _fora, ...resto } = CORES; CORES = resto; guardarCores(); } }
    else if (t === 'o') { const { [id]: _fora, ...resto } = EM_CIMA; EM_CIMA = resto; guardarObjetos(); desenhar(); }
  }
  // Pelo catálogo (a lateral do Editar): o original guardado volta; o que já está no quarto ganha uma cópia.
  function porDoCatalogo(grupo, tipo) {
    if (soVer) return;
    let novo = null;
    if (grupo === 'm' && tipo === 'gato') { if (!temPet()) alternarPet(); return; } // o bicho do quarto
    if (grupo === 'm' && INICIAL[tipo]) {
      if (!ARR[tipo]) { alternarMovel(tipo); novo = ARR[tipo] ? tipo : null; }
      else if (PODE_COPIAR) novo = porCopiaDoMovel(tipo, tipo);
    } else if (grupo === 'p' && ITENS_PAREDE[tipo]) {
      if (!NA_PAREDE[tipo]) { alternarNaParede(tipo); novo = NA_PAREDE[tipo] ? tipo : null; }
      else if (PODE_COPIAR) novo = porCopiaNaParede(tipo, tipo);
    } else if (grupo === 'o' && OBJ_VISTAS[tipo]) {
      const antes = new Set(Object.keys(EM_CIMA)); porObjeto(tipo); novo = Object.keys(EM_CIMA).find((u) => !antes.has(u)) ?? null;
    }
    if (novo && EDITANDO) selecionar(grupo + novo);
  }
  // TIRAR PELO CATÁLOGO (o item marcado sai, como a lixeira): o escolhido, se for desse tipo; senão a última cópia;
  // senão o original, guardado (o que tem função não se guarda: fica).
  function tirarDoCatalogo(grupo, ids) {
    if (soVer || !Array.isArray(ids)) return;
    if (grupo === 'm' && ids.includes('gato')) { if (temPet()) alternarPet(); return; } // o bicho do quarto
    const doTipo = (id) => ids.includes(tipoDe(id)), sel = selecao?.chave;
    const escolher1 = (todos) => (sel && sel[0] === grupo && todos.includes(sel.slice(1)) ? sel.slice(1) : todos.filter(ehCopia).pop() ?? [...todos].reverse().find((id) => grupo !== 'm' || podeGuardar(id)));
    if (grupo === 'm') {
      const alvo = escolher1(Object.keys(ARR).filter(doTipo)); if (!alvo) return;
      if (selecao && selecao.chave === 'm' + alvo) selecionar(null);
      if (ehCopia(alvo)) tirarCopiaDoMovel(alvo); else alternarMovel(alvo);
    } else if (grupo === 'p') {
      const alvo = escolher1(Object.keys(NA_PAREDE).filter(doTipo)); if (!alvo) return;
      if (selecao && selecao.chave === 'p' + alvo) selecionar(null);
      alternarNaParede(alvo);
      if (ehCopia(alvo) && CORES[alvo]) { const { [alvo]: _fora, ...resto } = CORES; CORES = resto; guardarCores(); }
    } else if (grupo === 'o') {
      const uids = Object.keys(EM_CIMA).filter((u) => ids.includes(EM_CIMA[u].tipo));
      const alvo = sel && sel[0] === 'o' && uids.includes(sel.slice(1)) ? sel.slice(1) : uids.pop(); if (!alvo) return;
      if (selecao && selecao.chave === 'o' + alvo) selecionar(null);
      const { [alvo]: _fora, ...resto } = EM_CIMA; EM_CIMA = resto; guardarObjetos(); desenhar();
    }
  }
  // Quantos de cada tipo estão no quarto (a lateral marca o que está posto, e quantas cópias).
  function presentes() {
    const conta = (ids) => { const r = {}; for (const id of ids) { const t = tipoDe(id); r[t] = (r[t] ?? 0) + 1; } return r; };
    return { m: conta(Object.keys(ARR)), p: conta(Object.keys(NA_PAREDE)), o: conta(Object.values(EM_CIMA).map((o) => o.tipo)) };
  }
  // MOVER: o escolhido segue o ponteiro (de casa em casa, só onde cabe) até o próximo clique.
  let movendo = null;
  function comecarAMover() {
    if (!EDITANDO || soVer || !selecao || movendo) return;
    const t = selecao.chave[0];
    if (t === 'j' || ehCadeiraDoPc(selecao.chave.slice(1))) return; // a janela e a cadeira já andam arrastando
    movendo = { chave: selecao.chave }; tela.style.cursor = 'move'; montarBarrinha(); desenhar();
  }
  function pararDeMover() {
    if (!movendo) return;
    const { chave } = movendo, t = chave[0], id = chave.slice(1);
    movendo = null; tela.style.cursor = '';
    if (t === 'm' && ARR[id]) { guardar(); colidir(); decidir(); }
    if (t === 'p' && NA_PAREDE[id]) mudarParede(id, NA_PAREDE[id]);
    if (t === 'o') guardarObjetos();
    assinaturaCena = ''; montarBarrinha(); desenhar();
  }
  window.movendoDoTeste = () => movendo && movendo.chave; // para o teste
  tela.addEventListener('pointermove', (e) => {
    if (!movendo) return;
    const t = movendo.chave[0], id = movendo.chave.slice(1);
    if (t === 'm' && ARR[id]) {
      const [u, v] = uvDoPonteiro(e), { lado } = ARR[id], c = encaixar(id, u, v, lado);
      if ((c[0] !== ARR[id].c[0] || c[1] !== ARR[id].c[1]) && !ocupa(c, id, lado)) { ARR[id] = { c, lado }; assinaturaCena = ''; desenhar(); }
    } else if (t === 'p' && NA_PAREDE[id]) {
      const p = naParedeDo(e), it = ITENS_PAREDE[id], meio = (it.ocupa[0] + it.ocupa[1]) / 2;
      const novo = prenderNaParede(id, { parede: p.parede, v: Math.round((p.v - meio) * 4) / 4, h: NA_PAREDE[id].h });
      if (novo.parede !== NA_PAREDE[id].parede || novo.v !== NA_PAREDE[id].v) mudarParede(id, novo, true);
    } else if (t === 'o' && EM_CIMA[id]) {
      const tp = tampoDoPonteiro(e);
      if (tp && (tp.em !== EM_CIMA[id].em || Math.abs(tp.s - EM_CIMA[id].s) > 0.02 || Math.abs(tp.t - EM_CIMA[id].t) > 0.02)) { EM_CIMA = { ...EM_CIMA, [id]: { ...EM_CIMA[id], em: tp.em, s: +tp.s.toFixed(3), t: +tp.t.toFixed(3) } }; desenhar(); }
    }
  });
  // o clique que solta vem antes de todos os outros (senão ele também escolheria e pegaria o que está embaixo)
  addEventListener('pointerdown', (e) => { if (movendo && e.target === tela) { e.stopImmediatePropagation(); e.preventDefault(); pararDeMover(); } }, true);
  marcarBase(); // o ponto de partida do desfazer (sem servidor: o que está na tela; com, carregarMeu marca de novo)

  // ============================== NO APP (15/10/2026) ==============================
  // Dentro do QuartoNovo.tsx, o app manda por mensagem: as funções (o nome de cada uma, na língua de quem lê), se é noite
  // (o tema do app), o estado de quem mora aqui e a conta (para guardar a arrumação no servidor). O quarto devolve o
  // clique de cada função. Só mensagens da própria origem: o quarto mora no mesmo site que o app.
  if (MODO_APP) {
    conta = null;
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || e.source !== window.parent || e.data?.syden !== 'quarto') return;
      const d = e.data;
      if (d.funcoes) FUNCOES = d.funcoes;
      if (d.fecharGuardaRoupa && guardaRoupaAberto) { guardaRoupaAberto = false; gavetasPedidas = false; }
      if ('editando' in d) {
        const antes = EDITANDO; EDITANDO = !!d.editando; document.documentElement.classList.toggle('arrumando', EDITANDO); rotulo.hidden = true; realcar(null); if (EDITANDO) sairDoBanheiro();
        if (EDITANDO && !antes) comecarRascunho();
        // sair do Editar sem dizer como (o app fechou a barra): o que estava pendente vale, como no Aplicar
        if (!EDITANDO) { selecionar(null); pararDeMover(); if (rascunho !== null) aplicarRascunho(); }
      }
      // O CÓDIGO DO LAYOUT (pedido dele, 10/11/2026: "deveria ter código para compartilhar o layout, como já ocorre na configuração
      // dos coelhos"): o app pede o retrato (e o transforma no código "SYDL1-…"), ou manda um retrato colado, que se veste como um
      // Desfazer ao contrário (fica no rascunho do Editar até Aplicar). O salão não veste quarto e vice-versa.
      if (d.comando === 'exportar' && MODO_APP && window.parent !== window) window.parent.postMessage({ syden: 'quarto', layout: { cena: CENA, ...retrato() } }, location.origin);
      if (d.comando === 'importar' && d.layout && typeof d.layout === 'object' && !soVer) {
        const ok = d.layout.cena === CENA;
        if (ok) { const { cena: _cena, ...resto } = d.layout; vestirEGuardar(JSON.stringify(resto)); anotar(); relatar(); }
        if (MODO_APP && window.parent !== window) window.parent.postMessage({ syden: 'quarto', layoutUsado: ok }, location.origin);
      }
      if (d.comando === 'salvar') salvarRascunho();
      if (d.comando === 'aplicar') aplicarRascunho();
      if (d.comando === 'cancelar') cancelarRascunho();
      if (d.comando === 'refazer') refazer();
      if (d.comando === 'duplicar') duplicarEscolhido();
      if (d.comando === 'tirar') tirarEscolhido();
      if (d.comando === 'mover') comecarAMover();
      if (d.comando === 'opcoes' && selecao) { opcoesAbertas = !opcoesAbertas; montarBarrinha(); }
      if (d.comando === 'por' && typeof d.id === 'string') porDoCatalogo(d.grupo, d.id);
      if (d.comando === 'tirarTipo') tirarDoCatalogo(d.grupo, d.ids);
      if (d.rotulos) { ROTULOS = { ...ROTULOS, ...d.rotulos }; montarBarrinha(); if (entrarB) entrarB.textContent = ROTULOS.banheiro; }
      if (d.comando === 'desfazer') desfazer();
      if (typeof d.noite === 'boolean' && (modo === 'noite') !== d.noite) botoes[d.noite ? 'noite' : 'dia'].click();
      if (d.estado) document.querySelector('[data-estado="' + d.estado + '"]')?.click();
      if (d.conta && !conta && d.conta.visitar) {
        // A VISITA NO APP: o quarto de outra pessoa, como ela deixou (ou o de fábrica, se nunca arrumou). Nada se guarda.
        conta = d.conta; visitaNoApp = true;
        modoVisita('visita');
        pedir('GET', '/api/quarto/' + encodeURIComponent(d.conta.visitar))
          .then((j) => { if (j.arrumacao) vestir(j.arrumacao); else document.getElementById('inicial').onclick(); modoVisita(j.dono.nomeDeExibicao || j.dono.username); return pedirCoelho(j.dono); })
          .catch((e) => window.parent.postMessage({ syden: 'quarto', visitaFalhou: e?.status === 404 ? 'fechado' : 'falhou' }, location.origin))
          .finally(() => { desenhar(); window.parent.postMessage({ syden: 'quarto', arrumado: true }, location.origin); });
      } else if (d.conta && !conta) {
        conta = d.conta;
        // O SALÃO: a arrumação da comunidade, e só quem administra mexe (o servidor confere; aqui é só não deixar tentar).
        if (d.conta.rota) ROTA = d.conta.rota;
        if (d.conta.podeEditar === false) { soVer = true; tela.style.cursor = 'default'; }
        // ARRUMADO (relato dele, 18/10/2026: "quando abro o quarto inicia uma luz, depois fica como eu deixei"): o app só
        // mostra a cena depois disto. Antes, o "pronto" já a mostrava com a arrumação de fábrica (o abajur aceso), e a dele
        // chegava um instante depois — a tela afirmando um estado que não é o real.
        carregarMeu().catch(() => { /* sem servidor: o quarto de fábrica, sem guardar */ })
          .finally(() => { desenhar(); window.parent.postMessage({ syden: 'quarto', arrumado: true }, location.origin); });
      }
      // Quem arruma mudou (ganhou ou perdeu o cargo que arruma o salão, 18/10/2026).
      if (typeof d.podeEditar === 'boolean' && conta) { soVer = !d.podeEditar; tela.style.cursor = soVer ? 'default' : ''; }
      // Quem administra mudou o salão (salao:mudou): relê. Não no meio de um arraste.
      if (d.recarregar && conta && !arrastando && !viva && !envioPendente && rascunho === null) reler().catch(() => {});
      if ('aoVivo' in d) { eventoDaTv(AO_VIVO, d.aoVivo || null); if (!AO_VIVO && d.aoVivo) canalDaTv = null; AO_VIVO = d.aoVivo || null; desenhar(); } // começou uma transmissão: a TV vai a ela
      if ('imagem' in d) carregarImagem(d.imagem);
      if ('recado' in d) { const antes = JSON.stringify(RECADO); RECADO = d.recado && (d.recado.titulo || d.recado.texto) ? d.recado : null; if (RECADO && JSON.stringify(RECADO) !== antes) abrirRecado(); else posicionarRecado(true); }
      if (d.visitar) campo('visitar-id').value = String(d.visitar), campo('visitar').click();
      // A BARRA DE ARRUMAR do app (QuartoNovo.tsx): os mesmos botões da página de teste.
      if (d.comando === 'girar') girar();
      if (d.vistasDe && typeof d.vistasDe.id === 'string') window.parent.postMessage({ syden: 'quarto', vistas: { grupo: d.vistasDe.grupo, id: d.vistasDe.id, imagens: vistasDaPeca(d.vistasDe.grupo, d.vistasDe.id) } }, location.origin);
      if (d.comando === 'janela') { if (TIPOS_JANELA[d.tipo]) mudarJanela({ ...JAN, tipo: d.tipo }); else btj.click(); }
      if (d.comando === 'vista' && Number.isInteger(d.vista)) escolherVista(d.vista);
      if (d.comando === 'planta' && typeof d.planta === 'string') trocarPlanta(d.planta);
      if (d.comando === 'corDaParede' && typeof d.cor === 'string' && d.cor in CORES_DA_PAREDE) escolherCor('parede', d.cor);
      if (d.comando === 'corDoPiso' && typeof d.cor === 'string' && d.cor in CORES_DO_PISO) escolherCor('piso', d.cor);
      if (d.comando === 'tapete' && (CORES_DO_TAPETE[d.cor] || ehCorLivre(d.cor))) escolherCorDoTapete(d.cor);
      if (d.comando === 'parede' && ITENS_PAREDE[d.id]) alternarNaParede(d.id);
      if (d.comando === 'movel' && podeGuardar(d.id)) alternarMovel(d.id);
      if (d.comando === 'movel' && d.id === 'gato') alternarPet();
      if (d.comando === 'opcao' && OPCOES_PAREDE[d.id]?.[d.opcao]) escolherOpcao(d.id, d.opcao);
      if (d.comando === 'inicial') document.getElementById('inicial').click();
      if (d.comando === 'objeto' && OBJ_VISTAS[d.tipo]) porObjeto(d.tipo);
      if (Array.isArray(d.pessoas)) { mudarPessoas(d.pessoas.slice(0, 12)); desenhar(); }
      // o coelho de quem mora no quarto (a resposta ao coelhoDe, ver pedirCoelho)
      if ('coelho' in d) definirCoelhoDoQuarto(d.coelho).finally(() => { esperaDoCoelho?.(); esperaDoCoelho = null; });
      if (d.chegou && typeof d.chegou.nome === 'string') chegouAlguem(d.chegou.nome.slice(0, 40));
    });
    window.parent.postMessage({ syden: 'quarto', pronto: true, figuras: figurasCache() }, location.origin);
    relatar();
  }
  // No salão o coelho não passeia: ao abrir, ele JÁ ESTÁ no lugar dele (o recado, atrás do balcão). Atravessar a sala a
  // cada visita seria movimento à toa, e o recado esperaria ele chegar.
  if (CENA === 'salao') { const s0 = semAndar; semAndar = true; decidir(); semAndar = s0; }
  // Na página de teste, gente de mentira na call (o app manda a de verdade: { pessoas }).
  if (CENA === 'salao') {
    const bp = document.getElementById('pessoas-teste'), NOMES_DE_TESTE = ['Ana', 'Zeca', 'Rui', 'Bia', 'Lia', 'Teo', 'Duda', 'Gil'];
    bp.hidden = false;
    bp.onclick = () => {
      const n = (PESSOAS.length + 1) % 9;
      PESSOAS = NOMES_DE_TESTE.slice(0, n).map((nome, i) => ({ id: i + 1, nome, papel: i === 1 ? 'transmitindo' : i === 3 ? 'jogando' : 'call' }));
      bp.textContent = 'Pessoas na call: ' + n; desenhar();
    };
  }
  // (devolve a promessa de quando os coelhos de todos chegaram: cada pessoa pode ter o dela, { coelho: receita })
  window.pessoasDoTeste = (lista, comEventos) => { if (comEventos) mudarPessoas(lista); else { PESSOAS = lista; JA_VISTOS = new Map(); SAINDO = []; pessoasIniciadas = false; } desenhar(); return Promise.all(lista.map((p) => esperarReceita(receitaConferida(p.coelho)))).then(() => {}); }; // para o teste (comEventos: como o app manda, com quem chega sentando e quem sai levantando)
  // ============================== A CÂMERA (o salão 16 × 16, 15/10/2026) ==============================
  // Decisão dele: "câmera que anda". O salão inteiro não cabe no tamanho de pixel do quarto, então a vista mostra um pedaço
  // e o mundo anda dentro dela: arrastar onde não há nada para pegar (o chão, a parede, o fundo) leva a câmera. Ela abre
  // no canto da TV e do sofá. O pixel acompanha a largura da vista (nunca menor que 1), para o coelho ficar do tamanho de
  // sempre na tela. Só a parte com desenho conta: a câmera não passa da borda da frente do chão.
  const vistaEl = tela.closest('.vista'), mundoEl = tela.closest('.mundo');
  const camera = { x: 0, y: 0, px: 1, ativa: CENA === 'salao' };
  const ALTURA_UTIL = Math.min(W, Math.ceil(CANTOS.frente[1] + 40)); // até a borda da frente
  function prenderCamera() {
    const vw = vistaEl.clientWidth, vh = vistaEl.clientHeight, mw = W * camera.px, mh = ALTURA_UTIL * camera.px;
    camera.x = Math.max(0, Math.min(mw - vw, camera.x)); camera.y = Math.max(0, Math.min(Math.max(0, mh - vh), camera.y));
    mundoEl.style.transform = 'translate(' + -Math.round(camera.x) + 'px, ' + -Math.round(camera.y) + 'px)';
    marcarForaDaVista();
  }
  // AS MARCAS NA BORDA: quem está na call e ficou fora da vista, agrupado pela direção (as 8: os lados e as quinas),
  // com quantos são e uma seta. Clicar leva a câmera até eles.
  let pessoasNaTela = []; // [{ x, y }] da cabeça de cada pessoa, em pixels da cena (montarCena)
  function marcarForaDaVista() {
    const caixa = document.getElementById('fora-da-vista');
    if (!camera.ativa || !caixa) return;
    const vw = vistaEl.clientWidth, vh = vistaEl.clientHeight, px = camera.px, folga = 6;
    const grupos = new Map();
    for (const q of pessoasNaTela) {
      const sx = q.x * px - camera.x, sy = q.y * px - camera.y;
      const gx = sx < folga ? -1 : sx > vw - folga ? 1 : 0, gy = sy < folga ? -1 : sy > vh - folga ? 1 : 0;
      if (!gx && !gy) continue;
      const k = gx + ',' + gy, g = grupos.get(k) ?? { gx, gy, n: 0, sx: 0, sy: 0, cx: 0, cy: 0 };
      g.n++; g.sx += sx; g.sy += sy; g.cx += q.x; g.cy += q.y; grupos.set(k, g);
    }
    const SETA = { '-1,0': '←', '1,0': '→', '0,-1': '↑', '0,1': '↓', '-1,-1': '↖', '1,-1': '↗', '-1,1': '↙', '1,1': '↘' };
    caixa.replaceChildren(...[...grupos.entries()].map(([k, g]) => {
      const b = document.createElement('button'), seta = document.createElement('span');
      b.type = 'button'; seta.textContent = SETA[k]; b.append(String(g.n), seta);
      // na borda, na altura (ou largura) média de quem está daquele lado
      const m = 22, x = g.gx < 0 ? m : g.gx > 0 ? vw - m : Math.max(m, Math.min(vw - m, g.sx / g.n));
      const y = g.gy < 0 ? m : g.gy > 0 ? vh - m : Math.max(m, Math.min(vh - m, g.sy / g.n));
      b.style.left = x + 'px'; b.style.top = y + 'px';
      // NO APERTAR, e não no clique (relato dele, 09/11/2026: "se eu clicar no 1, a câmera deveria ir em direção àquele
      // personagem"): as marcas são refeitas a cada passo das pessoas (300 ms), e o botão apertado já era outro na hora de
      // soltar, então o clique nunca chegava; e o apertar começava a arrastar a vista. A câmera DESLIZA até eles.
      const alvo = [(g.cx / g.n) * px - vw / 2, (g.cy / g.n) * px - vh / 2];
      b.onpointerdown = (e) => { e.stopPropagation(); e.preventDefault(); irComCamera(alvo); };
      b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); irComCamera(alvo); } };
      return b;
    }));
  }
  // A câmera desliza até o alvo em ~0,4 s (com menos movimento, vai direto); arrastar a vista no meio interrompe.
  let deslize = null;
  function irComCamera([x, y]) {
    if (deslize) cancelAnimationFrame(deslize);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { camera.x = x; camera.y = y; prenderCamera(); return; }
    const x0 = camera.x, y0 = camera.y, t0 = performance.now(), DURA = 400;
    const passo = (t) => {
      const k = Math.min(1, (t - t0) / DURA), e = 1 - (1 - k) ** 3;
      camera.x = x0 + (x - x0) * e; camera.y = y0 + (y - y0) * e; prenderCamera();
      deslize = k < 1 ? requestAnimationFrame(passo) : null;
    };
    deslize = requestAnimationFrame(passo);
  }
  function medirCamera(centrarEm) {
    if (!camera.ativa) return;
    const antes = camera.px, vw = vistaEl.clientWidth;
    camera.px = Math.max(1, vw / 560);
    mundoEl.style.width = W * camera.px + 'px';
    if (centrarEm) { camera.x = centrarEm[0] * camera.px - vw / 2; camera.y = centrarEm[1] * camera.px - vistaEl.clientHeight / 2; }
    else { camera.x *= camera.px / antes; camera.y *= camera.px / antes; }
    prenderCamera();
  }
  window.cameraDoTeste = () => ({ ...camera }); // para o teste
  window.moverCameraDoTeste = (x, y) => { camera.x = x; camera.y = y; prenderCamera(); }; // para o teste
  if (camera.ativa) {
    const ondeAbre = ARR.tv && ARR.sofa ? ponto((ARR.tv.c[0] + ARR.sofa.c[0]) / 2, (ARR.tv.c[1] + ARR.sofa.c[1]) / 2) : ponto(N / 4, N / 4);
    medirCamera([ondeAbre[0], ondeAbre[1] - 40]);
    window.addEventListener('resize', () => medirCamera());
    let pan = null;
    comecarPan = (e) => { if (deslize) { cancelAnimationFrame(deslize); deslize = null; } pan = { x: e.clientX, y: e.clientY, cx: camera.x, cy: camera.y, id: e.pointerId }; vistaEl.classList.add('andando'); };
    vistaEl.addEventListener('pointerdown', (e) => { if (!tela.hasPointerCapture(e.pointerId) && !pan) comecarPan(e); });
    window.addEventListener('pointermove', (e) => { if (!pan || e.pointerId !== pan.id) return; camera.x = pan.cx - (e.clientX - pan.x); camera.y = pan.cy - (e.clientY - pan.y); prenderCamera(); });
    window.addEventListener('pointerup', (e) => { if (pan && e.pointerId === pan.id) { pan = null; vistaEl.classList.remove('andando'); } });
  }
  // ============================== O BANHEIRO (09/11/2026) ==============================
  // Pedido dele: "pode criar o banheiro de fato para o salão? Use o banheiro 3D atual como referência, para não destoar". É
  // um CÔMODO À PARTE, atrás da porta do banheiro, como no salão 3D (web/src/salao3d/cena.ts): clicar na porta (fora do
  // Editar; quem só olha o salão também) abre a folha e a vista passa para o banheiro, uma cena pequena e FIXA, montada por
  // e2e/pixel-art/salao/banheiro/montar.py (a casca e as peças avulsas do PixelLab, de dia e de noite, com a vela acesa). Lá,
  // a porta de dentro, o botão ‹ do canto e o Esc voltam. Ninguém da call vai ao banheiro: o salão (as pessoas, os nomes, o
  // recado, a TV) fica escondido e parado (emPausa) enquanto a vista está lá. É ambientação: não se arruma, e o servidor
  // não sabe dele. O PATINHO boia na banheira (sobe e desce um pixel e anda devagar pela espuma) no ritmo dos coelhos, 12
  // desenhos por segundo; sem foco, nada se desenha, e com "menos movimento" ele fica parado. Pelo teclado: o botão
  // escondido "Porta do banheiro" (para o leitor de tela e o Tab) entra, e o foco vai ao de voltar.
  function portaDoBanheiroEm(k) { return !!BANHEIRO_META && CENA === 'salao' && !dono[k] && naParede[k] > 0 && tipoDe(ordemDaParede[naParede[k] - 1]) === 'porta'; }
  const telaB = document.getElementById('banheiro'), gB = telaB?.getContext('2d');
  const sairB = document.getElementById('sair-do-banheiro'), entrarB = document.getElementById('entrar-no-banheiro'), rotuloB = document.getElementById('rotulo-banheiro');
  let sobreAPorta = false, quadroB = 0, assinaturaB = '', contornoB = null, mascaraB = null;
  if (BANHEIRO_META && telaB) {
    // a porta de dentro: a máscara (para o clique) e o contorno claro do realce, como o dos móveis do salão
    const BW = BANHEIRO_META.W, BH = BANHEIRO_META.H, pd = dados(im['banheiro-porta'], null, BW, BH);
    mascaraB = new Uint8Array(BW * BH);
    for (let k = 0; k < BW * BH; k++) mascaraB[k] = pd[k * 4 + 3] > 127 ? 1 : 0;
    const c = document.createElement('canvas'); c.width = BW; c.height = BH; const gc = c.getContext('2d'), id = gc.createImageData(BW, BH);
    for (let y = 1; y < BH - 1; y++) for (let x = 1; x < BW - 1; x++) {
      const k = y * BW + x;
      if (mascaraB[k] || !(mascaraB[k - 1] || mascaraB[k + 1] || mascaraB[k - BW] || mascaraB[k + BW])) continue;
      id.data[k * 4] = 255; id.data[k * 4 + 1] = 250; id.data[k * 4 + 2] = 240; id.data[k * 4 + 3] = 255;
    }
    gc.putImageData(id, 0, 0); contornoB = c;
    entrarB.onclick = () => entrarNoBanheiro(true);
    sairB.onclick = () => sairDoBanheiro();
    const pixelB = (e) => {
      const r = telaB.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) * BW) / r.width), y = Math.floor(((e.clientY - r.top) * BH) / r.height);
      return x < 0 || y < 0 || x >= BW || y >= BH ? -1 : y * BW + x;
    };
    addEventListener('resize', () => { if (noBanheiro) medirBanheiro(); });
    // o salão não anda por baixo (a câmera arrastava escondida)
    for (const el of [telaB, sairB]) el.addEventListener('pointerdown', (e) => e.stopPropagation());
    telaB.addEventListener('pointermove', (e) => {
      const k = pixelB(e), sobre = k >= 0 && !!mascaraB[k];
      telaB.style.cursor = sobre ? 'pointer' : 'default';
      rotuloB.hidden = !sobre;
      if (sobre) {
        const rv = vistaEl.getBoundingClientRect();
        rotuloB.textContent = ROTULOS.banheiro;
        rotuloB.style.left = Math.max(rotuloB.offsetWidth / 2 + 6, Math.min(rv.width - rotuloB.offsetWidth / 2 - 6, e.clientX - rv.left)) + 'px';
        rotuloB.style.top = Math.max(rotuloB.offsetHeight * 1.2 + 6, e.clientY - rv.top) + 'px';
      }
      if (sobre !== sobreAPorta) { sobreAPorta = sobre; desenharBanheiro(); }
    });
    telaB.addEventListener('pointerleave', () => { rotuloB.hidden = true; if (sobreAPorta) { sobreAPorta = false; desenharBanheiro(); } });
    telaB.addEventListener('click', (e) => { const k = pixelB(e); if (k >= 0 && mascaraB[k]) sairDoBanheiro(); });
    addEventListener('keydown', (e) => { if (noBanheiro && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); sairDoBanheiro(); } }, true);
    // o relógio do patinho: só conta o tempo à vista (sem foco, fica onde estava, e nada se desenha)
    setInterval(() => {
      if (!noBanheiro || window.congelarDoTeste || document.hidden || guardadaPeloApp()) return;
      try { if (!window.top.document.hasFocus()) return; } catch { if (!document.hasFocus()) return; }
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) quadroB++;
      desenharBanheiro();
    }, 1000 / 12);
  }
  // Onde o patinho está no quadro n: boia um pixel para cima e para baixo (2 s) e anda devagar pela espuma (7 s, ida e volta).
  const patoNoQuadro = (n) => [Math.round(BANHEIRO_META.pato.anda * Math.sin((2 * Math.PI * n) / 84)), Math.sin((2 * Math.PI * n) / 24) > 0.35 ? -1 : 0];
  // O pixel do banheiro é o do salão (a conta de medirCamera: a vista mostra 560 px da cena), sem passar do que cabe na vista.
  function medirBanheiro() {
    const M = BANHEIRO_META, vw = vistaEl.clientWidth, vh = vistaEl.clientHeight, s = Math.min(Math.max(1, vw / 560), vw / M.W, vh / M.H);
    Object.assign(telaB.style, { width: M.W * s + 'px', height: M.H * s + 'px', left: (vw - M.W * s) / 2 + 'px', top: (vh - M.H * s) / 2 + 'px' });
  }
  function desenharBanheiro() {
    if (!noBanheiro || !gB) return;
    const [dx, dy] = patoNoQuadro(quadroB), sig = [modo, dx, dy, sobreAPorta].join();
    if (sig === assinaturaB) return;
    assinaturaB = sig;
    const M = BANHEIRO_META, noite = modo === 'noite', pato = im[noite ? 'banheiro-pato-noite' : 'banheiro-pato-dia'];
    gB.clearRect(0, 0, M.W, M.H);
    gB.drawImage(im[noite ? 'banheiro-noite' : 'banheiro-dia'], 0, 0);
    // o patinho na água: o que passa da linha da água (a parte de baixo dele) fica submerso
    const [px, py] = M.pato.xy, alto = Math.max(0, Math.min(pato.height, M.pato.agua - (py + dy)));
    if (alto) gB.drawImage(pato, 0, 0, pato.width, alto, px + dx, py + dy, pato.width, alto);
    if (sobreAPorta && contornoB) gB.drawImage(contornoB, 0, 0);
  }
  function entrarNoBanheiro(peloTeclado) {
    if (!BANHEIRO_META || noBanheiro || portaAbrindo || EDITANDO) return;
    rotulo.hidden = true; realcar(null);
    const passar = () => { portaAbrindo = false; mostrarBanheiro(true, peloTeclado); aplicarJanela(true); assinaturaCena = ''; };
    // a folha abre por um instante, e a vista passa (com "menos movimento", passa na hora)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !NA_PAREDE.porta || !TEXTURAS_PAREDE.porta?.aberta) return passar();
    portaAbrindo = true; aplicarJanela(true); assinaturaCena = ''; desenhar();
    setTimeout(passar, 420);
  }
  function sairDoBanheiro() {
    if (!noBanheiro) return;
    const comFoco = document.activeElement === sairB;
    mostrarBanheiro(false);
    if (comFoco) entrarB.focus({ preventScroll: true });
  }
  function mostrarBanheiro(sim, foco) {
    noBanheiro = sim;
    telaB.hidden = sairB.hidden = !sim; rotuloB.hidden = true; sobreAPorta = false; assinaturaB = '';
    sairB.setAttribute('aria-label', ROTULOS.fechar); sairB.title = ROTULOS.fechar;
    mundoEl.style.visibility = sim ? 'hidden' : '';
    document.getElementById('fora-da-vista').hidden = sim;
    vistaEl.classList.toggle('no-banheiro', sim);
    if (sim) { medirBanheiro(); desenharBanheiro(); if (foco) sairB.focus({ preventScroll: true }); } else { assinaturaCena = ''; desenhar(); }
  }
  window.banheiroDoTeste = () => ({ noBanheiro, portaAbrindo, quadro: quadroB, pato: BANHEIRO_META && patoNoQuadro(quadroB), sobreAPorta, meta: BANHEIRO_META }); // para o teste
  // para a auditoria visual: ir e voltar sem a folha abrindo, o quadro do patinho, o realce da porta de dentro e a porta do salão aberta
  window.irAoBanheiroDoTeste = (sim) => (sim ? mostrarBanheiro(true) : sairDoBanheiro());
  window.quadroDoBanheiroDoTeste = (n, sobre = false) => { quadroB = n; sobreAPorta = sobre; assinaturaB = ''; desenharBanheiro(); };
  window.portaAbertaDoTeste = (sim) => { portaAbrindo = sim; aplicarJanela(true); assinaturaCena = ''; desenhar(); };
  window.portaDoBanheiroDoTeste = () => { let sx = 0, sy = 0, n = 0; for (let k = 0; k < W * W; k++) if (portaDoBanheiroEm(k)) { sx += k % W; sy += (k / W) | 0; n++; } return n ? [Math.round(sx / n), Math.round(sy / n)] : null; }; // para o teste: o meio da porta
  // Os gráficos: os botões da página de teste, e o que o app mudar nas Configurações.
  function botoesDosGraficos() {
    for (const [k, nome] of [['particulas', 'Partículas'], ['sombras', 'Sombras'], ['telas', 'Telas animadas'], ['luz', 'Luz dinâmica']]) {
      const b = document.getElementById('graf-' + k); if (!b) continue;
      b.setAttribute('aria-pressed', String(!!GRAFICOS[k]));
      b.textContent = nome + ': ' + (GRAFICOS[k] ? 'sim' : 'não');
    }
  }
  for (const k of ['particulas', 'sombras', 'telas', 'luz']) {
    const b = document.getElementById('graf-' + k);
    if (b) b.onclick = () => { GRAFICOS = { ...GRAFICOS, [k]: !GRAFICOS[k] }; try { localStorage.setItem('syden:graficos', JSON.stringify(GRAFICOS)); } catch { /* só nesta visita */ } botoesDosGraficos(); assinaturaCena = ''; desenhar(); };
  }
  window.addEventListener('storage', (e) => { if (e.key === 'syden:graficos') { GRAFICOS = lerGraficos(); botoesDosGraficos(); assinaturaCena = ''; desenhar(); } });
  window.graficosDoTeste = () => ({ ...GRAFICOS }); // para o teste
  botoesDosGraficos();
  window.generoDoTeste = (g) => { if (AO_VIVO) { AO_VIVO = { ...AO_VIVO, genero: g }; desenhar(); } }; // para o teste
  // O canal da TV: no app, o app troca (e manda o novo AO_VIVO); aqui, a lista de teste.
  let canaisDeTeste = [];
  function trocarCanal(passo) {
    canalDaTv = null; telasDesligadas.delete('tv'); // as setas de cima são das transmissões: a TV vai a elas
    if (MODO_APP && window.parent !== window) { window.parent.postMessage({ syden: 'quarto', canal: passo }, location.origin); return; }
    if (!canaisDeTeste.length || !AO_VIVO) return;
    const i = (AO_VIVO.canal + passo + canaisDeTeste.length) % canaisDeTeste.length;
    AO_VIVO = { ...canaisDeTeste[i], canal: i, total: canaisDeTeste.length }; desenhar();
  }
  if (CENA === 'salao' && !MODO_APP) {
    const ba = document.getElementById('aovivo-teste'), bi = document.getElementById('imagem-teste'), br = document.getElementById('recado-teste');
    ba.hidden = bi.hidden = br.hidden = false;
    ba.onclick = () => {
      // ninguém → uma transmissão → duas → ninguém
      const n = AO_VIVO ? (AO_VIVO.total === 1 ? 2 : 0) : 1;
      canaisDeTeste = [{ rotulo: 'Ao vivo', nome: 'Zeca', sub: 'Em Sala 1 · Stardew Valley' }, { rotulo: 'Ao vivo', nome: 'Bia', sub: 'Em Sala 2' }].slice(0, n);
      if (!AO_VIVO && n) canalDaTv = null;
      AO_VIVO = n ? { ...canaisDeTeste[0], canal: 0, total: n } : null;
      ba.setAttribute('aria-pressed', String(!!n)); ba.textContent = 'Ao vivo: ' + (n ? n + ' transmissão' + (n > 1 ? 'ões' : '') : 'ninguém'); desenhar();
    };
    let ni = 0;
    window.imagemDoTeste = (d) => carregarImagem(d); // para o teste (o GIF da comunidade na TV)
    bi.onclick = () => {
      // nenhuma → o ícone (contido) → a capa (cobrindo) → nenhuma
      ni = (ni + 1) % 3;
      carregarImagem(ni === 0 ? null : ni === 1 ? { url: IMAGENS.iconeDeTeste, encaixe: 'conter' } : { url: IMAGENS.capaDeTeste, encaixe: 'cobrir' });
      bi.setAttribute('aria-pressed', String(ni > 0)); bi.textContent = 'Imagem da comunidade: ' + ['nenhuma', 'ícone', 'capa'][ni];
    };
    br.onclick = () => {
      RECADO = RECADO ? null : { titulo: 'Bem-vindo!', texto: 'Sexta tem karaokê às 21h. Chega mais!' };
      br.setAttribute('aria-pressed', String(!!RECADO)); br.textContent = 'Recado: ' + (RECADO ? 'escrito' : 'nenhum'); if (RECADO) abrirRecado(); else posicionarRecado(true);
    };
  }
  desenhar();
})();
</script>
</body></html>
`;
if (PUBLICAR) {
  // o script vai para um arquivo com a impressão digital (é ele que muda a cada versão; o HTML fica pequeno)
  const i0 = html.indexOf('<script>\n'), i1 = html.lastIndexOf('</script>');
  if (i0 < 0 || i1 < i0) throw new Error('não achei o script da página');
  const js = html.slice(i0 + '<script>\n'.length, i1), nomeJs = 'cena-' + impressao(js) + '.js';
  fs.mkdirSync(PUBLICAR.imagens, { recursive: true });
  fs.writeFileSync(path.join(PUBLICAR.imagens, nomeJs), js);
  // A publicada só serve ao app: o modo app (e a classe do salão) já vêm no HTML, valendo antes do script chegar.
  const pagina = (html.slice(0, i0) + '<script src="' + PUBLICAR.url + nomeJs + '"></script>' + html.slice(i1 + '</script>'.length))
    .replace('<html lang="pt-BR">', '<html lang="pt-BR" class="app">')
    .replace('<body>', CENA === 'salao' ? '<body class="salao">' : '<body>');
  fs.mkdirSync(PUBLICAR.pagina, { recursive: true });
  fs.writeFileSync(path.join(PUBLICAR.pagina, 'index.html'), pagina);
  // O que o app baixa em segundo plano, com ele já aberto (web/src/cenaNova.ts): o script e o pacote, relativos à página.
  fs.writeFileSync(path.join(PUBLICAR.pagina, 'precarregar.json'), JSON.stringify([PUBLICAR.url + nomeJs, PACOTE.url]));
  console.log(CENA, 'publicado:', Math.round(pagina.length / 1024), 'KB de página +', Math.round(js.length / 1024), 'KB de script +', Math.round(PACOTE.bytes / 1024), 'KB de imagens num pacote (' + PACOTE_ITENS.size + ')');
} else {
  // com o mascote 3D, uma página à parte, para comparar sem trocar a de teste de sempre
  const sufixo = PASTA_DO_MASCOTE === 'mascote-3d' ? '-3d' : '';
  // SAIDA_DA_PAGINA (a auditoria visual): a página vai para outro lugar, sem mexer na de teste guardada no git
  const SAIDA = process.env.SAIDA_DA_PAGINA || (CENA === 'salao' ? path.join(SALAO, `salao${sufixo}.html`) : path.join(AQUI, `quarto${sufixo}.html`));
  fs.writeFileSync(SAIDA, html);
  console.log(path.basename(SAIDA), Math.round(html.length / 1024), 'KB');
}
