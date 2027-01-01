// Junta as fotos de e2e/auditoria-de-todos.mjs numa folha por jogo: em cima o computador (6), embaixo o celular (4).
//   node e2e/folhas-da-auditoria.mjs          precisa do ffmpeg no PATH
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BASE = path.join('e2e', 'fotos', 'auditoria-de-todos');
const SAIDA = path.join(BASE, 'folhas');
fs.mkdirSync(SAIDA, { recursive: true });
const fotosDe = (tela) => {
  const mapa = new Map();
  for (const f of fs.existsSync(path.join(BASE, tela)) ? fs.readdirSync(path.join(BASE, tela)).sort() : []) {
    const m = f.match(/^(.*)-\d\d-[a-z]+\.png$/);
    if (m) mapa.set(m[1], [...(mapa.get(m[1]) ?? []), path.join(BASE, tela, f)]);
  }
  return mapa;
};
const pc = fotosDe('computador');
const cel = fotosDe('celular');
const caixa = (i, w, h) => `[${i}]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=0x303540,setsar=1[v${i}]`;
for (const jogo of new Set([...pc.keys(), ...cel.keys()])) {
  const a = (pc.get(jogo) ?? []).slice(0, 6);
  const b = (cel.get(jogo) ?? []).slice(0, 4);
  const entradas = [...a, ...b];
  if (entradas.length < 2) continue;
  const W = 640;
  const H = 560;
  const w = 320;
  const h = 692;
  const linhas = Math.ceil(a.length / 3);
  const lugar = [...a.map((_, i) => `${(i % 3) * W}_${Math.floor(i / 3) * H}`), ...b.map((_, i) => `${i * (w + 20)}_${linhas * H}`)];
  const f = [...a.map((_, i) => caixa(i, W, H)), ...b.map((_, i) => caixa(a.length + i, w, h))].join(';');
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...entradas.flatMap((x) => ['-i', x]), '-filter_complex', `${f};${entradas.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${entradas.length}:layout=${lugar.join('|')}:fill=0x101318`, path.join(SAIDA, `${jogo}.png`)]);
}
console.log(fs.readdirSync(SAIDA).length, 'folhas em', SAIDA);
