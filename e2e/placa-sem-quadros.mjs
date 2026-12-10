// A PLACA QUE NÃO ENTREGA QUADRO NENHUM (10/12/2026, o caso do Mateus: "aparece AO VIVO, mas ninguém consegue entrar").
// O diário dele: a captura a 29–57 q/s e as duas versões "sem tamanho, 0 q/s" em H.264 pela placa (AMDh264Encoder).
//
// Aqui a ana "tem placa": o navegador dela responde que o H.264 sai pela placa, então a tela sai em H.264; e o contador
// do codificador (o getStats do RTCRtpSender, que é o que a medição da transmissão lê) diz ZERO quadros enquanto for
// H.264, como a AMD dele. O Syden dela precisa perceber sozinho e republicar em VP8; a bia, assistindo, passa a ver a
// imagem; e a próxima transmissão da ana já sai em VP8 (a lembrança do aparelho).
//
//   node e2e/placa-sem-quadros.mjs   (API de teste na 3099, site na 5174 e LiveKit local)
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const { browser } = await abrirNavegador({ argsExtras: ['--autoplay-policy=no-user-gesture-required'] });
const s = Date.now().toString().slice(-5);

const TELA_FALSA = () => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
    const ctx = canvas.getContext('2d');
    let n = 0;
    setInterval(() => { ctx.fillStyle = `hsl(${(n += 7) % 360} 70% 50%)`; ctx.fillRect(0, 0, 1280, 720); }, 1000 / 30);
    return canvas.captureStream(30);
  };
};
/** A placa da AMD: diz que o H.264 sai por ela, e o codificador H.264 não conta quadro nenhum. */
const PLACA_MUDA = () => {
  const mc = navigator.mediaCapabilities;
  if (mc) mc.encodingInfo = async (c) => ({ supported: true, powerEfficient: /H264/i.test(c?.video?.contentType ?? '') });
  const original = RTCRtpSender.prototype.getStats;
  RTCRtpSender.prototype.getStats = async function () {
    const relatorio = await original.call(this);
    const mimes = new Map();
    relatorio.forEach((e) => { if (e.type === 'codec') mimes.set(e.id, String(e.mimeType)); });
    const copia = new Map();
    relatorio.forEach((e, k) => {
      if (e.type === 'outbound-rtp' && e.kind === 'video' && /H264/i.test(mimes.get(e.codecId) ?? '')) {
        copia.set(k, { ...e, framesEncoded: 0, frameWidth: undefined, frameHeight: undefined, framesPerSecond: 0 });
      } else copia.set(k, e);
    });
    return copia;
  };
  // o codec de verdade de cada envio, pelo relatório do RTCPeerConnection (que não foi mexido)
  window.__conexoes = [];
  const Original = window.RTCPeerConnection;
  window.RTCPeerConnection = function (...args) { const pc = new Original(...args); window.__conexoes.push(pc); return pc; };
  window.RTCPeerConnection.prototype = Original.prototype;
  Object.setPrototypeOf(window.RTCPeerConnection, Original);
};
/** Os codecs que estão SAINDO agora: os envios de vídeo cujo contador de quadros andou em 1,5 s. */
const codecsQueSaem = (page) =>
  page.evaluate(async () => {
    const ler = async () => {
      const m = new Map();
      for (const pc of window.__conexoes ?? []) {
        if (pc.connectionState === 'closed') continue;
        const r = await pc.getStats();
        const mimes = new Map();
        r.forEach((e) => { if (e.type === 'codec') mimes.set(e.id, e.mimeType); });
        r.forEach((e) => { if (e.type === 'outbound-rtp' && e.kind === 'video') m.set(e.id, { mime: mimes.get(e.codecId), q: e.framesEncoded ?? 0 }); });
      }
      return m;
    };
    const a = await ler();
    await new Promise((ok) => setTimeout(ok, 1500));
    const b = await ler();
    const saem = new Set();
    b.forEach((v, k) => { if (v.q > (a.get(k)?.q ?? 0)) saem.add(v.mime); });
    return [...saem];
  });

async function conta(nome, extra) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['microphone'] });
  const page = vigiar(await ctx.newPage());
  await page.addInitScript(TELA_FALSA);
  if (extra) await page.addInitScript(extra);
  await cadastrar(page, nome);
  await dispensarPresentes(page);
  await page.locator('.rail-list .rail-item').first().click();
  await page.locator('.channel-name', { hasText: /^Sala 1$/ }).first().click();
  await page.locator('.stage-controls').waitFor({ timeout: 30000 });
  return page;
}
const diario = [];
const ana = await conta('ana' + s, PLACA_MUDA);
ana.on('request', (r) => { if (r.method() === 'POST' && /client-errors/.test(r.url())) diario.push(r.postData() ?? ''); });
const bia = await conta('bia' + s);

const transmitir = async () => {
  await ana.locator('.stage-controls button[aria-label="Compartilhar tela"]').click();
  await ana.locator('.screenshare-option').first().click();
};
await transmitir();
await bia.locator('.stream-invite', { hasText: 'ana' + s }).getByRole('button', { name: 'Assistir' }).click({ timeout: 20000 });
await ana.waitForTimeout(3000);
const antes = await codecsQueSaem(ana);
antes.some((c) => /H264/i.test(c)) ? ok(`a tela começa em H.264 (${antes.join(', ')})`) : falhou(`a tela não começou em H.264: ${antes.join(', ')}`);

// a medição é a cada 4 s, e a troca pede duas seguidas sem quadro
let depois = [];
for (let i = 0; i < 12; i++) {
  await ana.waitForTimeout(2000);
  depois = await codecsQueSaem(ana);
  if (depois.length && depois.every((c) => /VP8/i.test(c))) break;
}
depois.length && depois.every((c) => /VP8/i.test(c)) ? ok(`sem quadro do H.264, a tela foi republicada em VP8 (${depois.join(', ')})`) : falhou(`a tela não trocou para VP8: ${depois.join(', ')}`);
await bia.waitForTimeout(4000);
const video = await bia.evaluate(() => [...document.querySelectorAll('.stage-main video')].map((v) => ({ w: v.videoWidth, t: v.currentTime })));
video.some((v) => v.w > 0 && v.t > 0) ? ok(`a bia vê a imagem depois da troca (${JSON.stringify(video)})`) : falhou(`a bia não vê a imagem: ${JSON.stringify(video)}`);
diario.some((d) => /não entregou nenhum quadro/.test(d)) ? ok('o diário diz que o codificador não entregou quadro') : falhou('a linha do diário não saiu (' + diario.length + ' envios vistos)');
// A SONDA: ~4 s depois da troca, mede as combinações do H.264 neste computador e conta ao diário (uns 15 s)
for (let i = 0; i < 30 && !diario.some((d) => /sonda do H.264 \(/.test(d)); i++) await ana.waitForTimeout(1000);
const sonda = diario.find((d) => /sonda do H.264 \(/.test(d));
sonda && /high 720/.test(sonda) && /main 720/.test(sonda) && /high 1080×2/.test(sonda)
  ? ok('a sonda contou ao diário: ' + JSON.parse(sonda).message)
  : falhou('a sonda não contou ao diário: ' + (sonda ?? 'nada'));
await ana.waitForTimeout(1500);
const lembrou = await ana.evaluate(() => localStorage.getItem('syden.h264SemQuadros'));
lembrou ? ok('o aparelho lembra da placa muda') : falhou('o aparelho não guardou a lembrança');

// a próxima transmissão já sai em VP8, sem os ~8 s sem imagem
await ana.locator('.stage-controls button[aria-label="Opções da transmissão"]').click();
await ana.locator('.person-menu-item.danger', { hasText: 'Parar de compartilhar' }).click();
await ana.waitForTimeout(2000);
await transmitir();
await ana.waitForTimeout(4000);
const segunda = await codecsQueSaem(ana);
segunda.length && segunda.every((c) => /VP8/i.test(c)) ? ok(`a transmissão seguinte já sai em VP8 (${segunda.join(', ')})`) : falhou(`a seguinte saiu em ${segunda.join(', ')}`);

await resumo('a placa sem quadros');
await browser.close();
