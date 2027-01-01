import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { Server as IOServer } from 'socket.io';
import { config } from './config.js';
import * as db from './db.js';
import { setupRealtime } from './realtime.js';
import { seedFirstCommunity } from './expressions.js';
import { registerChatRoutes } from './chat-routes.js';
import { registerDirectRoutes } from './direct-routes.js';
import { ondeAnotar } from './email.js';
import { registerEmailRoutes } from './email-routes.js';
import { registerEmojiPackRoutes } from './emoji-pack-routes.js';
import { comecarLimpezaDeRecados } from './expiry.js';
import { registerKaraokeRoutes } from './karaoke-routes.js';
import { registerMediaRoutes } from './media-routes.js';
import { registerModeracaoRoutes } from './moderacao-routes.js';
import { registerProtecaoRoutes } from './protecao-routes.js';
import { registerDireitoAutoralRoutes } from './direito-autoral-routes.js';
import { registerFigurinhasRoutes } from './figurinhas-routes.js';
import { registerPackRoutes } from './pack-routes.js';
import { registerRoutes } from './routes.js';
import { registerSocialRoutes } from './social-routes.js';
import { registerAmigosRoutes } from './amigos-routes.js';
import { registerQuartoRoutes } from './quarto-routes.js';
import { registerTrofeusRoutes } from './trofeus-routes.js';
import { registerCorridaRoutes } from './corrida-routes.js';
import { registerPlataformaRoutes } from './plataforma-routes.js';
import { registerSalaoRoutes } from './salao-routes.js';
import { registerCalendarioRoutes } from './calendario-routes.js';
import { registerBolaoRoutes } from './bolao-routes.js';
import { registerConquistasRoutes } from './conquistas.js';
import { registerAulaRoutes } from './aula-routes.js';
import { registerCargosRoutes } from './cargos-routes.js';
import { registerNiveisRoutes } from './niveis-routes.js';
import { registerAutomodRoutes } from './automod-routes.js';
import { registerAdvertenciasRoutes } from './advertencias-routes.js';
import { registerBanidosRoutes } from './banidos-routes.js';
import { registerRegistroRoutes } from './registro-routes.js';
import { registerConvitesRoutes } from './convites-routes.js';
import { registerModoLanRoutes } from './modo-lan.js';
import { registerFixadasRoutes } from './fixadas-routes.js';
import { registerComandosRoutes } from './comandos-routes.js';
import { registerTicketsRoutes } from './tickets-routes.js';
import { registerCargosAutomaticosRoutes } from './cargos-automaticos-routes.js';
import { registerAgendadasRoutes } from './agendadas-routes.js';
import { registerAniversariosRoutes } from './aniversarios-routes.js';
import { registerIdiomasRoutes } from './idiomas-routes.js';
import { registerMedirEnvioRoutes } from './medir-envio-routes.js';
import { registerModeloDoDiscordRoutes } from './modelo-do-discord.js';
import { registerSorteiosRoutes } from './sorteios-routes.js';
import { registerDestaquesRoutes } from './destaques-routes.js';
import { registerSalasTemporariasRoutes } from './salas-temporarias.js';
import { registerContadoresRoutes } from './contadores-routes.js';
import { registerPausaDosConvites } from './pausa-dos-convites.js';
import { registerPushRoutes } from './push.js';
import { registerMinijogosRoutes } from './minijogos-routes.js';
import { iniciarAgendador } from './agendador.js';
import { iniciarReconferencia } from './reconferencia.js';
import { startTrafficSampling } from './traffic.js';
import { countServerError, startHealthSampling } from './health.js';

/**
 * Monta o servidor inteiro sem ligar nada: nenhuma porta é aberta e nenhuma medição de fundo começa.
 * Está separado de index.ts para que os testes consigam bater nas rotas de verdade (com app.inject)
 * sem precisar de porta livre, de LiveKit no ar nem de esperar o servidor subir.
 */
export async function buildApp({ background = true } = {}): Promise<{ app: FastifyInstance; io: IOServer }> {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' }, trustProxy: true });

  // Recado em vídeo sobe como arquivo cru: dezenas de megabytes viram texto gigante se forem de JSON.
  for (const tipo of ['application/octet-stream', 'video/webm', 'video/mp4']) {
    app.addContentTypeParser(tipo, { parseAs: 'buffer' }, (_request, corpo, pronto) => pronto(null, corpo));
  }
  // O padrão do @fastify/cors libera só GET/HEAD/POST; a API também usa PUT (avatar), PATCH e DELETE.
  await app.register(cors, { origin: config.corsOrigins, methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'] });

  // Erros do próprio servidor (5xx) alimentam o painel de saúde; erros de quem usa (4xx) não são problema nosso.
  app.addHook('onResponse', async (_request, reply) => {
    if (reply.statusCode >= 500) countServerError();
  });

  const io = new IOServer(app.server, { cors: { origin: config.corsOrigins } });
  seedFirstCommunity();
  setupRealtime(io);
  registerRoutes(app, io);
  registerMediaRoutes(app, io);
  registerPackRoutes(app);
  registerEmojiPackRoutes(app, io);
  registerKaraokeRoutes(app, io);
  registerChatRoutes(app, io);
  registerDirectRoutes(app, io);
  registerEmailRoutes(app);
  registerModeracaoRoutes(app, io);
  registerProtecaoRoutes(app, io);
  registerDireitoAutoralRoutes(app, io);
  registerFigurinhasRoutes(app);
  registerSocialRoutes(app);
  registerAmigosRoutes(app, io);
  registerQuartoRoutes(app);
  registerTrofeusRoutes(app, io);
  registerCorridaRoutes(app);
  registerPlataformaRoutes(app);
  registerSalaoRoutes(app, io);
  registerCalendarioRoutes(app, io);
  registerBolaoRoutes(app, io);
  registerConquistasRoutes(app);
  registerAulaRoutes(app, io);
  registerCargosRoutes(app, io);
  registerNiveisRoutes(app, io);
  registerAutomodRoutes(app, io);
  registerAdvertenciasRoutes(app, io);
  registerBanidosRoutes(app, io);
  registerRegistroRoutes(app);
  registerConvitesRoutes(app);
  registerModoLanRoutes(app);
  registerFixadasRoutes(app, io);
  registerComandosRoutes(app);
  registerTicketsRoutes(app, io);
  registerCargosAutomaticosRoutes(app, io);
  registerAgendadasRoutes(app);
  registerAniversariosRoutes(app);
  registerIdiomasRoutes(app);
  registerMedirEnvioRoutes(app);
  registerModeloDoDiscordRoutes(app);
  registerSorteiosRoutes(app, io);
  registerDestaquesRoutes(app);
  registerSalasTemporariasRoutes(app, io);
  registerContadoresRoutes(app, io);
  registerPushRoutes(app);
  registerPausaDosConvites(app);
  registerMinijogosRoutes(app, io);
  // No modo rascunho, o e-mail inteiro (com o link) vai para o registro do servidor.
  ondeAnotar((linha) => app.log.info(linha));

  // As tarefas de fundo (limpeza de recados, medição de tráfego e de saúde) ficam de fora nos testes:
  // elas usam relógio e placa de rede, e deixariam o processo de teste vivo para sempre.
  if (background) {
    comecarLimpezaDeRecados(io, app.log);
    startTrafficSampling();
    startHealthSampling();

    // A CAIXA-PRETA SE ESVAZIA SOZINHA. Retenção de 90 dias que depende de alguém lembrar de limpar
    // não é retenção de 90 dias: é retenção para sempre com uma boa intenção escrita ao lado.
    //
    // Roda na subida e uma vez por dia. Na subida porque o servidor pode ter ficado fora do ar além
    // do prazo, e aí o primeiro dia já passou; de 24 em 24 porque é o grão do prazo.
    const limpar = () => {
      const quantas = db.limparCaixaPreta();
      if (quantas > 0) app.log.info({ quantas }, 'caixa-preta: contas que passaram dos 90 dias foram apagadas');
      // os prazos da proteção (o tempo de uso dos menores, a imagem das denúncias resolvidas): ver limparProtecaoVencida
      const protecao = db.limparProtecaoVencida();
      if (protecao.usos || protecao.imagens) app.log.info(protecao, 'proteção: o que passou do prazo foi apagado');
    };
    limpar();
    setInterval(limpar, 24 * 60 * 60 * 1000).unref();

    // AS CONTAS DE AULA VENCIDAS saem de hora em hora: o link vale no máximo um dia, e a conta não
    // pode ficar além do prazo prometido a quem entrou. Saem pelo caminho normal de exclusão.
    const limparAulas = () => {
      const quantas = db.limparTemporariosVencidos();
      if (quantas > 0) app.log.info({ quantas }, 'aula: contas temporárias vencidas foram apagadas');
    };
    limparAulas();
    setInterval(limparAulas, 60 * 60 * 1000).unref();

    // Mensagens agendadas e lembretes: o relógio de 30 s (ver agendador.ts).
    iniciarAgendador(io);

    // A fila do Shield: o que entrou com ele fora do ar é conferido quando ele volta (ver reconferencia.ts).
    iniciarReconferencia(io, app.log);
  }

  return { app, io };
}
