/**
 * O MODO LAN (04/12/2026; o servidor em server/src/modo-lan.ts e server/src/stun.ts, que explicam o desenho).
 *
 * Hoje ele MEDE: dois amigos ligam os computadores direto (WebRTC de um ao outro, sem passar pelo servidor na Alemanha)
 * e a tela diz por onde a ligação saiu (IPv6, IPv4 pelo roteador, ou não saiu), o atraso de ida e volta e quanto dá para
 * mandar de um ao outro. É o primeiro degrau do "jogar cooperativo local pela internet": se não liga direto, ou liga com
 * atraso alto, o resto não vale a pena.
 *
 * SEM RELAY (TURN): se a ligação direta não sai, o resultado é "não conectou", que é exatamente o que se quer saber.
 *
 * O MICROFONE SÓ DESTRAVA O ENDEREÇO: sem permissão de microfone ou câmera, o navegador esconde o endereço real do
 * computador atrás de um nome ".local", que não funciona pela internet. A página pede o microfone, solta na hora e não
 * grava nada; sem ele, a medida segue, mas a ligação direta quase sempre falha.
 */
import type { Socket } from 'socket.io-client';
import { api } from './api';
import { type Controle, definirControleRemoto } from './controleDosJogos';
import { ondeRoda } from './ondeRoda';
import { opusEstereo, somDaPagina, type SomDoJogo } from './somDoLan';

export type Papel = 'dono' | 'convidado';
/** O que se joga junto: a Corrida do Syden (o comando entra na página) ou a janela de um emulador (o comando vira teclas). */
export type TipoDoJogo = 'corrida' | 'emulador';

export interface Resultado {
  direto: boolean;
  /** Por onde a ligação saiu: 'ipv6', 'ipv4' (com o endereço que o STUN deu, pelo roteador), 'rede' (a mesma casa). */
  via: 'ipv6' | 'ipv4' | 'rede' | null;
  protocolo: string;
  rttMediana: number | null;
  rttP95: number | null;
  variacao: number | null;
  perdidos: number | null;
  /**
   * Do dono ao convidado, em Mbps. É um PISO: o canal de dados do navegador para em ~12 Mbps mesmo dentro do mesmo
   * computador (medido em 04/12/2026), então ele diz "pelo menos isso", nunca o teto da internet. O teto de verdade
   * se mede mandando vídeo, o próximo degrau.
   */
  envio: number | null;
}

export interface Rede {
  ipv6: boolean;
  /** O STUN nosso respondeu (sabemos o endereço IPv4 de fora). */
  stun: boolean;
  /** O navegador mostrou os endereços de verdade (o microfone foi liberado). */
  enderecosReais: boolean;
}

export type EstadoDoLan =
  | { fase: 'abrindo' }
  | { fase: 'esperando'; link: string; para: string | null }
  | { fase: 'conectando'; outro: string }
  | { fase: 'medindo'; outro: string; etapa: 'atraso' | 'envio' }
  | { fase: 'pronto'; outro: string; resultado: Resultado; minhaRede: Rede }
  | { fase: 'falhou'; outro: string; minhaRede: Rede }
  | { fase: 'erro'; motivo: 'barreira' | 'sala' | 'amigo' | 'voce' | 'servidor' | 'cheia' | 'ja' }
  | { fase: 'saiu'; outro: string }
  /** O amigo chamado pela sala de voz disse "Agora não". */
  | { fase: 'recusou'; outro: string };

type Sinal = { t: 'oferta'; sdp: string } | { t: 'resposta'; sdp: string } | { t: 'ice'; c: RTCIceCandidateInit };

export const ESPERA_DA_CONEXAO_MS = 25_000;
const DURACAO_DO_ATRASO_MS = 12_000;
const INTERVALO_DO_PING_MS = 100;
const CARGA_BYTES = 8 * 1024 * 1024;
const PEDACO = 64 * 1024;

/** O link que o dono manda ao amigo. */
export function linkDoLan(id: string, origem = window.location.origin): string {
  const raiz = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + '/';
  return `${origem}${raiz}#lan=${id}`;
}

/** O que o endereço pede: abrir uma sala ('#modo-lan'), entrar numa ('#lan=<id>'), ou nada. */
/**
 * O que a janela recebe: abrir a sala (com `para`, o convite direto a alguém da sala de voz) ou entrar na de um amigo.
 */
export type PedidoDoLan = { papel: 'dono'; para?: { id: number; nome: string } } | { papel: 'convidado'; id: string };

/** Até 4 pessoas: o anfitrião e até 3 amigos (o mesmo número de server/src/modo-lan.ts, MAXIMO_DE_CONVIDADOS). */
export const MAXIMO_DE_AMIGOS = 3;
/** Com a janela do anfitrião aberta, chamar mais alguém pela sala de voz acrescenta um lugar (o Shell manda este). */
export const EVENTO_DO_LUGAR = 'syden:modo-lan-lugar';

/** O botão da sala de voz pede a janela ao Shell por este evento (o Shell é quem a mostra). */
export const EVENTO_DO_LAN = 'syden:modo-lan';
export function abrirModoLan(pedido: PedidoDoLan) {
  window.dispatchEvent(new CustomEvent<PedidoDoLan>(EVENTO_DO_LAN, { detail: pedido }));
}

export function lanDoEndereco(hash = window.location.hash): PedidoDoLan | null {
  if (hash === '#modo-lan') return { papel: 'dono' };
  const m = /^#lan=([\w-]{8,40})$/.exec(hash);
  return m ? { papel: 'convidado', id: m[1] } : null;
}

/** IPv6 que serve pela internet: nem o local (fe80), nem o da rede de casa (fc/fd), nem o de teste. */
export function ipv6Publico(endereco: string): boolean {
  const e = endereco.toLowerCase();
  return e.includes(':') && !e.startsWith('fe80') && !e.startsWith('fc') && !e.startsWith('fd') && e !== '::1';
}

export function percentil(valores: number[], p: number): number | null {
  if (valores.length === 0) return null;
  const v = [...valores].sort((a, b) => a - b);
  return v[Math.min(v.length - 1, Math.floor((v.length - 1) * p + 0.5))];
}

/** A variação do atraso: a média da diferença entre amostras seguidas (como o jitter do RTP, sem a suavização). */
export function variacaoDe(valores: number[]): number | null {
  if (valores.length < 2) return null;
  let soma = 0;
  for (let i = 1; i < valores.length; i++) soma += Math.abs(valores[i] - valores[i - 1]);
  return soma / (valores.length - 1);
}

/**
 * O RELATÓRIO (04/12/2026, pedido dele: "não quero ficar perguntando mil coisas para o amigo"): cada lado manda os números
 * dele ao servidor (server/src/modo-lan.ts), e quem cuida do Syden lê os dois juntos em Uso do servidor → Saúde. NUNCA um
 * endereço: só contagens, tipos e tempos. Vai ao fim da medida (ou da falha) e, no jogo, a cada 10 s.
 */
export interface RetratoDoJogo {
  /** Segundos desde o começo do jogo. */
  s: number;
  rtt: number | null;
  fps: number | null;
  kbps: number | null;
  res: string | null;
  /** Anfitrião: o que segura o codificador (cpu, bandwidth, none) e quantos pacotes reenviou na janela. */
  limite?: string | null;
  reenviados?: number | null;
  controlesPorS?: number;
  /** Anfitrião: a maior folga entre dois comandos do convidado (ele manda ~60 por segundo) e quantas passaram de 100 ms. */
  maiorLacuna?: number;
  lacunas?: number;
  /** Convidado: a espera do vídeo, a decodificação, a perda, os congelamentos e o estimado do botão à tela. */
  buffer?: number | null;
  decodifica?: number | null;
  perda?: number | null;
  congelamentos?: number | null;
  congeladoMs?: number | null;
  descartados?: number | null;
  total?: number | null;
}

export interface RelatorioDoLan {
  v: 1;
  papel: Papel;
  onde: string;
  rede: Rede & { candidatos: Record<string, number> };
  ligacao: { estado: 'esperando' | 'ligou' | 'falhou' | 'saiu'; ligouEmMs: number | null; via: Resultado['via']; protocolo: string; tipoLocal: string | null; tipoRemoto: string | null; pares: Record<string, number> | null; ice: string[] };
  medida: Omit<Resultado, 'direto' | 'via' | 'protocolo'> | null;
  jogo: { segundos: number; codec: string | null; implementacao: string | null; retratos: RetratoDoJogo[] } | null;
}

const MAX_RETRATOS = 90;
const INTERVALO_DO_RETRATO_MS = 10_000;

export class MedidaDoLan {
  private pc: RTCPeerConnection | null = null;
  private id = '';
  private stun: string[] = [];
  private outro = '';
  private fechado = false;
  private relogio: ReturnType<typeof setTimeout> | null = null;
  private pendentes: RTCIceCandidateInit[] = [];
  private desligar: (() => void)[] = [];
  private rede: Rede = { ipv6: false, stun: false, enderecosReais: false };
  private rtts: number[] = [];
  private enviados = 0;
  private envio: number | null = null;
  private ping: RTCDataChannel | null = null;
  private carga: RTCDataChannel | null = null;
  private medindo = false;
  // O TESTE DE JOGAR JUNTO (o passo 1): o anfitrião roda um jogo do Syden e manda a imagem; o convidado manda o controle.
  private canalDoControle: RTCDataChannel | null = null;
  private transceptor: RTCRtpTransceiver | null = null;
  private transceptorDoSom: RTCRtpTransceiver | null = null;
  private faixaDoJogo: MediaStreamTrack | null = null;
  private somDoJogo: SomDoJogo | null = null;
  private videoRecebido: MediaStream | null = null;
  private recentes: number[] = [];
  private pingContinuo: ReturnType<typeof setInterval> | null = null;
  private vigia: ReturnType<typeof setInterval> | null = null;
  private ultimoControle = 0;
  /** O jogo começou ou parou do outro lado (o convidado recebe a imagem aqui). */
  aoJogo: ((ativo: boolean, video: MediaStream | null, tipo: TipoDoJogo, jogador: Jogador | null) => void) | null = null;
  /**
   * ATÉ 4 PESSOAS (06/12/2026): o jogador deste lugar (2, 3 ou 4), ou null, quem só assiste (na Corrida só um dirige). O
   * anfitrião o põe antes de transmitir; o convidado o recebe junto com o começo do jogo.
   */
  jogador: Jogador | null = 2;
  /** O anfitrião, num emulador: as teclas que o convidado segura agora (já filtradas). Quem as leva ao Windows é o app. */
  aoTeclas: ((teclas: string[]) => void) | null = null;
  private tipoDoJogo: TipoDoJogo = 'corrida';
  private seqDasTeclas = 0;
  private ultimaSeqRecebida = 0;
  private relatorio: RelatorioDoLan;
  private inicioDaLigacao = 0;
  private falhou = false;
  private jogoDesde = 0;
  private relogioDoRetrato: ReturnType<typeof setInterval> | null = null;
  private statsAntes = new Map<string, Record<string, number>>();
  private tempoAntes = 0;
  private controlesNaJanela = 0;
  private maiorLacuna = 0;
  private lacunas = 0;
  private chegadaAnterior = 0;

  constructor(
    private socket: Socket,
    private papel: Papel,
    private aoMudar: (estado: EstadoDoLan) => void,
  ) {
    this.relatorio = {
      v: 1,
      papel,
      onde: ondeRoda(navigator.userAgent, /\bSyden\//i.test(navigator.userAgent)),
      rede: { ipv6: false, stun: false, enderecosReais: false, candidatos: {} },
      ligacao: { estado: 'esperando', ligouEmMs: null, via: null, protocolo: '', tipoLocal: null, tipoRemoto: null, pares: null, ice: [] },
      medida: null,
      jogo: null,
    };
  }

  /** Manda o relatório deste lado (sem esperar resposta; falhar aqui não atrapalha nada). */
  private enviarRelatorio() {
    if (!this.id) return;
    this.relatorio.rede = { ...this.relatorio.rede, ...this.rede };
    void api('/api/modo-lan/relatorio', { method: 'POST', body: { sessao: this.id, dados: this.relatorio } }).catch(() => {});
  }

  /** O dono abre a sala; o convidado entra na do link. */
  async comecar(idDoConvite?: string, para?: { id: number; nome: string }, grupo?: string) {
    this.aoMudar({ fase: 'abrindo' });
    await this.destravarEnderecos();
    if (this.fechado) return;
    this.ouvir<{ id: string; dados: string }>('lan:sinal', ({ id, dados }) => {
      if (id === this.id) void this.receber(dados);
    });
    this.ouvir<{ id: string; motivo?: string }>('lan:fim', ({ id, motivo }) => {
      if (id !== this.id || this.fechado) return;
      if (motivo === 'recusou') {
        this.limpar();
        return this.aoMudar({ fase: 'recusou', outro: this.outro });
      }
      const jaTinha = this.medindo || this.pc?.connectionState === 'connected';
      this.pararJogoLocal();
      this.limpar();
      // Depois do resultado, o outro sair não apaga o que já foi medido.
      if (!jaTinha) {
        this.relatorio.ligacao.estado = 'saiu';
        this.enviarRelatorio();
        this.aoMudar({ fase: 'saiu', outro: this.outro });
      }
    });
    if (this.papel === 'dono') {
      if (para) this.outro = para.nome;
      const r = await this.pedir<{ id: string; stun: string[] }>('lan:abrir', { ...(para ? { para: para.id } : {}), ...(grupo ? { grupo } : {}) });
      if (!r || 'erro' in r) return this.aoMudar({ fase: 'erro', motivo: r && 'erro' in r ? r.erro : 'servidor' });
      this.id = r.id;
      this.stun = r.stun;
      this.ouvir<{ id: string; nome: string }>('lan:chegou', ({ id, nome }) => {
        if (id !== this.id) return;
        this.outro = nome;
        void this.ligar();
      });
      this.aoMudar({ fase: 'esperando', link: linkDoLan(r.id), para: para?.nome ?? null });
    } else {
      const r = await this.pedir<{ id: string; stun: string[]; dono: string }>('lan:entrar', { id: idDoConvite });
      if (!r || 'erro' in r) return this.aoMudar({ fase: 'erro', motivo: r && 'erro' in r ? r.erro : 'servidor' });
      this.id = r.id;
      this.stun = r.stun;
      this.outro = r.dono;
      this.aoMudar({ fase: 'conectando', outro: this.outro });
      this.armarRelogio();
    }
  }

  /** O id da sala deste lugar (o do primeiro lugar é o id do grupo). */
  get sala() {
    return this.id;
  }

  fechar() {
    if (this.fechado) return;
    if (this.id) this.socket.emit('lan:fechar', { id: this.id });
    this.limpar();
    this.fechado = true;
    for (const f of this.desligar.splice(0)) f();
  }

  private ouvir<T>(evento: string, f: (dados: T) => void) {
    this.socket.on(evento, f);
    this.desligar.push(() => this.socket.off(evento, f));
  }

  private pedir<T>(evento: string, dados: unknown) {
    return new Promise<T | { erro: 'barreira' | 'sala' | 'amigo' | 'voce' | 'cheia' | 'ja' } | null>((ok) => {
      const t = setTimeout(() => ok(null), 8000);
      this.socket.emit(evento, dados, (r: T | { erro: 'barreira' | 'sala' | 'amigo' | 'voce' | 'cheia' | 'ja' }) => {
        clearTimeout(t);
        ok(r);
      });
    });
  }

  /** Pede o microfone e solta na hora: só para o navegador mostrar os endereços de verdade (ver o topo). */
  private async destravarEnderecos() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const f of s.getTracks()) f.stop();
      this.rede.enderecosReais = true;
    } catch {
      this.rede.enderecosReais = false;
    }
  }

  private novaConexao() {
    const pc = new RTCPeerConnection({ iceServers: this.stun.length ? [{ urls: this.stun }] : [] });
    this.pc = pc;
    this.inicioDaLigacao = performance.now();
    pc.oniceconnectionstatechange = () => {
      if (pc !== this.pc) return;
      const ms = Math.round(performance.now() - this.inicioDaLigacao);
      if (this.relatorio.ligacao.ice.length < 12) this.relatorio.ligacao.ice.push(`${pc.iceConnectionState}@${ms}`);
      if ((pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') && this.relatorio.ligacao.ligouEmMs === null) {
        this.relatorio.ligacao.ligouEmMs = ms;
      }
    };
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      this.anotarCandidato(e.candidate);
      void this.mandar({ t: 'ice', c: e.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      if (pc.connectionState === 'failed') this.falhar();
    };
    pc.ondatachannel = (e) => this.prepararCanal(e.channel);
    // A imagem e o som chegam em transceptores separados, sem fluxo comum: juntam-se num só, para o <video> tocar os dois.
    pc.ontrack = (e) => {
      if (!this.videoRecebido) this.videoRecebido = new MediaStream();
      this.videoRecebido.addTrack(e.track);
    };
    return pc;
  }

  private anotarCandidato(c: RTCIceCandidate) {
    const endereco = c.address ?? '';
    if (c.type === 'host' && ipv6Publico(endereco)) this.rede.ipv6 = true;
    if (c.type === 'srflx') this.rede.stun = true;
    // Só a contagem por tipo e família, nunca o endereço.
    const familia = endereco.endsWith('.local') ? 'mdns' : endereco.includes(':') ? (ipv6Publico(endereco) ? 'v6' : 'v6local') : 'v4';
    const k = `${c.type ?? '?'}-${familia}${c.protocol === 'tcp' ? '-tcp' : ''}`;
    this.relatorio.rede.candidatos[k] = (this.relatorio.rede.candidatos[k] ?? 0) + 1;
  }

  private armarRelogio() {
    if (this.relogio) clearTimeout(this.relogio);
    this.relogio = setTimeout(() => this.falhar(), ESPERA_DA_CONEXAO_MS);
  }

  /** O dono: cria a conexão e os dois canais, e manda a oferta. */
  private async ligar() {
    this.aoMudar({ fase: 'conectando', outro: this.outro });
    this.armarRelogio();
    const pc = this.novaConexao();
    // O ping sem reenvio (um pacote perdido é perda, não atraso); a carga, confiável.
    this.prepararCanal(pc.createDataChannel('ping', { ordered: false, maxRetransmits: 0 }));
    this.prepararCanal(pc.createDataChannel('carga', { ordered: true }));
    // O controle sem reenvio: um comando atrasado não serve, o próximo já o substitui.
    this.prepararCanal(pc.createDataChannel('controle', { ordered: false, maxRetransmits: 0 }));
    // O lugar do vídeo do jogo já vai na oferta: começar a jogar só troca a faixa, sem negociar de novo.
    this.transceptor = pc.addTransceiver('video', { direction: 'sendonly' });
    // E o do som do jogo (06/12/2026): também na oferta, pela mesma razão.
    this.transceptorDoSom = pc.addTransceiver('audio', { direction: 'sendonly' });
    const oferta = await pc.createOffer();
    const sdp = opusEstereo(oferta.sdp ?? '');
    await pc.setLocalDescription({ type: 'offer', sdp });
    await this.mandar({ t: 'oferta', sdp });
  }

  private async receber(dados: string) {
    let sinal: Sinal;
    try {
      sinal = JSON.parse(dados) as Sinal;
    } catch {
      return;
    }
    if (this.fechado) return;
    if (sinal.t === 'oferta' && this.papel === 'convidado') {
      const pc = this.novaConexao();
      await pc.setRemoteDescription({ type: 'offer', sdp: sinal.sdp });
      for (const c of this.pendentes.splice(0)) await pc.addIceCandidate(c).catch(() => {});
      const resposta = await pc.createAnswer();
      const sdp = opusEstereo(resposta.sdp ?? '');
      await pc.setLocalDescription({ type: 'answer', sdp });
      await this.mandar({ t: 'resposta', sdp });
    } else if (sinal.t === 'resposta' && this.papel === 'dono' && this.pc) {
      await this.pc.setRemoteDescription({ type: 'answer', sdp: sinal.sdp });
      for (const c of this.pendentes.splice(0)) await this.pc.addIceCandidate(c).catch(() => {});
    } else if (sinal.t === 'ice') {
      if (this.pc?.remoteDescription) await this.pc.addIceCandidate(sinal.c).catch(() => {});
      else this.pendentes.push(sinal.c);
    }
  }

  private async mandar(sinal: Sinal) {
    if (this.fechado) return;
    this.socket.emit('lan:sinal', { id: this.id, dados: JSON.stringify(sinal) });
  }

  private prepararCanal(canal: RTCDataChannel) {
    canal.binaryType = 'arraybuffer';
    if (canal.label === 'ping') {
      this.ping = canal;
      canal.onmessage = (e) => this.aoPing(e.data);
      canal.onopen = () => void this.medir();
      if (canal.readyState === 'open') void this.medir();
    } else if (canal.label === 'carga') {
      this.carga = canal;
      canal.onmessage = (e) => this.aoCarga(e.data);
    } else if (canal.label === 'controle') {
      this.canalDoControle = canal;
      canal.onmessage = (e) => this.aoControle(e.data);
    }
  }

  /** Cada lado manda os pings dele e devolve os do outro: os dois saem com o próprio atraso de ida e volta. */
  private aoPing(dados: unknown) {
    if (typeof dados !== 'string') return;
    const m = JSON.parse(dados) as { p?: number; t?: number; volta?: number };
    if (m.p !== undefined) this.ping?.send(JSON.stringify({ volta: m.t }));
    else if (m.volta !== undefined) {
      const rtt = performance.now() - m.volta;
      if (this.medindo) this.rtts.push(rtt);
      this.recentes.push(rtt);
      if (this.recentes.length > 20) this.recentes.shift();
    }
  }

  private recebidos = 0;
  private inicioDaCarga = 0;
  private aoCarga(dados: unknown) {
    if (typeof dados === 'string') {
      const m = JSON.parse(dados) as { envio?: number; jogo?: boolean; tipo?: string; jogador?: unknown };
      if (m.envio !== undefined) this.envio = m.envio;
      if (m.jogo !== undefined && this.papel === 'convidado') {
        this.tipoDoJogo = m.tipo === 'emulador' ? 'emulador' : 'corrida';
        this.jogador = m.jogador === 2 || m.jogador === 3 || m.jogador === 4 ? m.jogador : m.jogador === null ? null : 2;
        if (m.jogo) {
          this.comecarPingContinuo();
          this.comecarRetratos();
        } else {
          this.pararPingContinuo();
          void this.pararRetratos();
        }
        this.aoJogo?.(m.jogo, m.jogo ? this.videoRecebido : null, this.tipoDoJogo, this.jogador);
      }
      return;
    }
    if (!(dados instanceof ArrayBuffer)) return;
    if (this.recebidos === 0) this.inicioDaCarga = performance.now();
    this.recebidos += dados.byteLength;
    if (this.recebidos >= CARGA_BYTES) {
      const s = (performance.now() - this.inicioDaCarga) / 1000;
      // O primeiro pedaço não conta no tempo (ele marca o começo).
      this.envio = s > 0 ? ((this.recebidos - PEDACO) * 8) / s / 1e6 : null;
      this.carga?.send(JSON.stringify({ envio: this.envio }));
    }
  }

  private async medir() {
    if (this.medindo || !this.pc) return;
    this.medindo = true;
    if (this.relogio) clearTimeout(this.relogio);
    this.aoMudar({ fase: 'medindo', outro: this.outro, etapa: 'atraso' });
    const fim = performance.now() + DURACAO_DO_ATRASO_MS;
    while (performance.now() < fim && !this.fechado) {
      if (this.ping?.readyState === 'open') {
        this.ping.send(JSON.stringify({ p: ++this.enviados, t: performance.now() }));
      }
      await espera(INTERVALO_DO_PING_MS);
    }
    await espera(800);
    if (this.fechado) return;
    this.aoMudar({ fase: 'medindo', outro: this.outro, etapa: 'envio' });
    if (this.papel === 'dono') await this.mandarCarga();
    // O convidado espera o número chegar (até 30 s).
    const limite = performance.now() + 30_000;
    while (this.envio === null && performance.now() < limite && !this.fechado) await espera(200);
    if (this.fechado) return;
    const resultado = await this.montarResultado();
    this.relatorio.ligacao = { ...this.relatorio.ligacao, estado: resultado.direto ? 'ligou' : 'falhou', via: resultado.via, protocolo: resultado.protocolo };
    this.relatorio.medida = { rttMediana: arred(resultado.rttMediana), rttP95: arred(resultado.rttP95), variacao: arred(resultado.variacao), perdidos: resultado.perdidos === null ? null : +resultado.perdidos.toFixed(3), envio: resultado.envio === null ? null : +resultado.envio.toFixed(1) };
    this.enviarRelatorio();
    this.aoMudar({ fase: 'pronto', outro: this.outro, resultado, minhaRede: { ...this.rede } });
  }

  private async mandarCarga() {
    const canal = this.carga;
    if (!canal) return;
    while (canal.readyState !== 'open' && !this.fechado) await espera(50);
    canal.bufferedAmountLowThreshold = 1024 * 1024;
    const pedaco = new Uint8Array(PEDACO);
    let mandados = 0;
    while (mandados < CARGA_BYTES && !this.fechado && canal.readyState === 'open') {
      if (canal.bufferedAmount > 4 * 1024 * 1024) {
        await new Promise<void>((ok) => {
          canal.onbufferedamountlow = () => ok();
        });
        continue;
      }
      canal.send(pedaco);
      mandados += PEDACO;
    }
  }

  private async montarResultado(): Promise<Resultado> {
    const r: Resultado = {
      direto: false,
      via: null,
      protocolo: '',
      rttMediana: percentil(this.rtts, 0.5),
      rttP95: percentil(this.rtts, 0.95),
      variacao: variacaoDe(this.rtts),
      perdidos: this.enviados > 0 ? Math.max(0, 1 - this.rtts.length / this.enviados) : null,
      envio: this.envio,
    };
    const stats = await this.pc?.getStats().catch(() => null);
    if (!stats) return r;
    let par: (RTCIceCandidatePairStats & { localCandidateId?: string; remoteCandidateId?: string }) | undefined;
    stats.forEach((s) => {
      if (s.type === 'transport' && s.selectedCandidatePairId) par = stats.get(s.selectedCandidatePairId);
    });
    if (!par) stats.forEach((s) => {
      if (s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated) par = s;
    });
    if (!par) return r;
    const local = stats.get(par.localCandidateId ?? '') as { candidateType?: string; address?: string; protocol?: string } | undefined;
    const remoto = stats.get(par.remoteCandidateId ?? '') as { candidateType?: string; address?: string } | undefined;
    r.direto = local?.candidateType !== 'relay' && remoto?.candidateType !== 'relay';
    this.relatorio.ligacao.tipoLocal = local?.candidateType ?? null;
    this.relatorio.ligacao.tipoRemoto = remoto?.candidateType ?? null;
    r.protocolo = local?.protocol ?? '';
    const endereco = local?.address ?? '';
    if (endereco.includes(':')) r.via = ipv6Publico(endereco) ? 'ipv6' : 'rede';
    else if (local?.candidateType === 'host' && remoto?.candidateType === 'host') r.via = 'rede';
    else r.via = 'ipv4';
    return r;
  }

  /** O anfitrião: começa a mandar a imagem do jogo (o canvas) e a obedecer ao controle do convidado. */
  async transmitirJogo(canvas: HTMLCanvasElement) {
    const faixa = canvas.captureStream(30).getVideoTracks()[0];
    return faixa ? this.transmitirFaixa(faixa, 'corrida', 3_000_000, somDaPagina()) : false;
  }

  /**
   * O anfitrião: manda uma faixa de vídeo (o canvas da Corrida, ou a janela do emulador escolhida no seletor) e passa a
   * obedecer ao convidado: na Corrida pelo controle da página, no emulador pelas teclas (que o app leva ao Windows).
   */
  async transmitirFaixa(faixa: MediaStreamTrack, tipo: TipoDoJogo, maxBitrate: number, som: SomDoJogo | null = null) {
    if (this.papel !== 'dono' || !this.transceptor) {
      som?.stop();
      return false;
    }
    this.tipoDoJogo = tipo;
    this.ultimaSeqRecebida = 0;
    this.faixaDoJogo?.stop();
    this.faixaDoJogo = faixa;
    if (!(await trocarFaixa(this.transceptor.sender, faixa))) {
      this.faixaDoJogo = null;
      faixa.stop();
      som?.stop();
      return false;
    }
    this.somDoJogo?.stop();
    this.somDoJogo = som;
    if (this.transceptorDoSom) {
      const s = this.transceptorDoSom.sender;
      await trocarFaixa(s, som?.track ?? null);
      const ps = s.getParameters();
      if (som && ps.encodings?.[0]) {
        ps.encodings[0].maxBitrate = 128_000;
        ps.encodings[0].networkPriority = 'high';
        await s.setParameters(ps).catch(() => {});
      }
    }
    const p = this.transceptor.sender.getParameters();
    if (p.encodings?.[0]) {
      p.encodings[0].maxBitrate = maxBitrate;
      p.encodings[0].maxFramerate = 30;
      await this.transceptor.sender.setParameters(p).catch(() => {});
    }
    this.carga?.send(JSON.stringify({ jogo: true, tipo, jogador: this.jogador }));
    // a janela de outro programa fecha sozinha (ou o anfitrião para de compartilhar pela barra): o jogo para junto
    faixa.addEventListener('ended', () => this.faixaDoJogo === faixa && this.pararJogo());
    this.comecarPingContinuo();
    this.comecarRetratos();
    // Sem comando do convidado por meio segundo, o controle solta: o kart não segue acelerando sozinho.
    this.vigia = setInterval(() => {
      if (!this.ultimoControle || performance.now() - this.ultimoControle <= 500) return;
      if (this.tipoDoJogo === 'emulador') this.aoTeclas?.([]);
      else definirControleRemoto(null);
    }, 200);
    return true;
  }

  /** O anfitrião: para o jogo dos dois lados. */
  pararJogo() {
    if (this.carga?.readyState === 'open') this.carga.send(JSON.stringify({ jogo: false }));
    this.pararJogoLocal();
  }

  /** O convidado, num emulador: as teclas que segura agora (o estado inteiro, numerado: o canal não garante a ordem). */
  mandarTeclas(teclas: string[]) {
    if (this.canalDoControle?.readyState === 'open') this.canalDoControle.send(JSON.stringify({ n: ++this.seqDasTeclas, k: teclas }));
  }

  /** O convidado: manda o estado do controle (a cada quadro, sem reenvio). */
  mandarControle(c: Controle) {
    if (this.canalDoControle?.readyState === 'open') this.canalDoControle.send(JSON.stringify(c));
  }

  /** O atraso de ida e volta agora (a mediana dos últimos pings). */
  atrasoAgora(): number | null {
    return percentil(this.recentes, 0.5);
  }

  /** O convidado: quanto o vídeo segura no buffer e quantos quadros por segundo chegam. */
  async videoAgora(): Promise<{ fps: number | null; buffer: number | null; decodifica: number | null } | null> {
    const stats = await this.pc?.getStats().catch(() => null);
    if (!stats) return null;
    let r: { fps: number | null; buffer: number | null; decodifica: number | null } | null = null;
    stats.forEach((s) => {
      if (s.type !== 'inbound-rtp' || s.kind !== 'video') return;
      const x = s as RTCInboundRtpStreamStats & { jitterBufferDelay?: number; jitterBufferEmittedCount?: number; totalDecodeTime?: number };
      r = {
        fps: x.framesPerSecond ?? null,
        buffer: x.jitterBufferEmittedCount ? ((x.jitterBufferDelay ?? 0) / x.jitterBufferEmittedCount) * 1000 : null,
        decodifica: x.framesDecoded ? ((x.totalDecodeTime ?? 0) / x.framesDecoded) * 1000 : null,
      };
    });
    return r;
  }

  private aoControle(dados: unknown) {
    if (this.papel !== 'dono' || !this.faixaDoJogo || typeof dados !== 'string' || this.jogador === null) return;
    try {
      const bruto = JSON.parse(dados) as { n?: unknown; k?: unknown };
      if (this.tipoDoJogo === 'emulador') {
        // o canal não garante a ordem: um estado mais velho que o último não vale (senão uma tecla solta voltaria a apertar)
        const n = typeof bruto.n === 'number' && Number.isFinite(bruto.n) ? bruto.n : 0;
        if (n <= this.ultimaSeqRecebida) return;
        this.ultimaSeqRecebida = n;
        this.aoTeclas?.(teclasDoJogador(teclasDoEmulador(bruto.k), this.jogador));
      } else definirControleRemoto(controleValido(bruto));
      const c = this.tipoDoJogo === 'emulador' ? null : controleValido(bruto);
      const agora = performance.now();
      if (this.chegadaAnterior) {
        const lacuna = agora - this.chegadaAnterior;
        if (lacuna > this.maiorLacuna) this.maiorLacuna = lacuna;
        if (lacuna > 100) this.lacunas++;
      }
      this.chegadaAnterior = agora;
      this.controlesNaJanela++;
      this.ultimoControle = agora;
      // Só no site de desenvolvimento: o e2e confere que o comando do convidado chegou (e2e/modo-lan.mjs).
      if (import.meta.env.DEV) {
        const w = window as unknown as { lanControles?: { n: number; ultimo: Controle } };
        w.lanControles = { n: (w.lanControles?.n ?? 0) + 1, ultimo: c ?? (bruto as unknown as Controle) };
      }
    } catch {
      /* mensagem estranha: ignora */
    }
  }

  private comecarPingContinuo() {
    this.pararPingContinuo();
    this.recentes = [];
    this.pingContinuo = setInterval(() => {
      if (this.ping?.readyState === 'open') this.ping.send(JSON.stringify({ p: 0, t: performance.now() }));
    }, 500);
  }

  private pararPingContinuo() {
    if (this.pingContinuo) clearInterval(this.pingContinuo);
    this.pingContinuo = null;
  }

  private pararJogoLocal() {
    void this.pararRetratos();
    this.pararPingContinuo();
    if (this.vigia) clearInterval(this.vigia);
    this.vigia = null;
    this.ultimoControle = 0;
    if (this.faixaDoJogo) {
      this.faixaDoJogo.stop();
      this.faixaDoJogo = null;
      if (this.transceptor) void trocarFaixa(this.transceptor.sender, null);
      if (this.transceptorDoSom) void trocarFaixa(this.transceptorDoSom.sender, null);
      this.somDoJogo?.stop();
      this.somDoJogo = null;
      definirControleRemoto(null);
      if (this.tipoDoJogo === 'emulador') this.aoTeclas?.([]);
    }
  }

  private async falhar() {
    if (this.fechado || this.medindo || this.falhou) return;
    this.falhou = true;
    if (this.relogio) clearTimeout(this.relogio);
    // Antes de fechar: quantos caminhos se tentou e como acabaram (o porquê de não ligar, sem perguntar a ninguém).
    const stats = await this.pc?.getStats().catch(() => null);
    const pares: Record<string, number> = {};
    stats?.forEach((x) => {
      if (x.type === 'candidate-pair') pares[x.state ?? '?'] = (pares[x.state ?? '?'] ?? 0) + 1;
    });
    this.relatorio.ligacao = { ...this.relatorio.ligacao, estado: 'falhou', pares };
    this.enviarRelatorio();
    this.limpar();
    this.aoMudar({ fase: 'falhou', outro: this.outro, minhaRede: { ...this.rede } });
  }

  private comecarRetratos() {
    if (this.relogioDoRetrato) return;
    this.jogoDesde = performance.now();
    this.relatorio.jogo = { segundos: 0, codec: null, implementacao: null, retratos: [] };
    this.statsAntes.clear();
    this.tempoAntes = performance.now();
    this.controlesNaJanela = this.maiorLacuna = this.lacunas = this.chegadaAnterior = 0;
    void this.retratar(false);
    this.relogioDoRetrato = setInterval(() => void this.retratar(true), INTERVALO_DO_RETRATO_MS);
  }

  private async pararRetratos() {
    if (!this.relogioDoRetrato) return;
    clearInterval(this.relogioDoRetrato);
    this.relogioDoRetrato = null;
    await this.retratar(true);
  }

  /** Um retrato do jogo: o que este lado vê da ligação nos últimos 10 s. O primeiro só marca o começo das contas. */
  private async retratar(guardar: boolean) {
    const jogo = this.relatorio.jogo;
    const stats = await this.pc?.getStats().catch(() => null);
    if (!jogo || !stats) return;
    const agora = performance.now();
    const dt = Math.max(0.001, (agora - this.tempoAntes) / 1000);
    this.tempoAntes = agora;
    const delta = (chave: string, atual: Record<string, number>, campo: string) => {
      const antes = this.statsAntes.get(chave)?.[campo];
      // Sem retrato anterior deste fluxo (o vídeo ainda não existia no primeiro), conta desde o começo dele.
      if (atual[campo] === undefined) return null;
      return atual[campo] - (antes ?? 0);
    };
    const r: RetratoDoJogo = { s: Math.round((agora - this.jogoDesde) / 1000), rtt: arred(percentil(this.recentes, 0.5)), fps: null, kbps: null, res: null };
    stats.forEach((x) => {
      const n = x as unknown as Record<string, number> & Record<string, string>;
      if (x.type === 'outbound-rtp' && x.kind === 'video' && this.papel === 'dono') {
        const bytes = delta('out', n, 'bytesSent');
        r.fps = n.framesPerSecond ?? null;
        r.kbps = bytes === null ? null : Math.round((bytes * 8) / dt / 1000);
        r.res = n.frameWidth ? `${n.frameWidth}x${n.frameHeight}` : null;
        r.limite = (n.qualityLimitationReason as string) ?? null;
        r.reenviados = delta('out', n, 'retransmittedPacketsSent');
        jogo.implementacao = (n.encoderImplementation as string) ?? jogo.implementacao;
        jogo.codec = this.codecDe(stats, n.codecId as string) ?? jogo.codec;
        this.statsAntes.set('out', { ...n });
      }
      if (x.type === 'inbound-rtp' && x.kind === 'video' && this.papel === 'convidado') {
        const bytes = delta('in', n, 'bytesReceived');
        const perdidos = delta('in', n, 'packetsLost');
        const recebidos = delta('in', n, 'packetsReceived');
        const buffer = delta('in', n, 'jitterBufferDelay');
        const emitidos = delta('in', n, 'jitterBufferEmittedCount');
        const decod = delta('in', n, 'totalDecodeTime');
        const decodificados = delta('in', n, 'framesDecoded');
        const congelado = delta('in', n, 'totalFreezesDuration');
        r.fps = n.framesPerSecond ?? null;
        r.kbps = bytes === null ? null : Math.round((bytes * 8) / dt / 1000);
        r.res = n.frameWidth ? `${n.frameWidth}x${n.frameHeight}` : null;
        r.perda = perdidos !== null && recebidos !== null && perdidos + recebidos > 0 ? +(perdidos / (perdidos + recebidos)).toFixed(3) : null;
        r.buffer = buffer !== null && emitidos ? arred((buffer / emitidos) * 1000) : null;
        r.decodifica = decod !== null && decodificados ? +((decod / decodificados) * 1000).toFixed(1) : null;
        r.congelamentos = delta('in', n, 'freezeCount');
        r.congeladoMs = congelado === null ? null : Math.round(congelado * 1000);
        r.descartados = delta('in', n, 'framesDropped');
        r.total = r.rtt !== null && r.buffer !== null ? arred(r.rtt + 33 + r.buffer + (r.decodifica ?? 0)) : null;
        jogo.implementacao = (n.decoderImplementation as string) ?? jogo.implementacao;
        jogo.codec = this.codecDe(stats, n.codecId as string) ?? jogo.codec;
        this.statsAntes.set('in', { ...n });
      }
    });
    if (this.papel === 'dono') {
      r.controlesPorS = Math.round(this.controlesNaJanela / dt);
      r.maiorLacuna = Math.round(this.maiorLacuna);
      r.lacunas = this.lacunas;
      this.controlesNaJanela = this.maiorLacuna = this.lacunas = 0;
    }
    if (!guardar) return;
    jogo.segundos = r.s;
    jogo.retratos.push(r);
    if (jogo.retratos.length > MAX_RETRATOS) jogo.retratos.shift();
    this.enviarRelatorio();
  }

  private codecDe(stats: RTCStatsReport, id: string | undefined): string | null {
    const c = id ? (stats.get(id) as { mimeType?: string } | undefined) : undefined;
    return c?.mimeType ?? null;
  }

  private limpar() {
    this.pararJogoLocal();
    if (this.relogio) clearTimeout(this.relogio);
    this.relogio = null;
    this.ping?.close();
    this.carga?.close();
    this.pc?.close();
    this.pc = null;
  }
}

/* O TESTE DE JOGAR JUNTO: as partes públicas ficam aqui, no fim da classe, e os auxiliares logo abaixo. */

/**
 * Troca a faixa de um emissor sem estourar: com a ligação já fechada (o amigo saiu no meio do jogo), o navegador LANÇA o erro
 * na hora, em vez de devolver uma promessa recusada. Devolve se trocou.
 */
async function trocarFaixa(emissor: RTCRtpSender, faixa: MediaStreamTrack | null): Promise<boolean> {
  try {
    await emissor.replaceTrack(faixa);
    return true;
  } catch {
    return false;
  }
}

const arred = (v: number | null) => (v === null ? null : Math.round(v));

const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** O resultado em texto, para copiar e colar na conversa. */
export function resultadoEmTexto(outro: string, r: Resultado, rede: Rede): string {
  const ms = (v: number | null) => (v === null ? '—' : `${Math.round(v)} ms`);
  const via = r.via === 'ipv6' ? 'IPv6' : r.via === 'ipv4' ? 'IPv4 (pelo roteador)' : r.via === 'rede' ? 'mesma rede' : '?';
  return [
    `Modo LAN com ${outro}: ${r.direto ? `direto por ${via}` : 'não ligou direto'} (${r.protocolo || '?'})`,
    `atraso: ${ms(r.rttMediana)} (95%: ${ms(r.rttP95)}, variação ${ms(r.variacao)}), perdidos ${r.perdidos === null ? '—' : `${(r.perdidos * 100).toFixed(1)}%`}`,
    `envio de quem abriu: ${r.envio === null ? '—' : `pelo menos ${r.envio.toFixed(1)} Mbps`}`,
    `minha rede: IPv6 ${rede.ipv6 ? 'sim' : 'não'}, STUN ${rede.stun ? 'sim' : 'não'}, endereços ${rede.enderecosReais ? 'liberados' : 'escondidos'}`,
  ].join('\n');
}

/** Só o que o controle tem, com os números dentro da faixa: o que vem do outro computador não é confiável. */
export function controleValido(x: unknown): Controle {
  const o = (x ?? {}) as Record<string, unknown>;
  const n = (v: unknown, min: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(1, v)) : 0);
  const b = (v: unknown) => v === true;
  return {
    direcao: n(o.direcao, -1),
    vertical: n(o.vertical, -1),
    direitoX: n(o.direitoX, -1),
    direitoY: n(o.direitoY, -1),
    acelerar: n(o.acelerar, 0),
    frear: n(o.frear, 0),
    a: b(o.a), b: b(o.b), x: b(o.x), y: b(o.y),
    ombroEsquerdo: b(o.ombroEsquerdo), ombroDireito: b(o.ombroDireito),
    // O Start do convidado não pausa o jogo do anfitrião (nem o Select): quem pausa é quem roda.
    start: false, select: false,
    cima: b(o.cima), baixo: b(o.baixo), esquerda: b(o.esquerda), direita: b(o.direita),
  };
}

/** O teclado do convidado como um controle: setas ou WASD, Espaço ou Shift derrapa, E ou Ctrl usa o item, Q olha para trás. */
export function controleDoTeclado(teclas: Set<string>, pad: Controle | null): Controle {
  const tem = (...k: string[]) => k.some((x) => teclas.has(x));
  const esq = tem('ArrowLeft', 'KeyA'), dir = tem('ArrowRight', 'KeyD');
  const cima = tem('ArrowUp', 'KeyW'), baixo = tem('ArrowDown', 'KeyS');
  const base: Controle = pad ?? { direcao: 0, vertical: 0, direitoX: 0, direitoY: 0, acelerar: 0, frear: 0, a: false, b: false, x: false, y: false, ombroEsquerdo: false, ombroDireito: false, start: false, select: false, cima: false, baixo: false, esquerda: false, direita: false };
  return {
    ...base,
    direcao: esq !== dir ? (dir ? 1 : -1) : base.direcao,
    vertical: cima !== baixo ? (baixo ? 1 : -1) : base.vertical,
    a: base.a || cima,
    b: base.b || baixo,
    x: base.x || tem('KeyE', 'ControlLeft', 'ControlRight'),
    y: base.y || tem('KeyQ'),
    ombroDireito: base.ombroDireito || tem('Space', 'ShiftLeft', 'ShiftRight'),
    cima: base.cima || cima, baixo: base.baixo || baixo, esquerda: base.esquerda || esq, direita: base.direita || dir,
  };
}

/**
 * AS TECLAS QUE O AMIGO PODE APERTAR NO EMULADOR (a mesma lista de desktop/src/comando-lan.js, que confere de novo):
 * letras, números, setas, Enter, Espaço, Shift, Backspace, pontuação e o teclado numérico. Sem Windows, Alt, Ctrl, Tab, Esc
 * nem as F: nada de Alt+Tab, Alt+F4, Ctrl+Esc, nem os atalhos do emulador que salvam ou abrem arquivo.
 */
export const TECLAS_DO_EMULADOR: ReadonlySet<string> = new Set([
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => 'Key' + l),
  ...'0123456789'.split('').map((d) => 'Digit' + d),
  ...'0123456789'.split('').map((d) => 'Numpad' + d),
  'Minus', 'Equal', 'Backspace', 'BracketLeft', 'BracketRight', 'Enter', 'Semicolon', 'Quote', 'Backslash', 'Comma',
  'Period', 'Slash', 'IntlBackslash', 'IntlRo', 'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft',
  'ArrowRight', 'NumpadDecimal', 'NumpadAdd', 'NumpadSubtract', 'NumpadMultiply', 'NumpadDivide', 'NumpadEnter',
]);

/** Só as teclas da lista, sem repetir, no máximo 16: o que vem do outro computador não é confiável. */
export function teclasDoEmulador(x: unknown): string[] {
  if (!Array.isArray(x)) return [];
  const saida: string[] = [];
  for (const k of x) {
    if (typeof k !== 'string' || !TECLAS_DO_EMULADOR.has(k) || saida.includes(k)) continue;
    saida.push(k);
    if (saida.length >= 16) break;
  }
  return saida;
}

/**
 * O CONTROLE DO CONVIDADO VIRA TECLAS, no padrão de teclado do RetroArch (o emulador mais usado): direções nas setas, A no
 * X, B no Z, X no S, Y no A, os ombros no Q e no W, Start no Enter e Select no Shift da direita. O anfitrião configura o
 * jogador do amigo no emulador com essas teclas.
 */
export const CONTROLE_EM_TECLAS = {
  cima: 'ArrowUp', baixo: 'ArrowDown', esquerda: 'ArrowLeft', direita: 'ArrowRight',
  a: 'KeyX', b: 'KeyZ', x: 'KeyS', y: 'KeyA', ombroEsquerdo: 'KeyQ', ombroDireito: 'KeyW', start: 'Enter', select: 'ShiftRight',
} as const;

export function teclasDoControle(c: Controle | null): string[] {
  if (!c) return [];
  const k: string[] = [];
  const zona = 0.5;
  if (c.cima || c.vertical < -zona) k.push(CONTROLE_EM_TECLAS.cima);
  if (c.baixo || c.vertical > zona) k.push(CONTROLE_EM_TECLAS.baixo);
  if (c.esquerda || c.direcao < -zona) k.push(CONTROLE_EM_TECLAS.esquerda);
  if (c.direita || c.direcao > zona) k.push(CONTROLE_EM_TECLAS.direita);
  for (const b of ['a', 'b', 'x', 'y', 'ombroEsquerdo', 'ombroDireito', 'start', 'select'] as const) if (c[b]) k.push(CONTROLE_EM_TECLAS[b]);
  return k;
}

/** O jogador de cada amigo: o anfitrião é o 1; os amigos, 2, 3 e 4. */
export type Jogador = 2 | 3 | 4;

/**
 * AS TECLAS DE CADA JOGADOR (06/12/2026, até 4 pessoas): o amigo aperta sempre o MESMO mapa (o do jogador 2, o padrão do
 * RetroArch: CONTROLE_EM_TECLAS), e o anfitrião troca pelas teclas do jogador daquele lugar, para os três não se misturarem
 * no emulador. Só as 12 teclas do mapa passam (com mais de um amigo, uma tecla solta de um seria o botão de outro). O
 * anfitrião configura cada jogador no emulador com o mapa dele, que a tela mostra.
 */
export const TECLAS_DOS_JOGADORES: Record<Jogador, Record<keyof typeof CONTROLE_EM_TECLAS, string>> = {
  2: CONTROLE_EM_TECLAS,
  3: { cima: 'KeyT', baixo: 'KeyG', esquerda: 'KeyF', direita: 'KeyH', a: 'KeyB', b: 'KeyV', x: 'KeyY', y: 'KeyR', ombroEsquerdo: 'KeyE', ombroDireito: 'KeyU', start: 'Digit5', select: 'Digit6' },
  4: { cima: 'KeyI', baixo: 'KeyK', esquerda: 'KeyJ', direita: 'KeyL', a: 'Period', b: 'Comma', x: 'KeyO', y: 'KeyP', ombroEsquerdo: 'Digit8', ombroDireito: 'Digit9', start: 'Digit0', select: 'Minus' },
};

export function teclasDoJogador(teclas: string[], jogador: Jogador): string[] {
  const mapa = TECLAS_DOS_JOGADORES[jogador];
  const saida: string[] = [];
  for (const [botao, tecla] of Object.entries(CONTROLE_EM_TECLAS) as [keyof typeof CONTROLE_EM_TECLAS, string][]) {
    if (teclas.includes(tecla)) saida.push(mapa[botao]);
  }
  return saida;
}

/**
 * O anfitrião manda o MESMO jogo a vários lugares (06/12/2026, até 4 pessoas): cada lugar recebe uma CÓPIA da imagem e do
 * som (parar um lugar não apaga os outros), com o jogador dele. Quem chama guarda os originais e os para no fim.
 */
export async function transmitirParaTodos(
  medidas: MedidaDoLan[],
  faixa: MediaStreamTrack,
  tipo: TipoDoJogo,
  maxBitrate: number,
  som: SomDoJogo | null,
  jogadores: (Jogador | null)[],
): Promise<boolean> {
  let algum = false;
  for (const [i, m] of medidas.entries()) {
    m.jogador = jogadores[i] ?? null;
    const copiaDoSom = som ? som.track.clone() : null;
    const ok = await m.transmitirFaixa(faixa.clone(), tipo, maxBitrate, copiaDoSom ? { track: copiaDoSom, stop: () => copiaDoSom.stop() } : null);
    algum ||= ok;
  }
  return algum;
}
