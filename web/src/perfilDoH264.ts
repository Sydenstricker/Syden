// O PERFIL DO H.264 DECIDE SE A PLACA CODIFICA (medido em 30/11/2026, relato: o LoL do saibot travava nas lutas
// cheias de magia, com uma RTX 4060 Ti parada; no Discord ele transmitia jogos mais pesados sem problema).
//
// O diário de saúde nunca tinha registrado uma transmissão "pela placa", de ninguém. A causa: o LiveKit aceita do H.264
// só o constrained baseline (42e01f) e o high (64001f), e responde com o 42e01f na frente. No Chrome 158 (e no app), o
// 42e01f sai pelo OpenH264, POR SOFTWARE, nas duas versões da tela; o 42001f, o main (4d) e o high (64) saem pela placa
// (D3D12 ou o codificador da NVIDIA). Simulcast e a cifra de ponta a ponta não mudam nada disso: medido caso a caso.
//
// A SAÍDA: quando o navegador oferece o H.264 main ou high (e ele só oferece se a placa codifica esses perfis: o OpenH264
// faz só o baseline), a oferta de vídeo que ENVIA vai sem os perfis baseline (42…). O servidor então escolhe o high, a
// placa codifica, e quem assiste decodifica pela placa também (medido no LiveKit de produção). Os outros codecs ficam
// na mesma ordem, então VP8 e VP9 não mudam. Sem main ou high, nada muda.
//
// localStorage['syden.h264Placa'] = 'nao' desliga a troca (para medir o antes, ou numa emergência).

/** O começo do profile-level-id (o perfil), ou null se não for H.264 com perfil. */
function perfilDe(codec: RTCRtpCodec): string | null {
  if (codec.mimeType.toLowerCase() !== 'video/h264') return null;
  return /profile-level-id=([0-9a-f]{2})/i.exec(codec.sdpFmtpLine ?? '')?.[1]?.toLowerCase() ?? null;
}

/** O navegador oferece agora o H.264 que sai pela placa (main ou high)? */
export function ofereceH264DaPlaca(codecs: RTCRtpCodec[]): boolean {
  return codecs.some((c) => perfilDe(c) === '64' || perfilDe(c) === '4d');
}

/**
 * Os codecs para um transceiver de vídeo que envia, sem o H.264 baseline quando há main ou high; null quando não há
 * o que mudar (sem main nem high, ou sem baseline para tirar).
 */
export function codecsSemBaseline(codecs: RTCRtpCodec[]): RTCRtpCodec[] | null {
  if (!ofereceH264DaPlaca(codecs)) return null;
  const filtrados = codecs.filter((c) => perfilDe(c) !== '42');
  return filtrados.length === codecs.length ? null : filtrados;
}

let instalado = false;

/** Liga a troca para toda conexão da página. Chamar uma vez, antes de publicar; as seguintes não fazem nada. */
export function preferirH264DaPlaca() {
  if (instalado || typeof RTCPeerConnection === 'undefined' || typeof RTCRtpSender?.getCapabilities !== 'function') return;
  if (typeof RTCRtpTransceiver === 'undefined' || typeof RTCRtpTransceiver.prototype.setCodecPreferences !== 'function') return;
  try {
    if (localStorage.getItem('syden.h264Placa') === 'nao') return;
  } catch {
    // sem localStorage, a troca vale
  }
  instalado = true;
  const original = RTCPeerConnection.prototype.addTransceiver;
  RTCPeerConnection.prototype.addTransceiver = function (this: RTCPeerConnection, trilha, init) {
    const transceiver = original.call(this, trilha, init);
    try {
      const tipo = typeof trilha === 'string' ? trilha : trilha.kind;
      const envia = !init?.direction || init.direction === 'sendonly' || init.direction === 'sendrecv';
      if (tipo === 'video' && envia) {
        const codecs = codecsSemBaseline(RTCRtpSender.getCapabilities('video')?.codecs ?? []);
        if (codecs) transceiver.setCodecPreferences(codecs);
      }
    } catch {
      // Se o navegador recusar, a oferta sai como sempre saiu.
    }
    return transceiver;
  } as RTCPeerConnection['addTransceiver'];
}
