/**
 * A FOLHA DO COLORIR (25/12/2026, refeita por ÁREAS). O desenho é preto (o traço) e branco (o que se pinta), e as áreas são
 * achadas uma vez, na ordem em que aparecem (de cima para baixo, da esquerda para a direita): o mesmo desenho dá sempre a mesma
 * numeração. Por isso uma pintura é só "área → tinta" (tintas.ts), e é isso que se guarda no aparelho e que vai aos amigos
 * quando se pinta junto (colorir-juntos.ts no servidor).
 *
 * AS LASQUINHAS (relato dele, 25/12/2026: "elementos pequenos estão com dificuldade de acertar o pixel"): entre dois traços
 * sobram áreas de 1 a 19 px. Elas não contam no "pintadas" e seguem a área grande mais perto: pintada a grande, vão junto. As
 * de 6 px ou mais ainda se pintam sozinhas, com o zoom; as menores, nunca.
 */
export const LADO = 256;
/** Área menor que isso não conta no "pintadas" e segue a vizinha grande. */
export const MINIMO_DA_AREA = 20;
/** Lasca menor que isso não se pinta sozinha: o toque nela pinta a dona. */
const MINIMO_PARA_TOCAR = 6;

export type Tinta = string | null;
export type Mudanca = [area: number, tinta: Tinta];

export interface Folha {
  /** A área de cada pixel, ou -1 no traço. */
  areaDe: Int16Array;
  /** Os pixels de cada área. */
  pixels: Int32Array[];
  /** A caixa de cada área (as tintas metálicas vão de um canto ao outro dela). */
  caixas: { x0: number; y0: number; x1: number; y1: number }[];
  /** A área grande que cada lasquinha segue; a própria, nas grandes. */
  dona: Int16Array;
  /** As lasquinhas de cada área grande. */
  lascas: number[][];
}

const vizinhos = (q: number) => {
  const x = q % LADO;
  return [x > 0 ? q - 1 : -1, x < LADO - 1 ? q + 1 : -1, q >= LADO ? q - LADO : -1, q < LADO * (LADO - 1) ? q + LADO : -1];
};

export const grande = (f: Folha, area: number) => f.pixels[area].length >= MINIMO_DA_AREA;

/** Acha as áreas de um desenho. `traco` tem 1 onde é preto. */
export function lerFolha(traco: Uint8Array): Folha {
  const areaDe = new Int16Array(LADO * LADO).fill(-1);
  const pixels: Int32Array[] = [];
  const caixas: Folha['caixas'] = [];
  for (let k = 0; k < traco.length; k++) {
    if (traco[k] || areaDe[k] >= 0) continue;
    const area = pixels.length;
    const achados = [k];
    areaDe[k] = area;
    const caixa = { x0: LADO, y0: LADO, x1: 0, y1: 0 };
    for (let i = 0; i < achados.length; i++) {
      const q = achados[i], x = q % LADO, y = (q / LADO) | 0;
      caixa.x0 = Math.min(caixa.x0, x); caixa.x1 = Math.max(caixa.x1, x);
      caixa.y0 = Math.min(caixa.y0, y); caixa.y1 = Math.max(caixa.y1, y);
      for (const v of vizinhos(q)) if (v >= 0 && !traco[v] && areaDe[v] < 0) { areaDe[v] = area; achados.push(v); }
    }
    pixels.push(Int32Array.from(achados));
    caixas.push(caixa);
  }
  const f: Folha = { areaDe, pixels, caixas, dona: Int16Array.from(pixels, (_, i) => i), lascas: pixels.map(() => []) };
  // a dona de cada lasquinha: a primeira área grande a que se chega andando para fora dela, por cima do traço
  for (let a = 0; a < pixels.length; a++) {
    if (grande(f, a)) continue;
    const fila = [...pixels[a]], visto = new Set(fila);
    for (let i = 0; i < fila.length; i++) {
      const b = areaDe[fila[i]];
      if (b >= 0 && b !== a && grande(f, b)) { f.dona[a] = b; f.lascas[b].push(a); break; }
      for (const v of vizinhos(fila[i])) if (v >= 0 && !visto.has(v)) { visto.add(v); fila.push(v); }
    }
  }
  return f;
}

/**
 * A área que um toque quer dizer. Em cima do traço (ou de uma lasca de poucos pixels), vale a área mais perto dentro do `raio`,
 * em pixels do desenho; no empate, a menor, que é a difícil de acertar. Devolve -1 se não há nenhuma.
 */
export function areaDoToque(f: Folha, x: number, y: number, raio: number): number {
  const px = Math.floor(x), py = Math.floor(y);
  if (px < 0 || py < 0 || px >= LADO || py >= LADO) return -1;
  const tocavel = (a: number) => (a >= 0 && f.pixels[a].length < MINIMO_PARA_TOCAR ? f.dona[a] : a);
  const exata = tocavel(f.areaDe[py * LADO + px]);
  if (exata >= 0) return exata;
  const r = Math.ceil(raio);
  let melhor = -1, perto = raio * raio + 0.001;
  for (let j = Math.max(0, py - r); j <= Math.min(LADO - 1, py + r); j++)
    for (let i = Math.max(0, px - r); i <= Math.min(LADO - 1, px + r); i++) {
      const a = tocavel(f.areaDe[j * LADO + i]);
      if (a < 0) continue;
      const d = (i - px) ** 2 + (j - py) ** 2;
      if (d < perto || (d === perto && melhor >= 0 && f.pixels[a].length < f.pixels[melhor].length)) { melhor = a; perto = d; }
    }
  return melhor;
}

/** O que muda ao pintar uma área: ela, e as lasquinhas dela que estavam da mesma cor. Vazio se já era essa tinta. */
export function mudancasDaPintura(f: Folha, tintas: Tinta[], area: number, tinta: Tinta): Mudanca[] {
  const antes = tintas[area];
  if (antes === tinta) return [];
  return [area, ...f.lascas[area].filter((l) => tintas[l] === antes)].map((a) => [a, tinta]);
}

export function contarAreas(f: Folha, tintas: Tinta[]) {
  let total = 0, pintadas = 0;
  for (let a = 0; a < f.pixels.length; a++) if (grande(f, a)) { total++; if (tintas[a] !== null) pintadas++; }
  return { total, pintadas };
}

/** A pintura guardada antes de 25/12/2026 era a imagem inteira: a cor de cada área sai do primeiro pixel dela. */
export function tintasDaImagem(f: Folha, d: Uint8ClampedArray): Tinta[] {
  return f.pixels.map((ps) => {
    const o = ps[0] * 4;
    const cor = '#' + [d[o], d[o + 1], d[o + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
    return cor === '#ffffff' ? null : cor;
  });
}
