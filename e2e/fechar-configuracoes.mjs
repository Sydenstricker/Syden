// O BOTÃO DE FECHAR DAS CONFIGURAÇÕES NO CELULAR (24/12/2026): ele fica fixo no canto, por cima das abas, e em vários idiomas
// cobria a aba do fim da linha. Mede em todos os idiomas, a 390 e 360 px, com as abas de quem administra uma comunidade: o
// botão não encosta em aba nenhuma, fica no canto do fim (à esquerda no árabe) e a página não estoura.
//   node e2e/fechar-configuracoes.mjs   (API na 3099, site na 5174; fotos em e2e/fotos/frases-novas/)
import fs from 'node:fs';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const API = process.env.API ?? 'http://localhost:3099';
const FOTOS = 'e2e/fotos/frases-novas';
fs.mkdirSync(FOTOS, { recursive: true });
const FOTOS_DE = ['pt-BR', 'de', 'ar', 'ru', 'ta', 'my'];
const IDIOMAS = fs.readdirSync('web/src/i18n').map((f) => f.match(/^([a-z]{2,3}(?:-[A-Z]{2})?)\.ts$/)?.[1]).filter(Boolean);
if (!IDIOMAS.includes('pt-BR')) IDIOMAS.unshift('pt-BR');
const { browser } = await abrirNavegador();
try {
  const p = vigiar(await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage());
  await cadastrar(p, 'fec' + Date.now().toString().slice(-6));
  await dispensarPresentes(p);
  const criada = await p.evaluate(async (API) => {
    const token = localStorage.getItem('janja.token');
    const r = await fetch(API + '/api/communities', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify({ name: 'Fechar' }) });
    return r.status;
  }, API);
  criada < 300 ? ok('comunidade própria criada') : falhou('comunidade: ' + criada);
  await p.reload();
  await p.locator('.rail-item[aria-label*="Fechar"], .rail-item[title*="Fechar"]').first().click();
  await p.locator('button[aria-label="Configurações"]').first().click();
  await p.locator('.settings-close').waitFor();
  const abas = await p.locator('.settings-tab').count();
  abas > 12 ? ok(`${abas} abas, com as da comunidade`) : falhou(`só ${abas} abas: faltam as da comunidade`);
  for (const w of [390, 360]) {
    await p.setViewportSize({ width: w, height: 844 });
    const ruins = [];
    for (const l of IDIOMAS) {
      await p.evaluate(async (l) => {
        await (await import('/app/src/i18n/index.ts')).trocarIdioma(l);
        await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }, l);
      const r = await p.evaluate(() => {
        const b = document.querySelector('.settings-close').getBoundingClientRect();
        const cobertas = [...document.querySelectorAll('.settings-tab')].filter((a) => {
          const q = a.getBoundingClientRect();
          return q.right > b.left && q.left < b.right && q.bottom > b.top && q.top < b.bottom;
        }).map((a) => a.innerText.trim());
        const rtl = document.documentElement.dir === 'rtl';
        return { cobertas, canto: rtl ? b.left < 20 : b.right > innerWidth - 20, pagina: document.documentElement.scrollWidth - innerWidth };
      });
      if (r.cobertas.length) ruins.push(`${l}: cobre ${r.cobertas.join(', ')}`);
      if (!r.canto) ruins.push(`${l}: fora do canto`);
      if (r.pagina > 1) ruins.push(`${l}: a página passa ${r.pagina}px`);
      if (FOTOS_DE.includes(l)) await p.screenshot({ path: `${FOTOS}/fechar-${w}-${l}.png` });
    }
    ruins.length ? falhou(`${w} px: ${ruins.length}\n    ${ruins.join('\n    ')}`) : ok(`${w} px: ${IDIOMAS.length} idiomas, o botão não cobre aba nenhuma`);
  }
} catch (e) {
  falhou(String(e).slice(0, 500));
} finally {
  await browser.close();
  resumo('o botão de fechar das Configurações');
}
