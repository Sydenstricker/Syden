/**
 * O MODO LAN (04/12/2026, pedido dele: "no site cria um Modo LAN para evoluirmos isso e testar"). É o primeiro degrau do
 * "jogar cooperativo local pela internet, como no Parsec": hoje ele só MEDE se dois amigos conseguem ligar os computadores
 * DIRETO (sem passar pela Alemanha) e com que atraso. Passar o controle é decisão dele e ainda não existe.
 *
 * O servidor faz duas coisas, as mesmas da câmera do celular (camera-do-celular.ts):
 * - APRESENTA os dois: quem abre ganha uma sala com um id; o amigo entra pelo link; o servidor repassa o aperto de mão
 *   (oferta, resposta, candidatos) entre os dois sockets da conta. Só amigos aceitos, e a barreira da proteção vale.
 * - Diz a cada um o SEU endereço na internet, pelo STUN (stun.ts), para a ligação passar pelo roteador de casa.
 * Depois disso a conversa é de computador para computador: o servidor não vê nada, e a conexão já vem cifrada (DTLS).
 *
 * Tudo mora na memória: a sala some quando qualquer um sai.
 */
import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Server as IOServer, Socket } from 'socket.io';
import * as db from './db.js';
import { barreiraDe } from './protecao.js';
import { requireUser } from './routes.js';
import { enderecoDoStun } from './stun.js';

/** Quanto o amigo tem para entrar depois de o link sair. */
export const VALIDADE_DA_SALA_MS = 30 * 60_000;
const TAMANHO_MAXIMO = 16_384;
const MENSAGENS_POR_SEGUNDO = 40;
/**
 * ATÉ 4 PESSOAS (06/12/2026, decisão dele: "jogar com uma pessoa só é muito pouco"): o anfitrião e até 3 amigos. Cada amigo
 * é uma sala própria, de dois (a ligação direta é de cada um com o anfitrião), e as salas do mesmo anfitrião formam um GRUPO.
 */
export const MAXIMO_DE_CONVIDADOS = 3;

interface SalaLan {
  dono: number;
  socketDoDono: string;
  criadaEm: number;
  convidado: number | null;
  socketDoConvidado: string | null;
  /** O convite direto, pela sala de voz: só esta pessoa entra (sem ele, quem tiver o link e for amigo). */
  para: number | null;
  /** O grupo do anfitrião (o id da primeira sala dele): as outras salas do mesmo jogo levam o mesmo. */
  grupo: string;
}

const salas = new Map<string, SalaLan>();
/**
 * As sessões que existiram nas últimas horas (quem abriu e quem entrou): o relatório só é aceito de quem esteve nela, mesmo
 * depois de a sala fechar (o último retrato chega quando um dos dois já saiu).
 */
const sessoes = new Map<string, { dono: number; convidado: number | null; ate: number }>();
const GUARDA_DA_SESSAO_MS = 6 * 3_600_000;
/** O relatório de um lado cabe folgado nisso (60 retratos de jogo); maior que isso não é relatório. */
const TAMANHO_DO_RELATORIO = 48_000;
const DIAS_DO_RELATORIO = 7;
let ioDoServidor: IOServer | null = null;

const nomeDe = (id: number) => {
  const u = db.findUserById(id);
  return u ? (u.nomeDeExibicao ?? u.username) : '';
};

function freio() {
  let janela = 0;
  let contagem = 0;
  return () => {
    const agora = Math.floor(Date.now() / 1000);
    if (agora !== janela) {
      janela = agora;
      contagem = 0;
    }
    return ++contagem <= MENSAGENS_POR_SEGUNDO;
  };
}

/** Os aparelhos da pessoa (a sala dela no socket.io; a mesma de salaDaPessoa, em realtime.ts, que importa este arquivo). */
const daPessoa = (id: number) => `user:${id}`;

function fechar(id: string, motivo: string) {
  const sala = salas.get(id);
  if (!sala) return;
  salas.delete(id);
  ioDoServidor?.to(sala.socketDoDono).emit('lan:fim', { id, motivo });
  if (sala.socketDoConvidado) ioDoServidor?.to(sala.socketDoConvidado).emit('lan:fim', { id, motivo });
  // O convite que ninguém respondeu some dos aparelhos de quem foi chamado.
  else if (sala.para !== null) ioDoServidor?.to(daPessoa(sala.para)).emit('lan:convite-fim', { id });
}

export function ligarModoLan(io: IOServer) {
  ioDoServidor = io;
  setInterval(() => {
    const agora = Date.now();
    for (const [id, s] of salas) if (s.convidado === null && agora - s.criadaEm >= VALIDADE_DA_SALA_MS) fechar(id, 'expirou');
    for (const [id, s] of sessoes) if (s.ate < agora) sessoes.delete(id);
  }, 60_000).unref();
  const limpar = () => db.limparRelatoriosDoLan(new Date(Date.now() - DIAS_DO_RELATORIO * 86_400_000).toISOString());
  limpar();
  setInterval(limpar, 6 * 3_600_000).unref();
}

type Resposta = { id: string; stun: string[] } | { erro: 'barreira' | 'sala' | 'amigo' | 'voce' | 'cheia' | 'ja' };

export function eventosDoModoLan(socket: Socket, userId: number) {
  const pode = freio();

  /**
   * Abrir a sala. Com `para` (04/12/2026, pedido dele: "a solução ideal seria dentro da sala"), é o CONVITE DIRETO: o
   * amigo recebe um cartão no aparelho em que está (o app ou o navegador), e só ele entra, sem link nenhum.
   */
  socket.on('lan:abrir', (payload: { para?: unknown; grupo?: unknown } | null, ack?: (r: Resposta) => void) => {
    if (typeof ack !== 'function') return;
    if (barreiraDe(userId)) return ack({ erro: 'barreira' });
    const para = payload?.para === undefined || payload?.para === null ? null : Number(payload.para);
    if (para !== null) {
      if (!Number.isInteger(para) || para <= 0) return ack({ erro: 'amigo' });
      if (para === userId) return ack({ erro: 'voce' });
      if (db.amizadeEntre(userId, para)?.situacao !== 'aceita') return ack({ erro: 'amigo' });
    }
    // Um grupo por pessoa: abrir sem o grupo fecha o anterior; com o grupo, é mais um lugar no mesmo jogo, até 3.
    const grupoPedido = typeof payload?.grupo === 'string' ? payload.grupo : null;
    const doGrupo = grupoPedido ? [...salas.values()].filter((s) => s.dono === userId && s.grupo === grupoPedido) : [];
    if (grupoPedido && !doGrupo.length) return ack({ erro: 'sala' });
    if (doGrupo.length >= MAXIMO_DE_CONVIDADOS) return ack({ erro: 'cheia' });
    if (para !== null && doGrupo.some((s) => s.para === para || s.convidado === para)) return ack({ erro: 'ja' });
    if (!grupoPedido) for (const [id, s] of salas) if (s.dono === userId) fechar(id, 'substituida');
    const id = randomBytes(12).toString('base64url');
    salas.set(id, { dono: userId, socketDoDono: socket.id, criadaEm: Date.now(), convidado: null, socketDoConvidado: null, para, grupo: grupoPedido ?? id });
    sessoes.set(id, { dono: userId, convidado: null, ate: Date.now() + GUARDA_DA_SESSAO_MS });
    if (para !== null) {
      const u = db.findUserById(userId);
      io().to(daPessoa(para)).emit('lan:convite', { id, de: { id: userId, username: u?.username ?? '', nomeDeExibicao: u?.nomeDeExibicao ?? null } });
    }
    ack({ id, stun: enderecoDoStun() });
  });

  /** "Agora não" no cartão do convite: quem chamou fica sabendo, e a sala fecha. */
  socket.on('lan:recusar', (payload: { id?: unknown }) => {
    const id = String(payload?.id ?? '');
    const sala = salas.get(id);
    if (!sala || sala.para !== userId || sala.convidado !== null) return;
    fechar(id, 'recusou');
  });

  socket.on('lan:entrar', (payload: { id?: unknown }, ack?: (r: Resposta & { dono?: string }) => void) => {
    if (typeof ack !== 'function') return;
    const id = String(payload?.id ?? '');
    const sala = salas.get(id);
    if (barreiraDe(userId)) return ack({ erro: 'barreira' });
    // A recusa de sala inexistente, vencida ou já ocupada é a mesma: quem chuta ids não aprende nada.
    if (!sala || sala.convidado !== null || Date.now() - sala.criadaEm >= VALIDADE_DA_SALA_MS) return ack({ erro: 'sala' });
    if (sala.dono === userId) return ack({ erro: 'voce' });
    // Quem já está num lugar deste jogo não ocupa outro.
    if ([...salas.values()].some((s) => s.grupo === sala.grupo && s.convidado === userId)) return ack({ erro: 'sala' });
    // A sala do convite direto é só de quem foi chamado.
    if (sala.para !== null && sala.para !== userId) return ack({ erro: 'sala' });
    // A conexão direta mostra o endereço de internet de um ao outro: só entre amigos aceitos.
    if (db.amizadeEntre(sala.dono, userId)?.situacao !== 'aceita') return ack({ erro: 'amigo' });
    sala.convidado = userId;
    const sessao = sessoes.get(id);
    if (sessao) sessao.convidado = userId;
    sala.socketDoConvidado = socket.id;
    // O convite respondido some dos OUTROS aparelhos da pessoa (quem tem o app e o navegador abertos).
    if (sala.para !== null) io().to(daPessoa(userId)).emit('lan:convite-fim', { id });
    io().to(sala.socketDoDono).emit('lan:chegou', { id, nome: nomeDe(userId) });
    ack({ id, stun: enderecoDoStun(), dono: nomeDe(sala.dono) });
  });

  socket.on('lan:sinal', (payload: { id?: unknown; dados?: unknown }) => {
    const sala = salas.get(String(payload?.id ?? ''));
    if (!sala || !sala.socketDoConvidado || !pode()) return;
    if (typeof payload.dados !== 'string' || payload.dados.length > TAMANHO_MAXIMO) return;
    const para = socket.id === sala.socketDoDono ? sala.socketDoConvidado : socket.id === sala.socketDoConvidado ? sala.socketDoDono : null;
    if (para) io().to(para).emit('lan:sinal', { id: payload.id, dados: payload.dados });
  });

  socket.on('lan:fechar', (payload: { id?: unknown }) => {
    const id = String(payload?.id ?? '');
    const sala = salas.get(id);
    if (sala && (sala.socketDoDono === socket.id || sala.socketDoConvidado === socket.id)) fechar(id, 'saiu');
  });

  socket.on('disconnect', () => {
    for (const [id, s] of salas) if (s.socketDoDono === socket.id || s.socketDoConvidado === socket.id) fechar(id, 'saiu');
  });
}

function io() {
  if (!ioDoServidor) throw new Error('modo LAN sem o socket.io');
  return ioDoServidor;
}

/** Para os testes. */
export function salasAbertas() {
  return salas.size;
}

/**
 * O RELATÓRIO DA SESSÃO (04/12/2026, pedido dele: "não quero ficar perguntando mil coisas para o amigo"). Cada lado manda os
 * números dele (web/src/modoLan.ts, `relatorio`): a rede (se tem IPv6, se o STUN respondeu, quantos caminhos achou, por
 * tipo), a ligação (por onde saiu, ou por que falhou), a medida, e durante o jogo um retrato a cada 10 s. NUNCA um endereço:
 * o servidor recusa o relatório que traz algo com cara de IP. Quem cuida do Syden lê em Uso do servidor → Saúde.
 */
export function registerModoLanRoutes(app: FastifyInstance) {
  app.register(async (authed) => {
    authed.addHook('preHandler', requireUser);

    authed.post<{ Body: { sessao?: unknown; dados?: unknown } }>('/api/modo-lan/relatorio', async (request, reply) => {
      const sessao = String(request.body?.sessao ?? '');
      const s = sessoes.get(sessao);
      const eu = request.user.id;
      if (!s || (s.dono !== eu && s.convidado !== eu)) return reply.code(404).send({ error: 'Sessão não encontrada.' });
      const texto = JSON.stringify(request.body?.dados ?? null);
      if (texto.length > TAMANHO_DO_RELATORIO) return reply.code(413).send({ error: 'Relatório grande demais.' });
      if (temEndereco(texto)) return reply.code(400).send({ error: 'O relatório não leva endereços.' });
      db.guardarRelatorioDoLan(sessao, eu, s.dono === eu ? 'anfitriao' : 'convidado', texto);
      return { ok: true };
    });

    authed.get('/api/modo-lan/relatorios', async (request, reply) => {
      if (!request.user.isAdmin) return reply.code(403).send({ error: 'Só quem administra o Syden vê os relatórios.' });
      return { sessoes: db.relatoriosDoLan() };
    });
  });
}

/** Algo com cara de endereço IPv4 (1.2.3.4) ou IPv6 (dois grupos hexadecimais com ':' e um '::' ou 4+ grupos). */
export function temEndereco(texto: string): boolean {
  return /\b\d{1,3}(\.\d{1,3}){3}\b/.test(texto) || /\b[0-9a-f]{1,4}(:[0-9a-f]{0,4}){3,7}\b/i.test(texto) || /[0-9a-f]{1,4}::[0-9a-f]{0,4}/i.test(texto);
}

/** Para os testes. */
export function abrirSessaoDeTeste(id: string, dono: number, convidado: number) {
  sessoes.set(id, { dono, convidado, ate: Date.now() + GUARDA_DA_SESSAO_MS });
}
