// O TESTE DA PLACA VALE MAIS QUE A RESPOSTA DO NAVEGADOR (01/01/2027, o caso do crono vendo travar o Mateus). O navegador da
// ana diz que a placa não codifica nem VP9 nem H.264, como o do Mateus (RX 9070 XT), e a placa DESTE computador codifica:
//
// 1. a primeira tela sai em VP8, e a sonda mede a placa de verdade e guarda o resultado;
// 2. a tela seguinte sai em H.264 pela placa, sem ninguém escolher nada, e a bia a abre;
// 3. nela, a captura engasga meio segundo a cada 6 s: pouco para "trava ao assistir", e o diário da bia ganha a linha
//    "engasgos ao assistir" quando a transmissão acaba.
//
// Abre o Chrome COM JANELA (sem ela não há placa).
//   API de teste na 3099, site na 5174 e o LiveKit local
//   node e2e/placa-provada.mjs
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const { browser } = await abrirNavegador({ comJanela: true, argsExtras: ['--autoplay-policy=no-user-gesture-required'] });
const s = Date.now().toString().slice(-5);

const PREPARO = () => {
  window.__conexoes = [];
  const Original = window.RTCPeerConnection;
  window.RTCPeerConnection = function (...args) { const pc = new Original(...args); window.__conexoes.push(pc); return pc; };
  window.RTCPeerConnection.prototype = Original.prototype;
  Object.setPrototypeOf(window.RTCPeerConnection, Original);
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1920, height: 1080 });
    const ctx = canvas.getContext('2d');
    let n = 0;
    setInterval(() => {
      if (window.engasgar && Date.now() % 6000 < 600) return;
      n++;
      ctx.fillStyle = '#264';
      ctx.fillRect(0, 0, 1920, 1080);
      ctx.fillStyle = '#fc4';
      for (let i = 0; i < 20; i++) ctx.fillRect((n * 9 + i * 107) % 1920, i * 54, 80, 50);
    }, 1000 / 30);
    return canvas.captureStream(30);
  };
};
const NAVEGADOR_DIZ_NAO = () => {
  if (navigator.mediaCapabilities) navigator.mediaCapabilities.encodingInfo = async () => ({ supported: true, powerEfficient: false });
  if (window.VideoEncoder) window.VideoEncoder.isConfigSupported = async () => ({ supported: false });
};

async function conta(nome, extra) {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 800 }, permissions: ['microphone'] });
  const page = vigiar(await ctx.newPage());
  page.diario = [];
  page.on('request', (r) => { if (r.method() === 'POST' && /client-errors/.test(r.url())) page.diario.push(JSON.parse(r.postData() ?? '{}').message ?? ''); });
  await page.addInitScript(PREPARO);
  if (extra) await page.addInitScript(extra);
  await cadastrar(page, nome);
  await dispensarPresentes(page);
  await page.locator('.rail-list .rail-item').first().click();
  await page.locator('.channel-name', { hasText: /^Sala 1$/ }).first().click();
  await page.locator('.stage-controls').waitFor({ timeout: 30000 });
  return page;
}
/** O vídeo que sai agora: codec, quem codifica e quadros por segundo de cada versão. */
const sai = (page) =>
  page.evaluate(async () => {
    const ler = async () => {
      const m = new Map();
      for (const pc of window.__conexoes) {
        if (pc.connectionState === 'closed') continue;
        const r = await pc.getStats();
        r.forEach((e) => {
          if (e.type === 'outbound-rtp' && e.kind === 'video') m.set(pc.__id ??= Math.random(), m.get(pc.__id) ?? new Map()).get(pc.__id).set(e.id, { codec: r.get(e.codecId)?.mimeType, placa: e.powerEfficientEncoder, impl: e.encoderImplementation, q: e.framesEncoded ?? 0, w: e.frameWidth });
        });
      }
      return m;
    };
    const a = await ler();
    await new Promise((ok) => setTimeout(ok, 2000));
    const b = await ler();
    const saida = [];
    for (const [pc, ms] of b) for (const [id, v] of ms) { const q = v.q - (a.get(pc)?.get(id)?.q ?? 0); if (q > 0) saida.push({ ...v, q: q / 2 }); }
    return saida;
  });
const esperar = async (page, teste, segundos) => {
  for (let i = 0; i < segundos; i++) { const x = page.diario.find((l) => teste.test(l)); if (x) return x; await page.waitForTimeout(1000); }
  return null;
};

try {
  const bia = await conta('bia' + s);
  const ana = await conta('ana' + s, NAVEGADOR_DIZ_NAO); // por último: a aba da ana fica na frente
  const transmitir = async () => {
    await ana.locator('.stage-controls button[aria-label="Compartilhar tela"]').click();
    await ana.locator('.screenshare-option').first().click();
  };
  const parar = async () => {
    await ana.locator('.stage-controls button[aria-label="Opções da transmissão"]').click();
    await ana.locator('.person-menu-item.danger', { hasText: 'Parar de compartilhar' }).click();
    await ana.waitForTimeout(1500);
  };
  await transmitir();
  await ana.waitForTimeout(1000); // antes da sonda, que começa ~4 s depois
  const primeira = await sai(ana);
  primeira.length && primeira.every((v) => /VP8/i.test(v.codec)) ? ok('a primeira sai em VP8: o navegador diz que a placa não serve') : falhou('a primeira: ' + JSON.stringify(primeira));
  const linha = await esperar(ana, /^sonda do H.264 \(/, 35);
  linha ? ok(linha) : falhou('a sonda não rodou');
  await ana.waitForTimeout(500);
  const guardado = await ana.evaluate(() => localStorage.getItem('syden.sondaH264Resultado'));
  /"passou":true/.test(guardado ?? '') ? ok('o aparelho guarda que a placa passou') : falhou('resultado guardado: ' + guardado);
  await parar();

  await transmitir();
  await bia.locator('.stream-invite', { hasText: 'ana' + s }).getByRole('button', { name: 'Assistir' }).click({ timeout: 20000 });
  await ana.waitForTimeout(3000);
  const segunda = await sai(ana);
  console.log('  ', JSON.stringify(segunda));
  segunda.length && segunda.every((v) => /H264/i.test(v.codec) && v.placa === true) ? ok('a seguinte sai em H.264 pela placa') : falhou('a seguinte não saiu pela placa');
  const v = await bia.evaluate(() => { const e = document.querySelector('.stage-main video'); return e && { w: e.videoWidth, t: e.currentTime }; });
  v?.w > 0 && v.t > 0 ? ok(`a bia vê a imagem (${v.w} de largura)`) : falhou('a bia não vê: ' + JSON.stringify(v));

  await ana.evaluate(() => (window.engasgar = true));
  await ana.waitForTimeout(26000);
  await parar();
  const engasgos = await esperar(bia, /^engasgos ao assistir/, 5);
  engasgos ? ok('as paradas curtas foram ao diário: ' + engasgos) : falhou('sem a linha dos engasgos: ' + JSON.stringify(bia.diario));
} catch (erro) {
  falhou(String(erro));
} finally {
  await resumo('a placa provada');
  await browser.close();
}
