import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { CONTROLE_EM_TECLAS, TECLAS_DO_EMULADOR, TECLAS_DOS_JOGADORES, teclasDoControle, teclasDoEmulador, teclasDoJogador } from '../src/modoLan.ts';

/** O Modo LAN com emuladores: as teclas que o amigo pode apertar (a página filtra, e o app confere de novo). */

const require = createRequire(import.meta.url);
const app = require('../../desktop/src/comando-lan.js') as { TECLAS: Record<string, [number, number]>; teclasValidas(x: unknown): string[] };

test('a lista de teclas é a MESMA no site e no app', () => {
  assert.deepEqual([...TECLAS_DO_EMULADOR].sort(), Object.keys(app.TECLAS).sort());
});

test('nenhuma tecla de sistema passa: Alt, Ctrl, Windows, Tab, Esc, F, menu', () => {
  for (const k of ['AltLeft', 'AltRight', 'ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight', 'OSLeft', 'Tab', 'Escape', 'F4', 'F12', 'ContextMenu', 'Delete', 'PrintScreen', 'Pause']) {
    assert.ok(!TECLAS_DO_EMULADOR.has(k), k);
    assert.deepEqual(teclasDoEmulador([k]), [], k);
    assert.deepEqual(app.teclasValidas([k]), [], k);
  }
});

test('o que vem de fora é filtrado: tipos estranhos, repetidas, no máximo 16 por amigo (48 no app, os três somados)', () => {
  assert.deepEqual(teclasDoEmulador(null), []);
  assert.deepEqual(teclasDoEmulador('KeyA'), []);
  assert.deepEqual(teclasDoEmulador(['KeyA', 'KeyA', 3, { x: 1 }, '__proto__', 'constructor', 'ArrowUp']), ['KeyA', 'ArrowUp']);
  assert.deepEqual(app.teclasValidas(['KeyA', 'KeyA', 3, '__proto__', 'constructor', 'toString', 'ArrowUp']), ['KeyA', 'ArrowUp']);
  const muitas = [...TECLAS_DO_EMULADOR];
  assert.equal(teclasDoEmulador(muitas).length, 16);
  assert.equal(app.teclasValidas(muitas).length, 48);
});

test('todo scancode do app é do teclado comum (até 0x7F), e as setas são estendidas', () => {
  for (const [k, [sc, ext]] of Object.entries(app.TECLAS)) {
    assert.ok(sc > 0 && sc <= 0x7f, k);
    if (k.startsWith('Arrow')) assert.equal(ext, 1, k);
  }
});

test('o controle vira as teclas do padrão do RetroArch, e todas estão na lista', () => {
  for (const k of Object.values(CONTROLE_EM_TECLAS)) assert.ok(TECLAS_DO_EMULADOR.has(k), k);
  const parado = { direcao: 0, vertical: 0, direitoX: 0, direitoY: 0, acelerar: 0, frear: 0, a: false, b: false, x: false, y: false, ombroEsquerdo: false, ombroDireito: false, start: false, select: false, cima: false, baixo: false, esquerda: false, direita: false };
  assert.deepEqual(teclasDoControle(null), []);
  assert.deepEqual(teclasDoControle(parado), []);
  assert.deepEqual(teclasDoControle({ ...parado, direcao: -0.9, a: true, start: true }), ['ArrowLeft', 'KeyX', 'Enter']);
  assert.deepEqual(teclasDoControle({ ...parado, direcao: 0.3 }), [], 'zona morta');
  assert.deepEqual(teclasDoControle({ ...parado, cima: true, vertical: -1 }), ['ArrowUp'], 'sem repetir');
});

test('o som do jogo vai em estéreo, a 128 kbps e sem cortar o silêncio', async () => {
  const { opusEstereo } = await import('../src/somDoLan.ts');
  const sdp = 'm=audio 9 UDP/TLS/RTP/SAVPF 111 63\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1;usedtx=1\r\na=rtpmap:63 red/48000/2\r\n';
  const novo = opusEstereo(sdp);
  assert.match(novo, /a=fmtp:111 minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1;maxaveragebitrate=128000;usedtx=0\r\n/);
  assert.equal(opusEstereo(novo), novo, 'aplicar duas vezes não repete');
  assert.equal(opusEstereo('m=video 9 UDP/TLS/RTP/SAVPF 96\r\n'), 'm=video 9 UDP/TLS/RTP/SAVPF 96\r\n', 'sem Opus, nada muda');
});

test('até 4 pessoas: cada jogador tem as SUAS teclas, sem repetir, todas na lista do site e do app', () => {
  const todas: string[] = [];
  for (const j of [2, 3, 4] as const) {
    const teclas = Object.values(TECLAS_DOS_JOGADORES[j]);
    assert.equal(teclas.length, 12);
    for (const k of teclas) {
      assert.ok(TECLAS_DO_EMULADOR.has(k), `${k} (jogador ${j}) fora da lista do site`);
      assert.ok(Object.hasOwn(app.TECLAS, k), `${k} (jogador ${j}) fora da lista do app`);
    }
    todas.push(...teclas);
  }
  assert.equal(new Set(todas).size, 36, 'uma tecla em dois jogadores');
  // O amigo aperta o mapa do jogador 2; o anfitrião troca pelo do jogador do lugar, e o resto do teclado não passa.
  assert.deepEqual(teclasDoJogador(['ArrowUp', 'KeyX', 'KeyK'], 2), ['ArrowUp', 'KeyX']);
  assert.deepEqual(teclasDoJogador(['ArrowUp', 'KeyX', 'Enter'], 3), ['KeyT', 'KeyB', 'Digit5']);
  assert.deepEqual(teclasDoJogador(['ArrowLeft', 'KeyZ', 'ShiftRight'], 4), ['KeyJ', 'Comma', 'Minus']);
  assert.deepEqual(teclasDoJogador(['KeyT', 'KeyG'], 3), [], 'a tecla do jogador 3 apertada direto não passa');
  assert.equal(CONTROLE_EM_TECLAS, TECLAS_DOS_JOGADORES[2]);
});
