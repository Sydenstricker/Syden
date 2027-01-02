import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  anotarPedido,
  codecDaProximaTela,
  desmarcarSonda,
  esquecerSoVp8,
  jaPediu,
  guardarResultadoDaSonda,
  lembrarPlacaSemQuadros,
  placaPassouNaSonda,
  placaProvada,
  RESULTADO_VALE_MS,
  lembrarSoVp8,
  motivoDoVp8,
  pedidoAtendido,
  pedidoEParaMim,
  pedidoValido,
  PLACA_SEM_QUADROS_MS,
  SO_VP8_MS,
  SONDA_A_CADA_MS,
  sondaPendente,
  valeAPenaPedir,
} from '../src/trocaDoCodec.js';

// A TELA QUE NÃO ABRE EM QUEM ASSISTE (01/12/2026): quem assiste pede VP8, quem transmite troca e lembra.
describe('a troca do codec da tela', () => {
  it('o pedido só aceita VP8, e limpa o que vem de fora', () => {
    assert.deepEqual(pedidoValido({ pede: 'vp8', codec: 'H264 64001f', onde: 'Firefox 155' }), { pede: 'vp8', codec: 'H264 64001f', onde: 'Firefox 155', para: null });
    assert.equal(pedidoValido({ pede: 'av1' }), null);
    assert.equal(pedidoValido('vp8'), null);
    assert.equal(pedidoValido(null), null);
    assert.equal(pedidoValido({ pede: 'vp8', codec: '<script>'.repeat(10), onde: 7 })?.onde, '?');
    assert.ok((pedidoValido({ pede: 'vp8', codec: 'x'.repeat(100) })?.codec ?? '').length <= 24);
  });
  // Em 20/12/2026 o pedido para UMA tela trocou a de três pessoas: a cifra esconde o destinatário do servidor.
  it('o pedido só vale para quem transmite a tela que não abriu', () => {
    const pedido = pedidoValido({ pede: 'vp8', codec: null, onde: 'Chrome 159', para: '42' })!;
    assert.equal(pedidoEParaMim(pedido, '42'), true);
    assert.equal(pedidoEParaMim(pedido, '43'), false);
    assert.equal(pedidoEParaMim(pedidoValido({ pede: 'vp8' })!, '43'), true, 'a página antiga não diz a quem');
  });
  it('não há para onde ir quando a imagem já é VP8', () => {
    assert.equal(valeAPenaPedir('VP8'), false);
    assert.equal(valeAPenaPedir('H264 64001f'), true);
    assert.equal(valeAPenaPedir('VP9'), true);
    assert.equal(valeAPenaPedir(null), true);
  });
  it('depois de um pedido, o H.264 das próximas telas vira VP8 por algumas horas; VP9 continua', () => {
    esquecerSoVp8();
    assert.equal(codecDaProximaTela('h264', 1000), 'h264');
    lembrarSoVp8(1000);
    assert.equal(codecDaProximaTela('h264', 2000), 'vp8');
    assert.equal(codecDaProximaTela('vp9', 2000), 'vp9');
    assert.equal(codecDaProximaTela('h264', 1000 + SO_VP8_MS + 1), 'h264');
    esquecerSoVp8();
  });
  it('quem assiste anota o pedido, não repete, e sabe quando foi atendido', () => {
    anotarPedido('42', 'H264 64001f', 10_000);
    assert.equal(jaPediu('42', 15_000), true);
    assert.deepEqual(pedidoAtendido('42', 13_000), { segundos: 3, codec: 'H264 64001f' });
    assert.equal(pedidoAtendido('42', 14_000), null, 'atendido uma vez só');
    assert.equal(jaPediu('42', 15_000), false);
    anotarPedido('43', null, 0);
    assert.equal(pedidoAtendido('43', 10 * 60_000), null, 'pedido velho não conta');
  });
  // A PLACA QUE NÃO ENTREGA QUADRO (10/12/2026, o AMDh264Encoder do Mateus): a lembrança é do aparelho, por uma semana,
  // e vale para qualquer codec que não seja o VP8 (o VP9 pela placa também pode falhar assim).
  it('a placa que não entregou quadro deixa as próximas telas em VP8 por uma semana', () => {
    const guardado = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => guardado.get(k) ?? null,
      setItem: (k: string, v: string) => void guardado.set(k, v),
      removeItem: (k: string) => void guardado.delete(k),
    };
    esquecerSoVp8();
    assert.equal(codecDaProximaTela('h264', 1000), 'h264');
    assert.equal(motivoDoVp8('h264', 'placa', 1000), null);
    assert.match(motivoDoVp8('vp8', 'processador', 1000) ?? '', /não codifica/);
    assert.match(motivoDoVp8('vp8', 'nao-deu-para-perguntar', 1000) ?? '', /perguntar/);
    lembrarSoVp8(1000);
    assert.match(motivoDoVp8('h264', 'placa', 2000) ?? '', /não abriu/);
    esquecerSoVp8();
    lembrarPlacaSemQuadros(1000);
    assert.match(motivoDoVp8('h264', 'placa', 2000) ?? '', /não entregou/);
    assert.equal(codecDaProximaTela('h264', 2000), 'vp8');
    assert.equal(codecDaProximaTela('vp9', 2000), 'vp8');
    assert.equal(codecDaProximaTela('vp8', 2000), 'vp8');
    assert.equal(codecDaProximaTela('h264', 1000 + PLACA_SEM_QUADROS_MS + 1), 'h264');
    delete (globalThis as { localStorage?: unknown }).localStorage;
    assert.equal(codecDaProximaTela('h264', 2000), 'h264', 'sem localStorage, nada lembrado');
  });
  // O TESTE DA PLACA VALE MAIS QUE A RESPOSTA DO NAVEGADOR (01/01/2027, a RX 9070 XT do Mateus).
  it('a placa que passou na sonda vale, só para o que foi medido, e a falha mais nova ganha', () => {
    const caso = (qps: number | null, placa: boolean | null) => [{ nome: 'high 1080', qps: 30, placa: true }, { nome: 'high 1080×2', qps, placa }];
    assert.equal(placaPassouNaSonda(caso(60, true)), true, 'a RTX 3070');
    assert.equal(placaPassouNaSonda(caso(30, true)), false, 'só uma das duas versões andou');
    assert.equal(placaPassouNaSonda(caso(1, true)), false, 'a medida da aba escondida');
    assert.equal(placaPassouNaSonda([{ nome: 'high 1080×2', qps: 60, placa: true }]), false, 'faltou um dos casos');
    assert.equal(placaPassouNaSonda(caso(60, false)), false, 'pelo processador não vale');
    assert.equal(placaPassouNaSonda(caso(null, null)), false);
    const guardado = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => guardado.get(k) ?? null,
      setItem: (k: string, v: string) => void guardado.set(k, v),
    };
    assert.equal(placaProvada(1080, 30, 1000), false, 'sem teste, nada');
    guardarResultadoDaSonda(true, 1000);
    assert.equal(placaProvada(1080, 30, 2000), true);
    assert.equal(placaProvada(1080, 60, 2000), false);
    assert.equal(placaProvada(2160, 30, 2000), false);
    assert.equal(placaProvada(1080, 30, 1000 + RESULTADO_VALE_MS + 1), false);
    lembrarPlacaSemQuadros(3000);
    assert.equal(placaProvada(1080, 30, 4000), false, 'não entregou quadro depois: VP8');
    delete (globalThis as { localStorage?: unknown }).localStorage;
    assert.equal(placaProvada(1080, 30, 2000), false);
  });
  // A SONDA (11/12/2026): depois de qualquer troca, uma vez por semana por aparelho; sem localStorage, nunca (não repetiria a cada tela).
  it('a sonda roda uma vez por semana em cada aparelho', () => {
    const guardado = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => guardado.get(k) ?? null,
      setItem: (k: string, v: string) => void guardado.set(k, v),
      removeItem: (k: string) => void guardado.delete(k),
    };
    assert.equal(sondaPendente(1000), true);
    assert.equal(sondaPendente(1500), true, 'marca antiga, sem resultado guardado: mede de novo');
    guardarResultadoDaSonda(false, 1600);
    assert.equal(sondaPendente(2000), false, 'a segunda troca seguida não roda de novo');
    assert.equal(sondaPendente(1500 + SONDA_A_CADA_MS + 1), true);
    desmarcarSonda();
    assert.equal(sondaPendente(1500 + SONDA_A_CADA_MS + 2), true, 'a que não terminou pode rodar de novo');
    delete (globalThis as { localStorage?: unknown }).localStorage;
    assert.equal(sondaPendente(Date.now()), false);
  });
});
