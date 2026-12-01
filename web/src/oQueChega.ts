import { useEffect } from 'react';
import type { TrackPublication } from 'livekit-client';
import { api } from './api';
import { desktopBridge } from './desktop';
import { ondeRoda } from './ondeRoda';
import { apertadoParaAssistir, economizandoDados } from './qualidadeQueRecebo';
import { MEDIDAS_PARA_REGISTRAR } from './streamStats';
import { anotarPedido, jaPediu, pedidoAtendido, valeAPenaPedir } from './trocaDoCodec';

/**
 * A TRANSMISSÃO QUE CHEGA EMBAÇADA, DO LADO DE QUEM ASSISTE (20/10/2026). O de quem transmite já vai ao diário quando
 * aperta (proximoAperto, em streamStats.ts); mas a terceira causa do relato "está toda embaçada" — a internet de quem
 * ASSISTE, que faz o servidor mandar a camada pequena — não aparecia em lugar nenhum, e o silêncio do diário podia ser
 * só falta de dado. Agora, chegando bem menor do que é mostrada por umas três medições seguidas (~12 s), quem assiste
 * manda uma linha: o tamanho que chega, o que a transmissão tem, onde é mostrada, a taxa e a perda de pacotes.
 * Uma vez por transmissão.
 */
const INTERVALO_MS = 4000;
/** Chegando com menos de 60% da altura em que é mostrada, o olho vê borrado. */
const PROPORCAO_BORRADA = 0.6;

export interface Chegada {
  recebida: { largura: number; altura: number };
  mostrada: { largura: number; altura: number };
  publicada: { largura: number; altura: number } | null;
  fps: number;
  kbps: number | null;
  perda: number | null;
  economia: boolean;
}

/** A linha do diário (cabe nos 200 caracteres que o servidor guarda). */
export function resumoDoQueChega(c: Chegada, segundos: number): string {
  const partes = [
    `chega embaçada há ${Math.round(segundos)} s`,
    `recebe ${c.recebida.largura}×${c.recebida.altura} a ${Math.round(c.fps)} fps` + (c.kbps !== null ? `, ${c.kbps} kbps` : ''),
    c.perda !== null ? `perda ${c.perda}%` : null,
    `mostrada em ${c.mostrada.largura}×${c.mostrada.altura}`,
    c.publicada ? `a transmissão tem ${c.publicada.largura}×${c.publicada.altura}` : null,
    c.economia ? 'economia de dados ligada' : null,
  ];
  return partes.filter(Boolean).join(' · ').slice(0, 200);
}

/** Está borrada? Só quando chega algo (altura > 0) e bem menor do que o quadro em que aparece. */
export function chegaBorrada(recebida: number, mostrada: number) {
  return recebida > 0 && mostrada > 0 && recebida < mostrada * PROPORCAO_BORRADA;
}

/** Vigia a transmissão de outra pessoa enquanto ela está na tela, e registra uma vez se chegar embaçada. */
export function useRegistroDoQueChega(publication: TrackPublication | undefined, ativo: boolean) {
  useEffect(() => {
    const track = publication?.track;
    if (!ativo || !track) return;
    let seguidas = 0;
    let registrado = false;
    let antes: { bytes: number; perdidos: number; recebidos: number; quando: number } | null = null;

    const medir = async () => {
      if (registrado) return;
      const el = track.attachedElements[0] as HTMLVideoElement | undefined;
      if (!el || document.hidden || !el.isConnected) return;
      const dpr = window.devicePixelRatio || 1;
      const mostrada = { largura: Math.round(el.clientWidth * dpr), altura: Math.round(el.clientHeight * dpr) };
      let recebida = { largura: 0, altura: 0 };
      let fps = 0;
      let agora: { bytes: number; perdidos: number; recebidos: number; quando: number } | null = null;
      try {
        (await track.getRTCStatsReport())?.forEach((e: Record<string, unknown>) => {
          if (e.type !== 'inbound-rtp' || e.kind !== 'video') return;
          recebida = { largura: Number(e.frameWidth ?? 0), altura: Number(e.frameHeight ?? 0) };
          fps = Number(e.framesPerSecond ?? 0);
          agora = { bytes: Number(e.bytesReceived ?? 0), perdidos: Number(e.packetsLost ?? 0), recebidos: Number(e.packetsReceived ?? 0), quando: performance.now() };
        });
      } catch {
        return;
      }
      const medida = agora as typeof antes;
      let kbps: number | null = null;
      let perda: number | null = null;
      if (medida && antes) {
        const s = (medida.quando - antes.quando) / 1000;
        if (s > 0 && medida.bytes >= antes.bytes) kbps = Math.round(((medida.bytes - antes.bytes) * 8) / s / 1000);
        const perdidos = medida.perdidos - antes.perdidos, recebidos = medida.recebidos - antes.recebidos;
        if (perdidos >= 0 && recebidos + perdidos > 0) perda = Math.round((perdidos / (recebidos + perdidos)) * 100);
      }
      antes = medida;
      // a versão menor pedida de propósito (o computador apertado, ver apertoDeQuemAssiste.ts) não é "chega embaçada"
      seguidas = chegaBorrada(recebida.altura, mostrada.altura) && !apertadoParaAssistir() ? seguidas + 1 : 0;
      if (seguidas < MEDIDAS_PARA_REGISTRAR) return;
      registrado = true;
      const dim = publication?.dimensions;
      const linha = resumoDoQueChega(
        { recebida, mostrada, publicada: dim ? { largura: dim.width, altura: dim.height } : null, fps, kbps, perda, economia: economizandoDados() },
        (seguidas * INTERVALO_MS) / 1000,
      );
      void api('/api/client-errors', {
        method: 'POST',
        body: { kind: 'transmissão', message: linha, onde: ondeRoda(navigator.userAgent, desktopBridge !== undefined) },
      }).catch(() => {});
    };

    const timer = setInterval(() => void medir(), INTERVALO_MS);
    return () => clearInterval(timer);
  }, [publication, publication?.track, ativo]);
}

/**
 * A TRANSMISSÃO QUE NÃO APARECE (01/12/2026, relato: "a tela está preta na live desde a atualização", de quem assiste pelo
 * navegador, e o diário não tinha uma linha sequer). O registro de cima só fala quando CHEGA alguma imagem; a tela preta,
 * em que nada aparece, passava calada. Agora, quem assiste há 20 s sem a imagem aparecer manda uma linha dizendo EM QUE
 * PONTO ela parou, que é o que separa as causas:
 *
 * - "não chega nada": o servidor não está mandando (a assinatura, a rede, a versão pausada);
 * - "chega mas não decodifica": os pacotes vêm e nenhum quadro sai (o codec ou o perfil que este navegador não abre, ou a
 *   cifra de ponta a ponta que não fecha: o LiveKit joga fora o quadro que não decifra);
 * - "decodifica mas não aparece": os quadros saem e o vídeo da tela continua sem tamanho;
 * - "a imagem chega toda preta": os quadros chegam e são pretos de verdade (todo pixel abaixo de 8), por ~30 s.
 *
 * A linha leva de quem é a transmissão, o codec com o perfil e quem decodifica, além do navegador (`onde`). As três
 * primeiras só contam enquanto NENHUM quadro foi decodificado: uma tela parada que já mostrou alguma coisa não é tela
 * preta. Uma vez por transmissão assistida.
 */
const TELA_PRETA_MEDIDAS = 5; // 5 × 4 s = 20 s
const TODA_PRETA_MEDIDAS = 8; // 8 × 4 s = ~30 s
/** Abaixo disto, em todo pixel da amostra, a imagem é preta mesmo (um jogo escuro tem o HUD, o texto, o cursor). */
const PIXEL_PRETO = 8;

export interface EstadoDoQueChega {
  /** bytes de vídeo recebidos até agora (null: o navegador não deu a medida) */
  bytes: number | null;
  /** quadros decodificados desde o começo */
  decodificados: number;
  /** a largura do vídeo na tela (0: nada apareceu) */
  larguraNoVideo: number;
  /** o maior valor de cor na amostra da imagem (null: não deu para ler) */
  maiorPixel: number | null;
}

export type TelaPreta = 'nao-chega' | 'nao-decodifica' | 'nao-aparece' | 'toda-preta';

/** Em que ponto a imagem parou, comparando duas medidas; null quando ela está aparecendo (ou não dá para dizer). */
export function pontoDaTelaPreta(antes: EstadoDoQueChega, agora: EstadoDoQueChega): TelaPreta | null {
  if (agora.decodificados === 0) {
    if (agora.bytes === null || antes.bytes === null || agora.bytes <= antes.bytes) return 'nao-chega';
    return 'nao-decodifica';
  }
  if (agora.larguraNoVideo === 0) return 'nao-aparece';
  if (agora.maiorPixel !== null && agora.maiorPixel < PIXEL_PRETO && agora.decodificados > antes.decodificados) return 'toda-preta';
  return null;
}

const FRASE_DA_TELA_PRETA: Record<TelaPreta, string> = {
  'nao-chega': 'tela preta: não chega nada',
  'nao-decodifica': 'tela preta: chega mas não decodifica',
  'nao-aparece': 'tela preta: decodifica mas não aparece',
  'toda-preta': 'tela preta: a imagem chega toda preta',
};

export interface DetalheDaTelaPreta {
  deQuem: string | null;
  codec: string | null;
  decodificador: string | null;
  kbps: number | null;
  publicada: { largura: number; altura: number } | null;
}

/** A linha do diário (cabe nos 200 caracteres). */
export function resumoDaTelaPreta(ponto: TelaPreta, segundos: number, d: DetalheDaTelaPreta): string {
  const partes = [
    `${FRASE_DA_TELA_PRETA[ponto]} há ${Math.round(segundos)} s`,
    d.deQuem ? `a de ${d.deQuem}` : null,
    d.codec,
    d.decodificador ? `decodifica: ${d.decodificador}` : null,
    d.kbps !== null ? `${d.kbps} kbps` : null,
    d.publicada ? `a transmissão tem ${d.publicada.largura}×${d.publicada.altura}` : null,
  ];
  return partes.filter(Boolean).join(' · ').slice(0, 200);
}

/** O maior valor de cor numa amostra pequena do vídeo; null se o navegador não deixar ler. */
function maiorPixelDo(el: HTMLVideoElement): number | null {
  if (!el.videoWidth) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 18;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(el, 0, 0, 32, 18);
    const dados = ctx.getImageData(0, 0, 32, 18).data;
    let maior = 0;
    for (let i = 0; i < dados.length; i += 4) maior = Math.max(maior, dados[i], dados[i + 1], dados[i + 2]);
    return maior;
  } catch {
    return null;
  }
}

/** Depois de quantas medidas seguidas "chega mas não decodifica" quem assiste pede a troca (~12 s de tela preta). */
const MEDIDAS_PARA_PEDIR_TROCA = 2;

function contarAoDiario(linha: string) {
  void api('/api/client-errors', {
    method: 'POST',
    body: { kind: 'transmissão', message: linha.slice(0, 200), onde: ondeRoda(navigator.userAgent, desktopBridge !== undefined) },
  }).catch(() => {});
}

/**
 * Vigia a transmissão de outra pessoa enquanto ela está na tela, e registra uma vez se a imagem não aparecer. Quando
 * ela chega e não decodifica, pede a quem transmite a troca para VP8 (`pedirTroca`, trocaDoCodec.ts), e depois conta
 * se a imagem voltou.
 */
export function useRegistroDaTelaPreta(
  publication: TrackPublication | undefined,
  ativo: boolean,
  quem: { identidade: string; nome: string | null } | null,
  pedirTroca?: (codec: string | null) => void,
) {
  const identidade = quem?.identidade ?? null;
  const deQuem = quem?.nome ?? null;
  useEffect(() => {
    const track = publication?.track;
    if (!ativo || !track) return;
    let registrado = false;
    let antes: (EstadoDoQueChega & { quando: number }) | null = null;
    let ponto: TelaPreta | null = null;
    let seguidas = 0;

    const medir = async () => {
      if (registrado && (!identidade || !jaPediu(identidade, Date.now()))) return;
      const el = track.attachedElements[0] as HTMLVideoElement | undefined;
      // escondida, a imagem pode estar parada de propósito (apertoDeQuemAssiste.ts, a página coberta)
      if (!el || document.hidden || !el.isConnected) {
        antes = null;
        seguidas = 0;
        return;
      }
      let bytes: number | null = null;
      let decodificados = 0;
      let codec: string | null = null;
      let decodificador: string | null = null;
      try {
        const relatorio = await track.getRTCStatsReport();
        relatorio?.forEach((e: Record<string, unknown>) => {
          if (e.type !== 'inbound-rtp' || e.kind !== 'video') return;
          bytes = Number(e.bytesReceived ?? 0);
          decodificados = Number(e.framesDecoded ?? 0);
          if (typeof e.decoderImplementation === 'string') decodificador = e.decoderImplementation.slice(0, 40);
          const c = typeof e.codecId === 'string' ? (relatorio.get(e.codecId) as Record<string, unknown> | undefined) : undefined;
          if (c && typeof c.mimeType === 'string') {
            const perfil = /profile-level-id=(\w+)/.exec(String(c.sdpFmtpLine ?? ''))?.[1];
            codec = c.mimeType.replace(/^video\//i, '').toUpperCase() + (perfil ? ` ${perfil}` : '');
          }
        });
      } catch {
        return;
      }
      const agora = { bytes, decodificados, larguraNoVideo: el.videoWidth, maiorPixel: maiorPixelDo(el), quando: performance.now() };
      // A imagem apareceu: se foi depois de um pedido de troca, o diário fica sabendo que o conserto funcionou.
      if (identidade && agora.decodificados > 0 && agora.larguraNoVideo > 0) {
        const atendido = pedidoAtendido(identidade, Date.now());
        if (atendido) {
          contarAoDiario(
            `tela voltou a aparecer ${atendido.segundos} s depois do pedido de VP8 · a de ${deQuem ?? '?'} · não abria ${atendido.codec ?? '?'} · agora ${codec ?? '?'}`,
          );
        }
      }
      if (registrado) return;
      const anterior = antes;
      antes = agora;
      if (!anterior) return;
      const novo = pontoDaTelaPreta(anterior, agora);
      seguidas = novo === null ? 0 : novo === ponto ? seguidas + 1 : 1;
      ponto = novo;
      if (!ponto) return;
      const s = (agora.quando - anterior.quando) / 1000;
      const kbps = agora.bytes !== null && anterior.bytes !== null && s > 0 ? Math.round(((agora.bytes - anterior.bytes) * 8) / s / 1000) : null;
      const dim = publication?.dimensions;
      const linha = () =>
        resumoDaTelaPreta(ponto as TelaPreta, (seguidas + 1) * (INTERVALO_MS / 1000), {
          deQuem,
          codec,
          decodificador,
          kbps,
          publicada: dim ? { largura: dim.width, altura: dim.height } : null,
        });
      // Chega e não abre: pede a troca já (sem esperar os 20 s do registro), e o diário leva a linha com o pedido.
      const podePedir = ponto === 'nao-decodifica' && pedirTroca && identidade && valeAPenaPedir(codec) && !jaPediu(identidade, Date.now());
      if (podePedir && seguidas >= MEDIDAS_PARA_PEDIR_TROCA) {
        registrado = true;
        anotarPedido(identidade, codec, Date.now());
        pedirTroca(codec);
        contarAoDiario(linha() + ' · pedi VP8');
        return;
      }
      if (seguidas < (ponto === 'toda-preta' ? TODA_PRETA_MEDIDAS : TELA_PRETA_MEDIDAS)) return;
      registrado = true;
      contarAoDiario(linha());
    };

    const timer = setInterval(() => void medir(), INTERVALO_MS);
    return () => clearInterval(timer);
  }, [publication, publication?.track, ativo, deQuem, identidade, pedirTroca]);
}
