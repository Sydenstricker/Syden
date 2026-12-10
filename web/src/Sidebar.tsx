import { useSpeakingParticipants } from '@livekit/components-react';
import {
  BarChart3,
  Download,
  Gamepad2,
  Hash,
  Megaphone,
  Headphones,
  Lock,
  HeadphoneOff,
  Mic,
  MicOff,
  Pencil,
  PhoneOff,
  Plus,
  Settings,
  Trash2,
  Video,
  VideoOff,
  Volume2,
  CopyPlus,
  UsersRound,
  Home,
  Trophy,
  Signal,
  UserPlus,
  Check,
} from 'lucide-react';
import { ROTULO_DO_SILENCIO } from './silencioDoJogo';
import { mandarConvite } from './linkDeConvite';
import { ConfigurarConvite } from './ConfigurarConvite';
import { nivelDoPing, usePing } from './ping';
import { type KeyboardEvent, type ReactNode, useState } from 'react';
import { ALGORITMOS_DA_CHAMADA } from './chaveDaChamada';
import { api } from './api';
import { DIAS_NA_LIXEIRA } from './lixeira';
import { SeloDaComunidade } from './SeloDaComunidade';
import { ConfirmDialog } from './ConfirmDialog';
import { LinkDaSala } from './LinkDaSala';
import { LINK_PRINCIPAL, PELA_STORE, showDesktopDownload } from './desktopDownload';
import { AnimatedIcon } from './AnimatedIcon';
import { CapaDaComunidade } from './CapaDaComunidade';
import { efeitoDaComunidade, pilhaDaFonte } from './fontesDaComunidade';
import { Avatar } from './Avatar';
import { ConvidarParaVoz } from './ConvidarParaVoz';
import { LinhaDoStatusDaSala, MenuDoStatusDaSala, useMenuDoStatusDaSala } from './StatusDaSala';
import { Mascote } from './Mascote';
import { useT } from './i18n';
import { Puxador } from './Puxador';
import { IconButton } from './IconButton';
import { LivePreview } from './LivePreview';
import { nomeDe, nomeNaComunidade, useDirectory } from './directory';
import { corDoNome } from './profileStyles';
import { PersonMenu, usePersonMenu } from './PersonMenu';
import { ProfileCard } from './ProfileCard';
import { ScreenShareButton } from './ScreenShareButton';
import { StatusMenu, useStatusMenu } from './StatusMenu';
import { nomeDeCanal } from './bidi';
import { quemAssiste, salaAssistindoJunto } from './assistindo';
import type { Channel, Community, CommunityMember, PresenceEntry, PresenceStatus, User, VoiceMember } from './types';
import { FaixaDeContadores } from './Contadores';
import type { Voice } from './useVoice';

interface Props {
  user: User;
  /** Quem está online, para os contadores do alto da lista (ver Contadores.tsx). */
  online: PresenceEntry[];
  community: Community;
  channels: Channel[];
  selectedId: number | null;
  voiceMembers: VoiceMember[];
  voice: Voice;
  usageActive: boolean;
  /** Quantas denúncias esperam alguém (só para quem administra; zero esconde o número). */
  denunciasAbertas?: number;
  jogosActive: boolean;
  /** O ranking dos níveis está aberto (só existe com os níveis ligados). */
  rankingActive: boolean;
  /** O código da arte da comunidade (o mesmo da tela de boas-vindas), para a faixa do alto. */
  arteDaComunidade?: string | null;
  inicioActive: boolean;
  myStatus: PresenceStatus;
  onSetStatus: (status: PresenceStatus) => void;
  /** Abre e entra na sala de quem está transmitindo, direto pelo menu do botão direito. */
  onWatchStream: (channelId: number, userId: number) => void;
  /** Abre a conversa privada com alguém, pelo menu do botão direito. */
  onSendMessage: (userId: number) => void;
  /** O lápis do seu próprio cartão de perfil: abre Configurações → Guarda-roupa. */
  aoEditarPerfil?: () => void;
  /** No modo conversas, a lista de canais dá lugar à lista de conversas privadas. */
  directMode: boolean;
  directList: ReactNode;
  onSelect: (channel: Channel) => void;
  onOpenUsage: () => void;
  onOpenJogos: () => void;
  onOpenRanking: () => void;
  onOpenInicio: () => void;
  onOpenSettings: () => void;
  /** Quem administra clica na capa e vai direto a Configurações → Comunidade, na parte da capa. */
  aoEditarCapa?: () => void;
  /** O nome da chamada quando ela não é desta comunidade (a conversa privada, ou a outra comunidade), para o painel "Voz conectada". */
  nomeDaChamadaPrivada?: string;
}

export function Sidebar({
  user,
  community,
  channels,
  selectedId,
  usageActive,
  denunciasAbertas = 0,
  jogosActive,
  rankingActive,
  arteDaComunidade,
  inicioActive,
  voiceMembers,
  online,
  voice,
  myStatus,
  onSetStatus,
  onWatchStream,
  onSendMessage,
  aoEditarPerfil,
  directMode,
  directList,
  onSelect,
  onOpenUsage,
  onOpenJogos,
  onOpenRanking,
  onOpenInicio,
  onOpenSettings,
  aoEditarCapa,
  nomeDaChamadaPrivada,
}: Props) {
  // Indicador de fala só existe para a sala em que estamos conectados (é o LiveKit que sabe quem fala).
  const speaking = new Set(useSpeakingParticipants().map((p) => p.identity));
  // A sala em que estou: uma desta comunidade, ou outra (de outra comunidade, ou a chamada de uma conversa privada), cujo
  // nome vem do Shell. O painel "Voz conectada" aparece em QUALQUER chamada: é nele que ficam a câmera e o desligar, e
  // sem ele a pessoa ficava na chamada sem ter como sair (revisão de 02/11/2026).
  const connectedChannel = channels.find((c) => c.id === voice.channelId) ?? (voice.channelId !== null ? { name: nomeDaChamadaPrivada ?? '' } : undefined);
  const [deleting, setDeleting] = useState<Channel | null>(null);
  // O código de segurança da chamada de ponta a ponta, aberto pelo cadeado: só quando a pessoa pede.
  const [verCodigo, setVerCodigo] = useState(false);
  const statusMenu = useStatusMenu();
  const t = useT();
  const menu = usePersonMenu();
  const { members } = useDirectory();
  // Cartão de perfil aberto pelo menu do botão direito aqui da barra lateral.
  const [perfil, setPerfil] = useState<{ membro: CommunityMember; x: number; y: number } | null>(null);

  // Quem criou o canal mexe nele; quem administra a comunidade mexe em todos.
  const managesCommunity = community.role === 'owner' || community.role === 'admin';
  const canManage = (channel: Channel) => managesCommunity || channel.createdBy === user.id;
  // QUEM ADMINISTRA CLICA NA CAPA E CAI NA CAPA (pedido dele, 02/11/2026): antes ela só se trocava em Configurações →
  // Comunidade, rolando até achar. Para os outros a faixa continua sendo só desenho.
  const capaEditavel = !directMode && managesCommunity && aoEditarCapa;
  const [conviteCopiado, setConviteCopiado] = useState(false);
  // O convite com prazo e limite (ConfigurarConvite.tsx): o botão direito no botão da capa (no toque, o toque longo).
  const [configurandoConvite, setConfigurandoConvite] = useState(false);
  // Assistindo junto: a sala ganha a pipoca, e quem está na plateia também (ver assistindo.ts).
  const assistindoJunto = (channelId: number) => salaAssistindoJunto(voiceMembers, channelId);
  const plateia = quemAssiste(voiceMembers);
  // O STATUS DA SALA (StatusDaSala.tsx): o botão direito na sala o muda, para quem está nela ou administra, e só com
  // alguém lá dentro (ele some quando a sala esvazia).
  const menuDoStatus = useMenuDoStatusDaSala();
  const [statusDe, setStatusDe] = useState<number | null>(null);
  const podeMudarStatus = (channelId: number) =>
    voiceMembers.some((m) => m.channelId === channelId) && (voice.channelId === channelId || managesCommunity);

  const row = (channel: Channel, icon: ReactNode) => (
    <ChannelRow
      channel={channel}
      icon={icon}
      active={channel.id === selectedId}
      manageable={canManage(channel)}
      inviteCode={community.inviteCode ?? null}
      podeConvidarVisitante={managesCommunity && channel.type === 'voice'}
      podeCriarSalas={managesCommunity && channel.type === 'voice' && !channel.temporaria}
      podeLimitar={channel.type === 'voice' && !channel.criaSalas && (managesCommunity || (!!channel.temporaria && channel.createdBy === user.id))}
      lotacao={channel.limite ? `${voiceMembers.filter((m) => m.channelId === channel.id).length}/${channel.limite}` : null}
      onSelect={() => onSelect(channel)}
      onDelete={() => setDeleting(channel)}
    />
  );

  return (
    <nav className="sidebar">
      <Puxador barra="sidebar" lado="direita" />
      {/* A FAIXA DA COMUNIDADE, no alto da lista de canais: uma foto, se o dono mandou uma, ou o
          degradê que ele escolheu para as boas-vindas. Ver web/src/CapaDaComunidade.tsx.
          Nas conversas privadas não há comunidade, então não há faixa — e o cabeçalho volta a ser o
          cabeçalho comum. */}
      <header
        className={`sidebar-header${directMode ? '' : ' com-capa'}${capaEditavel ? ' capa-editavel' : ''}`}
        title={capaEditavel ? t('Trocar a capa') : undefined}
        // O link de baixar o app mora dentro do cabeçalho: clicar nele não pode abrir as configurações junto.
        onClick={capaEditavel ? (e) => !(e.target as HTMLElement).closest('a, button') && aoEditarCapa() : undefined}
      >
        {!directMode && <CapaDaComunidade community={community} arte={arteDaComunidade} />}
        {/* A LETRA DA COMUNIDADE vale só no NOME dela, e não na tela inteira: trocar a fonte das
            mensagens de todo mundo por gosto de quem administra é mexer no que os outros leem. Em
            Conversas não há comunidade, então não há letra. */}
        <span
          className="sidebar-brand"
          title={directMode ? t('Conversas') : community.name}
          style={directMode ? undefined : { fontFamily: pilhaDaFonte(community.fonte) || undefined }}
          data-efeito={directMode ? undefined : efeitoDaComunidade(community.efeito)}
        >
          {directMode ? t('Conversas') : community.name}
          {/* O selo fica ao lado do nome da comunidade: é onde a conquista dela faz sentido ser
              lida, e é a primeira coisa que quem entra vê. */}
          {!directMode && community.seloTexto && community.seloIcone && community.seloCor && (
            <SeloDaComunidade
              selo={{ texto: community.seloTexto, icone: community.seloIcone, cor: community.seloCor }}
            />
          )}
        </span>
        {showDesktopDownload && (
          <a
            className="icon-button"
            href={LINK_PRINCIPAL}
            title={PELA_STORE ? t('Baixar na Microsoft Store') : t('Baixar o app para Windows')}
            aria-label={PELA_STORE ? t('Baixar na Microsoft Store') : t('Baixar o app para Windows')}
          >
            <Download size={18} />
          </a>
        )}
        {/* O CONVITE NA CAPA (20/11/2026): antes, só o botão direito no ícone da comunidade e a janela do salão o davam, e o
            toque não tem botão direito ("no celular não consegui clicar na comunidade para compartilhar o link"). Todo membro
            recebe o código desde 03/10/2026. No celular abre a folha de compartilhar do sistema; no computador, copia. */}
        {!directMode && community.inviteCode && (
          <button
            className={`convite-da-capa${conviteCopiado ? ' copiado' : ''}`}
            title={conviteCopiado ? t('Link copiado!') : t('Copiar link de convite')}
            aria-label={conviteCopiado ? t('Link copiado!') : t('Copiar link de convite')}
            onContextMenu={(e) => {
              e.preventDefault();
              setConfigurandoConvite(true);
            }}
            onClick={async () => {
              const r = await mandarConvite(community.inviteCode!, community.name);
              if (r === 'copiado') {
                setConviteCopiado(true);
                setTimeout(() => setConviteCopiado(false), 2000);
              }
            }}
          >
            {conviteCopiado ? <Check size={16} aria-hidden="true" /> : <UserPlus size={16} aria-hidden="true" />}
          </button>
        )}
        {/* O lápis diz que a faixa se clica (e dá a quem usa teclado um lugar para chegar). */}
        {capaEditavel && (
          <button className="capa-lapis" aria-label={t('Trocar a capa')} onClick={aoEditarCapa}>
            <Pencil size={14} aria-hidden="true" />
          </button>
        )}
      </header>
      {configurandoConvite && (
        <ConfigurarConvite communityId={community.id} nome={community.name} aoFechar={() => setConfigurandoConvite(false)} />
      )}

      {!directMode && <FaixaDeContadores community={community} online={online} voiceMembers={voiceMembers} selfId={user.id} />}

      {directMode && directList}

      <div className="channel-list" hidden={directMode}>
        {/* O INÍCIO DA COMUNIDADE FICA SEMPRE AQUI, e não só na primeira entrada.
            A tela de boas-vindas abre sozinha uma vez; este botão é o que a torna um LUGAR. Sem ele,
            o recado do dono e a arte da comunidade viveriam um instante e sumiriam para sempre — e
            quem chegou distraído nunca mais acharia o caminho de volta. */}
        <button className={`channel inicio-link${inicioActive ? ' active' : ''}`} onClick={onOpenInicio}>
          <Home size={18} /> {t('Início')}
        </button>

        {/* A agenda de servidores de jogo é da comunidade inteira: todo mundo vê, quem administra mexe. */}
        <button className={`channel jogos-link${jogosActive ? ' active' : ''}`} onClick={onOpenJogos}>
          <Gamepad2 size={18} /> {t('Servidores de jogos')}
        </button>
        {/* O ranking só aparece com os níveis ligados: desligados, a entrada seria uma porta para uma sala vazia. */}
        {community.niveisLigados ? (
          <button className={`channel jogos-link${rankingActive ? ' active' : ''}`} onClick={onOpenRanking}>
            <Trophy size={18} /> {t('Ranking')}
          </button>
        ) : null}

        {/* Consumo do servidor interessa a quem cuida dele: só os administradores veem. */}
        {user.isAdmin && (
          <button className={`channel usage-link${usageActive ? ' active' : ''}`} onClick={onOpenUsage}>
            <BarChart3 size={18} /> {t('Uso do servidor')}
            {denunciasAbertas > 0 && <span className="usage-denuncias">{denunciasAbertas > 99 ? '99+' : denunciasAbertas}</span>}
          </button>
        )}

        <ChannelGroup title={t('Canais de texto')} type="text" communityId={community.id}>
          {channels
            .filter((c) => c.type === 'text')
            .map((c) => (
              <div key={c.id}>{row(c, c.avisos ? <Megaphone size={18} /> : <Hash size={18} />)}</div>
            ))}
        </ChannelGroup>

        <ChannelGroup title={t('Canais de voz')} type="voice" communityId={community.id}>
          {channels
            .filter((c) => c.type === 'voice')
            .map((c) => (
              <div key={c.id}>
                <div
                  onContextMenu={
                    podeMudarStatus(c.id)
                      ? (e) => {
                          setStatusDe(c.id);
                          menuDoStatus.abrir(e);
                        }
                      : undefined
                  }
                >
                {row(
                  c,
                  assistindoJunto(c.id) ? (
                    <span className="canal-assistindo" title={t('Assistindo junto')}>
                      <Mascote nome="assistir-junto" tamanho={30} />
                      <span className="so-para-leitor">{t('Assistindo junto')}</span>
                    </span>
                  ) : c.criaSalas ? (
                    <CopyPlus size={18} aria-label={t('Entre para criar a sua sala')} />
                  ) : (
                    <Volume2 size={18} />
                  ),
                )}
                </div>
                <LinhaDoStatusDaSala channelId={c.id} />
                {voiceMembers
                  .filter((m) => m.channelId === c.id)
                  .map((m) => (
                    <div
                      key={m.userId}
                      className="voice-member"
                      // Botão direito abre o menu da pessoa (volume, silenciar), como no Discord.
                      onContextMenu={(e) => menu.open(e, m.userId, m.username)}
                    >
                      {/* A música do karaokê só é conhecida dentro da chamada em que ela toca: por isso o
                          fone aparece só na sala em que VOCÊ está. */}
                      <Avatar
                        name={nomeDe(m)}
                        userId={m.userId}
                        size={22}
                        speaking={speaking.has(String(m.userId))}
                        musica={voice.karaoke !== null && m.channelId === voice.channelId}
                        assistindo={plateia.has(m.userId)}
                      />
                      <span className="voice-member-name">{nomeDe(m)}</span>
                      {/* A PIPOCA COM LEGENDA: o coelho de pipoca a 22 px ninguém distinguia do coelho comum
                          (relato de 06/10/2026: funcionou, mas ninguém reparou). Igual ao "AO VIVO": texto e cor. */}
                      {plateia.has(m.userId) && <span className="assistindo-badge">🍿 {t('Assistindo')}</span>}
                      {m.screen && (
                        <LivePreview
                          userId={m.userId}
                          username={nomeDe(m)}
                          transmitindo={m.screenName}
                          channelId={c.id}
                          connected={voice.channelId === c.id}
                          aoAssistir={m.userId === user.id ? undefined : () => onWatchStream(c.id, m.userId)}
                        />
                      )}
                      {m.video && <Video size={14} />}
                      {m.deafened ? <HeadphoneOff size={14} className="muted-icon" /> : m.muted && <MicOff size={14} className="muted-icon" />}
                    </div>
                  ))}
                {voice.channelId === c.id && (
                  <ConvidarParaVoz channelId={c.id} selfId={user.id} online={online} voiceMembers={voiceMembers} convidar={voice.convidar} />
                )}
              </div>
            ))}
        </ChannelGroup>
      </div>

      {connectedChannel && (
        <div className="voice-panel">
          <div>
            <div className="voice-panel-status">
              {t('Voz conectada')}
              {/* O PING, como no Discord: a cor diz se está bom, e o número fica para quem quer saber quanto. */}
              <PingDaVoz />
            </div>
            {/* O nome da sala leva de volta a ela (de uma conversa privada, por exemplo), como no Discord. */}
            {'id' in connectedChannel ? (
              <button className="voice-panel-channel voice-panel-ir" onClick={() => onSelect(connectedChannel)}>
                {connectedChannel.name}
              </button>
            ) : (
              <div className="voice-panel-channel">{connectedChannel.name}</div>
            )}
            {/* COM O NOME ESCRITO, e não só o cadeado (relato de 20/10/2026: os usuários o liam como o do HTTPS). Um
                cadeado sozinho é o símbolo do HTTPS para todo mundo; o que este diz é outra coisa, e precisa dizer. */}
            {voice.codigoDeSeguranca && (
              <button className="chamada-cifrada" aria-expanded={verCodigo} onClick={() => setVerCodigo((v) => !v)}>
                <Lock size={11} aria-hidden="true" />
                <span>{t('Criptografada de ponta a ponta')}</span>
              </button>
            )}
          </div>
          <div className="icon-row">
            {/* A CÂMERA JUNTO DOS CONTROLES DA CHAMADA (pedido dele, 02/11/2026): antes ela só existia no palco, e quem
                estava na sala olhando um canal de texto não tinha como ligá-la. Ela foi primeiro para o lado do microfone,
                na linha de baixo, e ali quatro botões não deixavam lugar para o nome na barra de 200 px (visto na foto do
                teste). Aqui, como no Discord: ao lado da transmissão, logo acima do microfone, e só existe na chamada. */}
            <IconButton label={voice.media.video ? t('Desligar câmera') : t('Ligar câmera')} active={voice.media.video} onClick={voice.toggleCamera}>
              {voice.media.video ? <Video size={18} /> : <VideoOff size={18} />}
            </IconButton>
            <ScreenShareButton voice={voice} />
            <IconButton label={t('Desconectar')} onClick={voice.leave}>
              <PhoneOff size={18} />
            </IconButton>
          </div>
        </div>
      )}
      {/* O QUE FAZEMOS, e não só um número (pedido dele, 20/10/2026: "o que o usuário vai sentir seguro é o que fazemos
          para ter a segurança"). Os nomes dos algoritmos, iguais em toda língua, para quem quer conferir. O código de
          segurança fica um nível abaixo, como no WhatsApp: só ele pega um servidor se metendo no meio, mas só vale
          comparado de viva voz, e por isso não precisa estar à vista de todo mundo o tempo todo. */}
      {connectedChannel && verCodigo && voice.codigoDeSeguranca && (
        <div className="codigo-de-seguranca">
          <ul>
            <li>{t('A chave fica só nos aparelhos de quem está na chamada.')}</li>
            <li>{t('O servidor repassa a voz e a imagem sem conseguir ouvir nem ver.')}</li>
            <li>{t('A chave muda quando alguém entra ou sai.')}</li>
          </ul>
          <p className="codigo-algoritmos" lang="en">
            {ALGORITMOS_DA_CHAMADA}
          </p>
          <details>
            <summary>{t('Conferir com quem está na chamada')}</summary>
            <strong>{t('Código de segurança')}</strong>
            <code>{voice.codigoDeSeguranca}</code>
            <p>{t('Se todos na chamada virem o mesmo código, ninguém está no meio da conversa.')}</p>
          </details>
        </div>
      )}
      {voice.connecting && <div className="voice-panel voice-panel-status">{t('Conectando…')}</div>}

      <div className="user-panel">
        <span onContextMenu={statusMenu.onOpen} title={t('Botão direito para mudar o status')}>
          <Avatar name={nomeDe(user)} userId={user.id} online status={myStatus} />
        </span>
        <span className="user-panel-name" data-cor={corDoNome(members.get(user.id)?.nameColor)} title={user.username}>
          {nomeDe(user)}
        </span>
        <div className="icon-row">
          {/* Funciona fora de qualquer sala: quem se silencia aqui entra mudo na próxima chamada. */}
          <IconButton
            label={
              voice.microfoneTravado
                ? t('Microfone travado pela moderação')
                : voice.silencioDoJogo
                  ? t(ROTULO_DO_SILENCIO[voice.silencioDoJogo])
                  : voice.media.muted
                    ? t('Ativar microfone')
                    : t('Silenciar')
            }
            danger={voice.media.muted}
            onClick={voice.toggleMute}
          >
            {/* Mudo continua com o ícone de traço: ali o desenho precisa gritar que está desligado. */}
            {voice.media.muted ? <MicOff size={18} /> : <AnimatedIcon name="microfone" size={20} />}
          </IconButton>
          <IconButton
            label={voice.deafened ? t('Ativar áudio') : t('Desativar áudio')}
            danger={voice.deafened}
            onClick={voice.toggleDeafen}
          >
            {voice.deafened ? <HeadphoneOff size={18} /> : <Headphones size={18} />}
          </IconButton>
          <IconButton label={t('Configurações')} onClick={onOpenSettings}>
            <Settings size={18} />
          </IconButton>
        </div>
      </div>

      {deleting && <DeleteChannelDialog channel={deleting} onClose={() => setDeleting(null)} />}
      {menu.target && (
        <PersonMenu
          target={menu.target}
          onClose={menu.close}
          voice={voice}
          role={community.role}
          channelId={voice.channelId}
          communityId={community.id}
          channels={channels}
          inVoiceChannel={voiceMembers.find((m) => m.userId === menu.target!.userId)?.channelId ?? null}
          targetScreen={voiceMembers.find((m) => m.userId === menu.target!.userId)?.screen ?? false}
          targetTravado={voiceMembers.find((m) => m.userId === menu.target!.userId)?.travado}
          targetRole={members.get(menu.target.userId)?.role ?? 'member'}
          isSelf={menu.target.userId === user.id}
          onWatchStream={onWatchStream}
          onSendMessage={onSendMessage}
          onOpenProfile={(userId, x, y) => {
            const alvo = members.get(userId);
            if (alvo) setPerfil({ membro: alvo, x, y });
          }}
        />
      )}
      {perfil && (
        <ProfileCard
          membro={perfil.membro}
          /* Quem aparece aqui está numa sala de voz: está online, por definição. */
          status={perfil.membro.id === user.id ? myStatus : 'online'}
          x={perfil.x}
          y={perfil.y}
          isSelf={perfil.membro.id === user.id}
          onClose={() => setPerfil(null)}
          onSendMessage={onSendMessage}
          aoEditar={aoEditarPerfil}
        />
      )}
      {menuDoStatus.aberto && statusDe !== null && (
        <MenuDoStatusDaSala
          key={statusDe}
          channelId={statusDe}
          x={menuDoStatus.aberto.x}
          y={menuDoStatus.aberto.y}
          editando={menuDoStatus.aberto.editando}
          onClose={menuDoStatus.fechar}
        />
      )}
      {statusMenu.open && (
        <StatusMenu x={statusMenu.open.x} y={statusMenu.open.y} current={myStatus} onChoose={onSetStatus} onClose={statusMenu.close} />
      )}
    </nav>
  );
}

function ChannelRow({
  channel,
  icon,
  active,
  manageable,
  inviteCode,
  podeConvidarVisitante,
  podeCriarSalas,
  podeLimitar,
  lotacao,
  onSelect,
  onDelete,
}: {
  channel: Channel;
  icon: ReactNode;
  active: boolean;
  manageable: boolean;
  /** O convite da comunidade: o link da sala é ele mais o canal (ver LinkDaSala.tsx e readInviteFromUrl, em App.tsx). */
  inviteCode: string | null;
  /** Quem administra cria links de visitante sem conta numa sala de voz (ver LinkDaSala.tsx). */
  podeConvidarVisitante: boolean;
  /** Quem administra liga "cria salas" numa sala de voz (ver server/src/salas-temporarias.ts). */
  podeCriarSalas: boolean;
  /** Quem administra, ou quem é dona da sala temporária, põe limite de gente. */
  podeLimitar: boolean;
  /** "2/4" quando a sala tem limite. */
  lotacao: string | null;
  onSelect: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const [renaming, setRenaming] = useState(false);
  const [limitando, setLimitando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setRenaming(false);
      setError(null);
      return;
    }
    if (event.key !== 'Enter') return;
    const name = event.currentTarget.value.trim();
    if (!name || name === channel.name) return setRenaming(false);
    try {
      await api<Channel>(`/api/channels/${channel.id}`, { method: 'PATCH', body: { name } });
      setRenaming(false);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function salvarLimite(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setLimitando(false);
      setError(null);
      return;
    }
    if (event.key !== 'Enter') return;
    try {
      await api<Channel>(`/api/channels/${channel.id}/limite`, { method: 'PUT', body: { limite: Number(event.currentTarget.value) || 0 } });
      setLimitando(false);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (limitando) {
    return (
      <>
        <input
          className="channel-input"
          type="number"
          min={0}
          max={99}
          defaultValue={channel.limite ?? 0}
          aria-label={t('Quantas pessoas cabem (0 = sem limite)')}
          title={t('Quantas pessoas cabem (0 = sem limite)')}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={salvarLimite}
          onBlur={() => !error && setLimitando(false)}
        />
        {error && <p className="form-error small">{error}</p>}
      </>
    );
  }

  if (renaming) {
    return (
      <>
        <input
          className="channel-input"
          defaultValue={channel.name}
          aria-label={t('Novo nome para {canal}', { canal: channel.name })}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={onKeyDown}
          onBlur={() => !error && setRenaming(false)}
        />
        {error && <p className="form-error small">{error}</p>}
      </>
    );
  }

  return (
    <div className={`channel-row${active ? ' active' : ''}`}>
      <button className={`channel${active ? ' active' : ''}`} onClick={onSelect}>
        {icon} <span className="channel-name">{channel.name}</span>
        {lotacao && <span className="channel-lotacao">{lotacao}</span>}
      </button>
      {(manageable || inviteCode || podeConvidarVisitante || podeCriarSalas || podeLimitar) && (
        <div className="channel-actions">
          {(inviteCode || podeConvidarVisitante) && channel.communityId !== null && (
            <LinkDaSala
              channelId={channel.id}
              channelName={channel.name}
              communityId={channel.communityId}
              inviteCode={inviteCode}
              podeConvidarVisitante={podeConvidarVisitante}
            />
          )}
          {podeCriarSalas && (
            <button
              className={`icon-plain${channel.criaSalas ? ' ligado' : ''}`}
              title={t('Criar uma sala para cada pessoa que entrar')}
              aria-label={`${t('Criar uma sala para cada pessoa que entrar')}: ${channel.name}`}
              aria-pressed={!!channel.criaSalas}
              onClick={() => void api(`/api/channels/${channel.id}/cria-salas`, { method: 'PUT', body: { ligado: !channel.criaSalas } })}
            >
              <CopyPlus size={14} />
            </button>
          )}
          {podeLimitar && (
            <button className="icon-plain" title={t('Limite de pessoas')} aria-label={`${t('Limite de pessoas')}: ${channel.name}`} onClick={() => setLimitando(true)}>
              <UsersRound size={14} />
            </button>
          )}
          {manageable && (
            <>
              <button className="icon-plain" title={t('Renomear')} aria-label={t('Renomear {canal}', { canal: channel.name })} onClick={() => setRenaming(true)}>
                <Pencil size={14} />
              </button>
              <button className="icon-plain" title={t('Excluir')} aria-label={t('Excluir {canal}', { canal: channel.name })} onClick={onDelete}>
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function DeleteChannelDialog({ channel, onClose }: { channel: Channel; onClose: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    try {
      await api(`/api/channels/${channel.id}`, { method: 'DELETE' });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const label = nomeDeCanal(channel.name, channel.type === 'text');
  return (
    <ConfirmDialog
      title={channel.type === 'text' ? t('Excluir canal') : t('Excluir sala de voz')}
      confirmLabel={t('Excluir')}
      busy={busy}
      error={error}
      onConfirm={confirm}
      onCancel={onClose}
    >
      {t('Tem certeza que quer excluir')} <strong>{label}</strong>?{' '}
      {/* O TEXTO DAQUI DIZIA "Não dá para desfazer", e virou mentira no dia em que a lixeira entrou.
          Aviso que exagera o estrago é tão ruim quanto aviso que o esconde: quem lê "não dá para
          desfazer" e apaga o canal errado passa a tarde achando que perdeu um mês de conversa. O
          prazo vem de web/src/lixeira.ts, que o teste mantém igual ao do servidor. */}
      {channel.type === 'text'
        ? t('O canal sai da vista de todos com as mensagens dentro. Dá para trazer de volta por {dias} dias, em Configurações → Comunidade → Lixeira.', {
            dias: DIAS_NA_LIXEIRA,
          })
        : t('Quem estiver na sala será desconectado. Dá para trazer a sala de volta por {dias} dias, em Configurações → Comunidade → Lixeira.', {
            dias: DIAS_NA_LIXEIRA,
          })}
    </ConfirmDialog>
  );
}

function ChannelGroup({
  title,
  type,
  communityId,
  children,
}: {
  title: string;
  type: Channel['type'];
  communityId: number;
  children: ReactNode;
}) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') return setAdding(false);
    if (event.key !== 'Enter') return;
    const name = event.currentTarget.value.trim();
    if (!name) return;
    try {
      await api<Channel>(`/api/communities/${communityId}/channels`, { method: 'POST', body: { name, type } });
      setAdding(false);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section className="channel-group">
      <div className="channel-group-title">
        <span>{title}</span>
        <button className="icon-plain" title={t('Criar canal')} onClick={() => setAdding(!adding)}>
          <Plus size={16} />
        </button>
      </div>
      {adding && (
        <>
          <input
            className="channel-input"
            placeholder={type === 'text' ? t('nome-do-canal') : t('Nome da sala')}
            autoFocus
            onKeyDown={onKeyDown}
            onBlur={() => setAdding(false)}
          />
          {error && <p className="form-error small">{error}</p>}
        </>
      )}
      {children}
    </section>
  );
}


/** O ping da chamada num componente só dele: muda a cada 2 s, e não deve redesenhar a barra lateral inteira (ver ping.ts). */
function PingDaVoz() {
  const ping = usePing();
  if (ping === null) return null;
  return (
    <span className="voice-ping" data-nivel={nivelDoPing(ping)} title={`ping ${ping} ms`}>
      <Signal size={12} aria-hidden="true" />
      {ping} ms
    </span>
  );
}
