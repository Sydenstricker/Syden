// Recursos que só existem quando o site roda dentro do app de desktop (ver desktop/src/preload.js).

export interface UsoDoSyden {
  /** Núcleos ocupados pelo Syden inteiro (1 = um núcleo inteiro). */
  nucleos: number;
  /** A fração da máquina (nucleos / núcleos lógicos). */
  maquina: number;
  nucleosDaMaquina: number;
  /** Núcleos por grupo: 'página', 'placa', 'principal', 'ruído', 'fundo da câmera', 'som', 'rede'… */
  grupos: Record<string, number>;
  memoriaMb: number;
  monitor: { largura: number; altura: number; escala: number; hz: number | null; monitores: number } | null;
}

/** A linha do diário: "Syden 6% da máquina (16 núcleos): página 0,9, placa 0,3 · 1200 MB · monitor 2560×1440 a 144 Hz". */
export function resumoDoUso(u: UsoDoSyden): string {
  const n = (x: number) => x.toFixed(1).replace('.', ',');
  const grupos = Object.entries(u.grupos)
    .filter(([, v]) => v >= 0.05)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5) // a linha do diário tem 200 caracteres
    .map(([k, v]) => `${k} ${n(v)}`)
    .join(', ');
  const partes = [
    `Syden ${Math.round(u.maquina * 100)}% da máquina (${n(u.nucleos)} de ${u.nucleosDaMaquina} núcleos${grupos ? ': ' + grupos : ''})`,
    `${u.memoriaMb} MB`,
  ];
  const m = u.monitor;
  if (m) partes.push(`monitor ${m.largura}×${m.altura}${m.hz ? ` a ${m.hz} Hz` : ''}${m.escala !== 1 ? `, escala ${String(m.escala).replace('.', ',')}` : ''}${m.monitores > 1 ? `, ${m.monitores} monitores` : ''}`);
  return partes.join(' · ');
}

interface DesktopBridge {
  focus(): void;
  /**
   * Pisca o ícone na barra de tarefas (true) ou para (false), sem trazer a janela nem tirar o foco de onde está. Só nos
   * apps a partir de 09/11/2026: os anteriores não têm, e a ligação chega só com a notificação.
   */
  piscar?(ligado: boolean): void;
  onShortcut(callback: (action: 'mute' | 'deafen') => void): () => void;
  /**
   * Avisa quando a janela do Syden sai da vista (minimizada, na bandeja, coberta por um jogo em tela cheia) e quando
   * volta. Só nos apps a partir de 14/11/2026 (desktop/src/a-vista.js). Devolve como parar de escutar.
   */
  /** A versão do app ("0.1.11"); só nos apps a partir da 0.1.11 (antes, undefined). */
  versao?: string;
  aoMudarAVista?(callback: (aVista: boolean, motivo?: { motivo: 'minimizado' | 'escondido' | 'coberto'; exe?: string } | null) => void): () => void;
  /**
   * Quanto o Syden gasta do computador, medido em 2 s (desktop/src/metricas.js). Só nos apps a partir da 0.1.14; null
   * se quem pede não é a janela principal.
   */
  uso?(): Promise<UsoDoSyden | null>;
  /** Abre um endereço no navegador do sistema, fora do app. */
  abrirFora?(url: string): void;
  /** Avisa quando a pessoa volta do Google pelo endereço syden://. Devolve como parar de escutar. */
  aoVoltarDaEntrada?(callback: (url: string) => void): () => void;
  /** Os idiomas preferidos do sistema, em ordem. No navegador isto não existe: lá vale navigator.languages. */
  idiomasDoSistema?(): string[];
  /** A faixa de idade que o Windows informa e se foi verificada (ver idadeDoWindows.ts). Só no app a partir da 0.1.9. */
  faixaDeIdade?(): Promise<{ motivo: string; verificacao: string; faixa: { menor: number; maior: number | null } | null }>;
  /** O título da janela escolhida no seletor do app ("League of Legends"), ou null. */
  telaEscolhida?(): string | null;
  /** Se a caixinha "compartilhar áudio" ficou marcada no seletor do app. null = app que não conta. */
  somEscolhido?(): boolean | null;
  /** O programa dono da janela escolhida ("dota2.exe"), só para o gênero do jogo (generoDoJogo.ts). */
  programaEscolhido?(): string | null;
  /** A aba em que o seletor do app abre no próximo pedido de captura. */
  prepararSeletor?(tipo: 'screen' | 'window'): void;
  /** O Modo LAN com emuladores: o comando do amigo vira teclas na janela escolhida (desktop/src/comando-lan.js). */
  lan?: {
    disponivel(): Promise<boolean>;
    armar(aviso: string): Promise<{ ok: true; naFrente: boolean } | { erro: 'origem' | 'modulo' | 'janela' | 'syden' | 'atalho' }>;
    teclas(lista: string[]): void;
    desarmar(): Promise<void>;
    aoDesarmar(fn: (motivo: string) => void): () => void;
  };
  /** Pinta a barra de título do app (desenhada pelo Windows) com as cores do tema. */
  setTitleBarTheme?(cores: { color: string; symbolColor: string }): void;
  /**
   * Põe o número vermelho sobre o ícone na barra de tarefas. O desenho vai pronto (data URL) porque
   * quem sabe desenhar é o navegador; o processo principal só o coloca sobre o ícone. `null` limpa.
   */
  setBadge?(quantas: number, selo: string | null): void;
  /**
   * Desenha quem está na chamada por cima do jogo. Lista vazia esconde a janelinha.
   *
   * Só existe no app: no navegador não há como pôr nada por cima de outro programa, e é por isso que
   * o ajuste na tela some quando o Syden roda numa aba.
   */
  /**
   * Supressão de ruído nativa (DPDFNet), só no app. abrir() faz uma MessagePort chegar à página por
   * window.postMessage('syden-ruido-porta') — ver desktop/src/preload.js e microfone.ts.
   */
  ruido?: {
    disponivel(): Promise<boolean>;
    abrir(): void;
  };
  /** O recorte de fundo das figurinhas (BiRefNet nativo, desde 04/11/2026; ver desktop/src/recorte). Versões antigas do app não têm. */
  recorte?: {
    disponivel(): Promise<boolean>;
    preparar(): Promise<boolean>;
    recortar(pixels: Uint8Array): Promise<Uint8Array>;
  };
  /**
   * O fundo da câmera (PP-HumanSeg nativo, desde 16/11/2026; ver desktop/src/fundo-camera e fundoDaCamera.ts). abrir() faz uma
   * MessagePort chegar à página por window.postMessage('syden-fundo-camera-porta'). Versões antigas do app não têm.
   */
  fundoCamera?: {
    disponivel(): Promise<boolean>;
    abrir(): void;
  };
  /** Som do computador sem o do próprio Syden; só existe no Windows, com o módulo nativo. */
  screenAudio?: {
    available(): Promise<boolean>;
    /** { porta: true } só é atendido pelos apps a partir de 17/10/2026; os anteriores ignoram e respondem sem `porta`. */
    start(opcoes?: { porta: boolean }): Promise<{ ok: boolean; source: 'native' | 'fake' | null; porta?: boolean }>;
    stop(): void;
    onChunk(callback: (pcm: Float32Array) => void): () => void;
    /** Só nos apps a partir de 17/10/2026: a captura morreu no meio, religou ou desistiu. */
    onAviso?(callback: (motivo: string) => void): () => void;
  };
}

/**
 * A ponte com o app de desktop. `undefined` no navegador — e também no Node.
 *
 * O `typeof window === 'undefined'` NÃO É ZELO EXCESSIVO. Esta linha roda no CARREGAMENTO do módulo,
 * então qualquer arquivo que importe este (direta ou indiretamente) deixa de poder ser importado num
 * teste de Node — ele estoura em `window is not defined` antes da primeira asserção. Foi o que
 * aconteceu ao traduzir os erros do servidor: `api.ts` passou a importar o i18n, que importa este
 * arquivo, e QUATRO suítes que nunca souberam da existência do desktop pararam de rodar.
 */
export const desktopBridge: DesktopBridge | undefined =
  typeof window === 'undefined' ? undefined : (window as unknown as { sydenDesktop?: DesktopBridge }).sydenDesktop;

export const SHORTCUT_LABELS = { mute: 'Ctrl + Alt + M', deafen: 'Ctrl + Alt + D' };
