import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { contarAreas, encher, PAGINAS_DE_COLORIR } from '../src/JogoColorir';

const LADO = 256;
// uma folha branca com um quadrado de traço de 1 px (x e y de 10 a 50) e um traço na DIAGONAL atravessando o resto
function folha() {
  const traco = new Uint8Array(LADO * LADO), d = new Uint8ClampedArray(LADO * LADO * 4).fill(255);
  for (let i = 10; i <= 50; i++) for (const [x, y] of [[i, 10], [i, 50], [10, i], [50, i]]) traco[y * LADO + x] = 1;
  for (let i = 100; i < LADO; i++) traco[i * LADO + (LADO - 1 - (i - 100))] = 1; // diagonal até a borda
  for (const k of traco.keys()) if (traco[k]) d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = 0;
  return { traco, d };
}

test('o balde enche só a área tocada, sem passar pelo traço (nem pela diagonal de 1 px)', () => {
  const { traco, d } = folha();
  assert.equal(encher(traco, d, 30, 30, [200, 0, 0]), true);
  assert.deepEqual([...d.slice((30 * LADO + 30) * 4, (30 * LADO + 30) * 4 + 3)], [200, 0, 0]);
  assert.deepEqual([...d.slice((60 * LADO + 60) * 4, (60 * LADO + 60) * 4 + 3)], [255, 255, 255], 'fora do quadrado continua branco');
  assert.deepEqual([...d.slice((10 * LADO + 30) * 4, (10 * LADO + 30) * 4 + 3)], [0, 0, 0], 'o traço continua preto');
  // a diagonal separa o canto de baixo à direita
  assert.equal(encher(traco, d, 5, 5, [0, 0, 200]), true);
  assert.deepEqual([...d.slice((250 * LADO + 250) * 4, (250 * LADO + 250) * 4 + 3)], [255, 255, 255], 'a tinta não vazou pela diagonal');
  assert.equal(encher(traco, d, 30, 30, [200, 0, 0]), false, 'a mesma cor de novo não muda nada');
  assert.equal(encher(traco, d, 10, 10, [0, 200, 0]), false, 'no traço não pinta');
});

test('as áreas pintadas são contadas', () => {
  const { traco, d } = folha();
  const antes = contarAreas(traco, d);
  assert.equal(antes.pintadas, 0);
  assert.ok(antes.total >= 3, `áreas: ${antes.total}`);
  encher(traco, d, 30, 30, [1, 2, 3]);
  assert.equal(contarAreas(traco, d).pintadas, 1);
});

test('toda página tem o desenho dela em web/public/colorir', () => {
  for (const p of PAGINAS_DE_COLORIR) assert.ok(fs.existsSync(path.join(import.meta.dirname, '..', 'public', 'colorir', p.id + '.png')), p.id);
});
