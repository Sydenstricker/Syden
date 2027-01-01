import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Server as IOServer, Socket } from 'socket.io';
import * as db from './db.js';
import { blocos } from './minijogo-blocos.js';
import { corrida } from './minijogo-corrida.js';
import { desenho } from './minijogo-desenho.js';
import { briga } from './minijogo-briga.js';
import { masmorra } from './minijogo-masmorra.js';
import { festa } from './minijogo-festa.js';
import { golfe } from './minijogo-golfe.js';
import { caca } from './minijogo-caca.js';
import { nave } from './minijogo-nave.js';
import { estelar } from './minijogo-estelar.js';
import { balao } from './minijogo-balao.js';
import { jato } from './minijogo-jato.js';
import { barco } from './minijogo-barco.js';
import { chefe } from './minijogo-chefe.js';
import { comando } from './minijogo-comando.js';
import { dueloDeAvioes } from './minijogo-duelo.js';
import { torre } from './minijogo-torre.js';
import type { Contexto, Definicao, Jogo } from './minijogo-motor.js';
import { liberarSala, silenciarNaSala } from './silencio-do-jogo.js';
import { lobisomem } from './minijogo-lobisomem.js';
import { palavra } from './minijogo-palavra.js';
import { plataforma } from './minijogo-plataforma.js';
import { cidades } from './minijogo-cidades.js';
import { damas } from './minijogo-damas.js';
import { partidaDeXadrez } from './minijogo-partida-de-xadrez.js';
import { cozinha } from './minijogo-cozinha.js';
import { skate } from './minijogo-skate.js';
import { futebol } from './minijogo-futebol.js';
import { golfe3d } from './minijogo-golfe3d.js';
import { tocas } from './minijogo-tocas.js';
import { transito } from './minijogo-transito.js';
import { carrinhos } from './minijogo-carrinhos.js';
import { gincana } from './minijogo-gincana.js';
import { ponte } from './minijogo-ponte.js';
import { pinball } from './minijogo-pinball.js';
import { planador } from './minijogo-planador.js';
import { ringue } from './minijogo-ringue.js';
import { domino } from './minijogo-domino.js';
import { naval } from './minijogo-naval.js';
import { truco } from './minijogo-truco.js';
import { lendas } from './minijogo-lendas.js';
import { bichos } from './minijogo-bichos.js';
import { arena } from './minijogo-arena.js';
import { bandeiraDaFicha, catalogo, criarQuiz, TEMAS } from './minijogo-quiz.js';
import { stop } from './minijogo-stop.js';
import { sudoku } from './minijogo-sudoku.js';
import { gomoku, mancala } from './minijogo-tabuleiro.js';
import { tabuleiroDaTurma } from './minijogo-tabuleiro-da-turma.js';
import { criarXadrez } from './minijogo-xadrez.js';
import { PLACAR_MS, tamanho } from './minijogos.js';
import { channelRoom, emitToUser, quemEstaNaSala, salaDeVozDe } from './realtime.js';
import { manages, requireUser } from './routes.js';
import { conferirFliperama } from './presentes.js';

/**
 * As rotas dos mini-games (ver minijogo-motor.ts). Como o palco: as ações vão por HTTP, e a cada mudança a
 * comunidade recebe 'minijogo:mudou' e quem está na sala busca o estado de novo — cada um o SEU estado,
 * porque o que se vê depende de quem pede (as próprias respostas, o próprio tabuleiro).
 *
 * Jogar exige ESTAR NA SALA DE VOZ: o jogo é da turma que está conversando. Ver o estado basta participar
 * da comunidade, para quem entra no meio já cair na rodada certa.
 *
 * O CONVITE (13/10/2026). O painel abria sozinho para a sala inteira, e todo mundo virava jogador: com três pessoas
 * transmitindo outro jogo, o Stop ficava preso esperando o "pronto" delas. Agora quem começa CONVIDA (`convidar`):
 * a partida nasce como convite, cada um da sala responde "Jogar" ou "Agora não", e quem começou dá a largada com
 * quem aceitou. Só eles jogam (ctx.naSala); os outros podem abrir e assistir. Os jogos de mesa começam na hora,
 * porque a mesa já é o convite, e quem senta vira jogador. Sem `convidar` (um site anterior), tudo como antes.
 *
 * A PARTIDA MORA SÓ NA MEMÓRIA. Ela dura minutos e não vale nada depois; reiniciar o servidor acaba com
 * ela, como acaba com a chamada. Sem tabela, sem limpeza.
 */
export const JOGOS: Record<string, Definicao> = {
  tamanho,
  stop,
  sudoku,
  gomoku,
  mancala,
  // a corrida dos problemas guarda o recorde na tabela comum (19/11/2026)
  xadrez: criarXadrez({ recordes: db }),
  lobisomem,
  desenho,
  palavra,
  corrida,
  festa,
  briga,
  // a masmorra da toca (16/11/2026): a turma atravessa as salas juntas, com a rede da Briga
  masmorra,
  blocos,
  plataforma,
  golfe,
  caca,
  nave,
  // a Rota Estelar (16/11/2026): o tiro em trilhos em 3D, com a rede da Esquadrilha
  estelar,
  balao,
  jato,
  barco,
  chefe,
  // o Comando Cenoura (16/11/2026): correr e atirar de lado, com os bichos no servidor
  comando,
  duelo: dueloDeAvioes,
  torre,
  tabuleiro: tabuleiroDaTurma,
  cidades,
  // Os clássicos de mesa (04/11/2026, pedido dele): de regra pública, sem conteúdo para manter.
  domino,
  truco,
  damas,
  naval,
  // a partida de xadrez inteira (05/11/2026), ao lado dos problemas
  'partida-de-xadrez': partidaDeXadrez,
  // a cozinha da toca (05/11/2026): cada um na sua cozinha, os mesmos pedidos para todos
  cozinha,
  // o rolê do coelho (05/11/2026): o skate, só a mecânica
  skate,
  // o futebol dos coelhos (05/11/2026): a bola no servidor, os times completados com robôs
  futebol,
  // o minigolfe em 3D (05/11/2026): ao lado do da toca, para a turma dizer qual prefere
  golfe3d,
  // Tocas e Torres (05/11/2026): estratégia em tempo real contra o computador, só no Solo por enquanto
  tocas,
  // o trânsito da toca (06/11/2026): liberar os carros do cruzamento sem batida, um minuto
  transito,
  // os carrinhos da toca (06/11/2026): a pista de brinquedo com faixas, só o acelerador
  carrinhos,
  // a gincana da toca (06/11/2026): a corrida de obstáculos em 3D até a bandeira
  gincana,
  // a ponte da toca (06/11/2026): 30 s para montar a ponte, e ganha a mais barata que leva o tráfego até o outro lado
  ponte,
  // o planador da toca (16/11/2026): desafios de voo com pouso no alvo, cada um na própria tela
  planador,
  // Lendas da Toca (16/11/2026): o RPG de turnos, cada um com um herói da turma e os robôs completando os quatro
  lendas,
  // Bichos da Toca (16/11/2026): a aventura de juntar bichos no Solo, e a luta por turnos entre duas pessoas na sala
  bichos,
  // a Arena dos coelhos (17/11/2026): o modo de luta em tempo real dos Bichos da Toca, com a rede da Briga e do Comando
  arena,
  // o ringue da toca (16/11/2026): boxe de reflexo contra o circuito de três adversários do computador, refeito no servidor
  ringue,
  // o pinball da horta (16/11/2026): a mesa de 16 bits, refeita no servidor pelos comandos de cada passo
  pinball,
  // Os quizzes de adivinhar (minijogo-quiz.ts): um jogo por tema, todos no mesmo motor.
  ...Object.fromEntries(Object.entries(TEMAS).map(([id, tema]) => [id, criarQuiz(tema)])),
};

/**
 * OS JOGOS QUE SE JOGAM SOZINHO (pedido dele, 24/10/2026: "na aba solo joga sozinho, na coletiva manda convite"). Os
 * mesmos seis aparecem nas duas abas da estante; no Solo, a partida é da PESSOA, e não da sala: começa sem convite, não
 * ocupa a sala (a turma continua podendo começar o jogo dela), não pede chamada (dá para jogar pelo computador do
 * quarto) e não conta nas conquistas da turma, que medem gente junta.
 */
// (os jogos da turma com adversários do computador, pedido dele de 05/11/2026: Cidades à venda, os de mesa, Dominó, Truco e o
// Tabuleiro da turma; os robôs vêm de minijogo-robos.ts)
export const JOGOS_SOLO = new Set([
  'tamanho', 'xadrez', 'sudoku', 'festa', 'briga', 'masmorra', 'blocos', 'golfe', 'caca', 'nave', 'estelar', 'balao', 'jato', 'barco', 'chefe', 'comando', 'duelo', 'torre',
  'cidades', 'gomoku', 'mancala', 'damas', 'naval', 'domino', 'truco', 'tabuleiro', 'partida-de-xadrez', 'cozinha', 'skate', 'futebol', 'golfe3d', 'tocas', 'transito', 'carrinhos', 'ponte', 'gincana', 'planador',
  'lendas',
  'bichos',
  'arena',
  'ringue',
  'pinball',
  // a Palavra secreta no Solo (19/11/2026): uma palavra de cada vez, com a sequência de vitórias da sessão
  'palavra',
  ...Object.keys(TEMAS),
]);

/**
 * OS JOGOS QUE SAÍRAM DA ESTANTE (20/11/2026, decisão dele: "o minigolfe que fica é o 3D"). A máquina continua registrada em
 * JOGOS (o código e os testes dela ficam, e o nome segue nos troféus, recordes e partidas antigas), mas partida NOVA não
 * começa, nem na sala nem no Solo: um site antigo que ainda mostre o jogo recebe o erro, e não uma partida.
 */
// O Lobisomem saiu em 30/11/2026 (decisão dele: "nunca foi jogado e achei complicado").
export const JOGOS_APOSENTADOS = new Set(['golfe', 'lobisomem']);
const SAIU_DA_ESTANTE = 'Este jogo saiu da estante.';

interface Partida {
  channelId: number;
  /** A comunidade da sala; 0 na chamada PRIVADA (30/11/2026, pedido de quem usa) e na partida solo. */
  communityId: number;
  /** A sala é a chamada de uma conversa privada: o aviso vai a quem está na conversa, e não a uma comunidade. */
  privada?: boolean;
  /** A partida solo: de quem a começou (`criadaPor`), sem sala; channelId e communityId valem 0. */
  solo: boolean;
  jogo: string;
  criadaPor: number;
  terminada: boolean;
  /** Quando o relógio da partida dispara (hora do servidor). */
  ate: number;
  relogio: ReturnType<typeof setTimeout> | null;
  instancia: Jogo | null;
  /** A linha da partida na estatística do painel de uso (ver db.registrarPartida). */
  registro: number | null;
  /** Quem joga. null = a sala inteira (a partida começada por um site anterior ao convite). */
  jogadores: Set<number> | null;
  /** Quem respondeu "Agora não": o convite não volta para essa pessoa nesta partida. */
  recusaram: Set<number>;
  /** Enquanto é convite: o que veio no pedido de começar, guardado para a largada. */
  convite: { corpo: Record<string, unknown> } | null;
}

/** Quanto o convite espera a largada antes de se desfazer sozinho. */
export const CONVITE_MS = 3 * 60_000;

const partidas = new Map<number, Partida>();
/** As partidas solo, por pessoa. */
const solos = new Map<number, Partida>();

/** Para os testes: as partidas de agora. */
export const _partidas = partidas;
export const _solos = solos;

export function registerMinijogosRoutes(app: FastifyInstance, io: IOServer) {
  /** O nome como a turma vê: o apelido da comunidade, o nome de exibição, ou o nome da conta. */
  const nomeNa = (p: Partida, userId: number) => {
    const conta = db.findUserById(userId);
    return db.nomesNaComunidade(p.communityId, [userId]).get(userId) ?? conta?.nomeDeExibicao ?? conta?.username ?? '?';
  };
  /** Quem joga e está na sala agora (com o convite, só quem aceitou). */
  const presentes = (p: Partida) => {
    if (p.solo) return [p.criadaPor];
    const naSala = quemEstaNaSala(p.channelId);
    return p.jogadores ? naSala.filter((id) => p.jogadores!.has(id)) : naSala;
  };
  const avisar = (p: Partida) =>
    p.solo
      ? emitToUser(io, p.criadaPor, 'minijogo-solo:mudou', {})
      : io
          .to(channelRoom({ id: p.channelId, communityId: p.privada ? null : p.communityId }))
          .emit('minijogo:mudou', { channelId: p.channelId });

  /**
   * O ERRO DE UM JOGO ACABA SÓ AQUELA PARTIDA (auditoria de 12/11/2026). O relógio, a conferência e o socket chamam o
   * código do jogo FORA de uma requisição: um erro ali não vira 500, vira exceção solta, e o processo inteiro cai,
   * levando todas as salas e chamadas. Aqui ele vai para o log, e a partida que errou é encerrada (o estado dela já não
   * é confiável).
   */
  function isolado<T>(p: Partida, onde: string, fazer: () => T): T | undefined {
    try {
      return fazer();
    } catch (erro) {
      app.log.error({ err: erro, jogo: p.jogo, onde }, 'minijogo: erro dentro do jogo, partida encerrada');
      try {
        encerrar(p);
      } catch {
        // encerrar chama o parar do próprio jogo, que pode ser o que quebrou: a partida sai da memória mesmo assim
        if (p.solo) solos.delete(p.criadaPor);
        else partidas.delete(p.channelId);
        if (!p.solo) liberarSala(p.channelId, p);
      }
      return undefined;
    }
  }

  function agendar(p: Partida, ms: number, depois: () => void) {
    if (p.relogio) clearTimeout(p.relogio);
    p.ate = Date.now() + ms;
    p.relogio = setTimeout(() => {
      // Os jogadores saíram da sala: a partida acaba junto, sem esperar ninguém.
      if (presentes(p).length === 0) return isolado(p, 'relógio', () => encerrar(p));
      isolado(p, 'relógio', depois);
    }, ms);
    p.relogio.unref?.();
  }

  function encerrar(p: Partida) {
    if (p.relogio) clearTimeout(p.relogio);
    p.instancia?.parar?.();
    // o microfone que o jogo desligou (o Lobisomem) volta a todos, aconteça o que acontecer com a partida
    if (!p.solo) liberarSala(p.channelId, p);
    // Encerrada antes do placar final (se já tinha terminado, a linha já está fechada e nada muda).
    if (p.registro !== null) db.fecharPartida(p.registro, false);
    if (p.solo) {
      if (solos.get(p.criadaPor) === p) solos.delete(p.criadaPor);
    } else if (partidas.get(p.channelId) === p) partidas.delete(p.channelId);
    avisar(p);
    if (!p.solo && p.registro !== null) entregarDoFliperama(p.registro);
  }

  /**
   * As insígnias do fliperama (presentes.ts) chegam quando a partida da sala SAI DA TELA, depois do placar: a tela de
   * destaque não cobre o resultado nem o meio do jogo. A partida conta desde a largada (a regra das conquistas), então a
   * que foi encerrada no meio também conta. `darItem` recusa repetido: rodar de novo não entrega duas vezes.
   */
  function entregarDoFliperama(registro: number) {
    try {
      for (const userId of db.jogadoresDaPartida(registro)) {
        const novos = conferirFliperama(userId);
        if (novos.length > 0) emitToUser(io, userId, 'itens:novos', { codigos: novos });
      }
    } catch (erro) {
      app.log.error({ err: erro }, 'minijogo: falha ao conferir as insígnias do fliperama');
    }
  }

  const pessoas = (p: Partida, ids: Iterable<number>) => [...ids].map((userId) => ({ userId, username: nomeNa(p, userId) }));
  const estado = (p: Partida, quem: number) => ({
    jogo: p.jogo,
    criadaPor: p.criadaPor,
    solo: p.solo,
    terminada: p.terminada,
    restanteMs: Math.max(0, p.ate - Date.now()),
    // O convite: quem vai jogar, quem disse "agora não", e o mínimo para dar a largada.
    // ("presentes": dos que aceitaram, quantos estão na sala agora: é o que a largada conta)
    convite: p.convite ? { minimo: JOGOS[p.jogo].minimo ?? 1, presentes: presentes(p).length } : null,
    jogadores: p.jogadores ? pessoas(p, p.jogadores) : null,
    recusaram: pessoas(p, p.recusaram),
    souJogador: p.jogadores ? p.jogadores.has(quem) : true,
    recusei: p.recusaram.has(quem),
    ...p.instancia?.publico(quem),
  });

  /** Dá a largada: o jogo começa com quem aceitou e está na sala. Devolve o erro, ou null. */
  function largar(p: Partida, corpo: Record<string, unknown>): string | null {
    const ctx: Contexto = {
      agendar: (ms, depois) => agendar(p, ms, depois),
      avisar: () => avisar(p),
      terminar: (completa = true) => {
        p.terminada = true;
        if (p.registro !== null) db.fecharPartida(p.registro, completa);
        agendar(p, PLACAR_MS, () => encerrar(p));
        avisar(p);
      },
      naSala: () => presentes(p),
      nome: (userId) => nomeNa(p, userId),
      comunidade: p.communityId,
      solo: p.solo,
      difundir: (dados) => {
        if (p.solo) return emitToUser(io, p.criadaPor, 'minijogo-solo:tempo-real', { dados });
        for (const id of quemEstaNaSala(p.channelId)) emitToUser(io, id, 'minijogo:tempo-real', { channelId: p.channelId, dados });
      },
      difundirPorPessoa: (fazer) => {
        if (p.solo) return emitToUser(io, p.criadaPor, 'minijogo-solo:tempo-real', { dados: fazer(p.criadaPor) });
        for (const id of quemEstaNaSala(p.channelId)) emitToUser(io, id, 'minijogo:tempo-real', { channelId: p.channelId, dados: fazer(id) });
      },
      // só na sala (no Solo não há com quem falar), e só a partida que ainda é a da sala silencia alguém
      silenciar: (motivos) => {
        if (p.solo) return;
        if (motivos.size === 0) liberarSala(p.channelId, p);
        else if (partidas.get(p.channelId) === p && !p.terminada) silenciarNaSala(p.channelId, motivos, p);
      },
    };
    // O relógio do convite sai antes: um jogo que não marca relógio ao começar herdaria o fim do convite.
    if (p.relogio) clearTimeout(p.relogio);
    p.relogio = null;
    p.ate = 0;
    let naSala = presentes(p);
    // Passando do máximo do jogo, jogam os primeiros que aceitaram (o Set guarda a ordem do aceite), e o resto assiste.
    const maximo = JOGOS[p.jogo].maximo;
    const cortou = !!maximo && naSala.length > maximo;
    if (cortou) {
      const aceite = p.jogadores ? [...p.jogadores] : naSala;
      naSala = aceite.filter((id) => naSala.includes(id)).slice(0, maximo);
    }
    const instancia = JOGOS[p.jogo].comecar(ctx, { naSala, criadaPor: p.criadaPor, corpo });
    if (typeof instancia === 'string') {
      if (p.relogio) clearTimeout(p.relogio);
      // A largada recusada (revisão de 16/10/2026): o convite segue de pé, e com o relógio dele de volta. Sem isso ele
      // ficava sem prazo, e a sala inteira presa em "já tem uma partida acontecendo".
      if (p.convite) agendar(p, CONVITE_MS, () => encerrar(p));
      return instancia;
    }
    p.instancia = instancia;
    p.convite = null;
    // Quem passou do máximo deixa de ser jogador: assiste, e não conta como quem jogou.
    if (cortou) p.jogadores = new Set(naSala);
    // A partida solo não entra na estatística: ela é da turma (conquistas, painel de uso), e conta gente junta.
    if (!p.solo) p.registro = db.registrarPartida(p.jogo, p.communityId, p.channelId, p.criadaPor, naSala);
    return null;
  }

  // QUEM SAIU DA SALA (revisão de 16/10/2026): a rodada que só esperava essa pessoa segue sem ela, sem esperar o relógio.
  const conferencia = setInterval(() => {
    for (const p of [...partidas.values(), ...solos.values()]) {
      if (p.instancia && !p.terminada && !p.convite) isolado(p, 'conferir', () => p.instancia?.conferir?.());
    }
  }, 4000);
  conferencia.unref?.();
  app.addHook('onClose', async () => clearInterval(conferencia));
  // o servidor fechando: os jogos com relógio próprio (o passo da Briga) desligam o deles
  app.addHook('onClose', async () => {
    for (const p of [...partidas.values(), ...solos.values()]) p.instancia?.parar?.();
  });

  // O que precisa chegar NA HORA (o traço do desenho) vem pelo socket e vai direto a quem está na sala,
  // sem o "mudou, busque de novo" das rotas. O jogo decide o que aceita (ver `tempoReal` no motor).
  io.on('connection', (socket: Socket) => {
    socket.on('minijogo:tempo-real', (dados: { channelId?: unknown; dados?: unknown }) => {
      const userId = (socket.data.user as { id: number } | undefined)?.id;
      const channelId = Number(dados?.channelId);
      const p = partidas.get(channelId);
      if (!userId || !p?.instancia?.tempoReal || p.terminada || salaDeVozDe(userId)?.channelId !== channelId) return;
      const instancia = p.instancia;
      const repassar = isolado(p, 'tempo real', () => instancia.tempoReal!(userId, dados.dados));
      if (repassar === null || repassar === undefined) return;
      for (const id of quemEstaNaSala(channelId)) {
        if (id !== userId) emitToUser(io, id, 'minijogo:tempo-real', { channelId, dados: repassar });
      }
    });
    // O Solo também tem tempo real (a Briga na horta: os inimigos são do servidor mesmo sozinho). Não há a quem repassar:
    // o jogo responde pelo `difundir`.
    socket.on('minijogo-solo:tempo-real', (dados: { dados?: unknown }) => {
      const userId = (socket.data.user as { id: number } | undefined)?.id;
      const p = userId ? solos.get(userId) : undefined;
      if (!userId || !p?.instancia?.tempoReal || p.terminada) return;
      const instancia = p.instancia;
      isolado(p, 'tempo real', () => instancia.tempoReal!(userId, dados?.dados));
    });
  });

  app.register(async (authed) => {
    authed.addHook('preHandler', requireUser);

    /**
     * A sala de voz e se quem pede participa da comunidade; senão a resposta de recusa já vai. A CHAMADA PRIVADA também é
     * sala (30/11/2026, pedido de quem usa: "jogar os joguinhos em call privada"): o canal da conversa, para quem está nela,
     * com a comunidade 0 (as conquistas da turma, que são de uma comunidade, não a contam).
     */
    function sala(id: string, userId: number, reply: FastifyReply) {
      const canal = db.findChannel(Number(id));
      const daComunidade = canal?.type === 'voice' && canal.communityId !== null && !!db.memberRole(canal.communityId, userId);
      const privada = canal?.type === 'dm' && canal.communityId === null && db.isChannelMember(canal.id, userId);
      if (!canal || (!daComunidade && !privada)) {
        void reply.code(404).send({ error: 'Sala de voz não encontrada.' });
        return undefined;
      }
      return { ...canal, communityId: canal.communityId ?? 0, privada };
    }

    const estaNaSala = (userId: number, channelId: number) => salaDeVozDe(userId)?.channelId === channelId;

    // A lista de um quiz para chutar: id e nome no idioma de quem pede. Não diz qual é o secreto, e por isso não pede sala.
    authed.get<{ Params: { tema: string }; Querystring: { idioma?: string; categoria?: string } }>('/api/minijogos/quiz/:tema', async (request, reply) => {
      const tema = TEMAS[request.params.tema];
      if (!tema) return reply.code(404).send({ error: 'Quiz desconhecido.' });
      return { itens: catalogo(tema, String(request.query.idioma ?? 'pt-BR').slice(0, 20), request.query.categoria) };
    });
    // A bandeira da rodada do modo Bandeira, pela ficha que a partida deu (nunca pelo código do país, que é a resposta).
    authed.get<{ Params: { ficha: string } }>('/api/minijogos/quiz-bandeira/:ficha', async (request, reply) => {
      const svg = bandeiraDaFicha(String(request.params.ficha));
      if (!svg) return reply.code(404).send({ error: 'Bandeira não encontrada.' });
      return { svg };
    });

    // Os recordes da Ponte da toca, para a escolha da fase (20/11/2026): o menor custo de cada fase. É da pessoa e só ela o vê.
    authed.get('/api/minijogos/ponte/recordes', async (request) => ({
      recordes: Object.fromEntries(db.pontesDe(request.user.id).map((r) => [r.fase, r.custo])),
    }));

    // Os jogos que a pessoa mais joga, para o computador do quarto. É dela e só ela vê.
    authed.get('/api/me/mais-jogados', async (request) => ({ jogos: db.maisJogadosDe(request.user.id) }));

    // ---- A PARTIDA SOLO (ver JOGOS_SOLO): da pessoa, sem sala. ----
    authed.get('/api/minijogo-solo', async (request) => {
      const p = solos.get(request.user.id);
      return { partida: p ? estado(p, request.user.id) : null };
    });

    authed.post<{ Body: Record<string, unknown> & { jogo?: string } }>('/api/minijogo-solo', async (request, reply) => {
      const jogo = request.body?.jogo ?? '';
      if (JOGOS_APOSENTADOS.has(jogo)) return reply.code(400).send({ error: SAIU_DA_ESTANTE });
      if (!JOGOS_SOLO.has(jogo) || !JOGOS[jogo]) return reply.code(400).send({ error: 'Este jogo não se joga sozinho.' });
      // Começar outra troca a de antes: a partida solo é uma só por pessoa.
      const antes = solos.get(request.user.id);
      if (antes) encerrar(antes);
      const { jogo: _, convidar: __, ...corpo } = request.body ?? {};
      const p: Partida = {
        channelId: 0,
        communityId: 0,
        solo: true,
        jogo,
        criadaPor: request.user.id,
        terminada: false,
        ate: 0,
        relogio: null,
        instancia: null,
        registro: null,
        jogadores: null,
        recusaram: new Set(),
        convite: null,
      };
      const erro = largar(p, corpo);
      if (erro) return reply.code(400).send({ error: erro });
      solos.set(request.user.id, p);
      return { partida: estado(p, request.user.id) };
    });

    authed.post<{ Body: Record<string, unknown> }>('/api/minijogo-solo/acao', async (request, reply) => {
      const p = solos.get(request.user.id);
      if (!p?.instancia || p.terminada) return reply.code(409).send({ error: 'A partida acabou.' });
      const erro = p.instancia.acao(request.user.id, request.body ?? {});
      if (erro) return reply.code(409).send({ error: erro });
      return { partida: estado(p, request.user.id) };
    });

    authed.delete('/api/minijogo-solo', async (request) => {
      const p = solos.get(request.user.id);
      if (p) encerrar(p);
      return { ok: true };
    });

    authed.get<{ Params: { id: string } }>('/api/channels/:id/minijogo', async (request, reply) => {
      const canal = sala(request.params.id, request.user.id, reply);
      if (!canal) return reply;
      const p = partidas.get(canal.id);
      return { partida: p ? estado(p, request.user.id) : null };
    });

    authed.post<{ Params: { id: string }; Body: Record<string, unknown> & { jogo?: string } }>(
      '/api/channels/:id/minijogo',
      async (request, reply) => {
        const canal = sala(request.params.id, request.user.id, reply);
        if (!canal) return reply;
        const definicao = JOGOS[request.body?.jogo ?? ''];
        if (!definicao) return reply.code(400).send({ error: 'Jogo desconhecido.' });
        if (JOGOS_APOSENTADOS.has(request.body?.jogo ?? '')) return reply.code(400).send({ error: SAIU_DA_ESTANTE });
        if (!estaNaSala(request.user.id, canal.id)) return reply.code(403).send({ error: 'Entre na sala de voz para jogar com a turma.' });
        const atual = partidas.get(canal.id);
        // O convite de quem já saiu da sala não segura a sala: um jogo novo o substitui.
        if (atual && !atual.terminada && atual.convite && !estaNaSala(atual.criadaPor, canal.id)) encerrar(atual);
        else if (atual && !atual.terminada) return reply.code(409).send({ error: 'Já tem uma partida acontecendo nesta sala.' });
        if (atual?.relogio) clearTimeout(atual.relogio);
        atual?.instancia?.parar?.();
        if (atual) liberarSala(canal.id, atual);
        // a de antes, terminada, sai sem passar por encerrar: as insígnias dela chegam aqui
        if (atual?.terminada && atual.registro !== null) entregarDoFliperama(atual.registro);

        const convidar = request.body?.convidar === true;
        const { convidar: _, ...corpo } = request.body ?? {};
        const p: Partida = {
          channelId: canal.id,
          communityId: canal.communityId,
          privada: canal.privada,
          solo: false,
          jogo: request.body!.jogo!,
          criadaPor: request.user.id,
          terminada: false,
          ate: 0,
          relogio: null,
          instancia: null,
          registro: null,
          jogadores: convidar ? new Set([request.user.id]) : null,
          recusaram: new Set(),
          convite: convidar && !definicao.mesa ? { corpo } : null,
        };
        if (p.convite) {
          // Só o convite: ninguém joga ainda, e ele se desfaz sozinho se a largada não vier.
          agendar(p, CONVITE_MS, () => encerrar(p));
        } else {
          const erro = largar(p, corpo);
          if (erro) return reply.code(400).send({ error: erro });
        }
        partidas.set(canal.id, p);
        avisar(p);
        return { partida: estado(p, request.user.id) };
      },
    );

    authed.post<{ Params: { id: string }; Body: Record<string, unknown> }>('/api/channels/:id/minijogo/acao', async (request, reply) => {
      const canal = sala(request.params.id, request.user.id, reply);
      if (!canal) return reply;
      const p = partidas.get(canal.id);
      if (p?.convite) return reply.code(409).send({ error: 'A partida ainda não começou.' });
      if (!p?.instancia || p.terminada) return reply.code(409).send({ error: 'A partida acabou.' });
      if (!estaNaSala(request.user.id, canal.id)) return reply.code(403).send({ error: 'Entre na sala de voz para jogar com a turma.' });
      // Quem não aceitou o convite assiste. Na mesa, sentar é o jeito de aceitar, e o jogo decide quem pode.
      const mesa = JOGOS[p.jogo].mesa === true;
      if (p.jogadores && !mesa && !p.jogadores.has(request.user.id)) {
        return reply.code(403).send({ error: 'Você está assistindo esta partida.' });
      }
      const erro = p.instancia.acao(request.user.id, request.body ?? {});
      if (erro) return reply.code(409).send({ error: erro });
      if (mesa && p.jogadores && request.body?.tipo === 'sentar') {
        p.jogadores.add(request.user.id);
        p.recusaram.delete(request.user.id);
      }
      return { partida: estado(p, request.user.id) };
    });

    /**
     * A resposta ao convite: 'jogar' entra, 'sair' desiste antes da largada, 'agora-nao' recusa (e o convite não
     * volta para essa pessoa nesta partida). Quem começou não sai do próprio convite: ele o cancela (DELETE).
     */
    authed.post<{ Params: { id: string }; Body: { resposta?: string } }>('/api/channels/:id/minijogo/convite', async (request, reply) => {
      const canal = sala(request.params.id, request.user.id, reply);
      if (!canal) return reply;
      const p = partidas.get(canal.id);
      if (!p || p.terminada) return reply.code(409).send({ error: 'A partida acabou.' });
      const quem = request.user.id;
      const resposta = request.body?.resposta;
      if (resposta === 'agora-nao') {
        // Recusar vale também depois da largada (e na mesa): o aviso some e não volta.
        if (quem !== p.criadaPor) {
          p.recusaram.add(quem);
          if (p.convite) p.jogadores?.delete(quem);
        }
      } else if (resposta === 'jogar' || resposta === 'sair') {
        if (!p.convite || !p.jogadores) return reply.code(409).send({ error: 'A partida já começou.' });
        if (resposta === 'jogar') {
          if (!estaNaSala(quem, canal.id)) return reply.code(403).send({ error: 'Entre na sala de voz para jogar com a turma.' });
          p.jogadores.add(quem);
          p.recusaram.delete(quem);
        } else if (quem !== p.criadaPor) {
          p.jogadores.delete(quem);
        }
      } else {
        return reply.code(400).send({ error: 'Resposta desconhecida.' });
      }
      avisar(p);
      return { partida: estado(p, quem) };
    });

    /** A largada: quem começou o convite começa a partida com quem aceitou. */
    authed.post<{ Params: { id: string } }>('/api/channels/:id/minijogo/largada', async (request, reply) => {
      const canal = sala(request.params.id, request.user.id, reply);
      if (!canal) return reply;
      const p = partidas.get(canal.id);
      if (!p?.convite) return reply.code(409).send({ error: 'A partida já começou.' });
      if (p.criadaPor !== request.user.id) return reply.code(403).send({ error: 'Só quem começou dá a largada.' });
      if (!estaNaSala(request.user.id, canal.id)) return reply.code(403).send({ error: 'Entre na sala de voz para jogar com a turma.' });
      const minimo = JOGOS[p.jogo].minimo ?? 1;
      if (presentes(p).length < minimo) return reply.code(409).send({ error: 'Ainda falta gente para começar.' });
      const erro = largar(p, p.convite.corpo);
      if (erro) return reply.code(400).send({ error: erro });
      avisar(p);
      return { partida: estado(p, request.user.id) };
    });

    authed.delete<{ Params: { id: string } }>('/api/channels/:id/minijogo', async (request, reply) => {
      const canal = sala(request.params.id, request.user.id, reply);
      if (!canal) return reply;
      const p = partidas.get(canal.id);
      if (!p) return { ok: true };
      // Fecha quem começou, quem administra, ou qualquer um da sala depois do placar final.
      const pode =
        p.criadaPor === request.user.id ||
        (!canal.privada && manages(db.memberRole(canal.communityId, request.user.id))) ||
        (p.terminada && estaNaSala(request.user.id, canal.id)) ||
        // o convite de quem saiu da sala: qualquer um que está nela o desfaz
        (p.convite !== null && !estaNaSala(p.criadaPor, canal.id) && estaNaSala(request.user.id, canal.id));
      if (!pode) return reply.code(403).send({ error: 'Só quem começou a partida pode encerrá-la antes do fim.' });
      encerrar(p);
      return { ok: true };
    });
  });
}
