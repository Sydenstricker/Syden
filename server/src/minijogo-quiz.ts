import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { embaralhar, placar, type Definicao } from './minijogo-motor.js';
import { guardarRecordeDoSolo, lerRecordeDoSolo } from './recorde-solo-tardio.js';

/**
 * O QUIZ DE ADIVINHAR (24/10/2026): o formato dos "-dle" (Loldle e companhia), em corrida na sala. Sai um item secreto
 * de uma lista (um monstro, um país, uma divindade), e cada um chuta itens da mesma lista. Cada chute volta como uma
 * LINHA de colunas — tipo, tamanho, nível… — com a cor de quanto ela bate com o secreto: verde bate, amarelo bate em
 * parte, vermelho não bate, e a seta diz se o secreto tem mais ou menos. A sala vê as cores dos outros, nunca os nomes,
 * até a revelação (como na Palavra secreta). São 3 itens, um por rodada.
 *
 * UM MOTOR, VÁRIOS TEMAS. O tema é só dados: a lista de itens e as colunas que se comparam. Tema novo é um arquivo em
 * server/assets/quiz/ e uma linha em TEMAS — e é aqui que entra a franquia de terceiro, no dia em que houver licença
 * por escrito (ver a seção dos mini-games no CLAUDE.md: as políticas de fãs proíbem jogo, até gratuito).
 *
 * O chute é o ID do item (o site escolhe da lista), nunca o nome escrito: o nome muda com o idioma, e o servidor não
 * precisa saber como cada língua escreve "Dragão Vermelho Adulto".
 */

/** Como uma coluna se compara. */
export type TipoDeColuna =
  /** Bate ou não bate (o tipo do monstro, o continente). */
  | 'igual'
  /** Número: bate, ou a seta diz para que lado está o secreto (o tamanho, o nível de desafio). */
  | 'ordem'
  /** Lista: bate inteira, bate em parte (amarelo) ou nada em comum (como se desloca: anda, voa, nada). */
  | 'conjunto'
  /** Texto de palavras: igual, ou com alguma palavra em comum ("leal e mau" contra "caótico e mau"). */
  | 'partes'
  /** Um ponto [latitude, longitude]: a distância e o rumo até o secreto (o Worldle). Amarelo até PERTO_KM. */
  | 'distancia'
  /**
   * A FAMÍLIA (20/11/2026): uma lista que começa pelo próprio item e segue com os parentes dele que estão na lista. Verde só
   * o próprio secreto; amarelo quando o chute é parente dele ou os dois têm um parente em comum. (Num 'conjunto', Dagda e
   * Brígida, com a mesma família de dois, dariam verde um para o outro.)
   */
  | 'parentes';

export interface Coluna {
  id: string;
  tipo: TipoDeColuna;
  /** Na coluna de distância: até quantos km fica amarelo (PERTO_KM, se não disser; nos estados do Brasil, menos). */
  perto?: number;
}

export interface ItemDoQuiz {
  id: string;
  /** O nome: um só (o do SRD, que é próprio), ou por idioma, com o inglês de reserva. */
  nome: string | Record<string, string>;
  [coluna: string]: unknown;
}

export interface Tema {
  itens: ItemDoQuiz[];
  colunas: Coluna[];
  /** Os que podem SAIR (todos podem ser chutados): tira da sorte o que quase ninguém conhece. */
  sorteavel?: (item: ItemDoQuiz) => boolean;
  /** O nome por idioma quando ele não está nos dados (os países: o Intl já sabe todos). */
  nomePor?: (item: ItemDoQuiz, idioma: string) => string;
  /**
   * As CATEGORIAS que quem começa escolhe (como no "Qual é o tamanho?"): o filtro vale para o sorteio E para a lista de
   * chutes. "tudo" é a de reserva, quando o pedido não diz qual (ou diz uma que não existe).
   */
  categorias?: Record<string, (item: ItemDoQuiz) => boolean>;
  /**
   * A coluna que vira a SEGUNDA PISTA (19/11/2026): depois de PISTA_COLUNA chutes sem acertar, o valor dela no secreto aparece
   * (o tipo do monstro, a mitologia da figura, a sub-região do país). A primeira pista é a letra inicial do nome.
   */
  pista?: string;
  /**
   * O MODO BANDEIRA (20/11/2026): a categoria que liga a bandeira do secreto na tela, e o SVG de cada item (null: sem
   * bandeira, e o item fica fora dessa categoria).
   */
  bandeiras?: { categoria: string; svg: (item: ItemDoQuiz) => string | null };
}

/** Os itens de uma categoria do tema (todos, se o tema não tem categorias ou se ela não existe). */
export function itensDaCategoria(tema: Tema, categoria: unknown): ItemDoQuiz[] {
  const filtro = tema.categorias?.[String(categoria)];
  return filtro ? tema.itens.filter(filtro) : tema.itens;
}

/**
 * QUEM TEM GÊMEO NÃO SAI (01/01/2027): 79 dos 302 monstros e 10 dos 73 dinossauros têm todas as colunas iguais às de outro da
 * lista. Saindo um deles, o chute no gêmeo voltava inteiro verde e errado, sem como deduzir o certo. Eles continuam na lista de
 * chutes; só não são a resposta.
 */
const unicosDe = new Map<string, ItemDoQuiz[]>();
/** Os sem gêmeo de um tema e categoria, calculados uma vez (nos monstros são ~90 mil comparações). */
function unicos(idDoJogo: string, tema: Tema, categoria: string | null): ItemDoQuiz[] {
  const chave = `${idDoJogo}:${categoria ?? ''}`;
  let lista = unicosDe.get(chave);
  if (!lista) unicosDe.set(chave, (lista = semGemeo(tema, itensDaCategoria(tema, categoria))));
  return lista;
}
export function semGemeo(tema: Tema, lista: ItemDoQuiz[]): ItemDoQuiz[] {
  const iguais = (a: ItemDoQuiz, b: ItemDoQuiz) => tema.colunas.every((c) => comparar(c, a[c.id], b[c.id]).cor === 2);
  return lista.filter((a) => !lista.some((b) => b !== a && iguais(b, a)));
}

/** 2 = bate, 1 = bate em parte, 0 = não bate. A seta: o secreto tem MAIS (1) ou MENOS (-1). */
export interface Veredito {
  cor: 0 | 1 | 2;
  seta?: 1 | -1;
  /** Na coluna de distância: quantos km e para onde (graus, 0 = norte, 90 = leste) fica o secreto. */
  km?: number;
  rumo?: number;
}

/** Até quantos km a distância fica amarela: o vizinho, ou o país do outro lado da fronteira grande. */
export const PERTO_KM = 1500;

const rad = (graus: number) => (graus * Math.PI) / 180;

/** A distância (km, pelo círculo máximo) e o rumo inicial de `de` até `para`. */
export function distanciaERumo(de: [number, number], para: [number, number]): { km: number; rumo: number } {
  const [la1, lo1, la2, lo2] = [rad(de[0]), rad(de[1]), rad(para[0]), rad(para[1])];
  const a = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2;
  const km = Math.round(2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a))));
  const y = Math.sin(lo2 - lo1) * Math.cos(la2);
  const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(lo2 - lo1);
  return { km, rumo: Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360) };
}

export function comparar(coluna: Coluna, chute: unknown, secreto: unknown): Veredito {
  switch (coluna.tipo) {
    case 'igual':
      return { cor: chute === secreto ? 2 : 0 };
    case 'ordem': {
      const a = Number(chute);
      const b = Number(secreto);
      return a === b ? { cor: 2 } : { cor: 0, seta: b > a ? 1 : -1 };
    }
    case 'conjunto': {
      const a = new Set(chute as string[]);
      const b = new Set(secreto as string[]);
      if (a.size === b.size && [...a].every((x) => b.has(x))) return { cor: 2 };
      return { cor: [...a].some((x) => b.has(x)) ? 1 : 0 };
    }
    case 'distancia': {
      const { km, rumo } = distanciaERumo(chute as [number, number], secreto as [number, number]);
      return km === 0 ? { cor: 2, km: 0 } : { cor: km <= (coluna.perto ?? PERTO_KM) ? 1 : 0, km, rumo };
    }
    case 'parentes': {
      const a = chute as string[];
      const b = new Set(secreto as string[]);
      if (a[0] === (secreto as string[])[0]) return { cor: 2 };
      return { cor: a.some((x) => b.has(x)) ? 1 : 0 };
    }
    case 'partes': {
      if (chute === secreto) return { cor: 2 };
      const b = new Set(String(secreto).split(' '));
      return { cor: String(chute).split(' ').some((x) => b.has(x)) ? 1 : 0 };
    }
  }
}

const lerItens = (arquivo: string): ItemDoQuiz[] =>
  JSON.parse(readFileSync(new URL(`../assets/quiz/${arquivo}`, import.meta.url), 'utf8')) as ItemDoQuiz[];

/**
 * AS BANDEIRAS (o modo Bandeira dos países): os SVG do flag-icons (MIT), em server/assets/quiz/bandeiras/, tirados por
 * server/scripts/quiz-bandeiras.mjs sem nada que diga o país. Lidas na primeira vez que se pedem.
 */
const BANDEIRAS = new URL('../assets/quiz/bandeiras/', import.meta.url);
const svgs = new Map<string, string | null>();
function svgDaBandeira(pais: string): string | null {
  if (!/^[A-Z]{2}$/.test(pais)) return null;
  if (!svgs.has(pais)) {
    const arquivo = new URL(`${pais.toLowerCase()}.svg`, BANDEIRAS);
    svgs.set(pais, existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : null);
  }
  return svgs.get(pais)!;
}

/**
 * A FICHA DA BANDEIRA: a tela pede a bandeira da rodada por um número sorteado (GET /api/minijogos/quiz-bandeira/:ficha),
 * e nunca pelo código do país, que seria a resposta no endereço. Vale até a partida acabar, com folga.
 */
const fichas = new Map<string, { svg: string; ate: number }>();
const FICHA_MS = 15 * 60_000;
function novaFicha(svg: string): string {
  const agora = Date.now();
  for (const [ficha, f] of fichas) if (f.ate < agora) fichas.delete(ficha);
  const ficha = randomBytes(16).toString('hex');
  fichas.set(ficha, { svg, ate: agora + FICHA_MS });
  return ficha;
}
/** O SVG da bandeira de uma ficha (null: ficha que não existe ou que venceu). */
export function bandeiraDaFicha(ficha: string): string | null {
  const f = fichas.get(ficha);
  if (!f || f.ate < Date.now()) return null;
  return f.svg;
}

/** Os temas. O id é o do jogo na estante (minijogos-routes.ts, JOGOS). */
export const TEMAS: Record<string, Tema> = {
  /**
   * MONSTROS DE FANTASIA: os do SRD 5.1 (CC BY 4.0; o crédito está em server/assets/quiz/monstros-LEIAME.txt e na tela).
   * Os nomes ficam em inglês em todo idioma: são nomes próprios do SRD, e é assim que boa parte das mesas os chama.
   * Sorteiam-se os monstros e os bichos de nível 2 ou mais: "Texugo" e "Rato" são chute, não resposta.
   */
  monstros: {
    itens: lerItens('monstros.json'),
    pista: 'tipo',
    colunas: [
      { id: 'tipo', tipo: 'igual' },
      { id: 'tamanho', tipo: 'ordem' },
      { id: 'nd', tipo: 'ordem' },
      { id: 'alinhamento', tipo: 'partes' },
      { id: 'deslocamento', tipo: 'conjunto' },
    ],
    sorteavel: (m) => m.tipo !== 'beast' || Number(m.nd) >= 2,
  },
  /**
   * MITOLOGIA: 124 figuras de 11 mitologias, numa lista nossa (server/scripts/quiz-mitologia.mjs), com os nomes de cada
   * idioma tirados do Wikidata (CC0). A coluna da mitologia é de PARTES ("grega europa"): outra mitologia do mesmo
   * continente fica amarela.
   */
  mitologia: {
    itens: lerItens('mitologia.json'),
    // Por continente (pedido dele, 24/10/2026: "é muito difícil como está"): 124 figuras de uma vez deixavam o primeiro
    // chute às cegas. As Américas têm 14, a Ásia 38, a África 24 e a Europa 48.
    categorias: {
      tudo: () => true,
      americas: (f) => String(f.mitologia).endsWith(' americas'),
      asia: (f) => String(f.mitologia).endsWith(' asia'),
      africa: (f) => String(f.mitologia).endsWith(' africa'),
      europa: (f) => String(f.mitologia).endsWith(' europa'),
    },
    pista: 'mitologia',
    colunas: [
      { id: 'mitologia', tipo: 'partes' },
      { id: 'tipo', tipo: 'igual' },
      { id: 'forma', tipo: 'igual' },
      { id: 'dominios', tipo: 'conjunto' },
      // As duas do Wikidata (20/11/2026, server/scripts/quiz-mitologia.mjs): o gênero da FIGURA e a família dela na lista.
      { id: 'genero', tipo: 'igual' },
      { id: 'familia', tipo: 'parentes' },
    ],
  },
  /**
   * PAÍSES (o Worldle, sem anúncio): os 193 da ONU, com os dados da Natural Earth (domínio público). O nome sai do
   * Intl.DisplayNames, que já fala todas as línguas. Saem só os de 500 mil habitantes ou mais (Tuvalu é chute, não
   * resposta); todos podem ser chutados.
   */
  paises: {
    itens: lerItens('paises.json').map((p) => ({ ...p, nome: p.id })),
    pista: 'subregiao',
    colunas: [
      { id: 'local', tipo: 'distancia' },
      { id: 'regiao', tipo: 'igual' },
      { id: 'subregiao', tipo: 'igual' },
      { id: 'populacao', tipo: 'ordem' },
    ],
    sorteavel: (p) => Number(p.populacao) >= 500_000,
    // O MODO BANDEIRA (20/11/2026): quem começa escolhe o clássico ou a bandeira. Na bandeira, ela aparece na tela e se
    // revela aos poucos, e as colunas continuam dando a dica. O recorde do Solo é à parte (a variante 'bandeira').
    categorias: {
      tudo: () => true,
      bandeira: (p) => svgDaBandeira(p.id) !== null,
    },
    bandeiras: { categoria: 'bandeira', svg: (p) => svgDaBandeira(p.id) },
    nomePor: (p, idioma) => {
      try {
        return new Intl.DisplayNames([idioma, 'en'], { type: 'region' }).of(p.id) ?? p.id;
      } catch {
        return new Intl.DisplayNames(['en'], { type: 'region' }).of(p.id) ?? p.id;
      }
    },
  },
};

/**
 * OS TEMAS DO LOTE D (21/11/2026, a segunda auditoria dos mini-games): elementos químicos, dinossauros, estados do Brasil e
 * animais. Como a mitologia, a lista e as colunas são NOSSAS, escritas nos scripts (server/scripts/quiz-<tema>.mjs), e o nome de
 * cada item em cada idioma vem do Wikidata (CC0); dos estados, também o ponto, a população e a área.
 */
Object.assign(TEMAS, {
  /** OS ELEMENTOS: os 118 da tabela periódica. Saem até o plutônio (94); os sintéticos de depois são só chute. */
  elementos: {
    itens: lerItens('elementos.json'),
    pista: 'familia',
    colunas: [
      { id: 'familia', tipo: 'igual' },
      { id: 'estado', tipo: 'igual' },
      { id: 'periodo', tipo: 'ordem' },
      { id: 'grupo', tipo: 'ordem' },
      { id: 'numero', tipo: 'ordem' },
    ],
    sorteavel: (e) => Number(e.numero) <= 94,
  },
  /** OS DINOSSAUROS: gêneros conhecidos. Os marcados como raros (achados só em artigo) são só chute. */
  dinossauros: {
    itens: lerItens('dinossauros.json'),
    pista: 'grupo',
    colunas: [
      { id: 'periodo', tipo: 'ordem' },
      { id: 'dieta', tipo: 'igual' },
      { id: 'grupo', tipo: 'igual' },
      { id: 'comprimento', tipo: 'ordem' },
      { id: 'continentes', tipo: 'conjunto' },
    ],
    sorteavel: (d) => d.raro !== true,
  },
  /** OS ESTADOS DO BRASIL (o Worldle do país): as 27 unidades. O amarelo da distância é o vizinho, até 900 km (o centro de dois estados vizinhos fica de 300 a 1.350 km). */
  estados: {
    itens: lerItens('estados.json'),
    pista: 'regiao',
    colunas: [
      { id: 'local', tipo: 'distancia', perto: 900 },
      { id: 'regiao', tipo: 'igual' },
      { id: 'populacao', tipo: 'ordem' },
      { id: 'area', tipo: 'ordem' },
      { id: 'litoral', tipo: 'igual' },
      { id: 'fronteira', tipo: 'igual' },
    ],
  },
  /** OS ANIMAIS: bichos selvagens conhecidos, dos cinco continentes e dos mares. */
  animais: {
    itens: lerItens('animais.json'),
    pista: 'classe',
    colunas: [
      { id: 'classe', tipo: 'igual' },
      { id: 'dieta', tipo: 'igual' },
      { id: 'habitat', tipo: 'conjunto' },
      { id: 'continentes', tipo: 'conjunto' },
      { id: 'peso', tipo: 'ordem' },
    ],
  },
} satisfies Record<string, Tema>);

/** O nome de um item na língua de quem lê: a exata, a base ("pt" de "pt-BR"), o inglês, ou o primeiro que houver. */
export function nomeDoItem(item: ItemDoQuiz, idioma: string): string {
  if (typeof item.nome === 'string') return item.nome;
  return item.nome[idioma] ?? item.nome[idioma.split('-')[0]] ?? item.nome.en ?? Object.values(item.nome)[0] ?? item.id;
}

/** A lista que o site usa para chutar: só id e nome, nunca as colunas (a resposta não sai daqui, sai do chute). */
export function catalogo(tema: Tema, idioma: string, categoria?: unknown) {
  return itensDaCategoria(tema, categoria).map((item) => ({ id: item.id, nome: tema.nomePor ? tema.nomePor(item, idioma) : nomeDoItem(item, idioma) }));
}

export const RODADAS_QUIZ = 3;
/** As rodadas que quem começa escolhe (20/11/2026, a segunda auditoria); fora da lista, as 3 de sempre. */
export const RODADAS_POSSIVEIS_DO_QUIZ = [1, 3, 5];
export const QUIZ_MS = 3 * 60_000;
export const REVELACAO_QUIZ_MS = 8_000;

/** AS PISTAS (19/11/2026): a letra inicial depois de 5 chutes sem acertar, e a coluna do tema (`pista`) depois de 10. */
export const PISTA_LETRA = 5;
export const PISTA_COLUNA = 10;

/** A primeira letra do nome na língua de quem lê (a primeira "letra" de verdade: em japonês, o primeiro caractere). */
export function letraInicial(tema: Tema, item: ItemDoQuiz, idioma: string): string {
  const nome = tema.nomePor ? tema.nomePor(item, idioma) : nomeDoItem(item, idioma);
  const primeira = Array.from(nome.trim())[0] ?? '';
  try {
    return primeira.toLocaleUpperCase(idioma);
  } catch {
    return primeira.toUpperCase();
  }
}

/** Os pontos de quem acerta: 10 no primeiro chute, um a menos por chute, nunca menos de 1; +1 para o primeiro. */
export const pontosDoQuiz = (chutes: number) => Math.max(1, 11 - chutes);

/** Para os testes: os itens da próxima partida, em vez do sorteio. */
export const _testeQuiz: { itens: string[] | null } = { itens: null };

interface Linha {
  id: string;
  vereditos: Veredito[];
}

export function criarQuiz(tema: Tema): Definicao {
  const porId = new Map(tema.itens.map((item) => [item.id, item]));
  const linha = (chute: ItemDoQuiz, secreto: ItemDoQuiz): Linha => ({
    id: chute.id,
    vereditos: tema.colunas.map((c) => comparar(c, chute[c.id], secreto[c.id])),
  });
  const valores = (item: ItemDoQuiz) => Object.fromEntries(tema.colunas.map((c) => [c.id, item[c.id]]));
  // o id do jogo (o do tema em TEMAS), para o recorde do Solo
  const idDoJogo = Object.entries(TEMAS).find(([, t]) => t === tema)?.[0] ?? 'quiz';

  return {
    comecar(ctx, { naSala, criadaPor, corpo }) {
      const categoria = tema.categorias?.[String(corpo.categoria)] ? String(corpo.categoria) : tema.categorias ? 'tudo' : null;
      /** A língua de cada um (vem com o chute): é nela que sai a letra da primeira pista. */
      const idiomas = new Map<number, string>();
      /** Quantos chutes cada um levou em cada rodada acertada (o recorde do Solo é a soma das três). */
      const chutesPorRodada = new Map<number, number[]>();
      // O RECORDE DO SOLO (19/11/2026), por tema e categoria: os chutes somados das três rodadas, só se acertou as três.
      const pedidas = RODADAS_POSSIVEIS_DO_QUIZ.includes(Number(corpo.rodadas)) ? Number(corpo.rodadas) : RODADAS_QUIZ;
      // o recorde das 3 rodadas continua onde sempre esteve; 1 e 5 rodadas têm o deles ("@1", "@5" na variante)
      const variante = (categoria && categoria !== 'tudo' ? categoria : '') + (pedidas === RODADAS_QUIZ ? '' : `@${pedidas}`);
      let recorde: { antes: number | null; novo: boolean; valor: number | null } | null = null;
      if (ctx.solo) {
        lerRecordeDoSolo(criadaPor, idDoJogo, variante, (r) => {
          if (!recorde?.novo) recorde = { antes: r?.valor ?? null, novo: false, valor: null };
          ctx.avisar();
        });
      }
      const daPartida = new Set(itensDaCategoria(tema, categoria).map((i) => i.id));
      const sorteio = unicos(idDoJogo, tema, categoria).filter(tema.sorteavel ?? (() => true));
      if (sorteio.length < pedidas) return 'A lista do quiz não está no servidor.';
      const secretos = (_testeQuiz.itens ?? embaralhar([...sorteio]).slice(0, pedidas).map((i) => i.id)).slice(0, pedidas).map((id) => porId.get(id)!);
      const rodadas = secretos.length;
      // No modo Bandeira, uma ficha por rodada (a bandeira de cada secreto, pedida pela ficha).
      const comBandeira = tema.bandeiras && categoria === tema.bandeiras.categoria ? tema.bandeiras : null;
      const fichasDaPartida = comBandeira ? secretos.map((s) => novaFicha(comBandeira.svg(s) ?? '')) : null;
      let rodada = 1;
      let fase: 'chutando' | 'revelando' | 'fim' = 'chutando';
      let inicio = Date.now();
      const quadros = new Map<number, { linhas: Linha[]; acertouEm: number | null }>();
      const pontos = new Map(naSala.map((id) => [id, 0]));
      const secreto = () => secretos[rodada - 1];
      // Sem limite de chutes, quem termina é quem acerta: todo mundo da sala acertou, e a resposta aparece na hora.
      const todosAcertaram = () => {
        const naSalaAgora = ctx.naSala();
        return [...quadros.entries()].every(([id, q]) => q.acertouEm !== null || !naSalaAgora.includes(id));
      };

      function novaRodada() {
        quadros.clear();
        for (const id of pontos.keys()) quadros.set(id, { linhas: [], acertouEm: null });
        fase = 'chutando';
        inicio = Date.now();
        ctx.agendar(QUIZ_MS, revelar);
        ctx.avisar();
      }

      function revelar() {
        if (fase !== 'chutando') return;
        // Os pontos já entraram a cada acerto (ver a ação 'chute').
        fase = 'revelando';
        ctx.agendar(REVELACAO_QUIZ_MS, () => {
          if (rodada >= rodadas) {
            fase = 'fim';
            const meus = chutesPorRodada.get(criadaPor) ?? [];
            if (ctx.solo && meus.length === rodadas) {
              const valor = meus.reduce((a, b) => a + b, 0);
              guardarRecordeDoSolo(criadaPor, idDoJogo, variante, valor, true, { rodadas: meus }, (r) => {
                recorde = { antes: r.antes, novo: r.novo, valor };
                ctx.avisar();
              });
            }
            return ctx.terminar();
          }
          rodada++;
          novaRodada();
        });
        ctx.avisar();
      }

      novaRodada();
      return {
        publico(quem) {
          const meu = quadros.get(quem);
          const aberto = fase !== 'chutando';
          // As pistas de quem ainda não acertou (e na revelação, as que já tinha).
          const nChutes = meu?.linhas.length ?? 0;
          const pistas = {
            letra: nChutes >= PISTA_LETRA ? letraInicial(tema, secreto(), idiomas.get(quem) ?? 'en') : null,
            coluna: nChutes >= PISTA_COLUNA && tema.pista ? { id: tema.pista, valor: secreto()[tema.pista] } : null,
            // quantos chutes faltam para a próxima (null quando já saíram as duas)
            proxima: nChutes < PISTA_LETRA ? PISTA_LETRA : nChutes < PISTA_COLUNA && tema.pista ? PISTA_COLUNA : null,
          };
          return {
            rodada,
            rodadas,
            fase,
            categoria,
            // a ficha da bandeira desta rodada (só no modo Bandeira): a tela a revela aos poucos, um pedaço por chute
            bandeira: fichasDaPartida ? fichasDaPartida[rodada - 1] : null,
            pistas,
            recorde,
            colunas: tema.colunas,
            // As minhas linhas com os valores do que chutei (o site traduz e mostra); dos outros, só as cores.
            meu: (meu?.linhas ?? []).map((l) => ({ ...l, valores: valores(porId.get(l.id)!) })),
            acertei: meu !== undefined && meu.acertouEm !== null,
            resposta: aberto ? { id: secreto().id, valores: valores(secreto()) } : null,
            outros: [...quadros.entries()].map(([userId, q]) => ({
              userId,
              username: ctx.nome(userId),
              cores: q.linhas.map((l) => l.vereditos.map((v) => v.cor)),
              acertou: q.acertouEm !== null,
              // Na revelação a sala vê também o que cada um chutou.
              chutes: aberto ? q.linhas.map((l) => l.id) : null,
            })),
            placar: placar(pontos, ctx.nome),
          };
        },
        acao(quem, corpo) {
          if (corpo.tipo !== 'chute') return 'Ação desconhecida.';
          if (fase !== 'chutando') return 'Esta rodada já acabou.';
          const item = porId.get(String(corpo.id ?? ''));
          if (!item || !daPartida.has(item.id)) return 'Escolha um da lista.';
          let q = quadros.get(quem);
          if (!q) {
            q = { linhas: [], acertouEm: null };
            quadros.set(quem, q);
            if (!pontos.has(quem)) pontos.set(quem, 0);
          }
          if (q.acertouEm !== null) return null;
          // O mesmo chute duas vezes não conta outra vez (Enter apertado duas vezes com a internet lenta).
          if (q.linhas.some((l) => l.id === item.id)) return 'Você já chutou esse.';
          if (typeof corpo.idioma === 'string' && /^[A-Za-z-]{2,20}$/.test(corpo.idioma)) idiomas.set(quem, corpo.idioma);
          q.linhas.push(linha(item, secreto()));
          if (item.id === secreto().id) {
            // OS PONTOS ENTRAM NA HORA DO ACERTO (pedido dele, 02/11/2026: "pontuação ao vivo"), e não na revelação: o
            // placar da sala anda enquanto a rodada corre. O mesmo total de antes: o do chute, e +1 para o primeiro.
            const primeiro = ![...quadros.values()].some((o) => o.acertouEm !== null);
            q.acertouEm = Date.now() - inicio;
            chutesPorRodada.set(quem, [...(chutesPorRodada.get(quem) ?? []), q.linhas.length]);
            pontos.set(quem, (pontos.get(quem) ?? 0) + pontosDoQuiz(q.linhas.length) + (primeiro ? 1 : 0));
          }
          if (todosAcertaram()) revelar();
          else ctx.avisar();
          return null;
        },
        conferir() {
          if (fase === 'chutando' && quadros.size > 0 && todosAcertaram()) revelar();
        },
      };
    },
  };
}
