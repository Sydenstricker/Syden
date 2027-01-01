import type { Socket } from 'socket.io-client';
import type { Mudanca } from './folha';

/** PINTAR JUNTO (25/12/2026): o link, o endereço que o abre e os pedidos ao servidor (server/src/colorir-juntos.ts). */
export type Pessoa = { id: number; nome: string };
export type Mesa = { id: string; pagina: string; dono: number; tintas: [number, string][]; gente: Pessoa[]; /** A folha é do modo guiado (gabaritos.ts). */ guiado?: boolean };
export type Resposta = Mesa | { erro: 'barreira' | 'mesa' | 'cheia' | 'demora' };

export function linkDoColorir(id: string, origem = window.location.origin, base: string = import.meta.env.BASE_URL): string {
  const raiz = base.endsWith('/') ? base : base + '/';
  return `${origem}${raiz}#colorir=${id}`;
}
export function colorirDoEndereco(hash = window.location.hash): string | null {
  return /^#colorir=([\w-]{16})$/.exec(hash)?.[1] ?? null;
}

const GUARDADO = 'syden:colorir-convite';
/**
 * O pedido sai da barra de endereço assim que o Syden abre, e espera na sessão: quem ainda vai entrar na conta (inclusive pelo
 * Google, que sai da página e volta) encontra a folha depois. Só desta aba.
 */
export function guardarColorirDoEndereco() {
  const id = colorirDoEndereco();
  if (!id) return;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  try { sessionStorage.setItem(GUARDADO, id); } catch { /* sem sessão: o link precisa ser aberto de novo */ }
}
export function pegarConviteDoColorir(): string | null {
  guardarColorirDoEndereco();
  try {
    const id = sessionStorage.getItem(GUARDADO);
    sessionStorage.removeItem(GUARDADO);
    return id;
  } catch { return null; }
}

export const pedir = (socket: Socket, evento: 'colorir:abrir' | 'colorir:entrar', dados: { id?: string; pagina?: string; tintas?: Mudanca[]; guiado?: boolean }): Promise<Resposta> =>
  new Promise((ok) => socket.timeout(6000).emit(evento, dados, (erro: Error | null, r: Resposta) => ok(erro ? { erro: 'demora' } : r)));
