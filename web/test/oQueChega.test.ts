import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { chegaBorrada, pontoDaTelaPreta, resumoDaTelaPreta, resumoDoQueChega } from '../src/oQueChega.js';

// A TRANSMISSÃO QUE CHEGA EMBAÇADA, do lado de quem assiste (oQueChega.ts): borrada é chegar com menos de 60% da altura
// em que aparece; quadro pequeno recebendo a camada pequena é o certo, não defeito.
describe('o que chega para quem assiste', () => {
  it('360p num quadro de 1080 é borrado; 360p num quadro de 400, não', () => {
    assert.equal(chegaBorrada(360, 1080), true);
    assert.equal(chegaBorrada(360, 400), false);
    assert.equal(chegaBorrada(720, 1080), false);
  });
  it('sem imagem ainda (0) não conta', () => {
    assert.equal(chegaBorrada(0, 1080), false);
  });
  it('a linha diz o que chega, onde é mostrada, o que a transmissão tem, a taxa e a perda', () => {
    const linha = resumoDoQueChega(
      { recebida: { largura: 640, altura: 360 }, mostrada: { largura: 1920, altura: 1080 }, publicada: { largura: 1920, altura: 1080 }, fps: 29.6, kbps: 700, perda: 4, economia: false },
      12,
    );
    assert.equal(linha, 'chega embaçada há 12 s · recebe 640×360 a 30 fps, 700 kbps · perda 4% · mostrada em 1920×1080 · a transmissão tem 1920×1080');
    assert.ok(linha.length <= 200);
  });
});

// A TELA PRETA (01/12/2026): o ponto em que a imagem parou, entre duas medidas de 4 s.
describe('a tela preta de quem assiste', () => {
  const e = (bytes: number | null, decodificados: number, larguraNoVideo = 0, maiorPixel: number | null = null) => ({ bytes, decodificados, larguraNoVideo, maiorPixel });
  it('sem bytes novos e sem quadro: não chega nada', () => {
    assert.equal(pontoDaTelaPreta(e(1000, 0), e(1000, 0)), 'nao-chega');
    assert.equal(pontoDaTelaPreta(e(null, 0), e(null, 0)), 'nao-chega');
  });
  it('bytes chegando e nenhum quadro: não decodifica', () => {
    assert.equal(pontoDaTelaPreta(e(1000, 0), e(90000, 0)), 'nao-decodifica');
  });
  it('quadros saindo e o vídeo sem tamanho: não aparece', () => {
    assert.equal(pontoDaTelaPreta(e(1000, 10), e(9000, 40, 0)), 'nao-aparece');
  });
  it('quadros novos e todo pixel preto: toda preta', () => {
    assert.equal(pontoDaTelaPreta(e(1000, 10, 1920, 2), e(9000, 40, 1920, 3)), 'toda-preta');
  });
  it('uma tela parada que já mostrou algo não é tela preta', () => {
    assert.equal(pontoDaTelaPreta(e(1000, 50, 1920, 200), e(1000, 50, 1920, 200)), null);
    assert.equal(pontoDaTelaPreta(e(1000, 50, 1920, 2), e(1000, 50, 1920, 2)), null);
  });
  it('um jogo escuro com o HUD não é preto', () => {
    assert.equal(pontoDaTelaPreta(e(1000, 10, 1920, 60), e(9000, 40, 1920, 60)), null);
  });
  it('a linha diz o ponto, de quem é, o codec e quem decodifica', () => {
    const linha = resumoDaTelaPreta('nao-decodifica', 24, {
      deQuem: 'kanguru',
      codec: 'H264 64001f',
      decodificador: 'libvpx',
      kbps: 2400,
      publicada: { largura: 1920, altura: 1080 },
    });
    assert.equal(linha, 'tela preta: chega mas não decodifica há 24 s · a de kanguru · H264 64001f · decodifica: libvpx · 2400 kbps · a transmissão tem 1920×1080');
    assert.ok(linha.length <= 200);
  });
});
