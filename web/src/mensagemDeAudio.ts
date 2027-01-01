/**
 * A MENSAGEM DE ÁUDIO (01/01/2027, pedido dele), como a do WhatsApp: gravar, ouvir antes e mandar. Aqui, o que não é tela:
 * a gravação, a onda e o envio. A onda são 48 letras (0 a z, de baixo a alto) que viajam com o áudio, para o balão desenhá-la
 * sem baixar o arquivo. O microfone é o escolhido em Voz e vídeo, e é solto assim que a gravação para.
 */
import { API_URL, ApiError, loadToken } from './api';
import { getSettings } from './settings';
import type { Message } from './types';

export const LIMITE_DO_AUDIO_MS = 5 * 60_000;
export const BARRAS = 48;
const LETRAS = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Os volumes medidos (0 a 1) em 48 letras: o pico de cada pedaço, contra o mais alto da gravação. */
export function ondaDe(niveis: number[], barras = BARRAS): string {
  if (!niveis.length) return '0'.repeat(barras);
  // o piso evita que o chiado de uma gravação muda apareça como se alguém falasse
  const teto = Math.max(0.02, ...niveis);
  let s = '';
  for (let i = 0; i < barras; i++) {
    const de = Math.floor((i * niveis.length) / barras);
    const ate = Math.max(de + 1, Math.floor(((i + 1) * niveis.length) / barras));
    const pico = Math.max(...niveis.slice(de, ate));
    s += LETRAS[Math.round(Math.sqrt(Math.min(1, pico / teto)) * 35)];
  }
  return s;
}

/** As alturas das barras, de 0 a 1. */
export const alturasDaOnda = (onda: string) => [...onda].map((c) => Math.max(0, LETRAS.indexOf(c)) / 35);

export const relogioDoAudio = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const tipoDaGravacao = () =>
  typeof MediaRecorder === 'undefined' ? undefined : ['audio/webm;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));

export const podeGravarAudio = () => Boolean(navigator.mediaDevices?.getUserMedia) && tipoDaGravacao() !== undefined;

export interface AudioGravado {
  blob: Blob;
  ms: number;
  onda: string;
}
export interface Gravacao {
  /** Os volumes até agora, um a cada 100 ms. */
  niveis: number[];
  ms: () => number;
  parar: () => Promise<AudioGravado>;
  descartar: () => void;
}

/** Abre o microfone e começa. Rejeita se a pessoa (ou o aparelho) não deixar. */
export async function gravarAudio(): Promise<Gravacao> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { deviceId: getSettings().audioInput || undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  let ctx: AudioContext | null = null;
  let relogio: ReturnType<typeof setInterval> | undefined;
  const soltar = () => {
    clearInterval(relogio);
    for (const f of stream.getTracks()) f.stop();
    void ctx?.close().catch(() => {});
    ctx = null;
  };
  try {
    const rec = new MediaRecorder(stream, { mimeType: tipoDaGravacao(), audioBitsPerSecond: 32_000 });
    const pedacos: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size > 0 && pedacos.push(e.data);
    ctx = new AudioContext();
    void ctx.resume().catch(() => {});
    const medidor = ctx.createAnalyser();
    medidor.fftSize = 2048;
    ctx.createMediaStreamSource(stream).connect(medidor);
    const amostras = new Float32Array(medidor.fftSize);
    const niveis: number[] = [];
    rec.start(1000);
    const inicio = performance.now();
    let fim: number | null = null;
    relogio = setInterval(() => {
      medidor.getFloatTimeDomainData(amostras);
      let soma = 0;
      for (const a of amostras) soma += a * a;
      niveis.push(Math.sqrt(soma / amostras.length));
    }, 100);
    return {
      niveis,
      ms: () => (fim ?? performance.now()) - inicio,
      parar: () =>
        new Promise((pronto) => {
          fim ??= performance.now();
          const ms = Math.min(fim - inicio, LIMITE_DO_AUDIO_MS);
          const entregar = () => {
            soltar();
            pronto({ blob: new Blob(pedacos, { type: rec.mimeType }), ms, onda: ondaDe(niveis) });
          };
          // o microfone pode ter sido desligado no meio: aí o gravador já parou sozinho
          if (rec.state === 'inactive') return entregar();
          rec.onstop = entregar;
          rec.stop();
        }),
      descartar: () => {
        if (rec.state !== 'inactive') rec.stop();
        soltar();
      },
    };
  } catch (e) {
    soltar();
    throw e;
  }
}

export async function mandarAudio(channelId: number, a: AudioGravado, threadId: number | null, replyTo: number | null): Promise<Message> {
  const q = new URLSearchParams({ ms: String(Math.round(a.ms)), onda: a.onda });
  if (threadId !== null) q.set('threadId', String(threadId));
  if (replyTo !== null) q.set('replyTo', String(replyTo));
  let r: Response;
  try {
    r = await fetch(`${API_URL}/api/channels/${channelId}/audio?${q}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${loadToken()}`, 'content-type': 'application/octet-stream' },
      body: a.blob,
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new ApiError('Não foi possível falar com o servidor.', 0);
  }
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(corpo.error ?? `Erro ${r.status}`, r.status, corpo);
  return corpo as Message;
}
