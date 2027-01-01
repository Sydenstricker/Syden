import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { caminhoDe, guardarArquivo } from './arquivos.js';
import { config } from './config.js';
import { imagemAnimada } from './imagemAnimada.js';
import { nomeDoPilotoRobo } from './corrida-pilotos.js';
import type { ArquivoGuardado } from './entregar.js';
import type { NovoServidor, ServidorDeJogo } from './jogos.js';
import { resumoDoDado, RESUMO_DO_SECRETO, type Dado } from './dados.js';

/** 'dm' são as conversas privadas (direta entre duas pessoas ou grupo), fora de qualquer comunidade. */
export type ChannelType = 'text' | 'voice' | 'dm';

/** Cargo dentro de uma comunidade (o "servidor" do Discord). */
export type Role = 'owner' | 'admin' | 'member';

export interface Community {
  id: number;
  name: string;
  createdBy: number | null;
  /** Muda a cada troca de imagem e entra na URL, para o navegador buscar a nova. null = sem imagem. */
  iconVersion: number | null;
  /** O mesmo, para a CAPA — a faixa larga no alto da lista de canais. null = sem foto. */
  bannerVersion?: number | null;
  /** Como a capa se encaixa: 'preencher' (padrão) ou 'inteira'. Ver o comentário em db.ts. */
  capaEncaixe?: string | null;
  /** Quando preenche, que altura da imagem fica à vista: 0 é o topo, 100 é o pé. */
  capaPosicao?: number | null;
  /** O código da letra do nome ('serifa', 'mono'…). O desenho mora no site. */
  fonte?: string | null;
  /** O código do efeito do nome ('brilho', 'arco-iris'…). O desenho mora no site. */
  efeito?: string | null;
  /**
   * O selo conquistado, ou nulo enquanto não houver. Ver selos.ts.
   *
   * Viaja junto com a comunidade em vez de ter um pedido próprio: quem já desenha o nome passa a
   * poder desenhar o selo sem ir buscar nada, e o selo aparece em muitos lugares.
   */
  seloTexto?: string | null;
  seloIcone?: string | null;
  seloCor?: string | null;
  /** Níveis e ranking ligados nesta comunidade (1) ou não (0). Ver o bloco OS NÍVEIS. */
  niveisLigados?: number;
  /** Os contadores que a comunidade mostra no alto da lista de canais, separados por vírgula (ver contadores-routes.ts). */
  contadores?: string;
}

/** Uma comunidade vista por quem participa dela. */
export interface CommunityForUser extends Community {
  role: Role;
  memberCount: number;
  /** Só vai para quem administra: é o que convida gente nova. Para os outros, null. */
  inviteCode: string | null;
}

export interface User {
  id: number;
  username: string;
  /** O nome que a pessoa escolheu mostrar em todo o Syden; null = o username. Ver setNomeDeExibicao. */
  nomeDeExibicao: string | null;
  /** Administradores moderam o servidor: canais, mensagens, emojis e sons de todos, e membros comuns. */
  isAdmin: boolean;
  /** O dono (o primeiro cadastro) também é administrador e é quem dá e tira o cargo de administrador. */
  isOwner: boolean;
  avatarVersion: number | null;
  /** A foto do avatar é um GIF animado (04/11/2026): o site a mostra parada nas listas e animada ao passar o mouse. */
  avatarAnimado: boolean;
  /** O coelho pronto escolhido (1 a 16, web/public/avatares/), ou null. Exclui a foto: é um OU outro. */
  avatarPronto: number | null;
  /**
   * O COELHO DA PESSOA (10/11/2026): a receita do criador ("SYD1-…", ver coelho-receita.ts): o corpo, as cores e os
   * acessórios. É o coelho dela no quarto, no salão e, quando não há foto nem coelho pronto, o avatar. null = o mascote.
   */
  coelho: string | null;
  /** Nome da cor escolhida para o nome, ou null para a cor padrão do cargo. */
  nameColor: string | null;
  /** Nome do fundo escolhido para o cartão de perfil, ou null para o liso. */
  banner: string | null;
  /** Nome da moldura escolhida para o avatar, ou null para nenhuma. */
  moldura: string | null;
  /** Nome do efeito escolhido para o nome ('brilho', 'serifa'…), ou null para nenhum. */
  nameEffect: string | null;
  /** A letra do nome ('letra-anton'…), ou null para a de sempre. O desenho mora no site. */
  nameFont: string | null;
  /** O selo que a pessoa escolheu vestir, ja resolvido. Nulo quando ela nao veste nenhum. */
  selo?: { texto: string; icone: string; cor: string } | null;
  /** As insígnias que a pessoa escolheu exibir no perfil, na ordem em que ela pôs. */
  vitrine: string[];
  /** Quantas ideias desta pessoa já entraram no Syden. É o que vira a medalha no perfil. */
  acceptedIdeas: number;
  /** Conta de quem entrou só para uma aula (ver "A AULA", no fim deste arquivo): até quando ela existe. */
  temporarioAte?: string | null;
}

/** Identificação pública de alguém (autor de mensagem, lista de online). */
export type UserRef = Pick<User, 'id' | 'username'> & {
  /** O nome de exibição, quando a pessoa escolheu um (o site o mostra no lugar do username). */
  nomeDeExibicao?: string | null;
  /** Autor que não é pessoa: a conta do Syden (ver A CONTA DO SYDEN). */
  app?: boolean;
};

/** O que todos precisam saber de cada usuário para desenhar nome e avatar. */
export type PublicUser = Pick<
  User,
  'id' | 'username' | 'nomeDeExibicao' | 'avatarVersion' | 'avatarAnimado' | 'avatarPronto' | 'coelho' | 'isAdmin' | 'isOwner' | 'moldura' | 'nameEffect' | 'nameFont' | 'vitrine' | 'acceptedIdeas' | 'selo'
>;

/** Alguém dentro de uma comunidade: os dados públicos mais o cargo que tem ali. */
export type CommunityMember = PublicUser & {
  role: Role;
  /** Os cargos personalizados da pessoa nesta comunidade (ids, na ordem da lista). Ver o bloco OS CARGOS. */
  cargos: number[];
  /** Em silêncio nesta comunidade até quando (ISO); null quando não está. Ver ADVERTÊNCIAS E SILÊNCIO. */
  silenciadoAte: string | null;
  /** O nome que a pessoa usa SÓ nesta comunidade; null = o nome da conta. Ver setApelido. */
  apelido: string | null;
};

export interface Emoji {
  id: number;
  communityId: number;
  name: string;
  createdBy: number | null;
}

export interface Sound {
  id: number;
  /** Comunidade dona do som; null quando ele vem de um pacote do catálogo. */
  communityId: number | null;
  /** Pacote a que ele pertence; null quando alguém o enviou direto para a comunidade. */
  packId: number | null;
  name: string;
  /** Um emoji comum que representa o som no soundboard. */
  icon: string;
  /** De 0,1 a 1: quanto do volume de cada pessoa este som usa. Para o arquivo que veio alto demais. */
  volume: number;
  createdBy: number | null;
}

export interface Channel {
  id: number;
  /** null nas conversas privadas: elas não pertencem a nenhuma comunidade. */
  communityId: number | null;
  name: string;
  type: ChannelType;
  position: number;
  /** Quem criou o canal; null nos canais que vêm de fábrica. */
  createdBy: number | null;
  /** Modo lento: segundos entre mensagens da mesma pessoa. 0 = desligado. Ver automod.ts. */
  modoLento?: number;
  /** Sala de voz que, ao entrar, cria uma sala temporária para quem entrou (ver salas-temporarias.ts). 0/1. */
  criaSalas?: number;
  /** Sala temporária: some quando a última pessoa sai. 0/1. */
  temporaria?: number;
  /** Quantas pessoas cabem na sala de voz. 0 = sem limite. */
  limite?: number;
  /** Canal de avisos: só quem administra escreve nele (os tópicos ficam abertos). 0/1. */
  avisos?: number;
}

/** Uma conversa privada do jeito que ela aparece na lista: com quem é e qual foi a última mensagem. */
export interface DirectChannel {
  id: number;
  /** Nome do grupo; vazio nas conversas de duas pessoas (o nome vem de quem está do outro lado). */
  name: string;
  createdBy: number | null;
  members: UserRef[];
  lastMessageAt: string | null;
  lastMessage: string | null;
  /** Número da última mensagem: é com ele que o cliente sabe o que ainda não foi lido. */
  lastMessageId: number | null;
  /** Até que mensagem ESTA pessoa já leu aqui. É o que faz a bolinha valer em todos os aparelhos. */
  lastReadId: number | null;
  /** O que a última mensagem traz fora do texto: quantos anexos, se é figurinha, a pergunta da enquete. */
  lastMessageAnexos: number;
  lastMessageFigurinha: boolean;
  lastMessageAudio: boolean;
  lastMessageEnquete: string | null;
}

/** Arquivo enviado junto com uma mensagem. Os bytes ficam no banco; aqui vai só a ficha dele. */
export interface Attachment {
  id: number;
  /** Parte secreta do endereço do arquivo: quem não recebeu o link não consegue abri-lo. */
  key: string;
  name: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  /** Quando o arquivo some sozinho (recados em vídeo), ou null quando fica para sempre. */
  expiresAt?: string | null;
  /** 1 quando é uma figurinha (aparece grande, sem moldura, e dá para salvar na coleção). */
  figurinha?: number;
  /** Mensagem de áudio: quanto dura, em ms, e a onda desenhada no balão (uma letra de 0 a z por barra). */
  audioMs?: number | null;
  onda?: string | null;
}

export interface PollOption {
  id: number;
  text: string;
  votes: number;
  /** Se quem está lendo votou nesta opção. */
  mine: boolean;
}

export interface Poll {
  id: number;
  question: string;
  /** Deixa escolher mais de uma opção. */
  multiple: boolean;
  closed: boolean;
  options: PollOption[];
  /** Quantas pessoas votaram (não quantos votos). */
  voters: number;
}

/** O tópico de uma mensagem, do jeito que aparece embaixo dela. */
export interface ThreadSummary {
  id: number;
  channelId: number;
  parentMessageId: number;
  title: string;
  replyCount: number;
  /** Quando foi a última mensagem do tópico; null quando ninguém respondeu ainda. */
  lastAt: string | null;
}

/** Uma reação (👍, ❤️, ou :nome: de um emoji da comunidade) e quantos marcaram. */
export interface Reaction {
  emoji: string;
  count: number;
  /** Se quem está lendo reagiu com este emoji. */
  mine: boolean;
}

export interface Message {
  id: number;
  channelId: number;
  content: string;
  createdAt: string;
  author: UserRef;
  /** null quando a mensagem está no canal; o id do tópico quando ela é resposta de um. */
  threadId: number | null;
  attachments: Attachment[];
  poll: Poll | null;
  /** O dado, a moeda ou o sorteio desta mensagem (ver dados.ts e o fim deste arquivo); null nas mensagens comuns. */
  dado: DadoNaMensagem | null;
  /** O tópico que pendura nesta mensagem, quando alguém criou um. */
  thread: ThreadSummary | null;
  reactions: Reaction[];
  /** Quando esta mensagem é uma ideia mandada pela tela inicial: o número dela e se já foi acolhida. */
  suggestion: { id: number; accepted: boolean } | null;
  /** A mensagem a que esta responde, resumida; null quando não é resposta. Ver a tabela `respostas`. */
  replyTo: Citacao | null;
  /** Quando foi fixada no canal (ver fixadas-routes.ts); null quando não está. */
  fixadaEm: string | null;
  /** Quando o texto foi editado pela última vez; null quando nunca foi. */
  editadaEm: string | null;
}

/**
 * O pedacinho da original que aparece em cima da resposta. `id` nulo quando a original não existe mais para quem lê:
 * apagada, ou de antes de a pessoa apagar a conversa (ver apagarConversaParaMim). Aí não vai nem autor nem texto.
 */
export interface Citacao {
  id: number | null;
  author: UserRef | null;
  content: string;
  anexos: number;
  /** A original é uma mensagem de áudio. */
  audio?: boolean;
  enquete: string | null;
}

const db = new DatabaseSync(config.databasePath);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  -- Cada comunidade é um "servidor" no sentido do Discord: canais, emojis, sons e membros próprios.
  CREATE TABLE IF NOT EXISTS communities (
    id           INTEGER PRIMARY KEY,
    name         TEXT NOT NULL,
    invite_code  TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_by   INTEGER,
    icon_version INTEGER,
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  -- Imagem da comunidade (o "ícone do servidor"), no mesmo formato dos avatares.
  CREATE TABLE IF NOT EXISTS community_icons (
    community_id INTEGER PRIMARY KEY REFERENCES communities(id) ON DELETE CASCADE,
    mime         TEXT NOT NULL,
    data         BLOB NOT NULL
  );

  -- A CAPA DA COMUNIDADE: a faixa larga no alto da lista de canais.
  --
  -- É tabela à parte da do ícone, e não uma coluna a mais nela, porque são duas imagens com vidas
  -- diferentes: o ícone é um quadradinho de 128px que aparece em toda tela, a capa é uma faixa larga
  -- que aparece numa só. Juntá-las obrigaria a ler a capa inteira toda vez que alguém pede o ícone.
  CREATE TABLE IF NOT EXISTS community_banners (
    community_id INTEGER PRIMARY KEY REFERENCES communities(id) ON DELETE CASCADE,
    mime         TEXT NOT NULL,
    data         BLOB NOT NULL
  );

  CREATE TABLE IF NOT EXISTS community_members (
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role         TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')) DEFAULT 'member',
    joined_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (community_id, user_id)
  );

  -- Canais de uma comunidade e também as conversas privadas: nelas community_id é null, o tipo é 'dm'
  -- e quem participa está em channel_members (uma conversa direta tem 2; um grupo, quantos quiserem).
  CREATE TABLE IF NOT EXISTS channels (
    id           INTEGER PRIMARY KEY,
    community_id INTEGER REFERENCES communities(id) ON DELETE CASCADE,
    name         TEXT NOT NULL,
    type         TEXT NOT NULL CHECK (type IN ('text', 'voice', 'dm')),
    position     INTEGER NOT NULL DEFAULT 0,
    created_by   INTEGER
  );

  -- QUEM ESTÁ NO PALCO de uma sala em modo apresentação, e quem levantou a mão.
  --
  -- Uma tabela só para as duas coisas, com uma coluna dizendo qual: quem sobe ao palco normalmente é
  -- quem tinha levantado a mão, e duas tabelas obrigariam a apagar de uma e inserir na outra a cada
  -- passagem de palavra — duas escritas onde uma basta, e a chance de sobrar linha nas duas.
  -- IMAGENS QUE ENTRARAM SEM CONFERÊNCIA, para reconferir quando o Shield voltar.
  --
  -- A política, decidida por ele, é aceitar e reconferir depois: barrar tudo quando o serviço de um
  -- terceiro cai deixaria o Syden sem troca de imagem por motivo que não é nosso. A dívida fica aqui.
  --
  -- Guarda ONDE a imagem está (tabela e id) porque, quando a conferência acusar, é preciso achá-la para
  -- apagar. Guardar só o hash daria uma resposta sem endereço.
  CREATE TABLE IF NOT EXISTS shield_fila (
    sha256   TEXT NOT NULL,
    onde     TEXT NOT NULL,
    alvo_id  INTEGER NOT NULL,
    quando   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    tentativas INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (sha256, onde, alvo_id)
  );

  CREATE TABLE IF NOT EXISTS channel_palco (
    channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    situacao   TEXT NOT NULL CHECK (situacao IN ('palco', 'mao')),
    desde      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (channel_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS channel_members (
    channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (channel_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_channel_members_user ON channel_members(user_id);

  CREATE TABLE IF NOT EXISTS messages (
    id         INTEGER PRIMARY KEY,
    channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    content    TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages(channel_id, id);

  -- Tempo em chamada e compartilhando tela, para o painel de uso.
  -- Enquanto a sessão está ativa, ended_at é atualizado a cada minuto; se o servidor cair,
  -- a sessão fica registrada até o último minuto visto.
  CREATE TABLE IF NOT EXISTS usage_sessions (
    id         INTEGER PRIMARY KEY,
    kind       TEXT NOT NULL CHECK (kind IN ('voice', 'screen')),
    user_id    INTEGER NOT NULL REFERENCES users(id),
    started_at TEXT NOT NULL,
    ended_at   TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_usage_sessions_ended ON usage_sessions(ended_at);

  -- As partidas dos mini-games, para o painel de uso: qual jogo, onde, com quantos e se foi até o fim. Só
  -- CONTAGEM — o que cada um respondeu, desenhou ou votou não é guardado (a partida mora na memória).
  -- Comunidade e sala são números soltos, sem chave: apagar uma comunidade não apaga a estatística.
  CREATE TABLE IF NOT EXISTS minijogo_partidas (
    id           INTEGER PRIMARY KEY,
    jogo         TEXT NOT NULL,
    community_id INTEGER NOT NULL,
    channel_id   INTEGER NOT NULL,
    criada_por   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    jogadores    INTEGER NOT NULL,
    comecou_em   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    terminou_em  TEXT,
    completa     INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_minijogo_partidas_comecou ON minijogo_partidas(comecou_em);
  -- Quem estava na sala quando a partida começou: é o que deixa contar PESSOAS diferentes por jogo.
  CREATE TABLE IF NOT EXISTS minijogo_jogadores (
    partida_id INTEGER NOT NULL REFERENCES minijogo_partidas(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (partida_id, user_id)
  );

  -- Bytes enviados pela máquina em cada mês (chave 'AAAA-MM', UTC), medidos pelo próprio servidor.
  CREATE TABLE IF NOT EXISTS traffic_months (
    month TEXT PRIMARY KEY,
    bytes INTEGER NOT NULL
  );

  -- Saúde do servidor: uma amostra por minuto, guardadas por uma semana.
  CREATE TABLE IF NOT EXISTS health_samples (
    at         TEXT PRIMARY KEY,
    cpu        REAL NOT NULL,
    memory     REAL NOT NULL,
    disk_free  INTEGER,
    disk_total INTEGER,
    livekit_ok INTEGER NOT NULL,
    errors     INTEGER NOT NULL DEFAULT 0,
    net_in     INTEGER,
    net_out    INTEGER
  );

  -- Acontecimentos dignos de nota: reinícios, voz fora do ar, rajadas de erro.
  CREATE TABLE IF NOT EXISTS health_events (
    id     INTEGER PRIMARY KEY,
    at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    kind   TEXT NOT NULL,
    detail TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS kv (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS avatars (
    user_id INTEGER PRIMARY KEY REFERENCES users(id),
    mime    TEXT NOT NULL,
    data    BLOB NOT NULL
  );

  -- AUTOINCREMENT: um id nunca é reaproveitado, então a URL de cada arquivo pode ficar em cache para sempre.
  -- O nome é único dentro da comunidade: duas comunidades podem ter o seu próprio :boom:.
  CREATE TABLE IF NOT EXISTS emojis (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    name         TEXT NOT NULL COLLATE NOCASE,
    mime         TEXT NOT NULL,
    data         BLOB NOT NULL,
    created_by   INTEGER,
    UNIQUE (community_id, name)
  );

  -- Pacote de sons: uma coleção com nome, autor e nota, que cada pessoa instala no seu soundboard.
  -- Os sons de um pacote ficam guardados uma vez só para o servidor inteiro, não por comunidade.
  CREATE TABLE IF NOT EXISTS packs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    icon        TEXT NOT NULL DEFAULT '📦',
    created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    builtin     INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  -- Quem instalou cada pacote. É essa contagem que aparece como "baixaram".
  CREATE TABLE IF NOT EXISTS pack_installs (
    pack_id      INTEGER NOT NULL REFERENCES packs(id) ON DELETE CASCADE,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    installed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (pack_id, user_id)
  );



  -- Músicas do karaokê. Cada comunidade tem as suas, e quem sobe é quem tem o arquivo — o Syden não
  -- traz música nenhuma junto. A letra fica ao lado do áudio, no formato .lrc (com o tempo de cada
  -- linha) ou como texto simples.
  CREATE TABLE IF NOT EXISTS karaoke_songs (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    artist       TEXT NOT NULL DEFAULT '',
    mime         TEXT NOT NULL,
    data         BLOB NOT NULL,
    seconds      INTEGER NOT NULL DEFAULT 0,
    lyrics       TEXT NOT NULL DEFAULT '',
    created_by   INTEGER,
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS idx_karaoke_community ON karaoke_songs(community_id);

  -- Pacote de emojis: uma coleção que alguém monta e qualquer comunidade instala de uma vez. Diferente
  -- dos pacotes de som, que cada PESSOA instala no próprio soundboard, este é instalado na COMUNIDADE —
  -- emoji só serve se todo mundo da conversa enxergar o mesmo desenho.
  CREATE TABLE IF NOT EXISTS emoji_packs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    icon        TEXT NOT NULL DEFAULT '😀',
    created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  -- Os desenhos do pacote, guardados uma vez só para o servidor inteiro.
  CREATE TABLE IF NOT EXISTS emoji_pack_items (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    pack_id INTEGER NOT NULL REFERENCES emoji_packs(id) ON DELETE CASCADE,
    name    TEXT NOT NULL COLLATE NOCASE,
    mime    TEXT NOT NULL,
    data    BLOB NOT NULL,
    UNIQUE (pack_id, name)
  );

  -- Em quais comunidades o pacote está instalado. É essa contagem que vira "N comunidades usam".
  CREATE TABLE IF NOT EXISTS emoji_pack_installs (
    pack_id      INTEGER NOT NULL REFERENCES emoji_packs(id) ON DELETE CASCADE,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    installed_by INTEGER,
    installed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (pack_id, community_id)
  );

  CREATE TABLE IF NOT EXISTS emoji_pack_ratings (
    pack_id INTEGER NOT NULL REFERENCES emoji_packs(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stars   INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
    PRIMARY KEY (pack_id, user_id)
  );

  -- Uma nota de 1 a 5 estrelas por pessoa, como no VS Code.
  CREATE TABLE IF NOT EXISTS pack_ratings (
    pack_id INTEGER NOT NULL REFERENCES packs(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stars   INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
    PRIMARY KEY (pack_id, user_id)
  );

  -- Sons preferidos de cada pessoa, que aparecem primeiro no soundboard.
  CREATE TABLE IF NOT EXISTS favorite_sounds (
    user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sound_id INTEGER NOT NULL REFERENCES sounds(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, sound_id)
  );

  -- Um som é de uma comunidade (alguém de lá enviou) ou de um pacote (catálogo do servidor), nunca dos dois.
  CREATE TABLE IF NOT EXISTS sounds (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER REFERENCES communities(id) ON DELETE CASCADE,
    pack_id      INTEGER REFERENCES packs(id) ON DELETE CASCADE,
    name         TEXT NOT NULL,
    icon         TEXT NOT NULL,
    mime         TEXT NOT NULL,
    data         BLOB NOT NULL,
    created_by   INTEGER
  );

  -- Arquivos e imagens enviados numa mensagem. AUTOINCREMENT pelo mesmo motivo dos emojis:
  -- o id nunca se repete, então o navegador pode guardar o arquivo em cache para sempre.
  CREATE TABLE IF NOT EXISTS attachments (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    -- Parte secreta do endereço: sem ela ninguém abre o arquivo, nem adivinhando o número.
    key        TEXT NOT NULL,
    name       TEXT NOT NULL,
    mime       TEXT NOT NULL,
    size       INTEGER NOT NULL,
    width      INTEGER,
    height     INTEGER,
    data       BLOB NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_attachments_message ON attachments(message_id);

  -- Enquetes: cada uma é uma mensagem com pergunta e opções.
  CREATE TABLE IF NOT EXISTS polls (
    id         INTEGER PRIMARY KEY,
    message_id INTEGER NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
    question   TEXT NOT NULL,
    multiple   INTEGER NOT NULL DEFAULT 0,
    closed     INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS poll_options (
    id       INTEGER PRIMARY KEY,
    poll_id  INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    text     TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_poll_options_poll ON poll_options(poll_id, position);

  CREATE TABLE IF NOT EXISTS poll_votes (
    poll_id   INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
    option_id INTEGER NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (option_id, user_id)
  );

  -- Tópicos: uma conversa à parte pendurada numa mensagem, para não atravessar o canal.
  CREATE TABLE IF NOT EXISTS threads (
    id                INTEGER PRIMARY KEY,
    channel_id        INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    parent_message_id INTEGER NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
    title             TEXT NOT NULL,
    created_by        INTEGER,
    created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  -- Reação numa mensagem: "emoji" é um caractere Unicode ou ":nome:" de um emoji da comunidade.
  -- As ideias mandadas pela tela inicial. A conversa em si é uma conversa privada normal; esta tabela
  -- só guarda o que a conversa não sabe: qual mensagem é uma ideia, se ela já foi acolhida e se a
  -- pessoa já viu a comemoração (o confete só pode cair uma vez, mesmo que ela estivesse offline).
  CREATE TABLE IF NOT EXISTS suggestions (
    id            INTEGER PRIMARY KEY,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_id    INTEGER NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
    content       TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    accepted_at   TEXT,
    celebrated_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_suggestions_user ON suggestions(user_id, accepted_at);

  -- Cada pessoa reage no máximo uma vez com o mesmo emoji na mesma mensagem.
  CREATE TABLE IF NOT EXISTS message_reactions (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    emoji      TEXT NOT NULL,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE (message_id, emoji, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_reactions_message ON message_reactions(message_id, id);

  -- O que cada pessoa tem. Serve para presente do sistema (a insígnia dos 25 primeiros), para recompensa
  -- (a medalha de ideia acolhida) e, mais para frente, para o que vier do guarda-roupa. O DESENHO de cada
  -- item mora no app, não aqui: o banco guarda só o código, para trocar arte sem mexer em banco.
  -- Os servidores de jogo de uma comunidade: uma agenda de endereços, nada mais. O Syden não fala
  -- com esses servidores (ver server/src/jogos.ts).
  -- Entrar com Google/Discord: a ligação entre uma conta do Syden e a conta de lá.
  -- Uma pessoa pode ligar os dois provedores na mesma conta, e por isso a chave é o par.
  CREATE TABLE IF NOT EXISTS social_accounts (
    provedor   TEXT NOT NULL,
    sub        TEXT NOT NULL,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (provedor, sub)
  );

  CREATE INDEX IF NOT EXISTS idx_social_accounts_user ON social_accounts(user_id);

  -- As idas e vindas em andamento. Nasce quando o navegador pede para entrar, morre quando ele
  -- troca o comprovante pelo token — ou quando vence, meia hora depois.
  CREATE TABLE IF NOT EXISTS social_states (
    state      TEXT PRIMARY KEY,
    provedor   TEXT NOT NULL,
    -- O sha256 do segredo que ficou SÓ no navegador que começou. É o que impede login CSRF.
    resumo     TEXT NOT NULL,
    -- Preenchido quando o provedor volta: o comprovante de uso único e de quem é a conta.
    entrega    TEXT,
    user_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE INDEX IF NOT EXISTS idx_social_states_entrega ON social_states(entrega);

  CREATE TABLE IF NOT EXISTS game_servers (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    nome         TEXT NOT NULL,
    jogo         TEXT NOT NULL,
    endereco     TEXT NOT NULL,
    senha        TEXT,
    observacao   TEXT,
    created_by   INTEGER NOT NULL REFERENCES users(id),
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE INDEX IF NOT EXISTS idx_game_servers_community ON game_servers(community_id, jogo, nome);

  CREATE TABLE IF NOT EXISTS user_items (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code        TEXT NOT NULL,
    granted_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    reason      TEXT,
    -- Nulo enquanto a pessoa não viu a tela de destaque. É isto que faz o presente esperar por quem
    -- estava offline na hora em que ganhou.
    revealed_at TEXT,
    PRIMARY KEY (user_id, code)
  );
  CREATE INDEX IF NOT EXISTS idx_user_items_user ON user_items(user_id, revealed_at);

  -- Quem fez o quê, quando se trata de poder sobre os outros: apagar mensagem alheia, tirar alguém de uma
  -- comunidade, excluir uma conta, dar ou tirar o cargo de administrador.
  --
  -- Sem este registro não há como responder a uma reclamação ("quem apagou a minha mensagem?") nem provar
  -- que não foi você. Os nomes ficam guardados POR EXTENSO, e não só o número da conta, porque a conta
  -- pode ser apagada depois e o registro precisa continuar legível.
  CREATE TABLE IF NOT EXISTS audit_log (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    actor_id     INTEGER,
    actor_name   TEXT NOT NULL,
    action       TEXT NOT NULL,
    target       TEXT,
    community_id INTEGER,
    detail       TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(id DESC);

  -- Os links que vão por e-mail: confirmar o endereço e recuperar a senha.
  --
  -- O que fica guardado é o RESUMO do código (hash), nunca ele mesmo — quem puser as mãos no banco não
  -- consegue entrar na conta de ninguém, do mesmo jeito que acontece com a senha. Cada código vale uma
  -- vez só e tem hora para vencer.
  CREATE TABLE IF NOT EXISTS email_tokens (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL CHECK (kind IN ('verificar', 'recuperar')),
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at    TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS idx_email_tokens_user ON email_tokens(user_id, kind);

  -- Denúncias. Quem recebe pessoas de fora precisa de um caminho para alguém dizer "isto aqui está errado"
  -- sem ter que achar o dono no particular. O texto denunciado é copiado para cá porque a mensagem pode
  -- ser apagada antes de alguém olhar a denúncia — e aí não sobraria o que julgar.
  -- As preferências de cada pessoa, para não se perderem na troca de navegador ou de aparelho.
  -- Um JSON só, porque o conjunto muda com frequência e cada preferência nova viraria uma migração.
  -- O servidor não interpreta o conteúdo: quem decide o que sobe é o site (ver preferencias.ts).
  -- Amizades.
  --
  -- UMA LINHA POR PAR, não duas. Guardar os dois sentidos parece mais simples na hora de consultar e
  -- cobra caro depois: as duas linhas podem discordar entre si — aceita de um lado, pendente do
  -- outro — e nada no banco impediria isso. Aqui o par é sempre gravado com o MENOR id primeiro, e
  -- então a chave primária garante sozinha que não existe pedido repetido nem invertido.
  --
  -- quem_pediu registra de que lado veio o convite. É o que permite mostrar "você pediu" para um e
  -- "quer ser seu amigo" para o outro a partir da mesma linha.
  CREATE TABLE IF NOT EXISTS friendships (
    menor_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    maior_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    quem_pediu INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    situacao   TEXT NOT NULL CHECK (situacao IN ('pendente', 'aceita')) DEFAULT 'pendente',
    criada_em  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    aceita_em  TEXT,
    PRIMARY KEY (menor_id, maior_id),
    CHECK (menor_id < maior_id)
  );
  CREATE INDEX IF NOT EXISTS idx_friendships_maior ON friendships(maior_id);

  -- Bloqueios.
  --
  -- DIRECIONAL, ao contrário da amizade: eu posso bloquear você sem que você me bloqueie. E, também
  -- ao contrário da amizade, ele NÃO precisa do consentimento do outro lado nem é visível para ele —
  -- quem bloqueia não deve nenhuma explicação, e avisar transformaria um ato de defesa num conflito.
  --
  -- O efeito vale NOS DOIS SENTIDOS mesmo sendo guardado num só: se eu bloqueio você, nem eu falo com
  -- você nem você fala comigo. Um bloqueio que só cala um lado não protege ninguém.
  CREATE TABLE IF NOT EXISTS blocks (
    quem_bloqueou INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    bloqueado     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    criado_em     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (quem_bloqueou, bloqueado),
    CHECK (quem_bloqueou <> bloqueado)
  );
  CREATE INDEX IF NOT EXISTS idx_blocks_bloqueado ON blocks(bloqueado);

  CREATE TABLE IF NOT EXISTS user_prefs (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data       TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  -- O QUARTO de cada pessoa (15/10/2026): onde ela pôs cada móvel, a cadeira, a janela. Mora no servidor, e não no
  -- navegador, porque outra pessoa pode VISITAR e tem de ver igual, inclusive onde a cadeira parou. O conteúdo é
  -- validado em quarto.ts antes de entrar. Quem visita: ver quarto_acesso.
  CREATE TABLE IF NOT EXISTS quartos (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    arrumacao  TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  -- QUEM ENTRA NO QUARTO (03/11/2026, decisão dele, como o perfil da Steam; as regras em trofeus-routes.ts): 'publico',
  -- 'amigos' ou 'privado'. Sem linha, 'amigos'. Os convidados entram em qualquer modo.
  CREATE TABLE IF NOT EXISTS quarto_acesso (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    modo    TEXT NOT NULL CHECK (modo IN ('publico', 'amigos', 'privado'))
  );
  CREATE TABLE IF NOT EXISTS quarto_convidados (
    dono_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    convidado_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    em           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (dono_id, convidado_id)
  );

  -- O DESTAQUE DA ESTANTE DE TROFÉUS (03/11/2026): o que a pessoa escolheu mostrar a quem visita o quarto, em ordem
  -- ("t:<id do troféu>" ou "c:<comunidade>:<conquista>"), em JSON. O que deixou de existir some na leitura.
  CREATE TABLE IF NOT EXISTS trofeus_destaque (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    itens   TEXT NOT NULL
  );

  -- A CORRIDA DOS COELHOS (03/11/2026): o melhor tempo de cada pessoa em cada pista, com as voltas e o FANTASMA (as
  -- posições do kart, 15 por segundo, para os amigos correrem contra). Só o melhor: uma corrida pior não substitui.
  -- Quem vê: a própria pessoa e os amigos aceitos (corrida-routes.ts).
  CREATE TABLE IF NOT EXISTS corrida_recordes (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pista      TEXT NOT NULL,
    tempo_ms   INTEGER NOT NULL,
    voltas     TEXT NOT NULL,
    amostras   TEXT NOT NULL,
    em         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, pista)
  );

  -- OS TROFÉUS DA CORRIDA (03/11/2026, decisão dele: "um registro do momento entre amigos"): quem ficou no pódio de uma
  -- corrida ou de uma Copa da Cenoura NA SALA, com a turma (2 pessoas ou mais). Guarda a posição, a pista (ou a copa), o
  -- tempo, os pontos da copa e CONTRA QUEM — pelos ids, e o nome é lido na hora de mostrar (quem exclui a conta some do
  -- troféu dos outros, e não fica o nome dela guardado aqui). Moram no quarto de quem ganhou (corrida-routes.ts).
  CREATE TABLE IF NOT EXISTS corrida_trofeus (
    id           INTEGER PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    evento       TEXT NOT NULL,
    community_id INTEGER NOT NULL,
    pista        TEXT NOT NULL,
    posicao      INTEGER NOT NULL,
    tempo_ms     INTEGER,
    pontos       INTEGER,
    rivais       TEXT NOT NULL,
    em           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS idx_corrida_trofeus_user ON corrida_trofeus(user_id, em);

  -- AS COPAS DA TURMA (03/11/2026): cada Copa da Cenoura que a turma correu até o fim, com 2 ou mais, na comunidade. É o
  -- troféu COLETIVO (a conquista "Copa da turma", conquistas.ts). Sem pessoa: é da comunidade, e não desacontece quando
  -- alguém exclui a conta.
  CREATE TABLE IF NOT EXISTS corrida_copas (
    id           INTEGER PRIMARY KEY,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    jogadores    INTEGER NOT NULL,
    em           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  -- O PULO DO COELHO (03/11/2026): o melhor tempo de cada pessoa em cada fase de plataforma, com o FANTASMA (as posições
  -- do coelho, 15 por segundo, para os amigos correrem contra). Só o melhor; quem vê: a própria pessoa e os amigos aceitos
  -- (plataforma-routes.ts), como na Corrida dos coelhos.
  CREATE TABLE IF NOT EXISTS plataforma_recordes (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    fase       TEXT NOT NULL,
    tempo_ms   INTEGER NOT NULL,
    amostras   TEXT NOT NULL,
    em         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, fase)
  );

  -- O SALÃO de cada comunidade (15/10/2026): a arrumação do salão isométrico, no mesmo formato do quarto (quarto.ts).
  -- É da TURMA: todo membro vê igual, e mexe quem administra ou tem um cargo que arruma o salão (salao-routes.ts).
  CREATE TABLE IF NOT EXISTS saloes (
    community_id INTEGER PRIMARY KEY REFERENCES communities(id) ON DELETE CASCADE,
    arrumacao    TEXT NOT NULL,
    updated_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS reports (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    reporter_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reporter_name TEXT NOT NULL,
    kind          TEXT NOT NULL CHECK (kind IN ('mensagem', 'pessoa')),
    target_id     INTEGER,
    target_name   TEXT,
    snapshot      TEXT,
    reason        TEXT NOT NULL,
    community_id  INTEGER,
    status        TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'resolvida')),
    resolved_by   TEXT,
    resolved_at   TEXT,
    resolution    TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, id DESC);
`);

/**
 * Migrações com nome, que rodam uma vez só e ficam registradas.
 *
 * As mudanças de ESTRUTURA (coluna nova, tabela nova) se conferem sozinhas: `addColumnIfMissing` olha o
 * que existe antes de mexer, e `CREATE TABLE IF NOT EXISTS` não repete. Já as mudanças de CONTEÚDO — as
 * que reescrevem dados de gente de verdade — não podem depender disso: rodar duas vezes pode estragar o
 * que a primeira arrumou. Estas passam por aqui.
 *
 * O registro também responde, meses depois, "esta correção já rodou neste servidor?" — que é a pergunta
 * que não tinha resposta quando o banco só evoluía em silêncio.
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name    TEXT PRIMARY KEY,
    ran_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

function migrar(nome: string, passo: () => void) {
  if (db.prepare('SELECT 1 FROM schema_migrations WHERE name = ?').get(nome)) return;
  db.exec('BEGIN');
  try {
    passo();
    db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(nome);
    db.exec('COMMIT');
  } catch (erro) {
    // Sem gravar o nome: na próxima inicialização ela tenta de novo, em vez de ficar pela metade.
    db.exec('ROLLBACK');
    throw erro;
  }
}

/** O que já rodou neste banco, para o painel de quem cuida do servidor. */
export function migracoesAplicadas() {
  return db.prepare('SELECT name, ran_at AS ranAt FROM schema_migrations ORDER BY ran_at, name').all() as unknown as {
    name: string;
    ranAt: string;
  }[];
}

// Colunas que chegaram depois da primeira versão: bancos antigos ganham elas na inicialização.
function addColumnIfMissing(table: string, column: string, definition: string) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!columns.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
function hasColumn(table: string, column: string) {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === column);
}

// ---------------------------------------------------------------------------------------------------
// OS ARQUIVOS SAEM DO BANCO E VÃO PARA O DISCO. O porquê está escrito em arquivos.ts; aqui está o como.
//
// Cada tabela que guardava bytes ganha duas colunas: `sha` (onde o arquivo mora, que é o hash do
// próprio conteúdo) e `bytes` (o tamanho, que antes se lia com `length(data)` e agora precisa estar
// escrito, porque o BLOB ficou vazio).
//
// A COLUNA `data` CONTINUA EXISTINDO, e isso é o que torna a migração segura. Ela é `NOT NULL` nas oito
// tabelas, e tirar o NOT NULL no SQLite significa reconstruir a tabela inteira — oito vezes, num banco
// em produção, para ganhar nada. Então linha migrada guarda um BLOB VAZIO ali, e a regra de leitura é
// uma só e vale para as duas épocas: **tem `sha`? está no disco. Não tem? está no `data`, como sempre
// esteve.** Nenhuma linha precisa ser migrada para o Syden continuar funcionando, e a migração pode
// parar no meio sem deixar nada quebrado.
// ---------------------------------------------------------------------------------------------------
const TABELAS_COM_ARQUIVO = [
  'avatars',
  'community_icons',
  'community_banners',
  'emojis',
  'emoji_pack_items',
  'sounds',
  'karaoke_songs',
  'attachments',
];
for (const tabela of TABELAS_COM_ARQUIVO) {
  addColumnIfMissing(tabela, 'sha', 'TEXT');
  addColumnIfMissing(tabela, 'bytes', 'INTEGER');
}

/** O BLOB que fica na linha quando o arquivo já está no disco. Zero bytes, e some do `length()`. */
const SEM_BYTES = Buffer.alloc(0);

/**
 * Ou os bytes em si, ou o endereço de um arquivo que já está no disco.
 *
 * O SEGUNDO CASO É CÓPIA ENTRE TABELAS, e sem ele a migração teria um buraco. Instalar um pacote de
 * emojis copia cada item para a tabela de emojis da comunidade; publicar os emojis de uma comunidade
 * como pacote faz o caminho inverso. Com o arquivo no disco, "copiar" é copiar o hash — o arquivo não
 * é lido, não é escrito de novo, e as duas linhas apontam para o mesmo lugar.
 */
export type Guardavel = Uint8Array | { sha: string; bytes: number };

/** Põe os bytes no disco (ou aceita o que já está lá) e devolve o que vai para a linha. */
function aoDisco(dados: Guardavel): { sha: string; bytes: number } {
  return dados instanceof Uint8Array ? guardarArquivo(dados) : dados;
}

/**
 * Lê uma linha das duas épocas e devolve algo que se pode gravar de novo.
 *
 * Linha já migrada devolve o endereço; linha ainda no banco devolve os bytes, e eles vão para o disco
 * na gravação seguinte. É assim que a cópia entre tabelas migra de carona, sem saber que migrou.
 */
function daLinha(linha: { sha?: string | null; bytes?: number | null; data?: Uint8Array | null }): Guardavel {
  if (linha.sha) return { sha: linha.sha, bytes: linha.bytes ?? 0 };
  return linha.data ?? SEM_BYTES;
}

// Em qual comunidade a chamada aconteceu. Fica NULO nas sessões antigas, e é isso que permite dizer
// na tela "contado a partir de tal dia" em vez de mostrar um número que parece o histórico inteiro e
// não é. Sem ON DELETE: a comunidade pode sumir e o registro de uso continua valendo para o total.
addColumnIfMissing('usage_sessions', 'community_id', 'INTEGER');
// A SALA da sessão (20/10/2026), para as conquistas saberem quem estava JUNTO (na mesma sala, não só na mesma comunidade).
// As sessões de antes não sabem: para elas, a comunidade inteira conta como uma sala só.
addColumnIfMissing('usage_sessions', 'channel_id', 'INTEGER');
// O selo da comunidade: quatro caracteres, um icone e uma cor, exibidos ao lado do nome dos membros.
// Fica nulo enquanto a comunidade nao alcancou o primeiro marco, ou nao escolheu o selo dela.
addColumnIfMissing('communities', 'selo_texto', 'TEXT');
addColumnIfMissing('communities', 'selo_icone', 'TEXT');
addColumnIfMissing('communities', 'selo_cor', 'TEXT');

// O ESPAÇO DE BOAS-VINDAS da comunidade: a primeira coisa que alguém vê ao entrar.
//
// Antes, entrar numa comunidade era cair numa lista de canais — correto e frio, como chegar numa casa
// e ver só o corredor. Aqui o dono escreve o que quiser dizer, escolhe uma arte, e aponta o que a
// pessoa deve fazer primeiro.
//
// A ARTE É UM CÓDIGO, e não uma imagem. Pela mesma razão das molduras do guarda-roupa: trocar um degradê ou
// acrescentar uma arte nova vira uma mudança no site, publicada sozinha, sem tocar no servidor nem
// migrar banco. O desenho mora em web/src/boasVindas.ts.
// MODO APRESENTAÇÃO da sala de voz: uma pessoa fala e as outras assistem.
//
// Nulo ou 0 é o comum — todo mundo fala, como sempre foi. Ligado, só quem está no palco publica voz,
// câmera e tela; o resto entra como plateia e pode levantar a mão.
addColumnIfMissing('channels', 'apresentacao', 'INTEGER NOT NULL DEFAULT 0');

addColumnIfMissing('communities', 'bv_titulo', 'TEXT');
addColumnIfMissing('communities', 'bv_texto', 'TEXT');
addColumnIfMissing('communities', 'bv_arte', 'TEXT');
// Quem dá o recado (13/10/2026): um código do catálogo do site (web/src/boasVindas.ts), como a arte.
addColumnIfMissing('communities', 'bv_coelho', 'TEXT');
// O APELIDO NA COMUNIDADE, como o do Discord: o nome que a pessoa usa SÓ ali. Nulo = o nome da conta.
addColumnIfMissing('community_members', 'apelido', 'TEXT');
// O NOME DE EXIBIÇÃO da conta (o "display name" do Discord): vale em todo o Syden, conversas privadas incluídas. O apelido
// da comunidade fica por cima dele lá dentro. Null = o nome da conta (username), que continua sendo a identidade: é por ele
// que se entra, se menciona (@nome) e se acha a pessoa.
addColumnIfMissing('users', 'nome_exibicao', 'TEXT');

// Quando esta pessoa viu as boas-vindas desta comunidade. Nulo = nunca viu.
//
// FICA NO SERVIDOR, e não no navegador, de propósito: a pessoa que entra pelo computador de casa e
// depois pelo do trabalho não deve receber as boas-vindas duas vezes. É uma data, e não um sim/não,
// porque um dia vai ser útil saber QUANDO — e porque data que já existe não precisa de migração nova
// quando a pergunta mudar.
addColumnIfMissing('community_members', 'viu_boas_vindas', 'TEXT');
addColumnIfMissing('users', 'is_admin', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('channels', 'created_by', 'INTEGER');
// Muda a cada troca de avatar; entra na URL da imagem para o navegador buscar a nova. null = sem avatar.
addColumnIfMissing('users', 'avatar_version', 'INTEGER');
// O avatar é um GIF animado (04/11/2026): o site o mostra parado nas listas e animado ao passar o mouse, como o Discord.
addColumnIfMissing('users', 'avatar_animado', 'INTEGER NOT NULL DEFAULT 0');
// Uma vez (09/11/2026): a marca olhava só o tipo GIF, e o WEBP ou o PNG animados que vieram por link ficaram sem ela e
// tocavam em laço nas listas. Relê os já guardados pelos bytes (ver imagemAnimada.ts).
if (!db.prepare("SELECT 1 FROM kv WHERE key = 'avatar-animado-pelos-bytes'").get()) {
  const linhas = db
    .prepare(
      `SELECT a.user_id AS id, a.mime, a.sha, a.data FROM avatars a JOIN users u ON u.id = a.user_id
       WHERE u.avatar_animado = 0 AND a.mime IN ('image/webp', 'image/png')`,
    )
    .all() as { id: number; mime: string; sha: string | null; data: Uint8Array | null }[];
  for (const linha of linhas) {
    try {
      const dados = linha.data && linha.data.byteLength > 0 ? linha.data : linha.sha ? readFileSync(caminhoDe(linha.sha)) : null;
      if (dados && imagemAnimada(linha.mime, dados)) db.prepare('UPDATE users SET avatar_animado = 1 WHERE id = ?').run(linha.id);
    } catch {
      // arquivo fora do disco: fica como estava
    }
  }
  db.prepare("INSERT INTO kv (key, value) VALUES ('avatar-animado-pelos-bytes', '1') ON CONFLICT(key) DO NOTHING").run();
}
// O coelho pronto (10/10/2026): guarda-se o NÚMERO, e não a imagem, para o app desenhar o coelho na pose do
// estado (dormindo, falando, ocupado). Uma foto enviada não tem pose; um coelho conhecido tem.
addColumnIfMissing('users', 'avatar_pronto', 'INTEGER');
// O coelho montado no criador (10/11/2026): a receita canônica, "SYD1-…" (coelho-receita.ts).
addColumnIfMissing('users', 'coelho', 'TEXT');
// "Meus coelhos" (10/11/2026): as receitas que a pessoa guardou com um nome, para voltar a elas. JSON [{ nome, codigo }].
addColumnIfMissing('users', 'coelhos_salvos', 'TEXT');
addColumnIfMissing('users', 'is_owner', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('users', 'accepted_ideas', 'INTEGER NOT NULL DEFAULT 0');
// Enfeites do perfil: a cor do nome e o fundo do cartão de perfil. Os dois guardam só o NOME da opção
// escolhida (ex.: 'carmim', 'aurora'); as cores de verdade moram no app, para dar para mexer sem migrar.
addColumnIfMissing('users', 'name_color', 'TEXT');
addColumnIfMissing('users', 'banner', 'TEXT');
// Número da sessão: vai dentro do token de login e é conferido a cada pedido. Aumentar este número
// derruba, na hora, todos os aparelhos que estavam logados — é como o Syden "desconecta" alguém sem
// poder apagar um token que já saiu daqui. Trocar a senha aumenta; a pessoa também pode aumentar à mão.
addColumnIfMissing('users', 'session_version', 'INTEGER NOT NULL DEFAULT 1');
// Quais insígnias a pessoa escolheu exibir, e em que ordem: os códigos separados por vírgula. Fica aqui,
// e não numa consulta à user_items, porque a lista de membros mostra isto de todo mundo o tempo todo.
addColumnIfMissing('users', 'vitrine', 'TEXT');
// A moldura do avatar, cosmético do guarda-roupa. Guarda só o NOME da escolha ('prata'); o desenho mora no app.
addColumnIfMissing('users', 'moldura', 'TEXT');
// O EFEITO DO NOME ('brilho', 'serifa'…), cosmético do guarda-roupa. Mesma regra dos outros: o banco guarda
// o CÓDIGO e o desenho mora no app, então um efeito novo é publicar o site, sem migrar nada.
addColumnIfMissing('users', 'name_effect', 'TEXT');
// A letra do nome: o código da fonte ('letra-anton'). Como as cores e os efeitos, o servidor guarda o
// código e quem sabe desenhar é o site.
addColumnIfMissing('users', 'name_font', 'TEXT');
// Qual SELO a pessoa escolheu vestir. Guarda o numero da comunidade, e nao uma copia do selo: assim,
// quando a comunidade troca o dela, o de quem veste troca junto, sem ninguem precisar reescolher.
// ON DELETE nao se aplica (e uma coluna solta): quem le confere se a comunidade ainda existe.
addColumnIfMissing('users', 'selo_comunidade', 'INTEGER');
// Ligar um provedor a uma conta QUE JÁ EXISTE é o mesmo passeio até o provedor, com outro destino no
// fim: em vez de achar/criar conta, pendura a conta de lá nesta aqui. Quem é "esta aqui" fica em
// ligar_user_id, escrito quando o passeio começa — por um pedido autenticado, que é o que prova quem é.
addColumnIfMissing('social_states', 'ligar_user_id', 'INTEGER');
addColumnIfMissing('social_states', 'sub', 'TEXT');
// De onde a entrada social começou: 1 = do app de desktop, 0 = do navegador.
//
// Decide para ONDE o provedor devolve a pessoa no fim. O app não pode terminar no navegador: o
// segredo do fluxo fica na janela do Electron, e um navegador que recebesse a volta não teria como
// completar. Ver o alto de social-routes.ts.
addColumnIfMissing('social_states', 'do_app', 'INTEGER NOT NULL DEFAULT 0');
// POR QUE A FALHA FICA GUARDADA, em vez de o estado ser simplesmente apagado.
//
// Quem começou a entrada pelo app não recebe mais a resposta pelo navegador: ele PERGUNTA ao servidor
// se já terminou (ver /api/auth/social/esperar). Apagando o estado na desistência, essa pergunta não
// teria o que responder — o app ficaria esperando para sempre por algo que não vem, e a pessoa que
// clicou em "cancelar" no Google não veria explicação nenhuma. Com o motivo guardado, a espera termina
// com a mesma frase que o navegador mostraria.
addColumnIfMissing('social_states', 'falha', 'TEXT');
/**
 * CANAL APAGADO NÃO SOME NA HORA: some da tela, e do banco trinta dias depois.
 *
 * Apagar um canal leva junto as mensagens de todo mundo (ON DELETE CASCADE), e isso não tem volta. O
 * único socorro era o retrato diário da hospedagem — restaurar perderia o dia inteiro de TODA a
 * comunidade para desfazer um clique. Com a data de apagado, desfazer é um UPDATE, e o dano de um
 * engano deixa de ser permanente.
 *
 * Trinta dias é o prazo de quem só percebe a falta quando volta a precisar do canal.
 */
addColumnIfMissing('channels', 'deleted_at', 'TEXT');

/**
 * ATÉ QUE MENSAGEM CADA PESSOA JÁ LEU, EM CADA CONVERSA.
 *
 * Isto morava no localStorage do navegador, e o comentário de lá dizia o porquê: "fica no computador
 * de cada um, e não custa nada ao servidor". Vale para quem usa um lugar só — e o relato veio de quem
 * usa dois: lê no navegador, abre o app de desktop, e tudo aparece como novo. Não era dessincronia;
 * NUNCA HOUVE NADA PARA SINCRONIZAR, porque os dois armazenamentos são separados por construção.
 *
 * A coluna entra em channel_members e não numa tabela nova: a chave (canal, pessoa) já é exatamente
 * esta, e com ela o apagamento em cascata do canal e da conta já vem de graça.
 */
addColumnIfMissing('channel_members', 'last_read_id', 'INTEGER');

/**
 * "APAGAR CONVERSA", SÓ PARA QUEM APAGA (pedido dele, 02/11/2026: "tipo o Instagram").
 *
 * NADA SE APAGA DE VERDADE, e é isso que deixa a função existir com menores no Syden: o outro lado continua com a
 * conversa inteira para denunciar, e apagar não vira jeito de sumir com a prova (ver "A caixa-preta" no CLAUDE.md).
 * `apagada_em` é o MOMENTO de apagar: o que foi escrito até ali, esta pessoa não vê mais. Momento, e não o número da
 * última mensagem (achado da revisão de 02/11/2026): messages.id não tem AUTOINCREMENT, e apagada a mensagem de número
 * mais alto, a próxima nasce com o mesmo número — e ficaria escondida de quem apagou, sem trazer a conversa de volta.
 * `escondida` tira a conversa da lista dela até chegar mensagem nova, ou até ela mesma abrir a conversa de novo.
 */
addColumnIfMissing('channel_members', 'apagada_em', 'TEXT');
addColumnIfMissing('channel_members', 'escondida', 'INTEGER NOT NULL DEFAULT 0');

/**
 * RESPONDER A UMA MENSAGEM (pedido dele, 02/11/2026). Tabela à parte, e não uma coluna em messages, porque são DOIS
 * fatos: "esta mensagem é uma resposta" (a linha existe) e "a original ainda existe" (`alvo_id` não é nulo). Com uma
 * coluna só, apagar a original faria a resposta parecer mensagem comum, e o id solto podia até ser reaproveitado por
 * uma mensagem nova (INTEGER PRIMARY KEY sem AUTOINCREMENT), citando o que ninguém citou.
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS respostas (
    message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
    alvo_id    INTEGER REFERENCES messages(id) ON DELETE SET NULL
  );
  CREATE INDEX IF NOT EXISTS idx_respostas_alvo ON respostas(alvo_id);
`);

/**
 * ===================================================================================================
 * A CAIXA-PRETA: o que fica de uma conta excluída, por 90 dias, e só para a justiça.
 *
 * O PROBLEMA QUE ELA RESOLVE, descrito pelo Sydenstricker: alguém comete uma atrocidade, apaga a
 * conta, e a prova vai junto. O Syden apaga os dados pessoais na exclusão — o que é certo para quem
 * só quis ir embora — e isso deixava sem resposta o pedido judicial que chega depois.
 *
 * DECISÃO DELE, EM 02/10/2026: guardar TUDO, e não só o que foi denunciado. A minha proposta era o
 * recorte; ele apontou o furo, e o furo é real — quem ninguém denunciou a tempo sairia impune.
 *
 * TRÊS REGRAS QUE FAZEM ISTO SER UMA CAIXA-PRETA E NÃO UM ARQUIVO:
 *
 *   1. NÃO EXISTE ROTA. Nenhuma. Nem para o dono do Syden. O conteúdo só sai rodando
 *      `node scripts/caixa-preta.mjs` DENTRO do servidor, o que exige acesso SSH à máquina — e isso
 *      deixa rastro, que uma tela não deixaria.
 *   2. SOME SOZINHA EM 90 DIAS. A limpeza roda na subida do servidor e uma vez por dia; não depende
 *      de ninguém lembrar.
 *   3. A SENHA NÃO ENTRA. O hash não é prova de nada — ninguém vai a juízo com ele — e guardá-lo é
 *      só risco. Tudo aqui quer dizer tudo o que serve de prova.
 *
 * E OS TERMOS DE USO PRECISAM DIZER ISSO. Prometer exclusão e reter noventa dias, calado, seria
 * mentir para quem apaga a conta.
 * ===================================================================================================
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS contas_retidas (
    user_id     INTEGER PRIMARY KEY,
    excluida_em TEXT NOT NULL,
    dados       TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_contas_retidas_quando ON contas_retidas(excluida_em);
`);

/**
 * Esta conta precisa confirmar o e-mail antes de entrar?
 *
 * É uma COLUNA, e não uma conta de datas, porque quem já tinha conta antes da regra existir não pode
 * ser trancado do lado de fora por ela. As linhas antigas ficam em 0 e seguem entrando como sempre;
 * só o cadastro novo por senha nasce com 1. Quem entra por Google/Discord/GitHub/Steam também nasce
 * com 0: o provedor já é a prova de que a pessoa existe, que é o que a confirmação vai buscar.
 */
addColumnIfMissing('users', 'exige_confirmacao', 'INTEGER NOT NULL DEFAULT 0');
// O e-mail é opcional: quem já tem conta continua entrando sem ele. Serve para recuperar a senha e para
// avisar de um incidente — sem endereço nenhum, quem esquece a senha perde a conta para sempre.
addColumnIfMissing('users', 'email', 'TEXT');
addColumnIfMissing('users', 'email_verified_at', 'TEXT');
// Dois cadastros não podem ficar com o mesmo endereço, senão "recuperar a senha" fica ambíguo. O índice é
// único mas aceita vários vazios, que é o caso de quem ainda não pôs e-mail.
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL');

// Quem já tinha medalha de ideia acolhida antes de o inventário existir passa a tê-la como item — já
// revelada, porque essas pessoas viram o confete na época, e já na vitrine, para o perfil continuar
// exatamente como estava.
//
// Esta mexe em DADOS, e por isso é uma migração com nome: se rodasse de novo depois de alguém escolher
// esconder a medalha do perfil, ela a devolveria à vitrine sem a pessoa pedir.
const MEDALHA_VIRA_ITEM = '2026-09-26-medalha-vira-item';
// Esta migração foi ao ar antes de existir o registro de migrações, então há bancos onde ela já rodou
// sem deixar rastro. Se o inventário já tem medalhas de ideia acolhida, ela já passou por aqui: marcamos
// como aplicada em vez de repetir — repetir devolveria a medalha ao perfil de quem escolheu escondê-la.
if (db.prepare("SELECT 1 FROM user_items WHERE code = 'ideia-acolhida' LIMIT 1").get()) {
  db.prepare('INSERT OR IGNORE INTO schema_migrations (name) VALUES (?)').run(MEDALHA_VIRA_ITEM);
}

migrar(MEDALHA_VIRA_ITEM, () => {
  db.exec(`
    INSERT OR IGNORE INTO user_items (user_id, code, reason, revealed_at)
    SELECT id, 'ideia-acolhida', 'Ideia acolhida no Syden', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    FROM users WHERE accepted_ideas > 0;

    UPDATE users SET vitrine = 'ideia-acolhida'
    WHERE accepted_ideas > 0 AND (vitrine IS NULL OR vitrine = '');
  `);
});
// AS DENÚNCIAS DE TRANSMISSÃO E DE IDADE (17/10/2026, depois do caso Discord: ver "Adolescentes no Syden" no CLAUDE.md).
// O tipo era preso a 'mensagem' | 'pessoa' por um CHECK, e mudar um CHECK no SQLite é recriar a tabela (os ids ficam).
// Chegam junto: a imagem do momento (sha, no disco como os anexos; a limpeza de órfãos olha esta coluna), o canal, e o
// registro de quando e com que protocolo o caso foi comunicado às autoridades (ECA Digital, arts. 27 e 28).
migrar('2026-10-17-denuncias-de-transmissao-e-idade', () => {
  db.exec(`
    CREATE TABLE reports_new (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      reporter_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reporter_name TEXT NOT NULL,
      kind          TEXT NOT NULL CHECK (kind IN ('mensagem', 'pessoa', 'transmissao', 'idade')),
      target_id     INTEGER,
      target_name   TEXT,
      snapshot      TEXT,
      reason        TEXT NOT NULL,
      community_id  INTEGER,
      status        TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'resolvida')),
      resolved_by   TEXT,
      resolved_at   TEXT,
      resolution    TEXT,
      sha           TEXT,
      channel_id    INTEGER,
      grave         INTEGER NOT NULL DEFAULT 0,
      autoridade_em TEXT,
      autoridade_protocolo TEXT
    );
    INSERT INTO reports_new (id, at, reporter_id, reporter_name, kind, target_id, target_name, snapshot, reason, community_id,
      status, resolved_by, resolved_at, resolution)
    SELECT id, at, reporter_id, reporter_name, kind, target_id, target_name, snapshot, reason, community_id,
      status, resolved_by, resolved_at, resolution FROM reports;
    DROP TABLE reports;
    ALTER TABLE reports_new RENAME TO reports;
    CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, id DESC);
  `);
});
// De qual pacote o emoji veio, para dar para tirar o pacote inteiro depois. Null = enviado à mão.
addColumnIfMissing('emojis', 'pack_id', 'INTEGER');
// Recados em vídeo de tela ocupam muito espaço, então têm prazo: passado o dia marcado, somem sozinhos.
// Null = anexo comum, que fica para sempre.
addColumnIfMissing('attachments', 'expires_at', 'TEXT');
// Imagem da comunidade: chegou depois das comunidades.
addColumnIfMissing('communities', 'icon_version', 'INTEGER');
addColumnIfMissing('communities', 'banner_version', 'INTEGER');

/*
 * COMO A CAPA SE ENCAIXA NO ESPAÇO, e por que isto é guardado em vez de resolvido no envio.
 *
 * Imagem estática é recortada no navegador, no tamanho exato da capa (ver prepareBanner). GIF
 * ANIMADO NÃO PODE SER: redesenhá-lo num canvas guardaria só o primeiro quadro. Ele entra inteiro,
 * na proporção que tiver — e quando essa proporção é muito diferente da faixa, preencher corta
 * demais, que foi o relato: "o GIF não coube no mesmo formato".
 *
 * Por isso o ajuste é de EXIBIÇÃO: preencher (padrão, como sempre foi) ou mostrar a imagem inteira,
 * mais a altura que fica à vista quando preenche. Nada reencoda, nada perde animação.
 */
addColumnIfMissing('communities', 'capa_encaixe', 'TEXT');
addColumnIfMissing('communities', 'capa_posicao', 'INTEGER');

/**
 * A letra do nome da comunidade. Guarda só o CÓDIGO da escolha ('serifa', 'mono'…); a pilha de
 * fontes mora no site, em web/src/fontesDaComunidade.ts — mesma regra das molduras e dos efeitos de
 * nome, e pela mesma razão: trocar uma pilha é publicar o site, sem migrar banco.
 */
addColumnIfMissing('communities', 'fonte', 'TEXT');
/** O efeito do nome ('brilho', 'arco-iris'…). Mesma regra: o banco guarda o código, o site desenha. */
addColumnIfMissing('communities', 'efeito', 'TEXT');
// Velocidade de rede: chegou depois do painel de saúde.
addColumnIfMissing('health_samples', 'net_in', 'INTEGER');
addColumnIfMissing('health_samples', 'net_out', 'INTEGER');
// Mensagem de tópico: null quando ela está no canal, como todas as mensagens antigas.
addColumnIfMissing('messages', 'thread_id', 'INTEGER REFERENCES threads(id) ON DELETE CASCADE');
db.exec('CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(thread_id, id)');

// O emoji ":f:" do primeiro pacote tinha 1 letra, abaixo do mínimo de 2, e não funcionava nas mensagens.
if (!db.prepare("SELECT 1 FROM emojis WHERE name = 'pressf'").get()) {
  db.prepare("UPDATE emojis SET name = 'pressf' WHERE name = 'f' AND created_by IS NULL").run();
}

/**
 * Todo servidor com membros tem um dono, que também é administrador. Sem dono (banco de antes dos cargos, ou o
 * dono excluiu a conta), o administrador mais antigo assume; se não houver administrador, o membro mais antigo.
 */
function ensureOwner() {
  if (db.prepare('SELECT 1 FROM users WHERE is_owner = 1').get()) return;
  db.exec('UPDATE users SET is_owner = 1, is_admin = 1 WHERE id = (SELECT id FROM users ORDER BY is_admin DESC, id LIMIT 1)');
}
ensureOwner();

/** Código de convite curto e fácil de ditar por voz (sem 0/O nem 1/I, que confundem). */
export function newInviteCode() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
}

/**
 * Antes das comunidades existia um conjunto único de canais, emojis e sons. Tudo isso vira a primeira
 * comunidade, com os membros de hoje dentro dela e o dono do Syden como dono dela.
 */
function migrateToCommunities() {
  if (hasColumn('channels', 'community_id')) return; // banco novo, ou já migrado
  db.exec('BEGIN');
  try {
    const owner = db.prepare('SELECT id FROM users ORDER BY is_owner DESC, is_admin DESC, id LIMIT 1').get() as
      | { id: number }
      | undefined;
    const { lastInsertRowid } = db
      .prepare('INSERT INTO communities (name, invite_code, created_by) VALUES (?, ?, ?)')
      .run('Syden', config.inviteCode || newInviteCode(), owner?.id ?? null);
    const communityId = Number(lastInsertRowid);

    db.prepare(
      `INSERT INTO community_members (community_id, user_id, role)
       SELECT ?, id, CASE WHEN is_owner = 1 THEN 'owner' WHEN is_admin = 1 THEN 'admin' ELSE 'member' END FROM users`,
    ).run(communityId);

    for (const table of ['channels', 'sounds']) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN community_id INTEGER`);
      db.prepare(`UPDATE ${table} SET community_id = ?`).run(communityId);
    }

    // A tabela de emojis exigia nome único no servidor inteiro; agora o nome é único dentro da comunidade.
    // Mudar isso no SQLite significa recriar a tabela e copiar os dados (os ids são preservados).
    db.exec(`
      CREATE TABLE emojis_new (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
        name         TEXT NOT NULL COLLATE NOCASE,
        mime         TEXT NOT NULL,
        data         BLOB NOT NULL,
        created_by   INTEGER,
        UNIQUE (community_id, name)
      )`);
    db.prepare('INSERT INTO emojis_new (id, community_id, name, mime, data, created_by) SELECT id, ?, name, mime, data, created_by FROM emojis').run(
      communityId,
    );
    db.exec('DROP TABLE emojis; ALTER TABLE emojis_new RENAME TO emojis;');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
migrateToCommunities();

/**
 * As conversas privadas moram na mesma tabela dos canais (assim herdam anexos, reações, enquetes e
 * tópicos de graça), mas sem comunidade e com o tipo 'dm'. Bancos antigos têm community_id NOT NULL e
 * o tipo limitado a text/voice, então a tabela precisa ser recriada — é o caminho oficial do SQLite para
 * afrouxar uma restrição. As chaves estrangeiras ficam desligadas durante a troca: sem isso, o DROP da
 * tabela antiga apagaria em cascata todas as mensagens e tópicos.
 */
function migrateChannelsForDirectMessages() {
  const schema = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'channels'").get() as
    | { sql: string }
    | undefined;
  if (!schema || schema.sql.includes("'dm'")) return; // banco novo, ou já migrado

  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    db.exec(`
      CREATE TABLE channels_new (
        id           INTEGER PRIMARY KEY,
        community_id INTEGER REFERENCES communities(id) ON DELETE CASCADE,
        name         TEXT NOT NULL,
        type         TEXT NOT NULL CHECK (type IN ('text', 'voice', 'dm')),
        position     INTEGER NOT NULL DEFAULT 0,
        created_by   INTEGER
      )`);
    db.exec(
      'INSERT INTO channels_new (id, community_id, name, type, position, created_by) SELECT id, community_id, name, type, position, created_by FROM channels',
    );
    db.exec('DROP TABLE channels');
    db.exec('ALTER TABLE channels_new RENAME TO channels');
    const quebradas = db.prepare('PRAGMA foreign_key_check').all();
    if (quebradas.length > 0) throw new Error(`Chaves estrangeiras quebradas após migrar canais: ${JSON.stringify(quebradas)}`);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}
migrateChannelsForDirectMessages();

/**
 * Os sons deixaram de ser só "da comunidade": agora existem também os de pacote, que ficam guardados uma
 * vez só para o servidor inteiro (community_id null, pack_id preenchido). Bancos antigos têm community_id
 * NOT NULL e nenhuma coluna pack_id, então a tabela precisa ser recriada — é o caminho do SQLite para
 * afrouxar uma restrição. As chaves estrangeiras ficam desligadas durante a troca: sem isso, o DROP da
 * tabela antiga apagaria em cascata os favoritos que apontam para ela.
 */
function migrateSoundsForPacks() {
  if (hasColumn('sounds', 'pack_id')) return; // banco novo, ou já migrado

  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    db.exec(`
      CREATE TABLE sounds_new (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        community_id INTEGER REFERENCES communities(id) ON DELETE CASCADE,
        pack_id      INTEGER REFERENCES packs(id) ON DELETE CASCADE,
        name         TEXT NOT NULL,
        icon         TEXT NOT NULL,
        mime         TEXT NOT NULL,
        data         BLOB NOT NULL,
        created_by   INTEGER
      )`);
    db.exec(
      'INSERT INTO sounds_new (id, community_id, name, icon, mime, data, created_by) SELECT id, community_id, name, icon, mime, data, created_by FROM sounds',
    );
    db.exec('DROP TABLE sounds');
    db.exec('ALTER TABLE sounds_new RENAME TO sounds');
    db.exec('CREATE INDEX IF NOT EXISTS idx_sounds_pack ON sounds(pack_id)');
    const quebradas = db.prepare('PRAGMA foreign_key_check').all();
    if (quebradas.length > 0) throw new Error(`Chaves estrangeiras quebradas após migrar sons: ${JSON.stringify(quebradas)}`);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}
migrateSoundsForPacks();
// Depois da migração a coluna existe em qualquer banco, novo ou antigo.
db.exec('CREATE INDEX IF NOT EXISTS idx_sounds_pack ON sounds(pack_id)');

/** Os canais que toda comunidade nova ganha, para ninguém começar numa tela vazia: dois de texto e duas salas. */
export const CANAIS_INICIAIS: { name: string; type: ChannelType }[] = [
  { name: 'geral', type: 'text' },
  { name: 'jogos', type: 'text' },
  { name: 'Sala 1', type: 'voice' },
  { name: 'Sala 2', type: 'voice' },
];

/**
 * Cria os canais iniciais. Os NOMES vêm de quem cria, já no idioma dela (a tela manda os quatro traduzidos):
 * eram sempre "geral", "jogos", "Sala 1" e "Sala 2", e quem criava uma comunidade em inglês ganhava canais em
 * português (relato de 09/10/2026). Sem nomes, ou com um inválido, fica o português daquela posição.
 */
export function seedChannels(communityId: number, nomes: (string | null)[] = []) {
  const insert = db.prepare('INSERT INTO channels (community_id, name, type, position) VALUES (?, ?, ?, ?)');
  CANAIS_INICIAIS.forEach((canal, i) => insert.run(communityId, nomes[i] ?? canal.name, canal.type, i));
}

// ---------- Comunidades ----------

const communityColumns =
  'id, name, created_by AS createdBy, icon_version AS iconVersion, banner_version AS bannerVersion, capa_encaixe AS capaEncaixe, capa_posicao AS capaPosicao, fonte, efeito, selo_texto AS seloTexto, selo_icone AS seloIcone, selo_cor AS seloCor, niveis_ligados AS niveisLigados, contadores';

export function listCommunitiesForUser(userId: number): CommunityForUser[] {
  return db
    .prepare(
      `SELECT c.id, c.name, c.created_by AS createdBy, c.icon_version AS iconVersion,
              c.banner_version AS bannerVersion, c.capa_encaixe AS capaEncaixe, c.capa_posicao AS capaPosicao, c.fonte, c.efeito,
              c.selo_texto AS seloTexto, c.selo_icone AS seloIcone, c.selo_cor AS seloCor, m.role,
              c.niveis_ligados AS niveisLigados, c.contadores,
              (SELECT COUNT(*) FROM community_members WHERE community_id = c.id) AS memberCount,
              c.invite_code AS inviteCode
       FROM communities c JOIN community_members m ON m.community_id = c.id
       WHERE m.user_id = ? ORDER BY m.joined_at, c.id`,
    )
    .all(userId) as unknown as CommunityForUser[];
}

export function findCommunity(id: number) {
  return db.prepare(`SELECT ${communityColumns} FROM communities WHERE id = ?`).get(id) as Community | undefined;
}

export function findCommunityByInvite(code: string) {
  return db.prepare(`SELECT ${communityColumns} FROM communities WHERE invite_code = ?`).get(code.trim()) as Community | undefined;
}

export function setCommunityInviteCode(id: number, code: string) {
  db.prepare('UPDATE communities SET invite_code = ? WHERE id = ?').run(code, id);
}

/** A comunidade mais antiga: é a de todo mundo que se cadastra sem código de outra. */
export function defaultCommunity() {
  return db.prepare(`SELECT ${communityColumns} FROM communities ORDER BY id LIMIT 1`).get() as Community | undefined;
}

/**
 * `doModelo` é a estrutura trazida de um modelo de servidor do Discord (modelo-do-discord.ts): os canais na ordem e os
 * cargos (só nome e cor: cargo é identidade, não poder). Com ela, os canais dela tomam o lugar dos iniciais — menos
 * quando não há nenhum de texto, e então o primeiro inicial vem na frente, para a comunidade ter onde conversar.
 */
export function createCommunity(
  name: string,
  ownerId: number,
  inviteCode: string,
  nomesDosCanais: (string | null)[] = [],
  doModelo?: { canais: { name: string; type: ChannelType }[]; cargos: { nome: string; cor: string }[] },
): Community {
  db.exec('BEGIN');
  try {
    const result = db
      .prepare('INSERT INTO communities (name, invite_code, created_by) VALUES (?, ?, ?)')
      .run(name, inviteCode, ownerId);
    const id = Number(result.lastInsertRowid);
    addMember(id, ownerId, 'owner');
    if (doModelo && doModelo.canais.length > 0) {
      const canais = doModelo.canais.some((c) => c.type === 'text')
        ? doModelo.canais
        : [{ name: nomesDosCanais[0] ?? CANAIS_INICIAIS[0].name, type: 'text' as ChannelType }, ...doModelo.canais];
      const insert = db.prepare('INSERT INTO channels (community_id, name, type, position) VALUES (?, ?, ?, ?)');
      canais.forEach((canal, i) => insert.run(id, canal.name, canal.type, i));
    } else {
      seedChannels(id, nomesDosCanais);
    }
    const insertCargo = db.prepare('INSERT INTO cargos (community_id, nome, cor, separado, posicao) VALUES (?, ?, ?, 0, ?)');
    (doModelo?.cargos ?? []).slice(0, MAXIMO_DE_CARGOS).forEach((cargo, i) => insertCargo.run(id, cargo.nome, cargo.cor, i));
    db.exec('COMMIT');
    return findCommunity(id)!;
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
}

export function renameCommunity(id: number, name: string) {
  db.prepare('UPDATE communities SET name = ? WHERE id = ?').run(name, id);
  return findCommunity(id)!;
}

/** Apaga a comunidade inteira: canais, mensagens, emojis, sons e a lista de membros (ON DELETE CASCADE). */
export function deleteCommunity(id: number) {
  db.prepare('DELETE FROM communities WHERE id = ?').run(id);
  db.prepare('DELETE FROM tempo_de_quem_saiu WHERE community_id = ?').run(id);
  db.prepare('DELETE FROM karaoke_cantadas WHERE community_id = ?').run(id);
  db.prepare('DELETE FROM karaoke_de_quem_saiu WHERE community_id = ?').run(id);
}

/** Guarda (ou apaga, com null) a imagem da comunidade e marca a versão nova. */
export function setCommunityIcon(communityId: number, icon: { mime: string; data: Buffer } | null): Community {
  if (icon) {
    const no = aoDisco(icon.data);
    db.prepare(
      `INSERT INTO community_icons (community_id, mime, data, sha, bytes) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(community_id) DO UPDATE SET mime = excluded.mime, data = excluded.data, sha = excluded.sha, bytes = excluded.bytes`,
    ).run(communityId, icon.mime, SEM_BYTES, no.sha, no.bytes);
    db.prepare('UPDATE communities SET icon_version = ? WHERE id = ?').run(Date.now(), communityId);
  } else {
    db.prepare('DELETE FROM community_icons WHERE community_id = ?').run(communityId);
    db.prepare('UPDATE communities SET icon_version = NULL WHERE id = ?').run(communityId);
  }
  return findCommunity(communityId)!;
}

/** Guarda (ou apaga, com null) a CAPA da comunidade e marca a versão nova. */
/**
 * Como a capa se encaixa. Valor desconhecido vira o padrão: a tela nunca fica sem resposta porque
 * alguém mandou uma palavra que o Syden não conhece.
 */
export function setCommunityCapaAjuste(communityId: number, encaixe: string, posicao: number): Community {
  const limpo = encaixe === 'inteira' ? 'inteira' : 'preencher';
  const altura = Math.min(100, Math.max(0, Math.round(posicao)));
  db.prepare('UPDATE communities SET capa_encaixe = ?, capa_posicao = ? WHERE id = ?').run(limpo, altura, communityId);
  return findCommunity(communityId)!;
}

/** A letra do nome. O site é quem conhece as pilhas; aqui só se guarda o código escolhido. */
export function setCommunityFonte(communityId: number, fonte: string, efeito: string): Community {
  db.prepare('UPDATE communities SET fonte = ?, efeito = ? WHERE id = ?').run(
    fonte.slice(0, 24),
    efeito.slice(0, 24),
    communityId,
  );
  return findCommunity(communityId)!;
}

export function setCommunityBanner(communityId: number, capa: { mime: string; data: Buffer } | null): Community {
  if (capa) {
    const no = aoDisco(capa.data);
    db.prepare(
      `INSERT INTO community_banners (community_id, mime, data, sha, bytes) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(community_id) DO UPDATE SET mime = excluded.mime, data = excluded.data, sha = excluded.sha, bytes = excluded.bytes`,
    ).run(communityId, capa.mime, SEM_BYTES, no.sha, no.bytes);
    db.prepare('UPDATE communities SET banner_version = ? WHERE id = ?').run(Date.now(), communityId);
  } else {
    db.prepare('DELETE FROM community_banners WHERE community_id = ?').run(communityId);
    db.prepare('UPDATE communities SET banner_version = NULL WHERE id = ?').run(communityId);
  }
  return findCommunity(communityId)!;
}

export function findCommunityBanner(communityId: number) {
  return lendoArquivo(() =>
    db.prepare('SELECT mime, sha, bytes, data FROM community_banners WHERE community_id = ?').get(communityId),
  ) as ArquivoGuardado | undefined;
}

export function findCommunityIcon(communityId: number) {
  return lendoArquivo(() =>
    db.prepare('SELECT mime, sha, bytes, data FROM community_icons WHERE community_id = ?').get(communityId),
  ) as ArquivoGuardado | undefined;
}

export function countCommunitiesCreatedBy(userId: number) {
  return (db.prepare('SELECT COUNT(*) AS n FROM communities WHERE created_by = ?').get(userId) as { n: number }).n;
}

export function countMembers(communityId: number) {
  return (db.prepare('SELECT COUNT(*) AS n FROM community_members WHERE community_id = ?').get(communityId) as { n: number }).n;
}

export function memberRole(communityId: number, userId: number): Role | undefined {
  return (db.prepare('SELECT role FROM community_members WHERE community_id = ? AND user_id = ?').get(communityId, userId) as
    | { role: Role }
    | undefined)?.role;
}

export function addMember(communityId: number, userId: number, role: Role = 'member') {
  db.prepare('INSERT OR IGNORE INTO community_members (community_id, user_id, role) VALUES (?, ?, ?)').run(communityId, userId, role);
}

export function setMemberRole(communityId: number, userId: number, role: Role) {
  db.prepare('UPDATE community_members SET role = ? WHERE community_id = ? AND user_id = ?').run(role, communityId, userId);
}

/** Troca (ou tira, com null) o apelido de alguém numa comunidade. */
export function setApelido(communityId: number, userId: number, apelido: string | null) {
  db.prepare('UPDATE community_members SET apelido = ? WHERE community_id = ? AND user_id = ?').run(apelido, communityId, userId);
}

export function removeMember(communityId: number, userId: number) {
  db.prepare('DELETE FROM community_members WHERE community_id = ? AND user_id = ?').run(communityId, userId);
  // Os cargos ficam com a comunidade: quem volta depois começa sem nenhum, como quem chega pela primeira vez.
  db.prepare('DELETE FROM cargos_dos_membros WHERE community_id = ? AND user_id = ?').run(communityId, userId);
  // Quem sai do time devolve a camiseta. Fica AQUI, e não em cada rota que remove alguém, porque
  // sair de uma comunidade acontece por vários caminhos — pedido próprio, expulsão, conta excluída —
  // e um deles esqueceria. O sintoma seria mudo: a pessoa continuaria exibindo o selo de uma
  // comunidade de que não faz mais parte, e nada daria erro.
  db.prepare('UPDATE users SET selo_comunidade = NULL WHERE id = ? AND selo_comunidade = ?').run(userId, communityId);
}

export function listCommunityMembers(communityId: number): CommunityMember[] {
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.nome_exibicao AS nomeDeExibicao, u.is_admin AS isAdmin, u.is_owner AS isOwner, u.avatar_version AS avatarVersion, u.avatar_animado AS avatarAnimado, u.avatar_pronto AS avatarPronto, u.coelho,
              u.name_color AS nameColor, u.banner, u.moldura, u.name_effect AS nameEffect, u.name_font AS nameFont, u.vitrine, u.accepted_ideas AS acceptedIdeas, m.role, m.silenciado_ate AS silenciadoAte, m.apelido
       FROM community_members m JOIN users u ON u.id = m.user_id
       WHERE m.community_id = ? ORDER BY u.id`,
    )
    .all(communityId) as unknown as (UserRow & { role: Role; silenciadoAte: string | null; apelido: string | null })[];
  const cargos = cargosDosMembros(communityId);
  const agora = Date.now();
  return rows.map((row) => ({
    ...toUser(row)!,
    role: row.role,
    cargos: cargos.get(row.id) ?? [],
    // Só o silêncio que ainda vale: o vencido some sozinho, sem ninguém precisar tirar.
    silenciadoAte: row.silenciadoAte && Date.parse(row.silenciadoAte) > agora ? row.silenciadoAte : null,
    apelido: row.apelido ?? null,
  }));
}

/** Comunidades de que a pessoa participa, só os ids (para as salas do socket). */
export function communityIdsForUser(userId: number): number[] {
  return (db.prepare('SELECT community_id AS id FROM community_members WHERE user_id = ?').all(userId) as { id: number }[]).map(
    (row) => row.id,
  );
}

const userColumns =
  'id, username, nome_exibicao AS nomeDeExibicao, is_admin AS isAdmin, is_owner AS isOwner, avatar_version AS avatarVersion, avatar_animado AS avatarAnimado, avatar_pronto AS avatarPronto, coelho, name_color AS nameColor, banner, moldura, name_effect AS nameEffect, name_font AS nameFont, vitrine, accepted_ideas AS acceptedIdeas, temporario_ate AS temporarioAte, ' +
  // O selo vestido, resolvido aqui mesmo. Guarda-se o NÚMERO da comunidade e não uma cópia do selo:
  // quando ela troca o dela, o de quem veste troca junto, sem ninguém precisar reescolher.
  '(SELECT selo_texto FROM communities c WHERE c.id = users.selo_comunidade) AS seloTexto, ' +
  '(SELECT selo_icone FROM communities c WHERE c.id = users.selo_comunidade) AS seloIcone, ' +
  '(SELECT selo_cor   FROM communities c WHERE c.id = users.selo_comunidade) AS seloCor';

type UserRow = {
  id: number;
  username: string;
  nomeDeExibicao: string | null;
  isAdmin: number;
  isOwner: number;
  avatarVersion: number | null;
  avatarAnimado: number | null;
  avatarPronto: number | null;
  coelho: string | null;
  nameColor: string | null;
  banner: string | null;
  moldura: string | null;
  nameEffect: string | null;
  nameFont: string | null;
  vitrine: string | null;
  acceptedIdeas: number;
  seloTexto: string | null;
  seloIcone: string | null;
  seloCor: string | null;
  temporarioAte: string | null;
};

function toUser(row: UserRow | undefined): User | undefined {
  return (
    row && {
      id: row.id,
      username: row.username,
      nomeDeExibicao: row.nomeDeExibicao ?? null,
      isAdmin: row.isAdmin === 1,
      isOwner: row.isOwner === 1,
      avatarVersion: row.avatarVersion,
      avatarAnimado: row.avatarVersion !== null && row.avatarAnimado === 1,
      avatarPronto: row.avatarPronto ?? null,
      coelho: row.coelho ?? null,
      nameColor: row.nameColor,
      banner: row.banner,
      moldura: row.moldura,
      nameEffect: row.nameEffect,
      nameFont: row.nameFont ?? null,
      vitrine: lerVitrine(row.vitrine),
      acceptedIdeas: row.acceptedIdeas ?? 0,
      temporarioAte: row.temporarioAte ?? null,
      // As três partes vêm juntas ou nenhuma vem: um selo pela metade não se desenha.
      selo:
        row.seloTexto && row.seloIcone && row.seloCor
          ? { texto: row.seloTexto, icone: row.seloIcone, cor: row.seloCor }
          : null,
    }
  );
}

/** A vitrine é guardada como texto separado por vírgula; aqui ela volta a ser lista. */
function lerVitrine(texto: string | null): string[] {
  return (texto ?? '')
    .split(',')
    .map((codigo) => codigo.trim())
    .filter(Boolean);
}


// ---------------------------------------------------------------------------------------------------
// E-mail: endereço da pessoa e os códigos de uso único
// ---------------------------------------------------------------------------------------------------

/** O e-mail de alguém e se ele já foi confirmado. Fora de `userColumns`: não é assunto de terceiros. */
export function emailDe(userId: number): { email: string | null; verifiedAt: string | null } {
  const row = db.prepare('SELECT email, email_verified_at AS verifiedAt FROM users WHERE id = ?').get(userId) as
    | { email: string | null; verifiedAt: string | null }
    | undefined;
  return row ?? { email: null, verifiedAt: null };
}

export function findUserByEmail(email: string): User | undefined {
  return toUser(db.prepare(`SELECT ${userColumns} FROM users WHERE email = ?`).get(email.trim().toLowerCase()) as never);
}

/** Troca o endereço e o marca como não confirmado: endereço novo começa sempre por confirmar. */
export function definirEmail(userId: number, email: string | null) {
  db.prepare('UPDATE users SET email = ?, email_verified_at = NULL WHERE id = ?').run(email?.trim().toLowerCase() ?? null, userId);
}

export function marcarEmailVerificado(userId: number) {
  db.prepare("UPDATE users SET email_verified_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(userId);
}

export type TipoDeCodigo = 'verificar' | 'recuperar';

/**
 * Guarda o resumo de um código novo e apaga os anteriores do mesmo tipo — pedir outro link invalida o
 * anterior, que é o que a pessoa espera ao clicar em "reenviar".
 */
export function guardarCodigo(userId: number, kind: TipoDeCodigo, tokenHash: string, expiresAt: string) {
  db.prepare('DELETE FROM email_tokens WHERE user_id = ? AND kind = ?').run(userId, kind);
  db.prepare('INSERT INTO email_tokens (user_id, kind, token_hash, expires_at) VALUES (?, ?, ?, ?)').run(
    userId,
    kind,
    tokenHash,
    expiresAt,
  );
}

/**
 * Consome um código: só vale se existir, for do tipo certo, não estiver vencido e não tiver sido usado.
 * Marcar como usado faz parte do mesmo passo, para o mesmo link não servir duas vezes.
 */
export function usarCodigo(kind: TipoDeCodigo, tokenHash: string): number | null {
  const row = db
    .prepare(
      `SELECT id, user_id AS userId FROM email_tokens
       WHERE token_hash = ? AND kind = ? AND used_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    )
    .get(tokenHash, kind) as { id: number; userId: number } | undefined;
  if (!row) return null;
  db.prepare("UPDATE email_tokens SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(row.id);
  return row.userId;
}

// ---------------------------------------------------------------------------------------------------
// Consultas de apoio da moderação e da exportação de dados
// ---------------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------------
// Medidor das leituras de arquivo
// ---------------------------------------------------------------------------------------------------

/**
 * Quem recebe o tempo de cada leitura. Fica como função registrável para o banco não precisar conhecer
 * o módulo de saúde — seria uma dependência circular, já que a saúde consulta o banco.
 */
let anotarLeitura: (ms: number) => void = () => {};
export function aoLerArquivo(fn: (ms: number) => void) {
  anotarLeitura = fn;
}

/**
 * Envolve uma leitura de arquivo guardado no banco e mede quanto tempo ela levou. Como o node:sqlite é
 * síncrono, esse tempo É o tempo que o servidor inteiro ficou surdo: nada de voz nem de chat enquanto
 * durar. É o teto conhecido do projeto, e é isto que avisa quando ele começar a ser alcançado.
 */
function lendoArquivo<T>(consulta: () => T): T {
  const comeco = performance.now();
  try {
    return consulta();
  } finally {
    anotarLeitura(performance.now() - comeco);
  }
}

/**
 * Quanto espaço os arquivos de uma pessoa ocupam, em bytes.
 *
 * Existe porque, com o cadastro aberto, qualquer conta pode subir avatar, emoji, som e anexo — e eles
 * moram no disco da máquina. Sem um teto por pessoa, algumas milhares de contas automáticas enchem o
 * disco, e disco cheio é o Syden parando de aceitar mensagem de todo mundo.
 *
 * **`COALESCE(bytes, length(data))` É O CORAÇÃO DISTO, e sem ele a migração dos arquivos teria
 * desligado a cota em silêncio.** O `length(data)` só sabe medir o que está no banco; linha movida
 * para o disco tem BLOB vazio, e a soma daria ZERO — teto nenhum, sem erro, sem aviso, até alguém
 * encher o disco. A coluna `bytes` existe para isto, e a linha antiga continua medida como sempre.
 */
export function espacoUsado(userId: number): number {
  const somas = [
    'SELECT COALESCE(SUM(COALESCE(bytes, length(data))), 0) AS n FROM avatars WHERE user_id = ?',
    'SELECT COALESCE(SUM(COALESCE(bytes, length(data))), 0) AS n FROM emojis WHERE created_by = ?',
    'SELECT COALESCE(SUM(COALESCE(bytes, length(data))), 0) AS n FROM sounds WHERE created_by = ?',
    'SELECT COALESCE(SUM(COALESCE(bytes, length(data))), 0) AS n FROM karaoke_songs WHERE created_by = ?',
    `SELECT COALESCE(SUM(COALESCE(a.bytes, length(a.data))), 0) AS n
     FROM attachments a JOIN messages m ON m.id = a.message_id WHERE m.user_id = ? AND a.figurinha = 0`,
    // a figurinha conta uma vez, na coleção: mandá-la de novo não ocupa disco (é o mesmo arquivo)
    'SELECT COALESCE(SUM(bytes), 0) AS n FROM figurinhas WHERE user_id = ?',
  ];
  return somas.reduce((total, sql) => total + (db.prepare(sql).get(userId) as { n: number }).n, 0);
}

/** O texto de uma mensagem, para copiar dentro da denúncia antes que ela possa ser apagada. */
export function findMessageContent(id: number): string | null {
  return (db.prepare('SELECT content FROM messages WHERE id = ?').get(id) as { content: string } | undefined)?.content ?? null;
}

/** Quem cuida do Syden, para avisar de uma denúncia nova. */
export function listAdmins(): User[] {
  return (db.prepare(`SELECT ${userColumns} FROM users WHERE is_admin = 1`).all() as UserRow[]).map((row) => toUser(row)!);
}

export function criadaEm(userId: number): string | null {
  return (db.prepare('SELECT created_at AS em FROM users WHERE id = ?').get(userId) as { em: string } | undefined)?.em ?? null;
}

/** Tudo o que a pessoa escreveu, para a exportação dos dados dela. */
export function mensagensDaPessoa(userId: number) {
  return db
    .prepare(
      `SELECT m.id, m.created_at AS quando, m.content AS texto, c.name AS canal, c.community_id AS comunidadeId
       FROM messages m LEFT JOIN channels c ON c.id = m.channel_id
       WHERE m.user_id = ? ORDER BY m.id`,
    )
    .all(userId);
}

/** Quanto tempo a pessoa passou em chamada e transmitindo, que é o que o painel de uso mede sobre ela. */
export function usoDaPessoa(userId: number) {
  return db
    .prepare(
      `SELECT kind AS tipo, COUNT(*) AS vezes, SUM(strftime('%s', COALESCE(ended_at, started_at)) - strftime('%s', started_at)) AS segundos
       FROM usage_sessions WHERE user_id = ? GROUP BY kind`,
    )
    .all(userId);
}

// ---------------------------------------------------------------------------------------------------
// Denúncias
// ---------------------------------------------------------------------------------------------------

export interface Denuncia {
  id: number;
  at: string;
  reporterName: string;
  kind: TipoDeDenuncia;
  targetId: number | null;
  targetName: string | null;
  /** Na de transmissão, há a imagem do momento (servida só a quem cuida do Syden). */
  temImagem: boolean;
  channelId: number | null;
  /** Grave (abuso, aliciamento, exploração de criança ou adolescente): fica no topo e pede a comunicação às autoridades. */
  grave: boolean;
  /** Quando e com que protocolo foi comunicada às autoridades (ECA Digital, arts. 27 e 28). */
  autoridadeEm: string | null;
  autoridadeProtocolo: string | null;
  /** Cópia do que foi denunciado, para o caso de sumir antes de alguém olhar. */
  snapshot: string | null;
  reason: string;
  communityId: number | null;
  status: 'aberta' | 'resolvida';
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolution: string | null;
}

export type TipoDeDenuncia = 'mensagem' | 'pessoa' | 'transmissao' | 'idade';
const denunciaColumns = `id, at, reporter_name AS reporterName, kind, target_id AS targetId, target_name AS targetName,
  snapshot, reason, community_id AS communityId, status, resolved_by AS resolvedBy, resolved_at AS resolvedAt, resolution,
  sha IS NOT NULL AS temImagem, channel_id AS channelId, grave, autoridade_em AS autoridadeEm, autoridade_protocolo AS autoridadeProtocolo`;
const comoDenuncia = (r: unknown) => (r ? ({ ...(r as Denuncia), temImagem: !!(r as { temImagem: unknown }).temImagem, grave: !!(r as { grave: unknown }).grave }) : undefined);

export function criarDenuncia(entrada: {
  reporter: { id: number; username: string };
  kind: TipoDeDenuncia;
  targetId?: number | null;
  targetName?: string | null;
  snapshot?: string | null;
  reason: string;
  communityId?: number | null;
  sha?: string | null;
  channelId?: number | null;
  grave?: boolean;
}): Denuncia {
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO reports (reporter_id, reporter_name, kind, target_id, target_name, snapshot, reason, community_id, sha, channel_id, grave)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      entrada.reporter.id,
      entrada.reporter.username,
      entrada.kind,
      entrada.targetId ?? null,
      entrada.targetName ?? null,
      entrada.snapshot ?? null,
      entrada.reason,
      entrada.communityId ?? null,
      entrada.sha ?? null,
      entrada.channelId ?? null,
      entrada.grave ? 1 : 0,
    );
  return comoDenuncia(db.prepare(`SELECT ${denunciaColumns} FROM reports WHERE id = ?`).get(Number(lastInsertRowid)))!;
}

export function acharDenuncia(id: number): Denuncia | undefined {
  return comoDenuncia(db.prepare(`SELECT ${denunciaColumns} FROM reports WHERE id = ?`).get(id));
}

/** Onde mora a imagem da denúncia de transmissão (só para quem cuida do Syden ver). */
export function imagemDaDenuncia(id: number): string | null {
  return (db.prepare('SELECT sha FROM reports WHERE id = ?').get(id) as { sha: string | null } | undefined)?.sha ?? null;
}

export function marcarDenunciaGrave(id: number, grave: boolean): Denuncia | undefined {
  db.prepare('UPDATE reports SET grave = ? WHERE id = ?').run(grave ? 1 : 0, id);
  return acharDenuncia(id);
}

/** Registra a comunicação às autoridades: o caso grave fica marcado com a data e o protocolo recebido. */
export function registrarComunicacaoAutoridade(id: number, protocolo: string): Denuncia | undefined {
  db.prepare("UPDATE reports SET grave = 1, autoridade_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), autoridade_protocolo = ? WHERE id = ?").run(protocolo, id);
  return acharDenuncia(id);
}

export function listarDenuncias(status?: 'aberta' | 'resolvida'): Denuncia[] {
  // as graves primeiro: são as que têm prazo (remover e comunicar)
  const sql = `SELECT ${denunciaColumns} FROM reports ${status ? 'WHERE status = ?' : ''} ORDER BY grave DESC, id DESC LIMIT 300`;
  return (status ? db.prepare(sql).all(status) : db.prepare(sql).all()).map((r) => comoDenuncia(r)!);
}

export function contarDenunciasAbertas(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM reports WHERE status = 'aberta'").get() as { n: number }).n;
}

export function resolverDenuncia(id: number, quem: string, resolucao: string): Denuncia | undefined {
  db.prepare(
    "UPDATE reports SET status = 'resolvida', resolved_by = ?, resolution = ?, resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = 'aberta'",
  ).run(quem, resolucao, id);
  return acharDenuncia(id);
}

/** Quantas denúncias esta pessoa já abriu hoje: quem denuncia tudo o tempo todo também é um problema. */
export function denunciasDeHoje(userId: number): number {
  return (
    db
      .prepare("SELECT COUNT(*) AS n FROM reports WHERE reporter_id = ? AND at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')")
      .get(userId) as { n: number }
  ).n;
}

// ---------------------------------------------------------------------------------------------------
// Registro de auditoria
// ---------------------------------------------------------------------------------------------------

export interface LinhaDeAuditoria {
  id: number;
  at: string;
  actorId: number | null;
  actorName: string;
  action: string;
  target: string | null;
  communityId: number | null;
  detail: string | null;
}

export function registrarAuditoria(entrada: {
  actor: { id: number; username: string };
  action: string;
  target?: string;
  /** O número de quem (ou do canal) sofreu a ação: o registro da comunidade lê o nome por ele, na hora. */
  targetId?: number | null;
  communityId?: number | null;
  detail?: string;
}) {
  db.prepare('INSERT INTO audit_log (actor_id, actor_name, action, target, target_id, community_id, detail) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    entrada.actor.id,
    entrada.actor.username,
    entrada.action,
    entrada.target ?? null,
    entrada.targetId ?? null,
    entrada.communityId ?? null,
    entrada.detail ?? null,
  );
}

export function lerAuditoria(limite = 200): LinhaDeAuditoria[] {
  return db
    .prepare(
      `SELECT id, at, actor_id AS actorId, actor_name AS actorName, action, target, community_id AS communityId, detail
       FROM audit_log ORDER BY id DESC LIMIT ?`,
    )
    .all(Math.min(Math.max(limite, 1), 500)) as unknown as LinhaDeAuditoria[];
}

// ---------------------------------------------------------------------------------------------------
// O REGISTRO DE MODERAÇÃO DA COMUNIDADE (23/11/2026, pelo mapa das permissões do Discord: o "registro de auditoria" dele)
//
// É a mesma tabela da auditoria de quem cuida do Syden, filtrada pela comunidade e só nas ações de moderação dela. O que
// quem administra vê: quem fez, o quê, sobre quem ou o quê, e quando. Os NOMES são lidos na hora pelos números (o
// target_id), como na estante de troféus: quem excluiu a conta aparece como "Conta excluída", e o nome guardado por
// extenso fica só na auditoria geral. Nunca o texto de uma mensagem apagada: só de quem era e em que canal.
// ---------------------------------------------------------------------------------------------------

addColumnIfMissing('audit_log', 'target_id', 'INTEGER');
db.exec('CREATE INDEX IF NOT EXISTS idx_audit_comunidade ON audit_log(community_id, id DESC)');

/** As ações que entram no registro da comunidade, e se o alvo é uma PESSOA (o nome lido pelo número) ou um canal. */
export const ACOES_DO_REGISTRO: Record<string, 'pessoa' | 'canal' | 'nada'> = {
  'membro.removido': 'pessoa',
  'membro.banido': 'pessoa',
  'membro.desbanido': 'pessoa',
  'membro.advertido': 'pessoa',
  'membro.silenciado': 'pessoa',
  'membro.silencio-tirado': 'pessoa',
  'membro.admin-dado': 'pessoa',
  'membro.admin-tirado': 'pessoa',
  'cargo.dado': 'pessoa',
  'cargo.tirado': 'pessoa',
  'microfone.travado': 'pessoa',
  'microfone.liberado': 'pessoa',
  'transmissao.cortada': 'pessoa',
  'mensagem.apagada': 'pessoa',
  'moderacao.mensagem': 'pessoa',
  'mensagem.fixada': 'pessoa',
  'mensagem.desafixada': 'pessoa',
  'canal.criado': 'canal',
  'canal.renomeado': 'canal',
  'canal.apagado': 'canal',
  'canal.restaurado': 'canal',
  'canal.modo-lento': 'canal',
  'canal.avisos-ligado': 'canal',
  'canal.avisos-desligado': 'canal',
  'automod.regras': 'nada',
  'convite.trocado': 'nada',
  'convites.pausados': 'nada',
  'convites.pausa-automatica': 'nada',
  'convites.reabertos': 'nada',
};

/** Quantas entradas o registro manda por vez. */
export const REGISTRO_POR_PAGINA = 50;

export interface PessoaDoRegistro {
  id: number;
  nome: string;
}

export interface EntradaDoRegistro {
  id: number;
  at: string;
  acao: string;
  /** Null: a conta foi excluída (ou a ação foi de quem cuida do Syden, ver peloSyden). */
  quem: PessoaDoRegistro | null;
  /** A ação veio de quem cuida do Syden, e não de alguém da comunidade: o nome não aparece. */
  peloSyden: boolean;
  /** Sobre quem foi a ação (nas ações de pessoa). Null: a conta foi excluída. */
  alvo: PessoaDoRegistro | null;
  /** O nome do canal (nas ações de canal e de mensagem). No renomear, o nome de antes. */
  canal: string | null;
  /** O que mais a ação diz: o nome novo do canal, os minutos do silêncio, os segundos do modo lento, o nome do cargo. */
  detalhe: string | null;
}

const ACOES_DE_MENSAGEM = ['mensagem.apagada', 'mensagem.fixada', 'mensagem.desafixada'];
const ACOES_COM_DETALHE = ['convites.pausa-automatica', 'canal.renomeado', 'canal.modo-lento', 'membro.silenciado', 'cargo.dado', 'cargo.tirado'];

/** As ações de moderação desta comunidade, da mais nova para a mais antiga; `antes` pagina pelo id. */
export function registroDaComunidade(communityId: number, antes?: number): EntradaDoRegistro[] {
  const acoes = Object.keys(ACOES_DO_REGISTRO);
  const linhas = db
    .prepare(
      `SELECT id, at, actor_id AS actorId, action, target, target_id AS targetId, detail FROM audit_log
       WHERE community_id = ? AND action IN (${acoes.map(() => '?').join(', ')}) ${antes ? 'AND id < ?' : ''}
         AND NOT (action = 'moderacao.mensagem' AND target_id IS NULL) -- as de antes não diziam de quem era a mensagem
       ORDER BY id DESC LIMIT ?`,
    )
    .all(communityId, ...acoes, ...(antes ? [antes] : []), REGISTRO_POR_PAGINA) as unknown as {
    id: number;
    at: string;
    actorId: number | null;
    action: string;
    target: string | null;
    targetId: number | null;
    detail: string | null;
  }[];
  const porId = db.prepare('SELECT id, COALESCE(nome_exibicao, username) AS nome FROM users WHERE id = ?');
  // As linhas de antes do registro (sem target_id) guardavam o nome de usuário: a conta é achada por ele, se ainda existe.
  const porNome = db.prepare('SELECT id, COALESCE(nome_exibicao, username) AS nome FROM users WHERE username = ?');
  const pessoa = (id: number | null) => (id === null ? null : ((porId.get(id) as PessoaDoRegistro | undefined) ?? null));
  return linhas.map((l) => {
    const tipo = ACOES_DO_REGISTRO[l.action];
    const peloSyden = l.action === 'moderacao.mensagem' || l.action === 'convites.pausa-automatica';
    let alvo: PessoaDoRegistro | null = null;
    if (tipo === 'pessoa') {
      if (l.targetId !== null) alvo = pessoa(l.targetId);
      else if (l.target) alvo = (porNome.get(l.target) as PessoaDoRegistro | undefined) ?? null;
    }
    let detalhe = ACOES_COM_DETALHE.includes(l.action) ? l.detail : null;
    // O silêncio guarda "30 min" (é o que a auditoria geral mostra): o registro manda só o número.
    if (l.action === 'membro.silenciado' && detalhe) detalhe = detalhe.replace(/\D.*$/, '');
    return {
      id: l.id,
      at: l.at,
      acao: l.action,
      quem: peloSyden ? null : pessoa(l.actorId),
      peloSyden,
      alvo: alvo ? { id: alvo.id, nome: alvo.nome } : null,
      // Canal: o nome (o de antes, no renomear) mora no target. Mensagem: o canal mora no detail.
      canal: tipo === 'canal' ? l.target : ACOES_DE_MENSAGEM.includes(l.action) ? l.detail : null,
      detalhe,
    };
  });
}

// ---------------------------------------------------------------------------------------------------
// Inventário: o que cada pessoa tem
// ---------------------------------------------------------------------------------------------------

export interface ItemDaPessoa {
  code: string;
  grantedAt: string;
  reason: string | null;
  /** Nulo enquanto ela não viu a tela de destaque deste item. */
  revealedAt: string | null;
}

const itemColumns = 'code, granted_at AS grantedAt, reason, revealed_at AS revealedAt';

export function itensDaPessoa(userId: number): ItemDaPessoa[] {
  return db
    .prepare(`SELECT ${itemColumns} FROM user_items WHERE user_id = ? ORDER BY granted_at, code`)
    .all(userId) as unknown as ItemDaPessoa[];
}

export function temItem(userId: number, code: string): boolean {
  return db.prepare('SELECT 1 FROM user_items WHERE user_id = ? AND code = ?').get(userId, code) !== undefined;
}

/**
 * Dá um item a alguém. Devolve false se a pessoa já tinha — assim a conferência pode rodar toda vez que
 * ela entra, sem medo de dar o mesmo presente duas vezes.
 */
export function darItem(userId: number, code: string, reason: string): boolean {
  if (temItem(userId, code)) return false;
  db.prepare('INSERT INTO user_items (user_id, code, reason) VALUES (?, ?, ?)').run(userId, code, reason);
  return true;
}

/** Os que ainda não passaram pela tela de destaque, na ordem em que foram ganhos: é a fila. */
export function itensPorRevelar(userId: number): ItemDaPessoa[] {
  return db
    .prepare(`SELECT ${itemColumns} FROM user_items WHERE user_id = ? AND revealed_at IS NULL ORDER BY granted_at, code`)
    .all(userId) as unknown as ItemDaPessoa[];
}

export function marcarRevelado(userId: number, code: string) {
  db.prepare(
    "UPDATE user_items SET revealed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ? AND code = ? AND revealed_at IS NULL",
  ).run(userId, code);
}

/**
 * Troca a vitrine da pessoa. Só entram códigos que ela realmente tem — mandar um código qualquer pela API
 * não vira insígnia no perfil de ninguém.
 */
export function definirVitrine(userId: number, codigos: string[]): string[] {
  const tem = new Set(itensDaPessoa(userId).map((item) => item.code));
  const validos = [...new Set(codigos)].filter((codigo) => tem.has(codigo));
  db.prepare('UPDATE users SET vitrine = ? WHERE id = ?').run(validos.join(',') || null, userId);
  return validos;
}

/** Põe o item na vitrine se ainda houver espaço: insígnia recém-ganha aparece sem precisar configurar. */
export function exibirSeCouber(userId: number, code: string, limite: number) {
  const atual = lerVitrine(
    (db.prepare('SELECT vitrine FROM users WHERE id = ?').get(userId) as { vitrine: string | null } | undefined)?.vitrine ?? null,
  );
  if (atual.includes(code) || atual.length >= limite) return;
  db.prepare('UPDATE users SET vitrine = ? WHERE id = ?').run([...atual, code].join(','), userId);
}

// ---------------------------------------------------------------------------------------------------
// Ideias da tela inicial
// ---------------------------------------------------------------------------------------------------

export interface Suggestion {
  id: number;
  userId: number;
  messageId: number;
  content: string;
  accepted: boolean;
}

/** Guarda que aquela mensagem da conversa é uma ideia, para depois poder ser acolhida. */
export function createSuggestion(userId: number, messageId: number, content: string): number {
  const info = db
    .prepare('INSERT INTO suggestions (user_id, message_id, content) VALUES (?, ?, ?)')
    .run(userId, messageId, content);
  return Number(info.lastInsertRowid);
}

export function findSuggestion(id: number): Suggestion | undefined {
  const row = db
    .prepare('SELECT id, user_id AS userId, message_id AS messageId, content, accepted_at AS acceptedAt FROM suggestions WHERE id = ?')
    .get(id) as unknown as { id: number; userId: number; messageId: number; content: string; acceptedAt: string | null } | undefined;
  return row && { id: row.id, userId: row.userId, messageId: row.messageId, content: row.content, accepted: row.acceptedAt !== null };
}

/**
 * O joinha do dono: a ideia passa a valer e a pessoa ganha mais uma no contador da medalha. Devolve
 * false se ela já tinha sido acolhida antes, para não contar duas vezes num clique repetido.
 */
export function acceptSuggestion(id: number): boolean {
  const info = db
    .prepare("UPDATE suggestions SET accepted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND accepted_at IS NULL")
    .run(id);
  if (info.changes === 0) return false;
  db.prepare('UPDATE users SET accepted_ideas = accepted_ideas + 1 WHERE id = (SELECT user_id FROM suggestions WHERE id = ?)').run(id);
  return true;
}

/** Ideias acolhidas que a pessoa ainda não viu comemorar — é o que faz o confete cair ao abrir o app. */
export function suggestionsToCelebrate(userId: number): { id: number; content: string }[] {
  return db
    .prepare('SELECT id, content FROM suggestions WHERE user_id = ? AND accepted_at IS NOT NULL AND celebrated_at IS NULL ORDER BY id')
    .all(userId) as unknown as { id: number; content: string }[];
}

/** O confete já caiu: não cai de novo. */
export function markCelebrated(id: number, userId: number) {
  db.prepare(
    "UPDATE suggestions SET celebrated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND user_id = ?",
  ).run(id, userId);
}
export function findUserByName(username: string) {
  const row = db
    .prepare(`SELECT ${userColumns}, password_hash AS passwordHash FROM users WHERE username = ?`)
    .get(username) as (UserRow & { passwordHash: string }) | undefined;
  return row && { ...toUser(row)!, passwordHash: row.passwordHash };
}

/** O dono do Syden: é para ele que vão as sugestões mandadas pela tela inicial. */
export function findOwner(): User | undefined {
  return toUser(db.prepare(`SELECT ${userColumns} FROM users WHERE is_owner = 1`).get() as UserRow | undefined);
}

export function setAvatar(userId: number, avatar: { mime: string; data: Buffer } | null): User {
  if (avatar) {
    const no = aoDisco(avatar.data);
    guardarAvatarAnterior(userId, no.sha);
    db.prepare(
      `INSERT INTO avatars (user_id, mime, data, sha, bytes) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET mime = excluded.mime, data = excluded.data, sha = excluded.sha, bytes = excluded.bytes`,
    ).run(userId, avatar.mime, SEM_BYTES, no.sha, no.bytes);
    db.prepare('UPDATE users SET avatar_version = ?, avatar_animado = ?, avatar_pronto = NULL WHERE id = ?').run(Date.now(), imagemAnimada(avatar.mime, avatar.data) ? 1 : 0, userId);
  } else {
    guardarAvatarAnterior(userId);
    db.prepare('DELETE FROM avatars WHERE user_id = ?').run(userId);
    db.prepare('UPDATE users SET avatar_version = NULL, avatar_pronto = NULL WHERE id = ?').run(userId);
  }
  return findUserById(userId)!;
}

/** Quantos coelhos prontos existem (web/public/avatares/coelho-01..16.png). */
export const COELHOS_PRONTOS = 16;

/** Veste um coelho pronto. A foto enviada, se havia, sai: o avatar é um ou outro. */
export function setAvatarPronto(userId: number, numero: number): User {
  guardarAvatarAnterior(userId);
  db.prepare('DELETE FROM avatars WHERE user_id = ?').run(userId);
  // o coelho do criador sai junto: na cena, quem escolheu um pronto aparece com a receita dele (PRESETS, coelho-receita.ts)
  db.prepare('UPDATE users SET avatar_version = NULL, avatar_pronto = ?, coelho = NULL WHERE id = ?').run(numero, userId);
  return findUserById(userId)!;
}

/**
 * GUARDA O COELHO DO CRIADOR (10/11/2026). `codigo` já vem conferido e canônico (coelho-receita.ts). Com `pronto` (a
 * pessoa escolheu uma das 16 sugestões e não mexeu nela), o avatar é o desenho pronto daquele número, como antes; sem ele,
 * o avatar passa a ser o próprio coelho montado. Nos dois casos a foto de agora, se havia, vai para os anteriores.
 */
export function setCoelho(userId: number, codigo: string, pronto: number | null): User {
  guardarAvatarAnterior(userId);
  db.prepare('DELETE FROM avatars WHERE user_id = ?').run(userId);
  db.prepare('UPDATE users SET avatar_version = NULL, avatar_pronto = ?, coelho = ? WHERE id = ?').run(pronto, codigo, userId);
  return findUserById(userId)!;
}

/**
 * O COELHO DE ALGUÉM NOS JOGOS (10/11/2026, pedido dele: "um ecossistema integrado"): a receita do criador ("SYD1-…"),
 * quando há; senão o número do coelho pronto; senão null (o mascote). O site tira dela as cores do pelo e da roupa
 * (web/src/coelho/cores.ts, coresDoJogador), e os jogos pintam o coelho com elas, como faziam com o número.
 */
export type AvatarDoJogo = number | string | null;
export function avatarDoJogo(userId: number): AvatarDoJogo {
  const u = findUserById(userId);
  return u ? (u.coelho ?? u.avatarPronto ?? null) : null;
}

/** Quantos coelhos a pessoa guarda em "Meus coelhos". */
export const COELHOS_SALVOS_MAXIMO = 12;

export function coelhosSalvos(userId: number): { nome: string; codigo: string }[] {
  const linha = db.prepare('SELECT coelhos_salvos AS v FROM users WHERE id = ?').get(userId) as { v: string | null } | undefined;
  try {
    const lista = JSON.parse(linha?.v ?? '[]') as unknown;
    return Array.isArray(lista) ? (lista as { nome: string; codigo: string }[]) : [];
  } catch {
    return [];
  }
}

/** Guarda a lista já conferida (media-routes.ts confere cada código e cada nome). */
export function guardarCoelhosSalvos(userId: number, lista: { nome: string; codigo: string }[]) {
  db.prepare('UPDATE users SET coelhos_salvos = ? WHERE id = ?').run(lista.length ? JSON.stringify(lista) : null, userId);
}

// ---------- OS AVATARES ANTERIORES (09/11/2026, pedido dele) ----------
//
// "Se eu altero o avatar, não consigo escolher o antigo; no meu caso era um GIF. Seria legal mostrar o histórico dos últimos
// 5 para resgatar." Quem troca a foto (ou o GIF) por outra, por um coelho pronto ou por nada guarda a de antes aqui, até 5
// por pessoa, a mais nova primeiro. Só o sha aponta o arquivo, que já está no disco (a vassoura de órfãos lê esta tabela).
// Quem pode ver: só a dona, pela chave no endereço (como a figurinha: <img> não manda o login). O Shield que derruba a
// imagem a tira daqui também, e excluir a conta apaga o histórico. Voltar a um anterior não confere de novo no Shield: a
// imagem já passou pela conferência ao subir, e a reconferência periódica a alcança pelo sha.
db.exec(`
  CREATE TABLE IF NOT EXISTS avatares_anteriores (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    chave      TEXT NOT NULL,
    sha        TEXT NOT NULL,
    mime       TEXT NOT NULL,
    bytes      INTEGER NOT NULL,
    animado    INTEGER NOT NULL DEFAULT 0,
    guardado   INTEGER NOT NULL,
    UNIQUE (user_id, sha)
  );
  CREATE INDEX IF NOT EXISTS idx_avatares_anteriores_sha ON avatares_anteriores(sha);
`);

/** Quantos avatares anteriores cada pessoa guarda. */
export const AVATARES_ANTERIORES = 5;

export interface AvatarAnterior {
  id: number;
  chave: string;
  mime: string;
  animado: boolean;
  /** quando deixou de ser o avatar (ms) */
  guardado: number;
}

/** Leva o avatar de agora (se é uma foto guardada no disco, e não o mesmo arquivo que vai entrar) para o histórico. */
function guardarAvatarAnterior(userId: number, shaQueEntra?: string) {
  const linha = db
    .prepare('SELECT a.sha, a.mime, a.bytes, a.data, u.avatar_animado AS animado FROM avatars a JOIN users u ON u.id = a.user_id WHERE a.user_id = ?')
    .get(userId) as { sha: string | null; mime: string; bytes: number | null; data: Uint8Array | null; animado: number } | undefined;
  if (shaQueEntra) db.prepare('DELETE FROM avatares_anteriores WHERE user_id = ? AND sha = ?').run(userId, shaQueEntra);
  if (!linha) return;
  // O AVATAR DE ANTES DO DISCO (sha nulo, os bytes ainda no `data`, de quem não trocou desde a migração; ver aoDisco): vai
  // para o disco agora, senão sairia do Syden sem passar pelo histórico (o furo que o teste de 10/11/2026 prende).
  const noDisco = linha.sha && linha.bytes !== null ? { sha: linha.sha, bytes: linha.bytes } : linha.data?.byteLength ? aoDisco(linha.data) : null;
  if (!noDisco || noDisco.sha === shaQueEntra) return;
  const atual = { ...noDisco, mime: linha.mime, animado: linha.animado };
  db.prepare(
    `INSERT INTO avatares_anteriores (user_id, chave, sha, mime, bytes, animado, guardado) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, sha) DO UPDATE SET guardado = excluded.guardado`,
  ).run(userId, randomBytes(12).toString('hex'), atual.sha, atual.mime, atual.bytes, atual.animado ? 1 : 0, Date.now());
  db.prepare(
    `DELETE FROM avatares_anteriores WHERE user_id = ? AND id NOT IN
       (SELECT id FROM avatares_anteriores WHERE user_id = ? ORDER BY guardado DESC, id DESC LIMIT ?)`,
  ).run(userId, userId, AVATARES_ANTERIORES);
}

export function avataresAnteriores(userId: number): AvatarAnterior[] {
  return (
    db
      .prepare('SELECT id, chave, mime, animado, guardado FROM avatares_anteriores WHERE user_id = ? ORDER BY guardado DESC, id DESC')
      .all(userId) as unknown as (Omit<AvatarAnterior, 'animado'> & { animado: number })[]
  ).map((a) => ({ ...a, animado: !!a.animado }));
}

export function arquivoDoAvatarAnterior(id: number, chave: string): ArquivoGuardado | undefined {
  return db.prepare('SELECT mime, sha, bytes FROM avatares_anteriores WHERE id = ? AND chave = ?').get(id, chave) as ArquivoGuardado | undefined;
}

/** Volta a um avatar anterior; o de agora vai para o histórico no lugar dele. undefined se não é da pessoa. */
export function voltarAoAvatarAnterior(userId: number, id: number): User | undefined {
  const a = db.prepare('SELECT sha, mime, bytes, animado FROM avatares_anteriores WHERE id = ? AND user_id = ?').get(id, userId) as
    | { sha: string; mime: string; bytes: number; animado: number }
    | undefined;
  if (!a) return undefined;
  guardarAvatarAnterior(userId, a.sha);
  db.prepare(
    `INSERT INTO avatars (user_id, mime, data, sha, bytes) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET mime = excluded.mime, data = excluded.data, sha = excluded.sha, bytes = excluded.bytes`,
  ).run(userId, a.mime, SEM_BYTES, a.sha, a.bytes);
  db.prepare('UPDATE users SET avatar_version = ?, avatar_animado = ?, avatar_pronto = NULL WHERE id = ?').run(Date.now(), a.animado, userId);
  return findUserById(userId)!;
}

export function apagarAvatarAnterior(userId: number, id: number): boolean {
  return db.prepare('DELETE FROM avatares_anteriores WHERE id = ? AND user_id = ?').run(id, userId).changes > 0;
}

/** Cor do nome e fundo do perfil. Passar null em qualquer um dos dois volta ao padrão. */
/** Troca (ou tira, com null) o nome de exibição da conta. */
export function setNomeDeExibicao(userId: number, nome: string | null): User {
  db.prepare('UPDATE users SET nome_exibicao = ? WHERE id = ?').run(nome, userId);
  return findUserById(userId)!;
}

export function setProfile(
  userId: number,
  perfil: { nameColor: string | null; banner: string | null; moldura: string | null; nameEffect: string | null; nameFont: string | null },
): User {
  db.prepare('UPDATE users SET name_color = ?, banner = ?, moldura = ?, name_effect = ?, name_font = ? WHERE id = ?').run(
    perfil.nameColor,
    perfil.banner,
    perfil.moldura,
    perfil.nameEffect,
    perfil.nameFont,
    userId,
  );
  return findUserById(userId)!;
}

/** Só os códigos que a pessoa tem no inventário. É o que o guarda-roupa precisa para saber o que liberar. */
export function codigosDoInventario(userId: number): string[] {
  return (db.prepare('SELECT code FROM user_items WHERE user_id = ?').all(userId) as unknown as { code: string }[]).map(
    (linha) => linha.code,
  );
}

export function findAvatar(userId: number) {
  return lendoArquivo(() => db.prepare('SELECT mime, sha, bytes, data FROM avatars WHERE user_id = ?').get(userId)) as
    | ArquivoGuardado
    | undefined;
}



// ---------- Karaokê ----------

export interface KaraokeSong {
  id: number;
  communityId: number;
  title: string;
  artist: string;
  seconds: number;
  lyrics: string;
  createdBy: number | null;
}

const karaokeColumns = 'id, community_id AS communityId, title, artist, seconds, lyrics, created_by AS createdBy';

export function listKaraokeSongs(communityId: number): KaraokeSong[] {
  return db
    .prepare(`SELECT ${karaokeColumns} FROM karaoke_songs WHERE community_id = ? ORDER BY title COLLATE NOCASE`)
    .all(communityId) as unknown as KaraokeSong[];
}

export function findKaraokeSong(id: number): KaraokeSong | undefined {
  return db.prepare(`SELECT ${karaokeColumns} FROM karaoke_songs WHERE id = ?`).get(id) as KaraokeSong | undefined;
}

export function findKaraokeFile(id: number) {
  return lendoArquivo(() => db.prepare('SELECT mime, sha, bytes, data FROM karaoke_songs WHERE id = ?').get(id)) as
    | ArquivoGuardado
    | undefined;
}

export function countKaraokeSongs(communityId: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM karaoke_songs WHERE community_id = ?').get(communityId) as { n: number }).n;
}

export function createKaraokeSong(song: {
  communityId: number;
  title: string;
  artist: string;
  mime: string;
  data: Buffer;
  seconds: number;
  lyrics: string;
  createdBy: number;
}): KaraokeSong {
  const no = aoDisco(song.data);
  const result = db
    .prepare(
      `INSERT INTO karaoke_songs (community_id, title, artist, mime, data, sha, bytes, seconds, lyrics, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(song.communityId, song.title, song.artist, song.mime, SEM_BYTES, no.sha, no.bytes, song.seconds, song.lyrics, song.createdBy);
  return findKaraokeSong(Number(result.lastInsertRowid))!;
}

/*
 * AS VEZES QUE SE CANTOU (19/10/2026, pedido dele): cada música posta para cantar numa sala de voz vira uma linha, com quem
 * a pôs. Serve ao ranking do karaokê na comunidade e às conquistas coletivas do salão. A música apagada não leva as linhas
 * (a comunidade cantou do mesmo jeito); quem exclui a conta leva as dela, e a soma fica em karaoke_de_quem_saiu (sem data
 * e sem nada que leve de volta à pessoa, como o TEMPO DE QUEM SAIU).
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS karaoke_cantadas (
    id           INTEGER PRIMARY KEY,
    community_id INTEGER NOT NULL,
    song_id      INTEGER NOT NULL,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    cantada_em   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS idx_karaoke_cantadas ON karaoke_cantadas(community_id, user_id);
  CREATE TABLE IF NOT EXISTS karaoke_de_quem_saiu (
    community_id INTEGER PRIMARY KEY,
    cantadas     INTEGER NOT NULL DEFAULT 0
  );
`);

/** Quando esta pessoa pôs esta música para cantar pela última vez (null: nunca). É o freio de quem recomeça a música. */
export function ultimaCantada(userId: number, songId: number): string | null {
  return (
    (db.prepare('SELECT MAX(cantada_em) AS em FROM karaoke_cantadas WHERE user_id = ? AND song_id = ?').get(userId, songId) as {
      em: string | null;
    }).em ?? null
  );
}

export function registrarCantada(communityId: number, songId: number, userId: number) {
  db.prepare('INSERT INTO karaoke_cantadas (community_id, song_id, user_id) VALUES (?, ?, ?)').run(communityId, songId, userId);
}

/** O ranking do karaokê: quem mais cantou (só quem ainda é membro), as músicas mais cantadas (só as que existem) e o total. */
export function rankingDoKaraoke(communityId: number, limite = 10) {
  const cantores = db
    .prepare(
      `SELECT k.user_id AS userId, COALESCE(m.apelido, u.nome_exibicao, u.username) AS nome, COUNT(*) AS cantadas
         FROM karaoke_cantadas k
         JOIN community_members m ON m.community_id = k.community_id AND m.user_id = k.user_id
         JOIN users u ON u.id = k.user_id
        WHERE k.community_id = ?
        GROUP BY k.user_id ORDER BY cantadas DESC, MIN(k.id) ASC LIMIT ?`,
    )
    .all(communityId, limite) as { userId: number; nome: string; cantadas: number }[];
  const musicas = db
    .prepare(
      `SELECT s.id AS songId, s.title, s.artist, COUNT(*) AS cantadas
         FROM karaoke_cantadas k JOIN karaoke_songs s ON s.id = k.song_id AND s.community_id = k.community_id
        WHERE k.community_id = ?
        GROUP BY s.id ORDER BY cantadas DESC, MIN(k.id) ASC LIMIT 5`,
    )
    .all(communityId) as { songId: number; title: string; artist: string | null; cantadas: number }[];
  return { cantores, musicas, total: cantadasNaComunidade(communityId) };
}

/** Quantas vezes se cantou na comunidade, contando quem já excluiu a conta. */
export function cantadasNaComunidade(communityId: number): number {
  const n = (sql: string) => (db.prepare(sql).get(communityId) as { n: number }).n;
  return (
    n('SELECT COUNT(*) AS n FROM karaoke_cantadas WHERE community_id = ?') +
    n('SELECT COALESCE(SUM(cantadas), 0) AS n FROM karaoke_de_quem_saiu WHERE community_id = ?')
  );
}

/** Para o "Levar seus dados": quantas vezes a pessoa cantou, por comunidade. */
export function cantadasDe(userId: number): { comunidade: string | null; cantadas: number }[] {
  return db
    .prepare(
      `SELECT c.name AS comunidade, COUNT(*) AS cantadas FROM karaoke_cantadas k
         LEFT JOIN communities c ON c.id = k.community_id WHERE k.user_id = ? GROUP BY k.community_id`,
    )
    .all(userId) as { comunidade: string | null; cantadas: number }[];
}

function guardarCantadasDeQuemSaiu(userId: number) {
  db.prepare(
    `INSERT INTO karaoke_de_quem_saiu (community_id, cantadas)
       SELECT community_id, COUNT(*) FROM karaoke_cantadas WHERE user_id = ? GROUP BY community_id
     ON CONFLICT (community_id) DO UPDATE SET cantadas = cantadas + excluded.cantadas`,
  ).run(userId);
  db.prepare('DELETE FROM karaoke_cantadas WHERE user_id = ?').run(userId);
}

export function deleteKaraokeSong(id: number) {
  db.prepare('DELETE FROM karaoke_songs WHERE id = ?').run(id);
}

// ---------- Pacotes de emojis ----------

export interface EmojiPack {
  id: number;
  name: string;
  description: string;
  icon: string;
  createdBy: number | null;
  authorName: string | null;
  createdAt: string;
  emojiCount: number;
  /** Em quantas comunidades o pacote está instalado. */
  installs: number;
  stars: number | null;
  ratings: number;
  myStars: number | null;
  /** Se ESTA comunidade já tem o pacote. */
  installed: boolean;
}

export interface EmojiPackItem {
  id: number;
  packId: number;
  name: string;
}

const emojiPackColumns = `
  p.id, p.name, p.description, p.icon, p.created_by AS createdBy, p.created_at AS createdAt,
  COALESCE(u.nome_exibicao, u.username) AS authorName,
  (SELECT COUNT(*) FROM emoji_pack_items i WHERE i.pack_id = p.id) AS emojiCount,
  (SELECT COUNT(*) FROM emoji_pack_installs n WHERE n.pack_id = p.id) AS installs,
  (SELECT COUNT(*) FROM emoji_pack_ratings r WHERE r.pack_id = p.id) AS ratings,
  (SELECT AVG(r.stars) FROM emoji_pack_ratings r WHERE r.pack_id = p.id) AS stars,
  (SELECT r.stars FROM emoji_pack_ratings r WHERE r.pack_id = p.id AND r.user_id = ?) AS myStars,
  (SELECT 1 FROM emoji_pack_installs n WHERE n.pack_id = p.id AND n.community_id = ?) AS installed`;

function toEmojiPack(row: Record<string, unknown>): EmojiPack {
  return {
    ...(row as unknown as EmojiPack),
    installed: Boolean(row.installed),
    stars: row.stars === null ? null : Math.round(Number(row.stars) * 10) / 10,
  };
}

/** O catálogo, do mais bem avaliado para o menos. "installed" é em relação à comunidade aberta. */
export function listEmojiPacks(userId: number, communityId: number): EmojiPack[] {
  const rows = db
    .prepare(
      `SELECT ${emojiPackColumns} FROM emoji_packs p LEFT JOIN users u ON u.id = p.created_by
       ORDER BY stars IS NULL, stars DESC, installs DESC, p.name COLLATE NOCASE`,
    )
    .all(userId, communityId) as Record<string, unknown>[];
  return rows.map(toEmojiPack);
}

export function findEmojiPack(id: number, userId: number, communityId: number): EmojiPack | undefined {
  const row = db
    .prepare(`SELECT ${emojiPackColumns} FROM emoji_packs p LEFT JOIN users u ON u.id = p.created_by WHERE p.id = ?`)
    .get(userId, communityId, id) as Record<string, unknown> | undefined;
  return row ? toEmojiPack(row) : undefined;
}

export function emojiPackOwner(id: number) {
  return db.prepare('SELECT created_by AS createdBy FROM emoji_packs WHERE id = ?').get(id) as { createdBy: number | null } | undefined;
}

export function countEmojiPacksCreatedBy(userId: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM emoji_packs WHERE created_by = ?').get(userId) as { n: number }).n;
}

export function createEmojiPack(name: string, description: string, icon: string, createdBy: number): number {
  const result = db
    .prepare('INSERT INTO emoji_packs (name, description, icon, created_by) VALUES (?, ?, ?, ?)')
    .run(name, description, icon, createdBy);
  return Number(result.lastInsertRowid);
}

export function updateEmojiPack(id: number, name: string, description: string, icon: string) {
  db.prepare('UPDATE emoji_packs SET name = ?, description = ?, icon = ? WHERE id = ?').run(name, description, icon, id);
}

export function deleteEmojiPack(id: number) {
  db.prepare('DELETE FROM emoji_packs WHERE id = ?').run(id);
}

export function addEmojiToPack(packId: number, name: string, mime: string, data: Guardavel): number {
  const no = aoDisco(data);
  const result = db
    .prepare('INSERT INTO emoji_pack_items (pack_id, name, mime, data, sha, bytes) VALUES (?, ?, ?, ?, ?, ?)')
    .run(packId, name, mime, SEM_BYTES, no.sha, no.bytes);
  return Number(result.lastInsertRowid);
}

export function listEmojiPackItems(packId: number): EmojiPackItem[] {
  return db
    .prepare('SELECT id, pack_id AS packId, name FROM emoji_pack_items WHERE pack_id = ? ORDER BY name')
    .all(packId) as unknown as EmojiPackItem[];
}

export function findEmojiPackItemFile(id: number) {
  return lendoArquivo(() => db.prepare('SELECT mime, sha, bytes, data FROM emoji_pack_items WHERE id = ?').get(id)) as
    | ArquivoGuardado
    | undefined;
}

/**
 * Põe o pacote numa comunidade: copia cada desenho para os emojis dela. Nome que já existe por lá fica
 * de fora — renomear o emoji de alguém no meio de uma conversa quebraria as mensagens antigas.
 * Devolve o que entrou e o que foi pulado.
 */
export function installEmojiPack(packId: number, communityId: number, installedBy: number): { added: Emoji[]; skipped: string[] } {
  // O desenho é COPIADO POR ENDEREÇO quando já está no disco: as duas linhas apontam para o mesmo
  // arquivo, e instalar o mesmo pacote em dez comunidades não escreve dez vezes a mesma imagem.
  const itens = db
    .prepare('SELECT name, mime, sha, bytes, data FROM emoji_pack_items WHERE pack_id = ? ORDER BY name')
    .all(packId) as { name: string; mime: string; sha: string | null; bytes: number | null; data: Uint8Array }[];
  const added: Emoji[] = [];
  const skipped: string[] = [];
  db.exec('BEGIN');
  try {
    db.prepare('INSERT OR REPLACE INTO emoji_pack_installs (pack_id, community_id, installed_by) VALUES (?, ?, ?)').run(
      packId,
      communityId,
      installedBy,
    );
    for (const item of itens) {
      if (emojiNameTaken(communityId, item.name)) {
        skipped.push(item.name);
        continue;
      }
      const no = aoDisco(daLinha(item));
      const result = db
        .prepare('INSERT INTO emojis (community_id, name, mime, data, sha, bytes, created_by, pack_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(communityId, item.name, item.mime, SEM_BYTES, no.sha, no.bytes, installedBy, packId);
      added.push(findEmoji(Number(result.lastInsertRowid))!);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return { added, skipped };
}

/** Tira o pacote da comunidade: só os emojis que vieram dele. Devolve os ids apagados. */
export function uninstallEmojiPack(packId: number, communityId: number): number[] {
  const ids = (
    db.prepare('SELECT id FROM emojis WHERE community_id = ? AND pack_id = ?').all(communityId, packId) as { id: number }[]
  ).map((row) => row.id);
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM emojis WHERE community_id = ? AND pack_id = ?').run(communityId, packId);
    db.prepare('DELETE FROM emoji_pack_installs WHERE pack_id = ? AND community_id = ?').run(packId, communityId);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return ids;
}

export function rateEmojiPack(packId: number, userId: number, stars: number) {
  db.prepare(
    'INSERT INTO emoji_pack_ratings (pack_id, user_id, stars) VALUES (?, ?, ?) ON CONFLICT(pack_id, user_id) DO UPDATE SET stars = excluded.stars',
  ).run(packId, userId, stars);
}


/**
 * O pacote ganhou um desenho novo depois de já estar instalado por aí. Como cada comunidade guarda a sua
 * cópia dos emojis, o desenho precisa ser levado até elas — senão quem instalou ontem nunca veria o que
 * o autor acrescentou hoje. Nome que já existe na comunidade fica de fora, como na instalação.
 */
export function spreadPackEmoji(packId: number, name: string, mime: string, data: Guardavel): { communityId: number; emoji: Emoji }[] {
  // Leva junto quem instalou o pacote em cada comunidade: o emoji novo fica com o mesmo autor dos
  // outros do pacote, em vez de parecer que veio de fábrica.
  const comunidades = db
    .prepare('SELECT community_id AS communityId, installed_by AS installedBy FROM emoji_pack_installs WHERE pack_id = ?')
    .all(packId) as { communityId: number; installedBy: number | null }[];
  const criados: { communityId: number; emoji: Emoji }[] = [];
  // Uma vez só, fora do laço: são N cópias do MESMO desenho, e com o endereço sendo o conteúdo elas
  // viram N linhas apontando para um arquivo só.
  const no = aoDisco(data);
  db.exec('BEGIN');
  try {
    for (const { communityId, installedBy } of comunidades) {
      if (emojiNameTaken(communityId, name)) continue;
      const result = db
        .prepare('INSERT INTO emojis (community_id, name, mime, data, sha, bytes, created_by, pack_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(communityId, name, mime, SEM_BYTES, no.sha, no.bytes, installedBy, packId);
      criados.push({ communityId, emoji: findEmoji(Number(result.lastInsertRowid))! });
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return criados;
}

/** O caminho de volta: o autor tirou um desenho do pacote, então ele sai das comunidades também. */
export function unspreadPackEmoji(packId: number, name: string): { communityId: number; id: number }[] {
  const alvos = db
    .prepare('SELECT id, community_id AS communityId FROM emojis WHERE pack_id = ? AND name = ?')
    .all(packId, name) as { id: number; communityId: number }[];
  for (const alvo of alvos) db.prepare('DELETE FROM emojis WHERE id = ?').run(alvo.id);
  return alvos;
}

export function findEmojiPackItem(id: number) {
  return db.prepare('SELECT id, pack_id AS packId, name FROM emoji_pack_items WHERE id = ?').get(id) as
    | { id: number; packId: number; name: string }
    | undefined;
}

export function deleteEmojiPackItem(id: number) {
  db.prepare('DELETE FROM emoji_pack_items WHERE id = ?').run(id);
}

export function countEmojiPackItems(packId: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM emoji_pack_items WHERE pack_id = ?').get(packId) as { n: number }).n;
}

/** Os desenhos de uma comunidade, para virarem um pacote novo (o "publicar os meus emojis"). */
export function emojiFilesOfCommunity(communityId: number) {
  return (
    db.prepare('SELECT name, mime, sha, bytes, data FROM emojis WHERE community_id = ? ORDER BY name').all(communityId) as {
      name: string;
      mime: string;
      sha: string | null;
      bytes: number | null;
      data: Uint8Array;
    }[]
  ).map((linha) => ({ name: linha.name, mime: linha.mime, arquivo: daLinha(linha) }));
}

// ---------- Sons ----------

// ---------- Emojis e sons do servidor ----------

const emojiColumns = 'id, community_id AS communityId, name, created_by AS createdBy';

export function listEmojis(communityId: number): Emoji[] {
  return db.prepare(`SELECT ${emojiColumns} FROM emojis WHERE community_id = ? ORDER BY name`).all(communityId) as unknown as Emoji[];
}

export function findEmoji(id: number) {
  return db.prepare(`SELECT ${emojiColumns} FROM emojis WHERE id = ?`).get(id) as Emoji | undefined;
}

export function emojiNameTaken(communityId: number, name: string) {
  return !!db.prepare('SELECT 1 FROM emojis WHERE community_id = ? AND name = ?').get(communityId, name);
}

export function createEmoji(communityId: number, name: string, mime: string, data: Guardavel, createdBy: number | null): Emoji {
  const no = aoDisco(data);
  const result = db
    .prepare('INSERT INTO emojis (community_id, name, mime, data, sha, bytes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(communityId, name, mime, SEM_BYTES, no.sha, no.bytes, createdBy);
  return findEmoji(Number(result.lastInsertRowid))!;
}

export function renameEmoji(id: number, name: string): Emoji {
  db.prepare('UPDATE emojis SET name = ? WHERE id = ?').run(name, id);
  return findEmoji(id)!;
}

export function deleteEmoji(id: number) {
  db.prepare('DELETE FROM emojis WHERE id = ?').run(id);
}

export function findEmojiFile(id: number) {
  return lendoArquivo(() => db.prepare('SELECT mime, sha, bytes, data FROM emojis WHERE id = ?').get(id)) as ArquivoGuardado | undefined;
}

const soundColumns = 'id, community_id AS communityId, pack_id AS packId, name, icon, volume, created_by AS createdBy';

export function listSounds(communityId: number): Sound[] {
  return db.prepare(`SELECT ${soundColumns} FROM sounds WHERE community_id = ? ORDER BY id`).all(communityId) as unknown as Sound[];
}

export function findSound(id: number) {
  return db.prepare(`SELECT ${soundColumns} FROM sounds WHERE id = ?`).get(id) as Sound | undefined;
}

export function createSound(
  communityId: number,
  name: string,
  icon: string,
  mime: string,
  data: Guardavel,
  createdBy: number | null,
): Sound {
  const no = aoDisco(data);
  const result = db
    .prepare('INSERT INTO sounds (community_id, name, icon, mime, data, sha, bytes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(communityId, name, icon, mime, SEM_BYTES, no.sha, no.bytes, createdBy);
  return findSound(Number(result.lastInsertRowid))!;
}

export function updateSound(id: number, name: string, icon: string, volume: number): Sound {
  db.prepare('UPDATE sounds SET name = ?, icon = ?, volume = ? WHERE id = ?').run(name, icon, volume, id);
  return findSound(id)!;
}

/** Leva um som de um pacote para outro. Quem tem o pacote de destino instalado passa a tê-lo. */
export function moverSomDePacote(soundId: number, packId: number): Sound {
  db.prepare('UPDATE sounds SET pack_id = ? WHERE id = ?').run(packId, soundId);
  return findSound(soundId)!;
}

export function deleteSound(id: number) {
  db.prepare('DELETE FROM sounds WHERE id = ?').run(id);
}

export function findSoundFile(id: number) {
  return lendoArquivo(() => db.prepare('SELECT mime, sha, bytes, data FROM sounds WHERE id = ?').get(id)) as ArquivoGuardado | undefined;
}

// ---------- Pacotes de sons ----------

export interface Pack {
  id: number;
  name: string;
  description: string;
  icon: string;
  /** Quem montou o pacote; null nos que vêm de fábrica com o Syden. */
  createdBy: number | null;
  authorName: string | null;
  builtin: boolean;
  createdAt: string;
  soundCount: number;
  /** Quantas pessoas instalaram: o "baixaram" do catálogo. */
  installs: number;
  /** Média das estrelas (null quando ninguém avaliou) e quantas notas formaram a média. */
  stars: number | null;
  ratings: number;
  /** A nota de quem está olhando, e se ele já tem o pacote. */
  myStars: number | null;
  installed: boolean;
}

/** Um som como ele aparece no soundboard de alguém: com o pacote de origem e a marca de favorito. */
export interface BoardSound extends Sound {
  packName: string | null;
  favorite: boolean;
}

const packColumns = `
  p.id, p.name, p.description, p.icon, p.created_by AS createdBy, p.builtin, p.created_at AS createdAt,
  COALESCE(u.nome_exibicao, u.username) AS authorName,
  (SELECT COUNT(*) FROM sounds s WHERE s.pack_id = p.id) AS soundCount,
  (SELECT COUNT(*) FROM pack_installs i WHERE i.pack_id = p.id) AS installs,
  (SELECT COUNT(*) FROM pack_ratings r WHERE r.pack_id = p.id) AS ratings,
  (SELECT AVG(r.stars) FROM pack_ratings r WHERE r.pack_id = p.id) AS stars,
  (SELECT r.stars FROM pack_ratings r WHERE r.pack_id = p.id AND r.user_id = ?) AS myStars,
  (SELECT 1 FROM pack_installs i WHERE i.pack_id = p.id AND i.user_id = ?) AS installed`;

function toPack(row: Record<string, unknown>): Pack {
  return {
    ...(row as unknown as Pack),
    builtin: Boolean(row.builtin),
    installed: Boolean(row.installed),
    stars: row.stars === null ? null : Math.round(Number(row.stars) * 10) / 10,
  };
}

/** Catálogo inteiro, do mais bem avaliado para o menos; sem nota, vale quantas pessoas baixaram. */
export function listPacks(userId: number): Pack[] {
  const rows = db
    .prepare(
      `SELECT ${packColumns} FROM packs p LEFT JOIN users u ON u.id = p.created_by
       ORDER BY stars IS NULL, stars DESC, installs DESC, p.name COLLATE NOCASE`,
    )
    .all(userId, userId) as Record<string, unknown>[];
  return rows.map(toPack);
}

export function findPack(id: number, userId: number): Pack | undefined {
  const row = db
    .prepare(`SELECT ${packColumns} FROM packs p LEFT JOIN users u ON u.id = p.created_by WHERE p.id = ?`)
    .get(userId, userId, id) as Record<string, unknown> | undefined;
  return row ? toPack(row) : undefined;
}

export function findPackByName(name: string) {
  return db.prepare('SELECT id, builtin FROM packs WHERE name = ? COLLATE NOCASE').get(name) as
    | { id: number; builtin: number }
    | undefined;
}

export function createPack(name: string, description: string, icon: string, createdBy: number | null, builtin = false): number {
  const result = db
    .prepare('INSERT INTO packs (name, description, icon, created_by, builtin) VALUES (?, ?, ?, ?, ?)')
    .run(name, description, icon, createdBy, builtin ? 1 : 0);
  return Number(result.lastInsertRowid);
}

/**
 * Os pacotes que vinham de fábrica viram pacotes de uma pessoa: deixam de ser `builtin` e ganham autor. Só
 * pega os que ainda não têm autor, então rodar de novo não faz nada.
 */
export function entregarPacotesDeFabrica(donoId: number) {
  return db.prepare('UPDATE packs SET builtin = 0, created_by = ? WHERE builtin = 1 AND created_by IS NULL').run(donoId).changes;
}

export function updatePack(id: number, name: string, description: string, icon: string) {
  db.prepare('UPDATE packs SET name = ?, description = ?, icon = ? WHERE id = ?').run(name, description, icon, id);
}

export function countPacksCreatedBy(userId: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM packs WHERE created_by = ?').get(userId) as { n: number }).n;
}

export function deletePack(id: number) {
  db.prepare('DELETE FROM packs WHERE id = ?').run(id); // os sons dele saem junto, em cascata
}

export function packSounds(packId: number): Sound[] {
  return db.prepare(`SELECT ${soundColumns} FROM sounds WHERE pack_id = ? ORDER BY id`).all(packId) as unknown as Sound[];
}

export function createPackSound(packId: number, name: string, icon: string, mime: string, data: Guardavel): Sound {
  const no = aoDisco(data);
  const result = db
    .prepare('INSERT INTO sounds (pack_id, name, icon, mime, data, sha, bytes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)')
    .run(packId, name, icon, mime, SEM_BYTES, no.sha, no.bytes);
  return findSound(Number(result.lastInsertRowid))!;
}

/**
 * Os sons dos pacotes que esta pessoa AINDA NÃO instalou, só o que a busca precisa (nome, ícone, pacote).
 * É o que deixa a busca do soundboard responder "não tenho esse som" com "está no pacote tal: instale".
 */
export function sonsDosPacotesQueFaltam(userId: number): { id: number; name: string; icon: string; volume: number; packId: number; packName: string }[] {
  return db
    .prepare(
      `SELECT s.id, s.name, s.icon, s.volume, s.pack_id AS packId, p.name AS packName
       FROM sounds s JOIN packs p ON p.id = s.pack_id
       WHERE s.pack_id NOT IN (SELECT pack_id FROM pack_installs WHERE user_id = ?)
       ORDER BY s.id`,
    )
    .all(userId) as { id: number; name: string; icon: string; volume: number; packId: number; packName: string }[];
}

export function installPack(packId: number, userId: number) {
  db.prepare('INSERT OR IGNORE INTO pack_installs (pack_id, user_id) VALUES (?, ?)').run(packId, userId);
}

export function uninstallPack(packId: number, userId: number) {
  db.prepare('DELETE FROM pack_installs WHERE pack_id = ? AND user_id = ?').run(packId, userId);
}

export function ratePack(packId: number, userId: number, stars: number) {
  db.prepare(
    `INSERT INTO pack_ratings (pack_id, user_id, stars) VALUES (?, ?, ?)
     ON CONFLICT (pack_id, user_id) DO UPDATE SET stars = excluded.stars`,
  ).run(packId, userId, stars);
}

export function clearRating(packId: number, userId: number) {
  db.prepare('DELETE FROM pack_ratings WHERE pack_id = ? AND user_id = ?').run(packId, userId);
}

/**
 * O soundboard de uma pessoa numa comunidade: o que a comunidade enviou mais os pacotes que ela instalou.
 * Os favoritos vêm marcados para a tela colocá-los na frente.
 *
 * CADA ÁUDIO APARECE UMA VEZ SÓ (11/10/2026, relato: "Por favor, me ajuda" e "Me ajuda (de novo)" lado a
 * lado, o mesmo som). O arquivo é guardado pelo conteúdo, então o mesmo áudio tem o mesmo sha — vindo de
 * dois pacotes, de um pacote e da comunidade, ou enviado duas vezes antes desta regra. Fica o favoritado,
 * se um deles for; senão, o primeiro na ordem da lista. Nada é apagado: some só a repetição da tela.
 * Linha antiga ainda sem sha (de antes de os arquivos irem para o disco) não tem como ser comparada.
 */
export function boardSounds(communityId: number, userId: number): BoardSound[] {
  const rows = db
    .prepare(
      `SELECT s.id, s.community_id AS communityId, s.pack_id AS packId, s.name, s.icon, s.volume, s.created_by AS createdBy,
              s.sha, p.name AS packName,
              (SELECT 1 FROM favorite_sounds f WHERE f.sound_id = s.id AND f.user_id = ?) AS favorite
       FROM sounds s
       LEFT JOIN packs p ON p.id = s.pack_id
       WHERE s.community_id = ?
          OR s.pack_id IN (SELECT pack_id FROM pack_installs WHERE user_id = ?)
       ORDER BY s.pack_id IS NOT NULL, p.name COLLATE NOCASE, s.id`,
    )
    .all(userId, communityId, userId) as Record<string, unknown>[];
  const lista: BoardSound[] = [];
  const ondeEsta = new Map<string, number>();
  for (const { sha, ...row } of rows) {
    const som = { ...(row as unknown as BoardSound), favorite: Boolean(row.favorite) };
    const jaVisto = typeof sha === 'string' ? ondeEsta.get(sha) : undefined;
    if (jaVisto === undefined) {
      if (typeof sha === 'string') ondeEsta.set(sha, lista.length);
      lista.push(som);
    } else if (som.favorite && !lista[jaVisto].favorite) {
      lista[jaVisto] = som; // o favoritado é o que a pessoa procura
    }
  }
  return lista;
}

/**
 * Um som da comunidade com exatamente este áudio, se houver. Só os da COMUNIDADE: pacote é de cada
 * pessoa (cada um instala os seus), então o mesmo áudio num pacote meu não impede a comunidade de tê-lo.
 */
export function somDaComunidadeComOAudio(communityId: number, sha: string) {
  return db.prepare('SELECT name FROM sounds WHERE community_id = ? AND sha = ? LIMIT 1').get(communityId, sha) as
    | { name: string }
    | undefined;
}

export function setFavoriteSound(userId: number, soundId: number, favorite: boolean) {
  if (favorite) db.prepare('INSERT OR IGNORE INTO favorite_sounds (user_id, sound_id) VALUES (?, ?)').run(userId, soundId);
  else db.prepare('DELETE FROM favorite_sounds WHERE user_id = ? AND sound_id = ?').run(userId, soundId);
}

export function findUserById(id: number) {
  return toUser(db.prepare(`SELECT ${userColumns} FROM users WHERE id = ?`).get(id) as never);
}

/**
 * A pessoa e o número da sessão dela, numa consulta só. É o que roda a cada pedido autenticado, por isso
 * não são duas idas ao banco. O número da sessão não entra em `userColumns` de propósito: ele é assunto
 * interno do servidor e não precisa ir parar na tela de ninguém.
 */
export function findUserForSession(id: number): { user: User; sessionVersion: number } | undefined {
  const row = db.prepare(`SELECT ${userColumns}, session_version AS sessionVersion FROM users WHERE id = ?`).get(id) as
    | (UserRow & { sessionVersion: number })
    | undefined;
  const user = toUser(row);
  return user && { user, sessionVersion: row!.sessionVersion };
}

/** O número da sessão desta pessoa, para carimbar num token recém-emitido. */
export function sessionVersion(userId: number): number {
  const row = db.prepare('SELECT session_version AS v FROM users WHERE id = ?').get(userId) as { v: number } | undefined;
  return row?.v ?? 1;
}

/** Derruba todas as sessões desta pessoa e devolve o número novo, para quem pediu continuar logado. */
export function bumpSessionVersion(userId: number): number {
  const row = db
    .prepare('UPDATE users SET session_version = session_version + 1 WHERE id = ? RETURNING session_version AS v')
    .get(userId) as { v: number } | undefined;
  // os avisos com o Syden fechado param junto: o aparelho que continuar ligado se registra de novo ao abrir
  db.prepare('DELETE FROM push_aparelhos WHERE user_id = ?').run(userId);
  return row?.v ?? 1;
}

export function findPasswordHash(userId: number) {
  return (db.prepare('SELECT password_hash AS hash FROM users WHERE id = ?').get(userId) as { hash: string }).hash;
}

/** O primeiro cadastro do servidor vira dono e administrador. */
/** `email` e `exigeConfirmacao` vêm do cadastro por senha; o caminho social usa createUserSemSenha. */
export function createUser(username: string, passwordHash: string, email: string | null = null, exigeConfirmacao = false): User {
  const first = !db.prepare('SELECT 1 FROM users WHERE sistema = 0').get();
  const result = db
    .prepare(
      'INSERT INTO users (username, password_hash, is_admin, is_owner, email, exige_confirmacao) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(username, passwordHash, first ? 1 : 0, first ? 1 : 0, email?.trim().toLowerCase() ?? null, exigeConfirmacao ? 1 : 0);
  return findUserById(Number(result.lastInsertRowid))!;
}

/**
 * Falta confirmar o e-mail desta conta para ela poder entrar?
 *
 * Só vale para quem nasceu com a exigência. Conta antiga e conta de provedor respondem false sempre —
 * ver o comentário da coluna, mais acima.
 */
export function precisaConfirmar(userId: number): boolean {
  const linha = db
    .prepare('SELECT exige_confirmacao AS exige, email_verified_at AS confirmadoEm FROM users WHERE id = ?')
    .get(userId) as { exige: number; confirmadoEm: string | null } | undefined;
  return Boolean(linha && linha.exige === 1 && !linha.confirmadoEm);
}

/**
 * Comunidade sem dono (quem criou saiu ou excluiu a conta): o administrador mais antigo assume, ou o membro
 * mais antigo. Comunidade que ficou sem ninguém é apagada, junto com os canais, mensagens, emojis e sons.
 */
export function ensureCommunityOwners() {
  const orphans = db
    .prepare(
      `SELECT c.id FROM communities c
       WHERE NOT EXISTS (SELECT 1 FROM community_members m WHERE m.community_id = c.id AND m.role = 'owner')`,
    )
    .all() as { id: number }[];
  for (const { id } of orphans) {
    const heir = db
      .prepare(
        `SELECT user_id AS userId FROM community_members WHERE community_id = ?
         ORDER BY CASE role WHEN 'admin' THEN 0 ELSE 1 END, joined_at, user_id LIMIT 1`,
      )
      .get(id) as { userId: number } | undefined;
    if (heir) setMemberRole(id, heir.userId, 'owner');
    else deleteCommunity(id);
  }
}

/**
 * Apaga a conta e os dados pessoais dela (mensagens, avatar, histórico de uso). Canais, emojis e sons que a
 * pessoa criou continuam onde estão, sem dono. Cargos que ela tinha passam para outra pessoa (ensureOwner e
 * ensureCommunityOwners).
 */
/**
 * Tira o retrato da conta ANTES de ela sumir, e guarda na caixa-preta.
 *
 * O QUE ENTRA: quem era a pessoa (nome, e-mail, quando entrou, de onde), tudo o que ela escreveu
 * (com o canal, a hora e os arquivos que anexou) e as ideias que mandou. É o que uma autoridade
 * pediria.
 *
 * O QUE NÃO ENTRA: a senha. O hash não prova nada em lugar nenhum e guardá-lo é só risco.
 *
 * OS ARQUIVOS NÃO SÃO COPIADOS, só referenciados pelo sha. Eles já estão em disco, endereçados pelo
 * conteúdo — copiar duplicaria bytes à toa. Em compensação, a VASSOURA DE ÓRFÃOS precisa saber que
 * esta tabela aponta para eles, senão apagaria a prova um dia depois (ver scripts/limpar-orfaos.mjs).
 */
function guardarNaCaixaPreta(userId: number) {
  const pessoa = db
    .prepare('SELECT id, username, nome_exibicao AS nomeDeExibicao, email, created_at AS criadaEm, is_admin AS admin, is_owner AS dono FROM users WHERE id = ?')
    .get(userId) as Record<string, unknown> | undefined;
  if (!pessoa) return;

  const mensagens = db
    .prepare(
      `SELECT m.id, m.channel_id AS canal, m.content AS texto, m.created_at AS quando,
              c.name AS nomeDoCanal, c.community_id AS comunidade
         FROM messages m LEFT JOIN channels c ON c.id = m.channel_id
        WHERE m.user_id = ? ORDER BY m.id`,
    )
    .all(userId) as { id: number }[];

  const anexos = mensagens.length
    ? (db
        .prepare(
          `SELECT message_id AS mensagem, name AS nome, mime, size AS bytes, sha
             FROM attachments WHERE message_id IN (${idList(mensagens.map((m) => m.id))})`,
        )
        .all() as Record<string, unknown>[])
    : [];

  const ideias = db
    .prepare('SELECT id, content AS texto, accepted_at AS acolhidaEm FROM suggestions WHERE user_id = ?')
    .all(userId) as Record<string, unknown>[];

  // as versões anteriores das mensagens editadas (ver O EDITAR MENSAGEM, no fim deste arquivo)
  const versoesAnteriores = versoesDaPessoa(userId);
  const dados = JSON.stringify({ pessoa, mensagens, versoesAnteriores, anexos, ideias }, null, 1);
  db.prepare(
    "INSERT OR REPLACE INTO contas_retidas (user_id, excluida_em, dados) VALUES (?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ?)",
  ).run(userId, dados);
}

/** Quantos dias a caixa-preta segura uma conta excluída. Decisão do Sydenstricker, 02/10/2026. */
export const DIAS_NA_CAIXA_PRETA = 90;

/**
 * Esvazia o que passou dos 90 dias.
 *
 * RODA SOZINHA, na subida do servidor e uma vez por dia. Retenção que depende de alguém lembrar de
 * limpar não é retenção de 90 dias: é retenção para sempre com uma boa intenção escrita ao lado.
 */
export function limparCaixaPreta(): number {
  const { changes } = db
    .prepare("DELETE FROM contas_retidas WHERE excluida_em < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)")
    .run(`-${DIAS_NA_CAIXA_PRETA} days`);
  return Number(changes);
}

/*
 * TEMPO DE QUEM SAIU (19/10/2026, pedido dele). Excluir a conta apaga o histórico de uso da pessoa (a política promete),
 * e com ele sumiam as horas de chamada dela do total da comunidade: um marco já alcançado (o selo das 5 horas de voz, e as
 * conquistas coletivas do salão, quando vierem) podia "desacontecer". Fica só a SOMA, por comunidade e por tipo: sem data,
 * sem sessão e sem nada que leve de volta à pessoa. A janela de dias do panorama do painel não a usa (não tem data).
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS tempo_de_quem_saiu (
    community_id INTEGER NOT NULL,
    kind         TEXT NOT NULL CHECK (kind IN ('voice', 'screen')),
    segundos     INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (community_id, kind)
  );
`);

function guardarTempoDeQuemSaiu(userId: number) {
  db.prepare(
    `INSERT INTO tempo_de_quem_saiu (community_id, kind, segundos)
       SELECT community_id, kind, CAST(SUM(strftime('%s', ended_at) - strftime('%s', started_at)) AS INTEGER)
         FROM usage_sessions WHERE user_id = ? AND community_id IS NOT NULL GROUP BY community_id, kind
     ON CONFLICT (community_id, kind) DO UPDATE SET segundos = segundos + excluded.segundos`,
  ).run(userId);
}

export function deleteAccount(userId: number) {
  db.exec('BEGIN');
  try {
    guardarNaCaixaPreta(userId);
    db.prepare('DELETE FROM messages WHERE user_id = ?').run(userId);
    // O tempo dela continua somado ao total de cada comunidade, só como número (ver TEMPO DE QUEM SAIU).
    guardarTempoDeQuemSaiu(userId);
    guardarCantadasDeQuemSaiu(userId);
    db.prepare('DELETE FROM usage_sessions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM minijogo_jogadores WHERE user_id = ?').run(userId);
    db.prepare('UPDATE minijogo_partidas SET criada_por = NULL WHERE criada_por = ?').run(userId);
    db.prepare('DELETE FROM cinema_segundos WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM avatars WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM avatares_anteriores WHERE user_id = ?').run(userId);
    // O ON DELETE CASCADE já daria conta, mas aqui dentro estão as ANOTAÇÕES QUE A PESSOA ESCREVEU
    // SOBRE OUTRAS — dado pessoal de terceiro. Apagar por efeito indireto de uma configuração que
    // alguém pode desligar sem perceber é frágil demais para esse conteúdo.
    db.prepare('DELETE FROM user_prefs WHERE user_id = ?').run(userId);
    for (const table of ['channels', 'emojis', 'sounds', 'threads']) {
      db.prepare(`UPDATE ${table} SET created_by = NULL WHERE created_by = ?`).run(userId);
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    ensureOwner();
    ensureCommunityOwners();
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function findMessage(id: number) {
  return db
    .prepare(
      `SELECT m.id, m.channel_id AS channelId, m.user_id AS userId, m.thread_id AS threadId, c.community_id AS communityId
       FROM messages m JOIN channels c ON c.id = m.channel_id WHERE m.id = ?`,
    )
    .get(id) as { id: number; channelId: number; userId: number; threadId: number | null; communityId: number | null } | undefined;
}

export function deleteMessage(id: number) {
  db.prepare('DELETE FROM messages WHERE id = ?').run(id);
}

export function updatePassword(userId: number, passwordHash: string) {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
}

const channelColumns =
  'id, community_id AS communityId, name, type, position, created_by AS createdBy, modo_lento AS modoLento, cria_salas AS criaSalas, temporaria, limite, avisos';

export function listChannels(communityId: number) {
  return db
    .prepare(`SELECT ${channelColumns} FROM channels WHERE community_id = ? AND deleted_at IS NULL ORDER BY position, id`)
    .all(communityId) as unknown as Channel[];
}

/**
 * O canal, se ele existe E não está na lixeira.
 *
 * É por aqui que passa todo acesso a canal no servidor, e é o que faz um canal apagado se comportar
 * como canal inexistente: 404 para ler, para escrever e para entrar na voz. Sem isto, "apagado" seria
 * só uma etiqueta e as mensagens continuariam ao alcance de quem soubesse o número.
 */
export function findChannel(id: number) {
  return db.prepare(`SELECT ${channelColumns} FROM channels WHERE id = ? AND deleted_at IS NULL`).get(id) as Channel | undefined;
}

export function createChannel(communityId: number, name: string, type: ChannelType, createdBy: number): Channel {
  const { next } = db
    .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM channels WHERE community_id = ?')
    .get(communityId) as { next: number };
  const result = db
    .prepare('INSERT INTO channels (community_id, name, type, position, created_by) VALUES (?, ?, ?, ?, ?)')
    .run(communityId, name, type, next, createdBy);
  return findChannel(Number(result.lastInsertRowid))!;
}

export function renameChannel(id: number, name: string): Channel {
  db.prepare('UPDATE channels SET name = ? WHERE id = ?').run(name, id);
  return findChannel(id)!;
}

/** Manda o canal para a lixeira: some da tela na hora, e do banco em trinta dias. */
export function deleteChannel(id: number) {
  db.prepare("UPDATE channels SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(id);
}

/** Desfaz. Devolve false quando o canal não está na lixeira (ou já foi varrido de vez). */
export function restaurarCanal(id: number, communityId: number): boolean {
  const info = db
    .prepare('UPDATE channels SET deleted_at = NULL WHERE id = ? AND community_id = ? AND deleted_at IS NOT NULL')
    .run(id, communityId);
  return info.changes > 0;
}

/** O que está na lixeira desta comunidade, do apagado mais recente para o mais antigo. */
export function canaisNaLixeira(communityId: number) {
  return db
    .prepare(
      `SELECT ${channelColumns}, deleted_at AS deletedAt,
              (SELECT COUNT(*) FROM messages m WHERE m.channel_id = channels.id) AS mensagens
       FROM channels WHERE community_id = ? AND deleted_at IS NOT NULL AND temporaria = 0 ORDER BY deleted_at DESC`,
    )
    .all(communityId) as unknown as (Channel & { deletedAt: string; mensagens: number })[];
}

/**
 * A varredura: o que passou do prazo sai de vez, com as mensagens junto.
 *
 * Roda de carona num pedido qualquer, como a limpeza dos estados sociais — um relógio só para isto
 * seria mais uma coisa para lembrar de ligar depois de cada reinício.
 */
export function varrerCanaisApagados(antesDe: string) {
  return db.prepare('DELETE FROM channels WHERE deleted_at IS NOT NULL AND deleted_at < ?').run(antesDe).changes;
}

export function countChannels(communityId: number, type: ChannelType) {
  return (
    db
      .prepare('SELECT COUNT(*) AS n FROM channels WHERE community_id = ? AND type = ? AND deleted_at IS NULL')
      .get(communityId, type) as { n: number }
  ).n;
}

// ---------- Conversas privadas (direta e em grupo) ----------

export function isChannelMember(channelId: number, userId: number) {
  return db.prepare('SELECT 1 FROM channel_members WHERE channel_id = ? AND user_id = ?').get(channelId, userId) !== undefined;
}

export function channelMemberIds(channelId: number): number[] {
  return (db.prepare('SELECT user_id AS id FROM channel_members WHERE channel_id = ?').all(channelId) as { id: number }[]).map(
    (row) => row.id,
  );
}

export function addChannelMember(channelId: number, userId: number) {
  db.prepare('INSERT OR IGNORE INTO channel_members (channel_id, user_id) VALUES (?, ?)').run(channelId, userId);
}

export function removeChannelMember(channelId: number, userId: number) {
  db.prepare('DELETE FROM channel_members WHERE channel_id = ? AND user_id = ?').run(channelId, userId);
}

/** Cria a conversa (sem nome = conversa direta; com nome = grupo) já com todo mundo dentro. */
export function createDirectChannel(name: string, createdBy: number, userIds: number[]): Channel {
  const result = db
    .prepare("INSERT INTO channels (community_id, name, type, position, created_by) VALUES (NULL, ?, 'dm', 0, ?)")
    .run(name, createdBy);
  const id = Number(result.lastInsertRowid);
  for (const userId of new Set([createdBy, ...userIds])) addChannelMember(id, userId);
  return findChannel(id)!;
}

/** A conversa direta que já existe entre duas pessoas (sem nome e com exatamente as duas dentro). */
export function findDirectBetween(a: number, b: number): Channel | undefined {
  const row = db
    .prepare(
      `SELECT ${channelColumns} FROM channels c
       WHERE c.type = 'dm' AND c.name = ''
         AND (SELECT COUNT(*) FROM channel_members m WHERE m.channel_id = c.id) = 2
         AND EXISTS (SELECT 1 FROM channel_members m WHERE m.channel_id = c.id AND m.user_id = ?)
         AND EXISTS (SELECT 1 FROM channel_members m WHERE m.channel_id = c.id AND m.user_id = ?)
       LIMIT 1`,
    )
    .get(a, b) as Channel | undefined;
  return row;
}

/** As conversas privadas de alguém, da mais recente para a mais antiga. */
/**
 * Marca até onde esta pessoa leu nesta conversa. Só anda para a FRENTE: um aparelho que ficou para
 * trás e reapareceu não pode desmarcar como lido o que outro já leu.
 */
export function marcarLido(userId: number, channelId: number, messageId: number) {
  db.prepare(
    `UPDATE channel_members SET last_read_id = ?
     WHERE channel_id = ? AND user_id = ? AND (last_read_id IS NULL OR last_read_id < ?)`,
  ).run(messageId, channelId, userId, messageId);
}

/**
 * Apaga a conversa SÓ PARA ESTA PESSOA: some da lista dela, e o que veio até agora não aparece mais para ela. As
 * mensagens continuam no banco e na tela dos outros. Fica lida, para não voltar com bolinha quando reaparecer.
 */
export function apagarConversaParaMim(userId: number, channelId: number) {
  const { ultima } = db.prepare('SELECT COALESCE(MAX(id), 0) AS ultima FROM messages WHERE channel_id = ?').get(channelId) as { ultima: number };
  db.prepare(
    `UPDATE channel_members SET apagada_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), escondida = 1,
            last_read_id = MAX(COALESCE(last_read_id, 0), ?)
     WHERE channel_id = ? AND user_id = ?`,
  ).run(ultima, channelId, userId);
  // Lembrete pedido sobre uma mensagem de lá traria o texto de volta quando vencesse.
  db.prepare('DELETE FROM lembretes WHERE user_id = ? AND message_id IN (SELECT id FROM messages WHERE channel_id = ?)').run(userId, channelId);
}

/** Quem apagou e abriu a conversa de novo a vê na lista outra vez, vazia: o que tinha apagado continua apagado. */
export function reexibirConversa(userId: number, channelId: number) {
  db.prepare('UPDATE channel_members SET escondida = 0 WHERE channel_id = ? AND user_id = ?').run(channelId, userId);
}

export function listDirectChannels(userId: number): DirectChannel[] {
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.created_by AS createdBy,
              (SELECT MAX(m.created_at) FROM messages m WHERE m.channel_id = c.id AND m.created_at > COALESCE(mine.apagada_em, '')) AS lastMessageAt,
              (SELECT m.content FROM messages m WHERE m.channel_id = c.id AND m.created_at > COALESCE(mine.apagada_em, '') ORDER BY m.id DESC LIMIT 1) AS lastMessage,
              (SELECT m.id FROM messages m WHERE m.channel_id = c.id AND m.created_at > COALESCE(mine.apagada_em, '') ORDER BY m.id DESC LIMIT 1) AS lastMessageId,
              mine.last_read_id AS lastReadId
       FROM channels c
       JOIN channel_members mine ON mine.channel_id = c.id AND mine.user_id = ?
       WHERE c.type = 'dm'
         AND (mine.escondida = 0 OR EXISTS (SELECT 1 FROM messages m WHERE m.channel_id = c.id AND m.created_at > COALESCE(mine.apagada_em, '')))
       ORDER BY COALESCE(lastMessageAt, '') DESC, c.id DESC`,
    )
    .all(userId) as unknown as Omit<DirectChannel, 'members'>[];
  if (rows.length === 0) return [];

  const members = db
    .prepare(
      `SELECT m.channel_id AS channelId, u.id, u.username, u.nome_exibicao AS nomeDeExibicao
       FROM channel_members m JOIN users u ON u.id = m.user_id
       WHERE m.channel_id IN (${idList(rows.map((r) => r.id))})`,
    )
    .all() as unknown as { channelId: number; id: number; username: string; nomeDeExibicao: string | null }[];

  const byChannel = new Map<number, UserRef[]>(rows.map((row) => [row.id, []]));
  for (const { channelId, ...user } of members) byChannel.get(channelId)?.push(user);

  // O QUE A ÚLTIMA MENSAGEM TRAZ quando não tem texto (relato dele, 09/11/2026: uma conversa com mensagens aparecia como
  // "Sem mensagens ainda"): a figurinha, o anexo e a enquete moram fora de `content`, que vem vazio. A lista resume com
  // o mesmo resumo da citação de resposta (resumoDaMensagem, no site).
  const ultimas = rows.map((r) => r.lastMessageId).filter((id): id is number => id !== null);
  const traz = new Map<number, { anexos: number; figurinha: boolean; audio: boolean; enquete: string | null }>();
  if (ultimas.length) {
    for (const a of db
      .prepare(`SELECT message_id AS id, COUNT(*) AS n, MAX(figurinha) AS f, MAX(audio_ms IS NOT NULL) AS a FROM attachments WHERE message_id IN (${idList(ultimas)}) GROUP BY message_id`)
      .all() as unknown as { id: number; n: number; f: number; a: number }[])
      traz.set(a.id, { anexos: a.n, figurinha: a.f === 1, audio: a.a === 1, enquete: null });
    for (const p of db
      .prepare(`SELECT message_id AS id, question FROM polls WHERE message_id IN (${idList(ultimas)})`)
      .all() as unknown as { id: number; question: string }[])
      traz.set(p.id, { ...(traz.get(p.id) ?? { anexos: 0, figurinha: false, audio: false }), enquete: p.question });
  }
  return rows.map((row) => {
    const t = row.lastMessageId !== null ? traz.get(row.lastMessageId) : undefined;
    return {
      ...row,
      lastMessageAnexos: t?.anexos ?? 0,
      lastMessageFigurinha: t?.figurinha ?? false,
      lastMessageAudio: t?.audio ?? false,
      lastMessageEnquete: t?.enquete ?? null,
      members: byChannel.get(row.id) ?? [],
    };
  });
}

interface MessageRow {
  id: number;
  channelId: number;
  content: string;
  createdAt: string;
  threadId: number | null;
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  sistema: number;
  fixadaEm: string | null;
  editadaEm: string | null;
}

const messageSelect = `
  SELECT m.id, m.channel_id AS channelId, m.content, m.created_at AS createdAt, m.thread_id AS threadId, m.editada_em AS editadaEm,
         u.id AS userId, u.username, u.nome_exibicao AS nomeDeExibicao, u.sistema,
         (SELECT fx.fixada_em FROM fixadas fx WHERE fx.message_id = m.id) AS fixadaEm
  FROM messages m JOIN users u ON u.id = m.user_id`;

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    channelId: row.channelId,
    content: row.content,
    createdAt: row.createdAt,
    threadId: row.threadId,
    // A conta do Syden leva a marca de app: o site desenha "Syden" com o selo APP (ver A CONTA DO SYDEN).
    author: row.sistema === 1 ? { id: row.userId, username: 'Syden', app: true } : { id: row.userId, username: row.username, nomeDeExibicao: row.nomeDeExibicao ?? null },
    attachments: [],
    poll: null,
    dado: null,
    thread: null,
    reactions: [],
    suggestion: null,
    replyTo: null,
    fixadaEm: row.fixadaEm ?? null,
    editadaEm: row.editadaEm ?? null,
  };
}

/** Até onde a citação mostra o texto da original: o bastante para reconhecer, sem repetir a mensagem inteira. */
const CITACAO_MAX = 200;

/** As citações das respostas entre `ids`, do jeito que `viewerId` pode vê-las. */
function citacoes(ids: number[], viewerId: number): Map<number, Citacao> {
  const resultado = new Map<number, Citacao>();
  if (ids.length === 0) return resultado;
  const linhas = db
    .prepare(
      `SELECT r.message_id AS messageId, a.id AS alvoId, a.content, u.id AS userId, u.username,
              u.nome_exibicao AS nomeDeExibicao, u.sistema,
              (SELECT COUNT(*) FROM attachments f WHERE f.message_id = a.id) AS anexos,
              EXISTS (SELECT 1 FROM attachments f WHERE f.message_id = a.id AND f.audio_ms IS NOT NULL) AS audio,
              (SELECT p.question FROM polls p WHERE p.message_id = a.id) AS enquete,
              a.created_at > COALESCE((SELECT cm.apagada_em FROM channel_members cm WHERE cm.channel_id = a.channel_id AND cm.user_id = ?), '') AS visivel
       FROM respostas r
       LEFT JOIN messages a ON a.id = r.alvo_id
       LEFT JOIN users u ON u.id = a.user_id
       WHERE r.message_id IN (${idList(ids)})`,
    )
    .all(viewerId) as unknown as {
    messageId: number;
    alvoId: number | null;
    content: string | null;
    userId: number | null;
    username: string | null;
    nomeDeExibicao: string | null;
    sistema: number | null;
    anexos: number;
    audio: number;
    enquete: string | null;
    visivel: number | null;
  }[];
  for (const l of linhas) {
    if (l.alvoId === null || l.visivel !== 1 || l.userId === null) {
      resultado.set(l.messageId, { id: null, author: null, content: '', anexos: 0, enquete: null });
      continue;
    }
    resultado.set(l.messageId, {
      id: l.alvoId,
      author: l.sistema === 1 ? { id: l.userId, username: 'Syden', app: true } : { id: l.userId, username: l.username ?? '', nomeDeExibicao: l.nomeDeExibicao },
      content: (l.content ?? '').slice(0, CITACAO_MAX),
      anexos: l.anexos,
      audio: l.audio === 1,
      enquete: l.enquete,
    });
  }
  return resultado;
}

/** A citação de UMA resposta para quem lê; para mandar a mesma mensagem a cada pessoa de uma conversa privada. */
export function citacaoPara(messageId: number, viewerId: number): Citacao | null {
  return citacoes([messageId], viewerId).get(messageId) ?? null;
}

/**
 * Dá para responder a `alvoId` daqui? Tem de ser do mesmo canal e do mesmo lugar dele (o canal ou o mesmo tópico), e
 * quem responde tem de poder vê-la: quem apagou a conversa não cita o que apagou.
 */
export function podeResponderA(alvoId: number, channelId: number, threadId: number | null, userId: number): boolean {
  const alvo = db
    .prepare(
      `SELECT m.channel_id AS channelId, m.thread_id AS threadId,
              ${visivelParaQuemLe} AS visivel
       FROM messages m WHERE m.id = ?`,
    )
    .get(userId, alvoId) as { channelId: number; threadId: number | null; visivel: number } | undefined;
  return !!alvo && alvo.channelId === channelId && alvo.threadId === threadId && alvo.visivel === 1;
}

/**
 * Esta pessoa ainda vê esta mensagem? Não, quando ela apagou a conversa depois que a mensagem foi escrita. Para as
 * rotas que agem sobre UMA mensagem pelo número (reagir, votar, abrir tópico, lembrete): sem isto, quem sabe o número
 * age sobre o que apagou e recebe o texto de volta na resposta. Não confere se a pessoa tem acesso ao canal.
 */
export function mensagemVisivelPara(messageId: number, userId: number): boolean {
  const m = db.prepare(`SELECT ${visivelParaQuemLe} AS visivel FROM messages m WHERE m.id = ?`).get(userId, messageId) as { visivel: number } | undefined;
  return m?.visivel === 1;
}

/**
 * Todas as conversas privadas de que a pessoa participa, INCLUSIVE as que ela apagou (achado da revisão de
 * 02/11/2026). É para as salas do socket: fora da sala, a mensagem nova que traria a conversa de volta nunca chegaria.
 */
export function idsDasConversas(userId: number): number[] {
  return (
    db
      .prepare(`SELECT m.channel_id AS id FROM channel_members m JOIN channels c ON c.id = m.channel_id WHERE m.user_id = ? AND c.type = 'dm'`)
      .all(userId) as { id: number }[]
  ).map((r) => r.id);
}

/** Lista de ids para um `IN (...)`. São números vindos do próprio banco, então não há o que escapar. */
const idList = (ids: number[]) => ids.join(',');

/**
 * Completa as mensagens com o que está em outras tabelas: arquivos, enquete e tópico. Uma consulta por
 * assunto para a página inteira, em vez de uma por mensagem. `viewerId` decide o "você votou aqui".
 */
function hydrate(messages: Message[], viewerId: number): Message[] {
  if (messages.length === 0) return messages;
  const byId = new Map(messages.map((m) => [m.id, m]));
  const ids = idList([...byId.keys()]);

  for (const [messageId, citacao] of citacoes([...byId.keys()], viewerId)) {
    const m = byId.get(messageId);
    if (m) m.replyTo = citacao;
  }

  const files = db
    .prepare(
      `SELECT id, message_id AS messageId, key, name, mime, size, width, height, expires_at AS expiresAt, figurinha, audio_ms AS audioMs, onda
       FROM attachments WHERE message_id IN (${ids}) ORDER BY id`,
    )
    .all() as unknown as (Attachment & { messageId: number })[];
  for (const { messageId, ...file } of files) byId.get(messageId)?.attachments.push(file);

  for (const thread of threadRows(`t.parent_message_id IN (${ids})`)) {
    const parent = byId.get(thread.parentMessageId);
    if (parent) parent.thread = thread;
  }

  const polls = db
    .prepare(`SELECT id, message_id AS messageId, question, multiple, closed FROM polls WHERE message_id IN (${ids})`)
    .all() as unknown as { id: number; messageId: number; question: string; multiple: number; closed: number }[];
  if (polls.length > 0) {
    const tallies = pollTallies(
      polls.map((p) => p.id),
      viewerId,
    );
    for (const row of polls) {
      const message = byId.get(row.messageId);
      if (!message) continue;
      const tally = tallies.get(row.id)!;
      message.poll = {
        id: row.id,
        question: row.question,
        multiple: row.multiple === 1,
        closed: row.closed === 1,
        options: tally.options,
        voters: tally.voters,
      };
    }
  }

  const rolagens = db
    .prepare(`SELECT id, message_id AS messageId, dados, secreta, revelada_em AS reveladaEm, rotulo FROM rolagens WHERE message_id IN (${ids})`)
    .all() as unknown as LinhaDeRolagem[];
  for (const row of rolagens) {
    const message = byId.get(row.messageId);
    if (message) message.dado = dadoParaLeitor(row, message.author.id, viewerId);
  }

  const ideias = db
    .prepare(`SELECT id, message_id AS messageId, accepted_at AS acceptedAt FROM suggestions WHERE message_id IN (${ids})`)
    .all() as unknown as { id: number; messageId: number; acceptedAt: string | null }[];
  for (const row of ideias) {
    const message = byId.get(row.messageId);
    if (message) message.suggestion = { id: row.id, accepted: row.acceptedAt !== null };
  }

  const reactionRows = db
    .prepare(
      `SELECT message_id AS messageId, emoji, COUNT(*) AS count, MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS mine
       FROM message_reactions WHERE message_id IN (${ids}) GROUP BY message_id, emoji ORDER BY MIN(id)`,
    )
    .all(viewerId) as unknown as { messageId: number; emoji: string; count: number; mine: number }[];
  for (const row of reactionRows) {
    byId.get(row.messageId)?.reactions.push({ emoji: row.emoji, count: row.count, mine: row.mine === 1 });
  }

  return messages;
}

/**
 * A mensagem `m` é de depois de quem lê apagar a conversa (ver apagarConversaParaMim)? Sempre, nos canais de
 * comunidade, que não têm a linha. Espera o id de quem lê como parâmetro.
 */
const visivelParaQuemLe = `(m.created_at > COALESCE((SELECT cm.apagada_em FROM channel_members cm WHERE cm.channel_id = m.channel_id AND cm.user_id = ?), ''))`;

/** Mensagens mais recentes do canal (ou anteriores a `beforeId`), em ordem cronológica. */
export function listMessages(channelId: number, beforeId: number | undefined, viewerId: number, limit = 50): Message[] {
  const rows = db
    .prepare(`${messageSelect} WHERE m.channel_id = ? AND m.thread_id IS NULL AND m.id < ? AND ${visivelParaQuemLe} ORDER BY m.id DESC LIMIT ?`)
    .all(channelId, beforeId ?? Number.MAX_SAFE_INTEGER, viewerId, limit) as unknown as MessageRow[];
  return hydrate(rows.reverse().map(toMessage), viewerId);
}

/** As respostas de um tópico, no mesmo formato das mensagens do canal. */
export function listThreadMessages(threadId: number, beforeId: number | undefined, viewerId: number, limit = 50): Message[] {
  const rows = db
    .prepare(`${messageSelect} WHERE m.thread_id = ? AND m.id < ? AND ${visivelParaQuemLe} ORDER BY m.id DESC LIMIT ?`)
    .all(threadId, beforeId ?? Number.MAX_SAFE_INTEGER, viewerId, limit) as unknown as MessageRow[];
  return hydrate(rows.reverse().map(toMessage), viewerId);
}

export function findMessageFull(id: number, viewerId: number): Message | undefined {
  const row = db.prepare(`${messageSelect} WHERE m.id = ?`).get(id) as unknown as MessageRow | undefined;
  return row && hydrate([toMessage(row)], viewerId)[0];
}

// ---------- Arquivos das mensagens ----------


/**
 * Passa a vassoura nos recados em vídeo que venceram. Devolve as mensagens que ficaram sem nada — sem
 * texto e sem anexo —, para quem chamou poder apagá-las e avisar as telas abertas.
 */
export function limparAnexosVencidos(): { removidos: number; mensagensVazias: { id: number; channelId: number }[] } {
  const vencidos = db
    .prepare("SELECT id, message_id AS messageId FROM attachments WHERE expires_at IS NOT NULL AND expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')")
    .all() as { id: number; messageId: number }[];
  if (vencidos.length === 0) return { removidos: 0, mensagensVazias: [] };

  const mensagensVazias: { id: number; channelId: number }[] = [];
  db.exec('BEGIN');
  try {
    for (const alvo of vencidos) db.prepare('DELETE FROM attachments WHERE id = ?').run(alvo.id);
    const mensagens = [...new Set(vencidos.map((v) => v.messageId))];
    for (const messageId of mensagens) {
      const restante = db.prepare('SELECT COUNT(*) AS n FROM attachments WHERE message_id = ?').get(messageId) as { n: number };
      const mensagem = db.prepare('SELECT channel_id AS channelId, content FROM messages WHERE id = ?').get(messageId) as
        | { channelId: number; content: string }
        | undefined;
      if (!mensagem) continue;
      if (restante.n === 0 && mensagem.content.trim() === '') {
        db.prepare('DELETE FROM messages WHERE id = ?').run(messageId);
        mensagensVazias.push({ id: messageId, channelId: mensagem.channelId });
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return { removidos: vencidos.length, mensagensVazias };
}

export interface NewAttachment {
  name: string;
  mime: string;
  data: Buffer;
  width: number | null;
  height: number | null;
  /** Data em que o arquivo some sozinho, ou null para ficar para sempre. */
  expiresAt?: string | null;
}

export function addAttachment(messageId: number, file: NewAttachment): Attachment {
  const key = randomBytes(12).toString('hex');
  const no = aoDisco(file.data);
  const result = db
    .prepare(
      `INSERT INTO attachments (message_id, key, name, mime, size, width, height, data, sha, bytes, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(messageId, key, file.name, file.mime, no.bytes, file.width, file.height, SEM_BYTES, no.sha, no.bytes, file.expiresAt ?? null);
  return {
    id: Number(result.lastInsertRowid),
    key,
    name: file.name,
    mime: file.mime,
    size: no.bytes,
    width: file.width,
    height: file.height,
    expiresAt: file.expiresAt ?? null,
  };
}

/** O arquivo só sai daqui com o id e a chave certos. */
export function findAttachmentFile(id: number, key: string) {
  // Os anexos são os maiores: um recado em vídeo chega a dezenas de megabytes, e é esta leitura que mais
  // tempo deixa o servidor parado. É a que mais interessa medir.
  return lendoArquivo(() =>
    db.prepare('SELECT name, mime, sha, bytes, data FROM attachments WHERE id = ? AND key = ?').get(id, key),
  ) as ArquivoGuardado | undefined;
}

// ---------- Enquetes ----------

/** Votos de cada opção das enquetes pedidas, já sabendo o que `viewerId` votou. */
function pollTallies(pollIds: number[], viewerId: number) {
  const ids = idList(pollIds);
  const options = db
    .prepare(
      `SELECT o.id, o.poll_id AS pollId, o.text,
              (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id = o.id) AS votes,
              (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id = o.id AND v.user_id = ?) AS mine
       FROM poll_options o WHERE o.poll_id IN (${ids}) ORDER BY o.position, o.id`,
    )
    .all(viewerId) as unknown as { id: number; pollId: number; text: string; votes: number; mine: number }[];
  const voters = db
    .prepare(`SELECT poll_id AS pollId, COUNT(DISTINCT user_id) AS voters FROM poll_votes WHERE poll_id IN (${ids}) GROUP BY poll_id`)
    .all() as unknown as { pollId: number; voters: number }[];

  const result = new Map<number, { options: PollOption[]; voters: number }>();
  for (const id of pollIds) result.set(id, { options: [], voters: 0 });
  for (const option of options) {
    result.get(option.pollId)?.options.push({ id: option.id, text: option.text, votes: option.votes, mine: option.mine > 0 });
  }
  for (const row of voters) {
    const tally = result.get(row.pollId);
    if (tally) tally.voters = row.voters;
  }
  return result;
}

export interface PollLocation {
  id: number;
  messageId: number;
  channelId: number;
  communityId: number;
  threadId: number | null;
  createdBy: number;
  multiple: boolean;
  closed: boolean;
}

export function findPoll(id: number): PollLocation | undefined {
  const row = db
    .prepare(
      `SELECT p.id, p.message_id AS messageId, p.multiple, p.closed, m.channel_id AS channelId, m.thread_id AS threadId,
              m.user_id AS createdBy, c.community_id AS communityId
       FROM polls p JOIN messages m ON m.id = p.message_id JOIN channels c ON c.id = m.channel_id
       WHERE p.id = ?`,
    )
    .get(id) as
    | { id: number; messageId: number; multiple: number; closed: number; channelId: number; threadId: number | null; createdBy: number; communityId: number }
    | undefined;
  return row && { ...row, multiple: row.multiple === 1, closed: row.closed === 1 };
}

export function createPoll(messageId: number, question: string, options: string[], multiple: boolean) {
  const result = db
    .prepare('INSERT INTO polls (message_id, question, multiple) VALUES (?, ?, ?)')
    .run(messageId, question, multiple ? 1 : 0);
  const pollId = Number(result.lastInsertRowid);
  const insert = db.prepare('INSERT INTO poll_options (poll_id, position, text) VALUES (?, ?, ?)');
  options.forEach((text, position) => insert.run(pollId, position, text));
  return pollId;
}

/** Marca ou desmarca um voto. Em enquete de resposta única, o voto anterior sai. */
export function votePoll(pollId: number, optionId: number, userId: number, multiple: boolean) {
  const had = db.prepare('SELECT 1 FROM poll_votes WHERE option_id = ? AND user_id = ?').get(optionId, userId);
  if (had) {
    db.prepare('DELETE FROM poll_votes WHERE option_id = ? AND user_id = ?').run(optionId, userId);
    return;
  }
  if (!multiple) db.prepare('DELETE FROM poll_votes WHERE poll_id = ? AND user_id = ?').run(pollId, userId);
  db.prepare('INSERT INTO poll_votes (poll_id, option_id, user_id) VALUES (?, ?, ?)').run(pollId, optionId, userId);
}

export function closePoll(pollId: number) {
  db.prepare('UPDATE polls SET closed = 1 WHERE id = ?').run(pollId);
}

export function optionBelongsToPoll(pollId: number, optionId: number) {
  return db.prepare('SELECT 1 FROM poll_options WHERE id = ? AND poll_id = ?').get(optionId, pollId) !== undefined;
}

/** O estado da enquete para mandar a quem está olhando (os votos de cada um vêm de `viewerId`). */
export function pollState(pollId: number, viewerId: number) {
  const tally = pollTallies([pollId], viewerId).get(pollId)!;
  const row = db.prepare('SELECT question, multiple, closed FROM polls WHERE id = ?').get(pollId) as
    | { question: string; multiple: number; closed: number }
    | undefined;
  if (!row) return undefined;
  return {
    id: pollId,
    question: row.question,
    multiple: row.multiple === 1,
    closed: row.closed === 1,
    options: tally.options,
    voters: tally.voters,
  } satisfies Poll;
}

// ---------- Tópicos ----------

function threadRows(where: string, ...params: unknown[]): ThreadSummary[] {
  return db
    .prepare(
      `SELECT t.id, t.channel_id AS channelId, t.parent_message_id AS parentMessageId, t.title,
              (SELECT COUNT(*) FROM messages m WHERE m.thread_id = t.id) AS replyCount,
              (SELECT MAX(m.created_at) FROM messages m WHERE m.thread_id = t.id) AS lastAt
       FROM threads t WHERE ${where}`,
    )
    .all(...(params as never[])) as unknown as ThreadSummary[];
}

export function findThread(id: number): ThreadSummary | undefined {
  return threadRows('t.id = ?', id)[0];
}

export function findThreadByMessage(messageId: number): ThreadSummary | undefined {
  return threadRows('t.parent_message_id = ?', messageId)[0];
}

export function createThread(channelId: number, parentMessageId: number, title: string, createdBy: number): ThreadSummary {
  const result = db
    .prepare('INSERT INTO threads (channel_id, parent_message_id, title, created_by) VALUES (?, ?, ?, ?)')
    .run(channelId, parentMessageId, title, createdBy);
  return findThread(Number(result.lastInsertRowid))!;
}

/** Em que comunidade e canal um tópico vive, para conferir quem pode escrever nele. */
export function threadLocation(id: number) {
  return db
    .prepare(
      `SELECT t.id, t.channel_id AS channelId, t.created_by AS createdBy, c.community_id AS communityId, c.type AS channelType
       FROM threads t JOIN channels c ON c.id = t.channel_id WHERE t.id = ?`,
    )
    .get(id) as { id: number; channelId: number; createdBy: number | null; communityId: number; channelType: ChannelType } | undefined;
}

export function deleteThread(id: number) {
  db.prepare('DELETE FROM threads WHERE id = ?').run(id);
}

export type UsageKind = 'voice' | 'screen';

export function startUsageSession(kind: UsageKind, userId: number, communityId: number | null = null, channelId: number | null = null): number {
  const now = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO usage_sessions (kind, user_id, started_at, ended_at, community_id, channel_id) VALUES (?, ?, ?, ?, ?, ?)')
    .run(kind, userId, now, now, communityId, channelId);
  return Number(result.lastInsertRowid);
}

/** Marca as sessões como vistas agora (usado para encerrar uma sessão e no pulso de cada minuto). */
export function touchUsageSessions(ids: number[]) {
  if (ids.length === 0) return;
  const stmt = db.prepare('UPDATE usage_sessions SET ended_at = ? WHERE id = ?');
  const now = new Date().toISOString();
  for (const id of ids) stmt.run(now, id);
}

export interface UsageByUser {
  userId: number;
  username: string;
  voiceSeconds: number;
  screenSeconds: number;
}

/** Segundos em chamada e compartilhando tela por pessoa, contando só o que caiu a partir de `since`. */
export function usageSince(since: string): UsageByUser[] {
  const rows = db
    .prepare(
      `SELECT u.id AS userId, u.username, s.kind,
              SUM((julianday(s.ended_at) - julianday(MAX(s.started_at, ?))) * 86400) AS seconds
       FROM usage_sessions s JOIN users u ON u.id = s.user_id
       WHERE s.ended_at >= ?
       GROUP BY u.id, s.kind`,
    )
    .all(since, since) as unknown as { userId: number; username: string; kind: UsageKind; seconds: number }[];

  const byUser = new Map<number, UsageByUser>();
  for (const row of rows) {
    const entry = byUser.get(row.userId) ?? { userId: row.userId, username: row.username, voiceSeconds: 0, screenSeconds: 0 };
    entry[row.kind === 'voice' ? 'voiceSeconds' : 'screenSeconds'] = Math.round(row.seconds);
    byUser.set(row.userId, entry);
  }
  return [...byUser.values()].sort((a, b) => b.voiceSeconds - a.voiceSeconds);
}

// ---------- Saúde do servidor ----------

export interface HealthSample {
  at: string;
  cpu: number;
  memory: number;
  diskFree: number | null;
  diskTotal: number | null;
  livekitOk: boolean;
  errors: number;
  /** Velocidade de rede no intervalo, em bits por segundo (null fora do Linux). */
  networkIn: number | null;
  networkOut: number | null;
}

export interface HealthEvent {
  at: string;
  kind: string;
  detail: string;
}

export function addHealthSample(sample: HealthSample) {
  db.prepare(
    `INSERT INTO health_samples (at, cpu, memory, disk_free, disk_total, livekit_ok, errors, net_in, net_out)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(at) DO NOTHING`,
  ).run(
    sample.at,
    sample.cpu,
    sample.memory,
    sample.diskFree,
    sample.diskTotal,
    sample.livekitOk ? 1 : 0,
    sample.errors,
    sample.networkIn,
    sample.networkOut,
  );
}

export function listHealthSamples(since: string): HealthSample[] {
  const rows = db
    .prepare(
      `SELECT at, cpu, memory, disk_free AS diskFree, disk_total AS diskTotal, livekit_ok AS livekitOk, errors,
              net_in AS networkIn, net_out AS networkOut
       FROM health_samples WHERE at >= ? ORDER BY at`,
    )
    .all(since) as unknown as (Omit<HealthSample, 'livekitOk'> & { livekitOk: number })[];
  return rows.map((row) => ({ ...row, livekitOk: row.livekitOk === 1 }));
}

export function addHealthEvent(kind: string, detail: string) {
  db.prepare('INSERT INTO health_events (kind, detail) VALUES (?, ?)').run(kind, detail);
}

export function listHealthEvents(limit: number): HealthEvent[] {
  return db
    .prepare('SELECT at, kind, detail FROM health_events ORDER BY at DESC, id DESC LIMIT ?')
    .all(limit) as unknown as HealthEvent[];
}

export function pruneHealth(before: string) {
  db.prepare('DELETE FROM health_samples WHERE at < ?').run(before);
  db.prepare('DELETE FROM health_events WHERE at < ?').run(before);
}

export function getKv(key: string): string | undefined {
  return (db.prepare('SELECT value FROM kv WHERE key = ?').get(key) as { value: string } | undefined)?.value;
}

export function setKv(key: string, value: string) {
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}

export function addTraffic(month: string, bytes: number) {
  db.prepare(
    'INSERT INTO traffic_months (month, bytes) VALUES (?, ?) ON CONFLICT(month) DO UPDATE SET bytes = bytes + excluded.bytes',
  ).run(month, bytes);
}

export function trafficForMonth(month: string): number {
  return (db.prepare('SELECT bytes FROM traffic_months WHERE month = ?').get(month) as { bytes: number } | undefined)?.bytes ?? 0;
}

/** `replyTo` já conferido por quem chama (podeResponderA); a citação volta montada do jeito que QUEM ESCREVEU a vê. */
export function createMessage(channelId: number, userId: number, content: string, threadId: number | null = null, replyTo: number | null = null): Message {
  const result = db
    .prepare('INSERT INTO messages (channel_id, user_id, content, thread_id) VALUES (?, ?, ?, ?)')
    .run(channelId, userId, content, threadId);
  const row = db.prepare(`${messageSelect} WHERE m.id = ?`).get(result.lastInsertRowid) as unknown as MessageRow;
  const message = toMessage(row);
  if (replyTo !== null) {
    db.prepare('INSERT INTO respostas (message_id, alvo_id) VALUES (?, ?)').run(message.id, replyTo);
    message.replyTo = citacaoPara(message.id, userId);
  }
  return message;
}

// ---------- Reações ----------

/** Marca ou desmarca a reação; devolve se ficou marcada (true) ou foi tirada (false). */
export function toggleReaction(messageId: number, emoji: string, userId: number): boolean {
  const had = db.prepare('SELECT 1 FROM message_reactions WHERE message_id = ? AND emoji = ? AND user_id = ?').get(messageId, emoji, userId);
  if (had) {
    db.prepare('DELETE FROM message_reactions WHERE message_id = ? AND emoji = ? AND user_id = ?').run(messageId, emoji, userId);
    return false;
  }
  db.prepare('INSERT INTO message_reactions (message_id, emoji, user_id) VALUES (?, ?, ?)').run(messageId, emoji, userId);
  return true;
}

/** As reações de uma mensagem, já sabendo o que `viewerId` marcou — para responder a quem acabou de agir. */
export function reactionsForMessage(messageId: number, viewerId: number): Reaction[] {
  const rows = db
    .prepare(
      `SELECT emoji, COUNT(*) AS count, MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS mine
       FROM message_reactions WHERE message_id = ? GROUP BY emoji ORDER BY MIN(id)`,
    )
    .all(viewerId, messageId) as unknown as { emoji: string; count: number; mine: number }[];
  return rows.map((r) => ({ emoji: r.emoji, count: r.count, mine: r.mine === 1 }));
}

/**
 * Quem esta pessoa pode ver online: quem divide alguma comunidade com ela, mais quem tem conversa
 * privada com ela.
 *
 * Existe porque a presença era mandada para TODO MUNDO: o servidor emitia a lista inteira de quem
 * estava online no Syden para o navegador de cada pessoa. A tela filtrava antes de desenhar, então
 * não aparecia nada de errado — mas o nome e o estado de todo mundo estavam ali, ao alcance de quem
 * abrisse as ferramentas do navegador. Entre amigos numa comunidade só isso não tinha consequência.
 * Com o cadastro aberto, tem: um estranho que se cadastra veria a lista de quem está online aqui.
 */
export function quemVejoOnline(userId: number): Set<number> {
  const linhas = db
    .prepare(
      `SELECT DISTINCT outro.user_id AS id
         FROM community_members meu
         JOIN community_members outro ON outro.community_id = meu.community_id
        WHERE meu.user_id = ?
        UNION
       SELECT DISTINCT outro.user_id AS id
         FROM channel_members meu
         JOIN channel_members outro ON outro.channel_id = meu.channel_id
         JOIN channels c ON c.id = meu.channel_id
        WHERE meu.user_id = ? AND c.type = 'dm'`,
    )
    .all(userId, userId) as unknown as { id: number }[];
  return new Set(linhas.map((l) => l.id));
}

/**
 * Quantas contas existem, e como elas chegaram. É o painel de crescimento.
 *
 * `insigniaDosPrimeiros` é o teto da promoção dos 25 primeiros: com ele na tela dá para responder
 * "ainda cabe alguém?" sem contar na mão nem abrir o banco.
 */
export function resumoDeContas(insigniaDosPrimeiros: number) {
  const uma = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...(args as never[])) as { n: number }).n;
  const agora = Date.now();
  const desde = (dias: number) => new Date(agora - dias * 86_400_000).toISOString();

  return {
    total: uma('SELECT COUNT(*) AS n FROM users WHERE sistema = 0'),
    hoje: uma('SELECT COUNT(*) AS n FROM users WHERE sistema = 0 AND created_at >= ?', desde(1)),
    seteDias: uma('SELECT COUNT(*) AS n FROM users WHERE sistema = 0 AND created_at >= ?', desde(7)),
    trintaDias: uma('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?', desde(30)),
    /** Sem comunidade nenhuma: chegou, não usou um convite e ainda não criou a sua. */
    semComunidade: uma('SELECT COUNT(*) AS n FROM users u WHERE NOT EXISTS (SELECT 1 FROM community_members m WHERE m.user_id = u.id)'),
    /** Entrou por Google, Discord, GitHub ou Steam em algum momento. */
    comProvedor: uma('SELECT COUNT(DISTINCT user_id) AS n FROM social_accounts'),
    /** Cadastrou por senha e ainda não abriu o link: é o atrito da porta de entrada, em número. */
    porConfirmar: uma('SELECT COUNT(*) AS n FROM users WHERE exige_confirmacao = 1 AND email_verified_at IS NULL'),
    /** Quantas vagas restam na insígnia dos primeiros, para responder "ainda dá tempo?". */
    vagasNaInsignia: Math.max(0, insigniaDosPrimeiros - uma('SELECT COUNT(*) AS n FROM users')),
  };
}

// ---------- Entrar com Google/Discord ----------

export function contaSocial(provedor: string, sub: string): number | undefined {
  const linha = db.prepare('SELECT user_id AS userId FROM social_accounts WHERE provedor = ? AND sub = ?').get(provedor, sub) as
    | { userId: number }
    | undefined;
  return linha?.userId;
}

export function ligarContaSocial(provedor: string, sub: string, userId: number) {
  db.prepare(
    'INSERT INTO social_accounts (provedor, sub, user_id) VALUES (?, ?, ?) ON CONFLICT(provedor, sub) DO UPDATE SET user_id = excluded.user_id',
  ).run(provedor, sub, userId);
}

/** De quem é esta conta de provedor, se for de alguém. Serve para recusar a ligação dizendo de quem. */
export function donoDaContaSocial(provedor: string, sub: string): User | undefined {
  const userId = contaSocial(provedor, sub);
  return userId === undefined ? undefined : findUserById(userId);
}

/** Quais provedores esta pessoa já ligou. A tela de conta mostra isso. */
export function contasSociaisDe(userId: number): string[] {
  return (db.prepare('SELECT provedor FROM social_accounts WHERE user_id = ?').all(userId) as unknown as { provedor: string }[]).map(
    (l) => l.provedor,
  );
}

export function desligarContaSocial(provedor: string, userId: number) {
  db.prepare('DELETE FROM social_accounts WHERE provedor = ? AND user_id = ?').run(provedor, userId);
}

/** `ligarUserId` só vem quando a ida ao provedor é para LIGAR numa conta que já existe. */
export function criarEstadoSocial(
  state: string,
  provedor: string,
  resumo: string,
  ligarUserId?: number,
  doApp = false,
) {
  db.prepare(
    'INSERT INTO social_states (state, provedor, resumo, ligar_user_id, do_app) VALUES (?, ?, ?, ?, ?)',
  ).run(state, provedor, resumo, ligarUserId ?? null, doApp ? 1 : 0);
}

export function acharEstadoSocial(state: string) {
  return db
    .prepare(
      'SELECT state, provedor, resumo, entrega, user_id AS userId, ligar_user_id AS ligarUserId, sub, do_app AS doApp, falha, created_at AS createdAt FROM social_states WHERE state = ?',
    )
    .get(state) as
    | {
        state: string;
        provedor: string;
        resumo: string;
        entrega: string | null;
        userId: number | null;
        ligarUserId: number | null;
        sub: string | null;
        doApp: number;
        falha: string | null;
        createdAt: string;
      }
    | undefined;
}

/**
 * Anota por que esta entrada não deu certo, em vez de apagar o estado.
 *
 * É o que permite ao app de desktop saber a diferença entre "cancelei no Google" e "ainda estou
 * esperando". O estado some depois, quando a espera lê o motivo — ou na varredura dos vencidos.
 */
export function marcarFalhaSocial(state: string, motivo: string) {
  db.prepare('UPDATE social_states SET falha = ? WHERE state = ?').run(motivo, state);
}

/**
 * Guarda o comprovante. `userId` é quem vai entrar (login); `sub` é a conta de lá que vai ser ligada
 * (ligação). Uma ida ao provedor é uma coisa ou a outra, nunca as duas.
 */
export function guardarEntregaSocial(state: string, entrega: string, userId: number | null, sub: string | null = null) {
  db.prepare('UPDATE social_states SET entrega = ?, user_id = ?, sub = ? WHERE state = ?').run(entrega, userId, sub, state);
}

export function acharEntregaSocial(entrega: string) {
  return db
    .prepare(
      'SELECT state, provedor, resumo, user_id AS userId, ligar_user_id AS ligarUserId, sub, created_at AS createdAt FROM social_states WHERE entrega = ?',
    )
    .get(entrega) as
    | {
        state: string;
        provedor: string;
        resumo: string;
        userId: number | null;
        ligarUserId: number | null;
        sub: string | null;
        createdAt: string;
      }
    | undefined;
}

/** Uso único: o comprovante some no instante em que é trocado pelo token. */
export function consumirEstadoSocial(state: string) {
  db.prepare('DELETE FROM social_states WHERE state = ?').run(state);
}

/** Limpeza do que ficou pelo caminho (a pessoa desistiu na tela do Google e fechou a aba). */
export function limparEstadosSociais(antesDe: string) {
  db.prepare('DELETE FROM social_states WHERE created_at < ?').run(antesDe);
}

/** Cria uma conta SEM SENHA, para quem entrou pelo Google. Ver o comentário em criarUsuarioSocial. */
export function createUserSemSenha(username: string, email: string | null): User {
  const first = !db.prepare('SELECT 1 FROM users WHERE sistema = 0').get();
  const resultado = db
    .prepare('INSERT INTO users (username, password_hash, is_admin, is_owner, email, email_verified_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(
      username,
      // A coluna é NOT NULL. Este valor NÃO É um hash de senha nenhuma: o formato do scrypt tem
      // partes separadas por ':', e um texto sem isso nunca confere com senha alguma. É assim que
      // a conta nasce sem porta de senha — e ganha uma quando a pessoa definir uma.
      'sem-senha',
      first ? 1 : 0,
      first ? 1 : 0,
      email,
      email ? new Date().toISOString() : null,
    );
  return findUserById(Number(resultado.lastInsertRowid))!;
}

/** Esta conta tem senha? Sem isso, a tela de conta ofereceria "trocar a senha" a quem nunca teve uma. */
export function temSenha(userId: number): boolean {
  const linha = db.prepare('SELECT password_hash AS hash FROM users WHERE id = ?').get(userId) as { hash: string } | undefined;
  return Boolean(linha && linha.hash.includes(':'));
}

// ---------- Servidores de jogo ----------

const COLUNAS_JOGO =
  'id, community_id AS communityId, nome, jogo, endereco, senha, observacao, created_by AS createdBy, created_at AS createdAt';

/** A agenda de uma comunidade, agrupada na tela pelo jogo — por isso a ordem já vem por jogo. */
export function servidoresDeJogo(communityId: number): ServidorDeJogo[] {
  return db
    .prepare(`SELECT ${COLUNAS_JOGO} FROM game_servers WHERE community_id = ? ORDER BY jogo, nome`)
    .all(communityId) as unknown as ServidorDeJogo[];
}

/** O nome de cada pessoa como a comunidade a vê (o apelido de lá, ou o nome da conta). Só quem ainda é membro. */
export function nomesNaComunidade(communityId: number, userIds: number[]): Map<number, string> {
  if (userIds.length === 0) return new Map();
  const linhas = db
    .prepare(
      `SELECT u.id AS userId, COALESCE(m.apelido, u.nome_exibicao, u.username) AS nome FROM community_members m
         JOIN users u ON u.id = m.user_id
        WHERE m.community_id = ? AND m.user_id IN (${userIds.map(() => '?').join(',')})`,
    )
    .all(communityId, ...userIds) as { userId: number; nome: string }[];
  return new Map(linhas.map((l) => [l.userId, l.nome]));
}

export function contarServidoresDeJogo(communityId: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM game_servers WHERE community_id = ?').get(communityId) as { n: number }).n;
}

export function acharServidorDeJogo(id: number): ServidorDeJogo | undefined {
  return db.prepare(`SELECT ${COLUNAS_JOGO} FROM game_servers WHERE id = ?`).get(id) as unknown as ServidorDeJogo | undefined;
}

export function criarServidorDeJogo(communityId: number, criadoPor: number, novo: NovoServidor): ServidorDeJogo {
  const { lastInsertRowid } = db
    .prepare(
      'INSERT INTO game_servers (community_id, nome, jogo, endereco, senha, observacao, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(communityId, novo.nome, novo.jogo, novo.endereco, novo.senha, novo.observacao, criadoPor);
  return acharServidorDeJogo(Number(lastInsertRowid))!;
}

export function atualizarServidorDeJogo(id: number, novo: NovoServidor): ServidorDeJogo | undefined {
  db.prepare('UPDATE game_servers SET nome = ?, jogo = ?, endereco = ?, senha = ?, observacao = ? WHERE id = ?').run(
    novo.nome,
    novo.jogo,
    novo.endereco,
    novo.senha,
    novo.observacao,
    id,
  );
  return acharServidorDeJogo(id);
}

export function apagarServidorDeJogo(id: number) {
  db.prepare('DELETE FROM game_servers WHERE id = ?').run(id);
}

/** Só as contagens, sem "mine": é o que vai para todo mundo — quem marcou o quê fica só com cada um. */
export function reactionCounts(messageId: number): { emoji: string; count: number }[] {
  return db
    .prepare('SELECT emoji, COUNT(*) AS count FROM message_reactions WHERE message_id = ? GROUP BY emoji ORDER BY MIN(id)')
    .all(messageId) as unknown as { emoji: string; count: number }[];
}

/**
 * Panorama das comunidades, para quem cuida do Syden inteiro.
 *
 * POR QUE ISTO EXISTE. Com o cadastro aberto, qualquer pessoa cria a sua comunidade, e quem mantém o
 * servidor deixou de ter ideia do que existe nele. Isso é um problema de duas pontas: não dá para
 * saber onde vale investir energia, nem para perceber que apareceu um lugar que não devia existir.
 * Hoje a única forma de descobrir é alguém de dentro denunciar.
 *
 * O QUE ISTO NÃO FAZ, e é de propósito: nada aqui lê o CONTEÚDO de mensagem nenhuma. Só se conta
 * quantas houve, de quantas pessoas diferentes e quando foi a última. É a diferença entre saber que
 * uma sala está cheia e ficar escutando a conversa — e é a linha que separa administrar de vigiar.
 *
 * A atividade de VOZ só existe A PARTIR DE 27/09/2026, quando usage_sessions passou a guardar em qual
 * comunidade a chamada aconteceu. As sessões anteriores têm community_id nulo e ficam de fora — não dá
 * para descobrir depois onde alguém estava. Por isso a tela diz desde quando conta, em vez de mostrar
 * um número que parece o histórico inteiro e não é.
 */
export interface PanoramaDeComunidade {
  id: number;
  nome: string;
  criadaEm: string;
  /** Quem criou. Nulo quando a conta já foi excluída. */
  criadaPor: string | null;
  membros: number;
  canais: number;
  /** Mensagens dentro da janela pedida, e quantas pessoas diferentes escreveram nela. */
  mensagens: number;
  pessoasQueEscreveram: number;
  /** Quando foi a última mensagem, de qualquer época. Nulo em comunidade onde ninguém falou nunca. */
  ultimaMensagemEm: string | null;
  /** Segundos em chamada e transmitindo tela dentro da janela. Só contam as sessões que sabem onde
   *  aconteceram — as de antes de 27/09/2026 não sabem. */
  segundosDeVoz: number;
  segundosDeTela: number;
}

/** Uma partida de mini-game começou: guarda o jogo, onde, e quem estava na sala. Devolve o id. */
export function registrarPartida(jogo: string, communityId: number, channelId: number, criadaPor: number, naSala: number[]): number {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO minijogo_partidas (jogo, community_id, channel_id, criada_por, jogadores) VALUES (?, ?, ?, ?, ?)')
    .run(jogo, communityId, channelId, criadaPor, naSala.length);
  const id = Number(lastInsertRowid);
  const jogador = db.prepare('INSERT OR IGNORE INTO minijogo_jogadores (partida_id, user_id) VALUES (?, ?)');
  for (const userId of naSala) jogador.run(id, userId);
  return id;
}

/**
 * Uma corrida da Corrida dos coelhos que chegou ao fim, para o painel de uso (03/11/2026). As partidas solo dos outros
 * jogos não entram aqui; a corrida entra porque é o único jogo só da aba Solo, e sem isto o painel diria para sempre que
 * ninguém a jogou. Uma pessoa só (não conta nas conquistas, que pedem 2 ou mais), sem comunidade nem sala.
 */
export function registrarCorrida(userId: number, tempoMs: number) {
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO minijogo_partidas (jogo, community_id, channel_id, criada_por, jogadores, comecou_em, terminou_em, completa)
       VALUES ('corrida', 0, 0, ?, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1)`,
    )
    .run(userId, `-${Math.round(tempoMs / 1000)} seconds`);
  db.prepare('INSERT OR IGNORE INTO minijogo_jogadores (partida_id, user_id) VALUES (?, ?)').run(Number(lastInsertRowid), userId);
}

/** A partida acabou: `completa` diz se chegou ao placar final ou foi encerrada no meio. */
export function fecharPartida(id: number, completa: boolean) {
  db.prepare(
    "UPDATE minijogo_partidas SET terminou_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), completa = ? WHERE id = ? AND terminou_em IS NULL",
  ).run(completa ? 1 : 0, id);
}

export interface PanoramaDeJogo {
  jogo: string;
  partidas: number;
  completas: number;
  pessoas: number;
  mediaDeJogadores: number;
  comunidades: number;
  /** Duração média das partidas que foram até o fim, em segundos. */
  duracaoMedia: number | null;
  ultimaEm: string;
}

/** Os mini-games desde `desde`: quantas partidas de cada um, com quantas pessoas, e quantas foram até o fim. */
export function panoramaDeJogos(desde: string): PanoramaDeJogo[] {
  return db
    .prepare(
      `SELECT
         p.jogo                                   AS jogo,
         COUNT(*)                                 AS partidas,
         SUM(p.completa)                          AS completas,
         (SELECT COUNT(DISTINCT j.user_id) FROM minijogo_jogadores j JOIN minijogo_partidas q ON q.id = j.partida_id
            WHERE q.jogo = p.jogo AND q.comecou_em >= ?)  AS pessoas,
         ROUND(AVG(p.jogadores), 1)               AS mediaDeJogadores,
         COUNT(DISTINCT p.community_id)           AS comunidades,
         ROUND(AVG(CASE WHEN p.completa = 1 THEN strftime('%s', p.terminou_em) - strftime('%s', p.comecou_em) END)) AS duracaoMedia,
         MAX(p.comecou_em)                        AS ultimaEm
       FROM minijogo_partidas p
       WHERE p.comecou_em >= ?
       GROUP BY p.jogo
       ORDER BY partidas DESC, jogo ASC`,
    )
    .all(desde, desde) as unknown as PanoramaDeJogo[];
}

export function panoramaDeComunidades(desde: string): PanoramaDeComunidade[] {
  return db
    .prepare(
      `SELECT
         c.id                                                        AS id,
         c.name                                                      AS nome,
         c.created_at                                                AS criadaEm,
         u.username                                                  AS criadaPor,
         (SELECT COUNT(*) FROM community_members m WHERE m.community_id = c.id)  AS membros,
         (SELECT COUNT(*) FROM channels ch WHERE ch.community_id = c.id)         AS canais,
         (SELECT COUNT(*)          FROM messages ms JOIN channels ch ON ch.id = ms.channel_id
            WHERE ch.community_id = c.id AND ms.created_at >= ?)                 AS mensagens,
         (SELECT COUNT(DISTINCT ms.user_id) FROM messages ms JOIN channels ch ON ch.id = ms.channel_id
            WHERE ch.community_id = c.id AND ms.created_at >= ?)                 AS pessoasQueEscreveram,
         (SELECT MAX(ms.created_at) FROM messages ms JOIN channels ch ON ch.id = ms.channel_id
            WHERE ch.community_id = c.id)                                        AS ultimaMensagemEm,
         -- O tempo sai da diferença entre início e fim de cada sessão, somada. strftime('%s') devolve
         -- segundos desde 1970, que é o que permite subtrair duas datas em SQLite.
         (SELECT COALESCE(SUM(strftime('%s', s.ended_at) - strftime('%s', s.started_at)), 0)
            FROM usage_sessions s
            WHERE s.community_id = c.id AND s.kind = 'voice' AND s.ended_at >= ?)  AS segundosDeVoz,
         (SELECT COALESCE(SUM(strftime('%s', s.ended_at) - strftime('%s', s.started_at)), 0)
            FROM usage_sessions s
            WHERE s.community_id = c.id AND s.kind = 'screen' AND s.ended_at >= ?) AS segundosDeTela
       FROM communities c
       LEFT JOIN users u ON u.id = c.created_by
       ORDER BY mensagens DESC, membros DESC, c.id ASC`,
    )
    .all(desde, desde, desde, desde) as unknown as PanoramaDeComunidade[];
}

// ---------- Preferências de cada pessoa ----------

export function lerPreferencias(userId: number): { data: string; em: string } | null {
  const linha = db
    .prepare('SELECT data, updated_at AS em FROM user_prefs WHERE user_id = ?')
    .get(userId) as { data: string; em: string } | undefined;
  return linha ?? null;
}

export function guardarPreferencias(userId: number, data: string) {
  db.prepare(
    `INSERT INTO user_prefs (user_id, data, updated_at) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(userId, data);
}

// ---------- O quarto de cada pessoa ----------

export function lerQuarto(userId: number): { arrumacao: string; em: string } | null {
  const linha = db
    .prepare('SELECT arrumacao, updated_at AS em FROM quartos WHERE user_id = ?')
    .get(userId) as { arrumacao: string; em: string } | undefined;
  return linha ?? null;
}

export function guardarQuarto(userId: number, arrumacao: string) {
  db.prepare(
    `INSERT INTO quartos (user_id, arrumacao, updated_at) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(user_id) DO UPDATE SET arrumacao = excluded.arrumacao, updated_at = excluded.updated_at`,
  ).run(userId, arrumacao);
}

// ---------- Quem entra no quarto, e o destaque da estante de troféus (trofeus-routes.ts) ----------

export function acessoDoQuarto(userId: number): 'publico' | 'amigos' | 'privado' {
  const l = db.prepare('SELECT modo FROM quarto_acesso WHERE user_id = ?').get(userId) as { modo: 'publico' | 'amigos' | 'privado' } | undefined;
  return l?.modo ?? 'amigos';
}

export function mudarAcessoDoQuarto(userId: number, modo: 'publico' | 'amigos' | 'privado') {
  db.prepare('INSERT INTO quarto_acesso (user_id, modo) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET modo = excluded.modo').run(userId, modo);
}

export function convidadosDoQuarto(dono: number): number[] {
  return (db.prepare('SELECT convidado_id AS id FROM quarto_convidados WHERE dono_id = ? ORDER BY em').all(dono) as { id: number }[]).map((l) => l.id);
}

export function foiConvidadoAoQuarto(dono: number, convidado: number): boolean {
  return !!db.prepare('SELECT 1 FROM quarto_convidados WHERE dono_id = ? AND convidado_id = ?').get(dono, convidado);
}

/** Devolve se o convite é NOVO (o aviso só vai na primeira vez). */
export function convidarAoQuarto(dono: number, convidado: number): boolean {
  return db.prepare('INSERT OR IGNORE INTO quarto_convidados (dono_id, convidado_id) VALUES (?, ?)').run(dono, convidado).changes > 0;
}

export function desconvidarDoQuarto(dono: number, convidado: number) {
  db.prepare('DELETE FROM quarto_convidados WHERE dono_id = ? AND convidado_id = ?').run(dono, convidado);
}

export function destaqueDe(userId: number): string[] {
  const l = db.prepare('SELECT itens FROM trofeus_destaque WHERE user_id = ?').get(userId) as { itens: string } | undefined;
  return l ? (JSON.parse(l.itens) as string[]) : [];
}

export function guardarDestaque(userId: number, itens: string[]) {
  db.prepare('INSERT INTO trofeus_destaque (user_id, itens) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET itens = excluded.itens').run(userId, JSON.stringify(itens));
}

// ---------- A Corrida dos coelhos ----------

export interface RecordeDaCorrida {
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  /** O coelho pronto que a pessoa usa de avatar (1 a 16), para correr com as cores dele; null = o mascote. */
  avatarPronto: AvatarDoJogo;
  tempoMs: number;
  voltas: number[];
  em: string;
}

/** O recorde da pessoa e o dos amigos aceitos dela, nesta pista, do mais rápido ao mais lento (sem o fantasma). */
export function recordesDaCorrida(userId: number, pista: string): RecordeDaCorrida[] {
  const linhas = db
    .prepare(
      `SELECT r.user_id AS userId, u.username AS username, u.nome_exibicao AS nomeDeExibicao, COALESCE(u.coelho, u.avatar_pronto) AS avatarPronto, r.tempo_ms AS tempoMs,
              r.voltas AS voltas, r.em AS em
       FROM corrida_recordes r JOIN users u ON u.id = r.user_id
       WHERE r.pista = ? AND (r.user_id = ? OR r.user_id IN (
         SELECT CASE WHEN menor_id = ? THEN maior_id ELSE menor_id END FROM friendships
         WHERE ? IN (menor_id, maior_id) AND situacao = 'aceita'))
       ORDER BY r.tempo_ms LIMIT 30`,
    )
    .all(pista, userId, userId, userId) as unknown as (Omit<RecordeDaCorrida, 'voltas'> & { voltas: string })[];
  return linhas.map((l) => ({ ...l, voltas: JSON.parse(l.voltas) as number[] }));
}

export function recordeDaCorrida(userId: number, pista: string): { tempoMs: number; amostras: string } | null {
  const linha = db
    .prepare('SELECT tempo_ms AS tempoMs, amostras FROM corrida_recordes WHERE user_id = ? AND pista = ?')
    .get(userId, pista) as { tempoMs: number; amostras: string } | undefined;
  return linha ?? null;
}

/** Os troféus da pessoa (para o "Levar seus dados"): só os ids de contra quem, como estão guardados. */
export function trofeusParaLevar(userId: number) {
  return (db
    .prepare('SELECT id, evento, community_id AS communityId, pista, posicao, tempo_ms AS tempoMs, pontos, rivais, em FROM corrida_trofeus WHERE user_id = ? ORDER BY em')
    .all(userId) as { rivais: string }[]).map((l) => ({ ...l, rivais: JSON.parse(l.rivais) as number[] }));
}

/** Os recordes da pessoa em todas as pistas, com o fantasma (para o "Levar seus dados"). */
export function corridasDe(userId: number) {
  const linhas = db
    .prepare('SELECT pista, tempo_ms AS tempoMs, voltas, amostras, em FROM corrida_recordes WHERE user_id = ? ORDER BY pista')
    .all(userId) as { pista: string; tempoMs: number; voltas: string; amostras: string; em: string }[];
  return linhas.map((l) => ({ ...l, voltas: JSON.parse(l.voltas) as number[], fantasma: JSON.parse(l.amostras) as number[], amostras: undefined }));
}

/** Guarda se for o melhor da pessoa nesta pista. Devolve o tempo que valia antes (null se não havia). */
export function guardarCorrida(userId: number, pista: string, tempoMs: number, voltas: number[], amostras: string): { anterior: number | null; recorde: boolean } {
  const antes = recordeDaCorrida(userId, pista);
  if (antes && antes.tempoMs <= tempoMs) return { anterior: antes.tempoMs, recorde: false };
  db.prepare(
    `INSERT INTO corrida_recordes (user_id, pista, tempo_ms, voltas, amostras, em)
     VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(user_id, pista) DO UPDATE SET tempo_ms = excluded.tempo_ms, voltas = excluded.voltas,
       amostras = excluded.amostras, em = excluded.em`,
  ).run(userId, pista, tempoMs, JSON.stringify(voltas), amostras);
  return { anterior: antes?.tempoMs ?? null, recorde: true };
}

export interface TrofeuDaCorrida {
  id: number;
  pista: string;
  posicao: number;
  tempoMs: number | null;
  pontos: number | null;
  em: string;
  /** Contra quem: os que ainda têm conta, com o nome de agora; `excluidos` conta os que não têm mais. */
  rivais: { userId: number; username: string; nomeDeExibicao: string | null }[];
  excluidos: number;
}

export function guardarTrofeu(t: { userId: number; evento: string; communityId: number; pista: string; posicao: number; tempoMs: number | null; pontos: number | null; rivais: number[] }) {
  db.prepare(
    'INSERT INTO corrida_trofeus (user_id, evento, community_id, pista, posicao, tempo_ms, pontos, rivais) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(t.userId, t.evento, t.communityId, t.pista, t.posicao, t.tempoMs, t.pontos, JSON.stringify(t.rivais));
}

/** Os troféus de alguém, do mais novo ao mais velho (no máximo 200). */
export function trofeusDe(userId: number): TrofeuDaCorrida[] {
  const linhas = db
    .prepare('SELECT id, pista, posicao, tempo_ms AS tempoMs, pontos, rivais, em FROM corrida_trofeus WHERE user_id = ? ORDER BY em DESC, id DESC LIMIT 200')
    .all(userId) as { id: number; pista: string; posicao: number; tempoMs: number | null; pontos: number | null; rivais: string; em: string }[];
  // só quem JÁ existia no dia do troféu (revisão de 03/11/2026): o SQLite reaproveita o id da conta mais nova quando ela é
  // excluída, e a conta seguinte apareceria no troféu dos outros no lugar de quem saiu
  const pessoa = db.prepare('SELECT id, username, nome_exibicao AS nomeDeExibicao FROM users WHERE id = ? AND created_at <= ?');
  return linhas.map((l) => {
    const ids = JSON.parse(l.rivais) as number[];
    const rivais = ids
      // os robôs da corrida na sala (id negativo, 24/11/2026): pelo nome de robô, com o 🤖
      .map((id) => (id < 0 ? { id, username: nomeDoPilotoRobo(id), nomeDeExibicao: null } : (pessoa.get(id, l.em) as { id: number; username: string; nomeDeExibicao: string | null } | undefined)))
      .filter((u): u is { id: number; username: string; nomeDeExibicao: string | null } => !!u)
      .map((u) => ({ userId: u.id, username: u.username, nomeDeExibicao: u.nomeDeExibicao }));
    return { id: l.id, pista: l.pista, posicao: l.posicao, tempoMs: l.tempoMs, pontos: l.pontos, em: l.em, rivais, excluidos: ids.length - rivais.length };
  });
}

/** Uma Copa da Cenoura que a turma correu até o fim. */
export function registrarCopa(communityId: number, jogadores: number) {
  if (!communityId) return;
  db.prepare('INSERT INTO corrida_copas (community_id, jogadores) VALUES (?, ?)').run(communityId, jogadores);
}

export function copasDaComunidade(communityId: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM corrida_copas WHERE community_id = ? AND jogadores >= 2').get(communityId) as { n: number }).n;
}

// ---------- O Pulo do coelho (a corrida de plataforma) ----------

export interface RecordeDoPulo {
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  tempoMs: number;
  em: string;
}

/** O recorde da pessoa e o dos amigos aceitos dela, nesta fase, do mais rápido ao mais lento (sem o fantasma). */
export function recordesDoPulo(userId: number, fase: string): RecordeDoPulo[] {
  return db
    .prepare(
      `SELECT r.user_id AS userId, u.username AS username, u.nome_exibicao AS nomeDeExibicao, r.tempo_ms AS tempoMs, r.em AS em
       FROM plataforma_recordes r JOIN users u ON u.id = r.user_id
       WHERE r.fase = ? AND (r.user_id = ? OR r.user_id IN (
         SELECT CASE WHEN menor_id = ? THEN maior_id ELSE menor_id END FROM friendships
         WHERE ? IN (menor_id, maior_id) AND situacao = 'aceita'))
       ORDER BY r.tempo_ms LIMIT 30`,
    )
    .all(fase, userId, userId, userId) as unknown as RecordeDoPulo[];
}

export function recordeDoPulo(userId: number, fase: string): { tempoMs: number; amostras: string } | null {
  const linha = db
    .prepare('SELECT tempo_ms AS tempoMs, amostras FROM plataforma_recordes WHERE user_id = ? AND fase = ?')
    .get(userId, fase) as { tempoMs: number; amostras: string } | undefined;
  return linha ?? null;
}

/** Os recordes da pessoa em todas as fases, com o fantasma (para o "Levar seus dados"). */
export function pulosDe(userId: number) {
  const linhas = db
    .prepare('SELECT fase, tempo_ms AS tempoMs, amostras, em FROM plataforma_recordes WHERE user_id = ? ORDER BY fase')
    .all(userId) as { fase: string; tempoMs: number; amostras: string; em: string }[];
  return linhas.map((l) => ({ fase: l.fase, tempoMs: l.tempoMs, em: l.em, fantasma: JSON.parse(l.amostras) as number[] }));
}

/** Guarda se for o melhor da pessoa nesta fase. Devolve o tempo que valia antes (null se não havia). */
export function guardarPulo(userId: number, fase: string, tempoMs: number, amostras: string): { anterior: number | null; recorde: boolean } {
  const antes = recordeDoPulo(userId, fase);
  if (antes && antes.tempoMs <= tempoMs) return { anterior: antes.tempoMs, recorde: false };
  db.prepare(
    `INSERT INTO plataforma_recordes (user_id, fase, tempo_ms, amostras, em)
     VALUES (?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(user_id, fase) DO UPDATE SET tempo_ms = excluded.tempo_ms, amostras = excluded.amostras, em = excluded.em`,
  ).run(userId, fase, tempoMs, amostras);
  return { anterior: antes?.tempoMs ?? null, recorde: true };
}

/** Uma fase do contra o relógio corrida até o fim, para o painel de uso (como registrarCorrida, com o jogo 'plataforma'). */
export function registrarPulo(userId: number, tempoMs: number) {
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO minijogo_partidas (jogo, community_id, channel_id, criada_por, jogadores, comecou_em, terminou_em, completa)
       VALUES ('plataforma', 0, 0, ?, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1)`,
    )
    .run(userId, `-${Math.round(tempoMs / 1000)} seconds`);
  db.prepare('INSERT OR IGNORE INTO minijogo_jogadores (partida_id, user_id) VALUES (?, ?)').run(Number(lastInsertRowid), userId);
}

// ---------- O salão de cada comunidade ----------

// O PONTO DE VOLTA (18/10/2026): com a turma arrumando, quem administra precisa de um jeito de desfazer. A página salva a
// cada mudança, então "a versão anterior" seria só o último passo; o que se guarda é o salão COMO ESTAVA ANTES de a
// pessoa que mexeu por último começar (outra pessoa mexendo = novo ponto de volta). Desfazer volta a ele, e ele se apaga.
addColumnIfMissing('saloes', 'anterior', 'TEXT');

export interface SalaoGuardado {
  arrumacao: string;
  em: string;
  /** Quem mexeu por último (null: a conta já não existe). */
  por: number | null;
  /** Há como voltar ao salão de antes dessa pessoa? */
  temAnterior: boolean;
}

export function lerSalao(communityId: number): SalaoGuardado | null {
  const linha = db
    .prepare('SELECT arrumacao, updated_at AS em, updated_by AS por, anterior IS NOT NULL AS temAnterior FROM saloes WHERE community_id = ?')
    .get(communityId) as (Omit<SalaoGuardado, 'temAnterior'> & { temAnterior: number }) | undefined;
  return linha ? { ...linha, temAnterior: linha.temAnterior === 1 } : null;
}

export function guardarSalao(communityId: number, userId: number, arrumacao: string) {
  // Outra pessoa começou a mexer: o salão como está agora vira o ponto de volta.
  db.prepare('UPDATE saloes SET anterior = arrumacao WHERE community_id = ? AND (updated_by IS NULL OR updated_by != ?)').run(communityId, userId);
  db.prepare(
    `INSERT INTO saloes (community_id, arrumacao, updated_by, updated_at) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(community_id) DO UPDATE SET arrumacao = excluded.arrumacao, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
  ).run(communityId, arrumacao, userId);
}

/** Volta o salão ao que era antes de quem mexeu por último. false: não havia ponto de volta. */
export function voltarSalao(communityId: number, userId: number): boolean {
  return (
    db
      .prepare(
        `UPDATE saloes SET arrumacao = anterior, anterior = NULL, updated_by = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE community_id = ? AND anterior IS NOT NULL`,
      )
      .run(userId, communityId).changes > 0
  );
}

// ---------- Amizades ----------

/**
 * O par, sempre na mesma ordem.
 *
 * Toda consulta e toda gravação passam por aqui. É o que faz a chave primária valer: sem a ordem
 * fixa, (3,7) e (7,3) seriam dois pedidos diferentes para a mesma dupla, e o banco aceitaria os dois.
 */
function par(a: number, b: number): [number, number] {
  return a < b ? [a, b] : [b, a];
}

export type SituacaoDeAmizade = 'pendente' | 'aceita';

export interface Amizade {
  /** A OUTRA pessoa — quem pergunta nunca aparece na própria lista. */
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  avatarVersion: number | null;
  situacao: SituacaoDeAmizade;
  /** Verdadeiro quando o pedido partiu de quem está perguntando. Só vale enquanto pendente. */
  euPedi: boolean;
  desde: string;
}

const amizadeSelect = `
  SELECT
    CASE WHEN f.menor_id = ? THEN f.maior_id ELSE f.menor_id END AS userId,
    u.username        AS username,
    u.nome_exibicao   AS nomeDeExibicao,
    u.avatar_version  AS avatarVersion,
    f.situacao        AS situacao,
    f.quem_pediu = ?  AS euPedi,
    COALESCE(f.aceita_em, f.criada_em) AS desde
  FROM friendships f
  JOIN users u ON u.id = CASE WHEN f.menor_id = ? THEN f.maior_id ELSE f.menor_id END
  WHERE ? IN (f.menor_id, f.maior_id)
`;

export function listarAmizades(userId: number): Amizade[] {
  const linhas = db
    .prepare(`${amizadeSelect} ORDER BY COALESCE(u.nome_exibicao, u.username) COLLATE NOCASE`)
    .all(userId, userId, userId, userId) as unknown as (Omit<Amizade, 'euPedi'> & { euPedi: number })[];
  // O SQLite devolve 0 e 1 para comparação, não booleano: converte aqui para a tela não precisar saber.
  return linhas.map((l) => ({ ...l, euPedi: Boolean(l.euPedi) }));
}

export function amizadeEntre(a: number, b: number): { situacao: SituacaoDeAmizade; quemPediu: number } | null {
  const [menor, maior] = par(a, b);
  const linha = db
    .prepare('SELECT situacao, quem_pediu AS quemPediu FROM friendships WHERE menor_id = ? AND maior_id = ?')
    .get(menor, maior) as { situacao: SituacaoDeAmizade; quemPediu: number } | undefined;
  return linha ?? null;
}

/** Devolve falso quando já existia alguma relação — o chamador decide o que dizer nesse caso. */
export function pedirAmizade(de: number, para: number): boolean {
  const [menor, maior] = par(de, para);
  const resultado = db
    .prepare(
      `INSERT INTO friendships (menor_id, maior_id, quem_pediu, situacao) VALUES (?, ?, ?, 'pendente')
       ON CONFLICT(menor_id, maior_id) DO NOTHING`,
    )
    .run(menor, maior, de);
  return resultado.changes > 0;
}

export function aceitarAmizade(quemAceita: number, oOutro: number): boolean {
  const [menor, maior] = par(quemAceita, oOutro);
  // `quem_pediu <> ?` é a trava que importa: sem ela, quem pediu aceitaria o próprio pedido e viraria
  // amigo de quem nunca respondeu. É uma linha de SQL no lugar de uma checagem que dá para esquecer.
  const resultado = db
    .prepare(
      `UPDATE friendships SET situacao = 'aceita', aceita_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE menor_id = ? AND maior_id = ? AND situacao = 'pendente' AND quem_pediu <> ?`,
    )
    .run(menor, maior, quemAceita);
  return resultado.changes > 0;
}

/** Serve para recusar um pedido e para desfazer uma amizade: nos dois casos a linha some. */
export function desfazerAmizade(a: number, b: number): boolean {
  const [menor, maior] = par(a, b);
  // o convite para o quarto vem da lista de amigos, e acaba com a amizade (trofeus-routes.ts)
  db.prepare('DELETE FROM quarto_convidados WHERE (dono_id = ? AND convidado_id = ?) OR (dono_id = ? AND convidado_id = ?)').run(a, b, b, a);
  return db.prepare('DELETE FROM friendships WHERE menor_id = ? AND maior_id = ?').run(menor, maior).changes > 0;
}

/**
 * Quem poderia ser seu amigo, e por quê.
 *
 * DUAS ORIGENS, e a ordem entre elas não é detalhe:
 *
 *   1. quem você JÁ CONVERSOU em conversa privada. É o sinal mais forte que existe — vocês já se
 *      falam, só não há nada guardado dizendo isso. Vem primeiro na lista.
 *   2. quem divide comunidade com você, ordenado por quantas: duas em comum é um conhecido melhor
 *      do que uma.
 *
 * O QUE NÃO ENTRA, e é decisão de privacidade e não limitação: qualquer pessoa com quem você não
 * tenha nenhuma dessas duas ligações. Uma lista de "pessoas que talvez você conheça" montada sobre o
 * Syden inteiro entregaria a existência de estranhos a estranhos — quem se cadastrou ontem apareceria
 * na tela de alguém que nunca o viu. Dividir comunidade já significa que vocês se veem na lista de
 * membros; ter conversado significa muito mais que isso.
 *
 * Mensagem em canal de comunidade NÃO é uma terceira origem: quem escreve num canal já é membro dela,
 * então já está coberto pela segunda — e usar "escreveu perto de você" acabaria sugerindo alguém que
 * você nunca notou num canal de mil pessoas.
 */
export interface SugestaoDeAmizade {
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  avatarVersion: number | null;
  /** Quantas comunidades vocês dividem. Pode ser zero quando a ligação é só a conversa privada. */
  emComum: number;
  /** Vocês já têm uma conversa privada aberta. É o motivo mais forte, e a tela diz isso. */
  jaConversaram: boolean;
}

export function sugestoesDeAmizade(userId: number, limite = 12): SugestaoDeAmizade[] {
  // Uma consulta só, com as duas origens somadas por UNION ALL e depois agrupadas: assim quem
  // aparece pelos dois motivos vira uma linha, e não duas.
  return db
    .prepare(
      `WITH candidatos AS (
         -- 1. Quem divide comunidade.
         SELECT m.user_id AS id, m.community_id AS comunidade, 0 AS conversa
           FROM community_members m
           JOIN community_members meus
             ON meus.community_id = m.community_id AND meus.user_id = ?
          WHERE m.user_id <> ?

         UNION ALL

         -- 2. Quem já está numa conversa privada com você. Vale para a conversa de dois e para o
         --    grupo: nos dois casos vocês já trocaram mensagem no mesmo lugar.
         SELECT cm.user_id AS id, NULL AS comunidade, 1 AS conversa
           FROM channel_members cm
           JOIN channels ch ON ch.id = cm.channel_id AND ch.type = 'dm'
           JOIN channel_members meus ON meus.channel_id = ch.id AND meus.user_id = ?
          WHERE cm.user_id <> ?
       )
       SELECT u.id                                AS userId,
              u.username                          AS username,
              u.nome_exibicao                     AS nomeDeExibicao,
              u.avatar_version                    AS avatarVersion,
              COUNT(DISTINCT c.comunidade)        AS emComum,
              MAX(c.conversa)                     AS jaConversaram
         FROM candidatos c
         JOIN users u ON u.id = c.id
        WHERE NOT EXISTS (
                SELECT 1 FROM friendships f
                 WHERE f.menor_id = MIN(?, u.id) AND f.maior_id = MAX(?, u.id)
              )
        GROUP BY u.id
        -- Quem você já conversou vem antes de quem só divide comunidade.
        ORDER BY jaConversaram DESC, emComum DESC, u.username COLLATE NOCASE
        LIMIT ?`,
    )
    .all(userId, userId, userId, userId, userId, userId, limite)
    .map((l) => {
      const linha = l as { userId: number; username: string; nomeDeExibicao: string | null; avatarVersion: number | null; emComum: number; jaConversaram: number };
      // O SQLite devolve 0 e 1 no lugar de booleano; a tela não precisa saber disso.
      return { ...linha, jaConversaram: Boolean(linha.jaConversaram) };
    });
}

// ---------- O selo da comunidade ----------

/**
 * Os fatos que decidem quais marcos a comunidade alcançou.
 *
 * Tudo sai de contagem: quantos membros, quantas contas diferentes escreveram, em quantos DIAS
 * diferentes houve conversa e quanto tempo de voz. Nenhuma linha aqui lê o texto de uma mensagem.
 */
export function fatosDaComunidade(communityId: number) {
  const uma = (sql: string) => (db.prepare(sql).get(communityId) as { n: number }).n;

  return {
    membros: uma('SELECT COUNT(*) AS n FROM community_members WHERE community_id = ?'),
    pessoasQueEscreveram: uma(
      `SELECT COUNT(DISTINCT ms.user_id) AS n FROM messages ms
         JOIN channels ch ON ch.id = ms.channel_id WHERE ch.community_id = ?`,
    ),
    // substr(...,1,10) recorta o "AAAA-MM-DD" da data ISO: é assim que dias diferentes viram contagem.
    diasComConversa: uma(
      `SELECT COUNT(DISTINCT substr(ms.created_at, 1, 10)) AS n FROM messages ms
         JOIN channels ch ON ch.id = ms.channel_id WHERE ch.community_id = ?`,
    ),
    // o de quem ainda tem conta, mais a soma de quem a excluiu (ver TEMPO DE QUEM SAIU)
    segundosDeVoz:
      uma(
        `SELECT COALESCE(SUM(strftime('%s', ended_at) - strftime('%s', started_at)), 0) AS n
           FROM usage_sessions WHERE community_id = ? AND kind = 'voice'`,
      ) + uma(`SELECT COALESCE(SUM(segundos), 0) AS n FROM tempo_de_quem_saiu WHERE community_id = ? AND kind = 'voice'`),
  };
}

export function lerSelo(communityId: number): { texto: string; icone: string; cor: string } | null {
  const linha = db
    .prepare('SELECT selo_texto AS texto, selo_icone AS icone, selo_cor AS cor FROM communities WHERE id = ?')
    .get(communityId) as { texto: string | null; icone: string | null; cor: string | null } | undefined;
  if (!linha?.texto || !linha.icone || !linha.cor) return null;
  return { texto: linha.texto, icone: linha.icone, cor: linha.cor };
}

export function guardarSelo(communityId: number, selo: { texto: string; icone: string; cor: string } | null) {
  db.prepare('UPDATE communities SET selo_texto = ?, selo_icone = ?, selo_cor = ? WHERE id = ?').run(
    selo?.texto ?? null,
    selo?.icone ?? null,
    selo?.cor ?? null,
    communityId,
  );
}

/**
 * Quais selos esta pessoa pode vestir.
 *
 * Só das comunidades de que ela PARTICIPA e que já conquistaram o selo. As duas condições valem
 * sempre, e não só na hora de escolher: alguém que saiu da comunidade não continua usando a
 * camiseta do time, e é por isso que quem lê confere de novo.
 */
export function selosQuePodeVestir(userId: number) {
  return db
    .prepare(
      `SELECT c.id AS communityId, c.name AS nome,
              c.selo_texto AS texto, c.selo_icone AS icone, c.selo_cor AS cor
         FROM community_members m
         JOIN communities c ON c.id = m.community_id
        WHERE m.user_id = ? AND c.selo_texto IS NOT NULL AND c.selo_icone IS NOT NULL AND c.selo_cor IS NOT NULL
        ORDER BY c.name COLLATE NOCASE`,
    )
    .all(userId) as unknown as { communityId: number; nome: string; texto: string; icone: string; cor: string }[];
}

/** Devolve falso quando a pessoa não pode vestir esse selo — e aí nada é gravado. */
export function vestirSelo(userId: number, communityId: number | null): boolean {
  if (communityId === null) {
    db.prepare('UPDATE users SET selo_comunidade = NULL WHERE id = ?').run(userId);
    return true;
  }
  // A conferência é do servidor, e não da tela: a lista de opções vem daqui, mas um pedido feito à
  // mão pediria a camiseta de um time do qual a pessoa nunca fez parte.
  if (!selosQuePodeVestir(userId).some((s) => s.communityId === communityId)) return false;
  db.prepare('UPDATE users SET selo_comunidade = ? WHERE id = ?').run(communityId, userId);
  return true;
}

/** Tira este selo do corpo de todo mundo: usado quando a comunidade deixa de ter selo. */
export function despirSeloDaComunidade(communityId: number) {
  db.prepare('UPDATE users SET selo_comunidade = NULL WHERE selo_comunidade = ?').run(communityId);
}

// ---------- Bloqueios ----------

/**
 * Existe bloqueio entre estes dois, em qualquer sentido?
 *
 * É esta pergunta — e não "fulano bloqueou beltrano" — que o resto do programa faz. Um bloqueio que
 * calasse só um dos lados não protegeria ninguém: quem bloqueou continuaria recebendo mensagem.
 */
export function haBloqueio(a: number, b: number): boolean {
  const linha = db
    .prepare(
      `SELECT 1 AS n FROM blocks
        WHERE (quem_bloqueou = ? AND bloqueado = ?) OR (quem_bloqueou = ? AND bloqueado = ?) LIMIT 1`,
    )
    .get(a, b, b, a);
  return linha !== undefined;
}

/** Quem esta pessoa bloqueou. Só ela vê a própria lista. */
export function listarBloqueios(userId: number): { userId: number; username: string; nomeDeExibicao: string | null; desde: string }[] {
  return db
    .prepare(
      `SELECT u.id AS userId, u.username AS username, u.nome_exibicao AS nomeDeExibicao, b.criado_em AS desde
         FROM blocks b JOIN users u ON u.id = b.bloqueado
        WHERE b.quem_bloqueou = ? ORDER BY u.username COLLATE NOCASE`,
    )
    .all(userId) as unknown as { userId: number; username: string; nomeDeExibicao: string | null; desde: string }[];
}

/**
 * Bloquear DESFAZ a amizade e qualquer pedido pendente.
 *
 * Sem isso sobraria um estado sem sentido: "amigo" de alguém com quem não se pode trocar mensagem.
 * E, pior, a pessoa continuaria aparecendo na lista de amigos de quem a bloqueou.
 */
export function bloquear(quemBloqueou: number, bloqueado: number): boolean {
  if (quemBloqueou === bloqueado) return false;
  if (!findUserById(bloqueado)) return false;
  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO blocks (quem_bloqueou, bloqueado) VALUES (?, ?) ON CONFLICT DO NOTHING').run(
      quemBloqueou,
      bloqueado,
    );
    const [menor, maior] = quemBloqueou < bloqueado ? [quemBloqueou, bloqueado] : [bloqueado, quemBloqueou];
    db.prepare('DELETE FROM friendships WHERE menor_id = ? AND maior_id = ?').run(menor, maior);
    db.prepare('DELETE FROM quarto_convidados WHERE (dono_id = ? AND convidado_id = ?) OR (dono_id = ? AND convidado_id = ?)').run(quemBloqueou, bloqueado, bloqueado, quemBloqueou);
    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** Desbloquear NÃO devolve a amizade: ela foi desfeita, e refazê-la é escolha das duas pessoas. */
export function desbloquear(quemBloqueou: number, bloqueado: number): boolean {
  return (
    db.prepare('DELETE FROM blocks WHERE quem_bloqueou = ? AND bloqueado = ?').run(quemBloqueou, bloqueado).changes > 0
  );
}

// ---------------------------------------------------------------------------------------------------
// O ESPAÇO DE BOAS-VINDAS DA COMUNIDADE
// ---------------------------------------------------------------------------------------------------

export interface BoasVindas {
  titulo: string;
  texto: string;
  /** Código da arte de fundo; o desenho mora em web/src/boasVindas.ts. */
  arte: string;
  /** Quem dá o recado: código do catálogo do site (o coelho do salão, ou um coelho pronto). */
  coelho: string;
}

/** O que o dono escreveu. Nulo quando a comunidade ainda não montou o espaço dela. */
export function lerBoasVindas(communityId: number): BoasVindas | null {
  const linha = db
    .prepare('SELECT bv_titulo AS titulo, bv_texto AS texto, bv_arte AS arte, bv_coelho AS coelho FROM communities WHERE id = ?')
    .get(communityId) as { titulo: string | null; texto: string | null; arte: string | null; coelho: string | null } | undefined;
  if (!linha?.titulo && !linha?.texto) return null;
  return { titulo: linha.titulo ?? '', texto: linha.texto ?? '', arte: linha.arte ?? 'aurora', coelho: linha.coelho ?? 'salao' };
}

export function guardarBoasVindas(communityId: number, bv: BoasVindas | null) {
  db.prepare('UPDATE communities SET bv_titulo = ?, bv_texto = ?, bv_arte = ?, bv_coelho = ? WHERE id = ?').run(
    bv?.titulo ?? null,
    bv?.texto ?? null,
    bv?.arte ?? null,
    bv?.coelho ?? null,
    communityId,
  );
}

/** Esta pessoa já viu as boas-vindas desta comunidade? */
export function jaViuBoasVindas(communityId: number, userId: number): boolean {
  const linha = db
    .prepare('SELECT viu_boas_vindas AS quando FROM community_members WHERE community_id = ? AND user_id = ?')
    .get(communityId, userId) as { quando: string | null } | undefined;
  return Boolean(linha?.quando);
}

/**
 * Marca que viu. É idempotente de propósito: guarda a PRIMEIRA vez, e chamadas seguintes não mexem.
 *
 * Sem o `IS NULL`, cada abertura sobrescreveria a data e a informação "quando esta pessoa chegou de
 * verdade" se perderia na primeira vez que alguém reabrisse a tela por curiosidade.
 */
export function marcarViuBoasVindas(communityId: number, userId: number) {
  db.prepare(
    `UPDATE community_members SET viu_boas_vindas = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE community_id = ? AND user_id = ? AND viu_boas_vindas IS NULL`,
  ).run(communityId, userId);
}

// ---------------------------------------------------------------------------------------------------
// MODO APRESENTAÇÃO: uma pessoa fala, as outras assistem
// ---------------------------------------------------------------------------------------------------

export type SituacaoNoPalco = 'palco' | 'mao';

export function ehApresentacao(channelId: number): boolean {
  const linha = db.prepare('SELECT apresentacao FROM channels WHERE id = ?').get(channelId) as
    | { apresentacao: number }
    | undefined;
  return linha?.apresentacao === 1;
}

/**
 * Liga ou desliga o modo apresentação.
 *
 * Desligar LIMPA o palco e as mãos. Sem isso, uma sala que voltasse ao normal e fosse posta em
 * apresentação de novo reapareceria com o palco de semanas atrás — e ninguém entenderia por que aquelas
 * pessoas específicas podem falar.
 */
export function definirApresentacao(channelId: number, ligado: boolean) {
  db.prepare('UPDATE channels SET apresentacao = ? WHERE id = ?').run(ligado ? 1 : 0, channelId);
  if (!ligado) db.prepare('DELETE FROM channel_palco WHERE channel_id = ?').run(channelId);
}

export interface NoPalco {
  userId: number;
  username: string;
  situacao: SituacaoNoPalco;
  desde: string;
}

/** Quem está no palco e quem levantou a mão, em ordem de chegada. */
export function lerPalco(channelId: number): NoPalco[] {
  return db
    .prepare(
      `SELECT p.user_id AS userId, u.username, p.situacao, p.desde
       FROM channel_palco p JOIN users u ON u.id = p.user_id
       WHERE p.channel_id = ?
       ORDER BY p.desde`,
    )
    .all(channelId) as unknown as NoPalco[];
}

export function situacaoNoPalco(channelId: number, userId: number): SituacaoNoPalco | null {
  const linha = db
    .prepare('SELECT situacao FROM channel_palco WHERE channel_id = ? AND user_id = ?')
    .get(channelId, userId) as { situacao: SituacaoNoPalco } | undefined;
  return linha?.situacao ?? null;
}

/**
 * Põe alguém no palco ou na fila de mãos levantadas.
 *
 * O `desde` só é reescrito quando a situação MUDA. Assim quem levantou a mão primeiro continua sendo o
 * primeiro da fila mesmo que alguma outra coisa toque nesta linha — e a fila de mão levantada só é justa
 * se a ordem for a de quem pediu antes.
 */
export function porNoPalco(channelId: number, userId: number, situacao: SituacaoNoPalco) {
  db.prepare(
    `INSERT INTO channel_palco (channel_id, user_id, situacao) VALUES (?, ?, ?)
     ON CONFLICT (channel_id, user_id) DO UPDATE SET
       situacao = excluded.situacao,
       desde = CASE WHEN channel_palco.situacao = excluded.situacao THEN channel_palco.desde
                    ELSE strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END`,
  ).run(channelId, userId, situacao);
}

export function tirarDoPalco(channelId: number, userId: number) {
  db.prepare('DELETE FROM channel_palco WHERE channel_id = ? AND user_id = ?').run(channelId, userId);
}

// ---------------------------------------------------------------------------------------------------
// A FILA DE RECONFERÊNCIA DO SHIELD
// ---------------------------------------------------------------------------------------------------

export interface NaFila {
  sha256: string;
  onde: string;
  alvoId: number;
  quando: string;
  tentativas: number;
}

/**
 * Anota uma imagem que entrou sem conferência.
 *
 * O `ON CONFLICT DO NOTHING` importa: a mesma imagem pode entrar em vários lugares durante uma queda
 * do Shield, e cada um deles precisa da própria linha — mas a mesma imagem no mesmo lugar não.
 */
export function porNaFilaDoShield(sha256: string, onde: string, alvoId: number) {
  db.prepare(
    'INSERT INTO shield_fila (sha256, onde, alvo_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
  ).run(sha256, onde, alvoId);
}

export function lerFilaDoShield(quantos = 20): NaFila[] {
  return db
    .prepare(
      `SELECT sha256, onde, alvo_id AS alvoId, quando, tentativas FROM shield_fila
       ORDER BY tentativas, quando LIMIT ?`,
    )
    .all(quantos) as unknown as NaFila[];
}

export function tamanhoDaFilaDoShield(): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM shield_fila').get() as { n: number }).n;
}

export function tirarDaFilaDoShield(sha256: string, onde: string, alvoId: number) {
  db.prepare('DELETE FROM shield_fila WHERE sha256 = ? AND onde = ? AND alvo_id = ?').run(sha256, onde, alvoId);
}

/** Tira da fila TODAS as entradas de um arquivo: o positivo já levou todas as cópias dele. */
export function tirarShaDaFilaDoShield(sha256: string) {
  db.prepare('DELETE FROM shield_fila WHERE sha256 = ?').run(sha256);
}

/**
 * Conta mais uma tentativa que falhou.
 *
 * Sem isto, um item que o Shield nunca consegue conferir ficaria eternamente na frente da fila e os
 * outros nunca seriam vistos — a ordenação é por tentativas primeiro, justamente para o que já falhou
 * ir para o fim.
 */
export function maisUmaTentativaNoShield(sha256: string, onde: string, alvoId: number) {
  db.prepare(
    'UPDATE shield_fila SET tentativas = tentativas + 1 WHERE sha256 = ? AND onde = ? AND alvo_id = ?',
  ).run(sha256, onde, alvoId);
}

// ---------------------------------------------------------------------------------------------------
// A PROVA DO SHIELD: o que a reconferência achou depois de a imagem já estar no ar (ver reconferencia.ts)
// ---------------------------------------------------------------------------------------------------

/*
 * Quando a fila do Shield é reconferida e uma imagem que JÁ ESTAVA NO AR dá positivo, ela sai de todo lugar onde
 * aparecia, e o arquivo fica guardado aqui como prova (ECA Digital, arts. 27 e 28: remover, guardar e comunicar).
 *
 * AS MESMAS REGRAS DA CAIXA-PRETA, e pelo mesmo motivo: NÃO EXISTE ROTA. A denúncia grave que nasce junto não
 * aponta o arquivo (sem `sha`), então o painel não tem imagem para mostrar — quem cuida do Syden não deve ver nem
 * repassar o material (docs/autoridades.md). Só sai pelo servidor, a pedido de autoridade. Um teste varre
 * server/src e falha se outro arquivo além deste citar a tabela. Sem prazo de limpeza: fica enquanto a autoridade
 * precisar, e a vassoura de órfãos (scripts/limpar-orfaos.mjs) não apaga o arquivo porque lê esta tabela.
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS shield_provas (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    quando        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    sha           TEXT NOT NULL,
    onde          TEXT NOT NULL,
    alvo_id       INTEGER NOT NULL,
    autor_id      INTEGER,
    classificacao TEXT,
    tipo          TEXT,
    denuncia_id   INTEGER
  );
`);

/** As tabelas onde mora uma imagem enviada, com o que diz quem a subiu. */
const IMAGENS_POR_SHA = [
  { tabela: 'avatars', autor: 'user_id' },
  { tabela: 'community_icons', autor: 'NULL' },
  { tabela: 'community_banners', autor: 'NULL' },
  { tabela: 'emojis', autor: 'created_by' },
  { tabela: 'emoji_pack_items', autor: '(SELECT created_by FROM emoji_packs p WHERE p.id = emoji_pack_items.pack_id)' },
  { tabela: 'attachments', autor: '(SELECT user_id FROM messages m WHERE m.id = attachments.message_id)' },
];

/** O tipo e, se a linha é antiga (antes dos arquivos irem para o disco), os bytes de uma imagem pelo sha. */
export function imagemPeloSha(sha: string): { mime: string; data: Buffer } | undefined {
  for (const { tabela } of IMAGENS_POR_SHA) {
    const linha = db.prepare(`SELECT mime, data FROM ${tabela} WHERE sha = ? LIMIT 1`).get(sha) as { mime: string; data: Uint8Array } | undefined;
    if (linha) return { mime: linha.mime, data: Buffer.from(linha.data) };
  }
  return undefined;
}

export interface RetiradoPeloShield {
  avatares: number[];
  icones: number[];
  capas: number[];
  emojis: { id: number; communityId: number }[];
  anexos: { id: number; messageId: number; channelId: number; mensagemApagada: boolean }[];
  /** Quem subiu cada cópia (sem repetição; vazio quando não se sabe, como no ícone da comunidade). */
  autores: number[];
}

/**
 * Tira a imagem de TODO lugar onde ela aparece (todas as cópias, pelo sha), inclusive das conversas privadas — ao
 * contrário da retirada por direito autoral, aqui não há o que preservar. Não apaga o arquivo: ele fica como prova.
 */
export function retirarPeloShield(sha: string): RetiradoPeloShield {
  const r: RetiradoPeloShield = { avatares: [], icones: [], capas: [], emojis: [], anexos: [], autores: [] };
  const autores = new Set<number>();
  db.exec('BEGIN');
  try {
    for (const { tabela, autor } of IMAGENS_POR_SHA) {
      for (const { quem } of db.prepare(`SELECT ${autor} AS quem FROM ${tabela} WHERE sha = ?`).all(sha) as { quem: number | null }[]) {
        if (quem !== null) autores.add(quem);
      }
    }
    for (const { id } of db.prepare('SELECT user_id AS id FROM avatars WHERE sha = ?').all(sha) as { id: number }[]) {
      db.prepare('DELETE FROM avatars WHERE user_id = ?').run(id);
      db.prepare('UPDATE users SET avatar_version = NULL WHERE id = ?').run(id);
      r.avatares.push(id);
    }
    for (const { id } of db.prepare('SELECT community_id AS id FROM community_icons WHERE sha = ?').all(sha) as { id: number }[]) {
      setCommunityIcon(id, null);
      r.icones.push(id);
    }
    for (const { id } of db.prepare('SELECT community_id AS id FROM community_banners WHERE sha = ?').all(sha) as { id: number }[]) {
      setCommunityBanner(id, null);
      r.capas.push(id);
    }
    r.emojis = db.prepare('SELECT id, community_id AS communityId FROM emojis WHERE sha = ?').all(sha) as RetiradoPeloShield['emojis'];
    db.prepare('DELETE FROM emojis WHERE sha = ?').run(sha);
    db.prepare('DELETE FROM emoji_pack_items WHERE sha = ?').run(sha);
    // as figurinhas (04/11/2026): de todas as coleções, e quem guardou conta como quem subiu (não há outra pista)
    for (const { quem } of db.prepare('SELECT user_id AS quem FROM figurinhas WHERE sha = ?').all(sha) as { quem: number }[]) autores.add(quem);
    db.prepare('DELETE FROM figurinhas WHERE sha = ?').run(sha);
    db.prepare('DELETE FROM avatares_anteriores WHERE sha = ?').run(sha);
    // a foto da pergunta de um bolão (15/11/2026): sai a foto, a pergunta fica
    for (const { quem } of db.prepare('SELECT criado_por AS quem FROM boloes WHERE sha = ?').all(sha) as { quem: number | null }[]) if (quem !== null) autores.add(quem);
    db.prepare('UPDATE boloes SET sha = NULL, mime = NULL WHERE sha = ?').run(sha);
    const anexos = db
      .prepare('SELECT a.id, a.message_id AS messageId, m.channel_id AS channelId FROM attachments a JOIN messages m ON m.id = a.message_id WHERE a.sha = ?')
      .all(sha) as { id: number; messageId: number; channelId: number }[];
    for (const l of anexos) {
      db.prepare('DELETE FROM attachments WHERE id = ?').run(l.id);
      // Mensagem que ficou sem texto e sem anexo some, como na retirada por direito autoral.
      const resto = db.prepare('SELECT COUNT(*) AS n FROM attachments WHERE message_id = ?').get(l.messageId) as { n: number };
      const mensagem = db.prepare('SELECT content FROM messages WHERE id = ?').get(l.messageId) as { content: string } | undefined;
      const vazia = !!mensagem && resto.n === 0 && mensagem.content.trim() === '';
      if (vazia) db.prepare('DELETE FROM messages WHERE id = ?').run(l.messageId);
      r.anexos.push({ ...l, mensagemApagada: vazia });
    }
    db.exec('COMMIT');
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
  r.autores = [...autores];
  return r;
}

export function guardarProvaDoShield(prova: {
  sha: string;
  onde: string;
  alvoId: number;
  autorId: number | null;
  classificacao?: string;
  tipo?: string;
  denunciaId: number;
}) {
  db.prepare(
    `INSERT INTO shield_provas (sha, onde, alvo_id, autor_id, classificacao, tipo, denuncia_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(prova.sha, prova.onde, prova.alvoId, prova.autorId, prova.classificacao ?? null, prova.tipo ?? null, prova.denunciaId);
}

// ---------------------------------------------------------------------------------------------------
// A AULA: o link direto para uma sala de voz, e quem entra por ele só para aquela aula.
//
// Pedido de um professor que dá aula de idiomas pelo Zoom (05/10/2026): os alunos não são de
// tecnologia, e cadastro, convite, achar a comunidade e achar a sala são quatro portas a mais. O link
// leva direto para a sala; quem não tem conta entra só com o nome, numa CONTA TEMPORÁRIA que vale até
// o link vencer e então é apagada — pelo mesmo caminho de qualquer exclusão, a caixa-preta incluída
// (ver CLAUDE.md): temporária para quem usa, não para a prova.
//
// NÃO É O INTERCÂMBIO ARQUIVADO. Aquele era desconhecido encontrando desconhecido; aqui é uma turma
// fechada, com alguém responsável, que convida os próprios alunos e pode desligar o link.
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS aulas (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    token        TEXT NOT NULL UNIQUE,
    channel_id   INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    criada_por   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    criada_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    expira_em    TEXT NOT NULL,
    revogada     INTEGER NOT NULL DEFAULT 0
  );
`);

// Até quando a conta existe. Nulo = conta comum, para sempre. Preenchido = entrou por um link de aula.
addColumnIfMissing('users', 'temporario_ate', 'TEXT');

export interface Aula {
  id: number;
  token: string;
  channelId: number;
  communityId: number;
  expiraEm: string;
  criadaEm: string;
}

const colunasDaAula =
  'a.id, a.token, a.channel_id AS channelId, a.community_id AS communityId, a.expira_em AS expiraEm, a.criada_em AS criadaEm';
const aulaValida = "a.revogada = 0 AND a.expira_em > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

export function criarAula(channelId: number, communityId: number, criadaPor: number, horas: number): Aula {
  const token = randomBytes(18).toString('base64url');
  const expira = new Date(Date.now() + horas * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO aulas (token, channel_id, community_id, criada_por, expira_em) VALUES (?, ?, ?, ?, ?)').run(
    token,
    channelId,
    communityId,
    criadaPor,
    expira,
  );
  return aulaPeloToken(token)!;
}

/** O link ainda valendo, com os nomes da sala e da comunidade; vencido ou desligado vem undefined. */
export function aulaPeloToken(token: string) {
  return db
    .prepare(
      `SELECT ${colunasDaAula}, ch.name AS sala, co.name AS comunidade
       FROM aulas a JOIN channels ch ON ch.id = a.channel_id JOIN communities co ON co.id = a.community_id
       WHERE a.token = ? AND ${aulaValida}`,
    )
    .get(token) as (Aula & { sala: string; comunidade: string }) | undefined;
}

export function aulasDaSala(channelId: number): Aula[] {
  return db.prepare(`SELECT ${colunasDaAula} FROM aulas a WHERE a.channel_id = ? AND ${aulaValida} ORDER BY a.id DESC`).all(channelId) as unknown as Aula[];
}

/** Desliga o link. Quem já entrou por ele continua até a conta vencer; ninguém novo entra. */
export function revogarAula(id: number, communityId: number) {
  return db.prepare('UPDATE aulas SET revogada = 1 WHERE id = ? AND community_id = ?').run(id, communityId).changes > 0;
}

/**
 * Cria a conta de quem entra só com o nome. O nome de usuário do Syden não aceita espaço nem acento
 * fora de letras, e precisa ser único: "Maria Clara" vira "Maria.Clara-482".
 */
export function criarUsuarioTemporario(nome: string, ate: string): User {
  const base =
    nome
      .normalize('NFC')
      .trim()
      .replace(/\s+/g, '.')
      .replace(/[^\p{L}\p{N}_.-]/gu, '')
      .slice(0, 24) || 'aluno';
  let username = '';
  for (let tentativa = 0; tentativa < 20; tentativa++) {
    const candidato = `${base}-${100 + Math.floor(Math.random() * 900)}`;
    if (!findUserByName(candidato)) {
      username = candidato;
      break;
    }
  }
  if (!username) username = `${base}-${randomBytes(3).toString('hex')}`;
  const user = createUserSemSenha(username, null);
  db.prepare('UPDATE users SET temporario_ate = ? WHERE id = ?').run(ate, user.id);
  // Lida de novo, e não a de cima: aquela saiu antes da marca de temporária, e o app decide o modo sala
  // por ela — sem isto, a aluna recebia "Sair do modo sala" em vez de "Sair da aula".
  return findUserById(user.id)!;
}

export function ehTemporario(userId: number): boolean {
  return !!db.prepare('SELECT 1 FROM users WHERE id = ? AND temporario_ate IS NOT NULL').get(userId);
}

/** Apaga as contas temporárias vencidas, pelo caminho normal de exclusão (caixa-preta incluída). */
export function limparTemporariosVencidos(): number {
  const vencidos = db
    .prepare("SELECT id FROM users WHERE temporario_ate IS NOT NULL AND temporario_ate < strftime('%Y-%m-%dT%H:%M:%fZ', 'now')")
    .all() as { id: number }[];
  for (const { id } of vencidos) deleteAccount(id);
  return vencidos.length;
}

// ---------------------------------------------------------------------------------------------------
// OS CARGOS PERSONALIZADOS: "Veterano", "Moderação de jogos", "Turma de 2026" — nome e cor que a
// comunidade cria e dá a quem quiser.
//
// Pedido de 06/10/2026, depois de olhar o MEE6: metade das funções dele (cargo por nível, cargo por
// reação, cargo de quem entra) é dar e tirar cargo. Sem cargos, nada disso tem onde se apoiar.
//
// CARGO É IDENTIDADE, NÃO PODER. Quem pode o quê continua nos três papéis de sempre (dono,
// administrador, membro). Um cargo que desse poder de moderação abriria um flanco que hoje não existe —
// errar a configuração de um "Ajudante" daria a alguém o botão de apagar mensagens de todo mundo. Se um
// dia for preciso, entra de propósito, com teste, e não como efeito colateral de um enfeite.
//
// A EXCEÇÃO, de propósito (decisão dele, 18/10/2026): ARRUMAR O SALÃO. Quem administra marca no cargo "Pode
// arrumar o salão", e quem tem o cargo mexe nos móveis e nos estados do salão (salao-routes.ts) — e em nada
// mais. É o equilíbrio que ele pediu entre o dono fazer toda a manutenção e a turma contribuir sem bagunçar:
// o salão guarda quem mexeu por último, e quem administra desfaz (ver "O salão de cada comunidade").
//
// A SEGUNDA EXCEÇÃO (pedido dele, 23/11/2026, pelo mapa das permissões do Discord): MODERAR A CONVERSA. Um
// interruptor fixo, "Pode moderar a conversa": quem tem o cargo apaga a mensagem dos outros e fixa e desafixa,
// na comunidade do cargo — e em nada mais. Banir, tirar alguém, mexer nos cargos e nas configurações continua só
// de quem administra. A conta é uma só (`podeModerar`), e toda rota de moderação de mensagem passa por ela.
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS cargos (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    nome         TEXT NOT NULL,
    cor          TEXT NOT NULL,
    -- Aparece como um grupo à parte na lista de membros, como no Discord.
    separado     INTEGER NOT NULL DEFAULT 0,
    -- Ordem na lista: o de menor posição vem primeiro, e é ele que decide o grupo de quem tem vários.
    posicao      INTEGER NOT NULL DEFAULT 0,
    criado_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS cargos_da_comunidade ON cargos(community_id);

  CREATE TABLE IF NOT EXISTS cargos_dos_membros (
    cargo_id     INTEGER NOT NULL REFERENCES cargos(id) ON DELETE CASCADE,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (cargo_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS cargos_de_quem ON cargos_dos_membros(community_id, user_id);
`);
addColumnIfMissing('cargos', 'arruma_salao', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('cargos', 'modera', 'INTEGER NOT NULL DEFAULT 0');

export interface Cargo {
  id: number;
  communityId: number;
  nome: string;
  cor: string;
  separado: boolean;
  posicao: number;
  /** Um dos dois poderes que um cargo dá: arrumar o salão (ver A EXCEÇÃO, acima). */
  arrumaSalao: boolean;
  /** O outro: moderar a conversa (ver A SEGUNDA EXCEÇÃO, acima). */
  modera: boolean;
}

/** Um teto, como o de emojis e sons: cargo demais vira lista que ninguém lê. */
export const MAXIMO_DE_CARGOS = 50;

const colunasDoCargo = 'id, community_id AS communityId, nome, cor, separado, posicao, arruma_salao AS arrumaSalao, modera';
type LinhaDoCargo = Omit<Cargo, 'separado' | 'arrumaSalao' | 'modera'> & { separado: number; arrumaSalao: number; modera: number };
const paraCargo = (linha: LinhaDoCargo): Cargo => ({
  ...linha,
  separado: linha.separado === 1,
  arrumaSalao: linha.arrumaSalao === 1,
  modera: linha.modera === 1,
});

export function listarCargos(communityId: number): Cargo[] {
  return (
    db.prepare(`SELECT ${colunasDoCargo} FROM cargos WHERE community_id = ? ORDER BY posicao, id`).all(communityId) as unknown as LinhaDoCargo[]
  ).map(paraCargo);
}

export function acharCargo(communityId: number, cargoId: number): Cargo | undefined {
  const linha = db.prepare(`SELECT ${colunasDoCargo} FROM cargos WHERE id = ? AND community_id = ?`).get(cargoId, communityId) as
    | LinhaDoCargo
    | undefined;
  return linha && paraCargo(linha);
}

/** O cargo novo vai para o fim da lista. */
export function criarCargo(communityId: number, nome: string, cor: string, separado: boolean): Cargo {
  const { proxima } = db.prepare('SELECT COALESCE(MAX(posicao), -1) + 1 AS proxima FROM cargos WHERE community_id = ?').get(communityId) as {
    proxima: number;
  };
  const { lastInsertRowid } = db
    .prepare('INSERT INTO cargos (community_id, nome, cor, separado, posicao) VALUES (?, ?, ?, ?, ?)')
    .run(communityId, nome, cor, separado ? 1 : 0, proxima);
  return acharCargo(communityId, Number(lastInsertRowid))!;
}

export function editarCargo(
  communityId: number,
  cargoId: number,
  mudanca: { nome?: string; cor?: string; separado?: boolean; posicao?: number; arrumaSalao?: boolean; modera?: boolean },
) {
  const atual = acharCargo(communityId, cargoId);
  if (!atual) return undefined;
  const novo = { ...atual, ...mudanca };
  db.prepare('UPDATE cargos SET nome = ?, cor = ?, separado = ?, posicao = ?, arruma_salao = ?, modera = ? WHERE id = ? AND community_id = ?').run(
    novo.nome,
    novo.cor,
    novo.separado ? 1 : 0,
    novo.posicao,
    novo.arrumaSalao ? 1 : 0,
    novo.modera ? 1 : 0,
    cargoId,
    communityId,
  );
  return acharCargo(communityId, cargoId);
}

/** Apagar o cargo tira ele de todo mundo junto (a tabela de quem tem cai em cascata). */
export function apagarCargo(communityId: number, cargoId: number): boolean {
  return db.prepare('DELETE FROM cargos WHERE id = ? AND community_id = ?').run(cargoId, communityId).changes > 0;
}

export function darCargo(communityId: number, userId: number, cargoId: number) {
  db.prepare('INSERT OR IGNORE INTO cargos_dos_membros (cargo_id, community_id, user_id) VALUES (?, ?, ?)').run(cargoId, communityId, userId);
}

export function tirarCargo(communityId: number, userId: number, cargoId: number) {
  db.prepare('DELETE FROM cargos_dos_membros WHERE cargo_id = ? AND community_id = ? AND user_id = ?').run(cargoId, communityId, userId);
}

/** A pessoa tem algum cargo que arruma o salão? (o único poder de um cargo: ver A EXCEÇÃO, acima) */
export function cargoArrumaSalao(communityId: number, userId: number): boolean {
  return !!db
    .prepare(
      `SELECT 1 FROM cargos_dos_membros cm JOIN cargos c ON c.id = cm.cargo_id
       WHERE cm.community_id = ? AND cm.user_id = ? AND c.arruma_salao = 1 LIMIT 1`,
    )
    .get(communityId, userId);
}

/** A pessoa tem algum cargo marcado "Pode moderar a conversa"? (ver A SEGUNDA EXCEÇÃO, acima) */
export function cargoModera(communityId: number, userId: number): boolean {
  return !!db
    .prepare(
      `SELECT 1 FROM cargos_dos_membros cm JOIN cargos c ON c.id = cm.cargo_id
       WHERE cm.community_id = ? AND cm.user_id = ? AND c.modera = 1 LIMIT 1`,
    )
    .get(communityId, userId);
}

/**
 * Quem modera a conversa nesta comunidade: quem administra (dono ou admin) ou quem tem um cargo que modera.
 * Só para o que é da mensagem (apagar a dos outros, fixar): banir, tirar, cargos e configurações seguem no papel.
 */
export function podeModerar(communityId: number, userId: number): boolean {
  const papel = memberRole(communityId, userId);
  if (!papel) return false;
  return papel === 'owner' || papel === 'admin' || cargoModera(communityId, userId);
}

/** Os cargos de cada pessoa da comunidade, por id de pessoa. Uma consulta só, para a lista inteira. */
export function cargosDosMembros(communityId: number): Map<number, number[]> {
  const linhas = db
    .prepare(
      `SELECT cm.user_id AS userId, cm.cargo_id AS cargoId FROM cargos_dos_membros cm JOIN cargos c ON c.id = cm.cargo_id
       WHERE cm.community_id = ? ORDER BY c.posicao, c.id`,
    )
    .all(communityId) as { userId: number; cargoId: number }[];
  const porPessoa = new Map<number, number[]>();
  for (const { userId, cargoId } of linhas) porPessoa.set(userId, [...(porPessoa.get(userId) ?? []), cargoId]);
  return porPessoa;
}

// ---------------------------------------------------------------------------------------------------
// OS NÍVEIS: pontos de participação (XP) por comunidade, o ranking e o cargo que se ganha num nível.
// A regra de quanto vale cada coisa mora em niveis.ts; aqui fica só o que se guarda.
//
// DESLIGADO POR PADRÃO, e quem administra liga. Ranking é competição, e competição não é o clima de
// toda comunidade — uma turma de aula não quer saber quem "fala mais". Função que aparece sobre a
// conversa dos outros nasce desligada (ver CLAUDE.md, a lição da sobreposição).
// ---------------------------------------------------------------------------------------------------

addColumnIfMissing('communities', 'niveis_ligados', 'INTEGER NOT NULL DEFAULT 0');

db.exec(`
  CREATE TABLE IF NOT EXISTS xp (
    community_id        INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    user_id             INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pontos              INTEGER NOT NULL DEFAULT 0,
    -- Quando a última mensagem rendeu pontos (ms). Uma por minuto: rajada não vale mais que conversa.
    ultima_mensagem_em  INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (community_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS xp_ranking ON xp(community_id, pontos DESC);

  CREATE TABLE IF NOT EXISTS recompensas_de_nivel (
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    nivel        INTEGER NOT NULL,
    cargo_id     INTEGER NOT NULL REFERENCES cargos(id) ON DELETE CASCADE,
    PRIMARY KEY (community_id, nivel, cargo_id)
  );
`);

export function niveisLigados(communityId: number): boolean {
  return (db.prepare('SELECT niveis_ligados AS ligado FROM communities WHERE id = ?').get(communityId) as { ligado: number } | undefined)?.ligado === 1;
}

export function ligarNiveis(communityId: number, ligado: boolean) {
  db.prepare('UPDATE communities SET niveis_ligados = ? WHERE id = ?').run(ligado ? 1 : 0, communityId);
}

export function pontosDe(communityId: number, userId: number): number {
  return (db.prepare('SELECT pontos FROM xp WHERE community_id = ? AND user_id = ?').get(communityId, userId) as { pontos: number } | undefined)?.pontos ?? 0;
}

/**
 * Soma pontos e devolve o antes e o depois. Com `porMensagem`, só soma se a última mensagem que rendeu
 * pontos foi há mais de `intervaloMs` — e devolve null quando não somou.
 */
export function somarPontos(
  communityId: number,
  userId: number,
  pontos: number,
  agora: number,
  porMensagem?: { intervaloMs: number },
): { antes: number; depois: number } | null {
  const linha = db.prepare('SELECT pontos, ultima_mensagem_em AS ultima FROM xp WHERE community_id = ? AND user_id = ?').get(communityId, userId) as
    | { pontos: number; ultima: number }
    | undefined;
  const antes = linha?.pontos ?? 0;
  if (porMensagem && linha && agora - linha.ultima < porMensagem.intervaloMs) return null;
  db.prepare(
    `INSERT INTO xp (community_id, user_id, pontos, ultima_mensagem_em) VALUES (?, ?, ?, ?)
     ON CONFLICT (community_id, user_id) DO UPDATE SET pontos = pontos + excluded.pontos,
       ultima_mensagem_em = CASE WHEN ? THEN excluded.ultima_mensagem_em ELSE ultima_mensagem_em END`,
  ).run(communityId, userId, pontos, porMensagem ? agora : 0, porMensagem ? 1 : 0);
  return { antes, depois: antes + pontos };
}

/** O ranking: só quem ainda participa da comunidade, do maior para o menor. */
export function rankingDePontos(communityId: number, limite: number): { userId: number; pontos: number }[] {
  return db
    .prepare(
      `SELECT x.user_id AS userId, x.pontos FROM xp x
       JOIN community_members m ON m.community_id = x.community_id AND m.user_id = x.user_id
       WHERE x.community_id = ? AND x.pontos > 0 ORDER BY x.pontos DESC, x.user_id LIMIT ?`,
    )
    .all(communityId, limite) as { userId: number; pontos: number }[];
}

/** Em que posição do ranking a pessoa está (1 = primeira). null quando ainda não tem pontos. */
export function posicaoNoRanking(communityId: number, userId: number): number | null {
  const meus = pontosDe(communityId, userId);
  if (meus === 0) return null;
  const { acima } = db
    .prepare(
      `SELECT COUNT(*) AS acima FROM xp x JOIN community_members m ON m.community_id = x.community_id AND m.user_id = x.user_id
       WHERE x.community_id = ? AND (x.pontos > ? OR (x.pontos = ? AND x.user_id < ?))`,
    )
    .get(communityId, meus, meus, userId) as { acima: number };
  return acima + 1;
}

export function recompensasDeNivel(communityId: number): { nivel: number; cargoId: number }[] {
  return db
    .prepare('SELECT nivel, cargo_id AS cargoId FROM recompensas_de_nivel WHERE community_id = ? ORDER BY nivel, cargo_id')
    .all(communityId) as { nivel: number; cargoId: number }[];
}

export function definirRecompensa(communityId: number, nivel: number, cargoId: number) {
  db.prepare('INSERT OR IGNORE INTO recompensas_de_nivel (community_id, nivel, cargo_id) VALUES (?, ?, ?)').run(communityId, nivel, cargoId);
}

export function tirarRecompensa(communityId: number, nivel: number, cargoId: number): boolean {
  return db.prepare('DELETE FROM recompensas_de_nivel WHERE community_id = ? AND nivel = ? AND cargo_id = ?').run(communityId, nivel, cargoId).changes > 0;
}

// ---------------------------------------------------------------------------------------------------
// A MODERAÇÃO AUTOMÁTICA: palavras proibidas, links e excesso de mensagens, por comunidade; e o modo
// lento, por canal. A regra mora em automod.ts; aqui fica só o que se guarda.
//
// Tudo DESLIGADO por padrão, e quem administra liga. Quem administra não passa pelas regras — é quem
// as escreve, e quem precisa poder colar o link do regulamento num canal com links proibidos.
// ---------------------------------------------------------------------------------------------------

addColumnIfMissing('communities', 'automod_palavras', "TEXT NOT NULL DEFAULT '[]'");
addColumnIfMissing('communities', 'automod_links', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('communities', 'automod_flood', 'INTEGER NOT NULL DEFAULT 0');
// Segundos entre uma mensagem e outra da mesma pessoa no canal. 0 = sem modo lento.
addColumnIfMissing('channels', 'modo_lento', 'INTEGER NOT NULL DEFAULT 0');

export interface RegrasDeModeracao {
  palavras: string[];
  links: boolean;
  flood: boolean;
}

export function regrasDeModeracao(communityId: number): RegrasDeModeracao {
  const linha = db
    .prepare('SELECT automod_palavras AS palavras, automod_links AS links, automod_flood AS flood FROM communities WHERE id = ?')
    .get(communityId) as { palavras: string; links: number; flood: number } | undefined;
  if (!linha) return { palavras: [], links: false, flood: false };
  let palavras: string[] = [];
  try {
    const lidas = JSON.parse(linha.palavras);
    if (Array.isArray(lidas)) palavras = lidas.filter((p): p is string => typeof p === 'string');
  } catch {
    // coluna estragada à mão: vale como lista vazia
  }
  return { palavras, links: linha.links === 1, flood: linha.flood === 1 };
}

export function definirRegrasDeModeracao(communityId: number, regras: RegrasDeModeracao) {
  db.prepare('UPDATE communities SET automod_palavras = ?, automod_links = ?, automod_flood = ? WHERE id = ?').run(
    JSON.stringify(regras.palavras),
    regras.links ? 1 : 0,
    regras.flood ? 1 : 0,
    communityId,
  );
}

export function definirModoLento(channelId: number, segundos: number): Channel | undefined {
  db.prepare('UPDATE channels SET modo_lento = ? WHERE id = ?').run(segundos, channelId);
  return findChannel(channelId);
}

// ---------------------------------------------------------------------------------------------------
// ADVERTÊNCIAS E SILÊNCIO TEMPORÁRIO: o que quem administra a comunidade aplica a uma pessoa. As regras
// de quem pode o quê estão em advertencias-routes.ts.
//
// O SILÊNCIO ACABA SOZINHO: guarda-se até quando ele vale, e não um "está silenciado". Assim não existe
// silêncio esquecido ligado para sempre porque alguém esqueceu de tirar.
// ---------------------------------------------------------------------------------------------------

addColumnIfMissing('community_members', 'silenciado_ate', 'TEXT');

db.exec(`
  CREATE TABLE IF NOT EXISTS advertencias (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- Quem advertiu. Some com a conta dessa pessoa, mas a advertência fica.
    autor_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    motivo       TEXT NOT NULL,
    criada_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS advertencias_de_quem ON advertencias(community_id, user_id);
`);

export interface Advertencia {
  id: number;
  motivo: string;
  autor: string | null;
  criadaEm: string;
}

export function criarAdvertencia(communityId: number, userId: number, autorId: number, motivo: string): Advertencia {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO advertencias (community_id, user_id, autor_id, motivo) VALUES (?, ?, ?, ?)')
    .run(communityId, userId, autorId, motivo);
  return listarAdvertencias(communityId, userId).find((a) => a.id === Number(lastInsertRowid))!;
}

export function listarAdvertencias(communityId: number, userId: number): Advertencia[] {
  return db
    .prepare(
      `SELECT a.id, a.motivo, u.username AS autor, a.criada_em AS criadaEm FROM advertencias a
       LEFT JOIN users u ON u.id = a.autor_id
       WHERE a.community_id = ? AND a.user_id = ? ORDER BY a.id DESC`,
    )
    .all(communityId, userId) as unknown as Advertencia[];
}

/** Silencia até `ate` (ISO), ou tira o silêncio com null. */
export function silenciar(communityId: number, userId: number, ate: string | null) {
  db.prepare('UPDATE community_members SET silenciado_ate = ? WHERE community_id = ? AND user_id = ?').run(ate, communityId, userId);
}

/** Até quando a pessoa está em silêncio nesta comunidade — null quando não está (ou já passou). */
export function silenciadoAte(communityId: number, userId: number, agora = Date.now()): string | null {
  const linha = db.prepare('SELECT silenciado_ate AS ate FROM community_members WHERE community_id = ? AND user_id = ?').get(communityId, userId) as
    | { ate: string | null }
    | undefined;
  return linha?.ate && Date.parse(linha.ate) > agora ? linha.ate : null;
}

// ---------------------------------------------------------------------------------------------------
// A CONTA DO SYDEN: o autor das mensagens que a comunidade configurou para saírem sozinhas — a resposta
// de um comando, a mensagem agendada, os parabéns, o resultado do sorteio. Decidido em 06/10/2026, pelo
// Sydenstricker: aparece como "Syden", com o mascote e o selo APP, como os bots do Discord.
//
// ELA NÃO É UMA PESSOA, e as travas são estas:
//   - nasce só quando a primeira mensagem automática precisa dela, e as contas de "primeiro usuário"
//     (quem vira dono do Syden) a ignoram — senão, num banco novo, ela roubaria o lugar de quem chega;
//   - o nome guardado tem espaço ("syden sistema"), que o cadastro recusa: ninguém se cadastra como ela,
//     e não há colisão com alguém que já se chame "Syden". Quem desenha "Syden" é o site, pela marca;
//   - sem senha (o "sem-senha" nunca confere), sem conversa privada, sem pedido de amizade.
// Ela só PUBLICA o que a comunidade configurou. Não lê nada.
// ---------------------------------------------------------------------------------------------------

addColumnIfMissing('users', 'sistema', 'INTEGER NOT NULL DEFAULT 0');

const NOME_DA_CONTA_DO_SYDEN = 'syden sistema';
let idDaContaDoSyden: number | null = null;

/** O id da conta do Syden, criando-a na primeira vez. */
export function contaDoSyden(): number {
  if (idDaContaDoSyden !== null) return idDaContaDoSyden;
  const existente = db.prepare('SELECT id FROM users WHERE sistema = 1 LIMIT 1').get() as { id: number } | undefined;
  if (existente) return (idDaContaDoSyden = existente.id);
  const { lastInsertRowid } = db
    .prepare("INSERT INTO users (username, password_hash, is_admin, is_owner, sistema) VALUES (?, 'sem-senha', 0, 0, 1)")
    .run(NOME_DA_CONTA_DO_SYDEN);
  return (idDaContaDoSyden = Number(lastInsertRowid));
}

export function ehContaDoSistema(userId: number): boolean {
  return !!db.prepare('SELECT 1 FROM users WHERE id = ? AND sistema = 1').get(userId);
}

/** Grava uma mensagem com o Syden como autor. Quem chama publica (ver syden-app.ts). */
export function mensagemDoSyden(channelId: number, content: string, threadId: number | null = null): Message {
  return createMessage(channelId, contaDoSyden(), content, threadId);
}

// ---------------------------------------------------------------------------------------------------
// OS COMANDOS PERSONALIZADOS: "!regras" responde com o texto que quem administra cadastrou. A resposta
// sai pela conta do Syden (ver comandos-routes.ts e syden-app.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS comandos (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    nome         TEXT NOT NULL,
    resposta     TEXT NOT NULL,
    UNIQUE (community_id, nome)
  );
`);

export interface Comando {
  id: number;
  nome: string;
  resposta: string;
}

export const MAXIMO_DE_COMANDOS = 50;

export function listarComandos(communityId: number): Comando[] {
  return db.prepare('SELECT id, nome, resposta FROM comandos WHERE community_id = ? ORDER BY nome').all(communityId) as unknown as Comando[];
}

export function acharComando(communityId: number, nome: string): Comando | undefined {
  return db.prepare('SELECT id, nome, resposta FROM comandos WHERE community_id = ? AND nome = ?').get(communityId, nome) as Comando | undefined;
}

/** Cria ou troca a resposta de um comando com esse nome. */
export function salvarComando(communityId: number, nome: string, resposta: string): Comando {
  db.prepare(
    `INSERT INTO comandos (community_id, nome, resposta) VALUES (?, ?, ?)
     ON CONFLICT (community_id, nome) DO UPDATE SET resposta = excluded.resposta`,
  ).run(communityId, nome, resposta);
  return acharComando(communityId, nome)!;
}

export function apagarComando(communityId: number, comandoId: number): boolean {
  return db.prepare('DELETE FROM comandos WHERE id = ? AND community_id = ?').run(comandoId, communityId).changes > 0;
}

// ---------------------------------------------------------------------------------------------------
// MENSAGENS AGENDADAS E LEMBRETES: o que tem hora marcada. Quem confere a hora é o agendador.ts, a cada
// 30 segundos.
//   - Agendada: quem administra marca canal, texto e hora (e se repete). O Syden publica.
//   - Lembrete: qualquer pessoa, sobre uma mensagem. Na hora, só ela recebe o aviso.
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS mensagens_agendadas (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    channel_id   INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    texto        TEXT NOT NULL,
    proxima_em   TEXT NOT NULL,
    -- 'nunca' | 'diario' | 'semanal'
    repetir      TEXT NOT NULL DEFAULT 'nunca',
    criada_por   INTEGER REFERENCES users(id) ON DELETE SET NULL
  );
  CREATE INDEX IF NOT EXISTS agendadas_por_hora ON mensagens_agendadas(proxima_em);

  CREATE TABLE IF NOT EXISTS lembretes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_id  INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    quando      TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS lembretes_por_hora ON lembretes(quando);
`);

export type Repeticao = 'nunca' | 'diario' | 'semanal';

export interface MensagemAgendada {
  id: number;
  channelId: number;
  texto: string;
  proximaEm: string;
  repetir: Repeticao;
}

const colunasDaAgendada = 'id, channel_id AS channelId, texto, proxima_em AS proximaEm, repetir';

export function listarAgendadas(communityId: number): MensagemAgendada[] {
  return db
    .prepare(`SELECT ${colunasDaAgendada} FROM mensagens_agendadas WHERE community_id = ? ORDER BY proxima_em`)
    .all(communityId) as unknown as MensagemAgendada[];
}

export function criarAgendada(communityId: number, channelId: number, texto: string, proximaEm: string, repetir: Repeticao, autorId: number): MensagemAgendada {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO mensagens_agendadas (community_id, channel_id, texto, proxima_em, repetir, criada_por) VALUES (?, ?, ?, ?, ?, ?)')
    .run(communityId, channelId, texto, proximaEm, repetir, autorId);
  return db.prepare(`SELECT ${colunasDaAgendada} FROM mensagens_agendadas WHERE id = ?`).get(Number(lastInsertRowid)) as unknown as MensagemAgendada;
}

export function apagarAgendada(communityId: number, id: number): boolean {
  return db.prepare('DELETE FROM mensagens_agendadas WHERE id = ? AND community_id = ?').run(id, communityId).changes > 0;
}

/** As que já venceram, na ordem da hora. */
export function agendadasVencidas(agora: string): (MensagemAgendada & { communityId: number })[] {
  return db
    .prepare(`SELECT ${colunasDaAgendada}, community_id AS communityId FROM mensagens_agendadas WHERE proxima_em <= ? ORDER BY proxima_em`)
    .all(agora) as unknown as (MensagemAgendada & { communityId: number })[];
}

export function adiarAgendada(id: number, proximaEm: string) {
  db.prepare('UPDATE mensagens_agendadas SET proxima_em = ? WHERE id = ?').run(proximaEm, id);
}

export function removerAgendada(id: number) {
  db.prepare('DELETE FROM mensagens_agendadas WHERE id = ?').run(id);
}

export function criarLembrete(userId: number, messageId: number, quando: string) {
  db.prepare('INSERT INTO lembretes (user_id, message_id, quando) VALUES (?, ?, ?)').run(userId, messageId, quando);
}

export interface LembreteVencido {
  id: number;
  userId: number;
  messageId: number;
  channelId: number;
  communityId: number | null;
  autor: string;
  trecho: string;
}

/** Os lembretes vencidos — de todo mundo, ou só de uma pessoa (para entregar quando ela volta). */
export function lembretesVencidos(agora: string, userId?: number): LembreteVencido[] {
  return db
    .prepare(
      `SELECT l.id, l.user_id AS userId, l.message_id AS messageId, m.channel_id AS channelId, c.community_id AS communityId,
              CASE WHEN u.sistema = 1 THEN 'Syden' ELSE u.username END AS autor, substr(m.content, 1, 200) AS trecho
       FROM lembretes l JOIN messages m ON m.id = l.message_id JOIN channels c ON c.id = m.channel_id JOIN users u ON u.id = m.user_id
       WHERE l.quando <= ? ${userId === undefined ? '' : 'AND l.user_id = ?'} ORDER BY l.quando`,
    )
    .all(...(userId === undefined ? [agora] : [agora, userId])) as unknown as LembreteVencido[];
}

export function apagarLembrete(id: number) {
  db.prepare('DELETE FROM lembretes WHERE id = ?').run(id);
}

// ---------------------------------------------------------------------------------------------------
// OS ANIVERSÁRIOS: a pessoa informa dia e mês (nunca o ano — idade não é da conta de ninguém), e cada
// comunidade que escolheu um canal de parabéns ganha uma mensagem do Syden no dia. Opcional dos dois
// lados: quem não informa não aparece, e a comunidade sem canal não anuncia nada.
// ---------------------------------------------------------------------------------------------------

addColumnIfMissing('users', 'aniversario', 'TEXT');
addColumnIfMissing('communities', 'aniversario_canal', 'INTEGER');
addColumnIfMissing('communities', 'aniversario_texto', 'TEXT');

db.exec(`
  CREATE TABLE IF NOT EXISTS aniversarios_anunciados (
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ano          INTEGER NOT NULL,
    PRIMARY KEY (community_id, user_id, ano)
  );
`);

/** "MM-DD", ou null quando a pessoa não informou. */
// OS IDIOMAS DA PESSOA (ver idiomas-routes.ts): duas listas de códigos, em JSON. Nulo = não informou.
addColumnIfMissing('users', 'idiomas_falados', 'TEXT');
addColumnIfMissing('users', 'idiomas_estudo', 'TEXT');

export function idiomasDe(userId: number): { falados: string[]; estudo: string[] } {
  const linha = db.prepare('SELECT idiomas_falados AS f, idiomas_estudo AS e FROM users WHERE id = ?').get(userId) as
    | { f: string | null; e: string | null }
    | undefined;
  const ler = (v: string | null | undefined) => {
    try {
      const l = JSON.parse(v ?? '[]');
      return Array.isArray(l) ? (l as string[]) : [];
    } catch {
      return [];
    }
  };
  return { falados: ler(linha?.f), estudo: ler(linha?.e) };
}

export function definirIdiomas(userId: number, { falados, estudo }: { falados: string[]; estudo: string[] }) {
  db.prepare('UPDATE users SET idiomas_falados = ?, idiomas_estudo = ? WHERE id = ?').run(
    falados.length ? JSON.stringify(falados) : null,
    estudo.length ? JSON.stringify(estudo) : null,
    userId,
  );
}

export function aniversarioDe(userId: number): string | null {
  return (db.prepare('SELECT aniversario FROM users WHERE id = ?').get(userId) as { aniversario: string | null } | undefined)?.aniversario ?? null;
}

// A FESTA DE ANIVERSÁRIO DO PRÓPRIO SYDEN (pedido dele, 18/10/2026): no dia, ao abrir, a pessoa vê a festa uma vez. O
// ano em que ela já viu mora aqui, e não no aparelho: aberta no computador, não aparece de novo no celular.
addColumnIfMissing('users', 'parabens_visto_ano', 'INTEGER');

export function parabensVistoAno(userId: number): number | null {
  return (db.prepare('SELECT parabens_visto_ano AS ano FROM users WHERE id = ?').get(userId) as { ano: number | null } | undefined)?.ano ?? null;
}

export function marcarParabensVisto(userId: number, ano: number) {
  db.prepare('UPDATE users SET parabens_visto_ano = ? WHERE id = ?').run(ano, userId);
}

export function definirAniversario(userId: number, mesDia: string | null) {
  db.prepare('UPDATE users SET aniversario = ? WHERE id = ?').run(mesDia, userId);
}

export interface ParabensDaComunidade {
  canalId: number | null;
  texto: string | null;
}

export function parabensDaComunidade(communityId: number): ParabensDaComunidade {
  const linha = db.prepare('SELECT aniversario_canal AS canalId, aniversario_texto AS texto FROM communities WHERE id = ?').get(communityId) as
    | ParabensDaComunidade
    | undefined;
  return linha ?? { canalId: null, texto: null };
}

export function definirParabens(communityId: number, canalId: number | null, texto: string | null) {
  db.prepare('UPDATE communities SET aniversario_canal = ?, aniversario_texto = ? WHERE id = ?').run(canalId, texto, communityId);
}

/**
 * Quem faz aniversário hoje e ainda não foi anunciado neste ano, em cada comunidade com canal de
 * parabéns — já com o canal e o texto dela.
 */
export function aniversariantesParaAnunciar(mesDia: string, ano: number): { communityId: number; userId: number; username: string; canalId: number; texto: string }[] {
  return db
    .prepare(
      `SELECT c.id AS communityId, u.id AS userId, COALESCE(m.apelido, u.nome_exibicao, u.username) AS username, c.aniversario_canal AS canalId, c.aniversario_texto AS texto
       FROM communities c
       JOIN community_members m ON m.community_id = c.id
       JOIN users u ON u.id = m.user_id
       WHERE c.aniversario_canal IS NOT NULL AND c.aniversario_texto IS NOT NULL AND u.aniversario = ?
         AND NOT EXISTS (SELECT 1 FROM aniversarios_anunciados a WHERE a.community_id = c.id AND a.user_id = u.id AND a.ano = ?)`,
    )
    .all(mesDia, ano) as { communityId: number; userId: number; username: string; canalId: number; texto: string }[];
}

export function marcarAniversarioAnunciado(communityId: number, userId: number, ano: number) {
  db.prepare('INSERT OR IGNORE INTO aniversarios_anunciados (community_id, user_id, ano) VALUES (?, ?, ?)').run(communityId, userId, ano);
}

// ---------------------------------------------------------------------------------------------------
// OS SORTEIOS: quem administra anuncia um prêmio, quem quer participar reage com 🎉 no anúncio, e na hora
// marcada o agendador sorteia entre quem reagiu (ver sorteios-routes.ts e sortearVencidos em agendador.ts).
// A lista de participantes NÃO é guardada à parte: são as reações da mensagem — tirar a reação é sair.
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS sorteios (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id  INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    channel_id    INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    -- Apagar o anúncio cancela o sorteio: sem ele não há onde reagir.
    message_id    INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    premio        TEXT NOT NULL,
    vencedores    INTEGER NOT NULL,
    termina_em    TEXT NOT NULL,
    -- Os textos do resultado, na língua de quem criou: com {vencedores} e {premio}.
    texto_resultado TEXT NOT NULL,
    texto_vazio   TEXT NOT NULL,
    encerrado     INTEGER NOT NULL DEFAULT 0,
    -- Os ids sorteados, em JSON: "sortear de novo" não repete quem já ganhou.
    ganhadores    TEXT NOT NULL DEFAULT '[]',
    criado_por    INTEGER REFERENCES users(id) ON DELETE SET NULL
  );
  CREATE INDEX IF NOT EXISTS sorteios_por_hora ON sorteios(encerrado, termina_em);
`);

export const EMOJI_DO_SORTEIO = '🎉';

export interface Sorteio {
  id: number;
  communityId: number;
  channelId: number;
  messageId: number;
  premio: string;
  vencedores: number;
  terminaEm: string;
  textoResultado: string;
  textoVazio: string;
  encerrado: boolean;
  ganhadores: string[];
  participantes: number;
}

interface LinhaDeSorteio {
  id: number;
  communityId: number;
  channelId: number;
  messageId: number;
  premio: string;
  vencedores: number;
  terminaEm: string;
  textoResultado: string;
  textoVazio: string;
  encerrado: number;
  ganhadores: string;
}

const COLUNAS_DO_SORTEIO = `id, community_id AS communityId, channel_id AS channelId, message_id AS messageId, premio, vencedores,
  termina_em AS terminaEm, texto_resultado AS textoResultado, texto_vazio AS textoVazio, encerrado, ganhadores`;

function sorteioDaLinha(linha: LinhaDeSorteio): Sorteio {
  const ids = JSON.parse(linha.ganhadores) as number[];
  const nomes = ids.map((id) => findUserById(id)?.username).filter((nome): nome is string => !!nome);
  return { ...linha, encerrado: linha.encerrado === 1, ganhadores: nomes, participantes: participantesDoSorteio(linha.communityId, linha.messageId).length };
}

/** Quem reagiu com 🎉 e ainda é membro — a conta do Syden fica de fora, ela só deixou a reação pronta. */
export function participantesDoSorteio(communityId: number, messageId: number): { id: number; username: string }[] {
  return db
    .prepare(
      `SELECT u.id, u.username FROM message_reactions r
       JOIN users u ON u.id = r.user_id
       JOIN community_members m ON m.user_id = u.id AND m.community_id = ?
       WHERE r.message_id = ? AND r.emoji = ? AND u.sistema = 0
       ORDER BY r.id`,
    )
    .all(communityId, messageId, EMOJI_DO_SORTEIO) as { id: number; username: string }[];
}

export function criarSorteio(dados: {
  communityId: number;
  channelId: number;
  messageId: number;
  premio: string;
  vencedores: number;
  terminaEm: string;
  textoResultado: string;
  textoVazio: string;
  criadoPor: number;
}): Sorteio {
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO sorteios (community_id, channel_id, message_id, premio, vencedores, termina_em, texto_resultado, texto_vazio, criado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(dados.communityId, dados.channelId, dados.messageId, dados.premio, dados.vencedores, dados.terminaEm, dados.textoResultado, dados.textoVazio, dados.criadoPor);
  return acharSorteio(dados.communityId, Number(lastInsertRowid))!;
}

export function acharSorteio(communityId: number, id: number): Sorteio | undefined {
  const linha = db.prepare(`SELECT ${COLUNAS_DO_SORTEIO} FROM sorteios WHERE id = ? AND community_id = ?`).get(id, communityId) as LinhaDeSorteio | undefined;
  return linha && sorteioDaLinha(linha);
}

/** Os abertos primeiro (pela hora de terminar), depois os últimos encerrados. */
export function listarSorteios(communityId: number): Sorteio[] {
  const linhas = db
    .prepare(`SELECT ${COLUNAS_DO_SORTEIO} FROM sorteios WHERE community_id = ? ORDER BY encerrado, CASE WHEN encerrado = 0 THEN termina_em END, id DESC LIMIT 30`)
    .all(communityId) as unknown as LinhaDeSorteio[];
  return linhas.map(sorteioDaLinha);
}

export function contarSorteiosAbertos(communityId: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM sorteios WHERE community_id = ? AND encerrado = 0').get(communityId) as { n: number }).n;
}

export function sorteiosVencidos(agoraIso: string): Sorteio[] {
  const linhas = db.prepare(`SELECT ${COLUNAS_DO_SORTEIO} FROM sorteios WHERE encerrado = 0 AND termina_em <= ?`).all(agoraIso) as unknown as LinhaDeSorteio[];
  return linhas.map(sorteioDaLinha);
}

export function idsGanhadores(id: number): number[] {
  const linha = db.prepare('SELECT ganhadores FROM sorteios WHERE id = ?').get(id) as { ganhadores: string } | undefined;
  return linha ? (JSON.parse(linha.ganhadores) as number[]) : [];
}

export function encerrarSorteio(id: number, ganhadores: number[], agoraIso: string) {
  db.prepare('UPDATE sorteios SET encerrado = 1, ganhadores = ?, termina_em = MIN(termina_em, ?) WHERE id = ?').run(JSON.stringify(ganhadores), agoraIso, id);
}

/** Os prêmios que a pessoa ganhou numa comunidade — para a exportação da LGPD. */
export function sorteiosGanhos(communityId: number, userId: number): { premio: string; terminouEm: string }[] {
  return db
    .prepare(
      `SELECT s.premio, s.termina_em AS terminouEm FROM sorteios s, json_each(s.ganhadores) g
       WHERE s.community_id = ? AND g.value = ? ORDER BY s.termina_em`,
    )
    .all(communityId, userId) as { premio: string; terminouEm: string }[];
}

// ---------------------------------------------------------------------------------------------------
// OS DESTAQUES (o "starboard"): a mensagem que junta ⭐ suficientes é republicada pelo Syden no canal de
// destaques que quem administra escolheu. Uma vez só por mensagem — a tabela é o registro disso.
//
// APAGOU A ORIGINAL, SOME O DESTAQUE, por gatilho no banco e não por código em cada rota: mensagem sai
// por muitos caminhos (o autor, a moderação, a conta excluída, o anexo que expira), e um destaque que
// sobrevive à original seria o jeito de manter no ar o que a moderação tirou.
// ---------------------------------------------------------------------------------------------------

addColumnIfMissing('communities', 'destaque_canal', 'INTEGER');
addColumnIfMissing('communities', 'destaque_minimo', 'INTEGER NOT NULL DEFAULT 3');

db.exec(`
  CREATE TABLE IF NOT EXISTS destaques (
    message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
    post_id    INTEGER REFERENCES messages(id) ON DELETE SET NULL
  );
  CREATE TRIGGER IF NOT EXISTS destaque_some_com_a_original
  BEFORE DELETE ON messages
  BEGIN
    DELETE FROM messages WHERE id = (SELECT post_id FROM destaques WHERE message_id = OLD.id);
  END;
`);

export const EMOJI_DO_DESTAQUE = '⭐';

export interface ConfigDeDestaques {
  canalId: number | null;
  minimo: number;
}

export function configDeDestaques(communityId: number): ConfigDeDestaques {
  const linha = db.prepare('SELECT destaque_canal AS canalId, destaque_minimo AS minimo FROM communities WHERE id = ?').get(communityId) as
    | ConfigDeDestaques
    | undefined;
  return linha ?? { canalId: null, minimo: 3 };
}

export function definirDestaques(communityId: number, canalId: number | null, minimo: number) {
  db.prepare('UPDATE communities SET destaque_canal = ?, destaque_minimo = ? WHERE id = ?').run(canalId, minimo, communityId);
}

/** Quantas ⭐ contam: as de gente de verdade, e nunca a do próprio autor — ninguém se destaca sozinho. */
export function estrelasQueContam(messageId: number, autorId: number): number {
  return (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM message_reactions r JOIN users u ON u.id = r.user_id
         WHERE r.message_id = ? AND r.emoji = ? AND r.user_id != ? AND u.sistema = 0`,
      )
      .get(messageId, EMOJI_DO_DESTAQUE, autorId) as { n: number }
  ).n;
}

export function jaDestacada(messageId: number): boolean {
  return !!db.prepare('SELECT 1 FROM destaques WHERE message_id = ?').get(messageId);
}

export function registrarDestaque(messageId: number, postId: number) {
  db.prepare('INSERT OR IGNORE INTO destaques (message_id, post_id) VALUES (?, ?)').run(messageId, postId);
}

/** O destaque publicado de uma mensagem, para avisar as telas quando a original sai. */
export function postDoDestaque(messageId: number): { id: number; channelId: number } | undefined {
  return db
    .prepare('SELECT m.id, m.channel_id AS channelId FROM destaques d JOIN messages m ON m.id = d.post_id WHERE d.message_id = ?')
    .get(messageId) as { id: number; channelId: number } | undefined;
}

/**
 * As imagens da original vão junto no destaque. Nada é copiado: o arquivo mora no disco pelo conteúdo
 * (sha), e a linha nova só aponta para ele, com chave própria.
 */
export function copiarImagens(deMensagem: number, paraMensagem: number) {
  const linhas = db
    .prepare("SELECT name, mime, size, width, height, sha, bytes, expires_at AS expiresAt FROM attachments WHERE message_id = ? AND mime LIKE 'image/%' ORDER BY id")
    .all(deMensagem) as { name: string; mime: string; size: number; width: number | null; height: number | null; sha: string; bytes: number; expiresAt: string | null }[];
  const inserir = db.prepare(
    `INSERT INTO attachments (message_id, key, name, mime, size, width, height, data, sha, bytes, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const a of linhas) {
    inserir.run(paraMensagem, randomBytes(12).toString('hex'), a.name, a.mime, a.size, a.width, a.height, SEM_BYTES, a.sha, a.bytes, a.expiresAt);
  }
}

// ---------------------------------------------------------------------------------------------------
// AS SALAS TEMPORÁRIAS: quem administra marca uma sala de voz como "cria salas"; quem entra nela ganha
// uma sala só dela, logo abaixo, que some quando a última pessoa sai (ver salas-temporarias.ts).
// A sala temporária vai para a lixeira como qualquer canal (o que foi escrito nela segue a regra de
// retenção de sempre), mas não aparece na lista da lixeira: ninguém quer restaurar "ana" de terça.
// ---------------------------------------------------------------------------------------------------

addColumnIfMissing('channels', 'cria_salas', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('channels', 'temporaria', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('channels', 'limite', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('channels', 'temporaria_desde', 'TEXT');

/**
 * A sala nova fica LOGO ABAIXO da que cria salas. As salas de fábrica nascem todas na posição 0 (a ordem
 * delas sai do número), então primeiro a comunidade ganha posições 0, 1, 2… na ordem em que aparece, e
 * depois se abre o lugar logo abaixo da origem.
 */
export function criarSalaTemporaria(origem: Channel, donoId: number, nome: string): Channel {
  const ordem = db.prepare('SELECT id FROM channels WHERE community_id = ? ORDER BY position, id').all(origem.communityId) as { id: number }[];
  const posicionar = db.prepare('UPDATE channels SET position = ? WHERE id = ?');
  ordem.forEach((c, i) => posicionar.run(i < ordem.findIndex((o) => o.id === origem.id) + 1 ? i : i + 1, c.id));
  const lugar = ordem.findIndex((o) => o.id === origem.id) + 1;
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO channels (community_id, name, type, position, created_by, temporaria, temporaria_desde)
       VALUES (?, ?, 'voice', ?, ?, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
    )
    .run(origem.communityId, nome, lugar, donoId);
  return findChannel(Number(lastInsertRowid))!;
}

/** A sala temporária que a pessoa já tem nesta comunidade, para não ganhar uma segunda. */
export function salaTemporariaDe(communityId: number, donoId: number): Channel | undefined {
  return db
    .prepare(`SELECT ${channelColumns} FROM channels WHERE community_id = ? AND created_by = ? AND temporaria = 1 AND deleted_at IS NULL`)
    .get(communityId, donoId) as Channel | undefined;
}

export function salasTemporarias(): { id: number; communityId: number; desde: string }[] {
  return db
    .prepare('SELECT id, community_id AS communityId, temporaria_desde AS desde FROM channels WHERE temporaria = 1 AND deleted_at IS NULL')
    .all() as { id: number; communityId: number; desde: string }[];
}

export function definirCriaSalas(channelId: number, ligado: boolean): Channel {
  db.prepare('UPDATE channels SET cria_salas = ? WHERE id = ?').run(ligado ? 1 : 0, channelId);
  return findChannel(channelId)!;
}

export function definirLimite(channelId: number, limite: number): Channel {
  db.prepare('UPDATE channels SET limite = ? WHERE id = ?').run(limite, channelId);
  return findChannel(channelId)!;
}

// ---------------------------------------------------------------------------------------------------
// OS CONTADORES: quais números a comunidade mostra no alto da lista de canais ("Membros: 42"). Só a
// escolha mora aqui; a conta é feita em cada tela, com o que ela já sabe (ver contadores-routes.ts).
// ---------------------------------------------------------------------------------------------------

addColumnIfMissing('communities', 'contadores', "TEXT NOT NULL DEFAULT ''");
// O volume de cada som (12/10/2026): um arquivo alto do começo ao fim passa inteiro pelo limitador, que
// só achata picos. 1 = como veio; quem pode editar o som baixa, e vale para todo mundo que o ouve.
addColumnIfMissing('sounds', 'volume', 'REAL NOT NULL DEFAULT 1');

export function definirContadores(communityId: number, lista: string[]) {
  db.prepare('UPDATE communities SET contadores = ? WHERE id = ?').run(lista.join(','), communityId);
}

// ---------------------------------------------------------------------------------------------------
// RETIRADA POR DIREITO AUTORAL (11/10/2026). Os termos (seção 4) prometem três coisas a quem escreve para
// direitos@syden.chat: o conteúdo é retirado, quem o publicou é avisado do motivo e pode contestar, e a
// reincidência custa a conta. Esta tabela é o registro que sustenta a terceira: quantas vezes o conteúdo
// de alguém já foi retirado. Guarda o nome do que saiu e de quem reclamou, nunca o arquivo.
//
// RETIRAR LEVA AS CÓPIAS. Os arquivos são guardados pelo conteúdo (sha), e o mesmo arquivo mora em vários
// lugares: o emoji de um pacote é COPIADO para cada comunidade que o instala, e alguém pode ter subido o
// mesmo som em outra comunidade. Retirar só a linha escolhida deixaria a obra no ar em outro lugar.
//
// ANEXOS: SÓ OS DOS CANAIS DE COMUNIDADE. A busca nunca olha conversa privada — senão este painel viraria
// um jeito de ver o nome dos arquivos que as pessoas trocam no particular.
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS retiradas_autorais (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    tipo         TEXT NOT NULL CHECK (tipo IN ('som', 'musica', 'emoji', 'emoji-pacote', 'anexo')),
    nome         TEXT NOT NULL,
    onde         TEXT NOT NULL,
    autor_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    autor_nome   TEXT,
    reclamante   TEXT NOT NULL,
    por          TEXT NOT NULL,
    copias       INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_retiradas_autor ON retiradas_autorais(autor_id);
`);

export type TipoRetiravel = 'som' | 'musica' | 'emoji' | 'emoji-pacote' | 'anexo';

export interface ConteudoRetiravel {
  tipo: TipoRetiravel;
  id: number;
  nome: string;
  /** "Comunidade X", "Pacote Y" ou "#canal em X": onde o conteúdo aparece. */
  onde: string;
  communityId: number | null;
  /** Pacote (de sons ou de emojis) de onde ele vem, quando vem de um. */
  packId: number | null;
  autorId: number | null;
  autorNome: string | null;
  /** Quantas vezes o conteúdo desta pessoa já foi retirado antes. */
  retiradasAntes: number;
}

export interface RetiradaAutoral {
  id: number;
  at: string;
  tipo: TipoRetiravel;
  nome: string;
  onde: string;
  autorId: number | null;
  autorNome: string | null;
  reclamante: string;
  por: string;
  /** Quantas outras cópias do mesmo arquivo saíram junto. */
  copias: number;
}

/** O que saiu de cada lugar, para quem retirou avisar as telas abertas. */
export interface RetiradoDe {
  tipo: TipoRetiravel;
  id: number;
  communityId: number | null;
  packId: number | null;
  /** Anexo: a mensagem dele, e se ela foi apagada por ter ficado vazia. */
  messageId?: number;
  channelId?: number;
  mensagemApagada?: boolean;
}

export function retiradasDe(autorId: number | null): number {
  if (autorId === null) return 0;
  return (db.prepare('SELECT COUNT(*) AS n FROM retiradas_autorais WHERE autor_id = ?').get(autorId) as { n: number }).n;
}

// As consultas de cada tipo, com as mesmas colunas: é o que deixa procurar e achar pelo id usarem a mesma
// fonte. O filtro (por nome ou por id) entra no lugar de FILTRO.
const CONSULTAS: Record<TipoRetiravel, string> = {
  som: `SELECT 'som' AS tipo, s.id, s.name AS nome, s.community_id AS communityId, s.pack_id AS packId,
               COALESCE(s.created_by, p.created_by) AS autorId,
               CASE WHEN s.pack_id IS NOT NULL THEN 'Pacote ' || p.name ELSE 'Comunidade ' || c.name END AS onde
        FROM sounds s LEFT JOIN packs p ON p.id = s.pack_id LEFT JOIN communities c ON c.id = s.community_id
        WHERE FILTRO(s.name, s.id)`,
  musica: `SELECT 'musica' AS tipo, k.id, k.title || CASE WHEN k.artist <> '' THEN ' — ' || k.artist ELSE '' END AS nome,
                  k.community_id AS communityId, NULL AS packId, k.created_by AS autorId, 'Comunidade ' || c.name AS onde
           FROM karaoke_songs k LEFT JOIN communities c ON c.id = k.community_id
           WHERE FILTRO(k.title || ' ' || k.artist, k.id)`,
  emoji: `SELECT 'emoji' AS tipo, e.id, e.name AS nome, e.community_id AS communityId, NULL AS packId,
                 e.created_by AS autorId, 'Comunidade ' || c.name AS onde
          FROM emojis e LEFT JOIN communities c ON c.id = e.community_id
          WHERE FILTRO(e.name, e.id)`,
  'emoji-pacote': `SELECT 'emoji-pacote' AS tipo, i.id, i.name AS nome, NULL AS communityId, i.pack_id AS packId,
                          p.created_by AS autorId, 'Pacote de emojis ' || p.name AS onde
                   FROM emoji_pack_items i JOIN emoji_packs p ON p.id = i.pack_id
                   WHERE FILTRO(i.name, i.id)`,
  anexo: `SELECT 'anexo' AS tipo, a.id, a.name AS nome, ch.community_id AS communityId, NULL AS packId,
                 m.user_id AS autorId, '#' || ch.name || ' em ' || c.name AS onde
          FROM attachments a JOIN messages m ON m.id = a.message_id JOIN channels ch ON ch.id = m.channel_id
          JOIN communities c ON c.id = ch.community_id
          WHERE ch.community_id IS NOT NULL AND FILTRO(a.name, a.id)`,
};

function paraConteudo(linha: Record<string, unknown>): ConteudoRetiravel {
  const autorId = (linha.autorId as number | null) ?? null;
  return {
    tipo: linha.tipo as TipoRetiravel,
    id: linha.id as number,
    nome: linha.nome as string,
    onde: (linha.onde as string | null) ?? '—',
    communityId: (linha.communityId as number | null) ?? null,
    packId: (linha.packId as number | null) ?? null,
    autorId,
    autorNome: autorId === null ? null : (findUserById(autorId)?.username ?? null),
    retiradasAntes: retiradasDe(autorId),
  };
}

/**
 * Procura, pelo nome, o que pode ser retirado: sons (da comunidade e de pacote), músicas do karaokê, emojis
 * (da comunidade e de pacote) e anexos dos canais de comunidade. Quem escreve para direitos@ diz "o que é e
 * onde está" — o nome é o que se tem em mãos.
 */
export function procurarRetiravel(termo: string, limite = 40): ConteudoRetiravel[] {
  const like = `%${termo.replace(/[%_!]/g, (c) => '!' + c)}%`;
  return (Object.keys(CONSULTAS) as TipoRetiravel[]).flatMap((tipo) =>
    (
      db
        .prepare(`${CONSULTAS[tipo].replace(/FILTRO\(([^,]+), [^)]+\)/, "$1 LIKE ? ESCAPE '!'")} ORDER BY 2 DESC LIMIT ?`)
        .all(like, limite) as Record<string, unknown>[]
    ).map(paraConteudo),
  );
}

/** Um conteúdo retirável pelo tipo e id, com os mesmos campos da busca. */
export function acharRetiravel(tipo: TipoRetiravel, id: number): ConteudoRetiravel | undefined {
  if (!(tipo in CONSULTAS)) return undefined;
  const linha = db.prepare(CONSULTAS[tipo].replace(/FILTRO\([^,]+, ([^)]+)\)/, '$1 = ?')).get(id) as Record<string, unknown> | undefined;
  return linha && paraConteudo(linha);
}

/** Quem instalou um pacote de sons: são essas pessoas que têm o som no soundboard. */
export function quemInstalou(packId: number): number[] {
  return (db.prepare('SELECT user_id AS id FROM pack_installs WHERE pack_id = ?').all(packId) as { id: number }[]).map((r) => r.id);
}

/**
 * Apaga o conteúdo E as cópias do mesmo arquivo (mesmo sha), e devolve de onde cada um saiu. Linha antiga,
 * ainda sem sha, sai sozinha: não há como saber quais são as cópias dela.
 */
export function retirarComCopias(conteudo: ConteudoRetiravel): RetiradoDe[] {
  const shaDe = (tabela: string) => (db.prepare(`SELECT sha FROM ${tabela} WHERE id = ?`).get(conteudo.id) as { sha: string | null } | undefined)?.sha ?? null;
  const saiu: RetiradoDe[] = [];
  db.exec('BEGIN');
  try {
    if (conteudo.tipo === 'som') {
      const sha = shaDe('sounds');
      const linhas = (sha
        ? db.prepare('SELECT id, community_id AS communityId, pack_id AS packId FROM sounds WHERE sha = ?').all(sha)
        : [{ id: conteudo.id, communityId: conteudo.communityId, packId: conteudo.packId }]) as { id: number; communityId: number | null; packId: number | null }[];
      for (const l of linhas) {
        db.prepare('DELETE FROM sounds WHERE id = ?').run(l.id);
        saiu.push({ tipo: 'som', ...l });
      }
    } else if (conteudo.tipo === 'musica') {
      const sha = shaDe('karaoke_songs');
      const linhas = (sha
        ? db.prepare('SELECT id, community_id AS communityId FROM karaoke_songs WHERE sha = ?').all(sha)
        : [{ id: conteudo.id, communityId: conteudo.communityId }]) as { id: number; communityId: number }[];
      for (const l of linhas) {
        db.prepare('DELETE FROM karaoke_songs WHERE id = ?').run(l.id);
        saiu.push({ tipo: 'musica', id: l.id, communityId: l.communityId, packId: null });
      }
    } else if (conteudo.tipo === 'emoji' || conteudo.tipo === 'emoji-pacote') {
      // Emoji de comunidade e item de pacote são a mesma obra em dois lugares: um leva o outro.
      const sha = shaDe(conteudo.tipo === 'emoji' ? 'emojis' : 'emoji_pack_items');
      const daComunidade = (sha
        ? db.prepare('SELECT id, community_id AS communityId FROM emojis WHERE sha = ?').all(sha)
        : conteudo.tipo === 'emoji'
          ? [{ id: conteudo.id, communityId: conteudo.communityId }]
          : []) as { id: number; communityId: number }[];
      const doPacote = (sha
        ? db.prepare('SELECT id, pack_id AS packId FROM emoji_pack_items WHERE sha = ?').all(sha)
        : conteudo.tipo === 'emoji-pacote'
          ? [{ id: conteudo.id, packId: conteudo.packId }]
          : []) as { id: number; packId: number }[];
      for (const l of daComunidade) {
        db.prepare('DELETE FROM emojis WHERE id = ?').run(l.id);
        saiu.push({ tipo: 'emoji', id: l.id, communityId: l.communityId, packId: null });
      }
      for (const l of doPacote) {
        db.prepare('DELETE FROM emoji_pack_items WHERE id = ?').run(l.id);
        saiu.push({ tipo: 'emoji-pacote', id: l.id, communityId: null, packId: l.packId });
      }
    } else {
      // Anexo: as cópias também só nos canais de comunidade, pela mesma razão da busca.
      const sha = shaDe('attachments');
      const linhas = db
        .prepare(
          `SELECT a.id, a.message_id AS messageId, m.channel_id AS channelId, ch.community_id AS communityId
           FROM attachments a JOIN messages m ON m.id = a.message_id JOIN channels ch ON ch.id = m.channel_id
           WHERE ch.community_id IS NOT NULL AND ${sha ? 'a.sha = ?' : 'a.id = ?'}`,
        )
        .all(sha ?? conteudo.id) as { id: number; messageId: number; channelId: number; communityId: number }[];
      for (const l of linhas) {
        db.prepare('DELETE FROM attachments WHERE id = ?').run(l.id);
        // Mensagem que ficou sem texto e sem anexo some, como na vassoura dos recados vencidos.
        const resto = db.prepare('SELECT COUNT(*) AS n FROM attachments WHERE message_id = ?').get(l.messageId) as { n: number };
        const mensagem = db.prepare('SELECT content FROM messages WHERE id = ?').get(l.messageId) as { content: string } | undefined;
        const vazia = !!mensagem && resto.n === 0 && mensagem.content.trim() === '';
        if (vazia) db.prepare('DELETE FROM messages WHERE id = ?').run(l.messageId);
        saiu.push({ tipo: 'anexo', id: l.id, communityId: l.communityId, packId: null, messageId: l.messageId, channelId: l.channelId, mensagemApagada: vazia });
      }
      // A FIGURINHA RETIRADA SAI TAMBÉM DAS COLEÇÕES (04/11/2026): senão quem a salvou continuaria mandando, e a retirada
      // não retiraria nada. As já mandadas em conversa privada ficam, pela regra de sempre (a busca não olha o privado).
      if (sha) db.prepare('DELETE FROM figurinhas WHERE sha = ?').run(sha);
    }
    db.exec('COMMIT');
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
  return saiu;
}

export function registrarRetirada(conteudo: ConteudoRetiravel, reclamante: string, por: string, copias = 0) {
  db.prepare(
    'INSERT INTO retiradas_autorais (tipo, nome, onde, autor_id, autor_nome, reclamante, por, copias) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(conteudo.tipo, conteudo.nome, conteudo.onde, conteudo.autorId, conteudo.autorNome, reclamante, por, copias);
}

export function listarRetiradas(limite = 200): RetiradaAutoral[] {
  return db
    .prepare(
      `SELECT id, at, tipo, nome, onde, autor_id AS autorId, autor_nome AS autorNome, reclamante, por, copias
       FROM retiradas_autorais ORDER BY id DESC LIMIT ?`,
    )
    .all(limite) as unknown as RetiradaAutoral[];
}

// ===================================================================================================
// TICKETS (pacote MEE6, 12/10/2026): alguém da comunidade abre um pedido, e ele vira uma CONVERSA
// PRIVADA EM GRUPO com quem administra — a conversa em grupo que já existe, e não um tipo novo de canal
// secreto (o desenho proposto em 06/10/2026). Aqui fica só o registro: quem abriu, o assunto, a conversa,
// e se já foi encerrado. Desligado por padrão: cada comunidade liga nas configurações.
// ===================================================================================================

db.exec(`
  CREATE TABLE IF NOT EXISTS tickets (
    id           INTEGER PRIMARY KEY,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    channel_id   INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    aberto_por   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    assunto      TEXT NOT NULL,
    aberto_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    fechado_em   TEXT,
    fechado_por  INTEGER REFERENCES users(id) ON DELETE SET NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tickets_comunidade ON tickets(community_id, fechado_em);
`);
addColumnIfMissing('communities', 'tickets_ligados', 'INTEGER NOT NULL DEFAULT 0');

export interface Ticket {
  id: number;
  communityId: number;
  channelId: number;
  abertoPor: number | null;
  abertoPorNome: string | null;
  assunto: string;
  abertoEm: string;
  fechadoEm: string | null;
  fechadoPorNome: string | null;
}

const COLUNAS_DO_TICKET = `t.id, t.community_id AS communityId, t.channel_id AS channelId, t.aberto_por AS abertoPor,
  a.username AS abertoPorNome, t.assunto, t.aberto_em AS abertoEm, t.fechado_em AS fechadoEm, f.username AS fechadoPorNome
  FROM tickets t LEFT JOIN users a ON a.id = t.aberto_por LEFT JOIN users f ON f.id = t.fechado_por`;

export function ticketsLigados(communityId: number): boolean {
  return Boolean((db.prepare('SELECT tickets_ligados AS l FROM communities WHERE id = ?').get(communityId) as { l: number } | undefined)?.l);
}

export function ligarTickets(communityId: number, ligados: boolean) {
  db.prepare('UPDATE communities SET tickets_ligados = ? WHERE id = ?').run(ligados ? 1 : 0, communityId);
}

export function abrirTicket(communityId: number, channelId: number, abertoPor: number, assunto: string): Ticket {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO tickets (community_id, channel_id, aberto_por, assunto) VALUES (?, ?, ?, ?)')
    .run(communityId, channelId, abertoPor, assunto);
  return acharTicket(communityId, Number(lastInsertRowid))!;
}

export function acharTicket(communityId: number, id: number): Ticket | undefined {
  return db.prepare(`SELECT ${COLUNAS_DO_TICKET} WHERE t.community_id = ? AND t.id = ?`).get(communityId, id) as unknown as Ticket | undefined;
}

/** Os tickets da comunidade (ou só os de uma pessoa): os abertos primeiro, os mais novos em cima. */
export function listarTickets(communityId: number, deQuem?: number): Ticket[] {
  const filtro = deQuem === undefined ? '' : 'AND t.aberto_por = ?';
  const args: number[] = deQuem === undefined ? [communityId] : [communityId, deQuem];
  return db
    .prepare(`SELECT ${COLUNAS_DO_TICKET} WHERE t.community_id = ? ${filtro} ORDER BY t.fechado_em IS NOT NULL, t.id DESC LIMIT 200`)
    .all(...args) as unknown as Ticket[];
}

export function ticketsAbertosDe(communityId: number, userId: number): number {
  return (
    db.prepare('SELECT COUNT(*) AS n FROM tickets WHERE community_id = ? AND aberto_por = ? AND fechado_em IS NULL').get(communityId, userId) as {
      n: number;
    }
  ).n;
}

export function encerrarTicket(communityId: number, id: number, por: number) {
  db.prepare(
    "UPDATE tickets SET fechado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), fechado_por = ? WHERE community_id = ? AND id = ? AND fechado_em IS NULL",
  ).run(por, communityId, id);
}

// ===================================================================================================
// CARGOS AUTOMÁTICOS (pacote MEE6, 12/10/2026): dois jeitos de alguém ganhar cargo sem quem administra dar um
// por um. (1) CARGO POR REAÇÃO: o Syden publica um painel ("escolha os seus") com um emoji por cargo; reagir
// dá o cargo, tirar a reação tira. (2) CARGO DE QUEM ENTRA: os cargos que toda pessoa nova recebe ao entrar.
// ===================================================================================================

db.exec(`
  CREATE TABLE IF NOT EXISTS paineis_de_cargo (
    id           INTEGER PRIMARY KEY,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    channel_id   INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    message_id   INTEGER NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
    criado_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE TABLE IF NOT EXISTS opcoes_de_cargo (
    painel_id INTEGER NOT NULL REFERENCES paineis_de_cargo(id) ON DELETE CASCADE,
    emoji     TEXT NOT NULL,
    cargo_id  INTEGER NOT NULL REFERENCES cargos(id) ON DELETE CASCADE,
    PRIMARY KEY (painel_id, emoji)
  );
  CREATE TABLE IF NOT EXISTS cargos_de_entrada (
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    cargo_id     INTEGER NOT NULL REFERENCES cargos(id) ON DELETE CASCADE,
    PRIMARY KEY (community_id, cargo_id)
  );
`);

export const MAXIMO_DE_OPCOES_NO_PAINEL = 10;
export const MAXIMO_DE_PAINEIS = 10;

export interface PainelDeCargo {
  id: number;
  channelId: number;
  messageId: number;
  canal: string;
  opcoes: { emoji: string; cargoId: number }[];
}

export function criarPainelDeCargo(communityId: number, channelId: number, messageId: number, opcoes: { emoji: string; cargoId: number }[]): number {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO paineis_de_cargo (community_id, channel_id, message_id) VALUES (?, ?, ?)')
    .run(communityId, channelId, messageId);
  const id = Number(lastInsertRowid);
  const opcao = db.prepare('INSERT INTO opcoes_de_cargo (painel_id, emoji, cargo_id) VALUES (?, ?, ?)');
  for (const o of opcoes) opcao.run(id, o.emoji, o.cargoId);
  return id;
}

export function listarPaineisDeCargo(communityId: number): PainelDeCargo[] {
  const paineis = db
    .prepare(
      `SELECT p.id, p.channel_id AS channelId, p.message_id AS messageId, c.name AS canal
       FROM paineis_de_cargo p JOIN channels c ON c.id = p.channel_id WHERE p.community_id = ? ORDER BY p.id`,
    )
    .all(communityId) as unknown as Omit<PainelDeCargo, 'opcoes'>[];
  const opcoes = db.prepare('SELECT emoji, cargo_id AS cargoId FROM opcoes_de_cargo WHERE painel_id = ? ORDER BY rowid');
  return paineis.map((p) => ({ ...p, opcoes: opcoes.all(p.id) as unknown as { emoji: string; cargoId: number }[] }));
}

export function apagarPainelDeCargo(communityId: number, id: number): { messageId: number; channelId: number } | undefined {
  const painel = db.prepare('SELECT message_id AS messageId, channel_id AS channelId FROM paineis_de_cargo WHERE community_id = ? AND id = ?').get(communityId, id) as
    | { messageId: number; channelId: number }
    | undefined;
  if (painel) db.prepare('DELETE FROM paineis_de_cargo WHERE id = ?').run(id);
  return painel;
}

/** O cargo que reagir com `emoji` naquela mensagem dá, se ela for um painel de cargos. */
export function cargoDaReacao(messageId: number, emoji: string): { communityId: number; cargoId: number } | undefined {
  return db
    .prepare(
      `SELECT p.community_id AS communityId, o.cargo_id AS cargoId
       FROM paineis_de_cargo p JOIN opcoes_de_cargo o ON o.painel_id = p.id WHERE p.message_id = ? AND o.emoji = ?`,
    )
    .get(messageId, emoji) as { communityId: number; cargoId: number } | undefined;
}

export function cargosDeEntrada(communityId: number): number[] {
  return (db.prepare('SELECT cargo_id AS id FROM cargos_de_entrada WHERE community_id = ? ORDER BY cargo_id').all(communityId) as { id: number }[]).map(
    (r) => r.id,
  );
}

export function definirCargosDeEntrada(communityId: number, cargoIds: number[]) {
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM cargos_de_entrada WHERE community_id = ?').run(communityId);
    const inserir = db.prepare('INSERT OR IGNORE INTO cargos_de_entrada (community_id, cargo_id) VALUES (?, ?)');
    for (const id of cargoIds) inserir.run(communityId, id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Quem acabou de entrar recebe os cargos de entrada da comunidade (chamado antes de a comunidade ser avisada). */
export function entregarCargosDeEntrada(communityId: number, userId: number) {
  for (const cargoId of cargosDeEntrada(communityId)) darCargo(communityId, userId, cargoId);
}

// ---------------------------------------------------------------------------------------------------
// A PROTEÇÃO DE CRIANÇAS E ADOLESCENTES (17/10/2026, ECA Digital: ver "Adolescentes no Syden" no CLAUDE.md, e a lógica
// em protecao.ts). Idade mínima 13; de 13 a 15 a conta é ligada a um responsável (art. 24); o mais protetivo por padrão
// para menores (arts. 7 e 17). E o banimento geral, que usa a mesma "barreira" na entrada.
//
// A DATA DE NASCIMENTO serve SÓ para a faixa etária (art. 13 do ECA Digital: o dado da verificação de idade não tem outro
// uso). Nunca sai para outra pessoa: nem o responsável a vê, só a faixa. O aniversário do perfil é outra coisa (dia e
// mês, escolha da pessoa, ver OS ANIVERSÁRIOS).
// ---------------------------------------------------------------------------------------------------
addColumnIfMissing('users', 'nascimento', 'TEXT');
// De onde veio a idade: 'declarada' (o cadastro), e depois 'windows' (o sinal de idade da conta Microsoft) e 'govbr' (o
// token de idade do governo, quando existir). A verificação é em camadas e trocável.
addColumnIfMissing('users', 'idade_fonte', 'TEXT');
// Quando a data foi informada: de 13 a 15, o prazo para ligar o responsável conta daqui (7 dias).
addColumnIfMissing('users', 'nascimento_em', 'TEXT');
addColumnIfMissing('users', 'banido_em', 'TEXT');
addColumnIfMissing('users', 'banido_motivo', 'TEXT');
// Suspensa por suspeita de idade (menos de 13, ou mentiu: art. 24), com o recurso rápido da própria pessoa.
addColumnIfMissing('users', 'suspensa_em', 'TEXT');
addColumnIfMissing('users', 'suspensa_motivo', 'TEXT');
addColumnIfMissing('users', 'recurso', 'TEXT');
addColumnIfMissing('users', 'recurso_em', 'TEXT');
db.exec(`
  -- A supervisão de um menor: as regras (o mais protetivo de fábrica) e, quando ligado, o responsável. Existe para todo
  -- menor; o responsável é obrigatório de 13 a 15 anos.
  CREATE TABLE IF NOT EXISTS supervisao (
    menor_id             INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    responsavel_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    vinculado_em         TEXT,
    -- o código que o menor manda ao responsável para ele ligar as contas (vale 7 dias)
    codigo               TEXT UNIQUE,
    codigo_em            TEXT,
    dm_so_amigos         INTEGER NOT NULL DEFAULT 1,
    transmitir_so_amigos INTEGER NOT NULL DEFAULT 1,
    assistir_so_amigos   INTEGER NOT NULL DEFAULT 1,
    -- minutos por dia; null = sem limite
    limite_minutos       INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_supervisao_responsavel ON supervisao(responsavel_id);

  -- O tempo de uso por dia (horário de Brasília), SÓ de menores: é o que o responsável vê (art. 18) e o que o limite
  -- diário confere. De adulto não se mede nada.
  CREATE TABLE IF NOT EXISTS uso_diario (
    user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    dia      TEXT NOT NULL,
    segundos INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, dia)
  );
`);

export interface Protecao {
  nascimento: string | null;
  nascimentoEm: string | null;
  idadeFonte: string | null;
  /** A faixa que o Windows VERIFICOU (ver IDADE PELO WINDOWS, abaixo), ou null. */
  faixaWindows: string | null;
  banidoEm: string | null;
  banidoMotivo: string | null;
  suspensaEm: string | null;
  suspensaMotivo: string | null;
  recurso: string | null;
  recursoEm: string | null;
}

export function protecaoDe(userId: number): Protecao | undefined {
  return db
    .prepare(
      `SELECT nascimento, nascimento_em AS nascimentoEm, idade_fonte AS idadeFonte, faixa_windows AS faixaWindows, banido_em AS banidoEm, banido_motivo AS banidoMotivo, suspensa_em AS suspensaEm,
              suspensa_motivo AS suspensaMotivo, recurso, recurso_em AS recursoEm
         FROM users WHERE id = ?`,
    )
    .get(userId) as Protecao | undefined;
}

// A IDADE PELO WINDOWS (20/10/2026; desktop/native/src/idade.cpp): a faixa que a Microsoft VERIFICOU na conta do
// Windows de quem usa o app. Só a faixa e quando, nunca a data (o Windows nem a entrega). Vale acima da data declarada
// (protecao.ts, faixaDaConta) e é relida a cada abertura do app, então acompanha quem faz aniversário.
addColumnIfMissing('users', 'faixa_windows', 'TEXT');
addColumnIfMissing('users', 'faixa_windows_em', 'TEXT');

export function guardarFaixaDoWindows(userId: number, faixa: string) {
  db.prepare("UPDATE users SET faixa_windows = ?, faixa_windows_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(faixa, userId);
}

export function guardarNascimento(userId: number, nascimento: string, fonte: string) {
  db.prepare("UPDATE users SET nascimento = ?, idade_fonte = ?, nascimento_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(
    nascimento,
    fonte,
    userId,
  );
}

export function banir(userId: number, motivo: string) {
  db.prepare("UPDATE users SET banido_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), banido_motivo = ?, recurso = NULL, recurso_em = NULL WHERE id = ?").run(
    motivo,
    userId,
  );
}

export function desbanir(userId: number) {
  db.prepare('UPDATE users SET banido_em = NULL, banido_motivo = NULL, recurso = NULL, recurso_em = NULL WHERE id = ?').run(userId);
}

export function suspenderPorIdade(userId: number, motivo: string) {
  db.prepare("UPDATE users SET suspensa_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), suspensa_motivo = ?, recurso = NULL, recurso_em = NULL WHERE id = ?").run(
    motivo,
    userId,
  );
}

export function levantarSuspensao(userId: number) {
  db.prepare('UPDATE users SET suspensa_em = NULL, suspensa_motivo = NULL, recurso = NULL, recurso_em = NULL WHERE id = ?').run(userId);
}

export function guardarRecurso(userId: number, texto: string) {
  db.prepare("UPDATE users SET recurso = ?, recurso_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(texto, userId);
}

/** Banidos e suspensos, com o recurso de cada um, para o painel de quem cuida do Syden. */
export function listarBarrados() {
  return db
    .prepare(
      `SELECT id AS userId, username, banido_em AS banidoEm, banido_motivo AS banidoMotivo, suspensa_em AS suspensaEm,
              suspensa_motivo AS suspensaMotivo, recurso, recurso_em AS recursoEm
         FROM users WHERE banido_em IS NOT NULL OR suspensa_em IS NOT NULL
        ORDER BY COALESCE(recurso_em, '') DESC, COALESCE(banido_em, suspensa_em) DESC`,
    )
    .all() as unknown as (Omit<Protecao, 'nascimento' | 'nascimentoEm' | 'idadeFonte'> & { userId: number; username: string })[];
}

export interface Supervisao {
  menorId: number;
  responsavelId: number | null;
  vinculadoEm: string | null;
  codigo: string | null;
  codigoEm: string | null;
  dmSoAmigos: boolean;
  transmitirSoAmigos: boolean;
  assistirSoAmigos: boolean;
  limiteMinutos: number | null;
}

const supervisaoColunas = `menor_id AS menorId, responsavel_id AS responsavelId, vinculado_em AS vinculadoEm, codigo, codigo_em AS codigoEm,
  dm_so_amigos AS dmSoAmigos, transmitir_so_amigos AS transmitirSoAmigos, assistir_so_amigos AS assistirSoAmigos, limite_minutos AS limiteMinutos`;
const comoSupervisao = (r: unknown): Supervisao | undefined => {
  if (!r) return undefined;
  const l = r as Record<string, unknown>;
  return { ...(l as unknown as Supervisao), dmSoAmigos: !!l.dmSoAmigos, transmitirSoAmigos: !!l.transmitirSoAmigos, assistirSoAmigos: !!l.assistirSoAmigos };
};

/** A supervisão do menor; nasce com o mais protetivo de fábrica na primeira vez que é pedida. */
export function supervisaoDe(menorId: number): Supervisao {
  db.prepare('INSERT OR IGNORE INTO supervisao (menor_id) VALUES (?)').run(menorId);
  return comoSupervisao(db.prepare(`SELECT ${supervisaoColunas} FROM supervisao WHERE menor_id = ?`).get(menorId))!;
}

/** Só lê (sem criar): quem nunca foi menor não tem linha. */
export function supervisaoSeHouver(menorId: number): Supervisao | undefined {
  return comoSupervisao(db.prepare(`SELECT ${supervisaoColunas} FROM supervisao WHERE menor_id = ?`).get(menorId));
}

export function ajustarSupervisao(
  menorId: number,
  regras: Partial<Pick<Supervisao, 'dmSoAmigos' | 'transmitirSoAmigos' | 'assistirSoAmigos' | 'limiteMinutos'>>,
): Supervisao {
  supervisaoDe(menorId);
  const campos: [string, number | null][] = [];
  if (regras.dmSoAmigos !== undefined) campos.push(['dm_so_amigos', regras.dmSoAmigos ? 1 : 0]);
  if (regras.transmitirSoAmigos !== undefined) campos.push(['transmitir_so_amigos', regras.transmitirSoAmigos ? 1 : 0]);
  if (regras.assistirSoAmigos !== undefined) campos.push(['assistir_so_amigos', regras.assistirSoAmigos ? 1 : 0]);
  if (regras.limiteMinutos !== undefined) campos.push(['limite_minutos', regras.limiteMinutos]);
  if (campos.length) {
    db.prepare(`UPDATE supervisao SET ${campos.map(([c]) => `${c} = ?`).join(', ')} WHERE menor_id = ?`).run(...campos.map(([, v]) => v), menorId);
  }
  return supervisaoDe(menorId);
}

export function guardarCodigoDoResponsavel(menorId: number, codigo: string) {
  supervisaoDe(menorId);
  db.prepare("UPDATE supervisao SET codigo = ?, codigo_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE menor_id = ?").run(codigo, menorId);
}

export function supervisaoPeloCodigo(codigo: string): Supervisao | undefined {
  return comoSupervisao(db.prepare(`SELECT ${supervisaoColunas} FROM supervisao WHERE codigo = ?`).get(codigo));
}

export function ligarResponsavel(menorId: number, responsavelId: number) {
  db.prepare(
    "UPDATE supervisao SET responsavel_id = ?, vinculado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), codigo = NULL, codigo_em = NULL WHERE menor_id = ?",
  ).run(responsavelId, menorId);
}

export function desligarResponsavel(menorId: number) {
  db.prepare('UPDATE supervisao SET responsavel_id = NULL, vinculado_em = NULL WHERE menor_id = ?').run(menorId);
}

/** Os menores de quem esta pessoa é responsável. */
export function menoresDe(responsavelId: number): { menorId: number; username: string; nascimento: string | null }[] {
  return db
    .prepare(
      `SELECT s.menor_id AS menorId, u.username, u.nascimento FROM supervisao s JOIN users u ON u.id = s.menor_id
        WHERE s.responsavel_id = ? ORDER BY u.username COLLATE NOCASE`,
    )
    .all(responsavelId) as { menorId: number; username: string; nascimento: string | null }[];
}

export function somarUso(userId: number, dia: string, segundos: number) {
  db.prepare(
    `INSERT INTO uso_diario (user_id, dia, segundos) VALUES (?, ?, ?)
     ON CONFLICT(user_id, dia) DO UPDATE SET segundos = segundos + excluded.segundos`,
  ).run(userId, dia, segundos);
}

export function usoDoDia(userId: number, dia: string): number {
  return (db.prepare('SELECT segundos FROM uso_diario WHERE user_id = ? AND dia = ?').get(userId, dia) as { segundos: number } | undefined)?.segundos ?? 0;
}

export function usoDosDias(userId: number, desde: string): { dia: string; segundos: number }[] {
  return db.prepare('SELECT dia, segundos FROM uso_diario WHERE user_id = ? AND dia >= ? ORDER BY dia').all(userId, desde) as {
    dia: string;
    segundos: number;
  }[];
}

/** Os amigos aceitos de alguém (só os ids): a regra "só amigos" do menor confere contra esta lista. */
export function idsDosAmigos(userId: number): number[] {
  return (
    db
      .prepare(
        `SELECT CASE WHEN menor_id = ? THEN maior_id ELSE menor_id END AS id FROM friendships
          WHERE ? IN (menor_id, maior_id) AND situacao = 'aceita'`,
      )
      .all(userId, userId) as { id: number }[]
  ).map((r) => r.id);
}

/** As datas de nascimento de várias pessoas (só para calcular a faixa no servidor; nunca sai daqui). */
export function nascimentosDe(ids: number[]): Map<number, string | null> {
  const mapa = new Map<number, string | null>();
  if (!ids.length) return mapa;
  const linhas = db.prepare(`SELECT id, nascimento FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids) as {
    id: number;
    nascimento: string | null;
  }[];
  for (const l of linhas) mapa.set(l.id, l.nascimento);
  return mapa;
}

/** Com quem o menor conversa no particular: o responsável vê quais desses são adultos (art. 18). */
export function parceirosDeConversa(userId: number): number[] {
  return (
    db
      .prepare(
        `SELECT DISTINCT cm.user_id AS id FROM channel_members cm
           JOIN channels ch ON ch.id = cm.channel_id AND ch.type = 'dm'
           JOIN channel_members eu ON eu.channel_id = ch.id AND eu.user_id = ?
          WHERE cm.user_id <> ?`,
      )
      .all(userId, userId) as { id: number }[]
  ).map((r) => r.id);
}

/**
 * OS PRAZOS DA PROTEÇÃO (o que a política de privacidade promete, 17/10/2026): o tempo de uso dos menores fica 90 dias;
 * a imagem de uma denúncia de transmissão resolvida e NÃO grave fica 180 dias depois da resolução (o prazo do Marco
 * Civil para os registros de aplicação). A de caso grave fica, porque é prova que a autoridade pode pedir.
 */
export function limparProtecaoVencida(): { usos: number; imagens: number } {
  const usos = db.prepare("DELETE FROM uso_diario WHERE dia < date('now', '-90 days')").run().changes;
  const imagens = db
    .prepare(
      "UPDATE reports SET sha = NULL WHERE sha IS NOT NULL AND grave = 0 AND status = 'resolvida' AND resolved_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-180 days')",
    )
    .run().changes;
  return { usos: Number(usos), imagens: Number(imagens) };
}

// ---------------------------------------------------------------------------------------------------
// O CALENDÁRIO DA COMUNIDADE (pedido dele, 18/10/2026: "um calendário com os eventos principais da comunidade, e os
// aniversários dos membros marcados"). Os EVENTOS são novos (só havia mensagens agendadas): quem administra marca nome,
// dia e hora, e todo membro vê. O instante é guardado em UTC; cada tela mostra na hora de quem lê.
// OS ANIVERSÁRIOS vêm do que cada pessoa já informa em Minha conta (dia e mês), e SÓ nas comunidades que ligaram os
// parabéns: lá a data já seria anunciada no dia, então mostrá-la no calendário não expõe nada além do que a pessoa aceitou.
// ---------------------------------------------------------------------------------------------------
db.exec(`
  CREATE TABLE IF NOT EXISTS eventos_da_comunidade (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    titulo       TEXT NOT NULL,
    quando       TEXT NOT NULL,
    criado_por   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    criado_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS eventos_por_data ON eventos_da_comunidade(community_id, quando);
`);

export interface EventoDaComunidade {
  id: number;
  titulo: string;
  /** ISO, em UTC. */
  quando: string;
  criadoPor: number | null;
}

/** Os eventos entre dois instantes (ISO), em ordem. */
export function eventosDaComunidade(communityId: number, de: string, ate: string): EventoDaComunidade[] {
  return db
    .prepare(
      `SELECT id, titulo, quando, criado_por AS criadoPor FROM eventos_da_comunidade
       WHERE community_id = ? AND quando >= ? AND quando < ? ORDER BY quando, id LIMIT 300`,
    )
    .all(communityId, de, ate) as unknown as EventoDaComunidade[];
}

/** Quantos eventos ainda vão acontecer (o teto vale para eles: os passados não atrapalham). */
export function eventosFuturos(communityId: number, agora: string): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM eventos_da_comunidade WHERE community_id = ? AND quando >= ?').get(communityId, agora) as { n: number }).n;
}

export function criarEvento(communityId: number, titulo: string, quando: string, userId: number): EventoDaComunidade {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO eventos_da_comunidade (community_id, titulo, quando, criado_por) VALUES (?, ?, ?, ?)')
    .run(communityId, titulo, quando, userId);
  return { id: Number(lastInsertRowid), titulo, quando, criadoPor: userId };
}

export function apagarEvento(communityId: number, eventoId: number): boolean {
  return db.prepare('DELETE FROM eventos_da_comunidade WHERE id = ? AND community_id = ?').run(eventoId, communityId).changes > 0;
}

/** Os aniversários dos membros, só se a comunidade ligou os parabéns (ver o bloco acima). */
export function aniversariosNoCalendario(communityId: number): { userId: number; nome: string; mes: number; dia: number }[] {
  const p = parabensDaComunidade(communityId);
  if (!p.canalId || !p.texto) return [];
  return (
    db
      .prepare(
        `SELECT u.id AS userId, COALESCE(m.apelido, u.nome_exibicao, u.username) AS nome, u.aniversario AS md
         FROM community_members m JOIN users u ON u.id = m.user_id
         WHERE m.community_id = ? AND u.aniversario IS NOT NULL ORDER BY u.aniversario`,
      )
      .all(communityId) as { userId: number; nome: string; md: string }[]
  ).map(({ userId, nome, md }) => ({ userId, nome, mes: Number(md.slice(0, 2)), dia: Number(md.slice(3)) }));
}

// ---------------------------------------------------------------------------------------------------------------------
// AS CONQUISTAS DA TURMA (20/10/2026, decisão dele; o desenho e a pesquisa em docs/conquistas-coletivas.md, as contas em
// conquistas.ts). Aqui só o que se guarda: o degrau alcançado, que NUNCA desacontece (quem sai ou apaga a conta leva os
// seus dados, não o marco da turma), e o tempo de transmissão assistida, que antes não ficava em lugar nenhum.
// ---------------------------------------------------------------------------------------------------------------------
db.exec(`
  CREATE TABLE IF NOT EXISTS conquistas_alcancadas (
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    conquista    TEXT NOT NULL,
    degrau       INTEGER NOT NULL,
    alcancada_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (community_id, conquista, degrau)
  );
  -- "Sessão de cinema": segundos em que alguém transmitiu com pelo menos 2 pessoas assistindo, por dia. Quem assistia
  -- não fica guardado, só quem transmitiu (para os bons exemplos) e quanto.
  CREATE TABLE IF NOT EXISTS cinema_segundos (
    community_id INTEGER NOT NULL,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    dia          TEXT NOT NULL,
    segundos     INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (community_id, user_id, dia)
  );
`);

/** Para o "Levar seus dados": o tempo que a pessoa transmitiu com 2 ou mais assistindo, por comunidade e dia. */
export function cinemaDe(userId: number) {
  return db
    .prepare(
      `SELECT c.name AS comunidade, k.dia, k.segundos FROM cinema_segundos k
         LEFT JOIN communities c ON c.id = k.community_id WHERE k.user_id = ? ORDER BY k.dia`,
    )
    .all(userId) as { comunidade: string | null; dia: string; segundos: number }[];
}

/** Mais `segundos` de transmissão assistida por 2 ou mais, para quem transmitiu, no dia de hoje. */
export function somarCinema(communityId: number, userId: number, segundos: number) {
  db.prepare(
    `INSERT INTO cinema_segundos (community_id, user_id, dia, segundos) VALUES (?, ?, date('now'), ?)
     ON CONFLICT (community_id, user_id, dia) DO UPDATE SET segundos = segundos + excluded.segundos`,
  ).run(communityId, userId, segundos);
}

export interface SessaoDeVoz {
  userId: number;
  channelId: number | null;
  inicio: number;
  fim: number;
}

/** O que as contas das conquistas precisam de uma comunidade, lido de uma vez. */
export function dadosDasConquistas(communityId: number) {
  const sessoes = (
    db
      .prepare(
        `SELECT user_id AS userId, channel_id AS channelId, started_at AS ini, ended_at AS fim
           FROM usage_sessions WHERE community_id = ? AND kind = 'voice' AND ended_at > started_at`,
      )
      .all(communityId) as { userId: number; channelId: number | null; ini: string; fim: string }[]
  ).map((s): SessaoDeVoz => ({ userId: s.userId, channelId: s.channelId, inicio: Date.parse(s.ini), fim: Date.parse(s.fim) }));
  const membros = db
    .prepare('SELECT user_id AS userId, joined_at AS entrou FROM community_members WHERE community_id = ?')
    .all(communityId) as { userId: number; entrou: string }[];
  const partidas = db
    .prepare(
      `SELECT p.jogo, p.jogadores, p.comecou_em AS em,
              (SELECT group_concat(j.user_id) FROM minijogo_jogadores j WHERE j.partida_id = p.id) AS quem
         FROM minijogo_partidas p WHERE p.community_id = ? AND p.jogadores >= 2`,
    )
    .all(communityId) as { jogo: string; jogadores: number; em: string; quem: string | null }[];
  const cantadas = db
    .prepare('SELECT user_id AS userId, song_id AS songId, cantada_em AS em FROM karaoke_cantadas WHERE community_id = ?')
    .all(communityId) as { userId: number; songId: number; em: string }[];
  const cantadasDeQuemSaiu =
    (db.prepare('SELECT cantadas FROM karaoke_de_quem_saiu WHERE community_id = ?').get(communityId) as { cantadas: number } | undefined)?.cantadas ?? 0;
  const cinema = db
    .prepare('SELECT user_id AS userId, dia, segundos FROM cinema_segundos WHERE community_id = ?')
    .all(communityId) as { userId: number; dia: string; segundos: number }[];
  const comunidade = db.prepare('SELECT created_at AS criada FROM communities WHERE id = ?').get(communityId) as { criada: string } | undefined;
  const parabens = (db.prepare('SELECT COUNT(*) AS n FROM aniversarios_anunciados WHERE community_id = ?').get(communityId) as { n: number }).n;
  const mensagens = (
    db.prepare('SELECT COUNT(*) AS n FROM messages m JOIN channels c ON c.id = m.channel_id WHERE c.community_id = ?').get(communityId) as { n: number }
  ).n;
  const eventos = (
    db.prepare('SELECT quando FROM eventos_da_comunidade WHERE community_id = ? AND quando <= ?').all(communityId, new Date().toISOString()) as { quando: string }[]
  ).map((e) => Date.parse(e.quando));
  return {
    sessoes,
    membros: membros.map((m) => ({ userId: m.userId, entrou: Date.parse(m.entrou) })),
    partidas: partidas.map((p) => ({ jogo: p.jogo, jogadores: p.jogadores, em: Date.parse(p.em), quem: p.quem ? p.quem.split(',').map(Number) : [] })),
    cantadas: cantadas.map((c) => ({ userId: c.userId, songId: c.songId, em: Date.parse(c.em) })),
    cantadasDeQuemSaiu,
    cinema: cinema.map((c) => ({ userId: c.userId, dia: Date.parse(c.dia + 'T00:00:00Z'), segundos: c.segundos })),
    criadaEm: comunidade ? Date.parse(comunidade.criada) : Date.now(),
    parabens,
    mensagens,
    eventos,
    // as Copas da Cenoura que a turma correu até o fim (corrida_copas)
    copas: copasDaComunidade(communityId) as number | undefined,
  };
}

export type DadosDasConquistas = ReturnType<typeof dadosDasConquistas>;

/** Os degraus já alcançados, com a data. */
export function conquistasAlcancadas(communityId: number) {
  return db
    .prepare('SELECT conquista, degrau, alcancada_em AS em FROM conquistas_alcancadas WHERE community_id = ?')
    .all(communityId) as { conquista: string; degrau: number; em: string }[];
}

/** Guarda os degraus novos (os que já estavam ficam como estão, com a data de quando foram alcançados). */
export function guardarConquistas(communityId: number, novos: { conquista: string; degrau: number }[]) {
  if (!novos.length) return;
  // Numa transação só: são dezenas de linhas a cada abertura do painel, e cada uma fora dela seria uma escrita em disco.
  const st = db.prepare('INSERT OR IGNORE INTO conquistas_alcancadas (community_id, conquista, degrau) VALUES (?, ?, ?)');
  db.exec('BEGIN');
  try {
    for (const n of novos) st.run(communityId, n.conquista, n.degrau);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------------
// AS FIGURINHAS (04/11/2026, pedido dele: "as figurinhas criadas pelos usuários, como no WhatsApp"). A coleção é DE CADA
// PESSOA, não da comunidade: quem cria manda em qualquer canal ou conversa privada, e quem recebe pode salvar a figurinha
// na própria coleção.
//
// MANDAR UMA FIGURINHA É UM ANEXO MARCADO (`attachments.figurinha`), apontando para o MESMO arquivo pelo sha. Por isso
// ela herda tudo o que o anexo já tem: a chave secreta no endereço, a retirada por direito autoral (que leva também as
// cópias guardadas nas coleções), a vassoura de órfãos, a caixa-preta e a cota. A conferência do Shield acontece UMA vez,
// ao criar (parseMediaConferida); mandar e salvar copiam o sha, e o arquivo não muda.
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS figurinhas (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- a parte secreta do endereço, como no anexo: <img> não manda o login
    key        TEXT NOT NULL,
    sha        TEXT NOT NULL,
    mime       TEXT NOT NULL,
    bytes      INTEGER NOT NULL,
    width      INTEGER,
    height     INTEGER,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (user_id, sha)
  );
  CREATE INDEX IF NOT EXISTS idx_figurinhas_sha ON figurinhas(sha);
`);
addColumnIfMissing('attachments', 'figurinha', 'INTEGER NOT NULL DEFAULT 0');

export interface Figurinha {
  id: number;
  key: string;
  mime: string;
  width: number | null;
  height: number | null;
}

/** A coleção da pessoa, da mais nova para a mais antiga. */
export function listarFigurinhas(userId: number): Figurinha[] {
  return db.prepare('SELECT id, key, mime, width, height FROM figurinhas WHERE user_id = ? ORDER BY id DESC').all(userId) as unknown as Figurinha[];
}

export function contarFigurinhas(userId: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM figurinhas WHERE user_id = ?').get(userId) as { n: number }).n;
}

/** Guarda na coleção (a mesma imagem duas vezes é uma só). Devolve a figurinha, nova ou a que já estava. */
export function guardarFigurinha(userId: number, arquivo: Guardavel, mime: string, width: number | null, height: number | null): Figurinha {
  const no = aoDisco(arquivo);
  db.prepare('INSERT OR IGNORE INTO figurinhas (user_id, key, sha, mime, bytes, width, height) VALUES (?, ?, ?, ?, ?, ?, ?)').run(userId, randomBytes(12).toString('hex'), no.sha, mime, no.bytes, width, height);
  return db.prepare('SELECT id, key, mime, width, height FROM figurinhas WHERE user_id = ? AND sha = ?').get(userId, no.sha) as unknown as Figurinha;
}

export function tirarFigurinha(userId: number, id: number): boolean {
  return db.prepare('DELETE FROM figurinhas WHERE id = ? AND user_id = ?').run(id, userId).changes > 0;
}

/** O arquivo de uma figurinha da coleção, pelo id e a chave (só quem tem a coleção conhece a chave; a mandada abre pelo anexo). */
export function arquivoDaFigurinha(id: number, key: string) {
  return db.prepare('SELECT mime, sha, bytes FROM figurinhas WHERE id = ? AND key = ?').get(id, key) as ArquivoDaFigurinha | undefined;
}
type ArquivoDaFigurinha = { mime: string; sha: string; bytes: number };

const EXTENSAO_DA_FIGURINHA: Record<string, string> = { 'image/webp': 'webp', 'image/png': 'png', 'image/gif': 'gif', 'image/jpeg': 'jpg' };

/** Põe a figurinha na mensagem: um anexo marcado, apontando para o mesmo arquivo. */
export function anexarFigurinha(messageId: number, userId: number, figurinhaId: number): Attachment | null {
  const f = db.prepare('SELECT sha, mime, bytes, width, height FROM figurinhas WHERE id = ? AND user_id = ?').get(figurinhaId, userId) as
    | { sha: string; mime: string; bytes: number; width: number | null; height: number | null }
    | undefined;
  if (!f) return null;
  const key = randomBytes(12).toString('hex');
  const name = `figurinha.${EXTENSAO_DA_FIGURINHA[f.mime] ?? 'png'}`;
  const r = db
    .prepare(
      `INSERT INTO attachments (message_id, key, name, mime, size, width, height, data, sha, bytes, expires_at, figurinha)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1)`,
    )
    .run(messageId, key, name, f.mime, f.bytes, f.width, f.height, SEM_BYTES, f.sha, f.bytes);
  return { id: Number(r.lastInsertRowid), key, name, mime: f.mime, size: f.bytes, width: f.width, height: f.height, expiresAt: null, figurinha: 1 };
}

/** A figurinha de um anexo que a pessoa recebeu (a chave prova que ela o viu), para salvar na coleção. */
export function figurinhaDoAnexo(id: number, key: string) {
  return db.prepare('SELECT sha, mime, bytes, width, height FROM attachments WHERE id = ? AND key = ? AND figurinha = 1 AND sha IS NOT NULL').get(id, key) as
    | { sha: string; mime: string; bytes: number; width: number | null; height: number | null }
    | undefined;
}

// ---------------------------------------------------------------------------------------------------
// A CAÇA ÀS PRAGAS DA HORTA (04/11/2026): o recorde de cada pessoa no Solo (a melhor partida inteira, as cinco ondas).
// Só o melhor: uma partida pior não substitui. É da pessoa, e só ela o vê (minijogo-caca.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS caca_recordes (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    pontos  INTEGER NOT NULL,
    em      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

export function recordeDaCaca(userId: number): number | null {
  return (db.prepare('SELECT pontos FROM caca_recordes WHERE user_id = ?').get(userId) as { pontos: number } | undefined)?.pontos ?? null;
}

/** Guarda se for o melhor da pessoa. Devolve true se virou recorde. */
export function guardarRecordeDaCaca(userId: number, pontos: number): boolean {
  const atual = recordeDaCaca(userId);
  if (atual !== null && atual >= pontos) return false;
  db.prepare(
    `INSERT INTO caca_recordes (user_id, pontos) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET pontos = excluded.pontos, em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(userId, pontos);
  return true;
}

// ---------------------------------------------------------------------------------------------------
// O ROLÊ DO COELHO (o skate, 05/11/2026): o recorde de cada pessoa no Solo (a melhor sessão).
// Só o melhor: uma sessão pior não substitui. É da pessoa, e só ela o vê (minijogo-skate.ts).
// A SESSÃO PASSOU DE 2 MINUTOS PARA 1 em 06/11/2026 (pedido dele), e o recorde recomeçou numa tabela nova: os pontos de 2
// minutos não se batem em 1, como pista nova é id novo no kart. A skate_recordes antiga (de 2 minutos) não se lê mais e fica
// como estava (sai com a conta, pelo ON DELETE CASCADE).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS skate_recordes_1min (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    pontos  INTEGER NOT NULL,
    em      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

export function recordeDoSkate(userId: number): number | null {
  return (db.prepare('SELECT pontos FROM skate_recordes_1min WHERE user_id = ?').get(userId) as { pontos: number } | undefined)?.pontos ?? null;
}

/** Guarda se for o melhor da pessoa. Devolve true se virou recorde. */
export function guardarRecordeDoSkate(userId: number, pontos: number): boolean {
  const atual = recordeDoSkate(userId);
  if (atual !== null && atual >= pontos) return false;
  db.prepare(
    `INSERT INTO skate_recordes_1min (user_id, pontos) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET pontos = excluded.pontos, em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(userId, pontos);
  return true;
}

// ---------------------------------------------------------------------------------------------------
// O TRÂNSITO DA TOCA (06/11/2026): o recorde de cada pessoa no Solo (a melhor partida, os pontos que o servidor refez).
// Só o melhor: uma partida pior não substitui. É da pessoa, e só ela o vê (minijogo-transito.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS transito_recordes (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    pontos  INTEGER NOT NULL,
    em      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

export function recordeDoTransito(userId: number): number | null {
  return (db.prepare('SELECT pontos FROM transito_recordes WHERE user_id = ?').get(userId) as { pontos: number } | undefined)?.pontos ?? null;
}

/** Guarda se for o melhor da pessoa. Devolve true se virou recorde. */
export function guardarRecordeDoTransito(userId: number, pontos: number): boolean {
  const atual = recordeDoTransito(userId);
  if (atual !== null && atual >= pontos) return false;
  db.prepare(
    `INSERT INTO transito_recordes (user_id, pontos) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET pontos = excluded.pontos, em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(userId, pontos);
  return true;
}

// ---------------------------------------------------------------------------------------------------
// O RINGUE DA TOCA (16/11/2026): o recorde de cada pessoa no circuito (o que o servidor refez): quantas lutas venceu, em quantos
// passos de 1/60 s, e o que bateu na luta em que parou. Só o melhor (ringue-sim.ts, `comparar`): um circuito pior não substitui.
// É da pessoa, e só ela o vê (minijogo-ringue.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS ringue_recordes (
    user_id  INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    vencidas INTEGER NOT NULL,
    passos   INTEGER NOT NULL,
    dano     INTEGER NOT NULL,
    em       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

export interface RecordeDoRingue {
  vencidas: number;
  passos: number;
  dano: number;
}

export function recordeDoRingue(userId: number): RecordeDoRingue | null {
  return (db.prepare('SELECT vencidas, passos, dano FROM ringue_recordes WHERE user_id = ?').get(userId) as RecordeDoRingue | undefined) ?? null;
}

/** Guarda o circuito que já se sabe ser o melhor da pessoa (quem compara é minijogo-ringue.ts, pela regra). */
export function guardarRecordeDoRingue(userId: number, r: RecordeDoRingue) {
  db.prepare(
    `INSERT INTO ringue_recordes (user_id, vencidas, passos, dano) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET vencidas = excluded.vencidas, passos = excluded.passos, dano = excluded.dano,
       em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(userId, r.vencidas, r.passos, r.dano);
}

// ---------------------------------------------------------------------------------------------------
// A PONTE DA TOCA (06/11/2026): o recorde de cada pessoa no Solo, POR FASE — o MENOR custo de uma ponte que passou (o custo e o
// resultado são os que o servidor refez). Só o melhor: uma ponte mais cara não substitui. É da pessoa, e só ela o vê
// (minijogo-ponte.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS ponte_recordes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    fase    TEXT NOT NULL,
    custo   INTEGER NOT NULL,
    em      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, fase)
  );
`);

export function recordeDaPonte(userId: number, fase: string): number | null {
  return (db.prepare('SELECT custo FROM ponte_recordes WHERE user_id = ? AND fase = ?').get(userId, fase) as { custo: number } | undefined)?.custo ?? null;
}

/** Guarda se for o mais barato da pessoa nesta fase. Devolve true se virou recorde. */
export function guardarRecordeDaPonte(userId: number, fase: string, custo: number): boolean {
  const atual = recordeDaPonte(userId, fase);
  if (atual !== null && atual <= custo) return false;
  db.prepare(
    `INSERT INTO ponte_recordes (user_id, fase, custo) VALUES (?, ?, ?)
     ON CONFLICT(user_id, fase) DO UPDATE SET custo = excluded.custo, em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(userId, fase, custo);
  return true;
}

/** Para o "Levar seus dados": os recordes de todas as fases. */
export function pontesDe(userId: number): { fase: string; custo: number; em: string }[] {
  return db.prepare('SELECT fase, custo, em FROM ponte_recordes WHERE user_id = ? ORDER BY fase').all(userId) as { fase: string; custo: number; em: string }[];
}

// ---------------------------------------------------------------------------------------------------
// A ESQUADRILHA DA TOCA (a navinha, 05/11/2026): o recorde de cada pessoa no Solo (a melhor partida inteira, até o chefe).
// Só o melhor: uma partida pior não substitui. É da pessoa, e só ela o vê (minijogo-nave.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS nave_recordes (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    pontos  INTEGER NOT NULL,
    em      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

export function recordeDaNave(userId: number): number | null {
  return (db.prepare('SELECT pontos FROM nave_recordes WHERE user_id = ?').get(userId) as { pontos: number } | undefined)?.pontos ?? null;
}

/** Guarda se for o melhor da pessoa. Devolve true se virou recorde. */
export function guardarRecordeDaNave(userId: number, pontos: number): boolean {
  const atual = recordeDaNave(userId);
  if (atual !== null && atual >= pontos) return false;
  db.prepare(
    `INSERT INTO nave_recordes (user_id, pontos) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET pontos = excluded.pontos, em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(userId, pontos);
  return true;
}

// ---------------------------------------------------------------------------------------------------
// A ROTA ESTELAR (16/11/2026): o recorde de cada pessoa no Solo (a melhor partida inteira), como o da Esquadrilha. Só o
// melhor; é da pessoa, e só ela o vê (minijogo-estelar.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS estelar_recordes (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    pontos  INTEGER NOT NULL,
    em      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

export function recordeEstelar(userId: number): number | null {
  return (db.prepare('SELECT pontos FROM estelar_recordes WHERE user_id = ?').get(userId) as { pontos: number } | undefined)?.pontos ?? null;
}

/** Guarda se for o melhor da pessoa. Devolve true se virou recorde. */
export function guardarRecordeEstelar(userId: number, pontos: number): boolean {
  const atual = recordeEstelar(userId);
  if (atual !== null && atual >= pontos) return false;
  db.prepare(
    `INSERT INTO estelar_recordes (user_id, pontos) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET pontos = excluded.pontos, em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(userId, pontos);
  return true;
}

// ---------------------------------------------------------------------------------------------------
// OS COELHOS A JATO (05/11/2026): o melhor tempo de cada pessoa em cada pista, com as voltas e o FANTASMA (as posições da
// nave, 15 por segundo, para os amigos correrem contra), como corrida_recordes. Só o melhor: uma corrida pior não
// substitui. Quem vê: a própria pessoa e os amigos aceitos (minijogo-jato.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS jato_recordes (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pista      TEXT NOT NULL,
    tempo_ms   INTEGER NOT NULL,
    voltas     TEXT NOT NULL,
    amostras   TEXT NOT NULL,
    em         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, pista)
  );
`);

export interface RecordeDoJato {
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  avatarPronto: AvatarDoJogo;
  tempoMs: number;
  em: string;
}

/** O recorde da pessoa e o dos amigos aceitos dela, nesta pista, do mais rápido ao mais lento (sem o fantasma). */
export function recordesDoJato(userId: number, pista: string): RecordeDoJato[] {
  return db
    .prepare(
      `SELECT r.user_id AS userId, u.username AS username, u.nome_exibicao AS nomeDeExibicao, COALESCE(u.coelho, u.avatar_pronto) AS avatarPronto,
              r.tempo_ms AS tempoMs, r.em AS em
       FROM jato_recordes r JOIN users u ON u.id = r.user_id
       WHERE r.pista = ? AND (r.user_id = ? OR r.user_id IN (
         SELECT CASE WHEN menor_id = ? THEN maior_id ELSE menor_id END FROM friendships
         WHERE ? IN (menor_id, maior_id) AND situacao = 'aceita'))
       ORDER BY r.tempo_ms LIMIT 30`,
    )
    .all(pista, userId, userId, userId) as unknown as RecordeDoJato[];
}

export function recordeDoJato(userId: number, pista: string): { tempoMs: number; amostras: string } | null {
  const linha = db
    .prepare('SELECT tempo_ms AS tempoMs, amostras FROM jato_recordes WHERE user_id = ? AND pista = ?')
    .get(userId, pista) as { tempoMs: number; amostras: string } | undefined;
  return linha ?? null;
}

/** Guarda se for o melhor da pessoa nesta pista. Devolve o tempo que valia antes (null se não havia). */
export function guardarJato(userId: number, pista: string, tempoMs: number, voltas: number[], amostras: string): { anterior: number | null; recorde: boolean } {
  const antes = recordeDoJato(userId, pista);
  if (antes && antes.tempoMs <= tempoMs) return { anterior: antes.tempoMs, recorde: false };
  db.prepare(
    `INSERT INTO jato_recordes (user_id, pista, tempo_ms, voltas, amostras, em)
     VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(user_id, pista) DO UPDATE SET tempo_ms = excluded.tempo_ms, voltas = excluded.voltas,
       amostras = excluded.amostras, em = excluded.em`,
  ).run(userId, pista, tempoMs, JSON.stringify(voltas), amostras);
  return { anterior: antes?.tempoMs ?? null, recorde: true };
}

/** Os recordes da pessoa em todas as pistas, com o fantasma (para o "Levar seus dados"). */
export function jatosDe(userId: number) {
  const linhas = db
    .prepare('SELECT pista, tempo_ms AS tempoMs, voltas, amostras, em FROM jato_recordes WHERE user_id = ? ORDER BY pista')
    .all(userId) as { pista: string; tempoMs: number; voltas: string; amostras: string; em: string }[];
  return linhas.map((l) => ({ pista: l.pista, tempoMs: l.tempoMs, em: l.em, voltas: JSON.parse(l.voltas) as number[], fantasma: JSON.parse(l.amostras) as number[] }));
}

// ---------------------------------------------------------------------------------------------------
// A REGATA DA TOCA (05/11/2026): o melhor tempo de cada pessoa em cada pista, com as voltas e o FANTASMA (as posições do
// barco, 15 por segundo, para os amigos correrem contra), como corrida_recordes e jato_recordes. Só o melhor: uma corrida
// pior não substitui. Quem vê: a própria pessoa e os amigos aceitos (minijogo-barco.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS barco_recordes (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pista      TEXT NOT NULL,
    tempo_ms   INTEGER NOT NULL,
    voltas     TEXT NOT NULL,
    amostras   TEXT NOT NULL,
    em         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, pista)
  );
`);

export interface RecordeDoBarco {
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  avatarPronto: AvatarDoJogo;
  tempoMs: number;
  em: string;
}

/** O recorde da pessoa e o dos amigos aceitos dela, nesta pista, do mais rápido ao mais lento (sem o fantasma). */
export function recordesDoBarco(userId: number, pista: string): RecordeDoBarco[] {
  return db
    .prepare(
      `SELECT r.user_id AS userId, u.username AS username, u.nome_exibicao AS nomeDeExibicao, COALESCE(u.coelho, u.avatar_pronto) AS avatarPronto,
              r.tempo_ms AS tempoMs, r.em AS em
       FROM barco_recordes r JOIN users u ON u.id = r.user_id
       WHERE r.pista = ? AND (r.user_id = ? OR r.user_id IN (
         SELECT CASE WHEN menor_id = ? THEN maior_id ELSE menor_id END FROM friendships
         WHERE ? IN (menor_id, maior_id) AND situacao = 'aceita'))
       ORDER BY r.tempo_ms LIMIT 30`,
    )
    .all(pista, userId, userId, userId) as unknown as RecordeDoBarco[];
}

export function recordeDoBarco(userId: number, pista: string): { tempoMs: number; amostras: string } | null {
  const linha = db
    .prepare('SELECT tempo_ms AS tempoMs, amostras FROM barco_recordes WHERE user_id = ? AND pista = ?')
    .get(userId, pista) as { tempoMs: number; amostras: string } | undefined;
  return linha ?? null;
}

/** Guarda se for o melhor da pessoa nesta pista. Devolve o tempo que valia antes (null se não havia). */
export function guardarBarco(userId: number, pista: string, tempoMs: number, voltas: number[], amostras: string): { anterior: number | null; recorde: boolean } {
  const antes = recordeDoBarco(userId, pista);
  if (antes && antes.tempoMs <= tempoMs) return { anterior: antes.tempoMs, recorde: false };
  db.prepare(
    `INSERT INTO barco_recordes (user_id, pista, tempo_ms, voltas, amostras, em)
     VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(user_id, pista) DO UPDATE SET tempo_ms = excluded.tempo_ms, voltas = excluded.voltas,
       amostras = excluded.amostras, em = excluded.em`,
  ).run(userId, pista, tempoMs, JSON.stringify(voltas), amostras);
  return { anterior: antes?.tempoMs ?? null, recorde: true };
}

/** Os recordes da pessoa em todas as pistas, com o fantasma (para o "Levar seus dados"). */
export function barcosDe(userId: number) {
  const linhas = db
    .prepare('SELECT pista, tempo_ms AS tempoMs, voltas, amostras, em FROM barco_recordes WHERE user_id = ? ORDER BY pista')
    .all(userId) as { pista: string; tempoMs: number; voltas: string; amostras: string; em: string }[];
  return linhas.map((l) => ({ pista: l.pista, tempoMs: l.tempoMs, em: l.em, voltas: JSON.parse(l.voltas) as number[], fantasma: JSON.parse(l.amostras) as number[] }));
}

// ---------------------------------------------------------------------------------------------------
// A TORRE DO CELEIRO (05/11/2026): o melhor tempo de cada pessoa em cada torre, com o FANTASMA (as posições do coelho, 15
// por segundo, para os amigos subirem contra), como plataforma_recordes. Só o melhor; quem vê: a própria pessoa e os amigos
// aceitos (minijogo-torre.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS torre_recordes (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    torre      TEXT NOT NULL,
    tempo_ms   INTEGER NOT NULL,
    amostras   TEXT NOT NULL,
    em         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, torre)
  );
`);

export interface RecordeDaTorre {
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  avatarPronto: AvatarDoJogo;
  tempoMs: number;
  em: string;
}

/** O recorde da pessoa e o dos amigos aceitos dela, nesta torre, do mais rápido ao mais lento (sem o fantasma). */
export function recordesDaTorre(userId: number, torre: string): RecordeDaTorre[] {
  return db
    .prepare(
      `SELECT r.user_id AS userId, u.username AS username, u.nome_exibicao AS nomeDeExibicao, COALESCE(u.coelho, u.avatar_pronto) AS avatarPronto,
              r.tempo_ms AS tempoMs, r.em AS em
       FROM torre_recordes r JOIN users u ON u.id = r.user_id
       WHERE r.torre = ? AND (r.user_id = ? OR r.user_id IN (
         SELECT CASE WHEN menor_id = ? THEN maior_id ELSE menor_id END FROM friendships
         WHERE ? IN (menor_id, maior_id) AND situacao = 'aceita'))
       ORDER BY r.tempo_ms LIMIT 30`,
    )
    .all(torre, userId, userId, userId) as unknown as RecordeDaTorre[];
}

export function recordeDaTorre(userId: number, torre: string): { tempoMs: number; amostras: string } | null {
  const linha = db
    .prepare('SELECT tempo_ms AS tempoMs, amostras FROM torre_recordes WHERE user_id = ? AND torre = ?')
    .get(userId, torre) as { tempoMs: number; amostras: string } | undefined;
  return linha ?? null;
}

/** Guarda se for o melhor da pessoa nesta torre. Devolve o tempo que valia antes (null se não havia). */
export function guardarTorre(userId: number, torre: string, tempoMs: number, amostras: string): { anterior: number | null; recorde: boolean } {
  const antes = recordeDaTorre(userId, torre);
  if (antes && antes.tempoMs <= tempoMs) return { anterior: antes.tempoMs, recorde: false };
  db.prepare(
    `INSERT INTO torre_recordes (user_id, torre, tempo_ms, amostras, em)
     VALUES (?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(user_id, torre) DO UPDATE SET tempo_ms = excluded.tempo_ms, amostras = excluded.amostras, em = excluded.em`,
  ).run(userId, torre, tempoMs, amostras);
  return { anterior: antes?.tempoMs ?? null, recorde: true };
}

/** Os recordes da pessoa em todas as torres, com o fantasma (para o "Levar seus dados"). */
export function torresDe(userId: number) {
  const linhas = db
    .prepare('SELECT torre, tempo_ms AS tempoMs, amostras, em FROM torre_recordes WHERE user_id = ? ORDER BY torre')
    .all(userId) as { torre: string; tempoMs: number; amostras: string; em: string }[];
  return linhas.map((l) => ({ torre: l.torre, tempoMs: l.tempoMs, em: l.em, fantasma: JSON.parse(l.amostras) as number[] }));
}

// ---------------------------------------------------------------------------------------------------
// O PINBALL DA HORTA (16/11/2026): o recorde de cada pessoa (a melhor partida, os pontos que o servidor refez pelos comandos).
// Só o melhor: uma partida pior não substitui. Quem vê: a própria pessoa e os amigos aceitos (minijogo-pinball.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS pinball_recordes (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    pontos  INTEGER NOT NULL,
    em      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

export function recordeDoPinball(userId: number): number | null {
  return (db.prepare('SELECT pontos FROM pinball_recordes WHERE user_id = ?').get(userId) as { pontos: number } | undefined)?.pontos ?? null;
}

/** Guarda se for o melhor da pessoa. Devolve true se virou recorde. */
export function guardarRecordeDoPinball(userId: number, pontos: number): boolean {
  const atual = recordeDoPinball(userId);
  if (atual !== null && atual >= pontos) return false;
  db.prepare(
    `INSERT INTO pinball_recordes (user_id, pontos) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET pontos = excluded.pontos, em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(userId, pontos);
  return true;
}

/** O recorde da pessoa e o dos amigos aceitos dela, do maior ao menor. */
export function recordesDoPinball(userId: number): { userId: number; username: string; nomeDeExibicao: string | null; pontos: number }[] {
  return db
    .prepare(
      `SELECT r.user_id AS userId, u.username AS username, u.nome_exibicao AS nomeDeExibicao, r.pontos AS pontos
       FROM pinball_recordes r JOIN users u ON u.id = r.user_id
       WHERE r.user_id = ? OR r.user_id IN (
         SELECT CASE WHEN menor_id = ? THEN maior_id ELSE menor_id END FROM friendships
         WHERE ? IN (menor_id, maior_id) AND situacao = 'aceita')
       ORDER BY r.pontos DESC LIMIT 30`,
    )
    .all(userId, userId, userId) as unknown as { userId: number; username: string; nomeDeExibicao: string | null; pontos: number }[];
}

/** O recorde da pessoa, com a data (para o "Levar seus dados"). */
export function pinballDe(userId: number): { pontos: number; em: string } | null {
  return (db.prepare('SELECT pontos, em FROM pinball_recordes WHERE user_id = ?').get(userId) as { pontos: number; em: string } | undefined) ?? null;
}

// ---------------------------------------------------------------------------------------------------
// OS CARRINHOS DA TOCA (06/11/2026): o melhor tempo de cada pessoa na corrida contra o relógio, com as voltas e o FANTASMA,
// que aqui é o ACELERADOR de cada passo em trechos (o site refaz a corrida do amigo com carrinhos-sim.ts). Só o melhor: uma
// corrida pior não substitui. Quem vê: a própria pessoa e os amigos aceitos (minijogo-carrinhos.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS carrinhos_recordes (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pista      TEXT NOT NULL,
    tempo_ms   INTEGER NOT NULL,
    voltas     TEXT NOT NULL,
    entradas   TEXT NOT NULL,
    em         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, pista)
  );
`);

export interface RecordeDosCarrinhos {
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  avatarPronto: AvatarDoJogo;
  tempoMs: number;
  em: string;
}

/** O recorde da pessoa e o dos amigos aceitos dela, nesta pista, do mais rápido ao mais lento (sem o fantasma). */
export function recordesDosCarrinhos(userId: number, pista: string): RecordeDosCarrinhos[] {
  return db
    .prepare(
      `SELECT r.user_id AS userId, u.username AS username, u.nome_exibicao AS nomeDeExibicao, COALESCE(u.coelho, u.avatar_pronto) AS avatarPronto,
              r.tempo_ms AS tempoMs, r.em AS em
       FROM carrinhos_recordes r JOIN users u ON u.id = r.user_id
       WHERE r.pista = ? AND (r.user_id = ? OR r.user_id IN (
         SELECT CASE WHEN menor_id = ? THEN maior_id ELSE menor_id END FROM friendships
         WHERE ? IN (menor_id, maior_id) AND situacao = 'aceita'))
       ORDER BY r.tempo_ms LIMIT 30`,
    )
    .all(pista, userId, userId, userId) as unknown as RecordeDosCarrinhos[];
}

export function recordeDosCarrinhos(userId: number, pista: string): { tempoMs: number; entradas: string } | null {
  const linha = db
    .prepare('SELECT tempo_ms AS tempoMs, entradas FROM carrinhos_recordes WHERE user_id = ? AND pista = ?')
    .get(userId, pista) as { tempoMs: number; entradas: string } | undefined;
  return linha ?? null;
}

/** Guarda se for o melhor da pessoa nesta pista. Devolve o tempo que valia antes (null se não havia). */
export function guardarCarrinhos(userId: number, pista: string, tempoMs: number, voltas: number[], entradas: string): { anterior: number | null; recorde: boolean } {
  const antes = recordeDosCarrinhos(userId, pista);
  if (antes && antes.tempoMs <= tempoMs) return { anterior: antes.tempoMs, recorde: false };
  db.prepare(
    `INSERT INTO carrinhos_recordes (user_id, pista, tempo_ms, voltas, entradas, em)
     VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(user_id, pista) DO UPDATE SET tempo_ms = excluded.tempo_ms, voltas = excluded.voltas,
       entradas = excluded.entradas, em = excluded.em`,
  ).run(userId, pista, tempoMs, JSON.stringify(voltas), entradas);
  return { anterior: antes?.tempoMs ?? null, recorde: true };
}

/** Os recordes da pessoa, com o fantasma (para o "Levar seus dados"). */
export function carrinhosDe(userId: number) {
  const linhas = db
    .prepare('SELECT pista, tempo_ms AS tempoMs, voltas, entradas, em FROM carrinhos_recordes WHERE user_id = ? ORDER BY pista')
    .all(userId) as { pista: string; tempoMs: number; voltas: string; entradas: string; em: string }[];
  return linhas.map((l) => ({ pista: l.pista, tempoMs: l.tempoMs, em: l.em, voltas: JSON.parse(l.voltas) as number[], acelerador: JSON.parse(l.entradas) as number[] }));
}

// ---------------------------------------------------------------------------------------------------
// O PLANADOR DA TOCA (16/11/2026): os melhores pontos de cada pessoa em cada desafio de voo, com o FANTASMA, que são os
// COMANDOS de cada passo em trechos (o site refaz o voo do amigo com planador-sim.ts). Só o melhor: mais pontos, e no empate
// menos passos. Quem vê: a própria pessoa e os amigos aceitos (minijogo-planador.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS planador_recordes (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    desafio    TEXT NOT NULL,
    pontos     INTEGER NOT NULL,
    passos     INTEGER NOT NULL,
    entradas   TEXT NOT NULL,
    em         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, desafio)
  );
`);

export interface RecordeDoPlanador {
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  avatarPronto: AvatarDoJogo;
  desafio: string;
  pontos: number;
  passos: number;
}

/** Os recordes da pessoa e os dos amigos aceitos dela, em todos os desafios, dos mais pontos aos menos (sem o fantasma). */
export function recordesDoPlanador(userId: number): RecordeDoPlanador[] {
  return db
    .prepare(
      `SELECT r.user_id AS userId, u.username AS username, u.nome_exibicao AS nomeDeExibicao, COALESCE(u.coelho, u.avatar_pronto) AS avatarPronto,
              r.desafio AS desafio, r.pontos AS pontos, r.passos AS passos
       FROM planador_recordes r JOIN users u ON u.id = r.user_id
       WHERE r.user_id = ? OR r.user_id IN (
         SELECT CASE WHEN menor_id = ? THEN maior_id ELSE menor_id END FROM friendships
         WHERE ? IN (menor_id, maior_id) AND situacao = 'aceita')
       ORDER BY r.desafio, r.pontos DESC, r.passos LIMIT 120`,
    )
    .all(userId, userId, userId) as unknown as RecordeDoPlanador[];
}

export function recordeDoPlanador(userId: number, desafio: string): { pontos: number; passos: number; entradas: string } | null {
  const linha = db
    .prepare('SELECT pontos, passos, entradas FROM planador_recordes WHERE user_id = ? AND desafio = ?')
    .get(userId, desafio) as { pontos: number; passos: number; entradas: string } | undefined;
  return linha ?? null;
}

/** Guarda se for o melhor da pessoa neste desafio. Devolve os pontos que valiam antes (null se não havia). */
export function guardarPlanador(userId: number, desafio: string, pontos: number, passos: number, entradas: string): { anterior: number | null; recorde: boolean } {
  const antes = recordeDoPlanador(userId, desafio);
  if (antes && (antes.pontos > pontos || (antes.pontos === pontos && antes.passos <= passos))) return { anterior: antes.pontos, recorde: false };
  db.prepare(
    `INSERT INTO planador_recordes (user_id, desafio, pontos, passos, entradas, em)
     VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(user_id, desafio) DO UPDATE SET pontos = excluded.pontos, passos = excluded.passos,
       entradas = excluded.entradas, em = excluded.em`,
  ).run(userId, desafio, pontos, passos, entradas);
  return { anterior: antes?.pontos ?? null, recorde: true };
}

/** Os recordes da pessoa, com o fantasma (para o "Levar seus dados"). */
export function planadorDe(userId: number) {
  const linhas = db
    .prepare('SELECT desafio, pontos, passos, entradas, em FROM planador_recordes WHERE user_id = ? ORDER BY desafio')
    .all(userId) as { desafio: string; pontos: number; passos: number; entradas: string; em: string }[];
  return linhas.map((l) => ({ desafio: l.desafio, pontos: l.pontos, passos: l.passos, em: l.em, comandos: JSON.parse(l.entradas) as number[] }));
}

// ---------------------------------------------------------------------------------------------------
// A GINCANA DA TOCA (06/11/2026): o melhor tempo de cada pessoa em cada percurso, contra o relógio, com as quedas e o
// FANTASMA, que aqui são os COMANDOS de cada passo em trechos (o site refaz o percurso do amigo com gincana-sim.ts). Só o
// melhor: um tempo pior não substitui. Quem vê: a própria pessoa e os amigos aceitos (minijogo-gincana.ts).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS gincana_recordes (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    percurso   TEXT NOT NULL,
    tempo_ms   INTEGER NOT NULL,
    quedas     INTEGER NOT NULL,
    entradas   TEXT NOT NULL,
    em         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, percurso)
  );
`);

export interface RecordeDaGincana {
  userId: number;
  username: string;
  nomeDeExibicao: string | null;
  avatarPronto: AvatarDoJogo;
  percurso: string;
  tempoMs: number;
  em: string;
}

/** Os recordes da pessoa e os dos amigos aceitos dela, em todos os percursos, do mais rápido ao mais lento (sem o fantasma). */
export function recordesDaGincana(userId: number): RecordeDaGincana[] {
  return db
    .prepare(
      `SELECT r.user_id AS userId, u.username AS username, u.nome_exibicao AS nomeDeExibicao, COALESCE(u.coelho, u.avatar_pronto) AS avatarPronto,
              r.percurso AS percurso, r.tempo_ms AS tempoMs, r.em AS em
       FROM gincana_recordes r JOIN users u ON u.id = r.user_id
       WHERE r.user_id = ? OR r.user_id IN (
         SELECT CASE WHEN menor_id = ? THEN maior_id ELSE menor_id END FROM friendships
         WHERE ? IN (menor_id, maior_id) AND situacao = 'aceita')
       ORDER BY r.percurso, r.tempo_ms LIMIT 120`,
    )
    .all(userId, userId, userId) as unknown as RecordeDaGincana[];
}

export function recordeDaGincana(userId: number, percurso: string): { tempoMs: number; entradas: string } | null {
  const linha = db
    .prepare('SELECT tempo_ms AS tempoMs, entradas FROM gincana_recordes WHERE user_id = ? AND percurso = ?')
    .get(userId, percurso) as { tempoMs: number; entradas: string } | undefined;
  return linha ?? null;
}

/** Guarda se for o melhor da pessoa neste percurso. Devolve o tempo que valia antes (null se não havia). */
export function guardarGincana(userId: number, percurso: string, tempoMs: number, quedas: number, entradas: string): { anterior: number | null; recorde: boolean } {
  const antes = recordeDaGincana(userId, percurso);
  if (antes && antes.tempoMs <= tempoMs) return { anterior: antes.tempoMs, recorde: false };
  db.prepare(
    `INSERT INTO gincana_recordes (user_id, percurso, tempo_ms, quedas, entradas, em)
     VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(user_id, percurso) DO UPDATE SET tempo_ms = excluded.tempo_ms, quedas = excluded.quedas,
       entradas = excluded.entradas, em = excluded.em`,
  ).run(userId, percurso, tempoMs, quedas, entradas);
  return { anterior: antes?.tempoMs ?? null, recorde: true };
}

/** Os recordes da pessoa, com o fantasma (para o "Levar seus dados"). */
export function gincanaDe(userId: number) {
  const linhas = db
    .prepare('SELECT percurso, tempo_ms AS tempoMs, quedas, entradas, em FROM gincana_recordes WHERE user_id = ? ORDER BY percurso')
    .all(userId) as { percurso: string; tempoMs: number; quedas: number; entradas: string; em: string }[];
  return linhas.map((l) => ({ percurso: l.percurso, tempoMs: l.tempoMs, quedas: l.quedas, em: l.em, comandos: JSON.parse(l.entradas) as number[] }));
}

// ---------------------------------------------------------------------------------------------------------------------
// O BOLÃO DA COMUNIDADE (pedido dele, 14/11/2026, refeito em 15/11 no formato que ele queria; ver bolao-routes.ts): uma
// PERGUNTA com foto ("quando o fulano chega?"), e cada um dá UM palpite de dia e hora. Quem chegar mais perto da resposta
// ganha. SÓ PONTOS: o Syden não anota nem move dinheiro. Os palpites dos outros só aparecem depois que fecham.
// Quem exclui a conta leva os palpites junto (ON DELETE CASCADE); o bolão de quem saiu fica para a turma.
// ---------------------------------------------------------------------------------------------------------------------
// A primeira forma (jogos com placar, 14/11/2026) viveu algumas horas no ar: as tabelas dela saem, se ainda existirem.
if ((db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'bolao_jogos'").get() as { n: number }).n) {
  db.exec('DROP TABLE IF EXISTS bolao_palpites; DROP TABLE bolao_jogos; DROP TABLE IF EXISTS boloes;');
}
db.exec(`
  CREATE TABLE IF NOT EXISTS boloes (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    pergunta     TEXT NOT NULL,
    sha          TEXT,
    mime         TEXT,
    chave        TEXT NOT NULL,
    fecha_em     TEXT,
    fechado      INTEGER NOT NULL DEFAULT 0,
    resposta     TEXT,
    criado_por   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    criado_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS boloes_da_comunidade ON boloes(community_id);
  CREATE TABLE IF NOT EXISTS bolao_palpites (
    bolao_id INTEGER NOT NULL REFERENCES boloes(id) ON DELETE CASCADE,
    user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    quando   TEXT NOT NULL,
    em       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (bolao_id, user_id)
  );
`);

export interface Bolao {
  id: number;
  pergunta: string;
  /** A chave do endereço da foto (GET /api/boloes/:id/foto/:chave), ou null sem foto. */
  foto: string | null;
  /** ISO: até quando se palpita, ou null (até quem cuida fechar). */
  fechaEm: string | null;
  fechado: boolean;
  /** ISO: a resposta certa, quando quem cuida a lançou. */
  resposta: string | null;
  criadoPor: number | null;
  criadoEm: string;
  palpites: number;
}
export interface PalpiteDoBolao {
  userId: number;
  nome: string;
  quando: string;
  em: string;
}

const COLUNAS_DO_BOLAO = `b.id, b.pergunta, CASE WHEN b.sha IS NULL THEN NULL ELSE b.chave END AS foto, b.fecha_em AS fechaEm,
  b.fechado, b.resposta, b.criado_por AS criadoPor, b.criado_em AS criadoEm,
  (SELECT COUNT(*) FROM bolao_palpites p WHERE p.bolao_id = b.id) AS palpites`;
const comoBolao = (linha: Record<string, unknown>) => ({ ...linha, fechado: !!linha.fechado }) as unknown as Bolao;

export function boloesDaComunidade(communityId: number): Bolao[] {
  return (db.prepare(`SELECT ${COLUNAS_DO_BOLAO} FROM boloes b WHERE b.community_id = ? ORDER BY b.id DESC`).all(communityId) as Record<string, unknown>[]).map(comoBolao);
}

export function bolaoDaComunidade(communityId: number, bolaoId: number): Bolao | undefined {
  const linha = db.prepare(`SELECT ${COLUNAS_DO_BOLAO} FROM boloes b WHERE b.community_id = ? AND b.id = ?`).get(communityId, bolaoId) as Record<string, unknown> | undefined;
  return linha && comoBolao(linha);
}

export function criarBolao(communityId: number, userId: number, pergunta: string, fechaEm: string | null, foto: { sha: string; mime: string } | null): Bolao {
  const chave = randomBytes(12).toString('hex');
  const { lastInsertRowid } = db
    .prepare('INSERT INTO boloes (community_id, pergunta, sha, mime, chave, fecha_em, criado_por) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(communityId, pergunta, foto?.sha ?? null, foto?.mime ?? null, chave, fechaEm, userId);
  return bolaoDaComunidade(communityId, Number(lastInsertRowid))!;
}

export function apagarBolao(communityId: number, bolaoId: number): boolean {
  return db.prepare('DELETE FROM boloes WHERE id = ? AND community_id = ?').run(bolaoId, communityId).changes > 0;
}

/** Fecha os palpites na mão (quem cuida), ou os reabre. */
export function fecharBolao(bolaoId: number, fechado: boolean) {
  db.prepare('UPDATE boloes SET fechado = ? WHERE id = ?').run(fechado ? 1 : 0, bolaoId);
}

/** A resposta certa (ISO), ou null para voltar a "sem resposta" (corrigir uma digitada errado). */
export function responderBolao(bolaoId: number, resposta: string | null) {
  db.prepare('UPDATE boloes SET resposta = ? WHERE id = ?').run(resposta, bolaoId);
}

/** A foto do bolão pela chave do endereço (que só quem é da comunidade recebe). */
export function fotoDoBolao(bolaoId: number, chave: string): { sha: string; mime: string } | undefined {
  return db.prepare('SELECT sha, mime FROM boloes WHERE id = ? AND chave = ? AND sha IS NOT NULL').get(bolaoId, chave) as
    | { sha: string; mime: string }
    | undefined;
}

export function palpitar(bolaoId: number, userId: number, quando: string) {
  db.prepare(
    `INSERT INTO bolao_palpites (bolao_id, user_id, quando) VALUES (?, ?, ?)
     ON CONFLICT(bolao_id, user_id) DO UPDATE SET quando = excluded.quando, em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(bolaoId, userId, quando);
}

/** Os palpites de um bolão, só de quem ainda é membro da comunidade (com o nome que tem nela). */
export function palpitesDoBolao(communityId: number, bolaoId: number): PalpiteDoBolao[] {
  return db
    .prepare(
      `SELECT p.user_id AS userId, COALESCE(m.apelido, u.nome_exibicao, u.username) AS nome, p.quando, p.em
       FROM bolao_palpites p
       JOIN users u ON u.id = p.user_id
       JOIN community_members m ON m.community_id = ? AND m.user_id = p.user_id
       WHERE p.bolao_id = ? ORDER BY p.quando`,
    )
    .all(communityId, bolaoId) as unknown as PalpiteDoBolao[];
}

/** Para o "Levar seus dados": os palpites da pessoa, com a pergunta. */
export function palpitesDe(userId: number) {
  return db
    .prepare(
      `SELECT b.community_id AS communityId, b.pergunta, p.quando, p.em
       FROM bolao_palpites p JOIN boloes b ON b.id = p.bolao_id
       WHERE p.user_id = ? ORDER BY p.em`,
    )
    .all(userId) as { communityId: number; pergunta: string; quando: string; em: string }[];
}

// ---------------------------------------------------------------------------------------------------
// BICHOS DA TOCA (16/11/2026): a aventura de cada pessoa — onde ela está no campo, a equipe (a espécie, o nível, a experiência
// e a vida de cada bicho), os que foram morar na toca, a cesta e quantas vezes venceu o desafio. É da pessoa (minijogo-bichos.ts):
// só ela a vê; na luta da sala, o outro lado vê os bichos e a vida deles. Um JSON só, escrito só pelo servidor.
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS bichos_aventuras (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    dados   TEXT NOT NULL,
    em      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
`);

export function aventuraDosBichos(userId: number): unknown | null {
  const l = db.prepare('SELECT dados FROM bichos_aventuras WHERE user_id = ?').get(userId) as { dados: string } | undefined;
  if (!l) return null;
  try {
    return JSON.parse(l.dados);
  } catch {
    return null;
  }
}

export function guardarAventuraDosBichos(userId: number, dados: unknown) {
  db.prepare(
    `INSERT INTO bichos_aventuras (user_id, dados) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET dados = excluded.dados, em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(userId, JSON.stringify(dados));
}

// ---------------------------------------------------------------------------------------------------
// OS RECORDES DO SOLO, NUMA TABELA SÓ (19/11/2026, a auditoria dos mini-games: Blocos, Cozinha, os dois Minigolfes, o
// Tamanho, o Futebol, o Sudoku, os quizzes, a Briga, o Comando, a Masmorra, o Chefe e outros não guardavam recorde). Jogo
// novo NÃO precisa de tabela própria: `jogo` é o id do mini-game e `variante` o modo, a fase ou a categoria ('' quando não
// há). `valor` é o número que se compara, e `menorMelhor` diz o sentido (tempo e custo: menor; pontos: maior). `extra` é
// um JSON curto para a tela (o detalhe da partida), nunca um fantasma grande: fantasma continua nas tabelas dos jogos.
// Só o melhor fica. É da pessoa, e só ela o vê (os jogos com fantasma dos amigos têm as tabelas deles).
// ---------------------------------------------------------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS solo_recordes (
    user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    jogo     TEXT NOT NULL,
    variante TEXT NOT NULL DEFAULT '',
    valor    REAL NOT NULL,
    extra    TEXT,
    em       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, jogo, variante)
  );
`);

export interface RecordeDoSolo {
  jogo: string;
  variante: string;
  valor: number;
  extra: unknown;
  em: string;
}

/** O recorde da pessoa neste jogo e variante, ou null. */
export function recordeDoSolo(userId: number, jogo: string, variante = ''): RecordeDoSolo | null {
  const r = db
    .prepare('SELECT jogo, variante, valor, extra, em FROM solo_recordes WHERE user_id = ? AND jogo = ? AND variante = ?')
    .get(userId, jogo, variante) as { jogo: string; variante: string; valor: number; extra: string | null; em: string } | undefined;
  return r ? { ...r, extra: r.extra ? JSON.parse(r.extra) : null } : null;
}

/** Todos os recordes da pessoa num jogo (todas as variantes). */
export function recordesDoSolo(userId: number, jogo: string): RecordeDoSolo[] {
  const rs = db
    .prepare('SELECT jogo, variante, valor, extra, em FROM solo_recordes WHERE user_id = ? AND jogo = ? ORDER BY variante')
    .all(userId, jogo) as { jogo: string; variante: string; valor: number; extra: string | null; em: string }[];
  return rs.map((r) => ({ ...r, extra: r.extra ? JSON.parse(r.extra) : null }));
}

/**
 * Guarda se for o melhor da pessoa. Devolve o recorde de antes (para a tela comparar) e se virou recorde.
 * `menorMelhor`: true para tempo e custo, false para pontos.
 */
export function guardarRecordeDoSolo(
  userId: number,
  jogo: string,
  variante: string,
  valor: number,
  menorMelhor: boolean,
  extra?: unknown,
): { antes: number | null; novo: boolean } {
  if (!Number.isFinite(valor)) return { antes: null, novo: false };
  const atual = recordeDoSolo(userId, jogo, variante);
  const antes = atual?.valor ?? null;
  if (antes !== null && (menorMelhor ? antes <= valor : antes >= valor)) return { antes, novo: false };
  const texto = extra === undefined ? null : JSON.stringify(extra);
  if (texto && texto.length > 4000) throw new Error('extra grande demais para o recorde');
  db.prepare(
    `INSERT INTO solo_recordes (user_id, jogo, variante, valor, extra) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, jogo, variante) DO UPDATE SET valor = excluded.valor, extra = excluded.extra,
       em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(userId, jogo, variante, valor, texto);
  return { antes, novo: true };
}

/** Para o "Levar seus dados": todos os recordes da tabela comum. */
export function recordesDoSoloDe(userId: number): RecordeDoSolo[] {
  const rs = db
    .prepare('SELECT jogo, variante, valor, extra, em FROM solo_recordes WHERE user_id = ? ORDER BY jogo, variante')
    .all(userId) as { jogo: string; variante: string; valor: number; extra: string | null; em: string }[];
  return rs.map((r) => ({ ...r, extra: r.extra ? JSON.parse(r.extra) : null }));
}

// ---------- As insígnias do fliperama (19/11/2026) ----------

/**
 * Quantos mini-games DIFERENTES esta pessoa jogou com gente: partidas na sala (com comunidade) que começaram com 2 ou mais
 * pessoas de verdade, ela entre elas. É a mesma regra das conquistas da turma: o Solo não é registrado como partida da sala
 * (as corridas e o Pulo do contra o relógio entram com comunidade 0 e uma pessoa), e os robôs nunca entram em
 * minijogo_jogadores (ids negativos, só no Solo). A Arena dos Bichos conta como os Bichos: é o mesmo jogo na estante.
 * Não há dado novo: as partidas e quem estava nelas já eram guardadas para o painel de uso e as conquistas.
 */
export function jogosDiferentesComGente(userId: number): number {
  const linha = db
    .prepare(
      `SELECT COUNT(DISTINCT CASE WHEN p.jogo = 'arena' THEN 'bichos' ELSE p.jogo END) AS n
         FROM minijogo_jogadores j JOIN minijogo_partidas p ON p.id = j.partida_id
        WHERE j.user_id = ? AND p.community_id <> 0 AND p.jogadores >= 2
          AND (SELECT COUNT(*) FROM minijogo_jogadores o WHERE o.partida_id = p.id AND o.user_id > 0) >= 2`,
    )
    .get(userId) as { n: number };
  return linha.n;
}

/** Com que nome cada recorde ou partida aparece na estante, quando não é o próprio id do jogo. */
const NA_ESTANTE: Record<string, string> = {
  arena: 'bichos', 'bichos-arena': 'bichos', 'festa-relampago': 'festa', 'cozinha-paciencia': 'cozinha', 'pulo-cenouras': 'plataforma', 'pulo-dourada': 'plataforma', golfe: 'golfe3d',
};
/**
 * OS MINI-GAMES QUE A PESSOA MAIS JOGA (25/12/2026, para o computador do quarto): um peso por jogo, das partidas em que ela
 * estava e dos recordes dela, valendo metade a cada 21 dias. Só lê o que já era guardado; o Solo sem recorde não passa por
 * aqui, e quem o conta é o aparelho dela (web/src/jogosMaisJogados.ts).
 */
export function maisJogadosDe(userId: number, agora = Date.now()): Record<string, number> {
  const recordes = [
    ['corrida', 'corrida_recordes'], ['plataforma', 'plataforma_recordes'], ['caca', 'caca_recordes'], ['skate', 'skate_recordes_1min'],
    ['transito', 'transito_recordes'], ['ringue', 'ringue_recordes'], ['ponte', 'ponte_recordes'], ['nave', 'nave_recordes'],
    ['estelar', 'estelar_recordes'], ['jato', 'jato_recordes'], ['barco', 'barco_recordes'], ['torre', 'torre_recordes'], ['pinball', 'pinball_recordes'],
  ].map(([jogo, tabela]) => `UNION ALL SELECT '${jogo}', em FROM ${tabela} WHERE user_id = @eu`);
  const linhas = db
    .prepare(
      `SELECT p.jogo AS jogo, p.comecou_em AS em FROM minijogo_jogadores j JOIN minijogo_partidas p ON p.id = j.partida_id WHERE j.user_id = @eu
       UNION ALL SELECT jogo, em FROM solo_recordes WHERE user_id = @eu ${recordes.join(' ')}`,
    )
    .all({ eu: userId }) as { jogo: string; em: string }[];
  const pesos: Record<string, number> = {};
  for (const l of linhas) {
    const jogo = NA_ESTANTE[l.jogo] ?? l.jogo;
    const idade = Math.max(0, agora - Date.parse(l.em));
    pesos[jogo] = (pesos[jogo] ?? 0) + 0.5 ** ((Number.isFinite(idade) ? idade : 0) / (21 * 86_400_000));
  }
  return pesos;
}

/** Quem estava numa partida da sala (para entregar as insígnias do fliperama no fim dela). */
export function jogadoresDaPartida(partidaId: number): number[] {
  return (db.prepare('SELECT user_id AS id FROM minijogo_jogadores WHERE partida_id = ? AND user_id > 0').all(partidaId) as { id: number }[]).map(
    (l) => l.id,
  );
}

// ---------- Banidos da comunidade e mensagens fixadas (23/11/2026; ver banidos-routes.ts e fixadas-routes.ts) ----------

db.exec(`
  -- Quem foi banido de uma comunidade: não volta por convite nenhum até ser desbanido. Some com a conta da pessoa.
  CREATE TABLE IF NOT EXISTS banidos_da_comunidade (
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- Quem baniu. Some com a conta dessa pessoa, mas o banimento fica.
    banido_por   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    banido_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (community_id, user_id)
  );
  -- As mensagens fixadas de cada canal. Apagar a mensagem (ou o canal) a tira daqui.
  CREATE TABLE IF NOT EXISTS fixadas (
    message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
    channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    fixada_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
    fixada_em  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS fixadas_do_canal ON fixadas(channel_id);
`);

export function banirDaComunidade(communityId: number, userId: number, porId: number) {
  db.prepare('INSERT OR IGNORE INTO banidos_da_comunidade (community_id, user_id, banido_por) VALUES (?, ?, ?)').run(communityId, userId, porId);
}

export function desbanirDaComunidade(communityId: number, userId: number): boolean {
  return Number(db.prepare('DELETE FROM banidos_da_comunidade WHERE community_id = ? AND user_id = ?').run(communityId, userId).changes) > 0;
}

export function estaBanido(communityId: number, userId: number): boolean {
  return db.prepare('SELECT 1 FROM banidos_da_comunidade WHERE community_id = ? AND user_id = ?').get(communityId, userId) !== undefined;
}

export function banidosDaComunidade(communityId: number) {
  return db
    .prepare(
      `SELECT b.user_id AS id, u.username, u.nome_exibicao AS nomeDeExibicao, p.username AS por, b.banido_em AS em
       FROM banidos_da_comunidade b JOIN users u ON u.id = b.user_id LEFT JOIN users p ON p.id = b.banido_por
       WHERE b.community_id = ? ORDER BY b.banido_em DESC`,
    )
    .all(communityId) as unknown as { id: number; username: string; nomeDeExibicao: string | null; por: string | null; em: string }[];
}

export function fixarMensagem(messageId: number, channelId: number, porId: number) {
  db.prepare('INSERT OR IGNORE INTO fixadas (message_id, channel_id, fixada_por) VALUES (?, ?, ?)').run(messageId, channelId, porId);
}

export function desafixarMensagem(messageId: number) {
  db.prepare('DELETE FROM fixadas WHERE message_id = ?').run(messageId);
}

export function estaFixada(messageId: number): boolean {
  return db.prepare('SELECT 1 FROM fixadas WHERE message_id = ?').get(messageId) !== undefined;
}

export function quantasFixadas(channelId: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM fixadas WHERE channel_id = ?').get(channelId) as { n: number }).n;
}

/** As fixadas do canal, da fixada mais recente para a mais antiga, do jeito que `viewerId` pode vê-las. */
export function mensagensFixadas(channelId: number, viewerId: number): Message[] {
  const rows = db
    .prepare(`${messageSelect} JOIN fixadas f ON f.message_id = m.id WHERE f.channel_id = ? AND ${visivelParaQuemLe} ORDER BY f.fixada_em DESC`)
    .all(channelId, viewerId) as unknown as MessageRow[];
  return hydrate(rows.map(toMessage), viewerId);
}

// ---------------------------------------------------------------------------------------------------
// O CANAL DE AVISOS E O EDITAR MENSAGEM (23/11/2026, pedidos dele, do mapa das permissões do Discord).
//
// AVISOS: no canal marcado, só quem administra escreve no canal; a turma lê, reage e conversa nos TÓPICOS das
// mensagens (é onde a dúvida sobre um aviso fica perto dele). A trava mora em automod.ts (`soQuemAdministra`).
//
// EDITAR: só quem escreveu edita, e só o texto. `editada_em` é o que faz o "(editada)" aparecer: a tela não esconde
// que a mensagem mudou depois de lida. AS VERSÕES ANTERIORES SÃO GUARDADAS (decisão dele, 23/11/2026: "ao editar, guarde o
// histórico"), em `mensagem_versoes`, e quem vê a mensagem vê o histórico dela clicando no "(editada)": editar não vira
// jeito de mudar o que já foi respondido sem ninguém saber. Elas vivem o tempo da mensagem (apagar a mensagem as apaga) e
// vão no "Levar seus dados" de quem escreveu e na caixa-preta de quem exclui a conta.
// ---------------------------------------------------------------------------------------------------

addColumnIfMissing('channels', 'avisos', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('messages', 'editada_em', 'TEXT');

export function definirAvisos(channelId: number, ligado: boolean): Channel | undefined {
  db.prepare('UPDATE channels SET avisos = ? WHERE id = ?').run(ligado ? 1 : 0, channelId);
  return findChannel(channelId);
}

db.exec(`
  -- Cada versão que a mensagem TEVE antes de uma edição: o texto e de quando a quando ele valeu (desde a hora em que a
  -- mensagem foi escrita, ou a da edição anterior). A versão de agora mora em messages.
  CREATE TABLE IF NOT EXISTS mensagem_versoes (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    conteudo   TEXT NOT NULL,
    desde      TEXT NOT NULL,
    ate        TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_mensagem_versoes ON mensagem_versoes(message_id, id);
`);

/** Guarda a versão de agora no histórico, troca o texto e marca a hora da edição. Devolve a hora, para as telas abertas. */
export function editarMensagem(id: number, conteudo: string): string {
  const agora = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO mensagem_versoes (message_id, conteudo, desde, ate)
       SELECT id, content, COALESCE(editada_em, created_at), ? FROM messages WHERE id = ?`,
    ).run(agora, id);
    db.prepare('UPDATE messages SET content = ?, editada_em = ? WHERE id = ?').run(conteudo, agora, id);
    db.exec('COMMIT');
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
  return agora;
}

export interface VersaoDaMensagem {
  conteudo: string;
  desde: string;
  ate: string;
}

/**
 * O histórico da mensagem, da versão mais antiga à de antes da atual, para quem a vê. Quem apagou a conversa privada do
 * próprio lado (`apagada_em`) não vê mais a mensagem, nem o histórico dela: devolve undefined.
 */
export function versoesDaMensagem(id: number, viewerId: number): VersaoDaMensagem[] | undefined {
  const visivel = db.prepare(`SELECT 1 FROM messages m WHERE m.id = ? AND ${visivelParaQuemLe}`).get(id, viewerId);
  if (!visivel) return undefined;
  return db
    .prepare('SELECT conteudo, desde, ate FROM mensagem_versoes WHERE message_id = ? ORDER BY id')
    .all(id) as unknown as VersaoDaMensagem[];
}

/** As versões anteriores de tudo o que a pessoa escreveu (o "Levar seus dados" e a caixa-preta). */
export function versoesDaPessoa(userId: number) {
  return db
    .prepare(
      `SELECT v.message_id AS mensagem, v.conteudo AS texto, v.desde, v.ate
         FROM mensagem_versoes v JOIN messages m ON m.id = v.message_id
        WHERE m.user_id = ? ORDER BY v.id`,
    )
    .all(userId) as Record<string, unknown>[];
}

export type AvisoDoQuarto = Message & { communityId: number; comunidade: string; canal: string };

/**
 * A CORTIÇA DO QUARTO (23/11/2026, decisão dele: "um item no quarto associado aos avisos"): os últimos avisos de todas as
 * comunidades da pessoa, dos canais marcados como de avisos (só as mensagens do canal, não as dos tópicos), do mais novo
 * para o mais velho.
 */
export function avisosDaPessoa(userId: number, limite = 20): AvisoDoQuarto[] {
  const rows = db
    .prepare(
      `${messageSelect}
         JOIN channels c ON c.id = m.channel_id AND c.avisos = 1 AND c.deleted_at IS NULL AND c.type = 'text'
         JOIN community_members cm ON cm.community_id = c.community_id AND cm.user_id = ?
         JOIN communities co ON co.id = c.community_id
        WHERE m.thread_id IS NULL
        ORDER BY m.id DESC LIMIT ?`,
    )
    .all(userId, limite) as unknown as MessageRow[];
  const extras = new Map(
    (rows.length
      ? (db
          .prepare(
            `SELECT m.id, c.community_id AS communityId, co.name AS comunidade, c.name AS canal
               FROM messages m JOIN channels c ON c.id = m.channel_id JOIN communities co ON co.id = c.community_id
              WHERE m.id IN (${idList(rows.map((r) => r.id))})`,
          )
          .all() as { id: number; communityId: number; comunidade: string; canal: string }[])
      : []
    ).map((e) => [e.id, e]),
  );
  return hydrate(rows.map(toMessage), userId).map((m) => {
    const e = extras.get(m.id)!;
    return { ...m, communityId: e.communityId, comunidade: e.comunidade, canal: e.canal };
  });
}

/** O que a edição precisa saber: se tem anexo (aí o texto pode ficar vazio), enquete ou figurinha (não se editam). */
export function oQueAMensagemTem(id: number) {
  return db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM attachments a WHERE a.message_id = m.id) AS anexos,
              (SELECT COUNT(*) FROM attachments a WHERE a.message_id = m.id AND (a.figurinha = 1 OR a.audio_ms IS NOT NULL)) AS figurinhas,
              (SELECT COUNT(*) FROM polls p WHERE p.message_id = m.id) AS enquetes,
              (SELECT COUNT(*) FROM rolagens r WHERE r.message_id = m.id) AS dados
       FROM messages m WHERE m.id = ?`,
    )
    .get(id) as { anexos: number; figurinhas: number; enquetes: number; dados: number } | undefined;
}

// ---------- Convites com prazo e limite de usos ----------

db.exec(`
  -- Os convites a mais de uma comunidade (convites-routes.ts). O código de sempre continua em communities.invite_code;
  -- estes são os que um membro cria com prazo e número de usos, como no Discord. Somem com a comunidade e com a conta
  -- de quem criou.
  CREATE TABLE IF NOT EXISTS convites (
    code         TEXT PRIMARY KEY COLLATE NOCASE,
    community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    criado_por   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- NULL é "nunca expira"; senão, a hora em ISO, comparável com strftime.
    expira_em    TEXT,
    -- NULL é "sem limite".
    usos_max     INTEGER,
    usos         INTEGER NOT NULL DEFAULT 0,
    criado_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX IF NOT EXISTS convites_da_comunidade ON convites (community_id);
`);

const AGORA_ISO = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;

export type Convite = {
  code: string;
  communityId: number;
  criadoPor: number;
  expiraEm: string | null;
  usosMax: number | null;
  usos: number;
  criadoEm: string;
};

const colunasDoConvite =
  'code, community_id AS communityId, criado_por AS criadoPor, expira_em AS expiraEm, usos_max AS usosMax, usos, criado_em AS criadoEm';

/** Código que ninguém adivinha: 10 letras do mesmo alfabeto do convite de sempre, sorteadas pelo crypto. */
function codigoSorteado(): string {
  const alfabeto = 'abcdefghjkmnpqrstuvwxyz23456789';
  let codigo = '';
  while (codigo.length < 10) {
    for (const byte of randomBytes(16)) {
      // 248 = 31 × 8: acima disso o resto puxaria para as primeiras letras.
      if (byte < 248 && codigo.length < 10) codigo += alfabeto[byte % alfabeto.length];
    }
  }
  return codigo;
}

/**
 * Os convites que já não servem (vencidos ou gastos) saem quando alguém olha a lista: não há relógio para isso. Ficam uma
 * semana antes de sair, para quem abrir o link nesse tempo ler "expirou" ou "já foi usado", e não "inválido".
 */
export function limparConvitesVencidos() {
  db.prepare(
    `DELETE FROM convites WHERE (expira_em IS NOT NULL AND expira_em <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days'))
       OR (usos_max IS NOT NULL AND usos >= usos_max AND criado_em <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days'))`,
  ).run();
}

export function criarConvite(communityId: number, criadoPor: number, validadeMs: number | null, usosMax: number | null): Convite {
  let code = codigoSorteado();
  // O código não pode bater com o de sempre de nenhuma comunidade, nem com outro convite.
  while (findCommunityByInvite(code) || db.prepare('SELECT 1 FROM convites WHERE code = ?').get(code)) code = codigoSorteado();
  const expiraEm = validadeMs === null ? null : new Date(Date.now() + validadeMs).toISOString();
  db.prepare('INSERT INTO convites (code, community_id, criado_por, expira_em, usos_max) VALUES (?, ?, ?, ?, ?)').run(
    code,
    communityId,
    criadoPor,
    expiraEm,
    usosMax,
  );
  return db.prepare(`SELECT ${colunasDoConvite} FROM convites WHERE code = ?`).get(code) as unknown as Convite;
}

export function acharConvite(code: string): Convite | undefined {
  return db.prepare(`SELECT ${colunasDoConvite} FROM convites WHERE code = ?`).get(code.trim()) as Convite | undefined;
}

/**
 * O que um código abre: a comunidade pelo código de sempre, ou por um convite a mais que ainda vale. O convite vencido ou
 * gasto devolve o MOTIVO (a frase da tela diz qual), e só sai da tabela na limpeza, para a pessoa saber o que houve.
 */
export function comunidadeDoConvite(
  code: string,
): { community: Community; convite?: Convite } | { motivo: 'expirou' | 'esgotou' | 'pausa' } | undefined {
  const codigo = code.trim();
  if (!codigo) return undefined;
  const daComunidade = findCommunityByInvite(codigo);
  if (daComunidade) return pausaDosConvites(daComunidade.id).ate ? { motivo: 'pausa' } : { community: daComunidade };
  const convite = acharConvite(codigo);
  if (!convite) return undefined;
  if (convite.expiraEm !== null && Date.parse(convite.expiraEm) <= Date.now()) return { motivo: 'expirou' };
  if (convite.usosMax !== null && convite.usos >= convite.usosMax) return { motivo: 'esgotou' };
  const community = findCommunity(convite.communityId);
  if (community && pausaDosConvites(community.id).ate) return { motivo: 'pausa' };
  return community ? { community, convite } : undefined;
}

/** Conta um uso: só depois de a pessoa entrar de verdade. */
export function usarConvite(code: string) {
  db.prepare('UPDATE convites SET usos = usos + 1 WHERE code = ?').run(code);
}

/** Os convites que ainda valem, com o nome de quem criou, do mais novo para o mais antigo. */
export function convitesDaComunidade(communityId: number) {
  limparConvitesVencidos();
  return db
    .prepare(
      `SELECT c.code, c.criado_por AS criadoPor, u.username AS criadoPorNome, u.nome_exibicao AS criadoPorExibicao,
              c.expira_em AS expiraEm, c.usos_max AS usosMax, c.usos, c.criado_em AS criadoEm
       FROM convites c JOIN users u ON u.id = c.criado_por
       WHERE c.community_id = ? AND (c.expira_em IS NULL OR c.expira_em > ${AGORA_ISO}) AND (c.usos_max IS NULL OR c.usos < c.usos_max)
       ORDER BY c.criado_em DESC`,
    )
    .all(communityId) as unknown as {
    code: string;
    criadoPor: number;
    criadoPorNome: string;
    criadoPorExibicao: string | null;
    expiraEm: string | null;
    usosMax: number | null;
    usos: number;
    criadoEm: string;
  }[];
}

export function revogarConvite(code: string): boolean {
  return Number(db.prepare('DELETE FROM convites WHERE code = ?').run(code).changes) > 0;
}

// ---------- Os dados do chat (27/11/2026; o porquê no CLAUDE.md, "O bot de dados") ----------
//
// Uma rolagem é uma mensagem com uma linha em `rolagens`, como a enquete. A conta inteira fica em JSON (dados.ts: a notação, o
// que saiu em cada dado, o que foi descartado, o total), e o TEXTO da mensagem é o resumo ("🎲 2d6+3 = 12"), para a prévia, a
// busca, o que cai na caixa-preta e qualquer tela antiga terem o que mostrar. A rolagem SECRETA guarda o resultado, mas o texto
// da mensagem só diz que existe uma até quem rolou revelar: ninguém além dela lê o resultado antes (`dadoParaLeitor`).

db.exec(`
  CREATE TABLE IF NOT EXISTS rolagens (
    id          INTEGER PRIMARY KEY,
    message_id  INTEGER NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
    tipo        TEXT NOT NULL,
    dados       TEXT NOT NULL,
    secreta     INTEGER NOT NULL DEFAULT 0,
    revelada_em TEXT,
    rotulo      TEXT
  );

  -- As rolagens que a pessoa guardou com nome ("ataque com a espada = 1d20+5"). Só dela, e somem com a conta.
  CREATE TABLE IF NOT EXISTS dados_atalhos (
    id        INTEGER PRIMARY KEY,
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    nome      TEXT NOT NULL,
    expressao TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX IF NOT EXISTS idx_dados_atalhos_user ON dados_atalhos(user_id);
`);

/** O dado como a mensagem o leva a quem lê. `oculta` é a rolagem secreta que quem lê ainda não pode ver. */
export interface DadoNaMensagem {
  id: number;
  rotulo: string | null;
  secreta: boolean;
  revelada: boolean;
  oculta: boolean;
  dado: Dado | null;
}

interface LinhaDeRolagem {
  id: number;
  messageId: number;
  dados: string;
  secreta: number;
  reveladaEm: string | null;
  rotulo: string | null;
}

/** Só quem rolou lê a secreta antes de ser revelada; quem lê com `viewerId` -1 (a difusão para a sala) nunca. */
function dadoParaLeitor(row: LinhaDeRolagem, autorId: number, viewerId: number): DadoNaMensagem {
  const secreta = row.secreta === 1;
  const revelada = row.reveladaEm !== null;
  const oculta = secreta && !revelada && autorId !== viewerId;
  return { id: row.id, rotulo: row.rotulo, secreta, revelada, oculta, dado: oculta ? null : (JSON.parse(row.dados) as Dado) };
}

/** O texto que a mensagem leva: o resumo, com o rótulo; a secreta ainda escondida não diz o que saiu. */
export function textoDoDado(dado: Dado, secreta: boolean, rotulo: string | null): string {
  const base = secreta ? RESUMO_DO_SECRETO : resumoDoDado(dado);
  return rotulo ? `${base} — ${rotulo}` : base;
}

export function criarDado(messageId: number, dado: Dado, secreta: boolean, rotulo: string | null): number {
  const r = db
    .prepare('INSERT INTO rolagens (message_id, tipo, dados, secreta, rotulo) VALUES (?, ?, ?, ?, ?)')
    .run(messageId, dado.tipo, JSON.stringify(dado), secreta ? 1 : 0, rotulo);
  return Number(r.lastInsertRowid);
}

/** O dado da mensagem como `viewerId` o vê (use -1 para o que vai a toda a sala). */
export function dadoDaMensagem(messageId: number, autorId: number, viewerId: number): DadoNaMensagem | null {
  const row = db
    .prepare('SELECT id, message_id AS messageId, dados, secreta, revelada_em AS reveladaEm, rotulo FROM rolagens WHERE message_id = ?')
    .get(messageId) as unknown as LinhaDeRolagem | undefined;
  return row ? dadoParaLeitor(row, autorId, viewerId) : null;
}

/** Revela a rolagem secreta (só chamada para quem a rolou) e põe o resultado no texto da mensagem. Devolve o texto novo. */
export function revelarDado(messageId: number): string | null {
  const row = db
    .prepare('SELECT id, message_id AS messageId, dados, secreta, revelada_em AS reveladaEm, rotulo FROM rolagens WHERE message_id = ?')
    .get(messageId) as unknown as LinhaDeRolagem | undefined;
  if (!row || row.secreta !== 1 || row.reveladaEm !== null) return null;
  const texto = textoDoDado(JSON.parse(row.dados) as Dado, false, row.rotulo);
  db.exec('BEGIN');
  try {
    db.prepare("UPDATE rolagens SET revelada_em = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(row.id);
    db.prepare('UPDATE messages SET content = ? WHERE id = ?').run(texto, messageId);
    db.exec('COMMIT');
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
  return texto;
}

export const MAXIMO_DE_ATALHOS_DE_DADOS = 20;

export function atalhosDeDados(userId: number) {
  return db.prepare('SELECT id, nome, expressao FROM dados_atalhos WHERE user_id = ? ORDER BY id').all(userId) as unknown as {
    id: number;
    nome: string;
    expressao: string;
  }[];
}

/** Guarda um atalho; null quando a pessoa já tem o máximo. */
export function criarAtalhoDeDados(userId: number, nome: string, expressao: string) {
  const tem = (db.prepare('SELECT COUNT(*) AS n FROM dados_atalhos WHERE user_id = ?').get(userId) as { n: number }).n;
  if (tem >= MAXIMO_DE_ATALHOS_DE_DADOS) return null;
  const r = db.prepare('INSERT INTO dados_atalhos (user_id, nome, expressao) VALUES (?, ?, ?)').run(userId, nome, expressao);
  return { id: Number(r.lastInsertRowid), nome, expressao };
}

export function apagarAtalhoDeDados(userId: number, id: number): boolean {
  return Number(db.prepare('DELETE FROM dados_atalhos WHERE id = ? AND user_id = ?').run(id, userId).changes) > 0;
}

/** Tudo o que a pessoa rolou, para o "Levar seus dados" (as secretas também: são dela). */
export function rolagensDe(userId: number) {
  return db
    .prepare(
      `SELECT m.created_at AS quando, c.name AS canal, r.tipo, r.dados, r.secreta, r.revelada_em AS reveladaEm, r.rotulo
       FROM rolagens r JOIN messages m ON m.id = r.message_id JOIN channels c ON c.id = m.channel_id
       WHERE m.user_id = ? ORDER BY m.id`,
    )
    .all(userId)
    .map((r) => {
      const linha = r as unknown as { quando: string; canal: string | null; tipo: string; dados: string; secreta: number; reveladaEm: string | null; rotulo: string | null };
      return { ...linha, secreta: linha.secreta === 1, dados: JSON.parse(linha.dados) as Dado };
    });
}

/* ===================================================================================================================
 * O RELATÓRIO DO MODO LAN (04/12/2026, modo-lan.ts): os números da ligação direta de cada lado (o atraso, os quadros, se
 * tem IPv6, o que travou), para quem cuida do Syden avaliar a qualidade sem perguntar nada ao amigo. NUNCA um endereço IP.
 * Uma linha por pessoa por sessão, reescrita a cada envio; some em 7 dias (como o diário de saúde) e com a conta.
 * =================================================================================================================== */
db.exec(`
  CREATE TABLE IF NOT EXISTS lan_relatorios (
    sessao        TEXT NOT NULL,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    papel         TEXT NOT NULL,
    dados         TEXT NOT NULL,
    criado_em     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    PRIMARY KEY (sessao, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_lan_relatorios_quando ON lan_relatorios(atualizado_em);
`);

export function guardarRelatorioDoLan(sessao: string, userId: number, papel: string, dados: string) {
  db.prepare(
    `INSERT INTO lan_relatorios (sessao, user_id, papel, dados) VALUES (?, ?, ?, ?)
     ON CONFLICT(sessao, user_id) DO UPDATE SET dados = excluded.dados, atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
  ).run(sessao, userId, papel, dados);
}

/** As sessões mais recentes, com os dois lados juntos (para o painel de saúde). */
export function relatoriosDoLan(limite = 40) {
  const linhas = db
    .prepare(
      `SELECT r.sessao, r.papel, r.dados, r.criado_em AS criadoEm, r.atualizado_em AS atualizadoEm,
              COALESCE(u.nome_exibicao, u.username) AS nome
       FROM lan_relatorios r JOIN users u ON u.id = r.user_id
       WHERE r.sessao IN (SELECT sessao FROM lan_relatorios GROUP BY sessao ORDER BY MAX(atualizado_em) DESC LIMIT ?)
       ORDER BY r.atualizado_em DESC`,
    )
    .all(limite) as unknown as { sessao: string; papel: string; dados: string; criadoEm: string; atualizadoEm: string; nome: string }[];
  const sessoes = new Map<string, { sessao: string; quando: string; lados: { papel: string; nome: string; atualizadoEm: string; dados: unknown }[] }>();
  for (const l of linhas) {
    const s = sessoes.get(l.sessao) ?? { sessao: l.sessao, quando: l.criadoEm, lados: [] };
    if (l.criadoEm < s.quando) s.quando = l.criadoEm;
    let dados: unknown = null;
    try {
      dados = JSON.parse(l.dados);
    } catch {
      /* fica null */
    }
    s.lados.push({ papel: l.papel, nome: l.nome, atualizadoEm: l.atualizadoEm, dados });
    sessoes.set(l.sessao, s);
  }
  return [...sessoes.values()].sort((a, b) => (a.quando < b.quando ? 1 : -1));
}

export function limparRelatoriosDoLan(antesDe: string) {
  db.prepare('DELETE FROM lan_relatorios WHERE atualizado_em < ?').run(antesDe);
}

/* ===================================================================================================================
 * A MENSAGEM DE ÁUDIO (01/01/2027, pedido dele). É um anexo marcado, como a figurinha: herda a chave no endereço, a
 * caixa-preta, a cota e a vassoura de órfãos. A duração e a onda vêm de quem gravou, porque o arquivo do navegador não as traz.
 * =================================================================================================================== */
addColumnIfMissing('attachments', 'audio_ms', 'INTEGER');
addColumnIfMissing('attachments', 'onda', 'TEXT');

export function anexarAudio(messageId: number, file: NewAttachment, audioMs: number, onda: string): Attachment {
  const anexo = addAttachment(messageId, file);
  db.prepare('UPDATE attachments SET audio_ms = ?, onda = ? WHERE id = ?').run(audioMs, onda, anexo.id);
  return { ...anexo, audioMs, onda };
}

/* ===================================================================================================================
 * OS APARELHOS QUE RECEBEM AVISO COM O SYDEN FECHADO (01/01/2027; push.ts). Um endereço é de UM aparelho: se outra conta
 * entra nele, o endereço passa para ela. Some com a conta, ao sair, ao derrubar as sessões e quando o serviço diz que acabou.
 * =================================================================================================================== */
db.exec(`
  CREATE TABLE IF NOT EXISTS push_aparelhos (
    endpoint  TEXT PRIMARY KEY,
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    p256dh    TEXT NOT NULL,
    auth      TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX IF NOT EXISTS idx_push_aparelhos_user ON push_aparelhos(user_id);
`);
/** Mais aparelhos que isto, o mais antigo sai. */
const APARELHOS_POR_PESSOA = 10;

export function guardarAparelho(userId: number, a: { endpoint: string; p256dh: string; auth: string }) {
  db.prepare(
    `INSERT INTO push_aparelhos (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
       criado_em = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
  ).run(a.endpoint, userId, a.p256dh, a.auth);
  db.prepare(
    'DELETE FROM push_aparelhos WHERE user_id = ? AND endpoint NOT IN (SELECT endpoint FROM push_aparelhos WHERE user_id = ? ORDER BY criado_em DESC, rowid DESC LIMIT ?)',
  ).run(userId, userId, APARELHOS_POR_PESSOA);
}

/** Para o "Levar seus dados": quando cada aparelho foi ligado e por qual serviço (o endereço inteiro é uma chave, e não sai). */
export function aparelhosParaLevar(userId: number) {
  const linhas = db.prepare('SELECT endpoint, criado_em AS ligadoEm FROM push_aparelhos WHERE user_id = ?').all(userId) as { endpoint: string; ligadoEm: string }[];
  return linhas.map((l) => ({ servico: new URL(l.endpoint).hostname, ligadoEm: l.ligadoEm }));
}

export function tirarAparelho(endpoint: string, userId?: number) {
  if (userId === undefined) db.prepare('DELETE FROM push_aparelhos WHERE endpoint = ?').run(endpoint);
  else db.prepare('DELETE FROM push_aparelhos WHERE endpoint = ? AND user_id = ?').run(endpoint, userId);
}

export function aparelhosDe(userId: number) {
  return db.prepare('SELECT endpoint, p256dh, auth FROM push_aparelhos WHERE user_id = ?').all(userId) as unknown as { endpoint: string; p256dh: string; auth: string }[];
}

/** Quem, na conversa ou na comunidade, tem algum aparelho ligado. */
export function comAparelho(onde: { canal: number } | { comunidade: number }) {
  const [tabela, coluna, id] = 'canal' in onde ? ['channel_members', 'channel_id', onde.canal] : ['community_members', 'community_id', onde.comunidade];
  return db
    .prepare(`SELECT u.id, u.username FROM ${tabela} m JOIN users u ON u.id = m.user_id WHERE m.${coluna} = ? AND EXISTS (SELECT 1 FROM push_aparelhos p WHERE p.user_id = u.id)`)
    .all(id) as unknown as { id: number; username: string }[];
}

/* ===================================================================================================================
 * A PAUSA DOS CONVITES (01/01/2027, pedido dele: "pausa de convites em entrada em massa"; as regras em pausa-dos-convites.ts).
 * `convites_pausados_ate` no futuro: nenhum convite da comunidade deixa entrar (o link de aula é outro caminho, e continua).
 * `entrada_em_massa`: quantas pessoas em 10 minutos fazem o Syden pausar sozinho; 0 desliga. `sem_pausa_ate`: quem
 * administra reabriu, e o automático espera um dia antes de pausar de novo.
 * =================================================================================================================== */
addColumnIfMissing('communities', 'convites_pausados_ate', 'TEXT');
addColumnIfMissing('communities', 'entrada_em_massa', 'INTEGER NOT NULL DEFAULT 20');
addColumnIfMissing('communities', 'sem_pausa_ate', 'TEXT');

export function pausaDosConvites(communityId: number, agora = Date.now()): { ate: string | null; limite: number; semPausaAte: string | null } {
  const c = db.prepare('SELECT convites_pausados_ate AS ate, entrada_em_massa AS limite, sem_pausa_ate AS semPausaAte FROM communities WHERE id = ?').get(communityId) as
    | { ate: string | null; limite: number; semPausaAte: string | null }
    | undefined;
  const vale = (quando: string | null | undefined) => (quando && Date.parse(quando) > agora ? quando : null);
  return { ate: vale(c?.ate), limite: c?.limite ?? 0, semPausaAte: vale(c?.semPausaAte) };
}

export function pausarConvites(communityId: number, ate: string | null, semPausaAte: string | null = null) {
  db.prepare('UPDATE communities SET convites_pausados_ate = ?, sem_pausa_ate = ? WHERE id = ?').run(ate, semPausaAte, communityId);
}

export function definirEntradaEmMassa(communityId: number, limite: number) {
  db.prepare('UPDATE communities SET entrada_em_massa = ? WHERE id = ?').run(limite, communityId);
}

export function quemAdministra(communityId: number) {
  return (db.prepare("SELECT user_id AS id FROM community_members WHERE community_id = ? AND role IN ('owner', 'admin')").all(communityId) as { id: number }[]).map((l) => l.id);
}
