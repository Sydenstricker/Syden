import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atualizarRoubos, LEGUMES, memoriaNova } from '../src/caca/cena';
import { ehAmigo, ehPraga, ONDAS, type Praga, sortearOnda, todasAsPragasDaOnda } from '../src/caca/voo';

// A HORTA É O PLACAR (01/01/2027, a Caça revisada): a praga que foge leva um legume; só desenho, sem tocar no voo.
const corvo = (t: number): Praga => ({ tipo: 'corvo', t, x0: -20, y0: 60, vx: 100, vy: 0, amp: 0, freq: 1, vida: 3000 });
const nova = (pragas: Praga[]) => ({ pragas, abatidas: new Set<number>(), roubos: new Map<number, number>(), memoria: memoriaNova() });

test('a praga só rouba no último quarto do voo, e o legume só some quando ela foge', () => {
  const e = nova([corvo(0)]);
  assert.deepEqual(atualizarRoubos(e, 2000), []);
  assert.deepEqual(atualizarRoubos(e, 2300), [0]);
  assert.deepEqual(atualizarRoubos(e, 2400), [], 'o mesmo roubo não se conta duas vezes');
  assert.equal(e.memoria.levados.size, 0);
  atualizarRoubos(e, 3001);
  assert.equal(e.memoria.levados.size, 1);
});

test('abatida com o legume, ela não leva nada', () => {
  const e = nova([corvo(0)]);
  atualizarRoubos(e, 2300);
  e.abatidas.add(0);
  e.roubos.delete(0); // o acerto devolve o legume (JogoCaca.tsx)
  atualizarRoubos(e, 3100);
  assert.equal(e.memoria.levados.size, 0);
});

test('duas pragas nunca levam o mesmo legume, a joaninha não leva nenhum, e a horta vazia não quebra', () => {
  const joaninha: Praga = { ...corvo(0), tipo: 'joaninha' };
  const muitas = nova([joaninha, ...Array.from({ length: LEGUMES.length + 8 }, () => corvo(0))]);
  atualizarRoubos(muitas, 2500);
  assert.equal(muitas.roubos.has(0), false);
  assert.equal(new Set(muitas.roubos.values()).size, LEGUMES.length);
  atualizarRoubos(muitas, 3100);
  assert.equal(muitas.memoria.levados.size, LEGUMES.length);
});

test('a onda sorteada de verdade: fugindo todas, cada praga leva um legume enquanto houver', () => {
  for (let n = 1; n <= ONDAS; n++) {
    const e = nova(sortearOnda(n));
    const fim = Math.max(...e.pragas.map((p) => p.t + p.vida)) + 100;
    for (let ms = 0; ms <= fim; ms += 16) atualizarRoubos(e, ms);
    assert.equal(e.memoria.levados.size, todasAsPragasDaOnda(n));
    assert.equal(e.pragas.filter(ehPraga).length + e.pragas.filter(ehAmigo).length, e.pragas.length);
  }
});

test('os legumes cabem na terra, longe do coelho (à esquerda) e do botão de tela cheia (à direita)', () => {
  for (const l of LEGUMES) assert.ok(l.x - 13 > 72 && l.x + 13 < 604 && l.y > 285 && l.y < 352, JSON.stringify(l));
});
