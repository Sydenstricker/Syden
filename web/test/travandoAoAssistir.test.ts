import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { balancoMereceLinha, balancoVazio, entreLeituras, resumoDoBalanco, somarAoBalanco, zoomDaPagina, pontoDoTravamento, resumoDeQuemAssiste, travandoNasUltimas, type ContadoresDeQuemAssiste, type MedidaDeQuemAssiste } from '../src/travandoAoAssistir.js';

const zero: ContadoresDeQuemAssiste = { quando: 0, recebidos: 0, abertos: 0, mostrados: 0, parado: 0, abrindo: 0, pacotes: 0, perdidos: 0, espera: 0, esperados: 0 };
const boa: MedidaDeQuemAssiste = { segundos: 4, chegam: 30, abrem: 30, aparecem: 30, parado: 0, msPorQuadro: 5, perda: 0, esperaMs: 40 };

// A TRANSMISSÃO QUE TRAVA PARA QUEM ASSISTE (01/01/2027, o relato do crono).
describe('travando ao assistir', () => {
  it('mede a diferença entre duas leituras, e não o total', () => {
    const a = { ...zero, quando: 1000, recebidos: 100, abertos: 100, mostrados: 90, abrindo: 1, pacotes: 1000, perdidos: 10 };
    const b = { ...a, quando: 5000, recebidos: 220, abertos: 180, mostrados: 150, parado: 1.5, abrindo: 4.2, pacotes: 1950, perdidos: 60, espera: 8, esperados: 80 };
    const m = entreLeituras(a, b)!;
    assert.equal(m.chegam, 30);
    assert.equal(m.abrem, 20);
    assert.equal(m.aparecem, 15);
    assert.equal(m.parado, 1.5);
    assert.ok(Math.abs(m.msPorQuadro! - 40) < 0.001);
    assert.ok(Math.abs(m.perda - 0.05) < 0.001);
    assert.equal(m.esperaMs, 100);
  });
  it('a faixa trocada (contador que volta) não vira medida', () => {
    assert.equal(entreLeituras({ ...zero, recebidos: 500 }, { ...zero, quando: 4000, recebidos: 20 }), null);
  });
  it('separa a internet, abrir, mostrar e os trancos', () => {
    assert.equal(pontoDoTravamento(boa), null);
    assert.equal(pontoDoTravamento({ ...boa, parado: 1, perda: 0.06 }), 'internet');
    assert.equal(pontoDoTravamento({ ...boa, abrem: 18, aparecem: 18 }), 'abrir');
    assert.equal(pontoDoTravamento({ ...boa, aparecem: 15 }), 'mostrar');
    assert.equal(pontoDoTravamento({ ...boa, parado: 1 }), 'trancos');
    assert.equal(pontoDoTravamento({ ...boa, aparecem: null }), null);
  });
  it('a tela quase parada não é travamento', () => {
    assert.equal(pontoDoTravamento({ ...boa, chegam: 2, abrem: 2, aparecem: 2, parado: 3 }), null);
  });
  it('uma medida ruim não basta; três em cinco, sim, com o ponto mais comum', () => {
    assert.equal(travandoNasUltimas(['abrir', null, null, null, 'abrir']), null);
    assert.equal(travandoNasUltimas(['trancos', 'abrir', null, null, 'abrir']), 'abrir');
  });
  // As paradas curtas (01/01/2027): o crono disse que travou, e o diário não tinha linha nenhuma.
  it('as paradas curtas se somam, e só três delas (ou um segundo parado) viram linha', () => {
    let b = balancoVazio();
    for (let i = 0; i < 60; i++) b = somarAoBalanco(b, boa);
    assert.equal(balancoMereceLinha(b), false, 'lisa, nada');
    b = somarAoBalanco(somarAoBalanco(b, { ...boa, parado: 0.2 }), { ...boa, parado: 0.3 });
    assert.equal(travandoNasUltimas([pontoDoTravamento({ ...boa, parado: 0.3 })]), null, 'curta demais para o travamento');
    assert.equal(balancoMereceLinha(b), false);
    b = somarAoBalanco(b, { ...boa, parado: 0.25 });
    assert.equal(balancoMereceLinha(b), true);
    assert.equal(b.pior?.parado, 0.3);
    assert.equal(balancoMereceLinha(somarAoBalanco(balancoVazio(), { ...boa, parado: 1.2 })), true);
    assert.equal(somarAoBalanco(balancoVazio(), { ...boa, chegam: 2, parado: 3 }).engasgos, 0, 'tela quase parada não conta');
    (globalThis as { document?: unknown }).document = { hasFocus: () => false };
    const linha = resumoDoBalanco({ ...b, parado: 123.4, engasgos: 75 }, { deQuem: 'n'.repeat(20), largura: 1920, altura: 1080, codec: 'VP8', naPlaca: false, decodificador: 'libvpx' });
    delete (globalThis as { document?: unknown }).document;
    assert.ok(linha.startsWith('engasgos ao assistir: 75 em 4 min'), linha);
    assert.ok(linha.endsWith('VP8 processador · sem foco'), linha);
  });
  it('o zoom da página', () => {
    assert.equal(zoomDaPagina(1360, 5440), 25);
    assert.equal(zoomDaPagina(1920, 1920), 100);
    assert.equal(zoomDaPagina(0, 1920), null);
  });
  it('a linha cabe nos 200 caracteres com nomes e números compridos', () => {
    const d = { deQuem: 'n'.repeat(20), largura: 1920, altura: 1080, codec: 'H264', naPlaca: true, decodificador: 'D3D11VideoDecoder' };
    const pior = { segundos: 20, chegam: 59, abrem: 41, aparecem: 38, parado: 12.3, msPorQuadro: 124, perda: 0.12, esperaMs: 1400 };
    const linha = resumoDeQuemAssiste('abrir', pior, d);
    assert.ok(linha.includes('chegam 59, abrem 41, aparecem 38 q/s'), linha);
    assert.ok(linha.endsWith('H264 placa'), linha);
    assert.ok(resumoDeQuemAssiste(null, boa, d).startsWith('assistindo · a de '));
  });
});
