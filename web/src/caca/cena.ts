import { ehAmigo, ehPraga, multiplicador, posicao, type Praga } from './voo';
import { CONTORNO, CREME, elenco, type Figura, numero } from './bichosPixel';

/**
 * A CENA DA CAÇA REVISADA (01/01/2027): a horta do entardecer à noite, uma tela de 640 × 360 em pixel art (2 px por unidade do
 * voo). A ideia é A HORTA SER O PLACAR: a praga que foge leva um legume, e o buraco fica até o fim da partida. Só desenho: a
 * conta do voo, os pontos e o servidor não sabem dos legumes.
 */
export const W = 640;
export const H = 360;
export const U = 2;
const CHAO = 276;
type G = CanvasRenderingContext2D;

/** Os 30 legumes, em três fileiras; o canto da esquerda é do coelho. */
export const LEGUMES = Array.from({ length: 30 }, (_, i) => {
  const f = Math.floor(i / 10);
  return { x: 108 + (i % 10) * 50 + (f % 2) * 24, y: 298 + f * 24, tipo: (i * 7 + f) % 3 };
});
/** No último quarto do voo ela rouba. */
const ROUBA = 0.75;

const misto = (a: string, b: string, k: number) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/** A hora de cada onda: a tarde, o pôr do sol, o crepúsculo e a noite. */
const HORAS = [
  { alto: '#86a9c9', baixo: '#f6d9a8', longe: '#a9bda0', perto: '#86a380', mato: '#6e8f5e', terra: '#8a5c44', sombra: '#6f4838', astro: '#fff0c0', y: 96 },
  { alto: '#7c93bd', baixo: '#f8c490', longe: '#a5ab98', perto: '#7f9478', mato: '#66855a', terra: '#855742', sombra: '#694437', astro: '#ffe2a0', y: 132 },
  { alto: '#67689c', baixo: '#f2a07c', longe: '#907f92', perto: '#6b7670', mato: '#566e54', terra: '#754b40', sombra: '#5b3a36', astro: '#ffc07a', y: 176 },
  { alto: '#4a4a80', baixo: '#b57a92', longe: '#6c6488', perto: '#525f6c', mato: '#465c50', terra: '#62423e', sombra: '#4c3234', astro: '#f6efd8', y: 92 },
  { alto: '#333660', baixo: '#6b6296', longe: '#4f4f78', perto: '#414c62', mato: '#3a4d4a', terra: '#52393c', sombra: '#3f2b32', astro: '#fff8e0', y: 66 },
];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const disco = (g: G, cor: string, x: number, y: number, rx: number, ry = rx) => {
  g.fillStyle = cor;
  for (let j = -ry; j <= ry; j++) {
    const m = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2));
    g.fillRect(x - m, y + j, m * 2, 1);
  }
};

const fundos: HTMLCanvasElement[] = [];
export function fundo(hora: number): HTMLCanvasElement {
  const n = Math.min(HORAS.length - 1, Math.max(0, hora));
  return (fundos[n] ??= pintarFundo(HORAS[n], n));
}
function pintarFundo(h: (typeof HORAS)[number], n: number) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  // o céu em degraus, com o pontilhado entre um e outro
  const DEGRAUS = 9;
  const faixas = Array.from({ length: DEGRAUS + 1 }, (_, i) => misto(h.alto, h.baixo, i / DEGRAUS));
  for (let y = 0; y < 250; y++) {
    const p = (y / 250) * DEGRAUS;
    const i = Math.floor(p);
    g.fillStyle = faixas[i];
    g.fillRect(0, y, W, 1);
    g.fillStyle = faixas[Math.min(DEGRAUS, i + 1)];
    for (let x = 0; x < 4; x++) if (BAYER[(y % 4) * 4 + x] / 16 < p - i) for (let X = x; X < W; X += 4) g.fillRect(X, y, 1, 1);
  }
  // as estrelas, da quarta hora em diante
  if (n >= 3) {
    g.fillStyle = '#fff8e0';
    for (let i = 0; i < (n - 2) * 34; i++) g.fillRect((i * 197) % W, (i * 89) % 150, i % 7 ? 1 : 2, i % 7 ? 1 : 2);
  }
  // o sol que desce; de noite, a lua
  const ax = n < 3 ? 452 : 486;
  disco(g, misto(h.astro, h.baixo, 0.65), ax, h.y, 34);
  disco(g, misto(h.astro, h.baixo, 0.35), ax, h.y, 28);
  disco(g, h.astro, ax, h.y, 22);
  if (n >= 3) {
    disco(g, misto(h.astro, h.alto, 0.2), ax - 7, h.y - 5, 5);
    disco(g, misto(h.astro, h.alto, 0.2), ax + 8, h.y + 6, 3);
  }
  // os morros, três planos: quanto mais longe, mais claro e mais da cor do céu
  const morro = (cor: string, luz: string, y: (x: number) => number) => {
    for (let x = 0; x < W; x++) {
      const t = Math.round(y(x));
      g.fillStyle = cor;
      g.fillRect(x, t, 1, CHAO - t);
      g.fillStyle = luz;
      g.fillRect(x, t, 1, 2);
    }
  };
  morro(misto(h.longe, h.baixo, 0.45), misto(h.longe, h.baixo, 0.65), (x) => 196 - 20 * Math.sin(x / 88 + 1) - 7 * Math.sin(x / 31));
  morro(h.longe, misto(h.longe, h.baixo, 0.35), (x) => 222 - 15 * Math.sin(x / 70 + 3.6) - 4 * Math.sin(x / 23));
  for (const [x, y] of [[96, 224], [116, 220], [134, 222], [352, 212], [374, 210]]) {
    disco(g, misto(h.longe, h.perto, 0.7), x, y - 8, 8, 10);
    g.fillRect(x - 1, y, 2, 8);
  }
  morro(h.perto, misto(h.perto, h.baixo, 0.3), (x) => 246 - 7 * Math.sin(x / 54 + 2));
  // a toca: o monte com a porta redonda, a chaminé e a janela acesa
  const T = { x: 548, y: 252 };
  disco(g, misto(h.mato, h.perto, 0.35), T.x, T.y, 66, 44);
  disco(g, misto(misto(h.mato, h.perto, 0.35), h.baixo, 0.25), T.x - 10, T.y - 10, 50, 28);
  disco(g, misto(h.mato, h.perto, 0.35), T.x - 8, T.y - 5, 52, 30);
  g.fillStyle = h.sombra;
  g.fillRect(T.x + 26, T.y - 56, 10, 26);
  g.fillRect(T.x + 24, T.y - 58, 14, 4);
  disco(g, h.sombra, T.x - 6, T.y - 6, 20);
  disco(g, misto('#a8693f', h.sombra, n * 0.14), T.x - 6, T.y - 6, 16);
  g.fillStyle = misto('#7c4a30', h.sombra, n * 0.14);
  for (const d of [-8, 0, 8]) g.fillRect(T.x - 6 + d, T.y - 20, 1, 29);
  disco(g, '#ffd27a', T.x - 16, T.y - 5, 2);
  disco(g, h.sombra, T.x + 33, T.y - 12, 10);
  disco(g, '#ffd98a', T.x + 33, T.y - 12, 7);
  g.fillStyle = h.sombra;
  g.fillRect(T.x + 32, T.y - 19, 2, 14);
  g.fillRect(T.x + 26, T.y - 13, 14, 2);
  // as duas árvores que fecham a cena à esquerda
  for (const [x, y, r] of [[22, 176, 44], [88, 212, 28]]) {
    g.fillStyle = h.sombra;
    g.fillRect(x - 5, y + r - 12, 10, 264 - y - r + 14);
    disco(g, misto(h.mato, h.sombra, 0.35), x, y + 6, r, Math.round(r * 0.9));
    disco(g, h.mato, x - 3, y, r - 3, Math.round(r * 0.82));
    disco(g, misto(h.mato, h.baixo, 0.28), x + 10, y - 10, Math.round(r * 0.5), Math.round(r * 0.36));
  }
  // a grama e a cerca
  g.fillStyle = h.mato;
  g.fillRect(0, 258, W, 20);
  const madeira = misto('#b98a5e', h.sombra, 0.1 + n * 0.13);
  const escura = misto(madeira, h.sombra, 0.6);
  for (const y of [246, 258]) {
    g.fillStyle = madeira;
    g.fillRect(0, y, W, 4);
    g.fillStyle = escura;
    g.fillRect(0, y + 4, W, 1);
  }
  for (let x = 12; x < W; x += 36) {
    g.fillStyle = madeira;
    g.fillRect(x, 238, 8, 32);
    g.fillRect(x + 2, 236, 4, 2);
    g.fillStyle = escura;
    g.fillRect(x + 6, 238, 2, 32);
  }
  g.fillStyle = misto(h.mato, h.baixo, 0.22);
  for (let x = 0; x < W; x += 5) g.fillRect(x, 268 - ((x * 7) % 5), 2, 8);
  // a terra, com os sulcos entre as fileiras
  g.fillStyle = h.terra;
  g.fillRect(0, CHAO, W, H - CHAO);
  for (const y of [CHAO, 304, 328, 352]) {
    g.fillStyle = h.sombra;
    g.fillRect(0, y, W, 5);
    g.fillStyle = misto(h.terra, h.baixo, 0.2);
    g.fillRect(0, y + 5, W, 2);
  }
  g.fillStyle = h.sombra;
  for (let i = 0; i < 90; i++) g.fillRect((i * 149) % W, CHAO + 10 + ((i * 53) % 72), 3, 1);
  return c;
}

export interface Solta { x: number; y: number; vx: number; vy: number; cor: string; em: number; dura: number; lado: number }
export interface Abate { i: number; p: Praga; x: number; y: number; em: number; pontos: number; legume: number | null; combo: number }
export interface Tiro { x: number; y: number; em: number; acertou: boolean }

/** O que a partida inteira lembra (não só a onda): os legumes levados e as contas do fim. */
export interface Memoria { levados: Set<number>; maiorCombo: number; salvos: number }
export const memoriaNova = (): Memoria => ({ levados: new Set(), maiorCombo: 0, salvos: 0 });

export interface Estado {
  hora: number;
  agora: number;
  /** O tempo da onda, ou null fora dela. */
  ms: number | null;
  pragas: Praga[];
  abatidas: ReadonlySet<number>;
  /** Qual legume cada praga está levando agora. */
  roubos: Map<number, number>;
  memoria: Memoria;
  abates: Abate[];
  soltas: Solta[];
  tiros: Tiro[];
  mira: { x: number; y: number } | null;
  combo: number;
  /** Quando o combo quebrou, e de quanto era. */
  quebra: { em: number; de: number } | null;
  pontos: number;
  pontosEm: number;
  municao: number | null;
  erros: number | null;
  /** De 1 a 0: o tempo que sobra da onda. */
  resta: number | null;
  humor: 'mirando' | 'alegre' | 'triste';
  coelho: { costas: CanvasImageSource[]; frente: CanvasImageSource[]; parado: CanvasImageSource[] } | null;
  menosMovimento: boolean;
  /** A horta do fim: sem o placar em cima. */
  semPlacar?: boolean;
}

/** Os roubos deste instante: a praga viva no último quarto do voo escolhe o legume mais perto. Devolve as que roubaram agora. */
export function atualizarRoubos(e: Pick<Estado, 'pragas' | 'abatidas' | 'roubos' | 'memoria'>, ms: number): number[] {
  const novos: number[] = [];
  e.pragas.forEach((p, i) => {
    if (!ehPraga(p) || e.abatidas.has(i)) return;
    if (ms > p.t + p.vida) {
      const l = e.roubos.get(i);
      if (l !== undefined) e.memoria.levados.add(l);
      return;
    }
    if (ms < p.t + p.vida * ROUBA || e.roubos.has(i)) return;
    const pos = posicao(p, ms);
    if (!pos) return;
    const ocupados = new Set([...e.memoria.levados, ...e.roubos.values()]);
    let melhor = -1;
    let menor = Infinity;
    LEGUMES.forEach((l, k) => {
      const d = Math.abs(l.x - pos.x * U) + l.y * 0.2;
      if (!ocupados.has(k) && d < menor) {
        menor = d;
        melhor = k;
      }
    });
    if (melhor >= 0) {
      e.roubos.set(i, melhor);
      novos.push(i);
    }
  });
  return novos;
}

const meio = (g: G, img: CanvasImageSource & { width: number; height: number }, x: number, y: number) =>
  g.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
const legumeEm = (g: G, k: number, x: number, y: number, solto: boolean) => {
  const el = elenco();
  g.drawImage((solto ? el.legumesSoltos : el.legumes)[LEGUMES[k].tipo], Math.round(x - 17), Math.round(y - 32));
};
function figuraDe(p: Praga): Figura | null {
  const el = elenco();
  if (p.tipo === 'joaninha') return el.joaninha;
  if (p.tipo === 'cenoura') return null;
  return (p.dourada ? el.dourado : el.normal)[p.tipo];
}
const virado = (g: G, x: number, y: number, dir: number, pinta: () => void, giro = 0, ex = 1, ey = 1) => {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (giro) g.rotate(giro);
  g.scale(dir * ex, ey);
  pinta();
  g.restore();
};
const RITMO: Record<string, number> = { corvo: 75, gafanhoto: 90, mosca: 45, joaninha: 60, toupeira: 150 };

export function desenharCena(g: G, e: Estado) {
  const el = elenco();
  const s = e.menosMovimento ? 0 : e.agora;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(fundo(e.hora), 0, 0);
  const h = HORAS[Math.min(4, e.hora)];
  // as nuvens passam devagar, e a fumaça sai da chaminé
  [[0, 46, 1], [250, 84, 0.7], [470, 30, 0.85]].forEach(([x0, y, k], i) => {
    const x = Math.round(((x0 + (s / 1000) * (3 + i)) % (W + 140)) - 70);
    const cor = misto(h.baixo, '#ffffff', 0.45);
    const som = misto(h.baixo, h.alto, 0.3);
    disco(g, som, x, y + 3, Math.round(40 * k), Math.round(7 * k));
    disco(g, cor, x - Math.round(14 * k), y - 4, Math.round(16 * k), Math.round(9 * k));
    disco(g, cor, x + Math.round(10 * k), y - 7, Math.round(18 * k), Math.round(12 * k));
    disco(g, cor, x, y, Math.round(38 * k), Math.round(6 * k));
  });
  for (let i = 0; i < 4; i++) {
    const k = ((s / 3200 + i / 4) % 1);
    g.globalAlpha = 0.5 * (1 - k);
    disco(g, misto(h.baixo, '#ffffff', 0.5), Math.round(579 + Math.sin(k * 5 + i) * 5), Math.round(190 - k * 44), Math.round(3 + k * 6));
  }
  g.globalAlpha = 1;

  // A HORTA: cada legume no lugar, o buraco do que foi levado, e o que ainda está no ar não está na terra
  const noAr = new Set(e.roubos.values());
  for (const [i, l] of e.roubos) if (e.abatidas.has(i)) noAr.delete(l);
  const voltando = new Map<number, Abate>();
  for (const a of e.abates) if (a.legume !== null && e.agora - a.em < 620) voltando.set(a.legume, a);
  LEGUMES.forEach((l, k) => {
    if (e.memoria.levados.has(k) || noAr.has(k) || voltando.has(k)) {
      disco(g, h.sombra, l.x, l.y + 1, 11, 4);
      disco(g, misto(h.sombra, CONTORNO, 0.6), l.x, l.y + 2, 8, 2);
      return;
    }
    g.globalAlpha = 0.45;
    disco(g, CONTORNO, l.x, l.y + 3, 12, 3);
    g.globalAlpha = 1;
    const balanca = e.menosMovimento ? 0 : Math.round(Math.sin(e.agora / 700 + k * 1.3) * 0.8);
    legumeEm(g, k, l.x + balanca, l.y, false);
  });

  // as pragas
  if (e.ms !== null) {
    const ms = e.ms;
    e.pragas.forEach((p, i) => {
      if (e.abatidas.has(i)) return;
      const pos = posicao(p, ms);
      if (!pos) return;
      const x = pos.x * U;
      const y = pos.y * U;
      const dir = p.vx >= 0 ? 1 : -1;
      if (p.tipo === 'cenoura') return meio(g, el.cenoura[Math.floor((ms + i * 113) / 90) % 16], x, y);
      const f = figuraDe(p)!;
      const q = f.voo[Math.floor((ms + i * 61) / RITMO[p.tipo]) % f.voo.length];
      if (p.dourada) for (let k = 0; k < 6; k++) {
        const a = e.agora / 260 + (k * Math.PI) / 3;
        const t = (k + Math.floor(e.agora / 110)) % 3 === 0 ? 4 : 2;
        g.fillStyle = k % 2 ? '#fff0b0' : '#ffd23a';
        g.fillRect(Math.round(x + Math.cos(a) * 42), Math.round(y + Math.sin(a) * 28), t, t);
      }
      const rouba = e.roubos.get(i);
      if (p.tipo === 'toupeira') {
        // sai da terra: o que está abaixo da boca do buraco não aparece
        const boca = (p.y0 - 2) * U;
        const Y = y + 14;
        disco(g, misto(h.sombra, CONTORNO, 0.6), x | 0, boca + 2, 24, 6);
        g.save();
        g.beginPath();
        g.rect(x - 40, 0, 80, boca + 4);
        g.clip();
        if (rouba !== undefined) legumeEm(g, rouba, x, Y - 30, true);
        meio(g, q, x, Y);
        g.restore();
        disco(g, h.terra, x | 0, boca + 7, 26, 4);
        disco(g, misto(h.terra, h.baixo, 0.25), (x | 0) - 4, boca + 5, 16, 2);
        return;
      }
      if (rouba !== undefined) {
        // o legume salta da terra até ela e vai pendurado
        const l = LEGUMES[rouba];
        const k = Math.min(1, (ms - (p.t + p.vida * ROUBA)) / 260);
        const lx = l.x + (x - l.x) * k;
        const ly = l.y + (y + 42 - l.y) * k - Math.sin(k * Math.PI) * 26;
        legumeEm(g, rouba, lx, ly, true);
      }
      const inclina = p.tipo === 'corvo' ? Math.max(-0.25, Math.min(0.25, Math.cos(((ms - p.t) / 1000) * p.freq * 2 * Math.PI) * p.amp * 0.02)) : 0;
      virado(g, x, y, dir, () => meio(g, q, 0, 0), inclina * dir);
    });
  }

  // as abatidas: pisca, cai girando (opaca) e vira poeira no chão; o legume salvo volta para o lugar
  for (const a of e.abates) {
    const t = Math.max(0, e.agora - a.em);
    const sg = t / 1000;
    const dir = a.p.vx >= 0 ? 1 : -1;
    if (a.legume !== null && t < 620) {
      const l = LEGUMES[a.legume];
      const k = Math.min(1, t / 620);
      legumeEm(g, a.legume, a.x + (l.x - a.x) * k, a.y + 30 + (l.y - a.y - 30) * k * k - Math.sin(k * Math.PI) * 30, true);
    }
    if (a.p.tipo === 'cenoura') continue;
    const f = figuraDe(a.p)!;
    if (ehAmigo(a.p)) {
      if (t < 900) virado(g, a.x + dir * 80 * sg, a.y - 190 * sg, dir, () => meio(g, f.voo[Math.floor(t / 40) % 2], 0, 0));
      continue;
    }
    if (a.p.tipo === 'toupeira') {
      if (t < 500) {
        g.save();
        g.beginPath();
        g.rect(a.x - 40, 0, 80, (a.p.y0 - 2) * U + 4);
        g.clip();
        meio(g, t < 80 ? f.branco : f.tonto, a.x, a.y + 14 + Math.max(0, t - 130) * 0.2);
        g.restore();
      }
    } else {
      const y = a.y - 50 * sg + 330 * sg * sg;
      const chao = CHAO + 16;
      if (y < chao) {
        const amassa = t < 80 ? 1.18 : 1;
        virado(g, a.x + dir * 30 * sg, y, dir, () => meio(g, t < 80 ? f.branco : f.tonto, 0, 0), t < 80 ? 0 : (sg - 0.08) * 7, amassa, 1 / amassa);
      } else {
        const cai = (Math.sqrt(2500 + 4 * 330 * (chao - a.y)) + 50) / 660;
        const k = (sg - cai) / 0.3;
        if (k >= 0 && k < 1) for (const d of [-1, 0, 1]) disco(g, misto(h.terra, '#ffffff', 0.4), Math.round(a.x + dir * 30 * cai + d * (8 + 16 * k)), Math.round(chao - 4 - (d ? 0 : 9) * k), Math.round(7 * (1 - k)));
      }
    }
  }
  // as penas, os brilhos e a terra
  for (const p of e.soltas) {
    const t = (e.agora - p.em) / 1000;
    if (t < 0 || t * 1000 > p.dura) continue;
    const k = 1 - (t * 1000) / p.dura;
    const l = Math.max(1, Math.round(p.lado * Math.min(1, k * 1.8)));
    g.fillStyle = p.cor;
    g.fillRect(Math.round(p.x + p.vx * t), Math.round(p.y + p.vy * t + 170 * t * t), l, Math.max(1, Math.round(l * 0.6)));
  }

  // O COELHO, no canto: atira as cenouras, e no fim da onda vira para quem joga
  const CX = 38;
  const CY = 352;
  const ultimo = e.tiros[e.tiros.length - 1];
  if (e.coelho) {
    g.globalAlpha = 0.4;
    disco(g, CONTORNO, CX, CY - 1, 26, 5);
    g.globalAlpha = 1;
    const lista = e.humor === 'mirando' ? e.coelho.costas : e.humor === 'alegre' ? e.coelho.frente : e.coelho.parado;
    const q = lista[Math.floor(s / (e.humor === 'alegre' ? 110 : 170)) % lista.length];
    const arremessa = e.humor === 'mirando' && ultimo && e.agora - ultimo.em < 120 ? 1 - (e.agora - ultimo.em) / 120 : 0;
    const pula = e.humor === 'alegre' && !e.menosMovimento ? Math.round(Math.abs(Math.sin(e.agora / 190)) * 9) : 0;
    virado(g, CX + 3 * arremessa, CY - pula, 1, () => g.drawImage(q, -72, -118), arremessa * 0.1, 1 + 0.05 * arremessa, 1 - 0.07 * arremessa);
  }
  // o tiro: a cenoura voa do coelho ao lugar da mira (o acerto já valeu no clique), e a marca do que aconteceu lá
  for (const t of e.tiros) {
    // o tiro pode ter saído um instante depois de este quadro ler a hora
    const d = Math.max(0, e.agora - t.em);
    if (d < 50) {
      const k = d / 50;
      meio(g, el.municao[Math.floor(d / 14) % 8], 58 + (t.x - 58) * k, 288 + (t.y - 288) * k);
    }
    if (t.acertou && d < 200) {
      const k = d / 200;
      g.fillStyle = d < 90 ? '#ffffff' : '#ffe27a';
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + 0.2;
        const r = 16 + 26 * k;
        const l = Math.round((i % 2 ? 4 : 7) * (1 - k)) + 1;
        g.fillRect(Math.round(t.x + Math.cos(a) * r - l / 2), Math.round(t.y + Math.sin(a) * r - l / 2), l, l);
      }
    } else if (!t.acertou && d < 420) {
      const k = d / 420;
      if (k < 0.5) for (const i of [0, 1, 2, 3]) disco(g, '#e9dcd0', Math.round(t.x + Math.cos(i * 1.57 + 0.8) * 16 * k * 2), Math.round(t.y + Math.sin(i * 1.57 + 0.8) * 12 * k * 2), Math.round(6 * (1 - k * 2)) + 1);
      const c = numero('×', '#ff6b5a', 4);
      g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      meio(g, c, t.x, t.y - 20 * k);
      g.globalAlpha = 1;
    }
  }
  // os pontos, maiores com o combo
  for (const a of e.abates) {
    const t = e.agora - a.em;
    if (t > 950) continue;
    const salta = t < 110 ? 1 : 0;
    const c = numero(`${a.pontos < 0 ? '−' : '+'}${Math.abs(a.pontos)}`, a.pontos < 0 ? '#ff6b5a' : a.p.dourada ? '#ffd23a' : multiplicador(a.combo) === 3 ? '#ffb066' : CREME, (a.p.dourada || a.combo >= 8 ? 3 : 2) + salta);
    g.globalAlpha = t > 700 ? 1 - (t - 700) / 250 : 1;
    meio(g, c, Math.max(c.width / 2 + 4, Math.min(W - c.width / 2 - 4, a.x)), Math.max(78, a.y - 50 - t * 0.03));
    g.globalAlpha = 1;
  }

  // a mira, com o combo em volta: oito marcas, que acendem no 4º (×2) e no 8º (×3) e se quebram no erro
  if (e.mira && !(ultimo?.acertou && e.agora - ultimo.em < 180)) {
    const { x, y } = e.mira;
    const aperta = ultimo && e.agora - ultimo.em < 110 ? 4 : 0;
    for (const [cor, o] of [[CONTORNO, 1], ['#ffffff', 0]] as const) {
      g.fillStyle = cor;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const r = 9 + aperta;
        const w = dx ? 9 : 3;
        const a = dy ? 9 : 3;
        g.fillRect(Math.round(x + dx * (r + 4) - w / 2) - o, Math.round(y + dy * (r + 4) - a / 2) - o, w + o * 2, a + o * 2);
      }
      g.fillRect(Math.round(x) - 1 - o, Math.round(y) - 1 - o, 3 + o * 2, 3 + o * 2);
    }
    for (let i = 0; i < 8 && e.combo > 0; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 4 + Math.PI / 8;
      marca(g, x + Math.cos(a) * 27, y + Math.sin(a) * 27, i < e.combo, e.combo, 4);
    }
  }
  if (!e.semPlacar) placarDaCena(g, e);
}

function marca(g: G, x: number, y: number, cheia: boolean, combo: number, l: number) {
  const X = Math.round(x - l / 2);
  const Y = Math.round(y - l / 2);
  g.fillStyle = CONTORNO;
  g.fillRect(X - 1, Y - 1, l + 2, l + 2);
  g.fillStyle = cheia ? (combo >= 8 ? '#ff8a3c' : combo >= 4 ? '#ffd23a' : CREME) : '#6b5a6e';
  g.fillRect(X, Y, l, l);
}
function placa(g: G, x: number, y: number, w: number, h: number) {
  g.fillStyle = CONTORNO;
  g.fillRect(x, y + 2, w, h - 4);
  g.fillRect(x + 2, y, w - 4, h);
  g.fillStyle = '#a8693f';
  g.fillRect(x + 2, y + 2, w - 4, h - 4);
  g.fillStyle = '#c98a56';
  g.fillRect(x + 2, y + 2, w - 4, 2);
  g.fillStyle = '#7c4a30';
  g.fillRect(x + 2, y + h - 5, w - 4, 3);
}
/** O placar mora dentro da cena: munição (ou os corações) à esquerda, pontos e tempo no meio, o combo à direita. */
function placarDaCena(g: G, e: Estado) {
  const el = elenco();
  const larg = 132;
  // com a mira ou uma praga embaixo de uma placa, ela fica translúcida: o placar nunca esconde um alvo
  const noAlto: number[] = e.mira && e.mira.y < 76 ? [e.mira.x] : [];
  if (e.ms !== null)
    e.pragas.forEach((p, i) => {
      const pos = e.abatidas.has(i) ? null : posicao(p, e.ms!);
      if (pos && pos.y * U < 76) noAlto.push(pos.x * U);
    });
  const veu = (x0: number, x1: number) => {
    g.globalAlpha = noAlto.some((x) => x > x0 - 34 && x < x1 + 34) ? 0.35 : 1;
  };
  veu(W / 2 - larg / 2, W / 2 + larg / 2);
  // uma marca por praga da onda: abatida, fugida ou ainda por vir
  const contam = e.pragas.map((p, i) => ({ p, i })).filter(({ p }) => ehPraga(p));
  placa(g, W / 2 - larg / 2, 8, larg, contam.length ? 54 : 42);
  // as ondas cheias apertam as marcas, para a fileira nunca passar da placa
  const passo = Math.max(3, Math.min(9, Math.floor((larg - 14) / Math.max(1, contam.length))));
  contam.slice(0, 39).forEach(({ p, i }, k) => {
    const x = Math.round(W / 2 - (Math.min(39, contam.length) * passo) / 2 + k * passo);
    const caiu = e.abatidas.has(i);
    const fugiu = !caiu && e.ms !== null && e.ms > p.t + p.vida;
    g.fillStyle = CONTORNO;
    g.fillRect(x, 48, passo - (passo > 4 ? 1 : 0), 8);
    g.fillStyle = caiu ? '#9be05a' : fugiu ? '#e2483d' : '#7c4a30';
    const l = Math.max(1, passo - (passo > 4 ? 3 : 1));
    if (fugiu) g.fillRect(x + 1, 51, l, 2);
    else g.fillRect(x + 1, 49, l, 6);
  });
  const novo = e.agora - e.pontosEm < 120;
  meio(g, numero(String(e.pontos), novo ? '#ffe27a' : CREME, 3), W / 2, 25);
  if (e.resta !== null) {
    const x = W / 2 - larg / 2 + 10;
    const w = larg - 20;
    g.fillStyle = CONTORNO;
    g.fillRect(x - 1, 39, w + 2, 6);
    g.fillStyle = e.resta < 0.2 ? '#ff6b5a' : '#ffd27a';
    g.fillRect(x, 40, Math.round(w * e.resta), 4);
  }
  veu(10, 104);
  if (e.erros !== null) {
    placa(g, 10, 8, 98, 32);
    for (let i = 0; i < 3; i++) coracao(g, 20 + i * 27, 15, i < e.erros);
  } else if (e.municao !== null) {
    const acaba = e.municao >= 0 && e.municao <= 3;
    placa(g, 10, 8, 92, 32);
    meio(g, el.municao[1], 30, 23);
    if (e.municao < 0) {
      // sem limite: o infinito são dois anéis que se encostam
      for (const [cor, o] of [[CONTORNO, 2], [CREME, 0]] as const)
        for (const x of [61, 77]) {
          disco(g, cor, x, 24, 9 + o, 6 + o);
          disco(g, cor === CREME ? '#7c4a30' : cor, x, 24, 5, 2);
        }
    } else meio(g, numero(String(e.municao), acaba && Math.floor(e.agora / 200) % 2 ? '#ff6b5a' : CREME, 3), 70, 24);
  }
  veu(W - 112, W - 10);
  const quebrou = e.quebra && e.agora - e.quebra.em < 500 ? (e.agora - e.quebra.em) / 500 : null;
  if (e.combo > 0 || quebrou !== null) {
    const m = quebrou !== null ? multiplicador(e.quebra!.de) : multiplicador(e.combo);
    const treme = quebrou !== null && !e.menosMovimento ? Math.round(Math.sin(e.agora / 18) * 4 * (1 - quebrou)) : 0;
    placa(g, W - 112 + treme, 8, 102, 32);
    meio(g, numero(`×${m}`, quebrou !== null ? '#ff6b5a' : m === 3 ? '#ff8a3c' : m === 2 ? '#ffd23a' : CREME, 3), W - 90 + treme, 24);
    for (let i = 0; i < 8; i++) {
      const cai = quebrou !== null ? quebrou * quebrou * (40 + i * 9) : 0;
      marca(g, W - 62 + (i % 4) * 13 + treme, 18 + Math.floor(i / 4) * 12 + cai, quebrou !== null ? i < e.quebra!.de : i < e.combo, e.combo, 6);
    }
  }
  g.globalAlpha = 1;
}
function coracao(g: G, x: number, y: number, cheio: boolean) {
  const m = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'];
  for (const [o, cor] of [[1, CONTORNO], [0, cheio ? '#ef5350' : '#5f4238']] as const)
    m.forEach((l, j) => [...l].forEach((c, i) => {
      if (c === '1') {
        g.fillStyle = cor;
        g.fillRect(x + i * 3 - o, y + j * 3 - o, 3 + o * 2, 3 + o * 2);
      }
    }));
  if (cheio) {
    g.fillStyle = '#ffb3a8';
    g.fillRect(x + 3, y + 3, 3, 3);
  }
}

/** As penas (ou a casca, as asas) que voam no acerto, e a terra do legume replantado. */
export function espalhar(soltas: Solta[], x: number, y: number, cores: string[], n: number, forca: number, em: number) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (i % 3) * 0.3;
    const v = forca * (0.55 + ((i * 37) % 10) / 20);
    soltas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, cor: cores[i % cores.length], em, dura: 480 + ((i * 71) % 260), lado: 4 + (i % 4) * 2 });
  }
}
export const CORES_DO_ACERTO: Record<string, string[]> = {
  corvo: ['#5a4b8a', '#8b7bc0', '#3b3062', CREME],
  gafanhoto: ['#c9d843', '#7f9a2c', '#fff1a8'],
  mosca: ['#4a6a9a', '#e4eeff', '#9cc0e0'],
  toupeira: ['#8a5c44', '#6f4838', '#c79a7c'],
  cenoura: ['#f08a3c', '#ffb066', '#7fb04e'],
  joaninha: [CREME, '#e4eeff'],
  dourada: ['#ffd23a', '#fff0b0', '#f2b92e'],
};
