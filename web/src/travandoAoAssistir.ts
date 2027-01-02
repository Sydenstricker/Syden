import { useEffect } from 'react';
import type { TrackPublication } from 'livekit-client';
import { api } from './api';
import { desktopBridge } from './desktop';
import { ondeRoda } from './ondeRoda';
import { apertadoParaAssistir } from './qualidadeQueRecebo';

/**
 * A TRANSMISSÃO QUE TRAVA PARA QUEM ASSISTE (01/01/2027, relato: o crono vê travar quando uns transmitem e liso quando
 * outro transmite). O diário sabia da imagem embaçada e da tela preta (oQueChega.ts), e de quem transmite; de quem vê
 * TRAVANDO, nada. Duas linhas, medidas no computador de quem assiste:
 *
 * - "assistindo": um retrato aos 60 s, uma vez por transmissão. É ele que deixa comparar a transmissão que vai bem com a
 *   que trava, para a mesma pessoa;
 * - "trava ao assistir": três medidas ruins em cinco (~20 s), com o PONTO em que os quadros se perdem. De novo só
 *   depois de 5 minutos, e no máximo três vezes por transmissão.
 * - "engasgos ao assistir": as paradas CURTAS, que as três em cinco deixam passar (o crono disse que travou, e o diário não
 *   tinha nada). Somadas a cada 5 minutos assistindo, e no fim; no máximo seis linhas por transmissão.
 *
 * Cada uma das duas primeiras vem com o "aparelho": a placa, o foco e a tela, numa linha à parte (o servidor corta em 200 caracteres).
 */
const INTERVALO_MS = 4000;
const JANELA = 5;
const RUINS_PARA_REGISTRAR = 3;
const RETRATO_MS = 60_000;
const ENTRE_REGISTROS_MS = 5 * 60_000;
const MAXIMO_DE_REGISTROS = 3;
const BALANCO_MS = 5 * 60_000;
const MAXIMO_DE_BALANCOS = 6;

/** Os contadores do navegador, desde o começo da transmissão (null: ele não dá a medida). */
export interface ContadoresDeQuemAssiste {
  quando: number;
  recebidos: number;
  abertos: number;
  /** quadros que o vídeo da página mostrou, já sem os descartados */
  mostrados: number | null;
  /** segundos parados, pela conta do navegador */
  parado: number | null;
  /** segundos gastos abrindo quadros */
  abrindo: number | null;
  pacotes: number;
  perdidos: number;
  /** segundos de espera somados, e quantos quadros eles cobrem */
  espera: number | null;
  esperados: number | null;
}

export interface MedidaDeQuemAssiste {
  segundos: number;
  chegam: number;
  abrem: number;
  aparecem: number | null;
  parado: number;
  msPorQuadro: number | null;
  perda: number;
  esperaMs: number | null;
}

/** O que aconteceu entre duas leituras; null se um contador voltou (a faixa foi trocada). */
export function entreLeituras(a: ContadoresDeQuemAssiste, b: ContadoresDeQuemAssiste): MedidaDeQuemAssiste | null {
  const segundos = (b.quando - a.quando) / 1000;
  const chegaram = b.recebidos - a.recebidos;
  const abriram = b.abertos - a.abertos;
  if (segundos <= 0 || chegaram < 0 || abriram < 0) return null;
  const dif = (x: number | null, y: number | null) => (x === null || y === null || y < x ? null : y - x);
  const mostrados = dif(a.mostrados, b.mostrados);
  const abrindo = dif(a.abrindo, b.abrindo);
  const espera = dif(a.espera, b.espera);
  const esperados = dif(a.esperados, b.esperados);
  const perdidos = Math.max(0, b.perdidos - a.perdidos);
  const pacotes = Math.max(0, b.pacotes - a.pacotes);
  return {
    segundos,
    chegam: chegaram / segundos,
    abrem: abriram / segundos,
    aparecem: mostrados === null ? null : mostrados / segundos,
    parado: dif(a.parado, b.parado) ?? 0,
    msPorQuadro: abrindo === null || abriram === 0 ? null : (abrindo * 1000) / abriram,
    perda: perdidos + pacotes > 0 ? perdidos / (perdidos + pacotes) : 0,
    esperaMs: espera === null || !esperados ? null : (espera * 1000) / esperados,
  };
}

/** Em que ponto os quadros se perdem. */
export type PontoDoTravamento = 'internet' | 'abrir' | 'mostrar' | 'trancos';

/**
 * A medida é de travamento? Abaixo de 10 quadros chegando por segundo não se julga: a captura só manda quadro quando a
 * tela muda, e uma tela parada pareceria travada.
 */
export function pontoDoTravamento(m: MedidaDeQuemAssiste): PontoDoTravamento | null {
  if (m.chegam < 10) return null;
  const parou = m.parado >= 0.4;
  const naoAbre = m.abrem < m.chegam * 0.85;
  const naoMostra = m.aparecem !== null && m.aparecem < m.abrem * 0.8;
  if (!parou && !naoAbre && !naoMostra) return null;
  if (m.perda >= 0.03) return 'internet';
  if (naoAbre) return 'abrir';
  if (naoMostra) return 'mostrar';
  return 'trancos';
}

/** O ponto mais comum entre as últimas medidas, se bastantes delas foram ruins. */
export function travandoNasUltimas(ultimas: readonly (PontoDoTravamento | null)[]): PontoDoTravamento | null {
  const ruins = ultimas.slice(-JANELA).filter((p): p is PontoDoTravamento => p !== null);
  if (ruins.length < RUINS_PARA_REGISTRAR) return null;
  const vezes = (p: PontoDoTravamento) => ruins.filter((r) => r === p).length;
  return ruins.reduce((maior, p) => (vezes(p) > vezes(maior) ? p : maior));
}

/** O que se somou desde o último balanço. */
export interface Balanco {
  segundos: number;
  /** medidas em que a imagem parou, ou perdeu quadros, por pouco que fosse */
  engasgos: number;
  parado: number;
  /** a medida mais parada */
  pior: MedidaDeQuemAssiste | null;
}

export const balancoVazio = (): Balanco => ({ segundos: 0, engasgos: 0, parado: 0, pior: null });

/** O navegador só conta como parada a pausa bem maior que a de costume (150 ms a mais ou o triplo): qualquer uma se vê. */
export function somarAoBalanco(b: Balanco, m: MedidaDeQuemAssiste): Balanco {
  if (m.chegam < 10) return b; // tela quase parada: não se julga
  const engasgou = m.parado > 0 || pontoDoTravamento(m) !== null;
  return {
    segundos: b.segundos + m.segundos,
    engasgos: b.engasgos + (engasgou ? 1 : 0),
    parado: b.parado + m.parado,
    pior: engasgou && (!b.pior || m.parado > b.pior.parado) ? m : b.pior,
  };
}

/** Um engasgo solto acontece com todo mundo; a linha é para três ou mais, ou um segundo parado ao todo. */
export function balancoMereceLinha(b: Balanco): boolean {
  return b.engasgos >= 3 || b.parado >= 1;
}

const FRASE: Record<PontoDoTravamento, string> = {
  internet: 'perde pacotes',
  abrir: 'chega e não abre',
  mostrar: 'abre e não aparece',
  trancos: 'chega aos trancos',
};

export interface DetalheDeQuemAssiste {
  deQuem: string | null;
  largura: number;
  altura: number;
  codec: string | null;
  naPlaca: boolean | null;
  decodificador: string | null;
}

/** A linha do diário (cabe nos 200 caracteres). Sem ponto, é o retrato de quem está assistindo. */
export function resumoDeQuemAssiste(ponto: PontoDoTravamento | null, m: MedidaDeQuemAssiste, d: DetalheDeQuemAssiste): string {
  const n = (v: number | null) => (v === null ? '?' : String(Math.round(v)));
  const onde = d.naPlaca === null ? null : d.naPlaca ? 'placa' : 'processador';
  return [
    ponto ? `trava ao assistir: ${FRASE[ponto]}` : 'assistindo',
    `a de ${(d.deQuem ?? '?').slice(0, 20)}`,
    `${d.largura}×${d.altura}`,
    `chegam ${n(m.chegam)}, abrem ${n(m.abrem)}, aparecem ${n(m.aparecem)} q/s`,
    `parou ${m.parado.toFixed(1).replace('.', ',')} de ${Math.round(m.segundos)} s`,
    `abre em ${n(m.msPorQuadro)} ms`,
    `espera ${n(m.esperaMs)} ms`,
    `perda ${n(m.perda * 100)}%`,
    [d.codec, onde].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 200);
}

/** A linha das paradas curtas: quantas, quanto tempo, e a pior delas. */
export function resumoDoBalanco(b: Balanco, d: DetalheDeQuemAssiste): string {
  const n = (v: number | null) => (v === null ? '?' : String(Math.round(v)));
  const p = b.pior;
  return [
    `engasgos ao assistir: ${b.engasgos} em ${Math.max(1, Math.round(b.segundos / 60))} min`,
    `a de ${(d.deQuem ?? '?').slice(0, 20)}`,
    `parou ${b.parado.toFixed(1).replace('.', ',')} s ao todo`,
    p ? `a pior: ${p.parado.toFixed(1).replace('.', ',')} s, ${n(p.chegam)}/${n(p.abrem)}/${n(p.aparecem)} q/s, abre em ${n(p.msPorQuadro)} ms, perda ${n(p.perda * 100)}%` : null,
    [d.codec, d.naPlaca === null ? null : d.naPlaca ? 'placa' : 'processador'].filter(Boolean).join(' '),
    document.hasFocus() ? 'com foco' : 'sem foco',
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 200);
}

/** O zoom da página, pela janela (100 = normal). O `devicePixelRatio` mistura o zoom com a escala do Windows. */
export function zoomDaPagina(largura: number, larguraDaPagina: number): number | null {
  return largura > 0 && larguraDaPagina > 0 ? Math.round((largura / larguraDaPagina) * 100) : null;
}

function contarAoDiario(linha: string) {
  void api('/api/client-errors', {
    method: 'POST',
    body: { kind: 'transmissão', message: linha.slice(0, 200), onde: ondeRoda(navigator.userAgent, desktopBridge !== undefined) },
  }).catch(() => {});
}

/** A placa, o foco e a tela de quem assiste: o que separa "este computador" de "aquela transmissão". */
async function contarOAparelho({ deQuem, decodificador }: DetalheDeQuemAssiste) {
  // O crono apareceu com "tela 340×192": um quarto de 1360×768. Com o zoom mexido, a medida da tela engana.
  const zoom = zoomDaPagina(window.outerWidth, window.innerWidth);
  const placa = await import('./sondaDoCodificador').then(({ nomeDaPlaca }) => nomeDaPlaca()).catch(() => null);
  contarAoDiario(
    [
      `aparelho de quem assiste ${deQuem ?? '?'}: ${placa ?? 'placa ?'}`,
      decodificador ? `abre com ${decodificador}` : null,
      `${navigator.hardwareConcurrency || '?'} núcleos`,
      `tela ${Math.round(screen.width * devicePixelRatio)}×${Math.round(screen.height * devicePixelRatio)}`,
      zoom !== null && (zoom < 85 || zoom > 115) ? `zoom ${zoom}%` : null,
      document.hasFocus() ? 'com foco' : 'sem foco',
      apertadoParaAssistir() ? 'na versão menor, por aperto' : null,
    ]
      .filter(Boolean)
      .join(' · '),
  );
}

const numero = (v: unknown) => (typeof v === 'number' ? v : null);

/** Vigia a transmissão de outra pessoa enquanto ela está na tela. */
export function useRegistroDoTravamento(publication: TrackPublication | undefined, ativo: boolean, deQuem: string | null) {
  const track = publication?.track;
  useEffect(() => {
    if (!ativo || !track) return;
    let leituras: ContadoresDeQuemAssiste[] = [];
    let pontos: (PontoDoTravamento | null)[] = [];
    let assistindoHa = 0;
    let retratoFeito = false;
    let registros = 0;
    let ultimoRegistro = -Infinity;
    let balanco = balancoVazio();
    let balancos = 0;
    let ultimoDetalhe: DetalheDeQuemAssiste | null = null;
    const fecharBalanco = () => {
      if (ultimoDetalhe && balancos < MAXIMO_DE_BALANCOS && balancoMereceLinha(balanco)) {
        balancos++;
        contarAoDiario(resumoDoBalanco(balanco, ultimoDetalhe));
      }
      balanco = balancoVazio();
    };
    const recomecar = () => {
      leituras = [];
      pontos = [];
    };

    const medir = async () => {
      if (retratoFeito && registros >= MAXIMO_DE_REGISTROS && balancos >= MAXIMO_DE_BALANCOS) return;
      const el = track.attachedElements[0] as HTMLVideoElement | undefined;
      // Escondida ou pausada, a imagem para de propósito: não é travamento.
      if (!el || document.hidden || !el.isConnected || el.paused) return recomecar();
      let agora: ContadoresDeQuemAssiste | null = null;
      const d: DetalheDeQuemAssiste = { deQuem, largura: 0, altura: 0, codec: null, naPlaca: null, decodificador: null };
      try {
        const relatorio = await track.getRTCStatsReport();
        const q = el.getVideoPlaybackQuality?.();
        relatorio?.forEach((e: Record<string, unknown>) => {
          if (e.type !== 'inbound-rtp' || e.kind !== 'video') return;
          agora = {
            quando: performance.now(),
            recebidos: Number(e.framesReceived ?? 0),
            abertos: Number(e.framesDecoded ?? 0),
            mostrados: q ? q.totalVideoFrames - q.droppedVideoFrames : null,
            parado: numero(e.totalFreezesDuration),
            abrindo: numero(e.totalDecodeTime),
            pacotes: Number(e.packetsReceived ?? 0),
            perdidos: Number(e.packetsLost ?? 0),
            espera: numero(e.jitterBufferDelay),
            esperados: numero(e.jitterBufferEmittedCount),
          };
          d.largura = Number(e.frameWidth ?? 0);
          d.altura = Number(e.frameHeight ?? 0);
          d.naPlaca = typeof e.powerEfficientDecoder === 'boolean' ? e.powerEfficientDecoder : null;
          d.decodificador = typeof e.decoderImplementation === 'string' ? e.decoderImplementation.slice(0, 40) : null;
          const c = typeof e.codecId === 'string' ? (relatorio.get(e.codecId) as Record<string, unknown> | undefined) : undefined;
          d.codec = c && typeof c.mimeType === 'string' ? c.mimeType.replace(/^video\//i, '').toUpperCase() : null;
        });
      } catch {
        return;
      }
      if (!agora) return;
      const anterior = leituras.at(-1);
      const desta = anterior ? entreLeituras(anterior, agora) : null;
      if (anterior && !desta) recomecar(); // a faixa foi trocada: os contadores voltaram
      leituras = [...leituras, agora].slice(-(JANELA + 1));
      if (!desta) return;
      ultimoDetalhe = d;
      balanco = somarAoBalanco(balanco, desta);
      if (balanco.segundos * 1000 >= BALANCO_MS) fecharBalanco();
      pontos = [...pontos, pontoDoTravamento(desta)].slice(-JANELA);
      if (desta.chegam > 0) assistindoHa += desta.segundos * 1000;
      const daJanela = entreLeituras(leituras[0], agora) ?? desta;

      const ponto = travandoNasUltimas(pontos);
      if (ponto && registros < MAXIMO_DE_REGISTROS && performance.now() - ultimoRegistro >= ENTRE_REGISTROS_MS) {
        registros++;
        ultimoRegistro = performance.now();
        contarAoDiario(resumoDeQuemAssiste(ponto, daJanela, d));
        void contarOAparelho(d);
      }
      // Tela quase parada não serve de retrato: espera ela mexer.
      if (!retratoFeito && assistindoHa >= RETRATO_MS && daJanela.chegam >= 10) {
        retratoFeito = true;
        contarAoDiario(resumoDeQuemAssiste(null, daJanela, d));
        if (registros === 0) void contarOAparelho(d);
      }
    };

    const timer = setInterval(() => void medir(), INTERVALO_MS);
    return () => {
      clearInterval(timer);
      fecharBalanco();
    };
  }, [track, ativo, deQuem]);
}
