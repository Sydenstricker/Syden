// A AUDITORIA DE TODOS OS JOGOS (01/01/2027, pedido dele): uma folha de fotos por jogo, para os revisores da skill revisao-de-jogo.
// Abre cada jogo pelo Solo do computador do quarto, passa pelas telas de escolha (sempre a primeira opção), liga o piloto
// automático de quem tem, e fotografa o painel no computador e a tela inteira no celular. Não julga nada.
//
//   TELA=computador node e2e/auditoria-de-todos.mjs       todos, no computador (~25 s por jogo)
//   TELA=celular SO=pinball,truco node e2e/auditoria-de-todos.mjs
//   DE=0 ATE=15 corta a lista (a ordem da estante), para rodar em partes
// Fotos em e2e/fotos/auditoria-de-todos/<tela>/<jogo>-NN.png. API na 3099 e site na 5174; sem LiveKit, sem placa de vídeo.
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, cadastrar, dispensarPresentes } from './ajuda.mjs';

const TELA = process.env.TELA ?? 'computador';
const CELULAR = TELA === 'celular';
const SO = process.env.SO?.split(',');
const DIR = path.join('e2e', 'fotos', 'auditoria-de-todos', TELA);
fs.mkdirSync(DIR, { recursive: true });
const GRANDE = { width: 1400, height: 1000 };
const PEQUENA = { width: 390, height: 844 };
const nomeDeArquivo = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
// os pilotos que existem no código (window.<jogo>PilotoAutomatico, só no site de desenvolvimento)
const varrer = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? varrer(path.join(d, f.name)) : /\.tsx?$/.test(f.name) ? [path.join(d, f.name)] : []));
const PILOTOS = [...new Set(varrer('web/src').flatMap((f) => fs.readFileSync(f, 'utf8').match(/\b[a-zA-Z]+PilotoAutomatico\b/g) ?? []))];

const { browser } = await abrirNavegador({ argsExtras: ['--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(CELULAR ? { viewport: PEQUENA, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: GRANDE });
const p = await ctx.newPage();
const erros = [];
p.on('pageerror', (e) => erros.push(String(e).slice(0, 200)));
await p.setViewportSize(GRANDE);
await cadastrar(p, 'aud' + TELA.slice(0, 2) + Date.now().toString().slice(-6));
await dispensarPresentes(p);

const abrirEstante = async () => {
  await p.locator('.rail-logo').click();
  const quarto = await (await p.waitForSelector('.quarto-novo iframe', { timeout: 30000 })).contentFrame();
  await quarto.waitForFunction(() => typeof window.visitaDoTeste === 'function', null, { timeout: 60000 });
  await quarto.evaluate(() => parent.postMessage({ syden: 'quarto', acao: 'computador' }, location.origin));
  await p.locator('.area-de-trabalho [data-icone="mini-games"]').click();
  await p.locator('.jogos-painel .jogos-solo li button:has(.vila-sala-nome)').first().waitFor();
};
/**
 * Um passo nas telas de escolha: o botão de começar; senão, a primeira opção ainda não tocada do ÚLTIMO grupo (é ele que costuma
 * começar a partida: "Quantos adversários?", a pista, a fase). Devolve o que clicou, ou null se a partida já corre.
 */
const passo = (ja) =>
  p.evaluate((ja) => {
    const painel = document.querySelector('.minijogo');
    if (!painel) return null;
    const texto = (b) => (b.textContent.trim() || b.getAttribute('aria-label') || b.title || 'figura').slice(0, 40);
    const bons = [...painel.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent && !b.matches('.icon-plain, .link-button, .btn-secondary, .escolhida, [aria-pressed="true"]') && !/Outros jogos|Voltar|Encerrar|Como jogar|de novo|Silenciar|Fechar|Troféus|Tela cheia|Código|Treino|editor/i.test(texto(b)));
    const comeca = bons.filter((b) => b.matches('.btn-primary') && !ja.includes(texto(b)))[0];
    const jogando = /jogando-/.test(painel.className);
    let b = comeca;
    if (!b && !jogando) {
      const livres = bons.filter((x) => !ja.includes(texto(x)));
      const grupo = (x) => x.closest('ul, fieldset') ?? x.parentElement;
      const ultimo = livres.length ? grupo(livres[livres.length - 1]) : null;
      b = livres.find((x) => grupo(x) === ultimo);
    }
    if (!b) return null;
    b.click();
    return texto(b);
  }, ja);

/** Os que têm uma escolha dentro do próprio jogo: o que clicar depois de abrir (seletor do Playwright), em ordem. */
const DENTRO = {
  'cozinha-da-toca': ['.cozinha-fase:not([disabled])'],
  'lendas-da-toca': ['.lendas-carta[data-classe="flecha"]'],
  'minigolfe-3d': ['.minijogo-jogo'],
  'planador-da-toca': ['.planador-desafio', '.btn-primary'],
  'tocas-e-torres': ['button:has-text("Fácil")', '.btn-primary'],
  'batalha-naval': ['button:has-text("Sortear a frota")', 'button:has-text("Pronto")'],
};
/** Nos quizzes, uma jogada é um chute: uma letra e a primeira sugestão. */
const chutar = async (letra) => {
  const campo = p.locator('.minijogo input[role="combobox"]');
  if (!(await campo.count())) return;
  await campo.fill(letra);
  await p.locator('#quiz-sugestoes button').first().click({ timeout: 2000 }).catch(() => {});
};

await abrirEstante();
const nomes = await p.locator('.jogos-painel .jogos-solo li button:has(.vila-sala-nome)').allTextContents();
const lista = nomes.map((n, i) => ({ i, nome: n.trim(), id: nomeDeArquivo(n) })).filter((j) => (SO ? SO.some((s) => j.id.includes(s)) : j.i >= Number(process.env.DE ?? 0) && j.i < Number(process.env.ATE ?? 999)));
console.log(`${nomes.length} na estante; ${lista.length} nesta rodada`);

for (const j of lista) {
  const comeco = Date.now();
  let n = 0;
  erros.length = 0;
  const foto = async (nome) => {
    const arq = path.join(DIR, `${j.id}-${String(n++).padStart(2, '0')}-${nome}.png`);
    const caixa = CELULAR ? null : await p.locator('.minijogo').first().boundingBox().catch(() => null);
    await p.screenshot({ path: arq, timeout: 15000, ...(caixa ? { clip: { x: Math.max(0, caixa.x), y: Math.max(0, caixa.y), width: Math.min(caixa.width, 1400 - Math.max(0, caixa.x)), height: Math.min(caixa.height, 1000 - Math.max(0, caixa.y)) } } : {}) }).catch((e) => console.log('  foto falhou:', String(e).slice(0, 80)));
  };
  try {
    for (const f of fs.readdirSync(DIR)) if (f.startsWith(j.id + '-')) fs.unlinkSync(path.join(DIR, f));
    await p.evaluate((ps) => ps.forEach((x) => (window[x] = false)), PILOTOS);
    await p.locator('.jogos-painel .jogos-solo li button:has(.vila-sala-nome)').nth(j.i).dispatchEvent('click');
    await p.locator('.minijogo').first().waitFor({ timeout: 12000 });
    if (CELULAR) await p.setViewportSize(PEQUENA);
    await p.waitForTimeout(1400);
    await foto('abre');
    const cliques = [];
    for (let k = 0; k < 7; k++) {
      const c = await passo(cliques);
      if (!c) break;
      cliques.push(c);
      await p.waitForTimeout(1100);
    }
    for (const sel of DENTRO[j.id] ?? []) {
      await p.locator('.minijogo').locator(sel).first().click({ timeout: 2500 }).then(() => cliques.push(sel), () => cliques.push('NÃO ACHOU ' + sel));
      await p.waitForTimeout(1300);
    }
    await p.evaluate((ps) => ps.forEach((x) => (window[x] = true)), PILOTOS);
    await p.waitForTimeout(1200);
    await foto('comeca');
    for (const ms of CELULAR ? [3500, 5000] : [2500, 3500, 4000, 4500]) {
      await p.waitForTimeout(ms);
      // os de mesa e de turno não têm piloto: um toque no meio do tabuleiro, para haver jogada na foto
      if (!PILOTOS.some((x) => j.id.includes(x.replace('PilotoAutomatico', '')))) {
        const t = await p.locator('.minijogo canvas').first().boundingBox({ timeout: 500 }).catch(() => null);
        if (t) await p.mouse.click(t.x + t.width * (0.42 + 0.05 * n), t.y + t.height * 0.55).catch(() => {});
        await passo(cliques).catch(() => {});
        await p.waitForTimeout(500);
      }
      await chutar('bcmpt'[n % 5]);
      await p.waitForTimeout(300);
      await foto('joga');
    }
    console.log(`✔ ${j.id}: ${n} fotos, ${Math.round((Date.now() - comeco) / 1000)} s; cliques: ${cliques.join(' > ') || '–'}${erros.length ? '  ERROS: ' + [...new Set(erros)].join(' | ') : ''}`);
  } catch (e) {
    console.log(`✘ ${j.id}: ${String(e).split('\n')[0].slice(0, 160)}`);
  }
  // volta à estante: encerra a partida, e recarrega (a página nova não traz nada do jogo de antes)
  await p.setViewportSize(GRANDE);
  await p.evaluate(() => [...document.querySelectorAll('.minijogo button, .caca-cheia')].find((b) => /Encerrar partida|Outros jogos/.test(b.textContent))?.click()).catch(() => {});
  await p.waitForTimeout(500);
  await p.reload();
  await abrirEstante().catch(async () => {
    await p.waitForTimeout(1500);
    await abrirEstante();
  });
}
await browser.close();
