/**
 * A PAUSA DOS CONVITES (01/01/2027, pedido dele, vendo os similares). Link de convite que vaza num grupo grande enche a
 * comunidade de desconhecidos em minutos, e quem administra pode estar dormindo. Duas portas:
 *   - À MÃO: quem administra pausa por 1 hora, 1 dia ou até reabrir;
 *   - SOZINHA: entrando muita gente em 10 minutos (20, de fábrica; a comunidade escolhe ou desliga), o Syden pausa por 1 hora
 *     e avisa quem administra. Reaberta por alguém, a automática espera um dia: a turma nova da escola não fica num vai e vem.
 * Com a pausa, o código de sempre e os convites com prazo não deixam ninguém entrar, e dizem isso. Quem já entrou fica.
 */
import type { FastifyInstance } from 'fastify';
import type { Server as IOServer } from 'socket.io';
import * as db from './db.js';
import { avisarPessoa } from './push.js';
import { ocupada, salaDaPessoa } from './realtime.js';
import { manages, requireUser } from './routes.js';

const JANELA_MS = 10 * 60_000;
const HORA = 3_600_000;
export const LIMITES_DA_ENTRADA = [0, 10, 20, 50];
/** "Até reabrir" é uma data que não chega: o site a reconhece pelo ano. */
const ATE_REABRIR = '9999-12-31T00:00:00.000Z';
const PAUSAS: Record<string, () => string> = {
  '1h': () => new Date(Date.now() + HORA).toISOString(),
  '1d': () => new Date(Date.now() + 24 * HORA).toISOString(),
  reabrir: () => ATE_REABRIR,
};

/** Quem entrou por convite em cada comunidade nos últimos 10 minutos. Na memória: contar pela lista de membros esqueceria quem foi tirado. */
const entradas = new Map<number, Map<number, number>>();

/** Alguém entrou por um convite: conta, e pausa se for gente demais. */
export function contarEntrada(io: IOServer, communityId: number, userId: number, agora = Date.now()) {
  for (const [id, lista] of entradas) {
    for (const [u, quando] of lista) if (agora - quando >= JANELA_MS) lista.delete(u);
    if (!lista.size) entradas.delete(id);
  }
  const lista = entradas.get(communityId) ?? new Map<number, number>();
  entradas.set(communityId, lista.set(userId, agora));
  const { ate, limite, semPausaAte } = db.pausaDosConvites(communityId, agora);
  if (ate || semPausaAte || limite === 0 || lista.size < limite) return;
  const comunidade = db.findCommunity(communityId);
  if (!comunidade) return;
  const quantos = lista.size;
  entradas.delete(communityId);
  const fim = new Date(agora + HORA).toISOString();
  db.pausarConvites(communityId, fim);
  db.registrarAuditoria({ actor: { id: db.contaDoSyden(), username: 'Syden' }, action: 'convites.pausa-automatica', communityId, detail: String(quantos) });
  for (const id of db.quemAdministra(communityId)) {
    io.to(salaDaPessoa(id)).emit('convites:pausados', { communityId, comunidade: comunidade.name, ate: fim, quantos });
    avisarPessoa(io, id, { t: 'convites', comunidade: comunidade.name, communityId, channelId: null }, ocupada(id));
  }
}

export function registerPausaDosConvites(app: FastifyInstance) {
  app.register(async (authed) => {
    authed.addHook('preHandler', requireUser);
    authed.addHook<{ Params: { id: string } }>('preHandler', async (request, reply) => {
      const papel = db.memberRole(Number(request.params.id), request.user.id);
      if (!papel) return reply.code(404).send({ error: 'Comunidade não encontrada.' });
      if (!manages(papel)) return reply.code(403).send({ error: 'Só quem administra a comunidade mexe na moderação.' });
    });
    const estado = (id: number) => {
      const { ate, limite } = db.pausaDosConvites(id);
      return { ate, limite };
    };
    authed.get<{ Params: { id: string } }>('/api/communities/:id/pausa-dos-convites', async (request) => estado(Number(request.params.id)));
    authed.put<{ Params: { id: string }; Body: { pausa?: string | null; limite?: number } }>('/api/communities/:id/pausa-dos-convites', async (request, reply) => {
      const id = Number(request.params.id);
      const { pausa, limite } = request.body ?? {};
      if ((typeof pausa === 'string' && !Object.hasOwn(PAUSAS, pausa)) || (limite !== undefined && !LIMITES_DA_ENTRADA.includes(limite))) {
        return reply.code(400).send({ error: 'Regras inválidas.' });
      }
      if (limite !== undefined) db.definirEntradaEmMassa(id, limite);
      if (typeof pausa === 'string') {
        db.pausarConvites(id, PAUSAS[pausa]());
        db.registrarAuditoria({ actor: request.user, action: 'convites.pausados', communityId: id });
      } else if (pausa === null && db.pausaDosConvites(id).ate) {
        db.pausarConvites(id, null, new Date(Date.now() + 24 * HORA).toISOString());
        entradas.delete(id);
        db.registrarAuditoria({ actor: request.user, action: 'convites.reabertos', communityId: id });
      }
      return estado(id);
    });
  });
}
