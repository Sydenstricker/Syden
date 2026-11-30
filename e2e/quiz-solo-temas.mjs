// OS QUIZZES NO SOLO, TEMA A TEMA (30/11/2026, relato de quem usa: "animais, mitologia não estavam funcionando"). Pelo
// computador do quarto, sem chamada: cada quiz abre, mostra a largada, começa, e um chute pela lista vira uma linha.
//
//   node e2e/quiz-solo-temas.mjs   (API de teste na 3099 e site na 5174; não precisa do LiveKit)
//   TEMAS="Mitologia,Animais" para escolher
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const FOTOS = process.env.FOTOS ?? path.join('e2e', 'fotos', 'quiz-solo');
fs.mkdirSync(FOTOS, { recursive: true });
const s = Date.now().toString().slice(-5);
const TEMAS = (process.env.TEMAS ?? 'Monstros,Mitologia,Países,Elementos,Dinossauros,Estados,Animais').split(',');

const { browser } = await abrirNavegador();
try {
  const duda = vigiar(await (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage());
  const erros = [];
  duda.on('pageerror', (e) => erros.push(String(e)));
  duda.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 400) erros.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  await cadastrar(duda, 'quizsolo' + s);
  await dispensarPresentes(duda);
  const painel = duda.locator('.jogos-painel');
  const abrirEstante = async () => {
    await duda.reload();
    await dispensarPresentes(duda);
    await duda.locator('.rail-logo').click();
    const quarto = await (await duda.waitForSelector('.quarto-novo iframe', { timeout: 30000 })).contentFrame();
    await quarto.waitForFunction(() => typeof window.visitaDoTeste === 'function', null, { timeout: 60000 });
    await duda.waitForTimeout(1000);
    await quarto.evaluate(() => parent.postMessage({ syden: 'quarto', acao: 'computador' }, location.origin));
    await duda.locator('.area-de-trabalho [data-icone="mini-games"]').click();
    await painel.waitFor();
  };

  for (const tema of TEMAS) {
    await abrirEstante();
    erros.length = 0;
    const botao = painel.locator('.jogos-solo button', { hasText: new RegExp(tema, 'i') }).first();
    if (!(await botao.count())) {
      falhou(`${tema}: sem botão na aba Solo`);
      continue;
    }
    await botao.click();
    await duda.waitForTimeout(1500);
    await duda.screenshot({ path: path.join(FOTOS, `${tema}-1-largada.png`) });
    // a largada (rodadas, categoria): o primeiro botão de começar que existir
    const comecar = duda.locator('.minijogo button', { hasText: /^(Começar|Tudo|Todas)/ }).first();
    if (await comecar.count()) await comecar.click().catch(() => {});
    await duda.waitForTimeout(1500);
    const campo = duda.locator('.quiz input').first();
    if (!(await campo.count())) {
      await duda.screenshot({ path: path.join(FOTOS, `${tema}-2-sem-campo.png`) });
      falhou(`${tema}: o campo de chute não apareceu. Erros: ${erros.join(' | ') || 'nenhum'}`);
    } else {
      await campo.fill('a');
      await duda.waitForTimeout(500);
      await duda.screenshot({ path: path.join(FOTOS, `${tema}-2-lista.png`) });
      await campo.press('Enter');
      await duda.waitForTimeout(1200);
      const linhas = await duda.locator('.quiz tbody tr, .quiz-linha').count();
      await duda.screenshot({ path: path.join(FOTOS, `${tema}-3-chute.png`) });
      linhas > 0 ? ok(`${tema}: o chute virou linha (${linhas})`) : falhou(`${tema}: o chute não virou linha. Erros: ${erros.join(' | ') || 'nenhum'}`);
    }
    if (erros.length) console.log('  erros:', erros.join(' | '));
    // volta à estante
    await duda.request.delete('http://localhost:3099/api/minijogo-solo', {
      headers: { authorization: 'Bearer ' + (await duda.evaluate(() => localStorage.getItem('janja.token'))) },
    });
  }
} catch (e) {
  falhou(String(e));
} finally {
  await browser.close();
  resumo('quiz-solo-temas');
}
