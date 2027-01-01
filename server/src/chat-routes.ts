// O que uma mensagem pode carregar além do texto: arquivos, enquetes e tópicos.
import { aplicarCargoPorReacao } from './cargos-automaticos-routes.js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Server as IOServer } from 'socket.io';
import { barrarEdicao, barrarMensagem, soQuemAdministra } from './automod.js';
import * as db from './db.js';
import { talvezDestacar } from './destaques-routes.js';
import * as dadosDoChat from './dados.js';
import { pontuarMensagem } from './niveis.js';
import { entregarArquivo } from './entregar.js';
import { decodeDataUrl, sniffAttachmentMime } from './media.js';
import { channelRoom, communityRoom, publicarMensagem, salaDaPessoa } from './realtime.js';
import { canUseChannel, cotaEsgotada, poderDeOperador, requireUser } from './routes.js';

const MB = 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = 8 * MB;
/**
 * Recado em vídeo de tela: é o único arquivo grande que o Syden aceita, e o preço disso é ter prazo.
 * Dez minutos de tela a uns 800 kbps dão uns 60 MB; o teto fica um pouco acima, para caber um recado
 * mais pesado sem virar depósito.
 */
export const MAX_RECADO_BYTES = 90 * MB;
export const DIAS_DO_RECADO = 7;
export const MAX_RECADO_SEGUNDOS = 10 * 60;
/** Mensagem de áudio: cinco minutos, com folga para o navegador que grava em taxa maior. */
const MAX_AUDIO_MS = 5 * 60_000;
const MAX_AUDIO_BYTES = 6 * MB;
const MAX_FILES_PER_MESSAGE = 5;
// base64 ocupa ~33% a mais que o arquivo, e ainda cabe o texto e os nomes.
const UPLOAD_BODY_LIMIT = Math.round(MAX_FILES_PER_MESSAGE * MAX_ATTACHMENT_BYTES * 1.4);

const MAX_POLL_OPTIONS = 10;

/** Os tipos que o navegador pode abrir na própria página; o resto é sempre download. */
const INLINE = /^(image|video|audio)\//;

/** "relatório final.pdf" → um nome seguro para o cabeçalho de download. */
function safeName(raw: unknown): string {
  const name = String(raw ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .trim()
    .slice(0, 120);
  return name || 'arquivo';
}

/** Dimensão da imagem mandada pelo navegador, usada só para reservar o espaço na tela. */
function dimension(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= 20000 ? Math.round(n) : null;
}

export function registerChatRoutes(app: FastifyInstance, io: IOServer) {
  // <img> e <a download> não conseguem mandar o token de login, então o próprio endereço é o segredo:
  // sem a chave sorteada no envio, nem adivinhando o número se chega ao arquivo.
  app.get<{ Params: { id: string; key: string } }>('/api/attachments/:id/:key', async (request, reply) => {
    const file = db.findAttachmentFile(Number(request.params.id), request.params.key);
    if (!file) return reply.code(404).send({ error: 'Arquivo não encontrado.' });
    // O recado em vídeo é o maior arquivo do Syden, e é aqui que o pedido de pedaço mais importa:
    // arrastar a barra de um vídeo de 40 MB passou a pedir o pedaço, em vez de baixar tudo de novo.
    const disposition = INLINE.test(file.mime) ? 'inline' : 'attachment';
    return entregarArquivo(request, reply, file, {
      'content-disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(file.name ?? 'arquivo')}`,
    });
  });

  app.register(async (authed) => {
    authed.addHook('preHandler', requireUser);

    /**
     * Onde a mensagem vai cair: o canal de texto e, quando vem `threadId`, o tópico dele. Confere de uma vez
     * que a pessoa participa da comunidade e que o tópico é mesmo daquele canal.
     */
    function destination(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply, threadId: unknown) {
      const channel = db.findChannel(Number(request.params.id));
      const podeEscrever = channel && (channel.type === 'text' || channel.type === 'dm') && canUseChannel(request.user, channel);
      if (!channel || !podeEscrever) {
        reply.code(404).send({ error: 'Canal não encontrado.' });
        return null;
      }
      if (threadId === undefined || threadId === null) {
        const soAvisos = soQuemAdministra(channel, request.user.id, null);
        if (soAvisos) {
          reply.code(403).send({ error: soAvisos });
          return null;
        }
        return { channel, threadId: null as number | null };
      }
      const thread = db.threadLocation(Number(threadId));
      if (!thread || thread.channelId !== channel.id) {
        reply.code(404).send({ error: 'Tópico não encontrado.' });
        return null;
      }
      return { channel, threadId: thread.id };
    }

    /** Manda a mensagem pronta para quem tem que receber: a comunidade toda, ou só a conversa privada. */
    function publish(channel: db.Channel, message: db.Message, completaParaQuemRolou?: db.Message) {
      const room = channelRoom(channel);
      if (completaParaQuemRolou) {
        // A rolagem SECRETA: a sala recebe a mensagem sem o resultado, e só as telas de quem rolou recebem a completa.
        io.to(room).except(salaDaPessoa(message.author.id)).emit('message:new', { ...message, communityId: channel.communityId });
        io.to(salaDaPessoa(message.author.id)).emit('message:new', { ...completaParaQuemRolou, communityId: channel.communityId });
      } else {
        publicarMensagem(io, channel, message);
      }
      if (message.threadId !== null) {
        const thread = db.findThread(message.threadId);
        if (thread) io.to(room).emit('thread:updated', { ...thread, communityId: channel.communityId });
      }
      return message;
    }

    /**
     * Recado em vídeo de tela: chega como arquivo cru, não como JSON. Sessenta megabytes viram oitenta
     * em base64, e transformar isso em texto para caber num JSON gastaria memória dos dois lados à toa.
     */
    authed.post<{ Params: { id: string }; Querystring: { segundos?: string; nome?: string } }>(
      '/api/channels/:id/screen-video',
      { bodyLimit: MAX_RECADO_BYTES + MB },
      async (request, reply) => {
        const where = destination(request, reply, null);
        if (!where) return reply;

        const data = request.body as Buffer;
        if (!Buffer.isBuffer(data) || data.length === 0) return reply.code(400).send({ error: 'Vídeo vazio.' });
        if (data.length > MAX_RECADO_BYTES) {
          return reply.code(400).send({ error: `Um recado em vídeo pode ter até ${MAX_RECADO_BYTES / MB} MB.` });
        }
        const mime = sniffAttachmentMime(data);
        if (!mime.startsWith('video/')) return reply.code(400).send({ error: 'Isto não é um vídeo.' });

        const segundos = Math.min(Math.max(Number(request.query.segundos) || 0, 0), MAX_RECADO_SEGUNDOS);
        const vence = new Date(Date.now() + DIAS_DO_RECADO * 24 * 60 * 60 * 1000).toISOString();
        const message = db.createMessage(where.channel.id, request.user.id, '', null);
        message.attachments.push(
          db.addAttachment(message.id, {
            name: safeName(request.query.nome ?? 'Recado em vídeo.webm'),
            mime,
            data,
            width: null,
            height: null,
            expiresAt: vence,
          }),
        );
        void segundos;
        return publish(where.channel, message);
      },
    );

    // ---------- Mensagem de áudio (01/01/2027, pedido dele) ----------
    //
    // Chega como arquivo cru, como o recado em vídeo, mas fica: cinco minutos de voz são uns 2 MB. A duração e a onda vêm de
    // quem gravou (o arquivo do navegador não as traz) e só servem ao desenho. Não passa pelo Shield, que é de imagem.

    authed.post<{ Params: { id: string }; Querystring: { ms?: string; onda?: string; threadId?: string; replyTo?: string } }>(
      '/api/channels/:id/audio',
      { bodyLimit: MAX_AUDIO_BYTES + 1024 },
      async (request, reply) => {
        if (cotaEsgotada(request, reply)) return reply;
        const where = destination(request, reply, request.query.threadId);
        if (!where) return reply;
        const data = request.body as Buffer;
        const ms = Math.round(Number(request.query.ms));
        const onda = String(request.query.onda ?? '');
        if (!Buffer.isBuffer(data) || !(ms >= 300 && ms <= MAX_AUDIO_MS + 2000) || !/^[0-9a-z]{1,64}$/.test(onda)) {
          return reply.code(400).send({ error: 'Áudio inválido.' });
        }
        // o navegador grava voz nos mesmos dois formatos do vídeo; aqui ela é servida como áudio, e a tela só a toca
        const formato = { 'video/webm': ['audio/webm', 'webm'], 'video/mp4': ['audio/mp4', 'm4a'] }[sniffAttachmentMime(data)];
        if (!formato) return reply.code(400).send({ error: 'Áudio inválido.' });
        const barrada = barrarMensagem(where.channel, request.user.id, '');
        if (barrada) return reply.code(400).send({ error: barrada });
        const replyTo = request.query.replyTo === undefined ? null : Number(request.query.replyTo);
        if (replyTo !== null && (!Number.isInteger(replyTo) || !db.podeResponderA(replyTo, where.channel.id, where.threadId, request.user.id))) {
          return reply.code(400).send({ error: 'A mensagem que você está respondendo não existe mais.' });
        }
        const message = db.createMessage(where.channel.id, request.user.id, '', where.threadId, replyTo);
        message.attachments.push(db.anexarAudio(message.id, { name: `audio.${formato[1]}`, mime: formato[0], data, width: null, height: null }, ms, onda));
        if (where.channel.communityId !== null) pontuarMensagem(io, where.channel.communityId, request.user.id);
        return publish(where.channel, message);
      },
    );

    // ---------- Mensagem com arquivos ----------

    authed.post<{
      Params: { id: string };
      Body: { content?: string; threadId?: number; replyTo?: number; files?: { name?: string; data?: string; width?: number; height?: number }[] };
    }>('/api/channels/:id/messages', { bodyLimit: UPLOAD_BODY_LIMIT }, async (request, reply) => {
      if (cotaEsgotada(request, reply)) return reply;
      const where = destination(request, reply, request.body?.threadId);
      if (!where) return reply;

      const content = String(request.body?.content ?? '').trim();
      const files = Array.isArray(request.body?.files) ? request.body.files : [];
      if (files.length === 0) return reply.code(400).send({ error: 'Nenhum arquivo para enviar.' });
      // A moderação automática vale para mensagem com anexo também (ver automod.ts).
      const barrada = barrarMensagem(where.channel, request.user.id, content);
      if (barrada) return reply.code(400).send({ error: barrada });
      if (files.length > MAX_FILES_PER_MESSAGE) {
        return reply.code(400).send({ error: `Dá para mandar até ${MAX_FILES_PER_MESSAGE} arquivos por mensagem.` });
      }
      if (content.length > 2000) return reply.code(400).send({ error: 'Mensagem longa demais.' });
      const replyTo = request.body?.replyTo === undefined || request.body.replyTo === null ? null : Number(request.body.replyTo);
      if (replyTo !== null && (!Number.isInteger(replyTo) || !db.podeResponderA(replyTo, where.channel.id, where.threadId, request.user.id))) {
        return reply.code(400).send({ error: 'A mensagem que você está respondendo não existe mais.' });
      }

      // Decodifica tudo antes de gravar: se um arquivo não presta, nada é criado pela metade.
      const prepared: db.NewAttachment[] = [];
      for (const file of files) {
        const data = decodeDataUrl(file?.data, MAX_ATTACHMENT_BYTES);
        if (typeof data === 'string') return reply.code(400).send({ error: data });
        const mime = sniffAttachmentMime(data);

        // O anexo do chat passa pela MESMA conferência do avatar e do emoji. Áudio, documento e vídeo
        // seguem direto: a base do Shield é de imagem.
        if (mime.startsWith('image/')) {
          const { conferir, anotarBloqueio } = await import('./shield.js');
          const veredito = await conferir(data, mime);
          if (veredito.veredito === 'bloqueado') {
            anotarBloqueio(veredito, 'anexo', request.user.id);
            return reply.code(400).send({ error: 'Esta imagem não foi aceita.' });
          }
          if (veredito.veredito === 'indisponivel') {
            db.porNaFilaDoShield(veredito.sha256, 'anexo', request.user.id);
          }
        }

        prepared.push({
          name: safeName(file?.name),
          mime,
          data,
          width: dimension(file?.width),
          height: dimension(file?.height),
        });
      }

      const message = db.createMessage(where.channel.id, request.user.id, content, where.threadId, replyTo);
      for (const file of prepared) message.attachments.push(db.addAttachment(message.id, file));
      // Os níveis (desligados, não faz nada): uma mensagem por minuto rende pontos. Ver niveis.ts.
      if (where.channel.communityId !== null) pontuarMensagem(io, where.channel.communityId, request.user.id);
      return publish(where.channel, message);
    });

    // ---------- Figurinha (04/11/2026, ver figurinhas-routes.ts) ----------
    //
    // Uma mensagem sem texto com um anexo marcado, apontando para o arquivo da coleção de quem manda. Não passa pelo Shield
    // de novo (passou ao entrar na coleção) nem pela cota (não ocupa disco: é o mesmo arquivo).

    authed.post<{ Params: { id: string }; Body: { figurinhaId?: number; threadId?: number; replyTo?: number } }>(
      '/api/channels/:id/figurinha',
      async (request, reply) => {
        const where = destination(request, reply, request.body?.threadId);
        if (!where) return reply;
        const figurinhaId = Number(request.body?.figurinhaId);
        if (!db.listarFigurinhas(request.user.id).some((f) => f.id === figurinhaId)) return reply.code(404).send({ error: 'Figurinha não encontrada.' });
        // a moderação automática (o modo lento, sobretudo) vale para a figurinha como para qualquer mensagem
        const barrada = barrarMensagem(where.channel, request.user.id, '');
        if (barrada) return reply.code(400).send({ error: barrada });
        const replyTo = request.body?.replyTo === undefined || request.body.replyTo === null ? null : Number(request.body.replyTo);
        if (replyTo !== null && (!Number.isInteger(replyTo) || !db.podeResponderA(replyTo, where.channel.id, where.threadId, request.user.id))) {
          return reply.code(400).send({ error: 'A mensagem que você está respondendo não existe mais.' });
        }
        const message = db.createMessage(where.channel.id, request.user.id, '', where.threadId, replyTo);
        const anexo = db.anexarFigurinha(message.id, request.user.id, figurinhaId);
        if (anexo) message.attachments.push(anexo);
        if (where.channel.communityId !== null) pontuarMensagem(io, where.channel.communityId, request.user.id);
        return publish(where.channel, message);
      },
    );

    // ---------- Dados, moedas e sorteios (27/11/2026; o porquê no CLAUDE.md, "O bot de dados") ----------
    //
    // Quem sorteia é o servidor, e o resultado guarda a conta inteira; o site só encena. A mensagem leva o resumo no texto
    // (para a prévia, a busca e telas antigas). A rolagem SECRETA vai à sala sem o resultado: só quem rolou o recebe, até revelar.

    /** No máximo 20 sorteios por minuto por pessoa: dado não é jeito de encher o canal. */
    const sorteiosRecentes = new Map<number, number[]>();
    const sorteioDemais = (userId: number) => {
      const agora = Date.now();
      const lista = (sorteiosRecentes.get(userId) ?? []).filter((t) => agora - t < 60_000);
      lista.push(agora);
      sorteiosRecentes.set(userId, lista);
      return lista.length > 20;
    };

    type PedidoDeDado = {
      tipo?: string;
      expressao?: string;
      min?: number;
      max?: number;
      opcoes?: string[];
      nomes?: string[];
      quantos?: number;
      entradas?: { nome?: string; mod?: number }[];
      secreta?: boolean;
      rotulo?: string;
      threadId?: number;
    };

    authed.post<{ Params: { id: string }; Body: PedidoDeDado }>('/api/channels/:id/dados', async (request, reply) => {
      const where = destination(request, reply, request.body?.threadId);
      if (!where) return reply;
      const corpo = request.body ?? {};

      let dado: dadosDoChat.Dado;
      try {
        switch (corpo.tipo ?? 'dados') {
          case 'dados':
            dado = dadosDoChat.rolar(String(corpo.expressao ?? ''));
            break;
          case 'moeda':
            dado = dadosDoChat.moeda();
            break;
          case 'numero':
            dado = dadosDoChat.numero(corpo.min, corpo.max);
            break;
          case 'escolha':
            dado = dadosDoChat.escolher(corpo.opcoes);
            break;
          case 'ordem':
            dado = dadosDoChat.embaralhar(corpo.opcoes);
            break;
          case 'times':
            dado = dadosDoChat.dividirEmTimes(corpo.nomes, corpo.quantos);
            break;
          case 'iniciativa':
            dado = dadosDoChat.iniciativa(corpo.entradas);
            break;
          default:
            return reply.code(400).send({ error: 'Não conheço esse tipo de sorteio.' });
        }
      } catch (erro) {
        if (erro instanceof dadosDoChat.ErroDeDados) return reply.code(400).send({ error: erro.message });
        throw erro;
      }

      const rotulo = String(corpo.rotulo ?? '').trim().slice(0, dadosDoChat.LIMITES.rotulo) || null;
      // a moderação da comunidade vale para tudo o que a pessoa escreveu e os outros vão ler (o modo lento, as palavras, os links)
      const barrada = barrarMensagem(where.channel, request.user.id, dadosDoChat.textosDoPedido({ ...corpo, rotulo }));
      if (barrada) return reply.code(400).send({ error: barrada });
      if (sorteioDemais(request.user.id)) return reply.code(429).send({ error: 'Calma: são no máximo 20 sorteios por minuto.' });

      const secreta = corpo.secreta === true;
      const message = db.createMessage(where.channel.id, request.user.id, db.textoDoDado(dado, secreta, rotulo), where.threadId);
      db.criarDado(message.id, dado, secreta, rotulo);
      // à sala vai a versão de quem não pode ver a secreta; a quem rolou, a completa
      const completa = { ...message, dado: db.dadoDaMensagem(message.id, request.user.id, request.user.id) };
      message.dado = db.dadoDaMensagem(message.id, request.user.id, -1);
      publish(where.channel, message, secreta ? completa : undefined);
      return completa;
    });

    /** Revela a rolagem secreta: o resultado vai à sala e o texto da mensagem passa a dizê-lo. Só quem rolou. */
    authed.post<{ Params: { id: string } }>('/api/messages/:id/dado/revelar', async (request, reply) => {
      const message = db.findMessage(Number(request.params.id));
      const channel = message && db.findChannel(message.channelId);
      if (!message || !channel || !canUseChannel(request.user, channel) || !db.mensagemVisivelPara(message.id, request.user.id)) {
        return reply.code(404).send({ error: 'Mensagem não encontrada.' });
      }
      if (message.userId !== request.user.id) return reply.code(403).send({ error: 'Só quem rolou pode revelar.' });
      const content = db.revelarDado(message.id);
      if (content === null) return reply.code(400).send({ error: 'Esta rolagem não está escondida.' });
      const dado = db.dadoDaMensagem(message.id, message.userId, -1);
      io.to(channelRoom(channel)).emit('dado:revelado', { id: message.id, channelId: message.channelId, threadId: message.threadId, content, dado });
      return { content, dado };
    });

    // As rolagens que a pessoa guardou com nome, só dela.
    authed.get('/api/me/dados-atalhos', async (request) => ({ atalhos: db.atalhosDeDados(request.user.id) }));

    authed.post<{ Body: { nome?: string; expressao?: string } }>('/api/me/dados-atalhos', async (request, reply) => {
      const nome = String(request.body?.nome ?? '').trim().slice(0, 40);
      if (!nome) return reply.code(400).send({ error: 'Dê um nome ao atalho.' });
      try {
        const rolagem = dadosDoChat.lerExpressao(String(request.body?.expressao ?? ''));
        const expressao = String(request.body?.expressao ?? '').trim().toLowerCase().slice(0, dadosDoChat.LIMITES.expressao);
        void rolagem;
        const criado = db.criarAtalhoDeDados(request.user.id, nome, expressao);
        if (!criado) return reply.code(400).send({ error: `Você pode guardar até ${db.MAXIMO_DE_ATALHOS_DE_DADOS} atalhos.` });
        return criado;
      } catch (erro) {
        if (erro instanceof dadosDoChat.ErroDeDados) return reply.code(400).send({ error: erro.message });
        throw erro;
      }
    });

    authed.delete<{ Params: { id: string } }>('/api/me/dados-atalhos/:id', async (request, reply) => {
      if (!db.apagarAtalhoDeDados(request.user.id, Number(request.params.id))) return reply.code(404).send({ error: 'Atalho não encontrado.' });
      return { ok: true };
    });

    // ---------- Editar (23/11/2026; o porquê no fim de db.ts) ----------
    //
    // Só quem escreveu, e só o texto. Mensagem com enquete ou figurinha não se edita (não tem texto que seja dela); com
    // anexo, o texto pode ficar vazio. As telas abertas recebem só o texto novo e a hora, e trocam na mensagem que já têm.

    authed.patch<{ Params: { id: string }; Body: { content?: string } }>('/api/messages/:id', async (request, reply) => {
      const message = db.findMessage(Number(request.params.id));
      const channel = message && db.findChannel(message.channelId);
      if (!message || !channel || !canUseChannel(request.user, channel)) {
        return reply.code(404).send({ error: 'Mensagem não encontrada.' });
      }
      if (message.userId !== request.user.id) return reply.code(403).send({ error: 'Só quem escreveu a mensagem pode editá-la.' });
      const tem = db.oQueAMensagemTem(message.id);
      if (!tem || tem.enquetes > 0 || tem.figurinhas > 0 || tem.dados > 0) return reply.code(400).send({ error: 'Esta mensagem não tem texto para editar.' });
      const content = String(request.body?.content ?? '').trim();
      if (content.length > 2000) return reply.code(400).send({ error: 'Mensagem longa demais.' });
      if (!content && tem.anexos === 0) return reply.code(400).send({ error: 'A mensagem não pode ficar vazia. Para tirá-la, apague.' });
      if (content === (db.findMessageContent(message.id) ?? '')) return { ok: true, editadaEm: null };
      const barrada = barrarEdicao(channel, request.user.id, content);
      if (barrada) return reply.code(400).send({ error: barrada });
      const editadaEm = db.editarMensagem(message.id, content);
      io.to(channelRoom(channel)).emit('message:updated', {
        id: message.id,
        channelId: message.channelId,
        threadId: message.threadId,
        content,
        editadaEm,
      });
      return { ok: true, editadaEm };
    });

    // O histórico da mensagem editada: quem vê a mensagem vê o que ela dizia antes (o "(editada)" abre).
    authed.get<{ Params: { id: string } }>('/api/messages/:id/versoes', async (request, reply) => {
      const message = db.findMessage(Number(request.params.id));
      const channel = message && db.findChannel(message.channelId);
      const versoes = message && channel && canUseChannel(request.user, channel) ? db.versoesDaMensagem(message.id, request.user.id) : undefined;
      if (!versoes) return reply.code(404).send({ error: 'Mensagem não encontrada.' });
      return { versoes };
    });

    // A cortiça do quarto: os últimos avisos das comunidades da pessoa (ver avisosDaPessoa em db.ts).
    authed.get('/api/me/avisos', async (request) => ({ avisos: db.avisosDaPessoa(request.user.id) }));

    // ---------- Enquetes ----------

    authed.post<{ Params: { id: string }; Body: { question?: string; options?: string[]; multiple?: boolean; threadId?: number } }>(
      '/api/channels/:id/polls',
      async (request, reply) => {
        const where = destination(request, reply, request.body?.threadId);
        if (!where) return reply;

        const question = String(request.body?.question ?? '').trim();
        if (question.length < 1 || question.length > 300) {
          return reply.code(400).send({ error: 'A pergunta deve ter de 1 a 300 caracteres.' });
        }
        const options = (Array.isArray(request.body?.options) ? request.body.options : [])
          .map((option) => String(option ?? '').trim().slice(0, 100))
          .filter((option) => option.length > 0);
        if (options.length < 2) return reply.code(400).send({ error: 'A enquete precisa de pelo menos duas opções.' });
        if (options.length > MAX_POLL_OPTIONS) {
          return reply.code(400).send({ error: `A enquete pode ter até ${MAX_POLL_OPTIONS} opções.` });
        }

        const message = db.createMessage(where.channel.id, request.user.id, '', where.threadId);
        const pollId = db.createPoll(message.id, question, options, request.body?.multiple === true);
        message.poll = db.pollState(pollId, request.user.id)!;
        return publish(where.channel, message);
      },
    );

    /** O canal de uma mensagem/enquete/tópico, já conferindo que a pessoa pode mexer ali. */
    function channelFor(channelId: number, user: db.User): db.Channel | null {
      const channel = db.findChannel(channelId);
      return channel && canUseChannel(user, channel) ? channel : null;
    }

    /**
     * Em conversa privada não existe administrador: vale só quem criou a coisa.
     *
     * Quem cuida do Syden também alcança aqui — é obrigação de quem opera o serviço poder tirar do ar
     * conteúdo ilegal sem esperar o dono da comunidade acordar —, mas por um caminho separado e registrado
     * na auditoria, e não por ser confundido com administrador daquela comunidade.
     */
    // Quem administra, ou quem tem um cargo marcado "Pode moderar a conversa" (ver A SEGUNDA EXCEÇÃO em db.ts).
    const managesChannel = (channel: db.Channel, user: db.User) => channel.communityId !== null && db.podeModerar(channel.communityId, user.id);

    const podeModerarMensagem = (channel: db.Channel, user: db.User, oQue: string) =>
      managesChannel(channel, user) ||
      poderDeOperador(user, 'moderacao.mensagem', { target: oQue, communityId: channel.communityId, detail: `canal ${channel.name}` });

    /** Votar de novo na mesma opção tira o voto, como no Discord. */
    authed.post<{ Params: { id: string }; Body: { optionId?: number } }>('/api/polls/:id/vote', async (request, reply) => {
      const poll = db.findPoll(Number(request.params.id));
      const channel = poll && channelFor(poll.channelId, request.user);
      if (!poll || !channel || !db.mensagemVisivelPara(poll.messageId, request.user.id)) return reply.code(404).send({ error: 'Enquete não encontrada.' });
      if (poll.closed) return reply.code(400).send({ error: 'Esta enquete já foi encerrada.' });
      const optionId = Number(request.body?.optionId);
      if (!db.optionBelongsToPoll(poll.id, optionId)) return reply.code(400).send({ error: 'Opção inválida.' });

      db.votePoll(poll.id, optionId, request.user.id, poll.multiple);
      const state = db.pollState(poll.id, request.user.id)!;
      // Para os outros vai só a contagem: quem votou no quê é de cada um.
      io.to(channelRoom(channel)).emit('poll:tally', {
        pollId: poll.id,
        channelId: poll.channelId,
        closed: state.closed,
        voters: state.voters,
        options: state.options.map(({ id, votes }) => ({ id, votes })),
      });
      return state;
    });

    authed.post<{ Params: { id: string } }>('/api/polls/:id/close', async (request, reply) => {
      const poll = db.findPoll(Number(request.params.id));
      const channel = poll && channelFor(poll.channelId, request.user);
      if (!poll || !channel || !db.mensagemVisivelPara(poll.messageId, request.user.id)) return reply.code(404).send({ error: 'Enquete não encontrada.' });
      if (poll.createdBy !== request.user.id && !podeModerarMensagem(channel, request.user, 'enquete ' + poll.id)) {
        return reply.code(403).send({ error: 'Só quem criou a enquete ou quem administra a comunidade pode encerrá-la.' });
      }
      db.closePoll(poll.id);
      const state = db.pollState(poll.id, request.user.id)!;
      io.to(channelRoom(channel)).emit('poll:tally', {
        pollId: poll.id,
        channelId: poll.channelId,
        closed: true,
        voters: state.voters,
        options: state.options.map(({ id, votes }) => ({ id, votes })),
      });
      return state;
    });

    // ---------- Tópicos ----------

    authed.post<{ Params: { id: string }; Body: { title?: string } }>('/api/messages/:id/thread', async (request, reply) => {
      const message = db.findMessage(Number(request.params.id));
      const channel = message && channelFor(message.channelId, request.user);
      // Quem apagou a conversa não age sobre o que apagou (nem recebe de volta o título do tópico que já existia).
      if (!message || !channel || !db.mensagemVisivelPara(message.id, request.user.id)) return reply.code(404).send({ error: 'Mensagem não encontrada.' });
      if (message.threadId !== null) return reply.code(400).send({ error: 'Não dá para abrir um tópico dentro de outro.' });

      const existing = db.findThreadByMessage(message.id);
      if (existing) return existing; // outra pessoa criou primeiro: abre o que já existe

      const title = String(request.body?.title ?? '').trim().slice(0, 100);
      if (title.length < 1) return reply.code(400).send({ error: 'Dê um nome ao tópico.' });
      const thread = db.createThread(message.channelId, message.id, title, request.user.id);
      io.to(channelRoom(channel)).emit('thread:created', { ...thread, communityId: channel.communityId });
      return thread;
    });

    authed.get<{ Params: { id: string }; Querystring: { before?: string } }>('/api/threads/:id/messages', async (request, reply) => {
      const location = db.threadLocation(Number(request.params.id));
      if (!location || !channelFor(location.channelId, request.user)) {
        return reply.code(404).send({ error: 'Tópico não encontrado.' });
      }
      const before = request.query.before ? Number(request.query.before) : undefined;
      return db.listThreadMessages(location.id, before, request.user.id);
    });

    authed.delete<{ Params: { id: string } }>('/api/threads/:id', async (request, reply) => {
      const location = db.threadLocation(Number(request.params.id));
      const channel = location && channelFor(location.channelId, request.user);
      if (!location || !channel) return reply.code(404).send({ error: 'Tópico não encontrado.' });
      if (location.createdBy !== request.user.id && !podeModerarMensagem(channel, request.user, 'tópico ' + location.id)) {
        return reply.code(403).send({ error: 'Só quem criou o tópico ou quem administra a comunidade pode apagá-lo.' });
      }
      const thread = db.findThread(location.id);
      db.deleteThread(location.id);
      io.to(channelRoom(channel)).emit('thread:deleted', {
        id: location.id,
        channelId: location.channelId,
        parentMessageId: thread?.parentMessageId ?? null,
      });
      return { ok: true };
    });

    // ---------- Reações ----------

    /**
     * :nome: de um emoji da comunidade, ou um emoji comum curto (👍, ❤️, 🎉…). Em conversa privada não há
     * comunidade, então lá só valem os emojis comuns — o outro lado não teria de onde carregar a imagem.
     */
    function validReaction(raw: unknown, communityId: number | null): string | null {
      const value = String(raw ?? '').trim();
      const customName = /^:([a-z0-9_]{2,32}):$/.exec(value);
      if (customName) {
        return communityId !== null && db.emojiNameTaken(communityId, customName[1]) ? `:${customName[1]}:` : null;
      }
      // Emoji comum: no máximo um punhado de pontos de código (cobre bandeiras, tom de pele, ZWJ).
      return value.length >= 1 && [...value].length <= 8 ? value : null;
    }

    authed.post<{ Params: { id: string }; Body: { emoji?: string } }>('/api/messages/:id/reactions', async (request, reply) => {
      const message = db.findMessage(Number(request.params.id));
      const channel = message && channelFor(message.channelId, request.user);
      if (!message || !channel || !db.mensagemVisivelPara(message.id, request.user.id)) return reply.code(404).send({ error: 'Mensagem não encontrada.' });
      const emoji = validReaction(request.body?.emoji, channel.communityId);
      if (!emoji) return reply.code(400).send({ error: 'Emoji inválido.' });

      const marcou = db.toggleReaction(message.id, emoji, request.user.id);
      io.to(channelRoom(channel)).emit('reaction:updated', {
        messageId: message.id,
        channelId: message.channelId,
        threadId: message.threadId,
        reactions: db.reactionCounts(message.id),
      });
      if (marcou && emoji === db.EMOJI_DO_DESTAQUE) talvezDestacar(io, message.id);
      // Painel de "escolha seus cargos": reagir dá o cargo, tirar a reação tira.
      aplicarCargoPorReacao(io, message.id, emoji, request.user.id, marcou);
      // Só para quem agiu: a lista já com "mine" certo, pronta para substituir o estado local.
      return db.reactionsForMessage(message.id, request.user.id);
    });
  });
}
