// O VARRER DOS CORPOS DE REGATA (07/12/2026: o musculoso e a forte feminina ganharam o "varrendo" do PixelLab). Monta o quarto
// numa pasta temporária, põe o coelho de receita de cada corpo, com cores berrantes, varrendo nas 4 diagonais, e confere que:
//   - o corpo tem a pose (o coelho de receita varre, e não cai no parado);
//   - a VASSOURA fica com a cor dela (marrom e pêssego), e não a da regata (web/scripts/coelho-cena.py, "A VASSOURA").
// Fotografa para quem revisa OLHAR.   node e2e/pixel-art/varrendo-corpos.mjs   → <temp>/syden-varrendo/
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { abrirNavegador, falhou, ok, resumo } from '../ajuda.mjs';

const AQUI = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1').replace(/^([a-z]):/, (m, d) => d.toUpperCase() + ':');
const MONTAR = path.join(AQUI, 'quarto', 'novo', 'quarto', 'montar.mjs');
const FOTOS = process.env.FOTOS || path.join(os.tmpdir(), 'syden-varrendo');
const PAGINA = path.join(os.tmpdir(), 'syden-varrendo-paginas', 'quarto.html');
fs.mkdirSync(FOTOS, { recursive: true }); fs.mkdirSync(path.dirname(PAGINA), { recursive: true });
execFileSync(process.execPath, [MONTAR], { env: { ...process.env, MASCOTE: 'pixellab', SAIDA_DA_PAGINA: PAGINA }, stdio: ['ignore', 'ignore', 'inherit'] });

const { browser } = await abrirNavegador({ viewport: { width: 1240, height: 1000 } });
const p = await browser.newPage({ viewport: { width: 1240, height: 1000 } });
const erros = [];
p.on('pageerror', (e) => erros.push(String(e).slice(0, 300)));
await p.goto('file:///' + PAGINA.replaceAll('\\', '/'));
await p.waitForFunction(() => window.coelhoDoTeste && window.receitaDoTeste && document.getElementById('tela')?.width > 0, null, { timeout: 90000 });
await p.click('#dia'); await p.waitForTimeout(300);
const coelho = (o) => p.evaluate((o) => window.coelhoDoTeste(o), o);
// a regata verde-limão: se a vassoura virasse roupa, ela sairia verde
const VERDE = [60, 230, 40];
async function medir(caixa) {
  return p.evaluate(({ caixa, VERDE }) => {
    const c = document.getElementById('tela'), [x0, y0, x1, y1] = caixa.map(Math.round), d = c.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data;
    let quente = 0, verde = 0;
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
      if (r - g > 40 && r - b > 30 && r > 110) quente++;
      if (g > r + 50 && g > b + 50) verde++;
    }
    return { quente, verde };
  }, { caixa, VERDE });
}
async function foto(nome, caixa) {
  const png = await p.evaluate((caixa) => {
    const c = document.getElementById('tela'), amplia = 3, [x0, y0, x1, y1] = caixa.map(Math.round);
    const o = document.createElement('canvas'); o.width = (x1 - x0) * amplia; o.height = (y1 - y0) * amplia;
    const g = o.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, x0, y0, x1 - x0, y1 - y0, 0, 0, o.width, o.height);
    return o.toDataURL('image/png').split(',')[1];
  }, caixa);
  fs.writeFileSync(path.join(FOTOS, nome + '.png'), Buffer.from(png, 'base64'));
}
for (const corpo of ['musculoso', 'musculoso-f-curta']) {
  await p.evaluate((corpo) => window.receitaDoTeste({ corpo, pelo: '#ff9ccf', roupa: '#3ce628', cabeca: null, cabecaCor: null, pescoco: null, pescocoCor: null }), corpo);
  await p.waitForTimeout(400);
  for (const dir of ['sudeste', 'sudoeste', 'nordeste', 'noroeste']) for (const iq of [0, 4]) {
    const r = await coelho({ anim: 'varrendo', dir, iq, casa: [4, 4] });
    if (!r?.caixa) { falhou(`${corpo} ${dir}: sem a pose varrendo`); continue; }
    const cx = [r.caixa[0] - 10, r.caixa[1] - 10, r.caixa[2] + 10, r.caixa[3] + 10];
    const m = await medir(cx);
    if (m.quente >= 15) ok(`${corpo} ${dir} q${iq}: a vassoura com a cor dela (${m.quente} px quentes, ${m.verde} verdes)`);
    else falhou(`${corpo} ${dir} q${iq}: a vassoura sumiu ou virou regata (${m.quente} px quentes)`);
    await foto(`${corpo}-${dir}-${iq}`, cx);
  }
}
if (!erros.length) ok('nenhum erro na página'); else falhou('erros: ' + erros.join(' | '));
await browser.close();
console.log('fotos em', FOTOS);
resumo('o varrer dos corpos de regata');
