import { chave } from '../i18n';
import { type Folha, LADO, type Tinta } from './folha';

/**
 * AS TINTAS DO COLORIR: as cores lisas são o próprio '#rrggbb', e as MÁGICAS (25/12/2026, ideia dele: "elementos metálicos ou
 * brilhantes não seria mágico?") têm nome. Tudo na grade do desenho, em pixel art: o metal é um degradê em faixas com o reflexo
 * passando, a purpurina pisca, o arco-íris anda e a noite tem estrelas. O servidor aceita as mesmas (colorir-juntos.ts, e o
 * teste confere). Tinta mágica nova: a linha aqui e o nome lá.
 */
export const CORES_DE_COLORIR = [
  '#f7b2bd', '#f4a582', '#f9d77e', '#fff1a8', '#b8e0a2', '#7cc48a',
  '#e5484d', '#f2803a', '#f5c518', '#a5cf3d', '#3f9b5a', '#2a9d97',
  '#9fd8d0', '#a9cdf0', '#7fa3d9', '#c6b3e6', '#e6a3cf', '#d98d6c',
  '#3b82d6', '#2f4b8f', '#7d5bbe', '#d6478f', '#ffd9c0', '#e8b48e',
  '#c79a6b', '#8d6748', '#f2e6d4', '#d9d4cc', '#9a9fa8', '#5c5a66',
];

type Rgb = [number, number, number];
type Magica = { id: string; nome: string } & ({ tipo: 'metal'; rampa: Rgb[] } | { tipo: 'purpurina'; base: Rgb } | { tipo: 'arco-iris' } | { tipo: 'noite' });

export const emRgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const rampa = (...cores: string[]) => cores.map(emRgb);

export const TINTAS_MAGICAS: Magica[] = [
  { id: 'ouro', nome: chave('Ouro'), tipo: 'metal', rampa: rampa('#a86f14', '#d39a25', '#edbe3d', '#f9da6b', '#fff6c4') },
  { id: 'prata', nome: chave('Prata'), tipo: 'metal', rampa: rampa('#5f6774', '#8b94a1', '#b3bbc6', '#d7dde4', '#ffffff') },
  { id: 'cobre', nome: chave('Cobre'), tipo: 'metal', rampa: rampa('#74341c', '#a04f2b', '#c87344', '#e79c6c', '#ffdcc0') },
  { id: 'ouro-rosa', nome: chave('Ouro rosé'), tipo: 'metal', rampa: rampa('#93505a', '#b8707a', '#d9959b', '#f1babb', '#ffeceb') },
  { id: 'esmeralda', nome: chave('Esmeralda'), tipo: 'metal', rampa: rampa('#0d5240', '#167a5b', '#2aa679', '#62d0a0', '#d5ffe9') },
  { id: 'safira', nome: chave('Safira'), tipo: 'metal', rampa: rampa('#1b2f7a', '#2a4bab', '#4470d6', '#7da3f2', '#e0ebff') },
  { id: 'purpurina-rosa', nome: chave('Purpurina rosa'), tipo: 'purpurina', base: emRgb('#ec6fa8') },
  { id: 'purpurina-lilas', nome: chave('Purpurina lilás'), tipo: 'purpurina', base: emRgb('#a57be0') },
  { id: 'purpurina-azul', nome: chave('Purpurina azul'), tipo: 'purpurina', base: emRgb('#4fa8e8') },
  { id: 'purpurina-verde', nome: chave('Purpurina verde'), tipo: 'purpurina', base: emRgb('#4fc296') },
  { id: 'arco-iris', nome: chave('Arco-íris'), tipo: 'arco-iris' },
  { id: 'noite', nome: chave('Noite estrelada'), tipo: 'noite' },
];
const PELO_ID = new Map(TINTAS_MAGICAS.map((m) => [m.id, m]));
export const ehMagica = (t: Tinta) => t !== null && PELO_ID.has(t);
export const tintaValida = (t: unknown): t is Tinta => t === null || (typeof t === 'string' && (/^#[0-9a-f]{6}$/.test(t) || PELO_ID.has(t)));

/** Um número de 0 a 1 que é sempre o mesmo para o mesmo pixel. */
function sorte(x: number, y: number, n = 0) {
  let h = (Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263) + Math.imul(n + 1, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const mistura = (a: Rgb, b: Rgb, q: number): Rgb => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q];
const BRANCO: Rgb = [255, 255, 255];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** A cor de um pixel. `u` vai de 0 a 1 de um canto ao outro da área; `s` é o tempo em segundos (parado, 0). */
export function corDoPixel(tinta: string, x: number, y: number, u: number, s: number): Rgb {
  const m = PELO_ID.get(tinta);
  if (!m) return emRgb(tinta);
  if (m.tipo === 'metal') {
    // claro, escuro, claro: a chapa dobrada; os degraus se juntam num pontilhado, como em pixel art
    const onda = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 1.25 - 0.5);
    const n = m.rampa.length - 1;
    // o tom mais escuro da rampa só aparece no pontilhado: numa área grande, metade dela escura fazia o ouro parecer marrom
    const v = 0.9 + onda * (n - 1.4) + (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.9;
    const cor = m.rampa[Math.max(0, Math.min(n, Math.round(v)))];
    const reflexo = ((s * 0.35 + 0.55) % 1.6) - 0.3;
    const longe = Math.abs(u - reflexo);
    return longe < 0.035 ? m.rampa[n] : longe < 0.07 ? mistura(cor, m.rampa[n], 0.45) : cor;
  }
  if (m.tipo === 'purpurina') {
    const r = sorte(x, y), pisca = Math.sin(s * 3 + sorte(x, y, 1) * 6.283);
    if (r < 0.07) return pisca > 0.2 ? BRANCO : mistura(m.base, BRANCO, 0.45);
    if (r < 0.26) return mistura(m.base, BRANCO, 0.32 + 0.14 * pisca);
    if (r > 0.82) return mistura(m.base, [40, 20, 60], 0.2);
    return m.base;
  }
  if (m.tipo === 'arco-iris') {
    const h = (u * 1.1 + s * 0.06) * 6.283;
    const c = (f: number) => 178 + 70 * Math.cos(h + f);
    return sorte(x, y) < 0.02 && Math.sin(s * 3 + sorte(x, y, 1) * 6.283) > 0 ? BRANCO : [c(0), c(-2.094), c(2.094)];
  }
  // a noite: o azul que clareia para baixo, e estrelas que piscam
  const r = sorte(x, y);
  if (r < 0.018) return mistura([90, 100, 190], [255, 248, 210], 0.55 + 0.45 * Math.sin(s * 2 + sorte(x, y, 1) * 6.283));
  return mistura([24, 22, 62], [86, 66, 150], Math.round((u + (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.2) * 5) / 5);
}

/** Pinta uma área nos pixels da imagem. */
export function pintarArea(f: Folha, d: Uint8ClampedArray, area: number, tinta: Tinta, s = 0) {
  const { x0, y0, x1, y1 } = f.caixas[area], volta = Math.max(1, x1 - x0 + (y1 - y0));
  const lisa = tinta === null ? BRANCO : ehMagica(tinta) ? null : emRgb(tinta);
  for (const k of f.pixels[area]) {
    const x = k % LADO, y = (k / LADO) | 0;
    const c = lisa ?? corDoPixel(tinta!, x, y, (x - x0 + y - y0) / volta, s);
    const o = k * 4;
    d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
  }
}

/** A amostra de uma tinta mágica para o botão dela (uma imagem de 20 × 20). */
export function amostra(tinta: string): string {
  const c = document.createElement('canvas');
  c.width = c.height = 20;
  const g = c.getContext('2d')!, im = g.createImageData(20, 20);
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) im.data.set([...corDoPixel(tinta, x, y, (x + y) / 38, 0), 255], (y * 20 + x) * 4);
  g.putImageData(im, 0, 0);
  return c.toDataURL();
}
