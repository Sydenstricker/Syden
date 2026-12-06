import { derivarMusicaDosJogos } from './musicaDosJogos';
import { derivarSomDosJogos } from './somDosJogos';

// O SOM DO MODO LAN (06/12/2026, pedido dele: "o Modo LAN precisa ter som, para a experiência ser legal"). O anfitrião
// manda ao amigo, junto com a imagem e pela mesma ligação direta, o som do jogo: na Corrida, os efeitos e a música desta
// página (uma cópia da mesma saída que vai às caixas de som); no emulador, o som da JANELA escolhida, pela captura do app
// (screenAudio.ts, só o programa dela).

export interface SomDoJogo {
  track: MediaStreamTrack;
  stop: () => void;
}

/** Os efeitos e a música dos jogos desta página numa faixa só (cada um mora no seu contexto de áudio). */
export function somDaPagina(): SomDoJogo | null {
  if (typeof AudioContext === 'undefined') return null;
  const partes = [derivarSomDosJogos(), derivarMusicaDosJogos()].filter((p) => p !== null);
  if (!partes.length) return null;
  const mistura = new AudioContext({ sampleRate: 48000 });
  void mistura.resume().catch(() => {});
  const saida = mistura.createMediaStreamDestination();
  const fontes = partes.map((p) => {
    const f = mistura.createMediaStreamSource(p.stream);
    f.connect(saida);
    return f;
  });
  const track = saida.stream.getAudioTracks()[0];
  if (!track) {
    for (const p of partes) p.parar();
    void mistura.close();
    return null;
  }
  return {
    track,
    stop: () => {
      for (const f of fontes) f.disconnect();
      for (const p of partes) p.parar();
      track.stop();
      void mistura.close();
    },
  };
}

/**
 * O Opus do jogo vai em ESTÉREO, a 128 kbps e sem cortar o "silêncio" (a lição do som da tela de 16/11/2026: com os
 * padrões de voz, música e explosão viram walkie-talkie). Vale nas duas descrições: na oferta (o que eu mando) e na
 * resposta (o que eu aceito receber em estéreo).
 */
export function opusEstereo(sdp: string): string {
  const pt = /a=rtpmap:(\d+) opus\/48000/i.exec(sdp)?.[1];
  if (!pt) return sdp;
  return sdp.replace(new RegExp(`a=fmtp:${pt} ([^\\r\\n]*)`), (_linha, params: string) => {
    const resto = params
      .split(';')
      .map((p) => p.trim())
      .filter((p) => p && !/^(stereo|sprop-stereo|maxaveragebitrate|usedtx)=/i.test(p));
    return `a=fmtp:${pt} ${[...resto, 'stereo=1', 'sprop-stereo=1', 'maxaveragebitrate=128000', 'usedtx=0'].join(';')}`;
  });
}
