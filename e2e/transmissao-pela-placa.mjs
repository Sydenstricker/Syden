// A TRANSMISSÃO SAI PELA PLACA (30/11/2026, relato: o LoL do saibot travava nas lutas, com uma RTX 4060 Ti parada). O
// H.264 que o LiveKit escolhia, o constrained baseline (42e01f), saía pelo OpenH264, no processador; agora a oferta vai
// sem o baseline quando a placa codifica o high (perfilDoH264.ts). Este teste prova isso numa chamada de verdade do
// Syden, com a cifra de ponta a ponta ligada:
//
// - a transmissão sai em H.264 HIGH (profile-level-id=64…);
// - quem codifica é a placa (powerEfficientEncoder, e o nome não é OpenH264);
// - quem assiste recebe e decodifica, com a chamada cifrada;
// A cifra em si é provada por e2e/chamada-cifrada.mjs (o LiveKit registra as faixas como cifradas).
//
// PRECISA DE UMA PLACA QUE CODIFIQUE H.264 HIGH, e abre o Chrome COM JANELA (sem janela ele não usa a placa). Numa
// máquina sem isso, o teste diz que não há o que medir, e não falha.
//
//   API de teste na 3099, site na 5174 e o LiveKit local (docker compose -f docker-compose.dev.yml up -d)
//   node e2e/transmissao-pela-placa.mjs
//   SEM_TROCA=1 node e2e/transmissao-pela-placa.mjs   (o antes: deve FALHAR, com o OpenH264 no lugar da placa)
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const { browser } = await abrirNavegador({ comJanela: true });
const s = Date.now().toString().slice(-5);

const PREPARO = () => {
  window.__conexoes = [];
  if (window.__semTroca) localStorage.setItem('syden.h264Placa', 'nao');
  const Original = window.RTCPeerConnection;
  window.RTCPeerConnection = function (...args) {
    const pc = new Original(...args);
    window.__conexoes.push(pc);
    return pc;
  };
  window.RTCPeerConnection.prototype = Original.prototype;
  Object.setPrototypeOf(window.RTCPeerConnection, Original);
  // A "tela" é um jogo de mentira: a imagem inteira muda a cada quadro, como uma luta cheia de magia.
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1920, height: 1080 });
    const ctx = canvas.getContext('2d');
    let n = 0;
    setInterval(() => {
      n++;
      ctx.fillStyle = `hsl(${(n * 7) % 360} 70% 50%)`;
      ctx.fillRect(0, 0, 1920, 1080);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `hsl(${(n * 13 + i * 31) % 360} 80% 60%)`;
        ctx.fillRect((n * 9 + i * 97) % 1920, (i * 53 + n * 5) % 1080, 160, 120);
      }
    }, 1000 / 30);
    return canvas.captureStream(30);
  };
};

/** O vídeo que SAI ou CHEGA nesta página, com o codec, o perfil e quem codifica. */
const medir = (page, direcao) =>
  page.evaluate(async (tipo) => {
    const saida = [];
    for (const pc of window.__conexoes) {
      if (pc.connectionState === 'closed') continue;
      const relatorio = await pc.getStats();
      relatorio.forEach((e) => {
        if (e.type !== tipo || e.kind !== 'video') return;
        if ((e.framesEncoded ?? e.framesDecoded ?? 0) === 0) return;
        const codec = relatorio.get(e.codecId);
        saida.push({
          codec: codec?.mimeType,
          perfil: /profile-level-id=(\w+)/.exec(codec?.sdpFmtpLine ?? '')?.[1] ?? null,
          impl: e.encoderImplementation ?? e.decoderImplementation ?? null,
          placa: e.powerEfficientEncoder ?? e.powerEfficientDecoder ?? null,
          largura: e.frameWidth,
          fps: e.framesPerSecond,
        });
      });
    }
    return saida;
  }, direcao);

async function entrar(nome) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['microphone', 'camera'] });
  const page = vigiar(await ctx.newPage());
  if (process.env.SEM_TROCA) await page.addInitScript(() => { window.__semTroca = true; });
  await page.addInitScript(PREPARO);
  await cadastrar(page, nome);
  await dispensarPresentes(page);
  await page.locator('.rail-list .rail-item').first().click();
  await page.locator('.channel-name', { hasText: /^Sala 2$/ }).first().click();
  await page.locator('.stage-controls').waitFor({ timeout: 30000 });
  return page;
}

try {
  const ana = await entrar('ana' + s);
  const temHigh = await ana.evaluate(() =>
    RTCRtpSender.getCapabilities('video').codecs.some((c) => c.mimeType === 'video/H264' && /profile-level-id=(64|4d)/.test(c.sdpFmtpLine ?? '')),
  );
  if (!temHigh) {
    console.log('— esta máquina não codifica H.264 high pela placa: não há o que medir aqui.');
  } else {
    const bia = await entrar('bia' + s);
    ok('as duas entraram na Sala 2');

    await ana.locator('.stage-controls button[aria-label="Compartilhar tela"]').click();
    await ana.locator('.screenshare-option').first().click();
    await bia.locator('.stream-invite', { hasText: 'ana' + s }).getByRole('button', { name: 'Assistir' }).click();
    await bia.locator('.stage-main video').first().waitFor({ timeout: 20000 });
    await ana.waitForTimeout(10000);

    const saindo = (await medir(ana, 'outbound-rtp')).filter((v) => v.codec === 'video/H264');
    console.log('  sai da Ana:', JSON.stringify(saindo));
    saindo.length ? ok(`a tela sai em H.264 (${saindo.length} versão(ões) com quadros; a grande só sai quando alguém a pede)`) : falhou('nada sai em H.264: ' + JSON.stringify(saindo));
    saindo.length && saindo.every((v) => /^(64|4d)/i.test(v.perfil ?? ''))
      ? ok('no perfil high (ou main), e não no baseline que ia para o processador')
      : falhou('perfil: ' + saindo.map((v) => v.perfil).join(', '));
    saindo.length && saindo.every((v) => v.placa === true && !/OpenH264/.test(v.impl ?? ''))
      ? ok('quem codifica é a placa: ' + saindo[0].impl)
      : falhou('quem codifica: ' + saindo.map((v) => `${v.impl} (placa: ${v.placa})`).join('; '));
    const fpsSaindo = Math.max(...saindo.map((v) => v.fps ?? 0));
    fpsSaindo >= 24 ? ok(`a versão grande sai a ${fpsSaindo} quadros por segundo`) : falhou(`quadros saindo: ${fpsSaindo}`);

    const chegando = (await medir(bia, 'inbound-rtp')).filter((v) => v.codec === 'video/H264');
    console.log('  chega na Bia:', JSON.stringify(chegando));
    chegando.length ? ok('a Bia recebe e decodifica o H.264 (com a chamada cifrada)') : falhou('nada em H.264 chega na Bia');
    const tamanho = await bia.locator('.stage-main video').first().evaluate((v) => v.videoWidth);
    tamanho > 0 ? ok(`a imagem aparece para a Bia (${tamanho} px de largura)`) : falhou('o vídeo da Bia está sem imagem');
  }
} catch (erro) {
  falhou(String(erro));
} finally {
  await browser.close();
  resumo('transmissão pela placa');
}
