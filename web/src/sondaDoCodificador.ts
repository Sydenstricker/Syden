/**
 * A SONDA DO CODIFICADOR (10/12/2026, pedido dele: "quando o Mateus e outros usuários AMD tiverem problemas, já teremos
 * as respostas no log").
 *
 * Quando a placa aceita o H.264 e não entrega quadro nenhum (useVoice.ts, "A PLACA QUE NÃO ENTREGA QUADRO"), a tela vai
 * para VP8 e, logo depois, com a placa já livre, esta sonda mede NO PRÓPRIO COMPUTADOR o que funciona: cada combinação de
 * perfil do H.264, tamanho e número de versões é codificada por ~2,5 s numa ligação de vídeo que não sai da página (duas
 * RTCPeerConnection ligadas uma à outra, sem servidor), com uma imagem de teste desenhada por código. Para cada uma, o
 * diário recebe quantos quadros saíram por segundo e se foi pela placa. Junto vai o nome da placa (o que o WebGL diz).
 *
 * Nada da tela de ninguém passa por aqui, e nada sai do computador além das linhas do diário.
 */

export interface CasoDaSonda {
  /** o nome curto no diário */
  nome: string;
  /** o começo do profile-level-id ("64" high, "4d" main, "42e0" constrained baseline, "4200" baseline) */
  perfil: string;
  largura: number;
  altura: number;
  /** quantas versões ao mesmo tempo (cada uma um codificador aberto na placa, como as duas versões da tela) */
  versoes: 1 | 2;
}

export const CASOS_DA_SONDA: CasoDaSonda[] = [
  { nome: 'high 720', perfil: '64', largura: 1280, altura: 720, versoes: 1 },
  { nome: 'main 720', perfil: '4d', largura: 1280, altura: 720, versoes: 1 },
  { nome: 'base 720', perfil: '4200', largura: 1280, altura: 720, versoes: 1 },
  { nome: 'cbase 720', perfil: '42e0', largura: 1280, altura: 720, versoes: 1 },
  { nome: 'high 1080', perfil: '64', largura: 1920, altura: 1080, versoes: 1 },
  { nome: 'high 1080×2', perfil: '64', largura: 1920, altura: 1080, versoes: 2 },
];

export interface ResultadoDoCaso {
  nome: string;
  /** null: o navegador não oferece esse perfil */
  qps: number | null;
  /** true pela placa, false pelo processador, null sem dizer */
  placa: boolean | null;
  codificador: string | null;
}

/** O nome da placa de vídeo, pelo WebGL (null se o navegador esconde). */
export function nomeDaPlaca(): string | null {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const nome = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    // "ANGLE (AMD, AMD Radeon RX 6600 (0x000073FF) Direct3D11 vs_5_0 ps_5_0, D3D11)" → "AMD Radeon RX 6600"
    const texto = String(nome ?? '');
    const dentro = /ANGLE \([^,]+, ([^,(]+)/.exec(texto)?.[1]?.trim();
    return (dentro || texto).slice(0, 60) || null;
  } catch {
    return null;
  }
}

/** Os codecs H.264 do navegador com esse perfil e o modo de pacote 1 (o que o WebRTC usa). */
export function codecsDoPerfil(codecs: RTCRtpCodec[], perfil: string): RTCRtpCodec[] {
  return codecs.filter((c) => {
    if (c.mimeType.toLowerCase() !== 'video/h264') return false;
    const fmtp = (c.sdpFmtpLine ?? '').toLowerCase();
    const id = /profile-level-id=([0-9a-f]{6})/.exec(fmtp)?.[1];
    return Boolean(id?.startsWith(perfil)) && /packetization-mode=1/.test(fmtp);
  });
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function medirCaso(caso: CasoDaSonda): Promise<ResultadoDoCaso> {
  const vazio: ResultadoDoCaso = { nome: caso.nome, qps: null, placa: null, codificador: null };
  const codecs = codecsDoPerfil(RTCRtpSender.getCapabilities('video')?.codecs ?? [], caso.perfil);
  if (codecs.length === 0) return vazio;

  const canvas = Object.assign(document.createElement('canvas'), { width: caso.largura, height: caso.altura });
  const ctx = canvas.getContext('2d');
  let n = 0;
  // uma imagem que muda a cada quadro (o codificador não pula quadro parado)
  const desenhar = setInterval(() => {
    if (!ctx) return;
    n++;
    ctx.fillStyle = `hsl(${(n * 9) % 360} 60% 45%)`;
    ctx.fillRect(0, 0, caso.largura, caso.altura);
    ctx.fillStyle = '#fff';
    ctx.fillRect((n * 23) % caso.largura, (n * 11) % caso.altura, 160, 90);
  }, 1000 / 30);
  const fluxo = canvas.captureStream(30);
  const faixa = fluxo.getVideoTracks()[0];
  const envia = new RTCPeerConnection();
  const recebe = new RTCPeerConnection();
  envia.onicecandidate = (e) => e.candidate && void recebe.addIceCandidate(e.candidate).catch(() => {});
  recebe.onicecandidate = (e) => e.candidate && void envia.addIceCandidate(e.candidate).catch(() => {});
  try {
    // duas versões = dois transceivers, cada um com o seu codificador (o tamanho menor no segundo), como a tela
    const tamanhos = caso.versoes === 2 ? [1, 2] : [1];
    for (const reducao of tamanhos) {
      const t = envia.addTransceiver(faixa, { direction: 'sendonly', sendEncodings: [{ scaleResolutionDownBy: reducao, maxBitrate: 4_000_000 }] });
      t.setCodecPreferences(codecs);
    }
    await envia.setLocalDescription(await envia.createOffer());
    await recebe.setRemoteDescription(envia.localDescription!);
    await recebe.setLocalDescription(await recebe.createAnswer());
    await envia.setRemoteDescription(recebe.localDescription!);
    const ler = async () => {
      let quadros = 0;
      let andando = 0;
      let placa: boolean | null = null;
      let codificador: string | null = null;
      (await envia.getStats()).forEach((e: Record<string, unknown>) => {
        if (e.type !== 'outbound-rtp' || e.kind !== 'video') return;
        quadros += Number(e.framesEncoded ?? 0);
        if (Number(e.framesEncoded ?? 0) >= 5) andando++;
        if (typeof e.powerEfficientEncoder === 'boolean') placa = (placa ?? false) || e.powerEfficientEncoder;
        if (typeof e.encoderImplementation === 'string' && e.encoderImplementation) codificador = e.encoderImplementation;
      });
      return { quadros, andando, placa, codificador };
    };
    // Conta só depois de CADA versão ter aberto o codificador e soltado uns quadros (01/01/2027: com um segundo fixo, as duas
    // versões deram 36 numa vez e 4 na outra, na mesma placa). Placa que não entrega nada: 4 s, e a medida dá zero.
    await esperar(800);
    for (let i = 0; i < 16 && (await ler()).andando < caso.versoes; i++) await esperar(200);
    await esperar(300);
    const a = await ler();
    await esperar(1500);
    const b = await ler();
    return { nome: caso.nome, qps: Math.round((b.quadros - a.quadros) / 1.5), placa: b.placa, codificador: b.codificador };
  } catch {
    return vazio;
  } finally {
    clearInterval(desenhar);
    faixa?.stop();
    envia.close();
    recebe.close();
  }
}

/**
 * Mede os casos, um de cada vez (cada um abre e fecha os seus codificadores). SÓ COM A ABA À VISTA: escondida, o navegador
 * segura o relógio da página em um passo por segundo, e a sonda media isso, não a placa (24/12/2026: dois computadores com AMD
 * deram "1 q/s" em tudo, até no perfil do processador, transmitindo a 30). Se ela for escondida no meio, devolve null.
 */
export async function sondarCodificador(
  casos: CasoDaSonda[] = CASOS_DA_SONDA,
  medir: (caso: CasoDaSonda) => Promise<ResultadoDoCaso> = medirCaso,
): Promise<ResultadoDoCaso[] | null> {
  if (typeof RTCPeerConnection === 'undefined' || typeof RTCRtpSender?.getCapabilities !== 'function') return [];
  let escondida = document.hidden;
  const olhar = () => {
    if (document.hidden) escondida = true;
  };
  document.addEventListener('visibilitychange', olhar);
  try {
    const resultados: ResultadoDoCaso[] = [];
    for (const caso of casos) {
      if (escondida) return null;
      resultados.push(await medir(caso));
    }
    return escondida ? null : resultados;
  } finally {
    document.removeEventListener('visibilitychange', olhar);
  }
}

/** Espera a aba ficar à vista (já está: segue na hora). */
export function abaAVista(): Promise<void> {
  if (!document.hidden) return Promise.resolve();
  return new Promise((ok) => {
    const olhar = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', olhar);
      ok();
    };
    document.addEventListener('visibilitychange', olhar);
  });
}

/** Um caso numa palavra para o diário: "high 720 0 q/s placa", "main 720 30 q/s placa", "cbase 720 —". */
export function resumoDoCaso(r: ResultadoDoCaso): string {
  if (r.qps === null) return `${r.nome} —`;
  const onde = r.placa === true ? ' placa' : r.placa === false ? ' cpu' : '';
  return `${r.nome} ${r.qps} q/s${onde}`;
}

/**
 * As linhas do diário (o servidor corta cada uma em 200 caracteres): a placa e os casos, e os nomes dos codificadores
 * que apareceram, à parte.
 */
export function linhasDaSonda(placa: string | null, resultados: ResultadoDoCaso[]): string[] {
  const casos = resultados.map(resumoDoCaso).join(' · ');
  const nomes = [...new Set(resultados.map((r) => r.codificador).filter(Boolean))].join(', ');
  return [`sonda do H.264 (${placa ?? 'placa ?'}): ${casos}`, nomes ? `sonda do H.264, codificadores: ${nomes}` : null].filter(
    (l): l is string => l !== null,
  );
}
