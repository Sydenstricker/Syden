/**
 * OS AVISOS COM O SYDEN FECHADO (01/01/2027, pedido dele). O Web Push do navegador: o aparelho em que a pessoa ligou a chave
 * (Configurações → Notificações) dá ao servidor um endereço do serviço de avisos do fabricante (Google, Mozilla, Apple ou
 * Microsoft) e uma chave pública. O aviso vai CIFRADO para essa chave (RFC 8291): o serviço entrega sem conseguir ler.
 *
 * O QUE AVISA é só o que fala com a pessoa: mensagem numa conversa privada, menção ao nome dela (ou @todos), resposta a uma
 * mensagem dela, ligação, e a pausa dos convites para quem administra. Mensagem comum de canal, não: seria insistir.
 *
 * QUANDO NÃO SAI: a pessoa está com o Syden em uso em algum lugar (ou numa chamada), está em "Não perturbe", tem bloqueio com
 * quem escreveu, ou a conta está na barreira da proteção. O aparelho cuja própria página já avisa (o navegador do computador
 * com a aba aberta) também não recebe: seriam dois avisos da mesma mensagem.
 *
 * O servidor manda DADOS, e não a frase: quem escreve o aviso é o sw.js do aparelho, na língua dele.
 */
import { createCipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, type KeyObject } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { SignJWT } from 'jose';
import type { Server as IOServer, Socket } from 'socket.io';
import * as db from './db.js';
import { barreiraDe } from './protecao.js';
import { requireUser } from './routes.js';

// ---------- A cifra (RFC 8291) ----------

const b64 = (b: Buffer | ArrayBuffer) => Buffer.from(b as Buffer).toString('base64url');
const hkdf = (sal: Buffer, segredo: Buffer, info: Buffer, n: number) => Buffer.from(hkdfSync('sha256', segredo, sal, info, n));

/** O corpo cifrado para um aparelho. O `fixo` é só para o teste com os números da própria RFC. */
export function cifrar(texto: string, p256dh: string, auth: string, fixo?: { sal: Buffer; privada: Buffer }): Buffer {
  const dele = Buffer.from(p256dh, 'base64url');
  const nossa = createECDH('prime256v1');
  if (fixo) nossa.setPrivateKey(fixo.privada);
  else nossa.generateKeys();
  const publica = nossa.getPublicKey();
  const sal = fixo?.sal ?? randomBytes(16);
  const ikm = hkdf(Buffer.from(auth, 'base64url'), nossa.computeSecret(dele), Buffer.concat([Buffer.from('WebPush: info\0'), dele, publica]), 32);
  const chave = hkdf(sal, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(sal, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = createCipheriv('aes-128-gcm', chave, nonce);
  const corpo = Buffer.concat([c.update(Buffer.from(texto)), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(4096);
  return Buffer.concat([sal, tamanho, Buffer.from([publica.length]), publica, corpo]);
}

/** A chave do servidor (VAPID): nasce sozinha na primeira vez e fica no banco, dentro do cofre. Trocá-la perde todos os aparelhos. */
let vapid: { privada: KeyObject; publica: string } | null = null;
export function chaveDoServidor() {
  if (vapid) return vapid;
  let guardada = db.getKv('push-vapid');
  if (!guardada) {
    guardada = JSON.stringify(generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' }));
    db.setKv('push-vapid', guardada);
  }
  const jwk = JSON.parse(guardada) as { x: string; y: string };
  vapid = {
    privada: createPrivateKey({ key: jwk as never, format: 'jwk' }),
    publica: b64(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])),
  };
  return vapid;
}

// ---------- Os aparelhos ----------

/**
 * O endereço vem do navegador, e o nosso servidor manda um pedido para ele: só os serviços de aviso que existem, senão
 * qualquer conta faria o servidor bater em qualquer lugar.
 */
const SERVICOS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/];
export function aparelhoValido(a: unknown): a is { endpoint: string; p256dh: string; auth: string } {
  const { endpoint, p256dh, auth } = (a ?? {}) as Record<string, unknown>;
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || typeof p256dh !== 'string' || typeof auth !== 'string') return false;
  if (Buffer.from(auth, 'base64url').length !== 16) return false;
  const chave = Buffer.from(p256dh, 'base64url');
  if (chave.length !== 65 || chave[0] !== 4) return false;
  try {
    // um ponto fora da curva estouraria na hora de cifrar
    const e = createECDH('prime256v1');
    e.generateKeys();
    e.computeSecret(chave);
    const u = new URL(endpoint);
    return u.protocol === 'https:' && u.port === '' && !u.username && SERVICOS.some((s) => s.test(u.hostname));
  } catch {
    return false;
  }
}

export type Aviso =
  | { t: 'mensagem'; quem: string; canal: string | null; texto: string; traz: 'audio' | 'figurinha' | 'anexo' | null; communityId: number | null; channelId: number }
  | { t: 'ligacao'; quem: string; communityId: null; channelId: number }
  | { t: 'convites'; comunidade: string; communityId: number; channelId: null };

/** Quem manda o pedido ao serviço; os testes põem o deles no lugar. Devolve o código da resposta. */
type Carteiro = (endpoint: string, corpo: Buffer, cabecalhos: Record<string, string>) => Promise<number>;
let carteiro: Carteiro = async (endpoint, corpo, headers) => {
  const r = await fetch(endpoint, { method: 'POST', body: new Uint8Array(corpo), headers, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
  await r.body?.cancel();
  return r.status;
};
export const trocarCarteiro = (novo: Carteiro) => void (carteiro = novo);

async function mandar(aparelho: { endpoint: string; p256dh: string; auth: string }, aviso: Aviso) {
  const { privada, publica } = chaveDoServidor();
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', typ: 'JWT' })
    .setAudience(new URL(aparelho.endpoint).origin)
    .setExpirationTime('12h')
    .setSubject('https://syden.chat')
    .sign(privada);
  const codigo = await carteiro(aparelho.endpoint, cifrar(JSON.stringify(aviso), aparelho.p256dh, aparelho.auth), {
    authorization: `vapid t=${token}, k=${publica}`,
    'content-encoding': 'aes128gcm',
    'content-type': 'application/octet-stream',
    // a ligação que não chegou em um minuto já passou; a mensagem espera o aparelho ligar por até um dia
    ttl: aviso.t === 'ligacao' ? '60' : '86400',
    urgency: 'high',
  });
  // o aparelho desinstalou, limpou os dados ou tirou a permissão
  if (codigo === 404 || codigo === 410) db.tirarAparelho(aparelho.endpoint);
}

// ---------- Quem recebe ----------

/** O que cada aba conta de si ('aparelho'): se está em uso agora, o endereço de avisos dela, e se ela mesma já avisa. */
interface Aba { ativo: boolean; endpoint: string | null; avisaSozinha: boolean }
export function eventosDoPush(socket: Socket) {
  socket.on('aparelho', (a: { ativo?: unknown; endpoint?: unknown; avisaSozinha?: unknown } | null) => {
    socket.data.aba = {
      ativo: a?.ativo === true,
      endpoint: typeof a?.endpoint === 'string' ? a.endpoint.slice(0, 1000) : null,
      avisaSozinha: a?.avisaSozinha === true,
    } satisfies Aba;
  });
}

/** No máximo tantos avisos por minuto para uma pessoa: um grupo agitado não vira uma metralhadora no bolso dela. */
const POR_MINUTO = 20;
const recentes = new Map<number, number[]>();
function demais(userId: number, agora = Date.now()) {
  const lista = (recentes.get(userId) ?? []).filter((t) => agora - t < 60_000);
  if (lista.length >= POR_MINUTO) return true;
  recentes.set(userId, [...lista, agora]);
  if (recentes.size > 5000) for (const [id, l] of recentes) if (l.every((t) => agora - t >= 60_000)) recentes.delete(id);
  return false;
}

/** `ocupada`: a pessoa está numa chamada ou em "Não perturbe" (quem sabe é o realtime.ts). */
export function avisarPessoa(io: IOServer, userId: number, aviso: Aviso, ocupada: boolean) {
  if (ocupada) return;
  const aparelhos = db.aparelhosDe(userId);
  if (!aparelhos.length || barreiraDe(userId)) return;
  const abas: Aba[] = [];
  for (const id of io.sockets.adapter.rooms.get(`user:${userId}`) ?? []) {
    const aba = io.sockets.sockets.get(id)?.data.aba as Aba | undefined;
    if (aba) abas.push(aba);
  }
  if (abas.some((a) => a.ativo)) return;
  const jaAvisam = new Set(abas.filter((a) => a.avisaSozinha).map((a) => a.endpoint));
  const alvos = aparelhos.filter((a) => !jaAvisam.has(a.endpoint));
  if (!alvos.length || demais(userId)) return;
  for (const a of alvos) void mandar(a, aviso).catch(() => {});
}

const CONTINUA_O_NOME = '\\p{L}\\p{N}_.-';
/** A mesma regra do site (web/src/mencoes.ts): "@ana" não acende para a "anaclara", e "@todos" vale para todo mundo. */
export function menciona(texto: string, nome: string): boolean {
  const limpo = texto.toLowerCase();
  if (limpo.includes('@todos') || limpo.includes('@everyone')) return true;
  return new RegExp(`@${nome.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![${CONTINUA_O_NOME}])`, 'u').test(limpo);
}

/** Uma mensagem nova: avisa quem ela chama e não está olhando. */
export function avisarDaMensagem(io: IOServer, channel: { id: number; communityId: number | null }, message: db.Message, ocupada: (userId: number) => boolean) {
  const privada = channel.communityId === null;
  const candidatos = db.comAparelho(privada ? { canal: channel.id } : { comunidade: channel.communityId! }).filter((p) => p.id !== message.author.id);
  if (!candidatos.length) return;
  const autor = db.findUserById(message.author.id);
  const quem = message.author.app ? 'Syden' : (autor?.nomeDeExibicao ?? message.author.username);
  const anexo = message.attachments[0];
  for (const p of candidatos) {
    if (!privada && !menciona(message.content, p.username) && message.replyTo?.author?.id !== p.id) continue;
    if (!message.author.app && db.haBloqueio(p.id, message.author.id)) continue;
    avisarPessoa(
      io,
      p.id,
      {
        t: 'mensagem',
        quem,
        canal: privada ? null : (db.findChannel(channel.id)?.name ?? null),
        texto: (message.content || message.poll?.question || '').slice(0, 140),
        traz: anexo ? (anexo.audioMs ? 'audio' : anexo.figurinha ? 'figurinha' : 'anexo') : null,
        communityId: channel.communityId,
        channelId: channel.id,
      },
      ocupada(p.id),
    );
  }
}

// ---------- As rotas ----------

export function registerPushRoutes(app: FastifyInstance) {
  app.register(async (authed) => {
    authed.addHook('preHandler', requireUser);
    authed.get('/api/push/chave', async () => ({ chave: chaveDoServidor().publica }));
    authed.post<{ Body: unknown }>('/api/push', async (request, reply) => {
      if (!aparelhoValido(request.body)) return reply.code(400).send({ error: 'Este navegador não pode receber avisos.' });
      db.guardarAparelho(request.user.id, request.body);
      return { ok: true };
    });
    authed.post<{ Body: { endpoint?: string } }>('/api/push/desligar', async (request) => {
      db.tirarAparelho(String(request.body?.endpoint ?? ''), request.user.id);
      return { ok: true };
    });
  });
}
