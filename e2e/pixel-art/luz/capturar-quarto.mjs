// A CENA DO QUARTO PARA O PILOTO DA LUZ (01/12/2026): monta o quarto de fábrica pela página de teste (montar.mjs), sem o gato e
// com o relógio parado, e guarda em saida/quarto/: o quarto de DIA (as cores de cada coisa), a NOITE de hoje (o que o app mostra,
// com o abajur aceso), a noite com o abajur APAGADO (o quarto escuro, onde a luz que anda vai aparecer) e os pixels de cada peça
// (para gerar os mapas peça por peça). Depois: node e2e/pixel-art/luz/video-quarto.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { abrirNavegador } from '../../ajuda.mjs';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
const AQUI = path.dirname(fileURLToPath(import.meta.url));
// o montar.mjs lê o próprio caminho com o drive em maiúscula; com "u:" ele dobra o drive
const MONTAR = path.join(AQUI, '..', 'quarto', 'novo', 'quarto', 'montar.mjs').replace(/^([a-z]):/, (_, d) => d.toUpperCase() + ':');
const SAIDA = path.join(AQUI, 'saida', 'quarto');
const PAGINA = path.join(os.tmpdir(), 'syden-luz-quarto', 'quarto.html');
fs.mkdirSync(SAIDA, { recursive: true });
fs.mkdirSync(path.dirname(PAGINA), { recursive: true });

execFileSync(process.execPath, [MONTAR], { env: { ...process.env, SAIDA_DA_PAGINA: PAGINA }, stdio: 'inherit' });
const { browser } = await abrirNavegador({ viewport: { width: 1240, height: 1000 } });
try {
  const p = await browser.newPage({ viewport: { width: 1240, height: 1000 } });
  await p.goto('file:///' + PAGINA.replaceAll('\\', '/'));
  await p.waitForFunction(() => window.catalogoDoTeste && window.vestirDoTeste && document.getElementById('tela')?.width > 0, null, { timeout: 90000 });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { window.congelarDoTeste = true; window.movimentoDoTeste?.(false); });
  const base = await p.evaluate(() => JSON.parse(JSON.stringify(window.retratoDoTeste())));
  base.cores = { ...base.cores, pet: 'nenhum' };

  const foto = async (nome) => {
    const { w, h, dados } = await p.evaluate(() => {
      const c = document.getElementById('tela');
      return { w: c.width, h: c.height, dados: Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data) };
    });
    const png = new PNG({ width: w, height: h });
    png.data = Buffer.from(dados);
    fs.writeFileSync(path.join(SAIDA, nome), PNG.sync.write(png));
    return { w, h };
  };
  const vestir = async (a, modo) => {
    await p.evaluate((x) => window.vestirDoTeste(x), a);
    await p.click('#' + modo);
    await p.waitForTimeout(500);
  };
  await vestir(base, 'dia');
  const { w, h } = await foto('dia.png');
  await vestir(base, 'noite');
  await foto('noite-hoje.png');
  await vestir({ ...base, abajurApagado: true }, 'noite');
  await foto('noite-escura.png');
  await vestir(base, 'dia');
  const pecas = await p.evaluate(() => window.pixelsDasPecasDoTeste());
  fs.writeFileSync(path.join(SAIDA, 'pecas.json'), JSON.stringify({ w, h, pecas }));
  console.log(`quarto ${w}×${h}, ${Object.keys(pecas).length} peças → ${SAIDA}`);
} finally {
  await browser.close();
}
