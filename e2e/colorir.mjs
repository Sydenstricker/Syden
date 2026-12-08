// O COLORIR DA TOCA (07/12/2026, JogoColorir.tsx): abre pelo computador do quarto (Solo), pinta três áreas, confere o contador,
// o Desfazer, a troca de página e que o que se pintou continua lá depois de recarregar (fica no aparelho). Fotos nos dois temas.
//   node e2e/colorir.mjs   (API de teste na 3099 e site na 5174)
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const FOTOS = process.env.FOTOS ?? path.join('e2e', 'fotos', 'colorir');
fs.mkdirSync(FOTOS, { recursive: true });
const { browser } = await abrirNavegador();
async function abrirOColorir(p) {
  await p.locator('.rail-logo').click().catch(() => {});
  const quarto = await (await p.waitForSelector('.quarto-novo iframe', { timeout: 30000 })).contentFrame();
  await quarto.waitForFunction(() => typeof window.visitaDoTeste === 'function', null, { timeout: 60000 });
  await p.waitForTimeout(600);
  await quarto.evaluate(() => parent.postMessage({ syden: 'quarto', acao: 'computador' }, location.origin));
  await p.locator('[data-icone="mini-games"]').click();
  await p.locator('.jogos-solo li button', { hasText: 'Colorir da toca' }).click();
  await p.locator('.colorir canvas').waitFor();
  await p.waitForTimeout(700);
}
const pixels = (p) => p.locator('.colorir canvas').evaluate((c) => c.toDataURL());
const progresso = (p) => p.locator('.colorir-progresso span').textContent();
const tocar = async (p, x, y) => { const b = await p.locator('.colorir canvas').boundingBox(); await p.mouse.click(b.x + (b.width * x) / 256, b.y + (b.height * y) / 256); await p.waitForTimeout(150); };
try {
  for (const tema of ['dark', 'light']) {
    const p = vigiar(await (await browser.newContext({ viewport: { width: 1400, height: 1000 }, colorScheme: tema })).newPage());
    await cadastrar(p, 'cor' + tema[0] + Date.now().toString().slice(-5));
    await dispensarPresentes(p);
    await p.evaluate((tm) => document.documentElement.setAttribute('data-theme', tm), tema);
    await abrirOColorir(p);
    ok(tema + ': o Colorir abre pelo Solo do computador do quarto');
    const antes = await progresso(p);
    await p.locator('.colorir-cores button').nth(0).click(); await tocar(p, 120, 160); // o pufe
    await p.locator('.colorir-cores button').nth(4).click(); await tocar(p, 120, 245); // o chão de baixo (fundo)
    await p.locator('.colorir-cores button').nth(7).click(); await tocar(p, 60, 120);
    const depois = await progresso(p);
    /^0 de/.test(antes) && !/^0 de/.test(depois) ? ok(`${tema}: pintou (${antes} → ${depois})`) : falhou(`${tema}: o contador não mudou (${antes} → ${depois})`);
    await p.locator('.colorir').screenshot({ path: path.join(FOTOS, `${tema}-pintado.png`) });
    const imgAntes = await pixels(p);
    await p.getByRole('button', { name: 'Desfazer' }).click();
    const desfeito = await progresso(p);
    (await pixels(p)) !== imgAntes ? ok(`${tema}: o Desfazer volta a última pintura (${desfeito})`) : falhou(`${tema}: o Desfazer não mudou nada`);
    await p.reload();
    await dispensarPresentes(p);
    await abrirOColorir(p);
    (await progresso(p)) === desfeito ? ok(`${tema}: depois de recarregar, a pintura continua (${desfeito})`) : falhou(`${tema}: a pintura não ficou guardada (${await progresso(p)})`);
    await p.getByRole('button', { name: 'Próxima' }).click();
    await p.waitForTimeout(500);
    /^0 de/.test(await progresso(p)) ? ok(`${tema}: a página seguinte começa em branco`) : falhou(`${tema}: a página seguinte não está em branco`);
    await p.locator('.colorir').screenshot({ path: path.join(FOTOS, `${tema}-horta.png`) });
    await p.context().close();
  }
  // no celular em pé: o estojo embaixo da folha
  const c = vigiar(await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage());
  await cadastrar(c, 'corm' + Date.now().toString().slice(-5));
  await dispensarPresentes(c);
  await abrirOColorir(c);
  const folha = await c.locator('.colorir-folha').boundingBox(), estojo = await c.locator('.colorir-estojo').boundingBox();
  estojo.y > folha.y + folha.height - 2 ? ok('celular: o estojo vai embaixo da folha') : falhou('celular: o estojo não foi para baixo');
  const larg = await c.evaluate(() => document.documentElement.scrollWidth);
  larg <= 392 ? ok('celular: sem estouro horizontal') : falhou('celular: estoura para o lado (' + larg + ')');
  await c.screenshot({ path: path.join(FOTOS, 'celular.png') });
} finally {
  await browser.close();
}
resumo();
