import { BarChart3, Dices, FileText, Film, ImageUp, MonitorPlay, Plus, Reply, Smile, Sticker, X, Timer } from 'lucide-react';
import { duracaoCurta } from './Moderacao';
import { silencioVale } from './ModeracaoDaPessoa';
import {
  type ClipboardEvent,
  type KeyboardEvent,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type { Socket } from 'socket.io-client';
import { aoPedirMencao } from './mencao';
import { avisarQueDigito, pareiDeDigitar } from './digitando';
import { api } from './api';
import { podeGravarTela, ScreenMessage } from './ScreenMessage';
import { EmojiPicker } from './EmojiPicker';
import { GifPicker } from './GifPicker';
import { GravadorDeAudio } from './GravadorDeAudio';
import { podeGravarAudio } from './mensagemDeAudio';
import { mandarFigurinha, type Figurinha } from './figurinhas';
import { SeletorDeFigurinhas } from './SeletorDeFigurinhas';
import { type Gif, gifsDisponiveis } from './gifs';
import { PollDialog } from './PollDialog';
import { DadosDialog } from './DadosDialog';
import { comandoDeRolar } from './dadosNotacao';
import { MAX_ATTACHMENT_BYTES, formatBytes, prepareAttachment, type PreparedFile } from './upload';
import type { Message } from './types';
import { nomeDe } from './directory';
import { eAudio, resumoDaMensagem } from './MessageItem';
import { useT, idiomaAtual } from './i18n';

/** O limite do servidor (realtime.ts e chat-routes.ts): o que passa vai como arquivo de texto. */
export const LIMITE_DA_MENSAGEM = 2000;

/** O texto longo num arquivo .txt com o nome "mensagem" na língua de quem manda (a conversa mostra a prévia dele). */
export function textoComoArquivo(texto: string, nome: string) {
  return new File([texto], `${nome.toLowerCase()}.txt`, { type: 'text/plain' });
}

const MAX_FILES = 5;

interface Staged extends PreparedFile {
  key: number;
}

export interface ComposerHandle {
  /** Usado quando a pessoa arrasta arquivos para cima da conversa. */
  addFiles: (files: File[]) => void;
}

/**
 * O campo de escrever: texto, emojis, arquivos e enquetes. O mesmo componente serve para o canal
 * e para um tópico — a única diferença é o `threadId` que vai junto com a mensagem.
 */
export const Composer = forwardRef<ComposerHandle, {
  channelId: number;
  threadId?: number | null;
  socket: Socket;
  placeholder: string;
  onSent?: () => void;
  /** Modo lento do canal, em segundos, para quem passa pela regra (0 = nada a avisar). Ver automod.ts. */
  modoLento?: number;
  /** Você está em silêncio nesta comunidade até quando (ISO). Ver ModeracaoDaPessoa.tsx. */
  silenciadoAte?: string | null;
  /** A mensagem que se está respondendo (o "Responder" dela foi clicado); vai junto com a próxima que sair daqui. */
  respondendo?: Message | null;
  aoCancelarResposta?: () => void;
  /** Envio recusado (modo lento, moderação): a citação volta, como o texto volta para a caixa. */
  devolverResposta?: (message: Message) => void;
}>(function Composer({ channelId, threadId = null, socket, placeholder, onSent, modoLento = 0, silenciadoAte = null, respondendo = null, aoCancelarResposta, devolverResposta }, ref) {
  const t = useT();
  const [draft, setDraft] = useState('');
  const [staged, setStaged] = useState<Staged[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const [figurinhasOpen, setFigurinhasOpen] = useState(false);
  // Perguntado uma vez por sessão: sem chave do GIPHY configurada, o botão não existe. Ver web/src/gifs.ts.
  const [temGif, setTemGif] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Recado em vídeo de tela: aparece acima da caixa enquanto está sendo gravado.
  const [gravandoTela, setGravandoTela] = useState(false);
  // Mensagem de áudio: gravando ou ouvindo antes de mandar, o gravador ocupa a caixa (o texto escrito espera nela).
  const [gravandoAudio, setGravandoAudio] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [dadosOpen, setDadosOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const nextKey = useRef(1);

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menuOpen]);

  async function addFiles(files: File[]) {
    if (files.length === 0) return;
    setError(null);
    const room = MAX_FILES - staged.length;
    if (room <= 0) return setError(t('Dá para mandar até {n} arquivos por mensagem.', { n: MAX_FILES }));
    for (const file of files.slice(0, room)) {
      try {
        const prepared = await prepareAttachment(file);
        setStaged((list) => [...list, { ...prepared, key: nextKey.current++ }]);
      } catch (e) {
        setError((e as Error).message);
      }
    }
    if (files.length > room) setError(`Só cabem ${MAX_FILES} arquivos por mensagem; o resto ficou de fora.`);
    inputRef.current?.focus();
  }

  useImperativeHandle(ref, () => ({ addFiles: (files) => void addFiles(files) }));

  // "Mencionar" no menu do botão direito em alguém: o nome cai aqui no fim do texto, com o cursor
  // pronto para continuar escrevendo. O pedido vem de outro canto da tela (ver mencao.ts).
  useEffect(
    () =>
      aoPedirMencao((nome) => {
        setDraft((texto) => (texto.endsWith(" ") || texto === "" ? texto : texto + " ") + "@" + nome + " ");
        inputRef.current?.focus();
      }),
    [],
  );

  useEffect(() => {
    void gifsDisponiveis().then(setTemGif);
  }, []);

  // Clicou em "Responder": o cursor já vem para cá, pronto para escrever.
  useEffect(() => {
    if (respondendo) inputRef.current?.focus();
  }, [respondendo]);

  /** A resposta vale para UMA mensagem: saiu, a barrinha some. */
  const replyTo = respondendo?.id ?? null;
  function respondida() {
    if (respondendo) aoCancelarResposta?.();
  }

  /**
   * Mandar um GIF é mandar o ENDEREÇO dele, e não o arquivo.
   *
   * Guardar uma cópia encheria o disco do servidor com o que o GIPHY já hospeda de graça — e os termos
   * deles pedem justamente que as figuras venham de lá. Na conversa, o endereço sozinho aparece como
   * figura (ver gifDaMensagem, em web/src/gifs.ts).
   */
  function mandarGif(gif: Gif) {
    setGifOpen(false);
    const citada = respondendo;
    socket.emit('message:send', { channelId, content: gif.url, threadId, replyTo }, (result: { ok: boolean; error?: string }) => {
      setError(result.ok ? null : (result.error ?? 'Falha ao enviar.'));
      if (!result.ok && citada) devolverResposta?.(citada);
    });
    respondida();
    onSent?.();
  }

  /** A figurinha vai sozinha, sem o texto da caixa (que fica onde está, como no WhatsApp). */
  function mandarAFigurinha(f: Figurinha) {
    setFigurinhasOpen(false);
    const citada = respondendo;
    mandarFigurinha(channelId, f.id, threadId, replyTo)
      .then(() => setError(null))
      .catch((e) => {
        setError((e as Error).message);
        if (citada) devolverResposta?.(citada);
      });
    respondida();
    onSent?.();
  }

  async function send() {
    const content = draft.trim();
    if (sending) return;
    // Digitou além do limite: o texto vira arquivo, à vista, e o próximo Enter manda (ver textoComoArquivo).
    if (content.length > LIMITE_DA_MENSAGEM) {
      await addFiles([textoComoArquivo(content, t('Mensagem'))]);
      setDraft('');
      return;
    }
    if (staged.length === 0) {
      if (!content) return;
      // "/r 2d6+3" (ou /roll, /rolar): o servidor rola e o cartão chega pelo chat. Sem a expressão, abre a janela.
      const aRolar = comandoDeRolar(content);
      if (aRolar !== null) {
        if (aRolar === '') {
          setDraft('');
          setDadosOpen(true);
          return;
        }
        setSending(true);
        try {
          await api<Message>(`/api/channels/${channelId}/dados`, { method: 'POST', body: { tipo: 'dados', expressao: aRolar, threadId } });
          setDraft('');
          setError(null);
          onSent?.();
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setSending(false);
        }
        return;
      }
      const citada = respondendo;
      socket.emit('message:send', { channelId, content, threadId, replyTo }, (result: { ok: boolean; error?: string }) => {
        setError(result.ok ? null : (result.error ?? 'Falha ao enviar.'));
        // RECUSADA, O TEXTO VOLTA PARA A CAIXA: a moderação da comunidade barrou (palavra, link, modo
        // lento) e quem escreveu precisa poder editar, e não reescrever do zero. Só se a caixa ainda
        // estiver vazia — se a pessoa já começou outra, não se passa por cima dela.
        if (!result.ok) setDraft((agora) => agora || content);
        if (!result.ok && citada) devolverResposta?.(citada);
      });
      setDraft('');
      respondida();
      pareiDeDigitar(channelId);
      onSent?.();
      return;
    }

    setSending(true);
    try {
      await api<Message>(`/api/channels/${channelId}/messages`, {
        method: 'POST',
        body: {
          content,
          threadId,
          replyTo,
          files: staged.map(({ name, data, width, height }) => ({ name, data, width, height })),
        },
      });
      setDraft('');
      setStaged([]);
      setError(null);
      respondida();
      onSent?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  /** Insere o emoji onde está o cursor, com espaço antes quando precisa. */
  function insertAtCursor(text: string) {
    const input = inputRef.current;
    const start = input?.selectionStart ?? draft.length;
    const end = input?.selectionEnd ?? draft.length;
    const before = draft.slice(0, start);
    const insert = (before && !/\s$/.test(before) ? ' ' : '') + text + ' ';
    setDraft(before + insert + draft.slice(end));
    requestAnimationFrame(() => {
      input?.focus();
      const caret = start + insert.length;
      input?.setSelectionRange(caret, caret);
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape' && respondendo) {
      event.preventDefault();
      aoCancelarResposta?.();
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  }

  /** Ctrl+V com uma imagem copiada manda a imagem, não o caminho dela. */
  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = [...(event.clipboardData?.files ?? [])];
    if (files.length > 0) {
      event.preventDefault();
      void addFiles(files);
      return;
    }
    // TEXTO COLADO QUE PASSA DO LIMITE VIRA ARQUIVO, como no Discord (12/11/2026, relato: "tentei copiar o texto e saiu
    // cortada"). Antes, o maxLength da caixa jogava fora o que passava de 2.000, calado.
    const texto = event.clipboardData?.getData('text/plain') ?? '';
    const caixa = event.currentTarget;
    const depois = draft.length - (caixa.selectionEnd - caixa.selectionStart) + texto.length;
    if (texto.trim() && depois > LIMITE_DA_MENSAGEM) {
      event.preventDefault();
      void addFiles([textoComoArquivo(texto, t('Mensagem'))]);
    }
  }

  return (
    <div className="composer">
      {silencioVale(silenciadoAte) && (
        <p className="composer-modo-lento">
          <Timer size={14} aria-hidden="true" />{' '}
          {t('Você está em silêncio nesta comunidade até {hora}.', {
            hora: new Date(silenciadoAte).toLocaleString(idiomaAtual(), { dateStyle: 'short', timeStyle: 'short' }),
          })}
        </p>
      )}
      {modoLento > 0 && (
        <p className="composer-modo-lento">
          <Timer size={14} aria-hidden="true" /> {t('Modo lento: uma mensagem a cada {tempo}.', { tempo: duracaoCurta(modoLento, idiomaAtual()) })}
        </p>
      )}
      {error && (
        <p className="form-error small" onClick={() => setError(null)}>
          {error}
        </p>
      )}

      {staged.length > 0 && (
        <div className="composer-files">
          {staged.map((file) => (
            <div key={file.key} className="composer-file">
              {file.mime.startsWith('image/') ? (
                <img src={file.data} alt={file.name} />
              ) : (
                <div className="composer-file-icon">
                  <FileText size={28} />
                </div>
              )}
              <div className="composer-file-name" title={file.name}>
                {file.name}
              </div>
              <div className="composer-file-size">{formatBytes(file.size)}</div>
              <button
                className="composer-file-remove"
                aria-label={`Tirar ${file.name}`}
                title={t('Tirar da mensagem')}
                onClick={() => setStaged((list) => list.filter((f) => f.key !== file.key))}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {gravandoTela && (
        <div className="composer-recado">
          <ScreenMessage channelId={channelId} onEnviado={() => setGravandoTela(false)} />
          <button className="icon-plain" title={t('Fechar o gravador')} aria-label={t('Fechar o gravador')} onClick={() => setGravandoTela(false)}>
            <X size={16} />
          </button>
        </div>
      )}

      {respondendo && (
        <div className="composer-resposta">
          <Reply size={14} aria-hidden="true" />
          <span className="composer-resposta-quem">{t('Respondendo a {nome}', { nome: respondendo.author.app ? 'Syden' : nomeDe(respondendo.author) })}</span>
          <span className="composer-resposta-texto">
            {resumoDaMensagem({ content: respondendo.content, anexos: respondendo.attachments.length, audio: eAudio(respondendo), enquete: respondendo.poll?.question ?? null }, t)}
          </span>
          <button type="button" className="icon-plain" title={t('Cancelar resposta')} aria-label={t('Cancelar resposta')} onClick={aoCancelarResposta}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className={`composer-box${gravandoAudio ? ' gravando' : ''}`}>
        <div className="composer-plus">
          <button
            className={`icon-plain composer-plus-button${menuOpen ? ' active' : ''}`}
            title={t('Enviar arquivo ou fazer enquete')}
            aria-label={t('Enviar arquivo ou fazer enquete')}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <Plus size={20} />
          </button>
          {menuOpen && (
            <div className="composer-menu" role="menu" onPointerDown={(e) => e.stopPropagation()}>
              <button
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  fileRef.current?.click();
                }}
              >
                <ImageUp size={18} /> {t('Enviar arquivo ou imagem')}
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setPollOpen(true);
                }}
              >
                <BarChart3 size={18} /> {t('Criar enquete')}
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setDadosOpen(true);
                }}
              >
                <Dices size={18} /> {t('Rolar dados')}
              </button>
              {podeGravarTela() && (
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setGravandoTela(true);
                  }}
                >
                  <MonitorPlay size={18} /> {t('Gravar um recado em vídeo')}
                </button>
              )}
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            aria-label={t('Escolher arquivo')}
            onChange={(e) => {
              void addFiles([...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        </div>

        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          placeholder={sending ? t('Enviando…') : placeholder}
          disabled={sending}
          onChange={(e) => {
            setDraft(e.target.value);
            // "Fulano está digitando": no máximo um aviso a cada 3 s (ver digitando.ts). Só no canal,
            // não no tópico — o aviso aparece embaixo da conversa do canal, e lá ele diria uma coisa falsa.
            if (e.target.value.trim() && threadId === null) avisarQueDigito(socket, channelId);
          }}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
        />
        {/* Perto do limite, a conta à vista; passou, vermelha (o Enter transforma em arquivo). Só números: nada a traduzir. */}
        {draft.length > LIMITE_DA_MENSAGEM - 200 && (
          <span className={`composer-contador${draft.length > LIMITE_DA_MENSAGEM ? ' passou' : ''}`} aria-live="polite">
            {draft.length}/{LIMITE_DA_MENSAGEM}
          </span>
        )}

        {temGif && (
          <div className="composer-emoji">
            <button
              className={`icon-plain composer-emoji-button${gifOpen ? ' active' : ''}`}
              title={t('GIFs')}
              aria-label={t('GIFs')}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setGifOpen(!gifOpen)}
            >
              <Film size={22} />
            </button>
            {gifOpen && <GifPicker onPick={mandarGif} onClose={() => setGifOpen(false)} />}
          </div>
        )}

        <div className="composer-emoji">
          <button
            className={`icon-plain composer-emoji-button${figurinhasOpen ? ' active' : ''}`}
            title={t('Figurinhas')}
            aria-label={t('Figurinhas')}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setFigurinhasOpen(!figurinhasOpen)}
          >
            <Sticker size={22} />
          </button>
          {figurinhasOpen && <SeletorDeFigurinhas onPick={mandarAFigurinha} onClose={() => setFigurinhasOpen(false)} />}
        </div>

        <div className="composer-emoji">
          <button
            className={`icon-plain composer-emoji-button${pickerOpen ? ' active' : ''}`}
            title="Emojis"
            aria-label="Emojis"
            onClick={() => setPickerOpen(!pickerOpen)}
          >
            <Smile size={22} />
          </button>
          {pickerOpen && <EmojiPicker onPick={insertAtCursor} onClose={() => setPickerOpen(false)} />}
        </div>

        {podeGravarAudio() && (
          <GravadorDeAudio
            channelId={channelId}
            threadId={threadId}
            replyTo={replyTo}
            aoMudar={setGravandoAudio}
            aoErro={setError}
            aoMandar={() => {
              setError(null);
              respondida();
              onSent?.();
            }}
          />
        )}
      </div>

      <p className="composer-hint">
        {staged.length > 0
          ? t('{n} de {max} arquivos · até {tamanho} cada · Enter envia', { n: staged.length, max: MAX_FILES, tamanho: formatBytes(MAX_ATTACHMENT_BYTES) })
          : ''}
      </p>

      {dadosOpen && (
        <DadosDialog channelId={channelId} threadId={threadId} onClose={() => setDadosOpen(false)} onCreated={() => onSent?.()} />
      )}
      {pollOpen && (
        <PollDialog channelId={channelId} threadId={threadId} onClose={() => setPollOpen(false)} onCreated={() => onSent?.()} />
      )}
    </div>
  );
});
