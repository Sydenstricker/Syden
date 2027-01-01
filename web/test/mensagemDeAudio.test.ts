import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alturasDaOnda, BARRAS, ondaDe, relogioDoAudio } from '../src/mensagemDeAudio.js';
import { destinoDoEndereco } from '../src/push.js';

test('a onda: 48 letras que o servidor aceita, com o pico no lugar', () => {
  const fala = Array.from({ length: 200 }, (_, i) => (i === 100 ? 0.5 : 0.01));
  const onda = ondaDe(fala);
  assert.match(onda, /^[0-9a-z]{48}$/);
  assert.equal(onda.indexOf('z'), 24);
  assert.equal(alturasDaOnda(onda)[24], 1);
  assert.equal(ondaDe([0.3]).length, BARRAS);
  assert.equal(ondaDe([]), '0'.repeat(BARRAS));
  assert.ok(alturasDaOnda(ondaDe(Array(50).fill(0.0001))).every((h) => h < 0.1), 'o silêncio não vira fala');
});

test('o tempo do áudio', () => {
  assert.deepEqual([0, 900, 61_000, 300_000].map(relogioDoAudio), ['0:00', '0:01', '1:01', '5:00']);
});

test('o destino do aviso: canal, conversa privada, só a comunidade, e o que não é nosso', () => {
  assert.deepEqual(destinoDoEndereco('#abrir=12:34'), { communityId: 12, channelId: 34 });
  assert.deepEqual(destinoDoEndereco('#abrir=dm:34'), { communityId: null, channelId: 34 });
  assert.deepEqual(destinoDoEndereco('#abrir=12:0'), { communityId: 12, channelId: null });
  for (const h of ['', '#abrir=dm:0', '#abrir=x:1', '#abrir=1', '#colorir=abc', '#abrir=1:2:3']) assert.equal(destinoDoEndereco(h), null, h);
});
