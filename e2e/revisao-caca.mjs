// A REVISÃO DE JOGO (01/01/2027): a Caça vista por quem joga, para os revisores e para a comparação às cegas.
// Não julga nada: só joga (o piloto automático) e fotografa o PAINEL INTEIRO, no computador e no celular.
//
//   VERSAO=<nome da pasta> node e2e/revisao-caca.mjs
//   (o modelo da skill revisao-de-jogo; aqui a versão de antes já saiu, e VERSAO só diz em que pasta guardar)
//   ONDAS=3 por padrão (~1 min); ONDAS=5 vai ao fim da partida.
// Fotos em e2e/fotos/revisao-caca/<versao>/. API de teste na 3099 e site na 5174; sem LiveKit.
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';
import { abrirNoSolo, momentos } from './auditoria-gf-comum.mjs';

const VERSAO = process.env.VERSAO ?? 'depois';
const ONDAS = Number(process.env.ONDAS ?? 3);
const DIR = path.join('e2e', 'fotos', 'revisao-caca', VERSAO);
fs.mkdirSync(DIR, { recursive: true });
for (const f of fs.readdirSync(DIR)) if (f.endsWith('.png')) fs.unlinkSync(path.join(DIR, f));
const s = Date.now().toString().slice(-6);
const COMPUTADOR = { viewport: { width: 1400, height: 1000 } };
const CELULAR = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

// sem a placa de vídeo e com no máximo duas cenas por vez: o teste não pode pesar no computador de quem trabalha
const { browser } = await abrirNavegador({ argsExtras: ['--disable-gpu'] });
const abrir = async (nome, tela) => {
  const ctx = await browser.newContext(tela);
  const p = vigiar(await ctx.newPage());
  await cadastrar(p, nome + s);
  await dispensarPresentes(p);
  if (tela.isMobile) await p.setViewportSize({ width: 1400, height: 1000 });
  await abrirNoSolo(p, 'Caça às pragas da horta');
  if (tela.isMobile) await p.setViewportSize(tela.viewport);
  await p.waitForTimeout(600);
  return p;
};
const modo = (p, nome) => p.locator('.corrida-pista-botao', { has: p.locator('strong', { hasText: new RegExp(`^${nome}$`) }) }).click();

async function partida(quem, tela) {
  const p = await abrir('rv' + quem.slice(0, 3), tela);
  let n = 0;
  const foto = (nome) => p.screenshot({ path: path.join(DIR, `${quem}-${String(n++).padStart(2, '0')}-${nome}.png`) });
  await foto('escolha');
  await modo(p, 'Cinco ondas');
  await p.locator('.caca-tela').waitFor({ timeout: 15000 });
  await p.waitForTimeout(900);
  await foto('prepare-se');
  // no palco deitado os eixos trocam: um toque no céu, a 70% da largura e 25% da altura da horta, tem de cair lá
  if (tela.isMobile) {
    await p.waitForFunction(() => document.querySelector('.caca-palco')?.dataset.fase === 'jogando', null, { timeout: 8000 });
    const b = await p.locator('.caca-tela').boundingBox();
    await p.touchscreen.tap(b.x + b.width * 0.75, b.y + b.height * 0.7);
    const t = await p.evaluate(() => window.cacaUltimoTiro);
    if (t && Math.abs(t.x - 224) < 14 && Math.abs(t.y - 45) < 14) ok('o toque no palco deitado cai no lugar certo');
    else falhou('o toque no palco deitado caiu em ' + JSON.stringify(t));
  }
  await p.evaluate(() => (window.cacaPilotoAutomatico = true));
  const folha = momentos(p, {
    canvas: '.caca-tela', escala: 0.4, colunas: 4, antes: 3, depois: 13, ms: 45000,
    gatilhos: [{ nome: 'acerto', sel: '.caca [data-pontos], .caca .golfe-topo .golfe-tacadas', modo: 'numero', sinal: 1, vezes: [2, 9] }],
  }).then((r) => r.prontas.forEach((f) => fs.writeFileSync(path.join(DIR, `${quem}-folha-acerto-${f.vez}.png`), Buffer.from(f.png.split(',')[1], 'base64'))));
  for (let onda = 1; onda <= ONDAS; onda++) {
    const placar = p.locator('.caca .golfe-placar, .caca-resumo').waitFor({ timeout: 60000 }).then(() => true, () => false);
    let acabou = false;
    void placar.then(() => (acabou = true));
    for (let k = 0; !acabou && k < 12; k++) {
      await p.waitForTimeout(onda === 1 ? 1500 : 2200);
      if (!acabou) await foto(`onda${onda}`);
    }
    await placar;
    await p.waitForTimeout(700);
    await foto(`placar${onda}`);
    // a revisada nunca tira a tela: a próxima onda começa quando a placa sai
    if (onda < ONDAS) await p.locator('.caca .golfe-placar, .caca-resumo').waitFor({ state: 'hidden', timeout: 20000 });
  }
  await folha;
  await p.context().close();
  ok(`${quem}: ${n} fotos`);
}

/** O fim da partida, pelo caminho curto: três tiros no vazio no "até errar três". */
async function fim() {
  const p = await abrir('rvfim', COMPUTADOR);
  await modo(p, 'Até errar três');
  await p.locator('.caca-tela').waitFor({ timeout: 15000 });
  await p.waitForTimeout(4200);
  const b = await p.locator('.caca-tela').boundingBox();
  for (let k = 0; k < 3; k++) {
    await p.mouse.click(b.x + b.width / 2, b.y + 40);
    await p.waitForTimeout(120);
    await p.screenshot({ path: path.join(DIR, `fim-erro${k + 1}.png`) });
    await p.waitForTimeout(400);
  }
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(DIR, 'fim-tela.png') });
  ok('o fim da partida');
}

try {
  // SO_PC=1: só a partida no computador (para conferir um conserto)
  const r = await Promise.allSettled([partida('computador', COMPUTADOR), ...(process.env.SO_PC ? [] : [partida('celular', CELULAR).then(fim)])]);
  for (const x of r) if (x.status === 'rejected') falhou(x.reason.stack ?? String(x.reason));
} finally {
  await browser.close();
  resumo('revisão da Caça: ' + VERSAO);
}
