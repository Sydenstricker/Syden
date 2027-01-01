// AS TELAS DAS FRASES DE 24/12/2026 (Modo LAN, dados no chat, HDR, iluminação dinâmica, Colorir) EM TODOS OS IDIOMAS: abre cada
// tela uma vez, em português, e troca o idioma com ela aberta (trocarIdioma), no computador (1400) e no celular (390). Mede em
// cada um: a direção do documento, texto que passa da caixa dele ou da caixa da tela, e frase nova sobrando em português.
// O que já estoura em português não conta (é da tela, não da tradução).
//
//   PARTE=lan|dados|config|colorir|audio|pausa node e2e/frases-novas-nos-idiomas.mjs   (sem PARTE, todas; API na 3099, site na 5174)
//   IDIOMAS=de,ar  FOTOS_DE=de,ar,ta   (as fotos vão para e2e/fotos/frases-novas/)
import fs from 'node:fs';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const API = process.env.API ?? 'http://localhost:3099';
const FOTOS = 'e2e/fotos/frases-novas';
fs.mkdirSync(FOTOS, { recursive: true });
const FOTOS_DE = (process.env.FOTOS_DE ?? 'pt-BR,de,ar,ta,my,ru').split(',');
const TODOS = fs.readdirSync('web/src/i18n').map((f) => f.match(/^([a-z]{2,3}(?:-[A-Z]{2})?)\.ts$/)?.[1]).filter((x) => x && x !== 'pt-BR');
const IDIOMAS = ['pt-BR', ...(process.env.IDIOMAS ? process.env.IDIOMAS.split(',') : TODOS)];
const RTL = new Set(['ar', 'he', 'fa', 'ur', 'dv']);
// As frases novas compridas o bastante para não serem a mesma palavra noutra língua.
const NOVAS = fs.readdirSync('docs/frases-novas').flatMap((f) => fs.readFileSync('docs/frases-novas/' + f, 'utf8').split('\n')).map((x) => x.trim()).filter((x) => (x.length > 14 || x === 'Compartilhar') && !x.includes('{'));
const s = Date.now().toString().slice(-5);
const { browser } = await abrirNavegador();
const total = { telas: 0 };

async function medir(page, seletor, nome, { larguras = [1400, 390] } = {}) {
  for (const w of larguras) {
    await page.setViewportSize({ width: w, height: 900 });
    let base = null;
    const ruins = [];
    for (const l of IDIOMAS) {
      await page.evaluate(async (l) => {
        const m = await import('/app/src/i18n/index.ts');
        await m.trocarIdioma(l);
        await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }, l);
      const r = await page.evaluate(({ seletor, novas }) => {
        const raizes = [...document.querySelectorAll(seletor)].filter((e) => e.offsetWidth);
        if (!raizes.length) return { sumiu: true };
        const estouros = [];
        for (const raiz of raizes) {
          const cx = raiz.getBoundingClientRect();
          // A janela inteira cabe na tela, com folga dos lados; e botão nenhum encosta na borda da caixa.
          if (raiz.matches('.dialog') && (cx.right > innerWidth - 8 || cx.left < 8 || cx.top < 0 || cx.bottom > innerHeight)) estouros.push(['janela', raiz.className, `${Math.round(cx.left)}..${Math.round(cx.right)} × ${Math.round(cx.top)}..${Math.round(cx.bottom)}`]);
          const folga = raiz.matches('.dialog, .dado-cartao') ? 1 : -1;
          for (const b of raiz.querySelectorAll('button')) { const q = b.getBoundingClientRect(); if (q.width && (q.right > Math.min(cx.right, innerWidth) - folga || q.left < Math.max(cx.left, 0) + folga)) estouros.push(['botão ' + b.className, b.innerText.slice(0, 40), 'encosta na borda']); }
          for (const el of raiz.querySelectorAll('*')) {
            const temTexto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
            if (!temTexto || !el.offsetWidth || getComputedStyle(el).position === 'absolute') continue;
            const caminho = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '');
            const texto = el.textContent.trim().slice(0, 45);
            if (el.clientWidth && el.scrollWidth > el.clientWidth + 1) { estouros.push([caminho, texto, `+${el.scrollWidth - el.clientWidth}px`]); continue; }
            const f = document.createRange(); f.selectNodeContents(el); const b = f.getBoundingClientRect();
            const fora = Math.max(b.right - Math.min(cx.right, innerWidth), Math.max(cx.left, 0) - b.left);
            if (fora > 1.5) estouros.push([caminho, texto, `fora ${Math.round(fora)}px`]);
          }
        }
        const txt = raizes.map((r) => r.innerText).join('\n');
        return { dir: document.documentElement.dir || 'ltr', pagina: document.documentElement.scrollWidth - innerWidth, estouros, pt: novas.filter((n) => txt.includes(n)) };
      }, { seletor, novas: NOVAS });
      total.telas++;
      if (r.sumiu) { ruins.push(`${l}: a tela sumiu`); break; }
      if (l === 'pt-BR') base = new Set(r.estouros.map((e) => e[0]));
      else {
        for (const e of r.estouros) if (!base.has(e[0])) ruins.push(`${l}: ${e.join(' | ')}`);
        if (r.pagina > 1) ruins.push(`${l}: a página passa ${r.pagina}px`);
        if (r.pt.length) ruins.push(`${l}: em português: ${r.pt.join(' / ')}`);
        if ((r.dir === 'rtl') !== RTL.has(l)) ruins.push(`${l}: direção ${r.dir}`);
      }
      if (l === 'pt-BR' && r.estouros.length) console.log(`  (já em português, ${nome} ${w}: ${r.estouros.map((e) => e.join(' ')).join('; ')})`);
      if (FOTOS_DE.includes(l)) await page.screenshot({ path: `${FOTOS}/${nome}-${w}-${l}.png` });
    }
    ruins.length ? falhou(`${nome} em ${w}: ${ruins.length}\n    ${ruins.slice(0, 40).join('\n    ')}`) : ok(`${nome} em ${w}: ${IDIOMAS.length} idiomas sem estouro`);
  }
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.evaluate(async () => (await import('/app/src/i18n/index.ts')).trocarIdioma('pt-BR'));
  await page.waitForTimeout(200);
}

async function entrar(nome, antes) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['microphone'] });
  const page = vigiar(await ctx.newPage());
  if (antes) await page.addInitScript(antes);
  await cadastrar(page, nome + s);
  await dispensarPresentes(page);
  return page;
}
async function api(page, metodo, caminho, corpo) {
  const token = await page.evaluate(() => localStorage.getItem('janja.token'));
  const r = await fetch(API + caminho, { method: metodo, headers: { Authorization: `Bearer ${token}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  return r.json().catch(() => ({}));
}
/** A ponte do app, o mínimo para o botão do emulador (a mesma ideia de modo-lan-emulador.mjs). */
const PONTE = () => {
  const base = {
    prepararSeletor: () => {}, somEscolhido: () => false,
    lan: { disponivel: async () => true, armar: async () => ({ ok: true, naFrente: true }), teclas: () => {}, desarmar: async () => {}, aoDesarmar: () => () => {} },
  };
  window.sydenDesktop = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' && /^on[A-Z]/.test(k) ? () => () => {} : undefined) });
  navigator.mediaDevices.getDisplayMedia = async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
    const g = c.getContext('2d'); let n = 0;
    setInterval(() => { g.fillStyle = '#226'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#fc0'; g.fillRect((n++ * 7) % 600, 220, 40, 40); }, 66);
    return c.captureStream(15);
  };
};

const PARTES = {
  async lan() {
    const ana = await entrar('fna', PONTE), bia = await entrar('fnb');
    await api(ana, 'POST', '/api/amigos', { username: 'fnb' + s });
    const ps = await api(bia, 'GET', '/api/amigos');
    const daAna = (ps.amigos ?? ps.pedidos ?? ps).find((a) => a.username === 'fna' + s);
    await api(bia, 'POST', `/api/amigos/${daAna.id ?? daAna.userId}/aceitar`);
    await ana.evaluate(() => (window.location.hash = '#modo-lan'));
    const campo = ana.locator('.modo-lan-link input');
    await campo.waitFor({ timeout: 15000 });
    const link = await campo.inputValue();
    await medir(ana, '.modo-lan', 'lan-1-link');
    await bia.goto(link);
    await Promise.all([ana, bia].map((p) => p.locator('.modo-lan .modo-lan-numeros').waitFor({ timeout: 90000 })));
    await medir(ana, '.modo-lan', 'lan-2-resultado');
    await ana.locator('.modo-lan').getByRole('button', { name: 'Jogar um emulador juntos' }).click();
    await medir(ana, '.modo-lan', 'lan-3-escolher');
    await ana.locator('.modo-lan').getByRole('button', { name: 'Escolher a janela' }).click();
    const deixar = ana.locator('.modo-lan').getByRole('button', { name: /^Deixar .* mandar no teclado$/ });
    await deixar.waitFor({ timeout: 15000 });
    await Promise.all([medir(ana, '.modo-lan', 'lan-4-deixar'), medir(bia, '.modo-lan', 'lan-5-convidada')]);
    await deixar.click();
    await ana.locator('.modo-lan').getByRole('button', { name: 'Cortar o comando' }).waitFor();
    await medir(ana, '.modo-lan', 'lan-6-mandando');
  },
  async dados() {
    const p = await entrar('fnd');
    await p.getByRole('button', { name: 'Adicionar comunidade' }).click();
    await p.locator('.community-choice-option').first().click();
    await p.locator('form.dialog input').first().fill('Mesa ' + s);
    await p.locator('form.dialog .btn-primary').click();
    // No celular a lista e a conversa são telas separadas: o canal se abre naquela largura, e a conversa continua aberta depois.
    await p.locator('.channel-name', { hasText: /^geral$/ }).first().waitFor({ timeout: 20000 });
    await p.setViewportSize({ width: 390, height: 900 });
    for (let i = 0; i < 6; i++) {
      // a comunidade recém-criada ainda pode voltar à lista enquanto carrega: confere que a conversa ficou
      await p.waitForTimeout(1000);
      if (await p.locator('.composer textarea').first().isVisible()) break;
      await p.locator('.channel-name', { hasText: /^geral$/ }).first().click();
    }
    await p.waitForTimeout(1500);
    if (!(await p.locator('.composer textarea').first().isVisible())) throw new Error('a conversa não ficou aberta no celular');
    await p.setViewportSize({ width: 1400, height: 900 });
    const menu = async () => {
      await p.getByRole('button', { name: 'Enviar arquivo ou fazer enquete' }).click();
      await p.getByRole('menuitem', { name: 'Rolar dados' }).click();
      await p.locator('.dados-dialog').waitFor();
    };
    const sorteio = async (qual, texto) => {
      await menu();
      await p.getByRole('tab', { name: 'Sorteios' }).click();
      await p.locator('.dados-sorteios label', { hasText: qual }).click();
      if (texto) await p.locator('.dados-dialog textarea').fill(texto);
    };
    await menu();
    await medir(p, '.dados-dialog', 'dados-1-janela');
    await p.locator('.dados-dialog input[placeholder="2d6+3"]').fill('1d20');
    await p.locator('.dados-dialog .poll-dialog-multi input').check();
    await p.locator('.dados-dialog .btn-primary').click();
    await p.locator('.dado-cartao.secreta').waitFor();
    for (const [q, tx] of [['Times', 'Ana\nBia\nCris\nDan'], ['Iniciativa', 'Ana +3\nBia']]) {
      await sorteio(q, tx);
      await medir(p, '.dados-dialog', 'dados-2-' + q.toLowerCase());
      await p.locator('.dados-dialog .btn-primary').click();
      await p.waitForTimeout(500);
    }
    await sorteio('Cara ou coroa');
    await p.locator('.dados-dialog .btn-primary').click();
    await p.waitForTimeout(4000);
    await medir(p, '.dado-cartao', 'dados-3-cartoes');
  },
  async config() {
    const p = await entrar('fnc');
    await p.locator('button[aria-label="Configurações"]').first().click();
    await p.locator('.settings-tab', { hasText: /Voz e vídeo/ }).first().click();
    await p.locator('.filtro-hdr .toggle-row').click();
    await p.locator('.filtro-hdr').scrollIntoViewIfNeeded();
    await medir(p, '.filtro-hdr', 'config-1-hdr');
    await medir(p, '.mic-test-row', 'config-3-camera');
    await p.locator('.settings-tab', { hasText: /Gráficos/ }).first().click();
    await medir(p, '.graficos-dos-ambientes', 'config-2-luz');
  },
  async colorir() {
    const p = await entrar('fnp');
    await p.locator('.rail-logo').click().catch(() => {});
    const quarto = await (await p.waitForSelector('.quarto-novo iframe', { timeout: 30000 })).contentFrame();
    await quarto.waitForFunction(() => typeof window.visitaDoTeste === 'function', null, { timeout: 60000 });
    await p.waitForTimeout(600);
    await quarto.evaluate(() => parent.postMessage({ syden: 'quarto', acao: 'computador' }, location.origin));
    await p.locator('[data-icone="mini-games"]').click();
    await p.locator('.jogos-solo li button', { hasText: 'Colorir da toca' }).click();
    await p.locator('.colorir canvas').waitFor();
    await p.getByRole('button', { name: 'Livre', exact: true }).click();
    await medir(p, '.colorir', 'colorir');
    await p.getByRole('button', { name: 'Guiado', exact: true }).click();
    await medir(p, '.colorir', 'colorir-guiado');
  },
  /** O gravador no compositor: o botão segurado (a dica), gravando solto e parado para ouvir. */
  async audio() {
    const a = await entrar('fna2'), b = await entrar('fnb2');
    await api(a, 'POST', '/api/amigos', { username: 'fnb2' + s });
    const pedidos = await api(b, 'GET', '/api/amigos');
    const daAna = (pedidos.amigos ?? pedidos.pedidos ?? pedidos).find((x) => x.username === 'fna2' + s);
    await api(b, 'POST', `/api/amigos/${daAna.id ?? daAna.userId}/aceitar`);
    const eu = await api(b, 'GET', '/api/me');
    const conversa = await api(a, 'POST', '/api/direct', { userIds: [eu.id ?? eu.user?.id] });
    await a.goto(a.url().split('#')[0] + '#abrir=dm:' + conversa.id);
    await a.reload();
    await a.locator('.composer textarea').first().waitFor({ timeout: 30000 });
    const botao = a.locator('.gravador-botao');
    await botao.hover();
    await a.mouse.down();
    await a.locator('.gravador-dica').waitFor({ timeout: 8000 });
    await medir(a, '.composer', 'audio-1-segurando', { larguras: [1400] });
    await a.keyboard.press('Escape');
    await a.mouse.up();
    await a.waitForTimeout(400);
    await botao.click();
    await a.locator('.gravador-ponto.ligado').waitFor({ timeout: 8000 });
    await medir(a, '.composer', 'audio-2-gravando');
  },
  /** A pausa dos convites (aberta e em pausa) e o aviso com o Syden fechado, nas Configurações. */
  async pausa() {
    const p = await entrar('fnq');
    await api(p, 'POST', '/api/communities', { name: 'Comunidade ' + s });
    await p.reload();
    await p.locator('.rail-item', { hasText: /^C/ }).first().click();
    await p.locator('.channel-name').first().waitFor();
    await p.getByRole('button', { name: 'Configurações' }).first().click();
    await p.locator('.settings-tab', { hasText: 'Membros' }).first().click();
    const cartao = p.locator('.pausa-dos-convites');
    await cartao.waitFor();
    await medir(p, '.pausa-dos-convites', 'pausa-1-aberta');
    await cartao.getByRole('button', { name: 'Pausar por 1 hora' }).click();
    await p.locator('.pausa-dos-convites.pausada').waitFor();
    await medir(p, '.pausa-dos-convites', 'pausa-2-em-pausa');
    await p.locator('.settings-tab', { hasText: 'Notificações' }).first().click();
    await p.locator('.toggle-row', { hasText: 'Avisar com o Syden fechado' }).waitFor();
    await medir(p, '.toggle-row', 'pausa-3-aviso');
  },
};
try {
  for (const n of process.env.PARTE ? process.env.PARTE.split(',') : Object.keys(PARTES)) await PARTES[n]().catch((e) => falhou(`${n}: ${String(e).slice(0, 400)}`));
  console.log(`${total.telas} telas medidas`);
} finally {
  await browser.close();
  resumo('as frases novas nos idiomas');
}
