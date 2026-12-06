// O MODO LAN COM 4 PESSOAS (06/12/2026, decisão dele: "jogar com uma pessoa só é muito pouco"): a ana (anfitriã, com a
// ponte do app SIMULADA, como em modo-lan-emulador.mjs) abre três lugares; bia, cai e dan entram, cada um pelo seu link.
// Confere: os três ligam direto; o quarto lugar não aparece; a imagem e o som chegam aos três; cada um aperta o MESMO mapa
// e a ana recebe as teclas do jogador de cada um (2, 3 e 4), somadas; na Corrida, só o primeiro dirige.
//
//   node e2e/modo-lan-quatro.mjs   (API de teste na 3099, site na 5174)
import fs from 'node:fs';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const API = process.env.API ?? 'http://localhost:3099';
const FOTOS = 'e2e/fotos/modo-lan-quatro';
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
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, permissions: ['microphone'] });
  const page = vigiar(await ctx.newPage());
  if (ponte) await page.addInitScript(PONTE_FALSA);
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
const somNa = (page) =>
  page.evaluate(async () => {
    const faixa = document.querySelector('.modo-lan-video')?.srcObject?.getAudioTracks?.()[0];
    if (!faixa) return 0;
    const ctx = new AudioContext();
    await ctx.resume().catch(() => {});
    const a = ctx.createAnalyser();
    ctx.createMediaStreamSource(new MediaStream([faixa])).connect(a);
    const amostra = new Float32Array(a.fftSize);
    let pico = 0;
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 100));
      a.getFloatTimeDomainData(amostra);
      for (const x of amostra) pico = Math.max(pico, Math.abs(x));
    }
    void ctx.close();
    return pico;
  });

try {
  const ana = await entrar('ana' + s, true);
  const amigos = [];
  for (const n of ['bia', 'cai', 'dan']) {
    const p = await entrar(n + s, false);
    await api(ana, 'POST', '/api/amigos', { username: n + s });
    const pedidos = await api(p, 'GET', '/api/amigos');
    const daAna = (pedidos.amigos ?? []).find((a) => a.username === 'ana' + s);
    await api(p, 'POST', `/api/amigos/${daAna?.id ?? daAna?.userId}/aceitar`);
    amigos.push(p);
  }
  const [bia, cai, dan] = amigos;
  await ana.evaluate(() => (window.location.hash = '#modo-lan'));
  const lan = ana.locator('.modo-lan');
  await lan.locator('.modo-lan-link input').first().waitFor({ timeout: 15000 });
  for (let i = 1; i < 3; i++) {
    await lan.getByRole('button', { name: 'Mais um lugar (por link)' }).click();
    await lan.locator('.modo-lan-link input').nth(i).waitFor({ timeout: 15000 });
  }
  (await lan.getByRole('button', { name: 'Mais um lugar (por link)' }).count()) === 0
    ? ok('com 3 amigos (4 pessoas), não há mais lugar')
    : falhou('ainda oferece um quarto amigo');
  const links = await lan.locator('.modo-lan-link input').evaluateAll((xs) => xs.map((x) => x.value));
  new Set(links).size === 3 ? ok('três lugares, três links') : falhou(`links: ${links}`);
  for (const [i, p] of amigos.entries()) await p.goto(links[i]);
  await Promise.all(amigos.map((p) => p.locator('.modo-lan .modo-lan-numeros').waitFor({ timeout: 90000 })));
  await lan.locator('.modo-lan-bom').nth(2).waitFor({ timeout: 90000 });
  ok('os três ligaram direto com a ana');
  await ana.screenshot({ path: `${FOTOS}/1-tres-lugares.png`, fullPage: true });

  // O EMULADOR: a imagem e o som aos três, e o comando de cada um no jogador dele.
  await lan.getByRole('button', { name: 'Jogar um emulador juntos' }).click();
  await lan.getByRole('button', { name: 'Escolher a janela' }).click();
  await lan.getByRole('button', { name: /^Deixar .* mandarem no teclado$/ }).waitFor({ timeout: 15000 });
  for (const [i, p] of amigos.entries()) {
    await p.waitForFunction(() => {
      const v = document.querySelector('.modo-lan-video');
      return v && v.videoWidth > 0 && v.currentTime > 0.5;
    }, null, { timeout: 30000 }).catch(() => {});
    const pico = await somNa(p);
    const eu = await p.locator('.modo-lan-jogo').innerText();
    const jogador = /jogador (\d)/.exec(eu)?.[1];
    pico > 0.05 && jogador === String(i + 2)
      ? ok(`o amigo ${i + 1} vê, ouve (pico ${pico.toFixed(2)}) e é o jogador ${jogador}`)
      : falhou(`amigo ${i + 1}: som ${pico}, jogador ${jogador}`);
  }
  await ana.screenshot({ path: `${FOTOS}/2-mapas.png`, fullPage: true });
  await lan.getByRole('button', { name: /^Deixar .* mandarem no teclado$/ }).click();
  await lan.getByRole('button', { name: 'Cortar o comando' }).waitFor({ timeout: 5000 });
  await bia.keyboard.down('ArrowUp');
  await bia.keyboard.down('KeyX');
  await cai.keyboard.down('ArrowUp');
  await dan.keyboard.down('ArrowLeft');
  await dan.keyboard.down('KeyK');
  await ana.waitForTimeout(500);
  const soma = await ana.evaluate(() => window.__lan.teclas.at(-1) ?? []);
  const esperado = ['ArrowUp', 'KeyJ', 'KeyT', 'KeyX'];
  JSON.stringify([...soma].sort()) === JSON.stringify(esperado)
    ? ok(`as teclas dos três chegam somadas, cada um no seu jogador: ${soma.join(', ')}`)
    : falhou(`chegou ${JSON.stringify(soma)}, esperava ${JSON.stringify(esperado)}`);
  await bia.keyboard.up('ArrowUp');
  await bia.keyboard.up('KeyX');
  await ana.waitForTimeout(400);
  const semBia = await ana.evaluate(() => window.__lan.teclas.at(-1) ?? []);
  JSON.stringify([...semBia].sort()) === JSON.stringify(['KeyJ', 'KeyT'])
    ? ok('a bia solta e só as dela saem')
    : falhou(`depois da bia soltar: ${JSON.stringify(semBia)}`);
  for (const [p, k] of [[cai, 'ArrowUp'], [dan, 'ArrowLeft'], [dan, 'KeyK']]) await p.keyboard.up(k);
  await lan.getByRole('button', { name: 'Parar o jogo' }).click();

  // A CORRIDA: a bia dirige, o cai e o dan assistem (com imagem e som).
  await lan.getByRole('button', { name: 'Jogar a Corrida juntos' }).click();
  await lan.locator('.modo-lan-corrida canvas').first().waitFor({ timeout: 30000 });
  await ana.bringToFront();
  for (const p of amigos) await p.locator('.modo-lan-video').waitFor({ timeout: 20000 });
  const textos = await Promise.all(amigos.map((p) => p.locator('.modo-lan-jogo').innerText()));
  /Dirija/.test(textos[0]) && /assiste/.test(textos[1]) && /assiste/.test(textos[2])
    ? ok('na Corrida, a bia dirige e os outros dois assistem')
    : falhou(`textos: ${textos.map((x) => x.split('\n')[0]).join(' | ')}`);
  // (o contador é da página inteira e já traz os do emulador: conta-se a diferença)
  const contar = () => ana.evaluate(() => window.lanControles?.n ?? 0);
  // a bia, que dirige, manda o controle a cada quadro (o kart obedecer a ela é de modo-lan.mjs): ela sai, e só o cai fica
  await bia.close();
  await ana.waitForTimeout(800);
  const antes = await contar();
  await cai.keyboard.down('ArrowUp');
  await ana.waitForTimeout(1500);
  const doCai = (await contar()) - antes;
  doCai === 0 ? ok('o controle de quem assiste não chega ao kart') : falhou(`comandos do cai: ${doCai}`);
  await ana.screenshot({ path: `${FOTOS}/3-corrida.png` });
  await cai.screenshot({ path: `${FOTOS}/4-cai-assiste.png` });
} catch (e) {
  falhou(String(e?.stack ?? e));
} finally {
  await browser.close();
  resumo('modo-lan-quatro');
}
