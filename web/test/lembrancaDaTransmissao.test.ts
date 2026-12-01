import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LEMBRANCA_VALE_MS, lembrancaValida } from '../src/streamStats.js';

// A reconexão não recomeça do máximo (o caso do saibot, 30/11/2026): o que a transmissão aprendeu vale para a seguinte
// por 10 minutos, no mesmo modo.
describe('a lembrança da transmissão', () => {
  const agora = 1_000_000_000;
  const l = (extra = {}) => ({ quando: agora - 60_000, modo: 'smooth', em30: true, degrau: 1, ...extra });

  it('vale logo depois da queda, no mesmo modo', () => {
    assert.deepEqual(lembrancaValida(l(), agora, 'smooth'), l());
  });
  it('não vale noutro modo', () => {
    assert.equal(lembrancaValida(l(), agora, 'standard'), null);
  });
  it('não vale depois de 10 minutos', () => {
    assert.equal(lembrancaValida(l({ quando: agora - LEMBRANCA_VALE_MS - 1 }), agora, 'smooth'), null);
  });
  it('sem nada aprendido (no máximo e sem cair para 30), não há o que herdar', () => {
    assert.equal(lembrancaValida(l({ em30: false, degrau: 0 }), agora, 'smooth'), null);
  });
  it('o degrau fica dentro dos que existem', () => {
    assert.equal(lembrancaValida(l({ degrau: 99 }), agora, 'smooth')?.degrau, 3);
  });
  it('sem lembrança, nada', () => {
    assert.equal(lembrancaValida(null, agora, 'smooth'), null);
  });
});
