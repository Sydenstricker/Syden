// A MOLDURA COMUM DOS JOGOS (01/01/2027, web/src/MolduraDoJogo.tsx), no celular em pé, com toques de verdade (CDP):
//
// 1. Chefe da turma: abre na tela cheia DEITADA, e a alavanca desconta o giro (descer o dedo na tela anda para a DIREITA);
// 2. sair e voltar da tela cheia não reinicia o jogo (é o mesmo canvas);
// 3. Esquadrilha: a tela cheia em pé, e o dedo EMBAIXO da cena leva a nave;
// 4. Pulo do coelho: o botão ▶ anda (junta cenouras), e o botão de pausa pausa.
//
//   API na 3099 e site na 5174; sem LiveKit.   SO=chefe,nave,pulo escolhe as cenas
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo } from './ajuda.mjs';

const SO = (process.env.SO ?? 'chefe,nave,pulo').split(',');
const { browser } = await abrirNavegador({ argsExtras: ['--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const GRANDE = { width: 1400, height: 1000 };
const PEQUENA = { width: 390, height: 844 };

async function cena(nome, botao, rodar) {
  if (!SO.includes(nome)) return;
  const ctx = await browser.newContext({ viewport: PEQUENA, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const enviados = [];
  p.on('websocket', (ws) => ws.on('framesent', (f) => String(f.payload).includes('tempo-real') && enviados.push(String(f.payload))));
  p.on('pageerror', (e) => falhou(`${nome}: ${String(e).slice(0, 200)}`));
  try {
    await p.setViewportSize(GRANDE);
    await cadastrar(p, 'mol' + nome + Date.now().toString().slice(-5));
    await dispensarPresentes(p);
    await p.locator('.rail-logo').click();
    const quarto = await (await p.waitForSelector('.quarto-novo iframe', { timeout: 30000 })).contentFrame();
    await quarto.waitForFunction(() => typeof window.visitaDoTeste === 'function', null, { timeout: 60000 });
    await quarto.evaluate(() => parent.postMessage({ syden: 'quarto', acao: 'computador' }, location.origin));
    await p.locator('.area-de-trabalho [data-icone="mini-games"]').click();
    await p.setViewportSize(PEQUENA);
    await p.locator('.jogos-solo li button', { hasText: botao }).first().dispatchEvent('click');
    await rodar(p, { dedo: await dedo(p), ultimo: () => enviados.map(lerLugar).filter(Boolean).at(-1) });
  } catch (e) {
    falhou(`${nome}: ${String(e).split('\n')[0]}`);
  }
  await ctx.close();
}
/** O lugar do coelho ou da nave na última mensagem mandada ao servidor. */
function lerLugar(quadro) {
  try {
    const d = JSON.parse(quadro.slice(quadro.indexOf('[')))[1].dados;
    return typeof d.x === 'number' ? { x: d.x, y: d.y } : null;
  } catch {
    return null;
  }
}
/** Um dedo de verdade: toca, arrasta e segura. */
async function dedo(p) {
  const cdp = await p.context().newCDPSession(p);
  const mandar = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  return {
    async arrastar(x0, y0, x1, y1, segura) {
      await mandar('touchStart', x0, y0);
      for (let k = 1; k <= 6; k++) await mandar('touchMove', x0 + ((x1 - x0) * k) / 6, y0 + ((y1 - y0) * k) / 6);
      await p.waitForTimeout(segura);
      await mandar('touchEnd');
    },
    async segurar(x, y, ms) {
      await mandar('touchStart', x, y);
      await p.waitForTimeout(ms);
      await mandar('touchEnd');
    },
  };
}
const meio = (c) => ({ x: c.x + c.width / 2, y: c.y + c.height / 2 });

await cena('chefe', 'O chefe da turma', async (p, { dedo, ultimo }) => {
  await p.locator('.minijogo button', { hasText: 'Toupeira-rei' }).first().click();
  await p.locator('body > .moldura.cheia.deitada canvas').waitFor({ timeout: 15000 });
  const tela = await p.locator('.moldura-cena').boundingBox();
  tela.width > 380 && tela.height > 650 ? ok(`o Chefe ocupa a tela deitado (${Math.round(tela.width)} × ${Math.round(tela.height)})`) : falhou('a cena ficou pequena: ' + JSON.stringify(tela));
  await p.waitForTimeout(3500);
  const a = meio(await p.locator('.alavanca-dos-jogos').boundingBox());
  await dedo.arrastar(a.x, a.y, a.x, a.y + 2, 100);
  const antes = ultimo();
  await dedo.arrastar(a.x, a.y, a.x, a.y + 45, 700); // desce na tela
  const depois = ultimo();
  depois.x - antes.x > 15 && Math.abs(depois.y - antes.y) < 12
    ? ok(`descer o dedo anda para a direita no jogo (x ${antes.x} → ${depois.x})`)
    : falhou(`o dedo foi para o lado errado: ${JSON.stringify(antes)} → ${JSON.stringify(depois)}`);
  await dedo.arrastar(a.x, a.y, a.x + 45, a.y, 500); // para a direita na tela
  const cima = ultimo();
  cima.y < depois.y - 8 ? ok('e para a direita na tela sobe no jogo') : falhou(`não subiu: ${JSON.stringify(depois)} → ${JSON.stringify(cima)}`);
  await p.evaluate(() => (document.querySelector('.moldura canvas').marca = 1));
  await p.getByRole('button', { name: 'Sair da tela cheia' }).click();
  const mesma = await p.evaluate(() => document.querySelector('.minijogo .moldura canvas')?.marca === 1);
  mesma ? ok('sair da tela cheia volta ao painel com o mesmo jogo') : falhou('o jogo foi refeito ao sair da tela cheia');
  await p.locator('.minijogo').getByRole('button', { name: 'Tela cheia' }).click();
  (await p.evaluate(() => document.querySelector('body > .moldura canvas')?.marca === 1)) ? ok('e voltar também') : falhou('o jogo foi refeito ao voltar');
});

await cena('nave', 'Esquadrilha da toca', async (p, { dedo, ultimo }) => {
  await p.locator('.minijogo button', { hasText: 'Horta' }).first().click();
  await p.locator('body > .moldura.cheia.alta canvas').waitFor({ timeout: 15000 });
  (await p.locator('.moldura.deitada').count()) === 0 ? ok('a Esquadrilha fica em pé') : falhou('a Esquadrilha deitou');
  await p.waitForTimeout(4200);
  const c = await p.locator('.moldura-cena').boundingBox();
  const y = c.y + c.height + 90;
  const antes = ultimo();
  await dedo.arrastar(200, y, 290, y, 500);
  const depois = ultimo();
  depois.x - antes.x > 15 ? ok(`o dedo embaixo da cena leva a nave (x ${Math.round(antes.x)} → ${Math.round(depois.x)})`) : falhou(`a nave não foi: ${JSON.stringify(antes)} → ${JSON.stringify(depois)}`);
});

await cena('pulo', 'Pulo do coelho', async (p, { dedo }) => {
  await p.locator('.minijogo').getByRole('button', { name: 'Começar' }).click();
  await p.locator('body > .moldura.cheia.deitada canvas').waitFor({ timeout: 15000 });
  await p.waitForTimeout(4500);
  const b = meio(await p.locator('[data-toque="direita"]').boundingBox());
  await dedo.segurar(b.x, b.y, 2000);
  const placar = await p.locator('.pulo-ficha').innerText();
  Number(/(\d+)\/\d+/.exec(placar)?.[1]) > 0 ? ok('o botão ▶ anda e junta cenouras: ' + placar.replace(/\s+/g, ' ')) : falhou('o coelho não andou: ' + placar);
  await p.getByRole('button', { name: 'Pausar' }).click();
  (await p.locator('.moldura .pausa-do-jogo').count()) ? ok('o botão de pausa pausa') : falhou('não pausou');
});

await browser.close();
resumo('moldura dos jogos');
