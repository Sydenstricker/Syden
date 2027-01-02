import {
  ConnectionState,
  DisconnectReason,
  type LocalParticipant,
  LocalVideoTrack,
  type Participant,
  type RemoteParticipant,
  Room,
  RoomEvent,
  type ScreenShareCaptureOptions,
  AudioPresets,
  ScreenSharePresets,
  Track,
  type TrackPublication,
  type TrackPublishOptions,
  VideoPreset,
  VideoPresets,
  isE2EESupported,
} from 'livekit-client';
import { clipeCruLigado } from './clipeCru/gravador';
import { ChamadaCifrada, ChavesDaChamada } from './chaveDaChamada';
import { type EstadoDoReceptor, ReceptorDoCelular } from './cameraDoCelular';
import { t } from './i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { avisarChamada } from './VersaoNova';
import type { Socket } from 'socket.io-client';
import { ondeRoda } from './ondeRoda';
import { api } from './api';
import { getDirectory } from './directory';
import { type ScreenQuality, getSettings, updateSettings } from './settings';
import { playSoundboard, stopAllSounds } from './soundboard';
import { avisarReacao, DURACAO_DA_REACAO_MS, ehReacao, type Reacao } from './reacoes';
import { nomeDaTransmissao } from './streamName';
import { aoMudarEconomia, aplicarTetoEmTodas, definirAperto } from './qualidadeQueRecebo';
import { ESTADO_INICIAL, fracaoPerdida, proximoApertoDeQuemAssiste, type Pressao } from './apertoDeQuemAssiste';
import { applyAllVolumes, idsComVolumeAjustado, trocarSaidaDoReforco } from './voiceVolumes';
import { type Fonte, lembrarFalantes, quemOuvir, queroEstaFaixa } from './quemOuvir';
import {
  SCALE_STEPS,
  lembrancaValida,
  type LembrancaDaTransmissao,
  type AutoQuality,
  type Fluido,
  type Parada,
  type StreamStats,
  nextQuality,
  proximaParada,
  proximoAperto,
  resumoDoAperto,
  APERTO_INICIAL,
  type Aperto,
  proximoFluido,
  motivoDoAperto,
  type Leve,
  LEVE_INICIAL,
  proximoLeve,
  telaEmMovimento,
  MEDIDA_DO_LEVE_MS,
  reducaoNoLeve,
  FPS_DO_LEVE,
  KBPS_DO_LEVE,
} from './streamStats';
import { lembrarDoFluido } from './recomendarModo';
import { presetPersonalizado, tamanhoNativo } from './telaPersonalizada';
import { filaUltimaVale } from './fila';
import { desktopBridge, resumoDoUso } from './desktop';
import { aoMudarDestacadas, haJanelaDestacada } from './janelaDestacada';
import { escolherCodecDaTela } from './escolherCodec';
import { ehEfeitoVisual, type EfeitoVisualId } from './efeitosVisuais';
import type { DisparoVisual } from './CamadaDeEfeitos';
import { type VoiceEffectId } from './voiceEffects';
import { ProcessadorDoMicrofone, supressaoDisponivel } from './microfone';
import { correcaoHdrDisponivel, type FiltroHdr, filtroHdrValido, ProcessadorDoHdr } from './correcaoHdr';
import { ajusteDaImagemDisponivel, type EfeitoDoFundo, fundoDaCameraDisponivel, ProcessadorDoFundo } from './fundoDaCamera';
import { type AjusteDaCamera, ajusteAtivo } from './ajusteDaCamera';
import { type AppAudio, captureAppAudio } from './screenAudio';
import { definirSurdez, sounds } from './sounds';
import type { MinhaProtecao, Regras } from './protecao';
import { type Genero, generoDoPrograma } from './generoDoJogo';


export interface LocalMedia {
  muted: boolean;
  video: boolean;
  screen: boolean;
}

/**
 * A faixa do microfone ANTES do nosso processador (supressão, efeito de voz), ou null. Com processador, o `mediaStreamTrack`
 * do LiveKit é a saída dele, que fica muda no mudo junto com a entrada; a crua só existe no campo interno.
 */
function faixaCruaDoMicrofone(room: Room): MediaStreamTrack | null {
  const faixa = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
  if (!faixa) return null;
  const interna = (faixa as unknown as { _mediaStreamTrack?: MediaStreamTrack })._mediaStreamTrack;
  const crua = interna ?? (faixa.getProcessor() ? null : faixa.mediaStreamTrack);
  return crua && crua.readyState === 'live' ? crua : null;
}

function readLocalMedia(lp: LocalParticipant): LocalMedia {
  return { muted: !lp.isMicrophoneEnabled, video: lp.isCameraEnabled, screen: lp.isScreenShareEnabled };
}

// Qualidade do compartilhamento de tela escolhida nas configurações.
export const SCREEN_PRESETS: Record<Exclude<ScreenQuality, 'custom'>, VideoPreset> = {
  standard: ScreenSharePresets.h1080fps30, // até 5 Mbps
  smooth: new VideoPreset(1920, 1080, 8_000_000, 60), // jogos; até 8 Mbps
};

/**
 * Quando falta banda ou processador, o navegador precisa escolher o que sacrificar: nitidez ou fluidez.
 *
 * O PADRÃO ESCOLHIA NITIDEZ, e era a escolha errada para o que as pessoas fazem aqui. Com "balanced" e
 * "detail", um jogo apertado virava 804p a 7 QUADROS POR SEGUNDO — uma sequência de fotos nítidas, que
 * é a pior forma possível de assistir alguém jogar. O mesmo aperto com "maintain-framerate" dá 720p ou
 * 540p a 30 fps, que é fluido e continua perfeitamente legível.
 *
 * A nitidez acima de tudo morava no "Leve", que saiu (ver ScreenQuality, em settings.ts): ele era
 * anunciado para internet fraca e entregava fotos a quem jogava. Planilha e slide nítidos ficam para o
 * Padrão decidir sozinho pela imagem parada — a pendência "Texto borrado na transmissão" do CLAUDE.md.
 */
const SCREEN_HINTS: Record<Exclude<ScreenQuality, 'custom'>, { contentHint: 'motion' | 'detail'; degradation: RTCDegradationPreference }> = {
  standard: { contentHint: 'motion', degradation: 'maintain-framerate' },
  smooth: { contentHint: 'motion', degradation: 'maintain-framerate' },
};

/**
 * Camadas da transmissão de tela ("simulcast"): a mesma tela sai em dois ou três tamanhos ao mesmo tempo, e
 * o servidor entrega a cada pessoa só o tamanho que ela está de fato mostrando na tela — quem tem a
 * transmissão numa miniatura da fileira de baixo pede a pequena, quem está em tela cheia pede a grande.
 *
 * Sem isso existe uma camada só, a maior, e aí o adaptiveStream/dynacast não têm o que escolher: todo mundo
 * baixa e decodifica 1080p para ver um quadradinho de 200 pixels. As camadas que ninguém pede não são nem
 * codificadas, então elas não custam processador de graça para quem transmite.
 */
/**
 * As camadas extras que cada qualidade publica, além da principal.
 *
 * CADA CAMADA É UMA CODIFICAÇÃO A MAIS NA MÁQUINA DE QUEM TRANSMITE, e é aí que está o preço. O
 * servidor não recodifica nada (é o que o mantém barato): se quem assiste vai poder escolher entre
 * três tamanhos, quem transmite tem de mandar os três. Em software, três codificações de 1080p60 é
 * mais do que muita máquina aguenta — e o sintoma aparece do lado errado, na tela de quem assiste,
 * enquanto o jogo continua liso para quem joga.
 *
 * NO MODO FLUIDO HÁ UMA CAMADA SÓ, A PEQUENA. Ele já não teve nenhuma: quem escolhe "para jogos, 60
 * quadros" está dizendo que a máquina é o gargalo, e cobrar dela mais duas codificações de 1080p para
 * dar opção aos outros seria cobrar do lado errado. Mas sem camada nenhuma quem assistia com menos de
 * 8 Mbps engasgava, e o servidor não tinha nada menor para mandar (auditoria de 11/10/2026). A de 360p
 * custa pouco — um nono dos pixels, a metade dos quadros — e devolve a quem assiste uma saída.
 *
 * No Padrão as camadas ficam: elas são o que permite a alguém no celular pagar menos internet sem
 * estragar a transmissão de quem está no computador, e a conta cabe.
 *
 * A CAMADA DE 360p DO PADRÃO TEM 800 kbps, E NÃO 400. Ela não é só miniatura: num notebook 1366×768 é
 * ela que chega no quadro grande. Medido (05/10/2026) com imagem em movimento: a 400 kbps — e também a
 * 600 —, o "manter os quadros" do Padrão encolhia a camada até 142×80 e 213×120, com o Chrome dando
 * todo o teto e apontando falta de banda; a 800 ela segura os 640×360 sem limitação nenhuma.
 *
 * E ELA SAI A 30 QUADROS, NÃO 15 (11/10/2026). Por ser a que chega no quadro pequeno e no notebook, a
 * 15 ela fazia o jogo parecer travado justamente para quem tem menos tela — e não havia aviso nenhum,
 * porque do lado de quem transmite estava tudo certo. Codificar 360p é barato; a conta continua cabendo.
 *
 * DUAS VERSÕES, 1080p E 540p, NOS DOIS MODOS (12/11/2026, pergunta dele: "ter tantas opções cobra de quem está
 * transmitindo"). Eram três no Padrão (1080p a 5 Mbps, 720p a 2 e 360p a 0,8: 7,8 Mbps de envio e 55% a mais de pixels
 * para codificar) e o degrau de baixo era fundo: quem não recebia a de 720p caía na de 360p, que com jogo em movimento o
 * codificador encolhia até 427×240 (o diário de 11/11). Agora a de baixo é 960×540, que é também o tamanho do celular em
 * pé (o LiveKit pede pela largura do quadro × a densidade, que ele limita a 2: ~780 px), e só o celular deitado em tela
 * cheia e o computador pedem a de 1080p. Conta nova: 6,8 Mbps e 25% a mais de pixels. Quem tem menos de ~1,8 Mbps para
 * baixar fica pior que antes (a imagem trava em vez de borrar): foi a troca escolhida.
 *
 * O TETO DE 1,8 Mbps FOI MEDIDO (12/11/2026, `e2e/versoes-da-tela.mjs`), numa cena em que a de 360p a 800 kbps se
 * segura: a de 540p se segura com 1,8 (a mesma taxa por pixel) e a 1,5 desaba. No Fluido ela continua a 30 quadros.
 */
const CAMADA_MENOR = new VideoPreset(960, 540, 1_800_000, 30);
const SCREEN_LAYERS: Record<Exclude<ScreenQuality, 'custom'>, VideoPreset[]> = {
  standard: [CAMADA_MENOR],
  smooth: [CAMADA_MENOR],
};

/**
 * O que cada modo publica. Padrão e Fluido são as tabelas acima; o Personalizado (telaPersonalizada.ts, 16/11/2026) sai da
 * escolha de quem transmite, e a Nativa, do tamanho de verdade desta tela.
 */
function configDaTela(modo: ScreenQuality): { preset: VideoPreset; hints: { contentHint: 'motion' | 'detail'; degradation: RTCDegradationPreference }; camadas: VideoPreset[] } {
  if (modo !== 'custom') return { preset: SCREEN_PRESETS[modo], hints: SCREEN_HINTS[modo], camadas: SCREEN_LAYERS[modo] };
  const s = getSettings();
  const nativo = tamanhoNativo(window.screen.width, window.screen.height, window.devicePixelRatio);
  const p = presetPersonalizado(s.resolucaoDaTela, s.quadrosDaTela, nativo);
  return {
    preset: new VideoPreset(p.largura, p.altura, p.taxa, p.quadros),
    hints: { contentHint: p.conteudo, degradation: p.degradacao },
    camadas: p.menor ? [new VideoPreset(p.menor.largura, p.menor.altura, p.menor.taxa, p.menor.quadros)] : [],
  };
}

// De quanto em quanto tempo a otimização dinâmica confere como a transmissão está indo.
const SCREEN_CHECK_MS = 4000;
/** O que a última transmissão aprendeu, para a seguinte (uma reconexão) começar dali: ver lembrancaValida. */
let lembrancaDaTransmissao: LembrancaDaTransmissao | null = null;

const SOUNDBOARD_TOPIC = 'soundboard';
/** Avisos do karaokê: começar e parar a música, para todos ao mesmo tempo. */
const KARAOKE_TOPIC = 'karaoke';
// Confete, fogos e corações. Vão pelo mesmo caminho do soundboard: aviso pequeno, cada um desenha o seu.
const EFEITO_TOPIC = 'efeito-visual';
/** As reações (web/src/reacoes.ts): o balãozinho em cima do quadro de quem reagiu. */
const REACAO_TOPIC = 'reacao';
const SEND_COOLDOWN_MS = 1500;
const RECEIVE_COOLDOWN_MS = 1000;
const SOUND_BADGE_MS = 2500;

function isCancelledPicker(error: unknown) {
  return (
    error instanceof DOMException &&
    (error.name === 'NotAllowedError' || error.name === 'AbortError') &&
    !recusaDoSistema(error)
  );
}

/**
 * O Chrome usa o mesmo NotAllowedError para "a pessoa fechou o seletor" e para "o SISTEMA não deixou"
 * (no Mac, sem a permissão de Gravação de tela). Só a mensagem separa os dois — e o segundo não pode
 * passar calado como se fosse desistência.
 */
function recusaDoSistema(error: unknown) {
  return error instanceof DOMException && /by system/i.test(error.message);
}

/** Navegador e sistema em poucas palavras ("Edg/141 · Windows"), para caber no diário. */
function onde() {
  const ua = navigator.userAgent;
  // Em ordem: o Edge e o Opera também dizem "Chrome/", e o Chrome também diz "Safari/".
  const navegador =
    ['Edg', 'OPR', 'Firefox', 'Chrome', 'Version']
      .map((nome) => ua.match(new RegExp(`${nome}/\\d+`))?.[0])
      .find(Boolean)
      ?.replace('Version', 'Safari')
      // o Brave se diz Chrome (ver ondeRoda.ts)
      .replace(/^Chrome/, 'brave' in navigator ? 'Brave' : 'Chrome') ?? '?';
  const sistema = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS/.test(ua)
          ? 'Mac'
          : /Linux/.test(ua)
            ? 'Linux'
            : '?';
  return `${navegador} · ${sistema}`;
}

/**
 * Por que a transmissão não começou, dito de um jeito que dá para agir. Antes era sempre "não foi
 * possível compartilhar a tela neste navegador", e o motivo de verdade ficava só no console.
 */
function erroDaTransmissao(error: unknown) {
  const nome = error instanceof Error ? error.name : '';
  // O iPhone e o iPad (que se diz Mac, mas tem toque) não transmitem a tela pelo navegador, mesmo quando a função existe:
  // ela recusa com um nome que não diz nada (InvalidStateError, 23/11/2026). Aí o aviso certo é o do celular.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (typeof navigator.mediaDevices?.getDisplayMedia !== 'function' || ios) {
    return 'Este navegador não compartilha tela (no celular, nenhum deixa). Transmita pelo computador.';
  }
  if (recusaDoSistema(error)) {
    return 'O sistema bloqueou a captura de tela. No Mac: Ajustes do Sistema → Privacidade e Segurança → Gravação de tela, marque o navegador e abra-o de novo.';
  }
  switch (nome) {
    case 'NotReadableError':
      return 'O computador não deixou capturar essa tela. Tente escolher uma janela em vez da tela inteira, ou feche outro programa que esteja gravando a tela.';
    case 'NotSupportedError':
      return 'Este navegador não compartilha tela. Use o Chrome, o Edge ou o app do Syden.';
    case 'NotFoundError':
      return 'Não há tela disponível para compartilhar. Tente de novo e escolha outra tela ou janela.';
    default:
      return `Não foi possível compartilhar a tela neste navegador${nome ? ` (${nome})` : ''}. Tente de novo; se continuar, use o Chrome, o Edge ou o app do Syden.`;
  }
}

import { criarVigiaDePicote } from './vigiaDePicote';
import { definirPing, pingDoRelatorio } from './ping';
import { ofereceH264DaPlaca, preferirH264DaPlaca } from './perfilDoH264';
import {
  codecDaProximaTela,
  guardarResultadoDaSonda,
  desmarcarSonda,
  lembrarPlacaSemQuadros,
  lembrarSoVp8,
  motivoDoVp8,
  placaPassouNaSonda,
  placaProvada,
  pedidoEParaMim,
  pedidoValido,
  sondaPendente,
  TOPICO_DA_TROCA,
} from './trocaDoCodec';

// O H.264 baseline sai pelo processador; com main ou high, a placa codifica (ver perfilDoH264.ts).
preferirH264DaPlaca();

/**
 * Conta ao servidor um problema que só acontece no computador da pessoa (microfone bloqueado, voz barrada
 * pela rede). Vira uma linha no diário da aba de saúde, e é assim que o administrador descobre o que houve
 * sem precisar perguntar. Falhar aqui não pode atrapalhar nada, então o erro é engolido.
 */
function reportProblem(
  kind: 'microfone' | 'câmera' | 'conexão' | 'efeito de voz' | 'supressão de ruído' | 'transmissão',
  message: string,
) {
  const onde = ondeRoda(navigator.userAgent, desktopBridge !== undefined);
  void api('/api/client-errors', { method: 'POST', body: { kind, message, onde } }).catch(() => {});
}

/**
 * A SONDA DO H.264 (sondaDoCodificador.ts), carregada só aqui: ~4 s depois, com a placa já livre, mede o que funciona NESTE
 * computador e conta ao diário. Uma vez por semana por aparelho (sondaPendente). Se falhar, o diário diz por quê.
 * Só mede com a aba à vista: escondida no meio, a medida é jogada fora e recomeça quando ela voltar (no máximo 3 vezes).
 */
function sondarSeFaltar() {
  if (!sondaPendente(Date.now())) return;
  setTimeout(() => {
    void import('./sondaDoCodificador')
      .then(async ({ abaAVista, linhasDaSonda, nomeDaPlaca, sondarCodificador }) => {
        const placa = nomeDaPlaca();
        for (let tentativa = 0; tentativa < 3; tentativa++) {
          await abaAVista();
          const resultados = await sondarCodificador();
          if (!resultados) continue;
          for (const linha of linhasDaSonda(placa, resultados)) reportProblem('transmissão', linha);
          guardarResultadoDaSonda(placaPassouNaSonda(resultados), Date.now());
          return;
        }
        desmarcarSonda();
      })
      .catch((erro: unknown) => {
        reportProblem('transmissão', `sonda do H.264 falhou: ${erro instanceof Error ? erro.message : String(erro)}`.slice(0, 200));
      });
  }, 4000);
}

/** A tela saiu em VP8: o diário diz por quê e qual é a placa, uma vez por motivo enquanto a página está aberta. */
const motivosContados = new Set<string>();
function contarMotivoDoVp8(motivo: string | null) {
  if (!motivo || motivosContados.has(motivo)) return;
  motivosContados.add(motivo);
  void import('./sondaDoCodificador')
    .then(({ nomeDaPlaca }) => reportProblem('transmissão', `a tela saiu em VP8: ${motivo} · ${nomeDaPlaca() ?? 'placa ?'}`.slice(0, 200)))
    .catch(() => {});
}

/**
 * O navegador diz por que o microfone (ou a câmera) não abriu, e cada motivo tem uma saída diferente.
 * Sem isso, todo problema virava "libere a permissão", o que não ajuda quem tem o aparelho ocupado por
 * outro programa, por exemplo.
 */
function deviceErrorMessage(error: unknown, device: 'microfone' | 'câmera') {
  const name = error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return `Sem acesso ao ${device}: o navegador bloqueou. Clique no cadeado na barra de endereço, permita o ${device} e tente de novo.`;
    case 'NotFoundError':
    case 'OverconstrainedError':
      return `Nenhum ${device} encontrado. Ligue o aparelho e confira se ele aparece em Configurações → Voz e vídeo.`;
    case 'NotReadableError':
    case 'AbortError':
      return `O ${device} está ocupado por outro programa (jogo, Discord, OBS). Feche o outro programa ou escolha outro aparelho em Configurações → Voz e vídeo.`;
    default:
      return `Não foi possível usar o ${device}. Tente escolher outro aparelho em Configurações → Voz e vídeo.`;
  }
}

/**
 * O microfone foi BLOQUEADO — e por quem. São duas portas diferentes, com duas saídas diferentes:
 * o navegador (o site não tem permissão) ou o Windows (o navegador inteiro não tem). O Chrome diz qual
 * na mensagem do erro: "Permission denied by system" é o Windows. null quando o erro é outro.
 */
export function motivoDoBloqueio(error: unknown): 'navegador' | 'sistema' | null {
  const name = error instanceof DOMException ? error.name : '';
  if (name !== 'NotAllowedError' && name !== 'SecurityError') return null;
  return /system/i.test(error instanceof Error ? error.message : '') ? 'sistema' : 'navegador';
}

export type Voice = ReturnType<typeof useVoice>;

/**
 * Mantém uma única conexão com o LiveKit que sobrevive à navegação entre canais (como no Discord),
 * e espelha o estado local (mudo, câmera, tela) no servidor para a barra lateral de todos.
 */
/**
 * O SOM DA TELA NÃO É VOZ (16/11/2026, relato: a turma assistindo à gravação do Mundial de LoL, "o áudio parecia
 * walkie-talkie"). No navegador, o som da aba ou da tela era publicado com os padrões da sala, que são os do MICROFONE: DTX
 * ligado (o Opus para de mandar quando acha que é silêncio, e a narração com torcida liga e desliga) e 48 kbps mono. O som
 * do app (startAppAudio) já ia assim; agora os dois vão igual.
 */
const SOM_DA_TELA = { audioPreset: AudioPresets.musicHighQualityStereo, dtx: false, red: false, forceStereo: true } as const;

export function useVoice(socket: Socket | null) {
  // A chamada de ponta a ponta (chaveDaChamada.ts): o provedor de chaves é da sala inteira do LiveKit, e só existe
  // onde o navegador sabe cifrar quadro a quadro. Ligar ou não, em cada entrada, é o servidor que diz (o "e2ee" do
  // voice-token), para os dois lados de uma sala concordarem.
  const [chaves] = useState(() => (isE2EESupported() ? new ChavesDaChamada() : null));
  const chamadaRef = useRef<ChamadaCifrada | null>(null);
  const [codigoDeSeguranca, setCodigoDeSeguranca] = useState<string | null>(null);
  const [room] = useState(() => {
    const settings = getSettings();
    // NO APP, o caminho da cifra que sabe pedir quadro-chave (RTCRtpScriptTransform; o desvio está em vite.config.ts):
    // o gravador de clipes pede um quando o último passa de 20 s, e o clipe abre perto dos 30 s. No navegador o LiveKit
    // segue no createEncodedStreams, e o clipe depende dos quadros-chave que chegam sozinhos.
    (globalThis as { __sydenScriptTransform?: boolean }).__sydenScriptTransform = desktopBridge !== undefined && clipeCruLigado();
    return new Room({
      // Com o clipe sem recodificar (clipeCru/gravador.ts, LIGADO de fábrica desde 16/11/2026), o worker leva o gancho que
      // copia os quadros decifrados; com ele desligado ('syden.clipeCru' = 'nao'), é o do LiveKit puro, como sempre foi.
      encryption: chaves
        ? {
            keyProvider: chaves,
            worker: clipeCruLigado()
              ? new Worker(new URL('./clipeCru/trabalhadorDaCifra.ts', import.meta.url), { type: 'module' })
              : new Worker(new URL('livekit-client/e2ee-worker', import.meta.url), { type: 'module' }),
          }
        : undefined,
      // Só baixa a resolução que o elemento de vídeo realmente mostra, contando pixel de CSS (o padrão do
      // LiveKit até a escala 2).
      //
      // CONTAR OS PIXELS REAIS FOI TENTADO E DESFEITO (05/10/2026). Num Windows a 150%, o quadro na
      // janela passava a receber 720p em vez de 360p — mas a TELA CHEIA passou a pedir a camada de
      // 1080p, que antes ficava parada, e o relato no mesmo dia foi "a tela cheia piorou". O motivo
      // provável: quem transmite, sem máquina ou internet para a camada a mais, aciona a otimização
      // dinâmica (abaixo), que encolhe TODAS as camadas juntas. O quadro pequeno ficou coberto pela
      // camada de 360p a 800 kbps (SCREEN_LAYERS), que não encolhe mais.
      adaptiveStream: true,
      dynacast: true, // pausa camadas de vídeo que ninguém está assistindo
      audioCaptureDefaults: {
        echoCancellation: settings.echoCancellation,
        // A SUPRESSÃO DO NAVEGADOR FICA SEMPRE DESLIGADA. Quem limpa o ruído é o modelo do Syden
        // (microfone.ts), e só ele — nem por baixo, nem de reserva. Decisão do Sydenstricker,
        // 05/10/2026: "apenas o novo, sem fallback". O "Supressão de ruído" de Configurações liga e
        // desliga o modelo, não isto.
        noiseSuppression: false,
        autoGainControl: true,
        deviceId: settings.audioInput || undefined,
      },
      videoCaptureDefaults: { resolution: VideoPresets.h720.resolution, deviceId: settings.videoInput || undefined },
      audioOutput: settings.audioOutput ? { deviceId: settings.audioOutput } : undefined,
      publishDefaults: {
        screenShareEncoding: ScreenSharePresets.h1080fps30.encoding,
        screenShareSimulcastLayers: configDaTela(settings.screenQuality).camadas,
        dtx: true,
        red: true,
      },
    });
  });
  const [channelId, setChannelId] = useState<number | null>(null);
  // A versão nova só recarrega a aba sozinha fora de chamada (ver VersaoNova.tsx).
  useEffect(() => avisarChamada(channelId !== null), [channelId]);
  const [connecting, setConnecting] = useState(false);
  // O que está sendo transmitido agora, em palavras ("League of Legends"), para os outros verem.
  const nomeDaTelaRef = useRef<string | null>(null);
  /** O codec com que a tela no ar foi publicada: a troca para VP8 a pedido de quem assiste (trocaDoCodec.ts) o confere. */
  const codecDaTelaRef = useRef<string | null>(null);
  // O GÊNERO do jogo transmitido (18/10/2026): o que vai para os outros, no lugar do nome do programa.
  const generoDaTelaRef = useRef<Genero | null>(null);
  /** O filtro de HDR está mesmo corrigindo a tela que sai agora? Quem assiste vê o selo (correcaoHdr.ts). */
  const hdrDaTelaRef = useRef(false);
  // A sala cuja chamada outro aparelho ou aba assumiu (voice:substituida): nela não se reanuncia sozinho.
  const substituidaRef = useRef<number | null>(null);
  const [media, setMedia] = useState<LocalMedia>({ muted: false, video: false, screen: false });
  // A transmissão está levando as vozes da chamada junto? Quando sim, a tela avisa quem transmite.
  const [ecoNaTransmissao, setEcoNaTransmissao] = useState(false);
  // O que foi escolhido da última vez (tela, janela, aba). Serve para o aviso de "saiu sem som"
  // poder abrir o seletor de novo na mesma opção, em vez de mandar a pessoa procurar o menu.
  const [telaCompartilhada, setTelaCompartilhada] = useState<'monitor' | 'window' | 'browser' | null>(null);
  // O último efeito visual pedido na sala, por quem quer que seja. A tela desenha e ele fica: a
  // chave é o que faz o MESMO efeito, clicado duas vezes seguidas, valer as duas.
  const [disparoVisual, setDisparoVisual] = useState<DisparoVisual | null>(null);
  const [deafened, setDeafened] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // O modificador de voz vale SÓ NA CHAMADA EM QUE FOI ESCOLHIDO. Antes ele ficava guardado, e a
  // pessoa entrava na sala seguinte com a voz de esquilo de ontem sem lembrar que tinha ligado — e
  // sem entender por que estava saindo assim. Ao entrar, é sempre a voz da pessoa.
  const [voiceEffect, setVoiceEffectState] = useState<VoiceEffectId>('none');
  // Dá para silenciar antes de entrar numa sala: a escolha fica guardada e vale ao entrar na próxima.
  const [wantMuted, setWantMuted] = useState(() => getSettings().startMuted);
  const [wantDeafened, setWantDeafened] = useState(() => getSettings().startDeafened);
  // "Você está silenciado!": true por alguns segundos quando a pessoa fala com o microfone mudo.
  const [mutedWarning, setMutedWarning] = useState(false);
  /**
   * MICROFONE BLOQUEADO, e foi isto que deixou um amigo falando para o nada uma noite inteira (03/10/2026,
   * diário de saúde: "Sem acesso ao microfone: o navegador bloqueou"). Três coisas faltavam: os outros o
   * viam com o microfone LIGADO, o aviso para ele era uma faixa que sumia com qualquer clique, e mesmo
   * liberando a permissão nada acontecia sem recarregar. Este estado alimenta o aviso fixo do palco.
   */
  const [microfoneBloqueado, setMicrofoneBloqueado] = useState<'navegador' | 'sistema' | null>(null);

  /**
   * O microfone não abriu. Bloqueio vira o aviso fixo do palco; outro erro, a faixa de sempre. Nos dois
   * casos OS OUTROS PASSAM A VER o microfone desligado — antes, quem falhava continuava aparecendo
   * ligado, e a sala inteira achava que o problema era de som, não dele.
   */
  const microfoneFalhou = (erro: unknown, mensagem: string) => {
    const bloqueio = motivoDoBloqueio(erro);
    if (bloqueio) setMicrofoneBloqueado(bloqueio);
    else setError(mensagem);
    const estado = readLocalMedia(room.localParticipant);
    setMedia(estado);
    socketRef.current?.emit('voice:update', { ...estado, deafened: deafenedRef.current });
  };

  // Refs para os handlers de eventos lerem o valor atual sem precisar se reinscrever.
  const channelRef = useRef<number | null>(null);
  /** A comunidade da sala em que estamos (vem na resposta do voice:join): é a lista dela que tem de nos ter. */
  const comunidadeRef = useRef<number | null>(null);
  // O efeito que escuta o LiveKit é montado uma vez só; esta ref deixa ele chamar a versão atual.
  const stopAppAudioRef = useRef<() => void>(() => {});
  const deafenedRef = useRef(false);
  /**
   * O MICROFONE TRAVADO PELA MODERAÇÃO (21/10/2026, como o "silenciar no servidor" do Discord). Quem trava é o servidor,
   * na permissão do LiveKit; aqui o app só deixa de TENTAR abrir o microfone, porque a tentativa seria recusada e
   * pareceria defeito, e o palco diz o motivo. Vem do voice-token ao entrar e da lista da sala (voice:state) depois.
   */
  const [microfoneTravado, setMicrofoneTravado] = useState(false);
  /** Trava o microfone: a moderação OU a partida (o app não tenta abrir nenhum dos dois). */
  const travadoRef = useRef(false);
  /**
   * O MICROFONE QUE A PARTIDA DESLIGA (o Lobisomem, 20/11/2026): 'noite' (volta no amanhecer) ou 'fora' (quem saiu do jogo,
   * até o fim). A trava de verdade é a permissão do LiveKit (server/src/silencio-do-jogo.ts); aqui o app desliga o próprio
   * microfone na hora, para a faixa não ficar aberta à toa, e o religa quando a partida solta, SE ele estava ligado antes.
   */
  const [silencioDoJogo, setSilencioDoJogo] = useState<'noite' | 'fora' | null>(null);
  const silencioRef = useRef<'noite' | 'fora' | null>(null);
  /** O microfone estava ligado quando a partida o desligou (ou a pessoa entrou querendo falar): volta quando ela soltar. */
  const voltarMicrofoneRef = useRef(false);
  const definirTravado = useCallback(
    (travado: boolean, jogo: 'noite' | 'fora' | null = null) => {
      const antes = silencioRef.current;
      silencioRef.current = jogo;
      travadoRef.current = travado || jogo !== null;
      setMicrofoneTravado(travado);
      setSilencioDoJogo(jogo);
      const lp = room.localParticipant;
      if (!antes && jogo) {
        if (lp.isMicrophoneEnabled) {
          voltarMicrofoneRef.current = true;
          void lp.setMicrophoneEnabled(false).catch(() => {});
        }
      } else if (antes && !jogo) {
        // só dentro da chamada (sair dela também passa por aqui), sem a moderação e sem estar ensurdecido
        if (voltarMicrofoneRef.current && !travado && channelRef.current !== null && !deafenedRef.current) {
          void lp.setMicrophoneEnabled(true).catch(() => {});
        }
        voltarMicrofoneRef.current = false;
      }
    },
    [room],
  );
  /**
   * Se o microfone já estava desligado ANTES de ensurdecer. Tirar o ensurdecer devolve o microfone a esse estado, como
   * no Discord: quem estava mudo e ensurdeceu continua mudo ao voltar a ouvir. Antes, voltar a ouvir LIGAVA o microfone
   * de quem tinha se mutado de propósito (auditoria do áudio, 17/10/2026). null: não se sabe (ensurdecido de outra visita).
   */
  const mudoAntesDeEnsurdecerRef = useRef<boolean | null>(null);
  const socketRef = useRef(socket);
  socketRef.current = socket;

  useEffect(() => {
    const lp = room.localParticipant;
    const sync = () => {
      const next = readLocalMedia(lp);
      // A transmissão pode acabar por fora (barra do Windows, botão do navegador): o som vai junto.
      if (!next.screen) {
        stopAppAudioRef.current();
        nomeDaTelaRef.current = null;
        generoDaTelaRef.current = null;
        hdrDaTelaRef.current = false;
        setEcoNaTransmissao(false);
      }
      setMedia(next);
      if (channelRef.current !== null) {
        socketRef.current?.emit('voice:update', {
          ...next,
          screenName: next.screen ? nomeDaTelaRef.current : null,
          screenGenero: next.screen ? generoDaTelaRef.current : null,
          screenHdr: next.screen ? hdrDaTelaRef.current : false,
        });
      }
    };
    const syncIfLocal = (_: TrackPublication, participant: Participant) => {
      if (participant === lp) sync();
    };
    const onDisconnected = (motivo?: DisconnectReason) => {
      // TIRADA DA CHAMADA PRIVADA pelo servidor (bloqueio, a regra dos menores): a tela diz que acabou, sem dizer o
      // porquê (como toda recusa dessas). Sem a frase, a chamada só sumia, e parecia defeito (revisão de 02/11/2026).
      if (motivo === DisconnectReason.PARTICIPANT_REMOVED && comunidadeRef.current === null && channelRef.current !== null) {
        setError(t('A chamada terminou.'));
      }
      chamadaRef.current?.encerrar(); // as chaves desta chamada morrem com ela
      chamadaRef.current = null;
      setCodigoDeSeguranca(null);
      stopAllSounds(); // som de soundboard é da sala: não acompanha quem saiu
      if (channelRef.current !== null) socketRef.current?.emit('voice:leave');
      channelRef.current = null;
      deafenedRef.current = false;
      definirSurdez(false);
      definirTravado(false);
      setAssistindo(new Set()); // transmissão aberta é coisa daquela sala
      setChannelId(null);
      setDeafened(false);
      setMedia(readLocalMedia(lp));
    };

    room
      .on(RoomEvent.LocalTrackPublished, sync)
      .on(RoomEvent.LocalTrackUnpublished, sync)
      .on(RoomEvent.TrackMuted, syncIfLocal)
      .on(RoomEvent.TrackUnmuted, syncIfLocal)
      .on(RoomEvent.Disconnected, onDisconnected);
    return () => {
      room
        .off(RoomEvent.LocalTrackPublished, sync)
        .off(RoomEvent.LocalTrackUnpublished, sync)
        .off(RoomEvent.TrackMuted, syncIfLocal)
        .off(RoomEvent.TrackUnmuted, syncIfLocal)
        .off(RoomEvent.Disconnected, onDisconnected);
    };
  }, [room]);

  // Volume que você escolheu para cada pessoa, e o teto de qualidade (a economia de dados do aparelho),
  // valem de novo sempre que alguém chega, volta a falar ou começa a transmitir.
  useEffect(() => {
    const restore = () => {
      applyAllVolumes(room);
      aplicarTetoEmTodas(room);
    };
    room
      .on(RoomEvent.ParticipantConnected, restore)
      .on(RoomEvent.TrackSubscribed, restore)
      .on(RoomEvent.Connected, restore);
    const pararDeOuvirEconomia = aoMudarEconomia(() => aplicarTetoEmTodas(room));
    return () => {
      pararDeOuvirEconomia();
      room
        .off(RoomEvent.ParticipantConnected, restore)
        .off(RoomEvent.TrackSubscribed, restore)
        .off(RoomEvent.Connected, restore);
    };
  }, [room]);

  // QUEM ASSISTE SEM FOCO COM O COMPUTADOR APERTADO (o jogo no outro monitor): a imagem dos outros desce à versão menor,
  // e volta com o foco ou com folga. A regra e os porquês em apertoDeQuemAssiste.ts.
  useEffect(() => {
    let estado = ESTADO_INICIAL;
    let pressao: Pressao | null = null;
    let contadoresAntes: { decodificados: number; perdidos: number } | null = null;
    let registrado = false;
    let vivo = true;

    // A pressão do processador (Chrome e Edge). Sem a API, ou recusada, fica só a perda de quadros.
    type Observador = { observe(fonte: 'cpu', opcoes?: { sampleInterval?: number }): Promise<void>; disconnect(): void };
    const Construtor = (window as unknown as { PressureObserver?: new (cb: (registros: { state: Pressao }[]) => void) => Observador }).PressureObserver;
    let observador: Observador | null = null;
    if (Construtor) {
      try {
        observador = new Construtor((registros) => {
          pressao = registros.at(-1)?.state ?? pressao;
        });
        observador.observe('cpu', { sampleInterval: 1000 }).catch(() => {
          observador = null;
        });
      } catch {
        observador = null;
      }
    }

    const medir = async () => {
      // Os contadores de todos os vídeos que chegam (tela e câmeras), somados.
      let decodificados = 0;
      let perdidos = 0;
      let algum = false;
      for (const pessoa of room.remoteParticipants.values()) {
        for (const publicacao of pessoa.videoTrackPublications.values()) {
          const faixa = publicacao.track;
          if (!faixa || !publicacao.isSubscribed) continue;
          try {
            (await faixa.getRTCStatsReport())?.forEach((e: Record<string, unknown>) => {
              if (e.type !== 'inbound-rtp' || e.kind !== 'video') return;
              algum = true;
              decodificados += Number(e.framesDecoded ?? 0);
              perdidos += Number(e.framesDropped ?? 0);
            });
          } catch {
            // uma faixa que não responde não decide nada
          }
        }
      }
      if (!vivo) return;
      const agora = algum ? { decodificados, perdidos } : null;
      const perda = agora ? fracaoPerdida(contadoresAntes, agora) : null;
      contadoresAntes = agora;
      const comFoco = !document.hidden && document.hasFocus();
      const antes = estado.apertado;
      estado = proximoApertoDeQuemAssiste(estado, { comFoco, pressao, perdaDeQuadros: perda, agora: performance.now() });
      // para o e2e (assistir-apertado.mjs): o que a regra leu, só no site de desenvolvimento
      if (import.meta.env.DEV) (window as unknown as { apertoDeQuemAssiste?: unknown }).apertoDeQuemAssiste = { pressao, perda, comFoco, ...estado };
      if (estado.apertado === antes) return;
      definirAperto(estado.apertado);
      aplicarTetoEmTodas(room);
      // Uma linha no diário por chamada, para saber se isto acontece no mundo (e com quem: pressão ou perda).
      if (estado.apertado && !registrado) {
        registrado = true;
        const linha = `quem assiste: sem foco e apertado, imagem à versão menor · processador ${pressao ?? 'sem leitura'}${perda !== null ? ` · ${Math.round(perda * 100)}% dos quadros perdidos` : ''}`;
        void api('/api/client-errors', {
          method: 'POST',
          body: { kind: 'transmissão', message: linha, onde: ondeRoda(navigator.userAgent, desktopBridge !== undefined) },
        }).catch(() => {});
      }
    };
    let medindo = false;
    const relogio = setInterval(() => {
      if (medindo) return; // uma leitura lenta não empilha outra
      medindo = true;
      void medir().finally(() => (medindo = false));
    }, 1000);
    return () => {
      vivo = false;
      clearInterval(relogio);
      observador?.disconnect();
      if (estado.apertado) {
        definirAperto(false);
        aplicarTetoEmTodas(room);
      }
    };
  }, [room]);

  // Sons de aviso, como no Discord: alguém entrou, saiu ou começou a compartilhar a tela.
  useEffect(() => {
    // Ao sairmos, o LiveKit remove os outros participantes da memória; isso não é "alguém saiu".
    const onParticipantLeft = () => {
      if (room.state === ConnectionState.Connected) sounds.userLeave();
    };
    const onPublished = (publication: TrackPublication) => {
      if (publication.source === Track.Source.ScreenShare) sounds.screenShareStart();
    };
    room
      .on(RoomEvent.ParticipantConnected, sounds.userJoin)
      .on(RoomEvent.ParticipantDisconnected, onParticipantLeft)
      .on(RoomEvent.TrackPublished, onPublished)
      .on(RoomEvent.LocalTrackPublished, onPublished);
    return () => {
      room
        .off(RoomEvent.ParticipantConnected, sounds.userJoin)
        .off(RoomEvent.ParticipantDisconnected, onParticipantLeft)
        .off(RoomEvent.TrackPublished, onPublished)
        .off(RoomEvent.LocalTrackPublished, onPublished);
    };
  }, [room]);

  // As mensagens da chamada de ponta a ponta: o que chega pelo socket, quem sai, e a reapresentação. Ao entrar, cada
  // um se apresenta a quem já está; quem chegou junto (entrou no LiveKit antes de o servidor saber) pode ficar sem
  // resposta, e por isso, a cada 3 s, quem ainda não trocou chave com alguém da sala se apresenta de novo.
  useEffect(() => {
    if (!socket) return;
    const aoReceber = (m: { de?: number; dados?: string }) => {
      if (typeof m?.de === 'number' && typeof m.dados === 'string') void chamadaRef.current?.receber(String(m.de), m.dados);
    };
    const aoSair = (p: RemoteParticipant) => void chamadaRef.current?.saiu(p.identity);
    // Quadro que não decifra: a chave de alguém se perdeu no caminho. Reencontra essa pessoa (no máximo a cada 5 s).
    const ultimaVez = new Map<string, number>();
    const aoFalharDecifrar = (_e: Error, p?: Participant) => {
      if (!p || p.isLocal || !chamadaRef.current) return;
      const agora = Date.now();
      if (agora - (ultimaVez.get(p.identity) ?? 0) < 5000) return;
      ultimaVez.set(p.identity, agora);
      void chamadaRef.current.reencontrar([p.identity]);
    };
    const reapresentar = setInterval(() => {
      const chamada = chamadaRef.current;
      if (!chamada || room.state !== ConnectionState.Connected) return;
      chamada.apresentarA([...room.remoteParticipants.keys()].filter((id) => !chamada.conhece(id)));
    }, 3000);
    socket.on('e2ee:chave', aoReceber);
    room.on(RoomEvent.ParticipantDisconnected, aoSair).on(RoomEvent.EncryptionError, aoFalharDecifrar);
    return () => {
      clearInterval(reapresentar);
      socket.off('e2ee:chave', aoReceber);
      room.off(RoomEvent.ParticipantDisconnected, aoSair).off(RoomEvent.EncryptionError, aoFalharDecifrar);
    };
  }, [socket, room]);

  // Soundboard: o ícone do som aparece por alguns segundos no quadro de quem tocou.
  const [recentSounds, setRecentSounds] = useState<Map<string, { icon: string; key: number }>>(new Map());
  // O karaokê tocando agora na sala: a música, quem pôs e quando começou. O áudio não viaja pela
  // chamada — cada computador toca a própria cópia, como o soundboard.
  const [karaoke, setKaraoke] = useState<{ songId: number; quem: string; comecouEm: number } | null>(null);
  const lastSentRef = useRef(0);
  const lastHeardRef = useRef(new Map<string, number>());
  // As reações: o balão de cada pessoa, por alguns segundos. Freio próprio (não divide com o soundboard: reagir logo
  // depois de tocar um som é normal), de 0,7 s para mandar e 0,5 s para receber da mesma pessoa.
  const [reacoes, setReacoes] = useState<Map<string, { reacao: Reacao; key: number }>>(new Map());
  const ultimaReacaoRef = useRef(0);
  const reacaoOuvidaRef = useRef(new Map<string, number>());
  const mostrarReacao = useCallback((identity: string, reacao: Reacao) => {
    const key = Date.now() + Math.random();
    setReacoes((map) => new Map(map).set(identity, { reacao, key }));
    avisarReacao(reacao, identity);
    setTimeout(() => {
      setReacoes((map) => {
        if (map.get(identity)?.key !== key) return map;
        const next = new Map(map);
        next.delete(identity);
        return next;
      });
    }, DURACAO_DA_REACAO_MS);
  }, []);

  const showSound = useCallback((identity: string, icon: string) => {
    const key = Date.now() + Math.random();
    setRecentSounds((map) => new Map(map).set(identity, { icon, key }));
    setTimeout(() => {
      setRecentSounds((map) => {
        if (map.get(identity)?.key !== key) return map; // já foi substituído por um som mais novo
        const next = new Map(map);
        next.delete(identity);
        return next;
      });
    }, SOUND_BADGE_MS);
  }, []);

  useEffect(() => {
    const onData = (payload: Uint8Array, participant?: RemoteParticipant, _kind?: unknown, topic?: string) => {
      if (topic === KARAOKE_TOPIC && participant) {
        try {
          const aviso = JSON.parse(new TextDecoder().decode(payload));
          if (aviso?.acao === 'tocar' && Number.isInteger(aviso.songId)) {
            // "comecouEm" é o relógio de QUEM RECEBE: o aviso chega em poucos milissegundos, e quem
            // demorar a carregar o áudio adianta a música nesse tanto para todo mundo cantar junto.
            setKaraoke({ songId: aviso.songId, quem: participant.name || participant.identity, comecouEm: Date.now() });
          }
          if (aviso?.acao === 'parar') setKaraoke(null);
        } catch {
          // aviso torto: ignora
        }
        return;
      }
      if (topic === REACAO_TOPIC && participant) {
        const quando = Date.now();
        if (quando - (reacaoOuvidaRef.current.get(participant.identity) ?? 0) < 500) return;
        reacaoOuvidaRef.current.set(participant.identity, quando);
        try {
          const aviso = JSON.parse(new TextDecoder().decode(payload));
          if (ehReacao(aviso?.reacao)) mostrarReacao(participant.identity, aviso.reacao);
        } catch {
          // aviso torto: ignora
        }
        return;
      }
      if (topic === EFEITO_TOPIC && participant) {
        // Mesmo freio do soundboard: clique repetido de uma pessoa só não vira chuva sem fim.
        const quando = Date.now();
        if (quando - (lastHeardRef.current.get(participant.identity) ?? 0) < RECEIVE_COOLDOWN_MS) return;
        lastHeardRef.current.set(participant.identity, quando);
        try {
          const aviso = JSON.parse(new TextDecoder().decode(payload));
          if (ehEfeitoVisual(aviso?.efeito)) setDisparoVisual({ id: aviso.efeito, chave: quando + Math.random() });
        } catch {
          // aviso torto: ignora
        }
        return;
      }
      if (topic !== SOUNDBOARD_TOPIC || !participant) return;
      let aviso: { soundId?: unknown; acao?: unknown };
      try {
        aviso = JSON.parse(new TextDecoder().decode(payload));
      } catch {
        return;
      }
      // PARAR VEM ANTES DO FREIO, DE PROPÓSITO. O freio de um segundo por pessoa existe para clique
      // repetido não virar coro — mas quem aperta "parar" logo depois de tocar está justamente
      // dentro dessa janela, e o pedido mais urgente que existe seria o único a ser engolido.
      if (aviso?.acao === 'parar') {
        stopAllSounds();
        return;
      }
      const soundId: unknown = aviso?.soundId;
      const sound = getDirectory().sounds.find((s) => s.id === soundId);
      if (!sound) return;
      // Ignora repetição rápida da mesma pessoa (clique duplo, cliente modificado).
      const now = Date.now();
      if (now - (lastHeardRef.current.get(participant.identity) ?? 0) < RECEIVE_COOLDOWN_MS) return;
      lastHeardRef.current.set(participant.identity, now);
      if (!deafenedRef.current) playSoundboard(sound.id, sound.volume);
      showSound(participant.identity, sound.icon);
    };
    room.on(RoomEvent.DataReceived, onData);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [room, showSound, mostrarReacao]);

  /** Reage na chamada: o balão aparece na hora no meu quadro, e vai aos outros pelo canal de dados. */
  const reagir = useCallback(
    async (reacao: Reacao) => {
      if (channelRef.current === null) return;
      const agora = Date.now();
      if (agora - ultimaReacaoRef.current < 700) return;
      ultimaReacaoRef.current = agora;
      mostrarReacao(room.localParticipant.identity, reacao);
      await room.localParticipant
        .publishData(new TextEncoder().encode(JSON.stringify({ reacao })), { reliable: true, topic: REACAO_TOPIC })
        .catch(console.error);
    },
    [room, mostrarReacao],
  );

  const playSound = useCallback(
    async (soundId: number) => {
      const sound = getDirectory().sounds.find((s) => s.id === soundId);
      if (!sound || channelRef.current === null) return;
      const now = Date.now();
      if (now - lastSentRef.current < SEND_COOLDOWN_MS) return;
      lastSentRef.current = now;
      if (!deafenedRef.current) playSoundboard(sound.id, sound.volume);
      showSound(room.localParticipant.identity, sound.icon);
      await room.localParticipant
        .publishData(new TextEncoder().encode(JSON.stringify({ soundId })), { reliable: true, topic: SOUNDBOARD_TOPIC })
        .catch(console.error);
    },
    [room, showSound],
  );

  /**
   * Cala o soundboard NA SALA INTEIRA, e não só neste computador.
   *
   * ANTES ISTO NÃO EXISTIA, e é o defeito que o relato "não tem como parar o som" descreve. Havia um
   * botão "Parar", mas ele só silenciava quem o apertasse: quem disparasse um som de trinta segundos
   * não tinha como voltar atrás, e cada uma das outras pessoas precisava abrir o painel do soundboard
   * e parar por conta própria. Um erro de clique custava meio minuto de todo mundo.
   *
   * Qualquer pessoa da sala pode parar, que é a mesma regra já tomada para o karaokê: a sala é de
   * todos, e quem está incomodado com o barulho é justamente quem precisa do botão.
   *
   * NÃO PASSA PELO FREIO DE ENVIO. O freio de um segundo e meio serve para clique repetido não virar
   * coro; aplicá-lo aqui faria o "parar" logo depois do "tocar" ser descartado — exatamente o caso
   * em que ele mais importa.
   */
  const stopSounds = useCallback(async () => {
    stopAllSounds();
    if (channelRef.current === null) return;
    await room.localParticipant
      .publishData(new TextEncoder().encode(JSON.stringify({ acao: 'parar' })), { reliable: true, topic: SOUNDBOARD_TOPIC })
      .catch(console.error);
  }, [room]);

  /**
   * Manda um efeito visual para a sala. Quem mandou também vê, na hora, sem esperar a volta da rede.
   *
   * Não passa pelo servidor nem fica guardado em lugar nenhum: é enfeite de momento, e some em
   * segundos. Fora de uma sala não faz nada.
   */
  const mandarEfeitoVisual = useCallback(
    async (efeito: EfeitoVisualId) => {
      if (channelRef.current === null) return;
      const agora = Date.now();
      if (agora - lastSentRef.current < SEND_COOLDOWN_MS) return;
      lastSentRef.current = agora;
      setDisparoVisual({ id: efeito, chave: agora + Math.random() });
      await room.localParticipant
        .publishData(new TextEncoder().encode(JSON.stringify({ efeito })), { reliable: true, topic: EFEITO_TOPIC })
        .catch(console.error);
    },
    [room],
  );

  /** Põe uma música para a sala inteira, ou para o que estiver tocando. */
  const comandarKaraoke = useCallback(
    async (songId: number | null) => {
      if (channelRef.current === null) return;
      const aviso = songId === null ? { acao: 'parar' } : { acao: 'tocar', songId };
      setKaraoke(
        songId === null
          ? null
          : { songId, quem: room.localParticipant.name || room.localParticipant.identity, comecouEm: Date.now() },
      );
      await room.localParticipant
        .publishData(new TextEncoder().encode(JSON.stringify(aviso)), { reliable: true, topic: KARAOKE_TOPIC })
        .catch(console.error);
      // O aviso acima vai pela chamada e não passa pelo servidor: este é o que conta para o ranking do karaokê e as
      // conquistas da comunidade (o servidor decide se vale: ver karaoke-routes.ts). Falhar não atrapalha cantar.
      if (songId !== null) void api(`/api/karaoke/${songId}/cantada`, { method: 'POST' }).catch(() => {});
    },
    [room],
  );

  // Saiu da sala: o karaokê morre junto.
  useEffect(() => {
    if (channelId === null) setKaraoke(null);
  }, [channelId]);

  // Se o socket cair e voltar (ou o servidor reiniciar), reanuncia em qual sala estamos.
  useEffect(() => {
    if (!socket) return;
    const onConnect = () => {
      if (channelRef.current === null) return;
      // Na chamada da conversa, a volta pode ser recusada (bloqueio, amizade desfeita): aí a chamada acaba aqui também.
      socket.emit('voice:join', { channelId: channelRef.current }, (r?: { ok?: boolean }) => {
        if (comunidadeRef.current === null && r?.ok === false) {
          setError(t('A chamada terminou.'));
          void room.disconnect();
        }
      });
      // O socket caído pode ter perdido uma troca de chave da chamada cifrada: reencontra todo mundo da sala.
      void chamadaRef.current?.reencontrar([...room.remoteParticipants.keys()]);
      const media = readLocalMedia(room.localParticipant);
      socket.emit('voice:update', {
        ...media,
        // Sem o nome, quem caiu e voltou seguia "AO VIVO", mas sem dizer o quê (o voice:join zera tudo).
        screenName: media.screen ? nomeDaTelaRef.current : null,
        screenGenero: media.screen ? generoDaTelaRef.current : null,
        screenHdr: media.screen ? hdrDaTelaRef.current : false,
        deafened: deafenedRef.current,
        assistindo: [...assistindoRef.current].map(Number),
      });
    };
    socket.on('connect', onConnect);
    // A LISTA DA SALA NÃO PODE ESQUECER QUEM ESTÁ NA CALL (relato de 15/10/2026: três pessoas na chamada, duas na barra
    // lateral). Os quadros vêm do LiveKit; a lista, do registro do servidor, e nada conferia um contra o outro: se o
    // registro se perdia, a pessoa seguia falando e sumia da lista de todo mundo. Agora quem está conectado confere a
    // cada voice:state da própria comunidade; se não está nela, e continua fora 3 s depois (uma lista atrasada no meio
    // de uma troca de sala não conta), reanuncia como na volta do socket.
    let conferir: ReturnType<typeof setTimeout> | undefined;
    let ultima: number[] = [];
    // A chamada desta sala foi assumida por outro aparelho ou aba (voice:substituida): aqui não se reanuncia nela, senão
    // os dois a tomariam um do outro a cada 3 s. Entrar de novo pela tela volta a valer.
    const onSubstituida = ({ channelId }: { channelId: number }) => {
      substituidaRef.current = channelId;
      clearTimeout(conferir);
      conferir = undefined;
    };
    const naLista = () => ultima.includes(Number(room.localParticipant.identity));
    const onState = ({ communityId, members }: { communityId: number; members: { userId: number; travado?: boolean; silencioDoJogo?: 'noite' | 'fora' | null }[] }) => {
      if (communityId !== comunidadeRef.current) return;
      conferirLista(members);
    };
    // A chamada de uma conversa privada tem a sua própria lista, e a mesma conferência.
    const onChamada = ({ channelId, members }: { channelId: number; members: { userId: number }[] }) => {
      if (comunidadeRef.current !== null || channelId !== channelRef.current) return;
      conferirLista(members);
    };
    const conferirLista = (members: { userId: number; travado?: boolean; silencioDoJogo?: 'noite' | 'fora' | null }[]) => {
      ultima = members.map((m) => m.userId);
      const eu = members.find((m) => m.userId === Number(room.localParticipant.identity));
      if (eu) definirTravado(!!eu.travado, eu.silencioDoJogo ?? null);
      if (channelRef.current === null || room.state !== ConnectionState.Connected || naLista() || conferir) return;
      if (substituidaRef.current === channelRef.current) return;
      conferir = setTimeout(() => {
        conferir = undefined;
        if (channelRef.current !== null && room.state === ConnectionState.Connected && !naLista() && socket.connected) {
          console.warn('[voz] fora da lista da sala com a chamada aberta; reanunciando');
          onConnect();
        }
      }, 3000);
    };
    socket.on('voice:state', onState);
    socket.on('chamada:estado', onChamada);
    socket.on('voice:substituida', onSubstituida);
    return () => {
      socket.off('connect', onConnect);
      socket.off('voice:state', onState);
      socket.off('chamada:estado', onChamada);
      socket.off('voice:substituida', onSubstituida);
      clearTimeout(conferir);
    };
  }, [socket, room]);

  // Sai da chamada ao fechar a página e também quando a tela principal desmonta (ex.: sessão expirada
  // manda de volta ao login); senão a conexão ficaria aberta por trás, com o microfone ligado.
  useEffect(() => {
    const leaveOnClose = () => void room.disconnect();
    window.addEventListener('pagehide', leaveOnClose);
    return () => {
      window.removeEventListener('pagehide', leaveOnClose);
      void room.disconnect();
    };
  }, [room]);

  /**
   * Monta o caminho do microfone que já está na chamada: supressão de ruído do Syden (quando ligada em
   * Configurações) e depois o modificador de voz. O som continua saindo do mesmo microfone; os dois só
   * entram no meio do caminho, antes de virar o que os outros ouvem. Ver microfone.ts.
   *
   * SE A SUPRESSÃO FALHAR, A VOZ NÃO PODE PARAR. O caminho é remontado só com o efeito — sem supressão
   * nenhuma: a do navegador não volta de reserva, por decisão (ver audioCaptureDefaults) — e o motivo
   * vai para o diário da aba de saúde.
   */
  const efeitoAtualRef = useRef<VoiceEffectId>('none');
  const applyVoiceEffect = useCallback(
    async (effect: VoiceEffectId) => {
      efeitoAtualRef.current = effect;
      const track = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
      if (!track) return;
      await room.startAudio().catch(() => {}); // sem o áudio ligado, o navegador não deixa processar
      const supressao = getSettings().noiseSuppression && supressaoDisponivel();
      if (!supressao && effect === 'none') {
        await track.stopProcessor();
        return;
      }
      // Cada caminho novo do microfone tem o seu vigia de picote (o primeiro relato da chamada não espera 10 min).
      const vigiarPicote = criarVigiaDePicote((m) => reportProblem('supressão de ruído', m));
      try {
        await track.setProcessor(
          new ProcessadorDoMicrofone({
            efeito: effect,
            supressao,
            // Qual motor está rodando e quanto ele custa NESTE computador. Fica à vista para o teste de
            // ponta a ponta e para quem for investigar um "minha voz está picotando".
            aoMedirCusto: (medida) => {
              (window as unknown as { sydenSupressao?: object }).sydenSupressao = medida;
              vigiarPicote(medida);
            },
            aoFalhar: (motivo) => reportProblem('supressão de ruído', `Parou, voz sem supressão — ${motivo}`),
          }),
        );
      } catch (e) {
        if (!supressao) throw e;
        reportProblem('supressão de ruído', `Não montou: ${e instanceof Error ? e.message : String(e)}`);
        if (effect === 'none') await track.stopProcessor();
        else await track.setProcessor(new ProcessadorDoMicrofone({ efeito: effect, supressao: false }));
      }
    },
    [room],
  );

  /**
   * Escolhe o efeito de voz. Vale na hora e até o fim desta chamada — não é lembrado na próxima.
   *
   * As trocas são postas NUMA FILA, uma de cada vez. Trocar o efeito desmonta o caminho do microfone e
   * monta outro; duas trocas ao mesmo tempo se atropelam — a segunda monta o caminho novo e a primeira,
   * que ainda estava terminando, o desmonta em seguida. O resultado é o microfone mudo para os outros,
   * sem erro nenhum na tela. É o que acontece quando alguém fica experimentando os efeitos em sequência.
   *
   * E vale sempre a ÚLTIMA escolha: se três trocas entram na fila, as do meio são puladas em vez de
   * serem montadas e desmontadas à toa.
   */
  const enfileirarEfeito = useRef(filaUltimaVale()).current;

  const setVoiceEffect = useCallback(
    async (effect: VoiceEffectId) => {
      setVoiceEffectState(effect);

      await enfileirarEfeito(async () => {
        try {
          await applyVoiceEffect(effect);
        } catch (e) {
          console.error(e);
          setError('Não foi possível aplicar o efeito de voz. Sua voz continua saindo normal.');
          // Sem isto, a falha morria no computador de quem estava falando e não chegava a lugar nenhum:
          // não havia como o administrador saber que alguém teve problema com os efeitos.
          reportProblem('efeito de voz', `Falhou ao aplicar "${effect}": ${e instanceof Error ? e.message : String(e)}`);
        }
      });
    },
    [applyVoiceEffect, enfileirarEfeito],
  );

  // Toda vez que o microfone vai para a sala (ao entrar, ao ligar depois de entrar mudo, ao voltar de
  // uma queda), o caminho dele é montado de novo: a faixa publicada é nova, e o processador vive nela.
  useEffect(() => {
    const aoPublicar = (publication: TrackPublication) => {
      if (publication.source !== Track.Source.Microphone) return;
      void enfileirarEfeito(async () => {
        try {
          await applyVoiceEffect(efeitoAtualRef.current);
        } catch (e) {
          console.error(e);
          reportProblem('supressão de ruído', `Ao publicar: ${e instanceof Error ? e.message : String(e)}`);
        }
      });
    };
    room.on(RoomEvent.LocalTrackPublished, aoPublicar);
    return () => {
      room.off(RoomEvent.LocalTrackPublished, aoPublicar);
    };
  }, [room, applyVoiceEffect, enfileirarEfeito]);

  const setDeafenedState = useCallback((value: boolean) => {
    deafenedRef.current = value;
    definirSurdez(value);
    // Desativar o áudio cala também o efeito que JÁ está tocando (relato de 25/10/2026: ele tocava até o fim, porque a
    // surdez só era conferida no começo de cada som). O karaokê faz o mesmo em Karaoke.tsx. Voltar a ouvir não o retoma.
    if (value) stopAllSounds();
    setDeafened(value);
    socketRef.current?.emit('voice:update', { deafened: value });
  }, []);

  const join = useCallback(
    /** `conversa`: é a chamada de uma conversa privada (a senha vem de outra rota, com as regras dela). */
    async (id: number, conversa = false): Promise<number | null> => {
      if (channelRef.current === id || connecting || !socketRef.current) return channelRef.current;
      setError(null);
      setConnecting(true);
      // Chamado dentro do clique, para o navegador liberar a reprodução de áudio.
      void room.startAudio();
      /*
       * ENTRAR NUMA SALA SÃO DOIS PEDIDOS A DOIS SERVIDORES DIFERENTES, e por muito tempo os dois
       * falharam com a mesma frase.
       *
       * Primeiro o Syden é quem dá a senha de entrada (`/voice-token`); só depois o LiveKit é quem
       * aceita a conexão. Quando qualquer um dos dois falhava, a tela dizia "desative o bloqueador de
       * anúncios" — um palpite que só faz sentido para o SEGUNDO. Se o Syden está reiniciando por
       * causa de um deploy, ou a sessão venceu, a frase manda a pessoa mexer no antivírus por nada, e
       * o diário do administrador registrava o mesmo palpite em vez do motivo.
       *
       * Esta marca diz onde parou. É um booleano e não um estado: ninguém redesenha por causa dela.
       */
      let pedindoSenha = true;
      efeitoAtualRef.current = 'none';
      try {
        if (room.state !== ConnectionState.Disconnected) await room.disconnect();
        // A SALA PODE SER OUTRA: a que cria salas devolve a senha da sala temporária da pessoa, e é nela
        // que se entra (ver server/src/salas-temporarias.ts).
        const { url, token, channelId: destino, e2ee, microfoneTravado: travado, silencioDoJogo: jogo } = await api<{
          url: string;
          token: string;
          channelId?: number;
          e2ee?: boolean;
          microfoneTravado?: boolean;
          /** A partida desligou o microfone (o Lobisomem). O servidor manda junto o travado, para os apps antigos. */
          silencioDoJogo?: 'noite' | 'fora' | null;
        }>(
          conversa ? `/api/direct/${id}/voice-token` : `/api/channels/${id}/voice-token`,
          { method: 'POST' },
        );
        const sala = destino ?? id;
        pedindoSenha = false;
        // o travado do token inclui o da partida (para os apps antigos); a moderação é o que sobra
        definirTravado(!!travado && !jogo, jogo ?? null);
        // Sala de ponta a ponta num navegador que não sabe cifrar: entrar seria ouvir só ruído e mandar ruído.
        if (e2ee && !chaves) {
          setError(t('Este navegador não consegue entrar em chamadas criptografadas. Atualize-o ou use o app do Syden.'));
          setConnecting(false);
          return null;
        }
        if (room.isE2EEEnabled !== !!e2ee) await room.setE2EEEnabled(!!e2ee);
        // autoSubscribe: false — quem decide o que baixar é o Syden, logo abaixo (aplicarInscricoes).
        // Antes o servidor empurrava TODAS as faixas de todos ao entrar, transmissões de tela incluídas:
        // numa sala com quatro telas ligadas o computador decodificava quatro vídeos que ninguém pediu.
        await room.connect(url, token, { autoSubscribe: false });
        channelRef.current = sala;
        setChannelId(sala);
        substituidaRef.current = null;
        // Na conversa privada não há comunidade: a lista que confere a presença é a da chamada (chamada:estado).
        if (conversa) comunidadeRef.current = null;
        socketRef.current.emit('voice:join', { channelId: sala }, (r?: { ok?: boolean; communityId?: number }) => {
          if (typeof r?.communityId === 'number') comunidadeRef.current = r.communityId;
          // Recusada na conversa (um bloqueio ou a regra dos menores no meio-tempo): sai do LiveKit também, em vez de
          // ficar ouvindo sem lugar na lista (achado da revisão de 02/11/2026).
          if (conversa && r?.ok === false) {
            setError(t('A chamada terminou.'));
            void room.disconnect();
          }
        });
        if (e2ee && chaves) {
          // As chaves desta chamada, antes de o microfone abrir: o primeiro quadro já sai cifrado.
          // A última conta é a que vale: duas mudanças seguidas podiam terminar fora de ordem e deixar um código velho na
          // tela (achado da revisão, 21/10/2026).
          let pedido = 0;
          const atualizarCodigo = () => {
            const meu = ++pedido;
            void chamadaRef.current?.codigo().then((c) => meu === pedido && setCodigoDeSeguranca(c));
          };
          chamadaRef.current = await ChamadaCifrada.iniciar(
            chaves,
            room.localParticipant.identity,
            String(sala),
            (para, dados) => socketRef.current?.emit('e2ee:chave', { para: Number(para), dados }),
            atualizarCodigo,
          );
          atualizarCodigo();
          chamadaRef.current.apresentarA([...room.remoteParticipants.keys()]);
        }
        sounds.selfJoin();
      } catch (e) {
        console.error(e);
        const motivo = e instanceof Error ? e.message : String(e);
        if (pedindoSenha) {
          // O SYDEN NÃO RESPONDEU, e ele já sabe dizer por quê: sessão vencida, sem acesso ao canal,
          // servidor fora do ar, prazo estourado. A mensagem do ApiError já vem traduzida (ver
          // api.ts), então repeti-la é mais honesto — e mais útil — do que qualquer palpite nosso.
          setError(motivo);
        } else {
          // Aqui sim o palpite vale: o endereço do servidor de voz está em listas de bloqueio, e é a
          // causa mais comum de a conexão morrer DEPOIS de o Syden já ter dado a senha.
          setError('Não foi possível conectar à sala de voz. Se você usa bloqueador de anúncios (uBlock, AdGuard), antivírus com proteção web ou VPN, desative para este site e tente de novo.');
        }
        // E O DIÁRIO DO ADMINISTRADOR PASSA A RECEBER O MOTIVO, não o palpite. Antes ele gravava
        // sempre a mesma frase, então a aba de saúde não distinguia um deploy de um bloqueador.
        reportProblem('conexão', `${pedindoSenha ? 'senha de voz' : 'LiveKit'}: ${motivo}`);
        setConnecting(false);
        return null;
      }
      setConnecting(false);
      try {
        const settings = getSettings();
        if (settings.startDeafened) setDeafenedState(true);
        // entrando de noite no Lobisomem querendo falar: o microfone abre quando a partida soltar
        if (silencioRef.current && !settings.startMuted && !settings.startDeafened) voltarMicrofoneRef.current = true;
        await room.localParticipant.setMicrophoneEnabled(!settings.startMuted && !settings.startDeafened && !travadoRef.current);
        // Entrando mudo, o LiveKit não publica faixa nenhuma e nenhum evento avisa a tela: o estado
        // precisa ser dito na mão, senão o botão mostraria o microfone ligado com ele desligado.
        const estado = readLocalMedia(room.localParticipant);
        setMedia(estado);
        socketRef.current?.emit('voice:update', { ...estado, deafened: deafenedRef.current });
        // Entrando, é a voz da pessoa. Se ela estava com um efeito na sala anterior, ele fica para trás:
        // o caminho do microfone é montado do zero aqui, então basta não reaplicar nada e zerar a tela.
        setVoiceEffectState('none');
        setMicrofoneBloqueado(null);
      } catch (e) {
        console.error(e);
        const message = deviceErrorMessage(e, 'microfone');
        reportProblem('microfone', message);
        microfoneFalhou(e, message);
      }
      return channelRef.current;
    },
    [room, connecting, applyVoiceEffect, setDeafenedState],
  );

  /**
   * Quais transmissões de tela esta pessoa mandou abrir, pelo identificador de quem transmite. Voz e câmera
   * chegam sempre; tela, só depois de clicar em "Assistir". É o que faz entrar numa sala com várias
   * transmissões ligadas custar o mesmo que entrar numa sala sem nenhuma.
   */
  const [assistindo, setAssistindo] = useState<ReadonlySet<string>>(() => new Set());
  // Os eventos do LiveKit são presos uma vez só; a ref deixa eles lerem a escolha atual.
  const assistindoRef = useRef<ReadonlySet<string>>(assistindo);
  assistindoRef.current = assistindo;

  // QUANTAS PESSOAS ASSISTEM: o servidor fica sabendo o que cada um abriu, e o quadro de quem transmite
  // mostra a conta (ver ContagemDePlateia, em VoiceStage.tsx). Estar na sala não é estar assistindo.
  useEffect(() => {
    if (channelId === null) return;
    socketRef.current?.emit('voice:update', { assistindo: [...assistindo].map(Number) });
  }, [assistindo, channelId]);

  /**
   * Quem falou, do mais recente para o mais antigo. É a memória que a regra de sala grande usa.
   *
   * Fica numa ref e não num estado porque muda a cada fala de cada pessoa: virar estado redesenharia a
   * tela toda vez que alguém abre a boca, e ninguém veria diferença nenhuma no desenho.
   */
  const falantesRef = useRef<string[]>([]);

  /** Traduz a fonte do LiveKit para o nome que a regra usa, para a regra não depender da biblioteca. */
  const fonteDa = (publicacao: TrackPublication): Fonte => {
    if (publicacao.source === Track.Source.ScreenShare) return 'tela';
    if (publicacao.source === Track.Source.ScreenShareAudio) return 'som-da-tela';
    if (publicacao.source === Track.Source.Microphone) return 'microfone';
    if (publicacao.source === Track.Source.Camera) return 'camera';
    return 'outra';
  };

  /**
   * Diz ao servidor, faixa por faixa, o que este computador quer receber. Chamado a cada mudança (alguém
   * chegou, alguém começou a transmitir, alguém falou, você abriu ou fechou uma transmissão), porque só o
   * servidor pode parar de mandar — recusar o vídeo depois de baixado não economizaria nem internet nem
   * processador.
   */
  /**
   * AS REGRAS DO MENOR NA CHAMADA (17/10/2026, ECA Digital; ver protecao.ts). Lidas do servidor ao abrir e quando o
   * responsável muda alguma (o evento syden:protecao). Para adulto, nulas, e nada muda.
   */
  const protecaoRef = useRef<{ regras: Regras; amigos: Set<string> } | null>(null);
  /** A janela do app está à vista? (ver desktop/src/a-vista.js; no navegador, sempre true: lá o LiveKit já pausa sozinho) */
  const aVistaRef = useRef(true);
  /** Os programas que já pausaram o vídeo nesta chamada (uma linha no diário por programa). */
  const pausasContadas = useRef(new Set<string>());
  useEffect(() => {
    pausasContadas.current.clear();
  }, [channelId]);

  const aplicarInscricoes = useCallback(() => {
    /**
     * EM SALA GRANDE, O ÁUDIO DE QUEM ESTÁ CALADO NÃO É BAIXADO.
     *
     * Esta é a conta que decidia se o Syden escala: um SFU repassa em vez de misturar, então todo mundo
     * baixando todo mundo dá N×(N−1) fluxos. Dez pessoas são 90 e ninguém sente; cinquenta são 2.450 e o
     * servidor cai. A regra inteira — com os porquês de cada linha — está em quemOuvir.ts, e o mais
     * importante dela é o que ela NÃO faz: abaixo de doze pessoas, nada muda.
     */
    const todos = [...room.remoteParticipants.values()].map((pessoa) => ({ id: pessoa.identity }));
    // Quem a pessoa escolheu ouvir vence a regra automática: quem ela está assistindo (se abriu a tela de
    // alguém, quer a voz dessa pessoa) e de quem ela mexeu no volume.
    const preferidos = new Set<string>([...assistindoRef.current, ...idsComVolumeAjustado()]);
    const vozesQueridas = quemOuvir(todos, falantesRef.current, preferidos);

    // Menor com "assistir só de amigos": o vídeo (tela, câmera e o som da tela) de quem não é amigo nem é pedido.
    const soDeAmigos = protecaoRef.current?.regras.assistirSoAmigos ? protecaoRef.current.amigos : null;
    // FORA DA VISTA, SEM VÍDEO (14/11/2026, relato: FPS baixo no LoL). Com o Syden minimizado ou coberto por um jogo em
    // tela cheia, a imagem da tela e das câmeras não é baixada nem decodificada; o som continua (o da tela também). Volta
    // sozinha quando a janela volta. Com uma janela destacada aberta, nada pausa: ela é o que fica à vista.
    const semVideo = !aVistaRef.current && !haJanelaDestacada();
    for (const pessoa of room.remoteParticipants.values()) {
      for (const publicacao of pessoa.trackPublications.values()) {
        const fonte = fonteDa(publicacao);
        const bloqueado =
          (soDeAmigos !== null && fonte !== 'microfone' && !soDeAmigos.has(pessoa.identity)) ||
          (semVideo && (fonte === 'tela' || fonte === 'camera'));
        const querido = !bloqueado && queroEstaFaixa(fonte, pessoa.identity, vozesQueridas, assistindoRef.current);
        if (publicacao.isDesired !== querido) publicacao.setSubscribed(querido);
      }
    }
  }, [room]);

  /**
   * Menor com "transmitir só para amigos": a tela e a câmera dele só podem ser recebidas pelos amigos. A trava é a
   * permissão de inscrição do LiveKit (o servidor de mídia recusa a quem não está na lista); a voz continua para todos.
   * Refeita a cada pessoa que chega e a cada faixa publicada. O servidor do Syden confere de novo (vigiarVideoDosMenores).
   */
  const aplicarPermissoesDoMenor = useCallback(() => {
    const local = room.localParticipant;
    const p = protecaoRef.current;
    if (!p?.regras.transmitirSoAmigos) {
      local.setTrackSubscriptionPermissions(true);
      return;
    }
    const microfone = [...local.trackPublications.values()]
      .filter((pub) => pub.source === Track.Source.Microphone && pub.trackSid)
      .map((pub) => pub.trackSid);
    local.setTrackSubscriptionPermissions(
      false,
      [...room.remoteParticipants.values()].map((pessoa) =>
        p.amigos.has(pessoa.identity)
          ? { participantIdentity: pessoa.identity, allowAll: true }
          : { participantIdentity: pessoa.identity, allowAll: false, allowedTrackSids: microfone },
      ),
    );
  }, [room]);

  useEffect(() => {
    let vivo = true;
    const ler = () =>
      api<MinhaProtecao>('/api/me/protecao').then(
        (eu) => {
          if (!vivo) return;
          protecaoRef.current = eu.regras ? { regras: eu.regras, amigos: new Set(eu.amigos.map(String)) } : null;
          aplicarPermissoesDoMenor();
          aplicarInscricoes();
        },
        () => {},
      );
    void ler();
    window.addEventListener('syden:protecao', ler);
    room
      .on(RoomEvent.Connected, aplicarPermissoesDoMenor)
      .on(RoomEvent.ParticipantConnected, aplicarPermissoesDoMenor)
      .on(RoomEvent.LocalTrackPublished, aplicarPermissoesDoMenor);
    return () => {
      vivo = false;
      window.removeEventListener('syden:protecao', ler);
      room
        .off(RoomEvent.Connected, aplicarPermissoesDoMenor)
        .off(RoomEvent.ParticipantConnected, aplicarPermissoesDoMenor)
        .off(RoomEvent.LocalTrackPublished, aplicarPermissoesDoMenor);
    };
  }, [room, aplicarInscricoes, aplicarPermissoesDoMenor]);

  // A janela do app saindo e voltando da vista, e as janelas destacadas abrindo e fechando: a inscrição do vídeo é refeita.
  useEffect(() => {
    const pararDestacadas = aoMudarDestacadas(aplicarInscricoes);
    const pararAVista = desktopBridge?.aoMudarAVista?.((aVista, fora) => {
      if (aVistaRef.current === aVista) return;
      aVistaRef.current = aVista;
      aplicarInscricoes();
      // O DIÁRIO DIZ QUEM PAUSOU O VÍDEO (15/11/2026, relato: "dependendo do app, em tela cheia, só trava o vídeo"): coberto
      // por outro programa, com uma transmissão sendo assistida, uma linha por programa e por chamada. O próximo relato de
      // vídeo parado vem com o nome do programa da frente.
      const programa = fora?.motivo === 'coberto' ? fora.exe || 'programa sem nome' : null;
      if (programa && assistindoRef.current.size > 0 && !pausasContadas.current.has(programa)) {
        pausasContadas.current.add(programa);
        reportProblem('transmissão', `o vídeo pausou: o app ficou coberto por ${programa} em tela cheia (o som continua)`);
      }
    });
    return () => {
      pararDestacadas();
      pararAVista?.();
    };
  }, [aplicarInscricoes]);

  useEffect(() => {
    aplicarInscricoes();
    /** Quem tem "abrir sozinho" ligado volta ao jeito antigo: a transmissão nova já entra assistida. */
    const aoPublicar = (publicacao: TrackPublication, participante: RemoteParticipant) => {
      if (publicacao.source === Track.Source.ScreenShare && getSettings().abrirTransmissaoSozinha) {
        setAssistindo((atual) => new Set(atual).add(participante.identity));
      }
      aplicarInscricoes();
    };
    /**
     * Quem tem "abrir sozinho" ligado também quer ver as transmissões que JÁ estavam no ar quando entrou.
     * Elas não passam pelo evento acima: chegam prontas na resposta de entrada da sala.
     */
    const aoConectar = () => {
      if (getSettings().abrirTransmissaoSozinha) {
        const transmitindo = [...room.remoteParticipants.values()]
          .filter((pessoa) => pessoa.getTrackPublication(Track.Source.ScreenShare))
          .map((pessoa) => pessoa.identity);
        if (transmitindo.length > 0) setAssistindo((atual) => new Set([...atual, ...transmitindo]));
      }
      aplicarInscricoes();
    };
    /**
     * Quem está falando agora entra na memória, e a inscrição é refeita.
     *
     * O servidor avisa quem fala mesmo de quem NÃO se está baixando — é um aviso de controle, não o áudio.
     * Sem isso a regra não funcionaria: ninguém que estivesse fora da lista conseguiria entrar nela.
     */
    const aoFalar = (falando: Participant[]) => {
      const agora = falando.filter((p) => p !== room.localParticipant).map((p) => p.identity);
      falantesRef.current = lembrarFalantes(falantesRef.current, agora);
      aplicarInscricoes();
    };
    /** Quem saiu não precisa continuar na memória de falantes para sempre. */
    const aoSair = (participante: RemoteParticipant) => {
      falantesRef.current = falantesRef.current.filter((id) => id !== participante.identity);
      aplicarInscricoes();
    };
    room
      .on(RoomEvent.Connected, aoConectar)
      .on(RoomEvent.Reconnected, aoConectar)
      .on(RoomEvent.ParticipantConnected, aplicarInscricoes)
      .on(RoomEvent.ParticipantDisconnected, aoSair)
      .on(RoomEvent.ActiveSpeakersChanged, aoFalar)
      .on(RoomEvent.TrackPublished, aoPublicar)
      .on(RoomEvent.TrackUnpublished, aplicarInscricoes);
    return () => {
      room
        .off(RoomEvent.Connected, aoConectar)
        .off(RoomEvent.Reconnected, aoConectar)
        .off(RoomEvent.ParticipantConnected, aplicarInscricoes)
        .off(RoomEvent.ParticipantDisconnected, aoSair)
        .off(RoomEvent.ActiveSpeakersChanged, aoFalar)
        .off(RoomEvent.TrackPublished, aoPublicar)
        .off(RoomEvent.TrackUnpublished, aplicarInscricoes);
    };
  }, [room, aplicarInscricoes, assistindo]);

  /**
   * Abre ou fecha a transmissão de alguém. Fechar corta o download na hora. A escolha vale enquanto você
   * está na sala: se a pessoa parar e voltar a transmitir, volta aberta — você já tinha dito que quer ver.
   */
  const assistir = useCallback((identity: string, abrir: boolean) => {
    setAssistindo((atual) => {
      if (atual.has(identity) === abrir) return atual;
      const proximo = new Set(atual);
      if (abrir) proximo.add(identity);
      else proximo.delete(identity);
      return proximo;
    });
  }, []);

  const leave = useCallback(() => {
    if (channelRef.current !== null) sounds.selfLeave();
    setVoiceEffectState('none');
    efeitoAtualRef.current = 'none';
    void room.disconnect();
  }, [room]);

  const toggleMute = useCallback(async () => {
    // Fora de uma sala não há microfone ligado: aqui só se guarda a escolha, que vale ao entrar.
    if (channelRef.current === null) {
      const next = !getSettings().startMuted;
      updateSettings({ startMuted: next });
      setWantMuted(next);
      (next ? sounds.mute : sounds.unmute)();
      return;
    }
    const lp = room.localParticipant;
    const enable = !lp.isMicrophoneEnabled;
    // Travado pela moderação: ligar seria recusado. O aviso do palco já diz por quê.
    if (enable && travadoRef.current) return;
    try {
      await lp.setMicrophoneEnabled(enable);
      updateSettings({ startMuted: !enable });
      setWantMuted(!enable);
      if (enable && deafenedRef.current) setDeafenedState(false); // falar implica ouvir, como no Discord
      (enable ? sounds.unmute : sounds.mute)();
    } catch (e) {
      console.error(e);
      const message = deviceErrorMessage(e, 'microfone');
      reportProblem('microfone', message);
      microfoneFalhou(e, message);
    }
  }, [room, setDeafenedState]);

  const toggleDeafen = useCallback(async () => {
    if (channelRef.current === null) {
      const next = !getSettings().startDeafened;
      if (next) mudoAntesDeEnsurdecerRef.current = getSettings().startMuted;
      const mudo = next || (mudoAntesDeEnsurdecerRef.current ?? getSettings().startMuted);
      updateSettings({ startDeafened: next, startMuted: mudo });
      setWantDeafened(next);
      setWantMuted(mudo);
      (next ? sounds.deafen : sounds.undeafen)();
      return;
    }
    const next = !deafenedRef.current;
    const lp = room.localParticipant;
    if (next) mudoAntesDeEnsurdecerRef.current = !lp.isMicrophoneEnabled;
    setDeafenedState(next);
    updateSettings({ startDeafened: next });
    setWantDeafened(next);
    (next ? sounds.deafen : sounds.undeafen)();
    // Ensurdecer desliga o microfone; voltar a ouvir só o religa se ele estava ligado antes.
    const ligar = !next && !(mudoAntesDeEnsurdecerRef.current ?? false) && !travadoRef.current;
    await lp.setMicrophoneEnabled(ligar).catch(console.error);
  }, [room, setDeafenedState]);

  /**
   * O FUNDO DA CÂMERA (só no app; ver fundoDaCamera.ts): posto na câmera ao publicá-la e trocado na hora quando a pessoa muda
   * a escolha, sem reabrir a câmera. Numa fila, para duas trocas seguidas não se cruzarem.
   */
  const fundoRef = useRef<ProcessadorDoFundo | null>(null);
  const filaDoFundo = useRef<Promise<void>>(Promise.resolve());
  const aplicarFundo = useCallback(() => {
    filaDoFundo.current = filaDoFundo.current.then(async () => {
      const faixa = room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack as LocalVideoTrack | undefined;
      if (!faixa) {
        fundoRef.current = null;
        return;
      }
      // o efeito de fundo só no app; os ajustes da imagem (enquadrar, espelho, luz) onde o navegador mexe nos quadros
      const efeito = getSettings().fundoDaCamera !== 'nenhum' && (await fundoDaCameraDisponivel()) ? getSettings().fundoDaCamera : 'nenhum';
      const comAjuste = ajusteAtivo(getSettings().ajusteDaCamera) && ajusteDaImagemDisponivel();
      const atual = faixa.getProcessor() instanceof ProcessadorDoFundo ? (faixa.getProcessor() as ProcessadorDoFundo) : null;
      try {
        if (efeito === 'nenhum' && !comAjuste) {
          if (atual) await faixa.stopProcessor();
          fundoRef.current = null;
        } else if (atual) {
          await atual.trocar(efeito);
        } else {
          const novo = new ProcessadorDoFundo(efeito);
          // o refinado (pela placa) desceu ao modesto: uma linha no diário de saúde, só a primeira vez com esta câmera, para
          // se saber quem nunca vê o refinado e por quê (um jogo na frente, ou a placa apertada). A pessoa não vê nada
          let contou = false;
          novo.aoDescer = (d) => {
            if (contou) return;
            contou = true;
            reportProblem('câmera', `fundo da câmera: o refinado desceu ao modesto — ${d.motivo === 'jogo' ? `jogo na frente (${d.exe ?? '?'})` : d.motivo === 'escuro' ? 'pouca luz na câmera' : 'a placa apertou'}`.slice(0, 200));
          };
          await faixa.setProcessor(novo, true);
          fundoRef.current = novo;
        }
      } catch (e) {
        console.error(e);
        reportProblem('câmera', `fundo da câmera: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200));
      }
    });
    return filaDoFundo.current;
  }, [room]);
  useEffect(() => {
    const aoPublicar = (pub: TrackPublication) => {
      if (pub.source === Track.Source.Camera) void aplicarFundo();
    };
    room.on(RoomEvent.LocalTrackPublished, aoPublicar);
    return () => {
      room.off(RoomEvent.LocalTrackPublished, aoPublicar);
    };
  }, [room, aplicarFundo]);
  /**
   * A CORREÇÃO DE HDR DA TRANSMISSÃO (opcional; ver correcaoHdr.ts): um processador na faixa de tela, posto ao publicá-la e
   * ligado ou desligado na hora pelas Configurações. A intensidade o próprio processador lê a cada quadro. Numa fila, como o
   * fundo da câmera. Ao trocar a tela (replaceTrack), o LiveKit reinicia o processador sozinho.
   */
  const filaDoHdr = useRef<Promise<void>>(Promise.resolve());
  const aplicarFiltroHdr = useCallback(() => {
    filaDoHdr.current = filaDoHdr.current.then(async () => {
      const faixa = room.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.videoTrack as LocalVideoTrack | undefined;
      if (!faixa) return;
      const quer = filtroHdrValido(getSettings().filtroHdr).ligado && correcaoHdrDisponivel();
      const tem = faixa.getProcessor() instanceof ProcessadorDoHdr;
      try {
        if (!quer && tem) await faixa.stopProcessor();
        else if (quer && !tem) {
          // O selo de quem assiste diz o que o filtro FAZ (corrigindo de verdade), não o que a configuração pede: se a
          // placa recusar, o quadro passa como veio e o selo não aparece.
          await faixa.setProcessor(
            new ProcessadorDoHdr(
              () => getSettings().filtroHdr,
              (aplicando) => {
                hdrDaTelaRef.current = aplicando;
                const lp = room.localParticipant;
                if (channelRef.current !== null && lp.getTrackPublication(Track.Source.ScreenShare)) {
                  socketRef.current?.emit('voice:update', {
                    ...readLocalMedia(lp),
                    screenName: nomeDaTelaRef.current,
                    screenGenero: generoDaTelaRef.current,
                    screenHdr: aplicando,
                  });
                }
              },
            ),
            true,
          );
        }
      } catch (e) {
        console.error(e);
        reportProblem('transmissão', `correção de HDR: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200));
      }
    });
    return filaDoHdr.current;
  }, [room]);
  useEffect(() => {
    const aoPublicar = (pub: TrackPublication) => {
      if (pub.source === Track.Source.ScreenShare) void aplicarFiltroHdr();
    };
    room.on(RoomEvent.LocalTrackPublished, aoPublicar);
    return () => {
      room.off(RoomEvent.LocalTrackPublished, aoPublicar);
    };
  }, [room, aplicarFiltroHdr]);
  const setFiltroHdr = useCallback(
    (filtro: FiltroHdr) => {
      updateSettings({ filtroHdr: filtroHdrValido(filtro) });
      return aplicarFiltroHdr();
    },
    [aplicarFiltroHdr],
  );
  const setFundoDaCamera = useCallback(
    (efeito: EfeitoDoFundo) => {
      updateSettings({ fundoDaCamera: efeito });
      return aplicarFundo();
    },
    [aplicarFundo],
  );
  /** Os ajustes da imagem (ajusteDaCamera.ts): o processador os lê a cada quadro; aqui só se liga ou desliga o processador. */
  const setAjusteDaCamera = useCallback(
    (ajuste: AjusteDaCamera) => {
      const antes = ajusteAtivo(getSettings().ajusteDaCamera);
      updateSettings({ ajusteDaCamera: ajuste });
      if (antes !== ajusteAtivo(ajuste)) return aplicarFundo();
      return Promise.resolve();
    },
    [aplicarFundo],
  );

  /**
   * O CELULAR COMO CÂMERA (ver cameraDoCelular.ts): a imagem do celular chega por uma conexão direta e é publicada como a
   * câmera desta pessoa, cifrada como qualquer outra. Ela toma o lugar da webcam enquanto dura, e o botão da câmera a desliga.
   */
  const receptorRef = useRef<ReceptorDoCelular | null>(null);
  const faixaDoCelularRef = useRef<LocalVideoTrack | null>(null);
  const [celular, setCelular] = useState<EstadoDoReceptor | null>(null);
  // A imagem do celular, publicada ou não: FORA DE UMA CHAMADA (23/11/2026, o botão nas Configurações) ela fica guardada,
  // a prévia a mostra, e ela entra na chamada quando a pessoa entra numa.
  const [faixaDoCelular, setFaixaDoCelular] = useState<LocalVideoTrack | null>(null);
  const publicarCelular = useCallback(async () => {
    const faixa = faixaDoCelularRef.current;
    const lp = room.localParticipant;
    if (!faixa || room.state !== ConnectionState.Connected || lp.getTrackPublication(Track.Source.Camera)?.track === faixa) return;
    // A webcam sai: são duas câmeras da mesma pessoa, e quem assiste só vê uma.
    if (lp.isCameraEnabled) await lp.setCameraEnabled(false).catch(() => {});
    const antiga = lp.getTrackPublication(Track.Source.Camera)?.track;
    if (antiga) await lp.unpublishTrack(antiga).catch(() => {});
    if (faixaDoCelularRef.current !== faixa) return;
    try {
      await lp.publishTrack(faixa, { source: Track.Source.Camera });
    } catch (e) {
      console.error(e);
      reportProblem('câmera', `celular como câmera: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200));
    }
    setMedia(readLocalMedia(lp));
  }, [room]);
  const tirarFaixaDoCelular = useCallback(async () => {
    const faixa = faixaDoCelularRef.current;
    faixaDoCelularRef.current = null;
    setFaixaDoCelular(null);
    if (!faixa) return;
    await room.localParticipant.unpublishTrack(faixa).catch(() => {});
    faixa.stop();
    setMedia(readLocalMedia(room.localParticipant));
  }, [room]);
  const fecharCelular = useCallback(() => {
    receptorRef.current?.fechar();
    receptorRef.current = null;
    setCelular(null);
    void tirarFaixaDoCelular();
  }, [tirarFaixaDoCelular]);
  const abrirCelular = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    receptorRef.current?.fechar();
    const receptor = new ReceptorDoCelular(
      socket,
      (estado) => {
        if (receptorRef.current !== receptor) return;
        // Parou de propósito no celular: só apaga a câmera, sem janela nenhuma na frente.
        if (estado.fase === 'parou') return fecharCelular();
        setCelular(estado);
        if (estado.fase !== 'ao-vivo') void tirarFaixaDoCelular();
      },
      (faixaCrua) => {
        void (async () => {
          if (receptorRef.current !== receptor) return faixaCrua.stop();
          await tirarFaixaDoCelular();
          const faixa = new LocalVideoTrack(faixaCrua, undefined, true);
          faixaDoCelularRef.current = faixa;
          setFaixaDoCelular(faixa);
          await publicarCelular();
        })();
      },
    );
    receptorRef.current = receptor;
    setCelular({ fase: 'conectando' });
    void receptor.abrir();
  }, [room, tirarFaixaDoCelular, fecharCelular, publicarCelular]);
  useEffect(() => {
    // Saiu da chamada: o celular vai junto. Entrou numa com o celular já ligado (pelas Configurações): ele entra como a câmera.
    const aoEntrar = () => void publicarCelular();
    room.on(RoomEvent.Disconnected, fecharCelular).on(RoomEvent.Connected, aoEntrar);
    return () => {
      room.off(RoomEvent.Disconnected, fecharCelular).off(RoomEvent.Connected, aoEntrar);
    };
  }, [room, fecharCelular, publicarCelular]);

  const toggleCamera = useCallback(async () => {
    const lp = room.localParticipant;
    // Com o celular de câmera, o botão desliga o celular (e não liga a webcam por cima dele).
    if (faixaDoCelularRef.current || receptorRef.current) return fecharCelular();
    try {
      await lp.setCameraEnabled(!lp.isCameraEnabled);
    } catch (e) {
      console.error(e);
      const message = deviceErrorMessage(e, 'câmera');
      setError(message);
      reportProblem('câmera', message);
    }
  }, [room, fecharCelular]);

  /**
   * Som da transmissão pelo caminho do app de desktop: o Windows entrega o som do computador sem o do
   * próprio Syden, então as vozes da chamada não voltam como eco. Vai como uma faixa à parte, do tipo que
   * o LiveKit reserva para o áudio de tela — é assim que quem assiste ouve junto com a imagem.
   */
  const appAudioRef = useRef<AppAudio | null>(null);
  /**
   * O modo com que a transmissão NO AR começou. Não é o mesmo que o das configurações: trocar lá vale
   * só para a próxima, e quem mede a transmissão precisa saber o que está saindo agora.
   */
  const modoNoArRef = useRef<ScreenQuality>('standard');

  const stopAppAudio = useCallback(() => {
    const current = appAudioRef.current;
    if (!current) return;
    appAudioRef.current = null;
    void room.localParticipant.unpublishTrack(current.track).catch(console.error);
    current.stop();
  }, [room]);

  stopAppAudioRef.current = stopAppAudio;

  const startAppAudio = useCallback(async () => {
    // Travado pela moderação, o som da transmissão também fica de fora (o servidor recusaria: ver permissaoNaSala).
    if (appAudioRef.current || travadoRef.current) return;
    // (cada coisa que deixa a transmissão sem som vai para o diário da aba de saúde, com onde aconteceu)
    const aoProblema = (motivo: string) => reportProblem('transmissão', `som do app: ${motivo} · ${onde()}`.slice(0, 200));
    const audio = await captureAppAudio(aoProblema);
    if (!audio) return; // no navegador, ou sem o módulo nativo: segue o caminho antigo
    try {
      await room.localParticipant.publishTrack(audio.track, {
        source: Track.Source.ScreenShareAudio,
        // Som de jogo e de música não é voz: nada de cortar silêncio nem de mono.
        ...SOM_DA_TELA,
      });
      appAudioRef.current = audio;
    } catch (e) {
      console.error(e);
      aoProblema('a faixa de som não foi publicada: ' + (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 80));
      audio.stop();
    }
  }, [room]);

  /**
   * Põe uma tela nova por baixo da transmissão que já está no ar, sem despublicar nada.
   *
   * O seletor abre primeiro: se a pessoa desiste, o erro sobe antes de qualquer coisa mudar. A imagem
   * troca pela mesma publicação, e o som acompanha a escolha nova — troca por baixo, entra ou sai.
   * O som do app de desktop (o módulo nativo) não passa por aqui: ele não vem do seletor.
   */
  const trocarATela = useCallback(
    async (lp: LocalParticipant, noAr: LocalVideoTrack, captura: ScreenShareCaptureOptions) => {
      const novas = await lp.createScreenTracks(captura);
      const imagem = novas.find((faixa) => faixa.kind === Track.Kind.Video);
      const som = novas.find((faixa) => faixa.kind === Track.Kind.Audio);
      if (!imagem) throw new Error('A captura nova veio sem imagem.');
      // false = a faixa é do LiveKit: ele mesmo para a antiga ao trocar, e o seletor do sistema some.
      await noAr.replaceTrack(imagem.mediaStreamTrack, { userProvidedTrack: false });

      if (appAudioRef.current) {
        som?.stop(); // no app com o módulo o som vem por fora; uma faixa do seletor aqui seria a mistura
        return;
      }
      const somNoAr = lp.getTrackPublication(Track.Source.ScreenShareAudio)?.audioTrack;
      if (som && somNoAr) await somNoAr.replaceTrack(som.mediaStreamTrack, { userProvidedTrack: false });
      else if (som) await lp.publishTrack(som, { source: Track.Source.ScreenShareAudio, ...SOM_DA_TELA });
      else if (somNoAr) await lp.unpublishTrack(somNoAr);
    },
    [],
  );

  /**
   * Começa (ou troca) a transmissão. `surface` decide o que o seletor do navegador abre primeiro:
   * tela inteira, uma janela/app específico ou uma aba — janela e aba tendem a vir com áudio só daquele
   * programa; tela inteira traz o som do sistema inteiro junto (o que inclui a própria chamada, se ela
   * estiver tocando pelo alto-falante). Chamar já compartilhando troca para a tela nova.
   *
   * TROCAR NÃO DERRUBA MAIS (11/10/2026). A transmissão antiga era desligada ANTES de o seletor abrir:
   * quem desistia no seletor ficava sem transmissão nenhuma, calado, e quem assistia via a imagem sumir
   * e voltar a cada troca. Agora a imagem nova é escolhida primeiro e entra POR BAIXO da publicação que
   * já está no ar (replaceTrack): quem assiste não vê nada piscar, e desistir deixa tudo como estava.
   * O modo e o codec continuam os da transmissão no ar — mudar as Configurações vale para a próxima.
   */
  const shareScreen = useCallback(
    async (surface: 'monitor' | 'window' | 'browser') => {
      const lp = room.localParticipant;
      const noAr = lp.getTrackPublication(Track.Source.ScreenShare)?.videoTrack;
      const quality = noAr ? modoNoArRef.current : getSettings().screenQuality;
      const { preset, hints, camadas } = configDaTela(quality);
      try {
        // No app, o seletor é nosso e abre na aba que o menu pediu.
        desktopBridge?.prepararSeletor?.(surface === 'window' ? 'window' : 'screen');
        const captura = {
          contentHint: hints.contentHint,
          // "restrictOwnAudio" tira da captura o som que o PRÓPRIO Syden está tocando — as vozes da
          // chamada. ELE VAI DENTRO DE `audio`, porque é uma restrição da FAIXA de som, não uma opção
          // solta do getDisplayMedia. Estava no lugar errado, o navegador ignorava calado, e o som da
          // chamada voltava para dentro da transmissão: todo mundo se ouvia. Logo abaixo, o app
          // confere se a opção pegou de verdade, em vez de confiar.
          // Com o microfone travado pela moderação, a transmissão vai sem som: o servidor recusa o som da tela, que
          // pelo console seria um jeito de falar travado, e a recusa derrubaria a transmissão inteira.
          audio: travadoRef.current ? false : { restrictOwnAudio: true },
          systemAudio: travadoRef.current ? 'exclude' : 'include',
          selfBrowserSurface: 'exclude',
          video: { displaySurface: surface },
          preferCurrentTab: false,
          surfaceSwitching: 'include', // deixa trocar o que está sendo mostrado sem parar o compartilhamento
          resolution: preset.resolution,
        } as ScreenShareCaptureOptions;
        if (noAr) {
          await trocarATela(lp, noAr, captura);
        } else {
          // O SELETOR ABRE ANTES DE QUALQUER ESPERA (23/11/2026, relato: "InvalidStateError" no Safari). O Safari só
          // deixa abrir a escolha de tela DENTRO do clique, e a pergunta à placa sobre o codec, que vinha antes, gastava
          // o clique: ele recusava. createScreenTracks chama o getDisplayMedia já na primeira linha, sem esperar nada;
          // o codec é perguntado ao mesmo tempo, enquanto a pessoa escolhe. Depois, o mesmo que o setScreenShareEnabled
          // fazia por dentro: publicar a imagem e o som com as mesmas opções.
          const pedido = lp.createScreenTracks(captura);
          const codecPedido = escolherCodecDaTela(preset.width, preset.height, preset.encoding.maxFramerate ?? 30);
          const faixas = await pedido;
          const { codec: respondido, motivo } = await codecPedido.catch(() => ({ codec: 'vp8' as const, motivo: 'nao-deu-para-perguntar' as const }));
          // O navegador diz que não, mas a placa passou no teste deste aparelho (trocaDoCodec.ts): vale o teste.
          const provada =
            respondido === 'vp8' &&
            placaProvada(preset.height, preset.encoding.maxFramerate ?? 30, Date.now()) &&
            ofereceH264DaPlaca(RTCRtpSender.getCapabilities?.('video')?.codecs ?? []);
          const escolhido = provada ? 'h264' : respondido;
          // Alguém desta sessão não abriu o H.264 há pouco (trocaDoCodec.ts): a tela já sai em VP8, sem os 12 s pretos.
          const codec = codecDaProximaTela(escolhido, Date.now());
          codecDaTelaRef.current = codec;
          contarMotivoDoVp8(motivoDoVp8(escolhido, motivo, Date.now()));
          // Nasceu em VP8 (pela lembrança, ou porque o navegador diz que a placa não serve): a sonda mede o H.264, e é o
          // resultado dela que decide as próximas.
          if (codec === 'vp8') sondarSeFaltar();
          const opcoes = {
            // valem só para a faixa de SOM da tela (a de imagem não as lê)
            ...SOM_DA_TELA,
            screenShareEncoding: preset.encoding,
            degradationPreference: hints.degradation,
            // MEDIDO a cada transmissão: a pergunta é se o H.264 sai pela placa de vídeo nesta máquina
            // e neste tamanho (ver escolherCodec.ts). Escolher à mão existiu nas Configurações e saiu
            // em 11/10/2026: ninguém deveria precisar saber o que é um codec para transmitir.
            videoCodec: codec,
            // O VP9 PRECISA DISTO PARA MANTER AS CAMADAS. Sem o L1T3, o LiveKit publica o VP9 de tela como
            // uma camada só (o Chrome tem defeitos com VP9 de várias camadas na tela) e força o conteúdo
            // para 'motion' — e aí some a camada pequena de quem tem internet fraca e a nitidez da tela
            // parada. Com L1T3 e as camadas de sempre, cada tamanho sai como um VP9 separado, igual ao
            // VP8 (exige servidor acima da 1.13.6). Quem assiste sem VP9 recebe a reserva em VP8, que
            // o LiveKit só codifica quando alguém pede.
            ...(codec === 'vp9' && { scalabilityMode: 'L1T3' as const }),
            screenShareSimulcastLayers: camadas,
          } satisfies TrackPublishOptions;
          try {
            await Promise.all(faixas.map((faixa) => lp.publishTrack(faixa, opcoes)));
          } catch (erro) {
            for (const faixa of faixas) {
              void lp.unpublishTrack(faixa).catch(() => {});
              faixa.stop();
            }
            throw erro;
          }
          modoNoArRef.current = quality;
        }
        setTelaCompartilhada(surface);
        // O navegador diz, na própria faixa, se conseguiu tirar o som da chamada da captura. Quando não
        // conseguiu (navegador antigo, ou o tipo de tela escolhido não tem som de sistema), quem está
        // transmitindo precisa saber — senão a sala inteira se ouve e ninguém entende por quê.
        const faixaDeSom = lp.getTrackPublication(Track.Source.ScreenShareAudio)?.audioTrack?.mediaStreamTrack;
        const ajuste = faixaDeSom?.getSettings() as (MediaTrackSettings & { restrictOwnAudio?: boolean }) | undefined;
        setEcoNaTransmissao(Boolean(faixaDeSom) && ajuste?.restrictOwnAudio !== true);
        // No NAVEGADOR, a transmissão que sobe sem nenhuma faixa de som vai para o diário (o Firefox nunca entrega som de
        // tela; no Chrome e no Edge, é a caixinha "compartilhar áudio" desmarcada). No app, quem conta é o vigia do som.
        if (!desktopBridge && !faixaDeSom && !noAr) reportProblem('transmissão', `sem som: o navegador não entregou som da tela (${surface}) · ${onde()}`);

        // De onde sai "League of Legends" na lista dos outros.
        //
        // No APP, do seletor: só o processo principal do Electron conhece o título da janela, e ele o
        // manda por fora (ver desktop/src/preload.js). No NAVEGADOR isso não existe, e não é falha de
        // ninguém: o rótulo da faixa é um código interno de propósito, para uma página não conseguir
        // descobrir que programas a pessoa tem abertos. Lá sobra o tipo — "a tela", "uma janela".
        const doSeletor = desktopBridge?.telaEscolhida?.();
        const capturado = lp.getTrackPublication(Track.Source.ScreenShare)?.videoTrack?.mediaStreamTrack?.label;
        nomeDaTelaRef.current = nomeDaTransmissao(doSeletor || capturado, surface);
        // E o gênero, pelo programa dono da janela (só no app, só janela). Tela inteira: o seletor diz null.
        generoDaTelaRef.current = generoDoPrograma(desktopBridge?.programaEscolhido?.());
        if (channelRef.current !== null) {
          socketRef.current?.emit('voice:update', {
            ...readLocalMedia(lp),
            screenName: nomeDaTelaRef.current,
            screenGenero: generoDaTelaRef.current,
            screenHdr: hdrDaTelaRef.current,
          });
        }
        // A caixinha de som do seletor do app. Ligava-se a captura SEMPRE, e desmarcar não tirava o
        // som; só um app antigo, que não conta a escolha (null), segue ligando sempre. Numa troca, ela
        // vale de novo: desmarcar ao trocar desliga o som que estava indo.
        if (desktopBridge?.somEscolhido?.() !== false) await startAppAudio();
        else stopAppAudio();
      } catch (e) {
        // Fechar o seletor de tela sem escolher nada não é erro.
        if (!isCancelledPicker(e)) {
          console.error(e);
          setError(erroDaTransmissao(e));
          // O diário da aba de saúde recebe o motivo cru, com onde aconteceu: é o que permite achar a
          // causa sem pedir a quem teve o problema que abra o console.
          const nome = (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 120);
          reportProblem('transmissão', `${nome} · ${desktopBridge ? 'app' : 'navegador'} · ${onde()}`);
        }
      }
    },
    [room, startAppAudio, stopAppAudio, trocarATela],
  );

  /**
   * QUEM ASSISTE NÃO ABRIU A IMAGEM (trocaDoCodec.ts): a tela é republicada em VP8, com o mesmo modo e as mesmas
   * versões, e quem assiste a recebe sozinho (o "assistindo" é guardado por quem transmite, não pela publicação). O
   * som da tela não é tocado. Uma vez por transmissão; depois, as seguintes já saem em VP8 por algumas horas.
   */
  const trocandoCodecRef = useRef(false);
  /**
   * A troca em si, para os dois casos: o pedido de quem assiste (abaixo) e o codificador da placa que não entrega quadro
   * nenhum (a medição da transmissão, mais abaixo). `porque` é o fim da linha do diário. Devolve se começou a trocar.
   */
  const trocarTelaParaVp8Ref = useRef<(porque: string) => boolean>(() => false);
  trocarTelaParaVp8Ref.current = (porque: string) => {
      const lp = room.localParticipant;
      const faixa = lp.getTrackPublication(Track.Source.ScreenShare)?.videoTrack;
      if (!faixa || codecDaTelaRef.current === 'vp8' || trocandoCodecRef.current) return false;
      trocandoCodecRef.current = true;
      const antes = codecDaTelaRef.current;
      lembrarSoVp8(Date.now());
      void (async () => {
        try {
          const { preset, hints, camadas } = configDaTela(modoNoArRef.current);
          // UMA FAIXA NOVA, clone da mesma captura. Tirar e pôr de volta a MESMA faixa deixava estado para trás: no teste,
          // as transmissões SEGUINTES às vezes não chegavam ao Firefox (2 de 5). O clone mantém a captura viva quando a
          // antiga é parada; o filtro de HDR é posto de novo ao publicar (o efeito de LocalTrackPublished).
          if (faixa.getProcessor()) await faixa.stopProcessor().catch(() => {});
          const bruta = faixa.mediaStreamTrack.clone();
          bruta.contentHint = faixa.mediaStreamTrack.contentHint;
          const nova = new LocalVideoTrack(bruta, undefined, false);
          nova.source = Track.Source.ScreenShare;
          await lp.unpublishTrack(faixa, true);
          await lp.publishTrack(nova, {
            screenShareEncoding: preset.encoding,
            degradationPreference: hints.degradation,
            videoCodec: 'vp8',
            screenShareSimulcastLayers: camadas,
          });
          codecDaTelaRef.current = 'vp8';
          if (channelRef.current !== null) {
            socketRef.current?.emit('voice:update', {
              ...readLocalMedia(lp),
              screenName: nomeDaTelaRef.current,
              screenGenero: generoDaTelaRef.current,
              screenHdr: hdrDaTelaRef.current,
            });
          }
          reportProblem('transmissão', `tela trocada de ${antes ?? '?'} para VP8: ${porque} · ${onde()}`.slice(0, 200));
          sondarSeFaltar();
        } catch (erro) {
          reportProblem('transmissão', `a troca para VP8 falhou: ${erro instanceof Error ? erro.message : String(erro)} · ${onde()}`.slice(0, 200));
        } finally {
          trocandoCodecRef.current = false;
        }
      })();
      return true;
  };
  useEffect(() => {
    const aoReceber = (payload: Uint8Array, participante?: RemoteParticipant, _tipo?: unknown, topico?: string) => {
      if (topico !== TOPICO_DA_TROCA || !participante) return;
      let pedido: ReturnType<typeof pedidoValido> = null;
      try {
        pedido = pedidoValido(JSON.parse(new TextDecoder().decode(payload)));
      } catch {
        return;
      }
      if (!pedido || !pedidoEParaMim(pedido, room.localParticipant.identity)) return;
      trocarTelaParaVp8Ref.current(`${participante.name || participante.identity} (${pedido.onde}) não abria ${pedido.codec ?? 'a imagem'}`);
    };
    room.on(RoomEvent.DataReceived, aoReceber);
    return () => {
      room.off(RoomEvent.DataReceived, aoReceber);
    };
  }, [room]);

  const stopScreen = useCallback(async () => {
    stopAppAudio();
    await room.localParticipant.setScreenShareEnabled(false).catch(console.error);
  }, [room, stopAppAudio]);

  /** Troca microfone, alto-falante ou câmera; vale na hora e fica salvo para as próximas vezes. */
  const switchDevice = useCallback(
    async (kind: 'audioinput' | 'audiooutput' | 'videoinput', deviceId: string) => {
      const key = { audioinput: 'audioInput', audiooutput: 'audioOutput', videoinput: 'videoInput' } as const;
      updateSettings({ [key[kind]]: deviceId });
      try {
        if (deviceId || kind !== 'videoinput') {
          // 'default' é o dispositivo padrão do sistema para microfone e alto-falante.
          await room.switchActiveDevice(kind, deviceId || 'default', false);
          // A voz e o som da transmissão acima de 100% tocam por um contexto nosso, que o LiveKit não troca (voiceVolumes.ts).
          if (kind === 'audiooutput') trocarSaidaDoReforco(deviceId);
        } else {
          room.options.videoCaptureDefaults = { ...room.options.videoCaptureDefaults, deviceId: undefined };
        }
      } catch (e) {
        console.error(e);
        setError('Não foi possível trocar o dispositivo.');
      }
    },
    [room],
  );

  /** Liga ou desliga supressão de ruído e cancelamento de eco, reiniciando o microfone se ele estiver em uso. */
  const setAudioProcessing = useCallback(
    async (patch: { noiseSuppression?: boolean; echoCancellation?: boolean }) => {
      updateSettings(patch);
      // Só o cancelamento de eco vai para o navegador; a supressão é do modelo (ver audioCaptureDefaults).
      if (patch.echoCancellation !== undefined) {
        room.options.audioCaptureDefaults = { ...room.options.audioCaptureDefaults, echoCancellation: patch.echoCancellation };
      }
      const track = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
      if (!track) return;
      const wasMuted = track.isMuted;
      try {
        if (patch.echoCancellation !== undefined) {
          await track.restartTrack(room.options.audioCaptureDefaults);
          if (wasMuted) await track.mute();
        }
        // Ligar ou desligar a supressão é montar ou desmontar o modelo no caminho do microfone.
        if (patch.noiseSuppression !== undefined) await enfileirarEfeito(() => applyVoiceEffect(efeitoAtualRef.current));
      } catch (e) {
        console.error(e);
        setError('Não foi possível aplicar a configuração do microfone.');
      }
    },
    [room, applyVoiceEffect, enfileirarEfeito],
  );

  /**
   * Otimização dinâmica da transmissão. Quando falta processador ou banda, o navegador sozinho costuma
   * segurar o tamanho da imagem e deixar os quadros despencarem — o contrário do que quem assiste a um
   * jogo quer. Este efeito mede a transmissão de quatro em quatro segundos e, pela regra de nextQuality,
   * encolhe a imagem para segurar a fluidez (ou devolve a nitidez quando sobra folga).
   *
   * NO PADRÃO, A TELA PARADA PEDE NITIDEZ (11/10/2026, a pendência "Texto borrado" do CLAUDE.md). O
   * Padrão segura os quadros e sacrifica a resolução, que é o certo para jogo e o errado para site,
   * slide e planilha: o texto pequeno chegava ilegível. O modo Leve resolvia isso, mas dependia de quem
   * transmite saber escolher, e saiu. Agora a regra de proximaParada decide sozinha: imagem parada →
   * manter a resolução e 'detail'; voltou o movimento → manter os quadros e 'motion'. Com a imagem
   * parada, os degraus de tamanho ficam desligados — o texto nítido é justamente o que se quer ali.
   *
   * NO FLUIDO HÁ UM DEGRAU ANTES: sair dos 60 quadros. Isto era um aviso ("seu computador não está dando
   * conta dos 60 quadros", com um botão de mudar para 30) e virou trabalho do Syden em 11/10/2026: o
   * problema é de quem assiste, quem transmite não o vê, e não é ônus de ninguém resolvê-lo à mão. Vale
   * só para esta transmissão; a escolha nas configurações continua a mesma.
   */
  useEffect(() => {
    if (!media.screen) return;
    let quality: AutoQuality = { step: 0, comfortable: 0 };
    let base: (number | undefined)[] | null = null;
    let busy = false;
    let fluido: Fluido = { apertos: 0, em30: false };
    let parada: Parada = { paradas: 0, nitida: false };
    // A transmissão anterior, se acabou há pouco (uma queda e a volta), deixa o que aprendeu.
    const herdada = lembrancaValida(lembrancaDaTransmissao, Date.now(), modoNoArRef.current);
    if (herdada) {
      fluido = { apertos: 0, em30: herdada.em30 && modoNoArRef.current === 'smooth' };
      quality = { step: herdada.degrau, comfortable: 0 };
    }
    let herancaAplicada = herdada === null;
    let leve: Leve = LEVE_INICIAL;
    // O teto de quadros e de taxa de cada versão, para o leve devolver ao sair dele.
    let deFabrica: { fps?: number; kbps?: number }[] | null = null;
    // Para a recomendação de modo (recomendarModo.ts): o Fluido que aguentou um minuto inteiro com alguém assistindo
    // conta a favor dele na próxima vez; o que caiu para 30, contra.
    const inicio = performance.now();
    let fluidoMedido = false;
    // Quadros codificados por camada na medição anterior, e quando: é a diferença que diz se a tela
    // está parada. O framesPerSecond do navegador não serve aqui — tela parada e camada pausada dão
    // os dois zero, e só a segunda quer dizer "ninguém assistindo".
    let quadrosAntes = new Map<string, number>();
    let quandoAntes = 0;
    // O aperto que vai para o diário de saúde (ver proximoAperto, em streamStats.ts), e os bytes enviados da medição
    // anterior, para a taxa de verdade.
    let aperto: Aperto = APERTO_INICIAL;
    let bytesAntes: number | null = null;
    // O RETRATO DA TRANSMISSÃO (30/11/2026, o caso do saibot: o jogo a 60, quem assiste vendo slides, e o diário calado
    // porque nada "apertou"). Aos 60 s e aos 5 min vai ao diário onde os quadros estão: quantos a CAPTURA entrega, quantos
    // cada versão CODIFICA, quanto sai e o que o navegador diz que segura. Sem isso, cada caso pedia um print do "i".
    const RETRATOS_S = [60, 300];
    let retratosFeitos = 0;
    let fonteNoCheckAntes: number | null = null;
    // A PLACA QUE NÃO ENTREGA QUADRO NENHUM (10/12/2026, o caso do Mateus: "aparece AO VIVO, mas ninguém consegue entrar").
    // O diário dele: a captura a 29–57 q/s e as duas versões "sem tamanho, 0 q/s" em H.264 pela placa (AMDh264Encoder).
    // A transmissão é publicada e nunca sai um quadro; quem assiste não recebe nada, e por isso o pedido de troca de quem
    // assiste (trocaDoCodec.ts) não dispara. Aqui quem transmite percebe sozinho: com a captura entregando e nenhuma
    // versão ativa tendo codificado UM quadro, duas medidas seguidas (~8 s), a tela é republicada em VP8.
    let semQuadros = 0;
    // O LAÇO DO LEVE (proximoLeve, em streamStats.ts), de segundo em segundo, à parte da conferência geral de 4 s: a
    // transição para dentro e para fora do leve não pode esperar duas conferências (até 8 s de jogo a 15 quadros).
    // Ele lê os quadros que a CAPTURA entregou (media-source): o navegador só captura quando a tela muda, e é isso que
    // separa o jogo (muda sempre) da tela de Configurações (muda com o cursor). Ver telaEmMovimento.
    let quadrosDaFonteAntes: number | null = null;
    let quandoDaFonteAntes = 0;
    const medirLeve = async () => {
      if (busy || modoNoArRef.current !== 'standard') return;
      const sender = room.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.videoTrack?.sender;
      if (!sender) return;
      busy = true;
      try {
        let limitedBy: StreamStats['limitedBy'] = 'none';
        let estimativa: number | null = null;
        let quadrosDaFonte: number | null = null;
        let algumaAtiva = false;
        const somaDosTetosKbps =
          sender.getParameters().encodings?.reduce((soma, e) => soma + (e.active === false ? 0 : (e.maxBitrate ?? 0)), 0) / 1000 || 0;
        const agora = performance.now();
        (await sender.getStats()).forEach((entry: Record<string, unknown>) => {
          if (entry.type === 'media-source' && entry.kind === 'video' && typeof entry.frames === 'number') {
            quadrosDaFonte = Math.max(quadrosDaFonte ?? 0, entry.frames);
          }
          if (entry.type === 'candidate-pair' && entry.nominated && typeof entry.availableOutgoingBitrate === 'number') {
            estimativa = Math.round(entry.availableOutgoingBitrate / 1000);
          }
          if (entry.type !== 'outbound-rtp' || entry.kind !== 'video' || entry.active === false) return;
          algumaAtiva = true;
          const reason = String(entry.qualityLimitationReason ?? 'none');
          if (reason === 'cpu' || reason === 'bandwidth') limitedBy = reason;
        });
        const fonte = quadrosDaFonte as number | null;
        const quadrosDaTela =
          fonte !== null && quadrosDaFonteAntes !== null && quandoDaFonteAntes > 0 && fonte >= quadrosDaFonteAntes
            ? (fonte - quadrosDaFonteAntes) / ((agora - quandoDaFonteAntes) / 1000)
            : null;
        const medindo = algumaAtiva && quadrosDaFonteAntes !== null;
        quadrosDaFonteAntes = fonte;
        quandoDaFonteAntes = agora;
        // No site de desenvolvimento, o teste (e2e/degrau-leve.mjs) pode simular o aperto: o estrangulamento do Chrome
        // pararia também o "jogo" desenhado na página, o que não acontece com um jogo de verdade, noutro programa.
        const apertoDeTeste = import.meta.env.DEV ? (window as unknown as { apertoDeTeste?: 'cpu' }).apertoDeTeste : undefined;
        const motivo = apertoDeTeste ?? motivoDoAperto(limitedBy, estimativa, somaDosTetosKbps);
        const leveAntes = leve.ligado;
        leve = proximoLeve(leve, motivo, medindo, telaEmMovimento(quadrosDaTela, generoDaTelaRef.current !== null, leve.ligado));
        // Só no site de desenvolvimento: o teste lê quanto a tela mudou em cada medida.
        if (import.meta.env.DEV) (window as unknown as { quadrosDaTela?: unknown }).quadrosDaTela = quadrosDaTela;
        if (leve.ligado === leveAntes) return;
        const faixa = room.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.videoTrack;
        const parameters = sender.getParameters();
        base ??= parameters.encodings.map((encoding) => encoding.scaleResolutionDownBy);
        deFabrica ??= parameters.encodings.map((e) => ({ fps: e.maxFramerate, kbps: e.maxBitrate }));
        const altura = faixa?.mediaStreamTrack.getSettings().height ?? 1080;
        if (faixa) faixa.mediaStreamTrack.contentHint = leve.ligado ? 'detail' : 'motion';
        parameters.degradationPreference = leve.ligado ? 'maintain-resolution' : 'maintain-framerate';
        parameters.encodings.forEach((encoding, index) => {
          const fabrica = deFabrica?.[index];
          const reducao = base?.[index] ?? 1;
          encoding.scaleResolutionDownBy = leve.ligado ? reducaoNoLeve(reducao, altura) : reducao;
          encoding.maxFramerate = leve.ligado ? Math.min(fabrica?.fps ?? 30, FPS_DO_LEVE) : fabrica?.fps;
          encoding.maxBitrate = leve.ligado ? Math.min(fabrica?.kbps ?? Infinity, KBPS_DO_LEVE * 1000) : fabrica?.kbps;
        });
        await sender.setParameters(parameters).catch(console.error);
        // Só no site de desenvolvimento: o teste confere o que foi pedido ao codificador, e quando.
        if (import.meta.env.DEV) (window as unknown as { transmissaoNoLeve?: unknown }).transmissaoNoLeve = { ligado: leve.ligado, quando: Date.now(), quadrosDaTela, versoes: sender.getParameters().encodings.map((e) => ({ reducao: e.scaleResolutionDownBy, fps: e.maxFramerate, kbps: e.maxBitrate })), preferencia: sender.getParameters().degradationPreference };
        // Os degraus de tamanho e a nitidez da tela parada recomeçam do zero, de um lado e do outro.
        quality = { step: 0, comfortable: 0 };
        parada = { paradas: 0, nitida: false };
      } finally {
        busy = false;
      }
    };

    const check = async () => {
      if (busy) return;
      const sender = room.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.videoTrack?.sender;
      if (!sender) return;
      busy = true;
      try {
        if (!herancaAplicada && modoNoArRef.current !== 'custom') {
          herancaAplicada = true;
          const parameters = sender.getParameters();
          base ??= parameters.encodings.map((encoding) => encoding.scaleResolutionDownBy);
          if (quality.step > 0) {
            parameters.degradationPreference = 'maintain-framerate';
            parameters.encodings.forEach((encoding, index) => {
              encoding.scaleResolutionDownBy = (base?.[index] ?? 1) * SCALE_STEPS[quality.step];
            });
          }
          if (fluido.em30) {
            const grande = parameters.encodings[parameters.encodings.length - 1];
            if (grande) {
              grande.maxFramerate = 30;
              grande.maxBitrate = SCREEN_PRESETS.standard.encoding.maxBitrate;
            }
          }
          await sender.setParameters(parameters).catch(console.error);
        }
        let fps = 0;
        let limitedBy: StreamStats['limitedBy'] = 'none';
        const quadrosAgora = new Map<string, number>();
        let quadrosNoIntervalo: number | null = null;
        const agora = performance.now();
        // Para a linha do diário: a maior camada ativa, o codec dela, os bytes enviados e a estimativa da internet.
        let maior: Record<string, unknown> | null = null;
        let bytes = 0;
        let estimativa: number | null = null;
        let fonteAgora: number | null = null;
        let fonteFps: number | null = null;
        const versoes: { rid: string; w: number; h: number; quadros: number; bytes: number; ativa: boolean }[] = [];
        const codecs = new Map<string, string>();
        // A soma dos tetos das versões ligadas: com a internet estimada acima dela, "banda" é o teto (motivoDoAperto).
        const somaDosTetosKbps =
          sender.getParameters().encodings?.reduce((soma, e) => soma + (e.active === false ? 0 : (e.maxBitrate ?? 0)), 0) / 1000 || 0;
        const relatorio = await sender.getStats();
        relatorio.forEach((entry: Record<string, unknown>) => {
          if (entry.type === 'media-source' && entry.kind === 'video' && typeof entry.frames === 'number') fonteAgora = Math.max(fonteAgora ?? 0, entry.frames);
          if (entry.type === 'media-source' && entry.kind === 'video' && typeof entry.framesPerSecond === 'number') fonteFps = Math.max(fonteFps ?? 0, entry.framesPerSecond);
          if (entry.type === 'codec' && typeof entry.mimeType === 'string') codecs.set(String(entry.id), entry.mimeType.replace(/^video\//i, '').toUpperCase());
          if (entry.type === 'candidate-pair' && entry.nominated && typeof entry.availableOutgoingBitrate === 'number') {
            estimativa = Math.round(entry.availableOutgoingBitrate / 1000);
          }
        });
        relatorio.forEach((entry: Record<string, unknown>) => {
          if (entry.type !== 'outbound-rtp' || entry.kind !== 'video') return;
          fps = Math.max(fps, Number(entry.framesPerSecond ?? 0));
          versoes.push({ rid: String(entry.rid ?? entry.ssrc ?? ''), w: Number(entry.frameWidth ?? 0), h: Number(entry.frameHeight ?? 0), quadros: Number(entry.framesEncoded ?? 0), bytes: Number(entry.bytesSent ?? 0), ativa: entry.active !== false });
          if (entry.active === false) return; // camada pausada (ninguém assistindo): não diz nada da tela
          const reason = String(entry.qualityLimitationReason ?? 'none');
          if (reason === 'cpu' || reason === 'bandwidth') limitedBy = reason;
          bytes += Number(entry.bytesSent ?? 0);
          if (!maior || Number(entry.frameHeight ?? 0) > Number(maior.frameHeight ?? 0)) maior = entry;
          const camada = String(entry.rid ?? entry.ssrc ?? '');
          const quadros = Number(entry.framesEncoded ?? 0);
          quadrosAgora.set(camada, quadros);
          const antes = quadrosAntes.get(camada);
          if (antes !== undefined) quadrosNoIntervalo = Math.max(quadrosNoIntervalo ?? 0, quadros - antes);
        });
        const segundos = (agora - quandoAntes) / 1000;
        const decorrido = (agora - inicio) / 1000;
        // A diferença dos contadores é a medida certa; se ela não serve (a captura recomeçou e o contador voltou), fica o
        // framesPerSecond da própria fonte. O retrato de 01:19 do saibot saiu com "-10 q/s" por isso.
        const fonteNoIntervalo =
          fonteAgora !== null && fonteNoCheckAntes !== null && quandoAntes > 0 && fonteAgora >= fonteNoCheckAntes
            ? (fonteAgora - fonteNoCheckAntes) / segundos
            : fonteFps;
        if (retratosFeitos < RETRATOS_S.length && decorrido >= RETRATOS_S[retratosFeitos] && quandoAntes > 0) {
          retratosFeitos++;
          const porVersao = versoes
            .map((v) => {
              const antes = quadrosAntes.get(v.rid);
              const q = antes !== undefined && v.quadros >= antes ? Math.round((v.quadros - antes) / segundos) : '?';
              // sem quadro codificado ainda, o navegador não diz o tamanho
              const tamanho = v.w > 0 ? `${v.w}×${v.h}` : 'sem tamanho';
              return `${v.rid} ${tamanho} ${v.ativa ? q + ' q/s' : 'pausada'}`;
            })
            .join(', ');
          const primeira = (maior ?? null) as Record<string, unknown> | null;
          const linhaDoRetrato = [
              `retrato aos ${Math.round(decorrido)} s`,
              `captura ${fonteNoIntervalo !== null ? Math.round(fonteNoIntervalo) : '?'} q/s`,
              porVersao,
              `limite ${limitedBy}`,
              `estima ${estimativa ?? '?'} kbps`,
              [primeira ? codecs.get(String(primeira.codecId ?? '')) : null, primeira?.powerEfficientEncoder === true ? 'placa' : primeira?.powerEfficientEncoder === false ? 'processador' : null].filter(Boolean).join(' '),
              modoNoArRef.current === 'smooth' ? (fluido.em30 ? 'Fluido em 30' : 'Fluido') : modoNoArRef.current === 'custom' ? 'Personalizado' : leve.ligado ? 'Padrão, no leve' : parada.nitida ? 'Padrão, nítida' : 'Padrão',
              generoDaTelaRef.current ? 'jogo: ' + generoDaTelaRef.current : 'jogo: não reconhecido',
            ].join(' · ');
          // No app a partir da 0.1.14, o retrato diz também quanto o próprio Syden gasta (medido em 2 s; ver
          // desktop/src/metricas.js), numa linha à parte: o servidor corta cada linha em 200 caracteres, e o retrato já
          // chega perto disso. Com o app antigo ou no navegador, só o retrato.
          reportProblem('transmissão', linhaDoRetrato);
          const segundoDoRetrato = Math.round(decorrido);
          void desktopBridge
            ?.uso?.()
            .then((uso) => {
              if (uso) reportProblem('transmissão', `uso aos ${segundoDoRetrato} s: ${resumoDoUso(uso)}`);
            })
            .catch(() => {});
        }
        {
          const ativas = versoes.filter((v) => v.ativa);
          const nadaSai = ativas.length > 0 && ativas.every((v) => v.quadros === 0) && (fonteNoIntervalo ?? 0) >= 5;
          semQuadros = nadaSai ? semQuadros + 1 : 0;
          if (semQuadros >= 2 && codecDaTelaRef.current !== 'vp8') {
            semQuadros = 0;
            const codificador = [...codecs.values()].join('/') || codecDaTelaRef.current || '?';
            if (trocarTelaParaVp8Ref.current(`o codificador (${codificador}) não entregou nenhum quadro em ${Math.round(decorrido)} s`)) {
              lembrarPlacaSemQuadros(Date.now());
            }
          }
        }
        fonteNoCheckAntes = fonteAgora;
        const fpsCodificado = quadrosNoIntervalo !== null && quandoAntes > 0 ? quadrosNoIntervalo / segundos : null;
        const kbps = bytesAntes !== null && quandoAntes > 0 && bytes >= bytesAntes ? Math.round(((bytes - bytesAntes) * 8) / segundos / 1000) : null;
        quadrosAntes = quadrosAgora;
        quandoAntes = agora;
        bytesAntes = bytes;

        const motivo = motivoDoAperto(limitedBy, estimativa, somaDosTetosKbps);
        lembrancaDaTransmissao = { quando: Date.now(), modo: modoNoArRef.current, em30: fluido.em30, degrau: quality.step };
        const contado = proximoAperto(aperto, motivo, fpsCodificado !== null);
        aperto = contado.aperto;
        const camada = maior as Record<string, unknown> | null;
        if (contado.registrar && camada && aperto.motivo) {
          reportProblem(
            'transmissão',
            resumoDoAperto({
              motivo: aperto.motivo,
              segundos: (aperto.seguidas * SCREEN_CHECK_MS) / 1000,
              largura: Number(camada.frameWidth ?? 0),
              altura: Number(camada.frameHeight ?? 0),
              fps: fpsCodificado ?? fps,
              kbps,
              estimativaKbps: estimativa,
              codec: codecs.get(String(camada.codecId ?? '')) ?? null,
              naPlaca: typeof camada.powerEfficientEncoder === 'boolean' ? camada.powerEfficientEncoder : null,
              codificador: typeof camada.encoderImplementation === 'string' ? camada.encoderImplementation : null,
              modo: modoNoArRef.current === 'smooth' ? 'Fluido' : modoNoArRef.current === 'custom' ? 'Personalizado' : leve.ligado ? 'Padrão, no leve' : 'Padrão',
            }),
          );
        }

        // NO PERSONALIZADO, o Syden não muda nada: quem transmite escolheu justamente para corrigir uma decisão errada dele
        // (telaPersonalizada.ts). O diário, acima, continua contando os apertos.
        if (modoNoArRef.current === 'custom') return;

        if (modoNoArRef.current === 'smooth' && !fluido.em30) {
          fluido = proximoFluido(fluido, { fps, limitedBy });
          if (fps > 0) fluidoMedido = true;
          if (fluido.em30) {
            lembrarDoFluido('caiu');
            // Só a camada grande, que é a última: a pequena já sai a 30 e com a taxa dela.
            const parameters = sender.getParameters();
            const grande = parameters.encodings[parameters.encodings.length - 1];
            if (grande) {
              grande.maxFramerate = 30;
              grande.maxBitrate = SCREEN_PRESETS.standard.encoding.maxBitrate;
            }
            await sender.setParameters(parameters).catch(console.error);
          }
          return; // os degraus de tamanho só depois dos 30: a 60 a medida deles não vale
        }

        if (modoNoArRef.current === 'standard') {
          // No leve, quem decide é o laço dele (medirLeve); os degraus de tamanho e a nitidez da tela parada ficam quietos.
          if (leve.ligado) return;
          const seguinte = proximaParada(parada, fpsCodificado, limitedBy !== 'none');
          if (seguinte.nitida !== parada.nitida) {
            const faixa = room.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.videoTrack;
            if (faixa) faixa.mediaStreamTrack.contentHint = seguinte.nitida ? 'detail' : 'motion';
            const parameters = sender.getParameters();
            parameters.degradationPreference = seguinte.nitida ? 'maintain-resolution' : 'maintain-framerate';
            if (seguinte.nitida) {
              // Nitidez é o tamanho cheio: desfaz o que os degraus tinham encolhido.
              base ??= parameters.encodings.map((encoding) => encoding.scaleResolutionDownBy);
              parameters.encodings.forEach((encoding, index) => {
                encoding.scaleResolutionDownBy = base?.[index] ?? 1;
              });
              quality = { step: 0, comfortable: 0 };
            }
            await sender.setParameters(parameters).catch(console.error);
          }
          parada = seguinte;
          if (parada.nitida) return; // parada, os degraus de tamanho ficam quietos
        }

        const next = nextQuality(quality, { fps, limitedBy: motivo, captura: fonteNoIntervalo });
        if (next.step !== quality.step) {
          const parameters = sender.getParameters();
          // Guarda a proporção original de cada camada: com simulcast elas já nascem em tamanhos diferentes.
          base ??= parameters.encodings.map((encoding) => encoding.scaleResolutionDownBy);
          parameters.degradationPreference = 'maintain-framerate';
          parameters.encodings.forEach((encoding, index) => {
            encoding.scaleResolutionDownBy = (base?.[index] ?? 1) * SCALE_STEPS[next.step];
          });
          await sender.setParameters(parameters).catch(console.error);
        }
        quality = next;
      } finally {
        busy = false;
      }
    };

    const timer = setInterval(() => void check(), SCREEN_CHECK_MS);
    const timerDoLeve = setInterval(() => void medirLeve(), MEDIDA_DO_LEVE_MS);
    return () => {
      clearInterval(timer);
      clearInterval(timerDoLeve);
      if (modoNoArRef.current === 'smooth' && fluidoMedido && !fluido.em30 && performance.now() - inicio >= 60_000) lembrarDoFluido('aguentou');
    };
  }, [media.screen, room]);

  // Avisa "Você está silenciado!" quando a pessoa fala com o microfone mudo, como no Discord. O LiveKit
  // para de mandar áudio ao mutar, então isto ouve um microfone à parte, só para medir o volume da voz —
  // não é o mesmo fluxo que vai para a chamada.
  const MUTED_TALK_THRESHOLD = 0.045;
  const MUTED_TALK_SUSTAIN_MS = 250;
  const MUTED_TALK_COOLDOWN_MS = 4000;
  const MUTED_TALK_BANNER_MS = 3500;
  useEffect(() => {
    if (channelId === null || !media.muted) {
      setMutedWarning(false);
      return;
    }
    let cancelled = false;
    let relogioDoMudo: ReturnType<typeof setInterval> | undefined;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let aboveSince: number | null = null;
    let lastWarnAt = 0;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    (async () => {
      try {
        // UMA CÓPIA DA FAIXA QUE JÁ ESTÁ ABERTA, e não um segundo microfone (auditoria de desempenho, 15/11/2026). O
        // getUserMedia de antes abria outra captura, com o cancelamento de eco e a supressão do navegador rodando em dobro
        // a partida inteira de quem joga no mudo. O mudo do LiveKit só desliga (enabled = false) a faixa crua; a cópia
        // tem o próprio "ligado", vem do mesmo dispositivo e já processada. Sem faixa (entrou no mudo), o caminho antigo.
        const crua = faixaCruaDoMicrofone(room);
        if (crua) {
          const copia = crua.clone();
          copia.enabled = true;
          stream = new MediaStream([copia]);
        } else
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { deviceId: getSettings().audioInput || undefined, echoCancellation: true, noiseSuppression: true },
          });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        ctx = new AudioContext();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (const v of data) {
            const d = v - 128;
            sum += d * d;
          }
          const level = Math.sqrt(sum / data.length) / 128;
          const now = Date.now();
          if (level > MUTED_TALK_THRESHOLD) {
            aboveSince ??= now;
            if (now - aboveSince > MUTED_TALK_SUSTAIN_MS && now - lastWarnAt > MUTED_TALK_COOLDOWN_MS) {
              lastWarnAt = now;
              setMutedWarning(true);
              clearTimeout(hideTimer);
              hideTimer = setTimeout(() => setMutedWarning(false), MUTED_TALK_BANNER_MS);
            }
          } else {
            aboveSince = null;
          }
        };
        // Num relógio de 50 ms, e NÃO a cada quadro (14/11/2026, relato: FPS baixo no LoL). O app desliga o freio de
        // segundo plano (backgroundThrottling: false), então um requestAnimationFrame aqui acordava o Syden a cada quadro
        // do monitor (144, 240 vezes por segundo) durante a partida inteira de quem joga no mudo. 50 ms bastam aos 250 ms.
        relogioDoMudo = setInterval(tick, 50);
      } catch {
        // Sem acesso a um segundo fluxo do microfone aqui: só não há como avisar, nada quebra.
      }
    })();

    return () => {
      cancelled = true;
      clearInterval(relogioDoMudo);
      clearTimeout(hideTimer);
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
    };
  }, [channelId, media.muted, room]);

  /**
   * "NINGUÉM ME OUVE" SEM NENHUM AVISO: o microfone abre, a voz é publicada, e o que sai é silêncio.
   *
   * Relato de 03/10/2026, no Chrome: a pessoa falava, os amigos não ouviam, e sair e entrar de novo não
   * resolvia. As causas desse tipo são do aparelho, e por isso sobrevivem a reentrar: o Chrome
   * escolhendo a entrada errada (uma virtual, a "Mixagem estéreo", um fone desligado), o microfone mudo
   * no Windows, a chave de mudo do próprio fone. Para quem fala está tudo certo na tela — o ícone verde,
   * nenhum erro — e é isso que este detector desfaz.
   *
   * O NÚMERO VEM DO NAVEGADOR, das estatísticas da conexão (`media-source`): a energia do som que ENTRA
   * pelo microfone, antes de codificar. Microfone de verdade nunca dá zero, nem numa sala quieta —
   * sempre há o chiado do próprio aparelho. Zero absoluto por 20 segundos seguidos é aparelho que não
   * está mandando som nenhum. Por isso o limiar é o zero, e não "baixo": baixo é só alguém calado.
   *
   * E o caso vai para o diário de saúde, com o nome do dispositivo, para da próxima vez se saber a
   * causa em vez de adivinhar.
   */
  const [microfoneSemSom, setMicrofoneSemSom] = useState(false);
  useEffect(() => {
    if (channelId === null || media.muted) {
      setMicrofoneSemSom(false);
      return;
    }
    const SEGUNDOS_ATE_AVISAR = 20;
    let energiaAnterior: number | null = null;
    let silencioDesde: number | null = null;
    let avisado = false;
    let contado = false;
    const olhar = async () => {
      const faixa = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track;
      const transmissor = faixa?.sender;
      if (!faixa || !transmissor || faixa.isMuted) return;
      let energia: number | null = null;
      let nivel = 0;
      try {
        (await transmissor.getStats()).forEach((r) => {
          if (r.type === 'media-source' && r.kind === 'audio') {
            energia = typeof r.totalAudioEnergy === 'number' ? r.totalAudioEnergy : null;
            nivel = typeof r.audioLevel === 'number' ? r.audioLevel : 0;
          }
        });
      } catch {
        return;
      }
      if (energia === null) return; // navegador que não informa: sem dado, sem aviso
      const mudo = energiaAnterior !== null && energia === energiaAnterior && nivel === 0;
      energiaAnterior = energia;
      if (!mudo) {
        silencioDesde = null;
        if (avisado) setMicrofoneSemSom(false);
        avisado = false;
        return;
      }
      silencioDesde ??= Date.now();
      if (!avisado && Date.now() - silencioDesde >= SEGUNDOS_ATE_AVISAR * 1000) {
        avisado = true;
        setMicrofoneSemSom(true);
        if (!contado) {
          contado = true;
          const nome = faixa.mediaStreamTrack?.label || 'sem nome';
          reportProblem('microfone', `aberto mas mandando silêncio absoluto há ${SEGUNDOS_ATE_AVISAR} s — dispositivo: ${nome}`);
        }
      }
    };
    const relogio = setInterval(() => void olhar(), 2000);
    return () => clearInterval(relogio);
  }, [channelId, media.muted, room]);

  /** Liga o microfone de novo depois de um bloqueio — pelo botão ou sozinho, quando a permissão muda. */
  const tentarMicrofoneDeNovo = useCallback(async () => {
    if (channelRef.current === null || travadoRef.current) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(true);
      setMicrofoneBloqueado(null);
      updateSettings({ startMuted: false });
      setWantMuted(false);
      sounds.unmute();
    } catch (e) {
      setMicrofoneBloqueado(motivoDoBloqueio(e) ?? 'navegador');
    }
    const estado = readLocalMedia(room.localParticipant);
    setMedia(estado);
    socketRef.current?.emit('voice:update', { ...estado, deafened: deafenedRef.current });
  }, [room]);

  /**
   * LIBEROU, VOLTOU. Com o microfone bloqueado, o navegador avisa quando a permissão muda — e aí o
   * Syden tenta de novo sozinho. Sem isto, a pessoa liberava no ícone do endereço e continuava sem
   * voz, porque ninguém pedia o microfone outra vez: era preciso adivinhar que tinha de sair e entrar.
   */
  useEffect(() => {
    if (channelId === null) {
      setMicrofoneBloqueado(null);
      return;
    }
    if (microfoneBloqueado !== 'navegador' || !navigator.permissions?.query) return;
    let status: PermissionStatus | null = null;
    let vivo = true;
    navigator.permissions
      .query({ name: 'microphone' as PermissionName })
      .then((s) => {
        if (!vivo) return;
        status = s;
        s.onchange = () => s.state === 'granted' && void tentarMicrofoneDeNovo();
      })
      .catch(() => {});
    return () => {
      vivo = false;
      if (status) status.onchange = null;
    };
  }, [channelId, microfoneBloqueado, tentarMicrofoneDeNovo]);

  /**
   * O PING (ver ping.ts), lido a cada 2 s enquanto há chamada. Qualquer faixa serve, minha ou de outra pessoa: todas vão
   * ao mesmo servidor de voz. Sozinho na sala e mudo não há faixa nenhuma, e vale o ping do canal de sinalização.
   * O número vai para fora do useVoice (definirPing, ver ping.ts): como estado daqui, redesenhava o app inteiro a cada 2 s.
   */
  useEffect(() => {
    if (channelId === null) {
      definirPing(null);
      return;
    }
    let vivo = true;
    let ultimaMedida = 0;
    const medir = async () => {
      // Sem foco, uma medida a cada 10 s: o número continua à vista no segundo monitor, mas pedir as estatísticas de
      // todas as faixas a cada 2 s com o jogo na frente é trabalho que ninguém está olhando.
      if (!document.hasFocus() && Date.now() - ultimaMedida < 10_000) return;
      ultimaMedida = Date.now();
      const faixas = [
        ...[...room.localParticipant.trackPublications.values()].map((p) => p.track),
        ...[...room.remoteParticipants.values()].flatMap((pessoa) => [...pessoa.trackPublications.values()].map((p) => p.track)),
      ];
      let ms: number | null = null;
      for (const faixa of faixas) {
        if (!faixa) continue;
        try {
          ms = pingDoRelatorio(await faixa.getRTCStatsReport());
        } catch {
          ms = null;
        }
        if (ms !== null) break;
      }
      if (ms === null && room.engine.client.rtt > 0) ms = Math.round(room.engine.client.rtt);
      if (vivo) definirPing(ms);
    };
    void medir();
    const relogio = window.setInterval(() => void medir(), 2000);
    return () => {
      vivo = false;
      window.clearInterval(relogio);
    };
  }, [channelId, room]);

  return {
    room,
    channelId,
    connecting,
    // Fora de uma sala, o que vale é a escolha guardada (a pessoa pode se silenciar antes de entrar).
    media: channelId === null ? { ...media, muted: wantMuted } : media,
    deafened: channelId === null ? wantDeafened : deafened,
    error,
    mutedWarning,
    microfoneSemSom,
    microfoneBloqueado,
    microfoneTravado,
    /** A partida desligou o microfone: 'noite' ou 'fora' (o Lobisomem), ou null. */
    silencioDoJogo,
    tentarMicrofoneDeNovo,
    clearError: () => setError(null),
    join,
    leave,
    /** Chama alguém da comunidade para a sala em que você está (ver 'voice:convidar' em server/src/realtime.ts). */
    convidar: (userId: number) =>
      new Promise<boolean>((resolver) => {
        if (!socketRef.current) return resolver(false);
        socketRef.current.timeout(10_000).emit('voice:convidar', { userId }, (falhou: Error | null, r?: { ok: boolean }) => resolver(!falhou && !!r?.ok));
      }),
    toggleMute,
    toggleDeafen,
    toggleCamera,
    /** O celular como câmera: o passo de agora (null sem celular), abrir o QR code e fechar. */
    celular,
    /** A imagem do celular, também fora de uma chamada (a prévia das Configurações a mostra). */
    faixaDoCelular,
    abrirCelular,
    fecharCelular,
    setFundoDaCamera,
    setFiltroHdr,
    setAjusteDaCamera,
    shareScreen,
    stopScreen,
    switchDevice,
    setAudioProcessing,
    ecoNaTransmissao,
    telaCompartilhada,
    disparoVisual,
    mandarEfeitoVisual,
    assistindo,
    assistir,
    /** O vídeo desta pessoa está fechado para mim (sou menor com "assistir só de amigos", e ela não é amiga). */
    videoBloqueado: (identity: string) =>
      !!protecaoRef.current?.regras.assistirSoAmigos && !protecaoRef.current.amigos.has(identity),
    recentSounds,
    playSound,
    /** O balão de reação de cada pessoa agora (pela identidade do LiveKit), e reagir. */
    reacoes,
    reagir,
    stopSounds,
    karaoke,
    comandarKaraoke,
    voiceEffect,
    setVoiceEffect,
    /** O código de segurança da chamada de ponta a ponta; null fora dela (ou numa sala sem cifra). */
    codigoDeSeguranca,
  };
}
