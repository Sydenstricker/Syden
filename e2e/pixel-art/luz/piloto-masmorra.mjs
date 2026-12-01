// O PILOTO DA LUZ NOS SPRITES (01/12/2026, pedido dele: "faça um piloto em 5 peças da masmorra", com o Pixel Art Lighter, que
// ele achou e cujos resultados "parecem melhores que os nossos"). Cinco peças da Masmorra da toca: o chão, o tijolo e a porta
// (do Tiny Dungeon da Kenney, web/public/masmorra/cenario.png), o barril e o coelho parado (o da Briga). Para cada uma, o
// MAPA DE NORMAIS e a MÁSCARA DE LUZ gerados pela ferramenta, com os presets dela e sem correção à mão; e uma cena pequena da
// masmorra com uma tocha andando, iluminada pela mesma conta da prévia da ferramenta (renderPixels).
//
// A comparação que importa, numa folha só (saida/comparativo.png), com a tocha em 6 lugares:
//   - HOJE: o desenho como está no jogo, sem luz nenhuma;
//   - SÓ A TOCHA: a mesma luz, com as superfícies todas "de frente" (a luz que dá para fazer sem mapa nenhum);
//   - COM OS MAPAS: a luz lendo as normais e a máscara.
// Se a terceira linha não for claramente melhor que a segunda, os mapas não pagam o trabalho de existirem.
//
//   node e2e/pixel-art/luz/piloto-masmorra.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
const { createImageProcessor } = require('./vendor/pixel-art-lighter.cjs');

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..', '..', '..');
const SAIDA = join(AQUI, 'saida');
mkdirSync(SAIDA, { recursive: true });
const p = createImageProcessor();

// ---------- imagens simples: { w, h, data: Uint8ClampedArray RGBA } ----------
const ler = (arq) => {
  const png = PNG.sync.read(readFileSync(join(RAIZ, arq)));
  return { w: png.width, h: png.height, data: new Uint8ClampedArray(png.data) };
};
const nova = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
const recortar = (img, x0, y0, w, h) => {
  const o = nova(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) o.data[(y * w + x) * 4 + c] = img.data[((y0 + y) * img.w + x0 + x) * 4 + c];
  return o;
};
const ampliar = (img, k) => {
  const o = nova(img.w * k, img.h * k);
  for (let y = 0; y < o.h; y++)
    for (let x = 0; x < o.w; x++) for (let c = 0; c < 4; c++) o.data[(y * o.w + x) * 4 + c] = img.data[(Math.floor(y / k) * img.w + Math.floor(x / k)) * 4 + c];
  return o;
};
/** Cola `img` em `dst` onde ela tem alfa (o recorte do sprite, sem misturar: pixel art). */
const colar = (dst, img, x0, y0) => {
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const i = (y * img.w + x) * 4;
      if (img.data[i + 3] < 128) continue;
      const X = x0 + x, Y = y0 + y;
      if (X < 0 || Y < 0 || X >= dst.w || Y >= dst.h) continue;
      for (let c = 0; c < 4; c++) dst.data[(Y * dst.w + X) * 4 + c] = img.data[i + c];
    }
};
const salvar = (img, arq) => {
  const png = new PNG({ width: img.w, height: img.h });
  png.data = Buffer.from(img.data);
  writeFileSync(join(SAIDA, arq), PNG.sync.write(png));
};
/** O menor retângulo com pixel visível. */
const aparar = (img) => {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.data[(y * img.w + x) * 4 + 3] > 0) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return recortar(img, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
};

// ---------- as cinco peças ----------
const tira = ler('web/public/masmorra/cenario.png');
const tile = (k) => recortar(tira, k * 16, 0, 16, 16);
const coelho = aparar(recortar(ler('web/public/briga/coelho.png'), 0, 0, 80, 80));
const PECAS = [
  // o chão com pedrinhas (o liso, tile 0, não tem relevo nenhum para a luz mostrar); a cena mistura os três, como o jogo
  { nome: 'chão', img: tile(2), preset: 'terrain' },
  { nome: 'chão liso', img: tile(0), preset: 'terrain', fora: true },
  { nome: 'chão pintas', img: tile(1), preset: 'terrain', fora: true },
  { nome: 'tijolo', img: tile(3), preset: 'architecture' },
  { nome: 'porta', img: tile(8), preset: 'architecture' },
  { nome: 'barril', img: tile(11), preset: 'object' },
  { nome: 'coelho', img: coelho, preset: 'character' },
];

/** As opções da ferramenta com o preset escolhido (os valores de fábrica dos controles dela, por cima o preset). */
const opcoes = (kind, preset) => ({
  kind,
  preset: kind === 'mask' ? 'object' : preset,
  strength: 100,
  normalStrength: 100,
  edgeWidth: 3,
  facets: 35,
  floor: 20,
  ceiling: 255,
  cavity: 35,
  ...(kind === 'mask' ? p.presetDefaults.object : p.presetDefaults[preset]),
  hints: null,
  merge: true,
  bg: [0, 0, 0],
  hide: false,
});
/**
 * A CORREÇÃO DAS PEÇAS QUE SE REPETEM (o chão, o tijolo): a ferramenta inclina a superfície lisa de cada peça para um lado, e
 * a grade de peças vira quadrados visíveis sob a luz. A cor que mais aparece na peça (a areia, a face do tijolo) fica plana;
 * o relevo fica só no resto (as pedras, as juntas). É a "correção à mão" que o site pede, feita por regra.
 */
const corDe = (img, i) => img.data[i * 4] + ',' + img.data[i * 4 + 1] + ',' + img.data[i * 4 + 2];
const dominante = (img) => {
  const conta = new Map();
  for (let i = 0; i < img.w * img.h; i++) conta.set(corDe(img, i), (conta.get(corDe(img, i)) ?? 0) + 1);
  return [...conta].sort((x, y) => y[1] - x[1])[0][0];
};
// as cores LISAS: a areia (a que domina o chão liso) e a face do tijolo; onde aparecerem, em qualquer peça (o barril traz areia)
const LISAS = new Set([dominante(PECAS.find((x) => x.nome === 'chão liso').img), dominante(PECAS.find((x) => x.nome === 'tijolo').img)]);
/** A cor lisa fica plana no mapa de normais e com a máscara cheia: a mesma em toda peça, sem quadrados na grade. */
const aplanar = (img, normal, mascara) => {
  const n = { w: normal.w, h: normal.h, data: new Uint8ClampedArray(normal.data) };
  const m = { w: mascara.w, h: mascara.h, data: new Uint8ClampedArray(mascara.data) };
  for (let i = 0; i < img.w * img.h; i++)
    if (LISAS.has(corDe(img, i))) {
      n.data.set([128, 128, 255], i * 4);
      m.data.set([255, 255, 255], i * 4);
    }
  return [n, m];
};
const CORRIGIR = !process.env.SEM_CORRECAO;
for (const peca of PECAS) {
  peca.normal = p.generateTexture(peca.img, opcoes('normal', peca.preset));
  peca.mascara = p.generateTexture(peca.img, opcoes('mask', peca.preset));
  if (CORRIGIR && peca.nome !== 'coelho') [peca.normal, peca.mascara] = aplanar(peca.img, peca.normal, peca.mascara);
}

// ---------- a luz (a conta da prévia da ferramenta) ----------
const PLANO = (img) => {
  const o = nova(img.w, img.h);
  for (let i = 0; i < img.w * img.h; i++) o.data.set([128, 128, 255, img.data[i * 4 + 3]], i * 4);
  return o;
};
const BRANCO = (img) => {
  const o = nova(img.w, img.h);
  for (let i = 0; i < img.w * img.h; i++) o.data.set([255, 255, 255, 255], i * 4);
  return o;
};
const iluminar = (albedo, normal, mascara, lx, ly, luz) => {
  const { albedoLinear, normals } = p.prepareTextures(albedo, normal);
  const out = nova(albedo.w, albedo.h);
  p.renderPixels(out, { width: albedo.w, height: albedo.h, albedo, normal, mask: mascara, normals, albedoLinear, lightX: lx, lightY: ly }, {
    view: 'lit',
    lightColor: '#ffc68a', // a tocha
    backgroundColor: '#000000',
    hide: false,
    ...luz,
  });
  return out;
};
// na escala da peça (16 px): os valores de fábrica da ferramenta
const LUZ_PECA = { height: 25, falloff: 70, power: 2.5, ambient: 0.15, maskMix: 1 };

// ---------- a folha de cada peça: original, normais, máscara, e a luz da esquerda, de cima e da direita ----------
{
  const K = 6; // ampliação para olhar
  const NA_FOLHA = PECAS.filter((x) => !x.fora);
  const celula = Math.max(...NA_FOLHA.map((x) => Math.max(x.img.w, x.img.h)));
  const colunas = 7;
  const folha = nova((celula * K + 8) * colunas, (celula * K + 8) * NA_FOLHA.length);
  folha.data.fill(30);
  for (let i = 3; i < folha.data.length; i += 4) folha.data[i] = 255;
  NA_FOLHA.forEach((pc, linha) => {
    const { w, h } = pc.img;
    const luzes = [
      [-w * 0.6, h * 0.5],
      [w * 0.5, -h * 0.6],
      [w * 1.6, h * 0.5],
    ];
    const quadros = [pc.img, pc.normal, pc.mascara, ...luzes.map(([lx, ly]) => iluminar(pc.img, pc.normal, pc.mascara, lx, ly, LUZ_PECA))];
    // e, por último, a luz da direita SEM os mapas, para comparar com a da direita com eles
    quadros.push(iluminar(pc.img, PLANO(pc.img), BRANCO(pc.img), luzes[2][0], luzes[2][1], LUZ_PECA));
    quadros.forEach((q, col) => colar(folha, ampliar(q, K), col * (celula * K + 8) + 4, linha * (celula * K + 8) + 4));
  });
  salvar(folha, 'pecas.png');
}

// ---------- a cena: um pedaço de masmorra com a tocha andando ----------
// Na escala do jogo: as peças do cenário ampliadas em 2× (como desenho.ts faz), o coelho em tamanho natural.
const T = 32;
const COLS = 7, LINHAS = 5;
const cena = nova(COLS * T, LINHAS * T);
const cenaN = nova(COLS * T, LINHAS * T);
const cenaM = nova(COLS * T, LINHAS * T);
const por = (nome) => PECAS.find((x) => x.nome === nome);
const pores = (nome, k) => ({ img: ampliar(por(nome).img, k), normal: ampliar(por(nome).normal, k), mascara: ampliar(por(nome).mascara, k) });
const pintar = (pc, x, y) => {
  colar(cena, pc.img, x, y);
  colar(cenaN, pc.normal, x, y);
  colar(cenaM, pc.mascara, x, y);
};
const chaos = [pores('chão liso', 2), pores('chão pintas', 2), pores('chão', 2)];
const sorte = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const tijolo = pores('tijolo', 2), porta = pores('porta', 2), barril = pores('barril', 2);
for (let l = 0; l < LINHAS; l++) for (let c = 0; c < COLS; c++) pintar(l < 2 ? tijolo : chaos[sorte(c, l) < 0.35 ? 2 : sorte(c, l) < 0.6 ? 1 : 0], c * T, l * T);
pintar(porta, 3 * T, 1 * T);
pintar(barril, 1 * T, 2 * T);
pintar(barril, 5 * T, 3 * T);
const ce = { img: por('coelho').img, normal: por('coelho').normal, mascara: por('coelho').mascara };
pintar(ce, 3 * T + 16 - Math.round(ce.img.w / 2), 4 * T + 24 - ce.img.h);
salvar(cena, 'cena-albedo.png');
salvar(cenaN, 'cena-normais.png');
salvar(cenaM, 'cena-mascara.png');

// a tocha passeia pela sala (6 lugares), um pouco acima do chão
const LUZ_CENA = { height: 40, falloff: 90, power: 3, ambient: 0.25, maskMix: 1 };
const TOCHA = [
  [20, 90],
  [70, 140],
  [112, 120],
  [150, 70],
  [190, 130],
  [112, 40],
];
{
  const K = 2;
  const W = cena.w * K, H = cena.h * K, G = 6;
  const folha = nova((W + G) * TOCHA.length + G, (H + G) * 3 + G);
  folha.data.fill(20);
  for (let i = 3; i < folha.data.length; i += 4) folha.data[i] = 255;
  TOCHA.forEach(([lx, ly], col) => {
    const linhas = [
      cena, // hoje
      iluminar(cena, PLANO(cena), BRANCO(cena), lx, ly, LUZ_CENA), // só a tocha
      iluminar(cena, cenaN, cenaM, lx, ly, LUZ_CENA), // com os mapas
    ];
    linhas.forEach((img, lin) => {
      const q = ampliar(img, K);
      // o ponto da tocha, para saber onde ela está
      if (lin > 0)
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const X = lx * K + dx, Y = ly * K + dy;
            if (X >= 0 && Y >= 0 && X < q.w && Y < q.h) q.data.set([255, 230, 120, 255], (Y * q.w + X) * 4);
          }
      colar(folha, q, G + col * (W + G), G + lin * (H + G));
    });
  });
  salvar(folha, 'comparativo.png');
  const K2 = 4;
  const perto = nova((cena.w * K2 + G) * 2 + G, (cena.h * K2 + G) * 3 + G);
  perto.data.fill(20);
  for (let i = 3; i < perto.data.length; i += 4) perto.data[i] = 255;
  [TOCHA[0], TOCHA[4]].forEach(([lx, ly], col) => {
    [cena, iluminar(cena, PLANO(cena), BRANCO(cena), lx, ly, LUZ_CENA), iluminar(cena, cenaN, cenaM, lx, ly, LUZ_CENA)].forEach((img, lin) =>
      colar(perto, ampliar(img, K2), G + col * (cena.w * K2 + G), G + lin * (cena.h * K2 + G)),
    );
  });
  salvar(perto, 'de-perto.png');
}
console.log('pronto: e2e/pixel-art/luz/saida/ (pecas.png, comparativo.png, cena-*.png)');
