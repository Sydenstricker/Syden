import { Download, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useT } from './i18n';
import { alturasDaOnda, relogioDoAudio } from './mensagemDeAudio';
import { getSettings } from './settings';

const VELOCIDADES = [1, 1.5, 2];
const GUARDADA = 'syden.velocidadeDoAudio';
function velocidadeGuardada() {
  try {
    const v = Number(localStorage.getItem(GUARDADA));
    return VELOCIDADES.includes(v) ? v : 1;
  } catch {
    return 1;
  }
}

/** Só um áudio toca de cada vez, e começar a gravar cala o que estiver tocando. */
let tocando: HTMLAudioElement | null = null;
export const calarAudios = () => tocando?.pause();

/** O que o navegador gravou vem sem a duração escrita, e sem ela não se pula: pedir um tempo impossível o faz descobri-la. */
async function irPara(a: HTMLAudioElement, s: number) {
  const esperar = (evento: string) => new Promise((ok) => a.addEventListener(evento, ok, { once: true }));
  if (a.readyState < 1) {
    a.preload = 'metadata';
    const pronto = esperar('loadedmetadata');
    a.load();
    await pronto;
  }
  if (!Number.isFinite(a.duration)) {
    const pronto = esperar('durationchange');
    a.currentTime = 1e101;
    await pronto;
  }
  a.currentTime = Math.min(s, Number.isFinite(a.duration) ? a.duration : s);
}

/** O balão da mensagem de áudio: tocar, a onda (que é também a régua para pular), o tempo e a velocidade. */
export function TocarAudio({ src, ms, onda }: { src: string; ms: number; onda: string }) {
  const t = useT();
  const ref = useRef<HTMLAudioElement>(null);
  const [toca, setToca] = useState(false);
  const [onde, setOnde] = useState(0);
  const [velocidade, setVelocidade] = useState(velocidadeGuardada);
  const [falhou, setFalhou] = useState(false);
  const pulando = useRef(false);
  const total = ms / 1000;

  useEffect(() => {
    const a = ref.current;
    return () => {
      a?.pause();
      if (tocando === a) tocando = null;
    };
  }, []);

  function alternar() {
    const a = ref.current!;
    if (!a.paused) return a.pause();
    if (tocando !== a) tocando?.pause();
    tocando = a;
    const v = velocidadeGuardada(); // pode ter mudado noutro balão
    setVelocidade(v);
    a.defaultPlaybackRate = v; // o load() volta a esta
    a.playbackRate = v;
    const saida = getSettings().audioOutput;
    if (saida && 'setSinkId' in a) void a.setSinkId(saida).catch(() => {});
    a.play().catch((e: Error) => e.name !== 'AbortError' && setFalhou(true));
  }

  async function pular(s: number) {
    setOnde(s);
    pulando.current = true;
    try {
      await irPara(ref.current!, s);
    } finally {
      pulando.current = false;
    }
  }

  function trocarVelocidade() {
    const v = VELOCIDADES[(VELOCIDADES.indexOf(velocidade) + 1) % VELOCIDADES.length];
    setVelocidade(v);
    ref.current!.playbackRate = v;
    try {
      localStorage.setItem(GUARDADA, String(v));
    } catch {
      // sem onde guardar, vale só para este áudio
    }
  }

  const parte = total > 0 ? Math.min(1, onde / total) : 0;
  const barras = alturasDaOnda(onda);
  return (
    <div className="tocar-audio">
      <audio
        ref={ref}
        src={src}
        preload="none"
        onPlay={() => setToca(true)}
        onPause={() => setToca(false)}
        onTimeUpdate={(e) => !pulando.current && setOnde(Math.min(total, e.currentTarget.currentTime))}
        onEnded={() => {
          setToca(false);
          setOnde(0);
          ref.current!.currentTime = 0;
        }}
        onError={() => setFalhou(true)}
      />
      {falhou ? (
        <a className="tocar-audio-falhou" href={src} download>
          <Download size={18} aria-hidden="true" /> {t('Não deu para tocar este áudio aqui. Baixe para ouvir.')}
        </a>
      ) : (
        <>
          <button type="button" className="tocar-audio-botao" title={toca ? t('Pausar o áudio') : t('Tocar o áudio')} aria-label={toca ? t('Pausar o áudio') : t('Tocar o áudio')} onClick={alternar}>
            {toca ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
          </button>
          <div className="tocar-audio-onda">
            {barras.map((h, i) => (
              <i key={i} className={(i + 0.5) / barras.length <= parte ? 'ouvida' : undefined} style={{ height: `${12 + h * 88}%` }} />
            ))}
            <input
              type="range"
              min={0}
              max={total}
              step={0.1}
              value={onde}
              aria-label={t('Posição do áudio')}
              aria-valuetext={`${relogioDoAudio(onde * 1000)} / ${relogioDoAudio(ms)}`}
              onChange={(e) => void pular(Number(e.target.value))}
            />
          </div>
          <span className="tocar-audio-tempo">{relogioDoAudio(toca || onde > 0 ? onde * 1000 : ms)}</span>
          <button type="button" className="tocar-audio-velocidade" title={t('Velocidade')} aria-label={`${t('Velocidade')}: ${velocidade}×`} onClick={trocarVelocidade}>
            {velocidade.toLocaleString()}×
          </button>
        </>
      )}
    </div>
  );
}
