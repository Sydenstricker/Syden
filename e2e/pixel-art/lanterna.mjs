// A LANTERNA DO COELHO (ideia dele, 01/12/2026; as poses do PixelLab em 07/12/2026): de noite, de pé no quarto, ele anda com a
// lanterna e, parado, varre o quarto com ela; a luz é um leque feito por código (focoDaLanterna, em montar.mjs). Este teste monta
// o quarto (numa pasta temporária), confere que:
//   - de dia não há lanterna; de noite, sim (lanternaNaMao), e o leque aparece e muda de ângulo na varrida;
//   - a luz CLAREIA o chão na frente dele (com o abajur apagado, para medir);
//   - o coelho de receita do mascote tem a lanterna, e cada um dos outros 7 corpos também (desde 11/12/2026 todos têm as poses);
// e fotografa as 4 diagonais andando e procurando, com o abajur aceso e apagado, para quem revisa OLHAR.
//   node e2e/pixel-art/lanterna.mjs   → as fotos em <temp>/syden-lanterna/ (FOTOS=<pasta> muda)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { abrirNavegador, falhou, ok, resumo } from '../ajuda.mjs';

const AQUI = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1').replace(/^([a-z]):/, (m, d) => d.toUpperCase() + ':');
const MONTAR = path.join(AQUI, 'quarto', 'novo', 'quarto', 'montar.mjs');
const FOTOS = process.env.FOTOS || path.join(os.tmpdir(), 'syden-lanterna');
const PAGINA = path.join(os.tmpdir(), 'syden-lanterna-paginas', 'quarto.html');
fs.mkdirSync(FOTOS, { recursive: true }); fs.mkdirSync(path.dirname(PAGINA), { recursive: true });
execFileSync(process.execPath, [MONTAR], { env: { ...process.env, MASCOTE: 'pixellab', SAIDA_DA_PAGINA: PAGINA }, stdio: ['ignore', 'ignore', 'inherit'] });

const { browser } = await abrirNavegador({ viewport: { width: 1240, height: 1000 } });
const p = await browser.newPage({ viewport: { width: 1240, height: 1000 } });
const erros = [];
p.on('pageerror', (e) => erros.push(String(e).slice(0, 300)));
await p.goto('file:///' + PAGINA.replaceAll('\\', '/'));
await p.waitForFunction(() => window.coelhoDoTeste && window.lanternaDoTeste && document.getElementById('tela')?.width > 0, null, { timeout: 90000 });
await p.waitForTimeout(800);
const coelho = (o) => p.evaluate((o) => window.coelhoDoTeste(o), o);
const lanterna = () => p.evaluate(() => window.lanternaDoTeste());
async function foto(nome, caixa) {
  const png = await p.evaluate((caixa) => {
    const c = document.getElementById('tela'), amplia = 2, [x0, y0, x1, y1] = caixa.map(Math.round);
    const o = document.createElement('canvas'); o.width = (x1 - x0) * amplia; o.height = (y1 - y0) * amplia;
    const g = o.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, x0, y0, x1 - x0, y1 - y0, 0, 0, o.width, o.height);
    return o.toDataURL('image/png').split(',')[1];
  }, caixa);
  fs.writeFileSync(path.join(FOTOS, nome + '.png'), Buffer.from(png, 'base64'));
}
// o brilho médio do chão dentro do leque (pela imagem final do canvas)
const brilhoNaCaixa = (caixa) => p.evaluate((caixa) => {
  const c = document.getElementById('tela'), [x0, y0, x1, y1] = caixa.map(Math.round), d = c.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data;
  let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3;
}, caixa);

const DIRS = ['sudeste', 'sudoeste', 'nordeste', 'noroeste'];
await p.evaluate(() => window.receitaDoTeste?.(null));
// de dia: nada
await p.click('#dia'); await p.waitForTimeout(150);
await coelho({ dir: 'sudeste', casa: [4, 4] });
if (!(await lanterna()).naMao) ok('de dia, sem lanterna'); else falhou('de dia ele está com a lanterna');
// de noite
await p.click('#noite'); await p.waitForTimeout(300);
await coelho({ dir: 'sudeste', casa: [4, 4] });
const l0 = await lanterna();
if (l0.naMao) ok('de noite, a lanterna na mão'); else falhou('de noite, sem lanterna');

// a luz clareia: o mesmo lugar com e sem a lanterna, abajur apagado
await p.evaluate(() => window.abajurDoTeste(true));
const r1 = await coelho({ anim: 'parado-lanterna', dir: 'sudeste', iq: 0, casa: [3, 3] });
const f1 = (await lanterna()).foco;
if (f1) {
  const comLuz = await brilhoNaCaixa([f1.caixa[0], f1.caixa[1] + 70, f1.caixa[2], f1.caixa[3]]);
  await coelho({ anim: 'parado', dir: 'sudeste', iq: 0, casa: [3, 3] });
  const semLuz = await brilhoNaCaixa([f1.caixa[0], f1.caixa[1] + 70, f1.caixa[2], f1.caixa[3]]);
  if (comLuz > semLuz + 3) ok(`a lanterna clareia o chão na frente dele (${semLuz.toFixed(1)} → ${comLuz.toFixed(1)})`); else falhou(`a lanterna não clareia (${semLuz.toFixed(1)} → ${comLuz.toFixed(1)})`);
} else falhou('sem o leque da lanterna');

// a varrida muda o ângulo
{
  const r = await coelho({ anim: 'procurando-lanterna', dir: 'nordeste', iq: 0, casa: [4, 4] });
  const a0 = (await lanterna()).agora?.ang; await coelho({ anim: 'procurando-lanterna', dir: 'nordeste', iq: r.quadros - 1, casa: [4, 4] });
  const a1 = (await lanterna()).agora?.ang;
  if (a0 != null && a1 != null && Math.abs(a1 - a0) > 0.8) ok(`procurando, o facho varre (${a0.toFixed(2)} → ${a1.toFixed(2)} rad)`); else falhou(`o facho não varre (${a0} → ${a1})`);
}

// as fotos: as 4 diagonais, andando e procurando (início, meio e fim), com o abajur apagado e aceso
for (const apagado of [true, false]) {
  await p.evaluate((a) => window.abajurDoTeste(a), apagado);
  for (const dir of DIRS) {
    for (const [anim, qs] of [['andando-lanterna', [0, 4]], ['procurando-lanterna', [0, 'meio', 'fim']]]) {
      const n = (await coelho({ anim, dir, iq: 0, casa: [4, 4] })).quadros;
      for (const q of qs) {
        const iq = q === 'meio' ? Math.floor((n - 1) / 2) : q === 'fim' ? n - 1 : q;
        const r = await coelho({ anim, dir, iq, casa: [4, 4] });
        const f = (await lanterna()).foco;
        const cx = (r.caixa[0] + r.caixa[2]) / 2, cy = r.caixa[3];
        await foto(`${apagado ? 'apagado' : 'aceso'}-${dir}-${anim.replace('-lanterna', '')}-${iq}`, [cx - 230, cy - 230, cx + 230, cy + 150]);
        if (!f) falhou(`${dir} ${anim} ${iq}: sem o leque`);
      }
    }
  }
}
ok('fotos em ' + FOTOS);

// o coelho de receita: o mascote colorido tem a lanterna
await p.evaluate(() => window.receitaDoTeste({ corpo: 'mascote', pelo: '#ff9ccf', roupa: '#8a2be2', cabeca: 'bone', cabecaCor: '#2f6fe0', pescoco: null, pescocoCor: null }));
await p.waitForTimeout(600);
await coelho({ dir: 'sudoeste', casa: [4, 4] });
if ((await lanterna()).naMao) ok('o mascote de receita (rosa, boné) tem a lanterna'); else falhou('o mascote de receita perdeu a lanterna');
{ const r = await coelho({ anim: 'andando-lanterna', dir: 'sudoeste', iq: 2, casa: [4, 4] }); await foto('receita-rosa-bone-sudoeste', [r.caixa[0] - 40, r.caixa[1] - 20, r.caixa[2] + 40, r.caixa[3] + 20]); }
// os outros corpos: a orelha caída e a forte feminina de regata em 10/12/2026, os outros cinco em 11/12/2026. Corpo novo sem as
// poses não pega a lanterna (sem CAIR em montar.mjs): ao entrar um, ponha-o aqui só depois das poses.
const CORPOS = [
  ['orelha-caida', 'a orelha caída'],
  ['musculoso-f', 'a forte feminina de regata'],
  ['musculoso', 'o musculoso'],
  ['musculoso-f-curta', 'a forte feminina de short'],
  ['mascote-f', 'a mascote feminina'],
  ['mascote-f-moletom', 'a mascote feminina de moletom comprido'],
  ['orelha-caida-f-moletom', 'a orelha caída feminina'],
];
for (const [corpo, nome] of CORPOS) {
  await p.evaluate((c) => window.receitaDoTeste({ corpo: c, pelo: null, roupa: null, cabeca: null, cabecaCor: null, pescoco: null, pescocoCor: null }), corpo);
  await p.waitForTimeout(1500);
  await coelho({ dir: 'sudoeste', casa: [4, 4] });
  if ((await lanterna()).naMao) ok(nome + ' tem a lanterna'); else falhou(nome + ' não pegou a lanterna');
  for (const [anim, dir] of [['andando-lanterna', 'sudeste'], ['andando-lanterna', 'noroeste'], ['procurando-lanterna', 'sudeste'], ['procurando-lanterna', 'noroeste']]) {
    const r = await coelho({ anim, dir, iq: 2, casa: [4, 4] });
    await foto(corpo + '-' + anim + '-' + dir, [r.caixa[0] - 40, r.caixa[1] - 20, r.caixa[2] + 40, r.caixa[3] + 20]);
  }
}

if (erros.length) falhou('erros na página: ' + erros.join(' | ')); else ok('sem erros na página');
await browser.close();

// COM A ILUMINAÇÃO DINÂMICA (Gráficos, só com a placa de vídeo: o Chrome COM JANELA): a lanterna vira também uma lâmpada com
// relevo; o que está virado para ela muda, e com a opção desligada continua o leque de antes.
{
  const { browser: b2 } = await abrirNavegador({ comJanela: true, viewport: { width: 1240, height: 1000 } });
  const q = await b2.newPage({ viewport: { width: 1240, height: 1000 } });
  q.on('pageerror', (e) => erros.push(String(e).slice(0, 300)));
  await q.goto('file:///' + PAGINA.replaceAll('\\', '/'));
  await q.waitForFunction(() => window.coelhoDoTeste && window.lanternaDoTeste && document.getElementById('tela')?.width > 0, null, { timeout: 90000 });
  await q.waitForTimeout(800);
  await q.click('#noite'); await q.waitForTimeout(300);
  await q.evaluate(() => window.abajurDoTeste(true));
  const quadro = async (luz) => {
    await q.evaluate((luz) => { const g = JSON.parse(localStorage.getItem('syden:graficos') ?? '{}'); localStorage.setItem('syden:graficos', JSON.stringify({ ...g, luz })); window.dispatchEvent(new StorageEvent('storage', { key: 'syden:graficos' })); }, luz);
    await q.waitForTimeout(1200);
    const r = await q.evaluate(() => window.coelhoDoTeste({ anim: 'procurando-lanterna', dir: 'sudoeste', iq: 3, casa: [3, 5] }));
    await q.waitForTimeout(300);
    return { r, estado: await q.evaluate(() => window.luzDinamicaDoTeste()), dados: await q.evaluate(() => { const c = document.getElementById('tela'); return Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data); }) };
  };
  const des = await quadro(false), lig = await quadro(true);
  if (!lig.estado.placa) ok('(sem placa de vídeo de verdade nesta máquina: a parte da iluminação dinâmica não se aplica)');
  else {
    let n = 0; for (let i = 0; i < des.dados.length; i += 4) if (Math.abs(des.dados[i] - lig.dados[i]) + Math.abs(des.dados[i + 1] - lig.dados[i + 1]) + Math.abs(des.dados[i + 2] - lig.dados[i + 2]) > 6) n++;
    if (lig.estado.ativa && n > 200) ok(`iluminação dinâmica: a lanterna muda ${n} px (o relevo dos móveis)`); else falhou(`iluminação dinâmica: ativa=${lig.estado.ativa}, só ${n} px mudaram`);
    const cx = (lig.r.caixa[0] + lig.r.caixa[2]) / 2, cy = lig.r.caixa[3], caixa = [cx - 230, cy - 230, cx + 230, cy + 150];
    for (const [nome, l] of [['dinamica-desligada', false], ['dinamica-ligada', true]]) { await quadro(l); const pg = q; const png = await pg.evaluate((caixa) => { const c = document.getElementById('tela'), [x0, y0, x1, y1] = caixa.map(Math.round), o = document.createElement('canvas'); o.width = (x1 - x0) * 2; o.height = (y1 - y0) * 2; const g = o.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, x0, y0, x1 - x0, y1 - y0, 0, 0, o.width, o.height); return o.toDataURL('image/png').split(',')[1]; }, caixa); fs.writeFileSync(path.join(FOTOS, nome + '.png'), Buffer.from(png, 'base64')); }
  }
  await b2.close();
}
resumo();
