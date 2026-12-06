// O BOTÃO DO MODO LAN NA BARRA DA CHAMADA (BotaoModoLan.tsx): ana e bia, amigas, na Sala 1. A ana abre o botão, chama a
// bia pelo nome, e o convite chega à bia; aceitando, as duas ligam direto. Fotografa a barra, o menu e o convite.
//
//   node e2e/modo-lan-na-chamada.mjs   (API 3099, site 5174, LiveKit 7880)
import fs from 'node:fs';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const API = process.env.API ?? 'http://localhost:3099';
const FOTOS = 'e2e/fotos/modo-lan-na-chamada';
fs.mkdirSync(FOTOS, { recursive: true });
const s = Date.now().toString().slice(-5);
const { browser } = await abrirNavegador();

async function pessoa(nome) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'pt-BR', permissions: ['microphone'] });
  const page = vigiar(await ctx.newPage());
  await cadastrar(page, nome);
  await dispensarPresentes(page);
  return page;
}
async function api(page, metodo, caminho, corpo) {
  const token = await page.evaluate(() => localStorage.getItem('janja.token'));
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return r.json().catch(() => ({}));
}

try {
  const ana = await pessoa('ana' + s);
  const bia = await pessoa('bia' + s);
  await api(ana, 'POST', '/api/amigos', { username: 'bia' + s });
  const pedidos = await api(bia, 'GET', '/api/amigos');
  const daAna = (pedidos.amigos ?? []).find((a) => a.username === 'ana' + s);
  await api(bia, 'POST', `/api/amigos/${daAna?.id ?? daAna?.userId}/aceitar`);
  await api(ana, 'POST', '/api/communities', { name: 'Lan ' + s });
  const convite = (await api(ana, 'GET', '/api/communities')).find((c) => c.name === 'Lan ' + s)?.inviteCode;
  await api(bia, 'POST', '/api/communities/join', { code: convite });
  for (const p of [ana, bia]) {
    await p.reload();
    await dispensarPresentes(p);
    await p.locator(`.rail-list .rail-item[aria-label="Lan ${s}"]`).click({ timeout: 30000 });
    await p.locator('.channel-name', { hasText: /^Sala 1$/ }).first().click();
    await p.locator('.stage-controls').waitFor({ timeout: 30000 });
  }
  await ana.waitForTimeout(1500);
  const botao = ana.locator('.stage-controls button[aria-label="Modo LAN"]');
  (await botao.count()) ? ok('o botão do Modo LAN está na barra da chamada') : falhou('sem o botão do Modo LAN na barra');
  await ana.locator('.stage-controls').screenshot({ path: `${FOTOS}/1-barra.png` });
  await botao.click();
  const nomeDaBia = ana.locator('.lan-na-sala').getByRole('menuitem', { name: 'bia' + s });
  await nomeDaBia.waitFor({ timeout: 10000 }).then(() => ok('a bia, amiga e na sala, aparece no menu')).catch(() => falhou('a bia não apareceu no menu'));
  await ana.screenshot({ path: `${FOTOS}/2-menu.png` });
  await nomeDaBia.click();
  const cartao = bia.locator('.convite-voz', { hasText: 'Modo LAN' });
  await cartao.waitFor({ timeout: 15000 }).then(() => ok('o convite chega à bia')).catch(() => falhou('o convite não chegou à bia'));
  await bia.screenshot({ path: `${FOTOS}/3-convite.png` });
  await cartao.getByRole('button', { name: 'Aceitar' }).click();
  await Promise.all([ana, bia].map((p) => p.locator('.modo-lan .modo-lan-numeros').waitFor({ timeout: 90000 })))
    .then(() => ok('aceitando, as duas ligam direto'))
    .catch(() => falhou('não ligaram depois do aceite'));
  await ana.screenshot({ path: `${FOTOS}/4-ligou.png` });
} catch (e) {
  falhou(String(e?.stack ?? e));
} finally {
  await browser.close();
  resumo('modo-lan-na-chamada');
}
