// A TELA PRETA VAI AO DIÁRIO (01/12/2026, relato: "a tela está preta na live desde a atualização", e o diário de saúde
// não tinha uma linha: o registro de quem assiste só falava quando a imagem chegava embaçada). A Ana transmite uma tela
// toda preta; a Bia assiste, e em ~30 s o diário ganha "tela preta: a imagem chega toda preta", com de quem é, o codec e o
// navegador (oQueChega.ts, useRegistroDaTelaPreta). Lê o diário direto do banco de teste.
//
//   API de teste na 3099 (banco server/teste.db), site na 5174 e o LiveKit local
//   node e2e/tela-preta-no-diario.mjs
import { DatabaseSync } from 'node:sqlite';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const { browser } = await abrirNavegador();
const s = Date.now().toString().slice(-5);

const TELA_PRETA = () => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
    const ctx = canvas.getContext('2d');
    setInterval(() => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 1280, 720);
    }, 1000 / 15);
    return canvas.captureStream(15);
  };
};

async function entrar(nome) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['microphone', 'camera'] });
  const page = vigiar(await ctx.newPage());
  await page.addInitScript(TELA_PRETA);
  await cadastrar(page, nome);
  await dispensarPresentes(page);
  await page.locator('.rail-list .rail-item').first().click();
  await page.locator('.channel-name', { hasText: /^Sala 2$/ }).first().click();
  await page.locator('.stage-controls').waitFor({ timeout: 30000 });
  return page;
}

try {
  const ana = await entrar('ana' + s);
  const bia = await entrar('bia' + s);
  ok('as duas entraram na Sala 2');
  await ana.locator('.stage-controls button[aria-label="Compartilhar tela"]').click();
  await ana.locator('.screenshare-option').first().click();
  await bia.locator('.stream-invite', { hasText: 'ana' + s }).getByRole('button', { name: 'Assistir' }).click();
  await bia.locator('.stage-main video').first().waitFor({ timeout: 20000 });
  ok('a Bia assiste');

  const banco = new DatabaseSync('server/teste.db', { readOnly: true });
  let linha = null;
  for (let i = 0; i < 60 && !linha; i++) {
    await bia.waitForTimeout(1000);
    linha = banco.prepare("SELECT detail FROM health_events WHERE kind = 'app:transmissão' AND detail LIKE ? ORDER BY id DESC LIMIT 1").get(`bia${s}%tela preta%`);
  }
  banco.close();
  if (!linha) falhou('o diário não ganhou a linha da tela preta em 60 s');
  else {
    console.log('  diário:', linha.detail);
    /toda preta/.test(linha.detail) ? ok('o diário diz que a imagem chega toda preta') : falhou('ponto errado: ' + linha.detail);
    linha.detail.includes('a de ana' + s) ? ok('e de quem é a transmissão') : falhou('sem o nome de quem transmite');
    // o Chrome sem janela do teste diz "HeadlessChrome", e ondeRoda o chama de "navegador"
    /\((Chrome \d+|navegador)\)/.test(linha.detail) ? ok('e o navegador de quem assiste') : falhou('sem o navegador');
    /VP8|VP9|H264|AV1/.test(linha.detail) ? ok('e o codec') : falhou('sem o codec');
  }
} catch (erro) {
  falhou(String(erro));
} finally {
  await browser.close();
  resumo('tela preta no diário');
}
