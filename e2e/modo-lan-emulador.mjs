// O MODO LAN COM EMULADOR (06/12/2026, ver web/src/JanelaDoModoLan.tsx e desktop/src/comando-lan.js): o caminho da
// PÁGINA. A ana (anfitriã) tem a ponte do app SIMULADA (o que ela recebe fica anotado; o Windows de verdade é do
// desktop/test/comando-lan-electron.js) e uma "janela do emulador" que é um canvas. Confere: o botão só aparece no app;
// a imagem chega à bia; antes do "Deixar … mandar", nenhuma tecla vai ao app; depois, a tecla que a bia segura chega,
// as proibidas não, e soltar chega como lista vazia; cortar e a tecla de emergência desarmam.
//
//   node e2e/modo-lan-emulador.mjs   (API de teste na 3099, site na 5174)
import fs from 'node:fs';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const API = process.env.API ?? 'http://localhost:3099';
const FOTOS = 'e2e/fotos/modo-lan-emulador';
fs.mkdirSync(FOTOS, { recursive: true });
const { browser } = await abrirNavegador();
const s = Date.now().toString().slice(-5);

/** A ponte do app, simulada: anota armar, teclas e desarmar; `window.__emergencia()` faz o que o Ctrl+Shift+F12 faz. */
const PONTE_FALSA = () => {
  window.__lan = { armado: false, teclas: [], avisos: [] };
  let aoDesarmar = null;
  // O resto da ponte (os `on…` que o site assina ao abrir) responde com nada, como num app que não tem a função.
  // O som da janela (06/12/2026): a captura do app, simulada como o modo de teste dele (um tom de 440 Hz em pedaços de 10 ms).
  let timer = null;
  const base = {
    prepararSeletor: () => {},
    somEscolhido: () => true,
    screenAudio: {
      available: async () => true,
      start: async () => ({ ok: true, source: 'fake' }),
      stop: () => {
        clearInterval(timer);
        timer = null;
      },
      onChunk: (fn) => {
        let fase = 0;
        timer = setInterval(() => {
          const pcm = new Float32Array(480 * 2);
          for (let i = 0; i < 480; i++) {
            const x = Math.sin(fase) * 0.25;
            fase += (2 * Math.PI * 440) / 48000;
            pcm[i * 2] = pcm[i * 2 + 1] = x;
          }
          fn(pcm);
        }, 10);
        return () => clearInterval(timer);
      },
    },
    lan: {
      disponivel: async () => true,
      armar: async (aviso) => {
        window.__lan.armado = true;
        window.__lan.avisos.push(aviso);
        return { ok: true, naFrente: true };
      },
      teclas: (lista) => window.__lan.armado && window.__lan.teclas.push(lista),
      desarmar: async () => {
        window.__lan.armado = false;
      },
      aoDesarmar: (fn) => {
        aoDesarmar = fn;
        return () => (aoDesarmar = null);
      },
    },
  };
  window.sydenDesktop = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' && /^on[A-Z]/.test(k) ? () => () => {} : undefined) });
  window.__emergencia = () => {
    window.__lan.armado = false;
    aoDesarmar?.('emergencia');
  };
  navigator.mediaDevices.getDisplayMedia = async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
    const g = c.getContext('2d');
    let n = 0;
    setInterval(() => {
      n++;
      g.fillStyle = '#226';
      g.fillRect(0, 0, 640, 480);
      g.fillStyle = '#fc0';
      g.fillRect((n * 7) % 600, 220, 40, 40);
    }, 1000 / 30);
    return c.captureStream(30);
  };
};

async function entrar(nome, ponte) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['microphone'] });
  const page = vigiar(await ctx.newPage());
  if (ponte) await page.addInitScript(PONTE_FALSA);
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
const ultimas = (page) => page.evaluate(() => window.__lan.teclas.at(-1) ?? null);

try {
  const ana = await entrar('ana' + s, true);
  const bia = await entrar('bia' + s, false);
  await api(ana, 'POST', '/api/amigos', { username: 'bia' + s });
  const pedidos = await api(bia, 'GET', '/api/amigos');
  const daAna = (pedidos.amigos ?? pedidos.pedidos ?? pedidos).find?.((a) => a.username === 'ana' + s) ?? null;
  await api(bia, 'POST', `/api/amigos/${daAna?.id ?? daAna?.userId}/aceitar`);

  await ana.evaluate(() => (window.location.hash = '#modo-lan'));
  const campo = ana.locator('.modo-lan-link input');
  await campo.waitFor({ timeout: 15000 });
  await bia.goto(await campo.inputValue());
  await Promise.all([ana, bia].map((p) => p.locator('.modo-lan .modo-lan-numeros').waitFor({ timeout: 90000 })));
  ok('ligaram');
  const temNaBia = await bia.locator('.modo-lan').getByRole('button', { name: 'Jogar um emulador juntos' }).count();
  temNaBia === 0 ? ok('no navegador (a bia) não há o botão do emulador') : falhou('a bia, sem o app, viu o botão do emulador');

  await ana.locator('.modo-lan').getByRole('button', { name: 'Jogar um emulador juntos' }).click();
  await ana.locator('.modo-lan').getByRole('button', { name: 'Escolher a janela' }).click();
  await ana.locator('.modo-lan').getByRole('button', { name: /^Deixar .* mandar no teclado$/ }).waitFor({ timeout: 15000 });
  // a imagem chega à bia
  await bia.waitForFunction(() => {
    const v = document.querySelector('.modo-lan-video');
    return v && v.videoWidth > 0 && v.currentTime > 0.5;
  }, null, { timeout: 30000 }).then(() => ok('a janela do emulador chega à bia')).catch(() => falhou('a imagem não chegou'));
  await ana.screenshot({ path: `${FOTOS}/1-anfitria-antes-de-deixar.png` });
  // o som da janela do emulador chega à bia
  const som = await bia.evaluate(async () => {
    const faixa = document.querySelector('.modo-lan-video')?.srcObject?.getAudioTracks?.()[0];
    if (!faixa) return { faixa: false };
    const ctx = new AudioContext();
    await ctx.resume().catch(() => {});
    const analisador = ctx.createAnalyser();
    ctx.createMediaStreamSource(new MediaStream([faixa])).connect(analisador);
    const amostra = new Float32Array(analisador.fftSize);
    let pico = 0;
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 100));
      analisador.getFloatTimeDomainData(amostra);
      for (const x of amostra) pico = Math.max(pico, Math.abs(x));
    }
    void ctx.close();
    return { faixa: true, pico };
  });
  som.faixa && som.pico > 0.05 ? ok(`o som da janela do emulador chega à bia (pico ${som.pico.toFixed(2)})`) : falhou(`o som do emulador não chegou: ${JSON.stringify(som)}`);

  // antes do "sim": a bia aperta, nada vai ao app
  await bia.keyboard.down('KeyX');
  await bia.waitForTimeout(400);
  await bia.keyboard.up('KeyX');
  (await ana.evaluate(() => window.__lan.teclas.length)) === 0 ? ok('antes do "Deixar", nenhuma tecla vai ao app') : falhou('tecla foi ao app sem o sim');

  await ana.locator('.modo-lan').getByRole('button', { name: /^Deixar .* mandar no teclado$/ }).click();
  await ana.locator('.modo-lan').getByRole('button', { name: 'Cortar o comando' }).waitFor({ timeout: 5000 });
  const aviso = await ana.evaluate(() => window.__lan.avisos[0]);
  aviso?.includes('bia' + s) && aviso.includes('Ctrl+Shift+F12') ? ok(`o aviso: "${aviso}"`) : falhou(`aviso estranho: ${aviso}`);

  await bia.keyboard.down('KeyX');
  await bia.keyboard.down('ArrowUp');
  await bia.waitForTimeout(300);
  const seguradas = await ultimas(ana);
  JSON.stringify([...(seguradas ?? [])].sort()) === JSON.stringify(['ArrowUp', 'KeyX']) ? ok('X e ↑ seguradas chegam') : falhou(`chegou ${JSON.stringify(seguradas)}`);
  await bia.keyboard.down('Alt');
  await bia.keyboard.down('Tab');
  await bia.keyboard.down('Escape');
  await bia.waitForTimeout(300);
  const comProibidas = await ultimas(ana);
  JSON.stringify([...(comProibidas ?? [])].sort()) === JSON.stringify(['ArrowUp', 'KeyX']) ? ok('Alt, Tab e Esc não passam') : falhou(`chegou ${JSON.stringify(comProibidas)}`);
  for (const k of ['Escape', 'Tab', 'Alt', 'ArrowUp', 'KeyX']) await bia.keyboard.up(k);
  await bia.waitForTimeout(300);
  JSON.stringify(await ultimas(ana)) === '[]' ? ok('soltar chega como lista vazia') : falhou(`depois de soltar: ${JSON.stringify(await ultimas(ana))}`);
  await bia.screenshot({ path: `${FOTOS}/2-convidada.png` });
  await ana.screenshot({ path: `${FOTOS}/3-anfitria-armada.png` });

  await ana.locator('.modo-lan').getByRole('button', { name: 'Cortar o comando' }).click();
  await ana.evaluate(() => (window.__lan.teclas = []));
  await bia.keyboard.down('KeyZ');
  await bia.waitForTimeout(300);
  await bia.keyboard.up('KeyZ');
  (await ana.evaluate(() => window.__lan.teclas.length)) === 0 ? ok('cortado: nada vai ao app') : falhou('tecla depois de cortar');

  await ana.locator('.modo-lan').getByRole('button', { name: /^Deixar .* mandar no teclado$/ }).click();
  await ana.evaluate(() => window.__emergencia());
  await ana.locator('.modo-lan').getByText('Cortado pela tecla de emergência.').waitFor({ timeout: 5000 })
    .then(() => ok('a tecla de emergência desarma e a tela diz'))
    .catch(() => falhou('a tela não disse da tecla de emergência'));
  await ana.screenshot({ path: `${FOTOS}/4-emergencia.png` });
} catch (e) {
  falhou(String(e?.stack ?? e));
} finally {
  await browser.close();
  resumo('modo-lan-emulador');
}
