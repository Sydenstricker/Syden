/**
 * O COLORIR JUNTO (25/12/2026, pedido dele: "quero link para convidar amigos para pintar o mesmo quadro que eu"). Quem está
 * pintando abre uma mesa e manda o link; quem o abre, com conta, pinta a mesma folha, ao vivo (web/src/colorir/juntos.ts).
 *
 * A folha é "área → tinta" (a numeração das áreas sai do desenho, igual em todo computador), então aqui só passam números e
 * nomes de cor: nenhuma imagem e nenhum texto. Por isso o link basta, sem precisar ser amigo; quem tem bloqueio com quem
 * abriu não entra, e a barreira da proteção vale.
 *
 * Tudo mora na memória. A mesa vale um dia depois do último traço, mesmo vazia: o amigo pode abrir o link à noite. Se o
 * servidor reinicia, quem abriu a refaz com o MESMO id ao se reconectar (o site manda a folha que tem), e o link continua valendo.
 */
import { randomBytes } from 'node:crypto';
import type { Server as IOServer, Socket } from 'socket.io';
import * as db from './db.js';
import { barreiraDe } from './protecao.js';

/** As páginas (PAGINAS_DE_COLORIR no site; o teste do site confere). */
export const PAGINAS = new Set(['cacau', 'horta', 'cafe']);
export const TINTAS_MAGICAS = new Set(['ouro', 'prata', 'cobre', 'ouro-rosa', 'esmeralda', 'safira', 'purpurina-rosa', 'purpurina-lilas', 'purpurina-azul', 'purpurina-verde', 'arco-iris', 'noite']);
export const MAXIMO_DE_GENTE = 8;
const MAXIMO_DE_AREAS = 500;
const MESAS_POR_PESSOA = 6;
const MAXIMO_DE_MESAS = 5000;
export const VALIDADE_MS = 24 * 3_600_000;
const MENSAGENS_POR_SEGUNDO = 20;

type Tinta = string | null;
interface Mesa {
  pagina: string;
  dono: number;
  /** O modo guiado (01/01/2027): cada área já tem a cor certa, e quem a sabe é o site (web/src/colorir/gabaritos.ts). */
  guiado: boolean;
  tintas: Map<number, string>;
  /** Cada aparelho que está na mesa, e de quem é. */
  gente: Map<string, number>;
  usadaEm: number;
}
const mesas = new Map<string, Mesa>();
let io: IOServer | null = null;

const sala = (id: string) => `colorir:${id}`;
const nomeDe = (id: number) => {
  const u = db.findUserById(id);
  return u ? (u.nomeDeExibicao ?? u.username) : '';
};
const quemEsta = (m: Mesa) => [...new Set(m.gente.values())].map((id) => ({ id, nome: nomeDe(id) }));

/** As mudanças que valem, ou null se alguma não é uma área com uma tinta que existe. */
export function lerMudancas(bruto: unknown): [number, Tinta][] | null {
  if (!Array.isArray(bruto) || bruto.length > MAXIMO_DE_AREAS) return null;
  for (const m of bruto) {
    if (!Array.isArray(m) || m.length !== 2) return null;
    const [area, tinta] = m;
    if (!Number.isInteger(area) || area < 0 || area >= MAXIMO_DE_AREAS) return null;
    if (tinta !== null && !(typeof tinta === 'string' && (/^#[0-9a-f]{6}$/.test(tinta) || TINTAS_MAGICAS.has(tinta)))) return null;
  }
  return bruto as [number, Tinta][];
}
function aplicar(m: Mesa, mudancas: [number, Tinta][]) {
  for (const [area, tinta] of mudancas) if (tinta === null) m.tintas.delete(area); else m.tintas.set(area, tinta);
  m.usadaEm = Date.now();
}

/** Tira as mesas vazias e paradas há um dia. */
export function limparMesas(agora = Date.now()) {
  for (const [id, m] of mesas) if (!m.gente.size && agora - m.usadaEm >= VALIDADE_MS) mesas.delete(id);
}
export function ligarColorirJuntos(servidor: IOServer) {
  io = servidor;
  setInterval(limparMesas, 10 * 60_000).unref();
}

type Resposta = { id: string; pagina: string; dono: number; guiado: boolean; tintas: [number, string][]; gente: { id: number; nome: string }[] } | { erro: 'barreira' | 'mesa' | 'cheia' };

export function eventosDoColorirJuntos(socket: Socket, userId: number) {
  let janela = 0, contagem = 0;
  const pode = () => {
    const agora = Math.floor(Date.now() / 1000);
    if (agora !== janela) { janela = agora; contagem = 0; }
    return ++contagem <= MENSAGENS_POR_SEGUNDO;
  };
  const sair = (id: string) => {
    const m = mesas.get(id);
    if (!m?.gente.delete(socket.id)) return;
    void socket.leave(sala(id));
    io?.to(sala(id)).emit('colorir:gente', { id, gente: quemEsta(m) });
  };
  const sentar = (id: string, m: Mesa): Resposta => {
    // um aparelho está numa mesa só
    for (const outra of mesas.keys()) if (outra !== id) sair(outra);
    m.gente.set(socket.id, userId);
    void socket.join(sala(id));
    const gente = quemEsta(m);
    socket.to(sala(id)).emit('colorir:gente', { id, gente });
    return { id, pagina: m.pagina, dono: m.dono, guiado: m.guiado, tintas: [...m.tintas], gente };
  };

  socket.on('colorir:abrir', (p: { pagina?: unknown; tintas?: unknown; id?: unknown; guiado?: unknown } | null, ack?: (r: Resposta) => void) => {
    if (typeof ack !== 'function') return;
    if (!pode()) return ack({ erro: 'mesa' });
    if (barreiraDe(userId)) return ack({ erro: 'barreira' });
    const mudancas = lerMudancas(p?.tintas);
    if (!mudancas || typeof p?.pagina !== 'string' || !PAGINAS.has(p.pagina)) return ack({ erro: 'mesa' });
    // refazer a de antes, com o mesmo id (o servidor reiniciou); se outra pessoa a tem, é uma nova
    const pedido = typeof p.id === 'string' && /^[\w-]{16}$/.test(p.id) && !mesas.has(p.id) ? p.id : null;
    const minhas = [...mesas].filter(([, m]) => m.dono === userId).sort((a, b) => a[1].usadaEm - b[1].usadaEm);
    while (minhas.length >= MESAS_POR_PESSOA) {
      const [velha] = minhas.shift()!;
      io?.to(sala(velha)).emit('colorir:fim', { id: velha });
      io?.in(sala(velha)).socketsLeave(sala(velha));
      mesas.delete(velha);
    }
    if (mesas.size >= MAXIMO_DE_MESAS) return ack({ erro: 'mesa' });
    const id = pedido ?? randomBytes(12).toString('base64url');
    const m: Mesa = { pagina: p.pagina, dono: userId, guiado: p.guiado === true, tintas: new Map(), gente: new Map(), usadaEm: Date.now() };
    aplicar(m, mudancas);
    mesas.set(id, m);
    ack(sentar(id, m));
  });

  socket.on('colorir:entrar', (p: { id?: unknown } | null, ack?: (r: Resposta) => void) => {
    if (typeof ack !== 'function') return;
    if (!pode()) return ack({ erro: 'mesa' });
    if (barreiraDe(userId)) return ack({ erro: 'barreira' });
    const id = String(p?.id ?? ''), m = mesas.get(id);
    // a mesa que não existe e o bloqueio respondem igual
    if (!m || (m.dono !== userId && db.haBloqueio(m.dono, userId))) return ack({ erro: 'mesa' });
    const dentro = new Set(m.gente.values());
    if (!dentro.has(userId) && dentro.size >= MAXIMO_DE_GENTE) return ack({ erro: 'cheia' });
    ack(sentar(id, m));
  });

  socket.on('colorir:pintar', (p: { id?: unknown; mudancas?: unknown } | null) => {
    const id = String(p?.id ?? ''), m = mesas.get(id);
    if (!m?.gente.has(socket.id)) return;
    const mudancas = lerMudancas(p?.mudancas);
    // recusada (depressa demais ou estranha): quem pintou recebe a folha como ela é, para a tela dele não ficar diferente
    if (!pode() || !mudancas) return void socket.emit('colorir:folha', { id, tintas: [...m.tintas] });
    aplicar(m, mudancas);
    // vai a TODOS, inclusive quem pintou: dois pintando a mesma área ao mesmo tempo acabam vendo a mesma cor
    io?.to(sala(id)).emit('colorir:pintou', { id, mudancas });
  });

  socket.on('colorir:sair', (p: { id?: unknown } | null) => sair(String(p?.id ?? '')));
  socket.on('disconnect', () => { for (const id of mesas.keys()) sair(id); });
}

/** Para os testes: como se o servidor tivesse reiniciado. */
export const esquecerMesas = () => mesas.clear();
export const quantasMesas = () => mesas.size;
