// O COLORIR DA TOCA (JogoColorir.tsx) e os MAIS JOGADOS do computador do quarto (25/12/2026). Quatro cenas ao mesmo tempo (ou as que forem pedidas):
//   mesa    — zoom, área pequena, tintas mágicas, Desfazer, baixar, compartilhar, o que fica no aparelho, e o ícone na área de trabalho
//   juntos  — o link, um amigo pintando a mesma folha, quem abre o link ANTES de ter conta, e a reconexão
//   celular — pinça, toque, o alvo dos botões e a página que rola
//   guiado  — o modo guiado (01/01/2027): toque, arrastar, a cor que acende, a próxima área, rever, o amigo no mesmo modo, e no celular
//   node e2e/colorir.mjs   (API de teste na 3099 e site na 5174)
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, SITE, vigiar } from './ajuda.mjs';

const FOTOS = process.env.FOTOS ?? path.join('e2e', 'fotos', 'colorir');
fs.mkdirSync(FOTOS, { recursive: true });
const { browser } = await abrirNavegador();
const foto = (p, nome, alvo = '.minijogo') => p.locator(alvo).first().screenshot({ path: path.join(FOTOS, nome + '.png') });
const conferir = (certo, sim, nao = '') => (certo ? ok(sim) : falhou(`${sim} — NÃO ${nao}`));
/** Espera até a condição valer (com três cenas juntas, uma espera fixa mede a pressa do computador, não o jogo). */
const ate = async (f, ms = 6000) => { for (const fim = Date.now() + ms; Date.now() < fim; await new Promise((ok) => setTimeout(ok, 60))) if (await f()) return true; return false; };
const nomeNovo = (l) => l + Date.now().toString(36).slice(-6);

async function abrirComputador(p) {
  await p.locator('.rail-logo').click().catch(() => {});
  const quarto = await (await p.waitForSelector('.quarto-novo iframe', { timeout: 30000 })).contentFrame();
  await quarto.waitForFunction(() => typeof window.visitaDoTeste === 'function', null, { timeout: 60000 });
  await p.waitForTimeout(500);
  await quarto.evaluate(() => parent.postMessage({ syden: 'quarto', acao: 'computador' }, location.origin));
  await p.locator('[data-icone="mini-games"]').waitFor();
}
async function abrirOColorir(p) {
  await abrirComputador(p);
  await p.locator('[data-icone="mini-games"]').click();
  await p.locator('.jogos-solo li button', { hasText: 'Colorir da toca' }).click();
  await pronta(p);
}
const pronta = (p) => p.waitForFunction(() => / de [1-9]/.test(document.querySelector('.colorir-progresso span')?.textContent ?? ''), null, { timeout: 20000 });
const progresso = (p) => p.locator('.colorir-progresso span').textContent();
const pixel = (p, x, y) => p.locator('.colorir canvas').evaluate((c, [a, b]) => [...c.getContext('2d').getImageData(a, b, 1, 1).data].slice(0, 3).join(), [x, y]);
const onde = async (p, x, y) => { const b = await p.locator('.colorir canvas').boundingBox(); return [b.x + (b.width * x) / 256, b.y + (b.height * y) / 256]; };
const tocar = async (p, x, y) => { await p.mouse.click(...(await onde(p, x, y))); await p.waitForTimeout(80); };
const cor = (p, n) => p.locator('.colorir-cores').first().locator('button').nth(n).click();
const magica = (p, id) => p.locator(`[data-tinta="${id}"]`).click();
const botao = (p, nome) => p.locator('.colorir').getByRole('button', { name: nome, exact: true });

async function mesa() {
  const c = await browser.newContext({ viewport: { width: 1400, height: 1000 }, colorScheme: 'dark', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = vigiar(await c.newPage());
  await cadastrar(p, nomeNovo('mesa'));
  await dispensarPresentes(p);
  await abrirComputador(p);
  conferir((await p.locator('.area-de-trabalho-jogos').count()) === 0, 'mesa: quem ainda não jogou nada não vê a seção dos mais jogados');
  await p.locator('[data-icone="mini-games"]').click();
  await p.locator('.jogos-solo li button', { hasText: 'Colorir da toca' }).click();
  await pronta(p);
  await cor(p, 4); await tocar(p, 5, 5);
  conferir((await pixel(p, 250, 250)) === '184,224,162', 'mesa: o fundo pinta');
  // a ponta do toque caiu no traço da caneca: vale a área mais perto
  const traco = await p.locator('.colorir canvas').evaluate((cv) => { const g = cv.getContext('2d'); const branco = (x, y) => g.getImageData(x, y, 1, 1).data.join() === '255,255,255,255', preto = (x, y) => g.getImageData(x, y, 1, 1).data[0] < 10; for (let y = 60; y < 200; y++) for (let x = 60; x < 200; x++) if (preto(x, y) && branco(x - 1, y) && branco(x + 1, y)) return [x, y]; });
  const antes = await progresso(p);
  await cor(p, 6); await tocar(p, traco[0] + 0.5, traco[1] + 0.5);
  conferir((await progresso(p)) !== antes, `mesa: o clique em cima do traço pinta a área vizinha (${antes} → ${await progresso(p)})`);
  // a roda aproxima com o ponto parado, arrastar move e não pinta
  const caixa = await p.locator('.colorir-janela').boundingBox();
  await p.mouse.move(...(await onde(p, 108, 48)));
  const pontoAntes = await onde(p, 108, 48);
  for (let i = 0; i < 6; i++) await p.mouse.wheel(0, -120);
  await p.waitForTimeout(150);
  const zoom = Number(await p.locator('.colorir-janela').getAttribute('data-zoom')), pontoDepois = await onde(p, 108, 48);
  conferir(zoom > 3 && Math.hypot(pontoAntes[0] - pontoDepois[0], pontoAntes[1] - pontoDepois[1]) < 6, `mesa: a roda aproxima (${zoom.toFixed(1)}×) com o ponto debaixo do mouse parado`);
  const conta = await progresso(p);
  await p.mouse.down(); await p.mouse.move(pontoDepois[0] - 60, pontoDepois[1] - 40, { steps: 4 }); await p.mouse.up();
  const movido = await onde(p, 108, 48);
  conferir(Math.abs(movido[0] - pontoDepois[0] + 60) < 4 && (await progresso(p)) === conta, 'mesa: arrastar move a folha e não pinta');
  await foto(p, 'mesa-de-perto');
  await botao(p, 'Imagem inteira').click();
  const inteira = await p.locator('.colorir canvas').boundingBox();
  conferir(Math.abs(inteira.width - caixa.width) < 2, 'mesa: "Imagem inteira" volta');
  // as mágicas
  for (const [id, x, y] of [['ouro', 116, 75], ['prata', 160, 50], ['purpurina-rosa', 155, 145], ['arco-iris', 130, 215], ['cobre', 210, 192], ['noite', 38, 197], ['esmeralda', 212, 212], ['safira', 110, 150], ['ouro-rosa', 145, 185]]) { await magica(p, id); await tocar(p, x, y); }
  const quadros = [];
  for (let i = 0; i < 4; i++) { quadros.push(await p.locator('.colorir canvas').evaluate((cv) => cv.toDataURL())); await p.waitForTimeout(250); }
  conferir(new Set(quadros).size >= 3, 'mesa: as tintas mágicas se mexem');
  await p.mouse.move(10, 10);
  await foto(p, 'mesa-magicas');
  // baixar
  const [arq] = await Promise.all([p.waitForEvent('download'), botao(p, 'Baixar imagem').click()]);
  const destino = path.join(FOTOS, 'baixada.png');
  await arq.saveAs(destino);
  const png = PNG.sync.read(fs.readFileSync(destino));
  conferir(png.width === 1632 && png.height === 1632 && arq.suggestedFilename() === 'syden-cacau.png', `mesa: baixa ${arq.suggestedFilename()} com ${png.width} × ${png.height}`);
  // compartilhar sem a folha do sistema: a imagem vai para a área de transferência
  await p.evaluate(() => { navigator.canShare = () => false; });
  await botao(p, 'Compartilhar').click();
  await p.getByText('Imagem copiada!').waitFor({ timeout: 5000 });
  conferir((await p.evaluate(async () => (await navigator.clipboard.read())[0].types.join())).includes('image/png'), 'mesa: compartilhar copia a imagem quando não há a folha do sistema');
  const dado = await p.evaluate(() => new Promise((sim) => { navigator.canShare = () => true; navigator.share = async (d) => sim(`${d.files[0].name} ${d.files[0].type}`); [...document.querySelectorAll('.colorir-saidas button')].find((b) => b.textContent.includes('Compartilhar')).click(); }));
  conferir(dado === 'syden-cacau.png image/png', `mesa: com a folha do sistema, vai o arquivo da imagem (${dado})`);
  // desfazer, de novo, e o que fica
  const cheia = await progresso(p);
  await botao(p, 'De novo').click();
  conferir(/^0 de/.test(await progresso(p)), 'mesa: "De novo" limpa');
  await p.keyboard.press('Control+z');
  conferir((await progresso(p)) === cheia, 'mesa: e o Desfazer devolve tudo');
  await p.reload();
  await dispensarPresentes(p);
  await abrirComputador(p);
  await p.locator('.area-de-trabalho-jogos [data-jogo="colorir"]').waitFor({ timeout: 8000 });
  await foto(p, 'area-de-trabalho', '.monitor-do-quarto');
  await p.locator('.area-de-trabalho-jogos [data-jogo="colorir"]').click();
  await pronta(p);
  conferir((await progresso(p)) === cheia, `mesa: o ícone dos mais jogados abre direto, e a pintura continua lá (${cheia})`);
  // a pintura de antes de 25/12, que era a imagem inteira
  await p.evaluate(async () => {
    const im = new Image(); im.src = document.baseURI.replace(/[#?].*$/, '') + 'colorir/horta.png'; await im.decode();
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, 256, 256); for (let k = 0; k < 65536; k++) if (d.data[k * 4] > 128 && k < 256 * 40) { d.data[k * 4] = 244; d.data[k * 4 + 1] = 165; d.data[k * 4 + 2] = 130; } g.putImageData(d, 0, 0);
    localStorage.setItem('syden:colorir:horta', cv.toDataURL());
  });
  await botao(p, 'Próxima').click();
  await p.waitForTimeout(600);
  conferir(!/^0 de/.test(await progresso(p)), `mesa: a pintura guardada no jeito antigo aparece (${await progresso(p)})`);
  // vários jogos na área de trabalho, no tema claro
  await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('syden:mais-jogados:')); const a = Date.now(); localStorage.setItem(k, JSON.stringify(Object.fromEntries(['corrida', 'colorir', 'sudoku', 'cozinha', 'pinball', 'partida-de-xadrez', 'tocas', 'briga', 'caca'].map((j, i) => [j, [20 - i, a]])))); });
  await p.reload();
  await dispensarPresentes(p);
  await abrirComputador(p);
  await p.locator('.area-de-trabalho-jogos [data-jogo="corrida"]').waitFor();
  conferir((await p.locator('.area-de-trabalho-jogos li').count()) === 8, 'mesa: até oito jogos na área de trabalho');
  await foto(p, 'area-de-trabalho-cheia', '.monitor-do-quarto');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(300);
  await foto(p, 'area-de-trabalho-celular', '.monitor-do-quarto');
  await c.close();
}

async function juntos() {
  const novo = async (extra = {}) => { const c = await browser.newContext({ viewport: { width: 1200, height: 900 }, colorScheme: 'light', permissions: ['clipboard-read', 'clipboard-write'], ...extra }); return [c, vigiar(await c.newPage())]; };
  const [[ca, a], [cb, b], [cd, d]] = await Promise.all([novo(), novo(), novo()]);
  const nomeA = nomeNovo('ana'), nomeB = nomeNovo('bia'), nomeD = nomeNovo('duda');
  await Promise.all([cadastrar(a, nomeA), cadastrar(b, nomeB)]);
  await Promise.all([dispensarPresentes(a), dispensarPresentes(b)]);
  await abrirOColorir(a);
  await cor(a, 0); await tocar(a, 5, 5);
  await botao(a, 'Pintar junto').click();
  await a.getByText('Link copiado!').waitFor();
  const link = await a.evaluate(() => navigator.clipboard.readText());
  conferir(/#colorir=[\w-]{16}$/.test(link), `juntos: o link vai para a área de transferência`);
  await b.evaluate((l) => { location.hash = new URL(l).hash; }, link);
  await pronta(b);
  await b.waitForTimeout(500);
  conferir((await pixel(b, 5, 5)) === '247,178,189' && !(await b.url()).includes('colorir='), 'juntos: o amigo vê a folha já pintada, e o endereço fica limpo');
  await a.getByText('Pintando com você: ' + nomeB).waitFor({ timeout: 5000 });
  ok('juntos: quem convidou vê o nome de quem chegou');
  await magica(b, 'ouro'); await tocar(b, 145, 100);
  conferir(await ate(async () => (await pixel(a, 145, 100)) !== '255,255,255' && (await progresso(a)) === (await progresso(b))), 'juntos: a pintura do amigo aparece na folha de quem convidou');
  await cor(a, 8); await tocar(a, 130, 215);
  conferir(await ate(async () => (await pixel(b, 130, 215)) !== '255,255,255' && (await progresso(a)) === (await progresso(b))), 'juntos: e a de quem convidou aparece na do amigo');
  await botao(b, 'Desfazer').click();
  conferir(await ate(async () => (await pixel(a, 145, 100)) === '255,255,255' && (await pixel(a, 130, 215)) !== '255,255,255'), 'juntos: o Desfazer de cada um desfaz só o que é dele');
  await Promise.all([foto(a, 'juntos-quem-convidou'), foto(b, 'juntos-amigo')]);
  // quem abre o link antes de ter conta: a folha espera
  await d.goto(link);
  await d.waitForTimeout(800);
  await cadastrar(d, nomeD);
  await dispensarPresentes(d);
  await pronta(d);
  await d.waitForTimeout(400);
  conferir((await progresso(d)) === (await progresso(a)), 'juntos: quem abriu o link sem conta chega à folha depois de criar a conta');
  // cai a internet do amigo e volta: o que foi pintado no meio chega
  await cb.setOffline(true);
  await b.getByText('Conectando…').waitFor({ timeout: 45000 }).then(() => ok('juntos: sem internet, a tela diz que está conectando'), () => falhou('juntos: a queda não aparece'));
  await magica(a, 'prata'); await tocar(a, 116, 75);
  await cb.setOffline(false);
  await b.getByText('Pintando com você').waitFor({ timeout: 20000 });
  await b.waitForTimeout(300);
  conferir((await progresso(b)) === (await progresso(a)), 'juntos: ao voltar, a folha dele está em dia');
  await botao(a, 'Parar').click();
  conferir((await a.locator('.colorir-gente').count()) === 0, 'juntos: "Parar" sai da mesa e a pintura fica');
  await Promise.all([ca.close(), cb.close(), cd.close()]);
}

async function celular() {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, colorScheme: 'dark' });
  const p = vigiar(await c.newPage());
  await cadastrar(p, nomeNovo('cel'));
  await dispensarPresentes(p);
  await abrirOColorir(p);
  const larg = await p.evaluate(() => document.documentElement.scrollWidth);
  conferir(larg <= 392, 'celular: sem estouro horizontal', larg);
  const menor = await p.locator('.colorir button').evaluateAll((bs) => Math.min(...bs.map((b) => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height))));
  conferir(menor >= 30, `celular: o menor botão tem ${menor.toFixed(0)} px`);
  await p.screenshot({ path: path.join(FOTOS, 'celular.png') });
  const cdp = await c.newCDPSession(p);
  const toque = (type, pontos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pontos.map(([x, y], id) => ({ x, y, id })) });
  const [x, y] = await onde(p, 193, 60); // perto da caneca do desenho: um ponto do fundo
  const antes = await progresso(p);
  await toque('touchStart', [[x - 20, y]]); await toque('touchStart', [[x - 20, y], [x + 20, y]]);
  for (let i = 1; i <= 8; i++) { await toque('touchMove', [[x - 20 - i * 8, y], [x + 20 + i * 8, y]]); await p.waitForTimeout(16); }
  await toque('touchEnd', []);
  await p.waitForTimeout(150);
  const zoom = Number(await p.locator('.colorir-janela').getAttribute('data-zoom'));
  conferir(zoom > 2.5 && (await progresso(p)) === antes, `celular: a pinça aproxima (${zoom.toFixed(1)}×) e não pinta nada`);
  await cor(p, 7);
  const cx = await p.locator('.colorir-janela').boundingBox();
  await p.touchscreen.tap(cx.x + cx.width / 2, cx.y + cx.height / 2);
  await p.waitForTimeout(150);
  conferir((await progresso(p)) !== antes, `celular: o toque pinta (${antes} → ${await progresso(p)})`);
  await p.screenshot({ path: path.join(FOTOS, 'celular-de-perto.png') });
  await p.getByRole('button', { name: 'Imagem inteira' }).click();
  // arrastar um dedo na folha inteira rola o painel, e não pinta
  const conta = await progresso(p), topo = await p.locator('.minijogo').evaluate((e) => e.scrollTop);
  await toque('touchStart', [[200, 400]]);
  for (let i = 1; i <= 10; i++) { await toque('touchMove', [[200, 400 - i * 20]]); await p.waitForTimeout(16); }
  await toque('touchEnd', []);
  await p.waitForTimeout(400);
  const depois = await p.locator('.minijogo').evaluate((e) => [e.scrollTop, e.scrollHeight - e.clientHeight]);
  conferir((await progresso(p)) === conta && (depois[1] < 5 || depois[0] > topo), `celular: arrastar um dedo rola o painel (${topo} → ${depois[0]} de ${depois[1]}) e não pinta`);
  await p.screenshot({ path: path.join(FOTOS, 'celular-rolado.png') });
  // no iPhone com a barra do Safari à vista (390 × 664), baixar, compartilhar e pintar junto aparecem SEM ROLAR (01/01/2027)
  await p.setViewportSize({ width: 390, height: 664 });
  await p.locator('.minijogo').evaluate((e) => e.scrollTo(0, 0));
  await p.waitForTimeout(300);
  const saidas = await p.locator('.colorir-saidas button').evaluateAll((bs) => {
    const fundo = Math.min(innerHeight, document.querySelector('.minijogo').getBoundingClientRect().bottom);
    return bs.map((b) => { const r = b.getBoundingClientRect(); return `${b.textContent.trim()}${r.top >= 0 && r.bottom <= fundo && r.right <= innerWidth && b.scrollWidth <= b.clientWidth + 1 ? '' : ' FORA'}`; });
  });
  conferir(saidas.length === 3 && !saidas.some((x) => x.endsWith('FORA')), `celular: as saídas à vista sem rolar (${saidas.join(', ')})`);
  await p.screenshot({ path: path.join(FOTOS, 'celular-safari.png') });
  await c.close();
}

async function guiado() {
  const c = await browser.newContext({ viewport: { width: 1400, height: 1000 }, colorScheme: 'dark', permissions: ['clipboard-read', 'clipboard-write'] });
  const p = vigiar(await c.newPage());
  await cadastrar(p, nomeNovo('guia'));
  await dispensarPresentes(p);
  await abrirOColorir(p);
  await cor(p, 0); await tocar(p, 5, 5);
  const livre = await progresso(p);
  await botao(p, 'Guiado').click();
  conferir(await ate(async () => /^0 de/.test(await progresso(p))), 'guiado: a folha guiada começa limpa, e a livre não vai para ela');
  await foto(p, 'guiado-comeco');
  await tocar(p, 5, 5);
  conferir((await pixel(p, 5, 5)) === '169,205,240', 'guiado: o toque pinta o fundo na cor certa, sem escolher cor');
  const um = await progresso(p);
  await tocar(p, 5, 5);
  conferir((await progresso(p)) === um, 'guiado: tocar no que já está pintado não muda nada');
  // arrastar com a folha inteira pinta por onde passa, e é um Desfazer só
  const [x0, y0] = await onde(p, 60, 200), [x1, y1] = await onde(p, 240, 205);
  await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 12 }); await p.mouse.up();
  const arrastado = await progresso(p);
  conferir(parseInt(arrastado) >= parseInt(um) + 4, `guiado: arrastar pinta várias (${um} → ${arrastado})`);
  await p.keyboard.press('Control+z');
  conferir((await progresso(p)) === um, 'guiado: e o Desfazer tira a arrastada inteira');
  // a cor que acende, e a mira
  const amarela = p.locator('[data-cor="#f5c518"]');
  const branca = await pixel(p, 145, 150);
  await amarela.click();
  conferir((await pixel(p, 145, 150)) !== branca && (await progresso(p)) === um, 'guiado: tocar na cor acende onde ela falta, sem pintar');
  await p.mouse.move(10, 10);
  await foto(p, 'guiado-acesa');
  const faltava = parseInt(await amarela.textContent());
  await botao(p, 'Achar a próxima área').click();
  await p.waitForTimeout(150);
  const zoom = Number(await p.locator('.colorir-janela').getAttribute('data-zoom'));
  await foto(p, 'guiado-proxima');
  await botao(p, 'Imagem inteira').click();
  await tocar(p, 145, 150);
  conferir(zoom > 1 && parseInt(await amarela.textContent()) === faltava - 1, `guiado: a mira aproxima (${zoom.toFixed(1)}×) e a conta da cor desce`);
  // um amigo pelo link cai no mesmo modo
  await botao(p, 'Pintar junto').click();
  await p.getByText('Link copiado!').waitFor();
  const link = await p.evaluate(() => navigator.clipboard.readText());
  const c2 = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: 'light' });
  const b = vigiar(await c2.newPage());
  await cadastrar(b, nomeNovo('amig'));
  await dispensarPresentes(b);
  await b.evaluate((l) => { location.hash = new URL(l).hash; }, link);
  await pronta(b);
  conferir((await b.locator('.guiadas button').count()) >= 8 && (await b.locator('.colorir-modos').count()) === 0 && (await ate(async () => (await progresso(b)) === (await progresso(p)))), 'guiado: o amigo abre a mesma folha, no modo dela');
  // no dedo: segurar e arrastar pinta, e o painel não rola
  const cdp = await c2.newCDPSession(b);
  const toque = (type, pontos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pontos.map(([x, y], id) => ({ x, y, id })) });
  const antes = await progresso(b), rolado = await b.locator('.minijogo').evaluate((e) => e.scrollTop);
  const [a0, a1] = [await onde(b, 210, 190), await onde(b, 210, 234)];
  await toque('touchStart', [a0]); await b.waitForTimeout(450);
  for (let i = 1; i <= 12; i++) { await toque('touchMove', [[a0[0], a0[1] + ((a1[1] - a0[1]) * i) / 12]]); await b.waitForTimeout(16); }
  await toque('touchEnd', []);
  await b.waitForTimeout(200);
  conferir(parseInt(await progresso(b)) >= parseInt(antes) + 3 && (await b.locator('.minijogo').evaluate((e) => e.scrollTop)) === rolado, `guiado: no celular, segurar e arrastar pinta (${antes} → ${await progresso(b)}) e o painel não rola`);
  conferir(await ate(async () => (await progresso(b)) === (await progresso(p))), 'guiado: e a arrastada chega inteira a quem convidou');
  await b.screenshot({ path: path.join(FOTOS, 'guiado-celular.png') });
  await c2.close();
  await botao(p, 'Parar').click();
  // até o fim, pela mira: cada clique no meio da janela pode cair no vizinho, então pinta-se pela grade
  for (let y = 2; y < 256; y += 4) { const [l, t] = await onde(p, 1, y), [r] = await onde(p, 254, y); await p.mouse.move(l, t); await p.mouse.down(); await p.mouse.move(r, t, { steps: 3 }); await p.mouse.up(); }
  const [feitas, total] = (await progresso(p)).match(/\d+/g).map(Number);
  conferir(feitas === total && (await p.locator('.guiadas button:disabled').count()) === (await p.locator('.guiadas button').count()), `guiado: a página termina (${feitas} de ${total})`);
  const cheia = await p.locator('.colorir canvas').evaluate((cv) => cv.toDataURL());
  await foto(p, 'guiado-pronta');
  await botao(p, 'Rever a pintura').click();
  await p.waitForTimeout(400);
  const meio = await p.locator('.colorir canvas').evaluate((cv) => cv.toDataURL());
  await foto(p, 'guiado-revendo');
  conferir(meio !== cheia && (await ate(async () => (await botao(p, 'Rever a pintura').getAttribute('aria-pressed')) === 'false', 20000)) && (await p.locator('.colorir canvas').evaluate((cv) => cv.toDataURL())) === cheia, 'guiado: rever toca a pintura do começo ao fim e devolve a folha');
  for (const pg of ['horta', 'cafe']) { await botao(p, 'Próxima').click(); await ate(async () => /^0 de/.test(await progresso(p))); await p.waitForTimeout(300); await foto(p, 'guiado-' + pg); }
  await botao(p, 'Próxima').click();
  await ate(async () => (await progresso(p)).startsWith(String(total)));
  await botao(p, 'Livre').click();
  conferir(await ate(async () => (await progresso(p)) === livre), 'guiado: a pintura livre continua como estava');
  await c.close();
}

try {
  const cenas = { mesa, juntos, celular, guiado };
  const quais = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(cenas);
  await Promise.all(quais.map((n) => cenas[n]().catch((e) => falhou(`${n}: parou em "${e.message.split('\n').slice(0, 3).join(' ')}" ${e.stack.match(/colorir\.mjs:\d+/)?.[0] ?? ''}`))));
} finally {
  await browser.close();
}
resumo('colorir');
