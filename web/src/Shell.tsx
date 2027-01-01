import { RoomAudioRenderer, RoomContext } from '@livekit/components-react';
import { JanelaCelularComoCamera } from './CelularComoCamera';
import { ModoLan } from './JanelaDoModoLan';
import { ColorirPeloLink } from './ColorirPeloLink';
import { colorirDoEndereco, pegarConviteDoColorir } from './colorir/juntos';
import { EVENTO_DO_LAN, EVENTO_DO_LUGAR, lanDoEndereco, type PedidoDoLan } from './modoLan';
import { ConviteParaLan, type ConviteDeLan } from './ConviteParaLan';
import { UserX, Users } from 'lucide-react';
import { DivisoriaDaChamada, useChamadaDaConversa } from './DivisoriaDaChamada';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type Socket, io } from 'socket.io-client';
import { API_URL, ApiError, api, loadToken } from './api';
import { carregarBloqueios, guardarBloqueados } from './bloqueios';
import { Avatar } from './Avatar';
import { Comemoracao } from './Comemoracao';
import { type ConviteRecebido, ConviteParaVoz } from './ConviteParaVoz';
import { type ChamadaTocando, ChamadaRecebida, TEMPO_DO_TOQUE_MS } from './ChamadaRecebida';
import { ParabensDoSyden } from './ParabensDoSyden';
import { AniversarioDoSyden } from './AniversarioDoSyden';
import { VisitasAoQuarto, visitarQuarto } from './VisitaAoQuarto';
import { ConviteParaQuarto, type ConviteDeQuarto } from './ConviteParaQuarto';
import { ConviteParaComunidade, type PreviaDoConvite } from './ConviteParaComunidade';
import { ehAniversarioDoSyden } from './diaDoSyden';
import { ehAniversarioHoje } from './aniversarioHoje';
import { CommunityDialog, CommunityRail } from './CommunityRail';
import { isolar, nomeDeCanal } from './bidi';
import { desktopBridge } from './desktop';
import { oferecerAvisoDeLigacao, PedidoDeAvisoDeLigacao } from './PedidoDeAvisoDeLigacao';
import { aoClicarNoAviso, contarSeEstouAqui, type Destino, notificar, renovarAvisoFechado } from './push';
import { eAudio } from './MessageItem';
import { sounds } from './sounds';
import { definirPessoasNaSala } from './pessoasNaSala';
import { aplicarComunidade, buscarComunidade, clearDirectory, loadDirectory, nomeDe, syncDirectory, useDirectory } from './directory';
import { ligarDigitacao } from './digitando';
import { ligarStatusDasSalas } from './statusDasSalas';
import { EmptyCommunities } from './EmptyCommunities';
import { Home } from './Home';
import { lugarDaBarra } from './lugarDaBarra';
import { InicioDaComunidade, type DadosDeBoasVindas } from './InicioDaComunidade';
import { ServidoresDeJogo } from './ServidoresDeJogo';
import { Ranking } from './Ranking';
import { TelaDeAmigos } from './TelaDeAmigos';
import { assinar, definirDiretasNaoLidas, limparMencoes, marcarMencao, mencionaVoce } from './aviso-no-icone';
import { countUnread, forgetMissing, markRead, subscribeUnread } from './unread';
import { contaExcluida, DirectList, DirectRailButton, directName } from './DirectList';
import { MemberList } from './MemberList';
import { NewGroupDialog } from './NewGroupDialog';
import { AcoesDaConversa } from './AcoesDaConversa';
import { loadMyStatus, saveMyStatus } from './presenceStatus';
import { Revelacao } from './Revelacao';
import { escutarCodigoSecreto } from './codigoSecreto';
import { getSettings, updateSettings, useSettings } from './settings';
import { Sidebar } from './Sidebar';
import { TextChannel } from './TextChannel';
import { type SettingsSection, SettingsModal } from './SettingsModal';
import type { Channel, Community, DirectChannel, Message, PresenceEntry, PresenceStatus, User, VoiceMember } from './types';
import { avisarBarreira, type Barreira } from './protecao';
import { UsageDashboard } from './UsageDashboard';
import { useVoice } from './useVoice';
import { Stage, VoiceStage } from './VoiceStage';
import { type AulaEmCurso, guardarAulaEmCurso, lerAulaEmCurso } from './aula';
import { Mascote } from './Mascote';
import { CenaGuardada } from './CenaGuardada';
import { useT, idiomaAtual } from './i18n';

/** Última comunidade aberta, para o app voltar onde a pessoa estava. */
const LAST_COMMUNITY_KEY = 'syden.community';
/** Última tela aberta (início, comunidade ou conversas), pelo mesmo motivo. */
const LAST_VIEW_KEY = 'syden.view';

type View = 'home' | 'community' | 'direct' | 'amigos';

function rememberView(view: View) {
  try {
    localStorage.setItem(LAST_VIEW_KEY, view);
  } catch {
    // sem armazenamento: abre na tela inicial da próxima vez, e tudo bem
  }
}

/**
 * Onde o Syden abre: no quarto, por padrão (decisão dele, 19/10/2026: o quarto é a casa de cada um), ou onde a pessoa
 * parou, para quem escolher "Onde parei" em Minha conta — quem só quer conversar não ganha um clique a mais todo dia.
 */
function firstView(): View {
  if (getSettings().aoAbrir !== 'ondeParei') return 'home';
  try {
    const saved = localStorage.getItem(LAST_VIEW_KEY);
    if (saved === 'community' || saved === 'direct' || saved === 'home') return saved;
  } catch {
    // sem armazenamento
  }
  return 'home';
}

function rememberCommunity(id: number | null) {
  try {
    if (id === null) localStorage.removeItem(LAST_COMMUNITY_KEY);
    else localStorage.setItem(LAST_COMMUNITY_KEY, String(id));
  } catch {
    // navegador sem armazenamento (janela anônima): só não lembra
  }
}

function rememberedCommunity(): number | null {
  try {
    const saved = Number(localStorage.getItem(LAST_COMMUNITY_KEY));
    return Number.isInteger(saved) && saved > 0 ? saved : null;
  } catch {
    return null;
  }
}

export function Shell({
  token,
  user: loggedUser,
  pendingInviteCode,
  pendingInviteChannel,
  pendingInviteVez = 0,
  linkDaAula,
  aoUsarLinkDaAula,
  onLogout,
}: {
  token: string;
  user: User;
  /** Veio de um link de convite (?convite=xxxx): entra nessa comunidade assim que a sessão abre. */
  pendingInviteCode?: string | null;
  /** O link era de uma sala (&canal=ID): depois de entrar na comunidade, abre esse canal. */
  pendingInviteChannel?: number | null;
  /** Muda a cada link de convite clicado dentro do Syden, para o mesmo link perguntar de novo (linkDeConvite.ts). */
  pendingInviteVez?: number;
  /** Veio de um link de aula (?aula=…) já com conta: entra na turma e cai na sala (ver aula.ts). */
  linkDaAula?: string | null;
  aoUsarLinkDaAula?: () => void;
  onLogout: () => void;
}) {
  const t = useT();
  // Os cargos podem mudar com o app aberto (o dono deu ou tirou o de administrador, ou excluiu a conta e outro assumiu).
  const { members } = useDirectory();
  const me = members.get(loggedUser.id);
  const user: User = {
    ...loggedUser,
    isAdmin: me?.isAdmin ?? loggedUser.isAdmin,
    isOwner: me?.isOwner ?? loggedUser.isOwner ?? false,
  };
  const [socket, setSocket] = useState<Socket | null>(null);
  const [online, setOnline] = useState(true);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [communityId, setCommunityId] = useState<number | null>(rememberedCommunity());
  // A comunidade que está DESENHADA na tela. Só vira a nova quando tudo dela chegou.
  const [visivelId, setVisivelId] = useState<number | null>(communityId);
  const [loadingCommunities, setLoadingCommunities] = useState(true);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [presence, setPresence] = useState<PresenceEntry[]>([]);
  // Quem está em chamada, por comunidade: a barra lateral só mostra a da comunidade aberta.
  const [voiceByCommunity, setVoiceByCommunity] = useState<Record<number, VoiceMember[]>>({});
  // As configurações abrem numa aba escolhida: a vila manda direto para os pacotes de sons.
  const [settingsOpen, setSettingsOpen] = useState<SettingsSection | null>(null);
  /** Onde a janela das configurações abre rolada (o id de um título dentro da aba); hoje só a capa usa. */
  const [ancoraDasConfiguracoes, setAncoraDasConfiguracoes] = useState<string | null>(null);
  // "Explorar", na vila, abre a mesma janela de adicionar comunidade da barra lateral.
  const [explorarAberto, setExplorarAberto] = useState(false);
  // Troca de comunidade em andamento: a tela de agora continua no lugar até a nova estar inteira.
  const [trocando, setTrocando] = useState(false);
  // As mensagens do primeiro canal, buscadas junto com o resto para a conversa não chegar atrasada.
  const [preCarregado, setPreCarregado] = useState<{ channelId: number; mensagens: Message[] } | null>(null);
  const preferences = useSettings();
  const [showUsage, setShowUsage] = useState(false);
  // AS DENÚNCIAS ABERTAS, para quem administra (auditoria de 17/10/2026: o servidor avisava 'report:new' com a contagem, e
  // ninguém ouvia; uma denúncia grave só era vista quando alguém abria o painel por acaso). O número fica ao lado de "Uso
  // do servidor".
  const [denunciasAbertas, setDenunciasAbertas] = useState(0);
  // A agenda de servidores de jogo toma o lugar do canal aberto, igual ao painel de uso. Os dois nunca
  // ficam abertos ao mesmo tempo: abrir um fecha o outro.
  // O painel aberto no lugar da conversa: a agenda de servidores de jogo ou o ranking dos níveis.
  const [painel, setPainel] = useState<'jogos' | 'ranking' | null>(null);
  // Ideias suas que o dono acolheu e você ainda não viu comemorar. Cai confete uma de cada vez.
  const [comemorar, setComemorar] = useState<{ id: number; content: string }[]>([]);
  // Alguém chamou você para a voz (ver ConviteParaVoz.tsx): o último convite, até entrar, recusar ou ele perder o sentido.
  const [conviteVoz, setConviteVoz] = useState<ConviteRecebido | null>(null);
  const [conviteQuarto, setConviteQuarto] = useState<ConviteDeQuarto | null>(null);
  // AS CHAMADAS DAS CONVERSAS PRIVADAS (02/11/2026): quem está em cada uma ('chamada:estado'), e a que está tocando agora.
  const [chamadas, setChamadas] = useState<Record<number, VoiceMember[]>>({});
  const [tocando, setTocando] = useState<ChamadaTocando | null>(null);
  // O "chamando" de quem liga (09/11/2026): a conversa em que liguei e o servidor tocou para alguém, até atenderem.
  const [chamandoEm, setChamandoEm] = useState<number | null>(null);
  // O pedido de notificação do navegador, uma vez só, na primeira ligação (ver PedidoDeAvisoDeLigacao.tsx).
  const [pedirAviso, setPedirAviso] = useState(false);
  const talvezPedirAviso = () => {
    if (oferecerAvisoDeLigacao()) setPedirAviso(true);
  };
  // A notificação do sistema do toque: some junto com ele, para não sobrar na central um "está ligando" sem chamada.
  const avisoDoToqueRef = useRef<Notification | null>(null);
  useEffect(() => {
    if (tocando) return;
    avisoDoToqueRef.current?.close();
    avisoDoToqueRef.current = null;
  }, [tocando]);
  // Itens que você ganhou e ainda não abriu. A tela de destaque mostra um de cada vez, em fila.
  const [porRevelar, setPorRevelar] = useState<string[]>([]);
  // A FESTA DE ANIVERSÁRIO (18/10/2026): hoje é o dia da pessoa, e ela ainda não viu a festa neste ano.
  const [aniversarioHoje, setAniversarioHoje] = useState(false);
  // E o do PRÓPRIO Syden (19/09), uma vez por ano: o ano visto mora nas preferências (ver AniversarioDoSyden.tsx).
  const [festaDoSyden, setFestaDoSyden] = useState(() => ehAniversarioDoSyden() && getSettings().festaDoSydenVistaEm !== new Date().getFullYear());
  // A fila de itens só pode começar depois que se sabe se há festa de ideia acolhida esperando. Sem isso,
  // o presente aparecia e sumia meio segundo depois, quando a resposta da festa chegava.
  const [festasConferidas, setFestasConferidas] = useState(false);
  // Em tela estreita só cabe uma coluna por vez: esta decide se é a lista de canais ou a conversa/chamada
  // que aparece. Em tela larga (a maioria) isto não muda nada — as duas colunas aparecem sempre.
  const [mobileChannels, setMobileChannels] = useState(true);
  // Conversas privadas: a barra lateral troca a lista de canais pela lista de conversas.
  const [view, setView] = useState<View>(firstView);
  const [directs, setDirects] = useState<DirectChannel[]>([]);
  const directsRef = useRef(directs);
  directsRef.current = directs;
  const [directId, setDirectId] = useState<number | null>(null);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  // Qual conversa está aberta agora, para o aviso de mensagem nova não marcar a bolinha nela.
  const openRef = useRef<number | null>(null);
  const voice = useVoice(socket);
  // A folha do Colorir que um amigo mandou por link ('#colorir=<id>'; ver colorir/juntos.ts).
  const [folhaDoAmigo, setFolhaDoAmigo] = useState<string | null>(null);
  useEffect(() => {
    const conferir = () => {
      const id = pegarConviteDoColorir();
      if (id) setFolhaDoAmigo(id);
    };
    conferir();
    const aoMudar = () => colorirDoEndereco() && conferir();
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);
  // O Modo LAN abre pelo endereço ('#modo-lan' ou o link '#lan=<id>' que um amigo mandou; ver modoLan.ts).
  // Desde 04/12/2026, também pelo botão da sala de voz (o convite direto, EVENTO_DO_LAN) e pelo cartão do convite.
  const [pedidoLan, setPedidoLan] = useState<PedidoDoLan | null>(() => lanDoEndereco());
  /** Cada pedido novo remonta a janela, mesmo chamando a mesma pessoa de novo. */
  const [vezDoLan, setVezDoLan] = useState(0);
  const [conviteLan, setConviteLan] = useState<ConviteDeLan | null>(null);
  const pedidoLanRef = useRef(pedidoLan);
  pedidoLanRef.current = pedidoLan;
  useEffect(() => {
    const pedir = (p: PedidoDoLan) => {
      // Até 4 pessoas (06/12/2026): com a janela do anfitrião aberta, chamar mais alguém é mais um lugar no mesmo jogo.
      if (p.papel === 'dono' && p.para && pedidoLanRef.current?.papel === 'dono') {
        window.dispatchEvent(new CustomEvent(EVENTO_DO_LUGAR, { detail: p.para }));
        return;
      }
      setPedidoLan(p);
      setVezDoLan((v) => v + 1);
    };
    const aoMudar = () => {
      const p = lanDoEndereco();
      if (p) pedir(p);
    };
    const doBotao = (e: Event) => pedir((e as CustomEvent<PedidoDoLan>).detail);
    window.addEventListener('hashchange', aoMudar);
    window.addEventListener(EVENTO_DO_LAN, doBotao);
    return () => {
      window.removeEventListener('hashchange', aoMudar);
      window.removeEventListener(EVENTO_DO_LAN, doBotao);
    };
  }, []);
  const fecharLan = useCallback(() => {
    setPedidoLan(null);
    if (lanDoEndereco()) history.replaceState(null, '', window.location.pathname + window.location.search);
  }, []);
  const onLogoutRef = useRef(onLogout);
  onLogoutRef.current = onLogout;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;

  useEffect(() => rememberView(view), [view]);

  // As mensagens pré-carregadas servem uma vez só: depois que a conversa nasceu com elas, apaga a cópia
  // para quem voltar a este canal mais tarde buscar o que chegou nesse meio-tempo.
  useEffect(() => {
    if (preCarregado) setPreCarregado(null);
  }, [preCarregado]);

  // Mensagens não lidas das conversas privadas: a bolinha do ícone de conversas.
  const [unreadTick, setUnreadTick] = useState(0);
  useEffect(() => subscribeUnread(() => setUnreadTick((n) => n + 1)), []);
  // Só depois que a lista chega: com ela vazia (logo ao abrir), a limpeza apagaria tudo o que já foi lido.
  useEffect(() => {
    if (directs.length > 0) forgetMissing(directs.map((c) => c.id));
  }, [directs]);
  const unreadDirects = countUnread(directs);
  void unreadTick; // só para a tela redesenhar quando algo é marcado como lido

  // O número vermelho no ícone do Syden soma o que é dirigido a você: conversas diretas por ler e
  // menções ao seu nome. Aqui entra a parte das diretas; as menções se contam sozinhas ao chegarem.
  useEffect(() => definirDiretasNaoLidas(unreadDirects), [unreadDirects]);
  const [avisosTick, setAvisosTick] = useState(0);
  useEffect(() => assinar(() => setAvisosTick((n) => n + 1)), []);
  void avisosTick;

  /**
   * As menções de um canal somem quando a pessoa está de fato olhando para ele: canal aberto E janela
   * na frente. Não basta o canal estar selecionado — com o Syden minimizado ou em outra aba, a menção
   * tem que continuar acesa, que é justamente quando ela serve para alguma coisa.
   */
  useEffect(() => {
    if (selectedId === null) return;
    const limparSeOlhando = () => {
      if (document.hasFocus() && !document.hidden) limparMencoes(selectedId);
    };
    limparSeOlhando();
    window.addEventListener('focus', limparSeOlhando);
    document.addEventListener('visibilitychange', limparSeOlhando);
    return () => {
      window.removeEventListener('focus', limparSeOlhando);
      document.removeEventListener('visibilitychange', limparSeOlhando);
    };
  }, [selectedId]);
  /**
   * A lista de bloqueados chega ao entrar e se atualiza sozinha.
   *
   * Precisa vir CEDO: se a tela desenhar a conversa antes da lista chegar, a mensagem de quem foi
   * bloqueado pisca na frente da pessoa antes de sumir — que é exatamente o que ela bloqueou para
   * não ver. Por isso o pedido sai no primeiro desenho, sem esperar nada.
   */
  useEffect(() => {
    void carregarBloqueios();
  }, []);

  useEffect(() => {
    if (!user.isAdmin) return;
    const contar = () =>
      void api<{ denuncias: { status: string }[] }>('/api/reports').then((r) => setDenunciasAbertas(r.denuncias.filter((d) => d.status === 'aberta').length), console.error);
    contar();
    window.addEventListener('syden:denuncia-resolvida', contar);
    return () => window.removeEventListener('syden:denuncia-resolvida', contar);
  }, [user.isAdmin]);

  useEffect(() => {
    if (!socket) return;
    const aoMudar = (lista: { userId: number }[]) => guardarBloqueados(lista.map((b) => b.userId));
    socket.on('bloqueios:mudou', aoMudar);
    return () => {
      socket.off('bloqueios:mudou', aoMudar);
    };
  }, [socket]);

  const community = communities.find((c) => c.id === visivelId);

  /**
   * O que vai no lugar da barra lateral agora. A regra mora fora daqui, com a tabela de casos e o
   * histórico dos dois jeitos pelos quais ela já errou: ver web/src/lugarDaBarra.ts.
   */
  const naBarra = lugarDaBarra({
    comunidadeNaTela: Boolean(community),
    listaChegou: !loadingCommunities,
    quantas: communities.length,
  });

  /**
   * O espaço de boas-vindas da comunidade aberta.
   *
   * ELE ABRE SOZINHO UMA VEZ SÓ, e quem decide é o servidor: `jaViu` vem de lá porque a mesma pessoa
   * entrando pelo computador do trabalho não pode receber as boas-vindas de novo. Guardar isso no
   * navegador daria certo até o dia em que alguém trocasse de máquina.
   *
   * Depois disso, a tela continua alcançável pelo botão de início da comunidade — quem quiser rever o
   * recado não precisa apagar nada.
   */
  const [boasVindas, setBoasVindas] = useState<DadosDeBoasVindas | null>(null);
  const [mostrandoBoasVindas, setMostrandoBoasVindas] = useState(false);
  // Muda quando quem administra salva as boas-vindas (o servidor avisa a comunidade): o salão relê o recado e
  // quem o dá, sem ninguém recarregar a página.
  const [versaoDasBoasVindas, setVersaoDasBoasVindas] = useState(0);
  useEffect(() => {
    if (!socket) return;
    const aoMudar = ({ communityId }: { communityId: number }) => {
      if (communityId === visivelId) setVersaoDasBoasVindas((v) => v + 1);
    };
    socket.on('boas-vindas:mudou', aoMudar);
    return () => {
      socket.off('boas-vindas:mudou', aoMudar);
    };
  }, [socket, visivelId]);

  useEffect(() => {
    if (visivelId === null) {
      setBoasVindas(null);
      return;
    }
    let valeu = true;
    void api<DadosDeBoasVindas>(`/api/communities/${visivelId}/boas-vindas`)
      .then((dados) => {
        if (!valeu) return;
        setBoasVindas(dados);
        // Só abre sozinho quando há o que mostrar E a pessoa nunca viu. Comunidade que não montou o
        // espaço continua abrindo direto nos canais, como sempre foi.
        if (dados.boasVindas && !dados.jaViu) setMostrandoBoasVindas(true);
      })
      // Falhar aqui não pode atrapalhar: quem entrou quer conversar, não ver uma tela de aviso.
      .catch(() => {});
    return () => {
      valeu = false;
    };
  }, [visivelId, versaoDasBoasVindas]);
  const openDirect = directs.find((c) => c.id === directId);
  // A conversa privada aberta vira um "canal" para a tela de conversa poder ser a mesma dos canais de texto.
  const directAsChannel: Channel | undefined = openDirect && {
    id: openDirect.id,
    communityId: null,
    name: directName(openDirect, user.id, t),
    type: 'dm',
    position: 0,
    createdBy: openDirect.createdBy,
  };
  openRef.current = view === 'direct' ? directId : null;
  const voiceMembers = visivelId === null ? [] : (voiceByCommunity[visivelId] ?? []);
  // A SALA DE VOZ CONTINUA NA TELA COM A CONVERSA ABERTA (relato dele, 02/11/2026: "quando eu vou falar com alguém no
  // chat, eu saio da sala"). A chamada nunca caía, mas o palco sumia e sobrava só o painel do canto, e isso se lê como
  // ter saído. Na conversa, o palco da sala fica em cima, como o da chamada privada. A sala pode ser de outra comunidade:
  // a gente dela e a comunidade vêm de voiceByCommunity.
  const [comunidadeDaSala, genteDaSala] = (() => {
    if (voice.channelId === null || directs.some((c) => c.id === voice.channelId)) return [null, []] as const;
    const achada = Object.entries(voiceByCommunity).find(([, gente]) => gente.some((m) => m.channelId === voice.channelId));
    return achada ? ([Number(achada[0]), achada[1].filter((m) => m.channelId === voice.channelId)] as const) : [null, []] as const;
  })();
  // Há um palco de chamada em cima da conversa privada aberta (o da própria conversa, ou o da sala de voz em que estou).
  const chamadaNaConversa = Boolean(directAsChannel) && (voice.channelId === directAsChannel?.id || (comunidadeDaSala !== null && voice.channelId !== null));
  // Quem está na sala de voz em que estou, para a janela dos dados oferecer "quem começa?" e "times" (pessoasNaSala.ts).
  useEffect(() => {
    definirPessoasNaSala(genteDaSala.map((m) => nomeDe({ userId: m.userId, username: m.username, nomeDeExibicao: m.nomeDeExibicao })));
  });
  const onlineHere = presence.filter((p) => members.has(p.id));
  const myStatus = presence.find((p) => p.id === user.id)?.status ?? loadMyStatus();

  function setMyStatus(status: PresenceStatus) {
    saveMyStatus(status);
    socket?.emit('presence:set', status);
  }

  const reloadCommunities = useCallback(async () => {
    const list = await api<Community[]>('/api/communities');
    setCommunities(list);
    setCommunityId((current) => (list.some((c) => c.id === current) ? current : (list[0]?.id ?? null)));
    setLoadingCommunities(false);
    return list;
  }, []);

  useEffect(() => {
    reloadCommunities().catch(console.error);
  }, [reloadCommunities]);

  useEffect(() => {
    api<DirectChannel[]>('/api/direct').then(setDirects, console.error);
  }, []);

  /** Abre uma conversa privada (vindo da lista ou do menu de alguém) e troca a barra lateral para ela. */
  function openConversation(conversa: DirectChannel) {
    markRead(conversa.id, conversa.lastMessageId);
    setDirects((list) => (list.some((c) => c.id === conversa.id) ? list : [conversa, ...list]));
    setView('direct');
    setDirectId(conversa.id);
    setShowUsage(false);
    setPainel(null);
    setMobileChannels(false);
  }

  /** O clique numa notificação (da página ou do sw.js): a conversa privada, o canal, ou só a comunidade (channelId null). */
  async function abrirDestino({ communityId: id, channelId }: Destino) {
    setShowUsage(false);
    setPainel(null);
    try {
      if (id === null) {
        let conversa = directsRef.current.find((c) => c.id === channelId);
        if (!conversa) {
          const lista = await api<DirectChannel[]>('/api/direct');
          setDirects(lista);
          conversa = lista.find((c) => c.id === channelId);
        }
        if (conversa) openConversation(conversa);
        return;
      }
      // pode não ser mais membro de lá (o aviso ficou na tela): aí não vai a lugar nenhum
      if (!(await reloadCommunities()).some((c) => c.id === id)) return;
      if (channelId !== null) return setIrParaCanal({ communityId: id, channelId });
      setView('community');
      setCommunityId(id);
    } catch (e) {
      console.error(e);
    }
  }
  const abrirDestinoRef = useRef(abrirDestino);
  abrirDestinoRef.current = abrirDestino;
  useEffect(() => aoClicarNoAviso((d) => void abrirDestinoRef.current(d)), []);
  // O aviso com o Syden fechado (push.ts): renova a inscrição deste aparelho e conta ao servidor quando a pessoa está aqui.
  useEffect(() => void renovarAvisoFechado(loggedUser.id).catch(console.error), [loggedUser.id]);
  useEffect(() => (socket ? contarSeEstouAqui(socket) : undefined), [socket]);

  /** "Enviar mensagem" no menu de alguém: abre a conversa que já existe, ou começa uma. */
  async function startConversation(userId: number) {
    try {
      openConversation(await api<DirectChannel>('/api/direct', { method: 'POST', body: { userIds: [userId] } }));
    } catch (e) {
      setNotice((e as Error).message);
    }
  }

  // Chegou por um link de convite (?convite=xxxx): mostra a comunidade e PERGUNTA antes de entrar (ver
  // ConviteParaComunidade.tsx). Quem já participa (o próprio link de quem convidou, ou quem acabou de criar a conta
  // por ele) não vê pergunta nenhuma: se o link era de uma sala, vai até ela.
  const [notice, setNotice] = useState<string | null>(null);
  const [previaDoConvite, setPreviaDoConvite] = useState<PreviaDoConvite | null>(null);
  const [entrandoPeloConvite, setEntrandoPeloConvite] = useState(false);
  const [erroDoConvite, setErroDoConvite] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingInviteCode) return;
    api<PreviaDoConvite>(`/api/convite/${encodeURIComponent(pendingInviteCode)}`).then(
      async (previa) => {
        if (!previa.jaParticipa) return setPreviaDoConvite(previa);
        if (!pendingInviteChannel) {
          // Já participa e o link é da comunidade: vai até ela.
          setView('community');
          setCommunityId(previa.id);
          return;
        }
        await reloadCommunities().catch(() => null);
        setIrParaCanal({ communityId: previa.id, channelId: pendingInviteChannel });
      },
      (error) => setNotice((error as Error).message),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingInviteCode, pendingInviteVez]);

  // "Agora não": volta para onde estava, sem entrar. O link já saiu do endereço (App.tsx), então não pergunta de novo.
  const fecharConviteDeComunidade = useCallback(() => {
    setPreviaDoConvite(null);
    setErroDoConvite(null);
  }, []);

  async function entrarPeloLinkDeConvite() {
    if (!pendingInviteCode) return;
    setEntrandoPeloConvite(true);
    setErroDoConvite(null);
    try {
      const community = await api<Community>('/api/communities/join', { method: 'POST', body: { code: pendingInviteCode } });
      setPreviaDoConvite(null);
      setNotice(t('Você entrou em {nome}.', { nome: community.name }));
      await afterCommunityChange(community);
      if (pendingInviteChannel) setIrParaCanal({ communityId: community.id, channelId: pendingInviteChannel });
    } catch (error) {
      // Entrou por outra aba ou aparelho enquanto esta perguntava: é o mesmo que ter entrado aqui.
      if (error instanceof ApiError && error.status === 409 && previaDoConvite) {
        const entrada = previaDoConvite;
        const lista = await reloadCommunities().catch(() => null);
        const dela = lista?.find((c) => c.id === entrada.id);
        if (dela) {
          setPreviaDoConvite(null);
          await afterCommunityChange(dela);
          if (pendingInviteChannel) setIrParaCanal({ communityId: dela.id, channelId: pendingInviteChannel });
          return;
        }
      }
      setErroDoConvite((error as Error).message);
    } finally {
      setEntrandoPeloConvite(false);
    }
  }

  useEffect(() => {
    // O token é lido a cada tentativa de conexão, e não uma vez só: trocar a senha ou sair dos outros
    // aparelhos emite um token novo, e a reconexão precisa usar o novo, não o que estava aqui guardado.
    const s = io(API_URL, { auth: (pronto) => pronto({ token: loadToken() ?? token }) });
    let jaConectou = false;
    s.on('connect', () => {
      setOnline(true);
      // De volta depois de cair (o computador dormiu, a internet caiu): o que mudou nas comunidades enquanto isso
      // ('comunidades:mudou', 'member:removed') não chegou, e a lista relê. Na primeira conexão, ela já veio.
      if (jaConectou) void reloadCommunities().catch(console.error);
      jaConectou = true;
      // As chamadas das conversas: o servidor manda de novo as abertas, e as que acabaram com o socket caído não ficam na
      // tela como "Entrar na chamada" (revisão de 02/11/2026).
      setChamadas({});
      // O servidor sempre começa te vendo como "online"; se você tinha escolhido outro status, reafirma.
      const saved = loadMyStatus();
      if (saved !== 'online') s.emit('presence:set', saved);
    });
    s.on('disconnect', (reason) => {
      setOnline(false);
      // O servidor só derruba a conexão de propósito quando a conta foi excluída; nos outros casos, reconecta.
      // Ou quando ela foi BARRADA (banida, o tempo do dia acabou: ver protecao.ts) — aí a tela vira a da barreira.
      if (reason === 'io server disconnect') {
        api<User>('/api/me').then(
          (eu) => (eu.barreira ? avisarBarreira(eu.barreira) : s.connect()),
          (error) => (error instanceof ApiError && error.status === 401 ? onLogoutRef.current() : s.connect()),
        );
      }
    });
    s.on('connect_error', (error) => {
      setOnline(false);
      if (error.message === 'unauthorized') onLogoutRef.current();
      if (error.message === 'barreira') void api<User>('/api/me').then((eu) => avisarBarreira(eu.barreira ?? null), () => {});
    });
    s.on('barreira', (barreira: Barreira) => avisarBarreira(barreira));
    // O responsável mudou alguma regra (ou ligou, ou desligou): quem depende delas relê (a chamada, as configurações).
    s.on('protecao:mudou', () => window.dispatchEvent(new Event('syden:protecao')));
    // OS AVISOS QUE NINGUÉM OUVIA (auditoria de 17/10/2026): o servidor mandava e a tela só mudava ao recarregar. Cada um
    // vira um evento da janela, e a tela interessada (fora daqui, sem o socket) escuta o seu.
    s.on('amigos:mudou', () => window.dispatchEvent(new Event('syden:amigos')));
    s.on('recurso:novo', () => window.dispatchEvent(new Event('syden:recursos')));
    s.on('karaoke:deleted', (d: { id: number; communityId: number }) => window.dispatchEvent(new CustomEvent('syden:karaoke-apagada', { detail: d })));
    s.on('report:new', ({ abertas }: { abertas: number }) => {
      setDenunciasAbertas(abertas);
      window.dispatchEvent(new Event('syden:denuncias'));
    });
    s.on('presence', setPresence);
    // Conversas privadas: entram, mudam de nome/gente ou somem da lista na hora.
    const upsertDirect = (conversa: DirectChannel) =>
      setDirects((list) => [conversa, ...list.filter((c) => c.id !== conversa.id)]);
    s.on('direct:created', upsertDirect);
    s.on('direct:updated', (conversa: DirectChannel) => {
      if (conversa.members) upsertDirect(conversa);
      else void api<DirectChannel[]>('/api/direct').then(setDirects, console.error);
    });
    s.on('direct:removed', ({ id }: { id: number }) => {
      setDirects((list) => list.filter((c) => c.id !== id));
      setDirectId((current) => (current === id ? null : current));
    });
    // Mensagem nova numa conversa privada: atualiza a prévia e sobe ela para o topo da lista.
    s.on('message:new', (message: Message & { communityId: number | null }) => {
      if (message.communityId !== null) return;
      // Conversa que não está na lista: foi apagada deste lado ("Apagar conversa") e a mensagem nova a traz de volta,
      // só com o que veio depois. Quem sabe disso é o servidor; relê-se a lista.
      if (!directsRef.current.some((c) => c.id === message.channelId)) {
        void api<DirectChannel[]>('/api/direct').then(setDirects, console.error);
        return;
      }
      setDirects((list) => {
        const conversa = list.find((c) => c.id === message.channelId);
        if (!conversa) return list;
        const atualizada = {
          ...conversa,
          lastMessage: message.content,
          lastMessageAt: message.createdAt,
          lastMessageId: message.id,
          // o que ela traz fora do texto, para a prévia da lista (previaDaConversa, em DirectList.tsx)
          lastMessageAnexos: message.attachments.length,
          lastMessageFigurinha: message.attachments.some((a) => a.figurinha === 1),
          lastMessageAudio: eAudio(message),
          lastMessageEnquete: message.poll?.question ?? null,
        };
        if (openRef.current === message.channelId) markRead(message.channelId, message.id);
        return [atualizada, ...list.filter((c) => c.id !== message.channelId)];
      });
    });
    s.on('voice:state', ({ communityId: id, members: list }: { communityId: number; members: VoiceMember[] }) =>
      setVoiceByCommunity((current) => ({ ...current, [id]: list })),
    );
    s.on('channel:created', ({ depoisDe, ...channel }: Channel & { depoisDe?: number }) =>
      setChannels((list) => {
        // Conversa privada não entra na lista de canais da comunidade (ela tem lista própria).
        if (list.some((c) => c.id === channel.id) || channel.communityId === null || !isOpenCommunity(channel.communityId)) return list;
        // A sala temporária entra logo abaixo da sala que a criou (ver server/src/salas-temporarias.ts).
        const origem = depoisDe === undefined ? -1 : list.findIndex((c) => c.id === depoisDe);
        return origem < 0 ? [...list, channel] : [...list.slice(0, origem + 1), channel, ...list.slice(origem + 1)];
      }),
    );
    s.on('channel:updated', (channel: Channel) =>
      setChannels((list) => list.map((c) => (c.id === channel.id ? channel : c))),
    );
    s.on('channel:deleted', ({ id }: { id: number }) => {
      setChannels((list) => list.filter((c) => c.id !== id));
      if (voiceRef.current.channelId === id) voiceRef.current.leave();
    });
    // Nome ou imagem da comunidade mudou (por você ou por outro administrador).
    s.on('community:updated', (updated: Pick<Community, 'id' | 'name' | 'iconVersion' | 'niveisLigados' | 'contadores'>) =>
      setCommunities((list) =>
        list.map((c) =>
          c.id === updated.id
            ? {
                ...c,
                name: updated.name,
                iconVersion: updated.iconVersion,
                // Ligar os níveis faz a entrada do Ranking aparecer para todo mundo, sem recarregar.
                ...(updated.niveisLigados !== undefined ? { niveisLigados: updated.niveisLigados } : {}),
                // E escolher os contadores muda a faixa do alto da lista de todo mundo (ver Contadores.tsx).
                ...(updated.contadores !== undefined ? { contadores: updated.contadores } : {}),
              }
            : c,
        ),
      ),
    );
    // Advertência e silêncio aplicados a você por quem administra: o aviso é só seu (ver ModeracaoDaPessoa.tsx).
    s.on('advertencia', ({ comunidade, motivo }: { communityId: number; comunidade: string; motivo: string }) =>
      setNotice(t('Você recebeu uma advertência em {comunidade}: {motivo}', { comunidade, motivo })),
    );
    s.on('silencio', ({ comunidade, ate }: { communityId: number; comunidade: string; ate: string | null }) =>
      setNotice(
        ate
          ? t('Você está em silêncio em {comunidade} até {hora}.', {
              comunidade,
              hora: new Date(ate).toLocaleString(idiomaAtual(), { dateStyle: 'short', timeStyle: 'short' }),
            })
          : t('Seu silêncio em {comunidade} acabou.', { comunidade }),
      ),
    );
    // O lembrete que você pediu numa mensagem (ver Lembrete.tsx): aviso na faixa e, se o Syden não estiver
    // na frente e as notificações estiverem ligadas, também do sistema — é para isso que se pede lembrete.
    s.on('lembrete', ({ autor, trecho, channelId, communityId }: { autor: string; trecho: string; channelId: number; communityId: number | null }) => {
      const texto = t('Lembrete — {autor}: {trecho}', { autor, trecho });
      setNotice(texto);
      if (!document.hasFocus()) notificar(t('Lembrete'), { body: `${autor}: ${trecho}`, tag: `lembrete-${channelId}` }, () => abrirDestinoRef.current({ communityId, channelId }));
    });
    // Chamaram você para a voz: o cartão no canto e, com o Syden atrás de outra janela, a notificação do sistema — que só
    // traz o Syden para a frente; entrar é no botão do cartão, de propósito (a voz precisa do clique para tocar o som).
    // Em "ocupado", só o cartão.
    // Convidaram você para um quarto privado: o cartão no canto, e a tela de Amigos relê (é lá que o convite fica).
    // Chamaram você para o Modo LAN pela sala de voz: o cartão no canto; ele some se quem chamou desistir ou se você
    // respondeu noutro aparelho.
    s.on('lan:convite', (convite: ConviteDeLan) => setConviteLan(convite));
    s.on('lan:convite-fim', ({ id }: { id: string }) => setConviteLan((c) => (c?.id === id ? null : c)));
    s.on('quarto:convite', (convite: ConviteDeQuarto) => {
      setConviteQuarto(convite);
      window.dispatchEvent(new Event('syden:amigos'));
    });
    s.on('voice:convite', (convite: ConviteRecebido) => {
      setConviteVoz(convite);
      if (document.hasFocus() || loadMyStatus() === 'ocupado') return;
      notificar(t('{quem} chama você para a voz', { quem: isolar(nomeDe(convite.de)) }), { body: `${convite.sala} · ${convite.comunidade}`, tag: `voz-${convite.channelId}` }, () => {});
    });
    // A LIGAÇÃO NA CONVERSA PRIVADA (02/11/2026). Quem está em cada chamada; o toque (menos para quem já está nela); e a
    // recusa: a minha, vinda de outra aba, para o toque daqui; a do outro lado, numa conversa de duas pessoas, vira aviso.
    s.on('chamada:estado', ({ channelId, members }: { channelId: number; members: VoiceMember[] }) =>
      setChamadas((antes) => ({ ...antes, [channelId]: members })),
    );
    s.on('chamada:tocando', (chamada: ChamadaTocando) => {
      if (voiceRef.current.channelId === chamada.channelId) return;
      setTocando(chamada);
      if (document.hasFocus() || loadMyStatus() === 'ocupado') return;
      avisoDoToqueRef.current = notificar(t('{quem} está ligando', { quem: isolar(nomeDe(chamada.de)) }), { tag: `chamada-${chamada.channelId}` }, () => {});
    });
    s.on('chamada:recusada', ({ channelId, userId }: { channelId: number; userId: number }) => {
      if (userId === loggedUser.id) return setTocando((agora) => (agora?.channelId === channelId ? null : agora));
      const conversa = directsRef.current.find((c) => c.id === channelId);
      const quem = conversa?.members.find((m) => m.id === userId);
      if (voiceRef.current.channelId === channelId && conversa && conversa.members.length <= 2 && quem) {
        setNotice(t('{quem} recusou a chamada', { quem: isolar(nomeDe(quem)) }));
        setChamandoEm((agora) => (agora === channelId ? null : agora));
      }
    });
    // Liguei, e o servidor tocou para alguém: o chamando começa (o efeito dele, mais abaixo, o para).
    s.on('chamada:chamando', ({ channelId }: { channelId: number }) => {
      if (voiceRef.current.channelId === channelId) setChamandoEm(channelId);
    });
    // Entrou gente demais pelos convites, e o Syden os pausou: quem administra fica sabendo (server/src/pausa-dos-convites.ts).
    s.on('convites:pausados', ({ comunidade, ate, quantos }: { communityId: number; comunidade: string; ate: string; quantos: number }) =>
      setNotice(
        t('{n} pessoas entraram em {comunidade} em 10 minutos. Os convites estão em pausa até {hora}; dá para reabrir em Configurações → Membros.', {
          n: quantos,
          comunidade,
          hora: new Date(ate).toLocaleTimeString(idiomaAtual(), { hour: '2-digit', minute: '2-digit' }),
        }),
      ),
    );
    // Subiu de nível: o aviso é só seu, na faixa de avisos, e não na conversa dos outros (ver niveis.ts).
    s.on('nivel:subiu', ({ nivel }: { communityId: number; nivel: number }) =>
      setNotice(t('Você chegou ao nível {nivel}!', { nivel })),
    );
    // Quem administra trocou o código: o link de convite de todo mundo passa a ser o novo.
    s.on('community:invite', ({ id, inviteCode }: { id: number; inviteCode: string }) =>
      setCommunities((list) => list.map((c) => (c.id === id ? { ...c, inviteCode } : c))),
    );
    s.on('community:deleted', ({ id }: { id: number }) => setCommunities((list) => list.filter((c) => c.id !== id)));
    // Você passou a participar de uma comunidade, aqui ou noutra aba ou aparelho (entrou pelo convite no navegador com o
    // app aberto, criou uma no celular): a lista relê, sem levar esta tela para lá. Antes, o app só a via reabrindo.
    s.on('comunidades:mudou', () => void reloadCommunities().catch(console.error));
    // Um administrador te puxou para outra sala de voz: o app entra nela sozinho, como no Discord.
    s.on('voice:move', ({ channelId: to }: { channelId: number }) => {
      setSelectedId(to);
      setShowUsage(false);
      setPainel(null);
      setMobileChannels(false);
      void voiceRef.current.join(to);
    });
    // Removido (ou saiu por outra aba) de uma comunidade: ela some da coluna.
    s.on('member:removed', ({ communityId: id, userId }: { communityId: number; userId: number }) => {
      if (userId === loggedUser.id) setCommunities((list) => list.filter((c) => c.id !== id));
    });
    const unsync = syncDirectory(s);
    const desligarDigitacao = ligarDigitacao(s, loggedUser.id);
    const desligarStatusDasSalas = ligarStatusDasSalas(s);
    setSocket(s);
    return () => {
      unsync();
      desligarDigitacao();
      desligarStatusDasSalas();
      s.disconnect();
    };
  }, [token, loggedUser.id]);

  // A comunidade aberta muda: recarrega membros, emojis, sons e canais dela.
  const openCommunityRef = useRef<number | null>(communityId);
  openCommunityRef.current = communityId;
  const isOpenCommunity = (id: number) => openCommunityRef.current === id;

  useEffect(() => {
    rememberCommunity(communityId);
    if (communityId === null) {
      clearDirectory();
      setChannels([]);
      setSelectedId(null);
      setVisivelId(null);
      return;
    }
    setShowUsage(false);
    setPainel(null);
    setMobileChannels(true); // troca de comunidade: mostra a lista de canais dela, não a conversa da anterior

    // Trocar de comunidade é uma troca só: em vez de cada pedaço entrar na tela quando fica pronto
    // (membros, depois canais, depois as mensagens), a tela anterior fica de pé até TUDO chegar, e aí
    // troca de uma vez. São duas idas ao servidor porque as mensagens dependem de saber o canal.
    let cancelado = false;
    setTrocando(true);
    void (async () => {
      try {
        const [dados, lista] = await Promise.all([
          buscarComunidade(communityId),
          api<Channel[]>(`/api/communities/${communityId}/channels`),
        ]);
        const primeiro = lista.find((c) => c.type === 'text');
        const mensagens = primeiro ? await api<Message[]>(`/api/channels/${primeiro.id}/messages`).catch(() => null) : null;
        if (cancelado || openCommunityRef.current !== communityId) return;
        aplicarComunidade(dados);
        setVisivelId(communityId);
        setChannels(lista);
        setSelectedId(primeiro?.id ?? null);
        setPreCarregado(primeiro && mensagens ? { channelId: primeiro.id, mensagens } : null);
      } catch (e) {
        console.error(e);
      } finally {
        if (!cancelado) setTrocando(false);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [communityId]);

  // Notificação do Windows para mensagens novas de outras pessoas, quando o Syden não está à vista
  // ou a mensagem é de outro canal. Clicar leva direto ao canal.
  const channelsRef = useRef(channels);
  channelsRef.current = channels;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  useEffect(() => {
    if (!socket) return;
    const onMessage = (message: Message & { communityId: number | null }) => {
      if (message.author.id === loggedUser.id) return;

      // Menção ao seu nome (ou @todos) num canal que você não está olhando: acende o número no ícone.
      // Se você está com o canal aberto e na frente da tela, não há o que avisar — você já está vendo.
      const olhando = document.hasFocus() && !document.hidden && selectedIdRef.current === message.channelId;
      // Só em canal de comunidade: conversa direta já conta como não lida, e contaria duas vezes.
      const emComunidade = message.communityId !== null;
      if (emComunidade && !olhando && mencionaVoce(message.content, loggedUser.username)) marcarMencao(message.channelId);

      notifyMessage(message);
    };
    const notifyMessage = (message: Message & { communityId: number | null }) => {
      const here = message.communityId !== null && isOpenCommunity(message.communityId);
      const aberta = message.communityId === null ? openRef.current : here ? selectedIdRef.current : null;
      const lookingAtIt = document.hasFocus() && !document.hidden && aberta === message.channelId;
      if (lookingAtIt) return;
      const channel = here ? channelsRef.current.find((c) => c.id === message.channelId) : undefined;
      // Mensagem sem texto (só arquivo ou enquete) precisa de uma descrição na notificação.
      const text =
        message.content ||
        (message.poll
          ? t('Enquete: {pergunta}', { pergunta: message.poll.question })
          : eAudio(message)
            ? t('Mensagem de áudio')
          : message.attachments.length > 0
            ? t('Mandou um arquivo')
            : '');
      // O NOME DO CANAL PASSA POR nomeDeCanal(), e isso vale até aqui. A notificação do Windows é
      // desenhada pelo sistema, com o idioma do Syden dentro dela: em árabe, `#` solto antes de um
      // nome latino ia para o outro lado e o título dizia `combinados#`. Ver web/src/bidi.ts.
      const titulo =
        message.communityId === null
          ? nomeDe(message.author)
          : t('{quem} em {canal}', {
              quem: isolar(nomeDe(message.author)),
              canal: channel ? nomeDeCanal(channel.name, channel.type === 'text') : t('um canal'),
            });
      // a tag: várias mensagens seguidas do mesmo canal viram uma notificação só
      notificar(titulo, { body: text.length > 140 ? `${text.slice(0, 140)}…` : text, tag: `channel-${message.channelId}` }, () =>
        abrirDestinoRef.current({ communityId: message.communityId, channelId: message.channelId }),
      );
    };
    socket.on('message:new', onMessage);
    return () => {
      socket.off('message:new', onMessage);
    };
  }, [socket, loggedUser.id]);

  /**
   * A festa de quando uma ideia sua é acolhida. Ela chega por dois caminhos: pelo aviso ao vivo, se
   * você estiver com o Syden aberto na hora do joinha, e pela lista de pendentes ao entrar — assim
   * quem estava offline também vê o confete, uma vez só.
   */
  useEffect(() => {
    if (!socket) return;
    const aoAcolher = (ideia: { id: number; content: string }) =>
      setComemorar((fila) => (fila.some((i) => i.id === ideia.id) ? fila : [...fila, ideia]));
    socket.on('suggestion:accepted', aoAcolher);
    void api<{ id: number; content: string }[]>('/api/suggestions/celebrations')
      .then((lista) => lista.length > 0 && setComemorar((fila) => [...fila, ...lista.filter((i) => !fila.some((f) => f.id === i.id))]))
      .catch(() => {})
      .finally(() => setFestasConferidas(true));
    return () => {
      socket.off('suggestion:accepted', aoAcolher);
    };
  }, [socket]);

  // O aniversário é conferido ao abrir o Syden, pelo dia do aparelho; o ano já visto vem do servidor.
  useEffect(() => {
    void api<{ mes: number | null; dia: number | null; parabensVistoEm?: number | null }>('/api/me/aniversario')
      .then((a) => setAniversarioHoje(ehAniversarioHoje(a.mes, a.dia) && a.parabensVistoEm !== new Date().getFullYear()))
      .catch(() => {});
  }, []);
  function fecharFestaDoSyden() {
    setFestaDoSyden(false);
    updateSettings({ festaDoSydenVistaEm: new Date().getFullYear() });
  }
  function fecharParabens() {
    setAniversarioHoje(false);
    void api('/api/me/aniversario/parabens-visto', { method: 'POST', body: { ano: new Date().getFullYear() } }).catch(() => {});
  }

  /**
   * A fila da tela de destaque. É buscada ao abrir o Syden porque é aí que o servidor confere se a pessoa
   * passou a ter direito a alguma insígnia — inclusive uma que ela ganhou enquanto estava com o app fechado.
   */
  useEffect(() => {
    void api<{ code: string }[]>('/api/me/itens/novidades')
      .then((itens) => setPorRevelar(itens.map((item) => item.code)))
      .catch(() => {});
  }, []);

  // As insígnias do fliperama chegam no fim de uma partida da sala (server/src/minijogos-routes.ts), depois do placar.
  useEffect(() => {
    if (!socket) return;
    const aoGanhar = ({ codigos }: { codigos: string[] }) =>
      setPorRevelar((fila) => [...fila, ...codigos.filter((c) => !fila.includes(c))]);
    socket.on('itens:novos', aoGanhar);
    return () => {
      socket.off('itens:novos', aoGanhar);
    };
  }, [socket]);

  /**
   * O código secreto (codigoSecreto.ts): achou, o servidor diz se a insígnia é nova, e a nova entra na mesma
   * fila da tela de destaque das outras — a revelação é a de sempre. Achar de novo não mostra nada.
   */
  useEffect(
    () =>
      escutarCodigoSecreto(() => {
        void api<{ novo: boolean }>('/api/me/codigo-secreto', { method: 'POST' })
          .then(({ novo }) => {
            if (novo) setPorRevelar((fila) => (fila.includes('codigo-secreto') ? fila : [...fila, 'codigo-secreto']));
          })
          .catch(() => {});
      }),
    [],
  );

  /**
   * Resgatar tira o item da fila e avisa o servidor, que marca como visto e põe a insígnia na vitrine.
   * Depois relê a comunidade aberta, como a comemoração faz, para a insígnia aparecer no perfil na hora.
   */
  function resgatar(code: string) {
    setPorRevelar((fila) => fila.filter((c) => c !== code));
    void api(`/api/me/itens/${encodeURIComponent(code)}/resgatar`, { method: 'POST' })
      .then(() => {
        if (communityId !== null) void loadDirectory(communityId);
      })
      .catch(() => {});
  }

  /** Fecha o cartão da festa e avisa o servidor, para o confete não cair de novo amanhã. */
  function fecharComemoracao(id: number) {
    setComemorar((fila) => fila.filter((i) => i.id !== id));
    void api(`/api/suggestions/${id}/celebrated`, { method: 'POST' }).catch(() => {});
    // A medalha é contada no perfil de quem teve a ideia: relê a comunidade aberta para ela aparecer
    // na hora, sem precisar recarregar o Syden.
    if (communityId !== null) void loadDirectory(communityId).catch(() => {});
  }

  // Teclas de atalho globais do app de desktop (mudo e ensurdecer), só durante uma chamada.
  useEffect(
    () =>
      desktopBridge?.onShortcut((action) => {
        const current = voiceRef.current;
        if (current.channelId === null) return;
        if (action === 'mute') void current.toggleMute();
        else void current.toggleDeafen();
      }),
    [],
  );

  // O canal aberto foi excluído (por você ou por outra pessoa): volta para o primeiro canal de texto.
  useEffect(() => {
    if (channels.length > 0 && !channels.some((c) => c.id === selectedId)) {
      setSelectedId(channels.find((c) => c.type === 'text')?.id ?? null);
    }
  }, [channels, selectedId]);

  // Painel de consumo é só para administradores; se alguém perder o cargo com ele aberto, a tela volta ao normal.
  /**
   * Modo sessão: assistir junto.
   *
   * Mora no Shell, e não dentro do palco, porque ele muda o LAYOUT DA PÁGINA — o vídeo cresce e a
   * conversa aparece ao lado. Dentro do palco só daria para mexer no que está dentro do palco.
   */
  const [sessao, setSessao] = useState(false);
  const chamadaDaConversa = useChamadaDaConversa();
  // AS PESSOAS NO CELULAR (20/11/2026): abaixo de 900 px a coluna de membros vira gaveta, aberta pelo botão do cabeçalho.
  const [pessoasNoCelular, setPessoasNoCelular] = useState(false);
  const telaEstreita = () => typeof matchMedia === 'function' && matchMedia('(max-width: 900px)').matches;
  // Trocou de canal, de comunidade ou de tela (inclusive pelo "Enviar mensagem" do perfil): a gaveta fecha.
  useEffect(() => setPessoasNoCelular(false), [selectedId, view, communityId]);

  /** Onde a sessão conversa: o primeiro canal de texto da comunidade, que é o geral em quase todas. */
  const canalDaSessao = channels.find((c) => c.type === 'text');

  /**
   * A AULA EM ANDAMENTO, e com ela o MODO SALA: só a chamada, a conversa ao lado e a faixa da aula no
   * alto — sem a coluna de comunidades, a lista de canais e a de membros. É o que o aluno que não é de
   * tecnologia precisa ver (pedido do professor de idiomas, 05/10/2026). Quem entrou só para a aula
   * (conta temporária) fica sempre nele; quem tem conta pode sair dele para o Syden inteiro.
   */
  const [aulaEmCurso, setAulaEmCurso] = useState<AulaEmCurso | null>(lerAulaEmCurso);
  const temporario = !!loggedUser.temporarioAte;
  const modoSala = aulaEmCurso !== null || temporario;

  // Com conta, pelo link: vira membro da turma (se ainda não era) e marca a aula para onde ir.
  useEffect(() => {
    if (!linkDaAula) return;
    api<AulaEmCurso>(`/api/aula/${encodeURIComponent(linkDaAula)}/entrar-com-conta`, { method: 'POST' }).then(
      async (destino) => {
        aoUsarLinkDaAula?.();
        guardarAulaEmCurso(destino);
        await reloadCommunities().catch(() => null);
        setAulaEmCurso(destino);
      },
      (error) => {
        aoUsarLinkDaAula?.();
        setNotice((error as Error).message);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkDaAula]);

  // A aula marcada: abre a comunidade, depois a sala, e entra na chamada — uma vez por aula.
  const aulaAplicada = useRef<string | null>(null);
  useEffect(() => {
    if (!aulaEmCurso) return;
    const chave = `${aulaEmCurso.communityId}:${aulaEmCurso.channelId}`;
    if (aulaAplicada.current === chave) return;
    if (communityId !== aulaEmCurso.communityId) {
      setView('community');
      setCommunityId(aulaEmCurso.communityId);
      return;
    }
    if (visivelId !== aulaEmCurso.communityId || !channels.some((c) => c.id === aulaEmCurso.channelId)) return;
    aulaAplicada.current = chave;
    setView('community');
    setSelectedId(aulaEmCurso.channelId);
    setSessao(true);
    if (voice.channelId !== aulaEmCurso.channelId) void voiceRef.current.join(aulaEmCurso.channelId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aulaEmCurso, communityId, visivelId, channels]);

  /**
   * O LINK DE UMA SALA: abre a comunidade, espera os canais dela chegarem e seleciona o canal. Numa sala
   * de voz, ABRE a sala e NÃO entra na chamada: entrar ligaria o microfone de quem só clicou num link,
   * e quem decide falar é a pessoa, no botão de entrar.
   */
  const [irParaCanal, setIrParaCanal] = useState<{ communityId: number; channelId: number } | null>(null);
  useEffect(() => {
    if (!irParaCanal) return;
    if (communityId !== irParaCanal.communityId || view !== 'community') {
      setView('community');
      setCommunityId(irParaCanal.communityId);
      return;
    }
    if (visivelId !== irParaCanal.communityId) return;
    if (!channels.some((c) => c.id === irParaCanal.channelId)) {
      // A LISTA PODE NÃO TER CHEGADO AINDA: numa aba nova, a comunidade lembrada já conta como visível
      // antes de os canais dela virem. Só depois de carregada a ausência quer dizer canal apagado (ou
      // de outra comunidade) — e aí fica na comunidade, sem inventar outro destino.
      if (trocando || channels.length === 0) return;
      setIrParaCanal(null);
      return;
    }
    setSelectedId(irParaCanal.channelId);
    setMobileChannels(false);
    setIrParaCanal(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [irParaCanal, communityId, visivelId, channels, view, trocando]);

  // O convite para a voz some quando perde o sentido: quem chamou saiu da sala, você já entrou nela, ou passaram 5 minutos.
  useEffect(() => {
    if (!conviteVoz) return;
    const quemChamou = voiceByCommunity[conviteVoz.communityId]?.find((m) => m.userId === conviteVoz.de.id);
    if (quemChamou?.channelId !== conviteVoz.channelId || voice.channelId === conviteVoz.channelId) return setConviteVoz(null);
    const relogio = window.setTimeout(() => setConviteVoz(null), 5 * 60_000);
    return () => window.clearTimeout(relogio);
  }, [conviteVoz, voiceByCommunity, voice.channelId]);

  // O TOQUE PARA quando perde o sentido: quem ligou desistiu (a chamada esvaziou), eu entrei nela (por esta ou outra
  // aba, que o chamada:estado conta), ou passaram 30 s. O relógio é um efeito à parte, preso só ao toque: junto com a
  // lista, cada mudança numa chamada (alguém ligou a câmera) o recomeçava, e o cartão tocava sem fim (achado da revisão).
  useEffect(() => {
    if (!tocando) return;
    const naChamada = chamadas[tocando.channelId] ?? [];
    if (naChamada.length === 0 || naChamada.some((m) => m.userId === user.id) || voice.channelId === tocando.channelId) setTocando(null);
  }, [tocando, chamadas, voice.channelId, user.id]);
  useEffect(() => {
    if (!tocando) return;
    const relogio = window.setTimeout(() => {
      setTocando(null);
      // Perdeu a ligação: é a hora em que o aviso do navegador mais faria falta.
      talvezPedirAviso();
    }, TEMPO_DO_TOQUE_MS);
    return () => window.clearTimeout(relogio);
  }, [tocando]);
  // No app, o ícone PISCA na barra de tarefas enquanto toca (o processo principal só pisca sem a janela em foco, e para
  // sozinho quando a pessoa abre o Syden). Nunca traz a janela: "a tela não interrompe". Em "Não perturbe", nada.
  useEffect(() => {
    if (!tocando || myStatus === 'ocupado' || !desktopBridge?.piscar) return;
    desktopBridge.piscar(true);
    return () => desktopBridge?.piscar?.(false);
  }, [tocando, myStatus]);

  // O CHAMANDO PARA quando o outro lado atendeu (alguém além de mim na chamada), eu saí dela, o outro recusou (no
  // socket, acima) ou passaram os mesmos 30 s do toque — depois disso o outro lado já não está tocando.
  useEffect(() => {
    if (chamandoEm === null) return;
    const naChamada = chamadas[chamandoEm] ?? [];
    if (voice.channelId !== chamandoEm || naChamada.some((m) => m.userId !== user.id)) setChamandoEm(null);
  }, [chamandoEm, chamadas, voice.channelId, user.id]);
  useEffect(() => {
    if (chamandoEm === null) return;
    sounds.chamando();
    const repete = window.setInterval(() => sounds.chamando(), 3000);
    const fim = window.setTimeout(() => setChamandoEm(null), TEMPO_DO_TOQUE_MS);
    return () => {
      window.clearInterval(repete);
      window.clearTimeout(fim);
    };
  }, [chamandoEm]);

  /** Liga (ou entra na chamada que já existe) na conversa; com vídeo, a câmera abre assim que a chamada conecta. */
  async function ligarNaConversa(channelId: number, comVideo: boolean) {
    talvezPedirAviso();
    const sala = await voice.join(channelId, true);
    if (sala === channelId && comVideo) await voice.toggleCamera();
  }

  async function atenderChamada(chamada: ChamadaTocando) {
    setTocando(null);
    const conversa = directs.find((c) => c.id === chamada.channelId);
    if (conversa) openConversation(conversa);
    await ligarNaConversa(chamada.channelId, false);
    if (conversa) return;
    // Fora da lista (eu tinha apagado a conversa, de duas pessoas ou de grupo): entrar na chamada a trouxe de volta no
    // servidor, e a lista relida a tem.
    const lista = await api<DirectChannel[]>('/api/direct').catch(() => null);
    const voltou = lista?.find((c) => c.id === chamada.channelId);
    if (lista) setDirects(lista);
    if (voltou) openConversation(voltou);
  }

  function recusarChamada(chamada: ChamadaTocando) {
    setTocando(null);
    talvezPedirAviso();
    socket?.emit('chamada:recusar', { channelId: chamada.channelId });
  }

  function entrarPeloConvite(convite: ConviteRecebido) {
    setConviteVoz(null);
    void voice.join(convite.channelId);
    setIrParaCanal({ communityId: convite.communityId, channelId: convite.channelId });
  }

  // A conta temporária sem aula marcada nesta aba (abriu outra aba, por exemplo): a sala dela é a
  // primeira sala de voz da única comunidade que ela tem.
  useEffect(() => {
    if (!temporario || aulaEmCurso || visivelId === null) return;
    const sala = channels.find((c) => c.type === 'voice');
    if (sala) setAulaEmCurso({ communityId: visivelId, channelId: sala.id });
  }, [temporario, aulaEmCurso, visivelId, channels]);


  function sairDaAula() {
    guardarAulaEmCurso(null);
    if (temporario) {
      // A conta temporária não tem o que fazer fora da aula: sai da chamada e da sessão. Ela some
      // sozinha quando o link vencer (ver server/src/aula-routes.ts).
      logout();
      return;
    }
    setAulaEmCurso(null);
    setSessao(false);
  }

  const usageOpen = showUsage && user.isAdmin && view === 'community';
  const jogosOpen = painel === 'jogos' && !usageOpen && view === 'community';
  const rankingOpen = painel === 'ranking' && !usageOpen && view === 'community';
  const selected = usageOpen || jogosOpen || rankingOpen || view !== 'community' ? undefined : channels.find((c) => c.id === selectedId);

  function selectChannel(channel: Channel) {
    setView('community'); // vindo da tela inicial ou de uma conversa privada, volta para a comunidade
    setShowUsage(false);
    setPainel(null);
    // ESCOLHER UM CANAL FECHA A TELA DE BOAS-VINDAS. Quem clica numa sala pediu a sala; deixar o
    // painel de boas-vindas por cima transforma o clique em nada, e o único jeito de sair passa a
    // ser achar o X. Foi assim que ele descobriu: clicou na sala, não saiu.
    setMostrandoBoasVindas(false);
    setSelectedId(channel.id);
    setMobileChannels(false);
    // A sala que cria salas leva para a sala temporária da pessoa: a tela vai junto.
    if (channel.type === 'voice') void voice.join(channel.id).then((sala) => sala !== null && sala !== channel.id && setSelectedId(sala));
  }

  /**
   * "Assistir transmissão" no menu de alguém: abre a sala dela na tela e já abre a transmissão. Quem clicou
   * aqui pediu para ver — seria bobo mostrar o convite "Assistir" de novo do outro lado.
   */
  function watchStream(channelId: number, userId?: number) {
    const channel = channels.find((c) => c.id === channelId);
    if (!channel) return;
    // Sem userId (entrar na sala pela vila, por exemplo) é só entrar; com userId, já abre a transmissão dela.
    if (userId !== undefined) voice.assistir(String(userId), true);
    selectChannel(channel);
  }

  function logout() {
    voice.leave();
    rememberCommunity(null);
    onLogout();
  }

  async function afterCommunityChange(changed: Community | null) {
    const list = await reloadCommunities().catch(() => null);
    if (changed && list?.some((c) => c.id === changed.id)) {
      // Leva PARA a comunidade, e não só a marca: criada pela vila, a barra lateral mostrava a comunidade
      // nova com o #geral marcado enquanto o meio da tela seguia na vila — duas partes da tela afirmando
      // lugares diferentes.
      setView('community');
      setCommunityId(changed.id);
    }
  }

  // A coluna dos canais só se recolhe onde o botão de trazê-la de volta está à vista (o cabeçalho do canal, da conversa
  // privada e dos painéis). No quarto e no salão não há cabeçalho: recolhida ali, ela sumiria sem caminho de volta.
  const canaisRecolhidos =
    preferences.esconderCanais &&
    ((view === 'community' && !mostrandoBoasVindas && (!!selected || usageOpen || jogosOpen || rankingOpen)) ||
      (view === 'direct' && !!directAsChannel));

  return (
    <RoomContext.Provider value={voice.room}>
      <div className={`app ${mobileChannels ? 'mobile-channels' : 'mobile-main'}${trocando ? ' trocando' : ''}${modoSala ? ' modo-sala' : ''}${canaisRecolhidos ? ' canais-escondidos' : ''}`}>
        {/* Enquanto a comunidade nova não chega inteira, uma barrinha avisa que algo está a caminho.
            Ela só aparece depois de um tempinho: numa troca rápida ninguém chega a ver. */}
        {trocando && <span className="troca-barra" aria-hidden="true" />}
        <CommunityRail
          communities={communities}
          currentId={view === 'community' ? communityId : null}
          onSelect={(id) => {
            setView('community');
            setCommunityId(id);
          }}
          onChanged={(created) => void afterCommunityChange(created)}
          onHome={() => {
            setView('home');
            setShowUsage(false);
            setPainel(null);
            setMobileChannels(false);
          }}
          homeActive={view === 'home'}
          top={
            communities.length > 0 && (
              <DirectRailButton
                active={view === 'direct'}
                unread={unreadDirects}
                onClick={() => {
                  setView('direct');
                  setShowUsage(false);
                  setPainel(null);
                  setMobileChannels(true);
                }}
              />
            )
          }
        />
        {naBarra === 'barra' && community ? (
          <Sidebar
            user={user}
            online={onlineHere}
            community={community}
            channels={channels}
            selectedId={usageOpen || jogosOpen || rankingOpen ? null : selectedId}
            usageActive={usageOpen}
            denunciasAbertas={user.isAdmin ? denunciasAbertas : 0}
            jogosActive={jogosOpen}
            rankingActive={rankingOpen}
            arteDaComunidade={boasVindas?.boasVindas?.arte}
            inicioActive={mostrandoBoasVindas}
            // O "Início" da comunidade leva para ELA, venha de onde vier. Antes ele só ligava uma marca:
            // na vila do Syden não mudava nada na tela, e o botão parecia quebrado.
            onOpenInicio={() => {
              setView('community');
              setShowUsage(false);
              setPainel(null);
              setMostrandoBoasVindas(true);
              // No celular, o salão é a outra coluna: sem isto, tocar em "Início" só acendia a linha e a lista continuava.
              setMobileChannels(false);
            }}
            onOpenJogos={() => {
              setPainel('jogos');
              setShowUsage(false);
              setMobileChannels(false);
            }}
            onOpenRanking={() => {
              setPainel('ranking');
              setShowUsage(false);
              setMobileChannels(false);
            }}
            voiceMembers={voiceMembers}
            voice={voice}
            myStatus={myStatus}
            onSetStatus={setMyStatus}
            onWatchStream={watchStream}
            onSendMessage={(id) => void startConversation(id)}
            aoEditarPerfil={() => setSettingsOpen('guarda-roupa')}
            onSelect={selectChannel}
            onOpenUsage={() => {
              setView('community');
              setShowUsage(true);
              setPainel(null);
              setMobileChannels(false);
            }}
            onOpenSettings={() => setSettingsOpen('account')}
            nomeDaChamadaPrivada={(() => {
              const conversa = directs.find((c) => c.id === voice.channelId);
              if (conversa) return directName(conversa, user.id, t);
              // Numa sala de OUTRA comunidade: o nome dela, de quem está em chamada lá.
              const [daSala] = Object.entries(voiceByCommunity).find(([, gente]) => gente.some((m) => m.channelId === voice.channelId)) ?? [];
              return communities.find((c) => String(c.id) === daSala)?.name;
            })()}
            aoEditarCapa={() => {
              setAncoraDasConfiguracoes('capa-da-comunidade');
              setSettingsOpen('community');
            }}
            directMode={view === 'direct'}
            directList={
              <DirectList
                conversas={directs}
                selectedId={directId}
                selfId={user.id}
                onSelect={openConversation}
                onNewGroup={() => setNewGroupOpen(true)}
              />
            }
          />
        ) : naBarra === 'esperando' ? (
          /* O espaço guardado, da mesma largura, enquanto a barra não chega — senão a vila salta
             para o lado quando ela entra, e o salto parece travamento. Ver lugarDaBarra.ts. */
          <div className="sidebar sidebar-esperando" aria-hidden="true">
            <span className="esqueleto esqueleto-titulo" />
            <span className="esqueleto" />
            <span className="esqueleto esqueleto-curto" />
            <span className="esqueleto" />
          </div>
        ) : (
          /* Só se chega aqui com a lista na mão e vazia: a frase é sempre verdadeira. */
          (
            <EmptyCommunities
              onDone={(created) => void afterCommunityChange(created)}
              aoAbrirConfiguracoes={() => setSettingsOpen('account')}
              aoSair={onLogout}
            />
          )
        )}
        <main className={`main${view === 'direct' && chamadaNaConversa && chamadaDaConversa.recolhida ? ' conversa-recolhida' : ''}`}>
          {modoSala && (
            <div className="faixa-aula">
              <Mascote nome="ocioso" tamanho={56} className="faixa-aula-mascote" />
              <span className="faixa-aula-nome">
                <strong>{channels.find((c) => c.id === aulaEmCurso?.channelId)?.name ?? ''}</strong>
                <span>{community?.name ?? ''}</span>
              </span>
              <button type="button" className="btn-secondary" onClick={sairDaAula}>
                {temporario ? t('Sair da sala') : t('Sair do modo sala')}
              </button>
            </div>
          )}
          {!online && <div className="banner">{t('Reconectando ao servidor…')}</div>}
          {notice && (
            <div className="banner" onClick={() => setNotice(null)}>
              {notice} <span className="banner-close">✕</span>
            </div>
          )}
          {voice.error && (
            <div className="banner banner-error" onClick={voice.clearError} role="alert">
              {voice.error} <span className="banner-close">✕</span>
            </div>
          )}
          {/* o quarto fica guardado (escondido e parado) por uns minutos fora do início: voltar não o refaz (CenaGuardada.tsx) */}
          <CenaGuardada aVista={view === 'home'} lugar="quarto" chave="home">
            <Home
              comunidade={community?.name}
              salas={channels.filter((c) => c.type === 'voice')}
              naVoz={voiceMembers}
              aoEntrar={watchStream}
              // A LOJA VIROU UMA ABA DAS CONFIGURAÇÕES. Ela era uma tela de topo alcançada pela
              // vila e pela tela de boas-vindas DA COMUNIDADE — e por isso parecia ser da
              // comunidade, embora nunca tenha sido. Agora ela está onde mora o resto do que é seu.
              aoAbrirGuardaRoupa={() => setSettingsOpen('guarda-roupa')}
              aoAbrirGraficos={() => setSettingsOpen('graficos')}
              ajustesAbertos={settingsOpen !== null}
              aoAbrirAmigos={() => setView('amigos')}
              aoExplorar={() => setExplorarAberto(true)}
              souODono={user.isOwner}
              comunidades={communities}
              vozDeTodas={voiceByCommunity}
              eu={user.id}
              socket={socket}
              aoIrParaComunidade={(id) => {
                setView('community');
                setCommunityId(id);
              }}
              aoAbrirCanal={(communityId, channelId) => setIrParaCanal({ communityId, channelId })}
            />
          </CenaGuardada>
          {view === 'amigos' && (
            <div className="tela-com-volta">
              <button className="btn-sutil" onClick={() => setView('home')}>
                ← Voltar
              </button>
              {/* Conversar com um amigo abre a conversa privada que já existe: a amizade não inventa
                  um canal novo, só torna a pessoa fácil de achar de novo depois. */}
              <TelaDeAmigos aoConversar={(userId) => void startConversation(userId)} />
            </div>
          )}

          {/* Conversa privada: mesma tela dos canais de texto, só que sem comunidade por trás. */}
          {view === 'direct' && directAsChannel && socket && (
            <>
              {/* QUEM ESTAVA DO OUTRO LADO APAGOU A CONTA, e sem esta linha a conversa fica idêntica
                  a uma em que a pessoa só não respondeu ainda. Quem mandou mensagem ficaria esperando
                  resposta de alguém que não existe mais — foi exatamente o que aconteceu. */}
              {openDirect && contaExcluida(openDirect, user.id) && (
                <p className="conta-excluida" role="status">
                  <UserX size={15} /> {t('Esta pessoa excluiu a conta. As mensagens daqui não chegam a ninguém.')}
                </p>
              )}
              {/* A CHAMADA DA CONVERSA, em cima dela, como no Discord: a conversa continua embaixo (pedido dele, 02/11/2026). */}
              {voice.channelId === directAsChannel.id && (
                <div className="chamada-da-conversa" style={chamadaDaConversa.recolhida ? undefined : { height: `${chamadaDaConversa.altura}%` }}>
                  <Stage
                    voice={voice}
                    members={chamadas[directAsChannel.id] ?? []}
                    channelId={directAsChannel.id}
                    socket={socket}
                    communityId={0}
                    canaisDeTexto={[]}
                    canais={[]}
                    privada
                    aoAbrirVozEVideo={() => setSettingsOpen('voice')}
                    aoMandarMensagem={(userId) => void startConversation(userId)}
                    aoEditarPerfil={() => setSettingsOpen('guarda-roupa')}
                  />
                </div>
              )}
              {comunidadeDaSala !== null && voice.channelId !== null && (
                <div className="chamada-da-conversa" style={chamadaDaConversa.recolhida ? undefined : { height: `${chamadaDaConversa.altura}%` }}>
                  <Stage
                    voice={voice}
                    members={genteDaSala}
                    channelId={voice.channelId}
                    socket={socket}
                    communityId={comunidadeDaSala}
                    // Os canais só se conhecem da comunidade aberta; numa sala de outra, o clipe e o "mover" ficam sem destino.
                    canaisDeTexto={comunidadeDaSala === visivelId ? channels.filter((c) => c.type === 'text') : []}
                    canais={comunidadeDaSala === visivelId ? channels : []}
                    aoAbrirVozEVideo={() => setSettingsOpen('voice')}
                    aoMandarMensagem={(userId) => void startConversation(userId)}
                    aoEditarPerfil={() => setSettingsOpen('guarda-roupa')}
                  />
                </div>
              )}
              {chamadaNaConversa && (
                <DivisoriaDaChamada
                  altura={chamadaDaConversa.altura}
                  recolhida={chamadaDaConversa.recolhida}
                  aoMudarAltura={chamadaDaConversa.mudarAltura}
                  aoAlternar={chamadaDaConversa.alternar}
                />
              )}
              <TextChannel
                key={`dm-${directAsChannel.id}`}
                channel={directAsChannel}
                socket={socket}
                user={user}
                role="member"
                onMobileBack={() => setMobileChannels(true)}
                acoesDoCabecalho={
                  openDirect && (
                    <AcoesDaConversa
                      conversa={openDirect}
                      selfId={user.id}
                      chamada={
                        contaExcluida(openDirect, user.id)
                          ? undefined
                          : {
                              quantos: chamadas[openDirect.id]?.length ?? 0,
                              euDentro: voice.channelId === openDirect.id,
                              aoLigar: (comVideo) => void ligarNaConversa(openDirect.id, comVideo),
                            }
                      }
                    />
                  )
                }
              />
            </>
          )}
          {view === 'direct' && !directAsChannel && (
            <div className="empty">{t('Escolha uma conversa à esquerda, ou comece uma nova.')}</div>
          )}
          {/* O espaço de boas-vindas cobre o conteúdo da comunidade enquanto está aberto. Fica ANTES
              dos canais na ordem do código porque é o que a pessoa deve ver primeiro — e porque assim
              nenhuma das condições abaixo precisa saber que ele existe. */}
          {/* o salão também fica guardado ao ir a um canal da MESMA comunidade (CenaGuardada.tsx) */}
          {community && boasVindas && (
            <CenaGuardada aVista={view === 'community' && mostrandoBoasVindas} lugar="salao" chave={String(community.id)}>
            <InicioDaComunidade
              community={community}
              dados={boasVindas}
              canais={channels}
              quantosMembros={onlineHere.length || members.size}
              naVoz={voiceMembers}
              // O mesmo caminho do clique na barra lateral: numa sala de voz, ENTRA na chamada (antes só
              // escolhia a sala, e a TV/"Entrar na voz" do início deixava a pessoa na porta).
              aoAbrirCanal={selectChannel}
              aoAssistir={watchStream}
              aoAbrirConversa={openConversation}
              socket={socket}
              aoEditar={() => {
                setMostrandoBoasVindas(false);
                setSettingsOpen('community');
              }}
              aoFechar={() => setMostrandoBoasVindas(false)}
            />
            </CenaGuardada>
          )}
          {view === 'community' && !mostrandoBoasVindas && selected?.type === 'text' && socket && (
            <TextChannel
              key={selected.id}
              channel={selected}
              socket={socket}
              user={user}
              role={community?.role ?? 'member'}
              mensagensIniciais={preCarregado?.channelId === selected.id ? preCarregado.mensagens : undefined}
              onMobileBack={() => setMobileChannels(true)}
              acoesDoCabecalho={
                <button
                  className="header-toggle pessoas-so-no-celular"
                  title={t('Mostrar a lista de pessoas')}
                  aria-label={t('Mostrar a lista de pessoas')}
                  onClick={() => setPessoasNoCelular(true)}
                >
                  <Users size={20} />
                </button>
              }
            />
          )}
          {/* O `!mostrandoBoasVindas` é o que falta na frase do comentário lá em cima: o canal de
              TEXTO já sabia se esconder, o palco da voz não. Os dois ficavam na mesma coluna, um
              embaixo do outro, e a sala aparecia espremida numa faixa no pé da tela. A chamada não
              cai — ela continua rodando; o que some é o palco, e ele volta inteiro ao fechar. */}
          {view === 'community' && !mostrandoBoasVindas && selected?.type === 'voice' && (
            <div className={`palco-e-conversa${sessao ? ' sessao' : ''}`}>
              <VoiceStage
                channel={selected}
                voice={voice}
                members={voiceMembers.filter((m) => m.channelId === selected.id)}
                canaisDeTexto={channels.filter((c) => c.type === 'text')}
                onMobileBack={() => setMobileChannels(true)}
                membersOpen={preferences.showMembers}
                onToggleMembers={() => (telaEstreita() ? setPessoasNoCelular(true) : updateSettings({ showMembers: !preferences.showMembers }))}
                sessao={sessao}
                aoAlternarSessao={() => setSessao((ligada) => !ligada)}
                simples={modoSala}
                socket={socket}
                aoAbrirVozEVideo={() => setSettingsOpen('voice')}
                canais={channels}
                aoMandarMensagem={(id) => void startConversation(id)}
                aoEditarPerfil={() => setSettingsOpen('guarda-roupa')}
              />
              {/* A conversa ao lado é o que separa "assistir junto" de "assistir ao mesmo tempo" —
                  sem ela, cada um comenta no vazio. Reaproveita o canal de texto que já existe: a
                  sessão não inventa um lugar novo, e o que for dito continua lá quando ela acabar. */}
              {sessao && canalDaSessao && socket && (
                <aside className="sessao-conversa">
                  <TextChannel
                    key={`sessao-${canalDaSessao.id}`}
                    channel={canalDaSessao}
                    socket={socket}
                    user={user}
                    role={community?.role ?? 'member'}
                    onMobileBack={() => setSessao(false)}
                  />
                </aside>
              )}
            </div>
          )}
          {view === 'community' && usageOpen && (
            <UsageDashboard voiceMembers={voiceMembers} onMobileBack={() => setMobileChannels(true)} />
          )}
          {view === 'community' && jogosOpen && community && (
            <ServidoresDeJogo community={community} eu={user.id} socket={socket} onMobileBack={() => setMobileChannels(true)} />
          )}
          {view === 'community' && rankingOpen && community && (
            <Ranking community={community} onMobileBack={() => setMobileChannels(true)} />
          )}
          {view === 'community' && community && !selected && !usageOpen && !jogosOpen && !rankingOpen && (
            <div className="empty">{t('Escolha um canal à esquerda.')}</div>
          )}
        </main>
        {/* A lista de pessoas acompanha tanto o canal de texto quanto a sala de voz (aí, se a pessoa quiser). */}
        {view === 'community' && pessoasNoCelular && (
          <button className="fundo-das-pessoas" aria-label={t('Fechar')} onClick={() => setPessoasNoCelular(false)} />
        )}
        {view === 'community' && (selected?.type === 'text' || (selected?.type === 'voice' && (preferences.showMembers || pessoasNoCelular))) && (
          <MemberList
            abertaNoCelular={pessoasNoCelular}
            online={onlineHere}
            voiceMembers={voiceMembers}
            channels={channels}
            voice={voice}
            role={community?.role ?? 'member'}
            communityId={visivelId ?? 0}
            selfId={user.id}
            onWatchStream={watchStream}
            onSendMessage={(id) => void startConversation(id)}
            aoEditarPerfil={() => setSettingsOpen('guarda-roupa')}
          />
        )}
      </div>
      {explorarAberto && (
        <CommunityDialog
          mode="choose"
          onClose={() => setExplorarAberto(false)}
          onDone={(criada) => {
            setExplorarAberto(false);
            void afterCommunityChange(criada);
          }}
        />
      )}
      {newGroupOpen && (
        <NewGroupDialog
          selfId={user.id}
          onClose={() => setNewGroupOpen(false)}
          onCreated={(conversa) => {
            setNewGroupOpen(false);
            openConversation(conversa);
          }}
        />
      )}
      {/* Ideia acolhida: confete na tela, uma festa de cada vez. */}
      {previaDoConvite && (
        <ConviteParaComunidade
          previa={previaDoConvite}
          entrando={entrandoPeloConvite}
          erro={erroDoConvite}
          aoEntrar={() => void entrarPeloLinkDeConvite()}
          aoFechar={fecharConviteDeComunidade}
        />
      )}
      {conviteVoz && <ConviteParaVoz convite={conviteVoz} aoEntrar={() => entrarPeloConvite(conviteVoz)} aoFechar={() => setConviteVoz(null)} />}
      {tocando && (
        <ChamadaRecebida
          chamada={tocando}
          grupo={(() => {
            const conversa = directs.find((c) => c.id === tocando.channelId);
            return conversa && conversa.members.length > 2 ? directName(conversa, user.id, t) : null;
          })()}
          calado={myStatus === 'ocupado'}
          aoAtender={() => void atenderChamada(tocando)}
          aoRecusar={() => recusarChamada(tocando)}
        />
      )}
      {pedirAviso && !tocando && <PedidoDeAvisoDeLigacao userId={loggedUser.id} aoFechar={() => setPedirAviso(false)} />}
      {comemorar[0] && <Comemoracao ideia={comemorar[0].content} aoFechar={() => fecharComemoracao(comemorar[0].id)} />}
      {/*
        Um anúncio de cada vez, e nesta ordem: primeiro a festa da ideia acolhida (a notícia), depois a
        insígnia que veio com ela (o prêmio). Os dois juntos na tela se atropelavam — literalmente: um
        ficava por cima do botão do outro. Os itens da fila também esperam a vez, um por um.
      */}
      {/* as festas, uma de cada vez: a ideia acolhida, o aniversário da pessoa, o do Syden, e as insígnias */}
      {festasConferidas && !comemorar[0] && aniversarioHoje && <ParabensDoSyden nome={nomeDe(me ?? loggedUser)} aoFechar={fecharParabens} />}
      {festasConferidas && !comemorar[0] && !aniversarioHoje && festaDoSyden && <AniversarioDoSyden aoFechar={fecharFestaDoSyden} />}
      <VisitasAoQuarto />
      {conviteQuarto && !conviteVoz && (
        <ConviteParaQuarto
          convite={conviteQuarto}
          aoVisitar={() => {
            visitarQuarto({ id: conviteQuarto.de.id, nome: nomeDe(conviteQuarto.de) });
            setConviteQuarto(null);
          }}
          aoFechar={() => setConviteQuarto(null)}
        />
      )}
      {festasConferidas && !comemorar[0] && !aniversarioHoje && !festaDoSyden && porRevelar[0] && <Revelacao codigo={porRevelar[0]} aoResgatar={() => resgatar(porRevelar[0])} />}

      {/* A janela do QR code do celular como câmera: uma só para o app, aberta pelo "Mais" da chamada ou pelas Configurações (por cima delas). */}
      <JanelaCelularComoCamera voice={voice} />
      {conviteLan && socket && !(pedidoLan?.papel === 'convidado' && pedidoLan.id === conviteLan.id) && (
        <ConviteParaLan
          convite={conviteLan}
          aoAceitar={() => {
            setPedidoLan({ papel: 'convidado', id: conviteLan.id });
            setVezDoLan((v) => v + 1);
            setConviteLan(null);
          }}
          aoRecusar={() => {
            socket.emit('lan:recusar', { id: conviteLan.id });
            setConviteLan(null);
          }}
        />
      )}
      {socket && folhaDoAmigo && <ColorirPeloLink key={folhaDoAmigo} socket={socket} eu={user.id} convite={folhaDoAmigo} aoFechar={() => setFolhaDoAmigo(null)} />}
      {socket && pedidoLan && <ModoLan key={vezDoLan} socket={socket} eu={user.id} pedido={pedidoLan} aoFechar={fecharLan} />}
      {settingsOpen !== null && (
        <SettingsModal
          secaoInicial={settingsOpen}
          ancoraInicial={ancoraDasConfiguracoes ?? undefined}
          user={user}
          community={community}
          voice={voice}
          onClose={() => {
            setSettingsOpen(null);
            setAncoraDasConfiguracoes(null);
          }}
          onLogout={logout}
          onCommunityChanged={() => void afterCommunityChange(null)}
        />
      )}
      <RoomAudioRenderer muted={voice.deafened} />
    </RoomContext.Provider>
  );
}
