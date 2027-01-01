/**
 * OS BICHOS E OS LEGUMES DA CAÇA REVISADA (01/01/2027), em pixel art feita por código.
 *
 * Cada figura é pintada com formas comuns e depois ASSADA: o meio-tom da borda vira cheio ou vazio, cada pixel vai para a cor
 * mais perto da paleta da figura, e em volta entram o contorno escuro e o halo creme (o que destaca o alvo de qualquer céu).
 * É a mesma regra para todos, e é ela que faz o elenco parecer de um jogo só. As medidas são da tela de 640 × 360: 2 px por
 * unidade do voo (voo.ts), e o raio de acerto não mudou.
 */
type G = CanvasRenderingContext2D;
export const CONTORNO = '#2b1d33';
export const CREME = '#fff4dc';

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function assar(w: number, h: number, cores: string[], pinta: (g: G) => void, halo = true): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  pinta(g);
  const im = g.getImageData(0, 0, w, h);
  const d = im.data;
  const paleta = cores.map(rgb);
  const tipo = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (d[i * 4 + 3] < 128) {
      d[i * 4 + 3] = 0;
      continue;
    }
    tipo[i] = 1;
    let melhor = paleta[0];
    let menor = Infinity;
    for (const p of paleta) {
      const e = (p[0] - d[i * 4]) ** 2 + (p[1] - d[i * 4 + 1]) ** 2 + (p[2] - d[i * 4 + 2]) ** 2;
      if (e < menor) {
        menor = e;
        melhor = p;
      }
    }
    d.set([...melhor, 255], i * 4);
  }
  const volta = (de: number, para: number, cor: string, diagonal: boolean) => {
    const k = rgb(cor);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (tipo[i]) continue;
        let perto = false;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if ((!dx && !dy) || (!diagonal && dx && dy)) continue;
            const X = x + dx;
            const Y = y + dy;
            if (X >= 0 && Y >= 0 && X < w && Y < h && tipo[Y * w + X] === de) perto = true;
          }
        if (perto) {
          tipo[i] = para;
          d.set([...k, 255], i * 4);
        }
      }
  };
  volta(1, 2, CONTORNO, false);
  if (halo) volta(2, 3, CREME, true);
  g.putImageData(im, 0, 0);
  return c;
}

const elipse = (g: G, cor: string, x: number, y: number, rx: number, ry: number, a = 0) => {
  g.fillStyle = cor;
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
  g.fill();
};
const poli = (g: G, cor: string, ...p: number[]) => {
  g.fillStyle = cor;
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.fill();
};
const risco = (g: G, cor: string, larg: number, ...p: number[]) => {
  g.strokeStyle = cor;
  g.lineWidth = larg;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
};
/** O olho: grande, com brilho; tonto, um X. */
const olho = (g: G, x: number, y: number, r: number, tonto: boolean) => {
  elipse(g, '#fffaf0', x, y, r, r);
  if (tonto) {
    risco(g, CONTORNO, 2, x - r * 0.5, y - r * 0.5, x + r * 0.5, y + r * 0.5);
    risco(g, CONTORNO, 2, x + r * 0.5, y - r * 0.5, x - r * 0.5, y + r * 0.5);
    return;
  }
  elipse(g, CONTORNO, x + r * 0.3, y, r * 0.55, r * 0.65);
  g.fillStyle = '#fffaf0';
  g.fillRect(Math.round(x), Math.round(y - r * 0.5), 1, 2);
};

type Cores = { a: string; b: string; c: string };
const DOURADO: Cores = { a: '#f2b92e', b: '#c27c1e', c: '#ffe27a' };

function corvo(g: G, asa: number, tonto: boolean, k: Cores) {
  poli(g, k.b, 24, 32, 6, 25, 10, 32, 4, 37, 24, 39);
  // a asa de trás, o corpo e a barriga
  poli(g, k.b, 30, 30, 26, 30 - 20 * asa, 36, 28 - 23 * asa, 44, 30);
  elipse(g, k.a, 35, 34, 17, 12);
  elipse(g, k.b, 34, 39, 14, 6);
  elipse(g, k.a, 36, 34, 15, 8);
  // a cabeça com o topete
  poli(g, k.a, 42, 20, 38, 9, 46, 15, 49, 7, 54, 17);
  elipse(g, k.a, 51, 26, 12, 11);
  elipse(g, k.c, 48, 20, 6, 3, -0.4);
  // o bico (aberto no susto)
  poli(g, '#ffb52e', 61, 22, 75, 28, 61, 29);
  poli(g, '#d9822b', 61, 30, tonto ? 69 : 72, tonto ? 37 : 30, 60, 34);
  olho(g, 54, 24, 6, tonto);
  if (!tonto) poli(g, k.b, 46, 15, 62, 20, 60, 22, 47, 19); // a sobrancelha de encrenqueiro
  // a asa da frente
  poli(g, k.c, 25, 32, 17, 31 - 25 * asa, 26, 32 - 28 * asa, 43, 33, 34, 37);
  poli(g, k.a, 28, 33, 23, 32 - 21 * asa, 30, 32 - 21 * asa, 42, 33);
}
function gafanhoto(g: G, pulo: number, tonto: boolean, k: Cores) {
  risco(g, k.b, 2, 48, 18, 54, 6, 59, 5);
  risco(g, k.b, 2, 45, 18, 49, 5, 53, 3);
  risco(g, k.b, 3, 34, 33, 37, 41);
  risco(g, k.b, 3, 42, 32, 46, 40);
  elipse(g, k.a, 27, 28, 19, 8, -0.12);
  elipse(g, k.c, 29, 32, 15, 4, -0.12);
  poli(g, k.b, 8, 27, 22, 19, 38, 23, 20, 27);
  elipse(g, k.a, 47, 23, 9, 8);
  olho(g, 50, 20, 5, tonto);
  // a perna de pular: o joelho alto, esticada no salto
  risco(g, k.b, 5, 27, 29, 17 - 3 * pulo, 15 + 8 * pulo);
  risco(g, k.b, 3, 17 - 3 * pulo, 15 + 8 * pulo, 13 - 9 * pulo, 39);
}
function mosca(g: G, asa: number, tonto: boolean, k: Cores) {
  elipse(g, '#e4eeff', 19, 14 - 4 * asa, 12, 6, 0.5 + 0.4 * asa);
  elipse(g, '#b9cbe8', 27, 13 + 4 * asa, 11, 5, -0.5 - 0.4 * asa);
  elipse(g, k.a, 22, 26, 13, 10);
  elipse(g, k.b, 21, 30, 10, 5);
  risco(g, k.c, 2, 15, 19, 14, 30);
  risco(g, k.c, 2, 21, 17, 20, 32);
  elipse(g, k.a, 36, 25, 8, 8);
  if (tonto) olho(g, 39, 22, 5, true);
  else {
    elipse(g, '#e2483d', 39, 21, 6, 6);
    elipse(g, '#ff9a86', 37, 19, 2, 2);
  }
  risco(g, k.b, 2, 42, 30, 45, 34);
}
function toupeira(g: G, olha: number, tonto: boolean, k: Cores) {
  elipse(g, k.a, 28, 42, 17, 25);
  elipse(g, k.c, 28, 50, 11, 16);
  elipse(g, '#f0b9a8', 11, 42, 6, 5, 0.4);
  elipse(g, '#f0b9a8', 45, 42, 6, 5, -0.4);
  // o capacete de mineiro com a lanterna
  elipse(g, '#f2b92e', 28, 20, 15, 10);
  poli(g, '#c27c1e', 10, 22, 46, 22, 46, 26, 10, 26);
  elipse(g, '#fffaf0', 28, 16, 4, 4);
  olho(g, 21 + olha, 31, 4, tonto);
  olho(g, 34 + olha, 31, 4, tonto);
  elipse(g, '#ee7f8b', 28 + olha * 2, 37, 5, 4);
  g.fillStyle = '#fffaf0';
  g.fillRect(25, 42, 3, 5);
  g.fillRect(29, 42, 3, 5);
}
function joaninha(g: G, asa: number) {
  elipse(g, '#e4eeff', 15, 12 - 3 * asa, 11, 5, 0.5 + 0.3 * asa);
  elipse(g, '#2f2638', 35, 24, 9, 8);
  risco(g, '#2f2638', 2, 38, 17, 42, 9);
  risco(g, '#2f2638', 2, 34, 16, 35, 8);
  elipse(g, '#e2483d', 21, 24, 15, 12);
  elipse(g, '#a92f35', 21, 30, 12, 5);
  elipse(g, '#ff9a86', 17, 16, 5, 2, -0.3);
  risco(g, '#2f2638', 2, 8, 25, 33, 21);
  for (const [x, y] of [[15, 21], [25, 17], [18, 31], [28, 28]]) elipse(g, '#2f2638', x, y, 2.6, 2.6);
  olho(g, 38, 22, 4, false);
}
/** Os legumes da horta; `x, y` é o meio do pé. A cenoura também é a munição e o alvo da rodada bônus. */
function legume(g: G, tipo: number, x: number, y: number) {
  const folhas = (cor: string, alto: number) => {
    risco(g, cor, 4, x - 1, y - 12, x - 7, y - alto);
    risco(g, '#7fb04e', 4, x, y - 12, x, y - alto - 4);
    risco(g, cor, 4, x + 1, y - 12, x + 7, y - alto + 1);
  };
  if (tipo === 0) {
    folhas('#4f8a3c', 22);
    poli(g, '#f08a3c', x - 7, y - 12, x + 7, y - 12, x + 4, y, x, y + 6, x - 4, y);
    poli(g, '#ffb066', x - 5, y - 11, x - 1, y - 11, x - 1, y);
    risco(g, '#c9622a', 1.6, x + 1, y - 7, x + 5, y - 7);
  } else if (tipo === 1) {
    elipse(g, '#4f8a3c', x, y - 7, 13, 10);
    elipse(g, '#7fb04e', x - 3, y - 9, 9, 8);
    elipse(g, '#b6d67a', x - 1, y - 10, 5, 5);
    risco(g, '#4f8a3c', 1.6, x - 8, y - 4, x - 1, y - 9, x + 6, y - 14);
  } else {
    folhas('#4f8a3c', 20);
    elipse(g, '#b8407a', x, y - 6, 9, 9);
    elipse(g, '#7c2a5c', x + 1, y - 2, 7, 5);
    elipse(g, '#f08ab0', x - 3, y - 9, 3, 3);
  }
}
const CORES_DOS_LEGUMES = ['#4f8a3c', '#7fb04e', '#b6d67a', '#f08a3c', '#ffb066', '#c9622a', '#b8407a', '#7c2a5c', '#f08ab0'];

export interface Figura {
  voo: HTMLCanvasElement[];
  tonto: HTMLCanvasElement;
  branco: HTMLCanvasElement;
}
/** A mesma figura toda creme: o piscar do acerto. */
function branquear(c: HTMLCanvasElement) {
  const b = document.createElement('canvas');
  b.width = c.width;
  b.height = c.height;
  const g = b.getContext('2d')!;
  g.drawImage(c, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = CREME;
  g.fillRect(0, 0, b.width, b.height);
  return b;
}
const COMUNS = ['#fffaf0', CONTORNO, '#ffb52e', '#d9822b', '#e4eeff', '#b9cbe8', '#e2483d', '#ff9a86', '#a92f35', '#2f2638', '#f0b9a8', '#ee7f8b', '#f2b92e', '#c27c1e'];
function figura(w: number, h: number, k: Cores, quadros: number[], pinta: (g: G, v: number, tonto: boolean, k: Cores) => void): Figura {
  const cores = [...COMUNS, k.a, k.b, k.c];
  const tonto = assar(w, h, cores, (g) => pinta(g, 0.4, true, k));
  return { voo: quadros.map((v) => assar(w, h, cores, (g) => pinta(g, v, false, k))), tonto, branco: branquear(tonto) };
}

export type Elenco = ReturnType<typeof montarElenco>;
let pronto: Elenco | null = null;
/** O elenco inteiro, assado uma vez por página (~20 ms). */
export const elenco = () => (pronto ??= montarElenco());
function montarElenco() {
  const BATE = [1, 0.45, -0.35, -0.8, -0.35, 0.45];
  const comuns = (d: boolean) => ({
    corvo: figura(80, 62, d ? DOURADO : { a: '#5a4b8a', b: '#3b3062', c: '#8b7bc0' }, BATE, corvo),
    gafanhoto: figura(64, 46, d ? DOURADO : { a: '#c9d843', b: '#7f9a2c', c: '#fff1a8' }, [0, 0.35, 0.7, 1, 0.7, 0.35], gafanhoto),
    mosca: figura(50, 40, d ? DOURADO : { a: '#4a6a9a', b: '#33486e', c: '#9cc0e0' }, [1, -1], mosca),
    toupeira: figura(56, 72, d ? DOURADO : { a: '#8a6450', b: '#5f4238', c: '#c79a7c' }, [-1, -1, 0, 1, 1, 0], toupeira),
  });
  const semK = { a: '#e2483d', b: '#a92f35', c: '#ff9a86' };
  return {
    normal: comuns(false),
    dourado: comuns(true),
    joaninha: figura(48, 42, semK, [1, -1], (g, v) => joaninha(g, v)),
    /** A cenoura que gira: 16 ângulos. */
    cenoura: Array.from({ length: 16 }, (_, i) =>
      assar(56, 56, CORES_DOS_LEGUMES, (g) => {
        g.translate(28, 28);
        g.rotate((i * Math.PI) / 8);
        g.scale(1.25, 1.25);
        legume(g, 0, 0, 7);
      }),
    ),
    municao: Array.from({ length: 8 }, (_, i) =>
      assar(40, 40, CORES_DOS_LEGUMES, (g) => {
        g.translate(20, 20);
        g.rotate((i * Math.PI) / 4);
        g.scale(0.7, 0.7);
        legume(g, 0, 0, 7);
      }),
    ),
    legumes: [0, 1, 2].map((t) => assar(34, 44, CORES_DOS_LEGUMES, (g) => legume(g, t, 17, 32), false)),
    legumesSoltos: [0, 1, 2].map((t) => assar(34, 44, CORES_DOS_LEGUMES, (g) => legume(g, t, 17, 32))),
  };
}

/** OS ALGARISMOS em pixels (5 × 7), com contorno: um texto só de números e sinais, nunca de palavras. */
const LETRAS: Record<string, string> = {
  '0': '0e11111111110e', '1': '040c040404040e', '2': '0e11010204081f', '3': '1f02040201110e', '4': '02060a121f0202', '5': '1f101e0101110e',
  '6': '0608101e11110e', '7': '1f010204080808', '8': '0e11110e11110e', '9': '0e11110f01020c', '+': '0004041f040400', '×': '00110a040a1100',
  '−': '0000001f000000', '/': '01010204081010',
};
const textos = new Map<string, HTMLCanvasElement>();
export function numero(texto: string, cor: string, e: number): HTMLCanvasElement {
  const chave = `${texto}|${cor}|${e}`;
  let c = textos.get(chave);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = (texto.length * 6 + 1) * e + 2;
  c.height = 9 * e + 2;
  const g = c.getContext('2d')!;
  const passe = (dx: number, dy: number, k: string) => {
    g.fillStyle = k;
    [...texto].forEach((ch, n) => {
      const m = LETRAS[ch];
      if (!m) return;
      for (let y = 0; y < 7; y++) {
        const linha = parseInt(m.slice(y * 2, y * 2 + 2), 16);
        for (let x = 0; x < 5; x++) if (linha & (16 >> x)) g.fillRect((n * 6 + 1 + x) * e + 1 + dx, (1 + y) * e + 1 + dy, e, e);
      }
    });
  };
  const o = Math.max(1, e - 1);
  for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o], [-o, -o], [o, -o], [-o, o], [o, o], [0, o + 1]]) passe(dx, dy, CONTORNO);
  passe(0, 0, cor);
  if (textos.size > 300) textos.clear();
  textos.set(chave, c);
  return c;
}
