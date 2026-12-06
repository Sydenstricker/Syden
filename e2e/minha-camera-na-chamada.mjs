// A PRÓPRIA CÂMERA NA CHAMADA PELO NAVEGADOR (06/12/2026, relato: "ela não conseguia se ver dentro da chamada; no teste da
// câmera, sim; e via a stream dela"). A Ana liga a câmera numa sala com a Bia, depois a tela, e confere-se, no DOM de
// verdade, que o vídeo da câmera DELA anda na tela dela (e na da Bia), em cada caso: sem nada, com a tela junto, e com o
// espelho dos ajustes da imagem (que põe o processador na câmera).
//
//   node e2e/minha-camera-na-chamada.mjs   (API 3099, site 5174, LiveKit 7880)
//   FIREFOX=1 (a Ana no Firefox) · CHROME_PATH=".../brave.exe" (no Brave: passou em 06/12) · COM_JANELA=1
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const FOTOS = path.join('e2e', 'fotos', 'minha-camera');
fs.mkdirSync(FOTOS, { recursive: true });
const API = process.env.API ?? 'http://localhost:3099';
const s = Date.now().toString().slice(-5);

const TELA_FALSA = () => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
    const ctx = canvas.getContext('2d');
    let n = 0;
    setInterval(() => {
      n++;
      ctx.fillStyle = `hsl(${n % 360} 60% 30%)`;
      ctx.fillRect(0, 0, 1280, 720);
    }, 1000 / 30);
    return canvas.captureStream(30);
  };
};

// FIREFOX=1: a Ana no Firefox do Playwright (com janela e a câmera falsa dele), a Bia no Chrome
const { browser } = await abrirNavegador({ comJanela: Boolean(process.env.COM_JANELA) });
const ff = process.env.FIREFOX
  ? await (await import('playwright-core')).firefox.launch({
      headless: false,
      firefoxUserPrefs: {
        'media.navigator.streams.fake': true,
        'media.navigator.permission.disabled': true,
        'media.peerconnection.ice.loopback': true,
        'media.peerconnection.ice.obfuscate_host_addresses': false,
      },
    })
  : null;
let quantas = 0;
const pessoa = async () => {
  const noFirefox = ff && quantas++ === 0;
  const ctx = await (noFirefox ? ff : browser).newContext({ viewport: { width: 1400, height: 900 }, locale: 'pt-BR', permissions: noFirefox ? [] : ['microphone', 'camera'] });
  const page = vigiar(await ctx.newPage());
  await page.addInitScript(TELA_FALSA);
  return page;
};

/** Os <video> de câmera da página: de quem é (o nome no quadro), se anda (o tempo avança) e o tamanho. */
const cameras = (page) =>
  page.evaluate(async () => {
    const lista = [...document.querySelectorAll('video')].filter((v) => v.dataset.lkSource === 'camera' || v.getAttribute('data-lk-source') === 'camera');
    const antes = lista.map((v) => v.currentTime);
    await new Promise((r) => setTimeout(r, 1200));
    return lista.map((v, i) => {
      const tile = v.closest('.lk-participant-tile, .tile');
      const r = v.getBoundingClientRect();
      return {
        nome: tile?.querySelector('.tile-name span')?.textContent ?? '?',
        anda: v.currentTime > antes[i],
        w: v.videoWidth,
        h: v.videoHeight,
        visivel: r.width > 10 && r.height > 10 && getComputedStyle(v).visibility !== 'hidden' && getComputedStyle(v).display !== 'none',
        faixa: v.srcObject instanceof MediaStream ? v.srcObject.getVideoTracks()[0]?.readyState : 'sem',
      };
    });
  });

async function conferir(page, quem, rotulo) {
  let lista = [];
  for (let i = 0; i < 10; i++) {
    lista = await cameras(page);
    if (lista.some((c) => c.nome.includes(quem) && c.anda && c.visivel)) break;
  }
  const minha = lista.find((c) => c.nome.includes(quem));
  await page.screenshot({ path: path.join(FOTOS, `${rotulo}.png`) });
  if (minha?.anda && minha.visivel) ok(`${rotulo}: a câmera de ${quem} anda (${minha.w}×${minha.h})`);
  else falhou(`${rotulo}: a câmera de ${quem} NÃO aparece andando: ${JSON.stringify(lista)}`);
}

try {
  const ana = await pessoa();
  await cadastrar(ana, 'ana' + s);
  await dispensarPresentes(ana);
  await ana.evaluate(async ({ api, nome }) => {
    await fetch(api + '/api/communities', { method: 'POST', headers: { authorization: 'Bearer ' + localStorage.getItem('janja.token'), 'content-type': 'application/json' }, body: JSON.stringify({ name: nome }) });
  }, { api: API, nome: 'Cam ' + s });
  await ana.reload();
  await dispensarPresentes(ana);
  await ana.locator(`.rail-list .rail-item[aria-label="Cam ${s}"]`).click({ timeout: 30000 });
  const convite = await ana.evaluate(async (api) => {
    const r = await fetch(api + '/api/communities', { headers: { authorization: 'Bearer ' + localStorage.getItem('janja.token') } });
    return (await r.json()).find((c) => c.name.startsWith('Cam'))?.inviteCode;
  }, API);
  const bia = await pessoa();
  await cadastrar(bia, 'bia' + s);
  await dispensarPresentes(bia);
  await bia.evaluate(
    async ({ api, codigo }) =>
      fetch(api + '/api/communities/join', { method: 'POST', headers: { authorization: 'Bearer ' + localStorage.getItem('janja.token'), 'content-type': 'application/json' }, body: JSON.stringify({ code: codigo }) }),
    { api: API, codigo: convite },
  );
  await bia.reload();
  await dispensarPresentes(bia);
  await bia.locator(`.rail-list .rail-item[aria-label="Cam ${s}"]`).click({ timeout: 30000 });
  for (const p of [ana, bia]) {
    await p.locator('.channel-name', { hasText: /^Sala 1$/ }).first().click();
    await p.locator('.stage-controls').waitFor({ timeout: 30000 });
  }

  await ana.locator('.stage-controls button[aria-label="Ligar câmera"]').click();
  await conferir(ana, 'ana', '1-ana-se-ve');
  await conferir(bia, 'ana', '1-bia-ve-ana');

  await ana.locator('.stage-controls button[aria-label="Compartilhar tela"]').click();
  await ana.locator('.screenshare-option').first().click();
  await ana.waitForTimeout(3000);
  await conferir(ana, 'ana', '2-ana-se-ve-com-tela');

  // a causa provável do relato: o "Mostrar a minha própria câmera" desligado (o botão direito, guardado para sempre)
  await ana.locator('.tile', { hasText: 'ana' + s }).last().click({ button: 'right' });
  await ana.getByText('Mostrar a minha própria câmera').click();
  await ana.keyboard.press('Escape');
  await ana.waitForTimeout(800);
  const escondida = await cameras(ana);
  const lembrete = ana.locator('button.camera-escondida');
  if (!escondida.some((c) => c.nome.includes('ana')) && (await lembrete.isVisible())) ok('escondida: o quadro some e o lembrete aparece');
  else falhou(`escondida: ${JSON.stringify(escondida)}, lembrete ${await lembrete.isVisible()}`);
  await ana.screenshot({ path: path.join(FOTOS, '2b-escondida.png') });
  await lembrete.click();
  await conferir(ana, 'ana', '2c-de-volta-pelo-lembrete');
  if (await lembrete.count()) falhou('o lembrete continuou depois do clique');

  // o espelho dos ajustes (põe o processador na câmera)
  // As preferências vão ao servidor 2 s depois da última mudança, e ao entrar vale a cópia de lá: espera-se a ida, e o
  // espelho é gravado nos dois lugares.
  await ana.waitForTimeout(2600);
  const espelhoNoServidor = await ana.evaluate(async (api) => {
    const h = { authorization: 'Bearer ' + localStorage.getItem('janja.token'), 'content-type': 'application/json' };
    const v = JSON.parse(localStorage.getItem('janja.settings') ?? '{}');
    v.ajusteDaCamera = { zoom: 1, x: 0.5, y: 0.5, formato: 'inteira', brilho: 0, contraste: 0, ...(v.ajusteDaCamera ?? {}), espelhar: true };
    localStorage.setItem('janja.settings', JSON.stringify(v));
    const { preferencias } = await (await fetch(api + '/api/me/preferencias', { headers: h })).json();
    preferencias['janja.settings'] = { ...(preferencias['janja.settings'] ?? {}), ajusteDaCamera: v.ajusteDaCamera };
    return (await fetch(api + '/api/me/preferencias', { method: 'PUT', headers: h, body: JSON.stringify(preferencias) })).ok;
  }, API);
  if (!espelhoNoServidor) falhou('não consegui gravar o espelho no servidor');
  await ana.reload();
  await dispensarPresentes(ana);
  await ana.locator(`.rail-list .rail-item[aria-label="Cam ${s}"]`).click({ timeout: 30000 });
  await ana.locator('.channel-name', { hasText: /^Sala 1$/ }).first().click();
  await ana.locator('.stage-controls').waitFor({ timeout: 30000 });
  const ligar = ana.locator('.stage-controls button[aria-label="Ligar câmera"]');
  if (await ligar.count()) await ligar.click();
  const espelhada = await ana.evaluate(() => JSON.parse(localStorage.getItem('janja.settings') ?? '{}').ajusteDaCamera?.espelhar === true);
  if (!espelhada) falhou('o espelho não ficou ligado depois de recarregar');
  await conferir(ana, 'ana', '3-ana-se-ve-espelhada');
  await conferir(bia, 'ana', '3-bia-ve-ana-espelhada');
} catch (e) {
  falhou(String(e?.stack ?? e));
} finally {
  await browser.close();
  await ff?.close();
  resumo('minha-camera-na-chamada');
}
