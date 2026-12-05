// O CONVITE DIRETO DO MODO LAN (04/12/2026, ver BotaoModoLan.tsx e ConviteParaLan.tsx): a ana chama a bia (o mesmo
// pedido que o botão da sala de voz faz), a bia recebe o cartão no canto, diz "Agora não" e a ana fica sabendo; na
// segunda vez a bia aceita e as duas medem a ligação, sem link nenhum. O resto do Syden continua clicável com a janela
// aberta. O botão em si mora na barra da chamada (pede o LiveKit): aqui o pedido vai pelo mesmo evento que ele dispara.
//
//   node e2e/modo-lan-convite.mjs   (API de teste na 3099, site na 5174)
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const API = process.env.API ?? 'http://localhost:3099';
const { browser } = await abrirNavegador();
const s = Date.now().toString().slice(-5);

async function entrar(nome) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['microphone'] });
  const page = vigiar(await ctx.newPage());
  await cadastrar(page, nome);
  await dispensarPresentes(page);
  return page;
}
const token = (page) => page.evaluate(() => localStorage.getItem('janja.token'));
async function api(page, metodo, caminho, corpo) {
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { Authorization: `Bearer ${await token(page)}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return r.json().catch(() => ({}));
}
const chamar = (page, para) =>
  page.evaluate((p) => window.dispatchEvent(new CustomEvent('syden:modo-lan', { detail: { papel: 'dono', para: p } })), para);

try {
  const ana = await entrar('ana' + s);
  const bia = await entrar('bia' + s);
  await api(ana, 'POST', '/api/amigos', { username: 'bia' + s });
  const daAna = (await api(bia, 'GET', '/api/amigos')).amigos.find((a) => a.username === 'ana' + s);
  await api(bia, 'POST', `/api/amigos/${daAna.userId}/aceitar`);
  const daBia = (await api(ana, 'GET', '/api/amigos')).amigos.find((a) => a.username === 'bia' + s);
  const para = { id: daBia.userId, nome: 'bia' + s };

  // 1) A bia diz "Agora não".
  await chamar(ana, para);
  await ana.locator('.modo-lan').getByText('Convite mandado a').waitFor({ timeout: 15000 });
  ok('a ana vê que o convite foi mandado, sem link');
  const cartao = bia.locator('.convite-voz', { hasText: 'Modo LAN' });
  await cartao.waitFor({ timeout: 15000 });
  ok('a bia recebe o cartão do convite');
  await bia.screenshot({ path: 'e2e/fotos/modo-lan-convite-cartao.png' });
  // O resto do Syden continua clicável com a janela aberta (o fundo deixa o clique passar).
  const passa = await ana.evaluate(() => {
    const d = document.querySelector('.modo-lan')?.getBoundingClientRect();
    if (!d) return false;
    const el = document.elementFromPoint(Math.max(5, d.left - 40), d.top + 20);
    return !!el && !el.closest('.dialog-backdrop');
  });
  passa ? ok('com a janela aberta, o clique fora chega ao resto do Syden') : falhou('o fundo da janela ainda prende o clique');
  await cartao.getByRole('button', { name: 'Agora não' }).click();
  await ana.locator('.modo-lan').getByText('disse agora não').waitFor({ timeout: 10000 })
    .then(() => ok('a ana fica sabendo que a bia disse agora não'))
    .catch(() => falhou('a recusa não chegou à ana'));
  await ana.locator('.modo-lan').getByRole('button', { name: 'Fechar' }).click();

  // 2) De novo, e a bia aceita: as duas medem.
  await chamar(ana, para);
  await cartao.waitFor({ timeout: 15000 });
  await cartao.getByRole('button', { name: 'Aceitar' }).click();
  await cartao.waitFor({ state: 'detached', timeout: 5000 }).then(() => ok('o cartão some ao aceitar')).catch(() => falhou('o cartão ficou'));
  const pronto = (page) => page.locator('.modo-lan .modo-lan-numeros').waitFor({ timeout: 90000 });
  await Promise.all([pronto(ana), pronto(bia)]);
  for (const [nome, page] of [['ana', ana], ['bia', bia]]) {
    const titulo = await page.locator('.modo-lan .modo-lan-bom, .modo-lan .modo-lan-ruim').first().innerText();
    /Ligou direto/.test(titulo) ? ok(`${nome}: ${titulo}`) : falhou(`${nome}: ${titulo}`);
  }
  await ana.screenshot({ path: 'e2e/fotos/modo-lan-convite-resultado.png' });
} catch (e) {
  falhou(String(e?.stack ?? e));
} finally {
  await browser.close();
  resumo();
}
