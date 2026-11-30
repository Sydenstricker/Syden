// AS REAÇÕES NA JANELA DESTACADA (30/11/2026, relato de quem usa: "os emojis que aparecem por cima da câmera não aparecem na
// janela flutuante"). Carrega o módulo de verdade (web/src/janelaDestacada.ts) pelo site de desenvolvimento e confere os dois
// caminhos, com um vídeo falso (canvas):
//
// - A Document PiP (Chrome e Edge): a reação vira um <img class="janela-reacao"> por cima do vídeo, e some sozinha.
// - O PiP de VÍDEO (o do app): enquanto há reação, o vídeo em PiP passa a mostrar um canvas com o balão desenhado; a janela
//   continua aberta, e quando o balão some ele volta à imagem de antes.
//
//   node e2e/reacoes-na-janela-destacada.mjs   (site de desenvolvimento na 5174; abre um Chrome VISÍVEL: o PiP pede janela)
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { falhou, ok, resumo, SITE } from './ajuda.mjs';

const FOTOS = process.env.FOTOS ?? path.join('e2e', 'fotos', 'reacoes-pip');
fs.mkdirSync(FOTOS, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: false,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => falhou('erro de JS: ' + e.message));
  await page.goto(`${SITE}/app/`);
  await page.evaluate(async () => {
    document.body.innerHTML = '<video id="fonte" muted playsinline autoplay></video><button id="doc">doc</button><button id="vid">vid</button>';
    const tela = document.createElement('canvas');
    tela.width = 640;
    tela.height = 360;
    const ctx = tela.getContext('2d');
    setInterval(() => {
      ctx.fillStyle = '#2a6f97';
      ctx.fillRect(0, 0, 640, 360);
    }, 50);
    const v = document.getElementById('fonte');
    v.srcObject = tela.captureStream(20);
    await v.play();
    const janela = await import('/app/src/janelaDestacada.ts');
    // o MESMO módulo que a janela importa: depois de uma edição, o Vite põe "?t=" no endereço, e outro endereço é outra cópia
    const fonteDoModulo = await (await fetch('/app/src/janelaDestacada.ts')).text();
    const reacoes = await import(fonteDoModulo.match(/from "([^"]*reacoes[^"]*)"/)[1]);
    window.t = { janela, reacoes };
    document.getElementById('doc').onclick = () => janela.destacarVideo(v, 'helena').then((j) => (window.t.doc = j));
    document.getElementById('vid').onclick = async () => {
      await v.requestPictureInPicture();
      window.t.original = v.srcObject;
      window.t.comp = janela.compositorDeReacoes(v);
    };
  });
  await page.waitForTimeout(500);

  // ---- a Document PiP ----
  const temDoc = await page.evaluate(() => typeof window.documentPictureInPicture?.requestWindow === 'function');
  if (!temDoc) falhou('este Chrome não tem a Document PiP');
  else {
    await page.click('#doc');
    await page.waitForTimeout(800);
    await page.evaluate(() => window.t.reacoes.avisarReacao('heart', '1'));
    await page.waitForTimeout(400);
    const antes = await page.evaluate(() => {
      const d = window.documentPictureInPicture.window?.document;
      const img = d?.querySelector('.janela-reacao');
      return { tem: Boolean(img), carregou: img ? img.complete && img.naturalWidth > 0 : false, largura: img?.getBoundingClientRect().width ?? 0 };
    });
    antes.tem && antes.carregou && antes.largura > 20
      ? ok(`Document PiP: o balão apareceu por cima (${Math.round(antes.largura)} px)`)
      : falhou(`Document PiP: ${JSON.stringify(antes)}`);
    await page.waitForTimeout(3600);
    const depois = await page.evaluate(() => window.documentPictureInPicture.window?.document.querySelectorAll('.janela-reacao').length ?? -1);
    depois === 0 ? ok('Document PiP: e sumiu sozinho') : falhou(`Document PiP: sobraram ${depois}`);
    await page.evaluate(() => window.t.doc?.fechar());
    await page.waitForTimeout(500);
  }

  // ---- o PiP de vídeo (o do app) ----
  await page.click('#vid');
  await page.waitForTimeout(800);
  await page.evaluate(() => window.t.reacoes.avisarReacao('laugh', '1'));
  await page.waitForTimeout(700);
  const durante = await page.evaluate(() => {
    const v = document.getElementById('fonte');
    return { emPip: document.pictureInPictureElement === v, trocou: v.srcObject !== window.t.original, faixa: v.srcObject?.getVideoTracks()[0]?.readyState };
  });
  durante.emPip && durante.trocou && durante.faixa === 'live'
    ? ok('PiP de vídeo: com a reação, a janelinha mostra o canvas, e continua aberta')
    : falhou(`PiP de vídeo, durante: ${JSON.stringify(durante)}`);
  // o quadro do canvas: o azul da fonte e, em algum lugar, a cor do balão
  const quadro = await page.evaluate(async () => {
    const v = document.getElementById('fonte');
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const x = c.getContext('2d');
    x.drawImage(v, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let azul = 0;
    let outro = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i] - 0x2a) < 12 && Math.abs(d[i + 1] - 0x6f) < 12 && Math.abs(d[i + 2] - 0x97) < 12) azul++;
      else outro++;
    }
    return { azul, outro, w: c.width, h: c.height, url: c.toDataURL('image/png') };
  });
  fs.writeFileSync(path.join(FOTOS, 'pip-de-video.png'), Buffer.from(quadro.url.split(',')[1], 'base64'));
  quadro.azul > 0 && quadro.outro > 200
    ? ok(`PiP de vídeo: o quadro tem a imagem e o balão por cima (${quadro.outro} px do balão, ${quadro.w}×${quadro.h})`)
    : falhou(`PiP de vídeo: o quadro ${JSON.stringify({ ...quadro, url: undefined })}`);
  await page.waitForTimeout(3800);
  const fim = await page.evaluate(() => {
    const v = document.getElementById('fonte');
    return { emPip: document.pictureInPictureElement === v, voltou: v.srcObject === window.t.original };
  });
  fim.emPip && fim.voltou ? ok('PiP de vídeo: o balão sumiu, a imagem voltou à de antes, e a janela segue aberta') : falhou(`PiP de vídeo, depois: ${JSON.stringify(fim)}`);
  await page.evaluate(() => window.t.comp.parar());
} catch (e) {
  falhou(e.stack ?? String(e));
} finally {
  await browser.close();
  resumo('reações na janela destacada');
}
