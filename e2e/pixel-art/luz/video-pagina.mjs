// O VÍDEO DA ILUMINAÇÃO DINÂMICA NA PÁGINA DE VERDADE (01/12/2026, pedido dele: "não consigo avaliar em foto, preciso de vídeo").
// A página do quarto de noite (a mesma do app), com o abajur passeando pelo quarto: à esquerda a opção DESLIGADA (a luz de
// sempre, que acompanha o abajur pelo código), à direita LIGADA (a mesma luz lendo o relevo de cada móvel, na placa de vídeo).
//
//   node e2e/pixel-art/luz/video-pagina.mjs   → e2e/pixel-art/luz/saida/video-pagina-quarto.mp4 (precisa do ffmpeg)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { abrirNavegador } from '../../ajuda.mjs';

const { PNG } = createRequire(import.meta.url)('pngjs');
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const MONTAR = path.join(AQUI, '..', 'quarto', 'novo', 'quarto', 'montar.mjs').replace(/^([a-z]):/, (_, d) => d.toUpperCase() + ':');
const PAGINA = path.join(os.tmpdir(), 'syden-luz-video', 'quarto.html');
const SAIDA = path.join(AQUI, 'saida');
fs.mkdirSync(path.dirname(PAGINA), { recursive: true });
fs.mkdirSync(SAIDA, { recursive: true });
execFileSync(process.execPath, [MONTAR], { env: { ...process.env, SAIDA_DA_PAGINA: PAGINA }, stdio: 'ignore' });

// o caminho do abajur (casas do quarto, u e v de 0 a 8): sai do lugar de fábrica, dá a volta pelo meio e volta
const PONTOS = [[0.5, 5.5], [0.5, 3.5], [1.5, 2.5], [3.0, 2.5], [3.5, 3.5], [3.0, 5.0], [2.0, 6.0], [0.5, 5.5]];
const QUADROS = 96;
const posicao = (f) => {
  const t = (f / QUADROS) * (PONTOS.length - 1), i = Math.min(PONTOS.length - 2, Math.floor(t)), a = t - i;
  return [PONTOS[i][0] + (PONTOS[i + 1][0] - PONTOS[i][0]) * a, PONTOS[i][1] + (PONTOS[i + 1][1] - PONTOS[i][1]) * a];
};

const { browser } = await abrirNavegador({ comJanela: true, viewport: { width: 1240, height: 1000 } });
const pasta = path.join(os.tmpdir(), 'syden-luz-video', 'quadros');
fs.rmSync(pasta, { recursive: true, force: true });
fs.mkdirSync(pasta, { recursive: true });
try {
  const p = await browser.newPage({ viewport: { width: 1240, height: 1000 } });
  await p.goto('file:///' + PAGINA.replaceAll('\\', '/'));
  await p.waitForFunction(() => window.vestirDoTeste && document.getElementById('tela')?.width > 0, null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { window.congelarDoTeste = true; window.movimentoDoTeste?.(false); });
  const base = await p.evaluate(() => JSON.parse(JSON.stringify(window.retratoDoTeste())));
  base.cores = { ...base.cores, pet: 'nenhum' };
  await p.evaluate((a) => window.vestirDoTeste(a), base);
  await p.click('#noite');
  const estado = await p.evaluate(() => window.luzDinamicaDoTeste());
  if (!estado.placa) throw new Error('sem placa de vídeo de verdade: ' + JSON.stringify(estado));

  /** Liga ou desliga a opção pelo mesmo lugar que o app usa. */
  const opcao = (luz) =>
    p.evaluate((luz) => {
      const g = JSON.parse(localStorage.getItem('syden:graficos') ?? '{}');
      localStorage.setItem('syden:graficos', JSON.stringify({ ...g, luz }));
      window.dispatchEvent(new StorageEvent('storage', { key: 'syden:graficos' }));
    }, luz);
  /** Um quadro com o abajur em (u, v): o canvas em PNG (bem mais rápido de trazer que a lista de números). */
  const quadro = async (u, v) => {
    const url = await p.evaluate(({ base, u, v }) => {
      window.vestirDoTeste({ ...base, moveis: { ...base.moveis, abajur: { ...base.moveis.abajur, c: [u, v] } } });
      return document.getElementById('tela').toDataURL('image/png');
    }, { base, u, v });
    const png = PNG.sync.read(Buffer.from(url.split(',')[1], 'base64'));
    return { w: png.width, h: png.height, rgba: png.data };
  };
  // duas passadas (desligada, depois ligada): trocar a opção remonta a cena inteira
  const passada = async (luz) => {
    await opcao(luz);
    await p.waitForTimeout(800);
    const r = [];
    for (let f = 0; f < QUADROS; f++) r.push(await quadro(...posicao(f)));
    return r;
  };
  const desligada = await passada(false), ligada = await passada(true);
  const W = desligada[0].w, H = desligada[0].h;
  const G = 8;
  for (let f = 0; f < QUADROS; f++) {
    const L = W * 2 + G, buf = Buffer.alloc(L * H * 3, 16);
    for (const [img, ox] of [[desligada[f], 0], [ligada[f], W + G]])
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, j = (y * L + ox + x) * 3; buf[j] = img.rgba[i]; buf[j + 1] = img.rgba[i + 1]; buf[j + 2] = img.rgba[i + 2]; }
    fs.writeFileSync(path.join(pasta, `q${String(f).padStart(4, '0')}.rgb`), buf);
  }
  const L = W * 2 + G;
  const fluxo = path.join(pasta, 'tudo.rgb');
  fs.writeFileSync(fluxo, Buffer.concat(Array.from({ length: QUADROS }, (_, f) => fs.readFileSync(path.join(pasta, `q${String(f).padStart(4, '0')}.rgb`)))));
  const destino = path.join(SAIDA, 'video-pagina-quarto.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${L}x${H}`, '-r', '12', '-i', fluxo,
    '-vf', `scale=${L * 2}:${H * 2}:flags=neighbor`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', destino]);
  console.log(destino);
} finally {
  await browser.close();
  fs.rmSync(pasta, { recursive: true, force: true });
}
