import { type Folha, grande, type Mudanca, type Tinta } from './folha';

/**
 * O MODO GUIADO (01/01/2027, pedido dele: "as cores já foram colocadas e o usuário apenas clica na tela para colorir"): cada
 * página tem o seu gabarito, "cor → áreas", pela numeração de folha.ts (o mesmo desenho dá sempre a mesma). Escolhidos à mão,
 * olhando o mapa numerado de cada página. A lasquinha que não está aqui segue a cor da área grande dela (a dona); as que têm cor
 * própria (as pétalas, os marshmallows, a folha do morango) estão na lista e aparecem junto com a dona.
 *
 * Página nova: a entrada dela aqui; o teste (web/test/colorir.test.ts) cobra que toda área grande tenha uma cor, e uma só.
 */
const GABARITOS: Record<string, Record<string, number[]>> = {
  cacau: {
    '#a9cdf0': [0, 24],
    '#f2e6d4': [1, 2, 26, 29, 37, 38, 10, 12, 13, 15, 16, 17, 50, 52, 60, 66, 68],
    '#f7b2bd': [3, 4],
    '#f5c518': [8, 11, 25],
    '#e5484d': [14, 22],
    '#8d6748': [18, 19, 20, 41, 45, 46, 47],
    '#c6b3e6': [27],
    '#3f9b5a': [21, 23, 28, 31, 35, 30, 32, 33, 34, 36, 39, 40, 42, 43],
    '#d98d6c': [44, 49],
    '#2a9d97': [48, 57, 51, 54, 55, 56],
    '#f2803a': [58, 65, 59, 61],
    '#7d5bbe': [63, 67, 73, 64, 69, 72, 74, 75, 76],
  },
  horta: {
    '#a9cdf0': [0],
    '#f5c518': [1, 44, 21, 33, 37, 59],
    '#f2e6d4': [2, 12, 27],
    '#7cc48a': [5],
    '#b8e0a2': [47],
    '#fff1a8': [58, 25, 26, 28, 29, 111],
    '#c79a6b': [78, 84, 97],
    '#3f9b5a': [11, 16, 35, 32, 34, 45, 46, 68, 69, 74, 76],
    '#8d6748': [3, 6, 13, 22, 24, 38],
    '#e5484d': [14],
    '#d6478f': [15, 18, 19, 23, 40, 42, 43, 48, 49],
    '#7d5bbe': [36, 30, 31, 39],
    '#a5cf3d': [51, 55, 60, 62, 63, 65, 66, 72, 73, 79, 85, 86, 89, 94, 98, 71, 80, 81, 82, 83, 87, 88, 92, 99, 100, 103],
    '#f2803a': [90, 91, 101, 102, 107, 56, 54, 57, 61, 64],
    '#2a9d97': [104, 106, 110, 112, 108, 109],
  },
  cafe: {
    '#9fd8d0': [0],
    '#d6478f': [1, 2, 4],
    '#f2e6d4': [3, 6, 10, 22, 45, 50],
    '#7cc48a': [7, 8, 12, 13, 32, 34],
    '#f5c518': [11, 14, 37, 38, 44, 56, 74, 79, 5, 15, 16, 46, 67, 70, 71, 72],
    '#f2803a': [17, 23, 40],
    '#a9cdf0': [18],
    '#f7b2bd': [20, 30, 35, 42, 51],
    '#e8b48e': [21, 24, 36],
    '#8d6748': [25, 91],
    '#7fa3d9': [27, 29, 49, 57, 62, 66, 69, 77, 82, 83, 58, 59, 60, 61],
    '#e5484d': [28, 33],
    '#f9d77e': [48, 52, 53, 55, 65, 73, 81],
    '#c79a6b': [54, 63, 64, 68, 75, 78],
    '#c6b3e6': [76, 80, 84, 85, 86, 87, 88, 90],
    '#e6a3cf': [89],
  },
};
export const coresDoGabarito = (pagina: string) => Object.entries(GABARITOS[pagina] ?? {});

/** A cor certa de cada área da folha (null só se a página não tem gabarito). */
export function gabaritoDe(pagina: string, f: Folha): Tinta[] {
  const certas: Tinta[] = f.pixels.map(() => null);
  for (const [cor, areas] of coresDoGabarito(pagina)) for (const a of areas) if (a < certas.length) certas[a] = cor;
  return certas.map((c, a) => c ?? certas[f.dona[a]]);
}

/** O toque do modo guiado: a área e as lasquinhas dela, cada uma na cor certa. Vazio se já estava tudo pintado. */
export function mudancasGuiadas(f: Folha, tintas: Tinta[], certas: Tinta[], area: number): Mudanca[] {
  return [area, ...f.lascas[area]].filter((a) => certas[a] !== null && tintas[a] !== certas[a]).map((a) => [a, certas[a]]);
}

export interface CorDaPagina { cor: string; total: number; faltam: number[] }
/** As cores da página, na ordem do gabarito, com as áreas grandes que ainda faltam de cada uma. */
export function progressoDasCores(f: Folha, tintas: Tinta[], certas: Tinta[]): CorDaPagina[] {
  const porCor = new Map<string, CorDaPagina>();
  certas.forEach((cor, a) => {
    if (cor === null || !grande(f, a)) return;
    let c = porCor.get(cor);
    if (!c) porCor.set(cor, (c = { cor, total: 0, faltam: [] }));
    c.total++;
    if (tintas[a] !== cor) c.faltam.push(a);
  });
  return [...porCor.values()];
}
