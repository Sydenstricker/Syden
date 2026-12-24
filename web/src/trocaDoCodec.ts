/**
 * A TELA QUE NÃO ABRE EM QUEM ASSISTE SE CONSERTA SOZINHA (01/12/2026, relato: "a tela está preta na live desde a
 * atualização", de quem assiste pelo navegador).
 *
 * A causa, reproduzida: desde 30/11 a tela de quem tem placa sai em H.264 HIGH (perfilDoH264.ts), e o Firefox que
 * decodifica pelo OpenH264 (sem o decodificador do sistema) só abre o baseline: os pacotes chegam (564 quadros) e nenhum
 * sai (0 decodificados). Esse Firefox anuncia as MESMAS capacidades do que abre o high, então não dá para saber antes.
 *
 * O conserto não depende de ninguém testar nada: quem assiste percebe ("chega mas não decodifica", oQueChega.ts) e pede,
 * pelo canal de dados da chamada, só a quem transmite; quem transmite republica a imagem em VP8, que todo navegador abre,
 * e continua em VP8 nas transmissões seguintes por algumas horas (a mesma pessoa provavelmente continua na sala). Os dois
 * lados contam ao diário: o pedido, a troca, e se a imagem voltou a aparecer.
 */

export const TOPICO_DA_TROCA = 'tela-codec';

/** Depois de um pedido, as transmissões seguintes já saem em VP8 por este tempo. */
export const SO_VP8_MS = 3 * 60 * 60_000;

export interface PedidoDeTroca {
  pede: 'vp8';
  /** o codec que não abriu, como quem assiste o viu ("H264 64001f") */
  codec: string | null;
  /** o navegador de quem pediu ("Firefox 155") */
  onde: string;
  /** a quem o pedido vai (a identidade de quem transmite); null no pedido de uma página antiga */
  para: string | null;
}

export function pedidoValido(dado: unknown): PedidoDeTroca | null {
  if (!dado || typeof dado !== 'object') return null;
  const d = dado as Record<string, unknown>;
  if (d.pede !== 'vp8') return null;
  const limpo = (v: unknown) => (typeof v === 'string' ? v.replace(/[^\w .-]/g, '').slice(0, 24) : null);
  return { pede: 'vp8', codec: limpo(d.codec), onde: limpo(d.onde) ?? '?', para: typeof d.para === 'string' ? d.para.slice(0, 64) : null };
}

/**
 * O pedido é para mim? O destinatário vai DENTRO do pedido porque, com a cifra de ponta a ponta, o LiveKit cifra o pacote
 * inteiro, o `destinationIdentities` junto: o servidor não o vê e entrega a todos. Em 20/12/2026 uma pessoa não abria a tela
 * de UMA outra, e três que transmitiam passaram para VP8. Página antiga não diz a quem: continua valendo para quem receber.
 */
export function pedidoEParaMim(pedido: PedidoDeTroca, minhaIdentidade: string): boolean {
  return pedido.para === null || pedido.para === minhaIdentidade;
}

/** Pedir troca só faz sentido quando a imagem não é VP8 (VP8 é o que todo navegador abre; não há para onde ir). */
export function valeAPenaPedir(codec: string | null): boolean {
  return codec === null || !/^VP8\b/i.test(codec);
}

// ---------- quem transmite ----------

let soVp8Ate = 0;

export function lembrarSoVp8(agora: number) {
  soVp8Ate = agora + SO_VP8_MS;
}

/**
 * A PLACA QUE NÃO ENTREGA QUADRO (10/12/2026, o caso do Mateus, com o AMDh264Encoder): a medição da transmissão viu a
 * captura andando e o codificador em zero, e a tela foi trocada para VP8. Isso é do APARELHO, não da sala: fica guardado
 * por uma semana, e as telas seguintes já saem em VP8 (sem os ~8 s sem imagem a cada transmissão).
 */
const CHAVE_DA_PLACA = 'syden.h264SemQuadros';
export const PLACA_SEM_QUADROS_MS = 7 * 24 * 60 * 60_000;

export function lembrarPlacaSemQuadros(agora: number) {
  try {
    localStorage.setItem(CHAVE_DA_PLACA, String(agora));
  } catch {
    // sem localStorage, vale só a lembrança de 3 horas
  }
}

function placaSemQuadros(agora: number): boolean {
  try {
    const quando = Number(localStorage.getItem(CHAVE_DA_PLACA));
    return quando > 0 && agora - quando < PLACA_SEM_QUADROS_MS;
  } catch {
    return false;
  }
}

/**
 * A SONDA DO H.264 (sondaDoCodificador.ts) roda uma vez por semana em cada aparelho, depois de QUALQUER troca para VP8 (a da
 * placa que não entrega quadro E a pedida por quem assiste) e quando a tela já nasce em VP8 pela lembrança. Até 11/12/2026 ela
 * só rodava na primeira: no caso do Mateus, quem assistia pediu a troca antes, e a sonda nunca rodou.
 */
const CHAVE_DA_SONDA = 'syden.sondaH264';
export const SONDA_A_CADA_MS = 7 * 24 * 60 * 60_000;

/** Se a sonda deve rodar agora (e, se sim, já marca: duas trocas seguidas não a rodam duas vezes). */
export function sondaPendente(agora: number): boolean {
  try {
    const quando = Number(localStorage.getItem(CHAVE_DA_SONDA));
    if (quando > 0 && agora - quando < SONDA_A_CADA_MS) return false;
    localStorage.setItem(CHAVE_DA_SONDA, String(agora));
    return true;
  } catch {
    return false;
  }
}

/** A sonda não terminou (a aba foi escondida no meio): a próxima tentativa pode rodar. */
export function desmarcarSonda() {
  try {
    localStorage.removeItem(CHAVE_DA_SONDA);
  } catch {
    // sem localStorage, a sonda nem roda
  }
}

/**
 * Por que a tela saiu em VP8, para o diário (24/12/2026: o Mateus passou dias em VP8 pelo processador, com uma placa que
 * codifica H.264, e nada dizia o motivo). null quando ela não saiu em VP8.
 */
export function motivoDoVp8(escolhido: string, motivoDaEscolha: string, agora: number): string | null {
  if (codecDaProximaTela(escolhido, agora) !== 'vp8') return null;
  if (escolhido === 'vp8') {
    return motivoDaEscolha === 'processador' ? 'o navegador diz que a placa não codifica VP9 nem H.264' : 'não deu para perguntar à placa';
  }
  if (placaSemQuadros(agora)) return 'a placa deste aparelho não entregou quadro há menos de uma semana';
  return 'alguém não abriu o H.264 há menos de 3 horas';
}

/**
 * O codec com que a próxima tela sai: o escolhido, ou VP8 se alguém da sala já não abriu o H.264, ou se a placa deste
 * aparelho já não entregou quadro nenhum.
 */
export function codecDaProximaTela<C extends string>(escolhido: C, agora: number): C | 'vp8' {
  if (escolhido !== 'vp8' && placaSemQuadros(agora)) return 'vp8';
  return escolhido === 'h264' && agora < soVp8Ate ? 'vp8' : escolhido;
}

export function esquecerSoVp8() {
  soVp8Ate = 0;
}

// ---------- quem assiste ----------

/** Pedidos em aberto, por quem transmite: para contar ao diário se a imagem voltou depois da troca. */
const pedidos = new Map<string, { quando: number; codec: string | null }>();
const PEDIDO_VALE_MS = 2 * 60_000;

export function anotarPedido(identidade: string, codec: string | null, agora: number) {
  pedidos.set(identidade, { quando: agora, codec });
}

/** O pedido em aberto para quem transmite (e o tira da lista), ou null. */
export function pedidoAtendido(identidade: string, agora: number): { segundos: number; codec: string | null } | null {
  const p = pedidos.get(identidade);
  if (!p) return null;
  pedidos.delete(identidade);
  if (agora - p.quando > PEDIDO_VALE_MS) return null;
  return { segundos: Math.round((agora - p.quando) / 1000), codec: p.codec };
}

export function jaPediu(identidade: string, agora: number): boolean {
  const p = pedidos.get(identidade);
  return Boolean(p && agora - p.quando <= PEDIDO_VALE_MS);
}
