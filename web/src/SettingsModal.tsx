import { GruposDeToque } from './GruposDeToque';
import { type LocalVideoTrack, Room, Track, type VideoProcessorOptions } from 'livekit-client';
import { Accessibility, Languages,
  AudioLines,
  Bell,
  Check,
  CircleUser,
  ClipboardPaste,
  Hash,
  LogOut,
  Mic,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  ShieldOff,
  ShieldPlus,
  Smile,
  Shirt,
  Sparkles,
  HeartHandshake,
  Trash2,
  UserX,
  Users,
  X, ShieldCheck, TerminalSquare, CalendarClock, Gift, Star, Ticket as TicketIcon, BadgeCheck, Gauge, Wrench, ChevronDown, CircleOff, Focus, Eraser, Image as ImageIcon, VideoOff, Video as VideoIcon, Smartphone, Ban, ScrollText } from 'lucide-react';
import {
  ajusteDaImagemDisponivel,
  type EfeitoDoFundo,
  fundoDaCameraDisponivel,
  guardarImagemDoFundo,
  imagemDoFundo,
  type ModeloDoFundoAgora,
  ouvirModeloDoFundo,
  ProcessadorDoFundo,
} from './fundoDaCamera';
import {
  type FormEvent,
  // Apelidados: sem isto o KeyboardEvent do React sombreia o do DOM, e o ouvinte de Escape lá
  // embaixo para de compilar — o erro aponta para a linha dele, não para o import.
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AnimatedIcon } from './AnimatedIcon';
import { Aparencia, type OrelhaDaAparencia } from './Aparencia';
import { GraficosSection } from './Graficos';
import { EscolherSelo } from './EscolherSelo';
import { PessoasBloqueadas } from './PessoasBloqueadas';
import { AjusteDasBarras } from './AjusteDasBarras';
import { ESCALA_MAXIMA, ESCALA_MINIMA, escalaValida } from './escalaDoTexto';
import { EditorDeBoasVindas } from './EditorDeBoasVindas';
import { EmojiPicker } from './EmojiPicker';
import { EFEITOS_DA_COMUNIDADE, FONTES_DA_COMUNIDADE, efeitoDaComunidade, fonteCobre, pilhaDaFonte } from './fontesDaComunidade';
import { GifPicker } from './GifPicker';
import { gifsDisponiveis } from './gifs';
import { limiteDoCampo, tamanhoVisivel } from './nomeComEmoji';
import { algarismos } from './algarismos';
import { isolar } from './bidi';
import { chave, t, useT } from './i18n';
import { MOLDURAS } from './guardaRoupa';
import { IdiomaSection } from './IdiomaSection';
import { API_URL, api, loadToken, mediaUrl, saveToken } from './api';
import { soToque } from './CelularComoCamera';
import { correcaoHdrDisponivel, monitorEmHdr } from './correcaoHdr';
import { AJUSTE_PADRAO, type AjusteDaCamera, ajusteAtivo, arrastar, entradaDaCamera, ZOOM_MAXIMO } from './ajusteDaCamera';
import { FamiliaSection } from './Familia';
import { procurarRepetidos } from './somParecido';
import { CatalogoDeInsignias } from './CatalogoDeInsignias';
import { desligarAvisoFechado, faltaATelaDeInicio, ligarAvisoFechado, podeAvisarFechado, querAvisoFechado } from './push';
import { getSettings, type ScreenQuality, updateSettings, useSettings } from './settings';
import { type Recomendacao, recomendarParaEsteComputador } from './recomendarModo';
import { Avatar } from './Avatar';
import { CargosDoMembro, EditorDeCargos, EtiquetasDeCargo } from './Cargos';
import { ConfiguracaoDeNiveis } from './Ranking';
import { ConfiguracaoDeContadores } from './Contadores';
import { ModeracaoSection } from './Moderacao';
import { ComandosSection } from './Comandos';
import { AgendadasSection } from './Agendadas';
import { MeuAniversario } from './Aniversario';
import { MeusIdiomas } from './IdiomasDoPerfil';
import { AoAbrir } from './AoAbrir';
import { QuemVisita } from './QuemVisita';
import { SorteiosSection } from './Sorteios';
import { TicketsSection } from './Tickets';
import { CargosAutomaticosSection } from './CargosAutomaticos';
import { DestaquesSection } from './Destaques';
import { ConfirmDialog } from './ConfirmDialog';
import { BanidosDaComunidade } from './BanidosDaComunidade';
import { RegistroDeModeracao } from './RegistroDeModeracao';
import { ConvitesDaComunidade } from './ConfigurarConvite';
import { SHORTCUT_LABELS, desktopBridge } from './desktop';
import { NOME_DO_MOTOR, aoMudarMotor, lerEstadoDaSupressao, supressaoPrevista, type EstadoDaSupressao } from './microfone';
import { nomeDaConta, nomeDe, useDirectory } from './directory';
import { CapaDaComunidade } from './CapaDaComunidade';
import { CommunityIcon } from './CommunityIcon';
import { PainelDoSelo } from './PainelDoSelo';
import { LixeiraDeCanais } from './LixeiraDeCanais';
import { ImageCropper } from './ImageCropper';
import { playSoundboard } from './soundboard';
import { sounds } from './sounds';
import type { Community, CommunityMember, Emoji, Role, Sound, User } from './types';
import { MAX_SOUND_SECONDS, emojiNameFromFile, imageFromClipboard, imageFromClipboardEvent, prepareBanner, prepareImage, prepareSound, readAsDataUrl } from './upload';
import { type Voice } from './useVoice';
import { EmojiPackCatalog } from './EmojiPackCatalog';
import { PackCatalog } from './PackCatalog';
import { classeDoFundo, CORES_DE_NOME, corDoNome, FUNDOS } from './profileStyles';
import { EntradasLigadas } from './EntradasLigadas';
import { EFFECT_ICONS } from './VoiceEffectButton';
import { VOICE_EFFECTS, connectVoiceEffect } from './voiceEffects';
import { SomPorEndereco } from './SomPorEndereco';

export type SettingsSection = Section;

type Section = 'account' | 'familia' | 'guarda-roupa' | 'aparencia' | 'graficos' | 'voice' | 'sounds' | 'acessibilidade' | 'idioma' | 'community' | 'members' | 'moderacao' | 'comandos' | 'tickets' | 'cargos-automaticos' | 'agendadas' | 'sorteios' | 'destaques' | 'registro' | 'emojis' | 'soundboard';

// Os desenhos animados ficam aqui, nos menus: são poucos, aparecem um de cada vez e reagem ao passar
// o mouse, que é onde esse tipo de ícone rende sem competir com os botões da chamada.
const USER_SECTIONS: { id: Section; label: string; icon: ReactNode }[] = [
  { id: 'account', label: chave('Minha conta'), icon: <AnimatedIcon name="avatar" size={20} /> },
  // A APARÊNCIA FICA LOGO DEPOIS DA CONTA, com duas orelhas de fichário (09/11/2026, o desenho dele): o Aplicativo (a
  // paleta e a cor de destaque) e o Avatar (o personagem, o bicho do quarto e os enfeites do perfil). A orelha do Avatar
  // é o guarda-roupa: o do quarto abre nela ('guarda-roupa', abaixo, é o atalho até ela). Ver Aparencia.tsx.
  { id: 'aparencia', label: chave('Aparência'), icon: <Sparkles size={20} /> },
  // OS GRÁFICOS DO QUARTO E DO SALÃO ganharam lugar próprio (pedido dele, 17/10/2026): dentro da Aparência ninguém os
  // achava, e não são cosmético, são o peso que o Syden põe no computador. Ver Graficos.tsx.
  { id: 'graficos', label: chave('Gráficos'), icon: <Gauge size={20} /> },
  // A FAMÍLIA (17/10/2026, ECA Digital): o menor vê as proteções dele e o código para o responsável; o adulto liga a
  // conta de um filho e acompanha. Ver Familia.tsx.
  { id: 'familia', label: chave('Família'), icon: <HeartHandshake size={20} /> },
  { id: 'voice', label: chave('Voz e vídeo'), icon: <AnimatedIcon name="microfone" size={20} /> },
  // O despertador sacode forte demais no ritmo original; num menu, meia velocidade basta para dar vida.
  { id: 'sounds', label: chave('Notificações'), icon: <AnimatedIcon name="alarme" size={20} speed={0.5} /> },
  { id: 'acessibilidade', label: chave('Acessibilidade'), icon: <Accessibility size={20} /> },
  { id: 'idioma', label: chave('Idioma'), icon: <Languages size={20} /> },
];

/** Seções que só quem administra enxerga: as regras e o que o Syden publica sozinho são dela. */
const SO_PARA_QUEM_ADMINISTRA: Section[] = ['moderacao', 'comandos', 'tickets', 'cargos-automaticos', 'agendadas', 'sorteios', 'destaques', 'registro'];

const COMMUNITY_SECTIONS: { id: Section; label: string; icon: ReactNode }[] = [
  // Comunidade e Membros seguem com os ícones de traço: o desenho de videochamada é colorido demais para
  // o menu, e o de pessoa não aparece direito parado.
  { id: 'community', label: chave('Comunidade'), icon: <Hash size={18} /> },
  { id: 'members', label: chave('Membros'), icon: <Users size={18} /> },
  // Só aparece para quem administra (ver o filtro no menu): as regras e a lista de palavras são dela.
  { id: 'moderacao', label: chave('Moderação'), icon: <ShieldCheck size={18} /> },
  { id: 'comandos', label: chave('Comandos'), icon: <TerminalSquare size={18} /> },
  { id: 'tickets', label: chave('Tickets'), icon: <TicketIcon size={18} /> },
  { id: 'cargos-automaticos', label: chave('Cargos automáticos'), icon: <BadgeCheck size={18} /> },
  { id: 'agendadas', label: chave('Mensagens agendadas'), icon: <CalendarClock size={18} /> },
  { id: 'sorteios', label: chave('Sorteios'), icon: <Gift size={18} /> },
  { id: 'destaques', label: chave('Destaques'), icon: <Star size={18} /> },
  // O REGISTRO DE MODERAÇÃO (23/11/2026): quem fez o quê sobre quem. Ver RegistroDeModeracao.tsx.
  { id: 'registro', label: chave('Registro de moderação'), icon: <ScrollText size={18} /> },
  { id: 'emojis', label: chave('Emojis'), icon: <AnimatedIcon name="emoji" size={20} /> },
  { id: 'soundboard', label: chave('Soundboard'), icon: <AnimatedIcon name="musica" size={20} /> },
];

const KB = 1024;

/** Quem administra a comunidade aberta (dono ou administrador) mexe em tudo o que é dela. */
const manages = (community: Community) => community.role === 'owner' || community.role === 'admin';

export function SettingsModal({
  secaoInicial = 'account',
  ancoraInicial,
  user,
  community,
  voice,
  onClose,
  onLogout,
  onCommunityChanged,
}: {
  /** Em que aba a janela abre: a vila manda direto para os pacotes de sons. */
  secaoInicial?: Section;
  /** O id de um título dentro da aba, para a janela já abrir rolada até ele (clicar na capa leva à capa). */
  ancoraInicial?: string;
  user: User;
  community: Community | undefined;
  voice: Voice;
  onClose: () => void;
  onLogout: () => void;
  onCommunityChanged: () => void;
}) {
  const t = useT();
  // 'guarda-roupa' não é uma aba do menu: é a Aparência aberta na orelha do Avatar (o guarda-roupa do quarto, o lápis do perfil)
  const [section, setSection] = useState<Section>(secaoInicial === 'guarda-roupa' ? 'aparencia' : secaoInicial);
  const [orelha, setOrelha] = useState<OrelhaDaAparencia>(secaoInicial === 'guarda-roupa' ? 'avatar' : 'aplicativo');
  const abrirOAvatar = () => {
    setOrelha('avatar');
    setSection('aparencia');
  };
  const [ferramentasAbertas, setFerramentasAbertas] = useState(false);
  const ferramentaAberta = SO_PARA_QUEM_ADMINISTRA.includes(section);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!ancoraInicial) return;
    // Um quadro depois de abrir: a aba precisa estar desenhada para o título existir.
    const rolar = () => document.getElementById(ancoraInicial)?.scrollIntoView({ block: 'start' });
    const quadro = requestAnimationFrame(rolar);
    // E de novo quando o que fica ACIMA termina de carregar (o editor das boas-vindas cresce centenas de pixels): o
    // Chromium compensa sozinho, o Safari não, e a capa sairia da vista (revisão de 02/11/2026).
    const depois = window.setTimeout(rolar, 700);
    return () => {
      cancelAnimationFrame(quadro);
      window.clearTimeout(depois);
    };
  }, [ancoraInicial]);

  return (
    <div className="settings" role="dialog" aria-modal="true" aria-label={t('Configurações')}>
      <nav className="settings-nav">
        <div className="settings-nav-inner">
          <h4>{t('Configurações do usuário')}</h4>
          {USER_SECTIONS.map((s) => (
            <button key={s.id} className={`settings-tab${section === s.id ? ' active' : ''}`} onClick={() => setSection(s.id)}>
              {s.icon} {t(s.label)}
            </button>
          ))}
          {community && (
            <>
              <hr />
              <h4 title={community.name}>{community.name}</h4>
              {COMMUNITY_SECTIONS.filter((s) => !SO_PARA_QUEM_ADMINISTRA.includes(s.id)).map((s) => (
                <button key={s.id} className={`settings-tab${section === s.id ? ' active' : ''}`} onClick={() => setSection(s.id)}>
                  {s.icon} {t(s.label)}
                </button>
              ))}
              {/* AS FERRAMENTAS DE QUEM ADMINISTRA, RECOLHIDAS (pedido dele, 17/10/2026: "temos muitas opções de
                  configurações"): sete itens que se usam ao montar a comunidade e quase nunca depois. Abrem sozinhas
                  quando uma delas é a aba aberta. */}
              {manages(community) && (
                <>
                  <button
                    className="settings-tab settings-grupo"
                    aria-expanded={ferramentasAbertas || ferramentaAberta}
                    onClick={() => setFerramentasAbertas((a) => !(a || ferramentaAberta))}
                  >
                    <Wrench size={18} /> {t('Ferramentas')}
                    <ChevronDown size={16} className="settings-grupo-seta" aria-hidden="true" />
                  </button>
                  {(ferramentasAbertas || ferramentaAberta) &&
                    COMMUNITY_SECTIONS.filter((s) => SO_PARA_QUEM_ADMINISTRA.includes(s.id)).map((s) => (
                      <button key={s.id} className={`settings-tab settings-sub${section === s.id ? ' active' : ''}`} onClick={() => setSection(s.id)}>
                        {s.icon} {t(s.label)}
                      </button>
                    ))}
                </>
              )}
            </>
          )}
          <hr />
          <button className="settings-tab danger" onClick={onLogout}>
            <LogOut size={18} /> {t('Sair da conta')}
          </button>
        </div>
      </nav>

      <main className="settings-content">
        <div className="settings-content-inner">
          {section === 'account' && (
            <>
              <AccountSection user={user} onDeleted={onLogout} aoTrocarAvatar={abrirOAvatar} />
              <MeuAniversario />
              <MeusIdiomas />
              <AoAbrir />
              <QuemVisita />
              {/* O selo e os bloqueios são escolhas da PESSOA, não da comunidade: por isso moram na
                  aba da conta, junto com o resto do que só diz respeito a ela. */}
              <EscolherSelo />
              <PessoasBloqueadas />
            </>
          )}
          {section === 'familia' && <FamiliaSection />}
          {section === 'graficos' && <GraficosSection />}
          {section === 'aparencia' && (
            <Aparencia
              user={user}
              orelha={orelha}
              aoTrocarOrelha={setOrelha}
              editorDaFoto={<AvatarEditor user={user} />}
              aoAbrirPacotes={() => setSection('soundboard')}
            />
          )}
          {section === 'voice' && <VoiceSection voice={voice} />}
          {section === 'sounds' && <SoundsSection userId={user.id} />}
          {section === 'acessibilidade' && <AcessibilidadeSection />}
          {section === 'idioma' && <IdiomaSection />}
          {community && section === 'community' && (
            <>
              <CommunitySection
                community={community}
                onChanged={onCommunityChanged}
                onLeft={() => {
                  onCommunityChanged();
                  onClose();
                }}
              />
              {/* Depois do nome e do ícone: o selo é a identidade que a comunidade CONQUISTOU, e
                  faz sentido lê-la logo abaixo da que ela simplesmente escolheu. */}
              <PainelDoSelo communityId={community.id} />
              {/* A lixeira vem por último de propósito: ninguém abre esta aba para ver o que apagou, e
                  sim para mexer no nome, no ícone ou no selo. Ela fica onde quem PROCURA por ela
                  encontra — e o diálogo de excluir canal diz o caminho até aqui. */}
              <LixeiraDeCanais communityId={community.id} />
            </>
          )}
          {community && section === 'members' && <MembersSection user={user} community={community} />}
          {community && section === 'moderacao' && manages(community) && <ModeracaoSection community={community} />}
          {community && section === 'comandos' && manages(community) && <ComandosSection community={community} />}
          {community && section === 'tickets' && manages(community) && <TicketsSection community={community} />}
          {community && section === 'cargos-automaticos' && manages(community) && <CargosAutomaticosSection community={community} />}
          {community && section === 'agendadas' && manages(community) && <AgendadasSection community={community} />}
          {community && section === 'sorteios' && manages(community) && <SorteiosSection community={community} />}
          {community && section === 'destaques' && manages(community) && <DestaquesSection community={community} />}
          {community && section === 'registro' && manages(community) && <RegistroDeModeracao communityId={community.id} />}
          {community && section === 'emojis' && <EmojisSection user={user} community={community} />}
          {community && section === 'soundboard' && <SoundboardSection user={user} community={community} />}
        </div>
        <button className="settings-close" onClick={onClose} aria-label={t('Fechar configurações')}>
          <span className="settings-close-circle">
            <X size={18} />
          </span>
          {t('ESC')}
        </button>
      </main>
    </div>
  );
}

/**
 * O e-mail da conta. É opcional, e a tela diz para que serve: sem ele, quem esquece a senha perde a conta,
 * porque não há para onde mandar o link. Trocar o endereço pede a senha, já que ele é a chave da
 * recuperação — com o computador destravado, trocar o e-mail seria tomar a conta.
 */
function EmailDaConta() {
  const t = useT();
  const [atual, setAtual] = useState<{ email: string | null; verifiedAt: string | null; envioLigado: boolean } | null>(null);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [recado, setRecado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    void api<{ email: string | null; verifiedAt: string | null; envioLigado: boolean }>('/api/me/email')
      .then((dados) => {
        setAtual(dados);
        setEmail(dados.email ?? '');
      })
      .catch(() => {});
  }, []);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setOcupado(true);
    setRecado(null);
    try {
      const r = await api<{ email: string; rascunho: boolean }>('/api/me/email', {
        method: 'PUT',
        body: { email, password: senha },
      });
      setSenha('');
      setAtual({ email: r.email, verifiedAt: null, envioLigado: atual?.envioLigado ?? false });
      setRecado({
        ok: true,
        texto: r.rascunho
          ? t('Endereço guardado. O envio de e-mail ainda não está ligado neste servidor, então o link de confirmação ficou no registro do servidor.')
          : t('Endereço guardado. Confira a sua caixa de entrada para confirmar.'),
      });
    } catch (e) {
      setRecado({ ok: false, texto: (e as Error).message });
    }
    setOcupado(false);
  }

  if (!atual) return null;

  return (
    <>
      <h3>{t('E-mail')}</h3>
      <p className="settings-hint">
        {t('Serve para recuperar a senha e para avisar você se algo acontecer com o Syden. Sem e-mail, uma senha esquecida não tem volta.')}
      </p>
      {atual.email && (
        <p className={atual.verifiedAt ? 'form-success' : 'settings-hint'}>
          {atual.verifiedAt
            ? t('{email} — confirmado', { email: isolar(atual.email) })
            : t('{email} — ainda não confirmado', { email: isolar(atual.email) })}
        </p>
      )}
      <form className="settings-form" onSubmit={salvar}>
        <label>
          {t('Endereço')}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label>
          {t('Sua senha, para confirmar que é você')}
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" required />
        </label>
        {recado && <p className={recado.ok ? 'form-success' : 'form-error'}>{recado.texto}</p>}
        <button className="btn-primary" disabled={ocupado}>
          {ocupado ? t('Salvando…') : atual.email ? t('Trocar o e-mail') : t('Salvar o e-mail')}
        </button>
      </form>
    </>
  );
}

/**
 * "Sair dos outros aparelhos". Serve para o dia em que alguém esquece o Syden aberto no computador de
 * outra pessoa, ou perde o celular: sem isto, a sessão de lá continuaria valendo por 30 dias e não
 * haveria nada a fazer a respeito.
 */
function OutrosAparelhos() {
  const t = useT();
  const [feito, setFeito] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function sair() {
    setOcupado(true);
    setErro(null);
    try {
      const { token } = await api<{ token: string }>('/api/me/sessions/revoke', { method: 'POST' });
      saveToken(token); // esta janela continua logada, com a sessão nova
      setFeito(true);
    } catch (e) {
      setErro((e as Error).message);
    }
    setOcupado(false);
  }

  return (
    <>
      <h3>{t('Outros aparelhos')}</h3>
      <p className="settings-hint">
        {t('Desconecta o Syden em todos os outros computadores e celulares. Você continua conectado aqui.')}
      </p>
      {feito ? (
        <p className="form-success">{t('Pronto: só este aparelho continua conectado.')}</p>
      ) : (
        <button type="button" className="btn-secondary" onClick={sair} disabled={ocupado}>
          {ocupado ? t('Desconectando…') : t('Sair dos outros aparelhos')}
        </button>
      )}
      {erro && <p className="form-error">{erro}</p>}
    </>
  );
}

// ---------- Minha conta ----------

function AccountSection({ user, onDeleted, aoTrocarAvatar }: { user: User; onDeleted: () => void; aoTrocarAvatar: () => void }) {
  const t = useT();
  // Conta criada pelo Google/GitHub não tem senha nenhuma. Isso muda dois formulários desta tela: o
  // de senha (que passa a DEFINIR a primeira, sem pedir a atual) e o de excluir (que confirma pelo
  // nome, porque não há senha para digitar).
  const [temSenha, setTemSenha] = useState<boolean | null>(null);

  useEffect(() => {
    void api<{ temSenha: boolean }>('/api/me/social')
      .then((r) => setTemSenha(r.temSenha))
      // Servidor antigo, sem essa rota: segue como sempre foi, pedindo a senha atual.
      .catch(() => setTemSenha(true));
  }, []);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (next !== confirm) return setMessage({ ok: false, text: 'A confirmação não bate com a nova senha.' });
    setBusy(true);
    try {
      // O servidor devolve um token novo porque trocar a senha derruba as sessões antigas — inclusive a
      // desta janela, se não guardarmos o novo aqui na hora.
      const { token } = await api<{ token: string }>('/api/me/password', {
        method: 'POST',
        body: { currentPassword: current, newPassword: next },
      });
      saveToken(token);
      setTemSenha(true);
      setMessage({
        ok: true,
        text: temSenha === false ? t('Senha definida. Agora dá para entrar com nome e senha também.') : t('Senha alterada. Os outros aparelhos foram desconectados.'),
      });
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  }

  return (
    <>
      <h2>{t('Minha conta')}</h2>
      <CartaoDaConta user={user} aoTrocarAvatar={aoTrocarAvatar} />
      <NomeDeExibicao user={user} />

      <h3>{temSenha === false ? t('Definir uma senha') : t('Trocar senha')}</h3>
      <form className="settings-form" onSubmit={submit}>
        {temSenha === false ? (
          <p className="settings-hint">
            {t('Você entrou por um serviço de fora e ainda não tem senha nesta conta. Defina uma aqui: passa a valer como segundo jeito de entrar, e é o que permite desligar aquele serviço depois.')}
          </p>
        ) : (
          <label>
            {t('Senha atual')}
            <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
          </label>
        )}
        <label>
          {t('Nova senha')}
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={6} required />
        </label>
        <label>
          {t('Confirmar nova senha')}
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        </label>
        {message && <p className={message.ok ? 'form-success' : 'form-error'}>{message.text}</p>}
        <button className="btn-primary" disabled={busy}>
          {busy ? t('Salvando…') : temSenha === false ? t('Definir a minha senha') : t('Salvar nova senha')}
        </button>
      </form>

      <EmailDaConta />

      <EntradasLigadas />

      {/* O catálogo das insígnias e a vitrine (19/11/2026): o mesmo do Guarda-roupa. */}
      <CatalogoDeInsignias />

      <OutrosAparelhos />

      <LevarMeusDados />

      <DeleteAccount onDeleted={onDeleted} temSenha={temSenha !== false} username={user.username} />

      {/* Com a barra na frente: estas páginas moram na raiz do site, e o Syden mora em /app/. Sem ela
          o navegador procurava /app/privacidade.html, que não existe — ver AuthScreen.tsx. */}
      <p className="settings-legal">
        <a href="/privacidade.html" target="_blank" rel="noreferrer">
          {t('Política de privacidade')}
        </a>
        {' · '}
        <a href="/termos.html" target="_blank" rel="noreferrer">
          {t('Termos de uso')}
        </a>
      </p>
    </>
  );
}

/**
 * LEVAR SEUS DADOS (LGPD, art. 18): a política prometia o botão, e a tela não tinha (achado de 17/10/2026). Baixa o
 * arquivo com tudo o que o Syden guarda sobre a pessoa (GET /api/me/dados), em JSON, que qualquer programa lê.
 */
function LevarMeusDados() {
  const t = useT();
  const [erro, setErro] = useState<string | null>(null);
  const [baixando, setBaixando] = useState(false);
  async function baixar() {
    setBaixando(true);
    setErro(null);
    try {
      const r = await fetch(`${API_URL}/api/me/dados`, { headers: { authorization: `Bearer ${loadToken() ?? ''}` } });
      if (!r.ok) throw new Error(t('Não deu para gerar o arquivo agora. Tente de novo.'));
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = 'meus-dados-no-syden.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setErro((e as Error).message);
    }
    setBaixando(false);
  }
  return (
    <>
      <h3>{t('Levar seus dados')}</h3>
      <div className="settings-card">
        <p className="settings-hint">{t('Baixa um arquivo com tudo o que o Syden guarda sobre você.')}</p>
        <button type="button" className="btn-secondary" disabled={baixando} onClick={() => void baixar()}>
          {baixando ? t('Gerando…') : t('Baixar meus dados')}
        </button>
        {erro && <p className="form-error">{erro}</p>}
      </div>
    </>
  );
}

/**
 * Excluir a conta, com uma confirmação deliberada.
 *
 * Quem entrou pelo Google/GitHub **não tem senha para digitar**, e confirma escrevendo o próprio nome
 * — o mesmo caminho que o GitHub usa para apagar repositório. Sem isto, uma conta criada por engano no
 * caminho social ficava impossível de apagar.
 */
function DeleteAccount({ onDeleted, temSenha, username }: { onDeleted: () => void; temSenha: boolean; username: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api('/api/me/delete', { method: 'POST', body: { password, confirmacao } });
      onDeleted();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <h3>{t('Excluir conta')}</h3>
      <div className="settings-card danger-zone">
        <p>
          {t('Apaga a sua conta, as suas mensagens e o seu avatar. Os canais, emojis e sons que você criou continuam no servidor para os outros.')}{' '}
          <strong>{t('Não dá para desfazer.')}</strong>
        </p>
        {/* A RETENÇÃO DE 90 DIAS É DITA AQUI, e não só na política de privacidade.
            
            Quem aperta este botão acredita que apagou tudo — é o que a frase acima promete. Guardar
            uma cópia por noventa dias sem avisar NESTA TELA seria esconder no rodapé do site uma
            informação que muda a decisão. Quem quiser o detalhe clica; quem só quer saber que existe
            já soube. */}
        <p className="settings-hint">
          {t('Uma cópia do que você escreveu fica 90 dias fora do app, para o caso de pedido de autoridade. Ninguém a lê pelo Syden.')}{' '}
          <a href="https://syden.chat/privacidade.html" target="_blank" rel="noreferrer noopener">
            {t('Política de privacidade')}
          </a>
        </p>
        {open ? (
          <form className="settings-form" onSubmit={submit}>
            {temSenha ? (
              <label>
                {t('Digite sua senha para confirmar')}
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  autoFocus
                  required
                />
              </label>
            ) : (
              <label>
                {t('Escreva')} <strong>{username}</strong> para confirmar
                <input value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} autoComplete="off" autoFocus required />
              </label>
            )}
            {error && <p className="form-error">{error}</p>}
            <div className="danger-actions">
              <button type="button" className="link-button" onClick={() => setOpen(false)}>
                {t('Cancelar')}
              </button>
              <button className="btn-danger" disabled={busy || (temSenha ? !password : confirmacao.trim().toLowerCase() !== username.toLowerCase())}>
                {busy ? t('Excluindo…') : t('Excluir minha conta para sempre')}
              </button>
            </div>
          </form>
        ) : (
          <button className="btn-danger" onClick={() => setOpen(true)}>
            {t('Excluir minha conta')}
          </button>
        )}
      </div>
    </>
  );
}

/**
 * A LETRA DO NOME DA COMUNIDADE.
 *
 * CADA OPÇÃO É DESENHADA NA PRÓPRIA LETRA que ela oferece, e não num rótulo neutro. "Com serifa" e
 * "Estreita" não dizem nada a quem não mexe com tipografia — mas a palavra escrita naquela letra diz
 * tudo, e de uma olhada. É a mesma razão pela qual o guarda-roupa mostra amostra em vez de só o nome.
 *
 * Nenhuma delas baixa fonte: são pilhas que todo sistema já tem. O porquê está em
 * web/src/fontesDaComunidade.ts, e é o mesmo motivo que fez a capa ser baixada pelo servidor.
 */
function LetraDaComunidade({ community, onChanged }: { community: Community; onChanged: () => void }) {
  const t = useT();
  const [erro, setErro] = useState<string | null>(null);
  const atual = community.fonte || 'padrao';
  const escondidas = FONTES_DA_COMUNIDADE.filter((fonte) => fonte.id !== atual && !fonteCobre(fonte, community.name)).length;

  const efeitoAtual = community.efeito || 'sem-efeito';

  async function escolher(fonte: string, efeito: string) {
    setErro(null);
    try {
      await api(`/api/communities/${community.id}/fonte`, { method: 'PUT', body: { fonte, efeito } });
      onChanged();
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  return (
    <>
      <div className="letras-da-comunidade" role="group" aria-label={t('Letra do nome')}>
        {/* Só as que têm todas as letras do nome — e a escolhida, sempre: sumir com ela da lista
            deixaria a comunidade usando uma letra que não aparece em lugar nenhum para trocar. */}
        {FONTES_DA_COMUNIDADE.filter((fonte) => fonte.id === atual || fonteCobre(fonte, community.name)).map((fonte) => (
          <button
            key={fonte.id}
            type="button"
            className={`letra-opcao${atual === fonte.id ? ' escolhida' : ''}`}
            aria-pressed={atual === fonte.id}
            onClick={() => void escolher(fonte.id, efeitoAtual)}
          >
            {/* O NOME DA COMUNIDADE, e não um texto de exemplo: é ele que vai ficar nessa letra, com
                os acentos e o tamanho que ele tem de verdade. E JÁ COM O EFEITO ESCOLHIDO, para a
                amostra mostrar a combinação que vai valer, e não uma das metades. */}
            <span
              className="letra-amostra"
              style={{ fontFamily: fonte.pilha || undefined }}
              data-efeito={efeitoDaComunidade(community.efeito)}
            >
              {community.name}
            </span>
            <small>{t(fonte.nome)}</small>
          </button>
        ))}
      </div>

      {escondidas > 0 && (
        <p className="settings-hint">{t('Escondidas por não terem todas as letras deste nome: {n}', { n: algarismos(escondidas) })}</p>
      )}

      <div className="letras-da-comunidade efeitos" role="group" aria-label={t('Efeito do nome')}>
        {EFEITOS_DA_COMUNIDADE.map((efeito) => (
          <button
            key={efeito.id}
            type="button"
            className={`letra-opcao${efeitoAtual === efeito.id ? ' escolhida' : ''}`}
            aria-pressed={efeitoAtual === efeito.id}
            onClick={() => void escolher(atual, efeito.id)}
          >
            <span
              className="letra-amostra"
              style={{ fontFamily: pilhaDaFonte(community.fonte) || undefined }}
              data-efeito={efeitoDaComunidade(efeito.id)}
            >
              {community.name}
            </span>
            <small>{t(efeito.nome)}</small>
          </button>
        ))}
      </div>
      {erro ? <p className="form-error">{erro}</p> : null}
    </>
  );
}

// ---------- A comunidade em si ----------

/**
 * Quantos caracteres cabem no nome da comunidade — CONTADOS COMO QUEM LÊ OS VÊ.
 *
 * O servidor confere o mesmo número do mesmo jeito (ver `communityName`, em routes.ts). São as duas
 * pontas de uma regra só, e é por isso que o número está escrito aqui com nome em vez de solto
 * dentro do JSX.
 */
const LETRAS_DO_NOME = 40;

function CommunitySection({
  community,
  onChanged,
  onLeft,
}: {
  community: Community;
  onChanged: () => void;
  onLeft: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(community.name);
  const [invite, setInvite] = useState(community.inviteCode);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<'leave' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emojiAberto, setEmojiAberto] = useState(false);
  const campoDoNome = useRef<HTMLInputElement>(null);
  const isOwner = community.role === 'owner';
  const canManage = isOwner || community.role === 'admin';

  /**
   * O emoji entra ONDE O CURSOR ESTÁ, e não grudado no fim.
   *
   * Quase todo mundo quer o emoji no começo — é ele que vira o ícone da comunidade na coluna da
   * esquerda. Jogar sempre no fim obrigaria a recortar e colar para conseguir isso. O seletor fica
   * aberto de propósito: pôr dois emojis é comum, e fechar a cada clique faria reabrir toda vez.
   */
  /**
   * ABRIR O SELETOR ROLA O CAMPO ATÉ O PÉ DA TELA ANTES, e isso não é capricho.
   *
   * O seletor abre PARA CIMA (são 400 pixels de emoji; para baixo ele sairia por fora do modal), e
   * as Configurações rolam. Quem está no fim da página tem o campo do nome lá no alto, com uns 250
   * pixels acima dele — menos do que o seletor ocupa, e o que falta é cortado sem aviso.
   *
   * `block: 'end'` encosta o campo no pé da área que rola, que é a posição em que sobra espaço
   * acima dele: a altura inteira do painel.
   */
  useEffect(() => {
    if (emojiAberto) campoDoNome.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [emojiAberto]);

  function porEmojiNoNome(emoji: string) {
    const campo = campoDoNome.current;
    const inicio = campo?.selectionStart ?? name.length;
    const fim = campo?.selectionEnd ?? name.length;
    const novo = name.slice(0, inicio) + emoji + name.slice(fim);
    if (tamanhoVisivel(novo) > LETRAS_DO_NOME) return;
    setName(novo);
    requestAnimationFrame(() => {
      campo?.focus();
      const cursor = inicio + emoji.length;
      campo?.setSelectionRange(cursor, cursor);
    });
  }

  async function rename(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api(`/api/communities/${community.id}`, { method: 'PATCH', body: { name } });
      setMessage({ ok: true, text: t('Nome alterado.') });
      onChanged();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  }

  async function newInvite() {
    setBusy(true);
    try {
      const { inviteCode } = await api<{ inviteCode: string }>(`/api/communities/${community.id}/invite`, { method: 'POST' });
      setInvite(inviteCode);
      setMessage({ ok: true, text: t('Código novo criado. O anterior parou de funcionar.') });
      onChanged();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  }

  async function confirm() {
    setBusy(true);
    try {
      if (confirming === 'leave') await api(`/api/communities/${community.id}/leave`, { method: 'POST' });
      else await api(`/api/communities/${community.id}`, { method: 'DELETE' });
      setConfirming(null);
      onLeft();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      <h2>{t('Comunidade')}</h2>
      <p className="settings-lead">
        {community.memberCount === 1
          ? t('1 pessoa participa de {comunidade}.', { comunidade: isolar(community.name) })
          : t('{quantas} pessoas participam de {comunidade}.', {
              quantas: algarismos(community.memberCount),
              comunidade: isolar(community.name),
            })}
      </p>

      {canManage && (
        <>
          <EditorDeBoasVindas community={community} />
          <h3>{t('Imagem')}</h3>
          <CommunityIconEditor community={community} onChanged={onChanged} />
          <CommunityBannerEditor community={community} onChanged={onChanged} />
          <h3>{t('Convite')}</h3>
          <div className="settings-card">
            <p className="settings-hint">
              {t('Quem tiver este código entra na comunidade: pela tela de cadastro, se ainda não tem conta, ou pelo botão de entrar, se já usa o Syden.')}
            </p>
            <div className="invite-row">
              <code className="invite-code">{invite}</code>
              <button
                className="btn-secondary"
                onClick={() => {
                  void navigator.clipboard?.writeText(invite ?? '');
                  setMessage({ ok: true, text: t('Código copiado.') });
                }}
              >
                {t('Copiar')}
              </button>
              <button className="link-button" onClick={newInvite} disabled={busy}>
                {t('Gerar outro')}
              </button>
            </div>
          </div>

          <h3>{t('Letra do nome')}</h3>
          <p className="settings-hint">{t('A letra e o efeito valem para o nome da comunidade, no alto da lista de canais.')}</p>
          <LetraDaComunidade community={community} onChanged={onChanged} />

          <h3>{t('Nome')}</h3>
          <form className="settings-form" onSubmit={rename}>
            <label>
              {t('Nome da comunidade')}
              <div className="nome-com-emoji">
                <input
                  ref={campoDoNome}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  minLength={2}
                  maxLength={limiteDoCampo(name, LETRAS_DO_NOME)}
                  required
                />
                {/* `type="button"` não é detalhe: sem ele, o botão dentro de um <form> é de ENVIAR, e
                    abrir o seletor salvaria o nome. */}
                <button
                  type="button"
                  className={`icon-plain nome-com-emoji-botao${emojiAberto ? ' active' : ''}`}
                  title={t('Emojis')}
                  aria-label={t('Emojis')}
                  aria-expanded={emojiAberto}
                  onClick={() => setEmojiAberto((aberto) => !aberto)}
                >
                  <Smile size={20} />
                </button>
                {emojiAberto && (
                  <EmojiPicker apenasDoTeclado onPick={porEmojiNoNome} onClose={() => setEmojiAberto(false)} />
                )}
              </div>
            </label>
            <button className="btn-primary" disabled={busy || name === community.name || tamanhoVisivel(name.trim()) < 2}>
              {t('Salvar nome')}
            </button>
          </form>
        </>
      )}
      {message && <p className={message.ok ? 'form-success' : 'form-error'}>{message.text}</p>}

      <h3>{isOwner ? t('Apagar comunidade') : t('Sair da comunidade')}</h3>
      <div className="settings-card danger-zone">
        <p>
          {isOwner
            ? t('Apaga a comunidade para todo mundo, com os canais, as mensagens, os emojis e os sons dela. Não dá para desfazer.')
            : t('Você perde o acesso aos canais desta comunidade. Para voltar, vai precisar de um convite novo.')}
        </p>
        <div className="danger-actions">
          <button className="btn-danger" onClick={() => setConfirming(isOwner ? 'delete' : 'leave')}>
            {isOwner ? t('Apagar comunidade') : t('Sair da comunidade')}
          </button>
        </div>
      </div>

      {confirming && (
        <ConfirmDialog
          title={confirming === 'delete' ? t('Apagar comunidade') : t('Sair da comunidade')}
          confirmLabel={confirming === 'delete' ? t('Apagar') : t('Sair')}
          busy={busy}
          error={error}
          onConfirm={confirm}
          onCancel={() => {
            setConfirming(null);
            setError(null);
          }}
        >
          {confirming === 'delete' ? (
            <>
              {t('Apagar {comunidade} para todos os {quantos} membros? Os canais, as mensagens, os emojis e os sons somem junto.', {
                comunidade: isolar(community.name),
                quantos: algarismos(community.memberCount),
              })}
            </>
          ) : (
            <>
              {t('Sair de {comunidade}? As suas mensagens continuam lá para quem ficou.', { comunidade: isolar(community.name) })}
            </>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}

function CommunityIconEditor({ community, onChanged }: { community: Community; onChanged: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cropping, setCropping] = useState<File | null>(null);

  async function upload(image: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/communities/${community.id}/icon`, { method: 'PUT', body: { image } });
      setCropping(null);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/api/communities/${community.id}/icon`, { method: 'DELETE' });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      <div className="settings-card account-card">
        <CommunityIcon community={community} size={80} standalone />
        <div className="account-info">
          <div className="account-name">{community.name}</div>
        </div>
        <div className="account-actions">
          <FilePicker accept="image/png,image/jpeg,image/webp" disabled={busy} onFile={setCropping}>
            {busy ? 'Enviando…' : community.iconVersion === null ? t('Enviar imagem') : t('Trocar imagem')}
          </FilePicker>
          <PasteImage onImage={setCropping} onError={setError} />
          {community.iconVersion !== null && (
            <button className="link-button" onClick={remove} disabled={busy}>
              {t('Remover')}
            </button>
          )}
        </div>
      </div>
      {error ? (
        <p className="form-error">{error}</p>
      ) : (
        <p className="settings-hint">{t('Sem imagem, a comunidade aparece com as iniciais do nome.')}</p>
      )}
      {cropping && (
        <ImageCropper
          file={cropping}
          title={`Imagem de ${community.name}`}
          shape="rounded"
          onCancel={() => setCropping(null)}
          onDone={upload}
        />
      )}
    </>
  );
}

/**
 * A CAPA: a faixa larga no alto da lista de canais.
 *
 * Sem foto, a faixa mostra a ARTE que o dono escolheu para as boas-vindas (um degradê, ver
 * boasVindas.ts) — então nunca há faixa vazia, e pôr uma foto é melhorar o que já existe em vez de
 * preencher um buraco.
 */
function CommunityBannerEditor({ community, onChanged }: { community: Community; onChanged: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [endereco, setEndereco] = useState('');
  const [gifAberto, setGifAberto] = useState(false);
  // Sem chave do GIPHY no servidor o botão não existe: botão que não pode funcionar é pior do que
  // botão nenhum. É a mesma conta do seletor de GIF da caixa de mensagem.
  const [temGif, setTemGif] = useState(false);
  useEffect(() => {
    void gifsDisponiveis().then(setTemGif);
  }, []);

  /**
   * A CAPA VINDA DE UM ENDEREÇO — do GIPHY, do gifer, de onde for.
   *
   * QUEM BAIXA É O SERVIDOR, e a capa vira um arquivo nosso. A tela nunca aponta para o site de
   * fora: se apontasse, o navegador de CADA membro iria buscar a imagem lá, e o dono do endereço
   * ficaria com a lista de quem abriu a comunidade. É a mesma regra que fecha os GIFs das mensagens
   * numa lista de domínios (ver web/src/gifs.ts). O resto dos motivos está em server/src/buscarImagem.ts.
   */
  /**
   * O ENCAIXE MUDA NA HORA, sem botão de salvar — e sem reenviar a imagem.
   *
   * Isto se mexe várias vezes seguidas até ficar bom, com a prévia logo acima respondendo a cada
   * toque. Pedir "salvar" entre uma tentativa e outra transformaria um ajuste de meio minuto numa
   * tarefa; e é por isso que a rota é separada da que envia, senão cada arrastada da régua
   * reenviaria quatro megabytes de GIF.
   */
  /** A posição enquanto o dedo está em cima; `null` quando ninguém está arrastando. */
  const [arrastando, setArrastando] = useState<number | null>(null);
  const inicioDoArrasto = useRef<{ y: number; altura: number; de: number } | null>(null);
  const podeArrastar = Boolean(community.bannerVersion) && (community.capaEncaixe ?? 'preencher') !== 'inteira';

  function comecarArrasto(evento: ReactPointerEvent<HTMLDivElement>) {
    if (!podeArrastar) return;
    const caixa = evento.currentTarget.getBoundingClientRect();
    inicioDoArrasto.current = { y: evento.clientY, altura: caixa.height, de: community.capaPosicao ?? 50 };
    setArrastando(community.capaPosicao ?? 50);
    // Captura o ponteiro: sem isto, arrastar para fora da caixa larga o controle no meio do caminho
    // e a capa congela onde estava, que para quem está arrastando parece travamento.
    evento.currentTarget.setPointerCapture(evento.pointerId);
  }

  function moverArrasto(evento: ReactPointerEvent<HTMLDivElement>) {
    const inicio = inicioDoArrasto.current;
    if (!inicio) return;
    // ARRASTAR PARA BAIXO MOSTRA O TOPO. A imagem segue o dedo, então descer o dedo desce a imagem —
    // e o que entra na área visível é a parte de cima, que é uma posição MENOR.
    const andou = ((evento.clientY - inicio.y) / inicio.altura) * 100;
    setArrastando(Math.min(100, Math.max(0, Math.round(inicio.de - andou))));
  }

  function soltarArrasto() {
    const alvo = arrastando;
    inicioDoArrasto.current = null;
    setArrastando(null);
    if (alvo !== null && alvo !== (community.capaPosicao ?? 50)) void ajustar('preencher', alvo);
  }

  function pelaSeta(evento: ReactKeyboardEvent<HTMLDivElement>) {
    if (!podeArrastar) return;
    const passo = evento.key === 'ArrowUp' ? -5 : evento.key === 'ArrowDown' ? 5 : 0;
    if (!passo) return;
    evento.preventDefault();
    const alvo = Math.min(100, Math.max(0, (community.capaPosicao ?? 50) + passo));
    void ajustar('preencher', alvo);
  }

  async function ajustar(encaixe: string, posicao: number) {
    setError(null);
    try {
      await api(`/api/communities/${community.id}/capa/ajuste`, { method: 'PUT', body: { encaixe, posicao } });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function usarEndereco(event: FormEvent) {
    event.preventDefault();
    await mandarEndereco(endereco);
    setEndereco('');
  }

  async function mandarEndereco(url: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/communities/${community.id}/capa/endereco`, { method: 'PUT', body: { url } });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  async function enviar(file: File) {
    setBusy(true);
    setError(null);
    try {
      const image = await prepareBanner(file, 4096 * KB);
      await api(`/api/communities/${community.id}/capa`, { method: 'PUT', body: { image } });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  async function tirar() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/communities/${community.id}/capa`, { method: 'DELETE' });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      <h3 id="capa-da-comunidade">{t('Capa da comunidade')}</h3>
      {/*
       * ARRASTAR A CAPA, E NÃO MEXER NUMA RÉGUA.
       *
       * A régua pedia que a pessoa traduzisse um número para o que ia ver. Arrastando, o resultado É
       * o controle: a imagem acompanha o dedo e o que está na tela durante o arrasto é exatamente o
       * que fica no fim.
       *
       * SÓ SALVA AO SOLTAR. Durante o arrasto a posição mora num estado local, e a capa é desenhada
       * com ele; mandar ao servidor a cada movimento seriam dezenas de pedidos por segundo para um
       * valor que ainda vai mudar.
       *
       * UM ARRASTO DA ALTURA DA PRÉVIA percorre a faixa inteira. É uma escolha, e a alternativa seria
       * usar a sobra real da imagem — que exige saber o tamanho dela. Assim o movimento é previsível
       * e igual para qualquer imagem.
       *
       * E O TECLADO CONTINUA ALCANÇANDO: um controle que só existe no arrasto some para quem navega
       * por teclado. As setas movem de cinco em cinco e salvam na hora.
       */}
      <div
        className={`capa-previa-caixa${arrastando !== null ? ' arrastando' : ''}${podeArrastar ? ' arrastavel' : ''}`}
        role={podeArrastar ? 'slider' : undefined}
        tabIndex={podeArrastar ? 0 : undefined}
        aria-label={podeArrastar ? t('Arraste a capa para escolher a parte que aparece.') : undefined}
        aria-valuenow={podeArrastar ? (community.capaPosicao ?? 50) : undefined}
        aria-valuemin={podeArrastar ? 0 : undefined}
        aria-valuemax={podeArrastar ? 100 : undefined}
        onPointerDown={comecarArrasto}
        onPointerMove={moverArrasto}
        onPointerUp={soltarArrasto}
        onPointerCancel={soltarArrasto}
        onKeyDown={pelaSeta}
      >
        <CapaDaComunidade community={community} className="capa-previa" posicao={arrastando ?? undefined} />
      </div>
      <div className="account-actions">
        <FilePicker accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onFile={(f) => void enviar(f)}>
          {busy ? t('Enviando…') : community.bannerVersion ? t('Trocar a capa') : t('Enviar uma capa')}
        </FilePicker>
        {community.bannerVersion ? (
          <button className="link-button" onClick={() => void tirar()} disabled={busy}>
            {t('Tirar a capa')}
          </button>
        ) : null}
      </div>
      {/* PROCURAR O GIF AQUI DENTRO, em vez de um link para fora.
          Nem todo mundo sabe qual é o site de GIFs — e a resposta não precisa ser ensinar o
          endereço de um site: o Syden já tem a busca do GIPHY, usada na caixa de mensagem. Escolher
          aqui evita sair do app, abrir outra aba, achar o endereço certo e colar. O campo de colar
          continua logo abaixo, para quem achou o GIF em outro lugar. */}
      {temGif && (
        <div className="capa-gif">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setGifAberto((a) => !a)}>
            <Sparkles size={16} aria-hidden="true" /> {t('Escolher GIF')}
          </button>
          {gifAberto && (
            <GifPicker
              onPick={(gif) => {
                setGifAberto(false);
                void mandarEndereco(gif.url);
              }}
              onClose={() => setGifAberto(false)}
            />
          )}
        </div>
      )}
      <form className="capa-endereco" onSubmit={usarEndereco}>
        <input
          type="url"
          value={endereco}
          onChange={(e) => setEndereco(e.target.value)}
          aria-label={t('Endereço')}
          disabled={busy}
        />
        <button className="btn-secondary" disabled={busy || !endereco.trim()}>
          {t('Usar')}
        </button>
      </form>
      <p className="settings-hint">
        {t(
          'Também dá para colar o endereço de um GIF ou de uma imagem. O Syden baixa uma cópia e guarda: se o endereço sair do ar depois, a capa continua.',
        )}
      </p>
      {/* SÓ APARECE COM FOTO. Sem capa não há o que encaixar, e um controle que não faz nada é pior
          do que controle nenhum. */}
      {community.bannerVersion ? (
        <div className="capa-encaixe">
          <div className="capa-encaixe-modos" role="group" aria-label={t('Como vai ficar')}>
            {(
              [
                ['preencher', chave('Preencher')],
                ['inteira', chave('Imagem inteira')],
              ] as const
            ).map(([modo, rotulo]) => (
              <button
                key={modo}
                type="button"
                className={`btn-sutil${(community.capaEncaixe ?? 'preencher') === modo ? ' escolhido' : ''}`}
                aria-pressed={(community.capaEncaixe ?? 'preencher') === modo}
                onClick={() => void ajustar(modo, community.capaPosicao ?? 50)}
              >
                {t(rotulo)}
              </button>
            ))}
          </div>
          {/* A ALTURA SE ARRASTA NA PRÓPRIA CAPA, e não numa régua ao lado.
              Régua é um número abstrato que a pessoa traduz de cabeça para o que vai ver; arrastar
              a imagem É o resultado. Só vale preenchendo: mostrando a imagem inteira não há parte
              escondida para escolher. O teclado continua funcionando, nas setas. */}
          {(community.capaEncaixe ?? 'preencher') !== 'inteira' && (
            <span className="capa-encaixe-dica">{t('Arraste a capa para escolher a parte que aparece.')}</span>
          )}
        </div>
      ) : null}
      {error ? (
        <p className="form-error">{error}</p>
      ) : (
        <p className="settings-hint">
          {t('Uma imagem larga, de 1200 por 300 ou parecida. GIF animado vale, e anima de verdade. Sem capa, fica a arte que você escolheu nas boas-vindas.')}
        </p>
      )}
    </>
  );
}

// ---------- Membros da comunidade ----------

function RoleBadge({ role }: { role: Role }) {
  const t = useT();
  if (role === 'owner') return <span className="badge badge-owner">{t('Dono')}</span>;
  if (role === 'admin') return <span className="badge">{t('Administrador')}</span>;
  return null;
}

function MembersSection({ user, community }: { user: User; community: Community }) {
  const t = useT();
  const { members: directory } = useDirectory();
  const [removing, setRemoving] = useState<CommunityMember | null>(null);
  const [banindo, setBanindo] = useState<CommunityMember | null>(null);
  // Muda a cada banimento feito aqui, para a lista dos banidos (embaixo) ler de novo.
  const [vezDosBanidos, setVezDosBanidos] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const rank = (m: CommunityMember) => (m.role === 'owner' ? 2 : m.role === 'admin' ? 1 : 0);
  const members = [...directory.values()].sort((a, b) => rank(b) - rank(a) || nomeDe(a).localeCompare(nomeDe(b)));
  const isOwner = community.role === 'owner';
  const canManage = isOwner || community.role === 'admin';

  // Mesmas regras do servidor: administrador remove membro comum; outro administrador, só o dono; o dono, ninguém.
  const canRemove = (member: CommunityMember) =>
    member.id !== user.id && member.role !== 'owner' && (isOwner || (canManage && member.role !== 'admin'));

  async function toggleAdmin(member: CommunityMember) {
    setRoleError(null);
    try {
      await api(`/api/communities/${community.id}/members/${member.id}`, {
        method: 'PUT',
        body: { role: member.role === 'admin' ? 'member' : 'admin' },
      });
    } catch (e) {
      setRoleError((e as Error).message);
    }
  }

  async function confirmarBanimento() {
    if (!banindo) return;
    setBusy(true);
    try {
      await api(`/api/communities/${community.id}/members/${banindo.id}/banir`, { method: 'POST' });
      setBanindo(null);
      setError(null);
      setVezDosBanidos((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  async function confirmRemove() {
    if (!removing) return;
    setBusy(true);
    try {
      await api(`/api/communities/${community.id}/members/${removing.id}`, { method: 'DELETE' });
      setRemoving(null);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      <h2>{t('Membros')}</h2>
      <p className="settings-lead">
        {/* A FRASE É INTEIRA EM CADA CASO, e não montada de pedaços. Montar "N" + "pessoas" + "em" +
            nome funciona em português e quebra assim que a ordem das palavras muda: em turco o lugar
            vem antes, em coreano a partícula gruda no nome. Quem traduz precisa receber a frase
            toda. O número passa por algarismos() porque o bengali escreve ০১২৩৪৫৬৭৮৯, e o nome da
            comunidade por isolar() porque ele vem de fora e vai parar no meio de um texto árabe. */}
        {members.length === 1
          ? t('1 pessoa em {comunidade}.', { comunidade: isolar(community.name) })
          : t('{quantas} pessoas em {comunidade}.', { quantas: algarismos(members.length), comunidade: isolar(community.name) })}{' '}
        {isOwner
          ? t('Como dono, você escolhe quem administra e pode remover qualquer pessoa.')
          : canManage && t('Como administrador, você pode remover membros que não são administradores.')}
      </p>
      <p className="settings-hint">
        {t('Administradores podem apagar mensagens de qualquer pessoa, gerenciar todos os canais, emojis e sons desta comunidade e remover membros. Só o dono dá e tira esse cargo.')}
      </p>
      {canManage && (
        <>
          <h3>{t('Cargos')}</h3>
          <EditorDeCargos community={community} />
          <h3>{t('Níveis')}</h3>
          <ConfiguracaoDeNiveis community={community} />
          <h3>{t('Contadores')}</h3>
          <ConfiguracaoDeContadores community={community} />
          <h3>{t('Quem participa')}</h3>
        </>
      )}
      {roleError && <p className="form-error">{roleError}</p>}
      <div className="expression-list">
        {members.map((member) => (
          <div key={member.id} className="expression-row">
            <Avatar name={nomeDe(member)} userId={member.id} size={32} />
            <span className="expression-name">{nomeDe(member)}</span>
            <RoleBadge role={member.role} />
            {member.id === user.id && <span className="expression-author">{t('você')}</span>}
            {canManage ? <CargosDoMembro community={community} member={member} /> : <EtiquetasDeCargo ids={member.cargos} />}
            {isOwner && member.role !== 'owner' && (
              <button
                className="icon-plain expression-play"
                title={member.role === 'admin' ? `Tirar o cargo de administrador de ${nomeDe(member)}` : `Tornar ${nomeDe(member)} administrador`}
                aria-label={member.role === 'admin' ? `Tirar o cargo de administrador de ${nomeDe(member)}` : `Tornar ${nomeDe(member)} administrador`}
                onClick={() => toggleAdmin(member)}
              >
                {member.role === 'admin' ? <ShieldOff size={16} /> : <ShieldPlus size={16} />}
              </button>
            )}
            {canRemove(member) && (
              <button className="icon-plain expression-delete" title={t('Banir {pessoa}', { pessoa: nomeDe(member) })} aria-label={t('Banir {pessoa}', { pessoa: nomeDe(member) })} onClick={() => setBanindo(member)}>
                <Ban size={16} />
              </button>
            )}
            {canRemove(member) && (
              <button className="icon-plain expression-delete" title={`Remover ${nomeDe(member)}`} aria-label={`Remover ${nomeDe(member)}`} onClick={() => setRemoving(member)}>
                <UserX size={16} />
              </button>
            )}
          </div>
        ))}
      </div>
      {canManage && <BanidosDaComunidade key={vezDosBanidos} communityId={community.id} />}
      {canManage && <ConvitesDaComunidade communityId={community.id} />}
      {banindo && (
        <ConfirmDialog
          title={t('Banir da comunidade')}
          confirmLabel={t('Banir')}
          busy={busy}
          error={error}
          onConfirm={confirmarBanimento}
          onCancel={() => {
            setBanindo(null);
            setError(null);
          }}
        >
          {t('{pessoa} sai da comunidade e das chamadas dela na hora, e só volta se alguém que administra desbanir.', { pessoa: nomeDe(banindo) })}
        </ConfirmDialog>
      )}
      {removing && (
        <ConfirmDialog
          title={t('Remover membro')}
          confirmLabel="Remover"
          busy={busy}
          error={error}
          onConfirm={confirmRemove}
          onCancel={() => {
            setRemoving(null);
            setError(null);
          }}
        >
          {t('Remover')} <strong>{nomeDe(removing)}</strong> de {community.name}? A pessoa perde o acesso aos canais e sai de
          qualquer chamada na hora. A conta dela no Syden continua existindo. Para ela não voltar com o mesmo convite,
          troque o código em "Comunidade".
        </ConfirmDialog>
      )}
    </>
  );
}

/**
 * Os enfeites do perfil: a cor do nome e o fundo do cartão. Muda na hora, sem botão de salvar — cada
 * clique já manda para o servidor, que avisa todo mundo.
 */
function PerfilEditor({ user }: { user: User }) {
  const t = useT();
  const { members } = useDirectory();
  const eu = members.get(user.id);
  const [cor, setCor] = useState(eu?.nameColor ?? 'padrao');
  const [fundo, setFundo] = useState(eu?.banner ?? 'nenhum');
  // A MOLDURA MORAVA SÓ NA LOJA, e esta tela trazia duas das três peças do perfil. Quem procurasse
  // "o anel colorido que fulano tem" nas Configurações não achava nada, porque ele era o único
  // cosmético que não estava aqui — e nada na tela dizia que faltava um.
  const [moldura, setMoldura] = useState(eu?.moldura ?? 'nenhuma');
  const [erro, setErro] = useState<string | null>(null);

  /** Manda só o que mudou; o resto vai como está, porque a rota grava os três de uma vez. */
  async function guardar(mudanca: { cor?: string; fundo?: string; moldura?: string }) {
    const proximaCor = mudanca.cor ?? cor;
    const proximoFundo = mudanca.fundo ?? fundo;
    const proximaMoldura = mudanca.moldura ?? moldura;
    setCor(proximaCor);
    setFundo(proximoFundo);
    setMoldura(proximaMoldura);
    setErro(null);
    try {
      await api('/api/me/profile', {
        method: 'PUT',
        body: {
          nameColor: proximaCor === 'padrao' ? null : proximaCor,
          banner: proximoFundo === 'nenhum' ? null : proximoFundo,
          moldura: proximaMoldura === 'nenhuma' ? null : proximaMoldura,
        },
      });
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  return (
    <>
      <h3>{t('Meu perfil')}</h3>
      <p className="settings-hint">{t('É assim que os outros veem você na lista e nas conversas.')}</p>

      <div className={`perfil-previa ${classeDoFundo(fundo)}`}>
        <Avatar name={nomeDe(user)} userId={user.id} size={56} />
        <strong data-cor={corDoNome(cor)}>{nomeDe(user)}</strong>
      </div>

      <h4 className="perfil-titulo">{t('Cor do nome')}</h4>
      <div className="perfil-cores">
        {CORES_DE_NOME.map((opcao) => (
          <button
            key={opcao.id}
            className={`perfil-cor${cor === opcao.id ? ' ativa' : ''}`}
            title={t(opcao.label)}
            aria-label={t(opcao.label)}
            aria-pressed={cor === opcao.id}
            data-cor={corDoNome(opcao.id)}
            onClick={() => void guardar({ cor: opcao.id })}
          >
            <span aria-hidden="true">A</span>
          </button>
        ))}
      </div>

      <h4 className="perfil-titulo">{t('Fundo do perfil')}</h4>
      <div className="perfil-fundos">
        {FUNDOS.map((opcao) => (
          <button
            key={opcao.id}
            className={`perfil-fundo ${classeDoFundo(opcao.id)}${fundo === opcao.id ? ' ativo' : ''}`}
            aria-pressed={fundo === opcao.id}
            onClick={() => void guardar({ fundo: opcao.id })}
          >
            <span>{t(opcao.label)}</span>
            {opcao.animado && <small>{t('com movimento')}</small>}
          </button>
        ))}
      </div>

      <h4 className="perfil-titulo">{t('Moldura do avatar')}</h4>
      <div className="perfil-molduras">
        {Object.entries(MOLDURAS).map(([codigo, visual]) => (
          <button
            key={codigo}
            className={`perfil-moldura${moldura === codigo ? ' ativa' : ''}`}
            title={t(visual.nome)}
            aria-label={t(visual.nome)}
            aria-pressed={moldura === codigo}
            onClick={() => void guardar({ moldura: codigo })}
          >
            {/* A mesma marcação do avatar de verdade: o anel mora em .avatar[data-moldura]::after e
                em lugar nenhum mais, então qualquer amostra que não seja um .avatar não mostra nada. */}
            <span className="avatar perfil-moldura-bola" data-moldura={codigo === 'nenhuma' ? undefined : codigo} />
          </button>
        ))}
      </div>
      {erro && <p className="form-error">{erro}</p>}
    </>
  );
}

/**
 * O NOME DE EXIBIÇÃO (o "display name" do Discord): o nome que aparece em todo o Syden, conversas privadas incluídas. O
 * apelido de cada comunidade fica por cima dele lá dentro. Vazio volta ao nome da conta, que não muda e continua sendo o
 * de entrar e o do @. O servidor avisa todo mundo ("user:updated"), e a tela inteira troca o nome na hora.
 */
function NomeDeExibicao({ user }: { user: User }) {
  const t = useT();
  useDirectory(); // redesenha quando o nome muda (por esta aba ou por outra)
  const atual = nomeDaConta(user) === user.username ? '' : nomeDaConta(user);
  const [nome, setNome] = useState(atual);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function salvar(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const novo = await api<User>('/api/me/nome-de-exibicao', { method: 'PUT', body: { nomeDeExibicao: nome } });
      setNome(novo.nomeDeExibicao ?? '');
      setMessage({ ok: true, text: t('Salvo.') });
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  }

  return (
    <>
      <h3>{t('Nome de exibição')}</h3>
      <form className="settings-form" onSubmit={salvar}>
        <input value={nome} maxLength={32} placeholder={user.username} aria-label={t('Nome de exibição')} onChange={(e) => setNome(e.target.value)} />
        <p className="settings-hint">{t('É o nome que todos veem no Syden. Para entrar e nas menções com @, continua valendo o nome da conta.')}</p>
        {message && <p className={message.ok ? 'form-success' : 'form-error'}>{message.text}</p>}
        <button className="btn-primary" disabled={busy || nome.trim() === atual}>
          {t('Salvar')}
        </button>
      </form>
    </>
  );
}

/**
 * O CARTÃO DA CONTA, no alto de Minha conta: o avatar e os nomes. Trocar o avatar leva ao Guarda-roupa, que é onde ele
 * mora desde 09/11/2026 (a cara da pessoa num lugar só, a mesma tela que o guarda-roupa do quarto abre).
 */
function CartaoDaConta({ user, aoTrocarAvatar }: { user: User; aoTrocarAvatar: () => void }) {
  const t = useT();
  useDirectory(); // redesenha quando o avatar ou o nome mudam
  return (
    <div className="settings-card account-card">
      <Avatar name={user.username} userId={user.id} size={80} />
      <div className="account-info">
        <div className="account-name">{nomeDaConta(user)}</div>
        {/* Com nome de exibição, o nome da conta fica embaixo: é por ele que se entra e se é mencionado. */}
        {nomeDaConta(user) !== user.username && <div className="perfil-conta">{user.username}</div>}
      </div>
      <div className="account-actions">
        <button type="button" className="btn-secondary" onClick={aoTrocarAvatar}>
          <Shirt size={16} aria-hidden="true" /> {t('Trocar avatar')}
        </button>
      </div>
    </div>
  );
}

function AvatarEditor({ user }: { user: User }) {
  const t = useT();
  const { members } = useDirectory();
  const eu = members.get(user.id);
  const hasAvatar = (eu?.avatarVersion ?? null) !== null || !!eu?.avatarPronto;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cropping, setCropping] = useState<File | null>(null);

  async function upload(image: string) {
    setBusy(true);
    setError(null);
    try {
      await api('/api/me/avatar', { method: 'PUT', body: { image } });
      setCropping(null);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  // O GIF animado vai INTEIRO (04/11/2026): a tela de recorte o redesenharia num canvas e mataria a animação. O círculo mostra
  // o meio dele, e nas listas ele fica parado até o mouse passar (Avatar.tsx). O teto é o do servidor.
  async function escolher(arquivo: File) {
    if (arquivo.type !== 'image/gif') return setCropping(arquivo);
    if (arquivo.size > 5120 * 1024) return setError(t('O GIF do avatar pode ter até 5 MB.'));
    await upload(await readAsDataUrl(arquivo));
  }

  // O avatar por LINK (04/11/2026, pedido dele): o servidor baixa e guarda, como a capa, e entende o link da PÁGINA do GIF
  // (Tenor, GIPHY), que é o que quem copia um GIF costuma copiar. Vai inteiro, como o GIF do computador.
  const [endereco, setEndereco] = useState('');
  async function usarEndereco(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/api/me/avatar/endereco', { method: 'PUT', body: { url: endereco.trim() } });
      setEndereco('');
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    await api('/api/me/avatar', { method: 'DELETE' }).catch((e) => setError((e as Error).message));
    setBusy(false);
  }

  return (
    <>
      {/* No Guarda-roupa (09/11/2026), a prévia do personagem fica ao lado: aqui só o que se faz com o avatar. */}
      <div className="settings-card account-card avatar-acoes">
        <div className="account-actions">
          <FilePicker accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onFile={(f) => void escolher(f)}>
            {busy ? 'Enviando…' : hasAvatar ? t('Trocar avatar') : t('Enviar avatar')}
          </FilePicker>
          <PasteImage onImage={(f) => void escolher(f)} onError={setError} />
          {hasAvatar && (
            <button className="link-button" onClick={remove} disabled={busy}>
              {t('Remover')}
            </button>
          )}
        </div>
      </div>
      {error ? <p className="form-error">{error}</p> : <p className="settings-hint">{t('PNG, JPG ou WEBP, de qualquer tamanho: você escolhe o recorte. GIF animado vai inteiro, até 5 MB.')}</p>}
      <form className="capa-endereco" onSubmit={usarEndereco}>
        <input type="url" value={endereco} onChange={(e) => setEndereco(e.target.value)} aria-label={t('Endereço')} disabled={busy} />
        <button className="btn-secondary" disabled={busy || !endereco.trim()}>
          {t('Usar')}
        </button>
      </form>
      <p className="settings-hint">{t('Ou cole o link de um GIF ou de uma imagem, do Tenor e do GIPHY também. O Syden baixa uma cópia e guarda.')}</p>
      {cropping && (
        <ImageCropper file={cropping} title={t('Ajustar o avatar')} shape="circle" onCancel={() => setCropping(null)} onDone={upload} />
      )}
    </>
  );
}

/**
 * Botão "Colar imagem" ao lado do de escolher arquivo, e Ctrl+V funcionando na tela toda: serve para quem
 * copiou uma imagem da internet ou recortou algo na tela, sem precisar salvar arquivo antes.
 */
function PasteImage({ onImage, onError }: { onImage: (file: File) => void; onError: (message: string) => void }) {
  const t = useT();
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const file = imageFromClipboardEvent(event);
      if (file) {
        event.preventDefault();
        onImage(file);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [onImage]);

  return (
    <button
      type="button"
      className="link-button"
      onClick={() => imageFromClipboard().then(onImage, (e: Error) => onError(e.message))}
    >
      <ClipboardPaste size={14} /> {t('Colar imagem')}
    </button>
  );
}

/** Botão que abre o seletor de arquivos do sistema. */
function FilePicker({
  accept,
  disabled,
  onFile,
  onFiles,
  secondary,
  children,
}: {
  accept: string;
  disabled?: boolean;
  onFile?: (file: File) => void;
  /** Com esta opção, permite escolher vários arquivos de uma vez. */
  onFiles?: (files: File[]) => void;
  secondary?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`${secondary ? 'btn-secondary' : 'btn-primary'} file-picker${disabled ? ' disabled' : ''}`}>
      {children}
      <input
        type="file"
        accept={accept}
        multiple={!!onFiles}
        disabled={disabled}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ''; // permite escolher os mesmos arquivos de novo
          if (files.length === 0) return;
          if (onFiles) onFiles(files);
          else onFile?.(files[0]);
        }}
      />
    </label>
  );
}

// ---------- Emojis da comunidade ----------

function EmojisSection({ user, community }: { user: User; community: Community }) {
  const t = useT();
  const { emojis, members } = useDirectory();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Emoji | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const canEdit = (emoji: Emoji) => manages(community) || emoji.createdBy === user.id;

  async function rename(emoji: Emoji, newName: string) {
    if (newName === emoji.name) return setEditing(null);
    try {
      await api(`/api/emojis/${emoji.id}`, { method: 'PATCH', body: { name: newName } });
      setEditing(null);
      setMessage(null);
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
  }

  async function choose(chosen: File) {
    setMessage(null);
    try {
      setPreview(await prepareImage(chosen, { size: 128, fit: 'contain', maxBytes: 512 * KB }));
      setFile(chosen);
      setName(emojiNameFromFile(chosen.name));
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!preview) return;
    setBusy(true);
    try {
      const created = await api<Emoji>(`/api/communities/${community.id}/emojis`, { method: 'POST', body: { name, image: preview } });
      setMessage({ ok: true, text: `Pronto! Use :${created.name}: nas mensagens.` });
      setFile(null);
      setPreview(null);
      setName('');
      setAdding(false);
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  }

  return (
    <>
      <h2>{t('Emojis da comunidade')}</h2>
      <p className="settings-lead">
        {/* O `:nome:` fica como {campo} e não como <code> no meio da frase: o que importa é a frase
            chegar inteira a quem traduz. */}
        {t('Todo mundo desta comunidade pode usar estes emojis escrevendo {exemplo} ou pelo botão de emoji do chat. Sem assinatura: está tudo liberado.', {
          // um emoji DESTA comunidade, que se lê em qualquer língua (era ":nome:", em português, nos 80 idiomas)
          exemplo: `:${emojis[0]?.name ?? 'emoji'}:`,
        })}
      </p>

      <div className="section-head">
        <h3>{emojis.length} emojis</h3>
        <button className="btn-secondary" onClick={() => setAdding(!adding)}>
          <Plus size={16} /> {t('Adicionar emoji')}
        </button>
      </div>

      {adding && (
        <>
          <form className="settings-card upload-card" onSubmit={submit}>
            <div className="upload-preview">{preview ? <img src={preview} alt="" /> : <Smile size={28} />}</div>
            <div className="upload-fields">
              <FilePicker accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onFile={choose}>
                {file ? t('Trocar imagem') : t('Escolher imagem')}
              </FilePicker>
              <label className="settings-field">
                {t('Nome')}
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('ex.: gato_feliz')} maxLength={32} />
              </label>
              <button className="btn-primary" disabled={!preview || !name || busy}>
                {busy ? 'Enviando…' : t('Enviar emoji')}
              </button>
            </div>
          </form>
          <p className="settings-hint">{t('PNG, JPG, WEBP ou GIF animado, até 512 KB. A imagem é ajustada para 128×128.')}</p>
        </>
      )}
      {message && <p className={message.ok ? 'form-success' : 'form-error'}>{message.text}</p>}

      <div className="expression-list">
        {emojis.map((emoji) => (
          <div key={emoji.id} className="expression-row">
            <img className="expression-emoji" src={mediaUrl.emoji(emoji.id)} alt="" />
            {editing?.id === emoji.id ? (
              <InlineRename
                value={emoji.name}
                label={t('Novo nome para :{nome}:', { nome: emoji.name })}
                onCancel={() => setEditing(null)}
                onSave={(newName) => rename(emoji, newName)}
              />
            ) : (
              <>
                <span className="expression-name">:{emoji.name}:</span>
                <span className="expression-author">{authorLabel(emoji.createdBy, members)}</span>
                {canEdit(emoji) && (
                  <>
                    <button
                      className="icon-plain expression-play"
                      title={`Renomear :${emoji.name}:`}
                      aria-label={`Renomear :${emoji.name}:`}
                      onClick={() => setEditing(emoji)}
                    >
                      <Pencil size={16} />
                    </button>
                    <DeleteButton label={`Excluir :${emoji.name}:`} path={`/api/emojis/${emoji.id}`} />
                  </>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      <RestorePack community={community} />

      <EmojiPackCatalog user={user} community={community} podeInstalar={manages(community)} />
    </>
  );
}

/** Campo de renomear que aparece no lugar do nome, na própria linha da lista. */
function InlineRename({
  value,
  label,
  onCancel,
  onSave,
}: {
  value: string;
  label: string;
  onCancel: () => void;
  onSave: (value: string) => void;
}) {
  return (
    <input
      className="channel-input"
      defaultValue={value}
      aria-label={label}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
        if (e.key === 'Enter') onSave(e.currentTarget.value.trim());
      }}
      onBlur={(e) => onSave(e.currentTarget.value.trim())}
    />
  );
}

/**
 * Traz de volta os emojis que vêm com o Syden, caso alguém tenha apagado. (Som de fábrica não existe mais:
 * ver server/src/expressions.ts.) O que a comunidade enviou
 * não é tocado, e nada é duplicado.
 */
function RestorePack({ community }: { community: Community }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!manages(community)) return null;

  async function restore() {
    setBusy(true);
    try {
      const added = await api<{ emojis: number }>(`/api/communities/${community.id}/restore-pack`, { method: 'POST' });
      const parts = [
        added.emojis > 0 && `${added.emojis} ${added.emojis === 1 ? 'emoji' : 'emojis'}`,
      ].filter(Boolean);
      setMessage(parts.length > 0 ? `De volta: ${parts.join(' e ')}.` : t('Nada faltando: o pacote está completo.'));
    } catch (e) {
      setMessage((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="settings-card restore-card">
      <div>
        <strong>{t('Apagou algo sem querer?')}</strong>
        <p className="settings-hint">
          {t('Traz de volta os emojis que vêm com o Syden. O que vocês enviaram continua como está, e nada vira cópia repetida.')}
        </p>
        {message && <p className="form-success">{message}</p>}
      </div>
      <button className="btn-secondary" onClick={restore} disabled={busy}>
        <RotateCcw size={16} /> {busy ? t('Restaurando…') : t('Restaurar o pacote')}
      </button>
    </div>
  );
}

// ---------- Soundboard da comunidade ----------

function SoundboardSection({ user, community }: { user: User; community: Community }) {
  const t = useT();
  const { sounds, members } = useDirectory();
  const settings = useSettings();
  const [audio, setAudio] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🔊');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Sound | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState<'sons' | 'pacotes'>('sons');
  // Aqui só entram os sons enviados para esta comunidade; os de pacote se resolvem na aba ao lado.
  const ownSounds = sounds.filter((sound) => sound.communityId !== null);
  const canEdit = (sound: Sound) => manages(community) || sound.createdBy === user.id;

  async function saveEdit(sound: Sound, values: { name: string; icon: string; volume: number }) {
    if (values.name === sound.name && values.icon === sound.icon && values.volume === sound.volume) return setEditing(null);
    try {
      await api(`/api/sounds/${sound.id}`, { method: 'PATCH', body: values });
      setEditing(null);
      setMessage(null);
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
  }

  async function choose(file: File) {
    setMessage(null);
    try {
      setAudio(await prepareSound(file, 1024 * KB));
      setFileName(file.name);
      if (!name) setName(file.name.replace(/\.[^.]+$/, '').slice(0, 32));
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!audio) return;
    setBusy(true);
    try {
      await api<Sound>(`/api/communities/${community.id}/sounds`, { method: 'POST', body: { name, icon, audio } });
      setMessage({ ok: true, text: `"${name}" já está no soundboard.` });
      setAudio(null);
      setFileName('');
      setName('');
      setAdding(false);
      setIcon('🔊');
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  }

  return (
    <>
      {/* O título ia cravado enquanto a aba ao lado, com a MESMA chave, já aparecia traduzida: faltou
          só o t(). Palavra sem acento e escrita só com letras do ABC passa por qualquer detector de
          língua — esta só apareceu olhando a foto que o teste de idiomas tira. */}
      <h2>{t('Soundboard')}</h2>
      <p className="settings-lead">
        {/* O ícone fica FORA da frase, antes dela. Enfiá-lo no meio partiria a frase em duas, e a
            segunda metade chegaria a quem traduz sem o começo — foi o que aconteceu aqui. */}
        <AudioLines size={14} />{' '}
        {t('Durante uma chamada, esse botão toca estes sons para todos na sala. Instale pacotes prontos ou envie os seus; o que é seu favorito fica na frente do painel.')}
      </p>

      <div className="settings-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'sons'} className={tab === 'sons' ? 'active' : ''} onClick={() => setTab('sons')}>
          {t('Sons da comunidade')}
        </button>
        <button role="tab" aria-selected={tab === 'pacotes'} className={tab === 'pacotes' ? 'active' : ''} onClick={() => setTab('pacotes')}>
          {t('Pacotes')}
        </button>
      </div>

      {tab === 'pacotes' ? (
        <PackCatalog user={user} />
      ) : (
        <>

      <label className="settings-field volume-field">
        {t('Volume do soundboard (só para você): {quanto}%', { quanto: algarismos(Math.round(settings.soundboardVolume * 100)) })}
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.soundboardVolume}
          onChange={(e) => updateSettings({ soundboardVolume: Number(e.target.value) })}
        />
      </label>

      <div className="section-head">
        <h3>
          {ownSounds.length === 1
            ? t('1 som enviado por vocês')
            : t('{quantos} sons enviados por vocês', { quantos: algarismos(ownSounds.length) })}
        </h3>
        <button className="btn-secondary" onClick={() => setAdding(!adding)}>
          <Plus size={16} /> {t('Adicionar som')}
        </button>
      </div>

      {adding && (
        <>
          <form className="settings-card upload-card" onSubmit={submit}>
            <div className="upload-preview upload-icon">{icon || '🔊'}</div>
            <div className="upload-fields">
              <FilePicker accept="audio/mpeg,audio/ogg,audio/wav,audio/webm,.mp3,.ogg,.wav" disabled={busy} onFile={choose}>
                {fileName ? t('Trocar áudio') : t('Escolher áudio')}
              </FilePicker>
              {fileName && <span className="settings-hint">{fileName}</span>}
              <SomPorEndereco aoBaixar={(arquivo) => void choose(arquivo)} desligado={busy} />
              <div className="upload-row">
                <label className="settings-field icon-field">
                  {t('Ícone')}
                  <input value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={8} />
                </label>
                <label className="settings-field">
                  {t('Nome')}
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('ex.: Risada')} maxLength={32} />
                </label>
              </div>
              <button className="btn-primary" disabled={!audio || !name.trim() || busy}>
                {busy ? t('Enviando…') : t('Enviar som')}
              </button>
            </div>
          </form>
          <p className="settings-hint">{t('MP3, OGG ou WAV, até {segundos} segundos e 1 MB.', { segundos: MAX_SOUND_SECONDS })}</p>

          <h3>{t('Vários de uma vez')}</h3>
          <BulkSoundUpload community={community} />
        </>
      )}
      {message && <p className={message.ok ? 'form-success' : 'form-error'}>{message.text}</p>}

      {manages(community) && ownSounds.length > 1 && <SonsRepetidos sons={ownSounds} />}

      <div className="expression-list">
        {ownSounds.map((sound) => (
          <div key={sound.id} className="expression-row">
            {editing?.id === sound.id ? (
              <SoundRename sound={sound} onCancel={() => setEditing(null)} onSave={(values) => saveEdit(sound, values)} />
            ) : (
              <>
                <span className="expression-icon">{sound.icon}</span>
                <span className="expression-name">{sound.name}</span>
                <span className="expression-author">{authorLabel(sound.createdBy, members)}</span>
                <button className="icon-plain expression-play" title={t('Ouvir')} aria-label={`Ouvir ${sound.name}`} onClick={() => playSoundboard(sound.id, sound.volume)}>
                  <Play size={16} />
                </button>
                {canEdit(sound) && (
                  <>
                    <button
                      className="icon-plain expression-play"
                      title={`Renomear ${sound.name}`}
                      aria-label={`Renomear ${sound.name}`}
                      onClick={() => setEditing(sound)}
                    >
                      <Pencil size={16} />
                    </button>
                    <DeleteButton label={`Excluir ${sound.name}`} path={`/api/sounds/${sound.id}`} />
                  </>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      <RestorePack community={community} />
        </>
      )}
    </>
  );
}

/**
 * A FAXINA DOS REPETIDOS, para quem administra (11/10/2026). O aviso de som parecido só vale para o que entra
 * depois dele; o que já estava ("Por favor, me ajuda" ao lado de "Me ajuda (de novo)") precisa de alguém que
 * ouça e escolha. Compara os sons da comunidade entre si pela forma do volume (ver somParecido.ts) e mostra os
 * grupos — ouvir e excluir, ali mesmo. Nada sai sozinho: a mesma forma pode ser dois sons diferentes.
 */
function SonsRepetidos({ sons }: { sons: Sound[] }) {
  const t = useT();
  const [grupos, setGrupos] = useState<Sound[][] | null>(null);
  const [procurando, setProcurando] = useState(false);
  // O que foi excluído some do grupo na hora; o grupo que fica com um só som deixa de ser repetido.
  const vivos = new Set(sons.map((s) => s.id));
  const visiveis = grupos?.map((g) => g.filter((s) => vivos.has(s.id))).filter((g) => g.length > 1) ?? null;

  async function procurar() {
    setProcurando(true);
    setGrupos(await procurarRepetidos(sons, mediaUrl.sound));
    setProcurando(false);
  }

  return (
    <div className="sons-repetidos">
      <button type="button" className="btn-secondary" disabled={procurando} onClick={() => void procurar()}>
        {procurando ? t('Carregando…') : t('Procurar sons repetidos')}
      </button>
      {visiveis && visiveis.length === 0 && <p className="settings-hint">{t('Nenhum som repetido.')}</p>}
      {visiveis && visiveis.length > 0 && (
        <>
          <p className="settings-hint">{t('Cada grupo parece ser o mesmo som. Ouça e exclua o que sobrar.')}</p>
          {visiveis.map((grupo) => (
            <div key={grupo[0].id} className="settings-card sons-repetidos-grupo">
              {grupo.map((sound) => (
                <div key={sound.id} className="expression-row">
                  <span className="expression-icon">{sound.icon}</span>
                  <span className="expression-name">{sound.name}</span>
                  <button className="icon-plain expression-play" title={t('Ouvir')} aria-label={`${t('Ouvir')}: ${sound.name}`} onClick={() => playSoundboard(sound.id, sound.volume)}>
                    <Play size={16} />
                  </button>
                  <DeleteButton label={`Excluir ${sound.name}`} path={`/api/sounds/${sound.id}`} />
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

/** Renomear um som: o ícone e o nome, na própria linha. */
function SoundRename({
  sound,
  onCancel,
  onSave,
}: {
  sound: Sound;
  onCancel: () => void;
  onSave: (values: { name: string; icon: string; volume: number }) => void;
}) {
  const t = useT();
  const [icon, setIcon] = useState(sound.icon);
  const [name, setName] = useState(sound.name);
  // O volume do som para todo mundo (12/10/2026): o arquivo que veio alto do começo ao fim, e que o
  // limitador não pega porque ele só achata picos.
  const [volume, setVolume] = useState(sound.volume ?? 1); // servidor de antes da coluna nova não manda
  const save = () => onSave({ name: name.trim() || sound.name, icon: icon.trim() || sound.icon, volume });

  return (
    <>
      <input
        className="channel-input icon-input"
        value={icon}
        aria-label={t('Ícone de {som}', { som: sound.name })}
        maxLength={8}
        onChange={(e) => setIcon(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      />
      <input
        className="channel-input"
        value={name}
        aria-label={t('Novo nome para {som}', { som: sound.name })}
        maxLength={32}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onCancel();
          if (e.key === 'Enter') save();
        }}
      />
      <label className="pack-editor-volume" title={t('Volume do som, para todo mundo')}>
        <span>{Math.round(volume * 100)}%</span>
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={volume}
          aria-label={`${t('Volume do som, para todo mundo')}: ${sound.name}`}
          onChange={(e) => setVolume(Number(e.target.value))}
          onPointerUp={() => playSoundboard(sound.id, volume)}
        />
      </label>
      <button className="icon-plain expression-play" title={t('Salvar')} aria-label={`Salvar ${sound.name}`} onClick={save}>
        <Check size={16} />
      </button>
    </>
  );
}

/**
 * Envia vários sons de uma vez. O nome vem do nome do arquivo, e um emoji no começo do nome vira o ícone:
 * "🤡 Errou.mp3" → som "Errou" com ícone 🤡.
 */
function BulkSoundUpload({ community }: { community: Community }) {
  const t = useT();
  const [results, setResults] = useState<{ file: string; ok: boolean; text: string }[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  async function uploadAll(files: File[]) {
    setResults([]);
    setProgress({ done: 0, total: files.length });
    for (const [index, file] of files.entries()) {
      const { name, icon } = soundNameFromFile(file.name);
      try {
        const audio = await prepareSound(file, 1024 * KB);
        await api<Sound>(`/api/communities/${community.id}/sounds`, { method: 'POST', body: { name, icon, audio } });
        setResults((list) => [...list, { file: file.name, ok: true, text: `${icon} ${name}` }]);
      } catch (e) {
        setResults((list) => [...list, { file: file.name, ok: false, text: (e as Error).message }]);
      }
      setProgress({ done: index + 1, total: files.length });
    }
  }

  const busy = progress !== null && progress.done < progress.total;
  const failed = results.filter((r) => !r.ok);

  return (
    <div className="settings-card bulk-upload">
      <p className="settings-hint bulk-hint">
        Selecione vários arquivos de áudio. O nome do arquivo vira o nome do som, e um emoji no começo vira o ícone: por
        exemplo, <code>🤡 Errou.mp3</code>.
      </p>
      <FilePicker accept="audio/mpeg,audio/ogg,audio/wav,audio/webm,.mp3,.ogg,.wav" disabled={busy} onFiles={uploadAll}>
        {busy ? `Enviando ${progress.done + 1} de ${progress.total}…` : t('Escolher arquivos')}
      </FilePicker>
      {progress && !busy && (
        <p className={failed.length ? 'form-error' : 'form-success'}>
          {progress.total - failed.length} de {progress.total} sons adicionados.
          {failed.length > 0 && ' Os que não entraram:'}
        </p>
      )}
      {failed.length > 0 && (
        <ul className="bulk-errors">
          {failed.map((r) => (
            <li key={r.file}>
              <strong>{r.file}</strong>: {r.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const LEADING_EMOJI_RE = /^(\p{Extended_Pictographic}(?:‍\p{Extended_Pictographic}|️)*)\s*/u;

function soundNameFromFile(fileName: string) {
  let base = fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  let icon = '🔊';
  const match = LEADING_EMOJI_RE.exec(base);
  if (match) {
    icon = match[1];
    base = base.slice(match[0].length);
  }
  return { name: (base || 'Som').slice(0, 32).trim(), icon };
}

function authorLabel(createdBy: number | null, members: Map<number, { id: number; username: string; nomeDeExibicao?: string | null }>) {
  // FUNÇÃO AUXILIAR, E NÃO COMPONENTE: aqui o t() vem do import, nunca do useT(). Hook fora de
  // componente não dá erro de compilação — dá erro em tempo de execução, na cara da pessoa, e só
  // naquela tela.
  if (createdBy === null) return t('Pacote do Syden');
  return t('por {quem}', { quem: isolar(members.has(createdBy) ? nomeDe(members.get(createdBy)!) : t('alguém')) });
}

function DeleteButton({ label, path }: { label: string; path: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="icon-plain expression-delete"
      title={label}
      aria-label={label}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api(path, { method: 'DELETE' }).catch((e) => alert((e as Error).message));
        setBusy(false);
      }}
    >
      <Trash2 size={16} />
    </button>
  );
}

// ---------- Voz e vídeo ----------

const canChooseOutput = typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;

function useDevices(kind: MediaDeviceKind) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const load = () =>
      Room.getLocalDevices(kind, false)
        .then((list) => setDevices(list.filter((d) => d.deviceId !== 'default' && d.deviceId !== 'communications')))
        .catch(() => setDevices([]));
    load();
    navigator.mediaDevices?.addEventListener('devicechange', load);
    return () => navigator.mediaDevices?.removeEventListener('devicechange', load);
  }, [kind, version]);

  // Sem permissão, o navegador esconde os nomes dos dispositivos.
  const needsPermission = devices.length > 0 && devices.every((d) => !d.label);
  const requestPermission = () => Room.getLocalDevices(kind, true).finally(() => setVersion((v) => v + 1));
  return { devices, needsPermission, requestPermission };
}

function DeviceSelect({
  label,
  kind,
  value,
  onChange,
}: {
  label: string;
  kind: MediaDeviceKind;
  value: string;
  onChange: (deviceId: string) => void;
}) {
  const t = useT();
  const { devices, needsPermission, requestPermission } = useDevices(kind);
  return (
    <label className="settings-field">
      {label}
      {needsPermission ? (
        <button type="button" className="btn-secondary" onClick={() => void requestPermission()}>
          {t('Permitir acesso para ver os dispositivos')}
        </button>
      ) : (
        <select value={devices.some((d) => d.deviceId === value) ? value : ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t('Padrão do sistema')}</option>
          {devices.map((d, i) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Dispositivo ${i + 1}`}
            </option>
          ))}
        </select>
      )}
    </label>
  );
}

function VoiceSection({ voice }: { voice: Voice }) {
  const t = useT();
  const settings = useSettings();
  const supressao = useEstadoDaSupressao();

  return (
    <>
      <h2>{t('Voz e vídeo')}</h2>

      <div className="settings-grid">
        <DeviceSelect
          label={t('Microfone')}
          kind="audioinput"
          value={settings.audioInput}
          onChange={(id) => void voice.switchDevice('audioinput', id)}
        />
        {canChooseOutput && (
          <DeviceSelect
            label={t('Alto-falante ou fone')}
            kind="audiooutput"
            value={settings.audioOutput}
            onChange={(id) => void voice.switchDevice('audiooutput', id)}
          />
        )}
      </div>

      <MicTest deviceId={settings.audioInput} />

      <VoiceEffectPicker voice={voice} />

      {desktopBridge && (
        <>
          <h3>{t('Teclas de atalho')}</h3>
          <p className="settings-hint shortcuts">
            {t('Funcionam mesmo com o Syden minimizado, durante uma chamada:')} <kbd>{SHORTCUT_LABELS.mute}</kbd> silencia ou
            ativa o microfone, e <kbd>{SHORTCUT_LABELS.deafen}</kbd> ensurdece ou volta a ouvir.
          </p>
        </>
      )}

      <Toggle
        label={t('Tocar ligações com o áudio desativado')}
        description={t('Com o áudio desativado, uma ligação privada chega sem som: o aviso aparece na tela e o Syden pisca na barra de tarefas. Ligue para ouvir o toque mesmo assim.')}
        checked={settings.toqueComAudioDesativado}
        onChange={(value) => updateSettings({ toqueComAudioDesativado: value })}
      />

      <h3>{t('Processamento de voz')}</h3>
      <Toggle
        label={t('Cancelamento de eco')}
        description={t('Evita que os outros ouçam a própria voz de volta quando você usa caixa de som.')}
        checked={settings.echoCancellation}
        onChange={(value) => void voice.setAudioProcessing({ echoCancellation: value })}
      />

      <h3>{t('Vídeo')}</h3>
      <DeviceSelect
        label={t('Câmera')}
        kind="videoinput"
        value={settings.videoInput}
        onChange={(id) => void voice.switchDevice('videoinput', id)}
      />

      {/* O SYDEN BROADCAST (16/11/2026, decisão dele): os efeitos feitos por um modelo no computador de quem usa, juntos, como o
          NVIDIA Broadcast junta os dele. O nome é marca e fica igual nos 80 idiomas. O cancelamento de eco não entra: é do
          navegador, e mora em "Processamento de voz". No site, só a supressão de ruído (o fundo da câmera é do app). */}
      <h3 className="syden-broadcast">
        {MARCA_DO_BROADCAST[0]} <span>{MARCA_DO_BROADCAST[1]}</span>
      </h3>
      <p className="settings-hint">{t('Os efeitos de voz e de câmera feitos no seu computador, sem enviar nada a um servidor.')}</p>
      <Toggle
        label={t('Supressão de ruído')}
        description={t('Reduz barulhos de fundo, como teclado, ventilador e trânsito.')}
        nota={
          settings.noiseSuppression && supressao
            ? supressao.rodando
              ? t('Com tecnologia {modelo}', { modelo: NOME_DO_MOTOR[supressao.motor] })
              : t('{modelo} parou. Sua voz está saindo sem supressão de ruído.', { modelo: NOME_DO_MOTOR[supressao.motor] })
            : undefined
        }
        notaDeAlerta={settings.noiseSuppression && supressao?.rodando === false}
        checked={settings.noiseSuppression}
        onChange={(value) => void voice.setAudioProcessing({ noiseSuppression: value })}
      />
      <FundoDaCameraPicker voice={voice} />

      <h3>{t('Transmissões dos outros')}</h3>
      <Toggle
        label={t('Abrir a transmissão sozinha')}
        description={t(
          'Desligado, a transmissão de quem está na sala aparece como convite e só começa a ser baixada quando você clica em Assistir. Isso poupa internet e processador — principalmente em sala cheia.',
        )}
        checked={settings.abrirTransmissaoSozinha}
        onChange={(value) => updateSettings({ abrirTransmissaoSozinha: value })}
      />

      <h3>{t('Qualidade do compartilhamento de tela')}</h3>
      <p className="settings-hint">{t('Vale a partir do próximo compartilhamento.')}</p>
      <div className="quality-options" role="radiogroup">
        {(
          [
            ['standard', chave('Padrão'), '1080p · 30 fps', chave('Recomendado para a maioria. Quem assiste pode baixar a qualidade se precisar.')],
            [
              'smooth',
              chave('Fluido'),
              t('1080p · 60 fps'),
              chave('Para jogos. Manda uma imagem só, a melhor: sobra máquina para o jogo, e quem assiste recebe o que ela é.'),
            ],
            // A exceção escolhida por ele (16/11/2026) ao "o Syden decide": ver telaPersonalizada.ts.
            [
              'custom',
              chave('Personalizado'),
              `${settings.resolucaoDaTela === 'nativa' ? t('Nativa') : settings.resolucaoDaTela + 'p'} · ${settings.quadrosDaTela} fps`,
              chave('Para quando a escolha automática errar: a resolução e os quadros ficam os que você escolher, do começo ao fim da transmissão.'),
            ],
          ] as [ScreenQuality, string, string, string][]
        ).map(([id, title, spec, hint]) => (
          <label key={id} className={`quality-option${settings.screenQuality === id ? ' selected' : ''}`}>
            <input
              type="radio"
              name="screen-quality"
              checked={settings.screenQuality === id}
              onChange={() => updateSettings({ screenQuality: id })}
            />
            <span className="quality-title">{t(title)}</span>
            <span className="quality-spec">{spec}</span>
            <span className="quality-hint">{t(hint)}</span>
          </label>
        ))}
      </div>
      {settings.screenQuality === 'custom' && (
        <div className="tela-personalizada">
          <div className="tela-personalizada-grupo" role="radiogroup" aria-label={t('Resolução')}>
            <span className="toggle-label">{t('Resolução')}</span>
            {(
              [
                ['720', 'HD · 720p'],
                ['1080', 'Full HD · 1080p'],
                ['nativa', t('Nativa')],
              ] as const
            ).map(([id, nome]) => (
              <label key={id} className={`chip-opcao${settings.resolucaoDaTela === id ? ' selected' : ''}`}>
                <input type="radio" name="resolucao-da-tela" checked={settings.resolucaoDaTela === id} onChange={() => updateSettings({ resolucaoDaTela: id })} />
                {nome}
              </label>
            ))}
          </div>
          <div className="tela-personalizada-grupo" role="radiogroup" aria-label={t('Quadros por segundo')}>
            <span className="toggle-label">{t('Quadros por segundo')}</span>
            {([15, 30, 60] as const).map((q) => (
              <label key={q} className={`chip-opcao${settings.quadrosDaTela === q ? ' selected' : ''}`}>
                <input type="radio" name="quadros-da-tela" checked={settings.quadrosDaTela === q} onChange={() => updateSettings({ quadrosDaTela: q })} />
                {q}
              </label>
            ))}
          </div>
        </div>
      )}
      <RecomendarModo />
      <FiltroDeHdr voice={voice} />
    </>
  );
}

/**
 * A CORREÇÃO DE HDR DA TRANSMISSÃO (27/11/2026, opcional; ver correcaoHdr.ts). Para quem transmite com o HDR do Windows ligado:
 * a imagem chega mais clara e estourada a quem assiste. O filtro reduz a exposição, e a intensidade é de quem escolhe, porque
 * foi calibrado numa cena só e não restaura o matiz que o HDR já cortou. Só onde o navegador deixa mexer nos quadros.
 */
function FiltroDeHdr({ voice }: { voice: Voice }) {
  const t = useT();
  const { filtroHdr } = useSettings();
  const [emHdr, setEmHdr] = useState(() => monitorEmHdr());
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const consulta = matchMedia('(dynamic-range: high)');
    const ao = () => setEmHdr(consulta.matches);
    consulta.addEventListener('change', ao);
    return () => consulta.removeEventListener('change', ao);
  }, []);
  if (!correcaoHdrDisponivel()) return null;
  return (
    <div className="filtro-hdr">
      <Toggle
        label={t('Corrigir HDR na transmissão')}
        description={t('Com o HDR do Windows ligado, a imagem pode chegar mais clara e estourada a quem assiste. Este filtro reduz o brilho para ficar mais perto do que você vê. Vale na hora, também durante a transmissão.')}
        nota={emHdr ? t('O seu monitor está em HDR agora.') : t('O seu monitor não parece estar em HDR agora.')}
        checked={filtroHdr.ligado}
        onChange={(ligado) => void voice.setFiltroHdr({ ...filtroHdr, ligado })}
      />
      {filtroHdr.ligado && (
        <label className="ajuste-regua">
          <span>
            {t('Intensidade')} · {Math.round(filtroHdr.intensidade * 100)}%
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={filtroHdr.intensidade}
            aria-label={t('Intensidade')}
            onChange={(e) => void voice.setFiltroHdr({ ...filtroHdr, intensidade: Number(e.target.value) })}
          />
        </label>
      )}
    </div>
  );
}

/**
 * "Recomendar para este computador" (12/11/2026, pedido dele): mede a internet até o servidor e pergunta à placa de vídeo,
 * e escolhe o modo por quem clicou (recomendarModo.ts). Quem discordar troca acima, como sempre.
 */
function RecomendarModo() {
  const t = useT();
  const [estado, setEstado] = useState<'parado' | 'medindo' | 'pronto' | 'falhou'>('parado');
  const [resultado, setResultado] = useState<Recomendacao | null>(null);
  const sinal = useRef<AbortController | null>(null);
  useEffect(() => () => sinal.current?.abort(), []);

  async function medir() {
    sinal.current?.abort();
    sinal.current = new AbortController();
    setEstado('medindo');
    const r = await recomendarParaEsteComputador(sinal.current.signal).catch(() => null);
    if (sinal.current.signal.aborted) return;
    if (!r) return setEstado('falhou');
    updateSettings({ screenQuality: r.modo });
    setResultado(r);
    setEstado('pronto');
  }

  const mbps = resultado
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: resultado.envioMbps < 10 ? 1 : 0 }).format(resultado.envioMbps)
    : '';
  const porque =
    resultado?.motivo === 'cabe'
      ? t('A sua internet envia {mbps} Mbps e a placa de vídeo dá conta de 60 quadros por segundo.', { mbps })
      : resultado?.motivo === 'internet'
        ? t('O Fluido pede uns 12 Mbps de envio, e a sua internet envia {mbps}.', { mbps })
        : resultado?.motivo === 'placa'
          ? t('A placa de vídeo deste computador não codifica 60 quadros por segundo, e o Fluido pesaria no processador durante o jogo.')
          : t('Na última transmissão em Fluido, este computador não aguentou os 60 quadros.');

  return (
    <div className="recomendar-modo">
      <button type="button" className="btn-secondary" onClick={() => void medir()} disabled={estado === 'medindo'}>
        {t('Recomendar para este computador')}
      </button>
      <p className="settings-hint" role="status">
        {estado === 'medindo' && t('Medindo a internet e a placa de vídeo…')}
        {estado === 'falhou' && t('Não deu para medir a internet agora. Tente de novo daqui a pouco.')}
        {estado === 'pronto' && resultado && (
          <>
            <strong>{t('Recomendado: {modo}.', { modo: t(resultado.modo === 'smooth' ? 'Fluido' : 'Padrão') })}</strong> {porque}
          </>
        )}
      </p>
    </div>
  );
}

/** Mostra o nível do microfone em tempo real, sem transmitir nada. */
function MicTest({ deviceId }: { deviceId: string }) {
  const t = useT();
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const settings = useSettings();

  useEffect(() => {
    if (!testing) return;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let frame = 0;
    let stopped = false;

    navigator.mediaDevices
      .getUserMedia({
        audio: {
          deviceId: deviceId || undefined,
          // Sem a supressão do navegador, como na chamada (ver audioCaptureDefaults em useVoice.ts).
          noiseSuppression: false,
          echoCancellation: settings.echoCancellation,
        },
      })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        context = new AudioContext();
        void context.resume(); // pode nascer pausado pela política de reprodução automática
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaStreamSource(s).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        const tick = () => {
          analyser.getFloatTimeDomainData(samples);
          const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
          // Escala aproximada em dB: -60 dB (silêncio) a 0 dB (máximo).
          const level = Math.min(1, Math.max(0, (20 * Math.log10(rms || 1e-6) + 60) / 60));
          if (barRef.current) barRef.current.style.width = `${level * 100}%`;
          frame = requestAnimationFrame(tick);
        };
        tick();
      })
      .catch(() => {
        setError('Sem acesso ao microfone. Libere a permissão e tente de novo.');
        setTesting(false);
      });

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      void context?.close();
    };
  }, [testing, deviceId, settings.echoCancellation]);

  return (
    <div className="mic-test">
      <div className="mic-test-row">
        <button
          type="button"
          className={testing ? 'btn-secondary' : 'btn-primary'}
          onClick={() => {
            setError(null);
            setTesting(!testing);
          }}
        >
          {testing ? t('Parar teste') : t('Testar microfone')}
        </button>
        <div className="mic-meter" aria-hidden="true">
          <span ref={barRef} />
        </div>
      </div>
      <p className="settings-hint">
        {error ?? (testing ? t('Fale algo: a barra deve se mexer com a sua voz.') : t('Veja se o microfone está captando a sua voz.'))}
      </p>
    </div>
  );
}

const PREVIEW_MS = 3000;

/**
 * Escolha do modificador de voz, com um teste: grava três segundos e toca de volta já com o efeito.
 * Gravar e só então tocar evita o apito de microfone que daria ao se ouvir ao vivo.
 *
 * A escolha vem da CHAMADA, não das configurações guardadas: o efeito acaba junto com a conversa.
 */
/**
 * O FUNDO DA CÂMERA (só no app; ver fundoDaCamera.ts): nada, desfocar, apagar ou uma imagem. Vale na hora, também com a câmera
 * ligada, e fica guardado. Onde o app não roda o modelo (navegador, versão antiga do app), a escolha nem aparece.
 */
/** A marca, igual em todos os idiomas: a segunda palavra vai na cor de destaque. */
const MARCA_DO_BROADCAST = ['Syden', 'Broadcast'] as const;

function FundoDaCameraPicker({ voice }: { voice: Voice }) {
  const t = useT();
  const settings = useSettings();
  const [disponivel, setDisponivel] = useState(false);
  const [imagem, setImagem] = useState(() => imagemDoFundo());
  const [erroDaImagem, setErroDaImagem] = useState(false);
  // "Imagem" sem imagem nenhuma ainda seria igual ao "Apagado": escolher a opção já abre o seletor de arquivos.
  const seletorRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let vivo = true;
    void fundoDaCameraDisponivel().then((sim) => vivo && setDisponivel(sim));
    return () => {
      vivo = false;
    };
  }, []);
  // Sem o app, não há fundo da câmera; a prévia e os ajustes da imagem continuam onde o navegador mexe nos quadros.
  if (!disponivel && !ajusteDaImagemDisponivel()) return null;
  const OPCOES: [EfeitoDoFundo, string, ReactNode][] = [
    ['nenhum', chave('Nenhum'), <CircleOff size={18} />],
    ['desfocar', chave('Desfocado'), <Focus size={18} />],
    ['apagar', chave('Apagado'), <Eraser size={18} />],
    ['imagem', chave('Imagem'), <ImageIcon size={18} />],
  ];
  const escolhido = settings.fundoDaCamera;
  async function escolherImagem(arquivo: File) {
    setErroDaImagem(false);
    try {
      setImagem(await guardarImagemDoFundo(arquivo));
    } catch {
      // um formato que o navegador não abre (HEIC, por exemplo)
      setErroDaImagem(true);
      return;
    }
    await voice.setFundoDaCamera('imagem');
  }
  if (!disponivel) return <PreviaDaCamera voice={voice} efeito="nenhum" imagem={null} />;
  return (
    <>
      <span className="toggle-label">{t('Fundo da câmera')}</span>
      <p className="settings-hint">{t('Desfoca, apaga ou troca o que aparece atrás de você. A imagem da câmera não sai do computador para isso.')}</p>
      <div className="effect-options fundo-da-camera" role="radiogroup" aria-label={t('Fundo da câmera')}>
        {OPCOES.map(([id, nome, icone]) => (
          <label key={id} className={`effect-option${escolhido === id ? ' selected' : ''}`}>
            <input type="radio" name="fundo-da-camera" checked={escolhido === id} onChange={() => {
                void voice.setFundoDaCamera(id);
                if (id === 'imagem' && !imagem) seletorRef.current?.click();
              }}
            />
            <span className="effect-option-icon">{icone}</span>
            <span className="effect-option-text">
              <strong>{t(nome)}</strong>
            </span>
          </label>
        ))}
      </div>
      <input
        ref={seletorRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void escolherImagem(f);
        }}
      />
      {escolhido === 'imagem' && (
        <div className="fundo-da-camera-imagem">
          {imagem && <img src={imagem} alt="" />}
          <FilePicker accept="image/png,image/jpeg,image/webp" secondary onFile={(f) => void escolherImagem(f)}>
            {imagem ? t('Trocar imagem') : t('Escolher imagem')}
          </FilePicker>
          {erroDaImagem && <p className="form-error">{t('Não foi possível abrir essa imagem.')}</p>}
        </div>
      )}
      {escolhido !== 'nenhum' && <QualidadeDoFundo />}
      <PreviaDaCamera voice={voice} efeito={escolhido} imagem={imagem} />
    </>
  );
}

/**
 * A PRÉVIA AO VIVO (23/11/2026, pedido dele: "uma janela para ir ajustando e vendo como será numa live de verdade"). Cada
 * mudança acima aparece na hora, sem entrar numa chamada. Com a câmera já ligada numa chamada, mostra a própria faixa da
 * chamada (o que os outros estão vendo); sem ela, abre a câmera escolhida só aqui, com o mesmo processador, e a solta ao
 * parar ou ao fechar as Configurações. SEM ESPELHAR: é a imagem como chega aos outros, não a de um espelho.
 */
function PreviaDaCamera({ voice, efeito, imagem }: { voice: Voice; efeito: EfeitoDoFundo; imagem: string | null }) {
  const t = useT();
  const { videoInput } = useSettings();
  const [ligada, setLigada] = useState(false);
  const [erro, setErro] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const processadorRef = useRef<ProcessadorDoFundo | null>(null);
  const comEfeito = efeito !== 'nenhum';
  // Com os ajustes da imagem (onde o navegador deixa), a prévia passa sempre pelo processador: ele lê o ajuste a cada quadro,
  // e mexer no zoom ou na luz aparece na hora, sem reabrir a câmera.
  const comProcessador = comEfeito || ajusteDaImagemDisponivel();

  // Abre a câmera (ou pega a da chamada) e, com efeito, o processador. Refeito ao trocar de câmera ou ao ligar e desligar o efeito.
  useEffect(() => {
    if (!ligada) return;
    let vivo = true;
    let propria: MediaStreamTrack | null = null;
    const daChamada = voice.room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack as LocalVideoTrack | undefined;
    const mostrar = (faixa: MediaStreamTrack) => {
      if (videoRef.current) videoRef.current.srcObject = new MediaStream([faixa]);
    };
    void (async () => {
      try {
        if (daChamada && !daChamada.isMuted) {
          // a da chamada já leva o fundo escolhido e os ajustes (aplicarFundo, em useVoice.ts); o processador dela liga e desliga
          // quando o ajuste começa ou acaba, e a prévia segue a faixa que estiver valendo
          let mostrada: MediaStreamTrack | null = null;
          const seguir = () => {
            const agora = (daChamada.getProcessor() as ProcessadorDoFundo | undefined)?.processedTrack ?? daChamada.mediaStreamTrack;
            if (agora !== mostrada) {
              mostrada = agora;
              mostrar(agora);
            }
          };
          seguir();
          const relogio = setInterval(() => (vivo ? seguir() : clearInterval(relogio)), 500);
          return;
        }
        // O celular ligado fora de uma chamada (o botão logo abaixo): a imagem dele, que não é desta prévia e não se fecha aqui.
        const doCelular = voice.faixaDoCelular?.mediaStreamTrack;
        let origem: MediaStreamTrack;
        if (doCelular && doCelular.readyState === 'live') origem = doCelular;
        else {
          const fluxo = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: videoInput || undefined, width: { ideal: 1280 }, height: { ideal: 720 } },
          });
          propria = fluxo.getVideoTracks()[0];
          if (!vivo) return propria.stop();
          origem = propria;
        }
        if (comProcessador) {
          const processador = new ProcessadorDoFundo(efeito);
          await processador.init({ track: origem } as VideoProcessorOptions);
          if (!vivo) return void processador.destroy();
          processadorRef.current = processador;
          mostrar(processador.processedTrack ?? origem);
        } else mostrar(origem);
      } catch (e) {
        console.error(e);
        if (vivo) {
          setErro(true);
          setLigada(false);
        }
      }
    })();
    return () => {
      vivo = false;
      void processadorRef.current?.destroy();
      processadorRef.current = null;
      propria?.stop();
      if (videoRef.current) videoRef.current.srcObject = null;
    };
    // o efeito em si (desfocar, apagar, imagem) troca sem reabrir: logo abaixo
  }, [ligada, videoInput, comProcessador, voice.room, voice.faixaDoCelular]);

  // Trocar entre desfocar, apagar e imagem (ou a imagem em si, ou voltar a nenhum) não reabre a câmera.
  useEffect(() => {
    void processadorRef.current?.trocar(efeito);
  }, [efeito, imagem]);

  // O celular acabou de ligar: a prévia acende sozinha, para a pessoa ver o efeito na imagem dele.
  useEffect(() => {
    if (voice.faixaDoCelular) {
      setErro(false);
      setLigada(true);
    }
  }, [voice.faixaDoCelular]);

  return (
    <div className="previa-da-camera">
      {/* O RETÂNGULO É PERMANENTE (pedido dele, 23/11/2026): parado, ele mostra o ícone da câmera e é onde se clica para ver a
          prévia, para quem chega ao Syden Broadcast saber logo que é ali que se vê o efeito. */}
      {ligada ? (
        <EnquadrarNaPrevia voice={voice} videoRef={videoRef} />
      ) : (
        <button
          type="button"
          className="previa-da-camera-video previa-da-camera-parada"
          aria-label={t('Testar')}
          onClick={() => {
            setErro(false);
            setLigada(true);
          }}
        >
          {erro ? <VideoOff size={40} aria-hidden="true" /> : <VideoIcon size={40} aria-hidden="true" />}
        </button>
      )}
      <div className="mic-test-row">
        <button
          type="button"
          className={ligada ? 'btn-secondary' : 'btn-primary'}
          onClick={() => {
            setErro(false);
            setLigada(!ligada);
          }}
        >
          {ligada ? t('Parar teste') : t('Testar')}
        </button>
        {/* O CELULAR COMO CÂMERA também daqui (pedido dele, 23/11/2026): a mesma janela do QR code do "Mais" da chamada, e
            fora de uma chamada a imagem fica na prévia até a pessoa entrar numa. Aceso, o botão desliga o celular. */}
        {!soToque() && (
          <button
            type="button"
            className="btn-secondary"
            aria-pressed={voice.celular !== null}
            onClick={() => (voice.celular ? voice.fecharCelular() : voice.abrirCelular())}
          >
            <Smartphone size={16} aria-hidden="true" /> {t('Usar o celular como câmera')}
          </button>
        )}
        {/* A câmera não abriu (sem permissão, ocupada, nenhuma): o ícone dela riscado, sem frase nova nos 80 idiomas. */}
        {erro && (
          <span className="previa-da-camera-erro" role="status" title={t('Câmera')} aria-label={t('Câmera')}>
            <VideoOff size={18} aria-hidden="true" />
          </span>
        )}
      </div>
      {ajusteDaImagemDisponivel() && <AjustesDaImagem voice={voice} />}
    </div>
  );
}

/**
 * A PRÉVIA QUE ENQUADRA (23/11/2026): arrastar move o enquadramento (o que está embaixo do dedo anda junto) e a rodinha do mouse
 * aproxima, em volta do meio. Sem os ajustes da imagem (um navegador que não mexe nos quadros), é só a prévia.
 */
function EnquadrarNaPrevia({ voice, videoRef }: { voice: Voice; videoRef: RefObject<HTMLVideoElement | null> }) {
  const pode = ajusteDaImagemDisponivel();
  const arrasto = useRef<{ x: number; y: number } | null>(null);
  /** A área em que a imagem aparece dentro do vídeo (object-fit: contain deixa faixas). */
  const areaDaImagem = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return null;
    const r = v.getBoundingClientRect();
    const escala = Math.min(r.width / v.videoWidth, r.height / v.videoHeight);
    return { largura: v.videoWidth * escala, altura: v.videoHeight * escala };
  };
  const mudar = (novo: AjusteDaCamera) => void voice.setAjusteDaCamera(novo);
  // A RODINHA por um ouvinte de verdade, não passivo: o do React não pode impedir a rolagem, e a rodinha rolava as
  // Configurações em vez de aproximar.
  const setAjuste = voice.setAjusteDaCamera;
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !pode) return;
    const rodinha = (e: WheelEvent) => {
      e.preventDefault();
      const a = getSettings().ajusteDaCamera;
      void setAjuste({ ...a, zoom: Math.min(ZOOM_MAXIMO, Math.max(1, a.zoom * Math.pow(1.1, -e.deltaY / 100))) });
    };
    v.addEventListener('wheel', rodinha, { passive: false });
    return () => v.removeEventListener('wheel', rodinha);
  }, [videoRef, pode, setAjuste]);
  return (
    <video
      ref={videoRef}
      autoPlay
      muted
      playsInline
      className={'previa-da-camera-video' + (pode ? ' previa-enquadravel' : '')}
      onPointerDown={(e) => {
        if (!pode) return;
        arrasto.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const antes = arrasto.current;
        const area = areaDaImagem();
        if (!antes || !area || !entradaDaCamera.largura) return;
        arrasto.current = { x: e.clientX, y: e.clientY };
        const a = getSettings().ajusteDaCamera;
        mudar(arrastar(a, entradaDaCamera.largura, entradaDaCamera.altura, (e.clientX - antes.x) / area.largura, (e.clientY - antes.y) / area.altura));
      }}
      onPointerUp={() => (arrasto.current = null)}
      onPointerCancel={() => (arrasto.current = null)}
    />
  );
}

/** Os controles dos ajustes da imagem, embaixo da prévia (ver ajusteDaCamera.ts). Tudo vale na hora, também numa chamada. */
function AjustesDaImagem({ voice }: { voice: Voice }) {
  const t = useT();
  const { ajusteDaCamera: a } = useSettings();
  const mudar = (parte: Partial<AjusteDaCamera>) => void voice.setAjusteDaCamera({ ...a, ...parte });
  const regua = (rotulo: string, valor: number, min: number, max: number, aoMudar: (v: number) => void) => (
    <label className="ajuste-regua">
      <span>{rotulo}</span>
      <input type="range" min={min} max={max} step={0.01} value={valor} onChange={(e) => aoMudar(Number(e.target.value))} />
    </label>
  );
  return (
    <div className="ajustes-da-imagem">
      <span className="toggle-label">{t('Ajustar a imagem')}</span>
      <p className="settings-hint">{t('Arraste a prévia para enquadrar; a rodinha do mouse aproxima.')}</p>
      <div className="ajustes-da-imagem-linha" role="radiogroup" aria-label={t('Ajustar a imagem')}>
        <button type="button" className="btn-secondary" aria-pressed={a.formato === 'inteira'} onClick={() => mudar({ formato: 'inteira' })}>
          {t('Imagem inteira')}
        </button>
        <button type="button" className="btn-secondary" aria-pressed={a.formato === '16:9'} onClick={() => mudar({ formato: '16:9' })}>
          {t('Preencher 16:9')}
        </button>
        <label className="ajuste-espelhar">
          <input type="checkbox" checked={a.espelhar} onChange={(e) => mudar({ espelhar: e.target.checked })} />
          {t('Espelhar')}
        </label>
      </div>
      {regua(t('Zoom'), a.zoom, 1, ZOOM_MAXIMO, (zoom) => mudar({ zoom }))}
      {regua(t('Claridade'), a.brilho, -1, 1, (brilho) => mudar({ brilho }))}
      {regua(t('Contraste'), a.contraste, -1, 1, (contraste) => mudar({ contraste }))}
      <button type="button" className="link-button" disabled={!ajusteAtivo(a) && a.x === 0.5 && a.y === 0.5} onClick={() => void voice.setAjusteDaCamera(AJUSTE_PADRAO)}>
        {t('Voltar ao padrão')}
      </button>
    </div>
  );
}

/**
 * QUAL MODELO TIRA O FUNDO (17/11/2026, decisão dele): o Automático é o de fábrica, e o Syden troca sozinho entre o Completo
 * (pela placa) e o Leve (no processador); mas quem usa pode SOBREPOR, e a escolha é respeitada, como o Personalizado da
 * transmissão: uma leitura automática errada não deixa ninguém sem saída. Ao lado, o que está valendo agora, para a pessoa saber
 * o que está corrigindo; e o Completo que não roda neste computador cai para o Leve, dito na mesma linha, sem janela nenhuma.
 */
function QualidadeDoFundo() {
  const t = useT();
  const { qualidadeDoFundo } = useSettings();
  const [agora, setAgora] = useState<ModeloDoFundoAgora>(null);
  useEffect(() => ouvirModeloDoFundo(setAgora), []);
  const OPCOES: ['automatico' | 'leve' | 'completo', string][] = [
    ['automatico', chave('Automático')],
    ['leve', chave('Leve')],
    ['completo', chave('Completo')],
  ];
  const nomeDoNivel = agora?.nivel === 'refinado' ? t('Completo') : t('Leve');
  let estado: string | null = null;
  if (agora && qualidadeDoFundo === 'automatico') estado = t('Automático · {modelo}', { modelo: nomeDoNivel });
  else if (agora && qualidadeDoFundo === 'completo' && agora.semRefinado) estado = t('Completo indisponível neste computador');
  return (
    <div className="fundo-da-camera-qualidade">
      <p className="settings-hint">
        {t('No Automático, o Syden usa o Completo, pela placa de vídeo, quando ela está livre, e o Leve com um jogo na frente ou com pouca luz.')}
      </p>
      <div className="tela-personalizada-grupo" role="radiogroup" aria-label={t('Recorte')}>
        <span className="toggle-label">{t('Recorte')}</span>
        {OPCOES.map(([id, nome]) => (
          <label key={id} className={`chip-opcao${qualidadeDoFundo === id ? ' selected' : ''}`}>
            <input type="radio" name="qualidade-do-fundo" checked={qualidadeDoFundo === id} onChange={() => updateSettings({ qualidadeDoFundo: id })} />
            {t(nome)}
          </label>
        ))}
      </div>
      {estado && (
        <p className="settings-hint fundo-da-camera-estado" aria-live="polite">
          {estado}
        </p>
      )}
    </div>
  );
}

function VoiceEffectPicker({ voice }: { voice: Voice }) {
  const t = useT();
  const settings = useSettings();
  const escolhido = voice.voiceEffect;
  const [stage, setStage] = useState<'idle' | 'recording' | 'playing'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function preview() {
    setError(null);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: settings.audioInput || undefined } });
      setStage('recording');
      const pieces: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => pieces.push(event.data);
      const recorded = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
      recorder.start();
      await new Promise((resolve) => setTimeout(resolve, PREVIEW_MS));
      recorder.stop();
      await recorded;
      stream.getTracks().forEach((track) => track.stop());

      const context = new AudioContext();
      const audio = await context.decodeAudioData(await new Blob(pieces).arrayBuffer());
      const source = context.createBufferSource();
      source.buffer = audio;
      const stopEffect = connectVoiceEffect(context, escolhido, source, context.destination);
      setStage('playing');
      source.start();
      source.onended = () => {
        // Um instante a mais para o eco da "caverna" terminar em vez de ser cortado.
        setTimeout(() => {
          stopEffect();
          void context.close();
          setStage('idle');
        }, 800);
      };
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      setError('Não foi possível usar o microfone para o teste.');
      setStage('idle');
    }
  }

  return (
    <>
      <h3>{t('Modificador de voz')}</h3>
      <p className="settings-hint">
        {t('Muda como os outros ouvem você na chamada. Vale na hora, dá para trocar durante a conversa — e acaba quando você sai da sala: na próxima você entra com a sua voz.')}
      </p>
      <div className="effect-options" role="radiogroup" aria-label={t('Modificador de voz')}>
        {VOICE_EFFECTS.map((effect) => (
          <label key={effect.id} className={`effect-option${escolhido === effect.id ? ' selected' : ''}`}>
            <input
              type="radio"
              name="voice-effect"
              checked={escolhido === effect.id}
              onChange={() => void voice.setVoiceEffect(effect.id)}
            />
            <span className="effect-option-icon">{EFFECT_ICONS[effect.id]}</span>
            <span className="effect-option-text">
              <strong>{t(effect.name)}</strong>
              <small>{t(effect.hint)}</small>
            </span>
          </label>
        ))}
      </div>
      <div className="mic-test-row">
        <button type="button" className="btn-secondary" disabled={stage !== 'idle'} onClick={() => void preview()}>
          {stage === 'recording' ? t('Gravando… fale algo') : stage === 'playing' ? t('Tocando…') : t('Gravar 3 segundos e ouvir')}
        </button>
        <p className="settings-hint inline">{error ?? t('Grava a sua voz e toca de volta com o efeito, só para você.')}</p>
      </div>
    </>
  );
}

// ---------- Sons ----------

function SoundsSection({ userId }: { userId: number }) {
  const t = useT();
  const settings = useSettings();
  const supported = typeof Notification !== 'undefined';
  const [permission, setPermission] = useState(supported ? Notification.permission : 'denied');
  const [fechado, setFechado] = useState(() => supported && querAvisoFechado(userId) && Notification.permission === 'granted');
  const [erroDoFechado, setErroDoFechado] = useState<string | null>(null);

  async function mudarFechado(value: boolean) {
    setErroDoFechado(null);
    setFechado(value);
    try {
      if (value) setFechado(await ligarAvisoFechado(userId));
      else await desligarAvisoFechado(userId);
    } catch (e) {
      console.error(e);
      setFechado(!value);
      setErroDoFechado(t('Este navegador não conseguiu ligar o aviso. Tente de novo.'));
    }
    if (supported) setPermission(Notification.permission);
  }

  async function toggleNotifications(value: boolean) {
    updateSettings({ notifications: value });
    // No navegador é preciso pedir permissão; no app de desktop ela já vem liberada.
    if (value && supported && Notification.permission === 'default') setPermission(await Notification.requestPermission());
  }

  return (
    <>
      <h2>{t('Notificações')}</h2>
      <Toggle
        label={t('Notificações na área de trabalho')}
        description={t('Avisa das mensagens novas quando o Syden está minimizado, em segundo plano ou em outro canal.')}
        checked={settings.notifications && permission !== 'denied'}
        onChange={(value) => void toggleNotifications(value)}
      />
      {podeAvisarFechado() && (
        <Toggle
          label={t('Avisar com o Syden fechado')}
          description={t('Mensagens privadas, menções, respostas e ligações chegam neste aparelho mesmo com o Syden fechado. No computador, o navegador precisa estar aberto.')}
          nota={erroDoFechado ?? undefined}
          notaDeAlerta
          checked={fechado && permission === 'granted'}
          onChange={(value) => void mudarFechado(value)}
        />
      )}
      {faltaATelaDeInicio() && (
        <p className="settings-hint">
          {t('Para receber avisos no iPhone e no iPad, adicione o Syden à Tela de Início: no Safari, toque em Compartilhar e escolha a Tela de Início. Depois abra por lá e volte aqui.')}
        </p>
      )}
      {supported && permission === 'denied' && (
        <p className="settings-hint">
          {t('O navegador bloqueou as notificações deste site. Libere no cadeado ao lado do endereço e recarregue a página.')}
        </p>
      )}
      <Toggle
        label={t('Toque de ligação')}
        description={t('Toca quando alguém liga para você numa conversa privada, mesmo com os sons de aviso desligados. Em "Não perturbe", a ligação aparece sem tocar.')}
        checked={settings.toqueDeLigacao}
        onChange={(value) => {
          updateSettings({ toqueDeLigacao: value });
          if (value) sounds.toque();
        }}
      />
      {settings.toqueDeLigacao && <GruposDeToque />}
      <Toggle
        label={t('Efeitos visuais na chamada')}
        description={t('Confete, fogos e corações que qualquer pessoa da sala pode mandar. Desligue se o seu computador engasgar durante a chamada — desligado, você não vê nem manda.')}
        checked={settings.efeitosVisuais}
        onChange={(value) => updateSettings({ efeitosVisuais: value })}
      />
      <Toggle
        label={t('Sons de aviso')}
        description={t('Toca um som quando alguém entra ou sai da sua sala, quando alguém começa a compartilhar a tela e quando você silencia ou ensurdece.')}
        checked={settings.sounds}
        onChange={(value) => {
          updateSettings({ sounds: value });
          if (value) sounds.selfJoin();
        }}
      />
    </>
  );
}

function Toggle({
  label,
  description,
  nota,
  notaDeAlerta = false,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  /** Uma linha a mais, menor, embaixo da descrição (ex.: o modelo que faz a supressão de ruído). */
  nota?: string;
  /** A nota é um aviso (o modelo parou), e não uma informação: vem na cor de alerta. */
  notaDeAlerta?: boolean;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <span>
        <span className="toggle-label">{label}</span>
        <span className="toggle-description">{description}</span>
        {nota && <span className={`toggle-description toggle-nota${notaDeAlerta ? ' toggle-nota-alerta' : ''}`}>{nota}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
    </label>
  );
}

/**
 * O que limpa a voz, para Configurações dizer: "Com tecnologia DPDFNet" — ou, se o modelo caiu, que ele
 * parou e a voz está saindo sem supressão. Não há modelo de reserva, e a tela não finge que há.
 *
 * Numa chamada, o que está acontecendo AGORA. Fora de chamada, o que este aparelho faria. null onde o
 * navegador não roda modelo nenhum (sem AudioWorklet).
 */
function useEstadoDaSupressao(): EstadoDaSupressao | null {
  const [agora, setAgora] = useState(lerEstadoDaSupressao);
  const [previsto, setPrevisto] = useState<EstadoDaSupressao | null>(null);
  useEffect(() => aoMudarMotor(() => setAgora(lerEstadoDaSupressao())), []);
  useEffect(() => {
    let vivo = true;
    void supressaoPrevista().then((e) => vivo && setPrevisto(e));
    return () => {
      vivo = false;
    };
  }, []);
  return agora ?? previsto;
}

/**
 * Acessibilidade.
 *
 * Nasceu com o ajuste das barras, e é aqui que crescem os próximos: é onde quem precisa vai procurar.
 * Uma aba própria, e não um pedaço perdido em "Minha conta", porque quem depende destes controles não
 * deveria ter que caçá-los.
 */
/** Vem ANTES das barras: é o ajuste que mais gente procura, e quem procura não deveria rolar até ele. */
function TamanhoDoTexto() {
  const t = useT();
  const { escalaDoTexto } = useSettings();
  const escala = escalaValida(escalaDoTexto);
  return (
    <section className="ajuste-barras">
      <h3>{t('Tamanho do texto')}</h3>
      <p className="settings-hint">{t('Só as letras mudam: o resto da tela fica no lugar.')}</p>
      <label className="ajuste-linha">
        <span>{t('Tamanho do texto')}</span>
        <input
          type="range"
          min={ESCALA_MINIMA}
          max={ESCALA_MAXIMA}
          step={0.05}
          value={escala}
          onChange={(e) => updateSettings({ escalaDoTexto: Number(e.target.value) })}
        />
        <output>{Math.round(escala * 100)}%</output>
      </label>
      <button type="button" className="btn-secondary" disabled={escala === 1} onClick={() => updateSettings({ escalaDoTexto: 1 })}>
        {t('Voltar ao padrão')}
      </button>
    </section>
  );
}

function AcessibilidadeSection() {
  const t = useT();
  return (
    <>
      <h2>{t('Acessibilidade')}</h2>
      <p className="settings-lead">{t('Ajustes de tamanho e de leitura, para o Syden caber do seu jeito.')}</p>
      <TamanhoDoTexto />
      <AjusteDasBarras />
    </>
  );
}
