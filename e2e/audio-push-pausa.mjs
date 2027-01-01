// AS TRÊS DE 01/01/2027: a mensagem de áudio, o aviso com o Syden fechado e a pausa dos convites. O microfone é o falso do
// Chrome. A inscrição no serviço de avisos é simulada (a de verdade falaria com o Google); o aviso em si chega pelo sw.js de
// verdade, entregue pelo DevTools.
//
//   node e2e/audio-push-pausa.mjs [audio] [push] [pausa]   (API de teste na 3099 e site na 5174)
import { abrirNavegador, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const API = process.env.API ?? 'http://localhost:3099';
const SITE = process.env.SITE ?? 'http://localhost:5174/app/';
const FOTOS = new URL('./fotos/audio-push-pausa/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const cenas = process.argv.slice(2);
const quer = (c) => !cenas.length || cenas.includes(c);
const s = Date.now().toString(36).slice(-5);
const confere = (certo, sim, nao) => (certo ? ok(sim) : falhou(nao));

const pedir = async (metodo, rota, token, corpo) => {
  const r = await fetch(API + rota, {
    method: metodo,
    headers: { ...(token && { authorization: 'Bearer ' + token }), ...(corpo && { 'content-type': 'application/json' }) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  return r.ok ? j : { ...j, falhou: r.status };
};
async function conta(nome) {
  const r = await pedir('POST', '/api/auth/register', null, { username: nome, password: 'segredo123', email: nome + '@exemplo.teste', inviteCode: 'teste', nascimento: '1990-01-01' });
  if (!r.token) throw new Error('cadastro de ' + nome + ': ' + JSON.stringify(r));
  return { token: r.token, id: r.user.id, nome };
}
const [ana, bia, cai] = await Promise.all(['ana', 'bia', 'cai'].map((n) => conta(n + s)));
const comunidade = await pedir('POST', '/api/communities', ana.token, { name: 'Clã ' + s });
await pedir('POST', '/api/communities/join', bia.token, { code: comunidade.inviteCode });
const conversa = await pedir('POST', '/api/direct', ana.token, { userIds: [bia.id] });
const canal = (await pedir('GET', `/api/communities/${comunidade.id}/channels`, ana.token)).find((c) => c.type === 'text');

const { browser } = await abrirNavegador({ argsExtras: ['--disable-gpu', '--use-fake-ui-for-media-stream'] });
async function abrir(pessoa, opcoes = {}, antes) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, permissions: ['microphone', 'notifications'], ...opcoes });
  const page = vigiar(await ctx.newPage());
  await page.addInitScript((tk) => localStorage.setItem('janja.token', tk), pessoa.token);
  if (antes) await page.addInitScript(antes);
  await page.goto(`${SITE}#abrir=dm:${conversa.id}`);
  await dispensarPresentes(page);
  await page.locator('.composer textarea').first().waitFor({ timeout: 30000 });
  return page;
}

async function cenaAudio() {
  const [a, b] = await Promise.all([abrir(ana), abrir(bia, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })]);
  ok('o endereço #abrir=dm:… abre a conversa privada');
  confere(!(await a.evaluate(() => location.hash)), 'e sai da barra de endereço', 'o #abrir ficou no endereço');
  const gravar = (p) => p.getByRole('button', { name: 'Gravar mensagem de áudio' });
  const mandar = (p) => p.getByRole('button', { name: 'Mandar mensagem de áudio' });

  // tocar: grava sozinho; para, ouve, manda. O texto escrito espera.
  await a.locator('.composer textarea').first().fill('rascunho');
  await gravar(a).click();
  await a.locator('.gravador-ponto.ligado').waitFor({ timeout: 8000 });
  await a.waitForTimeout(3200);
  await a.screenshot({ path: FOTOS + 'gravando.png' });
  await a.getByRole('button', { name: 'Parar e ouvir antes de mandar' }).click();
  await a.locator('.gravador-de-audio .tocar-audio').waitFor();
  await a.locator('.gravador-de-audio').getByRole('button', { name: 'Tocar o áudio' }).click();
  await a.locator('.gravador-de-audio i.ouvida').first().waitFor({ timeout: 5000 }).then(() => ok('dá para ouvir antes de mandar'), () => falhou('a prévia não tocou'));
  await a.screenshot({ path: FOTOS + 'previa.png' });
  await mandar(a).click();
  const balao = b.locator('.message .tocar-audio, .tocar-audio').first();
  await balao.waitFor({ timeout: 10000 }).then(() => ok('o áudio chega para a Bia na hora'), () => falhou('o áudio não chegou'));
  confere((await a.locator('.composer textarea').first().inputValue()) === 'rascunho', 'o texto que estava escrito continua na caixa', 'o rascunho sumiu');

  const tempo = async () => (await balao.locator('.tocar-audio-tempo').textContent()).trim();
  confere(/^0:0[345]$/.test(await tempo()), `a duração aparece antes de tocar (${await tempo()})`, `duração errada: ${await tempo()}`);
  const alturas = await balao.locator('.tocar-audio-onda i').evaluateAll((l) => l.map((i) => parseFloat(i.style.height)));
  confere(alturas.length === 48 && Math.max(...alturas) > 90 && Math.min(...alturas) < 60, 'a onda desenha o bipe do microfone falso', 'onda estranha: ' + alturas.slice(0, 12));
  await balao.getByRole('button', { name: /Velocidade/ }).tap();
  await balao.getByRole('button', { name: 'Tocar o áudio' }).tap();
  await balao.locator('i.ouvida').first().waitFor({ timeout: 6000 }).then(() => ok('a Bia ouve no celular'), () => falhou('não tocou no celular'));
  confere((await balao.locator('audio').evaluate((x) => x.playbackRate)) === 1.5, 'em 1,5×', 'a velocidade não valeu');
  await b.screenshot({ path: FOTOS + 'celular.png' });
  await balao.getByRole('button', { name: 'Pausar o áudio' }).tap().catch(() => {});
  await balao.locator('input').evaluate((x) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(x, '2');
    x.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await b.waitForTimeout(700);
  const onde = await balao.locator('audio').evaluate((x) => x.currentTime);
  confere(Math.abs(onde - 2) < 0.3, 'pular pela onda leva ao lugar', 'pulou para ' + onde);
  const largura = await b.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  confere(largura <= 0, 'nada passa da largura do celular', 'passou ' + largura);

  // segurar e soltar: manda. Segurar e deslizar: descarta.
  const segurar = async (ms, desliza) => {
    const c = await gravar(a).boundingBox();
    await a.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await a.mouse.down();
    await a.waitForTimeout(ms);
    if (desliza) await a.mouse.move(c.x - 120, c.y + 5, { steps: 6 });
    else await a.screenshot({ path: FOTOS + 'segurando.png' });
    await a.mouse.up();
    await a.waitForTimeout(1200);
  };
  const quantos = () => b.locator('.tocar-audio').count();
  await segurar(1600, false);
  await b.locator('.tocar-audio').nth(1).waitFor({ timeout: 8000 }).catch(() => {});
  confere((await quantos()) === 2, 'segurar e soltar manda', 'segurar e soltar: ' + (await quantos()) + ' áudios');
  await segurar(1200, true);
  confere((await quantos()) === 2 && (await gravar(a).count()) === 1, 'deslizar descarta', 'deslizar não descartou');
  await gravar(a).click();
  await a.locator('.gravador-ponto.ligado').waitFor();
  await a.keyboard.press('Escape');
  confere((await gravar(a).count()) === 1, 'Esc descarta', 'Esc não descartou');
  await Promise.all([a.context().close(), b.context().close()]);
}

async function cenaPush() {
  // a inscrição simulada: endereço de mentira num serviço de verdade (o servidor não chega a mandar nada para ele)
  const simular = () => {
    let sub = null;
    const de = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    PushManager.prototype.getSubscription = async () => sub;
    PushManager.prototype.subscribe = async (o) => {
      const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
      const keys = { p256dh: de(await crypto.subtle.exportKey('raw', par.publicKey)), auth: de(crypto.getRandomValues(new Uint8Array(16))) };
      const endpoint = 'https://fcm.googleapis.com/fcm/send/e2e-' + Math.random();
      window.inscricao = { endpoint, chave: o.applicationServerKey.length };
      return (sub = { endpoint, options: { applicationServerKey: o.applicationServerKey.buffer }, toJSON: () => ({ endpoint, keys }), unsubscribe: async () => ((sub = null), true) });
    };
  };
  const p = await abrir(bia, {}, simular);
  const enviados = [];
  p.on('request', (r) => r.url().includes('/api/push') && r.method() === 'POST' && enviados.push(r.url().split('/api/')[1]));
  const abas = [];
  p.on('websocket', (ws) => ws.on('framesent', (f) => String(f.payload).includes('"aparelho"') && abas.push(String(f.payload))));
  await p.reload();
  await p.getByRole('button', { name: 'Configurações' }).first().click();
  await p.locator('.settings-tab', { hasText: 'Notificações' }).first().click();
  const chave = p.locator('.toggle-row', { hasText: 'Avisar com o Syden fechado' });
  await chave.click();
  await p.waitForTimeout(1500);
  confere((await chave.locator('input').isChecked()) && enviados.includes('push'), 'ligar inscreve este aparelho no servidor', 'não inscreveu: ' + enviados);
  confere((await p.evaluate(() => window.inscricao?.chave)) === 65, 'com a chave do servidor', 'a chave não veio');
  await p.screenshot({ path: FOTOS + 'configuracoes-push.png' });
  confere(abas.some((f) => f.includes('"ativo":true')) && abas.at(-1).includes('e2e-'), 'e o servidor sabe que a pessoa está aqui, e em que aparelho', 'aparelho: ' + abas.at(-1));
  await chave.click();
  await p.waitForTimeout(600);
  confere(enviados.includes('push/desligar'), 'desligar tira o aparelho do servidor', 'não tirou');
  await p.keyboard.press('Escape');

  // o aviso chega pelo sw.js, com as frases desta língua
  const cdp = await p.context().newCDPSession(p);
  let registrationId = null;
  cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => (registrationId = e.registrations.at(-1)?.registrationId ?? registrationId));
  await cdp.send('ServiceWorker.enable');
  await p.waitForTimeout(500);
  const entregar = async (aviso) => {
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(SITE).origin, registrationId, data: JSON.stringify(aviso) });
    await p.waitForTimeout(500);
    return p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title.replace(/[\u2068\u2069]/g, ''), n.body.replace(/[\u2068\u2069]/g, ''), n.tag]));
  };
  const lista = [];
  for (const a of [
    { t: 'mensagem', quem: 'ana', canal: null, texto: 'oi', traz: null, communityId: null, channelId: 7 },
    { t: 'mensagem', quem: 'ana', canal: 'geral', texto: '', traz: 'audio', communityId: 3, channelId: 8 },
    { t: 'ligacao', quem: 'ana', communityId: null, channelId: 7 },
    { t: 'convites', comunidade: 'Clã', communityId: 3, channelId: null },
  ]) lista.push(...(await entregar(a)));
  const tem = (titulo, corpo) => lista.some(([t, c]) => t === titulo && c === corpo);
  confere(
    tem('ana', 'oi') && tem('ana em #geral', 'Mensagem de áudio') && tem('ana ligou para você', '') && tem('Convites em pausa', 'Muita gente entrou em Clã em poucos minutos.'),
    'os quatro avisos aparecem escritos certo',
    'avisos: ' + JSON.stringify(lista),
  );
  // o clique leva ao canal
  const sw = p.context().serviceWorkers()[0];
  await sw.evaluate(
    (data) => self.dispatchEvent(new NotificationEvent('notificationclick', { notification: { close() {}, data } })),
    { communityId: comunidade.id, channelId: canal.id },
  ).catch(async () => {
    // o Chrome só aceita uma Notification de verdade: põe-se uma com o destino e clica-se nela
    await sw.evaluate(async (data) => {
      await self.registration.showNotification('x', { tag: 'x', data });
      const [n] = await self.registration.getNotifications({ tag: 'x' });
      self.dispatchEvent(new NotificationEvent('notificationclick', { notification: n }));
    }, { communityId: comunidade.id, channelId: canal.id });
  });
  await p.locator('.channel.active', { hasText: canal.name }).first().waitFor({ timeout: 10000 }).then(() => ok('clicar no aviso leva ao canal'), () => falhou('o clique não levou ao canal'));
  await p.context().close();
}

async function cenaPausa() {
  const p = await abrir(ana);
  await p.locator('.rail-item', { hasText: /^C/ }).first().click();
  await p.locator('.channel-name').first().waitFor();
  const configurar = async () => {
    await p.getByRole('button', { name: 'Configurações' }).first().click();
    await p.locator('.settings-tab', { hasText: 'Membros' }).first().click();
    await p.locator('.pausa-dos-convites').waitFor();
  };
  await configurar();
  const cartao = p.locator('.pausa-dos-convites');
  await cartao.scrollIntoViewIfNeeded();
  await p.screenshot({ path: FOTOS + 'pausa-aberta.png' });
  const entrar = () => pedir('POST', '/api/communities/join', cai.token, { code: comunidade.inviteCode });
  await cartao.getByRole('button', { name: 'Pausar por 1 hora' }).click();
  await cartao.getByText('Convites em pausa').waitFor();
  const r = await entrar();
  confere(r.falhou === 410 && /pausa/.test(r.error), 'em pausa, o convite não deixa entrar e diz por quê', 'entrou: ' + JSON.stringify(r));
  await p.screenshot({ path: FOTOS + 'pausa-em-pausa.png' });
  await cartao.locator('select').selectOption('10');
  await cartao.getByRole('button', { name: 'Reabrir os convites' }).click();
  await cartao.getByText('Convites abertos').waitFor();
  confere(!(await entrar()).falhou, 'reaberto, entra', 'não entrou depois de reabrir');
  await p.locator('.settings-tab', { hasText: 'Ferramentas' }).first().click();
  await p.locator('.settings-tab', { hasText: 'Registro de moderação' }).first().click();
  await p.getByText('reabriu os convites').first().waitFor({ timeout: 8000 }).then(() => ok('o registro de moderação conta a pausa'), () => falhou('o registro não diz'));
  await p.keyboard.press('Escape');

  // muita gente de uma vez, noutra comunidade: a pausa vem sozinha
  const outra = await pedir('POST', '/api/communities', ana.token, { name: 'Invadida ' + s });
  await pedir('PUT', `/api/communities/${outra.id}/pausa-dos-convites`, ana.token, { limite: 10 });
  const gente = await Promise.all([...Array(11)].map((_, i) => conta('g' + i + s)));
  const voltas = [];
  for (const g of gente) voltas.push((await pedir('POST', '/api/communities/join', g.token, { code: outra.inviteCode })).falhou ?? 200);
  confere(voltas.slice(0, 10).every((v) => v === 200) && voltas[10] === 410, 'a 11ª pessoa já encontra a porta fechada', 'entradas: ' + voltas);
  await p.locator('.banner', { hasText: 'Os convites estão em pausa' }).waitFor({ timeout: 6000 }).then(() => ok('e quem administra é avisado na hora'), () => falhou('sem aviso'));
  await p.screenshot({ path: FOTOS + 'pausa-sozinha.png' });
  await p.context().close();
}

const rodar = async (nome, cena) => {
  try {
    if (quer(nome)) await cena();
  } catch (e) {
    falhou(`${nome}: ${String(e).slice(0, 400)}`);
  }
};
await Promise.all([rodar('audio', cenaAudio), rodar('pausa', cenaPausa)]);
await rodar('push', cenaPush);
await browser.close();
resumo('Áudio, aviso com o Syden fechado e pausa dos convites');
