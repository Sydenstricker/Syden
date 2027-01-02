// A TRANSMISSÃO QUE TRAVA VAI AO DIÁRIO (01/01/2027, o relato do crono; web/src/travandoAoAssistir.ts). A Ana transmite uma
// tela em movimento e a Bia assiste:
//
// 1. lisa: aos ~60 s o diário ganha o retrato "assistindo" e a linha do aparelho, e NENHUMA de travamento;
// 2. aos trancos (a captura para 1 s a cada 2): em ~30 s, a linha "trava ao assistir".
//
//   API de teste na 3099 (banco server/teste.db), site na 5174 e o LiveKit local
//   node e2e/trava-ao-assistir.mjs
import { DatabaseSync } from 'node:sqlite';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const { browser } = await abrirNavegador();
const s = Date.now().toString().slice(-5);

const TELA = () => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
    const ctx = canvas.getContext('2d');
    let n = 0;
    setInterval(() => {
      if (window.aosTrancos && Date.now() % 2000 < 1000) return;
      n++;
      ctx.fillStyle = '#264';
      ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = '#fc4';
      for (let i = 0; i < 12; i++) ctx.fillRect((n * 9 + i * 107) % 1280, i * 60, 50, 40);
    }, 1000 / 30);
    return canvas.captureStream(30);
  };
};

async function entrar(nome) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['microphone', 'camera'] });
  const page = vigiar(await ctx.newPage());
  await page.addInitScript(TELA);
  await cadastrar(page, nome);
  await dispensarPresentes(page);
  await page.locator('.rail-list .rail-item').first().click();
  await page.locator('.channel-name', { hasText: /^Sala 2$/ }).first().click();
  await page.locator('.stage-controls').waitFor({ timeout: 30000 });
  return page;
}

const banco = new DatabaseSync(process.env.BANCO ?? 'server/teste.db', { readOnly: true });
const linhas = (trecho) => banco.prepare("SELECT detail FROM health_events WHERE kind = 'app:transmissão' AND detail LIKE ? ORDER BY id").all(`bia${s}%${trecho}%`).map((l) => l.detail);
async function esperar(page, trecho, segundos) {
  for (let i = 0; i < segundos; i++) {
    const achadas = linhas(trecho);
    if (achadas.length > 0) return achadas.at(-1);
    await page.waitForTimeout(1000);
  }
  return null;
}

try {
  const ana = await entrar('ana' + s);
  const bia = await entrar('bia' + s);
  await ana.locator('.stage-controls button[aria-label="Compartilhar tela"]').click();
  await ana.locator('.screenshare-option').first().click();
  await bia.locator('.stream-invite', { hasText: 'ana' + s }).getByRole('button', { name: 'Assistir' }).click();
  await bia.locator('.stage-main video').first().waitFor({ timeout: 20000 });
  ok('a Bia assiste');

  const retrato = await esperar(bia, ': assistindo', 100);
  if (!retrato) falhou('sem o retrato de quem assiste em 100 s');
  else {
    console.log('  diário:', retrato);
    retrato.includes('a de ana' + s) ? ok('o retrato diz de quem é') : falhou('sem o nome de quem transmite');
    /chegam \d+, abrem \d+, aparecem \d+ q\/s/.test(retrato) ? ok('e os quadros que chegam, abrem e aparecem') : falhou('sem os quadros');
  }
  const aparelho = await esperar(bia, 'aparelho de quem assiste', 10);
  aparelho ? ok('e o aparelho: ' + aparelho) : falhou('sem a linha do aparelho');
  const cedo = linhas('trava ao assistir');
  cedo.length === 0 ? ok('lisa, nenhuma linha de travamento') : falhou('acusou travamento na lisa: ' + cedo[0]);

  await ana.evaluate(() => (window.aosTrancos = true));
  const trava = await esperar(bia, 'trava ao assistir', 60);
  if (!trava) falhou('aos trancos, e o diário não ganhou a linha em 60 s');
  else ok('aos trancos: ' + trava);
} catch (erro) {
  falhou(String(erro));
} finally {
  banco.close();
  await browser.close();
  resumo('trava ao assistir');
}
