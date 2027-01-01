import { Download, FileText, Flag, MessageSquarePlus, MessagesSquare, Pencil, Pin, PinOff, Reply, SmilePlus, ThumbsUp, Trash2, Check } from 'lucide-react';
import { useBloqueados } from './bloqueios';
import { abrirConviteNoSyden } from './linkDeConvite';
import { DialogoDeDenuncia } from './Denuncia';
import { BotaoDeLembrete } from './Lembrete';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { api, mediaUrl } from './api';
import { SeloDaComunidade } from './SeloDaComunidade';
import { Avatar } from './Avatar';
import { corrigirDuracao } from './clips';
import { nomeDe, nomeNaComunidade, useDirectory } from './directory';
import { RECIBO_DA_IDEIA } from './recibo';
import { corDoNome, efeitoDoNome, letraDoNome } from './profileStyles';
import { EmojiPicker } from './EmojiPicker';
import { DadoCard } from './DadoCard';
import { PollCard } from './PollCard';
import { formatBytes } from './upload';
import type { Attachment, Citacao, Message, Poll, Reaction, ThreadSummary } from './types';
import { salvarFigurinha } from './figurinhas';
import { chave, idiomaAtual, t as traduzir, useT } from './i18n';
import { nomeDeEmoji } from './nomeDoEmoji';
import { TocarAudio } from './TocarAudio';
import { gifDaMensagem } from './gifs';

/** Caixa máxima de uma imagem no chat; o resto encolhe proporcionalmente. */
const IMAGE_BOX = { width: 400, height: 300 };

function imageSize(file: Attachment) {
  if (!file.width || !file.height) return { width: undefined, height: undefined };
  const scale = Math.min(1, IMAGE_BOX.width / file.width, IMAGE_BOX.height / file.height);
  return { width: Math.round(file.width * scale), height: Math.round(file.height * scale) };
}

/** "Some em 6 dias", "Some amanhã", "Some hoje" — só para os anexos que têm prazo. */
function quandoSome(quando: string | null | undefined, t: ReturnType<typeof useT>): string | null {
  if (!quando) return null;
  const dias = Math.ceil((new Date(quando).getTime() - Date.now()) / (24 * 60 * 60 * 1000));
  if (dias <= 0) return t('Some hoje');
  if (dias === 1) return t('Some amanhã');
  return t('Some em {n} dias', { n: dias });
}

/**
 * A FIGURINHA NA CONVERSA (04/11/2026): grande, sem moldura (o fundo transparente é o que a faz parecer figurinha), e com o
 * "Salvar" para pôr na própria coleção. A dimensão vai no estilo para a conversa não pular quando a imagem chega.
 */
function FigurinhaNaConversa({ file, url }: { file: Attachment; url: string }) {
  const t = useT();
  const [estado, setEstado] = useState<'parado' | 'salvando' | 'salva' | 'erro'>('parado');
  const lado = 160;
  const escala = file.width && file.height ? Math.min(1, lado / Math.max(file.width, file.height)) : 1;
  const largura = file.width ? Math.round(file.width * escala) : lado;
  const altura = file.height ? Math.round(file.height * escala) : lado;
  return (
    <div className="figurinha-na-conversa">
      <img src={url} alt={t('Figurinha')} width={largura} height={altura} loading="lazy" draggable={false} />
      <button
        type="button"
        className="figurinha-salvar"
        disabled={estado === 'salvando' || estado === 'salva'}
        onClick={() => {
          setEstado('salvando');
          salvarFigurinha(file.id, file.key)
            .then(() => setEstado('salva'))
            .catch(() => setEstado('erro'));
        }}
      >
        {estado === 'salva' ? t('Salva nas suas figurinhas') : estado === 'erro' ? t('Não deu para salvar') : t('Salvar figurinha')}
      </button>
    </div>
  );
}

/** Até este tamanho, o .txt anexado aparece na conversa (é o texto longo que o Composer transformou em arquivo). */
const TEXTO_COM_PREVIA = 256 * 1024;
const LINHAS_DA_PREVIA = 12;

/**
 * O TEXTO LONGO NA CONVERSA (12/11/2026, como no Discord): a mensagem que passou de 2.000 caracteres vira um .txt
 * (ver textoComoArquivo, em Composer.tsx), e aqui ela aparece como texto: as primeiras linhas, "Ver mais" para o resto,
 * e o arquivo para baixar ao lado do nome. Sempre como TEXTO (nunca HTML), e só baixado quando a mensagem aparece.
 */
function TextoAnexado({ file, url }: { file: Attachment; url: string }) {
  const t = useT();
  const [texto, setTexto] = useState<string | null>(null);
  const [inteiro, setInteiro] = useState(false);
  useEffect(() => {
    let vivo = true;
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => vivo && setTexto(new TextDecoder('utf-8').decode(b)))
      .catch(() => vivo && setTexto(''));
    return () => {
      vivo = false;
    };
  }, [url]);
  const linhas = texto?.split('\n') ?? [];
  const cortado = !inteiro && (linhas.length > LINHAS_DA_PREVIA || (texto?.length ?? 0) > 1200);
  const mostrado = cortado ? linhas.slice(0, LINHAS_DA_PREVIA).join('\n').slice(0, 1200) : (texto ?? '');
  return (
    <div className="attachment-texto">
      <div className="attachment-texto-topo">
        <FileText size={16} aria-hidden="true" />
        <span className="attachment-name">{file.name}</span>
        <span className="attachment-size">{formatBytes(file.size)}</span>
        <a className="attachment-texto-baixar" href={url} download={file.name} title={file.name} aria-label={file.name}>
          <Download size={16} />
        </a>
      </div>
      {texto === null ? null : texto === '' ? null : (
        <pre className="attachment-texto-corpo">{mostrado}{cortado ? '…' : ''}</pre>
      )}
      {cortado && (
        <button type="button" className="attachment-texto-mais" onClick={() => setInteiro(true)}>
          {t('Ver mais')}
        </button>
      )}
    </div>
  );
}

function Attachments({ files }: { files: Attachment[] }) {
  const t = useT();
  return (
    <div className="attachments">
      {files.map((file) => {
        const url = mediaUrl.attachment(file.id, file.key);
        if (file.figurinha) return <FigurinhaNaConversa key={file.id} file={file} url={url} />;
        if (file.mime.startsWith('image/')) {
          const size = imageSize(file);
          return (
            <a key={file.id} className="attachment-image" href={url} target="_blank" rel="noreferrer noopener" title={file.name}>
              <img src={url} alt={file.name} width={size.width} height={size.height} loading="lazy" />
            </a>
          );
        }
        if (file.mime.startsWith('video/')) {
          const somePor = quandoSome(file.expiresAt, t);
          return (
            <div key={file.id} className="attachment-video-wrap">
              <video
                className="attachment-video"
                // Clipes e recados são gravados pelo navegador e vêm sem a duração escrita: sem isto,
                // a barra do player fica sem fim.
                onLoadedMetadata={(e) => corrigirDuracao(e.currentTarget)}
                src={url}
                controls
                preload="metadata"
              />
              {somePor && <span className="attachment-expira">{somePor}</span>}
            </div>
          );
        }
        if (file.audioMs != null && file.onda) return <TocarAudio key={file.id} src={url} ms={file.audioMs} onda={file.onda} />;
        if (file.mime.startsWith('audio/')) {
          return (
            <div key={file.id} className="attachment-audio">
              <span className="attachment-name">{file.name}</span>
              <audio src={url} controls preload="metadata" />
            </div>
          );
        }
        if (/.txt$/i.test(file.name) && file.size <= TEXTO_COM_PREVIA) return <TextoAnexado key={file.id} file={file} url={url} />;
        return (
          <a key={file.id} className="attachment-file" href={url} download={file.name}>
            <FileText size={28} />
            <span className="attachment-info">
              <span className="attachment-name">{file.name}</span>
              <span className="attachment-size">{formatBytes(file.size)}</span>
            </span>
            <Download size={18} />
          </a>
        );
      })}
    </div>
  );
}

/** O nome de quem escreveu, na cor que a pessoa escolheu no perfil (a escolha vem do diretório). */
/**
 * O AUTOR QUE NÃO É PESSOA: a conta do Syden, que publica o que a comunidade configurou (a resposta de um
 * comando, a mensagem agendada…). Leva o ícone D4 — a marca, e não o mascote, porque é o próprio app
 * falando — e o selo APP ao lado do nome, como os bots do Discord. Ver server/src/syden-app.ts.
 */
function AvatarDoApp({ size }: { size: number }) {
  return (
    <span className="avatar avatar-app" style={{ width: size, height: size }}>
      <img src={`${import.meta.env.BASE_URL}syden-icon.svg`} alt="" draggable={false} />
    </span>
  );
}

function SeloDeApp() {
  const t = useT();
  return (
    <span className="selo-app" title={t('Mensagem automática do Syden, configurada pela comunidade')}>
      <Check size={11} strokeWidth={3} aria-hidden="true" /> {t('APP')}
    </span>
  );
}

function AutorNome({ id, nome, nomeDeExibicao, app }: { id: number; nome: string; nomeDeExibicao?: string | null; app?: boolean }) {
  const { members } = useDirectory();
  const membro = members.get(id);
  if (app) {
    return (
      <>
        <span className="message-author">{nome}</span>
        <SeloDeApp />
      </>
    );
  }
  return (
    <>
      <span className="message-author" data-cor={corDoNome(membro?.nameColor)} data-efeito={efeitoDoNome(membro?.nameEffect)} style={{ fontFamily: letraDoNome(membro?.nameFont) }}>
        {nomeNaComunidade(id, nome, nomeDeExibicao)}
      </span>
      {/* O selo vem do DIRETÓRIO, como a moldura do avatar: assim ele aparece em toda parte onde já
          se desenha um nome, sem passar a escolha de mão em mão, e muda sozinho pelo mesmo
          "user:updated" que já atualiza o resto do perfil. */}
      {membro?.selo && <SeloDaComunidade selo={membro.selo} />}
    </>
  );
}

/** Uma reação, com a imagem do emoji da comunidade quando é o caso. */
function ReactionGlyph({ emoji }: { emoji: string }) {
  const { emojisByName } = useDirectory();
  const custom = /^:([a-z0-9_]{2,32}):$/.exec(emoji);
  const found = custom && emojisByName.get(custom[1]);
  if (found) return <img className="reaction-emoji" src={mediaUrl.emoji(found.id)} alt={emoji} />;
  return <span className="reaction-emoji">{emoji}</span>;
}

/** As reações embaixo da mensagem: cada pílula mostra quantos marcaram; a sua fica destacada. */
function ReactionBar({ reactions, onToggle }: { reactions: Reaction[]; onToggle: (emoji: string) => void }) {
  if (reactions.length === 0) return null;
  return (
    <div className="reactions">
      {reactions.map((reaction) => (
        <button
          key={reaction.emoji}
          className={`reaction-pill${reaction.mine ? ' mine' : ''}`}
          title={reaction.emoji}
          onClick={() => onToggle(reaction.emoji)}
        >
          <ReactionGlyph emoji={reaction.emoji} />
          <span className="reaction-count">{reaction.count}</span>
        </button>
      ))}
    </div>
  );
}

/** Botão de "+" que abre o painel de emojis para escolher a reação nova. */
function AddReactionButton({ onPick }: { onPick: (emoji: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function toggle() {
    if (!open) {
      const rect = buttonRef.current?.getBoundingClientRect();
      setPos(rect ? { x: rect.left, y: rect.bottom + 6 } : null);
    }
    setOpen(!open);
  }

  return (
    <>
      <button ref={buttonRef} className="message-action" title={t('Reagir')} aria-label={t('Reagir')} onClick={toggle}>
        <SmilePlus size={16} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            className="reaction-picker-anchor"
            style={{ position: 'fixed', top: pos.y, left: Math.min(pos.x, window.innerWidth - 356) }}
          >
            <EmojiPicker
              onPick={(emoji) => {
                setOpen(false);
                onPick(emoji);
              }}
              onClose={() => setOpen(false)}
            />
          </div>,
          document.body,
        )}
    </>
  );
}

function ThreadChip({ thread, onOpen }: { thread: ThreadSummary; onOpen: () => void }) {
  const t = useT();
  return (
    <button className="thread-chip" onClick={onOpen}>
      <MessagesSquare size={16} />
      <span className="thread-chip-title">{thread.title}</span>
      <span className="thread-chip-count">
        {thread.replyCount === 1 ? '1 mensagem' : `${thread.replyCount} mensagens`}
      </span>
      <span className="thread-chip-open">{t('Ver tópico')}</span>
    </button>
  );
}

/** É uma mensagem de áudio gravada aqui (mensagemDeAudio.ts), e não um arquivo de som anexado? */
export const eAudio = (m: Pick<Message, 'attachments'>) => m.attachments.some((a) => a.audioMs != null);

/** O resumo de uma mensagem numa linha: o texto, ou o que ela traz quando não tem texto. */
export function resumoDaMensagem(c: { content: string; anexos: number; audio?: boolean; enquete: string | null }, t: ReturnType<typeof useT>): string {
  if (c.content) return gifDaMensagem(c.content) ? t('GIF') : c.content;
  if (c.enquete) return c.enquete;
  if (c.audio) return t('Mensagem de áudio');
  if (c.anexos > 0) return t('Anexo');
  return '';
}

/**
 * A ORIGINAL EM CIMA DA RESPOSTA. Clicar leva até ela, se estiver carregada na tela (é só rolar até lá e piscar).
 * Original de quem você bloqueou fica sem texto, como as mensagens dela, que a conversa já esconde.
 */
function CitacaoDaResposta({ citacao }: { citacao: Citacao }) {
  const t = useT();
  const bloqueados = useBloqueados();
  if (citacao.id === null || !citacao.author || bloqueados.has(citacao.author.id)) {
    return (
      <div className="citacao indisponivel">
        <Reply size={14} aria-hidden="true" /> {t('Mensagem apagada')}
      </div>
    );
  }
  const alvo = citacao.id;
  function irAte() {
    const el = document.querySelector<HTMLElement>(`[data-mensagem="${alvo}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('destacada');
    void el.offsetWidth; // recomeça a animação quando se clica duas vezes seguidas
    el.classList.add('destacada');
    window.setTimeout(() => el.classList.remove('destacada'), 1600);
  }
  return (
    <button type="button" className="citacao" onClick={irAte}>
      <Reply size={14} aria-hidden="true" />
      <span className="citacao-autor">{citacao.author.app ? 'Syden' : nomeDe(citacao.author)}</span>
      <span className="citacao-texto">{resumoDaMensagem(citacao, t)}</span>
    </button>
  );
}

/**
 * Uma mensagem na conversa, com tudo que ela pode carregar: texto, arquivos, enquete e o tópico
 * pendurado nela. O mesmo componente desenha as mensagens do canal e as respostas de um tópico.
 */
export function MessageItem({
  message,
  grouped,
  canDelete,
  canManagePoll,
  onDelete,
  onPollChange,
  onReactionsChange,
  onOpenThread,
  onCreateThread,
  onAcolher,
  onReply,
  meuId,
  onFixar,
}: {
  message: Message;
  grouped: boolean;
  canDelete: boolean;
  canManagePoll: boolean;
  onDelete: (message: Message, skipConfirm: boolean) => void;
  onPollChange: (poll: Poll) => void;
  onReactionsChange: (messageId: number, reactions: Reaction[]) => void;
  /** Ausente dentro do painel do tópico: lá não há tópico de tópico. */
  onOpenThread?: (thread: ThreadSummary) => void;
  onCreateThread?: (message: Message) => void;
  /** Só para quem cuida do Syden, e só em mensagem de ideia: o joinha que acolhe a sugestão. */
  onAcolher?: (message: Message) => void;
  /** "Responder": a mensagem vai para cima do campo de escrever. Ausente onde não se escreve (a mãe do tópico). */
  onReply?: (message: Message) => void;
  /** Quem está lendo: a mensagem dos outros ganha o "Denunciar" (a própria, não). */
  meuId?: number;
  /** Fixar e desafixar (ver FixadasDoCanal.tsx). Ausente para quem não pode, e dentro de um tópico. */
  onFixar?: (message: Message, fixar: boolean) => void;
}) {
  const t = useT();
  const [denunciando, setDenunciando] = useState(false);
  // EDITAR (23/11/2026): só quem escreveu, só o texto; enquete e figurinha não têm texto que seja delas.
  const [editando, setEditando] = useState(false);
  const [historicoAberto, setHistoricoAberto] = useState(false);
  const podeEditar =
    meuId !== undefined && message.author.id === meuId && !message.author.app && !message.poll && !message.dado && !message.attachments.some((a) => a.figurinha) && !eAudio(message);
  const podeDenunciar = meuId !== undefined && message.author.id !== meuId && !message.author.app;
  async function reactWith(emoji: string) {
    try {
      const reactions = await api<Reaction[]>(`/api/messages/${message.id}/reactions`, { method: 'POST', body: { emoji } });
      onReactionsChange(message.id, reactions);
    } catch {
      // Reagir é secundário: se falhar (mensagem apagada nesse meio-tempo etc.), não interrompe a leitura.
    }
  }

  // O "(editada)" abre o histórico: o que a mensagem dizia antes de cada edição (guardado no servidor, ver db.ts).
  const marcaDeEditada = message.editadaEm ? (
    <button
      type="button"
      className="mensagem-editada"
      title={new Date(message.editadaEm).toLocaleString(idiomaAtual())}
      aria-expanded={historicoAberto}
      onClick={() => setHistoricoAberto((v) => !v)}
    >
      {t('(editada)')}
    </button>
  ) : null;

  const body = (
    <>
      {editando ? (
        <EdicaoDaMensagem message={message} aoFechar={() => setEditando(false)} />
      ) : (
        // o texto de um dado é só o resumo (para a prévia e a busca): na conversa, quem fala é o cartão
        message.content && !message.dado && <MessageText content={message.content} sufixo={marcaDeEditada} />
      )}
      {/* sem texto (só o anexo), a marca fica sozinha embaixo */}
      {(!message.content || message.dado) && !editando && marcaDeEditada}
      {historicoAberto && message.editadaEm && <HistoricoDaMensagem key={message.editadaEm} id={message.id} />}
      {message.attachments.length > 0 && <Attachments files={message.attachments} />}
      {message.poll && <PollCard poll={message.poll} canClose={canManagePoll} onChange={onPollChange} />}
      {message.dado && <DadoCard messageId={message.id} createdAt={message.createdAt} info={message.dado} ehMeu={meuId !== undefined && message.author.id === meuId} />}
      {message.thread && onOpenThread && <ThreadChip thread={message.thread} onOpen={() => onOpenThread(message.thread!)} />}
      {message.suggestion?.accepted && (
        <span className="ideia-acolhida">
          <ThumbsUp size={13} aria-hidden="true" /> {t('Ideia acolhida no Syden')}
        </span>
      )}
      <ReactionBar reactions={message.reactions} onToggle={(emoji) => void reactWith(emoji)} />
    </>
  );

  const actions = (
    <div className="message-actions">
      {onReply && (
        <button className="message-action" title={t('Responder')} aria-label={t('Responder')} onClick={() => onReply(message)}>
          <Reply size={16} />
        </button>
      )}
      <AddReactionButton onPick={(emoji) => void reactWith(emoji)} />
      {podeEditar && !editando && (
        <button className="message-action" title={t('Editar mensagem')} aria-label={t('Editar mensagem')} onClick={() => setEditando(true)}>
          <Pencil size={16} />
        </button>
      )}
      <BotaoDeLembrete messageId={message.id} />
      {onFixar && (
        <button
          className={`message-action${message.fixadaEm ? ' ativa' : ''}`}
          title={message.fixadaEm ? t('Desafixar mensagem') : t('Fixar mensagem')}
          aria-label={message.fixadaEm ? t('Desafixar mensagem') : t('Fixar mensagem')}
          onClick={() => onFixar(message, !message.fixadaEm)}
        >
          {message.fixadaEm ? <PinOff size={16} /> : <Pin size={16} />}
        </button>
      )}
      {onAcolher && message.suggestion && !message.suggestion.accepted && (
        <button
          className="message-action acolher"
          title={t('Acolher: esta ideia entrou no Syden')}
          aria-label={t('Acolher a ideia')}
          onClick={() => onAcolher(message)}
        >
          <ThumbsUp size={16} />
        </button>
      )}
      {onCreateThread && !message.thread && (
        <button
          className="message-action"
          title={t('Criar tópico a partir desta mensagem')}
          aria-label={t('Criar tópico')}
          onClick={() => onCreateThread(message)}
        >
          <MessageSquarePlus size={16} />
        </button>
      )}
      {/* Denunciar fica para qualquer pessoa, e não só para quem modera (os termos, seção 5): é quem não tem poder nenhum
          que precisa de um caminho para dizer que algo está errado. */}
      {podeDenunciar && (
        <button
          className="message-action"
          title={t('Denunciar mensagem')}
          aria-label={t('Denunciar mensagem')}
          onClick={() => setDenunciando(true)}
        >
          <Flag size={16} />
        </button>
      )}
      {denunciando && (
        <DialogoDeDenuncia
          titulo={t('Denunciar mensagem')}
          corpo={{ tipo: 'mensagem', alvo: message.id }}
          aoFechar={() => setDenunciando(false)}
        />
      )}
      {canDelete && (
        <button
          className="message-action danger"
          title={t('Apagar mensagem (Shift + clique apaga direto)')}
          aria-label={t('Apagar mensagem')}
          onClick={(e) => onDelete(message, e.shiftKey)}
        >
          <Trash2 size={16} />
        </button>
      )}
    </div>
  );

  // A resposta nunca se agrupa com a anterior: a citação precisa do nome e da hora em volta para ser lida.
  if (grouped && !message.replyTo) {
    return (
      <div className="message grouped" data-mensagem={message.id}>
        <div className="message-body">{body}</div>
        {actions}
      </div>
    );
  }

  return (
    <div className={`message${message.replyTo ? ' com-citacao' : ''}`} data-mensagem={message.id}>
      {/* A citação numa linha própria, por cima: dentro do corpo, o avatar ficava ao lado dela e não do nome. */}
      {message.replyTo && <CitacaoDaResposta citacao={message.replyTo} />}
      {message.author.app ? <AvatarDoApp size={40} /> : <Avatar name={nomeDe(message.author)} userId={message.author.id} size={40} />}
      <div className="message-body">
        <div className="message-meta">
          <AutorNome id={message.author.id} nome={message.author.username} nomeDeExibicao={message.author.nomeDeExibicao} app={message.author.app} />
          <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
          {message.fixadaEm && <Pin size={12} className="mensagem-fixada" aria-label={t('Fixada')} role="img" />}
        </div>
        {body}
      </div>
      {actions}
    </div>
  );
}

/** As versões anteriores da mensagem, da mais antiga à de antes da atual, cada uma com a hora em que deixou de valer. */
function HistoricoDaMensagem({ id }: { id: number }) {
  const t = useT();
  const [versoes, setVersoes] = useState<{ conteudo: string; desde: string; ate: string }[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    api<{ versoes: { conteudo: string; desde: string; ate: string }[] }>(`/api/messages/${id}/versoes`)
      .then((r) => vivo && setVersoes(r.versoes))
      .catch((e) => vivo && setErro((e as Error).message));
    return () => {
      vivo = false;
    };
  }, [id]);
  if (erro) return <p className="mensagem-historico-erro">{t(erro)}</p>;
  if (!versoes) return null;
  return (
    <section className="mensagem-historico" aria-label={t('Versões anteriores')}>
      <h4>{t('Versões anteriores')}</h4>
      <ol>
        {versoes.map((v, i) => (
          <li key={i}>
            <time dateTime={v.desde}>{new Date(v.desde).toLocaleString(idiomaAtual())}</time>
            <p>{v.conteudo || '—'}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * A caixa de editar, no lugar do texto. Enter salva, Shift+Enter quebra a linha, Esc desiste. O texto novo chega às telas
 * abertas (inclusive a desta pessoa) pelo socket, 'message:updated'; aqui só se fecha a caixa quando o servidor aceitou.
 */
function EdicaoDaMensagem({ message, aoFechar }: { message: Message; aoFechar: () => void }) {
  const t = useT();
  const [texto, setTexto] = useState(message.content);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const caixa = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const c = caixa.current;
    if (!c) return;
    c.focus();
    c.setSelectionRange(c.value.length, c.value.length);
  }, []);

  async function salvar() {
    if (salvando) return;
    if (texto.trim() === message.content.trim()) return aoFechar();
    setSalvando(true);
    setErro(null);
    try {
      await api(`/api/messages/${message.id}`, { method: 'PATCH', body: { content: texto } });
      aoFechar();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  }

  return (
    <div className="mensagem-edicao">
      <textarea
        ref={caixa}
        value={texto}
        rows={Math.min(8, Math.max(1, texto.split('\n').length))}
        maxLength={2000}
        aria-label={t('Editar mensagem')}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            aoFechar();
          } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void salvar();
          }
        }}
      />
      <div className="mensagem-edicao-botoes">
        <button type="button" className="btn-secondary" onClick={aoFechar}>
          {t('Cancelar')}
        </button>
        <button type="button" className="btn-primary" disabled={salvando} onClick={() => void salvar()}>
          {t('Salvar')}
        </button>
      </div>
      {erro && <p className="form-error small">{erro}</p>}
    </div>
  );
}

const URL_RE = /(https?:\/\/[^\s<]+)/g;
// (com acento e maiúscula também: ":Coração:" acha o emoji "coracao", pela regra de nomeDoEmoji.ts)
const EMOJI_TOKEN_RE = /:([\p{L}\p{N}_]{2,32}):/gu;
// Caracteres que não contam como "texto" para decidir se a mensagem é só de emojis.
const UNICODE_EMOJI_RE = /[\p{Extended_Pictographic}‍️\s]/gu;
const JUMBO_LIMIT = 27; // como no Discord: até 27 emojis sem texto aparecem grandes

/** `sufixo`: o que vai colado no fim do texto, na mesma linha (o "(editada)"). */
export function MessageText({ content, sufixo }: { content: string; sufixo?: ReactNode }) {
  const { emojisByName } = useDirectory();
  const t = useT();

  if (content === RECIBO_DA_IDEIA) return <p className="message-text">{t(RECIBO_DA_IDEIA)}</p>;

  /*
   * UM GIF SOZINHO VIRA FIGURA, e o resto continua link.
   *
   * O endereço vem do seletor de GIFs (o Syden não guarda cópia: os termos do GIPHY pedem que as
   * figuras venham de lá, e guardar encheria o disco do servidor com o que já está hospedado). A
   * lista de endereços que valem é FECHADA — ver o porquê em web/src/gifs.ts, que é sobre não fazer
   * o navegador de quem só estava lendo buscar coisa de um servidor qualquer.
   */
  const gif = gifDaMensagem(content);
  if (gif) {
    return (
      <p className="message-text">
        <img className="message-gif" src={gif} alt={t('GIF')} loading="lazy" />
      </p>
    );
  }

  // Troca :nome: pela imagem quando o emoji existe; nomes desconhecidos ficam como texto.
  const withEmojis = (text: string, keyPrefix: string) =>
    text.split(EMOJI_TOKEN_RE).map((part, i) => {
      const emoji = i % 2 === 1 ? emojisByName.get(nomeDeEmoji(part)) : undefined;
      if (i % 2 === 1 && !emoji) return `:${part}:`;
      return emoji ? (
        <img key={`${keyPrefix}-${i}`} className="emoji" src={mediaUrl.emoji(emoji.id)} alt={`:${part}:`} title={`:${part}:`} />
      ) : (
        part
      );
    });

  const customCount = [...content.matchAll(EMOJI_TOKEN_RE)].filter((m) => emojisByName.has(nomeDeEmoji(m[1]))).length;
  const rest = content.replace(EMOJI_TOKEN_RE, (token, name) => (emojisByName.has(nomeDeEmoji(name)) ? '' : token)).replace(UNICODE_EMOJI_RE, '');
  const unicodeCount = [...content.matchAll(/\p{Extended_Pictographic}/gu)].length;
  const jumbo = rest === '' && customCount + unicodeCount > 0 && customCount + unicodeCount <= JUMBO_LIMIT;

  return (
    <p className={`message-text${jumbo ? ' jumbo' : ''}`}>
      {content.split(URL_RE).map((part, i) =>
        i % 2 === 1 ? (
          <a key={i} href={part} target="_blank" rel="noreferrer noopener" onClick={(e) => abrirConviteNoSyden(e, part)}>
            {part}
          </a>
        ) : (
          withEmojis(part, String(i))
        ),
      )}
      {sufixo}
    </p>
  );
}

/** Data e hora no formato do idioma escolhido (era sempre pt-BR, e "Hoje às" saía em português em qualquer língua). */
export function formatTime(iso: string) {
  const date = new Date(iso);
  const idioma = idiomaAtual();
  const time = date.toLocaleTimeString(idioma, { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return traduzir(chave('Hoje às {hora}'), { hora: time });
  return `${date.toLocaleDateString(idioma)} ${time}`;
}
