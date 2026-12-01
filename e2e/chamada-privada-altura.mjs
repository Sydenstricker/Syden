// A ALTURA DA CHAMADA NA CONVERSA PRIVADA (30/11/2026, relato: "a sala privada tem que poder abaixar o chat, senão fica
// travada no meio da tela e corta as coisas, até a câmera e os jogos"). Confere, com o LiveKit no ar:
//   1. a chamada abre com a divisória embaixo dela;
//   2. arrastar a divisória para baixo deixa a chamada mais alta (e as setas também mexem);
//   3. o botão do meio recolhe a conversa: a chamada fica com a altura toda, e a caixa de escrever some;
//   4. a escolha fica no aparelho, e o botão traz a conversa de volta, com a altura de antes.
// Fotos em e2e/fotos/chamada-altura-*.png.
//   node e2e/chamada-privada-altura.mjs   (API na 3099, site na 5174, LiveKit local)
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, criarConta, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const FOTOS = path.join('e2e', 'fotos');
fs.mkdirSync(FOTOS, { recursive: true });
const { browser } = await abrirNavegador();

async function entrar(prefixo) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, permissions: ['microphone', 'camera'] });
  const page = vigiar(await ctx.newPage());
  const nome = await criarConta(page, prefixo);
  await dispensarPresentes(page);
  return { page, nome };
}

const alturaDa = (page, seletor) => page.locator(seletor).first().evaluate((e) => e.getBoundingClientRect().height);

try {
  const ana = await entrar('ana');
  await ana.page.locator('button.rail-action[aria-label="Adicionar comunidade"]').click();
  await ana.page.getByText('Criar a minha').click();
  await ana.page.getByLabel('Nome da comunidade').fill('Altura ' + Date.now().toString().slice(-5));
  await ana.page.locator('.dialog .btn-primary').click();
  await ana.page.locator('.channel-list').waitFor({ timeout: 20000 });
  await ana.page.locator('button[aria-label="Configurações"]').first().click();
  await ana.page.locator('.settings-tab', { hasText: /Comunidade/ }).first().click();
  await ana.page.locator('.invite-row input, .invite-row code').first().waitFor({ timeout: 10000 });
  const convite = (await ana.page.locator('.invite-row input').first().inputValue().catch(() => null)) ?? (await ana.page.locator('.invite-row code').first().innerText());
  await ana.page.keyboard.press('Escape');

  const bia = await entrar('bia');
  await bia.page.locator('button.rail-action[aria-label="Adicionar comunidade"]').click();
  await bia.page.getByText('Entrar com um convite').click();
  await bia.page.getByLabel('Código de convite').fill(convite.trim());
  await bia.page.locator('.dialog .btn-primary').click();
  await bia.page.locator('.channel-list').waitFor({ timeout: 20000 });

  await ana.page.locator('.channel-name', { hasText: 'geral' }).first().click();
  const biaNaLista = ana.page.locator('.members .member', { hasText: bia.nome }).first();
  await biaNaLista.waitFor({ timeout: 15000 });
  await biaNaLista.click();
  await ana.page.locator('.perfil-cartao').getByRole('button', { name: 'Mandar mensagem' }).click();
  const caixa = ana.page.getByPlaceholder(new RegExp(`Conversar com .{0,2}${bia.nome}`));
  await caixa.waitFor({ timeout: 15000 });
  await caixa.fill('oi');
  await caixa.press('Enter');

  await ana.page.getByRole('button', { name: 'Iniciar chamada', exact: true }).click();
  await ana.page.locator('.chamada-da-conversa .stage-controls').waitFor({ timeout: 30000 });
  await ana.page.locator('.pedido-de-aviso').getByRole('button', { name: 'Agora não' }).click({ timeout: 5000 }).catch(() => {});
  const p = ana.page;

  // 1. a divisória
  const divisoria = p.locator('.divisoria-da-chamada');
  (await divisoria.count()) === 1 ? ok('a divisória aparece entre a chamada e a conversa') : falhou('sem divisória');
  const mainAltura = await alturaDa(p, 'main.main');
  const antes = await alturaDa(p, '.chamada-da-conversa');
  console.log(`  chamada ${Math.round(antes)} px de ${Math.round(mainAltura)} px`);
  await p.screenshot({ path: path.join(FOTOS, 'chamada-altura-1-inicio.png') });

  // 2. arrastar para baixo (fora do botão do meio)
  const caixaDiv = await divisoria.boundingBox();
  await p.mouse.move(caixaDiv.x + 40, caixaDiv.y + caixaDiv.height / 2);
  await p.mouse.down();
  await p.mouse.move(caixaDiv.x + 40, caixaDiv.y + 250, { steps: 8 });
  await p.mouse.up();
  const depois = await alturaDa(p, '.chamada-da-conversa');
  depois > antes + 150 ? ok(`arrastar deixa a chamada mais alta (${Math.round(antes)} → ${Math.round(depois)} px)`) : falhou(`arrastar não mudou a altura (${antes} → ${depois})`);
  await divisoria.focus();
  await p.keyboard.press('ArrowUp');
  const comSeta = await alturaDa(p, '.chamada-da-conversa');
  comSeta < depois ? ok('a seta para cima diminui a chamada') : falhou('a seta não mexeu');
  await p.screenshot({ path: path.join(FOTOS, 'chamada-altura-2-arrastada.png') });

  // 3. recolher
  await p.getByRole('button', { name: 'Esconder a conversa' }).click();
  const recolhida = await alturaDa(p, '.chamada-da-conversa');
  recolhida > mainAltura - 60 ? ok(`recolhida, a chamada ocupa a altura toda (${Math.round(recolhida)} de ${Math.round(mainAltura)} px)`) : falhou(`recolhida, a chamada tem ${recolhida} px de ${mainAltura}`);
  (await caixa.isVisible()) ? falhou('a caixa de escrever continua à vista') : ok('a conversa some');
  await p.screenshot({ path: path.join(FOTOS, 'chamada-altura-3-recolhida.png') });

  // 4. a escolha fica no aparelho, e o botão traz a conversa de volta
  (await p.evaluate(() => localStorage.getItem('syden.conversaRecolhida'))) === 'sim' ? ok('a escolha fica guardada no aparelho') : falhou('a escolha não ficou guardada');
  await p.getByRole('button', { name: 'Mostrar a conversa' }).click();
  (await caixa.isVisible()) ? ok('"Mostrar a conversa" traz a conversa de volta') : falhou('a conversa não voltou');
  const voltou = await alturaDa(p, '.chamada-da-conversa');
  Math.abs(voltou - comSeta) < 30 ? ok(`com a altura que tinha antes (${Math.round(voltou)} px)`) : falhou(`a altura voltou diferente (${comSeta} → ${voltou})`);
  const guardada = Number(await p.evaluate(() => localStorage.getItem('syden.alturaDaChamada')));
  guardada > 46 ? ok(`a altura também fica guardada (${guardada}%)`) : falhou('altura não guardada: ' + guardada);
} catch (erro) {
  falhou(String(erro));
} finally {
  await browser.close();
  resumo('altura da chamada na conversa privada');
}
