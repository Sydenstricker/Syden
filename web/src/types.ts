export interface User {
  id: number;
  username: string;
  /** O nome que a pessoa escolheu mostrar em todo o Syden (Minha conta); null/ausente = o username. Ver nomeNaComunidade. */
  nomeDeExibicao?: string | null;
  isAdmin: boolean;
  /** O dono do servidor é quem dá e tira o cargo de administrador. */
  isOwner: boolean;
  avatarVersion: number | null;
  /** A foto é um GIF animado: parada nas listas, animada ao passar o mouse (Avatar.tsx). Servidores antigos não mandam. */
  avatarAnimado?: boolean;
  /** O coelho pronto escolhido (1 a 16, public/avatares/), ou null. Exclui a foto: é um ou outro. */
  avatarPronto?: number | null;
  /** O coelho do criador ("SYD1-…", coelho/receita.ts): o da cena e, sem foto nem pronto, o avatar. Servidores antigos não mandam. */
  coelho?: string | null;
  /** Nome da cor escolhida para o nome (ver profileStyles), ou null para a cor do cargo. */
  nameColor: string | null;
  /** Nome do fundo escolhido para o cartão de perfil, ou null para o liso. */
  banner: string | null;
  /** Nome da moldura do avatar escolhida na loja, ou null para nenhuma. */
  moldura: string | null;
  /** Nome do efeito escolhido para o nome ('brilho', 'serifa'…), ou null para nenhum. */
  nameEffect: string | null;
  /** A letra do nome ('letra-anton'…). Opcional: um servidor mais velho que o site não a manda. */
  nameFont?: string | null;
  /** Os códigos das insígnias que ela escolheu exibir no perfil, na ordem (ver insignias.ts). */
  vitrine: string[];
  /** Quantas ideias desta pessoa já entraram no Syden: é a medalha de contribuição do perfil. */
  acceptedIdeas: number;
  /** O selo da comunidade que ela escolheu vestir, já resolvido. Nulo quando não veste nenhum. */
  selo?: { texto: string; icone: string; cor: string } | null;
  /** Conta de quem entrou só para uma aula, pelo link (ver aula.ts): até quando ela existe. */
  temporarioAte?: string | null;
  /** A pendência que trava a conta (banida, sem a idade, o tempo do dia acabou…): ver protecao.ts. Só no /api/me. */
  barreira?: import('./protecao').Barreira | null;
  /** A faixa etária (nunca a data). Só no /api/me. */
  faixa?: import('./protecao').Faixa | null;
}

export type UserRef = Pick<User, 'id' | 'username' | 'nomeDeExibicao'> & {
  /** Autor que não é pessoa: a conta do Syden, que publica o que a comunidade configurou. */
  app?: boolean;
};

/** Status de presença, como no Discord. "invisivel" faz a pessoa aparecer offline para os outros. */
export type PresenceStatus = 'online' | 'ausente' | 'ocupado' | 'invisivel';

/** O que a lista de presença traz de cada pessoa conectada. */
export interface PresenceEntry {
  id: number;
  username: string;
  status: PresenceStatus;
}

export type PublicUser = Pick<
  User,
  | 'id'
  | 'username'
  | 'nomeDeExibicao'
  | 'avatarVersion'
  | 'avatarAnimado'
  | 'avatarPronto'
  | 'coelho'
  | 'isAdmin'
  | 'isOwner'
  | 'nameColor'
  | 'banner'
  | 'moldura'
  | 'nameEffect'
  | 'nameFont'
  | 'vitrine'
  | 'acceptedIdeas'
  | 'selo'
>;

/** Cargo dentro de uma comunidade. Quem criou é "owner"; "admin" modera; "member" participa. */
export type Role = 'owner' | 'admin' | 'member';

export type CommunityMember = PublicUser & {
  role: Role;
  /** Os cargos personalizados (ids, na ordem da lista). Vem vazio de um servidor que ainda não os tem. */
  cargos?: number[];
  /** Em silêncio nesta comunidade até quando (ISO); null/ausente quando não está. */
  silenciadoAte?: string | null;
  /** O nome que a pessoa usa SÓ nesta comunidade (o apelido do Discord); null/ausente = o nome da conta. */
  apelido?: string | null;
};

/** Um cargo personalizado da comunidade: identidade (nome e cor), não poder. Ver Cargos.tsx. */
export interface Cargo {
  id: number;
  communityId: number;
  nome: string;
  cor: string;
  /** Vira um grupo à parte na lista de membros. */
  separado: boolean;
  posicao: number;
  /** Um dos dois poderes de um cargo: quem o tem arruma o salão da comunidade (server/src/db.ts, A EXCEÇÃO). */
  arrumaSalao: boolean;
  /** O outro: quem o tem apaga a mensagem dos outros e fixa (A SEGUNDA EXCEÇÃO). Falta num servidor mais velho. */
  modera?: boolean;
}

/** Uma comunidade (o "servidor" do Discord) do jeito que quem participa dela enxerga. */
export interface Community {
  id: number;
  name: string;
  createdBy: number | null;
  /** Muda a cada troca de imagem; entra na URL para o navegador buscar a nova. null = sem imagem. */
  iconVersion: number | null;
  /** O mesmo, para a CAPA — a faixa larga no alto da lista de canais. null = sem foto, e aí vale a arte. */
  bannerVersion?: number | null;
  /** Como a capa se encaixa: 'preencher' (padrão) ou 'inteira'. Ver o comentário em db.ts. */
  capaEncaixe?: string | null;
  /** Quando preenche, que altura da imagem fica à vista: 0 é o topo, 100 é o pé. */
  capaPosicao?: number | null;
  /** O código da letra do nome. Ver fontesDaComunidade.ts. */
  fonte?: string | null;
  /** O código do efeito do nome. Ver fontesDaComunidade.ts. */
  efeito?: string | null;
  /** O selo que a comunidade conquistou. As três partes vêm juntas ou nenhuma vem. */
  seloTexto?: string | null;
  seloIcone?: string | null;
  seloCor?: string | null;
  role: Role;
  memberCount: number;
  /** Só quem administra recebe o código; para os outros vem null. */
  inviteCode: string | null;
  /** Níveis e ranking ligados (1) ou não (0/ausente). Ver server/src/niveis.ts. */
  niveisLigados?: number;
  /** Os contadores que aparecem no alto da lista de canais, separados por vírgula (ver Contadores.tsx). */
  contadores?: string;
}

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
  /** Pacote de onde ele veio, com o nome para agrupar na tela; null se alguém enviou direto. */
  packId: number | null;
  packName: string | null;
  /** Marcado como preferido por mim: vai para o topo do soundboard. */
  favorite: boolean;
  name: string;
  icon: string;
  /** De 0,1 a 1: quanto do volume de cada pessoa este som usa (quem pode editar o som baixa). */
  volume: number;
  createdBy: number | null;
}

/** Pacote de sons do catálogo, com autor, quantas pessoas baixaram e a nota em estrelas. */
export interface Pack {
  id: number;
  name: string;
  description: string;
  icon: string;
  createdBy: number | null;
  authorName: string | null;
  builtin: boolean;
  createdAt: string;
  soundCount: number;
  installs: number;
  /** Média das estrelas (null se ninguém avaliou) e quantas notas formaram a média. */
  stars: number | null;
  ratings: number;
  myStars: number | null;
  installed: boolean;
}

export interface Channel {
  id: number;
  /** null nas conversas privadas: elas não pertencem a nenhuma comunidade. */
  communityId: number | null;
  name: string;
  type: 'text' | 'voice' | 'dm';
  position: number;
  createdBy: number | null;
  /** Modo lento: segundos entre mensagens da mesma pessoa. 0 = desligado. Ver server/src/automod.ts. */
  modoLento?: number;
  /** Canal de avisos: só quem administra escreve no canal; a turma lê, reage e conversa nos tópicos. 0/1. */
  avisos?: number;
  /** Sala de voz que, ao entrar, cria uma sala temporária para quem entrou. 0/1. */
  criaSalas?: number;
  /** Sala temporária: some quando a última pessoa sai. 0/1. */
  temporaria?: number;
  /** Quantas pessoas cabem na sala de voz. 0 = sem limite. */
  limite?: number;
}

/** Uma conversa privada (direta ou em grupo) do jeito que ela aparece na lista. */
export interface DirectChannel {
  id: number;
  /** Nome do grupo; vazio na conversa de duas pessoas (aí o nome é o da outra pessoa). */
  name: string;
  createdBy: number | null;
  members: UserRef[];
  lastMessageAt: string | null;
  lastMessage: string | null;
  /** Número da última mensagem, para saber o que ainda não foi lido. */
  lastMessageId: number | null;
  /** Até onde ESTA pessoa já leu, segundo o servidor — o que faz a bolinha valer em todo aparelho. */
  lastReadId: number | null;
  /** O que a última mensagem traz fora do texto (para a prévia não dizer "Sem mensagens" de uma figurinha). */
  lastMessageAnexos?: number;
  lastMessageFigurinha?: boolean;
  lastMessageAudio?: boolean;
  lastMessageEnquete?: string | null;
}

/** Arquivo mandado junto com uma mensagem (imagem, vídeo, áudio ou qualquer outro). */
export interface Attachment {
  id: number;
  /** Parte secreta do endereço do arquivo: sem ela o arquivo não abre. */
  key: string;
  name: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  /** Recados em vídeo somem sozinhos; nos outros anexos isto vem null. */
  expiresAt?: string | null;
  /** 1 quando é uma figurinha (figurinhas.ts): aparece grande, sem moldura, e dá para salvar. */
  figurinha?: number;
  /** Mensagem de áudio: quanto dura, em ms, e a onda em letras (mensagemDeAudio.ts). Null nos outros anexos. */
  audioMs?: number | null;
  onda?: string | null;
}

export interface PollOption {
  id: number;
  text: string;
  votes: number;
  /** Se você votou nesta opção. */
  mine: boolean;
}

export interface Poll {
  id: number;
  question: string;
  multiple: boolean;
  closed: boolean;
  options: PollOption[];
  /** Quantas pessoas votaram. */
  voters: number;
}

// ---------- Dados, moedas e sorteios (espelho de server/src/dados.ts) ----------

export interface TermoDeDados {
  tipo: 'dados';
  sinal: 1 | -1;
  n: number;
  faces: number | 'F';
  mods: string;
  rolados: number[];
  usados: boolean[];
  subtotal: number;
  sucessos: boolean;
}
export interface TermoFixo {
  tipo: 'num';
  sinal: 1 | -1;
  valor: number;
}
export type TermoDaRolagem = TermoDeDados | TermoFixo;

export type DadoSorteado =
  | { tipo: 'dados'; expressao: string; termos: TermoDaRolagem[]; total: number; modo: 'vantagem' | 'desvantagem' | null; destaque: 'critico' | 'falha' | null }
  | { tipo: 'moeda'; resultado: 'cara' | 'coroa' }
  | { tipo: 'numero'; min: number; max: number; valor: number }
  | { tipo: 'escolha'; opcoes: string[]; escolhida: number }
  | { tipo: 'ordem'; itens: string[] }
  | { tipo: 'times'; times: string[][] }
  | { tipo: 'iniciativa'; entradas: { nome: string; mod: number; dado: number; total: number }[] };

/** O dado como a mensagem o leva a quem lê. `oculta`: a rolagem secreta que você ainda não pode ver. */
export interface DadoNaMensagem {
  id: number;
  rotulo: string | null;
  secreta: boolean;
  revelada: boolean;
  oculta: boolean;
  dado: DadoSorteado | null;
}

/** Uma reação (emoji comum ou :nome: de um emoji da comunidade) e quantos marcaram. */
export interface Reaction {
  emoji: string;
  count: number;
  /** Se você reagiu com este emoji. */
  mine: boolean;
}

/** Um tópico pendurado numa mensagem: conversa à parte, sem atravessar o canal. */
export interface ThreadSummary {
  id: number;
  channelId: number;
  parentMessageId: number;
  title: string;
  replyCount: number;
  lastAt: string | null;
}

export interface Message {
  id: number;
  channelId: number;
  content: string;
  createdAt: string;
  author: UserRef;
  /** null quando a mensagem está no canal; o id do tópico quando é resposta de um. */
  threadId: number | null;
  attachments: Attachment[];
  poll: Poll | null;
  /** O dado, a moeda ou o sorteio desta mensagem; null ou ausente nas mensagens comuns. */
  dado?: DadoNaMensagem | null;
  thread: ThreadSummary | null;
  reactions: Reaction[];
  /** Quando a mensagem é uma ideia mandada pela tela inicial: o número dela e se já foi acolhida. */
  suggestion: { id: number; accepted: boolean } | null;
  /** A mensagem a que esta responde; null quando não é resposta. Pode faltar em mensagem de servidor antigo. */
  replyTo?: Citacao | null;
  /** Quando foi fixada no canal; null ou ausente quando não está (ver FixadasDoCanal.tsx). */
  fixadaEm?: string | null;
  /** Quando o texto foi editado pela última vez; null ou ausente quando nunca foi. */
  editadaEm?: string | null;
}

/** O pedacinho da original em cima da resposta. `id` nulo: a original não existe mais para quem lê. */
export interface Citacao {
  id: number | null;
  author: UserRef | null;
  content: string;
  anexos: number;
  audio?: boolean;
  enquete: string | null;
}

export interface VoiceMember {
  userId: number;
  username: string;
  /** O nome de exibição de quando entrou; o diretório tem o mais novo. Ver nomeNaComunidade. */
  nomeDeExibicao?: string | null;
  communityId: number;
  channelId: number;
  muted: boolean;
  deafened: boolean;
  video: boolean;
  screen: boolean;
  /** O que a pessoa está transmitindo, quando dá para saber pelo título da janela. */
  screenName: string | null;
  /** O gênero do jogo transmitido (moba, tiro, futebol…), quando o app sabe. Ver generoDoJogo.ts. */
  screenGenero?: string | null;
  /** O filtro de HDR de quem transmite está corrigindo a imagem agora (correcaoHdr.ts). Ausente em servidor antigo. */
  screenHdr?: boolean;
  /** De quem são as transmissões que esta pessoa abriu (ids). Vazio em servidor antigo. */
  assistindo?: number[];
  /** O microfone está travado pela moderação da comunidade. Ausente em servidor antigo. */
  travado?: boolean;
}

export type Traffic =
  | { status: 'unavailable'; message: string }
  | { status: 'ok'; outgoingBytes: number; includedBytes: number; projectedBytes: number | null; measuringSince: string };

export interface HealthSample {
  at: string;
  /** Fração de 0 a 1. */
  cpu: number;
  memory: number;
  diskFree: number | null;
  diskTotal: number | null;
  livekitOk: boolean;
  errors: number;
  /** Velocidade de rede no intervalo, em bits por segundo. */
  networkIn: number | null;
  networkOut: number | null;
}

export interface HealthEvent {
  at: string;
  kind: string;
  detail: string;
}

/** Gráficos vindos do provedor (Hetzner), os mesmos do painel deles. */
export interface ProviderMetrics {
  name: string;
  series: {
    label: string;
    unit: 'percent' | 'bps' | 'iops' | 'pps';
    points: { at: string; value: number }[];
  }[];
}

export interface HealthReport {
  startedAt: string;
  uptimeSeconds: number;
  livekitOk: boolean | null;
  cpu: number;
  memory: number;
  diskFree: number | null;
  diskTotal: number | null;
  errorsNow: number;
  errors24h: number;
  samples: HealthSample[];
  events: HealthEvent[];
}

/** Uma ação do servidor na Hetzner. Ver server/src/provider.ts -> providerActions. */
export interface ProviderAction {
  id: number;
  command: string;
  status: 'running' | 'success' | 'error';
  started: string;
  finished: string | null;
  error: string | null;
}

export interface ProviderActions {
  configured: boolean;
  actions: ProviderAction[];
}

export type HostDiagnostic =
  | { available: false }
  | { available: true; updatedAt: string; content: string };

/** Quantas contas existem e como elas chegaram. Ver server/src/db.ts -> resumoDeContas. */
export interface ResumoDeContas {
  total: number;
  hoje: number;
  seteDias: number;
  trintaDias: number;
  semComunidade: number;
  comProvedor: number;
  porConfirmar: number;
  vagasNaInsignia: number;
}

export interface UsageSummary {
  monthStart: string;
  monthProgress: number;
  traffic: Traffic;
  users: { userId: number; username: string; voiceSeconds: number; screenSeconds: number }[];
  contas: ResumoDeContas;
  /** Pessoas com o Syden aberto agora, no Syden inteiro. */
  online: number;
}

/** Um pacote de emojis do catálogo. Diferente do pacote de sons, ele é instalado na COMUNIDADE. */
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
  /** Se a comunidade aberta agora já tem o pacote. */
  installed: boolean;
}

export interface EmojiPackItem {
  id: number;
  packId: number;
  name: string;
}

/** Uma música do karaokê da comunidade. */
export interface KaraokeSong {
  id: number;
  communityId: number;
  title: string;
  artist: string;
  /** Duração em segundos, lida do arquivo na hora de subir (0 quando não deu para saber). */
  seconds: number;
  /** A letra: .lrc com o tempo de cada linha, ou texto simples. Vazio = sem letra. */
  lyrics: string;
  createdBy: number | null;
}

/**
 * Um servidor de jogo cadastrado numa comunidade. O Syden guarda o endereço e mostra; ele não fala
 * com esses servidores nem sabe se estão no ar — é uma agenda.
 */
export interface ServidorDeJogo {
  id: number;
  communityId: number;
  nome: string;
  jogo: string;
  endereco: string;
  senha: string | null;
  observacao: string | null;
  createdBy: number;
  createdAt: string;
  /** Quem disse que está jogando nele agora (some sozinho: ver server/src/jogando-agora.ts). Servidor antigo não manda. */
  jogando?: { userId: number; nome: string; desde: string }[];
}

/** Um item da loja de cosméticos. O que cada código desenha mora em loja.ts. */
export type TipoDeItem = 'cor' | 'fundo' | 'moldura' | 'insignia' | 'efeito' | 'letra';

/** Como se põe a mão num item. Nenhum dos dois jeitos é pagando — ver server/src/guardaRoupa.ts. */
export type ComoSeGanha = 'livre' | 'conquista';

export interface ItemDoGuardaRoupa {
  codigo: string;
  tipo: TipoDeItem;
  comoSeGanha: ComoSeGanha;
  /** Já é seu? Item livre é de todo mundo; conquista depende de ter acontecido. */
  tenho: boolean;
}

export interface GuardaRoupa {
  itens: ItemDoGuardaRoupa[];
  /** `letra` é opcional: um servidor mais velho que o site não a manda. */
  vestindo: { cor: string | null; fundo: string | null; moldura: string | null; efeito: string | null; letra?: string | null; insignias: string[] };
}
