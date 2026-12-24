import assert from 'node:assert/strict';
import { it } from 'node:test';
import { abaAVista, CASOS_DA_SONDA, sondarCodificador, type CasoDaSonda } from '../src/sondaDoCodificador.js';

// A SONDA SÓ MEDE COM A ABA À VISTA (24/12/2026): escondida, o relógio da página cai a um passo por segundo, e dois
// computadores com AMD apareceram no diário com "1 q/s" em tudo.
it('a sonda joga fora a medida quando a aba é escondida no meio, e espera ela voltar', async () => {
  const g = globalThis as Record<string, unknown>;
  const ouvintes = new Set<() => void>();
  const doc = {
    hidden: false,
    addEventListener: (_: string, f: () => void) => void ouvintes.add(f),
    removeEventListener: (_: string, f: () => void) => void ouvintes.delete(f),
  };
  const mudar = (hidden: boolean) => {
    doc.hidden = hidden;
    for (const f of [...ouvintes]) f();
  };
  g.document = doc;
  g.RTCPeerConnection = class {};
  g.RTCRtpSender = { getCapabilities: () => ({ codecs: [] }) };
  try {
    let medidos = 0;
    const medir = async (c: CasoDaSonda) => (medidos++, { nome: c.nome, qps: 30, placa: true, codificador: null });
    assert.equal((await sondarCodificador(CASOS_DA_SONDA, medir))?.length, CASOS_DA_SONDA.length);
    medidos = 0;
    const escondendo = async (c: CasoDaSonda) => {
      if (medidos === 1) { mudar(true); mudar(false); }
      return medir(c);
    };
    assert.equal(await sondarCodificador(CASOS_DA_SONDA, escondendo), null, 'escondida e de volta também estraga a medida');
    assert.equal(medidos, 2, 'para logo, sem medir o resto');
    mudar(true);
    assert.equal(await sondarCodificador(CASOS_DA_SONDA, medir), null);
    let voltou = false;
    const espera = abaAVista().then(() => (voltou = true));
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(voltou, false);
    mudar(false);
    await espera;
    assert.equal(ouvintes.size, 0);
  } finally {
    delete g.document;
    delete g.RTCPeerConnection;
    delete g.RTCRtpSender;
  }
});
