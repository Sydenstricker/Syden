// O QUARTO E O COMPUTADOR NO CELULAR (01/01/2027, relato dele num iPhone: "compactada demais", "muito pequeno").
// - O quarto (2D e 3D) passa da largura da tela, começa no meio, desliza com o dedo, e o toque num móvel continua valendo.
// - O computador é a tela inteira: as capas aparecem, a aba desliza, e os botões de sair cabem no dedo.
//
//   node e2e/quarto-no-celular.mjs   (API na 3099 e site na 5174)   ANTES=1 só fotografa
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const FOTOS = path.join('e2e', 'fotos', 'quarto-no-celular');
fs.mkdirSync(FOTOS, { recursive: true });
const conferir = (certo, texto) => (certo ? ok : falhou)(texto);
const s = Date.now().toString().slice(-5);
const { browser } = await abrirNavegador({ argsExtras: ['--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 750 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = vigiar(await ctx.newPage());
  await cadastrar(p, 'celq' + s);
  await dispensarPresentes(p);
  const quadro = async () => {
    const q = await (await p.waitForSelector('.quarto-novo iframe', { timeout: 60000, state: 'attached' })).contentFrame();
    await q.waitForFunction(() => typeof window.visitaDoTeste === 'function', null, { timeout: 60000 });
    return q;
  };
  const foto = (n) => p.screenshot({ path: path.join(FOTOS, n + (process.env.ANTES ? '-antes' : '') + '.png') });
  await p.locator('.rail-logo').tap(); // no celular, a entrada é a lista de canais; o início abre pelo logo
  await quadro();
  await p.waitForTimeout(1500);
  await foto('quarto-2d');
  const cdp = await ctx.newCDPSession(p);
  const deslizar = async (x, y, dx, dy) => {
    const t = (type, pontos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pontos });
    await t('touchStart', [{ x, y }]);
    for (let i = 1; i <= 12; i++) {
      await t('touchMove', [{ x: x + (dx * i) / 12, y: y + (dy * i) / 12 }]);
      await p.waitForTimeout(16);
    }
    await t('touchEnd', []);
    await p.waitForTimeout(500);
  };
  const medida = () => p.evaluate(() => { const c = document.querySelector('.quarto-rolagem'); const r = document.querySelector('.quarto-novo, .quarto3d').getBoundingClientRect(); return { largura: c?.clientWidth, cena: Math.round(r.width), x: Math.round(c?.scrollLeft), max: c ? c.scrollWidth - c.clientWidth : 0, estouro: document.documentElement.scrollWidth - innerWidth }; });
  if (!process.env.ANTES) {
    const a = await medida();
    conferir(a.cena > a.largura * 1.25, `2D: o quarto tem ${a.cena} px numa caixa de ${a.largura}`);
    conferir(Math.abs(a.x - a.max / 2) < 4 && a.estouro <= 0, `2D: começa no meio (${a.x} de ${a.max}), e a página não estoura para o lado`);
    await deslizar(300, 260, -160, 0);
    const b = await medida();
    conferir(b.x > a.x + 40, `2D: o dedo desliza o quarto (${a.x} → ${b.x})`);
    await foto('quarto-2d-deslizado');
    const casa = () => p.locator('.home').evaluate((e) => e.scrollTop);
    const antes = await casa();
    await deslizar(230, 420, 0, -200);
    conferir((await casa()) > antes || (await p.locator('.home').evaluate((e) => e.scrollHeight <= e.clientHeight)), '2D: e para cima rola a página');
    await p.locator('.home').evaluate((e) => e.scrollTo(0, 0));
  }
  const q = await quadro();
  await q.evaluate(() => parent.postMessage({ syden: 'quarto', acao: 'computador' }, location.origin));
  await p.locator('.area-de-trabalho [data-icone="mini-games"]').waitFor();
  await p.waitForTimeout(300);
  await foto('computador');
  await p.locator('.area-de-trabalho [data-icone="mini-games"]').click();
  await p.locator('.jogos-painel .jogos-solo li button').first().waitFor();
  await p.waitForTimeout(400);
  await foto('mini-games');
  if (!process.env.ANTES) {
    const m = await p.evaluate(() => {
      const r = document.querySelector('.monitor-do-quarto').getBoundingClientRect();
      const painel = document.querySelector('.jogos-painel').getBoundingClientRect();
      const inteiros = [...document.querySelectorAll('.jogos-solo li button')].filter((b) => b.getBoundingClientRect().bottom <= painel.bottom).length;
      const sair = document.querySelector('.barra-retro-desligar').getBoundingClientRect();
      return { largura: Math.round(r.width), altura: Math.round(r.height), inteiros, sair: Math.min(sair.width, sair.height), capas: [...document.querySelectorAll('.jogos-solo li')].every((l) => l.querySelector('svg')), lado: document.querySelector('.jogos-painel').scrollWidth - document.querySelector('.jogos-painel').clientWidth };
    });
    conferir(m.largura >= 370 && m.altura >= 720, `computador: a tela inteira (${m.largura} × ${m.altura})`);
    conferir(m.inteiros >= 9 && m.capas, `computador: ${m.inteiros} jogos à vista sem rolar, com a capa`);
    conferir(m.sair >= 40 && m.lado <= 0, `computador: o botão de sair tem ${m.sair} px, e nada passa para o lado`);
    await p.locator('.fichario-ficha').last().scrollIntoViewIfNeeded();
    await p.locator('.fichario-ficha').last().click();
    await p.waitForTimeout(300);
    await foto('mini-games-aba');
  }
  await p.locator('.janela-retro-fechar').click();
  await p.locator('.barra-retro-desligar').click();
  await p.locator('.quarto-estilo-botao').click();
  await p.locator('.quarto3d-caixa:not(.escondida)').waitFor({ timeout: 40000 });
  await p.waitForTimeout(2500);
  await foto('quarto-3d');
  if (!process.env.ANTES) {
    const a = await medida();
    conferir(a.cena > a.largura * 1.25, `3D: o quarto tem ${a.cena} px numa caixa de ${a.largura}`);
    await deslizar(300, 260, -160, 0);
    conferir((await medida()).x > a.x + 40, '3D: o dedo desliza o quarto');
  }
} catch (e) {
  falhou(e.stack ?? String(e));
} finally {
  await browser.close();
  resumo('quarto no celular');
}
