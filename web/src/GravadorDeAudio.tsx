import { Mic, Send, Square, Trash2 } from 'lucide-react';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { useT } from './i18n';
import { type AudioGravado, type Gravacao, gravarAudio, LIMITE_DO_AUDIO_MS, mandarAudio, relogioDoAudio } from './mensagemDeAudio';
import { calarAudios, TocarAudio } from './TocarAudio';
import type { Message } from './types';

/** Segurou mais que isto: é "segurar para falar", e soltar manda. Menos: a gravação fica andando até a pessoa mandar. */
const SEGUROU_MS = 500;
/** Deslizar o dedo isto para o lado, segurando, descarta. */
const DESLIZE = 80;

type Fase = { nome: 'parado' | 'pedindo' | 'gravando' } | { nome: 'ouvindo' | 'mandando'; audio: AudioGravado; url: string };

/**
 * O BOTÃO DO MICROFONE DA CAIXA DE ESCREVER (01/01/2027). Gravando, ele toma a caixa toda: a lixeira, a onda ao vivo, o
 * tempo, parar para ouvir antes, e mandar. O botão do microfone e o de mandar são O MESMO elemento, no mesmo lugar: o dedo
 * que segura não pode perder o botão embaixo dele. Trocou de conversa, a gravação é descartada.
 */
export function GravadorDeAudio({
  channelId,
  threadId,
  replyTo,
  aoMudar,
  aoErro,
  aoMandar,
}: {
  channelId: number;
  threadId: number | null;
  replyTo: number | null;
  /** A caixa esconde o resto enquanto há gravação. */
  aoMudar: (ocupado: boolean) => void;
  aoErro: (erro: string | null) => void;
  aoMandar: (m: Message) => void;
}) {
  const t = useT();
  const [fase, setFaseCrua] = useState<Fase>({ nome: 'parado' });
  const faseRef = useRef(fase);
  const gravacao = useRef<Gravacao | null>(null);
  /** Cada gravação tem o seu número: a permissão que chega depois de a pessoa desistir não começa nada. */
  const vez = useRef(0);
  const [, redesenhar] = useState(0);
  const dedo = useRef<{ x: number; desde: number } | null>(null);
  const [segurando, setSegurando] = useState(false);
  /** O clique que vem logo depois de apertar para começar não pode mandar. */
  const ignorarClique = useRef(false);

  function setFase(f: Fase) {
    const antes = faseRef.current;
    if ('url' in antes && !('url' in f)) URL.revokeObjectURL(antes.url);
    faseRef.current = f;
    setFaseCrua(f);
    aoMudar(f.nome !== 'parado');
  }

  function descartar() {
    vez.current++;
    gravacao.current?.descartar();
    gravacao.current = null;
    dedo.current = null;
    setSegurando(false);
    setFase({ nome: 'parado' });
  }

  useEffect(() => () => void (faseRef.current.nome !== 'parado' && descartar()), [channelId, threadId]);

  async function comecar() {
    const minha = ++vez.current;
    aoErro(null);
    calarAudios();
    setFase({ nome: 'pedindo' });
    try {
      const g = await gravarAudio();
      if (minha !== vez.current) return g.descartar();
      gravacao.current = g;
      setFase({ nome: 'gravando' });
    } catch {
      if (minha !== vez.current) return;
      descartar();
      aoErro(t('O Syden não conseguiu usar o microfone. Confira a permissão dele.'));
    }
  }

  async function parar(): Promise<Extract<Fase, { url: string }> | null> {
    const g = gravacao.current;
    if (!g) return null;
    const minha = vez.current;
    gravacao.current = null;
    const audio = await g.parar();
    if (minha !== vez.current) return null;
    if (audio.ms < 500 || audio.blob.size === 0) {
      descartar();
      return null;
    }
    const pronto = { nome: 'ouvindo' as const, audio, url: URL.createObjectURL(audio.blob) };
    setFase(pronto);
    return pronto;
  }

  async function mandar() {
    const atual = faseRef.current;
    const pronto = atual.nome === 'gravando' ? await parar() : 'url' in atual && atual.nome === 'ouvindo' ? atual : null;
    if (!pronto) return;
    const minha = vez.current;
    setFase({ ...pronto, nome: 'mandando' });
    try {
      const m = await mandarAudio(channelId, pronto.audio, threadId, replyTo);
      if (minha !== vez.current) return;
      aoMandar(m);
      descartar();
    } catch (e) {
      // recusado ou sem internet: a gravação continua ali, para tentar de novo
      if (minha !== vez.current) return;
      setFase({ ...pronto, nome: 'ouvindo' });
      aoErro((e as Error).message);
    }
  }

  // o tempo e a onda ao vivo; aos 5 minutos ela para e fica para ouvir
  useEffect(() => {
    if (fase.nome !== 'gravando') return;
    const r = setInterval(() => {
      if ((gravacao.current?.ms() ?? 0) >= LIMITE_DO_AUDIO_MS) void parar();
      else redesenhar((n) => n + 1);
    }, 100);
    return () => clearInterval(r);
  }, [fase.nome]);

  useEffect(() => {
    if (fase.nome === 'parado') return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && faseRef.current.nome !== 'mandando' && descartar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [fase.nome === 'parado']);

  function apertou(e: PointerEvent<HTMLButtonElement>) {
    ignorarClique.current = false;
    if (e.button !== 0 || faseRef.current.nome !== 'parado') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dedo.current = { x: e.clientX, desde: performance.now() };
    ignorarClique.current = true;
    setSegurando(true);
    void comecar();
  }
  function soltou(cancelado: boolean) {
    const d = dedo.current;
    dedo.current = null;
    setSegurando(false);
    // a pergunta da permissão tira o dedo do botão: aí a gravação começa solta, e a pessoa manda quando quiser
    if (!d || cancelado || faseRef.current.nome !== 'gravando') return;
    if (performance.now() - d.desde >= SEGUROU_MS) void mandar();
  }

  const gravando = fase.nome === 'gravando' || fase.nome === 'pedindo';
  const parado = fase.nome === 'parado';
  const niveis = gravacao.current?.niveis.slice(-40) ?? [];
  const nomeDoBotao = parado ? t('Gravar mensagem de áudio') : t('Mandar mensagem de áudio');
  return (
    <div className={`gravador-de-audio${parado ? '' : ' aberto'}`}>
      {!parado && (
        <button type="button" className="icon-plain" title={t('Descartar a gravação')} aria-label={t('Descartar a gravação')} disabled={fase.nome === 'mandando'} onClick={descartar}>
          <Trash2 size={20} />
        </button>
      )}
      {gravando && (
        <>
          <span className={`gravador-ponto${fase.nome === 'gravando' ? ' ligado' : ''}`} aria-hidden="true" />
          <span className="gravador-tempo" role="timer">
            {relogioDoAudio(gravacao.current?.ms() ?? 0)}
          </span>
          {segurando && fase.nome === 'gravando' ? (
            <span className="gravador-dica">{t('Solte para mandar. Deslize para descartar.')}</span>
          ) : (
            <span className="gravador-onda" aria-hidden="true">
              {niveis.map((n, i) => (
                <i key={i} style={{ height: `${Math.min(100, 8 + Math.sqrt(n) * 180)}%` }} />
              ))}
            </span>
          )}
          {!segurando && (
            <button type="button" className="icon-plain" title={t('Parar e ouvir antes de mandar')} aria-label={t('Parar e ouvir antes de mandar')} disabled={fase.nome !== 'gravando'} onClick={() => void parar()}>
              <Square size={18} fill="currentColor" />
            </button>
          )}
        </>
      )}
      {'url' in fase && <TocarAudio src={fase.url} ms={fase.audio.ms} onda={fase.audio.onda} />}
      <button
        type="button"
        className={`icon-plain gravador-botao${parado ? '' : ' mandar'}`}
        title={nomeDoBotao}
        aria-label={nomeDoBotao}
        disabled={fase.nome === 'mandando'}
        onPointerDown={apertou}
        onPointerMove={(e) => dedo.current && Math.abs(e.clientX - dedo.current.x) > DESLIZE && descartar()}
        onPointerUp={() => soltou(false)}
        onPointerCancel={() => soltou(true)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={(e) => {
          const ignorar = ignorarClique.current && e.detail !== 0; // detail 0: o teclado
          ignorarClique.current = false;
          if (ignorar) return;
          if (parado) void comecar();
          else void mandar();
        }}
      >
        {parado ? <Mic size={22} /> : <Send size={20} />}
      </button>
    </div>
  );
}
