import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { codecsSemBaseline } from '../src/perfilDoH264.js';
import { nomeDoCodificador, resumoDoAperto } from '../src/streamStats.js';

// Os codecs como o Chrome 158 os lista nesta máquina (RTX 3070), na mesma ordem (medido em 30/11/2026).
const h264 = (perfil: string, modo = 1) => ({
  mimeType: 'video/H264',
  clockRate: 90000,
  sdpFmtpLine: `level-asymmetry-allowed=1;packetization-mode=${modo};profile-level-id=${perfil}`,
});
const CHROME = [
  { mimeType: 'video/VP8', clockRate: 90000 },
  { mimeType: 'video/rtx', clockRate: 90000 },
  h264('42001f'),
  h264('42001f', 0),
  h264('42e01f'),
  h264('42e01f', 0),
  h264('4d001f'),
  h264('4d001f', 0),
  { mimeType: 'video/AV1', clockRate: 90000 },
  { mimeType: 'video/VP9', clockRate: 90000, sdpFmtpLine: 'profile-id=0' },
  h264('640033'),
  { mimeType: 'video/red', clockRate: 90000 },
] as RTCRtpCodec[];

describe('o H.264 baseline sai da oferta quando a placa codifica o high', () => {
  it('tira os 42… e deixa o resto na mesma ordem (VP8 continua na frente)', () => {
    const r = codecsSemBaseline(CHROME)!;
    assert.ok(r);
    assert.ok(!r.some((c) => /profile-level-id=42/.test(c.sdpFmtpLine ?? '')));
    assert.deepEqual(
      r.map((c) => c.mimeType + (c.sdpFmtpLine?.match(/profile-level-id=(\w+)/)?.[1] ?? '')),
      ['video/VP8', 'video/rtx', 'video/H2644d001f', 'video/H2644d001f', 'video/AV1', 'video/VP9', 'video/H264640033', 'video/red'],
    );
  });

  it('sem main nem high (só o OpenH264, que faz baseline), não muda nada', () => {
    const soBaseline = CHROME.filter((c) => !/profile-level-id=(4d|64)/.test(c.sdpFmtpLine ?? ''));
    assert.equal(codecsSemBaseline(soBaseline), null);
  });

  it('sem H.264 nenhum, não muda nada', () => {
    assert.equal(codecsSemBaseline(CHROME.filter((c) => c.mimeType !== 'video/H264')), null);
  });
});

describe('o diário diz qual codificador', () => {
  it('encurta os nomes do Chrome', () => {
    assert.equal(nomeDoCodificador('SimulcastEncoderAdapter (OpenH264, OpenH264)'), '(OpenH264)');
    assert.equal(nomeDoCodificador('SimulcastEncoderAdapter (D3D12VideoEncodeAccelerator, D3D12VideoEncodeAccelerator)'), '(D3D12VideoEncodeAccelerator)');
    assert.equal(nomeDoCodificador('MediaFoundationVideoEncodeAccelerator (NVIDIA H.264 Encoder MFT)'), '(NVIDIA H.264 Encoder MFT)');
    // o que o app (Electron 44) diz com a troca, medido numa RTX 3070
    assert.equal(
      nomeDoCodificador('SimulcastEncoderAdapter (MediaFoundationVideoEncodeAccelerator (NVIDIA H.264 Encoder MFT), MediaFoundationVideoEncodeAccelerator (NVIDIA H.264 Encoder MFT))'),
      '(NVIDIA H.264 Encoder MFT)',
    );
    assert.equal(nomeDoCodificador('libvpx'), '(libvpx)');
    assert.equal(nomeDoCodificador(null), null);
  });

  it('cabe nos 200 caracteres do servidor com o nome junto', () => {
    const linha = resumoDoAperto({
      motivo: 'cpu', segundos: 12, largura: 1280, altura: 720, fps: 7, kbps: 1288, estimativaKbps: 2652, codec: 'H264', naPlaca: false,
      codificador: 'SimulcastEncoderAdapter (OpenH264, OpenH264)', modo: 'Padrão, no leve',
    });
    assert.match(linha, /H264 pelo processador \(OpenH264\) · Padrão, no leve$/);
    assert.ok(linha.length <= 200);
  });
});
