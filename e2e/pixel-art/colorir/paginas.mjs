// O COLORIR DA TOCA, o piloto (07/12/2026, pedido dele: "um minigame como Bobbie Goods, um jogo bem relaxante de pintura").
// Só a IDEIA do gênero (páginas fofas de traço grosso e áreas grandes): nada da arte, dos personagens ou do nome de ninguém.
// As páginas são NOSSAS, feitas no PixelLab: o traço preto e o miolo branco, sem sombra nem cor, para o balde encher.
//   node e2e/pixel-art/colorir/paginas.mjs [id...]   → colorir/paginas/<id>-<n>.png (as opções de cada página)
import fs from 'node:fs';
import path from 'node:path';
import { chamar } from '../quarto/hibrido/pintura.mjs';

const AQUI = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1');
const ESTILO = 'a cute cozy coloring book page, pixel art line art, THICK clean solid black outlines, every area completely WHITE and empty to be colored in, NO color, NO gray, NO shading, NO hatching, NO texture, large simple rounded shapes, kawaii, plain white background, the whole scene fits inside the image';
export const PAGINAS = {
  cacau: 'a small chubby bunny with long upright ears wearing a hoodie, sitting on a big round cushion, holding a mug of hot cocoa with marshmallows, a little potted plant and a stack of books beside it',
  horta: 'a tiny round burrow house with a round door built into a grassy hill, a small garden of carrots with big leaves in front, a watering can, a few flowers and a fluffy cloud',
  cafe: 'a cozy cafe table with a big teacup, a slice of strawberry cake on a plate, a croissant, a small sleeping cat curled up next to the cup and a little vase with a tulip',
};
const pasta = path.join(AQUI, 'paginas');
fs.mkdirSync(pasta, { recursive: true });
for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(PAGINAS)) {
  const imagens = await chamar('/generate-image-v2', { description: PAGINAS[id] + ', ' + ESTILO, image_size: { width: 256, height: 256 }, no_background: false });
  imagens.forEach((b, i) => fs.writeFileSync(path.join(pasta, `${id}-${i + 1}.png`), Buffer.from(b, 'base64')));
  console.log(id, imagens.length, 'opções');
}
