// O VÍDEO DO PILOTO DA LUZ (01/12/2026, pedido dele: "não consigo avaliar em foto, preciso de vídeo da cena"). Três quadros
// lado a lado, com uma luz andando em volta:
//   1. HOJE: a cena como o Syden a mostra (o quarto de noite com o abajur; a masmorra sem luz nenhuma);
//   2. LUZ SEM MAPAS: a luz que anda, com toda superfície "de frente" (a luz que dá para fazer sem mapa nenhum);
//   3. LUZ COM MAPAS: a mesma luz lendo os mapas de normais e de luz do Pixel Art Lighter (vendor/), peça por peça.
//
//   node e2e/pixel-art/luz/capturar-quarto.mjs      (uma vez: a cena do quarto)
//   node e2e/pixel-art/luz/piloto-masmorra.mjs      (uma vez: a cena da masmorra)
//   node e2e/pixel-art/luz/video.mjs quarto|masmorra → saida/video-<cena>.mp4 (precisa do ffmpeg no PATH)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
const { createImageProcessor } = require('./vendor/pixel-art-lighter.cjs');
const AQUI = dirname(fileURLToPath(import.meta.url));
const SAIDA = join(AQUI, 'saida');
const p = createImageProcessor();
const CENA = process.argv[2] ?? 'quarto';

const ler = (arq) => {
  const png = PNG.sync.read(readFileSync(arq));
  return { w: png.width, h: png.height, data: new Uint8ClampedArray(png.data) };
};
const lin = new Float32Array(256).map((_, v) => p.linear(v));

// ---------- a cena: a base escura (onde a luz soma), a cor das coisas, os mapas, e o "hoje" ----------
let hoje, escura, albedo, normal, mascara, LUZ, caminho, ESCALA;
const { w: W, h: H } = (() => {
  if (CENA === 'quarto') {
    const Q = join(SAIDA, 'quarto');
    hoje = ler(join(Q, 'noite-hoje.png'));
    escura = ler(join(Q, 'noite-escura.png'));
    const dia = ler(join(Q, 'dia.png'));
    const { w, h, pecas } = JSON.parse(readFileSync(join(Q, 'pecas.json'), 'utf8'));
    // A COR DAS COISAS sai da própria noite escura, desfeito o escurecimento da noite canal por canal (a razão mediana
    // dia/noite nas peças): de dia o coelho está noutro lugar e o sol está pintado no chão, e isso viraria fantasma na luz.
    const razao = [0, 1, 2].map((c) => {
      const r = [];
      for (const ks of Object.values(pecas)) for (const k of ks) if (escura.data[k * 4 + c] > 12 && dia.data[k * 4 + c] > 12) r.push(lin[dia.data[k * 4 + c]] / lin[escura.data[k * 4 + c]]);
      r.sort((a, b) => a - b);
      return r[r.length >> 1];
    });
    albedo = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) albedo[i * 3 + c] = Math.min(1, lin[escura.data[i * 4 + c]] * razao[c]);
    // OS MAPAS, PEÇA POR PEÇA (a cena inteira de uma vez juntaria as cores de móveis vizinhos); o resto (paredes, chão, o
    // coelho) fica plano e com a luz cheia
    normal = new Float32Array(w * h * 3);
    mascara = new Float32Array(w * h).fill(1);
    for (let i = 0; i < w * h; i++) normal[i * 3 + 2] = 1;
    for (const [nome, ks] of Object.entries(pecas)) {
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (const k of ks) { const x = k % w, y = (k / w) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      const pw = x1 - x0 + 1, ph = y1 - y0 + 1;
      const img = { w: pw, h: ph, data: new Uint8ClampedArray(pw * ph * 4) };
      // a peça com a cor de NOITE (desfeita), e não a foto de dia: de dia o coelho está em pé no tapete e viraria relevo no pufe
      for (const k of ks) { const x = (k % w) - x0, y = ((k / w) | 0) - y0; for (let c = 0; c < 3; c++) img.data[(y * pw + x) * 4 + c] = p.srgb(albedo[k * 3 + c]); img.data[(y * pw + x) * 4 + 3] = 255; }
      const opc = (kind) => ({ kind, preset: 'object', strength: 100, normalStrength: 100, edgeWidth: 3, facets: 35, floor: 20, ceiling: 255, cavity: 35, ...p.presetDefaults.object, hints: null, merge: true, bg: [0, 0, 0], hide: false });
      const n = p.generateTexture(img, opc('normal')), m = p.generateTexture(img, opc('mask'));
      for (const k of ks) {
        const j = (((k / w) | 0) - y0) * pw + ((k % w) - x0);
        let v = [0, 1, 2].map((c) => (n.data[j * 4 + c] / 255) * 2 - 1);
        const len = Math.hypot(...v) || 1;
        for (let c = 0; c < 3; c++) normal[k * 3 + c] = v[c] / len;
        mascara[k] = m.data[j * 4] / 255;
      }
      void nome;
    }
    // a vela: quente, uns 40 px acima do chão, dando a volta no tapete
    LUZ = { cor: [1, 0.72, 0.42], altura: 36, alcance: 62, forca: 1.6 };
    caminho = (t) => [256 + 120 * Math.cos(t), 330 + 62 * Math.sin(t)];
    ESCALA = 2;
    return { w, h };
  }
  // a masmorra: a cena montada pelo piloto-masmorra.mjs (com a correção das peças que se repetem)
  const cor = ler(join(SAIDA, 'cena-albedo.png'));
  const n = ler(join(SAIDA, 'cena-normais.png'));
  const m = ler(join(SAIDA, 'cena-mascara.png'));
  const { w, h } = cor;
  hoje = cor;
  albedo = new Float32Array(w * h * 3);
  normal = new Float32Array(w * h * 3);
  mascara = new Float32Array(w * h);
  escura = { w, h, data: new Uint8ClampedArray(w * h * 4) };
  const AMBIENTE = 0.25;
  for (let i = 0; i < w * h; i++) {
    const v = [0, 1, 2].map((c) => (n.data[i * 4 + c] / 255) * 2 - 1);
    const len = Math.hypot(...v) || 1;
    for (let c = 0; c < 3; c++) {
      albedo[i * 3 + c] = lin[cor.data[i * 4 + c]];
      normal[i * 3 + c] = v[c] / len;
      escura.data[i * 4 + c] = p.srgb(albedo[i * 3 + c] * AMBIENTE);
    }
    escura.data[i * 4 + 3] = 255;
    mascara[i] = m.data[i * 4] / 255;
  }
  LUZ = { cor: [1, 0.78, 0.54], altura: 40, alcance: 90, forca: 3 };
  caminho = (t) => [112 + 85 * Math.cos(t), 98 + 45 * Math.sin(t)];
  ESCALA = 3;
  return { w, h };
})();

// ---------- a luz (a conta da prévia da ferramenta, somada à base escura) ----------
const plano = (() => {
  const n = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) n[i * 3 + 2] = 1;
  return n;
})();
const cheia = new Float32Array(W * H).fill(1);
function iluminar(out, ox, lx, ly, N, M, stride) {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const dx = lx - x, dy = y - ly, z = LUZ.altura;
      const d = Math.max(1e-6, Math.hypot(dx, dy, z));
      const difusa = Math.max(0, (N[i * 3] * dx + N[i * 3 + 1] * dy + N[i * 3 + 2] * z) / d);
      const atenua = 1 / (1 + (d / LUZ.alcance) ** 2);
      const direta = LUZ.forca * difusa * atenua * M[i];
      for (let c = 0; c < 3; c++) out[(y * stride + ox + x) * 3 + c] = p.srgb(lin[escura.data[i * 4 + c]] + albedo[i * 3 + c] * direta * LUZ.cor[c]);
    }
  // a chama: um ponto claro de 3 × 3 onde a luz está
  for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) {
    const X = Math.round(lx) + xx, Y = Math.round(ly) + yy;
    if (X >= 0 && Y >= 0 && X < W && Y < H) out.set([255, 236, 170], (Y * stride + ox + X) * 3);
  }
}

// ---------- os quadros: 8 s a 30 por segundo, a luz dá uma volta ----------
const G = 4;
const LARG = W * 3 + G * 2;
const QUADROS = 240;
const quadro = new Uint8ClampedArray(LARG * H * 3);
for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) quadro[((i / W | 0) * LARG + (i % W)) * 3 + c] = hoje.data[i * 4 + c];
const pasta = join(os.tmpdir(), `syden-luz-${CENA}`);
rmSync(pasta, { recursive: true, force: true });
mkdirSync(pasta, { recursive: true });
const t0 = performance.now();
for (let f = 0; f < QUADROS; f++) {
  const [lx, ly] = caminho((f / QUADROS) * Math.PI * 2);
  iluminar(quadro, W + G, lx, ly, plano, cheia, LARG);
  iluminar(quadro, (W + G) * 2, lx, ly, normal, mascara, LARG);
  writeFileSync(join(pasta, `q${String(f).padStart(4, '0')}.rgb`), quadro);
}
const msPorQuadro = (performance.now() - t0) / QUADROS / 2;
mkdirSync(SAIDA, { recursive: true });
const destino = join(SAIDA, `video-${CENA}.mp4`);
// os quadros crus viram um fluxo só para o ffmpeg; ampliados em inteiro (pixel art), sem borrar
const fluxo = join(pasta, 'tudo.rgb');
writeFileSync(fluxo, Buffer.concat(Array.from({ length: QUADROS }, (_, f) => readFileSync(join(pasta, `q${String(f).padStart(4, '0')}.rgb`)))));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${LARG}x${H}`, '-r', '30', '-i', fluxo,
  '-vf', `scale=${LARG * ESCALA}:${H * ESCALA}:flags=neighbor,pad=ceil(iw/2)*2:ceil(ih/2)*2`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', destino]);
rmSync(pasta, { recursive: true, force: true });
console.log(`${destino} (${W}×${H} por quadro; a luz no processador, em JavaScript: ${msPorQuadro.toFixed(1)} ms por quadro)`);
